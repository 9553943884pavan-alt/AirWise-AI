"""Tests for Gemini GenAI assistant, 3-tier fallback, circuit breaker, PII guard, and quotas."""

import asyncio
from datetime import datetime
from unittest.mock import MagicMock
from uuid import UUID
from zoneinfo import ZoneInfo

import httpx
import pytest
import respx
from fastapi import FastAPI
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.adapters.gemini import GeminiActionRef, GeminiAssistantAdapter, GeminiAssistantOutput
from app.adapters.open_meteo import AIR_QUALITY_URL, WEATHER_FORECAST_URL
from app.api.v1 import get_gemini_adapter
from app.config import Settings
from app.core.rate_limit import limiter
from app.db.models import AssistantUsage
from tests.conftest import (
    build_open_meteo_aq_payload,
    build_open_meteo_weather_payload,
)


def _mock_aq_routes(mock_router: respx.MockRouter, *, pm25: float = 150.0) -> None:
    mock_router.get(AIR_QUALITY_URL).mock(
        return_value=httpx.Response(200, json=build_open_meteo_aq_payload(pm25_val=pm25))
    )
    mock_router.get(WEATHER_FORECAST_URL).mock(
        return_value=httpx.Response(200, json=build_open_meteo_weather_payload())
    )


@pytest.mark.asyncio
async def test_assistant_valid_gemini_strips_hallucinated_ids_and_zero_pii(
    async_client: AsyncClient,
    app_with_db: FastAPI,
    test_settings: Settings,
    auth_headers_a: dict[str, str],
) -> None:
    # Save profile with PII (display_name) and sensitive group
    await async_client.put(
        "/api/v1/me/profile",
        json={
            "display_name": "SecretNamePII",
            "city_label": "South Delhi",
            "home_lat": 28.55,
            "home_lon": 77.25,
            "household_size": 4,
            "has_children": True,
            "has_elderly": False,
            "sensitive_groups": ["asthma"],
            "health_data_consent": True,
            "commute_mode": "metro",
            "commute_minutes": 45,
            "outdoor_activity": "moderate",
            "has_air_purifier": True,
            "cooking_fuel": "lpg",
            "smoking_indoors": False,
        },
        headers=auth_headers_a,
    )

    captured_calls: list[dict[str, object]] = []
    fake_client = MagicMock()

    def _fake_generate_content(*, model: str, contents: str, config: object) -> MagicMock:
        captured_calls.append({"model": model, "contents": contents})
        resp = MagicMock()
        resp.parsed = GeminiAssistantOutput(
            summary="Modelled air quality is Very Poor. Keep windows sealed.",
            actions=[
                GeminiActionRef(
                    recommendation_id="rec_indoor_hepa_cadr_sizing",
                    why_now="Helps lower indoor PM2.5 right now.",
                ),
                GeminiActionRef(
                    recommendation_id="hallucinated_fake_id_999",
                    why_now="Should be stripped by whitelist validation.",
                ),
            ],
            caveats=["<b>Stay safe</b>"],
            out_of_scope=False,
        )
        return resp

    fake_client.models.generate_content.side_effect = _fake_generate_content
    adapter = GeminiAssistantAdapter(test_settings, client=fake_client)
    app_with_db.dependency_overrides[get_gemini_adapter] = lambda: adapter

    with respx.mock() as mock_router:
        _mock_aq_routes(mock_router, pm25=180.0)  # Very Poor + asthma -> smart model
        r1 = await async_client.post(
            "/api/v1/assistant/chat",
            json={"message": "Should my child walk to school today?", "lat": 28.554, "lon": 77.254},
            headers=auth_headers_a,
        )
        assert r1.status_code == 200
        body = r1.json()
        assert body["source"] == "gemini"
        assert len(body["actions"]) == 1
        assert body["actions"][0]["recommendation"]["id"] == "rec_indoor_hepa_cadr_sizing"
        assert "<b>" not in body["caveats"][1]
        assert "not medical advice" in body["disclaimer"].lower()

        # Verify smart model routing & zero PII in prompt
        assert len(captured_calls) == 1
        assert captured_calls[0]["model"] == test_settings.GEMINI_SMART_MODEL
        prompt_text = str(captured_calls[0]["contents"])
        assert "SecretNamePII" not in prompt_text
        assert "<user_question>" in prompt_text

        # Second identical call hits 30-min cache without calling Gemini again
        r2 = await async_client.post(
            "/api/v1/assistant/chat",
            json={"message": "Should my child walk to school today?", "lat": 28.554, "lon": 77.254},
            headers=auth_headers_a,
        )
        assert r2.status_code == 200
        assert len(captured_calls) == 1


