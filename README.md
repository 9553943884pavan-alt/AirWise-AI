# AirWise AI — Urban Air Quality Assistant

**AirWise AI** (Hackathon Challenge 06) is a GenAI-powered environmental intelligence web application built to help Indian households and communities navigate severe winter smog and urban air pollution.

- **Live Web Application:** [https://airwise-ai-5eco.onrender.com](https://airwise-ai-5eco.onrender.com)
- **Public GitHub Repository:** [https://github.com/9553943884pavan-alt/AirWise-AI](https://github.com/9553943884pavan-alt/AirWise-AI)
- **Backend API Base:** `https://airwise-ai-5eco.onrender.com/api/v1`
- **Interactive OpenAPI Docs:** [https://airwise-ai-5eco.onrender.com/docs](https://airwise-ai-5eco.onrender.com/docs)

It combines **Copernicus CAMS Global** air quality and weather forecasts (via Open-Meteo), server-computed **CPCB National Air Quality Index (NAQI, 2014)** breakpoints, deterministic household protection rules, a **Free-Tier Gemini** grounded assistant, and an explainable **Personal Exposure vs. Environmental Emissions** impact comparator.

---

## Core Features (P0 Implemented)

- **Live Location-Based CPCB NAQI Dashboard (`Today`)**: Computes 24h/8h pollutant averages (`PM2.5`, `PM10`, `NO2`, `O3`, `CO`, `SO2`) and CPCB NAQI (0–500+) with category icon/text/color redundancy, weather dispersion notes, 24h forecast sparkline, best outdoor window, and explicit `"Modelled estimate (CAMS), not a station measurement"` provenance.
- **Household & Lifestyle Profiles (`Onboarding` / `Profile`)**: Rounded coordinates (2 decimal places, ~1.1 km), household size, children/elderly flags, commute mode/duration, cooking fuel, indoor smoking, air purifier ownership, and consent-gated `sensitive_groups`.
- **Grounded GenAI Assistant (`Ask`)**: Server-side `google-genai` integration (`gemini-3.5-flash-lite` primary, `gemini-3.5-flash` complex multi-factor routing, `gemma-4-31b-it` fallback, deterministic `rules_fallback` safety net). Constrained to curated, source-cited candidates in `backend/app/knowledge/recommendations.json` with zero PII in prompts, plain-text rendering, and medical disclaimer.
- **Daily Routine, Action Checklist & Home Air (`Plan`)**: Time-blocked guidance (`Morning`, `Midday`, `Commute`, `Evening`), interactive daily checklist CRUD, and indoor air hacks (`Home Air` tab, explicitly warning against ozone-generating purifiers).
- **Explainable Impact Comparator (`Impact`)**: Separates **Personal Inhaled Exposure** (estimated µg dose range with US EPA inhalation assumptions) from **Environmental Emissions Avoided** (CO₂ kg estimate + qualitative PM/NOx note), labelled `"Estimate — assumptions shown"`.
- **Managed Auth & Account Deletion (`Auth` / `Profile`)**: Supabase email/password auth, local JWKS (`ES256`/`RS256`) JWT verification, Postgres RLS + `user_id` repository scoping, and full `DELETE /api/v1/me` cascade cleanup.

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Frontend** | React 19, TypeScript (strict), Vite 6, Tailwind CSS v4, Radix/shadcn primitives, TanStack Query, React Router, `@supabase/supabase-js`, self-hosted `@fontsource` (`Space Grotesk`, `Inter`) |
| **Backend** | Python 3.12.10, FastAPI, Pydantic v2, `httpx`, SQLAlchemy 2.0 async + `asyncpg`, `PyJWT[crypto]`, `google-genai`, `slowapi`, `cachetools` |
| **Database & Auth** | Supabase Managed PostgreSQL + Supabase Auth (JWKS + Row-Level Security) |
| **Air Quality & Weather** | Open-Meteo Air Quality (`domains=cams_global`), Forecast, and Geocoding APIs |
| **Container** | Multi-stage `Dockerfile` (Node 24 build → Python 3.12 FastAPI serving API + static SPA on port `7860`) |

---

## Local Setup & Running

### 1. Configure Environment Variables

Copy [.env.example](.env.example) to `.env` (never commit `.env`):

```bash
cp .env.example .env
```

Fill in `GEMINI_API_KEY`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, and `DATABASE_URL` (PostgreSQL pooler URI with `postgresql+asyncpg://`).

### 2. Backend & Frontend (WSL Ubuntu / Linux / macOS)

```bash
# Backend (from backend/)
cd backend
UV_LINK_MODE=copy UV_PYTHON=3.12.10 uv sync --dev
uv run uvicorn app.main:app --host 127.0.0.1 --port 7860

# Frontend dev server (from frontend/, optional alongside backend)
cd frontend
pnpm install --frozen-lockfile
pnpm dev
```

For production-parity single-origin serving, run `pnpm build` in `frontend/` first, then start `uvicorn` — FastAPI automatically serves `frontend/dist` at `/`.

### 3. Docker Container Parity

```bash
docker build -t airwise-ai:local .
docker run --rm -p 7860:7860 --env-file .env airwise-ai:local
```

---

## Running Quality & Test Suites

```bash
# Backend (from backend/)
uv run ruff check .
uv run ruff format --check .
uv run mypy app --strict
uv run bandit -r app
uv run pip-audit
uv run pytest --cov=app --cov-fail-under=85

# Frontend (from frontend/)
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

---

## Verified Quality, Security & Live Deployment Metrics

- **Backend (`uv run pytest --cov=app --cov-fail-under=90`):** **78 passed**, **91.97% coverage** (`ruff`, `mypy --strict`, `pyright`, `deptry`, `bandit` 3,436 LOC, `semgrep` 151 rules, `pip-audit`, `gitleaks`: `0` issues).
- **Contract Fuzzing (`schemathesis --checks all`):** **315/315** generated property checks passed (`0` failures across Coverage and Fuzzing).
- **Frontend (`vitest run` + `vite build`):** **7/7 tests passed** (`0` `vitest-axe` violations); code-split initial JS chunk `337.84 kB` (`101.83 kB` gzip) with `0` Rollup chunk warnings.
- **Live Render Production (`https://airwise-ai-5eco.onrender.com`):** **19/19** E2E checks passed (HSTS/CSP headers, live Delhi CAMS NAQI, Supabase ES256 auth & Postgres CRUD, cross-user `404` isolation, live Gemini Free Tier response, `DELETE /api/v1/me` `204`); **Lighthouse Desktop & Mobile Accessibility 100, Best Practices 100, SEO 100 (47/47 audits passed, 0 failed)**; **LCP 576 ms**, **CLS 0.01**.

---

## Known Limitations

- **Modelled AQ Precision:** Open-Meteo Copernicus CAMS Global (~0.4° / ~45 km) provides city/regional atmospheric model estimates rather than hyperlocal street-level ground monitor readings.
- **Free-Tier Hosting Cold Starts:** Render's Free Web Service spins down after ~15 minutes of complete inactivity (~30–60s cold-start wakeup on the first request), and Supabase Free Tier pauses after 7 days of total inactivity.
- **Dev-Only Dependency Advisory:** `pnpm audit --prod` reports **0** vulnerabilities; running `pnpm audit` including `devDependencies` flags upstream advisories inside dev-only `vitest > tinypool` (not included in production builds).
- **External Demo Video:** Video walkthrough script is ready in [submission/DEMO_VIDEO_SCRIPT.md](submission/DEMO_VIDEO_SCRIPT.md) for external unlisted YouTube/Google Drive upload.

---

## Data Honesty, Attribution & Licensing

- **Air Quality & Weather Data:** Powered by **Open-Meteo / Copernicus CAMS** (`CC BY 4.0`, non-commercial). Readings are modelled atmospheric grid estimates (~0.4° / ~45 km), not ground monitoring station measurements.
- **AQI Standard:** Computed server-side using **CPCB National Air Quality Index (2014)** breakpoints.
- **Health Disclaimer:** Informational environmental guidance only — not medical advice or diagnosis.
- **Code License:** MIT.
