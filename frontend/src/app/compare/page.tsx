"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowLeftRight, FileSearch } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/auth-context";
import {
  compareDocuments,
  getDocuments,
  type DocumentComparisonResult,
} from "@/lib/api";
import type { DocumentRecord } from "@/types/policy-reader";

export default function CompareDocumentsPage() {
  const { session } = useAuth();
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [baseId, setBaseId] = useState("");
  const [targetId, setTargetId] = useState("");
  const [loadingDocs, setLoadingDocs] = useState(true);
  const [comparing, setComparing] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<DocumentComparisonResult | null>(null);

  useEffect(() => {
    getDocuments(session?.accessToken)
      .then((list) => {
        const usable = list.filter((d) => d.status !== "failed");
        setDocuments(usable);
        if (usable.length >= 2) {
          setBaseId(usable[0].id);
          setTargetId(usable[1].id);
        }
      })
      .finally(() => setLoadingDocs(false));
  }, [session?.accessToken]);

  const handleCompare = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!baseId || !targetId) {
      setError("Please select two documents to compare.");
      return;
    }
    if (baseId === targetId) {
      setError("Please select two different documents.");
      return;
    }
    setComparing(true);
    try {
      const res = await compareDocuments(baseId, targetId, session?.accessToken);
      setResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Comparison failed.");
    } finally {
      setComparing(false);
    }
  };

  return (
    <AppShell
      title="Document Comparison"
      subtitle="Compare clauses, financial terms, obligations, and missing provisions across two documents."
      breadcrumbs={[{ label: "Dashboard", href: "/dashboard" }, { label: "Compare" }]}
    >
      <main className="flex-1 p-gutter-md md:p-gutter-lg flex flex-col gap-gutter-lg max-w-5xl w-full">
        <form
          onSubmit={handleCompare}
          className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="compare-base" className="font-label text-label-md text-light-on-surface">
                Base Document
              </label>
              <select
                id="compare-base"
                disabled={loadingDocs}
                value={baseId}
                onChange={(e) => setBaseId(e.target.value)}
                className="px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-container-lowest text-body-md text-light-on-surface"
              >
                {documents.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.title} ({d.category})
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="compare-target" className="font-label text-label-md text-light-on-surface">
                Target Document
              </label>
              <select
                id="compare-target"
                disabled={loadingDocs}
                value={targetId}
                onChange={(e) => setTargetId(e.target.value)}
                className="px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-container-lowest text-body-md text-light-on-surface"
              >
                {documents.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.title} ({d.category})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-md bg-light-error-container px-gutter-md py-gutter-sm font-body text-body-sm text-light-on-error-container"
            >
              {error}
            </div>
          )}

          <div className="flex justify-end">
            <Button type="submit" disabled={comparing || documents.length < 2}>
              <ArrowLeftRight className="w-4 h-4" aria-hidden="true" />
              <span>{comparing ? "Comparing documents..." : "Compare Documents"}</span>
            </Button>
          </div>
        </form>

        {result && (
          <div className="flex flex-col gap-gutter-md">
            {result.type_mismatch_warning && (
              <div className="rounded-md bg-warning-container border border-light-outline-variant p-gutter-md flex items-start gap-gutter-sm">
                <AlertTriangle className="w-5 h-5 text-on-warning-container shrink-0 mt-0.5" aria-hidden="true" />
                <p className="font-body text-body-sm text-on-warning-container">
                  {result.type_mismatch_warning}
                </p>
              </div>
            )}

            <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-sm">
              <div className="flex items-center justify-between flex-wrap gap-gutter-xs">
                <span className="font-mono text-mono-sm text-light-on-surface-variant uppercase">
                  COMPARISON SUMMARY · {result.base_category} VS {result.target_category}
                </span>
                <Badge variant="info">Source-traced</Badge>
              </div>
              <p className="font-body text-body-md text-light-on-surface">{result.summary}</p>
            </section>

            {/* Key Differences */}
            <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
              <h2 className="font-title text-title-lg text-light-on-surface border-b border-light-outline-variant pb-gutter-sm">
                Changed &amp; Differing Provisions ({result.differences.length})
              </h2>
              {result.differences.length === 0 ? (
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  No major differences identified.
                </p>
              ) : (
                <div className="flex flex-col gap-gutter-md">
                  {result.differences.map((diff, idx) => (
                    <div
                      key={idx}
                      className="rounded-sm bg-light-surface-container-low border border-light-outline-variant p-gutter-md flex flex-col gap-gutter-xs"
                    >
                      <div className="flex items-center justify-between gap-gutter-sm">
                        <h3 className="font-title text-title-md text-light-on-surface">{diff.topic}</h3>
                        {diff.impact && (
                          <Badge variant={diff.impact === "high" ? "error" : "warning"}>
                            {diff.impact} impact
                          </Badge>
                        )}
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md pt-gutter-xs">
                        <div>
                          <span className="font-mono text-mono-xs text-light-on-surface-variant">
                            BASE {diff.base_page ? `(PAGE ${diff.base_page})` : ""}
                          </span>
                          <p className="font-body text-body-sm text-light-on-surface">
                            {diff.base_summary}
                          </p>
                        </div>
                        <div>
                          <span className="font-mono text-mono-xs text-light-on-surface-variant">
                            TARGET {diff.target_page ? `(PAGE ${diff.target_page})` : ""}
                          </span>
                          <p className="font-body text-body-sm text-light-on-surface">
                            {diff.target_summary}
                          </p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Missing Clauses */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
              <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-sm">
                <h3 className="font-title text-title-md text-light-on-surface">
                  Present in Base, Missing in Target ({result.missing_in_target.length})
                </h3>
                {result.missing_in_target.map((m, i) => (
                  <div key={i} className="rounded-sm bg-light-surface-container-low p-gutter-sm">
                    <div className="flex items-center justify-between">
                      <strong className="font-body text-body-sm">{m.topic}</strong>
                      {m.base_page && (
                        <Link
                          href={`/documents/${result.base_document_id}`}
                          className="inline-flex items-center gap-1 font-mono text-mono-xs text-light-primary hover:underline"
                        >
                          <FileSearch className="w-3 h-3" aria-hidden="true" />
                          Page {m.base_page}
                        </Link>
                      )}
                    </div>
                    <p className="font-body text-body-sm text-light-on-surface-variant">{m.detail}</p>
                  </div>
                ))}
              </section>

              <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-sm">
                <h3 className="font-title text-title-md text-light-on-surface">
                  Present in Target, Missing in Base ({result.missing_in_base.length})
                </h3>
                {result.missing_in_base.length === 0 ? (
                  <p className="font-body text-body-sm text-light-on-surface-variant">None detected.</p>
                ) : (
                  result.missing_in_base.map((m, i) => (
                    <div key={i} className="rounded-sm bg-light-surface-container-low p-gutter-sm">
                      <strong className="font-body text-body-sm">{m.topic}</strong>
                      <p className="font-body text-body-sm text-light-on-surface-variant">{m.detail}</p>
                    </div>
                  ))
                )}
              </section>
            </div>
          </div>
        )}
      </main>
    </AppShell>
  );
}
