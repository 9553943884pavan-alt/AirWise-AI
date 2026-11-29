# Problem Statement — AirWise AI (Challenge 06)

## 1. Challenge Prompt (Verbatim)

> **Challenge 06 — Urban Air Quality Assistant**
>
> Create a GenAI-powered assistant that helps families and communities navigate severe winter smog and urban air pollution. The application should suggest low-emission daily routines, indoor air quality hacks, and sustainable alternatives tailored to their location and lifestyle, while clearly explaining the direct impact of their choices.

## 2. Evaluation Criteria

The Hackathon AI & human evaluation assesses submissions across six dimensions:

| Criterion | How AirWise AI Optimizes For It |
| :--- | :--- |
| **Code Quality** | Modular FastAPI + React/TypeScript monorepo, strict `mypy` & `ruff` checks, TypeScript strict mode, pure domain functions (`compute_naqi`), zero duplicated business logic, OpenAPI-first contract. |
| **Security** | Server-side GenAI & secret isolation, local Supabase JWKS (ES256/RS256) verification, Postgres RLS defense-in-depth + explicit `user_id` scoping, coordinate rounding (2 dp), consent-gated health flags, strict CSP & security headers, zero PII sent to LLM. |
| **Efficiency** | Single multi-stage container (zero microservice overhead), in-process TTL caching (15 min AQ / 30 min weather / 24 h geocode) with stale-while-error fallback, low-token structured Gemini JSON outputs, lightweight custom SVG visualizations. |
| **Testing** | >= 85% backend pytest coverage (table-driven NAQI boundaries, JWT edge cases, authz isolation, Gemini fallbacks, OpenAPI parity), Vitest + RTL + `vitest-axe`, Playwright E2E + `@axe-core/playwright`, automated GitHub Actions CI. |
| **Accessibility** | WCAG 2.2 AA: Indian CPCB colors paired with text/icon/pattern redundancy, AA text contrast, self-hosted Space Grotesk & Inter with tabular numerals, `44px` touch targets, `aria-live` announcements, `prefers-reduced-motion` respect, `lang="en-IN"`. |
| **Problem Statement Alignment** | Built specifically for Indian winter smog (CPCB NAQI 2014 scale, boundary-layer wind/weather context, household & commute profiles, indoor air hacks, explainable separation of personal exposure vs environmental emissions). |

## 3. Submission Constraints

| Constraint | Requirement | AirWise AI Compliance Plan |
| :--- | :--- | :--- |
| **Repository** | Public GitHub repository **< 10 MB** | Keep code & SVG assets lightweight; no binaries/videos/large media in Git; check `git count-objects -vH` before submission. |
| **Deployment** | Functional publicly accessible deployed application | Single-container deployment on Hugging Face Spaces (Docker SDK, free CPU basic) backed by Supabase free tier. |
| **Demo Video** | Unlisted YouTube or publicly accessible Google Drive link | Record crisp end-to-end walkthrough after Phase 2 verification; host externally (never commit to Git). |
| **Attempts** | Maximum **3 submission attempts** | Validate CI, live health checks, accessibility, and repo size before Attempt #1. |
| **Infrastructure Budget** | **₹0** | Zero paid plans, zero credit-card-required services, free-tier APIs with strict caching & rate limits. |

## 4. Core Problem Interpretation & Guardrails

1. **Winter Smog Reality in Indian Cities**: Severe episodes (e.g., Indo-Gangetic Plain winter temperature inversions, low wind speeds, biomass/crop burning, vehicular and construction dust) create hazardous PM2.5/PM10 spikes. Generic US-EPA AQI numbers confuse Indian users; AirWise AI computes **CPCB National AQI (2014)** breakpoints alongside weather trapping context.
2. **Actionable Routine Over Raw Numbers**: Families need to know *when* to ventilate, *when* children/elderly should avoid outdoor exertion, *how* to reduce indoor exposure (exhaust fans during LPG cooking, damp mopping, DIY/HEPA filtration), and *how* to lower community emissions (metro/bus/walk/cycle, avoiding waste burning).
3. **Explainability & Scientific Honesty**:
   - **Never fabricate readings or guarantees.** Modelled CAMS data (~45 km grid) is clearly marked as a modelled estimate, not a local ground monitor.
   - **Exposure vs Emissions clarity:** Closing windows or running an air purifier protects **personal inhaled dose**; shifting a 10 km car trip to metro/bus avoids **community CO2/tailpipe emissions**. Both are quantified transparently with visible assumptions or described qualitatively where precise local factors are unavailable.
