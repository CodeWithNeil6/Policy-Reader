import {
  DEMO_CHAT_HISTORY,
  DEMO_DOCUMENTS,
  DEMO_EXTRACTED_FIELDS,
  DEMO_FINDINGS,
  DEMO_OVERVIEWS,
  DEMO_PROCESSING_STATUS,
  DEMO_USER,
} from "@/lib/demo-data";
import { getInitials } from "@/lib/utils";
import type {
  AnalysisFinding,
  AnalysisReportExport,
  AuthSession,
  ChatMessage,
  ClauseActionType,
  ClauseExplanationResponse,
  DocumentCategory,
  DocumentOverview,
  DocumentPageContent,
  DocumentRecord,
  ExplanationLanguage,
  ExtractedFieldItem,
  ProcessingStageRecord,
  ProcessingStatus,
  UserProfile,
} from "@/types/policy-reader";

const STORAGE_KEYS = {
  SESSION: "pr_demo_session_v1",
  DOCUMENTS: "pr_demo_documents_v1",
  PROCESSING: "pr_demo_processing_v1",
  OVERVIEWS: "pr_demo_overviews_v1",
  FINDINGS: "pr_demo_findings_v1",
  EXTRACTED: "pr_demo_extracted_v1",
  CHAT: "pr_demo_chat_v1",
} as const;

function readStore<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeStore<T>(key: string, value: T): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore quota errors in demo storage
  }
}

