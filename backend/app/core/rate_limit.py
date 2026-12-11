from collections import defaultdict, deque
import time
from typing import Deque, Dict, Tuple

from fastapi import Depends, HTTPException, status

from app.core.config import get_settings
from app.core.security import AuthenticatedUser, get_current_user

_WINDOW_SECONDS = 60.0
_REQUEST_LOG: Dict[Tuple[str, str], Deque[float]] = defaultdict(deque)


def reset_rate_limits() -> None:
    """Clear in-memory rate limit buckets (intended for tests)."""
    _REQUEST_LOG.clear()


def check_rate_limit(key: str, scope: str, limit: int) -> None:
    """Enforce a sliding-window per-key rate limit."""
    now = time.monotonic()
    bucket = _REQUEST_LOG[(key, scope)]
    cutoff = now - _WINDOW_SECONDS
    while bucket and bucket[0] <= cutoff:
        bucket.popleft()

    if len(bucket) >= limit:
        retry_after = max(1, int(_WINDOW_SECONDS - (now - bucket[0])) + 1)
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Rate limit exceeded for AI requests. Please wait before retrying.",
            headers={"Retry-After": str(retry_after)},
        )

    bucket.append(now)


async def require_ai_rate_limit(
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> None:
    """FastAPI dependency limiting expensive Gemini AI endpoints per authenticated user."""
    settings = get_settings()
    if not settings.rate_limit_enabled or settings.ai_rate_limit_per_minute <= 0:
        return
    check_rate_limit(
        key=str(current_user.user_id),
        scope="ai",
        limit=settings.ai_rate_limit_per_minute,
    )
