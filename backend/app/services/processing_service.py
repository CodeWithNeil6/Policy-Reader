import json
from datetime import datetime, timezone
from typing import List, Optional
from uuid import UUID, uuid4

from fastapi import HTTPException, status
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.schemas.processing import (
    DocumentContentResponse,
    ExtractedPageContent,
    ProcessingStageItem,
    ProcessingStatusResponse,
)
from app.services.extraction_service import (
    ExtractionFailedError,
    ExtractionOutcome,
    extract_document_text,
)
from app.services.ocr_service import OcrUnavailableError
from app.services.storage_service import download_from_private_storage

ACTIVE_JOB_STATUSES = (
    "validating",
    "extracting_text",
    "structuring",
    "ai_analysis",
    "verification",
)


def _build_stages(
    overall_status: str,
    message: str,
    page_count: int = 0,
    processed_pages: int = 0,
    error_message: Optional[str] = None,
) -> List[dict]:
    extract_status = (
        "completed"
        if overall_status == "completed"
        else "warning"
        if overall_status in ("completed_with_warnings", "ocr_processing")
        else "failed"
        if overall_status == "failed"
        else "in_progress"
    )
    ocr_status = (
        "in_progress"
        if overall_status == "ocr_processing"
        else "warning"
        if overall_status == "completed_with_warnings"
        else "completed"
        if overall_status == "completed"
        else "pending"
    )
    return [
        {"stage": "uploaded", "label": "Uploaded", "status": "completed", "detail": "File stored in private workspace."},
        {"stage": "validating", "label": "Validating", "status": "completed", "detail": "File integrity and ownership verified."},
        {
            "stage": "extracting_text",
            "label": "Extracting text",
            "status": extract_status,
            "detail": error_message or message or f"{processed_pages}/{page_count} pages extracted.",
        },
        {
            "stage": "ocr_processing",
            "label": "OCR processing",
            "status": ocr_status,
            "detail": "OCR required in later stage." if overall_status == "ocr_processing" else "Not required for digital text.",
        },
        {"stage": "structuring", "label": "Structuring document", "status": "pending", "detail": "Scheduled for later stage."},
        {"stage": "ai_analysis", "label": "AI analysis", "status": "pending", "detail": "Scheduled for later stage."},
        {"stage": "verification", "label": "Verification", "status": "pending", "detail": "Scheduled for later stage."},
        {"stage": "completed", "label": "Completed", "status": "completed" if overall_status == "completed" else "pending", "detail": "Text extraction pipeline finished." if overall_status == "completed" else "Awaiting remaining stages."},
    ]


async def _get_owned_doc_and_version(rls_session: AsyncSession, document_id: UUID) -> dict:
    sql = text(
        """
        SELECT
            d.id AS document_id,
            d.user_id,
            d.title,
            d.status AS doc_status,
            d.page_count,
            d.processed_pages,
            v.id AS version_id,
            v.mime_type,
            v.storage_path
        FROM public.documents d
        LEFT JOIN public.document_versions v
          ON v.document_id = d.id AND v.is_current = TRUE
        WHERE d.id = :document_id
        LIMIT 1
        """
    )
    row = (await rls_session.execute(sql, {"document_id": str(document_id)})).mappings().first()
    if row is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found.")
    if not row["version_id"] or not row["storage_path"]:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No uploaded file version found for this document.",
        )
    return dict(row)


async def _record_job_failure(
    privileged_session: AsyncSession,
    job_id: UUID,
    document_id: UUID,
    error_message: str,
) -> None:
    stages_json = json.dumps(
        _build_stages("failed", error_message, error_message=error_message)
    )
    await privileged_session.execute(
        text(
            """
            UPDATE public.processing_jobs
            SET current_stage = 'extracting_text',
                overall_status = 'failed',
                progress_percent = 0,
                status_description = :msg,
                error_message = :msg,
                stages_json = CAST(:stages AS jsonb),
                completed_at = NOW()
            WHERE id = :job_id
            """
        ),
        {"job_id": str(job_id), "msg": error_message, "stages": stages_json},
    )
    await privileged_session.execute(
        text(
            """
            UPDATE public.documents
            SET status = 'failed',
                error_summary = :msg
            WHERE id = :document_id
            """
        ),
        {"document_id": str(document_id), "msg": error_message},
    )


