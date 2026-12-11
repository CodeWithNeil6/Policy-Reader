from datetime import datetime
from typing import List, Optional
from uuid import UUID

from pydantic import BaseModel


class ProcessingStageItem(BaseModel):
    stage: str
    label: str
    status: str  # 'pending' | 'in_progress' | 'completed' | 'warning' | 'failed'
    detail: str


class ProcessingStatusResponse(BaseModel):
    job_id: Optional[UUID] = None
    document_id: UUID
    version_id: Optional[UUID] = None
    overall_status: str
    current_stage: str
    progress_percent: int
    status_description: str
    processed_pages: int
    total_pages: int
    retry_count: int = 0
    error_message: Optional[str] = None
    stages: List[ProcessingStageItem]
    started_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None
    updated_at: datetime


class ExtractedPageContent(BaseModel):
    page_number: int
    section_label: Optional[str] = None
    heading: Optional[str] = None
    ocr_confidence: Optional[float] = None
    is_unreadable: bool
    unreadable_reason: Optional[str] = None
    extraction_method: Optional[str] = None
    raw_text: str


class DocumentContentResponse(BaseModel):
    document_id: UUID
    version_id: Optional[UUID] = None
    title: str
    status: str
    page_count: int
    processed_pages: int
    pages: List[ExtractedPageContent]
