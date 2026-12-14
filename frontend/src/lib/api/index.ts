/**
 * Policy Reader — Centralized API Service Layer
 *
 * Backend Architecture Contract (FastAPI + Supabase):
 * - When NEXT_PUBLIC_API_BASE_URL is configured and NEXT_PUBLIC_DEMO_MODE is "false",
 *   these functions call the FastAPI backend and Supabase Auth.
 * - Otherwise, they route cleanly to the isolated Demo Mode adapter.
 * - Live mode NEVER silently falls back to mock/demo data when the backend fails.
 */

import { ApiError, apiRequest, pingBackendHealth, uploadFormDataWithProgress } from "./client";
import { isBackendConfigured } from "./config";
import { demoAdapter } from "./demo-adapter";
import { getSupabaseClient, isSupabaseConfigured } from "@/lib/supabase";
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
  DocumentStatus,
  ExplanationLanguage,
  ExtractedFieldItem,
  ProcessingStageId,
  ProcessingStatus,
  RiskPriority,
  UserProfile,
  VerificationStatus,
} from "@/types/policy-reader";

// ---------------------------------------------------------------------------
// Backend snake_case response shapes & mappers
// ---------------------------------------------------------------------------

interface BackendDocumentResponse {
  id: string;
  user_id: string;
  case_id: string;
  title: string;
  category: string;
  status: string;
  page_count: number;
  processed_pages: number;
  file_name?: string | null;
  mime_type?: string | null;
  file_size_bytes?: number | null;
  warning_summary?: string | null;
  error_summary?: string | null;
  last_analyzed_at?: string | null;
  last_accessed_at?: string | null;
  created_at: string;
  updated_at: string;
}

interface BackendDocumentListResponse {
  items: BackendDocumentResponse[];
  total: number;
  limit: number;
  offset: number;
}

interface BackendDocumentContentResponse {
  document_id: string;
  pages: Array<{
    page_number: number;
    section_label?: string | null;
    heading?: string | null;
    ocr_confidence?: number | null;
    is_unreadable: boolean;
    unreadable_reason?: string | null;
    raw_text: string;
  }>;
}

interface BackendProcessingStatusResponse {
  document_id: string;
  overall_status: string;
  current_stage: string;
  progress_percent: number;
  status_description: string;
  processed_pages: number;
  total_pages: number;
  error_message?: string | null;
  stages: Array<{
    stage: string;
    label: string;
    status: "pending" | "in_progress" | "completed" | "warning" | "failed";
    detail: string;
  }>;
  updated_at: string;
}

interface BackendAnalysisFindingItem {
  id: string;
  title: string;
  priority: RiskPriority;
  is_important_point: boolean;
  original_clause: string;
  simplified_explanation: string;
  why_it_matters: string;
  possible_consequences: string;
  suggested_clarification: string;
  page_number?: number | null;
  clause_reference?: string | null;
  verification_status: string;
  fact_vs_interpretation: string;
}

interface BackendExtractedFieldResponse {
  id: string;
  field_name: string;
  extracted_value?: string | null;
  original_text?: string | null;
  page_number?: number | null;
  clause_reference?: string | null;
  verification_status: string;
  is_custom?: boolean;
}

interface BackendAnalysisReportResponse {
  report_id: string;
  document_id: string;
  document_type: string;
  executive_summary: string;
  main_purpose: string;
  parties_involved: Array<{ role?: string; name?: string; source?: string }>;
  document_date?: string | null;
  effective_date?: string | null;
  expiry_date?: string | null;
  key_metrics: Array<{ label?: string; value?: string; verification?: string }>;
  uncertainties: string[];
  is_partial: boolean;
  findings: BackendAnalysisFindingItem[];
  extracted_fields: BackendExtractedFieldResponse[];
}

interface BackendConversationResponse {
  id: string;
  document_id: string;
  title: string;
  created_at: string;
}

interface BackendChatMessageResponse {
  id: string;
  conversation_id: string;
  document_id: string;
  role: "user" | "assistant";
  content: string;
  verification_label?: string | null;
  citations?: Array<{
    page_number: number;
    clause_reference?: string | null;
    excerpt: string;
  }>;
  follow_up_questions?: string[];
  created_at: string;
}

interface BackendUserProfileResponse {
  id: string;
  full_name?: string | null;
  email?: string | null;
  avatar_url?: string | null;
  created_at: string;
  updated_at?: string;
}

