# API Documentation — AirWise AI

- **Production Base URL:** `https://airwise-ai-5eco.onrender.com/api/v1`
- **Live Interactive Swagger UI:** https://airwise-ai-5eco.onrender.com/docs
- **Live OpenAPI 3.1.0 Schema:** https://airwise-ai-5eco.onrender.com/openapi.json
- **Contract Source:** [docs/API_CONTRACT.yaml](../docs/API_CONTRACT.yaml)

## Error Format

All errors return **RFC 9457 (`application/problem+json`)** JSON objects containing `{type, title, status, detail, instance}` without stack traces or sensitive internal headers.

## Endpoints Overview

| Method & Path | Auth | Rate Limit | Summary |
| :--- | :--- | :--- | :--- |
| `GET /api/v1/health` | Public | 60/min | Service health status, version, UTC timestamp |
| `GET /api/v1/config` | Public | 60/min | Public Supabase URL, publishable key, runtime environment (`production` / `development`) |
| `GET /api/v1/geocode?q=` | Public | 60/min | City geocoding (min 2 chars) returning 2-decimal-place rounded coordinates |
| `GET /api/v1/air-quality?lat=&lon=` | Public | 60/min | Modelled CAMS pollutant averages, CPCB NAQI (2014), weather dispersion context, 24h sparkline forecast |
| `GET /api/v1/recommendations?lat=&lon=` | Optional Bearer | 30/min | Deterministic routines (`routine`, `indoor`, `transport`, `health`); personalized if signed in |
| `POST /api/v1/impact/estimate` | Bearer JWT | 20/min | Side-by-side **Personal Exposure** (µg PM2.5 dose range) vs. **Environmental Emissions** (CO2 kg) comparison |
| `POST /api/v1/assistant/chat` | Bearer JWT | 5/min + 25/day | Grounded GenAI Q&A (`source: "gemini" | "rules_fallback"`) strictly citing curated recommendation IDs |
| `GET /api/v1/me/profile` | Bearer JWT | Default | Retrieve user's profile or default template |
| `PUT /api/v1/me/profile` | Bearer JWT | Default | Upsert profile (strict types; requires `health_data_consent=true` for non-`none` clinical `sensitive_groups`) |
| `DELETE /api/v1/me` | Bearer JWT | Default | Delete Supabase Auth account and cascade-delete all Postgres user rows (`204 No Content`) |
| `GET /api/v1/me/checklist` | Bearer JWT | Default | List daily action checklist items (IST `for_date` filter optional) |
| `POST /api/v1/me/checklist` | Bearer JWT | Default | Idempotently create a daily checklist item (`201 Created`) |
| `PATCH /api/v1/me/checklist/{id}` | Bearer JWT | Default | Toggle completion status (`404` if owned by another user) |
| `DELETE /api/v1/me/checklist/{id}` | Bearer JWT | Default | Delete checklist item (`404` if owned by another user) |
| `GET /api/v1/me/saved` | Bearer JWT | Default | List saved recommendations |
| `POST /api/v1/me/saved` | Bearer JWT | Default | Bookmark or update note on a recommendation |
| `DELETE /api/v1/me/saved/{id}` | Bearer JWT | Default | Remove saved recommendation |
