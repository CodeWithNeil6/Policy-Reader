from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, File, Form, Query, UploadFile, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import AuthenticatedUser, get_current_user
from app.db.database import get_rls_db_session
from app.schemas.document import (
    DocumentCategory,
    DocumentDeleteResponse,
    DocumentDownloadResponse,
    DocumentListResponse,
    DocumentResponse,
    DocumentUpdateRequest,
)
from app.services import document_service

router = APIRouter(prefix="/documents", tags=["Documents"])


@router.post(
    "/upload",
    response_model=DocumentResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Upload a document file or pasted text to private Storage",
)
async def upload_document(
    file: Optional[UploadFile] = File(default=None),
    text: Optional[str] = Form(default=None),
    title: Optional[str] = Form(default=None),
    category: DocumentCategory = Form(default="Other"),
    allow_duplicate: bool = Form(default=False),
    current_user: AuthenticatedUser = Depends(get_current_user),
    session: AsyncSession = Depends(get_rls_db_session),
) -> DocumentResponse:
    return await document_service.upload_document(
        session=session,
        user_id=current_user.user_id,
        file=file,
        pasted_text=text,
        title=title,
        category=category,
        allow_duplicate=allow_duplicate,
    )


@router.get(
    "",
    response_model=DocumentListResponse,
    summary="List authenticated user's documents with pagination",
)
async def list_documents(
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    category: Optional[DocumentCategory] = Query(default=None),
    status_filter: Optional[str] = Query(default=None, alias="status"),
    search: Optional[str] = Query(default=None, max_length=120),
    _current_user: AuthenticatedUser = Depends(get_current_user),
    session: AsyncSession = Depends(get_rls_db_session),
) -> DocumentListResponse:
    return await document_service.list_documents(
        session=session,
        limit=limit,
        offset=offset,
        category=category,
        status_filter=status_filter,
        search=search,
    )


@router.get(
    "/{document_id}",
    response_model=DocumentResponse,
    summary="Get document metadata by ID",
)
async def get_document(
    document_id: UUID,
    _current_user: AuthenticatedUser = Depends(get_current_user),
    session: AsyncSession = Depends(get_rls_db_session),
) -> DocumentResponse:
    return await document_service.get_document_by_id(session, document_id)


@router.get(
    "/{document_id}/download",
    response_model=DocumentDownloadResponse,
    summary="Generate a short-lived signed download URL for a private document",
)
async def download_document(
    document_id: UUID,
    _current_user: AuthenticatedUser = Depends(get_current_user),
    session: AsyncSession = Depends(get_rls_db_session),
) -> DocumentDownloadResponse:
    return await document_service.get_document_download_url(session, document_id)


@router.patch(
    "/{document_id}",
    response_model=DocumentResponse,
    summary="Rename or update document metadata",
)
async def update_document(
    document_id: UUID,
    payload: DocumentUpdateRequest,
    _current_user: AuthenticatedUser = Depends(get_current_user),
    session: AsyncSession = Depends(get_rls_db_session),
) -> DocumentResponse:
    return await document_service.update_document(session, document_id, payload)


@router.delete(
    "/{document_id}",
    response_model=DocumentDeleteResponse,
    summary="Delete document and its private Storage object",
)
async def delete_document(
    document_id: UUID,
    _current_user: AuthenticatedUser = Depends(get_current_user),
    session: AsyncSession = Depends(get_rls_db_session),
) -> DocumentDeleteResponse:
    return await document_service.delete_document(session, document_id)
