"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  BookOpen,
  ChevronDown,
  ClipboardPaste,
  FileSearch,
  FileText,
  FolderOpen,
  Gavel,
  Lock,
  MessageSquare,
  ShieldCheck,
  Table2,
  Trash2,
  Upload,
} from "lucide-react";

const FAQ_ITEMS = [
  {
    q: "How is Policy Reader different from general-purpose AI chat tools?",
    a: "General AI tools often skim selected chunks or guess when information is missing. Policy Reader processes every page in an isolated case, tracks unreadable or low-OCR pages explicitly, separates source facts from AI interpretations, and links every finding back to its page and clause.",
  },
  {
    q: "Are my uploaded contracts and personal documents kept private?",
    a: "Yes. Each document belongs exclusively to your authenticated workspace with isolated indexing and storage. Deleting a document removes the original file, extracted text, embeddings, findings, and chat history.",
  },
  {
    q: "What file formats are supported?",
    a: "You can upload digital or scanned PDF files, Microsoft Word (.docx) documents, plain text (.txt) files, images (JPG, JPEG, PNG, WEBP), or paste document text directly.",
  },
  {
    q: "Does Policy Reader provide legal advice?",
    a: "No. Policy Reader is an informational document-understanding tool. Risk categories are AI-generated review priorities, not definitive legal judgments. For binding legal decisions, consult a qualified legal professional.",
  },
];