interface BackendUserSettingsResponse {
  preferred_language?: ExplanationLanguage;
  retention_days?: number;
  theme_preference?: "light" | "dark";
}

function normalizeVerificationStatus(raw?: string | null): VerificationStatus {
  const allowed: VerificationStatus[] = [
    "verified",
    "stated_in_document",
    "ai_interpretation",
    "uncertain",
    "not_present",
    "unreadable",
  ];
  if (raw && allowed.includes(raw as VerificationStatus)) {
    return raw as VerificationStatus;
  }
  return "uncertain";
}

function normalizeChatVerificationLabel(
  raw?: string | null
): ChatMessage["verificationLabel"] {
  if (
    raw === "Verified document fact" ||
    raw === "AI interpretation" ||
    raw === "Insufficient evidence"
  ) {
    return raw;
  }
  return undefined;
}

function mapBackendDocument(
  d: BackendDocumentResponse,
  pages: DocumentPageContent[] = [],
  localFileUrl?: string
): DocumentRecord {
  return {
    id: d.id,
    caseId: d.case_id,
    title: d.title,
    fileName: d.file_name || d.title,
    mimeType: d.mime_type || "application/octet-stream",
    fileSizeBytes: d.file_size_bytes ?? 0,
    category: (d.category as DocumentCategory) || "Other",
    uploadedAt: d.created_at,
    lastAnalyzedAt: d.last_analyzed_at ?? undefined,
    lastAccessedAt: d.last_accessed_at ?? undefined,
    pageCount: d.page_count,
    processedPages: d.processed_pages,
    status: (d.status as DocumentStatus) || "uploaded",
    warningSummary: d.warning_summary ?? undefined,
    errorSummary: d.error_summary ?? undefined,
    isDemo: false,
    localFileUrl,
    pages,
  };
}

function mapBackendProcessingStatus(
  s: BackendProcessingStatusResponse
): ProcessingStatus {
  const isFailed = s.overall_status === "failed";
  const isWarning = s.overall_status === "completed_with_warnings";
  return {
    documentId: s.document_id,
    overallStatus: s.overall_status as DocumentStatus,
    currentStage: (s.current_stage as ProcessingStageId) || "uploaded",
    progressPercent: s.progress_percent,
    statusDescription: s.status_description,
    processedPages: s.processed_pages,
    totalPages: s.total_pages,
    sectionsIdentified: 0,
    sectionsAnalysed: 0,
    tablesIdentified: 0,
    unreadablePages: [],
    extractionQuality: isFailed ? "failed" : isWarning ? "partial" : "high",
    verificationStatus: isFailed ? "failed" : isWarning ? "partial_coverage" : "verified",
    processingErrors: s.error_message ? [s.error_message] : [],
    stages: s.stages.map((st) => ({
      stage: (st.stage as ProcessingStageId) || "uploaded",
      label: st.label,
      status: st.status,
      detail: st.detail,
    })),
    updatedAt: s.updated_at,
  };
}

function mapBackendFindings(
  documentId: string,
  items: BackendAnalysisFindingItem[]
): AnalysisFinding[] {
  return items.map((f) => ({
    id: f.id,
    documentId,
    title: f.title,
    priority: f.priority,
    isImportantPoint: f.is_important_point,
    originalClause: f.original_clause,
    simplifiedExplanation: f.simplified_explanation,
    whyItMatters: f.why_it_matters,
    possibleConsequences: f.possible_consequences,
    suggestedClarification: f.suggested_clarification,
    pageNumber: f.page_number ?? 1,
    clauseReference: f.clause_reference || "General",
    verificationStatus: normalizeVerificationStatus(f.verification_status),
    factVsInterpretation:
      f.fact_vs_interpretation === "explicit_fact" ? "explicit_fact" : "ai_interpretation",
  }));
}

function mapBackendExtractedFields(
  items: BackendExtractedFieldResponse[]
): ExtractedFieldItem[] {
  return items.map((item) => ({
    id: item.id,
    fieldName: item.field_name,
    extractedValue: item.extracted_value ?? null,
    originalText: item.original_text ?? null,
    pageNumber: item.page_number ?? null,
    clauseReference: item.clause_reference ?? null,
    verificationStatus: normalizeVerificationStatus(item.verification_status),
    confidenceLabel:
      item.verification_status === "verified" || item.verification_status === "stated_in_document"
        ? "High"
        : item.verification_status === "not_present" || item.verification_status === "unreadable"
          ? "Unavailable"
          : "Medium",
    isCustom: Boolean(item.is_custom),
  }));
}

