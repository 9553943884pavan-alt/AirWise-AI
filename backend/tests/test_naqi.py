"""Table-driven tests for pure CPCB NAQI (2014) computation."""

import pytest

from app.schemas.air_quality import NAQICategory, PollutantCode
from app.services.naqi import (
    co_ug_to_mg,
    compute_naqi,
    compute_sub_index,
    estimate_pm25_naqi,
)


@pytest.mark.parametrize(
    ("code", "concentration", "expected_sub", "expected_cat"),
    [
        # PM2.5 boundaries
        ("pm2_5", 0.0, 0, "Good"),
        ("pm2_5", 30.0, 50, "Good"),
        ("pm2_5", 31.0, 52, "Satisfactory"),
        ("pm2_5", 60.0, 100, "Satisfactory"),
        ("pm2_5", 61.0, 103, "Moderately Polluted"),
        ("pm2_5", 90.0, 200, "Moderately Polluted"),
        ("pm2_5", 91.0, 203, "Poor"),
        ("pm2_5", 120.0, 300, "Poor"),
        ("pm2_5", 121.0, 301, "Very Poor"),
        ("pm2_5", 250.0, 400, "Very Poor"),
        ("pm2_5", 255.0, 404, "Severe"),
        ("pm2_5", 380.0, 500, "Severe"),
        # PM10 boundaries
        ("pm10", 0.0, 0, "Good"),
        ("pm10", 50.0, 50, "Good"),
        ("pm10", 51.0, 51, "Satisfactory"),
        ("pm10", 100.0, 100, "Satisfactory"),
        ("pm10", 250.0, 200, "Moderately Polluted"),
        ("pm10", 350.0, 300, "Poor"),
        ("pm10", 430.0, 400, "Very Poor"),
        ("pm10", 510.0, 500, "Severe"),
        # NO2 boundaries
        ("no2", 0.0, 0, "Good"),
        ("no2", 40.0, 50, "Good"),
        ("no2", 80.0, 100, "Satisfactory"),
        ("no2", 180.0, 200, "Moderately Polluted"),
        ("no2", 280.0, 300, "Poor"),
        ("no2", 400.0, 400, "Very Poor"),
        ("no2", 520.0, 500, "Severe"),
        # O3 boundaries
        ("o3", 0.0, 0, "Good"),
        ("o3", 50.0, 50, "Good"),
        ("o3", 100.0, 100, "Satisfactory"),
        ("o3", 168.0, 200, "Moderately Polluted"),
        ("o3", 208.0, 300, "Poor"),
        ("o3", 748.0, 400, "Very Poor"),
        ("o3", 1000.0, 500, "Severe"),
        # CO (mg/m3) boundaries
        ("co", 0.0, 0, "Good"),
        ("co", 1.0, 50, "Good"),
        ("co", 1.1, 55, "Satisfactory"),
        ("co", 2.0, 100, "Satisfactory"),
        ("co", 10.0, 200, "Moderately Polluted"),
        ("co", 17.0, 300, "Poor"),
        ("co", 34.0, 400, "Very Poor"),
        ("co", 51.0, 500, "Severe"),
        # SO2 boundaries
        ("so2", 0.0, 0, "Good"),
        ("so2", 40.0, 50, "Good"),
        ("so2", 80.0, 100, "Satisfactory"),
        ("so2", 380.0, 200, "Moderately Polluted"),
        ("so2", 800.0, 300, "Poor"),
        ("so2", 1600.0, 400, "Very Poor"),
        ("so2", 2400.0, 500, "Severe"),
    ],
)
def test_cpcb_sub_index_boundaries(
    code: PollutantCode,
    concentration: float,
    expected_sub: int,
    expected_cat: NAQICategory,
) -> None:
    sub = compute_sub_index(code, concentration)
    assert sub == expected_sub

    # Verify full compute_naqi classification when combined with two Good baseline pollutants
    baseline: dict[PollutantCode, float | None] = {
        "pm2_5": 10.0,
        "pm10": 20.0,
        "no2": 10.0,
        code: concentration,
    }
    res = compute_naqi(baseline)
    assert res.category == expected_cat


def test_co_ug_to_mg_conversion() -> None:
    assert co_ug_to_mg(None) is None
    assert co_ug_to_mg(1500.0) == 1.5
    assert co_ug_to_mg(0.0) == 0.0


def test_minimum_data_rule_insufficient_count() -> None:
    res = compute_naqi({"pm2_5": 45.0, "no2": 20.0})
    assert res.value is None
    assert res.display_value == "--"
    assert res.category == "Insufficient Data"
    assert res.dominant_pollutant is None


def test_minimum_data_rule_requires_pm25_or_pm10() -> None:
    # 3 gaseous pollutants without PM2.5 or PM10 must yield Insufficient Data
    res = compute_naqi({"no2": 50.0, "o3": 60.0, "so2": 30.0, "co": 1.2})
    assert res.value is None
    assert res.display_value == "--"
    assert res.category == "Insufficient Data"


def test_naqi_500_plus_cap_and_tie_breaking() -> None:
    res = compute_naqi(
        {
            "pm2_5": 450.0,  # > 380 -> sub_index > 500
            "pm10": 100.0,
            "no2": 40.0,
        }
    )
    assert res.value is not None
    assert res.value > 500
    assert res.display_value == "500+"
    assert res.category == "Severe"
    assert res.dominant_pollutant == "pm2_5"

    # Tie-breaking: PM2.5 and PM10 both at sub_index 100 -> pm2_5 wins deterministically
    tie_res = compute_naqi({"pm2_5": 60.0, "pm10": 100.0, "no2": 20.0})
    assert tie_res.value == 100
    assert tie_res.dominant_pollutant == "pm2_5"


def test_estimate_pm25_naqi_helper() -> None:
    assert estimate_pm25_naqi(None) is None
    assert estimate_pm25_naqi(-1.0) is None
    assert estimate_pm25_naqi(60.0) == 100
