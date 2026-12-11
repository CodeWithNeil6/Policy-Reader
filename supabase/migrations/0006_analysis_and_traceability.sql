-- Migration 0006: Analysis Reports, Findings, Risk Records, Extracted Fields, and Source References

CREATE TABLE IF NOT EXISTS public.analysis_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID NOT NULL REFERENCES public.documents(id) ON DELETE CASCADE,
  version_id UUID NOT NULL REFERENCES public.document_versions(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  document_type TEXT NOT NULL,
  parties_involved JSONB NOT NULL DEFAULT '[]'::jsonb,
  document_date TEXT,
  effective_date TEXT,
  expiry_date TEXT,
  main_purpose TEXT NOT NULL DEFAULT '',
  executive_summary TEXT NOT NULL DEFAULT '',
  key_metrics JSONB NOT NULL DEFAULT '[]'::jsonb,
  uncertainties JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_partial BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (version_id)
);

CREATE TABLE IF NOT EXISTS public.analysis_findings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id UUID NOT NULL REFERENCES public.analysis_reports(id) ON DELETE CASCADE,
  document_id UUID NOT NULL REFERENCES public.documents(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  priority TEXT NOT NULL CHECK (priority IN ('high', 'medium', 'low', 'informational')),
  is_important_point BOOLEAN NOT NULL DEFAULT TRUE,
  original_clause TEXT NOT NULL,
  simplified_explanation TEXT NOT NULL,
  why_it_matters TEXT NOT NULL DEFAULT '',
  possible_consequences TEXT NOT NULL DEFAULT '',
  suggested_clarification TEXT NOT NULL DEFAULT '',
  verification_status TEXT NOT NULL DEFAULT 'verified' CHECK (
    verification_status IN ('verified', 'stated_in_document', 'ai_interpretation', 'uncertain', 'not_present', 'unreadable')
  ),
  fact_vs_interpretation TEXT NOT NULL DEFAULT 'ai_interpretation' CHECK (
    fact_vs_interpretation IN ('explicit_fact', 'ai_interpretation')
  ),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.risk_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id UUID NOT NULL REFERENCES public.analysis_reports(id) ON DELETE CASCADE,
  finding_id UUID REFERENCES public.analysis_findings(id) ON DELETE CASCADE,
  document_id UUID NOT NULL REFERENCES public.documents(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  priority_level TEXT NOT NULL CHECK (priority_level IN ('high', 'medium', 'low', 'informational')),
  risk_category TEXT NOT NULL,
  summary TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.extracted_fields (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id UUID REFERENCES public.analysis_reports(id) ON DELETE CASCADE,
  document_id UUID NOT NULL REFERENCES public.documents(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  field_name TEXT NOT NULL,
  extracted_value TEXT,
  original_text TEXT,
  verification_status TEXT NOT NULL DEFAULT 'stated_in_document' CHECK (
    verification_status IN ('verified', 'stated_in_document', 'ai_interpretation', 'uncertain', 'not_present', 'unreadable')
  ),
  confidence_label TEXT DEFAULT 'Medium' CHECK (confidence_label IN ('High', 'Medium', 'Unavailable')),
  is_custom BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.source_references (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID NOT NULL REFERENCES public.documents(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  page_id UUID REFERENCES public.document_pages(id) ON DELETE SET NULL,
  section_id UUID REFERENCES public.document_sections(id) ON DELETE SET NULL,
  finding_id UUID REFERENCES public.analysis_findings(id) ON DELETE CASCADE,
  extracted_field_id UUID REFERENCES public.extracted_fields(id) ON DELETE CASCADE,
  page_number INTEGER NOT NULL CHECK (page_number >= 1),
  clause_reference TEXT,
  excerpt TEXT NOT NULL,
  char_start INTEGER,
  char_end INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_analysis_reports_doc ON public.analysis_reports(document_id);
CREATE INDEX IF NOT EXISTS idx_analysis_findings_doc ON public.analysis_findings(document_id, priority);
CREATE INDEX IF NOT EXISTS idx_risk_records_doc ON public.risk_records(document_id, priority_level);
CREATE INDEX IF NOT EXISTS idx_extracted_fields_doc ON public.extracted_fields(document_id);
CREATE INDEX IF NOT EXISTS idx_source_references_doc ON public.source_references(document_id, page_number);

CREATE TRIGGER trg_analysis_reports_updated_at
  BEFORE UPDATE ON public.analysis_reports
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_analysis_findings_updated_at
  BEFORE UPDATE ON public.analysis_findings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_risk_records_updated_at
  BEFORE UPDATE ON public.risk_records
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_extracted_fields_updated_at
  BEFORE UPDATE ON public.extracted_fields
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
