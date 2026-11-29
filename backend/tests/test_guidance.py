"""Tests for deterministic recommendations rules engine, knowledge base, and impact estimator."""

from datetime import UTC, datetime

import httpx
import pytest
import respx
from httpx import AsyncClient

from app.adapters.open_meteo import AIR_QUALITY_URL, WEATHER_FORECAST_URL
from app.schemas.guidance import ImpactScenarioInput
from app.services.impact import compute_impact_estimate
from app.services.recommendations import (
    ProfileContext,
    build_recommendations,
    load_knowledge_base,
)
from tests.conftest import (
    build_open_meteo_aq_payload,
    build_open_meteo_weather_payload,
)


def test_knowledge_base_completeness_and_safety_entries() -> None:
    entries = load_knowledge_base()
    assert len(entries) >= 30
    ids = {e.item.id for e in entries}
    assert "rec_indoor_zero_ozone_warning" in ids
    assert "rec_health_n95_fit_guidance" in ids
    assert "rec_health_seek_acute_care" in ids
    assert "rec_indoor_kitchen_exhaust" in ids


def test_recommendations_rules_good_vs_severe_with_sensitive_profile() -> None:
    good_resp = build_recommendations(
        naqi_category="Good",
        dominant_pollutant="pm2_5",
        profile=ProfileContext(),
        personalized=False,
    )
    assert good_resp.basis.naqi_category == "Good"
    assert good_resp.basis.personalized is False
    assert any("clean air" in item.title.lower() for item in good_resp.routine)

    severe_profile = ProfileContext(
        has_children=True,
        has_elderly=True,
        sensitive_groups=("asthma",),
        commute_mode="car",
        has_air_purifier=True,
        cooking_fuel="biomass",
    )
    severe_resp = build_recommendations(
        naqi_category="Severe",
        dominant_pollutant="pm2_5",
        profile=severe_profile,
        personalized=True,
    )
    assert severe_resp.basis.personalized is True
    assert any("hepa" in item.title.lower() for item in severe_resp.indoor)
    assert any(
        "asthma" in item.title.lower() or "asthma" in item.body.lower()
        for item in severe_resp.health
    )
    assert any("metro" in item.title.lower() for item in severe_resp.transport)


def test_impact_estimate_separates_exposure_and_emissions() -> None:
    scenarios = [
        ImpactScenarioInput(
            activity="commute",
            minutes=45,
            setting="outdoor",
            mode="car",
            km=12.0,
        ),
        ImpactScenarioInput(
            activity="commute",
            minutes=45,
            setting="mask_n95",
            mode="metro",
            km=12.0,
        ),
    ]
    res = compute_impact_estimate(
        scenarios=scenarios,
        ambient_pm25=120.0,
        data_time=datetime.now(UTC),
    )
    assert len(res.exposure) == 2
    assert len(res.emissions) == 2
    # Masked metro exposure < unmasked outdoor exposure
    assert res.exposure[1].dose_ug_estimate < res.exposure[0].dose_ug_estimate
    assert res.exposure[0].range_ug.low < res.exposure[0].dose_ug_estimate
    assert res.exposure[0].range_ug.high > res.exposure[0].dose_ug_estimate
    # Metro CO2 < Car CO2
    assert res.emissions[1].co2_kg_estimate < res.emissions[0].co2_kg_estimate
    assert res.labels.estimate_badge == "Estimate — assumptions shown"
    assert "separate" in res.labels.separation_note.lower()


@pytest.mark.asyncio
async def test_recommendations_and_impact_endpoints(
    async_client: AsyncClient,
    auth_headers_a: dict[str, str],
) -> None:
    aq_payload = build_open_meteo_aq_payload(pm25_val=150.0)
    weather_payload = build_open_meteo_weather_payload()

    with respx.mock() as mock_router:
        mock_router.get(AIR_QUALITY_URL).mock(return_value=httpx.Response(200, json=aq_payload))
        mock_router.get(WEATHER_FORECAST_URL).mock(
            return_value=httpx.Response(200, json=weather_payload)
        )

        r_guest = await async_client.get("/api/v1/recommendations?lat=28.61&lon=77.21")
        assert r_guest.status_code == 200
        assert r_guest.json()["basis"]["personalized"] is False

        r_impact = await async_client.post(
            "/api/v1/impact/estimate",
            json={
                "lat": 28.61,
                "lon": 77.21,
                "scenarios": [
                    {
                        "activity": "rest",
                        "minutes": 60,
                        "setting": "indoor_purifier",
                        "mode": None,
                        "km": None,
                    }
                ],
            },
            headers=auth_headers_a,
        )
        assert r_impact.status_code == 200
        assert r_impact.json()["labels"]["estimate_badge"] == "Estimate — assumptions shown"
