from functools import lru_cache
from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from backend/.env."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "Policy Reader API"
    app_env: str = "development"
    debug: bool = True
    api_v1_prefix: str = "/api/v1"
    cors_origins: str = "http://localhost:3000"

    supabase_url: str = ""
    supabase_publishable_key: str = ""
    supabase_secret_key: str = ""
    supabase_jwt_secret: str = ""
    database_url: str = ""

    storage_bucket_documents: str = "documents"
    max_upload_size_mb: int = 25

    # OCR Configuration (Tesseract)
    tesseract_cmd: str = ""
    ocr_default_language: str = "eng"
    ocr_low_confidence_threshold: float = 60.0
    ocr_timeout_seconds: int = 30

    # Gemini AI & Local Embeddings
    gemini_api_key: str = ""
    gemini_model: str = "gemini-3.5-flash-lite"
    gemini_fallback_model: str = "gemini-3.1-flash-lite"
    gemini_timeout_seconds: int = 75
    embedding_model: str = "local-hash-ngram-768"
    embedding_dimension: int = 768

    # Rate Limiting (per authenticated user, sliding 60s window)
    rate_limit_enabled: bool = True
    ai_rate_limit_per_minute: int = 20

    @property
    def cors_origin_list(self) -> List[str]:
        origins = [o.strip() for o in self.cors_origins.split(",") if o.strip()]
        if self.app_env.strip().lower() == "production":
            origins = [o for o in origins if o != "*"]
        return origins

    @property
    def async_database_url(self) -> str:
        """Convert postgresql:// URI to postgresql+asyncpg:// for SQLAlchemy async."""
        url = self.database_url.strip()
        if not url:
            return ""
        if url.startswith("postgresql+asyncpg://"):
            return url
        if url.startswith("postgresql://"):
            return url.replace("postgresql://", "postgresql+asyncpg://", 1)
        if url.startswith("postgres://"):
            return url.replace("postgres://", "postgresql+asyncpg://", 1)
        return url


@lru_cache
def get_settings() -> Settings:
    return Settings()
