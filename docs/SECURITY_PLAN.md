# Security & Privacy Plan — AirWise AI

## 1. Security Posture & Principles

AirWise AI enforces **defense-in-depth**, **least privilege**, **data minimization**, and **zero client-side secret exposure** while maintaining a ₹0 infrastructure budget.

## 2. Authentication & Authorization Architecture

- **Identity Provider**: Supabase Auth (email + password, email verification, password reset) via `supabase-js` on the React client.
- **Local JWKS Verification (FastAPI)**:
  - Tokens are verified locally using `PyJWT[crypto]` (`PyJWKClient(..., cache_keys=True)`) against `https://<project-ref>.supabase.co/auth/v1/.well-known/jwks.json`.
  - Allowed algorithms strictly restricted to `["RS256", "ES256"]` (`HS256` and `none` explicitly rejected).
  - Standard claims enforced: `exp`, `aud="authenticated"`, and `iss=f"{SUPABASE_URL}/auth/v1"`.
- **Two-Layer Data Authorization**:
  - **Repository Layer**: Every query for `profiles`, `checklist_items`, `saved_recommendations`, and `assistant_usage` filters explicitly by `user_id == current_user.sub`. Cross-tenant lookups return `404 Not Found` (preventing ID enumeration).
  - **Database Layer**: PostgreSQL **Row-Level Security (RLS)** enabled on all 4 public tables (`auth.uid() = user_id` for `authenticated`; `anon` role denied all table access).
- **Account Deletion**: `DELETE /api/v1/me` uses `SUPABASE_SERVICE_ROLE_KEY` (server-side only, never sent to client) to delete the user via Supabase Admin API; database `ON DELETE CASCADE` removes all dependent records.

## 3. Secrets & Runtime Configuration Management

- **Server-Only Secrets** (configured in `.env` locally / Hugging Face Space Secrets in production):
  - `GEMINI_API_KEY`
  - `SUPABASE_SERVICE_ROLE_KEY`
  - `DATABASE_URL`
- **Public Runtime Config**: `GET /api/v1/config` exposes only `supabase_url` and `supabase_publishable_key` (safe public client key) so Vite builds remain 100% environment-agnostic and secret-free.
- **Repository Hygiene**: `.env*` ignored in `.gitignore`; `.env.example` documents variable names with placeholder strings only.

## 4. OWASP Top 10 & OWASP LLM Top 10 Mitigations

| Risk | Mitigation in AirWise AI |
| :--- | :--- |
| **A01 Broken Access Control** | Local JWKS auth dependency, `WHERE user_id = :sub` scoping, Postgres RLS, 404 on unowned resources. |
| **A02 Cryptographic Failures** | HTTPS in production (HF Spaces TLS), asymmetric ES256/RS256 JWT validation, no custom password hashing. |
| **A03 Injection** | Parameterized SQLAlchemy 2.0 ORM queries (zero raw string SQL), Pydantic v2 strict input validation (`lat`/`lon` bounds, `<= 500` char assistant input), no `dangerouslySetInnerHTML`. |
| **A05 Security Misconfiguration** | Strict security headers middleware, CORS restricted to `localhost:5173` in dev and same-origin in prod, non-root Docker user, generic RFC 9457 500 messages (stack traces never exposed). |
| **A06 Vulnerable Components** | Automated `pip-audit`, `pnpm audit`, `bandit -r app`, and `gitleaks` in GitHub Actions CI. |
| **A07 Auth Failures** | Supabase Auth rate-limiting + password policies, strict JWT claim checks, `GET /me` deletion cascade. |
| **A10 SSRF** | Outbound HTTP clients (`httpx`) connect ONLY to allowlisted hardcoded base URLs (`air-quality-api.open-meteo.com`, `api.open-meteo.com`, `geocoding-api.open-meteo.com`, `SUPABASE_URL`, Gemini SDK). User input never constructs URLs/hosts. |
| **LLM01 Prompt Injection** | User message placed inside explicit XML/markdown delimiters in Gemini user turn; system instruction forbids overriding grounding rules; structured JSON `response_schema` enforced; server validates every returned `recommendation_id` against the pre-selected `recommendations.json` candidate IDs and drops any unknown ID or oversized string. |
| **LLM02 Insecure Output Handling** | Gemini output is strictly parsed into Pydantic models (`summary`, `actions`, `caveats`, `out_of_scope`) and rendered as plain React text nodes — never HTML or Markdown-with-raw-HTML. |
| **LLM06 Sensitive Info Disclosure** | Zero PII (`email`, `display_name`, raw GPS coordinates) is ever transmitted to Gemini/Gemma — only coarse profile flags, rounded city label, and live NAQI/weather JSON (mandatory because Google AI Studio Free Tier prompts may be used by Google for product improvement). |
| **LLM04/10 DoS & Quota Protection** | `slowapi` rate limits (`5/min/user`) + Postgres `assistant_usage` cap (`25/day/user`) + global daily cap (`400/day`) + output token caps (`600`/`900`) + 30-min response cache + 15s timeout + circuit breaker + `gemma-4-31b-it` fallback + deterministic `rules_fallback`. |

## 5. HTTP Security Headers & Transport Controls

FastAPI security-headers middleware sets on all responses:
- `Content-Security-Policy`: `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self' https://<project-ref>.supabase.co; frame-ancestors 'none'; base-uri 'self'; form-action 'self'`
- `X-Content-Type-Options`: `nosniff`
- `Referrer-Policy`: `strict-origin-when-cross-origin`
- `Permissions-Policy`: `geolocation=(self), camera=(), microphone=(), payment=()`
- `Strict-Transport-Security`: `max-age=31536000; includeSubDomains` (when `ENVIRONMENT=production`)
- **Request Body Size Cap**: Middleware rejects bodies > 64 KB with `413` / RFC 9457 problem JSON.
- **Structured Logging**: JSON logs include `request_id`, method, path, status, latency_ms — explicitly scrubbing `Authorization` headers, tokens, emails, and user messages.

## 6. Privacy & Data Minimization

- **Coordinate Rounding**: Browser geolocation and manual selections are rounded to 2 decimal places (~1.1 km neighborhood grid) before API transmission, caching, or DB storage.
- **Consent-Gated Health Data**: `sensitive_groups` (`asthma`, `copd`, `heart`, `pregnancy`) cannot be stored unless `health_data_consent = true`, enforced by both Pydantic validation and PostgreSQL `CHECK` constraint.
- **Stateless Chat**: Assistant messages and responses are never saved to Postgres.

## 7. Threat Model Summary

| Threat | Impact | Likelihood | Control |
| :--- | :--- | :--- | :--- |
| Forged/alg-none JWT bypass | High | Low | `PyJWT` `algorithms=["RS256", "ES256"]`, `aud`/`iss` verified |
| Prompt injection causes fake medical/AQI claim | Medium | Medium | Candidate ID whitelist validation, plain-text rendering, medical disclaimer |
| Gemini free-tier quota DoS via spam | Medium | Medium | Per-user 5/min + 25/day DB quota + 30-min cache + rules fallback |
| Secret leakage in public <10 MB GitHub repo | Critical | Low | `.gitignore`, `.env.example`, `gitleaks` CI check |
| Cross-user checklist/profile access (IDOR) | High | Low | `user_id` repository filter + Postgres RLS |