function mapBackendOverview(
  report: BackendAnalysisReportResponse,
  doc?: DocumentRecord | null
): DocumentOverview {
  return {
    documentId: report.document_id,
    documentName: doc?.title || "Document",
    documentType: (report.document_type as DocumentCategory) || doc?.category || "Other",
    pageCount: doc?.pageCount || 1,
    partiesInvolved: (report.parties_involved || []).map((p) => ({
      role: p.role || "Party",
      name: p.name || "Not specified",
      source: p.source === "inferred" ? "inferred" : "stated",
    })),
    documentDate: report.document_date ?? undefined,
    effectiveDate: report.effective_date ?? undefined,
    expiryDate: report.expiry_date ?? undefined,
    mainPurpose: report.main_purpose,
    executiveSummary: report.executive_summary,
    coverage: {
      pagesProcessed: doc?.processedPages ?? doc?.pageCount ?? 0,
      totalPages: doc?.pageCount ?? 0,
      sectionsAnalysed: report.findings.length,
      totalSections: Math.max(report.findings.length, 1),
      unreadablePages: [],
      extractionQuality: report.is_partial ? "Partial" : "High",
      verificationStatus: report.is_partial ? "Partial coverage" : "Verified",
    },
    keyMetrics: (report.key_metrics || []).map((m) => ({
      label: m.label || "Metric",
      value: m.value || "Not stated",
      verification: normalizeVerificationStatus(m.verification),
    })),
    uncertainties: report.uncertainties || [],
  };
}

function mapBackendChatMessage(m: BackendChatMessageResponse): ChatMessage {
  return {
    id: m.id,
    documentId: m.document_id,
    role: m.role,
    content: m.content,
    createdAt: m.created_at,
    verificationLabel: normalizeChatVerificationLabel(m.verification_label),
    citations: (m.citations || []).map((c) => ({
      pageNumber: c.page_number,
      clauseReference: c.clause_reference || "Reference",
      excerpt: c.excerpt,
    })),
    followUpQuestions: m.follow_up_questions || [],
  };
}

function formatSupabaseAuthError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes("rate limit") || lower.includes("over_email_send_rate_limit")) {
    return "Email sending rate limit exceeded on the authentication server. Please wait a few minutes before retrying, or configure custom SMTP (e.g., Resend) in Supabase Auth.";
  }
  if (lower.includes("email not confirmed")) {
    return "Please confirm your email address using the verification link sent to your inbox before signing in.";
  }
  if (lower.includes("invalid login credentials")) {
    return "Invalid email or password. Please check your credentials and try again.";
  }
  return message;
}

async function hydrateBackendUser(
  baseUser: UserProfile,
  token?: string
): Promise<UserProfile> {
  if (!token) return baseUser;
  try {
    const [profile, settings] = await Promise.all([
      apiRequest<BackendUserProfileResponse>("/users/me", { token }).catch(() => null),
      apiRequest<BackendUserSettingsResponse>("/users/me/settings", { token }).catch(() => null),
    ]);
    const fullName = profile?.full_name || baseUser.fullName;
    return {
      ...baseUser,
      fullName,
      email: profile?.email || baseUser.email,
      initials: getInitials(fullName),
      avatarUrl: profile?.avatar_url ?? baseUser.avatarUrl,
      preferredLanguage: settings?.preferred_language || baseUser.preferredLanguage,
      retentionDays: settings?.retention_days ?? baseUser.retentionDays,
      themePreference: settings?.theme_preference || baseUser.themePreference,
    };
  } catch {
    return baseUser;
  }
}

// ---------------------------------------------------------------------------
// Health & Auth
// ---------------------------------------------------------------------------

export async function checkBackendHealth(): Promise<{ ok: boolean; demoMode: boolean; latencyMs?: number }> {
  if (!isBackendConfigured()) {
    return { ok: false, demoMode: true };
  }
  const res = await pingBackendHealth();
  return { ...res, demoMode: false };
}

