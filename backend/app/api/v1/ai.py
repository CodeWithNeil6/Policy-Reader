from typing import List
from uuid import UUID

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.rate_limit import require_ai_rate_limit
from app.core.security import AuthenticatedUser, get_current_user
from app.db.database import get_privileged_db_session, get_rls_db_session
from app.schemas.ai import (
    AnalysisFindingItem,
    AnalysisReportResponse,
    ChatMessageRequest,
    ChatMessageResponse,
    ConversationCreateRequest,
    ConversationMessagesResponse,
    ConversationResponse,
    DocumentClassificationResponse,
    DocumentCompareRequest,
    DocumentCompareResponse,
    DocumentStructureResponse,
)
from app.services import analysis_service, chat_service, comparison_service

router = APIRouter(tags=["AI Analysis, Chat & Comparison"])


@router.get(
    "/documents/{document_id}/classification",
    response_model=DocumentClassificationResponse,
    summary="Classify document type, purpose, parties, dates, and monetary terms",
)
async def classify_document(
    document_id: UUID,
    _current_user: AuthenticatedUser = Depends(get_current_user),
    rls_session: AsyncSession = Depends(get_rls_db_session),
) -> DocumentClassificationResponse:
    return await analysis_service.classify_document(rls_session, document_id)


@router.get(
    "/documents/{document_id}/structure",
    response_model=DocumentStructureResponse,
    summary="Detect and retrieve document sections, clauses, and chunk count",
)
async def get_document_structure(
    document_id: UUID,
    force: bool = Query(default=False),
    current_user: AuthenticatedUser = Depends(get_current_user),
    rls_session: AsyncSession = Depends(get_rls_db_session),
    privileged_session: AsyncSession = Depends(get_privileged_db_session),
) -> DocumentStructureResponse:
    return await analysis_service.ensure_structure_and_embeddings(
        rls_session=rls_session,
        privileged_session=privileged_session,
        document_id=document_id,
        user_id=current_user.user_id,
        force=force,
    )


@router.post(
    "/documents/{document_id}/analyze",
    response_model=AnalysisReportResponse,
    summary="Run document-specific AI analysis using Gemini",
)
async def analyze_document(
    document_id: UUID,
    force: bool = Query(default=False),
    current_user: AuthenticatedUser = Depends(get_current_user),
    _rate_limit: None = Depends(require_ai_rate_limit),
    rls_session: AsyncSession = Depends(get_rls_db_session),
    privileged_session: AsyncSession = Depends(get_privileged_db_session),
) -> AnalysisReportResponse:
    return await analysis_service.analyze_document(
        rls_session=rls_session,
        privileged_session=privileged_session,
        document_id=document_id,
        user_id=current_user.user_id,
        force=force,
    )


@router.get(
    "/documents/{document_id}/analysis",
    response_model=AnalysisReportResponse,
    summary="Get stored AI analysis report for a document",
)
async def get_document_analysis(
    document_id: UUID,
    _current_user: AuthenticatedUser = Depends(get_current_user),
    rls_session: AsyncSession = Depends(get_rls_db_session),
) -> AnalysisReportResponse:
    res = await analysis_service.get_document_analysis(rls_session, document_id)
    assert res is not None
    return res


@router.get(
    "/documents/{document_id}/findings",
    response_model=List[AnalysisFindingItem],
    summary="Get verified findings and risk items for a document",
)
async def get_document_findings(
    document_id: UUID,
    _current_user: AuthenticatedUser = Depends(get_current_user),
    rls_session: AsyncSession = Depends(get_rls_db_session),
) -> List[AnalysisFindingItem]:
    return await analysis_service.get_document_findings(rls_session, document_id)


@router.post(
    "/documents/{document_id}/conversations",
    response_model=ConversationResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create an isolated conversation for a document",
)
async def create_conversation(
    document_id: UUID,
    payload: ConversationCreateRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
    rls_session: AsyncSession = Depends(get_rls_db_session),
) -> ConversationResponse:
    return await chat_service.create_conversation(
        rls_session, document_id, current_user.user_id, payload.title or "Document Chat"
    )


@router.get(
    "/documents/{document_id}/conversations",
    response_model=List[ConversationResponse],
    summary="List conversations for a document",
)
async def list_conversations(
    document_id: UUID,
    _current_user: AuthenticatedUser = Depends(get_current_user),
    rls_session: AsyncSession = Depends(get_rls_db_session),
) -> List[ConversationResponse]:
    return await chat_service.list_conversations(rls_session, document_id)


@router.post(
    "/conversations/{conversation_id}/messages",
    response_model=ChatMessageResponse,
    summary="Send a question in a document-isolated AI conversation",
)
async def send_chat_message(
    conversation_id: UUID,
    payload: ChatMessageRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
    _rate_limit: None = Depends(require_ai_rate_limit),
    rls_session: AsyncSession = Depends(get_rls_db_session),
) -> ChatMessageResponse:
    return await chat_service.send_chat_message(
        rls_session, conversation_id, current_user.user_id, payload.question
    )


@router.get(
    "/conversations/{conversation_id}/messages",
    response_model=ConversationMessagesResponse,
    summary="Get message history for a document conversation",
)
async def get_conversation_messages(
    conversation_id: UUID,
    _current_user: AuthenticatedUser = Depends(get_current_user),
    rls_session: AsyncSession = Depends(get_rls_db_session),
) -> ConversationMessagesResponse:
    return await chat_service.get_conversation_messages(rls_session, conversation_id)


@router.post(
    "/documents/compare",
    response_model=DocumentCompareResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Compare two owned documents using section detection and Gemini",
)
async def compare_documents(
    payload: DocumentCompareRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
    _rate_limit: None = Depends(require_ai_rate_limit),
    rls_session: AsyncSession = Depends(get_rls_db_session),
) -> DocumentCompareResponse:
    return await comparison_service.compare_documents(
        rls_session, current_user.user_id, payload.base_document_id, payload.target_document_id
    )


@router.get(
    "/comparisons/{comparison_id}",
    response_model=DocumentCompareResponse,
    summary="Get a stored document comparison report",
)
async def get_comparison(
    comparison_id: UUID,
    _current_user: AuthenticatedUser = Depends(get_current_user),
    rls_session: AsyncSession = Depends(get_rls_db_session),
) -> DocumentCompareResponse:
    return await comparison_service.get_comparison(rls_session, comparison_id)
