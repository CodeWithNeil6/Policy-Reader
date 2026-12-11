"use client";

import React, { useEffect, useState } from "react";
import { Languages, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { explainClause } from "@/lib/api";
import { useAuth } from "@/contexts/auth-context";
import type {
  ClauseActionType,
  ClauseExplanationResponse,
  DocumentClause,
  ExplanationLanguage,
} from "@/types/policy-reader";

interface ClauseExplanationModalProps {
  documentId: string;
  clause: DocumentClause | null;
  onClose: () => void;
}

const CLAUSE_ACTIONS: Array<{
  action: ClauseActionType;
  label: string;
  language: ExplanationLanguage;
}> = [
  { action: "explain_en", label: "Explain in simple English", language: "en" },
  { action: "explain_hi", label: "Explain in Hindi", language: "hi" },
  { action: "explain_gu", label: "Explain in Gujarati", language: "gu" },
  { action: "why_important", label: "Why is this important?", language: "en" },
  { action: "responsibilities", label: "What responsibilities does it create?", language: "en" },
  { action: "consequences", label: "What are its possible consequences?", language: "en" },
  { action: "clarify", label: "What should I clarify?", language: "en" },
  { action: "related_clauses", label: "Find related clauses", language: "en" },
];

export function ClauseExplanationModal({
  documentId,
  clause,
  onClose,
}: ClauseExplanationModalProps) {
  const { session, user } = useAuth();
  const [selectedAction, setSelectedAction] = useState<ClauseActionType>("explain_en");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ClauseExplanationResponse | null>(null);
  const [error, setError] = useState("");

  const runExplanation = async (
    targetClause: DocumentClause,
    action: ClauseActionType,
    language: ExplanationLanguage
  ) => {
    setSelectedAction(action);
    setLoading(true);
    setError("");
    try {
      const res = await explainClause(
        {
          documentId,
          clauseId: targetClause.id,
          clauseReference: `Clause ${targetClause.clauseNumber}`,
          pageNumber: targetClause.pageNumber,
          originalClause: targetClause.text,
          action,
          language,
        },
        session?.accessToken
      );
      setResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not explain clause.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!clause) {
      setResult(null);
      return;
    }
    const defaultLang = user?.preferredLanguage ?? "en";
    const defaultAction: ClauseActionType =
      defaultLang === "hi"
        ? "explain_hi"
        : defaultLang === "gu"
          ? "explain_gu"
          : "explain_en";
    runExplanation(clause, defaultAction, defaultLang);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clause]);

  return (
    <Dialog
      open={Boolean(clause)}
      onClose={onClose}
      title={clause ? `Clause ${clause.clauseNumber} Explanation` : "Clause Explanation"}
      description={clause ? `Page ${clause.pageNumber} · Preserves original legal meaning` : undefined}
      maxWidthClass="max-w-2xl"
    >
      {clause && (
        <div className="flex flex-col gap-gutter-md max-h-[75vh] overflow-y-auto panel-scroll pr-1">
          {/* Original Clause Side */}
          <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant p-gutter-md flex flex-col gap-gutter-xs">
            <span className="font-mono text-mono-sm text-light-on-surface-variant">
              ORIGINAL CLAUSE · PAGE {clause.pageNumber}
            </span>
            <p className="font-body text-body-sm text-light-on-surface">{clause.text}</p>
          </div>

          {/* Action Selector Chips */}
          <div className="flex flex-wrap gap-gutter-xs">
            {CLAUSE_ACTIONS.map((item) => {
              const active = selectedAction === item.action;
              return (
                <button
                  key={item.action}
                  type="button"
                  onClick={() => runExplanation(clause, item.action, item.language)}
                  className={`inline-flex items-center gap-gutter-xs px-gutter-sm py-1.5 rounded-full font-label text-label-md border transition-colors ${
                    active
                      ? "bg-light-secondary-container text-light-on-secondary-container border-light-primary-container"
                      : "bg-light-surface-container-lowest text-light-on-surface-variant border-light-outline-variant hover:text-light-on-surface"
                  }`}
                >
                  {item.action.startsWith("explain_") ? (
                    <Languages className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          {/* Explanation Output */}
          <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-md flex flex-col gap-gutter-sm">
            <div className="flex items-center justify-between gap-gutter-sm">
              <span className="font-mono text-mono-sm text-light-primary uppercase">
                Simplified Explanation
              </span>
              <Badge variant="info">AI interpretation</Badge>
            </div>
            {loading ? (
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Generating plain-language explanation...
              </p>
            ) : error ? (
              <p className="font-body text-body-sm text-light-error">{error}</p>
            ) : (
              <p className="font-body text-body-md text-light-on-surface leading-relaxed">
                {result?.explanation}
              </p>
            )}
          </div>

          <div className="flex justify-end">
            <Button variant="outline" onClick={onClose}>
              Done
            </Button>
          </div>
        </div>
      )}
    </Dialog>
  );
}
