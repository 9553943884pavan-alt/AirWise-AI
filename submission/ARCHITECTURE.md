# System Architecture — AirWise AI

## 1. Deployment Topology

AirWise AI uses a **single-container monolith** deployed on Render Free Web Service (Docker runtime, Singapore region, URL: https://airwise-ai-5eco.onrender.com), backed by managed Supabase PostgreSQL + Auth (`ap-south-1` Mumbai), Open-Meteo Copernicus CAMS APIs, and Google Gemini Developer API (Free Tier).

```text
Browser (React 19 + TS SPA)
  │
  ├── HTTPS same-origin GET /, /plan, /ask, /impact, /profile
  ├── HTTPS GET /api/v1/config  ──> Public SUPABASE_URL + SUPABASE_PUBLISHABLE_KEY
  ├── Direct Supabase Auth      ──> ES256 JWT issued by Supabase Auth
  └── HTTPS /api/v1/*           ──> FastAPI (uvicorn, Python 3.12, port $PORT / 7860)
        ├── Local JWKS Verifier (ES256/RS256)
        ├── Shared lifespan httpx.AsyncClient pool (SSRF allowlists, no redirects)
        │     ├── Open-Meteo AQ / Forecast / Geocoding + In-process TTLCache + LKG stale fallback
        │     ├── Google GenAI SDK (3-stage Free Tier chain + Circuit Breaker + rules_fallback)
        │     └── Supabase Admin API (service-role DELETE /api/v1/me only)
        └── SQLAlchemy 2.0 Async + asyncpg (statement_cache_size=0) ──> Supabase Postgres Pooler (RLS active)
```

## 2. Backend Module Structure (`backend/app/`)

- `main.py`: Lifespan-managed shared `httpx.AsyncClient` and async SQLAlchemy engine cleanup, CORS middleware, `SecurityAndObservabilityMiddleware`, API v1 router mount, and native FastAPI SPA serving (`frontend/dist`).
- `config.py`: `pydantic-settings` configuration with automatic `postgresql+asyncpg://` normalization.
- `core/`: `security.py` (JWKS validation, 30s clock-skew leeway), `errors.py` (RFC 9457 `application/problem+json` handlers + complete `405 Allow` resolution), `headers.py` (CSP, HSTS in production, 64 KB body limit, `X-Request-ID`), `rate_limit.py` (`slowapi`), and `logging.py` (token-free structured JSON).
- `adapters/`: `open_meteo.py` (host-allowlisted upstream client), `gemini.py` (cached singleton client, `GeminiCircuitBreaker`, `thinking_level=None`, 20s timeout), `supabase_admin.py` (account deletion).
- `services/`: Pure domain logic (`naqi.py`, `recommendations.py`, `impact.py`) separated from async orchestration (`air_quality.py`, `assistant.py`).
- `db/`: `models.py`, `session.py`, and `user_id`-scoped `repositories.py`.
- `schemas/`: Strict Pydantic v2 schemas (`StrictBool`, `StrictStr`, bool-guarded numbers, conditional OpenAPI 3.1.0 health-consent schema).

## 3. Frontend Structure (`frontend/src/`)

- Route-level code splitting in `app/App.tsx`: eager `Today` landing view plus lazy-loaded `Plan`, `Ask`, `Impact`, `Profile`, `Auth`, and `LandingOnboarding` chunks.
- Self-hosted `@fontsource/space-grotesk` and `@fontsource/inter` fonts (`font-src 'self'`).
- Runtime auth bootstrap via `GET /api/v1/config` (zero secrets baked into JS bundles).
