"""System endpoints: GET /health and GET /config."""

from datetime import UTC, datetime
from typing import Annotated, Any

from fastapi import APIRouter, Depends, Request

from app.config import Settings, get_settings
from app.core.rate_limit import limiter
from app.schemas.common import ConfigResponse, HealthResponse, problem_response_doc

_SYSTEM_RESPONSES: dict[int | str, dict[str, Any]] = {
    405: problem_response_doc("Method not allowed."),
    429: problem_response_doc("Rate limit exceeded."),
}

router = APIRouter(tags=["System"], responses=_SYSTEM_RESPONSES)


@router.get("/health", operation_id="getHealth")
@limiter.limit("60/minute")
async def get_health(
    request: Request,
    settings: Annotated[Settings, Depends(get_settings)],
) -> HealthResponse:
    """Return service health status and version."""
    return HealthResponse(
        status="ok",
        version=settings.APP_VERSION,
        timestamp=datetime.now(UTC),
    )


@router.get("/config", operation_id="getPublicConfig")
@limiter.limit("60/minute")
async def get_public_config(
    request: Request,
    settings: Annotated[Settings, Depends(get_settings)],
) -> ConfigResponse:
    """Expose non-secret public Supabase configuration for SPA auth bootstrap."""
    return ConfigResponse(
        supabase_url=settings.SUPABASE_URL,
        supabase_publishable_key=settings.SUPABASE_PUBLISHABLE_KEY,
        environment=settings.ENVIRONMENT,
    )
