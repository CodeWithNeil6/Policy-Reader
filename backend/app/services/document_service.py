from typing import Optional
from uuid import UUID, uuid4

from fastapi import HTTPException, UploadFile, status
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.schemas.document import (
    DocumentCategory,
    DocumentDeleteResponse,
    DocumentDownloadResponse,
    DocumentListResponse,
    DocumentResponse,
    DocumentUpdateRequest,
)
from app.services.file_validation import validate_upload_bytes
from app.services.storage_service import (
    create_signed_download_url,
    delete_from_private_storage,
    upload_to_private_storage,
)


async def upload_document(
    session: AsyncSession,
    user_id: UUID,
    file: Optional[UploadFile],
    pasted_text: Optional[str],
    title: Optional[str],
    category: DocumentCategory,
    allow_duplicate: bool = False,
) -> DocumentResponse:
    if file is not None:
        raw_bytes = await file.read()
        source_filename = file.filename or title or "document"
    elif pasted_text is not None:
        raw_bytes = pasted_text.encode("utf-8")
        base_name = (title or "Pasted_Document").strip()
        source_filename = base_name if base_name.lower().endswith(".txt") else f"{base_name}.txt"
    else:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Either a file or pasted text must be provided.",
        )

    validated = validate_upload_bytes(source_filename, raw_bytes)

    if not allow_duplicate:
        dup_sql = text(
            """
            SELECT document_id
            FROM public.document_versions
            WHERE user_id = :user_id AND file_sha256 = :sha256
            LIMIT 1
            """
        )
        dup = (
            await session.execute(
                dup_sql, {"user_id": str(user_id), "sha256": validated.sha256}
            )
        ).first()
        if dup is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Duplicate document already exists in your workspace.",
            )

    document_id = uuid4()
    version_id = uuid4()
    case_id = f"PR-{uuid4().hex[:6].upper()}"
    doc_title = (title.strip() if title and title.strip() else validated.safe_filename)
    storage_path = f"{user_id}/{document_id}/{version_id}/{validated.safe_filename}"

    # 1. Upload binary to private Supabase Storage first
    upload_to_private_storage(storage_path, validated.content, validated.mime_type)

    # 2. Persist document + version metadata in PostgreSQL; rollback Storage on DB failure
    try:
        insert_doc_sql = text(
            """
            INSERT INTO public.documents (id, user_id, case_id, title, category, status)
            VALUES (:id, :user_id, :case_id, :title, :category, 'uploaded')
            RETURNING
                id, user_id, case_id, title, category, status,
                page_count, processed_pages, warning_summary, error_summary,
                last_analyzed_at, last_accessed_at, created_at, updated_at
            """
        )
        doc_row = (
            await session.execute(
                insert_doc_sql,
                {
                    "id": str(document_id),
                    "user_id": str(user_id),
                    "case_id": case_id,
                    "title": doc_title,
                    "category": category,
                },
            )
        ).mappings().one()

        insert_ver_sql = text(
            """
            INSERT INTO public.document_versions (
                id, document_id, user_id, version_number,
                file_name, mime_type, file_size_bytes,
                storage_bucket, storage_path, file_sha256, is_current
            )
            VALUES (
                :id, :document_id, :user_id, 1,
                :file_name, :mime_type, :file_size_bytes,
                'documents', :storage_path, :file_sha256, TRUE
            )
            """
        )
        await session.execute(
            insert_ver_sql,
            {
                "id": str(version_id),
                "document_id": str(document_id),
                "user_id": str(user_id),
                "file_name": validated.safe_filename,
                "mime_type": validated.mime_type,
                "file_size_bytes": validated.size_bytes,
                "storage_path": storage_path,
                "file_sha256": validated.sha256,
            },
        )
    except HTTPException:
        delete_from_private_storage([storage_path], ignore_missing=True)
        raise
    except Exception as exc:
        delete_from_private_storage([storage_path], ignore_missing=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to save document metadata: {type(exc).__name__}",
        )

    return DocumentResponse(
        **dict(doc_row),
        file_name=validated.safe_filename,
        mime_type=validated.mime_type,
        file_size_bytes=validated.size_bytes,
        storage_path=storage_path,
        version_number=1,
    )