async def start_document_processing(
    rls_session: AsyncSession,
    privileged_session: AsyncSession,
    document_id: UUID,
    user_id: UUID,
    force: bool = False,
) -> ProcessingStatusResponse:
    doc_info = await _get_owned_doc_and_version(rls_session, document_id)
    version_id = UUID(str(doc_info["version_id"]))

    # Check latest job under RLS to prevent concurrent duplicate processing
    latest_sql = text(
        """
        SELECT id, overall_status, retry_count
        FROM public.processing_jobs
        WHERE document_id = :document_id AND version_id = :version_id
        ORDER BY created_at DESC
        LIMIT 1
        """
    )
    latest = (
        await rls_session.execute(
            latest_sql,
            {"document_id": str(document_id), "version_id": str(version_id)},
        )
    ).mappings().first()

    if latest is not None:
        if latest["overall_status"] in ACTIVE_JOB_STATUSES:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Document processing is already in progress.",
            )
        if latest["overall_status"] == "completed" and not force:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Document extraction has already completed. Pass force=true to re-run.",
            )
        next_retry = int(latest["retry_count"] or 0) + (
            1 if latest["overall_status"] in ("failed", "ocr_processing") or force else 0
        )
    else:
        next_retry = 0

    job_id = uuid4()
    now = datetime.now(timezone.utc)
    initial_stages = json.dumps(_build_stages("extracting_text", "Starting text extraction..."))

    await privileged_session.execute(
        text(
            """
            INSERT INTO public.processing_jobs (
                id, document_id, version_id, user_id,
                current_stage, overall_status, progress_percent,
                status_description, stages_json, retry_count, started_at
            )
            VALUES (
                :id, :document_id, :version_id, :user_id,
                'extracting_text', 'extracting_text', 25,
                'Downloading file and extracting text...', CAST(:stages AS jsonb), :retry_count, :started_at
            )
            """
        ),
        {
            "id": str(job_id),
            "document_id": str(document_id),
            "version_id": str(version_id),
            "user_id": str(user_id),
            "stages": initial_stages,
            "retry_count": next_retry,
            "started_at": now,
        },
    )
    await privileged_session.execute(
        text("UPDATE public.documents SET status = 'extracting_text', error_summary = NULL WHERE id = :id"),
        {"id": str(document_id)},
    )

    # Download from private Storage and run extraction
    try:
        file_bytes = download_from_private_storage(str(doc_info["storage_path"]))
        outcome: ExtractionOutcome = extract_document_text(str(doc_info["mime_type"]), file_bytes)
    except HTTPException as exc:
        await _record_job_failure(privileged_session, job_id, document_id, str(exc.detail))
        await privileged_session.commit()
        raise
    except OcrUnavailableError as exc:
        await _record_job_failure(privileged_session, job_id, document_id, str(exc))
        await privileged_session.commit()
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc))
    except ExtractionFailedError as exc:
        await _record_job_failure(privileged_session, job_id, document_id, str(exc))
        await privileged_session.commit()
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(exc))
    except Exception as exc:
        safe_msg = f"Unexpected extraction failure: {type(exc).__name__}"
        await _record_job_failure(privileged_session, job_id, document_id, safe_msg)
        await privileged_session.commit()
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=safe_msg)

    # Persist extracted pages & content idempotently (no duplicates on retry)
    try:
        for page in outcome.pages:
            page_row = (
                await privileged_session.execute(
                    text(
                        """
                        INSERT INTO public.document_pages (
                            document_id, version_id, user_id, page_number,
                            section_label, heading, ocr_confidence, is_unreadable, unreadable_reason
                        )
                        VALUES (
                            :document_id, :version_id, :user_id, :page_number,
                            :section_label, :heading, :ocr_confidence, :is_unreadable, :unreadable_reason
                        )
                        ON CONFLICT (version_id, page_number) DO UPDATE SET
                            section_label = EXCLUDED.section_label,
                            heading = EXCLUDED.heading,
                            ocr_confidence = EXCLUDED.ocr_confidence,
                            is_unreadable = EXCLUDED.is_unreadable,
                            unreadable_reason = EXCLUDED.unreadable_reason
                        RETURNING id
                        """
                    ),
                    {
                        "document_id": str(document_id),
                        "version_id": str(version_id),
                        "user_id": str(user_id),
                        "page_number": page.page_number,
                        "section_label": page.section_label,
                        "heading": page.heading,
                        "ocr_confidence": page.ocr_confidence,
                        "is_unreadable": page.is_unreadable,
                        "unreadable_reason": page.unreadable_reason,
                    },
                )
            ).one()

            page_id = str(page_row[0])
            await privileged_session.execute(
                text(
                    """
                    INSERT INTO public.extracted_content (
                        document_id, version_id, page_id, user_id, raw_text, extraction_method
                    )
                    VALUES (
                        :document_id, :version_id, :page_id, :user_id, :raw_text, :extraction_method
                    )
                    ON CONFLICT (page_id) DO UPDATE SET
                        raw_text = EXCLUDED.raw_text,
                        extraction_method = EXCLUDED.extraction_method
                    """
                ),
                {
                    "document_id": str(document_id),
                    "version_id": str(version_id),
                    "page_id": page_id,
                    "user_id": str(user_id),
                    "raw_text": page.raw_text,
                    "extraction_method": page.extraction_method,
                },
            )

        unreadable_list = [
            {
                "page_number": p.page_number,
                "reason": p.unreadable_reason or "Unreadable",
                "ocr_confidence": p.ocr_confidence,
            }
            for p in outcome.pages
            if p.is_unreadable
        ]
        ext_quality = (
            "high"
            if len(unreadable_list) == 0
            else "partial"
            if outcome.processed_pages > 0
            else "low"
        )
        ver_status = "verified" if len(unreadable_list) == 0 else "partial_coverage"

        await privileged_session.execute(
            text(
                """
                INSERT INTO public.extraction_quality_records (
                    document_id, version_id, user_id,
                    expected_pages, processed_pages,
                    unreadable_pages_json, extraction_quality, verification_status
                )
                VALUES (
                    :document_id, :version_id, :user_id,
                    :expected_pages, :processed_pages,
                    CAST(:unreadable_json AS jsonb), :extraction_quality, :verification_status
                )
                ON CONFLICT (version_id) DO UPDATE SET
                    expected_pages = EXCLUDED.expected_pages,
                    processed_pages = EXCLUDED.processed_pages,
                    unreadable_pages_json = EXCLUDED.unreadable_pages_json,
                    extraction_quality = EXCLUDED.extraction_quality,
                    verification_status = EXCLUDED.verification_status
                """
            ),
            {
                "document_id": str(document_id),
                "version_id": str(version_id),
                "user_id": str(user_id),
                "expected_pages": outcome.page_count,
                "processed_pages": outcome.processed_pages,
                "unreadable_json": json.dumps(unreadable_list),
                "extraction_quality": ext_quality,
                "verification_status": ver_status,
            },
        )

        warning_summary = (
            outcome.message
            if outcome.status in ("completed_with_warnings", "ocr_processing")
            else None
        )
        await privileged_session.execute(
            text(
                """
                UPDATE public.documents
                SET status = :status,
                    page_count = :page_count,
                    processed_pages = :processed_pages,
                    warning_summary = :warning_summary,
                    error_summary = NULL
                WHERE id = :document_id
                """
            ),
            {
                "document_id": str(document_id),
                "status": outcome.status,
                "page_count": outcome.page_count,
                "processed_pages": outcome.processed_pages,
                "warning_summary": warning_summary,
            },
        )

        final_stage = "ocr_processing" if outcome.status == "ocr_processing" else "completed"
        progress = 45 if outcome.status == "ocr_processing" else 100
        stages_list = _build_stages(
            outcome.status,
            outcome.message,
            page_count=outcome.page_count,
            processed_pages=outcome.processed_pages,
        )
        completed_at = datetime.now(timezone.utc)

        await privileged_session.execute(
            text(
                """
                UPDATE public.processing_jobs
                SET current_stage = :current_stage,
                    overall_status = :overall_status,
                    progress_percent = :progress,
                    status_description = :msg,
                    stages_json = CAST(:stages AS jsonb),
                    error_message = NULL,
                    completed_at = :completed_at
                WHERE id = :job_id
                """
            ),
            {
                "job_id": str(job_id),
                "current_stage": final_stage,
                "overall_status": outcome.status,
                "progress": progress,
                "msg": outcome.message,
                "stages": json.dumps(stages_list),
                "completed_at": completed_at,
            },
        )
    except Exception as exc:
        safe_msg = f"Failed to persist extracted content: {type(exc).__name__}"
        await _record_job_failure(privileged_session, job_id, document_id, safe_msg)
        await privileged_session.commit()
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=safe_msg)

    return ProcessingStatusResponse(
        job_id=job_id,
        document_id=document_id,
        version_id=version_id,
        overall_status=outcome.status,
        current_stage=final_stage,
        progress_percent=progress,
        status_description=outcome.message,
        processed_pages=outcome.processed_pages,
        total_pages=outcome.page_count,
        retry_count=next_retry,
        error_message=None,
        stages=[ProcessingStageItem(**s) for s in stages_list],
        started_at=now,
        completed_at=completed_at,
        updated_at=completed_at,
    )


