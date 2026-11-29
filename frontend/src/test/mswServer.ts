import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import type {
  AirQualityResponse,
  AssistantChatResponse,
  GeocodeResponse,
  ImpactEstimateResponse,
  PublicConfig,
  RecommendationsResponse,
} from '@/lib/types';

export const EXAMPLE_AIR_QUALITY: AirQualityResponse = {
  location: { lat: 28.61, lon: 77.21 },
  naqi: {
    value: 248,
    display_value: '248',
    category: 'Poor',
    dominant_pollutant: 'pm2_5',
    sub_indices: [
      {
        code: 'pm2_5',
        sub_index: 248,
        concentration: 104.5,
        unit: 'µg/m³',
        averaging: '24h',
      },
      {
        code: 'pm10',
        sub_index: 162,
        concentration: 194,
        unit: 'µg/m³',
        averaging: '24h',
      },
      {
        code: 'no2',
        sub_index: 55,
        concentration: 44,
        unit: 'µg/m³',
        averaging: '24h',
      },
    ],
    method_note:
      'Computed using CPCB NAQI linear breakpoints over 24h/8h modelled averages.',
  },
  pollutants: [
    {
      code: 'pm2_5',
      name: 'Fine Particulate Matter (PM2.5)',
      value: 104.5,
      unit: 'µg/m³',
      averaging: '24h',
      cpcb_good_limit: 30,
    },
    {
      code: 'pm10',
      name: 'Coarse Particulate Matter (PM10)',
      value: 194,
      unit: 'µg/m³',
      averaging: '24h',
      cpcb_good_limit: 50,
    },
    {
      code: 'no2',
      name: 'Nitrogen Dioxide (NO2)',
      value: 44,
      unit: 'µg/m³',
      averaging: '24h',
      cpcb_good_limit: 40,
    },
    {
      code: 'o3',
      name: 'Ozone (O3)',
      value: 38,
      unit: 'µg/m³',
      averaging: '8h',
      cpcb_good_limit: 50,
    },
    {
      code: 'co',
      name: 'Carbon Monoxide (CO)',
      value: 0.9,
      unit: 'mg/m³',
      averaging: '8h',
      cpcb_good_limit: 1,
    },
    {
      code: 'so2',
      name: 'Sulphur Dioxide (SO2)',
      value: 14,
      unit: 'µg/m³',
      averaging: '24h',
      cpcb_good_limit: 40,
    },
  ],
  us_aqi_reference: 176,
  weather: {
    temperature_c: 19.4,
    relative_humidity_pct: 68,
    wind_speed_kmh: 6.2,
    dispersion_note: 'Light winds may slow vertical particulate dispersion.',
  },
  forecast_24h: [
    { time: '2026-11-29T02:30:00Z', pm2_5: 112, naqi_estimate: 274 },
    { time: '2026-11-29T06:30:00Z', pm2_5: 88, naqi_estimate: 194 },
    { time: '2026-11-29T09:30:00Z', pm2_5: 72, naqi_estimate: 140 },
    { time: '2026-11-29T14:30:00Z', pm2_5: 108, naqi_estimate: 260 },
  ],
  best_outdoor_window: '14:00–16:00 IST (example)',
  data_time: '2026-11-29T03:00:00Z',
  fetched_at: '2026-11-29T03:04:00Z',
  source: {
    provider: 'Open-Meteo',
    model: 'CAMS Global',
    resolution_km: 45,
    attribution: 'Copernicus Atmosphere Monitoring Service via Open-Meteo',
  },
  is_modelled: true,
  stale: false,
};

export const EXAMPLE_RECOMMENDATIONS: RecommendationsResponse = {
  routine: [
    {
      id: 'REC-ROUTINE-MORNING-01',
      category: 'routine',
      title: 'Shift outdoor brisk walk to afternoon trough (example)',
      body: 'Morning inversion concentrates particulate matter near ground level.',
      time_block: 'morning',
      exposure_effect: 'Lowers peak exercise inhaled PM2.5 dose.',
      emission_effect: 'No direct emission change.',
      evidence_level: 'established',
      source_ids: ['CPCB-NAQI-2014', 'WHO-AQG-2021'],
    },
  ],
  indoor: [
    {
      id: 'REC-HOME-EXHAUST-01',
      category: 'indoor',
      title: 'Run kitchen exhaust during frying and tadka',
      body: 'Captures indoor combustion PM2.5 at source.',
      time_block: 'anytime',
      exposure_effect: 'Reduces household indoor PM2.5 spikes.',
      emission_effect: 'Minimal energy use.',
      evidence_level: 'established',
      source_ids: ['WHO-IAQ-2014'],
    },
  ],
  transport: [],
  health: [],
  generated_at: '2026-11-29T03:04:00Z',
  basis: { naqi_category: 'Poor', personalized: false },
};

