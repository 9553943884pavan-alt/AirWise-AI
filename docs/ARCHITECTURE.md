# System Architecture — AirWise AI

## 1. Architectural Style & Simplification Rationale

AirWise AI uses a **single-container modular monolith** — a React 19 + TypeScript SPA compiled into static assets and served by a Python 3.12 FastAPI backend, backed by Supabase Managed PostgreSQL + Supabase Auth.

- **No microservices, no message brokers, no external Redis**: In-process `cachetools.TTLCache` eliminates Redis infrastructure cost/latency while protecting Open-Meteo and Gemini quotas.
- **Single deployable unit**: Fits comfortably on Hugging Face Spaces (Docker SDK, free CPU Basic: 2 vCPU / 16 GB RAM) or Render free tier with zero CORS complexity in production (`same-origin` `/api/v1/*` + SPA static fallback).

## 2. System Context & Container Architecture

```mermaid
flowchart LR
    User["User Browser (Mobile / Desktop)"] -->|"HTTPS (SPA + /api/v1/*)"| App["FastAPI + React Static Container (HF Spaces)"]
    User -->|"Email/Password Auth (supabase-js)"| SupaAuth["Supabase Auth (JWKS)"]
    App -->|"HTTPS (JWKS public keys, Admin API)"| SupaAuth
    App -->|"asyncpg TLS (Pooler, RLS + user_id)"| SupaDB["Supabase PostgreSQL"]
    App -->|"HTTPS (CAMS AQ, Forecast, Geocoding)"| OpenMeteo["Open-Meteo APIs"]
    App -->|"HTTPS (Structured JSON, Free Tier google-genai)"| Gemini["Gemini Developer API (Free Tier: 3.5 Flash-Lite / 3.5 Flash / Gemma 4)"]
```

## 3. Request Flows

### 3.1 Live Air Quality & CPCB NAQI (`/api/v1/air-quality`)

```mermaid
sequenceDiagram
    participant C as React Client
    participant A as FastAPI /air-quality
    participant T as In-Process TTLCache
    participant M as Open-Meteo AQ & Forecast
    participant N as pure compute_naqi()

    C->>A: GET /api/v1/air-quality?lat=28.6139&lon=77.2090
    A->>A: Round coords to 2 dp (28.61, 77.21)
    A->>T: Lookup key (28.61, 77.21)
    alt Fresh cache hit (< 15 min)
        T-->>A: Cached AirQualityResponse (stale=false)
        A-->>C: 200 OK
    else Cache miss
        A->>M: Async parallel fetch (AQ past_days=1 + Weather)
        alt Upstream success
            M-->>A: Hourly pollutants + weather
            A->>N: Compute 24h/8h means & CPCB NAQI (2014)
            N-->>A: NAQI value, category, dominant pollutant
            A->>T: Store in TTLCache (15m AQ / 30m Weather)
            A-->>C: 200 OK (is_modelled=true, stale=false)
        else Upstream failure & stale cache exists
            A-->>C: 200 OK (stale=true, last cached payload)
        else Upstream failure & no cache
            A-->>C: 502/503 RFC 9457 problem+json
        end
    end
```

### 3.2 Grounded GenAI Assistant (`/api/v1/assistant/chat`)

```mermaid
sequenceDiagram
    participant C as React Client
    participant A as FastAPI /assistant/chat
    participant S as JWKS Verifier & Quota
    participant R as Rules Engine + KB
    participant G as Gemini API (google-genai)

    C->>A: POST /assistant/chat (Bearer JWT, message, lat, lon)
    A->>S: Verify ES256/RS256 JWT + check 5/min & 25/day quota
    A->>R: Fetch cached AQ + user profile flags (no PII) + select KB candidates
    A->>A: Check 30-min assistant response cache
    alt Cache miss & circuit closed
        A->>G: Structured JSON request (system rules + AQ/profile JSON + delimited message)
        alt Valid JSON & all recommendation_ids in candidates
            G-->>A: Structured response
            A-->>C: 200 OK (source="gemini")
        else Timeout (15s), 429/5xx, or invalid IDs
            A->>R: Generate deterministic templated guidance
            A-->>C: 200 OK (source="rules_fallback")
        end
    else Circuit open (60s)
        A->>R: Deterministic guidance
        A-->>C: 200 OK (source="rules_fallback")
    end
```

## 4. Module Layout

