"use client";

import React, { useState } from "react";
import { Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { STANDARD_EXTRACTION_TEMPLATES } from "@/lib/demo-data";
import { getVerificationLabel } from "@/lib/utils";
import type { DocumentCategory, ExtractedFieldItem } from "@/types/policy-reader";

interface SmartExtractionTabProps {
  category: DocumentCategory;
  fields: ExtractedFieldItem[];
  onExtractCustom: (query: string) => Promise<void>;
  onJumpToSource: (pageNumber: number, clauseId?: string) => void;
}

const EXAMPLE_QUERIES = [
  "Find all penalties and additional charges mentioned in this document.",
  "Identify all dates and deadlines.",
  "Find every clause related to cancellation.",
];

export function SmartExtractionTab({
  category,
  fields,
  onExtractCustom,
  onJumpToSource,
}: SmartExtractionTabProps) {
  const [query, setQuery] = useState("");
  const [extracting, setExtracting] = useState(false);
  const [error, setError] = useState("");

  const recommendedFields = STANDARD_EXTRACTION_TEMPLATES[category] ?? STANDARD_EXTRACTION_TEMPLATES.Other;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;
    setExtracting(true);
    setError("");
    try {
      await onExtractCustom(trimmed);
      setQuery("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not extract requested information.");
    } finally {
      setExtracting(false);
    }
  };

  return (
    <div className="p-gutter-md lg:p-gutter-lg flex flex-col gap-gutter-md">
      {/* Custom Extraction Box */}
      <form
        onSubmit={handleSubmit}
        className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-md flex flex-col gap-gutter-sm"
      >
        <label htmlFor="custom-extract-input" className="font-title text-title-md text-light-on-surface">
          What information would you like to extract?
        </label>
        <div className="flex items-center gap-gutter-sm flex-wrap sm:flex-nowrap">
          <input
            id="custom-extract-input"
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="e.g. Find all penalties and additional charges mentioned in this document."
            className="flex-1 min-w-0 px-gutter-md py-gutter-sm rounded-full border border-light-outline-variant bg-light-surface-container-lowest text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:outline-none focus:border-light-primary"
          />
          <Button type="submit" size="sm" disabled={!query.trim() || extracting}>
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{extracting ? "Extracting..." : "Extract"}</span>
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-gutter-xs">
          <span className="font-mono text-mono-xs text-light-on-surface-variant">EXAMPLES:</span>
          {EXAMPLE_QUERIES.map((ex) => (
            <button
              key={ex}
              type="button"
              onClick={() => setQuery(ex)}
              className="px-gutter-sm py-0.5 rounded-full bg-light-surface-container-low border border-light-outline-variant font-body text-body-sm text-light-on-surface-variant hover:text-light-on-surface"
            >
              {ex}
            </button>
          ))}
        </div>

        {error && <p className="font-body text-body-sm text-light-error">{error}</p>}
      </form>

      {/* Category Standard Field Checklist */}
      <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant px-gutter-md py-gutter-sm flex flex-wrap items-center gap-gutter-xs">
        <span className="font-mono text-mono-xs text-light-on-surface-variant uppercase mr-1">
          {category} template fields:
        </span>
        {recommendedFields.map((rf) => (
          <span
            key={rf}
            className="px-gutter-xs py-0.5 rounded-sm bg-light-surface-container-lowest border border-light-outline-variant font-label text-label-md text-light-on-surface-variant"
          >
            {rf}
          </span>
        ))}
      </div>

      {/* Extracted Table */}
      <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden">
        {fields.length === 0 ? (
          <div className="p-gutter-lg text-center">
            <p className="font-body text-body-sm text-light-on-surface-variant">
              No extracted fields available yet. Use the custom extraction bar above to search this document.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                <tr>
                  <th className="px-gutter-md py-gutter-sm font-mono text-mono-sm text-light-on-surface-variant">
                    FIELD
                  </th>
                  <th className="px-gutter-md py-gutter-sm font-mono text-mono-sm text-light-on-surface-variant">
                    EXTRACTED VALUE
                  </th>
                  <th className="px-gutter-md py-gutter-sm font-mono text-mono-sm text-light-on-surface-variant">
                    SOURCE
                  </th>
                  <th className="px-gutter-md py-gutter-sm font-mono text-mono-sm text-light-on-surface-variant">
                    STATUS
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {fields.map((item) => {
                  const isMissing = item.verificationStatus === "not_present";
                  const isUnreadable = item.verificationStatus === "unreadable";
                  return (
                    <tr key={item.id} className="align-top">
                      <td className="px-gutter-md py-gutter-sm font-body text-body-sm text-light-on-surface-variant">
                        <div className="flex flex-col gap-0.5">
                          <span className="font-title text-title-md text-light-on-surface">
                            {item.fieldName}
                          </span>
                          {item.isCustom && (
                            <span className="font-mono text-mono-xs text-light-primary">
                              CUSTOM QUERY
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-gutter-md py-gutter-sm">
                        {isMissing ? (
                          <span className="font-body text-body-sm text-light-on-surface-variant italic">
                            Not stated in document
                          </span>
                        ) : isUnreadable ? (
                          <span className="font-body text-body-sm text-light-error">
                            Could not be extracted reliably (unreadable page)
                          </span>
                        ) : (
                          <div className="flex flex-col gap-1">
                            <span className="font-label text-label-lg text-light-on-surface tabular-nums">
                              {item.extractedValue}
                            </span>
                            {item.originalText && (
                              <span className="font-body text-body-sm text-light-on-surface-variant">
                                &ldquo;{item.originalText}&rdquo;
                              </span>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="px-gutter-md py-gutter-sm whitespace-nowrap">
                        {item.pageNumber ? (
                          <button
                            type="button"
                            onClick={() => onJumpToSource(item.pageNumber!, item.clauseId)}
                            className="font-mono text-mono-sm text-light-primary hover:underline text-left"
                          >
                            Page {item.pageNumber}
                            {item.clauseReference ? ` · ${item.clauseReference}` : ""}
                          </button>
                        ) : (
                          <span className="font-mono text-mono-sm text-light-on-surface-variant">
                            —
                          </span>
                        )}
                      </td>
                      <td className="px-gutter-md py-gutter-sm whitespace-nowrap">
                        <Badge
                          variant={
                            isUnreadable
                              ? "error"
                              : isMissing
                                ? "neutral"
                                : "success"
                          }
                        >
                          {getVerificationLabel(item.verificationStatus)}
                        </Badge>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
