import asyncio
import json
from datetime import datetime, timezone
from typing import List, Optional
from uuid import UUID, uuid4

from fastapi import HTTPException, status
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.schemas.ai import (
    AnalysisFindingItem,
    AnalysisReportResponse,
    DocumentClassificationResponse,
    DocumentSectionItem,
    DocumentStructureResponse,
    ExtractedFieldResponse,
)
from app.services.embedding_service import generate_local_embedding, vector_to_pg_literal
from app.services.gemini_service import generate_structured_json
from app.services.intelligence_service import (
    build_structure_aware_chunks,
    classify_document_content,
    detect_sections,
)
from app.services.prompt_engine import build_analysis_prompt


async def _load_owned_doc_and_pages(rls_session: AsyncSession, document_id: UUID) -> tuple[dict, List[dict]]:
    doc_sql = text(
        """
        SELECT d.id, d.user_id, d.title, d.category, d.status, v.id AS version_id
        FROM public.documents d
        LEFT JOIN public.document_versions v ON v.document_id = d.id AND v.is_current = TRUE
        WHERE d.id = :document_id
        LIMIT 1
        """
    )
    doc = (await rls_session.execute(doc_sql, {"document_id": str(document_id)})).mappings().first()
    if doc is None or not doc["version_id"]:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found.")

    pages_sql = text(
        """
        SELECT
            p.id AS page_id,
            p.page_number,
            p.is_unreadable,
            ec.extraction_method,
            COALESCE(ec.raw_text, '') AS raw_text
        FROM public.document_pages p
        LEFT JOIN public.extracted_content ec ON ec.page_id = p.id
        WHERE p.document_id = :document_id AND p.version_id = :version_id
        ORDER BY p.page_number ASC
        """
    )
    pages = (
        await rls_session.execute(
            pages_sql, {"document_id": str(document_id), "version_id": str(doc["version_id"])}
        )
    ).mappings().all()
    if not pages:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Document has no extracted text yet. Run text extraction (/process) first.",
        )
    return dict(doc), [dict(p) for p in pages]


async def classify_document(
    rls_session: AsyncSession, document_id: UUID
) -> DocumentClassificationResponse:
    _doc, pages = await _load_owned_doc_and_pages(rls_session, document_id)
    cls = classify_document_content(pages)
    return DocumentClassificationResponse(
        document_id=document_id,
        category=cls.category,
        confidence=cls.confidence,
        purpose=cls.purpose,
        parties=cls.parties,
        key_dates=cls.key_dates,
        monetary_values=cls.monetary_values,
        language=cls.language,
    )


