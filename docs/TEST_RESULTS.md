# Test & Verification Results — AirWise AI

**Review Date:** 2026-11-29  
**Scope:** Independent QA & verification synthesis across Phase 2 automated suites (WSL), live local integration against external providers (`http://127.0.0.1:7860`), live browser verification (Playwright MCP), and Phase 3 pending checks.

---

## 1. Executive Summary

| Verification Category | Status | Scope / Result |
| :--- | :--- | :--- |
| **Backend Automated Checks (Mocked/Local)** | **PASS** | `ruff check`, `ruff format --check` (`42 files`), `mypy --strict` (`32 files`), `pyright` (`0 errors`), `deptry` (`0 issues`), `bandit` (`0 issues`), `pip-audit` (`0 vulns`), `semgrep` (`0 findings`), `pytest` (**78 passed in 15.58s**, **91.97% coverage**) |
| **Frontend Automated Checks (Mocked/Local)** | **PASS** | `eslint`, `tsc --noEmit`, `vitest` (**4 files, 7/7 passed**, `vitest-axe` 0 violations), `vite build` (`dist/assets/index-zkZbVwuU.js`), `pnpm audit --prod` |
| **Live External Integration & Contract Fuzzing (`127.0.0.1:7860`)** | **PASS** | **17/17 E2E checks passed** + **Schemathesis `--checks all`** (**315/315 cases passed, 0 failures in 142.64s** on `/health`, `/config`, `/me/profile` GET/PUT) |
| **Live Browser Verification (Playwright MCP)** | **PASS** | Verified desktop (`1280x800`) & mobile (`390x844`) across `/` and `/impact`: **Total console messages: 0 (Errors: 0, Warnings: 0)** |
| **Phase 3 / Container & CI Runner Checks** | **NOT YET RUN** | `docker build` parity test, GitHub Actions CI runner execution, live Hugging Face Space deployment, Lighthouse / `@axe-core/playwright` E2E run |

---

## 2. Mocked Automated Suites (No Live External Network Calls)

### 2.1 Backend Quality & Test Suite (WSL, CPython 3.12.10, `uv`)

| Command | Exit Code | Verified Output & Scope |
| :--- | :--- | :--- |
| `uv run ruff check .` | `0` | `All checks passed!` |
| `uv run ruff format --check .` | `0` | `42 files already formatted` |
| `uv run mypy app --strict` | `0` | `Success: no issues found in 32 source files` |
| `uvx pyright --pythonpath .venv/bin/python app` | `0` | `0 errors, 0 warnings, 0 informations` (resolved 5 baseline errors) |
| `uvx deptry .` | `0` | `Scanning 32 files... Success! No dependency issues found.` (removed unused `python-dotenv`, configured module mappings) |
| `uv run bandit -r app` | `0` | `No issues identified` (3,436 lines scanned, `0` `#nosec` suppressions) |
| `uv run pip-audit` | `0` | `No known vulnerabilities found` (run after final dependency change) |
| `uvx --from semgrep semgrep scan --config p/python --config p/fastapi` | `0` | `Ran 151 rules on 32 files: 0 findings` (verified prior to schema-validator-only tweak) |
| `uvx vulture app --min-confidence 80` | `1` (Pydantic `cls` params only) | Zero unused imports, functions, or variables; reports only 9 Pydantic `@classmethod` `cls` arguments |
| `uv run pytest --cov=app --cov-fail-under=90` | `0` | **78 passed in 15.58s**; **91.97% total coverage** (gate: `>= 90%`) |

#### Test Harness & Coverage Notes
- **Test Doubles Used:**
  - External Open-Meteo Air Quality, Weather Forecast, and Geocoding calls mocked via `respx`.
  - Gemini SDK (`google-genai`) responses, timeouts, `429` failures, and malformed JSON mocked via `unittest.mock`.
  - Database persistence in unit/route tests exercised against async `aiosqlite` (`sqlite+aiosqlite`).
  - JWT authentication tested using locally generated ephemeral `ES256` keypairs and stubbed JWKS responses.
  - OpenAPI contract parity (`backend/tests/test_contract.py`) verified against `docs/API_CONTRACT.yaml` (`/api/v1` paths, HTTP methods, `operationId`, 2xx status codes).
- **Coverage Highlights:**
  - `app/db/repositories.py` **100%**, `app/db/session.py` **97%**, `app/core/errors.py` **97%**, `app/schemas/account.py` **99%**, `app/schemas/air_quality.py` **100%**, `app/schemas/common.py` **100%**, `app/schemas/guidance.py` **97%**, `app/adapters/supabase_admin.py` **96%**, `app/services/impact.py` **100%**, `app/services/naqi.py` **98%**.
  - PostgreSQL persistence, enum types, constraints, and RLS behavior were additionally verified live against the provisioned Supabase database (see Section 3).

