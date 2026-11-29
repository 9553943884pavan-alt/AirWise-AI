import {
  fetchAirQualityDirect,
  searchGeocodeDirect,
} from './openMeteoFallback';
import type {
  AirQualityResponse,
  AssistantChatRequest,
  AssistantChatResponse,
  ChecklistCreateRequest,
  ChecklistItem,
  ChecklistListResponse,
  GeocodeResponse,
  ImpactEstimateRequest,
  ImpactEstimateResponse,
  ProblemDetail,
  ProfileResponse,
  ProfileUpsertRequest,
  PublicConfig,
  RecommendationsResponse,
  SavedCreateRequest,
  SavedListResponse,
  SavedRecommendation,
} from './types';

const API_BASE = '/api/v1';
const lastAqCache = new Map<string, AirQualityResponse>();

function isUpstreamRateOrGatewayError(err: unknown): boolean {
  return (
    err instanceof ProblemError &&
    (err.status === 502 || err.status === 503 || err.status === 429)
  );
}

function getCachedFallbackHints(lat: number, lon: number) {
  const key = `${roundCoord2dp(lat)},${roundCoord2dp(lon)}`;
  const cached = lastAqCache.get(key);
  if (!cached) return {};
  const pm25 = cached.pollutants.find((p) => p.code === 'pm2_5')?.value ?? null;
  return {
    fallback_pm25: pm25,
    fallback_naqi: cached.naqi.value,
    fallback_category: cached.naqi.category,
  };
}

/**
 * Round geographic coordinates to 2 decimal places (~1.1 km precision)
 * before sending or persisting client-side.
 */
export function roundCoord2dp(value: number): number {
  const rounded = Math.round(value * 100) / 100;
  return rounded === 0 ? 0 : rounded;
}

export class ProblemError extends Error {
  public readonly status: number;
  public readonly problem: ProblemDetail;

  constructor(problem: ProblemDetail) {
    super(problem.detail || problem.title || `HTTP ${problem.status}`);
    this.name = 'ProblemError';
    this.status = problem.status;
    this.problem = problem;
  }
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  token?: string | null;
  signal?: AbortSignal;
}

function isProblemLike(value: unknown): value is Partial<ProblemDetail> {
  return typeof value === 'object' && value !== null;
}

function isFetchCompatibleSignal(signal?: AbortSignal): signal is AbortSignal {
  if (!signal) return false;
  try {
    new Request('http://localhost/', { signal });
    return true;
  } catch {
    return false;
  }
}

