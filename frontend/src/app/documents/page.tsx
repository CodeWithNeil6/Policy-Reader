"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowUpDown,
  Edit2,
  FileUp,
  LayoutGrid,
  List,
  Lock,
  Search,
  Trash2,
} from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { DocumentStatusBadge } from "@/components/documents/status-badge";
import {
  DeleteDocumentDialog,
  RenameDocumentDialog,
} from "@/components/documents/document-actions-modals";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/auth-context";
import { deleteDocument, getDocuments, renameDocument } from "@/lib/api";
import { formatDateShort, isProcessingStatus } from "@/lib/utils";
import type { DocumentRecord } from "@/types/policy-reader";

export default function DocumentHistoryPage() {
  const router = useRouter();
  const { session, isLoading: authLoading, isDemoMode } = useAuth();
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sortBy, setSortBy] = useState<"newest" | "oldest" | "name">("newest");
  const [viewMode, setViewMode] = useState<"list" | "grid">("list");
  const [renameTarget, setRenameTarget] = useState<DocumentRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DocumentRecord | null>(null);

  const loadDocs = useCallback(async () => {
    if (authLoading) return;
    if (!isDemoMode && !session?.accessToken) {
      setLoading(false);
      router.push("/login");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const list = await getDocuments(session?.accessToken);
      setDocuments(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load documents.");
    } finally {
      setLoading(false);
    }
  }, [authLoading, isDemoMode, session?.accessToken, router]);

  useEffect(() => {
    loadDocs();
  }, [loadDocs]);

  const filteredDocs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return documents
      .filter((doc) => {
        if (
          q &&
          !doc.title.toLowerCase().includes(q) &&
          !doc.caseId.toLowerCase().includes(q)
        ) {
          return false;
        }
        if (typeFilter !== "all" && doc.category !== typeFilter) return false;
        if (statusFilter === "completed" && doc.status !== "completed") return false;
        if (statusFilter === "warnings" && doc.status !== "completed_with_warnings") return false;
        if (statusFilter === "processing" && !isProcessingStatus(doc.status)) return false;
        if (statusFilter === "failed" && doc.status !== "failed") return false;
        return true;
      })
      .sort((a, b) => {
        if (sortBy === "name") return a.title.localeCompare(b.title);
        const ta = new Date(a.uploadedAt).getTime();
        const tb = new Date(b.uploadedAt).getTime();
        return sortBy === "newest" ? tb - ta : ta - tb;
      });
  }, [documents, searchQuery, typeFilter, statusFilter, sortBy]);

  const handleRename = async (docId: string, newTitle: string) => {
    const updated = await renameDocument(docId, newTitle, session?.accessToken);
    setDocuments((prev) => prev.map((d) => (d.id === docId ? updated : d)));
  };

  const handleDelete = async (docId: string) => {
    await deleteDocument(docId, session?.accessToken);
    setDocuments((prev) => prev.filter((d) => d.id !== docId));
  };

  return (
    <AppShell
      title="Document History & Management"
      subtitle="Every uploaded document maintains its own isolated analysis, extracted clauses, and chat history."
      breadcrumbs={[{ label: "Dashboard", href: "/dashboard" }, { label: "My Documents" }]}
      headerActions={
        <Link href="/upload">
          <Button size="sm">
            <FileUp className="w-4 h-4" aria-hidden="true" />
            <span>Upload Document</span>
          </Button>
        </Link>
      }
    >
      <main className="flex-1 p-gutter-md md:p-gutter-lg flex flex-col gap-gutter-lg max-w-6xl w-full">
        {error && (
          <div
            role="alert"
            className="rounded-md bg-light-error-container border border-light-outline-variant px-gutter-md py-gutter-sm font-body text-body-sm text-light-on-error-container"
          >
            {error}
          </div>
        )}

        {/* Search and Filters */}
        <section
          aria-label="Search and filter documents"
          className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-gutter-md"
        >
          <div className="relative flex-1 max-w-md">
            <Search
              className="w-4 h-4 text-light-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by document name or case ID..."
              aria-label="Search documents"
              className="w-full pl-9 pr-4 py-2 rounded-full border border-light-outline-variant bg-light-surface-container-lowest text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:outline-none focus:border-light-primary"
            />
          </div>

          <div className="flex flex-wrap items-center gap-gutter-sm">
            <select
              aria-label="Filter by document type"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="px-gutter-md py-2 rounded-full border border-light-outline-variant bg-light-surface-container-lowest text-label-md font-label text-light-on-surface"
            >
              <option value="all">All document types</option>
              <option value="Rental Agreement">Rental Agreement</option>
              <option value="Land & Property">Land &amp; Property</option>
              <option value="Employment Contract">Employment Contract</option>
              <option value="Loan Agreement">Loan Agreement</option>
              <option value="Insurance Policy">Insurance Policy</option>
              <option value="Privacy Policy">Privacy Policy</option>
              <option value="Other">Other</option>
            </select>

            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-gutter-md py-2 rounded-full border border-light-outline-variant bg-light-surface-container-lowest text-label-md font-label text-light-on-surface"
            >
              <option value="all">All statuses</option>
              <option value="completed">Completed</option>
              <option value="warnings">Completed with warnings</option>
              <option value="processing">Processing</option>
              <option value="failed">Failed</option>
            </select>

            <button
              type="button"
              onClick={() =>
                setSortBy((s) => (s === "newest" ? "oldest" : s === "oldest" ? "name" : "newest"))
              }
              className="inline-flex items-center gap-gutter-xs px-gutter-md py-2 rounded-full border border-light-outline-variant bg-light-surface-container-lowest font-label text-label-md text-light-on-surface hover:bg-light-surface-container"
            >
              <ArrowUpDown className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{sortBy === "newest" ? "Newest" : sortBy === "oldest" ? "Oldest" : "Name"}</span>
            </button>

            <div className="inline-flex rounded-full border border-light-outline-variant bg-light-surface-container-lowest p-0.5">
              <button
                type="button"
                aria-label="List view"
                aria-pressed={viewMode === "list"}
                onClick={() => setViewMode("list")}
                className={`p-1.5 rounded-full ${
                  viewMode === "list"
                    ? "bg-light-secondary-container text-light-on-secondary-container"
                    : "text-light-on-surface-variant"
                }`}
              >
                <List className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Grid view"
                aria-pressed={viewMode === "grid"}
                onClick={() => setViewMode("grid")}
                className={`p-1.5 rounded-full ${
                  viewMode === "grid"
                    ? "bg-light-secondary-container text-light-on-secondary-container"
                    : "text-light-on-surface-variant"
                }`}
              >
                <LayoutGrid className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </section>

        {/* Document List or Grid */}
        {loading ? (
          <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-xl text-center">
            <p className="font-body text-body-md text-light-on-surface-variant">
              Loading document history...
            </p>
          </div>
        ) : filteredDocs.length === 0 ? (
          <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-xl text-center flex flex-col items-center gap-gutter-md">
            <p className="font-title text-title-md text-light-on-surface">No documents found</p>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Adjust your filters or upload a new document to begin analysis.
            </p>
            <Link href="/upload">
              <Button size="sm">Upload Document</Button>
            </Link>
          </div>
        ) : viewMode === "list" ? (
          <section
            aria-label="Uploaded documents list"
            className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden"
          >
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                  <tr>
                    <th className="px-gutter-md py-gutter-sm font-mono text-mono-sm text-light-on-surface-variant">
                      DOCUMENT
                    </th>
                    <th className="px-gutter-md py-gutter-sm font-mono text-mono-sm text-light-on-surface-variant">
                      TYPE
                    </th>
                    <th className="px-gutter-md py-gutter-sm font-mono text-mono-sm text-light-on-surface-variant">
                      UPLOADED
                    </th>
                    <th className="px-gutter-md py-gutter-sm font-mono text-mono-sm text-light-on-surface-variant">
                      PROCESSING &amp; ANALYSIS
                    </th>
                    <th className="px-gutter-md py-gutter-sm font-mono text-mono-sm text-light-on-surface-variant text-right">
                      ACTIONS
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {filteredDocs.map((doc) => (
                    <tr
                      key={doc.id}
                      className="hover:bg-light-surface-container-low transition-colors duration-state-change"
                    >
                      <td className="px-gutter-md py-gutter-md">
                        <div className="flex flex-col gap-gutter-xs">
                          <button
                            type="button"
                            onClick={() => router.push(`/documents/${doc.id}`)}
                            className="font-title text-title-md text-light-on-surface hover:text-light-primary text-left"
                          >
                            {doc.title}
                          </button>
                          <span className="font-mono text-mono-sm text-light-on-surface-variant">
                            CASE {doc.caseId} · {doc.pageCount} PAGES · LAST ANALYSED{" "}
                            {formatDateShort(doc.lastAnalyzedAt)}
                          </span>
                        </div>
                      </td>
                      <td className="px-gutter-md py-gutter-md font-body text-body-sm text-light-on-surface whitespace-nowrap">
                        {doc.category}
                      </td>
                      <td className="px-gutter-md py-gutter-md font-body text-body-sm text-light-on-surface-variant tabular-nums whitespace-nowrap">
                        {formatDateShort(doc.uploadedAt)}
                      </td>
                      <td className="px-gutter-md py-gutter-md">
                        <DocumentStatusBadge
                          status={doc.status}
                          processedPages={doc.processedPages}
                          pageCount={doc.pageCount}
                        />
                      </td>
                      <td className="px-gutter-md py-gutter-md text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-gutter-xs">
                          {doc.status === "failed" ? (
                            <Link
                              href="/upload"
                              className="inline-flex items-center justify-center px-gutter-md py-gutter-xs rounded-full border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface font-label text-label-md hover:bg-light-surface-container"
                            >
                              Re-upload
                            </Link>
                          ) : (
                            <Link
                              href={
                                doc.status === "completed_with_warnings"
                                  ? `/documents/${doc.id}?view=status`
                                  : `/documents/${doc.id}`
                              }
                              className="inline-flex items-center justify-center px-gutter-md py-gutter-xs rounded-full bg-light-secondary-container text-light-on-secondary-container font-label text-label-md hover:bg-light-surface-variant"
                            >
                              {doc.status === "completed_with_warnings" ? "Inspect" : "Open"}
                            </Link>
                          )}
                          <button
                            type="button"
                            onClick={() => setRenameTarget(doc)}
                            aria-label={`Rename ${doc.title}`}
                            className="inline-flex items-center justify-center w-8 h-8 rounded-full border border-light-outline-variant text-light-on-surface-variant hover:text-light-on-surface hover:bg-light-surface-container"
                          >
                            <Edit2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(doc)}
                            aria-label={`Delete ${doc.title}`}
                            className="inline-flex items-center justify-center w-8 h-8 rounded-full border border-light-outline-variant text-light-on-surface-variant hover:text-light-error hover:bg-light-error-container"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ) : (
          <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-gutter-md">
            {filteredDocs.map((doc) => (
              <article
                key={doc.id}
                className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col justify-between gap-gutter-md"
              >
                <div className="flex flex-col gap-gutter-xs">
                  <div className="flex items-center justify-between gap-gutter-sm">
                    <span className="font-mono text-mono-sm text-light-on-surface-variant">
                      CASE {doc.caseId}
                    </span>
                    <DocumentStatusBadge
                      status={doc.status}
                      processedPages={doc.processedPages}
                      pageCount={doc.pageCount}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => router.push(`/documents/${doc.id}`)}
                    className="font-title text-title-md text-light-on-surface hover:text-light-primary text-left break-words"
                  >
                    {doc.title}
                  </button>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    {doc.category} · {doc.pageCount} pages · Uploaded {formatDateShort(doc.uploadedAt)}
                  </p>
                </div>

                <div className="pt-gutter-sm border-t border-light-outline-variant flex items-center justify-between gap-gutter-sm">
                  <Link
                    href={`/documents/${doc.id}`}
                    className="inline-flex items-center justify-center px-gutter-md py-gutter-xs rounded-full bg-light-secondary-container text-light-on-secondary-container font-label text-label-md hover:bg-light-surface-variant"
                  >
                    Open
                  </Link>
                  <div className="flex items-center gap-gutter-xs">
                    <button
                      type="button"
                      onClick={() => setRenameTarget(doc)}
                      aria-label={`Rename ${doc.title}`}
                      className="inline-flex items-center justify-center w-8 h-8 rounded-full border border-light-outline-variant text-light-on-surface-variant hover:text-light-on-surface"
                    >
                      <Edit2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(doc)}
                      aria-label={`Delete ${doc.title}`}
                      className="inline-flex items-center justify-center w-8 h-8 rounded-full border border-light-outline-variant text-light-on-surface-variant hover:text-light-error hover:bg-light-error-container"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </section>
        )}

        {/* Secure Deletion Policy Note */}
        <section
          aria-label="Document retention notice"
          className="rounded-md bg-light-surface-container-low border border-light-outline-variant px-gutter-lg py-gutter-md flex flex-wrap items-center justify-between gap-gutter-md"
        >
          <div className="flex items-center gap-gutter-sm">
            <Lock className="w-4 h-4 text-light-primary shrink-0" aria-hidden="true" />
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Deleting a document permanently removes its original file, extracted text, embeddings, findings, and chat history.
            </p>
          </div>
          <span className="font-mono text-mono-sm text-light-on-surface-variant">
            {documents.length} {documents.length === 1 ? "DOCUMENT" : "DOCUMENTS"} IN WORKSPACE
          </span>
        </section>
      </main>

      <RenameDocumentDialog
        doc={renameTarget}
        onClose={() => setRenameTarget(null)}
        onConfirm={handleRename}
      />
      <DeleteDocumentDialog
        doc={deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </AppShell>
  );
}
