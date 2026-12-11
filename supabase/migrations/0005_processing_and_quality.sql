-- Migration 0005: Processing Jobs and Extraction Quality Records
-- Tracks the 8-stage pipeline and page-level completeness/OCR quality.

CREATE TABLE IF NOT EXISTS public.processing_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID NOT NULL REFERENCES public.documents(id) ON DELETE CASCADE,
  version_id UUID NOT NULL REFERENCES public.document_versions(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  current_stage TEXT NOT NULL DEFAULT 'uploaded' CHECK (
    current_stage IN (
      'uploaded',
      'validating',
      'extracting_text',
      'ocr_processing',
      'structuring',
      'ai_analysis',
      'verification',
      'completed'
    )
  ),
  overall_status TEXT NOT NULL DEFAULT 'uploaded' CHECK (
    overall_status IN (
      'uploaded',
      'validating',
      'extracting_text',
      'ocr_processing',
      'structuring',
      'ai_analysis',
      'verification',
      'completed',
      'completed_with_warnings',
      'failed'
    )
  ),
  progress_percent INTEGER NOT NULL DEFAULT 0 CHECK (progress_percent >= 0 AND progress_percent <= 100),
  status_description TEXT,
  stages_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  error_message TEXT,
  retry_count INTEGER NOT NULL DEFAULT 0 CHECK (retry_count >= 0),
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.extraction_quality_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID NOT NULL REFERENCES public.documents(id) ON DELETE CASCADE,
  version_id UUID NOT NULL REFERENCES public.document_versions(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  expected_pages INTEGER NOT NULL DEFAULT 0 CHECK (expected_pages >= 0),
  processed_pages INTEGER NOT NULL DEFAULT 0 CHECK (processed_pages >= 0),
  sections_identified INTEGER NOT NULL DEFAULT 0 CHECK (sections_identified >= 0),
  sections_analysed INTEGER NOT NULL DEFAULT 0 CHECK (sections_analysed >= 0),
  tables_identified INTEGER NOT NULL DEFAULT 0 CHECK (tables_identified >= 0),
  unreadable_pages_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  extraction_quality TEXT NOT NULL DEFAULT 'partial' CHECK (
    extraction_quality IN ('high', 'partial', 'low', 'failed')
  ),
  verification_status TEXT NOT NULL DEFAULT 'unverified' CHECK (
    verification_status IN ('verified', 'partial_coverage', 'unverified', 'failed')
  ),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (version_id)
);

CREATE INDEX IF NOT EXISTS idx_processing_jobs_doc ON public.processing_jobs(document_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_processing_jobs_user ON public.processing_jobs(user_id);
CREATE INDEX IF NOT EXISTS idx_extraction_quality_doc ON public.extraction_quality_records(document_id);

CREATE TRIGGER trg_processing_jobs_updated_at
  BEFORE UPDATE ON public.processing_jobs
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_extraction_quality_updated_at
  BEFORE UPDATE ON public.extraction_quality_records
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
