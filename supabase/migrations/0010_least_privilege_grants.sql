-- Migration 0010: Least-Privilege Schema & Table Grants
-- Idempotent: safe to re-run without modifying or disabling existing RLS policies.

-- 1. Revoke all existing table privileges (including TRUNCATE) from PUBLIC, anon, and authenticated
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC;
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM authenticated;

-- 2. Revoke TRUNCATE from service_role on existing tables
REVOKE TRUNCATE ON ALL TABLES IN SCHEMA public FROM service_role;

-- 3. Belt-and-suspenders global + schema-specific default privileges for future tables created by postgres:
--    - Do not grant anything by default to PUBLIC, anon, or authenticated
--    - Grant DML (without TRUNCATE) by default to service_role
ALTER DEFAULT PRIVILEGES FOR ROLE postgres
  REVOKE ALL ON TABLES FROM PUBLIC, anon, authenticated;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL ON TABLES FROM PUBLIC, anon, authenticated;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE TRUNCATE ON TABLES FROM service_role;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO service_role;

-- 4. Grant USAGE on public schema to authenticated and service_role
GRANT USAGE ON SCHEMA public TO authenticated, service_role;

-- 5. Grant SELECT, INSERT, UPDATE, DELETE to service_role on all existing public tables
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO service_role;

-- 6. Least-privilege grants for authenticated (row ownership enforced by RLS auth.uid() = user_id)

-- Account table: SELECT only for authenticated users
GRANT SELECT ON public.users TO authenticated;

-- User-owned writable tables: SELECT, INSERT, UPDATE, DELETE
GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.user_profiles,
  public.user_settings,
  public.documents,
  public.document_versions,
  public.extracted_fields,
  public.document_conversations,
  public.chat_messages,
  public.document_comparison_records
TO authenticated;

-- Pipeline, extraction, and AI-generated audit tables: SELECT only for authenticated users
GRANT SELECT ON
  public.document_pages,
  public.extracted_content,
  public.document_sections,
  public.document_chunks,
  public.processing_jobs,
  public.extraction_quality_records,
  public.analysis_reports,
  public.analysis_findings,
  public.risk_records,
  public.source_references
TO authenticated;
