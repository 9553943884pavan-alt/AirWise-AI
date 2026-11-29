"""Tests for Open-Meteo adapter, 2dp rounding, caching, stale fallback, and routes."""

import httpx
import pytest
import respx
from fastapi import FastAPI
from httpx import AsyncClient

from app.adapters.open_meteo import (
    AIR_QUALITY_URL,
    GEOCODING_URL,
    WEATHER_FORECAST_URL,
)
from tests.conftest import (
    build_open_meteo_aq_payload,
    build_open_meteo_weather_payload,
)


@pytest.mark.asyncio
async def test_air_quality_success_and_15m_cache(async_client: AsyncClient) -> None:
    aq_payload = build_open_meteo_aq_payload(pm25_val=110.0)
    weather_payload = build_open_meteo_weather_payload(wind=3.8, humidity=82.0)

    with respx.mock(assert_all_called=True) as mock_router:
        aq_route = mock_router.get(AIR_QUALITY_URL).mock(
            return_value=httpx.Response(200, json=aq_payload)
        )
        weather_route = mock_router.get(WEATHER_FORECAST_URL).mock(
            return_value=httpx.Response(200, json=weather_payload)
        )

        # Coordinates rounded to 2 decimal places (28.6139 -> 28.61, 77.209 -> 77.21)
        resp1 = await async_client.get("/api/v1/air-quality?lat=28.6139&lon=77.2090")
        assert resp1.status_code == 200
        data1 = resp1.json()
        assert data1["location"] == {"lat": 28.61, "lon": 77.21}
        assert data1["is_modelled"] is True
        assert data1["stale"] is False
        assert data1["naqi"]["category"] == "Poor"
        assert data1["naqi"]["dominant_pollutant"] == "pm2_5"
        assert data1["best_outdoor_window"] is not None
        assert "Light winds" in data1["weather"]["dispersion_note"]
        assert len(data1["forecast_24h"]) >= 1

        # Second call with slightly different decimals within same 2dp grid hits TTLCache
        resp2 = await async_client.get("/api/v1/air-quality?lat=28.6111&lon=77.2122")
        assert resp2.status_code == 200
        assert aq_route.call_count == 1
        assert weather_route.call_count == 1


@pytest.mark.asyncio
async def test_air_quality_stale_fallback_and_cold_errors(
    async_client: AsyncClient,
    app_with_db: FastAPI,
) -> None:
    from app.services.air_quality import _aq_cache

    aq_payload = build_open_meteo_aq_payload(pm25_val=75.0)
    weather_payload = build_open_meteo_weather_payload(wind=18.0)

    with respx.mock() as mock_router:
        mock_router.get(AIR_QUALITY_URL).mock(return_value=httpx.Response(200, json=aq_payload))
        mock_router.get(WEATHER_FORECAST_URL).mock(
            return_value=httpx.Response(200, json=weather_payload)
        )
        warm = await async_client.get("/api/v1/air-quality?lat=19.08&lon=72.88")
        assert warm.status_code == 200
        assert warm.json()["stale"] is False

    # Expire fresh cache while keeping stale cache
    _aq_cache.clear()

    with respx.mock(assert_all_called=False) as mock_router:
        mock_router.get(AIR_QUALITY_URL).mock(return_value=httpx.Response(502, text="Bad Gateway"))
        mock_router.get(WEATHER_FORECAST_URL).mock(
            return_value=httpx.Response(200, json=weather_payload)
        )
        stale_resp = await async_client.get("/api/v1/air-quality?lat=19.08&lon=72.88")
        assert stale_resp.status_code == 200
        assert stale_resp.json()["stale"] is True

    # Cold location experiencing timeout -> RFC 9457 503
    with respx.mock(assert_all_called=False) as mock_router:
        mock_router.get(AIR_QUALITY_URL).mock(side_effect=httpx.ReadTimeout("timeout"))
        mock_router.get(WEATHER_FORECAST_URL).mock(
            return_value=httpx.Response(200, json=weather_payload)
        )
        err_resp = await async_client.get("/api/v1/air-quality?lat=12.97&lon=77.59")
        assert err_resp.status_code == 503
        assert err_resp.headers["content-type"].startswith("application/problem+json")
        assert err_resp.json()["status"] == 503


@pytest.mark.asyncio
async def test_geocode_search_and_cache(async_client: AsyncClient) -> None:
    geocode_payload = {
        "results": [
            {
                "name": "New Delhi",
                "admin1": "Delhi",
                "country": "India",
                "latitude": 28.6139,
                "longitude": 77.209,
            }
        ]
    }
    with respx.mock(assert_all_called=True) as mock_router:
        route = mock_router.get(GEOCODING_URL).mock(
            return_value=httpx.Response(200, json=geocode_payload)
        )
        r1 = await async_client.get("/api/v1/geocode?q=Delhi")
        assert r1.status_code == 200
        body = r1.json()
        assert body["results"][0]["lat"] == 28.61
        assert body["results"][0]["lon"] == 77.21
        assert "Open-Meteo" in body["attribution"]

        # Normalized query hits 24h cache
        r2 = await async_client.get("/api/v1/geocode?q=  delhi ")
        assert r2.status_code == 200
        assert route.call_count == 1
