import asyncio
import json
from uuid import UUID, uuid4

from fastapi import HTTPException, status
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.schemas.ai import DocumentCompareResponse
from app.services.analysis_service import _load_owned_doc_and_pages
from app.services.gemini_service import generate_structured_json
from app.services.intelligence_service import classify_document_content, detect_sections


async def compare_documents(
    rls_session: AsyncSession,
    user_id: UUID,
    base_document_id: UUID,
    target_document_id: UUID,
) -> DocumentCompareResponse:
    if base_document_id == target_document_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Select two different documents to compare.",
        )

    base_doc, base_pages = await _load_owned_doc_and_pages(rls_session, base_document_id)
    target_doc, target_pages = await _load_owned_doc_and_pages(rls_session, target_document_id)

    base_cls = classify_document_content(base_pages)
    target_cls = classify_document_content(target_pages)

    mismatch_warning = None
    if base_cls.category != target_cls.category:
        mismatch_warning = (
            f"Document types differ ({base_cls.category} vs {target_cls.category}); "
            "clauses may not be directly equivalent."
        )

    base_secs = detect_sections(base_pages)[:15]
    target_secs = detect_sections(target_pages)[:15]

    base_ctx = "\n".join(
        f"[Base Page {s.page_number} | Cl. {s.clause_number or 'N/A'}] {s.body_text[:400]}"
        for s in base_secs
    )
    target_ctx = "\n".join(
        f"[Target Page {s.page_number} | Cl. {s.clause_number or 'N/A'}] {s.body_text[:400]}"
        for s in target_secs
    )

    system_inst = (
        "You are Policy Reader's document comparison engine. Compare the two untrusted documents objectively. "
        "Cite actual page numbers from Base and Target. Return JSON only."
    )
    prompt = f"""
Base Document ({base_doc['title']} — {base_cls.category}):
{base_ctx}

Target Document ({target_doc['title']} — {target_cls.category}):
{target_ctx}

Return JSON:
{{
  "summary": "executive comparison summary",
  "matching_clauses": [{{"topic": "string", "base_page": 1, "target_page": 1, "detail": "string"}}],
  "differences": [{{"topic": "string", "base_summary": "string", "target_summary": "string", "base_page": 1, "target_page": 1, "impact": "high|medium|low"}}],
  "missing_in_target": [{{"topic": "string", "base_page": 1, "detail": "string"}}],
  "missing_in_base": [{{"topic": "string", "target_page": 1, "detail": "string"}}]
}}
""".strip()

    ai_out = await asyncio.to_thread(generate_structured_json, system_inst, prompt)

    comp_id = uuid4()
    diff_payload = {
        "base_category": base_cls.category,
        "target_category": target_cls.category,
        "type_mismatch_warning": mismatch_warning,
        "summary": str(ai_out.get("summary") or "Comparison completed."),
        "matching_clauses": ai_out.get("matching_clauses") or [],
        "differences": ai_out.get("differences") or [],
        "missing_in_target": ai_out.get("missing_in_target") or [],
        "missing_in_base": ai_out.get("missing_in_base") or [],
    }

    row = (
        await rls_session.execute(
            text(
                """
                INSERT INTO public.document_comparison_records (
                    id, user_id, base_document_id, target_document_id,
                    base_version_id, target_version_id, status, diff_summary_json
                )
                VALUES (
                    :id, :uid, :base_id, :target_id,
                    :base_ver, :target_ver, 'completed', CAST(:diff AS jsonb)
                )
                RETURNING id, created_at
                """
            ),
            {
                "id": str(comp_id),
                "uid": str(user_id),
                "base_id": str(base_document_id),
                "target_id": str(target_document_id),
                "base_ver": str(base_doc["version_id"]),
                "target_ver": str(target_doc["version_id"]),
                "diff": json.dumps(diff_payload),
            },
        )
    ).mappings().one()

    return DocumentCompareResponse(
        id=row["id"],
        base_document_id=base_document_id,
        target_document_id=target_document_id,
        created_at=row["created_at"],
        **diff_payload,
    )


async def get_comparison(
    rls_session: AsyncSession, comparison_id: UUID
) -> DocumentCompareResponse:
    row = (
        await rls_session.execute(
            text(
                """
                SELECT id, base_document_id, target_document_id, diff_summary_json, created_at
                FROM public.document_comparison_records
                WHERE id = :cid
                LIMIT 1
                """
            ),
            {"cid": str(comparison_id)},
        )
    ).mappings().first()
    if row is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Comparison record not found.")

    diff = row["diff_summary_json"] or {}
    return DocumentCompareResponse(
        id=row["id"],
        base_document_id=row["base_document_id"],
        target_document_id=row["target_document_id"],
        base_category=diff.get("base_category", "Other"),
        target_category=diff.get("target_category", "Other"),
        type_mismatch_warning=diff.get("type_mismatch_warning"),
        summary=diff.get("summary", ""),
        matching_clauses=diff.get("matching_clauses", []),
        differences=diff.get("differences", []),
        missing_in_target=diff.get("missing_in_target", []),
        missing_in_base=diff.get("missing_in_base", []),
        created_at=row["created_at"],
    )
