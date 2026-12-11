"use client";

import React, { useEffect, useState } from "react";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import type { DocumentRecord } from "@/types/policy-reader";

interface RenameDocumentDialogProps {
  doc: DocumentRecord | null;
  onClose: () => void;
  onConfirm: (documentId: string, newTitle: string) => Promise<void>;
}

export function RenameDocumentDialog({ doc, onClose, onConfirm }: RenameDocumentDialogProps) {
  const [title, setTitle] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (doc) {
      setTitle(doc.title);
      setError("");
    }
  }, [doc]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!doc) return;
    const trimmed = title.trim();
    if (!trimmed) {
      setError("Document name cannot be empty.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await onConfirm(doc.id, trimmed);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to rename document.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      open={Boolean(doc)}
      onClose={onClose}
      title="Rename Document"
      description={doc ? `Case ${doc.caseId}` : undefined}
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-md">
        <div className="flex flex-col gap-gutter-xs">
          <label htmlFor="rename-doc-input" className="font-label text-label-md text-light-on-surface">
            Document name
          </label>
          <input
            id="rename-doc-input"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-container-lowest text-body-md text-light-on-surface focus:outline-none focus:border-light-primary"
          />
          {error && <p className="font-body text-body-sm text-light-error">{error}</p>}
        </div>
        <div className="flex items-center justify-end gap-gutter-sm">
          <Button variant="outline" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? "Saving..." : "Save name"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

interface DeleteDocumentDialogProps {
  doc: DocumentRecord | null;
  onClose: () => void;
  onConfirm: (documentId: string) => Promise<void>;
}

export function DeleteDocumentDialog({ doc, onClose, onConfirm }: DeleteDocumentDialogProps) {
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setError("");
  }, [doc]);

  const handleDelete = async () => {
    if (!doc) return;
    setDeleting(true);
    setError("");
    try {
      await onConfirm(doc.id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete document.");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Dialog
      open={Boolean(doc)}
      onClose={onClose}
      title="Delete Document Permanently"
      description="This action cannot be undone."
    >
      <div className="flex flex-col gap-gutter-md">
        <div className="rounded-md bg-light-error-container border border-light-outline-variant p-gutter-md flex items-start gap-gutter-sm">
          <AlertTriangle className="w-5 h-5 text-light-on-error-container shrink-0 mt-0.5" aria-hidden="true" />
          <div className="flex flex-col gap-gutter-xs">
            <p className="font-title text-title-md text-light-on-error-container">
              {doc?.title}
            </p>
            <p className="font-body text-body-sm text-light-on-error-container">
              Deleting this document permanently removes the original file, extracted text, embeddings, analysis findings, and chat history from your workspace.
            </p>
          </div>
        </div>
        {error && <p className="font-body text-body-sm text-light-error">{error}</p>}
        <div className="flex items-center justify-end gap-gutter-sm">
          <Button variant="outline" onClick={onClose} disabled={deleting}>
            Cancel
          </Button>
          <Button variant="destructive" onClick={handleDelete} disabled={deleting}>
            {deleting ? "Deleting..." : "Delete permanently"}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
