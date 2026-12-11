from datetime import datetime
from typing import Literal, Optional
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator


class UserProfileResponse(BaseModel):
    id: UUID
    user_id: UUID
    email: str
    email_verified: bool
    account_status: str
    full_name: str
    avatar_url: Optional[str] = None
    created_at: datetime
    updated_at: datetime


class UserProfileUpdate(BaseModel):
    """Permitted profile fields only. Extra/protected fields are rejected."""

    model_config = ConfigDict(extra="forbid")

    full_name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    avatar_url: Optional[str] = Field(default=None, max_length=500)

    @field_validator("full_name")
    @classmethod
    def validate_full_name(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        cleaned = v.strip()
        if len(cleaned) < 2:
            raise ValueError("Full name must be at least 2 characters.")
        return cleaned

    @field_validator("avatar_url")
    @classmethod
    def validate_avatar_url(cls, v: Optional[str]) -> Optional[str]:
        if v is None or v == "":
            return None
        cleaned = v.strip()
        if not (cleaned.startswith("https://") or cleaned.startswith("http://")):
            raise ValueError("Avatar URL must start with http:// or https://.")
        return cleaned


class UserSettingsResponse(BaseModel):
    id: UUID
    user_id: UUID
    preferred_language: Literal["en", "hi", "gu"]
    retention_days: int
    theme_preference: Literal["light", "dark"]
    ai_consent_accepted: bool
    created_at: datetime
    updated_at: datetime


class UserSettingsUpdate(BaseModel):
    """Permitted user settings fields only. Extra/protected fields are rejected."""

    model_config = ConfigDict(extra="forbid")

    preferred_language: Optional[Literal["en", "hi", "gu"]] = None
    retention_days: Optional[int] = Field(default=None, ge=0, le=3650)
    theme_preference: Optional[Literal["light", "dark"]] = None
    ai_consent_accepted: Optional[bool] = None


class AccountDeleteRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    confirmation: Literal["DELETE_MY_ACCOUNT"]


class AccountDeleteResponse(BaseModel):
    status: str
    message: str
