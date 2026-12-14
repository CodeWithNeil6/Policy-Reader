import asyncio
import time
from types import SimpleNamespace
from unittest.mock import patch

import pytest
from fastapi import HTTPException

from app.core.config import Settings
from app.services import gemini_service


def test_timeout_error_does_not_retry():
    call_count = 0

    class FakeModels:
        def generate_content(self, **_kwargs):
            nonlocal call_count
            call_count += 1
            raise TimeoutError("Read timed out")

    class FakeClient:
        def __init__(self, **_kwargs):
            self.models = FakeModels()

    fake_settings = Settings(
        gemini_api_key="test-key",
        gemini_model="gemini-3.8-flash",
        gemini_timeout_seconds=75,
    )

    with (
        patch("app.services.gemini_service.get_settings", return_value=fake_settings),
        patch("google.genai.Client", FakeClient),
    ):
        with pytest.raises(HTTPException) as exc_info:
            gemini_service.generate_structured_json("sys", "prompt")

    assert exc_info.value.status_code == 504
    assert exc_info.value.detail == "AI analysis request timed out. Please retry."
    assert call_count == 1


def test_transient_error_retries_once_and_parses_json():
    call_count = 0
    captured_configs = []

    class FakeModels:
        def generate_content(self, **kwargs):
            nonlocal call_count
            call_count += 1
            captured_configs.append(kwargs.get("config"))
            if call_count == 1:
                raise RuntimeError("503 temporary upstream glitch")
            return SimpleNamespace(text='```json\n{"executive_summary": "OK"}\n```')

    class FakeClient:
        def __init__(self, **_kwargs):
            self.models = FakeModels()

    fake_settings = Settings(
        gemini_api_key="test-key",
        gemini_model="gemini-3.8-flash",
        gemini_timeout_seconds=75,
    )

    with (
        patch("app.services.gemini_service.get_settings", return_value=fake_settings),
        patch("google.genai.Client", FakeClient),
    ):
        result = gemini_service.generate_structured_json("sys", "prompt")

    assert result == {"executive_summary": "OK"}
    assert call_count == 2
    cfg = captured_configs[0]
    assert cfg.response_mime_type == "application/json"
    assert cfg.system_instruction == "sys"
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
