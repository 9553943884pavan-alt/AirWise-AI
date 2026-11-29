# Final Project Report — AirWise AI (Hackathon Challenge 06)

- **Project Name:** AirWise AI — Urban Air Quality Assistant
- **Public GitHub Repository:** https://github.com/9553943884pavan-alt/AirWise-AI
- **Live Deployed Application:** https://airwise-ai-5eco.onrender.com
- **Backend API Base URL:** https://airwise-ai-5eco.onrender.com/api/v1
- **Interactive API Docs (Swagger):** https://airwise-ai-5eco.onrender.com/docs
- **Deployment Platform:** Render Free Web Service (Docker runtime, Singapore region, Service ID `srv-dc639617lnhs73dsbeag`)
- **Database & Auth:** Supabase Free Tier (`airwise-ai`, `poccdzntztameinhefrd`, `ap-south-1` Mumbai)
- **License:** MIT (`LICENSE`)

## 1. Problem Addressed

Indian families navigating severe winter smog and urban air pollution need actionable, household-specific guidance rather than raw microgram readings or Western AQI scales. AirWise AI computes **CPCB National Air Quality Index (NAQI, 2014)** categories from Copernicus CAMS atmospheric telemetry, pairs them with weather dispersion context, and delivers deterministic daily routines, indoor air protections, grounded GenAI Q&A, and an explainable **Personal Exposure vs. Environmental Emissions** comparator.

## 2. Implemented Features (P0 Complete)

1. **Today (`/`):** Location search / browser geolocation (rounded to 2 decimal places, ~1.1 km) and 6 Indian metro presets, CPCB NAQI card with icon + text + color redundancy, 6-pollutant concentration grid (`PM2.5`, `PM10`, `NO2`, `O3`, `CO`, `SO2`), wind/humidity/temperature dispersion note, 24h PM2.5 sparkline + best outdoor window, and explicit `"Modelled estimate (CAMS), not a station measurement"` provenance with IST timestamps.
2. **Onboarding & Profile (`/onboarding`, `/profile`):** Household size, children/elderly flags, commute mode & minutes, outdoor activity level, air purifier ownership, cooking fuel, indoor smoking, consent-gated `sensitive_groups`, saved items manager, and permanent `DELETE /api/v1/me` deletion.
3. **Plan & Home Air (`/plan`, `/plan?tab=home-air`):** Time-blocked daily routines (`Morning`, `Midday`, `Commute`, `Evening`), indoor air hacks (exhaust fans during cooking, damp mopping, HEPA/DIY box-fan guidance, explicit warning against ozone-generating purifiers), and persisted daily checklist CRUD.
4. **Ask (`/ask`):** Grounded Gemini Free-Tier assistant (`gemini-3.5-flash-lite` -> `gemini-3.5-flash` -> `gemma-4-31b-it` -> deterministic `rules_fallback`), candidate ID whitelist enforcement, zero PII in prompts, medical disclaimer, and plain-text React rendering.
5. **Impact (`/impact`):** Strictly separates **Personal Inhaled Exposure** (estimated µg PM2.5 dose range using US EPA Exposure Factors Handbook ventilation rates & I/O ratios) from **Environmental Emissions Avoided** (CO2 kg estimates + qualitative PM/NOx context), always labelled `"Estimate — assumptions shown"`.
6. **Auth & Account Lifecycle (`/auth`):** Supabase email/password authentication with server-side ES256/RS256 JWKS verification, repository `user_id` scoping, and PostgreSQL RLS on all 4 tables.

## 3. Release Verification Summary

- **Backend Gates:** `ruff` clean, `mypy --strict` clean (`32` files), `pyright` `0` errors, `deptry` `0` issues, `bandit` `0` issues (`3,436` LOC), `semgrep` `0` findings (`151` rules), `pip-audit` `0` vulns, `pytest` **78 passed (91.97% coverage)**, Schemathesis `--checks all` **315/315** checks passed (`0` failures).
- **Frontend Gates:** `eslint`, `tsc --noEmit`, `vitest` **7/7 passed (0 `vitest-axe` violations)**, code-split `vite build` (`337.84 kB` entry / `101.83 kB` gzip).
- **Container & Security:** Docker image (`123.4 MB` / `129,431,534` bytes), Trivy (`0` CRITICAL, `0` HIGH/CRITICAL in app packages, `54 HIGH` in upstream Debian 13.8 base OS), Gitleaks (`0` leaks).
- **Live Render Production:** **19/19** live E2E checks passed (including cross-user `404` isolation and live Gemini `source="gemini"`), Lighthouse Desktop & Mobile **100/100/100/100 (47/47 passed)**, cold reload **LCP 576 ms / CLS 0.01**, Playwright **0 console errors/warnings** and **0 mobile overflow**.

## 4. Honest Limitations

- Regional CAMS grid (~45 km) smooths street-level pollution peaks; nearest ground-station overlay (OpenAQ/CPCB) is deferred to P2.
- Render Free Web Service sleeps after ~15 minutes of inactivity (~30–60s cold-start wakeup).
- Dev-only `vitest > tinypool` retains upstream audit advisories (`pnpm audit --prod` has `0` vulnerabilities).
- Demo video script is prepared (`submission/DEMO_VIDEO_SCRIPT.md`); video recording/unlisted upload and final hackathon portal submission remain manual user actions.
