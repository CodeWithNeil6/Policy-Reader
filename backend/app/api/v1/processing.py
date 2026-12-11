from uuid import UUID

from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import AuthenticatedUser, get_current_user
from app.db.database import get_privileged_db_session, get_rls_db_session
from app.schemas.processing import DocumentContentResponse, ProcessingStatusResponse
from app.services import processing_service

router = APIRouter(prefix="/documents", tags=["Document Processing & Extraction"])


@router.post(
    "/{document_id}/process",
    response_model=ProcessingStatusResponse,
    summary="Start text extraction and processing job for a document",
)
async def process_document(
    document_id: UUID,
    force: bool = Query(default=False),
    current_user: AuthenticatedUser = Depends(get_current_user),
    rls_session: AsyncSession = Depends(get_rls_db_session),
    privileged_session: AsyncSession = Depends(get_privileged_db_session),
) -> ProcessingStatusResponse:
    return await processing_service.start_document_processing(
        rls_session=rls_session,
        privileged_session=privileged_session,
        document_id=document_id,
        user_id=current_user.user_id,
        force=force,
    )


@router.get(
    "/{document_id}/processing-status",
    response_model=ProcessingStatusResponse,
    summary="Get current processing job status for a document",
)
async def read_processing_status(
    document_id: UUID,
    _current_user: AuthenticatedUser = Depends(get_current_user),
    rls_session: AsyncSession = Depends(get_rls_db_session),
) -> ProcessingStatusResponse:
    return await processing_service.get_processing_status(rls_session, document_id)


@router.get(
    "/{document_id}/content",
    response_model=DocumentContentResponse,
    summary="Get extracted page-level text content for a document",
)
async def read_document_content(
    document_id: UUID,
    _current_user: AuthenticatedUser = Depends(get_current_user),
    rls_session: AsyncSession = Depends(get_rls_db_session),
) -> DocumentContentResponse:
    return await processing_service.get_document_content(rls_session, document_id)
