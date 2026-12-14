import asyncio
import time
from types import SimpleNamespace
from unittest.mock import patch

import pytest
from fastapi import HTTPException

from app.core.config import Settings
from app.services import gemini_service


class FakeHttpStatusError(Exception):
    def __init__(self, message: str, code: int):
        super().__init__(message)
        self.code = code


def _test_settings(**overrides) -> Settings:
    defaults = {
        "gemini_api_key": "test-key",
        "gemini_model": "gemini-3.5-flash-lite",
        "gemini_fallback_model": "gemini-3.1-flash-lite",
        "gemini_timeout_seconds": 75,
    }
    defaults.update(overrides)
    return Settings(**defaults)


def test_primary_model_success_does_not_call_fallback():
    called_models = []

    class FakeModels:
        def generate_content(self, **kwargs):
            called_models.append(kwargs["model"])
            return SimpleNamespace(text='{"executive_summary": "Primary OK"}')

    class FakeClient:
        def __init__(self, **_kwargs):
            self.models = FakeModels()

    with (
        patch("app.services.gemini_service.get_settings", return_value=_test_settings()),
        patch("google.genai.Client", FakeClient),
    ):
        result = gemini_service.generate_structured_json("sys", "prompt")

    assert result == {"executive_summary": "Primary OK"}
    assert called_models == ["gemini-3.5-flash-lite"]


def test_primary_503_triggers_backoff_and_fallback_with_same_prompt():
    calls = []
    sleep_calls = []

    class FakeModels:
        def generate_content(self, **kwargs):
            calls.append(
                {
                    "model": kwargs["model"],
                    "contents": kwargs["contents"],
                    "system_instruction": kwargs["config"].system_instruction,
                    "response_mime_type": kwargs["config"].response_mime_type,
                }
            )
            if len(calls) == 1:
                raise FakeHttpStatusError("503 UNAVAILABLE", code=503)
            return SimpleNamespace(text='```json\n{"executive_summary": "Fallback OK"}\n```')

    class FakeClient:
        def __init__(self, **_kwargs):
            self.models = FakeModels()

    with (
        patch("app.services.gemini_service.get_settings", return_value=_test_settings()),
        patch("app.services.gemini_service.time.sleep", side_effect=lambda s: sleep_calls.append(s)),
        patch("google.genai.Client", FakeClient),
    ):
        result = gemini_service.generate_structured_json("sys-inst", "user-prompt")

    assert result == {"executive_summary": "Fallback OK"}
    assert len(calls) == 2
    assert calls[0]["model"] == "gemini-3.5-flash-lite"
    assert calls[1]["model"] == "gemini-3.1-flash-lite"
    assert calls[0]["contents"] == calls[1]["contents"] == "user-prompt"
    assert calls[0]["system_instruction"] == calls[1]["system_instruction"] == "sys-inst"
    assert calls[0]["response_mime_type"] == calls[1]["response_mime_type"] == "application/json"
    assert sleep_calls == [gemini_service._TRANSIENT_BACKOFF_SECONDS]


def test_both_primary_and_fallback_503_returns_503():
    called_models = []

    class FakeModels:
        def generate_content(self, **kwargs):
            called_models.append(kwargs["model"])
            raise FakeHttpStatusError("503 UNAVAILABLE", code=503)

    class FakeClient:
        def __init__(self, **_kwargs):
            self.models = FakeModels()

    with (
        patch("app.services.gemini_service.get_settings", return_value=_test_settings()),
        patch("app.services.gemini_service.time.sleep"),
        patch("google.genai.Client", FakeClient),
    ):
        with pytest.raises(HTTPException) as exc_info:
            gemini_service.generate_structured_json("sys", "prompt")

    assert exc_info.value.status_code == 503
    assert called_models == ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite"]


@pytest.mark.parametrize("status_code", [400, 401, 403, 404])
def test_client_auth_and_not_found_errors_do_not_retry_or_fallback(status_code: int):
    called_models = []

    class FakeModels:
        def generate_content(self, **kwargs):
            called_models.append(kwargs["model"])
            raise FakeHttpStatusError(f"HTTP {status_code}", code=status_code)

    class FakeClient:
        def __init__(self, **_kwargs):
            self.models = FakeModels()

    with (
        patch("app.services.gemini_service.get_settings", return_value=_test_settings()),
        patch("google.genai.Client", FakeClient),
    ):
        with pytest.raises(HTTPException) as exc_info:
            gemini_service.generate_structured_json("sys", "prompt")

    assert exc_info.value.status_code == 502
    assert called_models == ["gemini-3.5-flash-lite"]


def test_quota_429_does_not_retry_or_fallback():
    called_models = []

    class FakeModels:
        def generate_content(self, **kwargs):
            called_models.append(kwargs["model"])
            raise FakeHttpStatusError("429 RESOURCE_EXHAUSTED", code=429)

    class FakeClient:
        def __init__(self, **_kwargs):
            self.models = FakeModels()

    with (
        patch("app.services.gemini_service.get_settings", return_value=_test_settings()),
        patch("google.genai.Client", FakeClient),
    ):
        with pytest.raises(HTTPException) as exc_info:
            gemini_service.generate_structured_json("sys", "prompt")

    assert exc_info.value.status_code == 429
    assert called_models == ["gemini-3.5-flash-lite"]


def test_timeout_error_does_not_retry_or_fallback():
    called_models = []

    class FakeModels:
        def generate_content(self, **kwargs):
            called_models.append(kwargs["model"])
            raise TimeoutError("Read timed out")

    class FakeClient:
        def __init__(self, **_kwargs):
            self.models = FakeModels()

    with (
        patch("app.services.gemini_service.get_settings", return_value=_test_settings()),
        patch("google.genai.Client", FakeClient),
    ):
        with pytest.raises(HTTPException) as exc_info:
            gemini_service.generate_structured_json("sys", "prompt")

    assert exc_info.value.status_code == 504
    assert exc_info.value.detail == "AI analysis request timed out. Please retry."
    assert called_models == ["gemini-3.5-flash-lite"]


def test_gemini_3_8_flash_enables_low_thinking_level():
    captured_configs = []

    class FakeModels:
        def generate_content(self, **kwargs):
            captured_configs.append(kwargs.get("config"))
            return SimpleNamespace(text='{"ok": true}')

    class FakeClient:
        def __init__(self, **_kwargs):
            self.models = FakeModels()

    with (
        patch(
            "app.services.gemini_service.get_settings",
            return_value=_test_settings(gemini_model="gemini-3.8-flash"),
        ),
        patch("google.genai.Client", FakeClient),
    ):
        result = gemini_service.generate_structured_json("sys", "prompt")

    assert result == {"ok": True}
    cfg = captured_configs[0]
    assert cfg.thinking_config is not None
    assert str(cfg.thinking_config.thinking_level).lower().endswith("low")


@pytest.mark.asyncio
async def test_async_gemini_wrapper_does_not_block_event_loop():
    def slow_sync_call(_sys: str, _prompt: str):
        time.sleep(0.15)
        return {"ok": True}

    ticks = 0

    async def ticker():
        nonlocal ticks
        for _ in range(5):
            await asyncio.sleep(0.02)
            ticks += 1

    with patch("app.services.gemini_service.generate_structured_json", side_effect=slow_sync_call):
        res, _ = await asyncio.gather(
            gemini_service.generate_structured_json_async("sys", "prompt"),
            ticker(),
        )

    assert res == {"ok": True}
    assert ticks >= 3
