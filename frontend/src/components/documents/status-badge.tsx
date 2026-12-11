import React from "react";
import { AlertTriangle, CheckCircle2, Clock, XCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { getStatusLabel } from "@/lib/utils";
import type { DocumentStatus } from "@/types/policy-reader";

interface DocumentStatusBadgeProps {
  status: DocumentStatus;
  processedPages?: number;
  pageCount?: number;
}

export function DocumentStatusBadge({
  status,
  processedPages,
  pageCount,
}: DocumentStatusBadgeProps) {
  const pageText =
    typeof processedPages === "number" && typeof pageCount === "number" && pageCount > 0
      ? ` · ${processedPages}/${pageCount} pages`
      : "";

  if (status === "completed") {
    return (
      <Badge variant="success" role="status">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>Completed{pageText}</span>
      </Badge>
    );
  }

  if (status === "completed_with_warnings") {
    return (
      <Badge variant="warning" role="status">
        <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>Warnings{pageText}</span>
      </Badge>
    );
  }

  if (status === "failed") {
    return (
      <Badge variant="error" role="status">
        <XCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>Failed</span>
      </Badge>
    );
  }

  return (
    <Badge variant="info" role="status">
      <Clock className="w-3.5 h-3.5 shrink-0 pulse-subtle" aria-hidden="true" />
      <span>{getStatusLabel(status)}</span>
    </Badge>
  );
}
