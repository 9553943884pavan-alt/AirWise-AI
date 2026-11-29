"""Account profile, checklist, and saved recommendation schemas."""

from datetime import date, datetime
from typing import Literal
from uuid import UUID

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    StrictBool,
    StrictStr,
    field_validator,
    model_validator,
)

from app.schemas.guidance import RecommendationCategory

CommuteMode = Literal["walk", "cycle", "bus", "metro", "auto_rickshaw", "two_wheeler", "car", "wfh"]
ActivityLevel = Literal["low", "moderate", "high"]
CookingFuel = Literal["lpg", "png", "electric", "biomass", "other"]
SensitiveGroup = Literal["asthma", "copd", "heart", "pregnancy", "none"]


class ProfileUpsertRequest(BaseModel):
    """Request body for PUT /api/v1/me/profile."""

    model_config = ConfigDict(
        json_schema_extra={
            "if": {
                "properties": {"health_data_consent": {"const": False}},
            },
            "then": {
                "properties": {
                    "sensitive_groups": {
                        "type": "array",
                        "items": {"const": "none"},
                        "minItems": 1,
                    }
                }
            },
        },
    )

    display_name: StrictStr | None = Field(default=None, max_length=60)
    city_label: StrictStr | None = Field(default=None, max_length=80)
    home_lat: float | None = Field(default=None, ge=-90, le=90)
    home_lon: float | None = Field(default=None, ge=-180, le=180)
    household_size: int = Field(default=1, ge=1, le=20)
    has_children: StrictBool = False
    has_elderly: StrictBool = False
    sensitive_groups: list[SensitiveGroup] = Field(default=["none"], min_length=1)
    health_data_consent: StrictBool = False
    commute_mode: CommuteMode = "metro"
    commute_minutes: int = Field(default=30, ge=0, le=360)
    outdoor_activity: ActivityLevel = "moderate"
    has_air_purifier: StrictBool = False
    cooking_fuel: CookingFuel = "lpg"
    smoking_indoors: StrictBool = False

    @field_validator("home_lat", "home_lon", "household_size", "commute_minutes", mode="before")
    @classmethod
    def reject_non_numeric_primitives(cls, value: object) -> object:
        if isinstance(value, (bool, str)):
            raise ValueError("Numeric field must be a JSON number.")
        return value

    @field_validator("home_lat", "home_lon")
    @classmethod
    def round_optional_coords(cls, value: float | None) -> float | None:
        return round(float(value), 2) if value is not None else None

    @field_validator("sensitive_groups")
    @classmethod
    def normalize_sensitive_groups(cls, values: list[SensitiveGroup]) -> list[SensitiveGroup]:
        deduped: list[SensitiveGroup] = list(dict.fromkeys(values))
        if len(deduped) > 1 and "none" in deduped:
            return [item for item in deduped if item != "none"]
        return deduped

    @model_validator(mode="after")
    def enforce_health_consent(self) -> "ProfileUpsertRequest":
        if not self.health_data_consent and self.sensitive_groups != ["none"]:
            raise ValueError(
                "health_data_consent must be true before storing sensitive health groups."
            )
        return self


class ProfileResponse(ProfileUpsertRequest):
    """Response for GET and PUT /api/v1/me/profile."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    created_at: datetime
    updated_at: datetime


class ChecklistCreateRequest(BaseModel):
    """Request body for POST /api/v1/me/checklist."""

    recommendation_id: str = Field(min_length=1, max_length=64)
    title: str = Field(min_length=1, max_length=140)
    category: RecommendationCategory
    for_date: date | None = None


class ChecklistUpdateRequest(BaseModel):
    """Request body for PATCH /api/v1/me/checklist/{id}."""

    completed: bool


class ChecklistItemResponse(BaseModel):
    """Checklist item representation."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    recommendation_id: str
    title: str
    category: RecommendationCategory
    for_date: date
    completed_at: datetime | None
    created_at: datetime


class ChecklistListResponse(BaseModel):
    """Response for GET /api/v1/me/checklist."""

    for_date: date
    items: list[ChecklistItemResponse]


class SavedRecommendationCreateRequest(BaseModel):
    """Request body for POST /api/v1/me/saved."""

    recommendation_id: str = Field(min_length=1, max_length=64)
    note: str | None = Field(default=None, max_length=280)


class SavedRecommendationResponse(BaseModel):
    """Saved recommendation item."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    recommendation_id: str
    note: str | None
    created_at: datetime


class SavedRecommendationListResponse(BaseModel):
    """Response for GET /api/v1/me/saved."""

    items: list[SavedRecommendationResponse]
