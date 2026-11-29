"""Air quality, weather, and geocoding service with TTLCache and stale fallback."""

import asyncio
from datetime import UTC, datetime, timedelta, timezone
from typing import Any

from cachetools import LRUCache, TTLCache

from app.adapters.open_meteo import OpenMeteoClient
from app.core.errors import AppError
from app.schemas.air_quality import (
    AirQualityResponse,
    AirQualitySource,
    ForecastPoint,
    GeocodeResponse,
    GeocodeResult,
    LocationPoint,
    NAQIBlock,
    NAQICategory,
    PollutantCode,
    PollutantReading,
    WeatherContext,
)
from app.services.naqi import (
    METHOD_NOTE,
    POLLUTANT_METADATA,
    POLLUTANT_ORDER,
    co_ug_to_mg,
    compute_naqi,
    estimate_pm25_naqi,
)

OPEN_METEO_ATTRIBUTION = "Open-Meteo / Copernicus CAMS (CC BY 4.0)"

# In-process caches (no Redis required)
_aq_cache: TTLCache[tuple[float, float], AirQualityResponse] = TTLCache[
    tuple[float, float], AirQualityResponse
](maxsize=256, ttl=1800)
_stale_aq_cache: LRUCache[tuple[float, float], AirQualityResponse] = LRUCache[
    tuple[float, float], AirQualityResponse
](maxsize=256)
_weather_cache: TTLCache[tuple[float, float], WeatherContext] = TTLCache[
    tuple[float, float], WeatherContext
](maxsize=256, ttl=1800)
_geocode_cache: TTLCache[str, GeocodeResponse] = TTLCache[str, GeocodeResponse](
    maxsize=256, ttl=86400
)
_inflight_locks: dict[tuple[float, float], asyncio.Lock] = {}


def clear_air_quality_caches() -> None:
    """Clear all in-process air quality, weather, and geocode caches (for tests)."""
    _aq_cache.clear()
    _stale_aq_cache.clear()
    _weather_cache.clear()
    _geocode_cache.clear()
    _inflight_locks.clear()


def build_fallback_air_quality(
    lat: float,
    lon: float,
    *,
    pm25: float | None = None,
    naqi_val: int | None = None,
    category: NAQICategory | None = None,
) -> AirQualityResponse:
    """Build an honest fallback AirQualityResponse using client-supplied CAMS values or Unknown."""
    now_ist = datetime.now(timezone(timedelta(hours=5, minutes=30)))
    resolved_category: NAQICategory = category or "Insufficient Data"
    resolved_display = (
        (f"{naqi_val}+" if naqi_val is not None and naqi_val > 500 else str(naqi_val))
        if naqi_val is not None
        else "Insufficient Data"
    )
    pollutants: list[PollutantReading] = []
    for code in POLLUTANT_ORDER:
        name, unit, averaging, good_limit = POLLUTANT_METADATA[code]
        pollutants.append(
            PollutantReading(
                code=code,
                name=name,
                value=round(pm25, 2) if code == "pm2_5" and pm25 is not None else None,
                unit=unit,
                averaging="24h" if averaging == "24h" else "8h",
                cpcb_good_limit=good_limit,
            )
        )
    return AirQualityResponse(
        location=LocationPoint(lat=lat, lon=lon),
        naqi=NAQIBlock(
            value=naqi_val,
            display_value=resolved_display,
            category=resolved_category,
            dominant_pollutant="pm2_5" if pm25 is not None else None,
            sub_indices=[],
            method_note=METHOD_NOTE,
        ),
        pollutants=pollutants,
        us_aqi_reference=None,
        weather=WeatherContext(
            temperature_c=None,
            relative_humidity_pct=None,
            wind_speed_kmh=None,
            dispersion_note=_dispersion_note(None, None),
        ),
        forecast_24h=[],
        best_outdoor_window=None,
        data_time=now_ist,
        fetched_at=datetime.now(UTC),
        source=AirQualitySource(
            provider="Open-Meteo",
            model="Copernicus CAMS Global",
            resolution_km=45.0,
            attribution=OPEN_METEO_ATTRIBUTION,
        ),
        is_modelled=True,
        stale=True,
    )


def _parse_open_meteo_time(raw: str, utc_offset_seconds: int) -> datetime:
    tz = timezone(timedelta(seconds=utc_offset_seconds))
    parsed = datetime.fromisoformat(raw)
    if parsed.tzinfo is None:
        return parsed.replace(tzinfo=tz)
    return parsed


def _trailing_mean(series: list[Any], end_idx: int, window_hours: int) -> float | None:
    start_idx = max(0, end_idx - window_hours + 1)
    values = [
        float(v)
        for v in series[start_idx : end_idx + 1]
        if v is not None and isinstance(v, int | float)
    ]
    if not values:
        return None
    return sum(values) / len(values)


