"""Recommendations, grounded GenAI assistant, and impact estimate schemas."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field, field_validator

from app.schemas.air_quality import NAQICategory

RecommendationCategory = Literal["routine", "indoor", "transport", "health", "sustainable"]
TimeBlock = Literal["morning", "midday", "evening", "commute", "anytime"]
EvidenceLevel = Literal["established", "observational", "practical_guidance"]


class RecommendationItem(BaseModel):
    """Single source-cited actionable recommendation."""

    id: str
    category: RecommendationCategory
    title: str
    body: str
    time_block: TimeBlock | None = None
    exposure_effect: str
    emission_effect: str
    evidence_level: EvidenceLevel
    source_ids: list[str]


class RecommendationsBasis(BaseModel):
    """Metadata describing how recommendations were generated."""

    naqi_category: NAQICategory
    personalized: bool


class RecommendationsResponse(BaseModel):
    """Response for GET /api/v1/recommendations."""

    routine: list[RecommendationItem]
    indoor: list[RecommendationItem]
    transport: list[RecommendationItem]
    health: list[RecommendationItem]
    generated_at: datetime
    basis: RecommendationsBasis


class AssistantChatRequest(BaseModel):
    """Request for POST /api/v1/assistant/chat."""

    message: str = Field(min_length=2, max_length=500)
    lat: float = Field(ge=-90, le=90)
    lon: float = Field(ge=-180, le=180)
    fallback_pm25: float | None = Field(default=None, ge=0, le=2000)
    fallback_naqi: int | None = Field(default=None, ge=0, le=1000)
    fallback_category: NAQICategory | None = None

    @field_validator("message")
    @classmethod
    def strip_message(cls, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise ValueError("Message must contain at least 2 non-whitespace characters.")
        return cleaned

    @field_validator("lat", "lon", mode="before")
    @classmethod
    def round_coords(cls, value: float) -> float:
        if isinstance(value, bool):
            raise ValueError("Coordinate must be a number, not a boolean.")
        return round(float(value), 2)


class AssistantActionItem(BaseModel):
    """Grounded recommendation selected for the user's question."""

    recommendation: RecommendationItem
    why_now: str


class AssistantChatResponse(BaseModel):
    """Response for POST /api/v1/assistant/chat."""

    summary: str
    actions: list[AssistantActionItem]
    caveats: list[str]
    out_of_scope: bool
    source: Literal["gemini", "rules_fallback"]
    data_time: datetime
    disclaimer: str


class ImpactScenarioInput(BaseModel):
    """Single activity/commute scenario for exposure vs emissions comparison."""

    activity: Literal["rest", "light_walk", "brisk_exercise", "commute"]
    minutes: int = Field(ge=1, le=720)
    setting: Literal["outdoor", "indoor_standard", "indoor_purifier", "mask_n95"]
    mode: Literal["walk", "cycle", "bus", "metro", "auto_rickshaw", "two_wheeler", "car"] | None = (
        None
    )
    km: float | None = Field(default=None, ge=0, le=500)


class ImpactEstimateRequest(BaseModel):
    """Request for POST /api/v1/impact/estimate."""

    scenarios: list[ImpactScenarioInput] = Field(min_length=1, max_length=6)
    lat: float = Field(ge=-90, le=90)
    lon: float = Field(ge=-180, le=180)
    fallback_pm25: float | None = Field(default=None, ge=0, le=2000)
    fallback_naqi: int | None = Field(default=None, ge=0, le=1000)
    fallback_category: NAQICategory | None = None

    @field_validator("lat", "lon", mode="before")
    @classmethod
    def round_coords(cls, value: float) -> float:
        if isinstance(value, bool):
            raise ValueError("Coordinate must be a number, not a boolean.")
        return round(float(value), 2)


class DoseRange(BaseModel):
    """Low/high uncertainty interval for inhaled PM2.5 dose (µg)."""

    low: float
    high: float


class ExposureEstimate(BaseModel):
    """Personal inhaled PM2.5 exposure estimate for a single scenario."""

    scenario_label: str
    dose_ug_estimate: float
    range_ug: DoseRange
    assumptions: list[str]
    source_ids: list[str]


class EmissionEstimate(BaseModel):
    """Environmental CO2 emissions estimate for a commute mode and distance."""

    mode: str
    km: float
    co2_kg_estimate: float
    pm_nox_note: str
    factor_source: str


class ImpactLabels(BaseModel):
    """Mandatory transparency and scientific separation labels."""

    estimate_badge: str
    separation_note: str


class ImpactEstimateResponse(BaseModel):
    """Response for POST /api/v1/impact/estimate."""

    exposure: list[ExposureEstimate]
    emissions: list[EmissionEstimate]
    labels: ImpactLabels
    data_time: datetime
