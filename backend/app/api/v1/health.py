from fastapi import APIRouter
from app.core.config import get_settings
from app.core.supabase_client import check_supabase_auth_health
from app.db.database import check_postgres_health
from app.schemas.common import HealthStatus

router = APIRouter(tags=["Health"])


@router.get("/health", response_model=HealthStatus, summary="Check backend, Supabase, and PostgreSQL health")
async def get_health() -> HealthStatus:
    settings = get_settings()
    supabase_auth = await check_supabase_auth_health()
    postgres = await check_postgres_health()

    return HealthStatus(
        status="ok",
        service=settings.app_name,
        environment=settings.app_env,
        supabase_auth=supabase_auth,
        postgres=postgres,
        storage_bucket=settings.storage_bucket_documents,
    )
