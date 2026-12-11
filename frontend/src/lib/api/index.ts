/**
 * Policy Reader — Centralized API Service Layer
 *
 * Backend Architecture Contract (FastAPI + Supabase):
 * - When NEXT_PUBLIC_API_BASE_URL is configured and NEXT_PUBLIC_DEMO_MODE is "false",
 *   these functions call the FastAPI backend and Supabase Auth.
 * - Otherwise, they route cleanly to the isolated Demo Mode adapter.
 */

import { apiRequest, pingBackendHealth } from "./client";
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
  DocumentRecord,
  ExplanationLanguage,
  ExtractedFieldItem,
  ProcessingStatus,
  UserProfile,
} from "@/types/policy-reader";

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
}): Promise<AuthSession> {
  if (!isBackendConfigured()) {
    return demoAdapter.registerUser(input);
  }
  const supabase = getSupabaseClient();
  if (supabase) {
    const { data, error } = await supabase.auth.signUp({
      email: input.email,
      password: input.password,
      options: { data: { full_name: input.fullName } },
    });
    if (error) throw new Error(error.message);
    const user: UserProfile = {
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
      user,
      accessToken: data.session?.access_token ?? "",
      expiresAt: new Date(Date.now() + 3600_000).toISOString(),
      isDemo: false,
    };
  }
  return apiRequest<AuthSession>("/auth/register", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function loginUser(input: {
  email: string;
  password: string;
}): Promise<AuthSession> {
  if (!isBackendConfigured()) {
    return demoAdapter.loginUser(input);
  }
  const supabase = getSupabaseClient();
  if (supabase) {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: input.email,
      password: input.password,
    });
    if (error) throw new Error(error.message);
    const fullName = (data.user?.user_metadata?.full_name as string) || input.email;
    const user: UserProfile = {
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
      user,
      accessToken: data.session?.access_token ?? "",
      expiresAt: new Date((data.session?.expires_at ?? 0) * 1000).toISOString(),
      isDemo: false,
    };
  }
  return apiRequest<AuthSession>("/auth/login", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function logoutUser(): Promise<void> {
  if (!isBackendConfigured()) {
    return demoAdapter.logoutUser();
  }
  const supabase = getSupabaseClient();
  if (supabase) {
    await supabase.auth.signOut();
    return;
  }
  await apiRequest<void>("/auth/logout", { method: "POST" });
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
      return {
        user: {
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
        },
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
  if (supabase) {
    const { error } = await supabase.auth.resetPasswordForEmail(email);
    if (error) throw new Error(error.message);
    return { message: "Password recovery email sent." };
  }
  return apiRequest<{ message: string }>("/auth/forgot-password", {
    method: "POST",
    body: JSON.stringify({ email }),
  });
}

export async function updateUserProfile(
  updates: Partial<UserProfile>,
  token?: string
): Promise<UserProfile> {
  if (!isBackendConfigured()) {
    return demoAdapter.updateUserProfile(updates);
  }
  return apiRequest<UserProfile>("/users/me", {
    method: "PATCH",
    body: JSON.stringify(updates),
    token,
  });
}

export async function deleteUserAccount(token?: string): Promise<void> {
  if (!isBackendConfigured()) {
    return demoAdapter.deleteUserAccount();
  }
  return apiRequest<void>("/users/me", { method: "DELETE", token });
}

export async function uploadDocument(input: {
  file?: File;
  pastedText?: string;
  title?: string;
  category?: DocumentCategory;
  onProgress?: (pct: number) => void;
  token?: string;
}): Promise<DocumentRecord> {
  if (!isBackendConfigured()) {
    return demoAdapter.uploadDocument(input);
  }
  const formData = new FormData();
  if (input.file) formData.append("file", input.file);
  if (input.pastedText) formData.append("text", input.pastedText);
  if (input.title) formData.append("title", input.title);
  if (input.category) formData.append("category", input.category);

  return apiRequest<DocumentRecord>("/documents/upload", {
    method: "POST",
    body: formData,
    token: input.token,
  });
}

export async function getDocuments(token?: string): Promise<DocumentRecord[]> {
  if (!isBackendConfigured()) {
    return demoAdapter.getDocuments();
  }
  return apiRequest<DocumentRecord[]>("/documents", { token });
}

export async function getDocumentById(id: string, token?: string): Promise<DocumentRecord | null> {
  if (!isBackendConfigured()) {
    return demoAdapter.getDocumentById(id);
  }
  return apiRequest<DocumentRecord>(`/documents/${encodeURIComponent(id)}`, { token });
}

export async function getProcessingStatus(
  documentId: string,
  options?: { advanceDemoStep?: boolean; token?: string }
): Promise<ProcessingStatus | null> {
  if (!isBackendConfigured()) {
    return demoAdapter.getProcessingStatus(documentId, options?.advanceDemoStep);
  }
  return apiRequest<ProcessingStatus>(`/documents/${encodeURIComponent(documentId)}/status`, {
    token: options?.token,
  });
}

export async function getAnalysisReport(
  documentId: string,
  token?: string
): Promise<DocumentOverview | null> {
  if (!isBackendConfigured()) {
    return demoAdapter.getAnalysisReport(documentId);
  }
  return apiRequest<DocumentOverview>(`/documents/${encodeURIComponent(documentId)}/overview`, {
    token,
  });
}

export async function getFindings(
  documentId: string,
  token?: string
): Promise<AnalysisFinding[]> {
  if (!isBackendConfigured()) {
    return demoAdapter.getFindings(documentId);
  }
  return apiRequest<AnalysisFinding[]>(`/documents/${encodeURIComponent(documentId)}/findings`, {
    token,
  });
}

export async function getExtractedFields(
  documentId: string,
  token?: string
): Promise<ExtractedFieldItem[]> {
  if (!isBackendConfigured()) {
    return demoAdapter.getExtractedFields(documentId);
  }
  return apiRequest<ExtractedFieldItem[]>(
    `/documents/${encodeURIComponent(documentId)}/extracted-fields`,
    { token }
  );
}

export async function extractCustomInformation(
  documentId: string,
  query: string,
  token?: string
): Promise<ExtractedFieldItem> {
  if (!isBackendConfigured()) {
    return demoAdapter.extractCustomInformation(documentId, query);
  }
  return apiRequest<ExtractedFieldItem>(
    `/documents/${encodeURIComponent(documentId)}/extract`,
    {
      method: "POST",
      body: JSON.stringify({ query }),
      token,
    }
  );
}

export async function getChatHistory(
  documentId: string,
  token?: string
): Promise<ChatMessage[]> {
  if (!isBackendConfigured()) {
    return demoAdapter.getChatHistory(documentId);
  }
  return apiRequest<ChatMessage[]>(`/documents/${encodeURIComponent(documentId)}/chat`, {
    token,
  });
}

export async function sendChatMessage(
  documentId: string,
  question: string,
  token?: string
): Promise<ChatMessage> {
  if (!isBackendConfigured()) {
    return demoAdapter.sendChatMessage(documentId, question);
  }
  return apiRequest<ChatMessage>(`/documents/${encodeURIComponent(documentId)}/chat`, {
    method: "POST",
    body: JSON.stringify({ question }),
    token,
  });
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
  return apiRequest<ClauseExplanationResponse>(
    `/documents/${encodeURIComponent(input.documentId)}/clauses/explain`,
    {
      method: "POST",
      body: JSON.stringify(input),
      token,
    }
  );
}

export async function renameDocument(
  documentId: string,
  newTitle: string,
  token?: string
): Promise<DocumentRecord> {
  if (!isBackendConfigured()) {
    return demoAdapter.renameDocument(documentId, newTitle);
  }
  return apiRequest<DocumentRecord>(`/documents/${encodeURIComponent(documentId)}`, {
    method: "PATCH",
    body: JSON.stringify({ title: newTitle }),
    token,
  });
}

export async function deleteDocument(documentId: string, token?: string): Promise<void> {
  if (!isBackendConfigured()) {
    return demoAdapter.deleteDocument(documentId);
  }
  return apiRequest<void>(`/documents/${encodeURIComponent(documentId)}`, {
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
  return apiRequest<AnalysisReportExport>(`/documents/${encodeURIComponent(documentId)}/report`, {
    token,
  });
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
  return apiRequest<DocumentOverview>(
    `/documents/${encodeURIComponent(documentId)}/analyze?force=${force}`,
    { method: "POST", token }
  );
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
