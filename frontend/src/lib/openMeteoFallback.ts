import type {
  AirQualityResponse,
  ForecastPoint,
  GeocodeResponse,
  GeocodeResult,
  NAQICategory,
  PollutantCode,
  PollutantReading,
  PollutantSubIndex,
} from './types';

type WeatherBlock = AirQualityResponse['weather'];

const OPEN_METEO_ATTRIBUTION = 'Open-Meteo / Copernicus CAMS (CC BY 4.0)';
const METHOD_NOTE =
  'Computed from Copernicus CAMS modelled data; approximates CPCB NAQI (2014) method';

type BreakpointRow = readonly [number, number, number, number];

const BREAKPOINTS: Record<PollutantCode, readonly BreakpointRow[]> = {
  pm10: [
    [0, 50, 0, 50],
    [50, 100, 50, 100],
    [100, 250, 100, 200],
    [250, 350, 200, 300],
    [350, 430, 300, 400],
    [430, 510, 400, 500],
  ],
  pm2_5: [
    [0, 30, 0, 50],
    [30, 60, 50, 100],
    [60, 90, 100, 200],
    [90, 120, 200, 300],
    [120, 250, 300, 400],
    [250, 380, 400, 500],
  ],
  no2: [
    [0, 40, 0, 50],
    [40, 80, 50, 100],
    [80, 180, 100, 200],
    [180, 280, 200, 300],
    [280, 400, 300, 400],
    [400, 520, 400, 500],
  ],
  o3: [
    [0, 50, 0, 50],
    [50, 100, 50, 100],
    [100, 168, 100, 200],
    [168, 208, 200, 300],
    [208, 748, 300, 400],
    [748, 1000, 400, 500],
  ],
  co: [
    [0, 1, 0, 50],
    [1, 2, 50, 100],
    [2, 10, 100, 200],
    [10, 17, 200, 300],
    [17, 34, 300, 400],
    [34, 51, 400, 500],
  ],
  so2: [
    [0, 40, 0, 50],
    [40, 80, 50, 100],
    [80, 380, 100, 200],
    [380, 800, 200, 300],
    [800, 1600, 300, 400],
    [1600, 2400, 400, 500],
  ],
};

const POLLUTANT_META: Record<
  PollutantCode,
  { name: string; unit: string; averaging: '24h' | '8h'; goodLimit: number }
> = {
  pm2_5: { name: 'PM2.5', unit: 'µg/m³', averaging: '24h', goodLimit: 30 },
  pm10: { name: 'PM10', unit: 'µg/m³', averaging: '24h', goodLimit: 50 },
  no2: { name: 'NO₂', unit: 'µg/m³', averaging: '24h', goodLimit: 40 },
  o3: { name: 'O₃', unit: 'µg/m³', averaging: '8h', goodLimit: 50 },
  co: { name: 'CO', unit: 'mg/m³', averaging: '8h', goodLimit: 1 },
  so2: { name: 'SO₂', unit: 'µg/m³', averaging: '24h', goodLimit: 40 },
};

const POLLUTANT_ORDER: readonly PollutantCode[] = [
  'pm2_5',
  'pm10',
  'no2',
  'o3',
  'co',
  'so2',
];

function computeSubIndex(
  code: PollutantCode,
  concentration: number | null,
): number | null {
  if (concentration === null || concentration < 0) return null;
  const rows = BREAKPOINTS[code];
  for (const [bLo, bHi, iLo, iHi] of rows) {
    if (concentration <= bHi) {
      return Math.round(((iHi - iLo) / (bHi - bLo)) * (concentration - bLo) + iLo);
    }
  }
  const lastRow = rows[rows.length - 1];
  if (!lastRow) return null;
  const [bLo, bHi, iLo, iHi] = lastRow;
  return Math.round(((iHi - iLo) / (bHi - bLo)) * (concentration - bLo) + iLo);
}

function classifyNaqi(value: number | null): NAQICategory {
  if (value === null) return 'Insufficient Data';
  if (value <= 50) return 'Good';
  if (value <= 100) return 'Satisfactory';
  if (value <= 200) return 'Moderately Polluted';
  if (value <= 300) return 'Poor';
  if (value <= 400) return 'Very Poor';
  return 'Severe';
}