```text
backend/app/
├── main.py                      # FastAPI app, lifespan, SPA StaticFiles + index.html fallback
├── config.py                    # pydantic-settings (env vars, defaults, allowed origins)
├── api/v1/
│   ├── system.py                # GET /health, GET /config
│   ├── air_quality.py           # GET /geocode, GET /air-quality
│   ├── guidance.py              # GET /recommendations, POST /assistant/chat, POST /impact/estimate
│   └── account.py               # GET/PUT /me/profile, DELETE /me, /me/checklist, /me/saved
├── core/
│   ├── security.py              # PyJWKClient (ES256/RS256), aud/iss verification
│   ├── errors.py                # RFC 9457 application/problem+json exception handlers
│   ├── rate_limit.py            # slowapi limiters + Postgres daily assistant quota check
│   ├── headers.py               # CSP, HSTS, nosniff, Referrer-Policy, Permissions-Policy, 64KB cap
│   └── logging.py               # Structured JSON logs with request_id & PII scrubbing
├── adapters/
│   ├── open_meteo.py            # httpx async client for AQ, Forecast, Geocoding (allowlisted URLs)
│   ├── gemini.py                # google-genai SDK wrapper, 15s timeout, retry once, circuit breaker
│   └── supabase_admin.py        # Admin user deletion via SUPABASE_SERVICE_ROLE_KEY
├── services/
│   ├── naqi.py                  # Pure CPCB National AQI (2014) breakpoint interpolation
│   ├── air_quality.py           # Averaging (24h/8h), best outdoor window, TTLCache + stale fallback
│   ├── recommendations.py       # Deterministic rules engine over knowledge/recommendations.json
│   ├── assistant.py             # Grounding prompt builder, candidate ID validator, fallback synthesis
│   └── impact.py                # US EPA inhalation exposure + transport CO2 factor comparator
├── db/
│   ├── session.py               # SQLAlchemy 2.0 async engine + session dependency
│   ├── models.py                # Portable UUID/ARRAY ORM models (Postgres & SQLite test compatible)
│   └── repositories.py          # Explicit user_id-scoped queries
├── schemas/                     # Pydantic v2 models aligned 1:1 with docs/API_CONTRACT.yaml
└── knowledge/
    └── recommendations.json     # ~35 curated, source-cited entries (routine, indoor, transport, health, sustainable)

frontend/src/
├── app/                         # Router, QueryClient, AuthProvider, responsive shell
├── routes/                      # Onboarding, Today, Plan, Ask, Impact, Profile
├── components/
│   ├── aqi/                     # AirCard, PollutantBars, ForecastSparkline, StateBanners
│   └── ui/                      # Accessible shadcn/ui Radix primitives
├── features/                    # dashboard, plan, assistant, impact, profile, auth
└── lib/                         # api.ts (fetch wrapper + RFC 9457 parsing), supabase.ts, query.ts
```

## 5. CPCB NAQI Computation & Averaging Method

1. **Averaging**: Fetch `past_days=1` hourly series in local timezone (`Asia/Kolkata` / auto). Compute 24-hour mean for `pm2_5`, `pm10`, `nitrogen_dioxide`, `sulphur_dioxide`; 8-hour rolling/trailing mean for `ozone` and `carbon_monoxide` (converting CO from `µg/m³` to `mg/m³` by dividing by `1000`).
2. **Minimum Data Rule**: Requires valid data for **>= 3 pollutants**, with at least one being `pm2_5` or `pm10`; otherwise returns `category: "Insufficient Data"`, `value: null`.
3. **Sub-Index Linear Interpolation**:
   $$I_p = \frac{I_{\text{HI}} - I_{\text{LO}}}{B_{\text{HI}} - B_{\text{LO}}} (C_p - B_{\text{LO}}) + I_{\text{LO}}$$
   Overall NAQI = $\max(I_p)$, with `dominant_pollutant` reported. Values above 500 render `display_value: "500+"` under `Severe`.
4. **Transparency**: Always accompanied by `method_note: "Computed from Copernicus CAMS modelled data; approximates CPCB NAQI (2014) method"` and `is_modelled: true`.

## 6. Caching, Resilience & Fallbacks

| Layer | TTL / Policy | Failure Behavior |
| :--- | :--- | :--- |
| **Air Quality Cache** | 15 min per `(lat_2dp, lon_2dp)` | Stale-while-error returns last cached payload with `stale: true`; 502/503 only if cold. |
| **Weather Cache** | 30 min per `(lat_2dp, lon_2dp)` | Degrades weather context gracefully or serves stale. |
| **Geocode Cache** | 24 hours per normalized query | Returns 502 RFC 9457 with manual retry prompt. |
| **Assistant Cache** | 30 min per `hash(lat_2dp, lon_2dp, naqi_cat, profile_hash, norm_msg)` | Reduces Gemini free-tier RPD burn. |
| **Gemini Circuit Breaker** | Opens for 60s after 2 consecutive failures/timeouts (15s timeout, 1 retry on 429/5xx) | Seamlessly routes to deterministic `rules_fallback` (`200 OK`, `source: "rules_fallback"`). |

## 7. Architectural Decision Log (ADRs)

| ID | Decision | Rationale & Trade-offs |
| :--- | :--- | :--- |
| **ADR-001** | Single multi-stage Docker monolith (FastAPI serves API + Vite SPA) | Eliminates separate frontend hosting CORS/sync overhead; fits HF Spaces free CPU Basic cleanly. |
| **ADR-002** | Open-Meteo (CAMS Global) + server-side CPCB NAQI (2014) | Keyless, ₹0, reliable India coverage; ~45 km resolution trade-off mitigated by explicit `"Modelled"` labelling. |
| **ADR-003** | Free-Tier-only 3-stage LLM routing (`GEMINI_MODEL=gemini-3.5-flash-lite` primary, `GEMINI_SMART_MODEL=gemini-3.5-flash` for complex multi-factor queries, `GEMINI_FALLBACK_MODEL=gemma-4-31b-it` open-weight fallback) + deterministic `rules_fallback` | 100% ₹0 with no billing/prepay dependency; live-verified on Free Tier key (`200 OK`); zero PII ever sent to prompts (free-tier training terms); 30-min cache + `25/user/day` quota protect RPD. |
| **ADR-004** | Supabase Auth + local JWKS verification + backend-only DB writes + RLS defense-in-depth | Instant stateless auth checks (`ES256`/`RS256`), single backend authority for quota/validation, strong tenant isolation. |
| **ADR-005** | Hugging Face Spaces (Docker SDK) primary deploy, Render free tier fallback | HF Spaces provides 2 vCPU / 16 GB RAM with no credit card; avoids Cloud Run billing account requirement. |
| **ADR-006** | Stateless assistant (zero chat history stored in Postgres) | Protects household privacy, respects Supabase 500 MB free limit, simplifies GDPR/deletion flows. |
| **ADR-007** | Runtime public config via `GET /api/v1/config` | Keeps Docker image portable across environments without baking Supabase URL/key into Vite static bundles. |
