"use client";

import React, { useMemo, useState } from "react";
import { FileSearch, Info } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { getPriorityLabel, getVerificationLabel } from "@/lib/utils";
import type { AnalysisFinding, RiskPriority } from "@/types/policy-reader";

interface RiskAnalysisTabProps {
  findings: AnalysisFinding[];
  onJumpToSource: (pageNumber: number, clauseId?: string) => void;
  onAskAboutClause: (finding: AnalysisFinding) => void;
}

export function RiskAnalysisTab({
  findings,
  onJumpToSource,
  onAskAboutClause,
}: RiskAnalysisTabProps) {
  const [filter, setFilter] = useState<"all" | RiskPriority>("all");

  const counts = useMemo(
    () => ({
      all: findings.length,
      high: findings.filter((f) => f.priority === "high").length,
      medium: findings.filter((f) => f.priority === "medium").length,
      low: findings.filter((f) => f.priority === "low").length,
      informational: findings.filter((f) => f.priority === "informational").length,
    }),
    [findings]
  );

  const visible = useMemo(
    () => (filter === "all" ? findings : findings.filter((f) => f.priority === filter)),
    [findings, filter]
  );

  return (
    <div className="p-gutter-md lg:p-gutter-lg flex flex-col gap-gutter-md">
      {/* Required Disclaimer */}
      <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant px-gutter-md py-gutter-sm flex items-center gap-gutter-sm">
        <Info className="w-4 h-4 text-light-on-surface-variant shrink-0" aria-hidden="true" />
        <p className="font-body text-body-sm text-light-on-surface-variant">
          These categories represent AI-generated review priorities, not definitive legal judgments.
        </p>
      </div>

      {/* Category Filters with Finding Counts */}
      <div className="flex flex-wrap items-center gap-gutter-xs" role="group" aria-label="Filter findings by review priority">
        {(
          [
            { key: "all", label: "All" },
            { key: "high", label: "High Priority" },
            { key: "medium", label: "Medium Priority" },
            { key: "low", label: "Low Priority" },
            { key: "informational", label: "Informational" },
          ] as const
        ).map((item) => {
          const active = filter === item.key;
          return (
            <button
              key={item.key}
              type="button"
              aria-pressed={active}
              onClick={() => setFilter(item.key)}
              className={`inline-flex items-center gap-gutter-xs px-gutter-sm py-1.5 rounded-full font-label text-label-md border transition-colors ${
                active
                  ? "bg-light-secondary-container text-light-on-secondary-container border-light-primary-container"
                  : "bg-light-surface-container-lowest text-light-on-surface-variant border-light-outline-variant hover:text-light-on-surface"
              }`}
            >
              <span>{item.label}</span>
              <span className="font-mono text-mono-xs tabular-nums opacity-80">
                {counts[item.key]}
              </span>
            </button>
          );
        })}
      </div>

      {visible.length === 0 ? (
        <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant p-gutter-lg text-center">
          <p className="font-body text-body-sm text-light-on-surface-variant">
            No findings in this priority category.
          </p>
        </div>
      ) : (
        visible.map((finding) => {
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
                <div className="flex flex-col gap-gutter-xs">
                  <h3 className="font-title text-title-md text-light-on-surface">{finding.title}</h3>
                  <p className="font-mono text-mono-sm text-light-on-surface-variant">
                    {finding.clauseReference.toUpperCase()} · PAGE {finding.pageNumber}
                  </p>
                </div>
                <Badge variant={badgeVariant}>{getPriorityLabel(finding.priority)}</Badge>
              </header>

              <div className="flex flex-col gap-gutter-sm">
                <p className="font-body text-body-md text-light-on-surface text-pretty">
                  <strong>Plain explanation:</strong> {finding.simplifiedExplanation}
                </p>
                <p className="font-body text-body-sm text-light-on-surface-variant text-pretty">
                  <strong>Possible consequences:</strong> {finding.possibleConsequences}
                </p>
                <p className="font-body text-body-sm text-light-on-surface-variant text-pretty">
                  <strong>Suggested question to ask:</strong> &ldquo;{finding.suggestedClarification}&rdquo;
                </p>
                <details className="rounded-sm bg-light-surface-container-low px-gutter-md py-gutter-xs">
                  <summary className="cursor-pointer font-mono text-mono-xs text-light-on-surface-variant uppercase">
                    View original clause text
                  </summary>
                  <p className="pt-gutter-xs font-body text-body-sm text-light-on-surface">
                    &ldquo;{finding.originalClause}&rdquo;
                  </p>
                </details>
              </div>

              <footer className="pt-gutter-sm border-t border-light-outline-variant flex items-center justify-between flex-wrap gap-gutter-sm">
                <button
                  type="button"
                  onClick={() => onJumpToSource(finding.pageNumber, finding.clauseId)}
                  className="inline-flex items-center gap-gutter-xs font-label text-label-md text-light-primary hover:underline"
                >
                  <FileSearch className="w-4 h-4" aria-hidden="true" />
                  <span>Jump to Page {finding.pageNumber}</span>
                </button>
                <div className="flex items-center gap-gutter-md">
                  <span className="font-label text-label-md text-light-on-surface-variant">
                    {getVerificationLabel(finding.verificationStatus)}
                  </span>
                  <button
                    type="button"
                    onClick={() => onAskAboutClause(finding)}
                    className="font-label text-label-md text-light-on-surface-variant hover:text-light-primary"
                  >
                    Ask AI about this clause
                  </button>
                </div>
              </footer>
            </article>
          );
        })
      )}
    </div>
  );
}
