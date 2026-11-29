"""API v1 router aggregation and shared route dependencies."""

from typing import Annotated

import httpx
from fastapi import APIRouter, Depends, Request

from app.adapters.gemini import GeminiAssistantAdapter
from app.adapters.open_meteo import OpenMeteoClient
from app.adapters.supabase_admin import SupabaseAdminClient
from app.config import Settings, get_settings
from app.services.air_quality import AirQualityService
from app.services.assistant import AssistantService

_gemini_adapter_cache: dict[str, GeminiAssistantAdapter] = {}


def clear_gemini_adapter_cache() -> None:
    """Clear cached singleton GeminiAssistantAdapter instances (intended for tests)."""
    _gemini_adapter_cache.clear()


def get_shared_http_client(request: Request) -> httpx.AsyncClient | None:
    """Retrieve lifespan-managed httpx.AsyncClient from app.state when available."""
    client = getattr(request.app.state, "http_client", None)
    return client if isinstance(client, httpx.AsyncClient) else None


def get_open_meteo_client(
    http_client: Annotated[httpx.AsyncClient | None, Depends(get_shared_http_client)],
) -> OpenMeteoClient:
    """Dependency provider for OpenMeteoClient (reuses app HTTP pool; overrideable in tests)."""
    return OpenMeteoClient(http_client=http_client)


def get_air_quality_service(
    client: Annotated[OpenMeteoClient, Depends(get_open_meteo_client)],
) -> AirQualityService:
    """Dependency provider for AirQualityService."""
    return AirQualityService(client=client)


def get_gemini_adapter(
    settings: Annotated[Settings, Depends(get_settings)],
) -> GeminiAssistantAdapter:
    """Return singleton GeminiAssistantAdapter so circuit breaker persists across requests."""
    key = settings.GEMINI_API_KEY
    adapter = _gemini_adapter_cache.get(key)
    if adapter is None:
        adapter = GeminiAssistantAdapter(settings=settings)
        _gemini_adapter_cache[key] = adapter
    return adapter


def get_assistant_service(
    settings: Annotated[Settings, Depends(get_settings)],
    adapter: Annotated[GeminiAssistantAdapter, Depends(get_gemini_adapter)],
) -> AssistantService:
    """Dependency provider for AssistantService."""
    return AssistantService(settings=settings, adapter=adapter)


def get_supabase_admin_client(
    settings: Annotated[Settings, Depends(get_settings)],
    http_client: Annotated[httpx.AsyncClient | None, Depends(get_shared_http_client)],
) -> SupabaseAdminClient:
    """Dependency provider for SupabaseAdminClient (reuses app HTTP pool; overrideable)."""
    return SupabaseAdminClient(settings=settings, http_client=http_client)


AirQualityServiceDep = Annotated[AirQualityService, Depends(get_air_quality_service)]
AssistantServiceDep = Annotated[AssistantService, Depends(get_assistant_service)]
SupabaseAdminDep = Annotated[SupabaseAdminClient, Depends(get_supabase_admin_client)]

__all__ = [
    "APIRouter",
    "AirQualityServiceDep",
    "AssistantServiceDep",
    "SupabaseAdminDep",
    "clear_gemini_adapter_cache",
    "get_air_quality_service",
    "get_assistant_service",
    "get_gemini_adapter",
    "get_open_meteo_client",
    "get_shared_http_client",
    "get_supabase_admin_client",
]
