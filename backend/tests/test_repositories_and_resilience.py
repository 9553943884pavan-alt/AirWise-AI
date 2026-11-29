"""Targeted tests for DB repositories, session lifecycle, 413 body cap, and resilience."""

from datetime import date
from unittest.mock import MagicMock
from uuid import uuid4

import httpx
import pytest
import respx
from fastapi import FastAPI
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.adapters.gemini import GeminiActionRef, GeminiAssistantOutput
from app.adapters.open_meteo import AIR_QUALITY_URL, WEATHER_FORECAST_URL
from app.adapters.supabase_admin import SupabaseAdminClient
from app.api.v1 import get_gemini_adapter
from app.config import Settings
from app.core.errors import AppError
from app.db.models import Base
from app.db.repositories import (
    AssistantUsageRepository,
    ChecklistRepository,
    ProfileRepository,
    SavedRepository,
)
from app.db.session import dispose_engines, get_db_session, get_engine
from tests.conftest import (
    TEST_SUPABASE_URL,
    build_open_meteo_aq_payload,
    build_open_meteo_weather_payload,
)


@pytest.mark.asyncio
async def test_repositories_full_crud_and_consent_invariant(db_session: AsyncSession) -> None:
    user_id = uuid4()
    other_id = uuid4()
    profile_repo = ProfileRepository(db_session)

    # Consent invariant enforced at repository level
    with pytest.raises(AppError) as exc_info:
        await profile_repo.upsert(
            user_id,
            display_name="Test",
            city_label="Delhi",
            home_lat=28.613,
            home_lon=77.209,
            household_size=2,
            has_children=False,
            has_elderly=False,
            sensitive_groups=["asthma"],
            health_data_consent=False,
            commute_mode="metro",
            commute_minutes=30,
            outdoor_activity="moderate",
            has_air_purifier=False,
            cooking_fuel="lpg",
            smoking_indoors=False,
        )
    assert exc_info.value.status_code == 422

    # Insert then update existing profile
    created = await profile_repo.upsert(
        user_id,
        display_name="Rohan",
        city_label="Lucknow",
        home_lat=26.8467,
        home_lon=80.9462,
        household_size=3,
        has_children=True,
        has_elderly=False,
        sensitive_groups=["none", "asthma"],
        health_data_consent=True,
        commute_mode="two_wheeler",
        commute_minutes=25,
        outdoor_activity="moderate",
        has_air_purifier=False,
        cooking_fuel="lpg",
        smoking_indoors=False,
    )
    assert created.home_lat == 26.85
    assert created.home_lon == 80.95

    updated = await profile_repo.upsert(
        user_id,
        display_name="Rohan K",
        city_label="Lucknow",
        home_lat=None,
        home_lon=None,
        household_size=4,
        has_children=True,
        has_elderly=True,
        sensitive_groups=["asthma", "copd"],
        health_data_consent=True,
        commute_mode="metro",
        commute_minutes=40,
        outdoor_activity="low",
        has_air_purifier=True,
        cooking_fuel="electric",
        smoking_indoors=False,
    )
    assert updated.display_name == "Rohan K"
    assert updated.household_size == 4
    assert updated.has_air_purifier is True

    # Checklist CRUD + duplicate idempotency + uncomplete toggle
    chk_repo = ChecklistRepository(db_session)
    today = date(2026, 11, 29)
    item1 = await chk_repo.create_or_get(
        user_id,
        recommendation_id="rec_1",
        title="Close windows",
        category="indoor",
        for_date=today,
    )
    item_dup = await chk_repo.create_or_get(
        user_id,
        recommendation_id="rec_1",
        title="Close windows",
        category="indoor",
        for_date=today,
    )
    assert item_dup.id == item1.id

    toggled_on = await chk_repo.set_completed(user_id, item1.id, completed=True)
    assert toggled_on is not None and toggled_on.completed_at is not None
    toggled_off = await chk_repo.set_completed(user_id, item1.id, completed=False)
    assert toggled_off is not None and toggled_off.completed_at is None
    assert await chk_repo.set_completed(other_id, item1.id, completed=True) is None
    assert len(await chk_repo.list_for_date(user_id, today)) == 1
    assert await chk_repo.delete_item(other_id, item1.id) is False
    assert await chk_repo.delete_item(user_id, item1.id) is True

    # Saved recommendations upsert (create + update note) + delete
    saved_repo = SavedRepository(db_session)
    s1 = await saved_repo.upsert(user_id, recommendation_id="rec_1", note="Initial note")
    s2 = await saved_repo.upsert(user_id, recommendation_id="rec_1", note="Updated note")
    assert s2.id == s1.id
    assert s2.note == "Updated note"
    assert len(await saved_repo.list_all(user_id)) == 1
    assert await saved_repo.delete_saved(other_id, s1.id) is False
    assert await saved_repo.delete_saved(user_id, s1.id) is True

    # Assistant usage repo increment
    usage_repo = AssistantUsageRepository(db_session)
    assert await usage_repo.get_user_daily_count(user_id, today) == 0
    assert await usage_repo.increment_usage(user_id, today) == 1
    assert await usage_repo.increment_usage(user_id, today) == 2
    assert await usage_repo.get_global_daily_count(today) == 2

    await profile_repo.delete_all_user_data(user_id)
    assert await profile_repo.get_by_user_id(user_id) is None


