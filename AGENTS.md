# AGENTS.md — AirWise AI Engineering & Orchestration Guide

## 1. Project Overview

**AirWise AI — Urban Air Quality Assistant** (Hackathon Challenge 06) is a GenAI-powered environmental intelligence web application built to help Indian families and communities navigate severe winter smog and urban air pollution. It combines location-based Indian CPCB National AQI (NAQI) estimates, weather context, deterministic personalized rules, and grounded GenAI guidance to recommend low-emission daily routines, indoor air quality protections, and sustainable transport alternatives while separating **personal inhaled exposure** from **environmental emissions avoided**.

## 2. Repository Layout

```text
AirwiseAI/
├── AGENTS.md                        # Project engineering rules & conventions
├── Dockerfile                       # Multi-stage build (Node frontend -> Python FastAPI)
├── .env.example                     # Non-secret template of required runtime variables
├── .github/workflows/ci.yml         # Lint, typecheck, unit/contract/e2e tests, security scans
├── .autopilot/
│   ├── state.json                   # Project-scoped memory, active stack, risks, credentials
│   └── tasks.json                   # Dependency-ordered Phase 2 implementation queue
├── docs/                            # Phase 1 specifications & architecture contracts
│   ├── PROBLEM_STATEMENT.md
│   ├── PRD.md
│   ├── ARCHITECTURE.md
│   ├── API_CONTRACT.yaml
│   ├── DATABASE_SCHEMA.md
│   ├── UI_UX_SPEC.md
│   ├── INFRASTRUCTURE_COMPARISON.md
│   ├── SECURITY_PLAN.md
│   ├── TESTING_PLAN.md
│   └── RESEARCH_SOURCES.md
├── supabase/
│   └── migrations/
│       └── 0001_init.sql            # PostgreSQL schema, constraints, indexes, RLS policies
├── backend/
│   ├── pyproject.toml
│   ├── app/
│   │   ├── main.py                  # FastAPI entrypoint + SPA static file serving
│   │   ├── config.py                # pydantic-settings runtime configuration
│   │   ├── api/v1/                  # Route handlers matching docs/API_CONTRACT.yaml
│   │   ├── core/                    # Security (JWKS), errors (RFC 9457), rate_limit, headers, logging
│   │   ├── adapters/                # Open-Meteo, Gemini (google-genai), Supabase Admin
│   │   ├── services/                # naqi, air_quality, recommendations, assistant, impact
│   │   ├── db/                      # SQLAlchemy 2.0 async models, session, repositories
│   │   ├── schemas/                 # Pydantic v2 request/response schemas
│   │   └── knowledge/
│   │       └── recommendations.json # Curated, source-cited recommendation knowledge base
│   └── tests/
└── frontend/
    ├── package.json
    ├── vite.config.ts
    └── src/
        ├── app/                     # Router, providers, shell layout
        ├── routes/                  # Onboarding, Today, Plan, Ask, Impact, Profile
        ├── components/              # aqi/ (AirCard, PollutantBars, Sparkline), ui/ (shadcn)
        ├── features/                # Feature modules & hooks
        └── lib/                     # API client, Supabase auth client, TanStack Query setup
```

## 3. Toolchain & Commands

Prefer WSL Ubuntu or Windows with isolated project environments. Never weaken Windows security policies.

- **Python**: `3.12.10`, managed via `uv` (`pip install uv` if missing on Windows PATH, or inside WSL).
- **Node/Frontend**: Node `24.x`, managed via `pnpm` (`corepack enable pnpm` if missing on Windows PATH).
- **Containers**: Docker Desktop `29.x` for single-container parity & Hugging Face Spaces deployment.

### Standard Commands (Phase 2+)

```bash
# Backend (from backend/)
uv sync --dev
uv run ruff check .
uv run ruff format --check .
uv run mypy app --strict
uv run bandit -r app
uv run pytest --cov=app --cov-fail-under=85

# Frontend (from frontend/)
pnpm install --frozen-lockfile
pnpm lint
pnpm typecheck
pnpm test
pnpm build

# Container parity (from repo root)
docker build -t airwise-ai:local .
docker run --rm -p 7860:7860 --env-file .env airwise-ai:local
```