export async function registerUser(input: {
  fullName: string;
  email: string;
  password: string;
}): Promise<{ session: AuthSession | null; requiresEmailConfirmation: boolean }> {
  if (!isBackendConfigured()) {
    const demoSession = await demoAdapter.registerUser(input);
    return { session: demoSession, requiresEmailConfirmation: false };
  }
  const supabase = getSupabaseClient();
  if (!supabase) {
    throw new Error("Supabase authentication is not configured for this environment.");
  }

  const emailRedirectTo =
    typeof window !== "undefined" ? `${window.location.origin}/login` : undefined;

  const { data, error } = await supabase.auth.signUp({
    email: input.email,
    password: input.password,
    options: {
      data: { full_name: input.fullName },
      emailRedirectTo,
    },
  });
  if (error) {
    throw new Error(formatSupabaseAuthError(error.message));
  }

  if (!data.session) {
    return { session: null, requiresEmailConfirmation: true };
  }

  const baseUser: UserProfile = {
    id: data.user?.id ?? "",
    fullName: input.fullName,
    email: input.email,
    initials: getInitials(input.fullName),
    preferredLanguage: "en",
    retentionDays: 90,
    themePreference: "light",
    emailVerified: Boolean(data.user?.email_confirmed_at),
    createdAt: data.user?.created_at ?? new Date().toISOString(),
    lastActiveAt: new Date().toISOString(),
  };

  return {
    session: {
      user: await hydrateBackendUser(baseUser, data.session.access_token),
      accessToken: data.session.access_token,
      expiresAt: new Date((data.session.expires_at ?? 0) * 1000).toISOString(),
      isDemo: false,
    },
    requiresEmailConfirmation: false,
  };
}

export async function loginUser(input: {
  email: string;
  password: string;
}): Promise<AuthSession> {
  if (!isBackendConfigured()) {
    return demoAdapter.loginUser(input);
  }
  const supabase = getSupabaseClient();
  if (!supabase) {
    throw new Error("Supabase authentication is not configured for this environment.");
  }
  const { data, error } = await supabase.auth.signInWithPassword({
    email: input.email,
    password: input.password,
  });
  if (error) {
    throw new Error(formatSupabaseAuthError(error.message));
  }
  const fullName = (data.user?.user_metadata?.full_name as string) || input.email;
  const baseUser: UserProfile = {
    id: data.user.id,
    fullName,
    email: data.user.email ?? input.email,
    initials: getInitials(fullName),
    preferredLanguage: "en",
    retentionDays: 90,
    themePreference: "light",
    emailVerified: Boolean(data.user.email_confirmed_at),
    createdAt: data.user.created_at,
    lastActiveAt: new Date().toISOString(),
  };
  return {
    user: await hydrateBackendUser(baseUser, data.session?.access_token),
    accessToken: data.session?.access_token ?? "",
    expiresAt: new Date((data.session?.expires_at ?? 0) * 1000).toISOString(),
    isDemo: false,
  };
}

export async function logoutUser(): Promise<void> {
  if (!isBackendConfigured()) {
    return demoAdapter.logoutUser();
  }
  const supabase = getSupabaseClient();
  if (supabase) {
    await supabase.auth.signOut();
  }
}

export async function getCurrentSession(): Promise<AuthSession | null> {
  if (!isBackendConfigured()) {
    return demoAdapter.getCurrentSession();
  }
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseClient();
    if (supabase) {
      const { data } = await supabase.auth.getSession();
      if (!data.session) return null;
      const u = data.session.user;
      const fullName = (u.user_metadata?.full_name as string) || u.email || "User";
      const baseUser: UserProfile = {
        id: u.id,
        fullName,
        email: u.email ?? "",
        initials: getInitials(fullName),
        preferredLanguage: "en",
        retentionDays: 90,
        themePreference: "light",
        emailVerified: Boolean(u.email_confirmed_at),
        createdAt: u.created_at,
        lastActiveAt: new Date().toISOString(),
      };
      return {
        user: await hydrateBackendUser(baseUser, data.session.access_token),
        accessToken: data.session.access_token,
        expiresAt: new Date((data.session.expires_at ?? 0) * 1000).toISOString(),
        isDemo: false,
      };
    }
  }
  return null;
}

export async function requestPasswordReset(email: string): Promise<{ message: string }> {
  if (!isBackendConfigured()) {
    return demoAdapter.requestPasswordReset(email);
  }
  const supabase = getSupabaseClient();
  if (!supabase) {
    throw new Error("Supabase authentication is not configured for this environment.");
  }
  const redirectTo =
    typeof window !== "undefined" ? `${window.location.origin}/login` : undefined;
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
  if (error) {
    throw new Error(formatSupabaseAuthError(error.message));
  }
  return { message: "Password recovery email sent. Please check your inbox." };
}