function ensureDemoSeeded(): void {
  if (typeof window === "undefined") return;
  if (!window.localStorage.getItem(STORAGE_KEYS.DOCUMENTS)) {
    writeStore(STORAGE_KEYS.DOCUMENTS, DEMO_DOCUMENTS);
  }
  if (!window.localStorage.getItem(STORAGE_KEYS.PROCESSING)) {
    writeStore(STORAGE_KEYS.PROCESSING, DEMO_PROCESSING_STATUS);
  }
  if (!window.localStorage.getItem(STORAGE_KEYS.OVERVIEWS)) {
    writeStore(STORAGE_KEYS.OVERVIEWS, DEMO_OVERVIEWS);
  }
  if (!window.localStorage.getItem(STORAGE_KEYS.FINDINGS)) {
    writeStore(STORAGE_KEYS.FINDINGS, DEMO_FINDINGS);
  }
  if (!window.localStorage.getItem(STORAGE_KEYS.EXTRACTED)) {
    writeStore(STORAGE_KEYS.EXTRACTED, DEMO_EXTRACTED_FIELDS);
  }
  if (!window.localStorage.getItem(STORAGE_KEYS.CHAT)) {
    writeStore(STORAGE_KEYS.CHAT, DEMO_CHAT_HISTORY);
  }
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export const demoAdapter = {
  async registerUser(input: {
    fullName: string;
    email: string;
    password: string;
  }): Promise<AuthSession> {
    await delay(400);
    ensureDemoSeeded();
    const user: UserProfile = {
      ...DEMO_USER,
      id: `demo-user-${Date.now()}`,
      fullName: input.fullName.trim(),
      email: input.email.trim().toLowerCase(),
      initials: getInitials(input.fullName),
      createdAt: new Date().toISOString(),
      lastActiveAt: new Date().toISOString(),
    };
    const session: AuthSession = {
      user,
      accessToken: "demo-session-token",
      expiresAt: new Date(Date.now() + 7 * 86400_000).toISOString(),
      isDemo: true,
    };
    writeStore(STORAGE_KEYS.SESSION, session);
    return session;
  },

  async loginUser(input: { email: string; password: string }): Promise<AuthSession> {
    await delay(350);
    ensureDemoSeeded();
    const existing = readStore<AuthSession | null>(STORAGE_KEYS.SESSION, null);
    const email = input.email.trim().toLowerCase();
    const user: UserProfile =
      existing && existing.user.email === email
        ? { ...existing.user, lastActiveAt: new Date().toISOString() }
        : {
            ...DEMO_USER,
            email: email || DEMO_USER.email,
            fullName: email === DEMO_USER.email ? DEMO_USER.fullName : email.split("@")[0].replace(/[._-]/g, " "),
            initials: email === DEMO_USER.email ? DEMO_USER.initials : getInitials(email.split("@")[0]),
            lastActiveAt: new Date().toISOString(),
          };
    const session: AuthSession = {
      user,
      accessToken: "demo-session-token",
      expiresAt: new Date(Date.now() + 7 * 86400_000).toISOString(),
      isDemo: true,
    };
    writeStore(STORAGE_KEYS.SESSION, session);
    return session;
  },

  async logoutUser(): Promise<void> {
    await delay(150);
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(STORAGE_KEYS.SESSION);
    }
  },

  async getCurrentSession(): Promise<AuthSession | null> {
    ensureDemoSeeded();
    return readStore<AuthSession | null>(STORAGE_KEYS.SESSION, null);
  },

  async requestPasswordReset(email: string): Promise<{ message: string }> {
    await delay(350);
    return {
      message: `Demo mode: If ${email.trim().toLowerCase()} is registered, a password reset link would be dispatched via Supabase Auth.`,
    };
  },

  async updateUserProfile(updates: Partial<UserProfile>): Promise<UserProfile> {
    await delay(300);
    const session = readStore<AuthSession | null>(STORAGE_KEYS.SESSION, null);
    const baseUser = session?.user ?? DEMO_USER;
    const nextUser: UserProfile = {
      ...baseUser,
      ...updates,
      initials: updates.fullName ? getInitials(updates.fullName) : baseUser.initials,
      lastActiveAt: new Date().toISOString(),
    };
    if (session) {
      writeStore(STORAGE_KEYS.SESSION, { ...session, user: nextUser });
    }
    return nextUser;
  },

  async deleteUserAccount(): Promise<void> {
    await delay(400);
    if (typeof window !== "undefined") {
      Object.values(STORAGE_KEYS).forEach((k) => window.localStorage.removeItem(k));
    }
  },

  async getDocuments(): Promise<DocumentRecord[]> {
    ensureDemoSeeded();
    await delay(120);
    return readStore<DocumentRecord[]>(STORAGE_KEYS.DOCUMENTS, DEMO_DOCUMENTS);
  },

  async getDocumentById(id: string): Promise<DocumentRecord | null> {
    ensureDemoSeeded();
    await delay(100);
    const docs = readStore<DocumentRecord[]>(STORAGE_KEYS.DOCUMENTS, DEMO_DOCUMENTS);
    return docs.find((d) => d.id === id) ?? null;
  },

  async uploadDocument(input: {
    file?: File;
    pastedText?: string;
    title?: string;
    category?: DocumentCategory;
    onProgress?: (pct: number) => void;
  }): Promise<DocumentRecord> {
    ensureDemoSeeded();
    const id = `doc-pr-${Math.floor(1000 + Math.random() * 9000)}`;
    const caseId = `PR-${Math.floor(1000 + Math.random() * 8999)}`;

    for (const pct of [20, 45, 75, 100]) {
      input.onProgress?.(pct);
      await delay(140);
    }

    let rawText = input.pastedText?.trim() || "";
    let fileName = input.title?.trim() || "Pasted_Document.txt";
    let mimeType = "text/plain";
    let sizeBytes = new Blob([rawText]).size;
    let localFileUrl: string | undefined;

    if (input.file) {
      fileName = input.file.name;
      mimeType = input.file.type || "application/octet-stream";
      sizeBytes = input.file.size;
      if (typeof URL !== "undefined" && input.file.type === "application/pdf") {
        localFileUrl = URL.createObjectURL(input.file);
      }
      if (input.file.type === "text/plain" || fileName.toLowerCase().endsWith(".txt")) {
        rawText = await input.file.text();
      }
    }

    const pages: DocumentPageContent[] = rawText
      ? rawText
          .split(/\n{2,}/)
          .reduce<string[][]>((acc, para) => {
            const last = acc[acc.length - 1];
            if (!last || last.join("\n\n").length > 1400) {
              acc.push([para]);
            } else {
              last.push(para);
            }
            return acc;
          }, [])
          .map((chunk, idx) => ({
            pageNumber: idx + 1,
            sectionLabel: `PAGE ${idx + 1}`,
            heading: idx === 0 ? fileName : `Submitted Text — Page ${idx + 1}`,
            ocrConfidence: 100,
            rawText: chunk.join("\n\n"),
            clauses: chunk.map((p, cIdx) => ({
              id: `${id}-p${idx + 1}-c${cIdx + 1}`,
              clauseNumber: `${idx + 1}.${cIdx + 1}`,
              pageNumber: idx + 1,
              text: p,
            })),
          }))
      : [
          {
            pageNumber: 1,
            sectionLabel: "UPLOADED FILE PREVIEW",
            heading: fileName,
            ocrConfidence: 100,
            rawText: `Uploaded file "${fileName}" (${mimeType}). Connect the FastAPI extraction worker for server-side PyMuPDF / python-docx / PaddleOCR parsing.`,
            clauses: [
              {
                id: `${id}-p1-c1`,
                clauseNumber: "1.1",
                heading: "Demo Mode Upload Record",
                pageNumber: 1,
                text: `File "${fileName}" has been queued in Demo Mode. Because no live FastAPI AI/OCR worker is connected, full clause extraction requires connecting NEXT_PUBLIC_API_BASE_URL.`,
              },
            ],
          },
        ];

    const category: DocumentCategory = input.category ?? "Other";
    const newDoc: DocumentRecord = {
      id,
      caseId,
      title: fileName,
      fileName,
      mimeType,
      fileSizeBytes: sizeBytes,
      category,
      uploadedAt: new Date().toISOString(),
      lastAccessedAt: new Date().toISOString(),
      pageCount: Math.max(1, pages.length),
      processedPages: 0,
      status: "uploaded",
      isDemo: true,
      localFileUrl,
      pages,
    };

    const docs = readStore<DocumentRecord[]>(STORAGE_KEYS.DOCUMENTS, DEMO_DOCUMENTS);
    writeStore(STORAGE_KEYS.DOCUMENTS, [newDoc, ...docs]);

    // Seed initial processing status at stage 1 ("uploaded") — never jump to 100% on upload!
    const processingMap = readStore<Record<string, ProcessingStatus>>(
      STORAGE_KEYS.PROCESSING,
      DEMO_PROCESSING_STATUS
    );
    const initialStages: ProcessingStageRecord[] = [
      { stage: "uploaded", label: "Uploaded", status: "completed", detail: `Case ${caseId} created (${pages.length} page(s) detected).` },
      { stage: "validating", label: "Validating", status: "in_progress", detail: "Checking format, size, and integrity..." },
      { stage: "extracting_text", label: "Extracting text", status: "pending", detail: "Queued." },
      { stage: "ocr_processing", label: "OCR processing", status: "pending", detail: "Queued." },
      { stage: "structuring", label: "Structuring document", status: "pending", detail: "Queued." },
      { stage: "ai_analysis", label: "AI analysis", status: "pending", detail: "Queued." },
      { stage: "verification", label: "Verification", status: "pending", detail: "Queued." },
      { stage: "completed", label: "Completed", status: "pending", detail: "Awaiting prior stages." },
    ];
    processingMap[id] = {
      documentId: id,
      overallStatus: "validating",
      currentStage: "validating",
      progressPercent: 14,
      statusDescription: "Validating uploaded file before extraction.",
      processedPages: 0,
      totalPages: newDoc.pageCount,
      sectionsIdentified: 0,
      sectionsAnalysed: 0,
      tablesIdentified: 0,
      unreadablePages: [],
      extractionQuality: "partial",
      verificationStatus: "unverified",
      processingErrors: [],
      stages: initialStages,
      updatedAt: new Date().toISOString(),
    };
    writeStore(STORAGE_KEYS.PROCESSING, processingMap);

    // Seed honest demo overview so no fabricated analysis claims are presented
    const overviewsMap = readStore<Record<string, DocumentOverview>>(
      STORAGE_KEYS.OVERVIEWS,
      DEMO_OVERVIEWS
    );
    overviewsMap[id] = {
      documentId: id,
      documentName: fileName,
      documentType: category,
      pageCount: newDoc.pageCount,
      partiesInvolved: [],
      mainPurpose:
        "Demo mode upload — awaiting FastAPI backend AI classification and extraction.",
      executiveSummary: rawText
        ? `Demo mode captured ${pages.length} page(s) of submitted text (${rawText.length} characters). Connect the FastAPI backend to run full-document section analysis, risk detection, and verification.`
        : `File "${fileName}" was uploaded in Demo Mode. Connect the FastAPI backend to perform PyMuPDF/OCR extraction and verified AI analysis.`,
      coverage: {
        pagesProcessed: rawText ? pages.length : 0,
        totalPages: newDoc.pageCount,
        sectionsAnalysed: 0,
        totalSections: pages.length,
        unreadablePages: [],
        extractionQuality: rawText ? "Client text captured (Demo Mode)" : "Awaiting backend extraction",
        verificationStatus: "Unverified (Demo Mode — backend not connected)",
      },
      keyMetrics: [],
      uncertainties: [
        "This document was uploaded in offline Demo Mode. Automated legal clause analysis requires the FastAPI backend.",
      ],
    };
    writeStore(STORAGE_KEYS.OVERVIEWS, overviewsMap);

    return newDoc;
  },

  async getProcessingStatus(documentId: string, advanceDemoStep = false): Promise<ProcessingStatus | null> {
    ensureDemoSeeded();
    const map = readStore<Record<string, ProcessingStatus>>(
      STORAGE_KEYS.PROCESSING,
      DEMO_PROCESSING_STATUS
    );
    const current = map[documentId];
    if (!current) return null;

    if (
      advanceDemoStep &&
      current.overallStatus !== "completed" &&
      current.overallStatus !== "completed_with_warnings" &&
      current.overallStatus !== "failed"
    ) {
      const nextStages = [...current.stages];
      const activeIdx = nextStages.findIndex((s) => s.status === "in_progress");
      if (activeIdx >= 0) {
        nextStages[activeIdx] = {
          ...nextStages[activeIdx],
          status: "completed",
          detail: `${nextStages[activeIdx].label} completed in demo pipeline.`,
        };
        if (activeIdx + 1 < nextStages.length) {
          const nextStage = nextStages[activeIdx + 1];
          const isFinal = nextStage.stage === "completed";
          nextStages[activeIdx + 1] = {
            ...nextStage,
            status: isFinal ? "warning" : "in_progress",
            detail: isFinal
              ? "Demo simulation finished. Connect FastAPI backend for real verified AI analysis."
              : `Running ${nextStage.label.toLowerCase()}...`,
          };
          const progress = Math.min(100, Math.round(((activeIdx + 2) / nextStages.length) * 100));
          const updated: ProcessingStatus = {
            ...current,
            currentStage: nextStage.stage,
            overallStatus: isFinal ? "completed_with_warnings" : nextStage.stage,
            progressPercent: isFinal ? 100 : progress,
            processedPages: isFinal ? current.totalPages : current.processedPages,
            statusDescription: isFinal
              ? "Demo pipeline simulation complete. Real AI verification requires FastAPI backend."
              : `Stage ${activeIdx + 2} of ${nextStages.length}: ${nextStage.label}`,
            verificationStatus: isFinal ? "unverified" : current.verificationStatus,
            stages: nextStages,
            updatedAt: new Date().toISOString(),
          };
          map[documentId] = updated;
          writeStore(STORAGE_KEYS.PROCESSING, map);

          if (isFinal) {
            const docs = readStore<DocumentRecord[]>(STORAGE_KEYS.DOCUMENTS, DEMO_DOCUMENTS);
            const updatedDocs = docs.map((d) =>
              d.id === documentId
                ? {
                    ...d,
                    status: "completed_with_warnings" as const,
                    processedPages: d.pageCount,
                    lastAnalyzedAt: new Date().toISOString(),
                    warningSummary: "Demo simulation — connect FastAPI backend for verified AI analysis.",
                  }
                : d
            );
            writeStore(STORAGE_KEYS.DOCUMENTS, updatedDocs);
          }

          return updated;
        }
      }
    }

    return current;
  },

  async getAnalysisReport(documentId: string): Promise<DocumentOverview | null> {
    ensureDemoSeeded();
    await delay(120);
    const map = readStore<Record<string, DocumentOverview>>(STORAGE_KEYS.OVERVIEWS, DEMO_OVERVIEWS);
    return map[documentId] ?? null;
  },

  async getFindings(documentId: string): Promise<AnalysisFinding[]> {
    ensureDemoSeeded();
    await delay(120);
    const map = readStore<Record<string, AnalysisFinding[]>>(STORAGE_KEYS.FINDINGS, DEMO_FINDINGS);
    return map[documentId] ?? [];
  },

  async getExtractedFields(documentId: string): Promise<ExtractedFieldItem[]> {
    ensureDemoSeeded();
    await delay(100);
    const map = readStore<Record<string, ExtractedFieldItem[]>>(
      STORAGE_KEYS.EXTRACTED,
      DEMO_EXTRACTED_FIELDS
    );
    return map[documentId] ?? [];
  },

  async extractCustomInformation(
    documentId: string,
    query: string
  ): Promise<ExtractedFieldItem> {
    ensureDemoSeeded();
    await delay(450);
    const docs = readStore<DocumentRecord[]>(STORAGE_KEYS.DOCUMENTS, DEMO_DOCUMENTS);
    const doc = docs.find((d) => d.id === documentId);
    const q = query.trim().toLowerCase();

    // Search strictly inside the selected document's pages (Document Isolation rule!)
    const matchedClauses =
      doc?.pages.flatMap((p) =>
        p.clauses.filter(
          (c) =>
            c.text.toLowerCase().includes(q) ||
            q
              .split(/\s+/)
              .filter((w) => w.length > 3)
              .some((w) => c.text.toLowerCase().includes(w))
        )
      ) ?? [];

    const firstMatch = matchedClauses[0];
    const item: ExtractedFieldItem = firstMatch
      ? {
          id: `ext-custom-${Date.now()}`,
          fieldName: query.trim(),
          extractedValue: firstMatch.text.slice(0, 180) + (firstMatch.text.length > 180 ? "…" : ""),
          originalText: firstMatch.text,
          pageNumber: firstMatch.pageNumber,
          clauseReference: `Clause ${firstMatch.clauseNumber}`,
          clauseId: firstMatch.id,
          verificationStatus: "stated_in_document",
          confidenceLabel: "Medium",
          isCustom: true,
        }
      : {
          id: `ext-custom-${Date.now()}`,
          fieldName: query.trim(),
          extractedValue: null,
          originalText: null,
          pageNumber: null,
          clauseReference: null,
          verificationStatus: "not_present",
          confidenceLabel: "Unavailable",
          isCustom: true,
        };

    const map = readStore<Record<string, ExtractedFieldItem[]>>(
      STORAGE_KEYS.EXTRACTED,
      DEMO_EXTRACTED_FIELDS
    );
    map[documentId] = [...(map[documentId] ?? []), item];
    writeStore(STORAGE_KEYS.EXTRACTED, map);
    return item;
  },

  async getChatHistory(documentId: string): Promise<ChatMessage[]> {
    ensureDemoSeeded();
    await delay(100);
    const map = readStore<Record<string, ChatMessage[]>>(STORAGE_KEYS.CHAT, DEMO_CHAT_HISTORY);
    return map[documentId] ?? [];
  },

  async sendChatMessage(documentId: string, question: string): Promise<ChatMessage> {
    ensureDemoSeeded();
    await delay(500);
    const docs = readStore<DocumentRecord[]>(STORAGE_KEYS.DOCUMENTS, DEMO_DOCUMENTS);
    const doc = docs.find((d) => d.id === documentId);
    const findingsMap = readStore<Record<string, AnalysisFinding[]>>(
      STORAGE_KEYS.FINDINGS,
      DEMO_FINDINGS
    );
    const findings = findingsMap[documentId] ?? [];
    const chatMap = readStore<Record<string, ChatMessage[]>>(STORAGE_KEYS.CHAT, DEMO_CHAT_HISTORY);

    const userMsg: ChatMessage = {
      id: `msg-u-${Date.now()}`,
      documentId,
      role: "user",
      content: question.trim(),
      createdAt: new Date().toISOString(),
    };

    const q = question.toLowerCase();
    let replyContent = "";
    let citations: ChatMessage["citations"] = [];
    let verificationLabel: ChatMessage["verificationLabel"] = "Insufficient evidence";

    if (!doc || doc.pages.length === 0) {
      replyContent =
        "This document has no extracted readable text available yet, so I cannot answer from source evidence.";
    } else if (q.includes("summarize") || q.includes("summary")) {
      const overviewMap = readStore<Record<string, DocumentOverview>>(
        STORAGE_KEYS.OVERVIEWS,
        DEMO_OVERVIEWS
      );
      const ov = overviewMap[documentId];
      replyContent = ov
        ? `${ov.executiveSummary}`
        : `Document "${doc.title}" contains ${doc.pageCount} page(s).`;
      verificationLabel = "AI interpretation";
      if (doc.pages[0]?.clauses[0]) {
        citations = [
          {
            pageNumber: doc.pages[0].pageNumber,
            clauseReference: `Clause ${doc.pages[0].clauses[0].clauseNumber}`,
            clauseId: doc.pages[0].clauses[0].id,
            excerpt: doc.pages[0].clauses[0].text,
          },
        ];
      }
    } else {
      // Keyword match strictly within THIS document's clauses and findings
      const words = q
        .replace(/[^\w\s]/g, "")
        .split(/\s+/)
        .filter((w) => w.length > 3);

      const matchedFindings = findings.filter((f) =>
        words.some(
          (w) =>
            f.title.toLowerCase().includes(w) ||
            f.simplifiedExplanation.toLowerCase().includes(w) ||
            f.originalClause.toLowerCase().includes(w)
        )
      );

      const matchedClauses = doc.pages.flatMap((p) =>
        p.clauses.filter((c) => words.some((w) => c.text.toLowerCase().includes(w)))
      );

      if (matchedFindings.length > 0) {
        const top = matchedFindings[0];
        replyContent = `${top.simplifiedExplanation} (${top.whyItMatters})`;
        verificationLabel =
          top.factVsInterpretation === "explicit_fact"
            ? "Verified document fact"
            : "AI interpretation";
        citations = [
          {
            pageNumber: top.pageNumber,
            clauseReference: top.clauseReference,
            clauseId: top.clauseId,
            excerpt: top.originalClause,
          },
        ];
      } else if (matchedClauses.length > 0) {
        const c = matchedClauses[0];
        replyContent = `Based on Page ${c.pageNumber} (Clause ${c.clauseNumber}): "${c.text}"`;
        verificationLabel = "Verified document fact";
        citations = [
          {
            pageNumber: c.pageNumber,
            clauseReference: `Clause ${c.clauseNumber}`,
            clauseId: c.id,
            excerpt: c.text,
          },
        ];
      } else {
        replyContent =
          "I could not find sufficient supporting evidence for that question in the extracted text of this document. Please check the phrasing or connect the FastAPI backend for full semantic search.";
        verificationLabel = "Insufficient evidence";
      }
    }

    const assistantMsg: ChatMessage = {
      id: `msg-a-${Date.now() + 1}`,
      documentId,
      role: "assistant",
      content: replyContent,
      createdAt: new Date().toISOString(),
      citations,
      verificationLabel,
      followUpQuestions: [
        "What should I clarify before signing?",
        "Are there any cancellation penalties?",
      ],
    };

    chatMap[documentId] = [...(chatMap[documentId] ?? []), userMsg, assistantMsg];
    writeStore(STORAGE_KEYS.CHAT, chatMap);
    return assistantMsg;
  },

  async explainClause(input: {
    documentId: string;
    clauseId: string;
    clauseReference: string;
    pageNumber: number;
    originalClause: string;
    action: ClauseActionType;
    language: ExplanationLanguage;
  }): Promise<ClauseExplanationResponse> {
    await delay(350);
    const { action, originalClause, clauseReference, pageNumber } = input;
    let explanation = "";

    if (action === "explain_hi") {
      explanation =
        `[सरल हिंदी व्याख्या — डेमो मोड] अनुभाग ${clauseReference} (पृष्ठ ${pageNumber}) के अनुसार: इस शर्त में आपके दायित्वों, भुगतान या समाप्ति से जुड़े नियम बताए गए हैं। मूल कानूनी शर्त: "${originalClause.slice(0, 140)}..." — सटीक AI अनुवाद के लिए FastAPI बैकएंड कनेक्ट करें।`;
    } else if (action === "explain_gu") {
      explanation =
        `[સરળ ગુજરાતી સમજૂતી — ડેમો મોડ] કલમ ${clauseReference} (પાનું ${pageNumber}) મુજબ: આ શરત કરાર હેઠળની જવાબદારીઓ, ચુકવણી અથવા રદ કરવાની શરતો દર્શાવે છે. સંપૂર્ણ AI વિશ્લેષણ માટે FastAPI બેકએન્ડ કનેક્ટ કરો.`;
    } else if (action === "why_important") {
      explanation = `This clause (${clauseReference}, Page ${pageNumber}) defines enforceable financial or procedural rights. Overlooking its deadlines or thresholds can directly restrict how you exit or dispute charges.`;
    } else if (action === "responsibilities") {
      explanation = `Under ${clauseReference}, you are required to comply with the stated notice periods, payment timelines, or usage restrictions exactly in the written format specified.`;
    } else if (action === "consequences") {
      explanation = `Non-compliance with ${clauseReference} can trigger financial penalties, forfeiture of deposits, or accrued interest as stated on Page ${pageNumber}.`;
    } else if (action === "clarify") {
      explanation = `Before accepting ${clauseReference}, ask the other party in writing to confirm exact caps, grace periods, and whether itemized documentation is required before deductions.`;
    } else if (action === "related_clauses") {
      explanation = `Related covenants typically appear in payment schedules, notice delivery sections, and dispute resolution clauses within the same agreement.`;
    } else {
      explanation = `In plain English: ${clauseReference} (Page ${pageNumber}) states the specific condition binding both parties as written: "${originalClause}"`;
    }

    return {
      clauseId: input.clauseId,
      clauseReference,
      pageNumber,
      originalClause,
      action,
      language: input.language,
      explanation,
      verificationStatus: "ai_interpretation",
    };
  },

  async renameDocument(documentId: string, newTitle: string): Promise<DocumentRecord> {
    ensureDemoSeeded();
    await delay(200);
    const docs = readStore<DocumentRecord[]>(STORAGE_KEYS.DOCUMENTS, DEMO_DOCUMENTS);
    let updated: DocumentRecord | undefined;
    const next = docs.map((d) => {
      if (d.id === documentId) {
        updated = { ...d, title: newTitle.trim() };
        return updated;
      }
      return d;
    });
    if (!updated) throw new Error("Document not found.");
    writeStore(STORAGE_KEYS.DOCUMENTS, next);
    return updated;
  },

  async deleteDocument(documentId: string): Promise<void> {
    ensureDemoSeeded();
    await delay(250);
    const docs = readStore<DocumentRecord[]>(STORAGE_KEYS.DOCUMENTS, DEMO_DOCUMENTS);
    writeStore(
      STORAGE_KEYS.DOCUMENTS,
      docs.filter((d) => d.id !== documentId)
    );
    const removeKey = <T,>(key: string, fallback: Record<string, T>) => {
      const m = readStore<Record<string, T>>(key, fallback);
      delete m[documentId];
      writeStore(key, m);
    };
    removeKey(STORAGE_KEYS.PROCESSING, DEMO_PROCESSING_STATUS);
    removeKey(STORAGE_KEYS.OVERVIEWS, DEMO_OVERVIEWS);
    removeKey(STORAGE_KEYS.FINDINGS, DEMO_FINDINGS);
    removeKey(STORAGE_KEYS.EXTRACTED, DEMO_EXTRACTED_FIELDS);
    removeKey(STORAGE_KEYS.CHAT, DEMO_CHAT_HISTORY);
  },

  async generateReport(documentId: string): Promise<AnalysisReportExport> {
    ensureDemoSeeded();
    await delay(300);
    const overviews = readStore<Record<string, DocumentOverview>>(
      STORAGE_KEYS.OVERVIEWS,
      DEMO_OVERVIEWS
    );
    const findingsMap = readStore<Record<string, AnalysisFinding[]>>(
      STORAGE_KEYS.FINDINGS,
      DEMO_FINDINGS
    );
    const extractedMap = readStore<Record<string, ExtractedFieldItem[]>>(
      STORAGE_KEYS.EXTRACTED,
      DEMO_EXTRACTED_FIELDS
    );
    const overview = overviews[documentId];
    if (!overview) {
      throw new Error("Analysis report is not yet available for this document.");
    }
    const isPartial = overview.coverage.unreadablePages.length > 0;
    return {
      documentId,
      generatedAt: new Date().toISOString(),
      isPartial,
      warningNotice: isPartial
        ? `Partial coverage warning: Page(s) ${overview.coverage.unreadablePages.join(", ")} could not be reliably extracted.`
        : undefined,
      overview,
      findings: findingsMap[documentId] ?? [],
      extractedFields: extractedMap[documentId] ?? [],
      disclaimer:
        "Policy Reader is an informational document-understanding tool. Risk categories represent AI-generated review priorities, not definitive legal judgments, and do not replace qualified legal advice.",
    };
  },
};
