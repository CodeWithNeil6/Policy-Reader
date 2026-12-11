from datetime import datetime
from typing import List, Literal, Optional
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator

DocumentCategory = Literal[
    "Rental Agreement",
    "Land & Property",
    "Employment Contract",
    "Loan Agreement",
    "Insurance Policy",
    "Privacy Policy",
    "Terms & Conditions",
    "Service Agreement",
    "Other",
]


class DocumentResponse(BaseModel):
    id: UUID
    user_id: UUID
    case_id: str
    title: str
    category: str
    status: str
    page_count: int
    processed_pages: int
    file_name: Optional[str] = None
    mime_type: Optional[str] = None
    file_size_bytes: Optional[int] = None
    storage_path: Optional[str] = None
    version_number: Optional[int] = None
    warning_summary: Optional[str] = None
    error_summary: Optional[str] = None
    last_analyzed_at: Optional[datetime] = None
    last_accessed_at: Optional[datetime] = None
    created_at: datetime
    updated_at: datetime


class DocumentListResponse(BaseModel):
    items: List[DocumentResponse]
    total: int
    limit: int
    offset: int


class DocumentUpdateRequest(BaseModel):
    """Permitted metadata fields only. Ownership/status cannot be altered here."""

    model_config = ConfigDict(extra="forbid")

    title: Optional[str] = Field(default=None, min_length=1, max_length=255)
    category: Optional[DocumentCategory] = None

    @field_validator("title")
    @classmethod
    def validate_title(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Document title cannot be empty.")
        return cleaned


class DocumentDownloadResponse(BaseModel):
    document_id: UUID
    file_name: str
    mime_type: str
    signed_url: str
    expires_in_seconds: int


class DocumentDeleteResponse(BaseModel):
    status: str
    document_id: UUID
    deleted_storage_objects: int