async def ensure_structure_and_embeddings(
    rls_session: AsyncSession,
    privileged_session: AsyncSession,
    document_id: UUID,
    user_id: UUID,
    force: bool = False,
) -> DocumentStructureResponse:
    doc, pages = await _load_owned_doc_and_pages(rls_session, document_id)
    version_id = UUID(str(doc["version_id"]))

    if not force:
        existing_secs = (
            await rls_session.execute(
                text(
                    """
                    SELECT id, order_index, page_id, section_number, clause_number, heading, body_text
                    FROM public.document_sections
                    WHERE document_id = :document_id AND version_id = :version_id
                    ORDER BY order_index ASC
                    """
                ),
                {"document_id": str(document_id), "version_id": str(version_id)},
            )
        ).mappings().all()
        chunk_cnt = int(
            (
                await rls_session.execute(
                    text(
                        "SELECT COUNT(*) FROM public.document_chunks WHERE document_id = :document_id AND version_id = :version_id"
                    ),
                    {"document_id": str(document_id), "version_id": str(version_id)},
                )
            ).scalar()
            or 0
        )
        if existing_secs and chunk_cnt > 0:
            page_map = {str(p["page_id"]): int(p["page_number"]) for p in pages}
            return DocumentStructureResponse(
                document_id=document_id,
                sections=[
                    DocumentSectionItem(
                        id=s["id"],
                        order_index=s["order_index"],
                        page_number=page_map.get(str(s["page_id"]), 1),
                        section_number=s["section_number"],
                        clause_number=s["clause_number"],
                        heading=s["heading"],
                        body_text=s["body_text"],
                    )
                    for s in existing_secs
                ],
                chunk_count=chunk_cnt,
            )

    # Clear previous sections/chunks for this version to avoid duplicates on retry/re-embed
    await privileged_session.execute(
        text("DELETE FROM public.document_chunks WHERE version_id = :version_id"),
        {"version_id": str(version_id)},
    )
    await privileged_session.execute(
        text("DELETE FROM public.document_sections WHERE version_id = :version_id"),
        {"version_id": str(version_id)},
    )

    page_id_by_num = {int(p["page_number"]): str(p["page_id"]) for p in pages}
    detected = detect_sections(pages)
    chunks = build_structure_aware_chunks(detected)
    settings = get_settings()

    section_id_by_order: dict[int, str] = {}
    section_items: List[DocumentSectionItem] = []

    for sec in detected:
        sec_id = uuid4()
        section_id_by_order[sec.order_index] = str(sec_id)
        await privileged_session.execute(
            text(
                """
                INSERT INTO public.document_sections (
                    id, document_id, version_id, page_id, user_id,
                    section_number, clause_number, heading, body_text, order_index
                )
                VALUES (
                    :id, :document_id, :version_id, :page_id, :user_id,
                    :section_number, :clause_number, :heading, :body_text, :order_index
                )
                """
            ),
            {
                "id": str(sec_id),
                "document_id": str(document_id),
                "version_id": str(version_id),
                "page_id": page_id_by_num.get(sec.page_number),
                "user_id": str(user_id),
                "section_number": sec.section_number,
                "clause_number": sec.clause_number,
                "heading": sec.heading,
                "body_text": sec.body_text,
                "order_index": sec.order_index,
            },
        )
        section_items.append(
            DocumentSectionItem(
                id=sec_id,
                order_index=sec.order_index,
                page_number=sec.page_number,
                section_number=sec.section_number,
                clause_number=sec.clause_number,
                heading=sec.heading,
                body_text=sec.body_text,
            )
        )

    for ch in chunks:
        vec_literal = vector_to_pg_literal(
            generate_local_embedding(ch.content, dim=settings.embedding_dimension)
        )
        await privileged_session.execute(
            text(
                """
                INSERT INTO public.document_chunks (
                    document_id, version_id, page_id, section_id, user_id,
                    chunk_index, content, token_count, embedding
                )
                VALUES (
                    :document_id, :version_id, :page_id, :section_id, :user_id,
                    :chunk_index, :content, :token_count, CAST(:embedding AS vector)
                )
                """
            ),
            {
                "document_id": str(document_id),
                "version_id": str(version_id),
                "page_id": page_id_by_num.get(ch.page_number),
                "section_id": section_id_by_order.get(ch.section_order_index),
                "user_id": str(user_id),
                "chunk_index": ch.chunk_index,
                "content": ch.content,
                "token_count": ch.token_count,
                "embedding": vec_literal,
            },
        )

    return DocumentStructureResponse(
        document_id=document_id,
        sections=section_items,
        chunk_count=len(chunks),
    )