function trailingMean(
  series: ReadonlyArray<number | null | undefined> | undefined,
  endIdx: number,
  windowHours: number,
): number | null {
  if (!series || series.length === 0) return null;
  const startIdx = Math.max(0, endIdx - windowHours + 1);
  const vals: number[] = [];
  for (let i = startIdx; i <= Math.min(endIdx, series.length - 1); i += 1) {
    const v = series[i];
    if (typeof v === 'number' && Number.isFinite(v)) vals.push(v);
  }
  if (vals.length === 0) return null;
  return vals.reduce((acc, v) => acc + v, 0) / vals.length;
}

function formatOffsetIso(rawTime: string, utcOffsetSeconds: number): string {
  if (rawTime.endsWith('Z') || /[+-]\d{2}:\d{2}$/.test(rawTime)) return rawTime;
  const totalMins = Math.round(utcOffsetSeconds / 60);
  const sign = totalMins >= 0 ? '+' : '-';
  const absMins = Math.abs(totalMins);
  const hh = String(Math.floor(absMins / 60)).padStart(2, '0');
  const mm = String(absMins % 60).padStart(2, '0');
  return `${rawTime}:00${sign}${hh}:${mm}`.replace(':00:00', ':00');
}

function buildDispersionNote(
  windSpeedKmh: number | null,
  humidityPct: number | null,
): string {
  if (windSpeedKmh === null) {
    return 'Weather wind data unavailable; check local haze visibility before outdoor exertion.';
  }
  if (windSpeedKmh < 6) {
    const humNote =
      humidityPct !== null && humidityPct >= 75
        ? ' High humidity may worsen haze.'
        : '';
    return `Light winds (${windSpeedKmh.toFixed(1)} km/h) limit pollutant dispersion; smog tends to linger near ground level.${humNote}`;
  }
  if (windSpeedKmh <= 15) {
    return `Moderate winds (${windSpeedKmh.toFixed(1)} km/h) allow gradual mixing; midday hours usually disperse better than dawn or late evening.`;
  }
  return `Brisk winds (${windSpeedKmh.toFixed(1)} km/h) support stronger atmospheric dispersion of stagnant particulates.`;
}

function findBestOutdoorWindow(
  forecast: ReadonlyArray<ForecastPoint>,
  utcOffsetSeconds: number,
): string | null {
  if (forecast.length < 2) return null;
  let bestScore: number | null = null;
  let bestPair: [ForecastPoint, ForecastPoint] | null = null;
  for (let i = 0; i < forecast.length - 1; i += 1) {
    const cur = forecast[i];
    const nxt = forecast[i + 1];
    if (!cur || !nxt) continue;
    const p1 = cur.pm2_5;
    const p2 = nxt.pm2_5;
    if (p1 === null || p2 === null) continue;
    const avg = (p1 + p2) / 2;
    if (bestScore === null || avg < bestScore) {
      bestScore = avg;
      bestPair = [cur, nxt];
    }
  }
  if (!bestPair) return null;
  const startMatch = bestPair[0].time.match(/T(\d{2}):(\d{2})/);
  const endMatch = bestPair[1].time.match(/T(\d{2}):(\d{2})/);
  if (!startMatch || !endMatch) return null;
  const startStr = `${startMatch[1]}:${startMatch[2]}`;
  const endHour = (Number(endMatch[1]) + 1) % 24;
  const endStr = `${String(endHour).padStart(2, '0')}:${endMatch[2]}`;
  const tzLabel = utcOffsetSeconds === 19800 ? 'IST' : 'local';
  return `${startStr}–${endStr} ${tzLabel}`;
}

interface OpenMeteoHourlyPayload {
  utc_offset_seconds?: number;
  hourly?: {
    time?: string[];
    pm2_5?: Array<number | null>;
    pm10?: Array<number | null>;
    nitrogen_dioxide?: Array<number | null>;
    sulphur_dioxide?: Array<number | null>;
    ozone?: Array<number | null>;
    carbon_monoxide?: Array<number | null>;
    us_aqi?: Array<number | null>;
  };
}

interface OpenMeteoWeatherPayload {
  current?: {
    temperature_2m?: number | null;
    relative_humidity_2m?: number | null;
    wind_speed_10m?: number | null;
  };
}

interface OpenMeteoGeocodePayload {
  results?: Array<{
    name?: string;
    admin1?: string | null;
    country?: string;
    latitude?: number;
    longitude?: number;
  }>;
}