async function apiRequest<T>(
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
  };

  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  if (options.token) {
    headers['Authorization'] = `Bearer ${options.token}`;
  }

  const response = await fetch(`${API_BASE}${path}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    ...(isFetchCompatibleSignal(options.signal)
      ? { signal: options.signal }
      : {}),
  });

  if (!response.ok) {
    let parsed: unknown = null;
    try {
      parsed = await response.json();
    } catch {
      parsed = null;
    }

    const problem: ProblemDetail = isProblemLike(parsed)
      ? {
          type:
            typeof parsed.type === 'string'
              ? parsed.type
              : 'about:blank',
          title:
            typeof parsed.title === 'string'
              ? parsed.title
              : response.statusText || 'Request failed',
          status:
            typeof parsed.status === 'number' ? parsed.status : response.status,
          detail:
            typeof parsed.detail === 'string'
              ? parsed.detail
              : response.statusText || 'An unexpected error occurred.',
          instance:
            typeof parsed.instance === 'string' ? parsed.instance : path,
        }
      : {
          type: 'about:blank',
          title: response.statusText || 'Request failed',
          status: response.status,
          detail:
            response.statusText ||
            'Unable to complete the request. Please try again.',
          instance: path,
        };

    throw new ProblemError(problem);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}

export function fetchPublicConfig(signal?: AbortSignal): Promise<PublicConfig> {
  return apiRequest<PublicConfig>('/config', { signal });
}

export async function searchGeocode(
  query: string,
  signal?: AbortSignal,
): Promise<GeocodeResponse> {
  const params = new URLSearchParams({ q: query.trim() });
  try {
    return await apiRequest<GeocodeResponse>(`/geocode?${params.toString()}`, {
      signal,
    });
  } catch (err) {
    if (isUpstreamRateOrGatewayError(err)) {
      return await searchGeocodeDirect(query, signal);
    }
    throw err;
  }
}

export async function fetchAirQuality(
  lat: number,
  lon: number,
  signal?: AbortSignal,
): Promise<AirQualityResponse> {
  const roundedLat = roundCoord2dp(lat);
  const roundedLon = roundCoord2dp(lon);
  const cacheKey = `${roundedLat},${roundedLon}`;
  const params = new URLSearchParams({
    lat: String(roundedLat),
    lon: String(roundedLon),
  });
  let data: AirQualityResponse;
  try {
    data = await apiRequest<AirQualityResponse>(
      `/air-quality?${params.toString()}`,
      { signal },
    );
  } catch (err) {
    if (isUpstreamRateOrGatewayError(err)) {
      data = await fetchAirQualityDirect(roundedLat, roundedLon, signal);
    } else {
      throw err;
    }
  }
  lastAqCache.set(cacheKey, data);
  return data;
}

export function fetchRecommendations(
  lat: number,
  lon: number,
  token?: string | null,
  signal?: AbortSignal,
): Promise<RecommendationsResponse> {
  const roundedLat = roundCoord2dp(lat);
  const roundedLon = roundCoord2dp(lon);
  const cached = lastAqCache.get(`${roundedLat},${roundedLon}`);
  const params = new URLSearchParams({
    lat: String(roundedLat),
    lon: String(roundedLon),
  });
  if (cached) {
    params.set('naqi_category', cached.naqi.category);
    if (cached.naqi.dominant_pollutant) {
      params.set('dominant_pollutant', cached.naqi.dominant_pollutant);
    }
  }
  return apiRequest<RecommendationsResponse>(
    `/recommendations?${params.toString()}`,
    { token, signal },
  );
}

export function postAssistantChat(
  payload: AssistantChatRequest,
  token?: string | null,
): Promise<AssistantChatResponse> {
  const hints = getCachedFallbackHints(payload.lat, payload.lon);
  return apiRequest<AssistantChatResponse>('/assistant/chat', {
    method: 'POST',
    body: {
      ...hints,
      ...payload,
      lat: roundCoord2dp(payload.lat),
      lon: roundCoord2dp(payload.lon),
    },
    token,
  });
}

export function postImpactEstimate(
  payload: ImpactEstimateRequest,
  token?: string | null,
): Promise<ImpactEstimateResponse> {
  const hints = getCachedFallbackHints(payload.lat, payload.lon);
  return apiRequest<ImpactEstimateResponse>('/impact/estimate', {
    method: 'POST',
    body: {
      ...hints,
      ...payload,
      lat: roundCoord2dp(payload.lat),
      lon: roundCoord2dp(payload.lon),
    },
    token,
  });
}

export function getMyProfile(token: string): Promise<ProfileResponse> {
  return apiRequest<ProfileResponse>('/me/profile', { token });
}

export function upsertMyProfile(
  payload: ProfileUpsertRequest,
  token: string,
): Promise<ProfileResponse> {
  const sanitized: ProfileUpsertRequest = {
    ...payload,
    home_lat:
      payload.home_lat !== undefined && payload.home_lat !== null
        ? roundCoord2dp(payload.home_lat)
        : null,
    home_lon:
      payload.home_lon !== undefined && payload.home_lon !== null
        ? roundCoord2dp(payload.home_lon)
        : null,
    sensitive_groups: payload.health_data_consent
      ? payload.sensitive_groups
      : ['none'],
  };
  return apiRequest<ProfileResponse>('/me/profile', {
    method: 'PUT',
    body: sanitized,
    token,
  });
}

export function deleteMyAccount(token: string): Promise<void> {
  return apiRequest<void>('/me', {
    method: 'DELETE',
    token,
  });
}

export function listChecklist(
  token: string,
  forDate?: string,
): Promise<ChecklistListResponse> {
  const query = forDate ? `?for_date=${encodeURIComponent(forDate)}` : '';
  return apiRequest<ChecklistListResponse>(`/me/checklist${query}`, { token });
}

export function createChecklistItem(
  payload: ChecklistCreateRequest,
  token: string,
): Promise<ChecklistItem> {
  return apiRequest<ChecklistItem>('/me/checklist', {
    method: 'POST',
    body: payload,
    token,
  });
}

export function updateChecklistItem(
  id: string,
  completed: boolean,
  token: string,
): Promise<ChecklistItem> {
  return apiRequest<ChecklistItem>(`/me/checklist/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: { completed },
    token,
  });
}

export function deleteChecklistItem(id: string, token: string): Promise<void> {
  return apiRequest<void>(`/me/checklist/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    token,
  });
}

export function listSavedRecommendations(
  token: string,
): Promise<SavedListResponse> {
  return apiRequest<SavedListResponse>('/me/saved', { token });
}

export function saveRecommendation(
  payload: SavedCreateRequest,
  token: string,
): Promise<SavedRecommendation> {
  return apiRequest<SavedRecommendation>('/me/saved', {
    method: 'POST',
    body: payload,
    token,
  });
}

export function deleteSavedRecommendation(
  id: string,
  token: string,
): Promise<void> {
  return apiRequest<void>(`/me/saved/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    token,
  });
}