async def analyze_document(
    rls_session: AsyncSession,
    privileged_session: AsyncSession,
    document_id: UUID,
    user_id: UUID,
    force: bool = False,
) -> AnalysisReportResponse:
    doc, pages = await _load_owned_doc_and_pages(rls_session, document_id)
    version_id = UUID(str(doc["version_id"]))

    if not force:
        existing = await get_document_analysis(rls_session, document_id, allow_missing=True)
        if existing is not None:
            return existing

    # Ensure structure & local pgvector chunks exist
    await ensure_structure_and_embeddings(
        rls_session=rls_session,
        privileged_session=privileged_session,
        document_id=document_id,
        user_id=user_id,
        force=force,
    )

    # Fetch user's preferred explanation language
    lang_row = (
        await rls_session.execute(
            text("SELECT preferred_language FROM public.user_settings WHERE user_id = :u LIMIT 1"),
            {"u": str(user_id)},
        )
    ).first()
    preferred_lang = str(lang_row[0]) if lang_row else "en"

    cls = classify_document_content(pages)
    # Use chunks (bounded context for cost optimization)
    sections = detect_sections(pages)
    chunks = build_structure_aware_chunks(sections)[:12]
    context_payload = [
        {"page_number": ch.page_number, "clause_number": ch.clause_number, "content": ch.content}
        for ch in chunks
    ]

    prompt = build_analysis_prompt(cls, context_payload, preferred_language=preferred_lang)
    ai_json = await asyncio.to_thread(
        generate_structured_json, prompt.system_instruction, prompt.user_prompt
    )

    valid_page_numbers = {int(p["page_number"]) for p in pages}
    page_id_by_num = {int(p["page_number"]): str(p["page_id"]) for p in pages}
    is_partial = any(bool(p.get("is_unreadable")) for p in pages)

    # Clean old report for this version on forced re-analysis
    await privileged_session.execute(
        text("DELETE FROM public.analysis_reports WHERE version_id = :version_id"),
        {"version_id": str(version_id)},
    )

    report_id = uuid4()
    now = datetime.now(timezone.utc)
    exec_summary = str(ai_json.get("executive_summary") or cls.purpose)
    main_purpose = str(ai_json.get("main_purpose") or cls.purpose)
    parties = ai_json.get("parties_involved") or cls.parties
    key_metrics = ai_json.get("key_metrics") or []
    uncertainties = ai_json.get("uncertainties") or []

    await privileged_session.execute(
        text(
            """
            INSERT INTO public.analysis_reports (
                id, document_id, version_id, user_id, document_type,
                parties_involved, document_date, effective_date, expiry_date,
                main_purpose, executive_summary, key_metrics, uncertainties, is_partial
            )
            VALUES (
                :id, :document_id, :version_id, :user_id, :document_type,
                CAST(:parties AS jsonb), :document_date, :effective_date, :expiry_date,
                :main_purpose, :executive_summary, CAST(:metrics AS jsonb), CAST(:uncertainties AS jsonb), :is_partial
            )
            """
        ),
        {
            "id": str(report_id),
            "document_id": str(document_id),
            "version_id": str(version_id),
            "user_id": str(user_id),
            "document_type": cls.category,
            "parties": json.dumps(parties),
            "document_date": ai_json.get("document_date"),
            "effective_date": ai_json.get("effective_date"),
            "expiry_date": ai_json.get("expiry_date"),
            "main_purpose": main_purpose,
            "executive_summary": exec_summary,
            "metrics": json.dumps(key_metrics),
            "uncertainties": json.dumps(uncertainties),
            "is_partial": is_partial,
        },
    )

    finding_items: List[AnalysisFindingItem] = []
    for raw_f in ai_json.get("findings") or []:
        if not isinstance(raw_f, dict):
            continue
        f_id = uuid4()
        priority = str(raw_f.get("priority", "informational")).lower()
        if priority not in ("high", "medium", "low", "informational"):
            priority = "informational"
        fact_type = str(raw_f.get("fact_vs_interpretation", "ai_interpretation"))
        if fact_type not in ("explicit_fact", "ai_interpretation"):
            fact_type = "ai_interpretation"

        raw_page = raw_f.get("page_number")
        verified_page = int(raw_page) if isinstance(raw_page, int) and raw_page in valid_page_numbers else None
        ver_status = "verified" if verified_page is not None else "uncertain"

        orig_clause = str(raw_f.get("original_clause") or "")
        simplified = str(raw_f.get("simplified_explanation") or "")
        clause_ref = raw_f.get("clause_reference")

        await privileged_session.execute(
            text(
                """
                INSERT INTO public.analysis_findings (
                    id, report_id, document_id, user_id, title, priority,
                    is_important_point, original_clause, simplified_explanation,
                    why_it_matters, possible_consequences, suggested_clarification,
                    verification_status, fact_vs_interpretation
                )
                VALUES (
                    :id, :report_id, :document_id, :user_id, :title, :priority,
                    :is_imp, :orig, :simp, :why, :cons, :clar, :ver, :fact
                )
                """
            ),
            {
                "id": str(f_id),
                "report_id": str(report_id),
                "document_id": str(document_id),
                "user_id": str(user_id),
                "title": str(raw_f.get("title") or "Important Clause"),
                "priority": priority,
                "is_imp": bool(raw_f.get("is_important_point", True)),
                "orig": orig_clause,
                "simp": simplified,
                "why": str(raw_f.get("why_it_matters") or ""),
                "cons": str(raw_f.get("possible_consequences") or ""),
                "clar": str(raw_f.get("suggested_clarification") or ""),
                "ver": ver_status,
                "fact": fact_type,
            },
        )

        await privileged_session.execute(
            text(
                """
                INSERT INTO public.risk_records (
                    report_id, finding_id, document_id, user_id, priority_level, risk_category, summary
                )
                VALUES (:report_id, :finding_id, :document_id, :user_id, :priority, :cat, :summary)
                """
            ),
            {
                "report_id": str(report_id),
                "finding_id": str(f_id),
                "document_id": str(document_id),
                "user_id": str(user_id),
                "priority": priority,
                "cat": cls.category,
                "summary": simplified[:300],
            },
        )

        if verified_page is not None:
            await privileged_session.execute(
                text(
                    """
                    INSERT INTO public.source_references (
                        document_id, user_id, page_id, finding_id, page_number, clause_reference, excerpt
                    )
                    VALUES (:document_id, :user_id, :page_id, :finding_id, :page_number, :clause_ref, :excerpt)
                    """
                ),
                {
                    "document_id": str(document_id),
                    "user_id": str(user_id),
                    "page_id": page_id_by_num.get(verified_page),
                    "finding_id": str(f_id),
                    "page_number": verified_page,
                    "clause_ref": clause_ref,
                    "excerpt": orig_clause[:400],
                },
            )

        finding_items.append(
            AnalysisFindingItem(
                id=f_id,
                title=str(raw_f.get("title") or "Important Clause"),
                priority=priority,  # type: ignore[arg-type]
                is_important_point=bool(raw_f.get("is_important_point", True)),
                original_clause=orig_clause,
                simplified_explanation=simplified,
                why_it_matters=str(raw_f.get("why_it_matters") or ""),
                possible_consequences=str(raw_f.get("possible_consequences") or ""),
                suggested_clarification=str(raw_f.get("suggested_clarification") or ""),
                page_number=verified_page,
                clause_reference=clause_ref,
                verification_status=ver_status,
                fact_vs_interpretation=fact_type,
            )
        )

    extracted_items: List[ExtractedFieldResponse] = []
    for raw_ef in ai_json.get("extracted_fields") or []:
        if not isinstance(raw_ef, dict):
            continue
        ef_id = uuid4()
        raw_page = raw_ef.get("page_number")
        verified_page = int(raw_page) if isinstance(raw_page, int) and raw_page in valid_page_numbers else None
        ver_status = str(raw_ef.get("verification_status", "uncertain"))
        if ver_status not in ("verified", "stated_in_document", "ai_interpretation", "uncertain", "not_present", "unreadable"):
            ver_status = "uncertain"

        await privileged_session.execute(
            text(
                """
                INSERT INTO public.extracted_fields (
                    id, report_id, document_id, user_id, field_name,
                    extracted_value, original_text, verification_status, is_custom
                )
                VALUES (
                    :id, :report_id, :document_id, :user_id, :field_name,
                    :val, :orig, :ver, FALSE
                )
                """
            ),
            {
                "id": str(ef_id),
                "report_id": str(report_id),
                "document_id": str(document_id),
                "user_id": str(user_id),
                "field_name": str(raw_ef.get("field_name") or "Field"),
                "val": raw_ef.get("extracted_value"),
                "orig": raw_ef.get("original_text"),
                "ver": ver_status,
            },
        )
        if verified_page is not None:
            await privileged_session.execute(
                text(
                    """
                    INSERT INTO public.source_references (
                        document_id, user_id, page_id, extracted_field_id, page_number, clause_reference, excerpt
                    )
                    VALUES (:document_id, :user_id, :page_id, :ef_id, :page_number, :clause_ref, :excerpt)
                    """
                ),
                {
                    "document_id": str(document_id),
                    "user_id": str(user_id),
                    "page_id": page_id_by_num.get(verified_page),
                    "ef_id": str(ef_id),
                    "page_number": verified_page,
                    "clause_ref": raw_ef.get("clause_reference"),
                    "excerpt": str(raw_ef.get("original_text") or "")[:400],
                },
            )

        extracted_items.append(
            ExtractedFieldResponse(
                id=ef_id,
                field_name=str(raw_ef.get("field_name") or "Field"),
                extracted_value=raw_ef.get("extracted_value"),
                original_text=raw_ef.get("original_text"),
                page_number=verified_page,
                clause_reference=raw_ef.get("clause_reference"),
                verification_status=ver_status,
                is_custom=False,
            )
        )

    await privileged_session.execute(
        text(
            """
            UPDATE public.documents
            SET last_analyzed_at = :now
            WHERE id = :document_id
            """
        ),
        {"now": now, "document_id": str(document_id)},
    )

    return AnalysisReportResponse(
        report_id=report_id,
        document_id=document_id,
        document_type=cls.category,
        executive_summary=exec_summary,
        main_purpose=main_purpose,
        parties_involved=parties,
        document_date=ai_json.get("document_date"),
        effective_date=ai_json.get("effective_date"),
        expiry_date=ai_json.get("expiry_date"),
        key_metrics=key_metrics,
        uncertainties=uncertainties,
        is_partial=is_partial,
        prompt_version=prompt.prompt_version,
        analysis_approach=prompt.readable_approach,
        findings=finding_items,
        extracted_fields=extracted_items,
        created_at=now,
    )


