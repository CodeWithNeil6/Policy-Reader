# Policy Reader — Database Architecture & Migration Guide

**Database Engine:** Supabase PostgreSQL (with `pgcrypto` and `pgvector`)  
**Storage:** Private Supabase Storage bucket (`documents`)  
**Authentication:** Supabase Auth (`auth.users` synced to `public.users`)

---

## 1. Architecture Overview

Policy Reader is designed around **strict per-user and per-document isolation**:

1. **Authentication & Accounts:** Supabase Auth manages credentials in `auth.users`. A trigger (`on_auth_user_created`) automatically creates corresponding rows in `public.users`, `public.user_profiles`, and `public.user_settings`.
2. **Private File Storage:** Uploaded PDF, DOCX, TXT, and image files are stored in the private `documents` Supabase Storage bucket under `<user_id>/<document_id>/<version_id>/<filename>`. PostgreSQL stores only metadata and storage paths.
3. **Full-Document Extraction & Indexing:** Each uploaded version tracks pages (`document_pages`), extracted text (`extracted_content`), clause hierarchy (`document_sections`), and searchable chunks (`document_chunks`) with both PostgreSQL Full-Text Search (`tsvector` + GIN) and `pgvector` (`vector(768)` + HNSW).
4. **Pipeline & Coverage Verification:** `processing_jobs` tracks the 8-stage pipeline, while `extraction_quality_records` audits expected vs. processed pages and flags unreadable/low-OCR pages.
5. **Traceable AI Intelligence:** `analysis_reports`, `analysis_findings`, `risk_records`, and `extracted_fields` link back to `source_references` (`page_number`, `clause_reference`, `excerpt`).
6. **Isolated Document Chat:** `document_conversations` and `chat_messages` are strictly scoped to a single `document_id` and `user_id`.

---

## 2. Entity-Relationship (ER) Diagram

```mermaid
erDiagram
    users ||--|| user_profiles : has
    users ||--|| user_settings : has
    users ||--o{ documents : owns
    users ||--o{ document_comparison_records : creates

    documents ||--o{ document_versions : has
    documents ||--o{ processing_jobs : tracks
    documents ||--o{ document_conversations : has
    documents ||--o{ source_references : contains

    document_versions ||--o{ document_pages : contains
    document_versions ||--|| extraction_quality_records : audited_by
    document_versions ||--o{ analysis_reports : generates
    document_versions ||--o{ document_sections : structures
    document_versions ||--o{ document_chunks : indexes

    document_pages ||--|| extracted_content : stores
    document_pages ||--o{ document_sections : contains
    document_pages ||--o{ document_chunks : splits_into

    analysis_reports ||--o{ analysis_findings : contains
    analysis_reports ||--o{ risk_records : summarizes
    analysis_reports ||--o{ extracted_fields : extracts
    analysis_findings ||--o{ risk_records : categorizes
    analysis_findings ||--o{ source_references : cited_by
    extracted_fields ||--o{ source_references : cited_by

    document_conversations ||--o{ chat_messages : contains
```

---

## 3. Core Tables (19 Entities)

| # | Table | Purpose | Primary Key | Key Foreign Keys |
|---|---|---|---|---|
| 1 | `public.users` | Mirrors `auth.users` account status & email | `id` (UUID) | `id -> auth.users(id)` |
| 2 | `public.user_profiles` | Display name and avatar URL | `id` (UUID) | `user_id -> users(id)` |
| 3 | `public.user_settings` | Language (`en`/`hi`/`gu`), retention days, theme | `id` (UUID) | `user_id -> users(id)` |
| 4 | `public.documents` | Document case metadata, category, status | `id` (UUID) | `user_id -> users(id)` |
| 5 | `public.document_versions` | Versioned file metadata & Storage path | `id` (UUID) | `document_id -> documents(id)` |
| 6 | `public.document_pages` | Page numbers, OCR confidence, unreadable flags | `id` (UUID) | `version_id -> document_versions(id)` |
| 7 | `public.extracted_content` | Extracted raw text & method per page | `id` (UUID) | `page_id -> document_pages(id)` |
| 8 | `public.document_sections` | Hierarchical headings & numbered clauses | `id` (UUID) | `version_id -> document_versions(id)` |
| 9 | `public.document_chunks` | Searchable chunks (`tsvector` + `vector(768)`) | `id` (UUID) | `version_id -> document_versions(id)` |
| 10 | `public.processing_jobs` | 8-stage pipeline status, progress, errors | `id` (UUID) | `version_id -> document_versions(id)` |
| 11 | `public.extraction_quality_records` | Expected vs. processed pages & quality audit | `id` (UUID) | `version_id -> document_versions(id)` |
| 12 | `public.analysis_reports` | Executive summary, parties, dates, metrics | `id` (UUID) | `version_id -> document_versions(id)` |
| 13 | `public.analysis_findings` | Clause findings, plain explanations, clarifications | `id` (UUID) | `report_id -> analysis_reports(id)` |
| 14 | `public.risk_records` | Prioritized review risks (`high`/`medium`/`low`/`informational`) | `id` (UUID) | `finding_id -> analysis_findings(id)` |
| 15 | `public.extracted_fields` | Template & custom extracted fields | `id` (UUID) | `document_id -> documents(id)` |
| 16 | `public.source_references` | Exact page, clause, excerpt, and char offsets | `id` (UUID) | `document_id -> documents(id)` |
| 17 | `public.document_conversations` | Per-document chat threads | `id` (UUID) | `document_id -> documents(id)` |
| 18 | `public.chat_messages` | User & assistant messages with citations JSON | `id` (UUID) | `conversation_id -> document_conversations(id)` |
| 19 | `public.document_comparison_records` | Future two-version comparison records | `id` (UUID) | `base_document_id`, `target_document_id` |

---

## 4. Row Level Security (RLS) & Storage

- **RLS Enabled:** All 19 tables in `public` have `ENABLE ROW LEVEL SECURITY` with policies enforcing `auth.uid() = user_id` (and `auth.uid() = id` on `public.users`).
- **Private Storage Bucket (`documents`):**
  - `public = FALSE`, `25 MB` max file size, restricted to PDF, DOCX, TXT, JPG, PNG, and WEBP.
  - Policies on `storage.objects` restrict `SELECT`, `INSERT`, `UPDATE`, and `DELETE` to authenticated users whose `auth.uid()::text` matches the first folder segment of the object path.

---

## 5. How to Run Migrations

Run the SQL files in `supabase/migrations/` in exact numerical order inside **Supabase Dashboard → SQL Editor** (or via `supabase db push` if using Supabase CLI):

1. `0001_extensions_and_types.sql`
2. `0002_users_profiles_settings.sql`
3. `0003_documents_and_versions.sql`
4. `0004_extraction_and_indexing.sql`
5. `0005_processing_and_quality.sql`
6. `0006_analysis_and_traceability.sql`
7. `0007_conversations_and_comparisons.sql`
8. `0008_rls_policies.sql`
9. `0009_storage_documents_bucket.sql`

---

## 6. Connecting FastAPI to Supabase PostgreSQL

1. Copy `.env.example` to `.env` in your backend directory and fill in:
   - `SUPABASE_URL`
   - `SUPABASE_SECRET_KEY` (server-side only, never expose in frontend)
   - `DATABASE_URL` (from Supabase Dashboard → **Connect → URI**)
2. Use `asyncpg` / `SQLAlchemy` (async) or `psycopg` for PostgreSQL queries, and `supabase-py` with `SUPABASE_SECRET_KEY` for generating short-lived signed Storage URLs and verifying JWTs.