export async function updateUserProfile(
  updates: Partial<UserProfile>,
  token?: string
): Promise<UserProfile> {
  if (!isBackendConfigured()) {
    return demoAdapter.updateUserProfile(updates);
  }

  let latestProfile: BackendUserProfileResponse | null = null;
  let latestSettings: BackendUserSettingsResponse | null = null;

  if (updates.fullName !== undefined || updates.avatarUrl !== undefined) {
    latestProfile = await apiRequest<BackendUserProfileResponse>("/users/me", {
      method: "PATCH",
      body: JSON.stringify({
        ...(updates.fullName !== undefined ? { full_name: updates.fullName } : {}),
        ...(updates.avatarUrl !== undefined ? { avatar_url: updates.avatarUrl } : {}),
      }),
      token,
    });
  } else {
    latestProfile = await apiRequest<BackendUserProfileResponse>("/users/me", { token });
  }

  if (
    updates.preferredLanguage !== undefined ||
    updates.retentionDays !== undefined ||
    updates.themePreference !== undefined
  ) {
    latestSettings = await apiRequest<BackendUserSettingsResponse>("/users/me/settings", {
      method: "PATCH",
      body: JSON.stringify({
        ...(updates.preferredLanguage !== undefined
          ? { preferred_language: updates.preferredLanguage }
          : {}),
        ...(updates.retentionDays !== undefined
          ? { retention_days: updates.retentionDays }
          : {}),
        ...(updates.themePreference !== undefined
          ? { theme_preference: updates.themePreference }
          : {}),
      }),
      token,
    });
  } else {
    latestSettings = await apiRequest<BackendUserSettingsResponse>("/users/me/settings", { token }).catch(
      () => null
    );
  }

  const fullName = latestProfile?.full_name || updates.fullName || "User";
  return {
    id: latestProfile?.id || updates.id || "",
    fullName,
    email: latestProfile?.email || updates.email || "",
    initials: getInitials(fullName),
    avatarUrl: latestProfile?.avatar_url ?? updates.avatarUrl,
    preferredLanguage: latestSettings?.preferred_language || updates.preferredLanguage || "en",
    retentionDays: latestSettings?.retention_days ?? updates.retentionDays ?? 90,
    themePreference: latestSettings?.theme_preference || updates.themePreference || "light",
    emailVerified: updates.emailVerified ?? true,
    createdAt: latestProfile?.created_at || updates.createdAt || new Date().toISOString(),
    lastActiveAt: new Date().toISOString(),
  };
}

export async function deleteUserAccount(token?: string): Promise<void> {
  if (!isBackendConfigured()) {
    return demoAdapter.deleteUserAccount();
  }
  await apiRequest<void>("/users/me", {
    method: "DELETE",
    body: JSON.stringify({ confirmation: "DELETE_MY_ACCOUNT" }),
    token,
  });
  const supabase = getSupabaseClient();
  if (supabase) {
    await supabase.auth.signOut().catch(() => {});
  }
}

// ---------------------------------------------------------------------------
// Documents, Upload & Processing
// ---------------------------------------------------------------------------

export async function uploadDocument(input: {
  file?: File;
  pastedText?: string;
  title?: string;
  category?: DocumentCategory;
  allowDuplicate?: boolean;
  onProgress?: (pct: number) => void;
  token?: string;
}): Promise<DocumentRecord> {
  if (!isBackendConfigured()) {
    return demoAdapter.uploadDocument(input);
  }
  const formData = new FormData();
  if (input.file) {
    formData.append("file", input.file);
  } else if (input.pastedText) {
    formData.append("text", input.pastedText);
  }
  if (input.title) formData.append("title", input.title);
  if (input.category) formData.append("category", input.category);
  if (input.allowDuplicate) formData.append("allow_duplicate", "true");

  const created = await uploadFormDataWithProgress<BackendDocumentResponse>(
    "/documents/upload",
    formData,
    {
      token: input.token,
      onProgress: input.onProgress,
    }
  );
  return mapBackendDocument(created);
}

export async function startDocumentProcessing(
  documentId: string,
  force = false,
  token?: string
): Promise<ProcessingStatus> {
  if (!isBackendConfigured()) {
    const status = await demoAdapter.getProcessingStatus(documentId, true);
    if (!status) throw new Error("Document not found.");
    return status;
  }
  const res = await apiRequest<BackendProcessingStatusResponse>(
    `/documents/${encodeURIComponent(documentId)}/process?force=${force}`,
    { method: "POST", token }
  );
  return mapBackendProcessingStatus(res);
}