function buildFetchInit(signal?: AbortSignal): RequestInit {
  if (!signal) return {};
  try {
    new Request('https://air-quality-api.open-meteo.com/', { signal });
    return { signal };
  } catch {
    return {};
  }
}

/**
 * Direct browser fallback to Open-Meteo when Render's shared NAT IP hits rate limits.
 * Open-Meteo serves CORS Access-Control-Allow-Origin: * on all endpoints.
 */
export async function fetchAirQualityDirect(
  roundedLat: number,
  roundedLon: number,
  signal?: AbortSignal,
): Promise<AirQualityResponse> {
  const aqParams = new URLSearchParams({
    latitude: String(roundedLat),
    longitude: String(roundedLon),
    hourly:
      'pm2_5,pm10,nitrogen_dioxide,sulphur_dioxide,ozone,carbon_monoxide,us_aqi',
    past_days: '1',
    forecast_days: '2',
    timezone: 'auto',
    domains: 'cams_global',
  });
  const wxParams = new URLSearchParams({
    latitude: String(roundedLat),
    longitude: String(roundedLon),
    current: 'temperature_2m,relative_humidity_2m,wind_speed_10m',
    timezone: 'auto',
  });

  const init = buildFetchInit(signal);
  const [aqRes, wxRes] = await Promise.all([
    fetch(`https://air-quality-api.open-meteo.com/v1/air-quality?${aqParams.toString()}`, init),
    fetch(`https://api.open-meteo.com/v1/forecast?${wxParams.toString()}`, init).catch(
      () => null,
    ),
  ]);

  if (!aqRes.ok) {
    throw new Error(`Open-Meteo returned HTTP ${aqRes.status}`);
  }

  const aqRaw = (await aqRes.json()) as OpenMeteoHourlyPayload;
  const timesRaw = aqRaw.hourly?.time ?? [];
  if (timesRaw.length === 0) {
    throw new Error('Open-Meteo returned empty hourly series');
  }

  const utcOffset = Number(aqRaw.utc_offset_seconds ?? 19800);
  const parsedIsos = timesRaw.map((t) => formatOffsetIso(String(t), utcOffset));
  const nowMs = Date.now();
  let currentIdx = Math.min(23, parsedIsos.length - 1);
  for (let i = 0; i < parsedIsos.length; i += 1) {
    const isoStr = parsedIsos[i];
    if (!isoStr) continue;
    const ms = Date.parse(isoStr);
    if (Number.isFinite(ms) && ms <= nowMs) currentIdx = i;
  }

  const hourly = aqRaw.hourly ?? {};
  const rawCo = trailingMean(hourly.carbon_monoxide, currentIdx, 8);
  const concentrations: Record<PollutantCode, number | null> = {
    pm2_5: trailingMean(hourly.pm2_5, currentIdx, 24),
    pm10: trailingMean(hourly.pm10, currentIdx, 24),
    no2: trailingMean(hourly.nitrogen_dioxide, currentIdx, 24),
    so2: trailingMean(hourly.sulphur_dioxide, currentIdx, 24),
    o3: trailingMean(hourly.ozone, currentIdx, 8),
    co: rawCo !== null ? Math.round((rawCo / 1000) * 1000) / 1000 : null,
  };

  const subIndices: PollutantSubIndex[] = [];
  const validScores: Partial<Record<PollutantCode, number>> = {};
  const pollutants: PollutantReading[] = [];

  for (const code of POLLUTANT_ORDER) {
    const conc = concentrations[code];
    const meta = POLLUTANT_META[code];
    const subVal = computeSubIndex(code, conc);
    const roundedConc =
      conc !== null && conc >= 0 ? Math.round(conc * 100) / 100 : null;
    subIndices.push({
      code,
      sub_index: subVal,
      concentration: roundedConc,
      unit: meta.unit,
      averaging: meta.averaging,
    });
    pollutants.push({
      code,
      name: meta.name,
      value: roundedConc,
      unit: meta.unit,
      averaging: meta.averaging,
      cpcb_good_limit: meta.goodLimit,
    });
    if (subVal !== null) validScores[code] = subVal;
  }

  const validKeys = Object.keys(validScores) as PollutantCode[];
  const hasPm = validScores.pm2_5 !== undefined || validScores.pm10 !== undefined;
  let overall: number | null = null;
  let dominant: string | null = null;
  if (validKeys.length >= 3 && hasPm) {
    for (const code of POLLUTANT_ORDER) {
      const score = validScores[code];
      if (score !== undefined && (overall === null || score > overall)) {
        overall = score;
        dominant = code;
      }
    }
  }

  let weather: WeatherBlock = {
    temperature_c: null,
    relative_humidity_pct: null,
    wind_speed_kmh: null,
    dispersion_note: buildDispersionNote(null, null),
  };
  if (wxRes && wxRes.ok) {
    const wxRaw = (await wxRes.json()) as OpenMeteoWeatherPayload;
    const cur = wxRaw.current;
    const temp =
      typeof cur?.temperature_2m === 'number' ? cur.temperature_2m : null;
    const hum =
      typeof cur?.relative_humidity_2m === 'number'
        ? cur.relative_humidity_2m
        : null;
    const wind =
      typeof cur?.wind_speed_10m === 'number' ? cur.wind_speed_10m : null;
    weather = {
      temperature_c: temp,
      relative_humidity_pct: hum,
      wind_speed_kmh: wind,
      dispersion_note: buildDispersionNote(wind, hum),
    };
  }

  const forecastIndices: number[] = [];
  for (
    let i = currentIdx + 1;
    i < Math.min(parsedIsos.length, currentIdx + 25);
    i += 1
  ) {
    forecastIndices.push(i);
  }
  if (forecastIndices.length === 0) {
    for (let i = Math.max(0, currentIdx - 23); i <= currentIdx; i += 1) {
      forecastIndices.push(i);
    }
  }

  const pmSeries = hourly.pm2_5 ?? [];
  const forecast24h: ForecastPoint[] = forecastIndices.map((idx) => {
    const rawPm = pmSeries[idx];
    const pmVal =
      typeof rawPm === 'number' && Number.isFinite(rawPm)
        ? Math.round(rawPm * 10) / 10
        : null;
    return {
      time: parsedIsos[idx] ?? new Date().toISOString(),
      pm2_5: pmVal,
      naqi_estimate: computeSubIndex('pm2_5', pmVal),
    };
  });

  const usAqiRaw = hourly.us_aqi?.[currentIdx];
  return {
    location: { lat: roundedLat, lon: roundedLon },
    naqi: {
      value: overall,
      display_value:
        overall === null ? '--' : overall > 500 ? '500+' : String(overall),
      category: classifyNaqi(overall),
      dominant_pollutant: dominant,
      sub_indices: subIndices,
      method_note: METHOD_NOTE,
    },
    pollutants,
    us_aqi_reference:
      typeof usAqiRaw === 'number' ? Math.round(usAqiRaw) : null,
    weather,
    forecast_24h: forecast24h,
    best_outdoor_window: findBestOutdoorWindow(forecast24h, utcOffset),
    data_time: parsedIsos[currentIdx] ?? new Date().toISOString(),
    fetched_at: new Date().toISOString(),
    source: {
      provider: 'Open-Meteo',
      model: 'Copernicus CAMS Global',
      resolution_km: 45,
      attribution: OPEN_METEO_ATTRIBUTION,
    },
    is_modelled: true,
    stale: false,
  };
}

