"""Guidance endpoints: GET /recommendations, POST /assistant/chat, POST /impact/estimate."""

from typing import Annotated, Any

from fastapi import APIRouter, Query, Request

from app.api.v1 import AirQualityServiceDep, AssistantServiceDep
from app.core.errors import AppError
from app.core.rate_limit import limiter
from app.core.security import CurrentUserDep, OptionalUserDep
from app.db.repositories import AssistantUsageRepository, ProfileRepository
from app.db.session import DbSessionDep
from app.schemas.air_quality import NAQICategory
from app.schemas.common import problem_response_doc
from app.schemas.guidance import (
    AssistantChatRequest,
    AssistantChatResponse,
    ImpactEstimateRequest,
    ImpactEstimateResponse,
    RecommendationsResponse,
)
from app.services.air_quality import build_fallback_air_quality
from app.services.impact import compute_impact_estimate
from app.services.recommendations import ProfileContext, build_recommendations

_GUIDANCE_RESPONSES: dict[int | str, dict[str, Any]] = {
    400: problem_response_doc("Malformed JSON or request body."),
    401: problem_response_doc("Authentication required or token invalid."),
    405: problem_response_doc("Method not allowed."),
    413: problem_response_doc("Request payload too large."),
    422: problem_response_doc("Validation error."),
    429: problem_response_doc("Rate limit or daily assistant quota exceeded."),
    502: problem_response_doc("Upstream provider error."),
    503: problem_response_doc("Upstream service temporarily unavailable."),
}

router = APIRouter(tags=["Guidance"], responses=_GUIDANCE_RESPONSES)


async def _load_profile_context(
    session: DbSessionDep,
    user_id: str | None,
) -> tuple[ProfileContext, str | None, bool]:
    if user_id is None:
        return ProfileContext(), None, False
    from uuid import UUID

    repo = ProfileRepository(session)
    profile = await repo.get_by_user_id(UUID(user_id))
    if profile is None:
        return ProfileContext(), None, False

    ctx = ProfileContext(
        household_size=profile.household_size,
        has_children=profile.has_children,
        has_elderly=profile.has_elderly,
        sensitive_groups=tuple(profile.sensitive_groups),
        commute_mode=profile.commute_mode,
        commute_minutes=profile.commute_minutes,
        outdoor_activity=profile.outdoor_activity,
        has_air_purifier=profile.has_air_purifier,
        cooking_fuel=profile.cooking_fuel,
        smoking_indoors=profile.smoking_indoors,
    )
    return ctx, profile.city_label, True


@router.get("/recommendations", operation_id="getRecommendations")
@limiter.limit("60/minute")
async def get_recommendations(
    request: Request,
    aq_service: AirQualityServiceDep,
    session: DbSessionDep,
    user: OptionalUserDep,
    lat: Annotated[float, Query(ge=-90.0, le=90.0)],
    lon: Annotated[float, Query(ge=-180.0, le=180.0)],
    naqi_category: Annotated[NAQICategory | None, Query()] = None,
    dominant_pollutant: Annotated[str | None, Query(max_length=24)] = None,
) -> RecommendationsResponse:
    """Return personalized (if authenticated) or generic deterministic recommendations."""
    resolved_category: NAQICategory = naqi_category or "Insufficient Data"
    resolved_dominant = dominant_pollutant
    try:
        aq = await aq_service.get_air_quality(lat=lat, lon=lon)
        resolved_category = aq.naqi.category
        resolved_dominant = aq.naqi.dominant_pollutant
    except AppError:
        pass
    user_id = str(user.sub) if user is not None else None
    profile_ctx, _, personalized = await _load_profile_context(session, user_id)
    return build_recommendations(
        naqi_category=resolved_category,
        dominant_pollutant=resolved_dominant,
        profile=profile_ctx,
        personalized=personalized,
    )


@router.post("/assistant/chat", operation_id="postAssistantChat")
@limiter.limit("5/minute")
async def post_assistant_chat(
    request: Request,
    body: AssistantChatRequest,
    user: CurrentUserDep,
    session: DbSessionDep,
    aq_service: AirQualityServiceDep,
    assistant_service: AssistantServiceDep,
) -> AssistantChatResponse:
    """Ask the grounded GenAI air quality assistant (with deterministic fallback)."""
    try:
        aq = await aq_service.get_air_quality(lat=body.lat, lon=body.lon)
    except AppError:
        aq = build_fallback_air_quality(
            lat=body.lat,
            lon=body.lon,
            pm25=body.fallback_pm25,
            naqi_val=body.fallback_naqi,
            category=body.fallback_category,
        )
    profile_ctx, city_label, _ = await _load_profile_context(session, str(user.sub))
    usage_repo = AssistantUsageRepository(session)
    return await assistant_service.ask(
        user_id_str=str(user.sub),
        usage_repo=usage_repo,
        message=body.message,
        lat=body.lat,
        lon=body.lon,
        aq=aq,
        profile=profile_ctx,
        city_label=city_label,
    )


@router.post("/impact/estimate", operation_id="postImpactEstimate")
@limiter.limit("30/minute")
async def post_impact_estimate(
    request: Request,
    body: ImpactEstimateRequest,
    user: CurrentUserDep,
    aq_service: AirQualityServiceDep,
) -> ImpactEstimateResponse:
    """Compare personal inhaled exposure separately from avoided commute emissions."""
    try:
        aq = await aq_service.get_air_quality(lat=body.lat, lon=body.lon)
    except AppError:
        if body.fallback_pm25 is None:
            raise
        aq = build_fallback_air_quality(
            lat=body.lat,
            lon=body.lon,
            pm25=body.fallback_pm25,
            naqi_val=body.fallback_naqi,
            category=body.fallback_category,
        )
    pm25_reading = next((p.value for p in aq.pollutants if p.code == "pm2_5"), None)
    return compute_impact_estimate(
        scenarios=body.scenarios,
        ambient_pm25=pm25_reading,
        data_time=aq.data_time,
    )