def _dispersion_note(
    wind_speed_kmh: float | None,
    humidity_pct: float | None,
) -> str:
    if wind_speed_kmh is None:
        return "Weather wind data unavailable; check local haze visibility before outdoor exertion."
    if wind_speed_kmh < 6.0:
        hum_note = (
            " High humidity may worsen haze."
            if humidity_pct is not None and humidity_pct >= 75.0
            else ""
        )
        return (
            f"Light winds ({wind_speed_kmh:.1f} km/h) limit pollutant dispersion; "
            f"smog tends to linger near ground level.{hum_note}"
        )
    if wind_speed_kmh <= 15.0:
        return (
            f"Moderate winds ({wind_speed_kmh:.1f} km/h) allow gradual mixing; "
            "midday hours usually disperse better than dawn or late evening."
        )
    return (
        f"Brisk winds ({wind_speed_kmh:.1f} km/h) support stronger atmospheric dispersion "
        "of stagnant particulates."
    )


def _find_best_outdoor_window(forecast: list[ForecastPoint]) -> str | None:
    if len(forecast) < 2:
        return None
    best_score: float | None = None
    best_pair: tuple[ForecastPoint, ForecastPoint] | None = None
    for idx in range(len(forecast) - 1):
        p1 = forecast[idx].pm2_5
        p2 = forecast[idx + 1].pm2_5
        if p1 is None or p2 is None:
            continue
        avg = (p1 + p2) / 2.0
        if best_score is None or avg < best_score:
            best_score = avg
            best_pair = (forecast[idx], forecast[idx + 1])

    if best_pair is None:
        return None
    start_dt = best_pair[0].time
    end_dt = best_pair[1].time + timedelta(hours=1)
    offset = start_dt.utcoffset()
    tz_label = "IST" if offset == timedelta(hours=5, minutes=30) else "local"
    return f"{start_dt.strftime('%H:%M')}–{end_dt.strftime('%H:%M')} {tz_label}"


