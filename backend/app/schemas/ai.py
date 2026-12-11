from datetime import datetime
from typing import Any, Dict, List, Literal, Optional
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class DocumentClassificationResponse(BaseModel):
    document_id: UUID
    category: str
    confidence: str
    purpose: str
    parties: List[Dict[str, str]]
    key_dates: List[str]
    monetary_values: List[str]
    language: str


class DocumentSectionItem(BaseModel):
    id: UUID
    order_index: int
    page_number: int
    section_number: Optional[str] = None
    clause_number: Optional[str] = None
    heading: Optional[str] = None
    body_text: str


class DocumentStructureResponse(BaseModel):
    document_id: UUID
    sections: List[DocumentSectionItem]
    chunk_count: int


class AnalysisFindingItem(BaseModel):
    id: UUID
    title: str
    priority: Literal["high", "medium", "low", "informational"]
    is_important_point: bool
    original_clause: str
    simplified_explanation: str
    why_it_matters: str
    possible_consequences: str
    suggested_clarification: str
    page_number: Optional[int] = None
    clause_reference: Optional[str] = None
    verification_status: str
    fact_vs_interpretation: str


class ExtractedFieldResponse(BaseModel):
    id: UUID
    field_name: str
    extracted_value: Optional[str] = None
    original_text: Optional[str] = None
    page_number: Optional[int] = None
    clause_reference: Optional[str] = None
    verification_status: str
    is_custom: bool = False


class AnalysisReportResponse(BaseModel):
    report_id: UUID
    document_id: UUID
    document_type: str
    executive_summary: str
    main_purpose: str
    parties_involved: List[Dict[str, Any]]
    document_date: Optional[str] = None
    effective_date: Optional[str] = None
    expiry_date: Optional[str] = None
    key_metrics: List[Dict[str, Any]]
    uncertainties: List[str]
    is_partial: bool
    prompt_version: str = "pr-v1.0"
    analysis_approach: Optional[str] = None
    findings: List[AnalysisFindingItem]
    extracted_fields: List[ExtractedFieldResponse]
    disclaimer: str = (
        "These categories represent AI-generated review priorities, not definitive legal judgments."
    )
    created_at: datetime


class ConversationCreateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    title: Optional[str] = Field(default="Document Chat", max_length=120)


class ConversationResponse(BaseModel):
    id: UUID
    document_id: UUID
    title: str
    created_at: datetime


class ChatMessageRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    question: str = Field(min_length=1, max_length=2000)


class ChatCitation(BaseModel):
    page_number: int
    clause_reference: Optional[str] = None
    excerpt: str


class ChatMessageResponse(BaseModel):
    id: UUID
    conversation_id: UUID
    document_id: UUID
    role: Literal["user", "assistant"]
    content: str
    verification_label: Optional[str] = None
    citations: List[ChatCitation] = []
    follow_up_questions: List[str] = []
    created_at: datetime


class ConversationMessagesResponse(BaseModel):
    conversation_id: UUID
    document_id: UUID
    messages: List[ChatMessageResponse]


class DocumentCompareRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    base_document_id: UUID
    target_document_id: UUID


class DocumentCompareResponse(BaseModel):
    id: UUID
    base_document_id: UUID
    target_document_id: UUID
    base_category: str
    target_category: str
    type_mismatch_warning: Optional[str] = None
    summary: str
    matching_clauses: List[Dict[str, Any]]
    differences: List[Dict[str, Any]]
    missing_in_target: List[Dict[str, Any]]
    missing_in_base: List[Dict[str, Any]]
    created_at: datetime