async def get_document_analysis(
    rls_session: AsyncSession, document_id: UUID, allow_missing: bool = False
) -> Optional[AnalysisReportResponse]:
    rep = (
        await rls_session.execute(
            text(
                """
                SELECT
                    id, document_id, document_type, parties_involved, document_date,
                    effective_date, expiry_date, main_purpose, executive_summary,
                    key_metrics, uncertainties, is_partial, created_at
                FROM public.analysis_reports
                WHERE document_id = :document_id
                ORDER BY created_at DESC
                LIMIT 1
                """
            ),
            {"document_id": str(document_id)},
        )
    ).mappings().first()

    if rep is None:
        if allow_missing:
            return None
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Analysis report not found for this document.",
        )

    findings_rows = (
        await rls_session.execute(
            text(
                """
                SELECT
                    f.id, f.title, f.priority, f.is_important_point,
                    f.original_clause, f.simplified_explanation, f.why_it_matters,
                    f.possible_consequences, f.suggested_clarification,
                    f.verification_status, f.fact_vs_interpretation,
                    sr.page_number, sr.clause_reference
                FROM public.analysis_findings f
                LEFT JOIN public.source_references sr ON sr.finding_id = f.id
                WHERE f.report_id = :report_id
                ORDER BY f.created_at ASC
                """
            ),
            {"report_id": str(rep["id"])},
        )
    ).mappings().all()

    ef_rows = (
        await rls_session.execute(
            text(
                """
                SELECT
                    ef.id, ef.field_name, ef.extracted_value, ef.original_text,
                    ef.verification_status, ef.is_custom,
                    sr.page_number, sr.clause_reference
                FROM public.extracted_fields ef
                LEFT JOIN public.source_references sr ON sr.extracted_field_id = ef.id
                WHERE ef.report_id = :report_id
                ORDER BY ef.created_at ASC
                """
            ),
            {"report_id": str(rep["id"])},
        )
    ).mappings().all()

    return AnalysisReportResponse(
        report_id=rep["id"],
        document_id=rep["document_id"],
        document_type=rep["document_type"],
        executive_summary=rep["executive_summary"],
        main_purpose=rep["main_purpose"],
        parties_involved=rep["parties_involved"] or [],
        document_date=rep["document_date"],
        effective_date=rep["effective_date"],
        expiry_date=rep["expiry_date"],
        key_metrics=rep["key_metrics"] or [],
        uncertainties=rep["uncertainties"] or [],
        is_partial=bool(rep["is_partial"]),
        findings=[AnalysisFindingItem(**dict(r)) for r in findings_rows],
        extracted_fields=[ExtractedFieldResponse(**dict(r)) for r in ef_rows],
        created_at=rep["created_at"],
    )


async def get_document_findings(
    rls_session: AsyncSession, document_id: UUID
) -> List[AnalysisFindingItem]:
    report = await get_document_analysis(rls_session, document_id)
    return report.findings if report else []