async def get_processing_status(
    rls_session: AsyncSession, document_id: UUID
) -> ProcessingStatusResponse:
    doc_info = await _get_owned_doc_and_version(rls_session, document_id)

    job_sql = text(
        """
        SELECT
            id, document_id, version_id, current_stage, overall_status,
            progress_percent, status_description, stages_json, error_message,
            retry_count, started_at, completed_at, updated_at
        FROM public.processing_jobs
        WHERE document_id = :document_id
        ORDER BY created_at DESC
        LIMIT 1
        """
    )
    job = (await rls_session.execute(job_sql, {"document_id": str(document_id)})).mappings().first()

    if job is None:
        stages = _build_stages(str(doc_info["doc_status"]), "Uploaded and awaiting processing.")
        return ProcessingStatusResponse(
            job_id=None,
            document_id=document_id,
            version_id=doc_info["version_id"],
            overall_status=str(doc_info["doc_status"]),
            current_stage="uploaded",
            progress_percent=0,
            status_description="Document uploaded; processing has not started yet.",
            processed_pages=int(doc_info["processed_pages"] or 0),
            total_pages=int(doc_info["page_count"] or 0),
            retry_count=0,
            stages=[ProcessingStageItem(**s) for s in stages],
            updated_at=datetime.now(timezone.utc),
        )

    raw_stages = job["stages_json"] or []
    if isinstance(raw_stages, str):
        raw_stages = json.loads(raw_stages)

    return ProcessingStatusResponse(
        job_id=job["id"],
        document_id=job["document_id"],
        version_id=job["version_id"],
        overall_status=job["overall_status"],
        current_stage=job["current_stage"],
        progress_percent=int(job["progress_percent"] or 0),
        status_description=job["status_description"] or "",
        processed_pages=int(doc_info["processed_pages"] or 0),
        total_pages=int(doc_info["page_count"] or 0),
        retry_count=int(job["retry_count"] or 0),
        error_message=job["error_message"],
        stages=[ProcessingStageItem(**s) for s in raw_stages],
        started_at=job["started_at"],
        completed_at=job["completed_at"],
        updated_at=job["updated_at"],
    )


async def get_document_content(
    rls_session: AsyncSession, document_id: UUID
) -> DocumentContentResponse:
    doc_info = await _get_owned_doc_and_version(rls_session, document_id)

    pages_sql = text(
        """
        SELECT
            p.page_number,
            p.section_label,
            p.heading,
            p.ocr_confidence,
            p.is_unreadable,
            p.unreadable_reason,
            ec.extraction_method,
            COALESCE(ec.raw_text, '') AS raw_text
        FROM public.document_pages p
        LEFT JOIN public.extracted_content ec ON ec.page_id = p.id
        WHERE p.document_id = :document_id AND p.version_id = :version_id
        ORDER BY p.page_number ASC
        """
    )
    rows = (
        await rls_session.execute(
            pages_sql,
            {
                "document_id": str(document_id),
                "version_id": str(doc_info["version_id"]),
            },
        )
    ).mappings().all()

    return DocumentContentResponse(
        document_id=document_id,
        version_id=doc_info["version_id"],
        title=str(doc_info["title"]),
        status=str(doc_info["doc_status"]),
        page_count=int(doc_info["page_count"] or 0),
        processed_pages=int(doc_info["processed_pages"] or 0),
        pages=[ExtractedPageContent(**dict(r)) for r in rows],
    )
