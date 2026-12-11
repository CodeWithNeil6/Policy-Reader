import json
from typing import AsyncGenerator, Optional

from fastapi import Depends, HTTPException, status
from sqlalchemy import text
from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)

from app.core.config import get_settings
from app.core.security import AuthenticatedUser, get_current_user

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
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database connection is not configured.",
        )
    async with _session_factory() as session:
        yield session


async def apply_rls_context(session: AsyncSession, user: AuthenticatedUser) -> None:
    """
    Set transaction-local PostgreSQL role and Supabase JWT claims so all
    Row Level Security (RLS) policies (auth.uid() = user_id) are enforced natively.
    """
    claims_payload = json.dumps(
        {
            "sub": str(user.user_id),
            "role": "authenticated",
            "email": user.email or "",
        }
    )
    await session.execute(text("SELECT set_config('role', 'authenticated', true)"))
    await session.execute(
        text("SELECT set_config('request.jwt.claim.sub', :sub, true)"),
        {"sub": str(user.user_id)},
    )
    await session.execute(
        text("SELECT set_config('request.jwt.claims', :claims, true)"),
        {"claims": claims_payload},
    )


async def get_rls_db_session(
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> AsyncGenerator[AsyncSession, None]:
    """
    FastAPI dependency yielding an async transaction-scoped DB session
    with Supabase RLS active for the authenticated user.
    """
    get_engine()
    if _session_factory is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database connection is not configured.",
        )
    async with _session_factory() as session:
        async with session.begin():
            await apply_rls_context(session, current_user)
            yield session


async def get_privileged_db_session() -> AsyncGenerator[AsyncSession, None]:
    """
    Server-only privileged DB session used strictly for system operations
    (such as account deletion on SELECT-only public.users) after JWT verification.
    Never use this for ordinary user CRUD.
    """
    get_engine()
    if _session_factory is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database connection is not configured.",
        )
    async with _session_factory() as session:
        async with session.begin():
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


async def dispose_engine() -> None:
    """Cleanly dispose the SQLAlchemy async engine on application shutdown."""
    global _engine, _session_factory
    if _engine is not None:
        await _engine.dispose()
        _engine = None
        _session_factory = None
