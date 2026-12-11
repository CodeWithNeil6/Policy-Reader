"use client";

import React, { useState } from "react";
import { Check, ChevronDown, Copy, FileSearch } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { getPriorityLabel, getVerificationLabel } from "@/lib/utils";
import type { AnalysisFinding } from "@/types/policy-reader";

interface ImportantPointsTabProps {
  findings: AnalysisFinding[];
  onJumpToSource: (pageNumber: number, clauseId?: string) => void;
}

export function ImportantPointsTab({ findings, onJumpToSource }: ImportantPointsTabProps) {
  const important = findings.filter((f) => f.isImportantPoint);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = {};
    if (important[0]) init[important[0].id] = true;
    return init;
  });
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  };

  if (important.length === 0) {
    return (
      <div className="p-gutter-lg">
        <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant p-gutter-lg text-center">
          <p className="font-body text-body-md text-light-on-surface-variant">
            No important findings have been extracted for this document yet.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="p-gutter-md lg:p-gutter-lg flex flex-col gap-gutter-md">
      {important.map((finding) => {
        const isOpen = Boolean(expandedIds[finding.id]);
        const badgeVariant =
          finding.priority === "high"
            ? "error"
            : finding.priority === "medium"
              ? "warning"
              : finding.priority === "low"
                ? "info"
                : "neutral";

        return (
          <article
            key={finding.id}
            className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md"
          >
            <header className="flex items-start justify-between gap-gutter-md">
              <div className="flex flex-col gap-gutter-xs min-w-0">
                <div className="flex items-center gap-gutter-sm flex-wrap">
                  <Badge variant={badgeVariant}>{getPriorityLabel(finding.priority)}</Badge>
                  <span className="font-mono text-mono-sm text-light-on-surface-variant">
                    {finding.clauseReference.toUpperCase()} · PAGE {finding.pageNumber}
                  </span>
                </div>
                <h3 className="font-title text-title-md text-light-on-surface">{finding.title}</h3>
              </div>

              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => toggleExpand(finding.id)}
                className="inline-flex items-center gap-gutter-xs px-gutter-sm py-1 rounded-full border border-light-outline-variant font-label text-label-md text-light-on-surface-variant hover:text-light-on-surface shrink-0"
              >
                <span>{isOpen ? "Collapse" : "Expand"}</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform ${isOpen ? "rotate-180" : ""}`}
                  aria-hidden="true"
                />
              </button>
            </header>

            <p className="font-body text-body-md text-light-on-surface text-pretty">
              {finding.simplifiedExplanation}
            </p>

            {isOpen && (
              <div className="flex flex-col gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant">
                <div className="rounded-sm bg-light-surface-container-low p-gutter-md flex flex-col gap-gutter-xs">
                  <span className="font-mono text-mono-xs text-light-on-surface-variant uppercase">
                    Original Clause
                  </span>
                  <p className="font-body text-body-sm text-light-on-surface">
                    &ldquo;{finding.originalClause}&rdquo;
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-gutter-sm font-body text-body-sm">
                  <div>
                    <strong className="text-light-on-surface">Why it matters: </strong>
                    <span className="text-light-on-surface-variant">{finding.whyItMatters}</span>
                  </div>
                  <div>
                    <strong className="text-light-on-surface">Possible consequences: </strong>
                    <span className="text-light-on-surface-variant">
                      {finding.possibleConsequences}
                    </span>
                  </div>
                  <div>
                    <strong className="text-light-on-surface">Suggested clarification: </strong>
                    <span className="text-light-on-surface-variant">
                      {finding.suggestedClarification}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-gutter-xs pt-gutter-xs">
                  <button
                    type="button"
                    onClick={() => handleCopy(`${finding.id}-orig`, finding.originalClause)}
                    className="inline-flex items-center gap-gutter-xs px-gutter-sm py-1 rounded-full border border-light-outline-variant font-label text-label-md text-light-on-surface hover:bg-light-surface-container"
                  >
                    {copiedKey === `${finding.id}-orig` ? (
                      <Check className="w-3.5 h-3.5 text-success" aria-hidden="true" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    <span>
                      {copiedKey === `${finding.id}-orig` ? "Copied clause" : "Copy original clause"}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleCopy(`${finding.id}-exp`, finding.simplifiedExplanation)}
                    className="inline-flex items-center gap-gutter-xs px-gutter-sm py-1 rounded-full border border-light-outline-variant font-label text-label-md text-light-on-surface hover:bg-light-surface-container"
                  >
                    {copiedKey === `${finding.id}-exp` ? (
                      <Check className="w-3.5 h-3.5 text-success" aria-hidden="true" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    <span>
                      {copiedKey === `${finding.id}-exp`
                        ? "Copied explanation"
                        : "Copy explanation"}
                    </span>
                  </button>
                </div>
              </div>
            )}

            <footer className="pt-gutter-sm border-t border-light-outline-variant flex items-center justify-between flex-wrap gap-gutter-sm">
              <button
                type="button"
                onClick={() => onJumpToSource(finding.pageNumber, finding.clauseId)}
                className="inline-flex items-center gap-gutter-xs font-label text-label-md text-light-primary hover:underline"
              >
                <FileSearch className="w-4 h-4" aria-hidden="true" />
                <span>Open Page {finding.pageNumber}</span>
              </button>
              <span className="font-label text-label-md text-light-on-surface-variant">
                {getVerificationLabel(finding.verificationStatus)} ·{" "}
                {finding.factVsInterpretation === "explicit_fact"
                  ? "Stated fact"
                  : "AI interpretation"}
              </span>
            </footer>
          </article>
        );
      })}
    </div>
  );
}
