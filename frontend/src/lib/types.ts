export interface ProblemDetail {
  type: string;
  title: string;
  status: number;
  detail: string;
  instance: string;
}

export interface HealthResponse {
  status: 'ok' | 'degraded';
  version: string;
  timestamp: string;
}

export interface PublicConfig {
  supabase_url: string;
  supabase_publishable_key: string;
  environment: 'development' | 'production';
}

export interface GeocodeResult {
  name: string;
  admin1: string | null;
  country: string;
  lat: number;
  lon: number;
}

export interface GeocodeResponse {
  results: GeocodeResult[];
  attribution: string;
}

export type NAQICategory =
  | 'Good'
  | 'Satisfactory'
  | 'Moderately Polluted'
  | 'Poor'
  | 'Very Poor'
  | 'Severe'
  | 'Insufficient Data';

export type PollutantCode = 'pm2_5' | 'pm10' | 'no2' | 'o3' | 'co' | 'so2';

export type AveragingPeriod = '24h' | '8h';

export interface PollutantSubIndex {
  code: PollutantCode;
  sub_index: number | null;
  concentration: number | null;
  unit: string;
  averaging: AveragingPeriod;
}

export interface PollutantReading {
  code: PollutantCode;
  name: string;
  value: number | null;
  unit: string;
  averaging: AveragingPeriod;
  cpcb_good_limit: number;
}

export interface ForecastPoint {
  time: string;
  pm2_5: number | null;
  naqi_estimate: number | null;
}

export interface AirQualityResponse {
  location: {
    lat: number;
    lon: number;
  };
  naqi: {
    value: number | null;
    display_value: string;
    category: NAQICategory;
    dominant_pollutant: string | null;
    sub_indices: PollutantSubIndex[];
    method_note: string;
  };
  pollutants: PollutantReading[];
  us_aqi_reference?: number | null;
  weather: {
    temperature_c: number | null;
    relative_humidity_pct: number | null;
    wind_speed_kmh: number | null;
    dispersion_note: string;
  };
  forecast_24h: ForecastPoint[];
  best_outdoor_window?: string | null;
  data_time: string;
  fetched_at: string;
  source: {
    provider: string;
    model: string;
    resolution_km: number;
    attribution: string;
  };
  is_modelled: boolean;
  stale: boolean;
}

export type RecommendationCategory =
  | 'routine'
  | 'indoor'
  | 'transport'
  | 'health'
  | 'sustainable';

export type RecommendationTimeBlock =
  | 'morning'
  | 'midday'
  | 'evening'
  | 'commute'
  | 'anytime'
  | null;

export type EvidenceLevel =
  | 'established'
  | 'observational'
  | 'practical_guidance';

export interface RecommendationItem {
  id: string;
  category: RecommendationCategory;
  title: string;
  body: string;
  time_block?: RecommendationTimeBlock;
  exposure_effect: string;
  emission_effect: string;
  evidence_level: EvidenceLevel;
  source_ids: string[];
}

export interface RecommendationsResponse {
  routine: RecommendationItem[];
  indoor: RecommendationItem[];
  transport: RecommendationItem[];
  health: RecommendationItem[];
  generated_at: string;
  basis: {
    naqi_category: NAQICategory;
    personalized: boolean;
  };
}

export interface AssistantChatRequest {
  message: string;
  lat: number;
  lon: number;
  fallback_pm25?: number | null;
  fallback_naqi?: number | null;
  fallback_category?: NAQICategory | null;
}

export interface AssistantAction {
  recommendation: RecommendationItem;
  why_now: string;
}

export interface AssistantChatResponse {
  summary: string;
  actions: AssistantAction[];
  caveats: string[];
  out_of_scope: boolean;
  source: 'gemini' | 'rules_fallback';
  data_time: string;
  disclaimer: string;
}

export type ImpactActivity = 'rest' | 'light_walk' | 'brisk_exercise' | 'commute';

export type ImpactSetting =
  | 'outdoor'
  | 'indoor_standard'
  | 'indoor_purifier'
  | 'mask_n95';

export type ImpactTransportMode =
  | 'walk'
  | 'cycle'
  | 'bus'
  | 'metro'
  | 'auto_rickshaw'
  | 'two_wheeler'
  | 'car'
  | null;

export interface ImpactScenarioInput {
  activity: ImpactActivity;
  minutes: number;
  setting: ImpactSetting;
  mode?: ImpactTransportMode;
  km?: number | null;
}

export interface ImpactEstimateRequest {
  scenarios: ImpactScenarioInput[];
  lat: number;
  lon: number;
  fallback_pm25?: number | null;
  fallback_naqi?: number | null;
  fallback_category?: NAQICategory | null;
}

export interface ExposureEstimateItem {
  scenario_label: string;
  dose_ug_estimate: number;
  range_ug: {
    low: number;
    high: number;
  };
  assumptions: string[];
  source_ids: string[];
}

export interface EmissionEstimateItem {
  mode: string;
  km: number;
  co2_kg_estimate: number;
  pm_nox_note: string;
  factor_source: string;
}

export interface ImpactEstimateResponse {
  exposure: ExposureEstimateItem[];
  emissions: EmissionEstimateItem[];
  labels: {
    estimate_badge: string;
    separation_note: string;
  };
  data_time: string;
}

export type CommuteMode =
  | 'walk'
  | 'cycle'
  | 'bus'
  | 'metro'
  | 'auto_rickshaw'
  | 'two_wheeler'
  | 'car'
  | 'wfh';

export type ActivityLevel = 'low' | 'moderate' | 'high';

export type CookingFuel = 'lpg' | 'png' | 'electric' | 'biomass' | 'other';

export type SensitiveGroup =
  | 'asthma'
  | 'copd'
  | 'heart'
  | 'pregnancy'
  | 'none';

export interface ProfileUpsertRequest {
  display_name?: string | null;
  city_label?: string | null;
  home_lat?: number | null;
  home_lon?: number | null;
  household_size: number;
  has_children: boolean;
  has_elderly: boolean;
  sensitive_groups: SensitiveGroup[];
  health_data_consent: boolean;
  commute_mode: CommuteMode;
  commute_minutes: number;
  outdoor_activity: ActivityLevel;
  has_air_purifier: boolean;
  cooking_fuel: CookingFuel;
  smoking_indoors: boolean;
}

export interface ProfileResponse extends ProfileUpsertRequest {
  id: string;
  created_at: string;
  updated_at: string;
}

export interface ChecklistCreateRequest {
  recommendation_id: string;
  title: string;
  category: RecommendationCategory;
  for_date?: string;
}

export interface ChecklistItem {
  id: string;
  recommendation_id: string;
  title: string;
  category: RecommendationCategory;
  for_date: string;
  completed_at: string | null;
  created_at: string;
}

export interface ChecklistListResponse {
  for_date: string;
  items: ChecklistItem[];
}

export interface SavedRecommendation {
  id: string;
  recommendation_id: string;
  note: string | null;
  created_at: string;
}

export interface SavedListResponse {
  items: SavedRecommendation[];
}

export interface SavedCreateRequest {
  recommendation_id: string;
  note?: string | null;
}
