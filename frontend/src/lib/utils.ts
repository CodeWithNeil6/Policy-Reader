import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type { DocumentStatus, RiskPriority, VerificationStatus } from "@/types/policy-reader";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  const val = bytes / Math.pow(k, i);
  return `${val >= 10 || i === 0 ? val.toFixed(0) : val.toFixed(1)} ${sizes[i]}`;
}

export function formatDateShort(iso: string | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function getStatusLabel(status: DocumentStatus): string {
  switch (status) {
    case "uploaded":
      return "Uploaded";
    case "validating":
      return "Validating";
    case "extracting_text":
      return "Extracting text";
    case "ocr_processing":
      return "OCR processing";
    case "structuring":
      return "Structuring document";
    case "ai_analysis":
      return "AI analysis";
    case "verification":
      return "Verification";
    case "completed":
      return "Completed";
    case "completed_with_warnings":
      return "Completed with warnings";
    case "failed":
      return "Failed";
  }
}

export function isProcessingStatus(status: DocumentStatus): boolean {
  return [
    "uploaded",
    "validating",
    "extracting_text",
    "ocr_processing",
    "structuring",
    "ai_analysis",
    "verification",
  ].includes(status);
}

export function getPriorityLabel(priority: RiskPriority): string {
  switch (priority) {
    case "high":
      return "High priority";
    case "medium":
      return "Medium priority";
    case "low":
      return "Low priority";
    case "informational":
      return "Informational";
  }
}

export function getVerificationLabel(status: VerificationStatus): string {
  switch (status) {
    case "verified":
      return "Verified in source";
    case "stated_in_document":
      return "Stated in document";
    case "ai_interpretation":
      return "AI interpretation";
    case "uncertain":
      return "Uncertain / verify manually";
    case "not_present":
      return "Not stated in document";
    case "unreadable":
      return "Unreadable page";
  }
}

export function getInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "PR";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}
