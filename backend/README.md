# Policy Reader — FastAPI Backend

Modular FastAPI backend for **Policy Reader** (`Understand Before You Accept.`), backed by Supabase PostgreSQL, Supabase Auth, and private Supabase Storage.

## Local Setup

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env
uvicorn app.main:app --reload --port 8000
```

- **Swagger UI:** http://localhost:8000/docs
- **ReDoc:** http://localhost:8000/redoc
- **Health Check:** http://localhost:8000/api/v1/health

## Required Environment Variables (`backend/.env`)

- `SUPABASE_URL`: Your Supabase Project URL
- `SUPABASE_PUBLISHABLE_KEY`: Supabase Publishable/Anon key
- `SUPABASE_SECRET_KEY`: Supabase Secret (`service_role`) key (server-only, used only for admin deletion & signed Storage URLs)
- `DATABASE_URL`: Supabase Session Pooler PostgreSQL URI

## Authentication & RLS Security

All `/api/v1/users/*` routes require `Authorization: Bearer <supabase_access_token>`.

1. FastAPI verifies the JWT signature against Supabase's JWKS endpoint (`{SUPABASE_URL}/auth/v1/.well-known/jwks.json`, `ES256`/`RS256`), expiration (`exp`), audience (`authenticated`), and issuer (`{SUPABASE_URL}/auth/v1`).
2. User identity (`user_id`) is extracted strictly from the verified `sub` claim—never from request bodies or query parameters.
3. Database queries run inside a transaction-scoped RLS session (`get_rls_db_session`) that executes `SET LOCAL ROLE authenticated` and sets `request.jwt.claim.sub` / `request.jwt.claims` so PostgreSQL Row Level Security (`auth.uid() = user_id`) is enforced natively.

## Stage 2 Endpoints

### `GET /api/v1/users/me`
Returns the authenticated user's profile (`200 OK`) or `404` if not found.

```json
{
  "id": "uuid",
  "user_id": "uuid",
  "email": "ananya@example.com",
  "email_verified": true,
  "account_status": "active",
  "full_name": "Ananya Sharma",
  "avatar_url": null,
  "created_at": "2026-12-11T10:00:00Z",
  "updated_at": "2026-12-11T10:00:00Z"
}
```

### `PATCH /api/v1/users/me`
Updates permitted fields only (`full_name`, `avatar_url`). Protected fields (`user_id`, `email`, `account_status`) are rejected with `422 Unprocessable Entity`.

```json
{
  "full_name": "Ananya Sharma",
  "avatar_url": "https://example.com/avatar.png"
}
```

### `DELETE /api/v1/users/me`
Marks the authenticated user's account as `deleted` and removes their Supabase Auth user (requires explicit confirmation).

```json
{
  "confirmation": "DELETE_MY_ACCOUNT"
}
```

### `GET /api/v1/users/me/settings` & `PATCH /api/v1/users/me/settings`
Retrieves or updates `preferred_language` (`"en" | "hi" | "gu"`), `retention_days` (`0..3650`), `theme_preference` (`"light" | "dark"`), and `ai_consent_accepted`.

### Error Responses
- `401 Unauthorized`: Missing, malformed, expired, wrong-issuer, or invalid-signature Bearer token.
- `404 Not Found`: Profile or account not found.
- `422 Unprocessable Entity`: Invalid field values, extra/protected fields, or missing deletion confirmation.

## Stage 3 Endpoints (Document Upload, Private Storage & Management)

All `/api/v1/documents/*` routes require `Authorization: Bearer <supabase_access_token>` and enforce RLS (`auth.uid() = user_id`).

### Supported File Formats & Limits
- **Formats:** `PDF` (`%PDF-`), `DOCX` (valid Word OOXML archive), `TXT` (UTF-8 non-empty), `JPG` / `JPEG`, `PNG`, `WEBP` (magic-byte signature verified).
- **Max File Size:** `25 MB` (`26,214,400` bytes).
- **Storage Path:** Private `documents` bucket under `<user_id>/<document_id>/<version_id>/<filename>`.

### Endpoints
- `POST /api/v1/documents/upload` — Multipart form (`file` or `text`, optional `title`, `category`, `allow_duplicate`). Returns `201 Created` (`409` on duplicate SHA-256, `400`/`413`/`415` on invalid/oversized/unsupported files).
- `GET /api/v1/documents?limit=20&offset=0&category=&status=&search=` — Paginated list of the authenticated user's documents.
- `GET /api/v1/documents/{document_id}` — Document metadata and current version info.
- `GET /api/v1/documents/{document_id}/download` — Generates a short-lived (60s) signed download URL after verifying ownership.
- `PATCH /api/v1/documents/{document_id}` — Rename (`title`) or update `category`.
- `DELETE /api/v1/documents/{document_id}` — Removes private Storage objects and deletes the document record (`ON DELETE CASCADE`).

## Stage 4 Endpoints (Processing Jobs, Pipeline Status & Text Extraction)

### Extraction Libraries & Support
- **PDF (`PyMuPDF` / `fitz`):** Page-by-page extraction preserving page numbers and order; detects scanned/no-text PDFs (`ocr_processing`) and rejects corrupted or password-protected PDFs (`422`).
- **DOCX (`python-docx`):** Extracts paragraphs and tables in original body order; rejects empty or corrupted files (`422`).
- **TXT:** Supports UTF-8 (with or without BOM) and Unicode; rejects invalid encodings (`422`).
- **OCR (`Tesseract` + `pytesseract` + `Pillow` + `PyMuPDF`):**
  - Automatically runs on image uploads (`JPG`, `JPEG`, `PNG`, `WEBP`) and scanned PDF pages without embedded digital text.
  - Mixed PDFs preserve digital text (`extraction_method="digital_pdf"`) and apply OCR only to scanned pages (`extraction_method="ocr"`).
  - Applies EXIF orientation correction, grayscale conversion, median noise reduction, autocontrast, and controlled upscaling.
  - Captures word-level mean OCR confidence (`document_pages.ocr_confidence`) and flags blank or low-confidence (`< 60%`) pages as `completed_with_warnings`.
  - Default OCR language: English (`eng`), configurable via `OCR_DEFAULT_LANGUAGE`.

### Installing Tesseract OCR (System Dependency)
`pip install pytesseract` installs only the Python wrapper; you must install the Tesseract binary on your OS:
- **Windows:** `winget install UB-Mannheim.TesseractOCR` (or download from UB Mannheim and add `C:\Program Files\Tesseract-OCR` to `PATH`, or set `TESSERACT_CMD` in `backend/.env`).
- **Ubuntu / Debian Linux:** `sudo apt-get update && sudo apt-get install -y tesseract-ocr tesseract-ocr-eng`
- **Additional languages:** Install language packs (e.g., `tesseract-ocr-hin` for Hindi, `tesseract-ocr-guj` for Gujarati) and pass `OCR_DEFAULT_LANGUAGE=eng+hin`.

### Endpoints
- `POST /api/v1/documents/{document_id}/process?force=false` — Starts synchronous text extraction, persists `processing_jobs`, `document_pages`, and `extracted_content` idempotently (`409` if already running or completed without `force=true`).
- `GET /api/v1/documents/{document_id}/processing-status` — Returns the latest job status, progress percentage, stage checklist, retry count, and errors.
- `GET /api/v1/documents/{document_id}/content` — Returns ordered page-level extracted text and unreadability flags.

## Stage 6: AI Document Intelligence, Gemini Analysis, Chat & Comparison

### AI Architecture & Cost Optimization
- **Document Intelligence (`app/services/intelligence_service.py`):** Content-based classification across legal/financial categories (`rental_agreement`, `employment_contract`, `loan_agreement`, `insurance_policy`, `privacy_policy`, `terms_and_conditions`, `nda`, `service_agreement`, `business_contract`, `legal_notice`, `other`), section/heading detection, and structure-aware chunking that preserves clause boundaries and page provenance.
- **Local Embeddings & pgvector (`app/services/embedding_service.py`):** Generates deterministic 768-dimensional local embeddings (`EMBEDDING_MODEL=local-tfidf-hash-768`, zero external API cost) stored in `document_chunks.embedding` (`pgvector 0.8.2` + HNSW index) and combines cosine similarity (`<=>`) with PostgreSQL full-text search (`tsvector`), strictly scoped by `document_id`, `version_id`, and RLS.
- **Dynamic Prompt Engine (`app/services/prompt_engine.py`):** Generates category-tailored analysis instructions and exposes a user-readable `readable_approach` summary without leaking internal system prompts. Document text is wrapped in `<DOCUMENT_CONTENT>` framing as untrusted input.
- **Gemini Integration (`app/services/gemini_service.py`):** Uses `google-genai` (`GEMINI_API_KEY`, configurable `GEMINI_MODEL=gemini-2.5-flash`, `GEMINI_TIMEOUT_SECONDS=45`). Keep `GEMINI_API_KEY` strictly in `backend/.env`—never expose it in frontend `NEXT_PUBLIC_*` variables or commit it to Git.
- **Source Grounding & Isolation:** AI findings and chat citations validate page numbers against `document_pages` and link to `source_references`. Conversations (`document_conversations`, `chat_messages`) are strictly isolated per authenticated user and document.

### Stage 6 Endpoints
- `POST /api/v1/documents/{document_id}/classify` — Runs content-based classification and updates category metadata (`category` override supported via `PATCH /api/v1/documents/{document_id}`).
- `GET /api/v1/documents/{document_id}/structure` — Returns detected `document_sections` and structure-aware `document_chunks` counts/previews.
- `POST /api/v1/documents/{document_id}/analyze` — Prepares sections/chunks/embeddings, builds a dynamic category-specific prompt, calls Gemini, and persists `analysis_reports`, `analysis_findings`, `risk_records`, `extracted_fields`, and `source_references`.
- `GET /api/v1/documents/{document_id}/analysis` — Retrieves the latest analysis report, findings, risk priorities, extracted fields, and source references.
- `GET /api/v1/documents/{document_id}/conversations` & `POST /api/v1/documents/{document_id}/conversations` — Lists or creates document-scoped AI chat conversations.
- `GET /api/v1/documents/{document_id}/conversations/{conversation_id}/messages` & `POST /api/v1/documents/{document_id}/conversations/{conversation_id}/messages` — Retrieves conversation history or sends a grounded question using hybrid semantic retrieval + Gemini.
- `POST /api/v1/documents/compare` & `GET /api/v1/documents/comparisons/{comparison_id}` — Compares two user-owned documents using semantic alignment and Gemini, including cross-type mismatch warnings when document categories differ.

### Known Stage 6 Limitations
- Tesseract OCR executable is not pre-installed on Windows unless installed separately (`winget install UB-Mannheim.TesseractOCR`); live OCR on scanned PDFs/images requires it.
- Live Gemini API calls require a valid `GEMINI_API_KEY` in `backend/.env`; automated pytest suites mock Gemini responses to avoid consuming API quota.

## Running Tests

```powershell
cd backend
.\.venv\Scripts\pytest.exe -v
```