class AirQualityService:
    """Fetches, averages, computes CPCB NAQI, and caches modelled air quality."""

    def __init__(self, client: OpenMeteoClient | None = None) -> None:
        self.client = client or OpenMeteoClient()

    async def geocode(self, query: str) -> GeocodeResponse:
        normalized = " ".join(query.strip().lower().split())
        cached = _geocode_cache.get(normalized)
        if cached is not None:
            return cached

        raw = await self.client.search_geocode(query.strip())
        results: list[GeocodeResult] = []
        for item in raw.get("results") or []:
            if not isinstance(item, dict):
                continue
            lat = item.get("latitude")
            lon = item.get("longitude")
            name = item.get("name")
            if lat is None or lon is None or not name:
                continue
            results.append(
                GeocodeResult(
                    name=str(name),
                    admin1=str(item["admin1"]) if item.get("admin1") else None,
                    country=str(item.get("country") or "Unknown"),
                    lat=round(float(lat), 2),
                    lon=round(float(lon), 2),
                )
            )
        response = GeocodeResponse(results=results, attribution=OPEN_METEO_ATTRIBUTION)
        _geocode_cache[normalized] = response
        return response

    async def get_air_quality(self, lat: float, lon: float) -> AirQualityResponse:
        key = (round(lat, 2), round(lon, 2))
        cached = _aq_cache.get(key)
        if cached is not None:
            return cached

        lock = _inflight_locks.setdefault(key, asyncio.Lock())
        async with lock:
            cached = _aq_cache.get(key)
            if cached is not None:
                return cached
            try:
                aq_raw, weather_ctx = await self._fetch_aq_and_weather(key[0], key[1])
                response = self._build_response(key[0], key[1], aq_raw, weather_ctx)
                _aq_cache[key] = response
                _stale_aq_cache[key] = response
                return response
            except AppError:
                stale = _stale_aq_cache.get(key)
                if stale is not None:
                    return stale.model_copy(update={"stale": True})
                raise

    async def _fetch_aq_and_weather(
        self, lat: float, lon: float
    ) -> tuple[dict[str, Any], WeatherContext]:
        key = (lat, lon)
        cached_weather = _weather_cache.get(key)

        if cached_weather is not None:
            aq_raw = await self.client.fetch_air_quality(lat, lon)
            return aq_raw, cached_weather

        aq_task = self.client.fetch_air_quality(lat, lon)
        weather_task = self.client.fetch_weather(lat, lon)
        gathered = await asyncio.gather(aq_task, weather_task, return_exceptions=True)
        aq_res: dict[str, Any] | BaseException = gathered[0]
        weather_res: dict[str, Any] | BaseException = gathered[1]

        if isinstance(aq_res, BaseException):
            if isinstance(aq_res, AppError):
                raise aq_res
            raise AppError(
                status_code=502,
                title="Bad Gateway",
                detail="Failed to fetch upstream air quality data.",
                error_type="https://airwise.local/errors/upstream-error",
            )

        if isinstance(weather_res, BaseException) or not isinstance(weather_res, dict):
            weather_ctx = WeatherContext(
                temperature_c=None,
                relative_humidity_pct=None,
                wind_speed_kmh=None,
                dispersion_note=_dispersion_note(None, None),
            )
        else:
            current = weather_res.get("current") or {}
            temp = current.get("temperature_2m")
            hum = current.get("relative_humidity_2m")
            wind = current.get("wind_speed_10m")
            wind_val = float(wind) if isinstance(wind, int | float) else None
            hum_val = float(hum) if isinstance(hum, int | float) else None
            temp_val = float(temp) if isinstance(temp, int | float) else None
            weather_ctx = WeatherContext(
                temperature_c=temp_val,
                relative_humidity_pct=hum_val,
                wind_speed_kmh=wind_val,
                dispersion_note=_dispersion_note(wind_val, hum_val),
            )
            _weather_cache[key] = weather_ctx

        return aq_res, weather_ctx

    def _build_response(
        self,
        lat: float,
        lon: float,
        aq_raw: dict[str, Any],
        weather_ctx: WeatherContext,
    ) -> AirQualityResponse:
        hourly = aq_raw.get("hourly") or {}
        times_raw = hourly.get("time") or []
        if not isinstance(times_raw, list) or not times_raw:
            raise AppError(
                status_code=502,
                title="Bad Gateway",
                detail="Open-Meteo returned empty hourly air quality series.",
                error_type="https://airwise.local/errors/upstream-empty",
            )

        utc_offset = int(aq_raw.get("utc_offset_seconds") or 19800)
        parsed_times = [_parse_open_meteo_time(str(t), utc_offset) for t in times_raw]

        now_in_zone = datetime.now(timezone(timedelta(seconds=utc_offset)))
        current_idx = 0
        past_indices = [i for i, dt in enumerate(parsed_times) if dt <= now_in_zone]
        if past_indices:
            current_idx = past_indices[-1]
        elif len(parsed_times) >= 24:
            current_idx = 23
        else:
            current_idx = len(parsed_times) - 1

        pm25_series = hourly.get("pm2_5") or []
        pm10_series = hourly.get("pm10") or []
        no2_series = hourly.get("nitrogen_dioxide") or []
        so2_series = hourly.get("sulphur_dioxide") or []
        o3_series = hourly.get("ozone") or []
        co_series = hourly.get("carbon_monoxide") or []
        us_aqi_series = hourly.get("us_aqi") or []

        concentrations: dict[PollutantCode, float | None] = {
            "pm2_5": _trailing_mean(pm25_series, current_idx, 24),
            "pm10": _trailing_mean(pm10_series, current_idx, 24),
            "no2": _trailing_mean(no2_series, current_idx, 24),
            "so2": _trailing_mean(so2_series, current_idx, 24),
            "o3": _trailing_mean(o3_series, current_idx, 8),
            "co": co_ug_to_mg(_trailing_mean(co_series, current_idx, 8)),
        }

        naqi_result = compute_naqi(concentrations)
        pollutants: list[PollutantReading] = []
        for code in POLLUTANT_ORDER:
            name, unit, averaging, good_limit = POLLUTANT_METADATA[code]
            raw_val = concentrations[code]
            pollutants.append(
                PollutantReading(
                    code=code,
                    name=name,
                    value=round(raw_val, 2) if raw_val is not None else None,
                    unit=unit,
                    averaging="24h" if averaging == "24h" else "8h",
                    cpcb_good_limit=good_limit,
                )
            )

        us_aqi_val: int | None = None
        if current_idx < len(us_aqi_series) and isinstance(us_aqi_series[current_idx], int | float):
            us_aqi_val = int(round(float(us_aqi_series[current_idx])))

        # Build 24h forecast forward from current_idx, or trailing 24h if at end of series
        forecast_indices = list(range(current_idx + 1, min(len(parsed_times), current_idx + 25)))
        if not forecast_indices:
            start_fb = max(0, current_idx - 23)
            forecast_indices = list(range(start_fb, current_idx + 1))

        forecast_24h: list[ForecastPoint] = []
        for idx in forecast_indices:
            pm_val = (
                round(float(pm25_series[idx]), 1)
                if idx < len(pm25_series) and isinstance(pm25_series[idx], int | float)
                else None
            )
            forecast_24h.append(
                ForecastPoint(
                    time=parsed_times[idx],
                    pm2_5=pm_val,
                    naqi_estimate=estimate_pm25_naqi(pm_val),
                )
            )

        return AirQualityResponse(
            location=LocationPoint(lat=lat, lon=lon),
            naqi=NAQIBlock(
                value=naqi_result.value,
                display_value=naqi_result.display_value,
                category=naqi_result.category,
                dominant_pollutant=naqi_result.dominant_pollutant,
                sub_indices=naqi_result.sub_indices,
                method_note=naqi_result.method_note,
            ),
            pollutants=pollutants,
            us_aqi_reference=us_aqi_val,
            weather=weather_ctx,
            forecast_24h=forecast_24h,
            best_outdoor_window=_find_best_outdoor_window(forecast_24h),
            data_time=parsed_times[current_idx],
            fetched_at=datetime.now(UTC),
            source=AirQualitySource(
                provider="Open-Meteo",
                model="Copernicus CAMS Global",
                resolution_km=45.0,
                attribution=OPEN_METEO_ATTRIBUTION,
            ),
            is_modelled=True,
            stale=False,
        )