#### Backend Test Suites Present (`backend/tests/`)
- `test_naqi.py` — CPCB NAQI (2014) table-driven breakpoint, CO unit conversion, minimum pollutant (`>= 3` incl. PM2.5/PM10), `500+` cap, and tie-breaking tests.
- `test_air_quality.py` — Open-Meteo adapter averaging, 2-decimal-place coordinate rounding, 15-min TTL cache, stale-while-error fallback, and RFC 9457 upstream error mapping.
- `test_security.py` — Local JWKS `ES256`/`RS256` validation, `HS256`/`none` rejection, expired/tampered/wrong-`aud`/wrong-`iss` `401` handling.
- `test_account_routes.py` — Cross-user isolation (`404`), `health_data_consent` enforcement (`422`), checklist/saved CRUD, and `DELETE /api/v1/me` cascade + Supabase Admin delete call.
- `test_guidance.py` — Deterministic routine scoring across NAQI categories and `POST /api/v1/impact/estimate` exposure vs emissions separation.
- `test_assistant.py` — Prompt zero-PII inspection, candidate ID whitelist filtering, HTML stripping, circuit breaker, daily quota (`429`), and `rules_fallback`.
- `test_repositories_and_resilience.py` — Direct repository CRUD & consent invariants, `session.py` lifecycle, `SupabaseAdminClient` 502 handling, 64 KB payload `413` cap, cross-request singleton `GeminiCircuitBreaker` persistence & quota preservation on fallback, hallucinated-ID fallback to grounded candidates, boolean-coordinate rejection (`422`), JSON Schema float-int parity (`0.0`), and `405 Allow` multi-method header.
- `test_contract.py` — FastAPI `/openapi.json` parity check against `docs/API_CONTRACT.yaml`.

### 2.2 Frontend Quality & Test Suite (WSL, Node v26.13.1, `pnpm`)

| Command | Exit Code | Verified Output & Scope |
| :--- | :--- | :--- |
| `pnpm lint` (`eslint .` incl. `jsx-a11y`) | `0` | Clean (0 lint or accessibility rule errors) |
| `pnpm typecheck` (`tsc --noEmit`) | `0` | Clean (`strict: true`) |
| `pnpm test` (`vitest run`) | `0` | **4 test files, 7/7 tests passed** with `MSW` API mocks and `vitest-axe` (**0 accessibility violations**) |
| `pnpm build` (`vite build`) | `0` | Built `dist/assets/index-zkZbVwuU.js` (**798.78 kB** / gzip **228.90 kB**) and `dist/assets/index-Ieq6e1B2.css` (**43.81 kB** / gzip **8.52 kB**) with self-hosted `@fontsource` (`Inter`, `Space Grotesk`) |
| `pnpm audit --prod --audit-level=high` | `0` | `No known vulnerabilities found` in runtime production dependencies |
| `pnpm audit --audit-level=high` (incl. `devDependencies`) | Non-zero (advisory) | Reported **5 advisories** (2 critical / 3 moderate) inside dev-only `vitest > tinypool` (`<=2.1.0` / `<2.1.2`); not included in production `dist/` |

#### Frontend Test Files Present (`frontend/src/__tests__/`)
- `AirCard.test.tsx`
- `Ask.test.tsx`
- `Impact.test.tsx`
- `Navigation.test.tsx`

---

## 3. Live External Integration Verification (Local Server `http://127.0.0.1:7860`)

Executed against the running FastAPI + built SPA server with real `.env` credentials, live Open-Meteo APIs, live Supabase (`poccdzntztameinhefrd`, `ap-south-1`), and live Gemini Free Tier.

### 3.1 End-to-End API & Persistence Checks (**17/17 Passed**)