export async function getDocuments(token?: string): Promise<DocumentRecord[]> {
  if (!isBackendConfigured()) {
    return demoAdapter.getDocuments();
  }
  const res = await apiRequest<BackendDocumentListResponse>("/documents?limit=100&offset=0", {
    token,
  });
  return (res.items || []).map((d) => mapBackendDocument(d));
}

export async function getDocumentById(id: string, token?: string): Promise<DocumentRecord | null> {
  if (!isBackendConfigured()) {
    return demoAdapter.getDocumentById(id);
  }
  try {
    const doc = await apiRequest<BackendDocumentResponse>(`/documents/${encodeURIComponent(id)}`, {
      token,
    });

    const [contentRes, downloadRes] = await Promise.all([
      apiRequest<BackendDocumentContentResponse>(
        `/documents/${encodeURIComponent(id)}/content`,
        { token }
      ).catch(() => null),
      apiRequest<{ signed_url?: string }>(
        `/documents/${encodeURIComponent(id)}/download`,
        { token }
      ).catch(() => null),
    ]);

    const pages: DocumentPageContent[] = (contentRes?.pages || []).map((p) => ({
      pageNumber: p.page_number,
      sectionLabel: p.section_label || `Page ${p.page_number}`,
      heading: p.heading ?? undefined,
      ocrConfidence: p.ocr_confidence ?? undefined,
      isUnreadable: p.is_unreadable,
      unreadableReason: p.unreadable_reason ?? undefined,
      clauses: [],
      rawText: p.raw_text,
    }));

    return mapBackendDocument(doc, pages, downloadRes?.signed_url);
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      return null;
    }
    throw err;
  }
}

export async function getProcessingStatus(
  documentId: string,
  options?: { advanceDemoStep?: boolean; token?: string }
): Promise<ProcessingStatus | null> {
  if (!isBackendConfigured()) {
    return demoAdapter.getProcessingStatus(documentId, options?.advanceDemoStep);
  }
  try {
    const res = await apiRequest<BackendProcessingStatusResponse>(
      `/documents/${encodeURIComponent(documentId)}/processing-status`,
      { token: options?.token }
    );
    return mapBackendProcessingStatus(res);
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      return null;
    }
    throw err;
  }
}

// ---------------------------------------------------------------------------
// AI Analysis, Findings, Extraction, Chat & Comparison
// ---------------------------------------------------------------------------

export async function getAnalysisReport(
  documentId: string,
  token?: string
): Promise<DocumentOverview | null> {
  if (!isBackendConfigured()) {
    return demoAdapter.getAnalysisReport(documentId);
  }
  try {
    const [report, doc] = await Promise.all([
      apiRequest<BackendAnalysisReportResponse>(
        `/documents/${encodeURIComponent(documentId)}/analysis`,
        { token }
      ),
      apiRequest<BackendDocumentResponse>(`/documents/${encodeURIComponent(documentId)}`, {
        token,
      }).catch(() => null),
    ]);
    return mapBackendOverview(report, doc ? mapBackendDocument(doc) : null);
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      return null;
    }
    throw err;
  }
}

export async function getFindings(
  documentId: string,
  token?: string
): Promise<AnalysisFinding[]> {
  if (!isBackendConfigured()) {
    return demoAdapter.getFindings(documentId);
  }
  try {
    const items = await apiRequest<BackendAnalysisFindingItem[]>(
      `/documents/${encodeURIComponent(documentId)}/findings`,
      { token }
    );
    return mapBackendFindings(documentId, items);
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      return [];
    }
    throw err;
  }
}

export async function getExtractedFields(
  documentId: string,
  token?: string
): Promise<ExtractedFieldItem[]> {
  if (!isBackendConfigured()) {
    return demoAdapter.getExtractedFields(documentId);
  }
  try {
    const report = await apiRequest<BackendAnalysisReportResponse>(
      `/documents/${encodeURIComponent(documentId)}/analysis`,
      { token }
    );
    return mapBackendExtractedFields(report.extracted_fields || []);
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      return [];
    }
    throw err;
  }
}