@pytest.mark.asyncio
async def test_session_lifecycle_and_supabase_admin_errors(test_settings: Settings) -> None:
    engine = get_engine(test_settings)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    gen = get_db_session(test_settings)
    session = await anext(gen)
    assert isinstance(session, AsyncSession)
    await gen.aclose()
    await dispose_engines()

    # SupabaseAdminClient missing key -> 502
    no_key_settings = test_settings.model_copy(update={"SUPABASE_SERVICE_ROLE_KEY": ""})
    admin_missing = SupabaseAdminClient(no_key_settings)
    with pytest.raises(AppError) as missing_exc:
        await admin_missing.delete_user(uuid4())
    assert missing_exc.value.status_code == 502

    # SupabaseAdminClient upstream 500 -> 502
    admin_ok = SupabaseAdminClient(test_settings)
    uid = uuid4()
    with respx.mock(assert_all_called=True) as mock_router:
        mock_router.delete(f"{TEST_SUPABASE_URL}/auth/v1/admin/users/{uid}").mock(
            return_value=httpx.Response(500, text="Server error")
        )
        with pytest.raises(AppError) as err_exc:
            await admin_ok.delete_user(uid)
        assert err_exc.value.status_code == 502


@pytest.mark.asyncio
async def test_payload_size_cap_returns_413_problem_json(async_client: AsyncClient) -> None:
    oversized = "x" * 70_000
    res = await async_client.post(
        "/api/v1/assistant/chat",
        content=f'{{"message": "{oversized}", "lat": 28.61, "lon": 77.21}}',
        headers={"Content-Type": "application/json"},
    )
    assert res.status_code == 413
    assert res.headers["content-type"].startswith("application/problem+json")
    assert res.json()["status"] == 413


@pytest.mark.asyncio
async def test_singleton_circuit_breaker_persists_across_requests_and_preserves_quota(
    async_client: AsyncClient,
    app_with_db: FastAPI,
    test_settings: Settings,
    auth_headers_a: dict[str, str],
    db_session: AsyncSession,
    user_a_id: object,
) -> None:
    adapter = get_gemini_adapter(test_settings)
    fake_client = MagicMock()
    fake_client.models.generate_content.side_effect = RuntimeError("Upstream outage")
    adapter._client = fake_client

    with respx.mock(assert_all_called=False) as mock_router:
        mock_router.get(AIR_QUALITY_URL).mock(
            return_value=httpx.Response(200, json=build_open_meteo_aq_payload(pm25_val=95.0))
        )
        mock_router.get(WEATHER_FORECAST_URL).mock(
            return_value=httpx.Response(200, json=build_open_meteo_weather_payload())
        )

        # Request 1 & 2 fail and trip the shared singleton circuit breaker
        r1 = await async_client.post(
            "/api/v1/assistant/chat",
            json={"message": "Question one?", "lat": 28.61, "lon": 77.21},
            headers=auth_headers_a,
        )
        r2 = await async_client.post(
            "/api/v1/assistant/chat",
            json={"message": "Question two?", "lat": 28.61, "lon": 77.21},
            headers=auth_headers_a,
        )
        assert r1.status_code == 200 and r1.json()["source"] == "rules_fallback"
        assert r2.status_code == 200 and r2.json()["source"] == "rules_fallback"
        calls_after_two = fake_client.models.generate_content.call_count
        assert calls_after_two >= 2
        assert adapter.circuit_breaker.is_open() is True

        # Request 3 immediately uses rules_fallback WITHOUT calling Gemini SDK again
        r3 = await async_client.post(
            "/api/v1/assistant/chat",
            json={"message": "Question three?", "lat": 28.61, "lon": 77.21},
            headers=auth_headers_a,
        )
        assert r3.status_code == 200 and r3.json()["source"] == "rules_fallback"
        assert fake_client.models.generate_content.call_count == calls_after_two

    # Failed fallbacks did not consume user's daily AI quota
    usage_repo = AssistantUsageRepository(db_session)
    from uuid import UUID

    assert await usage_repo.get_user_daily_count(UUID(str(user_a_id)), date.today()) == 0


