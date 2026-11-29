# Security & Privacy Review Report — AirWise AI

**Review Date:** 2026-11-29  
**Reviewer Role:** Independent QA & Security Reviewer  
**Scope:** Static inspection of `backend/`, `frontend/src/`, `supabase/migrations/0001_init.sql`, `Dockerfile`, `.github/workflows/ci.yml`, `.env.example`, combined with verified SAST, dependency audit, secret-scan, and Supabase security advisor outputs.

---

## 1. Overall Security Posture

| Control Domain | Status | Evidence Summary |
| :--- | :--- | :--- |
| **Authentication & JWT Validation** | **PASS** | Local JWKS (`ES256`/`RS256` only), 30s leeway, strict `exp`/`sub`/`aud`/`iss` validation |
| **Authorization & Tenant Isolation** | **PASS** | `user_id` scoping on all repository queries + PostgreSQL RLS on all 4 tables (0 Supabase security lints) |
| **Secrets & Runtime Config** | **PASS** | Server secrets isolated to runtime env; `GET /api/v1/config` exposes only public Supabase URL & publishable key; `gitleaks` 0 leaks |
| **OWASP Top 10 Controls** | **PASS** | Parameterized ORM, RFC 9457 error handling, SSRF host allowlists, 64 KB body cap, CSP & security headers, non-root Docker UID 1000 |
| **OWASP LLM Top 10 Controls** | **PASS** | Zero PII in prompts, XML-delimited user input, structured JSON schema, candidate ID whitelist, plain-text React rendering, quota/circuit-breaker guards |
| **Static & Supply-Chain Scans** | **PASS (with dev-only note)** | `bandit` (`3,436` LOC) 0 issues, `semgrep` (`151` rules) 0 findings, `deptry` 0 issues, `pip-audit` 0 vulns, `pnpm audit --prod` 0 vulns; dev-only `vitest > tinypool` advisories documented below |
| **Repository Size Budget** | **PASS** | Non-ignored source directory **1.8 MB** (`du -sh`) — well under the **10 MB** hackathon limit |

---

## 2. Authentication & Authorization Verification

### 2.1 Local JWKS JWT Verification (`backend/app/core/security.py`)
- **Algorithm Restriction:** `ALLOWED_JWT_ALGORITHMS = ["ES256", "RS256"]` (line 17). `verify_token` checks `header.get("alg")` before key lookup and passes `algorithms=ALLOWED_JWT_ALGORITHMS` to `jwt.decode`, blocking `HS256` key-confusion and `alg=none` downgrade attacks.
- **Claims & Clock Skew:** Enforces `audience="authenticated"`, `issuer=f"{base_url}/auth/v1"`, `leeway=30`, and `options={"require": ["exp", "sub", "aud", "iss"]}` (lines 72–80). Parses `sub` strictly as `UUID(sub_raw)`.
- **Transport Hardening:** `HttpxPyJWKClient` fetches `.well-known/jwks.json` using `httpx.Client(timeout=5.0, follow_redirects=False)` with `cache_keys=True`.
- **Error Hygiene:** All malformed header, unsupported algorithm, JWK fetch, or decode failures raise `AppError(status_code=401, ...)` serialized as RFC 9457 `application/problem+json` without leaking cryptographic details.

### 2.2 Two-Layer Data Authorization (`backend/app/db/repositories.py` + `supabase/migrations/0001_init.sql`)
- **Repository Layer (`repositories.py`):**
  - `ProfileRepository` filters strictly by `Profile.id == user_id` (and `delete_all_user_data` deletes across all 4 tables by `user_id`/`id`).
  - `ChecklistRepository` scopes `list_for_date`, `create_or_get`, `set_completed`, and `delete_item` with `ChecklistItem.user_id == user_id`. Cross-user `PATCH`/`DELETE` returns `None`/`False`, surfaced as `404 Not Found` in `backend/app/api/v1/account.py` (preventing IDOR and cross-tenant ID enumeration).
  - `SavedRepository` scopes `list_all`, `upsert`, and `delete_saved` with `SavedRecommendation.user_id == user_id`.
  - `AssistantUsageRepository` scopes per-user quota reads and increments with `AssistantUsage.user_id == user_id`.
- **Database Layer (`0001_init.sql`):**
  - RLS enabled (`ENABLE ROW LEVEL SECURITY`) on `public.profiles`, `public.checklist_items`, `public.saved_recommendations`, and `public.assistant_usage` (lines 119–122).
  - `SELECT`, `INSERT`, `UPDATE`, and `DELETE` policies bound to `TO authenticated` using `(select auth.uid()) = id` / `user_id` (lines 125–162).
  - **Supabase Advisors Check (`poccdzntztameinhefrd`):** **0 security lints** reported.