export const EXAMPLE_CHAT_GEMINI: AssistantChatResponse = {
  summary:
    'Outdoor PM2.5 is elevated right now (example). Prefer an afternoon window or wear a snug N95 respirator outdoors.',
  actions: [
    {
      recommendation: {
        id: 'REC-COMMUTE-N95-02',
        category: 'transport',
        title: 'Wear a well-fitted N95/FFP2 respirator on open roads',
        body: 'Two-wheelers and open footpaths experience higher kerbside PM2.5.',
        time_block: 'commute',
        exposure_effect: 'Reduces personal inhaled PM2.5 when sealed cleanly.',
        emission_effect: 'Does not change tailpipe emissions.',
        evidence_level: 'established',
        source_ids: ['CPCB-NAQI-2014', 'WHO-AQG-2021'],
      },
      why_now: 'Current modelled NAQI is 248 (Poor, example).',
    },
  ],
  caveats: ['Modelled CAMS grid (~45 km) smooths street-level hotspots.'],
  out_of_scope: false,
  source: 'gemini',
  data_time: '2026-11-29T03:00:00Z',
  disclaimer:
    'Informational environmental guidance only — not medical advice.',
};

export const EXAMPLE_IMPACT: ImpactEstimateResponse = {
  exposure: [
    {
      scenario_label: 'Commute · two_wheeler · outdoor (40 min)',
      dose_ug_estimate: 68.5,
      range_ug: { low: 48.0, high: 91.2 },
      assumptions: ['Breathing rate ~15 L/min during light/commute exertion (example)'],
      source_ids: ['WHO-AQG-2021'],
    },
    {
      scenario_label: 'Commute · metro · mask_n95 (40 min)',
      dose_ug_estimate: 14.2,
      range_ug: { low: 9.8, high: 21.0 },
      assumptions: ['Real-world N95 fit attenuation ~75–80% (example)'],
      source_ids: ['WHO-AQG-2021'],
    },
  ],
  emissions: [
    {
      mode: 'two_wheeler',
      km: 12,
      co2_kg_estimate: 0.54,
      pm_nox_note: 'Tailpipe PM and NOx emitted directly at street level.',
      factor_source: 'ARAI India 2W factor (example)',
    },
    {
      mode: 'metro',
      km: 12,
      co2_kg_estimate: 0.19,
      pm_nox_note: 'Zero street-level tailpipe exhaust along corridor.',
      factor_source: 'CEA India grid share (example)',
    },
  ],
  labels: {
    estimate_badge: 'Estimate — assumptions shown',
    separation_note:
      'Personal inhaled dose depends on masks, ventilation, and breathing rate; environmental emissions depend on transport mode.',
  },
  data_time: '2026-11-29T03:00:00Z',
};

export const server = setupServer(
  http.get('/api/v1/config', () => {
    const body: PublicConfig = {
      supabase_url: '',
      supabase_publishable_key: '',
      environment: 'development',
    };
    return HttpResponse.json(body);
  }),
  http.get('/api/v1/geocode', () => {
    const body: GeocodeResponse = {
      results: [
        {
          name: 'Delhi',
          admin1: 'Delhi',
          country: 'India',
          lat: 28.61,
          lon: 77.21,
        },
      ],
      attribution: 'Open-Meteo Geocoding',
    };
    return HttpResponse.json(body);
  }),
  http.get('/api/v1/air-quality', () => HttpResponse.json(EXAMPLE_AIR_QUALITY)),
  http.get('/api/v1/recommendations', () =>
    HttpResponse.json(EXAMPLE_RECOMMENDATIONS),
  ),
  http.post('/api/v1/assistant/chat', () =>
    HttpResponse.json(EXAMPLE_CHAT_GEMINI),
  ),
  http.post('/api/v1/impact/estimate', () =>
    HttpResponse.json(EXAMPLE_IMPACT),
  ),
);
