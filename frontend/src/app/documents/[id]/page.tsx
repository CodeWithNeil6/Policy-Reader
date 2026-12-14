"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Columns2,
  FileDown,
} from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { DocumentStatusBadge } from "@/components/documents/status-badge";
import { ProcessingStatusView } from "@/components/documents/processing-status-view";
import { DocumentViewer } from "@/components/documents/document-viewer";
import { ClauseExplanationModal } from "@/components/documents/clause-explanation-modal";
import { OverviewTab } from "@/components/analysis/overview-tab";
import { ImportantPointsTab } from "@/components/analysis/important-points-tab";
import { RiskAnalysisTab } from "@/components/analysis/risk-analysis-tab";
import { SmartExtractionTab } from "@/components/analysis/smart-extraction-tab";
import { AiChatTab } from "@/components/chat/ai-chat-tab";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/auth-context";
import {
  extractCustomInformation,
  generateReport,
  getAnalysisReport,
  getChatHistory,
  getDocumentById,
  getExtractedFields,
  getFindings,
  getProcessingStatus,
  sendChatMessage,
  triggerDocumentAnalysis,
} from "@/lib/api";
import { downloadReportAsPrintableHtml } from "@/lib/report-export";
import { formatDateShort, isProcessingStatus } from "@/lib/utils";
import type {
  AnalysisFinding,
  ChatMessage,
  DocumentClause,
  DocumentOverview,
  DocumentRecord,
  ExtractedFieldItem,
  ProcessingStatus,
} from "@/types/policy-reader";

type AnalysisTabKey = "overview" | "points" | "risks" | "extraction" | "chat";
type MobileViewTab = "document" | "analysis" | "chat";

