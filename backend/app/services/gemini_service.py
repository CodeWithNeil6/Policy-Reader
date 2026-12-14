import asyncio
import json
import logging
import re
import time
from typing import Any, Dict, List

from fastapi import HTTPException, status

from app.core.config import get_settings

logger = logging.getLogger("policy_reader.gemini")

# Render web services enforce an ~100s HTTP request limit.
# Keep total Gemini execution budget safely below that threshold.
_RENDER_SAFE_BUDGET_SECONDS = 85.0
_MIN_RETRY_REMAINING_SECONDS = 15.0
_TRANSIENT_BACKOFF_SECONDS = 1.5


def _strip_json_fences(raw: str) -> str:
    cleaned = raw.strip()
    fence = re.match(r"^```(?:json)?\s*(.*?)\s*```$", cleaned, re.DOTALL | re.IGNORECASE)
    if fence:
        return fence.group(1).strip()
    return cleaned


def _supports_low_thinking_level(model_name: str) -> bool:
    """Gemini 3.x non-lite Flash models support thinking_level='low'."""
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


def _extract_status_code(exc: Exception) -> int | None:
    code = getattr(exc, "code", None) or getattr(exc, "status_code", None)
    return int(code) if isinstance(code, int) else None


def _build_model_sequence(primary_model: str, fallback_model: str) -> List[str]:
    primary = primary_model.strip()
    fallback = fallback_model.strip()
    if fallback and fallback != primary:
        return [primary, fallback]
    return [primary, primary]


def generate_structured_json(system_instruction: str, user_prompt: str) -> Dict[str, Any]:
    """
    Call Google Gemini with configured primary model, automatic fallback model on
    transient 500/503 server errors, bounded Render-safe timeout, and structured JSON output.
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

    configured_timeout = max(
        5, min(int(settings.gemini_timeout_seconds), int(_RENDER_SAFE_BUDGET_SECONDS))
    )
    total_budget = min(float(configured_timeout) + 10.0, _RENDER_SAFE_BUDGET_SECONDS)
    started_at = time.monotonic()

    model_sequence = _build_model_sequence(
        settings.gemini_model, settings.gemini_fallback_model
    )

    last_exc: Exception | None = None
    last_code: int | None = None

    for attempt, target_model in enumerate(model_sequence):
        if attempt > 0:
            elapsed = time.monotonic() - started_at
            remaining = total_budget - elapsed
            if remaining < (_MIN_RETRY_REMAINING_SECONDS + _TRANSIENT_BACKOFF_SECONDS):
                logger.warning(
                    "Skipping Gemini fallback due to remaining budget (model=%s, elapsed=%.2fs)",
                    target_model,
                    elapsed,
                )
                break
            time.sleep(_TRANSIENT_BACKOFF_SECONDS)

        elapsed = time.monotonic() - started_at
        remaining = total_budget - elapsed
        if remaining < 5.0:
            break

        per_attempt_timeout_s = max(5, int(min(configured_timeout, remaining)))
        client = genai.Client(
            api_key=settings.gemini_api_key,
            http_options=types.HttpOptions(timeout=per_attempt_timeout_s * 1000),
        )
        gen_config = _build_generation_config(types, target_model, system_instruction)

        try:
            response = client.models.generate_content(
                model=target_model,
                contents=user_prompt,
                config=gen_config,
            )
            raw_text = response.text or ""
            parsed = json.loads(_strip_json_fences(raw_text))
            if not isinstance(parsed, dict):
                raise ValueError("Gemini output was not a JSON object.")
            if attempt > 0:
                logger.info(
                    "Gemini fallback succeeded (fallback_model=%s, elapsed=%.2fs)",
                    target_model,
                    time.monotonic() - started_at,
                )
            return parsed
        except HTTPException:
            raise
        except json.JSONDecodeError:
            logger.warning(
                "Gemini returned invalid JSON (model=%s, attempt=%d, elapsed=%.2fs)",
                target_model,
                attempt + 1,
                time.monotonic() - started_at,
            )
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="AI returned malformed structured output. Please retry.",
            )
        except Exception as exc:
            last_exc = exc
            err_code = _extract_status_code(exc)
            last_code = err_code
            elapsed_now = time.monotonic() - started_at
            logger.warning(
                "Gemini request error (model=%s, attempt=%d, elapsed=%.2fs, type=%s, code=%s)",
                target_model,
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
                # Never retry or fall back after a timeout so total latency stays within Render's limit.
                raise HTTPException(
                    status_code=status.HTTP_504_GATEWAY_TIMEOUT,
                    detail="AI analysis request timed out. Please retry.",
                )

            # Do not retry or fall back on deterministic 4xx client/auth/model-not-found errors.
            if err_code is not None and 400 <= err_code < 500:
                break

            # Retry/fallback only on transient 5xx (e.g. 500/503) or network errors.
            if attempt == 0:
                continue

    if last_code == 503:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="AI service is temporarily overloaded. Please retry in a moment.",
        )

    raise HTTPException(
        status_code=status.HTTP_502_BAD_GATEWAY,
        detail=f"Gemini AI request failed: {type(last_exc).__name__ if last_exc else 'UnknownError'}",
    )


async def generate_structured_json_async(
    system_instruction: str, user_prompt: str
) -> Dict[str, Any]:
    """Run Gemini generation off the FastAPI event loop via asyncio.to_thread."""
    return await asyncio.to_thread(generate_structured_json, system_instruction, user_prompt)