async def list_documents(
    session: AsyncSession,
    limit: int = 20,
    offset: int = 0,
    category: Optional[str] = None,
    status_filter: Optional[str] = None,
    search: Optional[str] = None,
) -> DocumentListResponse:
    where_clauses = ["1=1"]
    params: dict = {"limit": limit, "offset": offset}

    if category:
        where_clauses.append("d.category = :category")
        params["category"] = category
    if status_filter:
        where_clauses.append("d.status = :status_filter")
        params["status_filter"] = status_filter
    if search and search.strip():
        where_clauses.append("(d.title ILIKE :search OR d.case_id ILIKE :search)")
        params["search"] = f"%{search.strip()}%"

    where_sql = " AND ".join(where_clauses)

    count_sql = text(f"SELECT COUNT(*) FROM public.documents d WHERE {where_sql}")
    total = int((await session.execute(count_sql, params)).scalar() or 0)

    list_sql = text(
        f"""
        SELECT
            d.id, d.user_id, d.case_id, d.title, d.category, d.status,
            d.page_count, d.processed_pages, d.warning_summary, d.error_summary,
            d.last_analyzed_at, d.last_accessed_at, d.created_at, d.updated_at,
            v.file_name, v.mime_type, v.file_size_bytes, v.storage_path, v.version_number
        FROM public.documents d
        LEFT JOIN public.document_versions v
          ON v.document_id = d.id AND v.is_current = TRUE
        WHERE {where_sql}
        ORDER BY d.created_at DESC
        LIMIT :limit OFFSET :offset
        """
    )
    rows = (await session.execute(list_sql, params)).mappings().all()
    return DocumentListResponse(
        items=[DocumentResponse(**dict(r)) for r in rows],
        total=total,
        limit=limit,
        offset=offset,
    )


async def get_document_by_id(session: AsyncSession, document_id: UUID) -> DocumentResponse:
    sql = text(
        """
        SELECT
            d.id, d.user_id, d.case_id, d.title, d.category, d.status,
            d.page_count, d.processed_pages, d.warning_summary, d.error_summary,
            d.last_analyzed_at, d.last_accessed_at, d.created_at, d.updated_at,
            v.file_name, v.mime_type, v.file_size_bytes, v.storage_path, v.version_number
        FROM public.documents d
        LEFT JOIN public.document_versions v
          ON v.document_id = d.id AND v.is_current = TRUE
        WHERE d.id = :document_id
        LIMIT 1
        """
    )
    row = (await session.execute(sql, {"document_id": str(document_id)})).mappings().first()
    if row is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Document not found.",
        )
    return DocumentResponse(**dict(row))


async def get_document_download_url(
    session: AsyncSession, document_id: UUID, expires_in_seconds: int = 60
) -> DocumentDownloadResponse:
    doc = await get_document_by_id(session, document_id)
    if not doc.storage_path or not doc.file_name or not doc.mime_type:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No downloadable file is attached to this document.",
        )
    signed_url = create_signed_download_url(doc.storage_path, expires_in_seconds=expires_in_seconds)
    return DocumentDownloadResponse(
        document_id=doc.id,
        file_name=doc.file_name,
        mime_type=doc.mime_type,
        signed_url=signed_url,
        expires_in_seconds=expires_in_seconds,
    )


async def update_document(
    session: AsyncSession, document_id: UUID, payload: DocumentUpdateRequest
) -> DocumentResponse:
    if not payload.model_fields_set:
        return await get_document_by_id(session, document_id)

    set_clauses = []
    params: dict = {"document_id": str(document_id)}
    if "title" in payload.model_fields_set:
        if payload.title is None:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="title cannot be null.",
            )
        set_clauses.append("title = :title")
        params["title"] = payload.title

    if "category" in payload.model_fields_set:
        if payload.category is None:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="category cannot be null.",
            )
        set_clauses.append("category = :category")
        params["category"] = payload.category

    update_sql = text(
        f"""
        UPDATE public.documents
        SET {", ".join(set_clauses)}
        WHERE id = :document_id
        RETURNING id
        """
    )
    updated = (await session.execute(update_sql, params)).first()
    if updated is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Document not found.",
        )
    return await get_document_by_id(session, document_id)


async def delete_document(session: AsyncSession, document_id: UUID) -> DocumentDeleteResponse:
    # 1. Verify ownership under RLS and collect all storage paths for this document
    doc = await get_document_by_id(session, document_id)
    paths_sql = text(
        """
        SELECT storage_path
        FROM public.document_versions
        WHERE document_id = :document_id
        """
    )
    storage_paths = [
        str(p)
        for p in (await session.execute(paths_sql, {"document_id": str(doc.id)})).scalars().all()
        if p
    ]

    # 2. Delete from private Supabase Storage first (if this fails, DB record stays intact for safe retry)
    delete_from_private_storage(storage_paths, ignore_missing=False)

    # 3. Delete document record (ON DELETE CASCADE removes versions and child records)
    del_sql = text("DELETE FROM public.documents WHERE id = :document_id RETURNING id")
    deleted = (await session.execute(del_sql, {"document_id": str(doc.id)})).first()
    if deleted is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Document not found.",
        )

    return DocumentDeleteResponse(
        status="deleted",
        document_id=doc.id,
        deleted_storage_objects=len(storage_paths),
    )
