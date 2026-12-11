import React from "react";
import { AlertTriangle, CheckCircle2, Info } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { getVerificationLabel } from "@/lib/utils";
import type { DocumentOverview } from "@/types/policy-reader";

interface OverviewTabProps {
  overview: DocumentOverview | null;
}

export function OverviewTab({ overview }: OverviewTabProps) {
  if (!overview) {
    return (
      <div className="p-gutter-lg">
        <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant p-gutter-lg text-center">
          <p className="font-body text-body-md text-light-on-surface-variant">
            Overview will appear once document extraction and structuring complete.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="p-gutter-md lg:p-gutter-lg flex flex-col gap-gutter-md">
      {/* Executive Summary */}
      <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-sm">
        <div className="flex items-center justify-between flex-wrap gap-gutter-xs">
          <span className="font-mono text-mono-sm text-light-on-surface-variant uppercase">
            EXECUTIVE SUMMARY · {overview.coverage.pagesProcessed} / {overview.coverage.totalPages} PAGES
          </span>
          <Badge variant="info">AI-generated summary</Badge>
        </div>
        <p className="font-body text-body-md text-light-on-surface text-pretty">
          {overview.executiveSummary}
        </p>
      </div>

      {/* Key Metrics */}
      {overview.keyMetrics.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
          {overview.keyMetrics.map((metric) => (
            <div
              key={metric.label}
              className="rounded-md bg-light-surface-container-low border border-light-outline-variant p-gutter-md flex flex-col gap-gutter-xs"
            >
              <div className="flex items-center justify-between gap-gutter-xs">
                <span className="font-mono text-mono-sm text-light-on-surface-variant uppercase">
                  {metric.label}
                </span>
                <span className="font-mono text-mono-xs text-light-primary">
                  {getVerificationLabel(metric.verification)}
                </span>
              </div>
              <span className="font-title text-title-lg text-light-on-surface tabular-nums">
                {metric.value}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Metadata & Parties (Stated vs Inferred) */}
      <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
        <h3 className="font-title text-title-md text-light-on-surface border-b border-light-outline-variant pb-gutter-sm">
          Document Metadata &amp; Parties
        </h3>
        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
          <div>
            <dt className="font-mono text-mono-sm text-light-on-surface-variant">DOCUMENT NAME</dt>
            <dd className="font-body text-body-md text-light-on-surface break-all">
              {overview.documentName}
            </dd>
          </div>
          <div>
            <dt className="font-mono text-mono-sm text-light-on-surface-variant">DOCUMENT TYPE</dt>
            <dd className="font-body text-body-md text-light-on-surface">{overview.documentType}</dd>
          </div>
          <div>
            <dt className="font-mono text-mono-sm text-light-on-surface-variant">DOCUMENT DATE</dt>
            <dd className="font-body text-body-md text-light-on-surface">
              {overview.documentDate || "Not stated"}
            </dd>
          </div>
          <div>
            <dt className="font-mono text-mono-sm text-light-on-surface-variant">EFFECTIVE / EXPIRY</dt>
            <dd className="font-body text-body-md text-light-on-surface">
              {overview.effectiveDate || "Not stated"} → {overview.expiryDate || "Not stated"}
            </dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="font-mono text-mono-sm text-light-on-surface-variant">MAIN PURPOSE</dt>
            <dd className="font-body text-body-md text-light-on-surface">{overview.mainPurpose}</dd>
          </div>
        </dl>

        {overview.partiesInvolved.length > 0 && (
          <div className="pt-gutter-sm border-t border-light-outline-variant flex flex-col gap-gutter-xs">
            <span className="font-mono text-mono-sm text-light-on-surface-variant">
              PARTIES INVOLVED
            </span>
            <div className="flex flex-col gap-gutter-xs">
              {overview.partiesInvolved.map((party) => (
                <div
                  key={`${party.role}-${party.name}`}
                  className="flex items-center justify-between flex-wrap gap-gutter-sm rounded-sm bg-light-surface-container-low px-gutter-md py-gutter-xs"
                >
                  <span className="font-body text-body-sm text-light-on-surface">
                    <strong>{party.role}:</strong> {party.name}
                  </span>
                  <Badge variant={party.source === "stated" ? "success" : "info"}>
                    {party.source === "stated" ? "Stated in document" : "AI inferred"}
                  </Badge>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Processing Coverage */}
      <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-sm">
        <div className="flex items-center justify-between border-b border-light-outline-variant pb-gutter-sm">
          <h3 className="font-title text-title-md text-light-on-surface">Processing Coverage</h3>
          <span className="inline-flex items-center gap-gutter-xs font-mono text-mono-sm text-success">
            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{overview.coverage.verificationStatus}</span>
          </span>
        </div>
        <dl className="divide-y divide-light-outline-variant">
          <div className="py-gutter-xs flex items-center justify-between">
            <dt className="font-body text-body-sm text-light-on-surface-variant">Pages processed</dt>
            <dd className="font-mono text-mono-sm tabular-nums">
              {overview.coverage.pagesProcessed} / {overview.coverage.totalPages}
            </dd>
          </div>
          <div className="py-gutter-xs flex items-center justify-between">
            <dt className="font-body text-body-sm text-light-on-surface-variant">
              Sections analysed
            </dt>
            <dd className="font-mono text-mono-sm tabular-nums">
              {overview.coverage.sectionsAnalysed} / {overview.coverage.totalSections}
            </dd>
          </div>
          <div className="py-gutter-xs flex items-center justify-between">
            <dt className="font-body text-body-sm text-light-on-surface-variant">Unreadable pages</dt>
            <dd
              className={`font-mono text-mono-sm ${
                overview.coverage.unreadablePages.length > 0 ? "text-light-error" : "text-success"
              }`}
            >
              {overview.coverage.unreadablePages.length > 0
                ? `Page ${overview.coverage.unreadablePages.join(", ")}`
                : "None"}
            </dd>
          </div>
          <div className="py-gutter-xs flex items-center justify-between">
            <dt className="font-body text-body-sm text-light-on-surface-variant">
              Extraction quality
            </dt>
            <dd className="font-body text-body-sm text-light-on-surface">
              {overview.coverage.extractionQuality}
            </dd>
          </div>
        </dl>
      </div>

      {/* Uncertain or Unavailable Information */}
      {overview.uncertainties.length > 0 && (
        <div className="rounded-md bg-warning-container/60 border border-light-outline-variant p-gutter-md flex items-start gap-gutter-sm">
          <AlertTriangle className="w-4 h-4 text-on-warning-container shrink-0 mt-0.5" aria-hidden="true" />
          <div className="flex flex-col gap-gutter-xs">
            <span className="font-title text-title-md text-on-warning-container">
              Uncertain or Unavailable Information
            </span>
            <ul className="flex flex-col gap-gutter-xs font-body text-body-sm text-on-warning-container">
              {overview.uncertainties.map((u) => (
                <li key={u}>• {u}</li>
              ))}
            </ul>
          </div>
        </div>
      )}

      <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant px-gutter-md py-gutter-sm flex items-center gap-gutter-sm">
        <Info className="w-4 h-4 text-light-on-surface-variant shrink-0" aria-hidden="true" />
        <p className="font-body text-body-sm text-light-on-surface-variant">
          Policy Reader separates information explicitly stated in the document from AI-generated interpretations and flags unavailable details.
        </p>
      </div>
    </div>
  );
}