export default function DocumentWorkspacePage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();
  const documentId = params?.id ?? "";
  const { session, isLoading: authLoading, isDemoMode } = useAuth();

  const [doc, setDoc] = useState<DocumentRecord | null>(null);
  const [processingStatus, setProcessingStatus] = useState<ProcessingStatus | null>(null);
  const [overview, setOverview] = useState<DocumentOverview | null>(null);
  const [findings, setFindings] = useState<AnalysisFinding[]>([]);
  const [extractedFields, setExtractedFields] = useState<ExtractedFieldItem[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const [showPipelineView, setShowPipelineView] = useState(
    searchParams.get("view") === "status"
  );
  const [activeTab, setActiveTab] = useState<AnalysisTabKey>("risks");
  const [mobileTab, setMobileTab] = useState<MobileViewTab>("analysis");
  const [splitRatio, setSplitRatio] = useState<"balanced" | "wide-doc" | "wide-analysis">(
    "balanced"
  );
  const [activePage, setActivePage] = useState<number>(1);
  const [highlightedClauseId, setHighlightedClauseId] = useState<string | null>(null);
  const [explainTargetClause, setExplainTargetClause] = useState<DocumentClause | null>(null);
  const [prefilledChatPrompt, setPrefilledChatPrompt] = useState<string>("");
  const [exportingReport, setExportingReport] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState("");

  const loadWorkspaceData = useCallback(async () => {
    if (!documentId || authLoading) return;
    if (!isDemoMode && !session?.accessToken) {
      setLoading(false);
      router.push("/login");
      return;
    }
    setLoading(true);
    setLoadError("");
    try {
      const [docRes, statusRes, overviewRes, findingsRes, extractedRes, chatRes] =
        await Promise.all([
          getDocumentById(documentId, session?.accessToken),
          getProcessingStatus(documentId, { token: session?.accessToken }),
          getAnalysisReport(documentId, session?.accessToken),
          getFindings(documentId, session?.accessToken),
          getExtractedFields(documentId, session?.accessToken),
          getChatHistory(documentId, session?.accessToken),
        ]);

      if (!docRes) {
        setLoadError("Document not found in your workspace.");
        return;
      }

      setDoc(docRes);
      setProcessingStatus(statusRes);
      setOverview(overviewRes);
      setFindings(findingsRes);
      setExtractedFields(extractedRes);
      setChatMessages(chatRes);

      // Default to page 5 on the sample commercial lease so Clause 8.1 highlight matches Stitch, or page 1 otherwise
      if (docRes.id === "doc-pr-8841") {
        setActivePage(5);
        setHighlightedClauseId("clause-8-1");
        setActiveTab("risks");
      } else {
        setActivePage(1);
        setHighlightedClauseId(null);
      }

      if (
        isProcessingStatus(docRes.status) ||
        docRes.status === "failed" ||
        searchParams.get("view") === "status"
      ) {
        setShowPipelineView(true);
      }
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Failed to load document workspace.");
    } finally {
      setLoading(false);
    }
  }, [documentId, authLoading, isDemoMode, session?.accessToken, searchParams, router]);

  useEffect(() => {
    loadWorkspaceData();
  }, [loadWorkspaceData]);

  // Poll processing pipeline while active
  useEffect(() => {
    if (!processingStatus || !isProcessingStatus(processingStatus.overallStatus)) {
      return;
    }
    const timer = setInterval(async () => {
      try {
        const nextStatus = await getProcessingStatus(documentId, {
          advanceDemoStep: isDemoMode,
          token: session?.accessToken,
        });
        if (nextStatus) {
          setProcessingStatus(nextStatus);
          if (!isProcessingStatus(nextStatus.overallStatus)) {
            const [updatedDoc, updatedOv, updatedFindings] = await Promise.all([
              getDocumentById(documentId, session?.accessToken),
              getAnalysisReport(documentId, session?.accessToken),
              getFindings(documentId, session?.accessToken),
            ]);
            if (updatedDoc) setDoc(updatedDoc);
            if (updatedOv) setOverview(updatedOv);
            setFindings(updatedFindings);
          }
        }
      } catch {
        // Keep polling on transient error
      }
    }, 1500);
    return () => clearInterval(timer);
  }, [processingStatus, documentId, isDemoMode, session?.accessToken]);

  const handleJumpToSource = useCallback((pageNumber: number, clauseId?: string) => {
    setActivePage(pageNumber);
    setHighlightedClauseId(clauseId ?? null);
    setShowPipelineView(false);
    setMobileTab("document");
  }, []);

  const handleAskAboutClause = useCallback((finding: AnalysisFinding) => {
    setPrefilledChatPrompt(
      `Explain ${finding.clauseReference} ("${finding.title}") on Page ${finding.pageNumber} and what I should clarify before signing.`
    );
    setActiveTab("chat");
    setMobileTab("chat");
  }, []);

  const handleCustomExtract = async (query: string) => {
    const newItem = await extractCustomInformation(documentId, query, session?.accessToken);
    setExtractedFields((prev) => [...prev, newItem]);
  };

  const handleSendChat = async (question: string) => {
    // Optimistically show user message while preserving strict single-document scope
    const tempUserMsg: ChatMessage = {
      id: `temp-u-${Date.now()}`,
      documentId,
      role: "user",
      content: question,
      createdAt: new Date().toISOString(),
    };
    setChatMessages((prev) => [...prev, tempUserMsg]);

    try {
      await sendChatMessage(documentId, question, session?.accessToken);
      const updatedHistory = await getChatHistory(documentId, session?.accessToken);
      setChatMessages(updatedHistory);
    } catch (err) {
      setChatMessages((prev) => prev.filter((m) => m.id !== tempUserMsg.id));
      throw err;
    }
  };

  const handleExportReport = async () => {
    if (!doc) return;
    setExportingReport(true);
    try {
      const report = await generateReport(doc.id, session?.accessToken);
      downloadReportAsPrintableHtml(report);
    } finally {
      setExportingReport(false);
    }
  };

  const highRiskCount = findings.filter((f) => f.priority === "high").length;

  const leftColClass =
    splitRatio === "wide-doc"
      ? "lg:col-span-7"
      : splitRatio === "wide-analysis"
        ? "lg:col-span-5"
        : "lg:col-span-6";
  const rightColClass =
    splitRatio === "wide-doc"
      ? "lg:col-span-5"
      : splitRatio === "wide-analysis"
        ? "lg:col-span-7"
        : "lg:col-span-6";

  const renderAnalysisTabsContent = () => (
    <>
      {activeTab === "overview" && <OverviewTab overview={overview} />}
      {activeTab === "points" && (
        <ImportantPointsTab findings={findings} onJumpToSource={handleJumpToSource} />
      )}
      {activeTab === "risks" && (
        <RiskAnalysisTab
          findings={findings}
          onJumpToSource={handleJumpToSource}
          onAskAboutClause={handleAskAboutClause}
        />
      )}
      {activeTab === "extraction" && (
        <SmartExtractionTab
          category={doc?.category ?? "Other"}
          fields={extractedFields}
          onExtractCustom={handleCustomExtract}
          onJumpToSource={handleJumpToSource}
        />
      )}
      {activeTab === "chat" && (
        <AiChatTab
          documentTitle={doc?.title ?? ""}
          messages={chatMessages}
          prefilledPrompt={prefilledChatPrompt}
          onClearPrefill={() => setPrefilledChatPrompt("")}
          onSendMessage={handleSendChat}
          onJumpToCitation={handleJumpToSource}
        />
      )}
    </>
  );

  return (
    <AppShell
      title={doc?.title || "Document Analysis Workspace"}
      subtitle={
        doc
          ? `${doc.category.toUpperCase()} · CASE ID: ${doc.caseId} · ANALYSED ${formatDateShort(doc.lastAnalyzedAt)}`
          : undefined
      }
      breadcrumbs={[
        { label: "My Documents", href: "/documents" },
        { label: doc?.caseId || documentId },
      ]}
      headerActions={
        doc && (
          <div className="flex items-center gap-gutter-xs flex-wrap">
            <DocumentStatusBadge
              status={doc.status}
              processedPages={doc.processedPages}
              pageCount={doc.pageCount}
            />
            {processingStatus && (
              <Button
                variant={showPipelineView ? "secondary" : "outline"}
                size="sm"
                onClick={() => setShowPipelineView((v) => !v)}
              >
                <Activity className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{showPipelineView ? "Analysis Workspace" : "Pipeline Status"}</span>
              </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              disabled={analyzing}
              onClick={async () => {
                setAnalyzing(true);
                setAnalysisError("");
                try {
                  const [updatedOv, updatedFindings, updatedExtracted] = await Promise.all([
                    triggerDocumentAnalysis(doc.id, true, session?.accessToken),
                    getFindings(doc.id, session?.accessToken),
                    getExtractedFields(doc.id, session?.accessToken),
                  ]);
                  setOverview(updatedOv);
                  setFindings(updatedFindings);
                  setExtractedFields(updatedExtracted);
                } catch (err) {
                  setAnalysisError(err instanceof Error ? err.message : "Analysis failed.");
                } finally {
                  setAnalyzing(false);
                }
              }}
            >
              <span>{analyzing ? "Analysing..." : "Run AI Analysis"}</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={exportingReport || !overview}
              onClick={handleExportReport}
            >
              <FileDown className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{exportingReport ? "Preparing..." : "Export PDF Report"}</span>
            </Button>
          </div>
        )
      }
    >
      {loading ? (
        <div className="p-gutter-xl text-center">
          <p className="font-body text-body-md text-light-on-surface-variant">
            Loading document analysis workspace...
          </p>
        </div>
      ) : loadError || !doc ? (
        <div className="p-gutter-xl max-w-xl mx-auto text-center flex flex-col items-center gap-gutter-md">
          <p className="font-title text-title-md text-light-error">
            {loadError || "Document could not be loaded."}
          </p>
          <Link href="/documents">
            <Button variant="outline" size="sm">
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span>Back to My Documents</span>
            </Button>
          </Link>
        </div>
      ) : showPipelineView && processingStatus ? (
        <ProcessingStatusView
          document={doc}
          status={processingStatus}
          onRefresh={() =>
            getProcessingStatus(doc.id, {
              advanceDemoStep: isDemoMode,
              token: session?.accessToken,
            }).then((s) => s && setProcessingStatus(s))
          }
          onOpenAnalysis={() => setShowPipelineView(false)}
        />
      ) : (
        <div className="flex-1 flex flex-col min-h-0">
          {analysisError && (
            <div className="px-gutter-lg py-gutter-xs bg-light-error-container border-b border-light-outline-variant text-light-on-error-container font-body text-body-sm">
              {analysisError}
            </div>
          )}

          {/* Partial Coverage Warning Bar when applicable */}
          {doc.status === "completed_with_warnings" && doc.warningSummary && (
            <div className="px-gutter-lg py-gutter-xs bg-warning-container border-b border-light-outline-variant flex items-center justify-between gap-gutter-sm flex-wrap">
              <div className="flex items-center gap-gutter-xs text-on-warning-container">
                <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="font-body text-body-sm">
                  <strong>Partial Coverage Warning:</strong> {doc.warningSummary}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowPipelineView(true)}
                className="font-label text-label-md text-on-warning-container underline"
              >
                Inspect Coverage Audit
              </button>
            </div>
          )}

          {/* MOBILE TOP-LEVEL TABS (Document | Analysis | Chat) */}
          <div className="lg:hidden border-b border-light-outline-variant bg-light-surface-container-low px-gutter-md py-gutter-xs flex items-center gap-gutter-xs">
            {(
              [
                { key: "document", label: "Document" },
                { key: "analysis", label: "Analysis" },
                { key: "chat", label: "Chat" },
              ] as const
            ).map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => {
                  setMobileTab(t.key);
                  if (t.key === "chat") setActiveTab("chat");
                  if (t.key === "analysis" && activeTab === "chat") setActiveTab("risks");
                }}
                className={`flex-1 py-gutter-xs rounded-full font-label text-label-md transition-colors ${
                  mobileTab === t.key
                    ? "bg-light-primary text-light-on-primary"
                    : "text-light-on-surface-variant"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* MOBILE CONTENT */}
          <div className="lg:hidden flex-1 flex flex-col min-h-0">
            {mobileTab === "document" && (
              <DocumentViewer
                document={doc}
                activePage={activePage}
                highlightedClauseId={highlightedClauseId}
                onPageChange={setActivePage}
                onSelectClauseForExplanation={setExplainTargetClause}
              />
            )}

            {mobileTab === "analysis" && (
              <div className="flex-1 flex flex-col">
                <div
                  role="tablist"
                  aria-label="Analysis sections"
                  className="px-gutter-md pt-gutter-sm flex items-center gap-gutter-md border-b border-light-outline-variant overflow-x-auto"
                >
                  {(
                    [
                      { key: "overview", label: "Overview" },
                      { key: "points", label: "Important Points" },
                      { key: "risks", label: "Risk Analysis", count: highRiskCount },
                      { key: "extraction", label: "Smart Extraction" },
                    ] as const
                  ).map((tab) => {
                    const selected = activeTab === tab.key;
                    return (
                      <button
                        key={tab.key}
                        role="tab"
                        aria-selected={selected}
                        onClick={() => setActiveTab(tab.key)}
                        className={`pb-gutter-sm border-b-2 font-label text-label-md whitespace-nowrap inline-flex items-center gap-gutter-xs ${
                          selected
                            ? "border-light-primary text-light-primary"
                            : "border-transparent text-light-on-surface-variant"
                        }`}
                      >
                        <span>{tab.label}</span>
                        {"count" in tab && tab.count > 0 && (
                          <Badge variant="numeric">{tab.count}</Badge>
                        )}
                      </button>
                    );
                  })}
                </div>
                <div className="flex-1 overflow-y-auto">{renderAnalysisTabsContent()}</div>
              </div>
            )}

            {mobileTab === "chat" && (
              <div className="flex-1 overflow-y-auto">
                <AiChatTab
                  documentTitle={doc.title}
                  messages={chatMessages}
                  prefilledPrompt={prefilledChatPrompt}
                  onClearPrefill={() => setPrefilledChatPrompt("")}
                  onSendMessage={handleSendChat}
                  onJumpToCitation={handleJumpToSource}
                />
              </div>
            )}
          </div>

          {/* DESKTOP TWO-PANEL SPLIT WORKSPACE */}
          <main className="hidden lg:grid lg:grid-cols-12 flex-1 min-h-0 lg:h-[calc(100vh-88px)]">
            {/* LEFT PANEL: Original Document Viewer */}
            <div
              className={`${leftColClass} border-r border-light-outline-variant min-h-0 flex flex-col overflow-hidden`}
            >
              <DocumentViewer
                document={doc}
                activePage={activePage}
                highlightedClauseId={highlightedClauseId}
                onPageChange={setActivePage}
                onSelectClauseForExplanation={setExplainTargetClause}
              />
            </div>

            {/* RIGHT PANEL: AI Analysis Tabs */}
            <section
              aria-label="AI analysis and findings"
              className={`${rightColClass} bg-light-surface min-h-0 flex flex-col overflow-hidden dark:bg-dark-surface`}
            >
              <div className="px-gutter-lg pt-gutter-sm flex items-center justify-between gap-gutter-sm border-b border-light-outline-variant dark:border-dark-outline-variant">
                <div
                  role="tablist"
                  aria-label="Analysis sections"
                  className="flex items-center gap-gutter-lg overflow-x-auto"
                >
                  {(
                    [
                      { key: "overview", label: "Overview" },
                      { key: "points", label: "Important Points" },
                      { key: "risks", label: "Risk Analysis", count: highRiskCount },
                      { key: "extraction", label: "Smart Extraction" },
                      { key: "chat", label: "Ask AI" },
                    ] as const
                  ).map((tab) => {
                    const selected = activeTab === tab.key;
                    return (
                      <button
                        key={tab.key}
                        role="tab"
                        id={`tab-${tab.key}`}
                        aria-selected={selected}
                        onClick={() => setActiveTab(tab.key)}
                        className={`pb-gutter-sm border-b-2 font-label text-label-lg whitespace-nowrap inline-flex items-center gap-gutter-xs transition-colors ${
                          selected
                            ? "border-light-primary text-light-primary dark:border-dark-primary dark:text-dark-primary"
                            : "border-transparent text-light-on-surface-variant hover:text-light-on-surface"
                        }`}
                      >
                        <span>{tab.label}</span>
                        {"count" in tab && tab.count > 0 && (
                          <Badge variant="numeric">{tab.count}</Badge>
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Responsive Panel Width Toggle */}
                <button
                  type="button"
                  onClick={() =>
                    setSplitRatio((r) =>
                      r === "balanced"
                        ? "wide-analysis"
                        : r === "wide-analysis"
                          ? "wide-doc"
                          : "balanced"
                    )
                  }
                  title="Cycle split panel width"
                  aria-label="Adjust panel widths"
                  className="mb-1.5 inline-flex items-center gap-gutter-xs px-gutter-sm py-1 rounded-full border border-light-outline-variant text-light-on-surface-variant hover:text-light-on-surface shrink-0"
                >
                  <Columns2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span className="font-mono text-mono-xs">
                    {splitRatio === "balanced"
                      ? "50/50"
                      : splitRatio === "wide-analysis"
                        ? "40/60"
                        : "60/40"}
                  </span>
                </button>
              </div>

              <div className="flex-1 overflow-y-auto panel-scroll">
                {renderAnalysisTabsContent()}
              </div>
            </section>
          </main>
        </div>
      )}

      {/* Clause Explanation Drawer / Modal */}
      <ClauseExplanationModal
        documentId={documentId}
        clause={explainTargetClause}
        onClose={() => setExplainTargetClause(null)}
      />
    </AppShell>
  );
}
