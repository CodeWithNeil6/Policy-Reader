export type DocumentCategory =
  | "Rental Agreement"
  | "Land & Property"
  | "Employment Contract"
  | "Loan Agreement"
  | "Insurance Policy"
  | "Privacy Policy"
  | "Terms & Conditions"
  | "Service Agreement"
  | "Other";

export type ProcessingStageId =
  | "uploaded"
  | "validating"
  | "extracting_text"
  | "ocr_processing"
  | "structuring"
  | "ai_analysis"
  | "verification"
  | "completed";

export type DocumentStatus =
  | "uploaded"
  | "validating"
  | "extracting_text"
  | "ocr_processing"
  | "structuring"
  | "ai_analysis"
  | "verification"
  | "completed"
  | "completed_with_warnings"
  | "failed";

export type RiskPriority = "high" | "medium" | "low" | "informational";

export type VerificationStatus =
  | "verified"
  | "stated_in_document"
  | "ai_interpretation"
  | "uncertain"
  | "not_present"
  | "unreadable";

export type ExplanationLanguage = "en" | "hi" | "gu";

export type ClauseActionType =
  | "explain_en"
  | "explain_hi"
  | "explain_gu"
  | "why_important"
  | "responsibilities"
  | "consequences"
  | "clarify"
  | "related_clauses";

export interface UserProfile {
  id: string;
  fullName: string;
  email: string;
  initials: string;
  avatarUrl?: string;
  preferredLanguage: ExplanationLanguage;
  retentionDays: number;
  themePreference: "light" | "dark";
  emailVerified: boolean;
  createdAt: string;
  lastActiveAt: string;
}

export interface AuthSession {
  user: UserProfile;
  accessToken: string;
  expiresAt: string;
  isDemo: boolean;
}

export interface ProcessingStageRecord {
  stage: ProcessingStageId;
  label: string;
  status: "pending" | "in_progress" | "completed" | "warning" | "failed";
  detail: string;
  completedAt?: string;
}

export interface ProcessingStatus {
  documentId: string;
  overallStatus: DocumentStatus;
  currentStage: ProcessingStageId;
  progressPercent: number;
  statusDescription: string;
  processedPages: number;
  totalPages: number;
  sectionsIdentified: number;
  sectionsAnalysed: number;
  tablesIdentified: number;
  unreadablePages: Array<{
    pageNumber: number;
    reason: string;
    ocrConfidence?: number;
  }>;
  extractionQuality: "high" | "partial" | "low" | "failed";
  verificationStatus: "verified" | "partial_coverage" | "unverified" | "failed";
  processingErrors: string[];
  stages: ProcessingStageRecord[];
  updatedAt: string;
}

export interface DocumentClause {
  id: string;
  clauseNumber: string;
  heading?: string;
  text: string;
  pageNumber: number;
  sectionTitle?: string;
}

export interface DocumentPageContent {
  pageNumber: number;
  sectionLabel: string;
  heading?: string;
  ocrConfidence?: number;
  isUnreadable?: boolean;
  unreadableReason?: string;
  clauses: DocumentClause[];
  rawText: string;
}

export interface DocumentRecord {
  id: string;
  caseId: string;
  title: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  category: DocumentCategory;
  uploadedAt: string;
  lastAnalyzedAt?: string;
  lastAccessedAt?: string;
  pageCount: number;
  processedPages: number;
  status: DocumentStatus;
  warningSummary?: string;
  errorSummary?: string;
  isDemo?: boolean;
  localFileUrl?: string;
  pages: DocumentPageContent[];
}

export interface DocumentOverview {
  documentId: string;
  documentName: string;
  documentType: DocumentCategory;
  pageCount: number;
  partiesInvolved: Array<{ role: string; name: string; source: "stated" | "inferred" }>;
  documentDate?: string;
  effectiveDate?: string;
  expiryDate?: string;
  mainPurpose: string;
  executiveSummary: string;
  coverage: {
    pagesProcessed: number;
    totalPages: number;
    sectionsAnalysed: number;
    totalSections: number;
    unreadablePages: number[];
    extractionQuality: string;
    verificationStatus: string;
  };
  keyMetrics: Array<{
    label: string;
    value: string;
    verification: VerificationStatus;
  }>;
  uncertainties: string[];
}

export interface AnalysisFinding {
  id: string;
  documentId: string;
  title: string;
  priority: RiskPriority;
  isImportantPoint: boolean;
  originalClause: string;
  simplifiedExplanation: string;
  whyItMatters: string;
  possibleConsequences: string;
  suggestedClarification: string;
  pageNumber: number;
  clauseReference: string;
  clauseId?: string;
  verificationStatus: VerificationStatus;
  factVsInterpretation: "explicit_fact" | "ai_interpretation";
}

export interface ExtractedFieldItem {
  id: string;
  fieldName: string;
  extractedValue: string | null;
  originalText: string | null;
  pageNumber: number | null;
  clauseReference: string | null;
  clauseId?: string;
  verificationStatus: VerificationStatus;
  confidenceLabel?: "High" | "Medium" | "Unavailable";
  isCustom?: boolean;
}

export interface ChatSourceCitation {
  pageNumber: number;
  clauseReference: string;
  clauseId?: string;
  excerpt: string;
}

export interface ChatMessage {
  id: string;
  documentId: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
  citations?: ChatSourceCitation[];
  verificationLabel?: "Verified document fact" | "AI interpretation" | "Insufficient evidence";
  followUpQuestions?: string[];
  isError?: boolean;
}

export interface ClauseExplanationResponse {
  clauseId: string;
  clauseReference: string;
  pageNumber: number;
  originalClause: string;
  action: ClauseActionType;
  language: ExplanationLanguage;
  explanation: string;
  relatedClauses?: Array<{
    clauseReference: string;
    pageNumber: number;
    summary: string;
  }>;
  verificationStatus: VerificationStatus;
}

export interface ValidationResult {
  passed: boolean;
  errors: string[];
  warnings: string[];
  detectedPages?: number;
  isDuplicate?: boolean;
}

export interface UploadQueueItem {
  localId: string;
  documentId?: string;
  file?: File;
  pastedText?: string;
  filename: string;
  sizeBytes: number;
  sizeText: string;
  mimeType: string;
  progress: number;
  status: "validating" | "ready" | "rejected" | "uploading" | "uploaded" | "failed" | "cancelled";
  validation: ValidationResult;
}

export interface AnalysisReportExport {
  documentId: string;
  generatedAt: string;
  isPartial: boolean;
  warningNotice?: string;
  overview: DocumentOverview;
  findings: AnalysisFinding[];
  extractedFields: ExtractedFieldItem[];
  disclaimer: string;
}
