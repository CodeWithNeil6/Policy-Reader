import hashlib
import math
import re
from typing import List
from uuid import UUID

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings

_TOKEN_RE = re.compile(r"[a-z0-9]{2,}")


def generate_local_embedding(text_input: str, dim: int = 768) -> List[float]:
    """
    Deterministic, zero-cost local 768-dimensional feature-hashed embedding
    using unigrams, bigrams, and character trigrams, L2-normalized for cosine similarity.
    """
    vec = [0.0] * dim
    tokens = _TOKEN_RE.findall(text_input.lower())
    if not tokens:
        return vec

    features: List[str] = list(tokens)
    for i in range(len(tokens) - 1):
        features.append(f"{tokens[i]}_{tokens[i + 1]}")
    for tok in tokens:
        if len(tok) >= 4:
            for j in range(len(tok) - 2):
                features.append(f"#{tok[j:j+3]}")

    for feat in features:
        digest = hashlib.blake2b(feat.encode("utf-8"), digest_size=8).digest()
        bucket = int.from_bytes(digest[:4], "little") % dim
        sign = 1.0 if (digest[4] & 1) == 0 else -1.0
        vec[bucket] += sign

    norm = math.sqrt(sum(v * v for v in vec))
    if norm > 0:
        vec = [round(v / norm, 6) for v in vec]
    return vec


def vector_to_pg_literal(vec: List[float]) -> str:
    return "[" + ",".join(f"{v:.6f}" for v in vec) + "]"


async def retrieve_relevant_chunks(
    rls_session: AsyncSession,
    document_id: UUID,
    version_id: UUID,
    query: str,
    top_k: int = 5,
) -> List[dict]:
    """
    Hybrid document-scoped retrieval combining pgvector cosine distance and
    PostgreSQL full-text search under RLS (auth.uid() = user_id).
    """
    settings = get_settings()
    query_vec = vector_to_pg_literal(generate_local_embedding(query, dim=settings.embedding_dimension))

    sql = text(
        """
        SELECT
            c.id,
            c.chunk_index,
            c.content,
            p.page_number,
            s.clause_number,
            (1.0 - (c.embedding <=> CAST(:qvec AS vector))) AS vector_score,
            ts_rank(c.search_tsv, plainto_tsquery('english', :qtext)) AS fts_score
        FROM public.document_chunks c
        LEFT JOIN public.document_pages p ON p.id = c.page_id
        LEFT JOIN public.document_sections s ON s.id = c.section_id
        WHERE c.document_id = :document_id
          AND c.version_id = :version_id
        ORDER BY
            (COALESCE(1.0 - (c.embedding <=> CAST(:qvec AS vector)), 0.0) * 0.65
             + COALESCE(ts_rank(c.search_tsv, plainto_tsquery('english', :qtext)), 0.0) * 0.35) DESC,
            c.chunk_index ASC
        LIMIT :top_k
        """
    )
    rows = (
        await rls_session.execute(
            sql,
            {
                "qvec": query_vec,
                "qtext": query,
                "document_id": str(document_id),
                "version_id": str(version_id),
                "top_k": top_k,
            },
        )
    ).mappings().all()
    return [dict(r) for r in rows]
