"use client";

import React, { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowRight,
  Ban,
  Camera,
  CheckCircle2,
  ClipboardPaste,
  Cloud,
  CloudOff,
  FileWarning,
  FolderOpen,
  Image as ImageIcon,
  Trash2,
  Upload,
  UploadCloud,
} from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/auth-context";
import { checkBackendHealth, getDocuments, startDocumentProcessing, uploadDocument } from "@/lib/api";
import { API_CONFIG, isBackendConfigured } from "@/lib/api/config";
import { formatBytes } from "@/lib/utils";
import type { DocumentCategory, UploadQueueItem } from "@/types/policy-reader";

const DOCUMENT_CATEGORIES: DocumentCategory[] = [
  "Rental Agreement",
  "Land & Property",
  "Employment Contract",
  "Loan Agreement",
  "Insurance Policy",
  "Privacy Policy",
  "Terms & Conditions",
  "Service Agreement",
  "Other",
];

function UploadPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { session } = useAuth();

  const [inputMode, setInputMode] = useState<"file" | "paste" | "camera">(
    searchParams.get("mode") === "paste" ? "paste" : "file"
  );
  const [queue, setQueue] = useState<UploadQueueItem[]>([]);
  const [existingNames, setExistingNames] = useState<string[]>([]);
  const [dragActive, setDragActive] = useState(false);
  const [pastedTitle, setPastedTitle] = useState("");
  const [pastedText, setPastedText] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<DocumentCategory>("Other");
  const [connectionState, setConnectionState] = useState<"connected" | "demo">("demo");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");

  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const cancelledIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    checkBackendHealth().then((res) => {
      setConnectionState(res.ok ? "connected" : "demo");
    });
    getDocuments(session?.accessToken)
      .then((docs) => setExistingNames(docs.map((d) => d.fileName.toLowerCase())))
      .catch(() => {});
  }, [session?.accessToken]);

  const validateClientFile = useCallback(
    async (file: File): Promise<UploadQueueItem> => {
      const localId = `q-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const extMatch = file.name.toLowerCase().match(/\.[^.]+$/);
      const ext = extMatch ? extMatch[0] : "";
      const errors: string[] = [];
      const warnings: string[] = [];

      if (!API_CONFIG.supportedExtensions.includes(ext as (typeof API_CONFIG.supportedExtensions)[number])) {
        errors.push(
          `Unsupported file extension "${ext || "unknown"}". Allowed: PDF, DOCX, TXT, JPG, JPEG, PNG, WEBP.`
        );
      }

      if (file.size === 0) {
        errors.push("File is empty (0 bytes) and cannot be analysed.");
      } else if (file.size > API_CONFIG.maxFileSizeBytes) {
        errors.push(`File exceeds maximum size of 25 MB (${formatBytes(file.size)}).`);
      }

      // Check basic PDF magic header for corrupted / spoofed PDF files
      if (ext === ".pdf" && file.size > 0) {
        try {
          const head = await file.slice(0, 8).text();
          if (!head.startsWith("%PDF-")) {
            errors.push("Corrupted or invalid PDF file signature.");
          }
        } catch {
          errors.push("Unable to read file contents.");
        }
      }

      const isDuplicate =
        existingNames.includes(file.name.toLowerCase()) ||
        queue.some((q) => q.filename.toLowerCase() === file.name.toLowerCase());
      if (isDuplicate && errors.length === 0) {
        warnings.push(
          "A document with this filename already exists in your workspace. Submitting will create a separate independent analysis case."
        );
      }

      const passed = errors.length === 0;
      return {
        localId,
        file,
        filename: file.name,
        sizeBytes: file.size,
        sizeText: formatBytes(file.size),
        mimeType: file.type || ext.replace(".", "") || "file",
        progress: 0,
        status: passed ? "ready" : "rejected",
        validation: {
          passed,
          errors,
          warnings,
          isDuplicate,
        },
      };
    },
    [existingNames, queue]
  );

  const handleFilesAdded = useCallback(
    async (fileList: FileList | File[] | null) => {
      if (!fileList || fileList.length === 0) return;
      const files = Array.from(fileList);
      const items = await Promise.all(files.map(validateClientFile));
      setQueue((prev) => [...prev, ...items]);
    },
    [validateClientFile]
  );

  const handleAddPastedText = () => {
    const trimmed = pastedText.trim();
    if (trimmed.length < 20) {
      setSubmitError("Please paste at least 20 characters of document text to validate.");
      return;
    }
    setSubmitError("");
    const filename =
      (pastedTitle.trim() || "Pasted_Document").replace(/\.txt$/i, "") + ".txt";
    const bytes = new Blob([trimmed]).size;
    const item: UploadQueueItem = {
      localId: `q-paste-${Date.now()}`,
      pastedText: trimmed,
      filename,
      sizeBytes: bytes,
      sizeText: formatBytes(bytes),
      mimeType: "text/plain",
      progress: 0,
      status: "ready",
      validation: {
        passed: true,
        errors: [],
        warnings: [],
        detectedPages: Math.max(1, Math.ceil(trimmed.length / 1800)),
      },
    };
    setQueue((prev) => [...prev, item]);
    setPastedText("");
    setPastedTitle("");
  };

  const removeQueueItem = (localId: string) => {
    cancelledIdsRef.current.add(localId);
    setQueue((prev) => prev.filter((item) => item.localId !== localId));
  };

  const readyItems = queue.filter((i) => i.validation.passed && i.status !== "cancelled");

  const handleStartAnalysis = async () => {
    if (readyItems.length === 0) return;
    setIsSubmitting(true);
    setSubmitError("");
    let lastCreatedDocId: string | null = null;

    try {
      for (const item of readyItems) {
        if (cancelledIdsRef.current.has(item.localId)) continue;

        setQueue((prev) =>
          prev.map((q) => (q.localId === item.localId ? { ...q, status: "uploading", progress: 10 } : q))
        );

        try {
          const created = await uploadDocument({
            file: item.file,
            pastedText: item.pastedText,
            title: item.filename,
            category: selectedCategory,
            allowDuplicate: Boolean(item.validation.isDuplicate),
            token: session?.accessToken,
            onProgress: (pct) => {
              setQueue((prev) =>
                prev.map((q) => (q.localId === item.localId ? { ...q, progress: pct } : q))
              );
            },
          });

          if (cancelledIdsRef.current.has(item.localId)) continue;

          if (isBackendConfigured()) {
            await startDocumentProcessing(created.id, false, session?.accessToken).catch(() => null);
          }

          lastCreatedDocId = created.id;
          setQueue((prev) =>
            prev.map((q) =>
              q.localId === item.localId
                ? { ...q, status: "uploaded", progress: 100, documentId: created.id }
                : q
            )
          );
        } catch (itemErr) {
          setQueue((prev) =>
            prev.map((q) =>
              q.localId === item.localId ? { ...q, status: "failed", progress: 0 } : q
            )
          );
          throw itemErr;
        }
      }

      if (lastCreatedDocId) {
        router.push(`/documents/${lastCreatedDocId}`);
      }
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "Upload failed. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AppShell
      title="Upload & Validate Document"
      subtitle="Files are validated for integrity, format, and readability before entering an isolated analysis case."
      breadcrumbs={[{ label: "Dashboard", href: "/dashboard" }, { label: "Upload" }]}
      headerActions={
        <span className="font-mono text-mono-sm text-light-on-surface-variant">
          MAX 25 MB PER FILE
        </span>
      }
    >
      <main className="flex-1 p-gutter-md md:p-gutter-lg flex flex-col gap-gutter-lg max-w-5xl w-full">
        {/* Input Method Selector */}
        <div className="flex flex-wrap items-center justify-between gap-gutter-md">
          <div className="flex flex-wrap items-center gap-gutter-sm">
            <button
              type="button"
              onClick={() => setInputMode("file")}
              className={`inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-full font-label text-label-md transition-colors ${
                inputMode === "file"
                  ? "bg-light-secondary-container text-light-on-secondary-container border border-light-primary-container"
                  : "border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface-variant hover:text-light-on-surface"
              }`}
            >
              <Upload className="w-4 h-4" aria-hidden="true" />
              <span>Upload File</span>
            </button>

            <button
              type="button"
              onClick={() => setInputMode("paste")}
              className={`inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-full font-label text-label-md transition-colors ${
                inputMode === "paste"
                  ? "bg-light-secondary-container text-light-on-secondary-container border border-light-primary-container"
                  : "border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface-variant hover:text-light-on-surface"
              }`}
            >
              <ClipboardPaste className="w-4 h-4" aria-hidden="true" />
              <span>Paste Document Text</span>
            </button>

            <button
              type="button"
              onClick={() => setInputMode("camera")}
              className={`inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-full font-label text-label-md transition-colors ${
                inputMode === "camera"
                  ? "bg-light-secondary-container text-light-on-secondary-container border border-light-primary-container"
                  : "border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface-variant hover:text-light-on-surface"
              }`}
            >
              <Camera className="w-4 h-4" aria-hidden="true" />
              <span>Camera &amp; Mobile Gallery</span>
            </button>
          </div>

          <div className="flex items-center gap-gutter-xs">
            <label htmlFor="doc-category-select" className="font-mono text-mono-sm text-light-on-surface-variant">
              CATEGORY:
            </label>
            <select
              id="doc-category-select"
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value as DocumentCategory)}
              className="px-gutter-md py-1.5 rounded-full border border-light-outline-variant bg-light-surface-container-lowest font-label text-label-md text-light-on-surface"
            >
              {DOCUMENT_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Upload Area by Mode */}
        {inputMode === "file" && (
          <section
            aria-label="File upload dropzone"
            className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-gutter-md md:p-gutter-lg"
          >
            <div
              tabIndex={0}
              role="button"
              aria-label="Drag and drop files here, or press Enter to browse for files"
              onClick={() => fileInputRef.current?.click()}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              onDragEnter={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={(e) => {
                e.preventDefault();
                setDragActive(false);
              }}
              onDrop={(e) => {
                e.preventDefault();
                setDragActive(false);
                handleFilesAdded(e.dataTransfer.files);
              }}
              className={`rounded-md border border-dashed border-light-outline p-gutter-xl flex flex-col items-center text-center gap-gutter-md cursor-pointer transition-colors duration-state-change ${
                dragActive
                  ? "bg-light-secondary-container"
                  : "bg-light-surface-container-low hover:bg-light-surface-container"
              }`}
            >
              <div className="w-12 h-12 rounded-full bg-light-secondary-container text-light-on-secondary-container inline-flex items-center justify-center">
                <UploadCloud className="w-6 h-6" aria-hidden="true" />
              </div>
              <div className="flex flex-col gap-gutter-xs">
                <h2 className="font-title text-title-lg text-light-on-surface">
                  Drag &amp; drop files here
                </h2>
                <p className="font-body text-body-md text-light-on-surface-variant">
                  Supported formats: PDF (digital &amp; scanned), DOCX, TXT, JPG, JPEG, PNG, and WEBP.
                </p>
              </div>
              <div className="pt-gutter-xs">
                <Button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    fileInputRef.current?.click();
                  }}
                >
                  <FolderOpen className="w-4 h-4" aria-hidden="true" />
                  <span>Browse files</span>
                </Button>
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept=".pdf,.docx,.txt,.jpg,.jpeg,.png,.webp"
                  className="hidden"
                  onChange={(e) => {
                    handleFilesAdded(e.target.files);
                    e.target.value = "";
                  }}
                />
              </div>
            </div>
          </section>
        )}

        {inputMode === "paste" && (
          <section
            aria-label="Paste document text"
            className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md"
          >
            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="paste-title" className="font-label text-label-md text-light-on-surface">
                Document title
              </label>
              <input
                id="paste-title"
                type="text"
                value={pastedTitle}
                onChange={(e) => setPastedTitle(e.target.value)}
                placeholder="e.g. SaaS_Terms_of_Service_2026"
                className="w-full px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-container-lowest text-body-md text-light-on-surface focus:outline-none focus:border-light-primary"
              />
            </div>

            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="paste-body" className="font-label text-label-md text-light-on-surface">
                Document text
              </label>
              <textarea
                id="paste-body"
                rows={8}
                value={pastedText}
                onChange={(e) => setPastedText(e.target.value)}
                placeholder="Paste the full contract, privacy policy, or agreement text here..."
                className="w-full px-gutter-md py-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-container-lowest text-body-md text-light-on-surface focus:outline-none focus:border-light-primary"
              />
            </div>

            <div className="flex items-center justify-between flex-wrap gap-gutter-sm">
              <span className="font-mono text-mono-sm text-light-on-surface-variant">
                {pastedText.trim().length} CHARACTERS
              </span>
              <Button onClick={handleAddPastedText}>
                <ClipboardPaste className="w-4 h-4" aria-hidden="true" />
                <span>Add to Validation Queue</span>
              </Button>
            </div>
          </section>
        )}

        {inputMode === "camera" && (
          <section
            aria-label="Mobile camera and gallery upload"
            className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg grid grid-cols-1 md:grid-cols-2 gap-gutter-md"
          >
            <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant p-gutter-lg flex flex-col items-start gap-gutter-md">
              <div className="w-10 h-10 rounded-full bg-light-secondary-container text-light-on-secondary-container inline-flex items-center justify-center">
                <Camera className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="flex flex-col gap-gutter-xs">
                <h2 className="font-title text-title-md text-light-on-surface">
                  Capture with Camera
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Take a clear, well-lit photo of a printed legal page. Avoid shadows and skewed margins for higher OCR accuracy.
                </p>
              </div>
              <Button onClick={() => cameraInputRef.current?.click()}>
                <Camera className="w-4 h-4" aria-hidden="true" />
                <span>Open Camera</span>
              </Button>
              <input
                ref={cameraInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                capture="environment"
                className="hidden"
                onChange={(e) => {
                  handleFilesAdded(e.target.files);
                  e.target.value = "";
                }}
              />
            </div>

            <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant p-gutter-lg flex flex-col items-start gap-gutter-md">
              <div className="w-10 h-10 rounded-full bg-info-container text-on-info-container inline-flex items-center justify-center">
                <ImageIcon className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="flex flex-col gap-gutter-xs">
                <h2 className="font-title text-title-md text-light-on-surface">
                  Select from Gallery
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Choose existing JPG, JPEG, PNG, or WEBP page photos from your phone or tablet gallery.
                </p>
              </div>
              <Button variant="outline" onClick={() => galleryInputRef.current?.click()}>
                <ImageIcon className="w-4 h-4" aria-hidden="true" />
                <span>Choose Images</span>
              </Button>
              <input
                ref={galleryInputRef}
                type="file"
                multiple
                accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) => {
                  handleFilesAdded(e.target.files);
                  e.target.value = "";
                }}
              />
            </div>
          </section>
        )}

        {submitError && (
          <div
            role="alert"
            className="rounded-md bg-light-error-container border border-light-outline-variant px-gutter-md py-gutter-sm font-body text-body-sm text-light-on-error-container"
          >
            {submitError}
          </div>
        )}

        {/* File Validation Queue */}
        <section
          aria-label="File validation results"
          className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md"
        >
          <div className="flex flex-wrap items-center justify-between gap-gutter-md border-b border-light-outline-variant pb-gutter-sm">
            <div className="flex flex-col gap-gutter-xs">
              <h2 className="font-title text-title-lg text-light-on-surface">
                Upload &amp; Validation Queue
              </h2>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Each uploaded document creates an independent analysis case. Unsupported or corrupted files are blocked.
              </p>
            </div>
            <div className="flex items-center gap-gutter-sm">
              {connectionState === "connected" ? (
                <Badge variant="success">
                  <Cloud className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Backend Connected</span>
                </Badge>
              ) : (
                <Badge variant="neutral">
                  <CloudOff className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Demo Mode Adapter</span>
                </Badge>
              )}
              <span className="font-mono text-mono-sm text-light-on-surface-variant">
                {queue.length} {queue.length === 1 ? "FILE" : "FILES"} CHECKED
              </span>
            </div>
          </div>

          <div className="flex flex-col gap-gutter-sm">
            {queue.length === 0 ? (
              <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant p-gutter-md">
                <p className="font-body text-body-sm text-light-on-surface-variant text-center py-8">
                  No files in queue yet. Upload documents or paste text above to begin.
                </p>
              </div>
            ) : (
              queue.map((item) => {
                const passed = item.validation.passed;
                return (
                  <div
                    key={item.localId}
                    className={`rounded-md border border-light-outline-variant p-gutter-md flex flex-col gap-gutter-sm ${
                      passed ? "bg-light-surface-container-low" : "bg-light-error-container"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-gutter-md">
                      <div className="flex items-center gap-gutter-md min-w-0">
                        {passed ? (
                          <CheckCircle2 className="w-5 h-5 text-success shrink-0" aria-hidden="true" />
                        ) : item.validation.errors[0]?.toLowerCase().includes("unsupported") ? (
                          <Ban className="w-5 h-5 text-light-on-error-container shrink-0" aria-hidden="true" />
                        ) : (
                          <FileWarning
                            className="w-5 h-5 text-light-on-error-container shrink-0"
                            aria-hidden="true"
                          />
                        )}
                        <div className="flex flex-col min-w-0">
                          <span
                            className={`font-title text-title-md truncate ${
                              passed ? "text-light-on-surface" : "text-light-on-error-container"
                            }`}
                          >
                            {item.filename}
                          </span>
                          <span
                            className={`font-mono text-mono-sm ${
                              passed
                                ? "text-light-on-surface-variant"
                                : "text-light-on-error-container"
                            }`}
                          >
                            {item.sizeText} · {item.mimeType.toUpperCase()}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-gutter-sm">
                        {passed ? (
                          <Badge variant={item.status === "uploaded" ? "success" : "sage"}>
                            {item.status === "uploading"
                              ? `Uploading ${item.progress}%`
                              : item.status === "uploaded"
                                ? "Uploaded"
                                : "Validated · Ready"}
                          </Badge>
                        ) : (
                          <Badge variant="error">Rejected</Badge>
                        )}
                        <button
                          type="button"
                          onClick={() => removeQueueItem(item.localId)}
                          aria-label={
                            item.status === "uploading"
                              ? `Cancel upload ${item.filename}`
                              : `Remove ${item.filename}`
                          }
                          className="inline-flex items-center justify-center w-8 h-8 rounded-full border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    {item.validation.errors.length > 0 && (
                      <p className="font-body text-body-sm text-light-on-error-container">
                        {item.validation.errors.join(" ")}
                      </p>
                    )}

                    {item.validation.warnings.map((w) => (
                      <p key={w} className="font-body text-body-sm text-warning">
                        {w}
                      </p>
                    ))}

                    {item.status === "uploading" && (
                      <div className="w-full h-1.5 rounded-full bg-light-surface-container overflow-hidden">
                        <div
                          className="h-full bg-light-primary transition-all duration-200"
                          style={{ width: `${item.progress}%` }}
                        />
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          <div className="pt-gutter-sm border-t border-light-outline-variant flex flex-wrap items-center justify-between gap-gutter-md">
            <span className="font-body text-body-sm text-light-on-surface-variant">
              {readyItems.length} {readyItems.length === 1 ? "file" : "files"} validated and ready for full-document extraction.
            </span>
            <Button
              disabled={readyItems.length === 0 || isSubmitting}
              onClick={handleStartAnalysis}
            >
              <span>{isSubmitting ? "Uploading..." : "Start Document Analysis"}</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Button>
          </div>
        </section>
      </main>
    </AppShell>
  );
}

export default function UploadPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-light-surface" />}>
      <UploadPageContent />
    </Suspense>
  );
}
