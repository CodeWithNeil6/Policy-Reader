import { API_CONFIG } from "./config";

export class ApiError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit & { token?: string } = {}
): Promise<T> {
  if (!API_CONFIG.baseUrl) {
    throw new ApiError("Backend API base URL is not configured.", 503, "BACKEND_UNCONFIGURED");
  }

  const url = `${API_CONFIG.baseUrl.replace(/\/$/, "")}/${path.replace(/^\//, "")}`;
  const headers = new Headers(options.headers);

  if (!(options.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (options.token) {
    headers.set("Authorization", `Bearer ${options.token}`);
  }

  const response = await fetch(url, {
    ...options,
    headers,
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new ApiError(
      payload?.detail || payload?.error || payload?.message || `HTTP ${response.status}`,
      response.status,
      payload?.code
    );
  }

  return payload as T;
}

export async function pingBackendHealth(): Promise<{ ok: boolean; latencyMs?: number }> {
  if (!API_CONFIG.baseUrl) return { ok: false };
  const start = performance.now();
  try {
    const url = `${API_CONFIG.baseUrl.replace(/\/$/, "")}/health`;
    const res = await fetch(url, { cache: "no-store" });
    return {
      ok: res.ok,
      latencyMs: Math.round(performance.now() - start),
    };
  } catch {
    return { ok: false };
  }
}
