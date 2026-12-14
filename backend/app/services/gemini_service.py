import asyncio
import json
import logging
import re
import time
from typing import Any, Dict

from fastapi import HTTPException, status

from app.core.config import get_settings

logger = logging.getLogger("policy_reader.gemini")

# Render web services enforce an ~100s HTTP request limit.
# Keep total Gemini execution budget safely below that threshold.
_RENDER_SAFE_BUDGET_SECONDS = 85.0
_MIN_RETRY_REMAINING_SECONDS = 15.0


def _strip_json_fences(raw: str) -> str:
    cleaned = raw.strip()
    fence = re.match(r"^```(?:json)?\s*(.*?)\s*```$", cleaned, re.DOTALL | re.IGNORECASE)
    if fence:
        return fence.group(1).strip()
    return cleaned


def _supports_low_thinking_level(model_name: str) -> bool:
    """Gemini 3.x Flash models (e.g. gemini-3.8-flash) support thinking_level='low'."""
    lower = model_name.strip().lower()
    return "gemini-3" in lower and "flash" in lower and "lite" not in lower


def _build_generation_config(types_mod: Any, model_name: str, system_instruction: str) -> Any:
    kwargs: Dict[str, Any] = {
        "system_instruction": system_instruction,
        "response_mime_type": "application/json",
        "temperature": 0.2,
    }
    if _supports_low_thinking_level(model_name):
        kwargs["thinking_config"] = types_mod.ThinkingConfig(thinking_level="low")
    return types_mod.GenerateContentConfig(**kwargs)


def _is_timeout_error(exc: Exception) -> bool:
    name = type(exc).__name__.lower()
    msg = str(exc).lower()
    return (
        isinstance(exc, TimeoutError)
        or "timeout" in name
        or "timeout" in msg
        or "deadline" in msg
        or "timed out" in msg
    )


def _is_rate_limit_error(exc: Exception) -> bool:
    code = getattr(exc, "code", None) or getattr(exc, "status_code", None)
    msg = str(exc).lower()
    return code == 429 or "429" in msg or "quota" in msg or "rate" in msg or "resource_exhausted" in msg


def generate_structured_json(system_instruction: str, user_prompt: str) -> Dict[str, Any]:
    """
    Call Google Gemini with configured model, bounded timeout, low thinking latency
    (where supported), and structured JSON output.
    Never logs GEMINI_API_KEY or document contents.
    """
    settings = get_settings()
    if not settings.gemini_api_key:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="GEMINI_API_KEY is not configured on the backend.",
        )

    from google import genai
    from google.genai import types

    configured_timeout = max(5, min(int(settings.gemini_timeout_seconds), int(_RENDER_SAFE_BUDGET_SECONDS)))
    total_budget = min(float(configured_timeout) + 10.0, _RENDER_SAFE_BUDGET_SECONDS)
    started_at = time.monotonic()

    gen_config = _build_generation_config(types, settings.gemini_model, system_instruction)

    last_exc: Exception | None = None
    for attempt in range(2):  # At most 1 retry for fast transient errors only; never retry timeouts
        elapsed = time.monotonic() - started_at
        remaining = total_budget - elapsed
        if attempt > 0 and remaining < _MIN_RETRY_REMAINING_SECONDS:
            logger.warning(
                "Skipping Gemini retry due to remaining budget (model=%s, elapsed=%.2fs)",
                settings.gemini_model,
                elapsed,
            )
            break

        per_attempt_timeout_s = max(5, int(min(configured_timeout, remaining)))
        client = genai.Client(
            api_key=settings.gemini_api_key,
            http_options=types.HttpOptions(timeout=per_attempt_timeout_s * 1000),
        )

        try:
            response = client.models.generate_content(
                model=settings.gemini_model,
                contents=user_prompt,
                config=gen_config,
            )
            raw_text = response.text or ""
            parsed = json.loads(_strip_json_fences(raw_text))
            if not isinstance(parsed, dict):
                raise ValueError("Gemini output was not a JSON object.")
            return parsed
        except HTTPException:
            raise
        except json.JSONDecodeError:
            logger.warning(
                "Gemini returned invalid JSON (model=%s, attempt=%d, elapsed=%.2fs)",
                settings.gemini_model,
                attempt + 1,
                time.monotonic() - started_at,
            )
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="AI returned malformed structured output. Please retry.",
            )
        except Exception as exc:
            last_exc = exc
            err_code = getattr(exc, "code", None) or getattr(exc, "status_code", None)
            elapsed_now = time.monotonic() - started_at
            logger.warning(
                "Gemini request error (model=%s, attempt=%d, elapsed=%.2fs, type=%s, code=%s)",
                settings.gemini_model,
                attempt + 1,
                elapsed_now,
                type(exc).__name__,
                err_code,
            )

            if _is_rate_limit_error(exc):
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail="Gemini API rate limit or quota reached. Please wait and retry.",
                )

            if _is_timeout_error(exc):
                # Never retry a timed-out request so total latency stays within Render's limit.
                raise HTTPException(
                    status_code=status.HTTP_504_GATEWAY_TIMEOUT,
                    detail="AI analysis request timed out. Please retry.",
                )

            # Do not retry deterministic 4xx client errors (400, 401, 403, 404).
            if isinstance(err_code, int) and 400 <= err_code < 500:
                break

            if attempt == 0:
                continue

    raise HTTPException(
        status_code=status.HTTP_502_BAD_GATEWAY,
        detail=f"Gemini AI request failed: {type(last_exc).__name__ if last_exc else 'UnknownError'}",
    )


async def generate_structured_json_async(
    system_instruction: str, user_prompt: str
) -> Dict[str, Any]:
    """Run Gemini generation off the FastAPI event loop via asyncio.to_thread."""
    return await asyncio.to_thread(generate_structured_json, system_instruction, user_prompt)
