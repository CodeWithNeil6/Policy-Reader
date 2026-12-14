"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowUpDown,
  CheckCircle2,
  Clock,
  Edit2,
  FileText,
  FileUp,
  FolderOpen,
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

export default function DashboardPage() {
  const router = useRouter();
  const { session, user, isLoading: authLoading, isDemoMode } = useAuth();
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sortBy, setSortBy] = useState<"newest" | "oldest" | "name">("newest");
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

  const stats = useMemo(() => {
    const total = documents.length;
    const completed = documents.filter((d) => d.status === "completed").length;
    const processing = documents.filter((d) => isProcessingStatus(d.status)).length;
    const warnings = documents.filter(
      (d) => d.status === "completed_with_warnings" || d.status === "failed"
    ).length;
    return { total, completed, processing, warnings };
  }, [documents]);

  const filteredDocs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return documents
      .filter((doc) => {
        if (
          q &&
          !doc.title.toLowerCase().includes(q) &&
          !doc.caseId.toLowerCase().includes(q) &&
          !doc.category.toLowerCase().includes(q)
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
      title="Dashboard"
      subtitle="Isolated legal document workspace"
      showSearch
      searchQuery={searchQuery}
      onSearchChange={setSearchQuery}
      headerActions={
        <Link href="/upload">
          <Button size="sm">
            <FileUp className="w-4 h-4" aria-hidden="true" />
            <span>Upload New Document</span>
          </Button>
        </Link>
      }
    >
      <main className="flex-1 p-gutter-md md:p-gutter-lg flex flex-col gap-gutter-lg max-w-6xl w-full">
        {/* Welcome Banner */}
        <section className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col md:flex-row items-start md:items-center justify-between gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <span className="font-mono text-mono-sm text-light-primary uppercase">
              {user?.fullName ? `${user.fullName} · Private Workspace` : "Private Workspace"}
            </span>
            <h2 className="font-headline text-headline-md text-light-on-surface">
              Welcome back!
            </h2>
            <p className="font-body text-body-md text-light-on-surface-variant">
              Understand your documents. Identify what matters. Every document is analysed in an isolated case.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-gutter-sm shrink-0">
            <Link href="/upload">
              <Button>
                <FileUp className="w-4 h-4" aria-hidden="true" />
                <span>Upload New Document</span>
              </Button>
            </Link>
            <Link href="/documents">
              <Button variant="outline">
                <FolderOpen className="w-4 h-4" aria-hidden="true" />
                <span>All Documents</span>
              </Button>
            </Link>
          </div>
        </section>

        {/* Statistics Cards */}
        <section aria-label="Workspace statistics" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md">
          <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-md flex flex-col gap-gutter-xs">
            <div className="flex items-center justify-between">
              <span className="font-mono text-mono-sm text-light-on-surface-variant uppercase">
                Total Documents
              </span>
              <FileText className="w-4 h-4 text-light-primary" aria-hidden="true" />
            </div>
            <span className="font-headline text-headline-lg text-light-on-surface tabular-nums">
              {stats.total}
            </span>
          </div>

          <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-md flex flex-col gap-gutter-xs">
            <div className="flex items-center justify-between">
              <span className="font-mono text-mono-sm text-light-on-surface-variant uppercase">
                Completed Analyses
              </span>
              <CheckCircle2 className="w-4 h-4 text-success" aria-hidden="true" />
            </div>
            <span className="font-headline text-headline-lg text-light-on-surface tabular-nums">
              {stats.completed}
            </span>
          </div>

          <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-md flex flex-col gap-gutter-xs">
            <div className="flex items-center justify-between">
              <span className="font-mono text-mono-sm text-light-on-surface-variant uppercase">
                Processing
              </span>
              <Clock className="w-4 h-4 text-info" aria-hidden="true" />
            </div>
            <span className="font-headline text-headline-lg text-light-on-surface tabular-nums">
              {stats.processing}
            </span>
          </div>

          <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-md flex flex-col gap-gutter-xs">
            <div className="flex items-center justify-between">
              <span className="font-mono text-mono-sm text-light-on-surface-variant uppercase">
                With Warnings / Halted
              </span>
              <AlertTriangle className="w-4 h-4 text-warning" aria-hidden="true" />
            </div>
            <span className="font-headline text-headline-lg text-light-on-surface tabular-nums">
              {stats.warnings}
            </span>
          </div>
        </section>

        {/* Recent Documents Section */}
        <section className="flex flex-col gap-gutter-md">
          <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-gutter-md">
            <div>
              <h2 className="font-title text-title-lg text-light-on-surface">Recent Documents</h2>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Open an analysis workspace or inspect processing coverage.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-gutter-sm">
              <div className="relative sm:hidden flex-1">
                <Search
                  className="w-4 h-4 text-light-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search..."
                  aria-label="Search recent documents"
                  className="w-full pl-9 pr-3 py-1.5 rounded-full border border-light-outline-variant bg-light-surface-container-lowest text-body-sm"
                />
              </div>
              <select
                aria-label="Filter by document type"
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                className="px-gutter-md py-1.5 rounded-full border border-light-outline-variant bg-light-surface-container-lowest font-label text-label-md text-light-on-surface"
              >
                <option value="all">All types</option>
                <option value="Rental Agreement">Rental Agreement</option>
                <option value="Land & Property">Land &amp; Property</option>
                <option value="Employment Contract">Employment Contract</option>
                <option value="Insurance Policy">Insurance Policy</option>
                <option value="Loan Agreement">Loan Agreement</option>
                <option value="Privacy Policy">Privacy Policy</option>
                <option value="Other">Other</option>
              </select>
              <select
                aria-label="Filter by status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-gutter-md py-1.5 rounded-full border border-light-outline-variant bg-light-surface-container-lowest font-label text-label-md text-light-on-surface"
              >
                <option value="all">All statuses</option>
                <option value="completed">Completed</option>
                <option value="warnings">With warnings</option>
                <option value="processing">Processing</option>
                <option value="failed">Failed</option>
              </select>
              <button
                type="button"
                onClick={() =>
                  setSortBy((s) => (s === "newest" ? "oldest" : s === "oldest" ? "name" : "newest"))
                }
                className="inline-flex items-center gap-gutter-xs px-gutter-md py-1.5 rounded-full border border-light-outline-variant bg-light-surface-container-lowest font-label text-label-md text-light-on-surface hover:bg-light-surface-container"
              >
                <ArrowUpDown className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Sort: {sortBy === "newest" ? "Newest" : sortBy === "oldest" ? "Oldest" : "Name"}</span>
              </button>
            </div>
          </div>

          {error && (
            <div className="rounded-md bg-light-error-container border border-light-outline-variant p-gutter-md flex items-center justify-between gap-gutter-md">
              <span className="font-body text-body-sm text-light-on-error-container">{error}</span>
              <Button variant="outline" size="sm" onClick={loadDocs}>
                Retry
              </Button>
            </div>
          )}

          {loading ? (
            <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-xl text-center">
              <p className="font-body text-body-md text-light-on-surface-variant">
                Loading your documents...
              </p>
            </div>
          ) : filteredDocs.length === 0 ? (
            <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-xl flex flex-col items-center text-center gap-gutter-md">
              <div className="w-12 h-12 rounded-full bg-light-secondary-container text-light-on-secondary-container inline-flex items-center justify-center">
                <FolderOpen className="w-6 h-6" aria-hidden="true" />
              </div>
              <div className="flex flex-col gap-gutter-xs max-w-md">
                <h3 className="font-title text-title-md text-light-on-surface">
                  {documents.length === 0 ? "No documents in your workspace yet" : "No matching documents"}
                </h3>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  {documents.length === 0
                    ? "Upload a legal agreement, rental lease, or policy to inspect its clauses and ask questions backed by source pages."
                    : "Try clearing your search or status filters."}
                </p>
              </div>
              <Link href="/upload">
                <Button size="sm">Upload Document</Button>
              </Link>
            </div>
          ) : (
            <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden">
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
                        STATUS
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
                              CASE {doc.caseId} · {doc.pageCount} PAGES · ANALYSED{" "}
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
                            <Link
                              href={
                                doc.status === "completed_with_warnings"
                                  ? `/documents/${doc.id}?view=status`
                                  : `/documents/${doc.id}`
                              }
                              className="inline-flex items-center justify-center px-gutter-md py-gutter-xs rounded-full bg-light-secondary-container text-light-on-secondary-container font-label text-label-md hover:bg-light-surface-variant"
                            >
                              {doc.status === "completed_with_warnings"
                                ? "Inspect"
                                : doc.status === "failed"
                                  ? "Details"
                                  : "Open"}
                            </Link>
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
            </div>
          )}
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