@pytest.mark.asyncio
async def test_assistant_gemma_fallback_and_rules_fallback_on_429_timeout_invalid_json(
    async_client: AsyncClient,
    app_with_db: FastAPI,
    test_settings: Settings,
    auth_headers_a: dict[str, str],
) -> None:
    fake_client = MagicMock()
    models_called: list[str] = []

    def _gemma_recovers(*, model: str, contents: str, config: object) -> MagicMock:
        models_called.append(model)
        if model == test_settings.GEMINI_MODEL:
            raise RuntimeError("429 RESOURCE_EXHAUSTED")
        resp = MagicMock()
        resp.parsed = None
        resp.text = (
            '```json\n{"summary": "Gemma fallback guidance.", '
            '"actions": [{"recommendation_id": "rec_health_n95_fit_guidance", '
            '"why_now": "High PM2.5"}], '
            '"caveats": ["Modelled CAMS estimate"], "out_of_scope": false}\n```'
        )
        return resp

    fake_client.models.generate_content.side_effect = _gemma_recovers
    adapter = GeminiAssistantAdapter(test_settings, client=fake_client)
    app_with_db.dependency_overrides[get_gemini_adapter] = lambda: adapter

    with respx.mock(assert_all_called=False) as mock_router:
        _mock_aq_routes(mock_router, pm25=70.0)
        r_gemma = await async_client.post(
            "/api/v1/assistant/chat",
            json={"message": "Do I need a mask?", "lat": 28.61, "lon": 77.21},
            headers=auth_headers_a,
        )
        assert r_gemma.status_code == 200
        assert r_gemma.json()["source"] == "gemini"
        assert models_called == [test_settings.GEMINI_MODEL, test_settings.GEMINI_FALLBACK_MODEL]

    # Invalid JSON on both -> rules_fallback
    def _invalid_json(*, model: str, contents: str, config: object) -> MagicMock:
        resp = MagicMock()
        resp.parsed = None
        resp.text = "not valid json at all"
        return resp

    fake_client.models.generate_content.side_effect = _invalid_json
    with respx.mock(assert_all_called=False) as mock_router:
        _mock_aq_routes(mock_router, pm25=70.0)
        r_inv = await async_client.post(
            "/api/v1/assistant/chat",
            json={"message": "What about cycling?", "lat": 28.61, "lon": 77.21},
            headers=auth_headers_a,
        )
        assert r_inv.status_code == 200
        assert r_inv.json()["source"] == "rules_fallback"

    # Second failure opens circuit breaker -> third call skips SDK completely
    with respx.mock(assert_all_called=False) as mock_router:
        _mock_aq_routes(mock_router, pm25=70.0)
        r_fail2 = await async_client.post(
            "/api/v1/assistant/chat",
            json={"message": "What about running?", "lat": 28.61, "lon": 77.21},
            headers=auth_headers_a,
        )
        assert r_fail2.status_code == 200
        assert r_fail2.json()["source"] == "rules_fallback"
        assert adapter.circuit_breaker.is_open() is True

        calls_before = fake_client.models.generate_content.call_count
        r_open = await async_client.post(
            "/api/v1/assistant/chat",
            json={"message": "What about jogging?", "lat": 28.61, "lon": 77.21},
            headers=auth_headers_a,
        )
        assert r_open.status_code == 200
        assert r_open.json()["source"] == "rules_fallback"
        assert fake_client.models.generate_content.call_count == calls_before


@pytest.mark.asyncio
async def test_assistant_timeout_falls_back_to_rules(
    async_client: AsyncClient,
    app_with_db: FastAPI,
    test_settings: Settings,
    auth_headers_a: dict[str, str],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    async def _raise_timeout(*args: object, **kwargs: object) -> object:
        raise TimeoutError

    monkeypatch.setattr(asyncio, "to_thread", _raise_timeout)
    adapter = GeminiAssistantAdapter(test_settings, client=MagicMock())
    app_with_db.dependency_overrides[get_gemini_adapter] = lambda: adapter

    with respx.mock(assert_all_called=False) as mock_router:
        _mock_aq_routes(mock_router)
        resp = await async_client.post(
            "/api/v1/assistant/chat",
            json={"message": "Is air safe?", "lat": 28.61, "lon": 77.21},
            headers=auth_headers_a,
        )
        assert resp.status_code == 200
        assert resp.json()["source"] == "rules_fallback"


@pytest.mark.asyncio
async def test_assistant_daily_quota_and_rate_limit(
    async_client: AsyncClient,
    app_with_db: FastAPI,
    test_settings: Settings,
    db_session: AsyncSession,
    auth_headers_a: dict[str, str],
    user_a_id: UUID,
) -> None:
    # Seed 25/25 daily usage for User A -> 429 RFC 9457
    today_ist = datetime.now(ZoneInfo("Asia/Kolkata")).date()
    db_session.add(AssistantUsage(user_id=user_a_id, usage_date=today_ist, count=25))
    await db_session.commit()

    with respx.mock() as mock_router:
        _mock_aq_routes(mock_router)
        r_quota = await async_client.post(
            "/api/v1/assistant/chat",
            json={"message": "Check quota", "lat": 28.61, "lon": 77.21},
            headers=auth_headers_a,
        )
        assert r_quota.status_code == 429
        assert r_quota.headers["content-type"].startswith("application/problem+json")

    # Explicitly enable slowapi rate limiter and test 5/minute limit on assistant
    limiter.enabled = True
    limiter._storage.reset()
    # Reset daily usage to 0 so slowapi 5/min triggers on the 6th call
    db_usage = await db_session.get(AssistantUsage, (user_a_id, today_ist))
    assert db_usage is not None
    db_usage.count = 0
    await db_session.commit()

    adapter = GeminiAssistantAdapter(
        Settings(
            **{
                **test_settings.model_dump(),
                "GEMINI_API_KEY": "",
            }
        )
    )
    app_with_db.dependency_overrides[get_gemini_adapter] = lambda: adapter

    with respx.mock(assert_all_called=False) as mock_router:
        _mock_aq_routes(mock_router)
        for i in range(5):
            ok = await async_client.post(
                "/api/v1/assistant/chat",
                json={"message": f"Question number {i}", "lat": 28.61, "lon": 77.21},
                headers=auth_headers_a,
            )
            assert ok.status_code == 200
        limited = await async_client.post(
            "/api/v1/assistant/chat",
            json={"message": "Sixth question triggers 429", "lat": 28.61, "lon": 77.21},
            headers=auth_headers_a,
        )
        assert limited.status_code == 429
        assert limited.headers["content-type"].startswith("application/problem+json")