- **Health Consent & Privacy Controls:**
  - `ProfileUpsertRequest.enforce_health_consent` (`backend/app/schemas/account.py`), `_validate_health_consent` (`repositories.py`), DB check constraint `chk_sensitive_requires_consent` (`0001_init.sql`), and client-side sanitization (`upsertMyProfile` in `frontend/src/lib/api.ts`) all enforce that `sensitive_groups` cannot contain clinical categories unless `health_data_consent` is `true`.
  - GPS coordinates are rounded to 2 decimal places (~1.1 km) on both client (`roundCoord2dp` in `frontend/src/lib/api.ts`) and server (`ProfileUpsertRequest`, `AssistantChatRequest`, `ImpactEstimateRequest`, `ProfileRepository.upsert`, `OpenMeteoClient`).

---

## 3. OWASP Top 10 Verification

| Category | Verified Implementation |
| :--- | :--- |
| **A01 Broken Access Control** | `CurrentUserDep` required on `/api/v1/me/*`, `POST /api/v1/assistant/chat`, and `POST /api/v1/impact/estimate`. Repository queries scope by `user.sub` + Postgres RLS enforces `auth.uid()`. |
| **A02 Cryptographic Failures** | Delegated authentication to Supabase Auth (`ES256`/`RS256`); zero custom password hashing. HSTS (`max-age=31536000; includeSubDomains`) enabled when `ENVIRONMENT == "production"` (`backend/app/core/headers.py`). |
| **A03 Injection & XSS** | SQLAlchemy 2.0 parameterized ORM queries (`models.py`, `repositories.py`) with zero raw SQL string interpolation. Pydantic v2 input bounds (`message` `2..500`, `lat`/`lon`, `minutes` `1..720`, `km` `0..500`). Frontend has **0 occurrences** of `dangerouslySetInnerHTML` across `frontend/src/`. |
| **A05 Security Misconfiguration** | `SecurityAndObservabilityMiddleware` (`headers.py`) enforces `MAX_BODY_BYTES = 65536` (`413` RFC 9457), `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: geolocation=(self), camera=(), microphone=(), payment=()`, `CSP` (`default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self' <SUPABASE_URL>; frame-ancestors 'none'; base-uri 'self'; form-action 'self'`), and `X-Request-ID`. Generic 500 handler (`errors.py`) hides stack traces. Non-root `USER airwise` (UID `1000`) in `Dockerfile`. |
| **A06 Vulnerable Components** | `bandit -r app`: 0 issues (3,436 lines); `semgrep` (`p/python`, `p/fastapi`): 0 findings across 151 rules; `pip-audit`: 0 known vulnerabilities; `pnpm audit --prod --audit-level=high`: 0 known vulnerabilities. *(Dev-only note: `pnpm audit --audit-level=high` flagged 5 advisories — 2 critical / 3 moderate — in `vitest > tinypool` `<=2.1.0` / `<2.1.2`; `vitest` is a devDependency and is not bundled into `frontend/dist/`.)* |
| **A07 Identification & Auth Failures** | `safeSignOut()` (`frontend/src/lib/supabase.ts`) falls back to `{ scope: 'local' }` if network signout fails. `DELETE /api/v1/me` (`account.py` + `supabase_admin.py`) deletes the Auth user via server-only `SUPABASE_SERVICE_ROLE_KEY` and purges DB records. |
| **A08 Software & Data Integrity** | Lockfiles pinned (`backend/uv.lock`, `frontend/pnpm-lock.yaml`) and enforced in `Dockerfile` (`uv sync --frozen`, `pnpm install --frozen-lockfile`). Self-hosted `@fontsource` fonts eliminate external font CDN dependencies under `font-src 'self'`. |
| **A09 Security Logging & Monitoring** | `backend/app/core/logging.py` emits single-line JSON logs containing only `timestamp`, `level`, `logger`, `message`, `request_id`, `method`, `path`, `status`, `latency_ms`, and `event` — explicitly omitting headers, tokens, emails, and request bodies. |
| **A10 Server-Side Request Forgery (SSRF)** | `OpenMeteoClient` (`backend/app/adapters/open_meteo.py`) validates every outbound URL against `https` + `ALLOWED_HOSTS` (`air-quality-api.open-meteo.com`, `api.open-meteo.com`, `geocoding-api.open-meteo.com`) with `follow_redirects=False`. `SupabaseAdminClient` and `HttpxPyJWKClient` target only configured `SUPABASE_URL` with `follow_redirects=False`. |

---

## 4. OWASP LLM Top 10 Verification (`gemini.py` & `assistant.py`)

