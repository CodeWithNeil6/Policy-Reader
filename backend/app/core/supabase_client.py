from functools import lru_cache
from typing import Optional
import httpx
from supabase import Client, create_client
from app.core.config import get_settings


@lru_cache
def get_supabase_public_client() -> Optional[Client]:
    """Supabase client initialized with Publishable/Anon key."""
    settings = get_settings()
    if not settings.supabase_url or not settings.supabase_publishable_key:
        return None
    return create_client(settings.supabase_url, settings.supabase_publishable_key)


@lru_cache
def get_supabase_admin_client() -> Optional[Client]:
    """Supabase client initialized with Secret (service_role) key for server-only operations."""
    settings = get_settings()
    if not settings.supabase_url or not settings.supabase_secret_key:
        return None
    return create_client(settings.supabase_url, settings.supabase_secret_key)


async def check_supabase_auth_health() -> dict:
    """Verify live HTTP reachability of Supabase Auth endpoint."""
    settings = get_settings()
    if not settings.supabase_url or not settings.supabase_publishable_key:
        return {"configured": False, "reachable": False}

    url = f"{settings.supabase_url.rstrip('/')}/auth/v1/settings"
    headers = {
        "apikey": settings.supabase_publishable_key,
        "Authorization": f"Bearer {settings.supabase_publishable_key}",
    }
    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            res = await client.get(url, headers=headers)
        return {"configured": True, "reachable": res.status_code == 200, "status_code": res.status_code}
    except Exception:
        return {"configured": True, "reachable": False}