async function ensureDocumentConversation(
  documentId: string,
  token?: string
): Promise<string> {
  const existing = await apiRequest<BackendConversationResponse[]>(
    `/documents/${encodeURIComponent(documentId)}/conversations`,
    { token }
  );
  if (existing.length > 0) {
    return existing[0].id;
  }
  const created = await apiRequest<BackendConversationResponse>(
    `/documents/${encodeURIComponent(documentId)}/conversations`,
    {
      method: "POST",
      body: JSON.stringify({ title: "Document Chat" }),
      token,
    }
  );
  return created.id;
}

export async function getChatHistory(
  documentId: string,
  token?: string
): Promise<ChatMessage[]> {
  if (!isBackendConfigured()) {
    return demoAdapter.getChatHistory(documentId);
  }
  const conversations = await apiRequest<BackendConversationResponse[]>(
    `/documents/${encodeURIComponent(documentId)}/conversations`,
    { token }
  );
  if (conversations.length === 0) {
    return [];
  }
  const history = await apiRequest<{ messages: BackendChatMessageResponse[] }>(
    `/conversations/${encodeURIComponent(conversations[0].id)}/messages`,
    { token }
  );
  return (history.messages || []).map(mapBackendChatMessage);
}

export async function sendChatMessage(
  documentId: string,
  question: string,
  token?: string
): Promise<ChatMessage> {
  if (!isBackendConfigured()) {
    return demoAdapter.sendChatMessage(documentId, question);
  }
  const conversationId = await ensureDocumentConversation(documentId, token);
  const res = await apiRequest<BackendChatMessageResponse>(
    `/conversations/${encodeURIComponent(conversationId)}/messages`,
    {
      method: "POST",
      body: JSON.stringify({ question }),
      token,
    }
  );
  return mapBackendChatMessage(res);
}

export async function extractCustomInformation(
  documentId: string,
  query: string,
  token?: string
): Promise<ExtractedFieldItem> {
  if (!isBackendConfigured()) {
    return demoAdapter.extractCustomInformation(documentId, query);
  }
  const answer = await sendChatMessage(
    documentId,
    `Extract the following specific information from this document and cite the exact page and clause: ${query}`,
    token
  );
  const firstCitation = answer.citations?.[0];
  return {
    id: answer.id,
    fieldName: query,
    extractedValue: answer.content,
    originalText: firstCitation?.excerpt ?? null,
    pageNumber: firstCitation?.pageNumber ?? null,
    clauseReference: firstCitation?.clauseReference ?? null,
    verificationStatus:
      answer.verificationLabel === "Insufficient evidence" ? "not_present" : "ai_interpretation",
    confidenceLabel: answer.verificationLabel === "Insufficient evidence" ? "Unavailable" : "Medium",
    isCustom: true,
  };
}

export async function explainClause(
  input: {
    documentId: string;
    clauseId: string;
    clauseReference: string;
    pageNumber: number;
    originalClause: string;
    action: ClauseActionType;
    language: ExplanationLanguage;
  },
  token?: string
): Promise<ClauseExplanationResponse> {
  if (!isBackendConfigured()) {
    return demoAdapter.explainClause(input);
  }
  const languageLabel =
    input.language === "hi" ? "Hindi" : input.language === "gu" ? "Gujarati" : "simple English";
  const prompt = `Regarding ${input.clauseReference} on Page ${input.pageNumber} ("${input.originalClause.slice(0, 600)}"): perform action "${input.action}" and explain clearly in ${languageLabel}.`;
  const answer = await sendChatMessage(input.documentId, prompt, token);
  return {
    clauseId: input.clauseId,
    clauseReference: input.clauseReference,
    pageNumber: input.pageNumber,
    originalClause: input.originalClause,
    action: input.action,
    language: input.language,
    explanation: answer.content,
    verificationStatus:
      answer.verificationLabel === "Insufficient evidence" ? "uncertain" : "ai_interpretation",
  };
}

export async function renameDocument(
  documentId: string,
  newTitle: string,
  token?: string
): Promise<DocumentRecord> {
  if (!isBackendConfigured()) {
    return demoAdapter.renameDocument(documentId, newTitle);
  }
  const updated = await apiRequest<BackendDocumentResponse>(
    `/documents/${encodeURIComponent(documentId)}`,
    {
      method: "PATCH",
      body: JSON.stringify({ title: newTitle }),
      token,
    }
  );
  return mapBackendDocument(updated);
}

export async function deleteDocument(documentId: string, token?: string): Promise<void> {
  if (!isBackendConfigured()) {
    return demoAdapter.deleteDocument(documentId);
  }
  await apiRequest<void>(`/documents/${encodeURIComponent(documentId)}`, {
    method: "DELETE",
    token,
  });
}

