# Ready-to-Publish LinkedIn Post — AirWise AI

Smog alerts often tell Indian families an AQI number without explaining what it means for their day — or mixing up personal protection with reducing city pollution.

For **Hackathon Challenge 06 (Urban Air Quality Assistant)**, I built **AirWise AI**, a web application designed to help families and communities navigate severe winter smog and urban air pollution using **Indian CPCB NAQI (2014)** standards, weather dispersion context, and grounded generative AI guidance.

**What AirWise AI does:**
- **Location-Based CPCB NAQI Dashboard:** Fetches hourly Copernicus CAMS air quality and weather telemetry via Open-Meteo, computes CPCB NAQI server-side, and labels every reading clearly as a modelled estimate (~45 km grid) with IST freshness timestamps.
- **Consent-First Household Profiles:** Tailors guidance using 2-decimal-place rounded coordinates (~1.1 km), household context (children, elderly, commute mode, cooking fuel, purifier availability), and consent-gated sensitivity flags.
- **Grounded GenAI Assistant:** Uses Free-Tier Gemini models server-side (`gemini-3.5-flash-lite` -> `gemini-3.5-flash` -> `gemma-4-31b-it`) strictly constrained to curated, source-cited recommendations, with zero PII in prompts and automatic fallback to deterministic rules.
- **Daily Routines, Home Air & Action Checklist:** Provides practical indoor air protections (including warning against ozone-generating purifiers) and persistent checklist/bookmark tracking in Supabase PostgreSQL.
- **Explainable Exposure vs. Emissions Comparator:** Separates **personal inhaled PM2.5 dose estimates** (masks, purifiers) from **environmental CO2 emissions avoided** (metro, bus, cycling) with visible calculation assumptions.

**Tech Stack & Engineering Practices:**
- **Frontend:** React 19, TypeScript (strict), Vite 6 (route code-splitting), Tailwind CSS v4, Radix UI, TanStack Query, `@fontsource` self-hosted typography.
- **Backend & Data:** Python 3.12, FastAPI, Pydantic v2, SQLAlchemy 2.0 async (`asyncpg`), PyJWT JWKS verification (`ES256`/`RS256`), Supabase Auth + Row-Level Security, and multi-stage Docker deployed on Render's Free tier.
- **Verification & Security:** 78 backend pytest cases (~92% coverage), 315 Schemathesis property-based API checks, Vitest + `vitest-axe`, Bandit, Semgrep, Trivy, Gitleaks (`0` leaks), and 100/100 Lighthouse Accessibility on desktop and mobile.

One major takeaway from building this was how critical **scientific honesty** and **failure design** are for environmental GenAI apps: treating modelled air data as estimates, guarding against LLM quota exhaustion with deterministic fallbacks, and separating user-owned authorization cleanly across both API and database layers.

- **Live App:** https://airwise-ai-5eco.onrender.com
- **GitHub Repository:** https://github.com/9553943884pavan-alt/AirWise-AI

Feedback and suggestions from fellow builders and environmental data enthusiasts are welcome.

#AirQuality #GenAI #FastAPI #React #TypeScript #OpenData #CleanAir #FullStack #Supabase #BuildInPublic