| LLM Risk | Verified Control |
| :--- | :--- |
| **LLM01 Prompt Injection** | `_build_prompt` (`backend/app/services/assistant.py`, lines 163–168) replaces `<`/`>` in user input with `[`/`]` and wraps it inside `<user_question>...</user_question>`. `SYSTEM_INSTRUCTION` explicitly directs the model to treat `<user_question>` as untrusted data and ground answers only in `LIVE_CONTEXT` and `CANDIDATE_RECOMMENDATIONS`. `_validate_gemini_output` (lines 217–235) enforces a strict candidate ID whitelist (`candidate_map.get(action_ref.recommendation_id)`), dropping any unknown or duplicate IDs. |
| **LLM02 Insecure Output Handling** | `GeminiAssistantAdapter._invoke_model` (`backend/app/adapters/gemini.py`) constrains responses to `GeminiAssistantOutput` (`summary <= 700` chars, `actions <= 5`, `why_now <= 240` chars, `caveats <= 4`, `out_of_scope: bool`). `_validate_gemini_output` strips HTML tags (`_HTML_TAG_RE`) before returning JSON, and `frontend/src/routes/Ask.tsx` renders all fields as plain React text nodes (no HTML/Markdown parser, zero `dangerouslySetInnerHTML`). |
| **LLM04 Model Denial of Service / Cost Exhaustion** | Multi-layered caps: `slowapi` `@limiter.limit("5/minute")` on `POST /api/v1/assistant/chat` (`guidance.py`); Postgres daily user quota (`ASSISTANT_DAILY_USER_QUOTA=25`) -> HTTP `429` with `Retry-After: 3600`; global daily cap (`ASSISTANT_DAILY_GLOBAL_CAP=400`) -> deterministic `rules_fallback`; 30-min `TTLCache` (`maxsize=256`); output token caps (`600` / `900`); 20s `asyncio.wait_for` timeout (`gemini.py` line 139); `GeminiCircuitBreaker` (opens 60s after 2 consecutive failures); 3-tier model fallback (`gemini-3.5-flash-lite` / `gemini-3.5-flash` -> `gemma-4-31b-it` -> deterministic `rules_fallback`). |
| **LLM06 Sensitive Information Disclosure** | `_build_prompt` (`assistant.py` lines 122–152) constructs `live_context` using only `city_label` (fallback `"Selected neighborhood"`), 2-decimal-place rounded coordinates, NAQI/weather telemetry, and coarse boolean/enum household flags. `email`, `display_name`, `user_id`, and raw GPS coordinates are never included in Gemini prompts. Assistant Q&A turns are stateless (never persisted in Postgres). |
| **LLM09 Overreliance / Misinformation** | `_validate_gemini_output` ensures a Copernicus CAMS modelled-estimate caveat is always present; `AssistantChatResponse` always includes `source: "gemini" | "rules_fallback"` and `MEDICAL_DISCLAIMER`, both surfaced visibly in `frontend/src/routes/Ask.tsx`. |

---

## 5. Secret Scanning, Dependency Audit & Minor Observations

- **Secret Scanning:** `gitleaks git -v .` and `gitleaks detect --no-git` across `backend/`, `frontend/src/`, and `docs/` found **0 leaks**. `.env.example` contains placeholder values only.
- **Repository Budget:** Non-ignored source repository size is **1.8 MB** (`du -sh`), comfortably within the `< 10 MB` limit.
- **Post-Audit Hardening & Notes:**
  1. **Dev-only `vitest > tinypool` advisories:** `pnpm audit --audit-level=high` reported 5 advisories (2 critical / 3 moderate) inside dev-only `vitest > tinypool` (`<=2.1.0` / `<2.1.2`). Production runtime dependencies (`pnpm audit --prod --audit-level=high`) have **0 vulnerabilities**, and `Dockerfile` runs `pnpm build` in a build stage without copying `node_modules` into the runtime image. Upgrading `vitest` when convenient will clear the dev audit warning.
  2. **Guest `/impact` guard resolved:** `frontend/src/routes/Impact.tsx` now guards initial auto-calculation on `isAuthenticated && accessToken`, eliminating spurious unauthenticated `401` console/network entries (**0 errors, 0 warnings** in Playwright).
  3. **JSON type strictness & quota preservation:** `ProfileUpsertRequest` (`StrictBool`, `StrictStr`, bool-guarded coordinates/ints) prevents boolean coercion (`false -> 0.0`), and `AssistantService.chat` increments daily Gemini quota only after a successful GenAI response (`rules_fallback` no longer consumes quota).
  4. **LLM timeout constant (`20.0s`):** `backend/app/adapters/gemini.py` enforces `timeout=20.0` in `asyncio.wait_for`, safely bounding request latency and triggering `rules_fallback` on timeout.
