# Testing & Verification Plan — AirWise AI

## 1. Testing Strategy & Coverage Targets

AirWise AI uses a fast, deterministic testing pyramid designed for CI reliability without live external API flakiness:

- **Backend Coverage Gate**: **>= 85%** line/branch coverage via `pytest` + `pytest-cov`.
- **Frontend**: Unit & component tests via `Vitest` + `React Testing Library` + `MSW` + `vitest-axe`, plus Playwright E2E + `@axe-core/playwright`.
- **Accessibility Target**: Zero critical/serious `axe` violations; Lighthouse Accessibility **>= 95**.

## 2. Backend Test Suites (`backend/tests/`)

| Suite | Scope & Mandatory Cases | Tools |
| :--- | :--- | :--- |
| **NAQI Calculator (`test_naqi.py`)** | Table-driven boundary tests for all 6 pollutants (`pm2_5`, `pm10`, `no2`, `o3`, `co`, `so2`) across every CPCB NAQI category edge (`0`, `30`, `31`, `60`, `61`, `90`, `120`, `250`, `>250`, etc.), CO µg/m³->mg/m³ conversion, minimum 3 pollutants rule (including PM2.5 or PM10 requirement), `Insufficient Data` fallback, `>500` `"500+"` cap, dominant pollutant tie-breaking. | `pytest` (pure unit) |
| **Open-Meteo Adapters & Cache (`test_air_quality.py`)** | Mocked HTTP responses via `respx`; verifies `past_days=1` 24h/8h averaging, coordinate rounding to 2 dp, 15-min TTL cache hits, stale-while-error fallback (`stale: true`), upstream 5xx/timeout -> RFC 9457 `502`/`503`. | `pytest-asyncio`, `respx` |
| **JWT & Auth (`test_security.py`)** | Locally generated ephemeral ES256 keypair + stubbed JWKS endpoint; tests valid token, expired token (`401`), wrong `aud` (`401`), wrong `iss` (`401`), `HS256` / `none` algorithm downgrade (`401`), tampered signature (`401`), malformed header (`401`). | `PyJWT`, `cryptography`, `respx` |
| **Authorization & CRUD (`test_account_routes.py`)** | User A vs User B isolation on `/me/profile`, `/me/checklist`, `/me/saved`; User A attempting to `PATCH`/`DELETE` User B's UUID returns `404`; consent gate rejects non-`'none'` `sensitive_groups` when `health_data_consent=false` (`422`); `DELETE /me` cascades records and invokes mocked Supabase Admin delete. | `aiosqlite`, `httpx.AsyncClient` |
| **Rules Engine & Impact (`test_guidance.py`)** | Deterministic routine generation for Good vs Severe NAQI + sensitive flags; `POST /impact/estimate` separates exposure vs emissions, returns bounded ranges and assumptions. | `pytest` |
| **Gemini Assistant & Fallbacks (`test_assistant.py`)** | Mocked Gemini SDK responses: valid structured JSON; timeout (`15s`) -> `rules_fallback`; `429` quota error -> single retry then `rules_fallback`; invalid JSON -> `rules_fallback`; hallucinated `recommendation_id` stripped; rate limit (`5/min`) and daily quota (`25/day`) enforcement -> `429` RFC 9457; zero PII in prompt payload verified. | `pytest-asyncio`, `unittest.mock` |
| **OpenAPI Contract Parity (`test_contract.py`)** | Compares FastAPI `/openapi.json` paths, HTTP methods, and top-level response schemas against `docs/API_CONTRACT.yaml` to ensure zero spec drift. | `pyyaml`, FastAPI `TestClient` |

## 3. Frontend Test Suites (`frontend/src/**/*.test.tsx`)

- **Component & Accessibility Tests (`Vitest` + `RTL` + `vitest-axe`)**:
  - `AirCard` renders NAQI value, category word, distinct category icon, dominant pollutant, `Modelled (CAMS)` badge, and passes `vitest-axe` with 0 violations.
  - `Impact` screen visibly separates Personal Exposure vs Avoided Emissions and renders `"Estimate — assumptions shown"`.
  - `Ask` screen displays `Gemini` vs `Rules Fallback` badge, medical disclaimer, and renders text safely without HTML injection.
  - Loading skeletons, error retry, stale-data banner, and offline banner states via `MSW` mocks.
- **E2E Smoke & Accessibility (`Playwright` + `@axe-core/playwright`)**:
  - Guest visits `Today` (mocked API), searches city, views `Plan` & `Home Air`.
  - Authenticated flow (mocked Supabase session): edits profile with consent, adds/toggles checklist item, runs `Impact` comparison, asks question in `Ask`.
  - Runs `@axe-core/playwright` audit across main routes (`Today`, `Plan`, `Ask`, `Impact`, `Profile`) on mobile (`390x844`) and desktop (`1280x800`) viewports.

## 4. CI Pipeline (`.github/workflows/ci.yml`)

1. **`backend-quality`**: `uv run ruff check .`, `ruff format --check .`, `mypy app --strict`, `bandit -r app`, `pip-audit`.
2. **`backend-test-sqlite`**: `uv run pytest --cov=app --cov-fail-under=85`.
3. **`backend-test-postgres`**: Spins up `postgres:16` service container, applies `supabase/migrations/0001_init.sql`, runs DB repository & constraint tests against real Postgres.
4. **`frontend-quality-test`**: `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, Playwright smoke + axe.
5. **`security-and-container`**: `gitleaks`, `pnpm audit --audit-level=high`, `docker build .`, repo size check (`< 10 MB`).
