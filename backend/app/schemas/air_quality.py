"""Air quality, NAQI, weather, and geocoding schemas."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, field_validator

NAQICategory = Literal[
    "Good",
    "Satisfactory",
    "Moderately Polluted",
    "Poor",
    "Very Poor",
    "Severe",
    "Insufficient Data",
]

PollutantCode = Literal["pm2_5", "pm10", "no2", "o3", "co", "so2"]
AveragingPeriod = Literal["24h", "8h"]


class GeocodeResult(BaseModel):
    """Single geocoding match with rounded coordinates."""

    name: str
    admin1: str | None = None
    country: str
    lat: float
    lon: float

    @field_validator("lat", "lon", mode="before")
    @classmethod
    def round_coords(cls, value: float) -> float:
        return round(float(value), 2)


class GeocodeResponse(BaseModel):
    """Response for GET /api/v1/geocode."""

    results: list[GeocodeResult]
    attribution: str


class LocationPoint(BaseModel):
    """Rounded geographic coordinates."""

    lat: float
    lon: float

    @field_validator("lat", "lon", mode="before")
    @classmethod
    def round_coords(cls, value: float) -> float:
        return round(float(value), 2)


class PollutantSubIndex(BaseModel):
    """Per-pollutant CPCB NAQI sub-index result."""

    code: PollutantCode
    sub_index: int | None = None
    concentration: float | None = None
    unit: str
    averaging: AveragingPeriod


class PollutantReading(BaseModel):
    """Averaged pollutant concentration with CPCB Good upper limit."""

    code: PollutantCode
    name: str
    value: float | None = None
    unit: str
    averaging: AveragingPeriod
    cpcb_good_limit: float


class NAQIBlock(BaseModel):
    """CPCB National Air Quality Index computation block."""

    value: int | None = None
    display_value: str
    category: NAQICategory
    dominant_pollutant: str | None = None
    sub_indices: list[PollutantSubIndex]
    method_note: str


class WeatherContext(BaseModel):
    """Weather and atmospheric dispersion context."""

    temperature_c: float | None = None
    relative_humidity_pct: float | None = None
    wind_speed_kmh: float | None = None
    dispersion_note: str


class ForecastPoint(BaseModel):
    """Hourly 24h forecast point."""

    time: datetime
    pm2_5: float | None = None
    naqi_estimate: int | None = None


class AirQualitySource(BaseModel):
    """Upstream model attribution metadata."""

    provider: str
    model: str
    resolution_km: float
    attribution: str


class AirQualityResponse(BaseModel):
    """Response for GET /api/v1/air-quality."""

    location: LocationPoint
    naqi: NAQIBlock
    pollutants: list[PollutantReading]
    us_aqi_reference: int | None = None
    weather: WeatherContext
    forecast_24h: list[ForecastPoint]
    best_outdoor_window: str | None = None
    data_time: datetime
    fetched_at: datetime
    source: AirQualitySource
    is_modelled: Literal[True] = True
    stale: bool
