export const API_CONFIG = {
  baseUrl: process.env.NEXT_PUBLIC_API_BASE_URL || "",
  demoModeEnv: process.env.NEXT_PUBLIC_DEMO_MODE !== "false",
  maxFileSizeBytes: 25 * 1024 * 1024, // 25 MB
  supportedExtensions: [".pdf", ".docx", ".txt", ".jpg", ".jpeg", ".png", ".webp"],
  supportedMimeTypes: [
    "application/pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "text/plain",
    "image/jpeg",
    "image/png",
    "image/webp",
  ],
} as const;

export function isBackendConfigured(): boolean {
  return Boolean(API_CONFIG.baseUrl && !API_CONFIG.demoModeEnv);
}
