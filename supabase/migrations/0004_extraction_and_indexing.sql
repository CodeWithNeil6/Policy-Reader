-- Migration 0004: Document Pages, Extracted Content, Document Sections, and Document Chunks
-- Preserves page boundaries, clause hierarchy, full-text search, and pgvector embeddings.

CREATE TABLE IF NOT EXISTS public.document_pages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID NOT NULL REFERENCES public.documents(id) ON DELETE CASCADE,
  version_id UUID NOT NULL REFERENCES public.document_versions(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  page_number INTEGER NOT NULL CHECK (page_number >= 1),
  section_label TEXT,
  heading TEXT,
  ocr_confidence NUMERIC(5,2) CHECK (ocr_confidence >= 0 AND ocr_confidence <= 100),
  is_unreadable BOOLEAN NOT NULL DEFAULT FALSE,
  unreadable_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (version_id, page_number)
);

CREATE TABLE IF NOT EXISTS public.extracted_content (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID NOT NULL REFERENCES public.documents(id) ON DELETE CASCADE,
  version_id UUID NOT NULL REFERENCES public.document_versions(id) ON DELETE CASCADE,
  page_id UUID NOT NULL REFERENCES public.document_pages(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  raw_text TEXT NOT NULL DEFAULT '',
  extraction_method TEXT NOT NULL DEFAULT 'digital_pdf' CHECK (
    extraction_method IN ('digital_pdf', 'ocr', 'docx', 'plain_text', 'pasted_text')
  ),
  language_detected TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (page_id)
);

CREATE TABLE IF NOT EXISTS public.document_sections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID NOT NULL REFERENCES public.documents(id) ON DELETE CASCADE,
  version_id UUID NOT NULL REFERENCES public.document_versions(id) ON DELETE CASCADE,
  page_id UUID REFERENCES public.document_pages(id) ON DELETE SET NULL,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  parent_section_id UUID REFERENCES public.document_sections(id) ON DELETE CASCADE,
  section_number TEXT,
  clause_number TEXT,
  heading TEXT,
  body_text TEXT NOT NULL,
  order_index INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.document_chunks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID NOT NULL REFERENCES public.documents(id) ON DELETE CASCADE,
  version_id UUID NOT NULL REFERENCES public.document_versions(id) ON DELETE CASCADE,
  page_id UUID REFERENCES public.document_pages(id) ON DELETE SET NULL,
  section_id UUID REFERENCES public.document_sections(id) ON DELETE SET NULL,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  chunk_index INTEGER NOT NULL CHECK (chunk_index >= 0),
  content TEXT NOT NULL,
  token_count INTEGER CHECK (token_count >= 0),
  embedding VECTOR(768),
  search_tsv TSVECTOR GENERATED ALWAYS AS (to_tsvector('english', content)) STORED,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (version_id, chunk_index)
);

CREATE INDEX IF NOT EXISTS idx_document_pages_doc ON public.document_pages(document_id, page_number);
CREATE INDEX IF NOT EXISTS idx_extracted_content_doc ON public.extracted_content(document_id);
CREATE INDEX IF NOT EXISTS idx_document_sections_doc ON public.document_sections(document_id, order_index);
CREATE INDEX IF NOT EXISTS idx_document_chunks_doc ON public.document_chunks(document_id);
CREATE INDEX IF NOT EXISTS idx_document_chunks_tsv ON public.document_chunks USING GIN (search_tsv);
CREATE INDEX IF NOT EXISTS idx_document_chunks_embedding ON public.document_chunks USING hnsw (embedding vector_cosine_ops);

CREATE TRIGGER trg_document_pages_updated_at
  BEFORE UPDATE ON public.document_pages
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_extracted_content_updated_at
  BEFORE UPDATE ON public.extracted_content
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_document_sections_updated_at
  BEFORE UPDATE ON public.document_sections
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_document_chunks_updated_at
  BEFORE UPDATE ON public.document_chunks
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
