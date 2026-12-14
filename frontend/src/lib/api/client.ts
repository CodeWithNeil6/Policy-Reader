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

export function uploadFormDataWithProgress<T>(
  path: string,
  formData: FormData,
  options: { token?: string; onProgress?: (pct: number) => void } = {}
): Promise<T> {
  if (!API_CONFIG.baseUrl) {
    return Promise.reject(
      new ApiError("Backend API base URL is not configured.", 503, "BACKEND_UNCONFIGURED")
    );
  }

  const url = `${API_CONFIG.baseUrl.replace(/\/$/, "")}/${path.replace(/^\//, "")}`;

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url, true);
    if (options.token) {
      xhr.setRequestHeader("Authorization", `Bearer ${options.token}`);
    }

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && options.onProgress) {
        const pct = Math.min(95, Math.max(10, Math.round((event.loaded / event.total) * 90) + 5));
        options.onProgress(pct);
      }
    };

    xhr.onload = () => {
      let payload: Record<string, unknown> = {};
      try {
        payload = xhr.responseText ? (JSON.parse(xhr.responseText) as Record<string, unknown>) : {};
      } catch {
        payload = {};
      }

      if (xhr.status >= 200 && xhr.status < 300) {
        options.onProgress?.(100);
        resolve(payload as T);
        return;
      }

      const detail =
        (typeof payload.detail === "string" && payload.detail) ||
        (typeof payload.error === "string" && payload.error) ||
        (typeof payload.message === "string" && payload.message) ||
        `HTTP ${xhr.status}`;
      reject(
        new ApiError(
          detail,
          xhr.status,
          typeof payload.code === "string" ? payload.code : undefined
        )
      );
    };

    xhr.onerror = () => {
      reject(
        new ApiError(
          "Could not reach the backend server. Please check your connection and CORS configuration.",
          0,
          "NETWORK_ERROR"
        )
      );
    };

    xhr.send(formData);
  });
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