export async function generateReport(
  documentId: string,
  token?: string
): Promise<AnalysisReportExport> {
  if (!isBackendConfigured()) {
    return demoAdapter.generateReport(documentId);
  }
  const [doc, overview, findings, extractedFields] = await Promise.all([
    getDocumentById(documentId, token),
    getAnalysisReport(documentId, token),
    getFindings(documentId, token),
    getExtractedFields(documentId, token),
  ]);
  if (!doc || !overview) {
    throw new Error("Run AI analysis on this document before exporting a report.");
  }
  return {
    documentId: doc.id,
    generatedAt: new Date().toISOString(),
    isPartial: overview.coverage.verificationStatus !== "Verified",
    warningNotice: doc.warningSummary,
    overview,
    findings,
    extractedFields,
    disclaimer:
      "These categories represent AI-generated review priorities, not definitive legal judgments.",
  };
}

export async function triggerDocumentAnalysis(
  documentId: string,
  force = false,
  token?: string
): Promise<DocumentOverview> {
  if (!isBackendConfigured()) {
    const existing = await demoAdapter.getAnalysisReport(documentId);
    if (!existing) {
      throw new Error("Demo analysis unavailable for this item.");
    }
    return existing;
  }
  const [report, doc] = await Promise.all([
    apiRequest<BackendAnalysisReportResponse>(
      `/documents/${encodeURIComponent(documentId)}/analyze?force=${force}`,
      { method: "POST", token }
    ),
    apiRequest<BackendDocumentResponse>(`/documents/${encodeURIComponent(documentId)}`, {
      token,
    }).catch(() => null),
  ]);
  return mapBackendOverview(report, doc ? mapBackendDocument(doc) : null);
}

export interface DocumentComparisonResult {
  id: string;
  base_document_id: string;
  target_document_id: string;
  base_category: string;
  target_category: string;
  type_mismatch_warning?: string | null;
  summary: string;
  matching_clauses: Array<{ topic: string; base_page?: number; target_page?: number; detail: string }>;
  differences: Array<{
    topic: string;
    base_summary: string;
    target_summary: string;
    base_page?: number;
    target_page?: number;
    impact?: string;
  }>;
  missing_in_target: Array<{ topic: string; base_page?: number; detail: string }>;
  missing_in_base: Array<{ topic: string; target_page?: number; detail: string }>;
  created_at: string;
}

export async function compareDocuments(
  baseDocumentId: string,
  targetDocumentId: string,
  token?: string
): Promise<DocumentComparisonResult> {
  if (!isBackendConfigured()) {
    const docs = await demoAdapter.getDocuments();
    const base = docs.find((d) => d.id === baseDocumentId);
    const target = docs.find((d) => d.id === targetDocumentId);
    if (!base || !target) throw new Error("Selected documents not found.");
    const mismatch =
      base.category !== target.category
        ? `Document types differ (${base.category} vs ${target.category}); clauses may not be directly equivalent.`
        : null;
    return {
      id: `comp-demo-${Date.now()}`,
      base_document_id: base.id,
      target_document_id: target.id,
      base_category: base.category,
      target_category: target.category,
      type_mismatch_warning: mismatch,
      summary: `Demo comparison between ${base.title} (${base.pageCount} pages) and ${target.title} (${target.pageCount} pages). Connect the FastAPI backend with Gemini for live clause-by-clause AI comparison.`,
      matching_clauses: [
        {
          topic: "Written Notice Requirement",
          base_page: 1,
          target_page: 1,
          detail: "Both documents specify formal written notice procedures.",
        },
      ],
      differences: [
        {
          topic: "Primary Obligations & Financial Terms",
          base_summary: `${base.category} obligations (${base.title})`,
          target_summary: `${target.category} obligations (${target.title})`,
          base_page: 1,
          target_page: 1,
          impact: "high",
        },
      ],
      missing_in_target: [
        {
          topic: "Document-Specific Schedule",
          base_page: 5,
          detail: `Specific clause from ${base.title} does not appear in ${target.title}.`,
        },
      ],
      missing_in_base: [],
      created_at: new Date().toISOString(),
    };
  }
  return apiRequest<DocumentComparisonResult>("/documents/compare", {
    method: "POST",
    body: JSON.stringify({
      base_document_id: baseDocumentId,
      target_document_id: targetDocumentId,
    }),
    token,
  });
}
