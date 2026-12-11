import json
import re
from typing import Any, Dict

from fastapi import HTTPException, status

from app.core.config import get_settings


def _strip_json_fences(raw: str) -> str:
    cleaned = raw.strip()
    fence = re.match(r"^```(?:json)?\s*(.*?)\s*```$", cleaned, re.DOTALL | re.IGNORECASE)
    if fence:
        return fence.group(1).strip()
    return cleaned


def generate_structured_json(system_instruction: str, user_prompt: str) -> Dict[str, Any]:
    """
    Call Google Gemini with configured model, timeout, and structured JSON output.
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

    client = genai.Client(
        api_key=settings.gemini_api_key,
        http_options=types.HttpOptions(timeout=settings.gemini_timeout_seconds * 1000),
    )

    last_exc: Exception | None = None
    for attempt in range(2):  # At most 1 retry on transient error to protect free quota
        try:
            response = client.models.generate_content(
                model=settings.gemini_model,
                contents=user_prompt,
                config=types.GenerateContentConfig(
                    system_instruction=system_instruction,
                    response_mime_type="application/json",
                    temperature=0.2,
                ),
            )
            raw_text = response.text or ""
            parsed = json.loads(_strip_json_fences(raw_text))
            if not isinstance(parsed, dict):
                raise ValueError("Gemini output was not a JSON object.")
            return parsed
        except HTTPException:
            raise
        except json.JSONDecodeError:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="AI returned malformed structured output. Please retry.",
            )
        except Exception as exc:
            last_exc = exc
            msg = str(exc).lower()
            if "429" in msg or "quota" in msg or "rate" in msg or "resource_exhausted" in msg:
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail="Gemini API rate limit or quota reached. Please wait and retry.",
                )
            if "timeout" in msg or "deadline" in msg:
                if attempt == 0:
                    continue
                raise HTTPException(
                    status_code=status.HTTP_504_GATEWAY_TIMEOUT,
                    detail="AI analysis request timed out. Please retry.",
                )
            if attempt == 0:
                continue

    raise HTTPException(
        status_code=status.HTTP_502_BAD_GATEWAY,
        detail=f"Gemini AI request failed: {type(last_exc).__name__ if last_exc else 'UnknownError'}",
    )
