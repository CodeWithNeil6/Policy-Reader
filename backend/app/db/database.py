from typing import AsyncGenerator, Optional
from sqlalchemy import text
from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)
from app.core.config import get_settings

_engine: Optional[AsyncEngine] = None
_session_factory: Optional[async_sessionmaker[AsyncSession]] = None


def get_engine() -> Optional[AsyncEngine]:
    """Lazily initialize async SQLAlchemy engine when DATABASE_URL is configured."""
    global _engine, _session_factory
    if _engine is not None:
        return _engine

    settings = get_settings()
    db_url = settings.async_database_url
    if not db_url:
        return None

    connect_args = {}
    if "supabase.com" in db_url or "supabase.co" in db_url:
        connect_args = {"ssl": "require", "statement_cache_size": 0}

    _engine = create_async_engine(
        db_url,
        pool_pre_ping=True,
        pool_size=5,
        max_overflow=5,
        connect_args=connect_args,
    )
    _session_factory = async_sessionmaker(
        bind=_engine,
        class_=AsyncSession,
        expire_on_commit=False,
    )
    return _engine


async def get_db_session() -> AsyncGenerator[AsyncSession, None]:
    """FastAPI dependency yielding an async database session."""
    get_engine()
    if _session_factory is None:
        raise RuntimeError("DATABASE_URL is not configured in backend/.env.")
    async with _session_factory() as session:
        yield session


async def check_postgres_health() -> dict:
    """Run a lightweight SELECT 1 against PostgreSQL if DATABASE_URL is configured."""
    engine = get_engine()
    if engine is None:
        return {"configured": False, "connected": False}

    try:
        async with engine.connect() as conn:
            await conn.execute(text("SELECT 1"))
        return {"configured": True, "connected": True}
    except Exception:
        return {"configured": True, "connected": False}