| # | Check | Result | Observed Evidence |
| :--- | :--- | :--- | :--- |
| 1 | `GET /` (SPA root) | **PASS (`200`)** | Served built SPA HTML with security headers (`CSP`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `X-Request-ID`) |
| 2 | `GET /plan` (SPA client-route fallback) | **PASS (`200`)** | Served `index.html` fallback with security headers |
| 3 | `GET /api/v1/health` | **PASS (`200`)** | Healthy status JSON |
| 4 | `GET /api/v1/config` | **PASS (`200`)** | Returned public `supabase_url` and `supabase_publishable_key` (no server secrets) |
| 5 | `GET /api/v1/geocode?q=Delhi` | **PASS (`200`)** | Live Open-Meteo geocoding results returned |
| 6 | `GET /api/v1/air-quality?lat=28.6139&lon=77.2090` | **PASS (`200`)** | Live CAMS NAQI `324` (`Very Poor`), `pm2_5`, `is_modelled: true`, coordinates rounded to 2 decimal places (`28.61`, `77.21`) |
| 7 | `GET /api/v1/recommendations?lat=28.61&lon=77.21` | **PASS (`200`)** | Deterministic guidance blocks returned |
| 8 | Invalid JWT on protected route | **PASS (`401`)** | Returned RFC 9457 `application/problem+json` error |
| 9 | Real Supabase Auth `ES256` sign-in | **PASS** | Issued live Supabase `ES256` JWT verified locally via JWKS |
| 10 | `PUT /api/v1/me/profile` | **PASS** | Persisted profile in Supabase Postgres |
| 11 | `GET /api/v1/me/profile` | **PASS** | Retrieved persisted profile from Supabase Postgres |
| 12 | `POST /api/v1/me/checklist` | **PASS** | Created checklist item in `checklist_items` |
| 13 | `PATCH /api/v1/me/checklist/{id}` | **PASS** | Updated completion timestamp |
| 14 | `POST /api/v1/me/saved` | **PASS** | Created saved recommendation in `saved_recommendations` |
| 15 | `POST /api/v1/impact/estimate` | **PASS** | Computed live PM2.5-grounded exposure & CO2e comparison |
| 16 | `POST /api/v1/assistant/chat` (Live Gemini Free Tier) | **PASS (`200`)** | Returned `source: "gemini"`, `actions: 3`, grounded summary citing modelled CAMS NAQI |
| 17 | `DELETE /api/v1/me` | **PASS (`204`)** | Deleted test user via Supabase Admin API + cascaded all Postgres records; test user cleanup verified |

### 3.2 Schemathesis Property-Based API Fuzzing (`--checks all`)

- **Command:** `uvx schemathesis run http://127.0.0.1:7860/openapi.json --include-path /api/v1/health --include-path /api/v1/config --include-path /api/v1/me/profile --checks all` (with live ES256 Bearer token)
- **Result:** **PASS** — **Coverage 4/4 passed**, **Fuzzing 4/4 passed**, **315/315 generated test cases passed**, **0 failures in 142.64s** (`OPTIONS /api/v1/me/profile` returns `405` with `Allow: GET, PUT`, bool-to-float/int coercion rejected `422`, conditional `health_data_consent` invariant enforced and documented in OpenAPI 3.1.0).

### 3.3 Live Browser Verification (Playwright MCP against `http://127.0.0.1:7860`)

- **Viewports Checked:** Desktop (`1280x800`) and Mobile (`390x844`).
- **Verified Behaviors:**
  - City preset selection (`Delhi`) updates Air Card to live NAQI `324 Very Poor` with `aria-live` status announcement.
  - Navigation works across `Today`, `Plan`, `Home Air` (`/plan?tab=home-air`), `Ask`, `Impact`, and `Profile`.
  - Keyboard `Tab` focus movement verified.
  - Mobile (`390x844`) renders the 5-tab bottom navigation bar (`Today`, `Plan`, `Ask`, `Impact`, `Profile`).
- **Console & Network Check (Post-Audit Fix):**
  - Added inline SVG data-URI favicon to `frontend/index.html` and gated initial `/impact` auto-calculation on `isAuthenticated` (`frontend/src/routes/Impact.tsx`).
  - Re-verified `/` and `/impact` on desktop (`1280x800`) and mobile (`390x844`): **Total console messages: 0 (Errors: 0, Warnings: 0)**.

---

## 4. Unrun / Phase 3 Verification Scope

The following checks are defined in `docs/TESTING_PLAN.md` and `.github/workflows/ci.yml` but have **not** been executed yet:

1. **Docker Multi-Stage Container Parity (`Dockerfile`):** `docker build -t airwise-ai:local .` and container smoke run on port `7860`.
2. **GitHub Actions CI Workflow (`.github/workflows/ci.yml`):** Live execution on `ubuntu-latest` runners (`backend-quality-and-tests`, `frontend-quality-and-tests`, `security-and-repo-budget`, `docker-build-check`). Note: `.github/workflows/ci.yml` currently runs `pytest` against `aiosqlite` without a separate `postgres:16` service job (live Postgres verification was performed against Supabase instead).
3. **Public Hugging Face Spaces Deployment:** Live Space build, Secrets configuration, and public URL smoke check.
4. **Automated Full-Page Playwright + `@axe-core/playwright` & Lighthouse Audit:** Dedicated E2E test suite (`frontend/e2e/` is not yet created) and Lighthouse Accessibility (`>= 95`) scoring against the deployed build.
