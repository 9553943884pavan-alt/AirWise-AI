"""Allowlisted httpx client for Open-Meteo Air Quality, Weather Forecast, and Geocoding APIs."""

import asyncio
from typing import Any

import httpx

from app.core.errors import AppError
from app.core.logging import get_logger

AIR_QUALITY_URL = "https://air-quality-api.open-meteo.com/v1/air-quality"
WEATHER_FORECAST_URL = "https://api.open-meteo.com/v1/forecast"
GEOCODING_URL = "https://geocoding-api.open-meteo.com/v1/search"

ALLOWED_HOSTS = frozenset(
    {
        "air-quality-api.open-meteo.com",
        "api.open-meteo.com",
        "geocoding-api.open-meteo.com",
    }
)

OPEN_METEO_TIMEOUT = httpx.Timeout(10.0, connect=5.0)
OPEN_METEO_HEADERS = {
    "User-Agent": "AirWiseAI/1.0 (+https://github.com/9553943884pavan-alt/AirWise-AI)"
}
_TRANSIENT_5XX = frozenset({500, 502, 503, 504})
_logger = get_logger("airwise.open_meteo")


class OpenMeteoClient:
    """Async HTTP client strictly restricted to Open-Meteo allowlisted endpoints."""

    def __init__(self, http_client: httpx.AsyncClient | None = None) -> None:
        self._external_client = http_client

    async def _send_get(self, url: str, params: dict[str, Any]) -> httpx.Response:
        if self._external_client is not None:
            return await self._external_client.get(url, params=params, headers=OPEN_METEO_HEADERS)
        async with httpx.AsyncClient(
            timeout=OPEN_METEO_TIMEOUT,
            follow_redirects=False,
        ) as client:
            return await client.get(url, params=params, headers=OPEN_METEO_HEADERS)

    async def _get_json(self, url: str, params: dict[str, Any]) -> dict[str, Any]:
        parsed = httpx.URL(url)
        if parsed.scheme != "https" or parsed.host not in ALLOWED_HOSTS:
            raise AppError(
                status_code=500,
                title="Configuration Error",
                detail="Outbound request blocked by SSRF allowlist.",
                error_type="https://airwise.local/errors/ssrf-blocked",
            )

        for attempt in range(2):
            try:
                response = await self._send_get(url, params)
                if response.status_code == 429:
                    _logger.warning(
                        "open_meteo_rate_limited host=%s status=429",
                        parsed.host,
                        extra={"event": "open_meteo_error", "status": 429},
                    )
                    raise AppError(
                        status_code=503,
                        title="Service Unavailable",
                        detail="Upstream Open-Meteo rate limit reached from server IP.",
                        error_type="https://airwise.local/errors/upstream-rate-limited",
                    )
                if response.status_code in _TRANSIENT_5XX and attempt == 0:
                    await asyncio.sleep(0.3)
                    continue
                response.raise_for_status()
                data = response.json()
                if not isinstance(data, dict):
                    raise ValueError("Expected JSON object from Open-Meteo")
                return data
            except AppError:
                raise
            except httpx.TimeoutException as exc:
                _logger.warning(
                    "open_meteo_timeout host=%s",
                    parsed.host,
                    extra={"event": "open_meteo_error", "status": 503},
                )
                raise AppError(
                    status_code=503,
                    title="Service Unavailable",
                    detail="Open-Meteo air quality service timed out. Please try again.",
                    error_type="https://airwise.local/errors/upstream-timeout",
                ) from exc
            except httpx.TransportError as exc:
                if attempt == 0:
                    await asyncio.sleep(0.3)
                    continue
                _logger.warning(
                    "open_meteo_transport_error host=%s",
                    parsed.host,
                    extra={"event": "open_meteo_error", "status": 502},
                )
                raise AppError(
                    status_code=502,
                    title="Bad Gateway",
                    detail="Upstream Open-Meteo service returned an unexpected response.",
                    error_type="https://airwise.local/errors/upstream-error",
                ) from exc
            except (httpx.HTTPStatusError, ValueError) as exc:
                status = exc.response.status_code if isinstance(exc, httpx.HTTPStatusError) else 502
                _logger.warning(
                    "open_meteo_unexpected_response host=%s status=%s",
                    parsed.host,
                    status,
                    extra={"event": "open_meteo_error", "status": status},
                )
                raise AppError(
                    status_code=502,
                    title="Bad Gateway",
                    detail="Upstream Open-Meteo service returned an unexpected response.",
                    error_type="https://airwise.local/errors/upstream-error",
                ) from exc

        raise AppError(
            status_code=502,
            title="Bad Gateway",
            detail="Upstream Open-Meteo service returned an unexpected response.",
            error_type="https://airwise.local/errors/upstream-error",
        )

    async def fetch_air_quality(self, lat: float, lon: float) -> dict[str, Any]:
        """Fetch hourly CAMS air quality pollutants (past 24h + forecast)."""
        params = {
            "latitude": round(lat, 2),
            "longitude": round(lon, 2),
            "hourly": "pm2_5,pm10,nitrogen_dioxide,sulphur_dioxide,ozone,carbon_monoxide,us_aqi",
            "past_days": 1,
            "forecast_days": 2,
            "timezone": "auto",
            "domains": "cams_global",
        }
        return await self._get_json(AIR_QUALITY_URL, params)

    async def fetch_weather(self, lat: float, lon: float) -> dict[str, Any]:
        """Fetch current weather context for atmospheric dispersion notes."""
        params = {
            "latitude": round(lat, 2),
            "longitude": round(lon, 2),
            "current": "temperature_2m,relative_humidity_2m,wind_speed_10m",
            "timezone": "auto",
        }
        return await self._get_json(WEATHER_FORECAST_URL, params)

    async def search_geocode(self, query: str, count: int = 8) -> dict[str, Any]:
        """Search locations by city name."""
        params = {
            "name": query.strip(),
            "count": count,
            "language": "en",
            "format": "json",
        }
        return await self._get_json(GEOCODING_URL, params)