export async function searchGeocodeDirect(
  query: string,
  signal?: AbortSignal,
): Promise<GeocodeResponse> {
  const params = new URLSearchParams({
    name: query.trim(),
    count: '8',
    language: 'en',
    format: 'json',
  });
  const res = await fetch(
    `https://geocoding-api.open-meteo.com/v1/search?${params.toString()}`,
    buildFetchInit(signal),
  );
  if (!res.ok) {
    throw new Error(`Open-Meteo geocoding returned HTTP ${res.status}`);
  }
  const raw = (await res.json()) as OpenMeteoGeocodePayload;
  const results: GeocodeResult[] = [];
  for (const item of raw.results ?? []) {
    if (
      typeof item.latitude !== 'number' ||
      typeof item.longitude !== 'number' ||
      !item.name
    ) {
      continue;
    }
    const lat = Math.round(item.latitude * 100) / 100;
    const lon = Math.round(item.longitude * 100) / 100;
    results.push({
      name: String(item.name),
      admin1: item.admin1 ? String(item.admin1) : null,
      country: item.country ? String(item.country) : 'Unknown',
      lat: lat === 0 ? 0 : lat,
      lon: lon === 0 ? 0 : lon,
    });
  }
  return { results, attribution: OPEN_METEO_ATTRIBUTION };
}
