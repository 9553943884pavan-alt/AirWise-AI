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

export function searchGeocode(
  query: string,
  signal?: AbortSignal,
): Promise<GeocodeResponse> {
  const params = new URLSearchParams({ q: query.trim() });
  return apiRequest<GeocodeResponse>(`/geocode?${params.toString()}`, {
    signal,
  });
}

export function fetchAirQuality(
  lat: number,
  lon: number,
  signal?: AbortSignal,
): Promise<AirQualityResponse> {
  const params = new URLSearchParams({
    lat: String(roundCoord2dp(lat)),
    lon: String(roundCoord2dp(lon)),
  });
  return apiRequest<AirQualityResponse>(`/air-quality?${params.toString()}`, {
    signal,
  });
}

export function fetchRecommendations(
  lat: number,
  lon: number,
  token?: string | null,
  signal?: AbortSignal,
): Promise<RecommendationsResponse> {
  const params = new URLSearchParams({
    lat: String(roundCoord2dp(lat)),
    lon: String(roundCoord2dp(lon)),
  });
  return apiRequest<RecommendationsResponse>(
    `/recommendations?${params.toString()}`,
    { token, signal },
  );
}

export function postAssistantChat(
  payload: AssistantChatRequest,
  token?: string | null,
): Promise<AssistantChatResponse> {
  return apiRequest<AssistantChatResponse>('/assistant/chat', {
    method: 'POST',
    body: {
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
  return apiRequest<ImpactEstimateResponse>('/impact/estimate', {
    method: 'POST',
    body: {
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
