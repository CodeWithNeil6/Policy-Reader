"use client";

import React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Check,
  Clock,
  FileWarning,
  RefreshCw,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import type { DocumentRecord, ProcessingStatus } from "@/types/policy-reader";

interface ProcessingStatusViewProps {
  document: DocumentRecord;
  status: ProcessingStatus;
  onRefresh?: () => void;
  onOpenAnalysis?: () => void;
}

export function ProcessingStatusView({
  document,
  status,
  onRefresh,
  onOpenAnalysis,
}: ProcessingStatusViewProps) {
  const completedStages = status.stages.filter((s) => s.status === "completed").length;
  const hasWarnings =
    status.overallStatus === "completed_with_warnings" ||
    status.unreadablePages.length > 0;
  const isFailed = status.overallStatus === "failed";
  const canOpenAnalysis =
    status.overallStatus === "completed" ||
    status.overallStatus === "completed_with_warnings";

  return (
    <div className="flex-1 p-gutter-md md:p-gutter-lg flex flex-col gap-gutter-lg max-w-5xl w-full">
      {/* Warning / Error Banner: Never mark incomplete extraction as complete */}
      {hasWarnings && (
        <section
          aria-label="Verification warning"
          className="rounded-md bg-warning-container border border-light-outline-variant p-gutter-lg flex items-start gap-gutter-md"
        >
          <AlertTriangle className="w-5 h-5 text-on-warning-container shrink-0 mt-0.5" aria-hidden="true" />
          <div className="flex flex-col gap-gutter-xs">
            <h2 className="font-title text-title-md text-on-warning-container">
              {status.unreadablePages.length > 0
                ? `Page ${status.unreadablePages.map((p) => p.pageNumber).join(", ")} could not be reliably extracted`
                : "Completed with verification warnings"}
            </h2>
            <p className="font-body text-body-md text-on-warning-container text-pretty">
              {status.statusDescription} Policy Reader has not marked this document as fully verified.
            </p>
          </div>
        </section>
      )}

      {isFailed && (
        <section
          aria-label="Processing error"
          className="rounded-md bg-light-error-container border border-light-outline-variant p-gutter-lg flex items-start justify-between flex-wrap gap-gutter-md"
        >
          <div className="flex items-start gap-gutter-md">
            <XCircle className="w-5 h-5 text-light-on-error-container shrink-0 mt-0.5" aria-hidden="true" />
            <div className="flex flex-col gap-gutter-xs">
              <h2 className="font-title text-title-md text-light-on-error-container">
                Processing failed
              </h2>
              <p className="font-body text-body-md text-light-on-error-container">
                {status.processingErrors[0] || status.statusDescription}
              </p>
            </div>
          </div>
          <Link href="/upload">
            <Button variant="outline" size="sm">
              Re-upload file
            </Button>
          </Link>
        </section>
      )}

      {/* Progress Bar & Action Strip */}
      <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
        <div className="flex flex-wrap items-center justify-between gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <span className="font-mono text-mono-sm text-light-on-surface-variant uppercase">
              Current Stage: {status.currentStage.replace("_", " ")}
            </span>
            <p className="font-body text-body-md text-light-on-surface">
              {status.statusDescription}
            </p>
          </div>
          <div className="flex items-center gap-gutter-sm">
            {onRefresh && (
              <Button variant="outline" size="sm" onClick={onRefresh}>
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Refresh status</span>
              </Button>
            )}
            {canOpenAnalysis && onOpenAnalysis && (
              <Button size="sm" onClick={onOpenAnalysis}>
                {hasWarnings ? "Open Partial Analysis" : "Open Analysis Workspace"}
              </Button>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-gutter-xs">
          <div className="w-full h-2 rounded-full bg-light-surface-container overflow-hidden">
            <div
              className={`h-full transition-all duration-300 ${
                isFailed
                  ? "bg-light-error"
                  : hasWarnings
                    ? "bg-warning"
                    : "bg-success"
              }`}
              style={{ width: `${status.progressPercent}%` }}
            />
          </div>
          <div className="flex items-center justify-between font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
            <span>{status.progressPercent}% PIPELINE PROGRESS</span>
            <span>
              {status.processedPages} / {status.totalPages} PAGES PROCESSED
            </span>
          </div>
        </div>
      </section>

      {/* Overall Progress & Coverage Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
        {/* Left: 8-Stage Processing Pipeline */}
        <section
          aria-label="Processing pipeline stages"
          className="lg:col-span-7 rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md"
        >
          <div className="flex items-center justify-between gap-gutter-md border-b border-light-outline-variant pb-gutter-sm">
            <h2 className="font-title text-title-lg text-light-on-surface">Processing Pipeline</h2>
            <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
              {completedStages} OF {status.stages.length} STAGES VERIFIED
            </span>
          </div>

          <div className="flex flex-col gap-gutter-md">
            {status.stages.map((stage, idx) => {
              const iconEl =
                stage.status === "completed" ? (
                  <span className="w-7 h-7 rounded-full bg-success-container text-on-success-container inline-flex items-center justify-center shrink-0">
                    <Check className="w-4 h-4" aria-hidden="true" />
                  </span>
                ) : stage.status === "warning" ? (
                  <span className="w-7 h-7 rounded-full bg-warning-container text-on-warning-container inline-flex items-center justify-center shrink-0">
                    <AlertTriangle className="w-4 h-4" aria-hidden="true" />
                  </span>
                ) : stage.status === "failed" ? (
                  <span className="w-7 h-7 rounded-full bg-light-error-container text-light-on-error-container inline-flex items-center justify-center shrink-0">
                    <XCircle className="w-4 h-4" aria-hidden="true" />
                  </span>
                ) : stage.status === "in_progress" ? (
                  <span className="w-7 h-7 rounded-full bg-info-container text-on-info-container inline-flex items-center justify-center shrink-0">
                    <Clock className="w-4 h-4 pulse-subtle" aria-hidden="true" />
                  </span>
                ) : (
                  <span className="w-7 h-7 rounded-full bg-light-surface-container text-light-on-surface-variant inline-flex items-center justify-center shrink-0 font-mono text-mono-xs">
                    {idx + 1}
                  </span>
                );

              const badgeColor =
                stage.status === "completed"
                  ? "text-success"
                  : stage.status === "warning"
                    ? "text-warning"
                    : stage.status === "failed"
                      ? "text-light-error"
                      : stage.status === "in_progress"
                        ? "text-info"
                        : "text-light-on-surface-variant";

              return (
                <div key={stage.stage} className="flex items-start gap-gutter-md">
                  {iconEl}
                  <div className="flex-1 flex flex-col gap-gutter-xs min-w-0">
                    <div className="flex items-center justify-between gap-gutter-sm flex-wrap">
                      <span className="font-title text-title-md text-light-on-surface">
                        {idx + 1}. {stage.label}
                      </span>
                      <span className={`font-mono text-mono-sm uppercase ${badgeColor}`}>
                        {stage.status.replace("_", " ")}
                      </span>
                    </div>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      {stage.detail}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Right: Document Coverage Report */}
        <section
          aria-label="Document coverage report"
          className="lg:col-span-5 rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md"
        >
          <div className="border-b border-light-outline-variant pb-gutter-sm flex flex-col gap-gutter-xs">
            <span className="font-mono text-mono-sm text-light-on-surface-variant">
              COVERAGE AUDIT
            </span>
            <h2 className="font-title text-title-lg text-light-on-surface">
              Document Coverage Report
            </h2>
          </div>

          <dl className="divide-y divide-light-outline-variant">
            <div className="py-gutter-sm flex items-center justify-between gap-gutter-md">
              <dt className="font-body text-body-sm text-light-on-surface-variant">Case ID</dt>
              <dd className="font-mono text-mono-sm text-light-on-surface">{document.caseId}</dd>
            </div>
            <div className="py-gutter-sm flex items-center justify-between gap-gutter-md">
              <dt className="font-body text-body-sm text-light-on-surface-variant">Total pages</dt>
              <dd className="font-title text-title-md text-light-on-surface tabular-nums">
                {status.totalPages}
              </dd>
            </div>
            <div className="py-gutter-sm flex items-center justify-between gap-gutter-md">
              <dt className="font-body text-body-sm text-light-on-surface-variant">
                Successfully extracted pages
              </dt>
              <dd className="font-title text-title-md text-light-on-surface tabular-nums">
                {status.processedPages} / {status.totalPages}
              </dd>
            </div>
            <div className="py-gutter-sm flex items-center justify-between gap-gutter-md">
              <dt className="font-body text-body-sm text-light-on-surface-variant">
                Sections identified
              </dt>
              <dd className="font-title text-title-md text-light-on-surface tabular-nums">
                {status.sectionsIdentified}
              </dd>
            </div>
            <div className="py-gutter-sm flex items-center justify-between gap-gutter-md">
              <dt className="font-body text-body-sm text-light-on-surface-variant">
                Tables identified
              </dt>
              <dd className="font-title text-title-md text-light-on-surface tabular-nums">
                {status.tablesIdentified}
              </dd>
            </div>
            <div className="py-gutter-sm flex items-center justify-between gap-gutter-md">
              <dt className="font-body text-body-sm text-light-on-surface-variant">
                Unreadable pages
              </dt>
              <dd
                className={`font-label text-label-lg ${
                  status.unreadablePages.length > 0 ? "text-light-error" : "text-success"
                }`}
              >
                {status.unreadablePages.length > 0
                  ? status.unreadablePages
                      .map(
                        (p) =>
                          `Page ${p.pageNumber}${p.ocrConfidence ? ` (${p.ocrConfidence}% OCR)` : ""}`
                      )
                      .join(", ")
                  : "None"}
              </dd>
            </div>
            <div className="py-gutter-sm flex items-center justify-between gap-gutter-md">
              <dt className="font-body text-body-sm text-light-on-surface-variant">
                Verification status
              </dt>
              <dd
                className={`font-label text-label-lg capitalize ${
                  status.verificationStatus === "verified"
                    ? "text-success"
                    : status.verificationStatus === "failed"
                      ? "text-light-error"
                      : "text-warning"
                }`}
              >
                {status.verificationStatus.replace("_", " ")}
              </dd>
            </div>
          </dl>

          {status.unreadablePages.length > 0 && (
            <div className="rounded-sm bg-light-surface-container-low border border-light-outline-variant p-gutter-sm flex items-start gap-gutter-sm">
              <FileWarning className="w-4 h-4 text-warning shrink-0 mt-0.5" aria-hidden="true" />
              <p className="font-body text-body-sm text-light-on-surface-variant">
                {status.unreadablePages[0].reason}
              </p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
