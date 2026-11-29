"""Air quality and geocoding endpoints: GET /geocode and GET /air-quality."""

from typing import Annotated, Any

from fastapi import APIRouter, Query, Request

from app.api.v1 import AirQualityServiceDep
from app.core.rate_limit import limiter
from app.schemas.air_quality import AirQualityResponse, GeocodeResponse
from app.schemas.common import problem_response_doc

_AIR_QUALITY_RESPONSES: dict[int | str, dict[str, Any]] = {
    400: problem_response_doc("Malformed request."),
    405: problem_response_doc("Method not allowed."),
    422: problem_response_doc("Validation error."),
    429: problem_response_doc("Rate limit exceeded."),
    502: problem_response_doc("Upstream provider returned invalid data."),
    503: problem_response_doc("Upstream air quality provider unavailable."),
}

router = APIRouter(tags=["AirQuality"], responses=_AIR_QUALITY_RESPONSES)


@router.get("/geocode", operation_id="searchGeocode")
@limiter.limit("60/minute")
async def search_geocode(
    request: Request,
    service: AirQualityServiceDep,
    q: Annotated[str, Query(min_length=2, max_length=80)],
) -> GeocodeResponse:
    """Search cities to obtain 2-decimal-place rounded coordinates."""
    return await service.geocode(q)


@router.get("/air-quality", operation_id="getAirQuality")
@limiter.limit("60/minute")
async def get_air_quality(
    request: Request,
    service: AirQualityServiceDep,
    lat: Annotated[float, Query(ge=-90.0, le=90.0)],
    lon: Annotated[float, Query(ge=-180.0, le=180.0)],
) -> AirQualityResponse:
    """Fetch modelled CAMS air quality, weather, forecast, and CPCB NAQI."""
    return await service.get_air_quality(lat=lat, lon=lon)