@pytest.mark.asyncio
async def test_assistant_all_hallucinated_ids_reverts_to_grounded_candidates(
    async_client: AsyncClient,
    app_with_db: FastAPI,
    test_settings: Settings,
    auth_headers_a: dict[str, str],
) -> None:
    adapter = get_gemini_adapter(test_settings)
    fake_client = MagicMock()
    resp = MagicMock()
    resp.parsed = GeminiAssistantOutput(
        summary="Air quality is Poor today.",
        actions=[
            GeminiActionRef(recommendation_id="fake_1", why_now="bogus"),
            GeminiActionRef(recommendation_id="fake_2", why_now="bogus"),
        ],
        caveats=[],
        out_of_scope=False,
    )
    fake_client.models.generate_content.return_value = resp
    adapter._client = fake_client

    with respx.mock(assert_all_called=False) as mock_router:
        mock_router.get(AIR_QUALITY_URL).mock(
            return_value=httpx.Response(200, json=build_open_meteo_aq_payload(pm25_val=105.0))
        )
        mock_router.get(WEATHER_FORECAST_URL).mock(
            return_value=httpx.Response(200, json=build_open_meteo_weather_payload())
        )
        r = await async_client.post(
            "/api/v1/assistant/chat",
            json={"message": "What should I do today?", "lat": 28.61, "lon": 77.21},
            headers=auth_headers_a,
        )
        assert r.status_code == 200
        body = r.json()
        assert body["source"] == "gemini"
        assert len(body["actions"]) == 2
        assert all(not a["recommendation"]["id"].startswith("fake_") for a in body["actions"])


@pytest.mark.asyncio
async def test_profile_rejects_bool_coords_and_405_lists_all_methods(
    async_client: AsyncClient,
    auth_headers_a: dict[str, str],
) -> None:
    bool_resp = await async_client.put(
        "/api/v1/me/profile",
        json={"home_lat": False},
        headers=auth_headers_a,
    )
    assert bool_resp.status_code == 422
    assert bool_resp.headers["content-type"].startswith("application/problem+json")

    bool_int_resp = await async_client.put(
        "/api/v1/me/profile",
        json={"commute_minutes": False},
        headers=auth_headers_a,
    )
    assert bool_int_resp.status_code == 422

    float_int_resp = await async_client.put(
        "/api/v1/me/profile",
        json={"commute_minutes": 0.0},
        headers=auth_headers_a,
    )
    assert float_int_resp.status_code == 200
    assert float_int_resp.json()["commute_minutes"] == 0

    options_resp = await async_client.options(
        "/api/v1/me/profile",
        headers=auth_headers_a,
    )
    assert options_resp.status_code == 405
    allow_methods = {m.strip() for m in options_resp.headers["allow"].split(",")}
    assert {"GET", "PUT"}.issubset(allow_methods)


@pytest.mark.asyncio
async def test_open_meteo_429_returns_503_and_recommendations_graceful_fallback(
    async_client: AsyncClient,
) -> None:
    with respx.mock(assert_all_called=False) as mock_router:
        mock_router.get(AIR_QUALITY_URL).mock(return_value=httpx.Response(429, text="rate limit"))
        mock_router.get(WEATHER_FORECAST_URL).mock(
            return_value=httpx.Response(200, json=build_open_meteo_weather_payload())
        )
        aq_resp = await async_client.get("/api/v1/air-quality?lat=17.39&lon=78.49")
        assert aq_resp.status_code == 503
        assert aq_resp.headers["content-type"].startswith("application/problem+json")

        rec_hinted = await async_client.get(
            "/api/v1/recommendations?lat=17.39&lon=78.49&naqi_category=Poor&dominant_pollutant=pm2_5"
        )
        assert rec_hinted.status_code == 200
        assert rec_hinted.json()["basis"]["naqi_category"] == "Poor"
        assert len(rec_hinted.json()["routine"]) >= 1

        rec_default = await async_client.get("/api/v1/recommendations?lat=17.39&lon=78.49")
        assert rec_default.status_code == 200
        assert rec_default.json()["basis"]["naqi_category"] == "Insufficient Data"
