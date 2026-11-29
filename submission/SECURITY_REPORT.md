# Security Report — AirWise AI

**Audit Date:** 2026-11-29  
**Live Environment Tested:** https://airwise-ai-5eco.onrender.com (`srv-dc639617lnhs73dsbeag`)

## 1. Security Verification Summary

| Domain | Verification Tool / Test | Outcome |
| :--- | :--- | :--- |
| **Static Python Security** | `uv run bandit -r app` | **0 issues** (`3,436` LOC, `0` `#nosec`) |
| **SAST Rules (`p/python`, `p/fastapi`)** | `uvx semgrep scan` | **0 findings** across `151` rules / `32` files |
| **Secret Scanning** | `gitleaks git -v .` & `gitleaks detect --no-git` | **0 leaks** across git history & all source trees |
| **Container Image Scan** | `aquasec/trivy:latest image --severity HIGH,CRITICAL` | **0 CRITICAL**, **0 HIGH/CRITICAL in Python/uv app packages**, **0 secrets**; `54 HIGH` in upstream Debian 13.8 OS base packages |
| **Dependency Audits** | `uv run pip-audit`, `pnpm audit --prod` | **0 vulnerabilities** (`devDependency` `vitest > tinypool` retains upstream advisory, excluded from container runtime) |
| **Supabase Database Advisors** | Postgres RLS & linter | RLS active on all 4 tables (`profiles`, `checklist_items`, `saved_recommendations`, `assistant_usage`), **0 security lints** |

## 2. Implemented Controls

- **Authentication:** Managed Supabase Auth; backend validates JWTs locally via JWKS restricted to `ES256`/`RS256` (`ALLOWED_JWT_ALGORITHMS`), rejecting `HS256` and `none` algorithms, with strict `exp`/`sub`/`aud`/`iss` verification and 30s clock-skew tolerance (`backend/app/core/security.py`).
- **Authorization & Isolation:** Every account repository query filters explicitly by verified JWT `sub` (`WHERE user_id = :user_id`), reinforced by Postgres RLS (`auth.uid()`). Live production testing confirmed cross-user `PATCH`/`DELETE` returns `404` (preventing enumeration/IDOR).
- **Privacy & Consent:** GPS coordinates rounded to 2 decimal places (~1.1 km) on client and server. `sensitive_groups` storage enforces `health_data_consent=true` across Pydantic conditional validation (`ProfileUpsertRequest`), repository guards, SQL check constraints, and API sanitization.
- **GenAI Prompt Injection & Output Safety:** Prompts never include `email`, `display_name`, `user_id`, or unrounded coordinates. User input has `<`/`>` neutralized and is delimited in `<user_question>...</user_question>`, schema-constrained (`GeminiAssistantOutput`), candidate-ID whitelisted, HTML-stripped server-side, and rendered as plain React text nodes.
- **Transport, SSRF & Container Hardening:** HSTS (`max-age=31536000; includeSubDomains`), strict `CSP`, `nosniff`, `Permissions-Policy`, `64 KB` request body limit (`413`), HTTPS host allowlists (`open_meteo.py`) with `follow_redirects=False`, strict single-origin `CORS_ORIGINS=https://airwise-ai-5eco.onrender.com`, non-root container user `airwise` (UID `1000`).