export default function LandingPage() {
  const router = useRouter();
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  return (
    <div className="min-h-screen flex flex-col bg-light-surface text-light-on-surface">
      {/* Top Site Navigation */}
      <header className="w-full border-b border-light-outline-variant bg-light-surface sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-gutter-md md:px-gutter-xl h-16 flex items-center justify-between gap-gutter-sm md:gap-gutter-lg">
          <Link href="/" className="flex items-center gap-gutter-sm text-light-on-surface shrink-0">
            <span className="w-7 h-7 rounded-full bg-light-primary text-light-on-primary inline-flex items-center justify-center">
              <ShieldCheck className="w-4 h-4" aria-hidden="true" />
            </span>
            <span className="font-title text-title-md text-light-on-surface">Policy Reader</span>
          </Link>

          <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-gutter-xl">
            <a
              href="#features"
              className="font-label text-label-lg text-light-on-surface-variant hover:text-light-on-surface transition-colors duration-state-change"
            >
              Features
            </a>
            <a
              href="#how-it-works"
              className="font-label text-label-lg text-light-on-surface-variant hover:text-light-on-surface transition-colors duration-state-change"
            >
              How it works
            </a>
            <a
              href="#security"
              className="font-label text-label-lg text-light-on-surface-variant hover:text-light-on-surface transition-colors duration-state-change"
            >
              Privacy
            </a>
            <a
              href="#documents"
              className="font-label text-label-lg text-light-on-surface-variant hover:text-light-on-surface transition-colors duration-state-change"
            >
              Document types
            </a>
            <a
              href="#faq"
              className="font-label text-label-lg text-light-on-surface-variant hover:text-light-on-surface transition-colors duration-state-change"
            >
              FAQ
            </a>
          </nav>

          <div className="flex items-center gap-gutter-sm md:gap-gutter-md shrink-0">
            <Link
              href="/login"
              className="font-label text-label-lg text-light-on-surface-variant hover:text-light-on-surface transition-colors duration-state-change whitespace-nowrap"
            >
              Sign in
            </Link>
            <Link
              href="/upload"
              className="inline-flex items-center justify-center gap-gutter-sm px-gutter-md md:px-gutter-lg py-gutter-sm rounded-full bg-light-primary text-light-on-primary font-label text-label-lg whitespace-nowrap transition-colors duration-state-change hover:bg-light-primary-container focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary"
            >
              <span>Analyze Your Document</span>
            </Link>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Hero Section */}
        <section className="max-w-6xl mx-auto px-gutter-md md:px-gutter-xl pt-section pb-gutter-xl">
          <div className="max-w-3xl mx-auto text-center flex flex-col items-center gap-gutter-lg">
            <div className="inline-flex items-center gap-gutter-sm px-gutter-md py-gutter-xs rounded-full bg-light-surface-container-low border border-light-outline-variant">
              <span
                role="status"
                aria-label="Verified analysis"
                className="inline-block w-2 h-2 rounded-full bg-success"
              />
              <span className="font-mono text-mono-sm text-light-on-surface-variant uppercase">
                Document-level accuracy &amp; source traceability
              </span>
            </div>

            <h1 className="font-headline text-display-lg-mobile md:text-display-lg text-light-on-surface text-balance">
              Understand Every Document Before You{" "}
              <span className="font-display italic text-display-editorial-mobile md:text-display-editorial text-light-primary-container">
                Accept.
              </span>
            </h1>

            <p className="font-body text-body-lg text-light-on-surface-variant max-w-2xl text-pretty">
              Upload legal agreements, policies, contracts, and important documents. Discover hidden conditions, understand complicated clauses, and get answers backed by the original document.
            </p>

            <div className="flex flex-wrap items-center justify-center gap-gutter-md pt-gutter-xs">
              <Link
                href="/upload"
                className="inline-flex items-center justify-center gap-gutter-sm px-gutter-xl py-gutter-md rounded-full bg-light-secondary-container text-light-on-secondary-container border border-light-primary-container font-label text-label-lg transition-colors duration-state-change hover:bg-light-surface-variant focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary"
              >
                <span>Analyze Your Document</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>

              <a
                href="#features"
                className="inline-flex items-center justify-center gap-gutter-xs px-gutter-lg py-gutter-md rounded-full border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface font-label text-label-lg transition-colors duration-state-change hover:bg-light-surface-container"
              >
                <span>Explore Features</span>
              </a>
            </div>
          </div>

          {/* Prominent Drag-and-Drop Upload Entry Card */}
          <div className="max-w-3xl mx-auto mt-gutter-xl">
            <div className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-gutter-md md:p-gutter-xl">
              <div className="rounded-md border border-dashed border-light-outline bg-light-surface-container-low p-gutter-lg md:p-gutter-xl flex flex-col items-center text-center gap-gutter-md">
                <div className="w-12 h-12 rounded-full bg-light-secondary-container text-light-on-secondary-container inline-flex items-center justify-center">
                  <Upload className="w-6 h-6" aria-hidden="true" />
                </div>
                <div className="flex flex-col gap-gutter-xs">
                  <h2 className="font-title text-title-lg text-light-on-surface text-balance">
                    Drop your contract, policy, or agreement here
                  </h2>
                  <p className="font-body text-body-md text-light-on-surface-variant">
                    Every page is extracted, structured, and verified against the original text before conclusions are generated.
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-gutter-md pt-gutter-xs">
                  <button
                    type="button"
                    onClick={() => router.push("/upload")}
                    className="inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-sm rounded-full bg-light-primary text-light-on-primary font-label text-label-lg transition-colors duration-state-change hover:bg-light-primary-container"
                  >
                    <FolderOpen className="w-4 h-4" aria-hidden="true" />
                    <span>Browse files</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => router.push("/upload?mode=paste")}
                    className="inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-sm rounded-full border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface font-label text-label-lg transition-colors duration-state-change hover:bg-light-surface-container"
                  >
                    <ClipboardPaste className="w-4 h-4" aria-hidden="true" />
                    <span>Paste document text</span>
                  </button>
                </div>
                <p className="font-mono text-mono-sm text-light-on-surface-variant pt-gutter-xs">
                  SUPPORTED FORMATS: PDF (DIGITAL &amp; SCANNED) · DOCX · TXT · JPG · JPEG · PNG · WEBP
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Document Types Trust Strip */}
        <section id="documents" className="border-y border-light-outline-variant bg-light-surface-container-low">
          <div className="max-w-6xl mx-auto px-gutter-md md:px-gutter-xl py-gutter-lg flex flex-wrap items-center justify-between gap-gutter-md">
            <span className="font-body text-body-sm text-light-on-surface-variant">
              Built for everyday agreements &amp; high-stakes reviews:
            </span>
            <div className="flex flex-wrap items-center gap-gutter-lg">
              <span className="font-label text-label-md text-light-on-surface">Rental Leases</span>
              <span className="font-label text-label-md text-light-on-surface">Land &amp; Property Deeds</span>
              <span className="font-label text-label-md text-light-on-surface">Employment Contracts</span>
              <span className="font-label text-label-md text-light-on-surface">Loan Agreements</span>
              <span className="font-label text-label-md text-light-on-surface">Insurance Policies</span>
              <span className="font-label text-label-md text-light-on-surface">Privacy &amp; Terms</span>
            </div>
          </div>
        </section>

        {/* Four Core Feature Cards */}
        <section id="features" className="max-w-6xl mx-auto px-gutter-md md:px-gutter-xl py-section">
          <div className="max-w-2xl mb-gutter-xl flex flex-col gap-gutter-sm">
            <span className="font-mono text-mono-sm text-light-on-surface-variant uppercase">
              Core Capabilities
            </span>
            <h2 className="font-headline text-headline-lg text-light-on-surface text-balance">
              Built for completeness, not quick guesses
            </h2>
            <p className="font-body text-body-md text-light-on-surface-variant">
              Unlike generic chat tools that skim the first few pages, Policy Reader processes your entire document as an isolated case.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg items-stretch">
            <article className="h-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
              <div className="w-10 h-10 rounded-full bg-light-secondary-container text-light-on-secondary-container inline-flex items-center justify-center">
                <BookOpen className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="flex flex-col gap-gutter-xs">
                <h3 className="font-title text-title-lg text-light-on-surface">Understand Documents</h3>
                <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
                  Convert dense legal clauses into plain-language explanations without altering the original legal meaning. Select any clause for instant breakdown in English, Hindi, or Gujarati.
                </p>
              </div>
            </article>

            <article className="h-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
              <div className="w-10 h-10 rounded-full bg-warning-container text-on-warning-container inline-flex items-center justify-center">
                <Gavel className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="flex flex-col gap-gutter-xs">
                <h3 className="font-title text-title-lg text-light-on-surface">Identify Risks</h3>
                <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
                  Discover hidden penalties, automatic renewals, lock-in traps, and financial obligations—categorized clearly into review priorities alongside suggested questions.
                </p>
              </div>
            </article>

            <article className="h-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
              <div className="w-10 h-10 rounded-full bg-info-container text-on-info-container inline-flex items-center justify-center">
                <MessageSquare className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="flex flex-col gap-gutter-xs">
                <h3 className="font-title text-title-lg text-light-on-surface">Ask Anything</h3>
                <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
                  Ask natural-language questions about your uploaded document. Every answer cites the exact page and clause, and explicitly flags missing evidence.
                </p>
              </div>
            </article>

            <article className="h-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
              <div className="w-10 h-10 rounded-full bg-success-container text-on-success-container inline-flex items-center justify-center">
                <Table2 className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="flex flex-col gap-gutter-xs">
                <h3 className="font-title text-title-lg text-light-on-surface">Smart Extraction</h3>
                <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
                  Extract dates, monetary amounts, survey numbers, parties, and notice periods into a structured, verifiable table in seconds.
                </p>
              </div>
            </article>
          </div>
        </section>

        {/* Product Preview — Realistic Split Workspace Preview */}
        <section className="max-w-6xl mx-auto px-gutter-md md:px-gutter-xl pb-section">
          <div className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden">
            <div className="px-gutter-lg py-gutter-md border-b border-light-outline-variant bg-light-surface-container-low flex flex-wrap items-center justify-between gap-gutter-md">
              <div className="flex flex-col gap-gutter-xs">
                <span className="font-mono text-mono-sm text-light-primary uppercase">
                  Workspace Preview · Sample Rental Lease Case
                </span>
                <h2 className="font-title text-title-lg text-light-on-surface">
                  Side-by-side original text and verified AI review
                </h2>
              </div>
              <Link
                href="/documents/doc-pr-8841"
                className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container"
              >
                <span>Open Interactive Demo</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12">
              <div className="lg:col-span-6 p-gutter-lg bg-light-surface-container-low border-b lg:border-b-0 lg:border-r border-light-outline-variant">
                <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-sm">
                  <div className="flex items-center justify-between border-b border-light-outline-variant pb-gutter-xs">
                    <span className="font-mono text-mono-sm text-light-on-surface-variant">
                      ORIGINAL EXTRACTED TEXT · PAGE 5
                    </span>
                    <span className="font-mono text-mono-sm text-light-primary">SECTION 8</span>
                  </div>
                  <div className="rounded-sm bg-light-secondary-container border border-light-primary-container p-gutter-md flex flex-col gap-gutter-xs">
                    <span className="font-mono text-mono-sm text-light-on-secondary-container">
                      CLAUSE 8.1 · CITED IN FINDING #1
                    </span>
                    <p className="font-body text-body-sm text-light-on-secondary-container">
                      &ldquo;The Lessee shall deposit an interest-free security sum of INR 4,50,000 prior to possession. Upon expiration or termination, the Lessor may deduct painting, restoration, and alleged wear-and-tear charges at its sole assessment without furnishing itemized third-party receipts...&rdquo;
                    </p>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-6 p-gutter-lg flex flex-col gap-gutter-md">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-mono-sm text-light-on-surface-variant">
                    RISK ANALYSIS · SOURCE-TRACED
                  </span>
                  <span className="px-gutter-sm py-gutter-xs rounded-full bg-light-error-container text-light-on-error-container font-label text-label-md">
                    High priority
                  </span>
                </div>
                <h3 className="font-title text-title-md text-light-on-surface">
                  Unitemized Security Deposit Deductions
                </h3>
                <p className="font-body text-body-sm text-light-on-surface">
                  <strong>Plain explanation:</strong> The landlord can deduct repair and painting costs from your INR 4,50,000 deposit without showing bills, and you only have 7 days to dispute it in writing.
                </p>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  <strong>Suggested question:</strong> &ldquo;Can we require itemized vendor invoices for any deduction above INR 5,000 and extend the dispute window to 21 days?&rdquo;
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* How It Works Section */}
        <section id="how-it-works" className="border-t border-light-outline-variant bg-light-surface-container-low">
          <div className="max-w-6xl mx-auto px-gutter-md md:px-gutter-xl py-section">
            <div className="max-w-2xl mb-gutter-xl flex flex-col gap-gutter-sm">
              <span className="font-mono text-mono-sm text-light-on-surface-variant uppercase">
                Workflow
              </span>
              <h2 className="font-headline text-headline-lg text-light-on-surface">
                Upload. Analyse. Understand. Ask.
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-gutter-lg">
              <div className="flex flex-col gap-gutter-sm">
                <span className="font-mono text-mono-sm text-light-primary">STEP 01 · UPLOAD</span>
                <h3 className="font-title text-title-md text-light-on-surface">Submit any format</h3>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Upload digital PDFs, scanned images, Word files, or paste raw text directly.
                </p>
              </div>
              <div className="flex flex-col gap-gutter-sm">
                <span className="font-mono text-mono-sm text-light-primary">STEP 02 · ANALYSE</span>
                <h3 className="font-title text-title-md text-light-on-surface">Full-page verification</h3>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Every page is extracted, structured by clause, and checked for unreadable sections.
                </p>
              </div>
              <div className="flex flex-col gap-gutter-sm">
                <span className="font-mono text-mono-sm text-light-primary">STEP 03 · UNDERSTAND</span>
                <h3 className="font-title text-title-md text-light-on-surface">Review key findings</h3>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Inspect obligations, deadlines, and prioritized risks side by side with the original text.
                </p>
              </div>
              <div className="flex flex-col gap-gutter-sm">
                <span className="font-mono text-mono-sm text-light-primary">STEP 04 · ASK</span>
                <h3 className="font-title text-title-md text-light-on-surface">Verify with AI chat</h3>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Ask targeted questions and jump directly to the cited page and supporting clause.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Supported Formats & Document-Level Accuracy */}
        <section className="max-w-6xl mx-auto px-gutter-md md:px-gutter-xl pt-section">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg">
            <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
              <div className="flex items-center gap-gutter-sm">
                <FileText className="w-5 h-5 text-light-primary" aria-hidden="true" />
                <h2 className="font-title text-title-lg text-light-on-surface">
                  Supported File Formats
                </h2>
              </div>
              <p className="font-body text-body-md text-light-on-surface-variant">
                Submit documents from desktop, mobile gallery, or camera capture across all standard legal and office formats:
              </p>
              <div className="flex flex-wrap gap-gutter-xs">
                {["PDF (Digital)", "PDF (Scanned OCR)", "DOCX", "TXT", "JPG / JPEG", "PNG", "WEBP", "Pasted Text"].map(
                  (fmt) => (
                    <span
                      key={fmt}
                      className="px-gutter-sm py-gutter-xs rounded-full bg-light-surface-container-low border border-light-outline-variant font-mono text-mono-sm text-light-on-surface"
                    >
                      {fmt}
                    </span>
                  )
                )}
              </div>
            </div>

            <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
              <div className="flex items-center gap-gutter-sm">
                <FileSearch className="w-5 h-5 text-success" aria-hidden="true" />
                <h2 className="font-title text-title-lg text-light-on-surface">
                  Document-Level Accuracy
                </h2>
              </div>
              <ul className="flex flex-col gap-gutter-xs font-body text-body-md text-light-on-surface-variant">
                <li>• Every page is counted and tracked before generating conclusions.</li>
                <li>• Unreadable or low-OCR pages are surfaced with explicit warnings.</li>
                <li>• Stated document facts are clearly separated from AI interpretations.</li>
                <li>• Missing information is acknowledged rather than invented.</li>
              </ul>
            </div>
          </div>
        </section>

        {/* Privacy & Security Section */}
        <section id="security" className="max-w-6xl mx-auto px-gutter-md md:px-gutter-xl py-section">
          <div className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg md:p-gutter-xl grid grid-cols-1 md:grid-cols-3 gap-gutter-xl items-center">
            <div className="md:col-span-2 flex flex-col gap-gutter-sm">
              <span className="font-mono text-mono-sm text-light-primary uppercase">
                Privacy &amp; Isolation by Design
              </span>
              <h2 className="font-headline text-headline-md text-light-on-surface">
                Your documents stay strictly isolated and under your control.
              </h2>
              <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
                Every uploaded file is processed in an isolated case workspace. Policy Reader never mixes context across documents, never silently skips unreadable pages, and never trains models on your confidential files without explicit consent.
              </p>
            </div>
            <div className="flex flex-col gap-gutter-sm border-t md:border-t-0 md:border-l border-light-outline-variant pt-gutter-lg md:pt-0 md:pl-gutter-xl">
              <div className="flex items-center gap-gutter-sm">
                <ShieldCheck className="w-5 h-5 text-success shrink-0" aria-hidden="true" />
                <span className="font-label text-label-lg text-light-on-surface">
                  Private encrypted storage
                </span>
              </div>
              <div className="flex items-center gap-gutter-sm">
                <Lock className="w-5 h-5 text-success shrink-0" aria-hidden="true" />
                <span className="font-label text-label-lg text-light-on-surface">
                  Per-document AI isolation
                </span>
              </div>
              <div className="flex items-center gap-gutter-sm">
                <Trash2 className="w-5 h-5 text-success shrink-0" aria-hidden="true" />
                <span className="font-label text-label-lg text-light-on-surface">
                  One-click permanent deletion
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* FAQ Section */}
        <section id="faq" className="border-t border-light-outline-variant bg-light-surface-container-low">
          <div className="max-w-4xl mx-auto px-gutter-md md:px-gutter-xl py-section flex flex-col gap-gutter-lg">
            <div className="flex flex-col gap-gutter-xs">
              <span className="font-mono text-mono-sm text-light-on-surface-variant uppercase">
                Frequently Asked Questions
              </span>
              <h2 className="font-headline text-headline-md text-light-on-surface">
                Clear answers about how Policy Reader works
              </h2>
            </div>

            <div className="flex flex-col gap-gutter-sm">
              {FAQ_ITEMS.map((item, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div
                    key={item.q}
                    className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden"
                  >
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                      className="w-full px-gutter-lg py-gutter-md flex items-center justify-between gap-gutter-md text-left hover:bg-light-surface-container-low transition-colors"
                    >
                      <span className="font-title text-title-md text-light-on-surface">
                        {item.q}
                      </span>
                      <ChevronDown
                        className={`w-4 h-4 text-light-on-surface-variant shrink-0 transition-transform ${
                          isOpen ? "rotate-180" : ""
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                    {isOpen && (
                      <div className="px-gutter-lg pb-gutter-md pt-gutter-xs border-t border-light-outline-variant">
                        <p className="font-body text-body-md text-light-on-surface-variant">
                          {item.a}
                        </p>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Final Call to Action */}
        <section className="max-w-6xl mx-auto px-gutter-md md:px-gutter-xl py-section">
          <div className="rounded-lg bg-light-primary text-light-on-primary p-gutter-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-gutter-lg">
            <div className="flex flex-col gap-gutter-xs max-w-xl">
              <span className="font-mono text-mono-sm uppercase text-light-inverse-primary">
                Understand Before You Accept
              </span>
              <h2 className="font-headline text-headline-md">
                Ready to review your next agreement with source-backed clarity?
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-gutter-sm">
              <Link
                href="/signup"
                className="inline-flex items-center gap-gutter-sm px-gutter-lg py-gutter-sm rounded-full bg-light-secondary-container text-light-on-secondary-container font-label text-label-lg hover:bg-light-surface-variant"
              >
                <span>Create Free Account</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-gutter-sm px-gutter-lg py-gutter-sm rounded-full border border-light-inverse-primary/40 text-light-on-primary font-label text-label-lg hover:bg-light-primary-container"
              >
                <span>Open Workspace</span>
              </Link>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-light-outline-variant bg-light-surface-container-low">
        <div className="max-w-6xl mx-auto px-gutter-md md:px-gutter-xl py-gutter-lg flex flex-col md:flex-row items-start md:items-center justify-between gap-gutter-md">
          <p className="font-body text-body-sm text-light-on-surface-variant">
            Policy Reader — Understand Before You Accept. Informational document-understanding tool; does not replace qualified legal advice.
          </p>
          <div className="flex items-center gap-gutter-lg">
            <Link
              href="/settings"
              className="font-label text-label-md text-light-on-surface-variant hover:text-light-on-surface"
            >
              Privacy &amp; Retention
            </Link>
            <Link
              href="/login"
              className="font-label text-label-md text-light-on-surface-variant hover:text-light-on-surface"
            >
              Sign in
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
