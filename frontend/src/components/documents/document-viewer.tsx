"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Download,
  Maximize2,
  Search,
  Sparkles,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { DocumentClause, DocumentRecord } from "@/types/policy-reader";

interface DocumentViewerProps {
  document: DocumentRecord;
  activePage: number;
  highlightedClauseId?: string | null;
  onPageChange: (page: number) => void;
  onSelectClauseForExplanation: (clause: DocumentClause) => void;
}

export function DocumentViewer({
  document: doc,
  activePage,
  highlightedClauseId,
  onPageChange,
  onSelectClauseForExplanation,
}: DocumentViewerProps) {
  const [zoom, setZoom] = useState<number>(100);
  const [fitWidth, setFitWidth] = useState<boolean>(false);
  const [searchTerm, setSearchTerm] = useState<string>("");
  const [viewMode, setViewMode] = useState<"extracted" | "pdf">("extracted");
  const [scrollMode, setScrollMode] = useState<"single" | "all">("single");
  const [pdfRenderError, setPdfRenderError] = useState<string>("");
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pageContainerRef = useRef<HTMLDivElement>(null);

  const totalPages = Math.max(1, doc.pageCount || doc.pages.length || 1);
  const currentPageData = useMemo(
    () => doc.pages.find((p) => p.pageNumber === activePage) ?? doc.pages[0],
    [doc.pages, activePage]
  );

  // Search matches across all pages of THIS document only
  const searchMatches = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return [];
    const matches: Array<{ pageNumber: number; clauseId?: string; snippet: string }> = [];
    for (const page of doc.pages) {
      if (page.rawText.toLowerCase().includes(q)) {
        matches.push({ pageNumber: page.pageNumber, snippet: page.rawText.slice(0, 100) });
      } else {
        const clause = page.clauses.find((c) => c.text.toLowerCase().includes(q));
        if (clause) {
          matches.push({
            pageNumber: page.pageNumber,
            clauseId: clause.id,
            snippet: clause.text.slice(0, 100),
          });
        }
      }
    }
    return matches;
  }, [doc.pages, searchTerm]);

  // Scroll highlighted clause into view when highlightedClauseId changes
  useEffect(() => {
    if (!highlightedClauseId) return;
    const el = window.document.getElementById(`viewer-${highlightedClauseId}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [highlightedClauseId, activePage, scrollMode]);

  // Optional PDF.js canvas rendering when user uploaded an actual PDF in browser session
  useEffect(() => {
    if (viewMode !== "pdf" || !doc.localFileUrl) return;
    let cancelled = false;
    setPdfRenderError("");

    async function renderPdfPage() {
      try {
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjs.version}/pdf.worker.min.mjs`;
        const loadingTask = pdfjs.getDocument(doc.localFileUrl!);
        const pdf = await loadingTask.promise;
        const pageNum = Math.min(Math.max(1, activePage), pdf.numPages);
        const page = await pdf.getPage(pageNum);
        if (cancelled || !canvasRef.current) return;

        const scale = fitWidth ? 1.25 : zoom / 100;
        const viewport = page.getViewport({ scale });
        const canvas = canvasRef.current;
        const context = canvas.getContext("2d");
        if (!context) return;

        canvas.height = viewport.height;
        canvas.width = viewport.width;
        await page.render({ canvasContext: context, viewport }).promise;
      } catch (err) {
        if (!cancelled) {
          setPdfRenderError(
            err instanceof Error ? err.message : "Could not render PDF page in browser canvas."
          );
        }
      }
    }

    renderPdfPage();
    return () => {
      cancelled = true;
    };
  }, [viewMode, doc.localFileUrl, activePage, zoom, fitWidth]);

  const handleDownloadOriginal = () => {
    if (doc.localFileUrl) {
      const a = window.document.createElement("a");
      a.href = doc.localFileUrl;
      a.download = doc.fileName;
      a.click();
      return;
    }
    const textContent = doc.pages
      .map((p) => `--- PAGE ${p.pageNumber} (${p.sectionLabel}) ---\n${p.clauses.map((c) => `${c.clauseNumber}: ${c.text}`).join("\n\n") || p.rawText}`)
      .join("\n\n");
    const blob = new Blob([textContent || doc.title], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = window.document.createElement("a");
    a.href = url;
    a.download = `${doc.title.replace(/\.[^.]+$/, "")}_extracted.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const renderHighlightableText = (text: string) => {
    const q = searchTerm.trim();
    if (!q) return text;
    const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const parts = text.split(new RegExp(`(${escaped})`, "gi"));
    return parts.map((part, idx) =>
      part.toLowerCase() === q.toLowerCase() ? (
        <mark key={idx} className="bg-warning-container text-on-warning-container px-0.5 rounded-sm">
          {part}
        </mark>
      ) : (
        part
      )
    );
  };

  const pagesToRender = scrollMode === "all" ? doc.pages : currentPageData ? [currentPageData] : [];

  return (
    <section
      aria-label="Original document viewer"
      className="flex flex-col bg-light-surface-container-low h-full min-h-0 dark:bg-dark-surface-container"
    >
      {/* Viewer Controls */}
      <div className="px-gutter-md lg:px-gutter-lg py-gutter-sm border-b border-light-outline-variant bg-light-surface flex flex-wrap items-center justify-between gap-gutter-sm dark:bg-dark-surface-container-low dark:border-dark-outline-variant">
        <div className="flex items-center gap-gutter-xs">
          <button
            type="button"
            disabled={activePage <= 1}
            onClick={() => onPageChange(Math.max(1, activePage - 1))}
            aria-label="Previous page"
            className="inline-flex items-center justify-center w-8 h-8 rounded-full border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container disabled:opacity-40"
          >
            <ChevronLeft className="w-4 h-4" aria-hidden="true" />
          </button>
          <span className="font-mono text-mono-sm text-light-on-surface px-gutter-xs tabular-nums dark:text-dark-on-surface">
            PAGE {activePage} / {totalPages}
          </span>
          <button
            type="button"
            disabled={activePage >= totalPages}
            onClick={() => onPageChange(Math.min(totalPages, activePage + 1))}
            aria-label="Next page"
            className="inline-flex items-center justify-center w-8 h-8 rounded-full border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container disabled:opacity-40"
          >
            <ChevronRight className="w-4 h-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => setScrollMode((m) => (m === "single" ? "all" : "single"))}
            className="ml-1 px-gutter-sm py-1 rounded-full border border-light-outline-variant bg-light-surface-container-lowest font-mono text-mono-xs text-light-on-surface-variant hover:text-light-on-surface"
          >
            {scrollMode === "single" ? "All pages" : "Single page"}
          </button>
        </div>

        <div className="flex items-center gap-gutter-xs flex-wrap">
          <div className="relative">
            <Search
              className="w-3.5 h-3.5 text-light-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search in document..."
              aria-label="Search within document"
              className="w-40 sm:w-48 pl-8 pr-3 py-1 rounded-full border border-light-outline-variant bg-light-surface-container-lowest text-body-sm text-light-on-surface placeholder:text-light-on-surface-variant focus:outline-none focus:border-light-primary"
            />
          </div>

          <button
            type="button"
            onClick={() => {
              setFitWidth(false);
              setZoom((z) => Math.max(75, z - 15));
            }}
            aria-label="Zoom out"
            className="inline-flex items-center justify-center w-8 h-8 rounded-full border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container"
          >
            <ZoomOut className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums min-w-[3rem] text-center">
            {fitWidth ? "FIT" : `${zoom}%`}
          </span>
          <button
            type="button"
            onClick={() => {
              setFitWidth(false);
              setZoom((z) => Math.min(160, z + 15));
            }}
            aria-label="Zoom in"
            className="inline-flex items-center justify-center w-8 h-8 rounded-full border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container"
          >
            <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setFitWidth((f) => !f)}
            aria-label="Fit to width"
            title="Fit to width"
            className={`inline-flex items-center justify-center w-8 h-8 rounded-full border border-light-outline-variant ${
              fitWidth
                ? "bg-light-secondary-container text-light-on-secondary-container"
                : "bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container"
            }`}
          >
            <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
          </button>

          {doc.localFileUrl && (
            <button
              type="button"
              onClick={() => setViewMode((v) => (v === "extracted" ? "pdf" : "extracted"))}
              className="px-gutter-sm py-1 rounded-full border border-light-outline-variant bg-light-surface-container-lowest font-mono text-mono-xs text-light-primary"
            >
              {viewMode === "extracted" ? "PDF Canvas" : "Extracted Text"}
            </button>
          )}

          <button
            type="button"
            onClick={handleDownloadOriginal}
            aria-label="Download original document"
            title="Download document"
            className="inline-flex items-center justify-center w-8 h-8 rounded-full border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Search Matches Jump Strip */}
      {searchTerm.trim() && (
        <div className="px-gutter-lg py-gutter-xs border-b border-light-outline-variant bg-light-surface-container-lowest flex items-center justify-between gap-gutter-sm flex-wrap">
          <span className="font-mono text-mono-sm text-light-on-surface-variant">
            {searchMatches.length} {searchMatches.length === 1 ? "PAGE MATCH" : "PAGE MATCHES"} FOR &ldquo;{searchTerm.trim()}&rdquo;
          </span>
          {searchMatches.length > 0 && (
            <div className="flex items-center gap-gutter-xs flex-wrap">
              {searchMatches.slice(0, 6).map((m) => (
                <button
                  key={m.pageNumber}
                  type="button"
                  onClick={() => onPageChange(m.pageNumber)}
                  className={`px-gutter-sm py-0.5 rounded-full font-mono text-mono-xs border ${
                    m.pageNumber === activePage
                      ? "bg-light-primary text-light-on-primary border-light-primary"
                      : "bg-light-surface-container-low text-light-on-surface border-light-outline-variant"
                  }`}
                >
                  Page {m.pageNumber}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Document Page Canvas */}
      <div
        ref={pageContainerRef}
        className="p-gutter-md lg:p-gutter-lg flex-1 overflow-y-auto panel-scroll flex flex-col gap-gutter-lg"
      >
        {viewMode === "pdf" && doc.localFileUrl ? (
          <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-md flex flex-col items-center gap-gutter-md">
            {pdfRenderError ? (
              <p className="font-body text-body-sm text-light-error">{pdfRenderError}</p>
            ) : (
              <canvas ref={canvasRef} className="max-w-full h-auto border border-light-outline-variant" />
            )}
          </div>
        ) : pagesToRender.length === 0 ? (
          <article className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-xl text-center">
            <p className="font-body text-body-md text-light-on-surface-variant">
              No extracted readable pages are available for this document.
            </p>
          </article>
        ) : (
          pagesToRender.map((page) => (
            <article
              key={page.pageNumber}
              style={{
                fontSize: fitWidth ? "100%" : `${zoom}%`,
              }}
              className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg lg:p-gutter-xl flex flex-col gap-gutter-md dark:bg-dark-surface-container-lowest dark:border-dark-outline-variant"
            >
              <header className="flex items-center justify-between border-b border-light-outline-variant pb-gutter-sm gap-gutter-sm flex-wrap">
                <span className="font-mono text-mono-sm text-light-on-surface-variant">
                  ORIGINAL EXTRACTED TEXT · PAGE {page.pageNumber}
                </span>
                <div className="flex items-center gap-gutter-sm">
                  {page.isUnreadable && (
                    <Badge variant="warning">
                      <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                      <span>OCR {page.ocrConfidence ?? 0}%</span>
                    </Badge>
                  )}
                  <span className="font-mono text-mono-sm text-light-primary">
                    {page.sectionLabel}
                  </span>
                </div>
              </header>

              {page.heading && (
                <h2 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
                  {page.heading}
                </h2>
              )}

              {page.isUnreadable && page.unreadableReason && (
                <div className="rounded-sm bg-warning-container border border-light-outline-variant p-gutter-md flex items-start gap-gutter-sm">
                  <AlertTriangle className="w-4 h-4 text-on-warning-container shrink-0 mt-0.5" aria-hidden="true" />
                  <p className="font-body text-body-sm text-on-warning-container">
                    {page.unreadableReason}
                  </p>
                </div>
              )}

              {page.clauses.length > 0 ? (
                <div className="flex flex-col gap-gutter-md">
                  {page.clauses.map((clause) => {
                    const isHighlighted = highlightedClauseId === clause.id;
                    return (
                      <div
                        key={clause.id}
                        id={`viewer-${clause.id}`}
                        className={`rounded-sm p-gutter-md flex flex-col gap-gutter-xs transition-colors ${
                          isHighlighted
                            ? "bg-light-secondary-container border border-light-primary-container"
                            : "hover:bg-light-surface-container-low border border-transparent"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-gutter-sm flex-wrap">
                          <span
                            className={`font-mono text-mono-sm ${
                              isHighlighted
                                ? "text-light-on-secondary-container"
                                : "text-light-on-surface-variant"
                            }`}
                          >
                            CLAUSE {clause.clauseNumber}
                            {clause.heading ? ` · ${clause.heading.toUpperCase()}` : ""}
                            {isHighlighted ? " · HIGHLIGHTED SOURCE" : ""}
                          </span>
                          <button
                            type="button"
                            onClick={() => onSelectClauseForExplanation(clause)}
                            className="inline-flex items-center gap-gutter-xs px-gutter-sm py-0.5 rounded-full border border-light-outline-variant bg-light-surface-container-lowest font-label text-label-md text-light-primary hover:bg-light-secondary-container"
                          >
                            <Sparkles className="w-3 h-3" aria-hidden="true" />
                            <span>Explain clause</span>
                          </button>
                        </div>
                        <p
                          className={`font-body text-body-md text-pretty ${
                            isHighlighted
                              ? "text-light-on-secondary-container"
                              : "text-light-on-surface dark:text-dark-on-surface"
                          }`}
                        >
                          {renderHighlightableText(clause.text)}
                        </p>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="font-body text-body-md text-light-on-surface whitespace-pre-wrap">
                  {renderHighlightableText(page.rawText)}
                </p>
              )}
            </article>
          ))
        )}
      </div>
    </section>
  );
}