## 4. Coding Standards

- **Backend**:
  - Python 3.12+, strict typing everywhere (`mypy --strict` must pass).
  - Format & lint with `ruff`. No unused imports, no bare `except:`.
  - Pure domain logic (`compute_naqi`, rules engine, exposure/emission math) must remain free of I/O so it is fast and trivially unit-testable.
  - All HTTP error responses MUST follow RFC 9457 (`application/problem+json`) with `{type, title, status, detail, instance}`.
  - Every database repository method taking user data MUST accept `user_id` from verified JWT `sub` and scope queries with `WHERE user_id = :user_id`.
- **Frontend**:
  - TypeScript strict mode (`"strict": true`, `"noImplicitAny": true`). Never use `any`; define explicit interfaces matching `docs/API_CONTRACT.yaml`.
  - WCAG 2.2 AA compliance: semantic landmarks, `44px` minimum touch targets, `aria-live` updates, visible focus rings, and zero color-only indicators.
  - Self-host `Space Grotesk` and `Inter` via `@fontsource` (do not rely on external Google Fonts CDN in CSP).
  - Never render assistant output via `dangerouslySetInnerHTML`.

## 5. Data Honesty & Scientific Integrity Rules (Mandatory)

1. **Never invent live AQI readings, pollutant numbers, or scientific claims.** Every concrete number shown in docs/tests/demo must be labelled `(example)` or `(demo data)`.
2. **Label modelled estimates explicitly.** Open-Meteo uses Copernicus CAMS Global (~0.4° / ~45 km resolution), not ground monitoring stations. Always display `"Modelled estimate (CAMS), not a station measurement"` alongside `data_time` (IST) and `fetched_at`.
3. **Separate personal exposure from environmental emissions.** Never conflate wearing a mask / running a HEPA purifier (reduces **your inhaled dose**) with switching from a car to metro/cycling (reduces **environmental emissions**).
4. **Label all impact estimates and assumptions.** Display `"Estimate — assumptions shown"` with breathing rate, indoor/outdoor ratio, and CO2 factor citations from `docs/RESEARCH_SOURCES.md`. Describe PM/NOx reductions qualitatively unless backed by a verified local factor.
5. **Distinguish AI vs deterministic rules.** Always surface `source: "gemini" | "rules_fallback"` in the Ask UI, and display a medical disclaimer (no diagnosis or clinical advice).

## 6. Security Rules

- Secrets live ONLY in runtime environment variables (`GEMINI_API_KEY`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL`). Never commit `.env` or secret values.
- Frontend obtains public Supabase URL & publishable/anon key dynamically from `GET /api/v1/config` — no build-time secrets or embedded keys.
- Round GPS coordinates to 2 decimal places (~1.1 km) before leaving the client, caching, or persisting to PostgreSQL.
- Never send PII (`email`, `display_name`, raw coordinates) in Gemini prompts — send only coarse profile flags, city label, and rounded location context.
- Repository size MUST stay strictly under **10 MB** for Hackathon submission (no committed videos, large images, binaries, or lockfile bloat).

## 7. Testing & CI Gate

- Backend coverage gate: **>= 85%** via `pytest` + `respx` (mocked Open-Meteo & Gemini).
- Mandatory test suites: table-driven CPCB NAQI boundary tests, local ES256/RS256 JWKS verification tests, cross-user authorization isolation tests, rate-limit tests, Gemini failure/fallback/validation tests, and OpenAPI contract parity test against `docs/API_CONTRACT.yaml`.
- Frontend: Vitest + React Testing Library + MSW + `vitest-axe`, plus Playwright E2E smoke + `@axe-core/playwright`.

## 8. Model Routing & Autopilot Workflow

- **Pro**: Critical architectural decisions, schema/security design, complex debugging.
- **Flash**: Provider verification, research, backend/frontend feature implementation, integration tests.
- **Flash Lite**: Routine documentation, boilerplate updates, formatting.
- Project state and task dependencies are tracked in `.autopilot/state.json` and `.autopilot/tasks.json`. Always check `next_task` and respect `depends_on` ordering during Phase 2.
