# Deployment Guide & Operations Runbook — AirWise AI

## 1. Production Architecture (₹0 Free Tier)

- **Hosting:** Render Free Web Service (`airwise-ai`, Service ID `srv-dc639617lnhs73dsbeag`, Singapore region, Docker runtime, `Dockerfile`).
- **Live URL:** https://airwise-ai-5eco.onrender.com
- **Database & Auth:** Supabase Free Tier (`poccdzntztameinhefrd`, `ap-south-1` Mumbai), migrated via [supabase/migrations/0001_init.sql](../supabase/migrations/0001_init.sql).
- **CI/CD:** [GitHub Actions CI](../.github/workflows/ci.yml) + Render `autoDeploy: yes` on `main`.

## 2. Required Environment Variables

Configure all secrets ONLY in the Render Environment Dashboard (never in Git):

- `ENVIRONMENT=production`
- `APP_VERSION=1.0.0`
- `CORS_ORIGINS=https://airwise-ai-5eco.onrender.com`
- `GEMINI_API_KEY` (Google AI Studio Free Tier key)
- `GEMINI_MODEL=gemini-3.5-flash-lite`
- `GEMINI_SMART_MODEL=gemini-3.5-flash`
- `GEMINI_FALLBACK_MODEL=gemma-4-31b-it`
- `GEMINI_MAX_OUTPUT_TOKENS=600`
- `GEMINI_SMART_MAX_OUTPUT_TOKENS=900`
- `ASSISTANT_DAILY_USER_QUOTA=25`
- `ASSISTANT_DAILY_GLOBAL_CAP=400`
- `SUPABASE_URL=https://poccdzntztameinhefrd.supabase.co`
- `SUPABASE_PUBLISHABLE_KEY` (public anon/publishable key served via `/api/v1/config`)
- `SUPABASE_SERVICE_ROLE_KEY` (server-only, used strictly by `DELETE /api/v1/me`)
- `DATABASE_URL` (`postgresql+asyncpg://...` Supabase session/transaction pooler URI)
- `RATE_LIMIT_ENABLED=true`

## 3. Supabase Auth URL Setup (Manual Check for Email Links / Resets)

In the Supabase Dashboard (`Authentication -> URL Configuration` for `poccdzntztameinhefrd`):
- Set **Site URL** to `https://airwise-ai-5eco.onrender.com`
- Add `https://airwise-ai-5eco.onrender.com/**` to **Redirect URLs** so email verification and password-reset links redirect cleanly to production.

## 4. Rollback & Free-Tier Hugging Face Alternative

- **Render Rollback:** In Render Dashboard -> `airwise-ai` -> `Events` / `Deploys`, select the previous healthy deploy (`status: live`) and click **Rollback to this deploy**, or revert the offending Git commit on `main`.
- **Hugging Face Spaces Fallback:** Create a Docker SDK Space on port `7860`, copy `.env` secrets to Space Secrets with `CORS_ORIGINS=https://<space-url>.hf.space`, and push `main` using `Dockerfile` (which defaults to `--port ${PORT:-7860}`).
