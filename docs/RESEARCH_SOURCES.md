# Research Sources & Technical Verification — AirWise AI

**Project:** AirWise AI — Urban Air Quality Assistant (Hackathon Challenge 06)  
**Access / Verification Date:** `2026-11-29`  
**Scope:** Verification of SDK APIs, model IDs, free-tier quotas/terms, environmental/weather APIs, regulatory AQI formulas, scientific exposure/emission factors, and public health guidance. No application code or cloud provisioning was performed.

---

## Summary Index (`S1..S12`)

| Source ID | Title / Organization | Exact URL | Verification Status | Access Date |
| :--- | :--- | :--- | :--- | :--- |
| **S1** | Google GenAI Python SDK (`google-genai`) via Context7 / DeepWiki | `https://deepwiki.com/googleapis/python-genai` | `Verified` | `2026-11-29` |
| **S2** | Gemini Developer API Models Documentation (`ai.google.dev`) | `https://ai.google.dev/gemini-api/docs/models` | `Verified` | `2026-11-29` |
| **S3** | Gemini Developer API Rate Limits & Pricing (`ai.google.dev`) | `https://ai.google.dev/gemini-api/docs/rate-limits` | `Verified` *(dynamic per-project caps)* / `UNVERIFIED — check at Phase 2 start` *(exact static RPM/TPM/RPD for `gemini-3.8-flash`)* | `2026-11-29` |
| **S4** | Gemini API Additional Terms of Service (`ai.google.dev`) | `https://ai.google.dev/gemini-api/terms` | `Verified` | `2026-11-29` |
| **S5** | FastAPI Official Documentation via Context7 | `https://fastapi.tiangolo.com/` | `Verified` | `2026-11-29` |
| **S6** | Supabase JS Client (`@supabase/supabase-js` v2) via Context7 | `https://github.com/supabase/supabase-js` | `Verified` | `2026-11-29` |
| **S7** | Open-Meteo Air Quality, Weather Forecast, Geocoding & Terms | `https://open-meteo.com/en/docs/air-quality-api` | `Verified` | `2026-11-29` |
| **S8** | CPCB National Air Quality Index (NAQI, 2014) | `https://cpcb.nic.in/National-Air-Quality-Index/` | `Verified` | `2026-11-29` |
| **S9** | US EPA Exposure Factors Handbook (2011, Ch. 6: Inhalation Rates) | `https://www.epa.gov/sites/default/files/2015-08/documents/efh-ch06.pdf` | `UNVERIFIED — check at Phase 2 start` *(full PDF table rows not directly parsed; preliminary adult means noted)* | `2026-11-29` |
| **S10** | India GHG Program (WRI India / TERI / CII) & DMRC / ICCT Transport CO₂ Factors | `https://shaktifoundation.in/wp-content/uploads/2017/06/WRI-2015-India-Specific-Road-Transport-Emission-Factors.pdf` | `UNVERIFIED — check at Phase 2 start` *(raw PDF & India-wide Metro factor not directly verified)* | `2026-11-29` |
| **S11** | WHO Global Air Quality Guidelines (2021) | `https://www.who.int/publications/i/item/9789240034228` | `Verified` | `2026-11-29` |
| **S12** | US EPA Guide to Air Cleaners in the Home & CPCB/MoHFW Winter Smog Advisories | `https://www.epa.gov/indoor-air-quality-iaq/air-cleaners-and-air-filters-home` | `Verified` | `2026-11-29` |

---

## Detailed Source Entries

### S1 — Google GenAI Python SDK (`google-genai`)
- **Title / Organization:** Google GenAI Python SDK (`googleapis/python-genai` via Context7 `/websites/deepwiki_googleapis_python-genai`)
- **Exact URL:** `https://deepwiki.com/googleapis/python-genai` (subpages `3.5-structured-outputs-and-response-schemas`, `3.5.1-pydantic-model-integration`, `11.3-pagination-system-(pager-and-asyncpager)`)
- **Access Date:** `2026-11-29`
- **Verification Status:** `Verified`
- **Verified Facts / Data Supported:**
  - Structured JSON output with Pydantic `BaseModel`: pass `response_mime_type='application/json'` and `response_schema=MyPydanticModel` inside `google.genai.types.GenerateContentConfig` to `client.models.generate_content(model=..., contents=..., config=...)`.
  - Validated and deserialized object is exposed directly on `response.parsed`.
  - Listing models: `client.models.list(config={'page_size': ...})` returns a `Pager` (or `AsyncPager` for async) supporting standard Python iteration (`for m in client.models.list(): ...`), `.page`, and `.next_page()` (raises `IndexError` when exhausted).
- **Licensing / Attribution Notes:** Apache-2.0 open-source SDK (`googleapis/python-genai`); API usage governed by Gemini API Terms.

---

### S2 — Gemini Developer API Models Documentation
- **Title / Organization:** Google AI for Developers — Gemini Models Documentation
- **Exact URL:** `https://ai.google.dev/gemini-api/docs/models`
- **Access Date:** `2026-11-29`
- **Verification Status:** `Verified`
- **Verified Facts / Data Supported:**
  - **Recommended `GEMINI_MODEL` (Flash-Lite):** `gemini-3.5-flash-lite` — current low-latency, cost-effective multimodal Flash-Lite model (text, image, video, audio, PDF; 1M input token context window; 64K max output tokens; configurable `thinking_level`, defaulting to minimal). Deprecation routing: `gemini-2.5-flash` automatically routes to `gemini-3.5-flash-lite`.
  - **Recommended `GEMINI_FALLBACK_MODEL` (Flash):** `gemini-3.8-flash` — current stable, recommended model code for the intelligent Flash tier (1,048,576 input tokens; 65,536 max output tokens; multimodal inputs; function calling; Search/Maps grounding; adjustable `thinking_level` `low`/`medium`/`high`). Note: `gemini-3.5-flash` is deprecated and routes to `gemini-3.6-flash`; `gemini-3.8-flash` is the latest stable Flash release.
  - Other listed variants observed: `gemini-3.1-flash-lite` (previous stable Flash-Lite), `gemini-2.5-flash-lite` (legacy), `gemini-3-flash-preview`, `gemini-3.6-flash`.
- **Licensing / Attribution Notes:** Proprietary Google API service; subject to Gemini API Terms of Service.

---

### S3 — Gemini Developer API Rate Limits & Pricing
- **Title / Organization:** Google AI for Developers — Rate Limits & Pricing
- **Exact URLs:**
  - `https://ai.google.dev/gemini-api/docs/rate-limits`
  - `https://ai.google.dev/gemini-api/docs/pricing`
  - Live project dashboard: `https://aistudio.google.com/rate-limit`
- **Access Date:** `2026-11-29`
- **Verification Status:**
  - Quota architecture & Free Tier availability for both `gemini-3.5-flash-lite` and `gemini-3.8-flash`: `Verified`
  - Exact static RPM / TPM / RPD table for `gemini-3.8-flash` (and static RPM/TPM for `gemini-3.5-flash-lite`): `UNVERIFIED — check at Phase 2 start` (Google does not publish a static universal per-model table in markdown docs)
- **Verified Facts / Data Supported:**
  - Limits are enforced **per project** (not per API key) across **RPM** (Requests Per Minute), **TPM** (input Tokens Per Minute), and **RPD** (Requests Per Day, resetting at midnight Pacific Time). Exceeding any cap returns `429 RESOURCE_EXHAUSTED`.
  - Both `gemini-3.5-flash-lite` and `gemini-3.8-flash` have a **Free Tier** (no billing account required; Context Caching is not available on the Free Tier).
  - For `gemini-3.5-flash-lite`, official developer quota telemetry (`GenerateRequestsPerDayPerProjectPerModel-FreeTier` / `generativelanguage.googleapis.com/generate_content_free_tier_requests`) documents **500 RPD** on the Free Tier. Third-party/community summaries report typical Free Tier ranges of **~15 RPM / 250,000 TPM / 500 RPD** for Flash-Lite and **~5–10 RPM / 250,000 TPM / ~20–50 RPD** for standard/preview Flash, **but exact active project limits must be checked in Google AI Studio (`aistudio.google.com/rate-limit`) at Phase 2 start**.
  - Paid Tier pricing (if billing is linked): `gemini-3.5-flash-lite` ($0.30 / 1M input, $2.50 / 1M output); `gemini-3.8-flash` ($0.75 / 1M input and $3.75 / 1M output introductory through Dec 31, 2026; $1.50 / $7.50 standard starting Jan 1, 2027).
- **Licensing / Attribution Notes:** Governed by Google AI Studio / Gemini API Terms.

---

### S4 — Gemini API Additional Terms of Service (Free Tier Data Usage)
- **Title / Organization:** Google — Gemini API Additional Terms of Service
- **Exact URL:** `https://ai.google.dev/gemini-api/terms`
- **Access Date:** `2026-11-29`
- **Verification Status:** `Verified`
- **Verified Facts / Data Supported:**
  - Under **Unpaid Services (Free Tier)**, Google may use submitted prompts, uploaded files/media, and model responses to provide, improve, and develop Google products and services (including training ML models).
  - Human reviewers may read, annotate, and process Free Tier API data. Developers are explicitly advised **not to submit sensitive, confidential, or personal information (PII)** on the Free Tier.
  - **Regional exception:** In the EEA, Switzerland, and the UK, Free Tier content is not used for model training, though Free Tier API clients generally cannot be made available to end-users in those regions.
  - **Opt-out:** Upgrading to a **Paid Tier** (linking a Google Cloud billing account) ensures API inputs/outputs are not used to train Google models or reviewed by humans for product improvement.
- **Licensing / Attribution Notes:** Must ensure AirWise AI never sends user PII (emails, auth tokens, exact home addresses) in Free Tier Gemini prompts; disclose AI-generated advisory nature in UI.

---

### S5 — FastAPI Documentation (`StaticFiles`, SPA Fallback, Lifespan)
- **Title / Organization:** FastAPI (Sebastián Ramírez / Tiangolo) via Context7 `/websites/fastapi_tiangolo`
- **Exact URLs:**
  - `https://fastapi.tiangolo.com/tutorial/static-files/`
  - `https://fastapi.tiangolo.com/tutorial/frontend/`
  - `https://fastapi.tiangolo.com/reference/staticfiles/`
  - `https://fastapi.tiangolo.com/reference/responses/`
  - `https://fastapi.tiangolo.com/advanced/events/`
- **Access Date:** `2026-11-29`
- **Verification Status:** `Verified`
- **Verified Facts / Data Supported:**
  - **Lifespan pattern:** Decorate an async generator with `@asynccontextmanager async def lifespan(app: FastAPI):` (setup before `yield`, cleanup after `yield`) and pass `FastAPI(lifespan=lifespan)`.
  - **StaticFiles:** `StaticFiles(*, directory=None, packages=None, html=False, check_dir=True, follow_symlink=False)` mounted via `app.mount("/static", StaticFiles(directory="static"), name="static")`. Only allows `GET` and `HEAD` (returns `405` otherwise); in `html=True` mode serves `index.html` for directories and `404.html` on missing paths.
  - **SPA Fallback:** Newer FastAPI provides `app.frontend("/", directory="dist", fallback="index.html")` (serves `index.html` only for `GET`/`HEAD` requests accepting `text/html` or `application/xhtml+xml` while missing JS/CSS/images return `404`, and API routes take priority). For `StaticFiles`-based setups on older FastAPI versions, mount `/assets` via `StaticFiles` and add a catch-all `GET` route returning `FileResponse("dist/index.html")` for non-API paths.
- **Licensing / Attribution Notes:** MIT License (`fastapi`).

---

### S6 — Supabase JS Client (`@supabase/supabase-js` v2)
- **Title / Organization:** Supabase JS Client (`supabase/supabase-js` / `auth-js` `GoTrueClient.ts`) via Context7 `/supabase/supabase-js`
- **Exact URL:** `https://github.com/supabase/supabase-js/blob/master/packages/core/auth-js/src/GoTrueClient.ts`
- **Access Date:** `2026-11-29`
- **Verification Status:** `Verified`
- **Verified Facts / Data Supported:**
  - `supabase.auth.signUp({ email, password, options })` → `Promise<AuthResponse>` returning `{ data: { user, session }, error }`. When email confirmation is enabled, `data.session` is `null` until confirmed; supports PKCE flow.
  - `supabase.auth.signInWithPassword({ email, password })` → `Promise<AuthTokenResponsePassword>`.
  - `supabase.auth.signOut(options?)` → Default scope is `'global'`; if offline or server logout fails, default `signOut()` returns `{ error }` and keeps the local session. Passing `{ scope: 'local' }` (directly or as fallback on error) guarantees clearing the current device/tab session.
  - `supabase.auth.resetPasswordForEmail(email, { redirectTo?, captchaToken? })` → `Promise<{ data: {} | null, error: AuthError | null }>`.
  - `supabase.auth.getSession()` → `Promise<{ data: { session }, error }>`; v2 nests `session` under `data`.
- **Licensing / Attribution Notes:** MIT License (`@supabase/supabase-js`).

---

### S7 — Open-Meteo Air Quality, Weather Forecast, Geocoding & Terms
- **Title / Organization:** Open-Meteo (Zippenfenig, P. / Open-Meteo.com)
- **Exact URLs:**
  - `https://open-meteo.com/en/docs/air-quality-api`
  - `https://open-meteo.com/en/docs`
  - `https://open-meteo.com/en/docs/geocoding-api`
  - `https://open-meteo.com/en/terms`
- **Access Date:** `2026-11-29`
- **Verification Status:** `Verified`
- **Verified Facts / Data Supported:**
  - **Endpoints:**
    - Air Quality: `https://air-quality-api.open-meteo.com/v1/air-quality`
    - Weather Forecast: `https://api.open-meteo.com/v1/forecast`
    - Geocoding: `https://geocoding-api.open-meteo.com/v1/search` (params: `name`, `count` up to 100, `format`, `language`)
  - **Verified Air Quality Variables:** `pm2_5` (µg/m³), `pm10` (µg/m³), `nitrogen_dioxide` (µg/m³), `sulphur_dioxide` (µg/m³), `ozone` (µg/m³), `carbon_monoxide` (µg/m³), `us_aqi` (consolidated US EPA AQI), plus `us_aqi_pm2_5`, `european_aqi`, etc.
  - **Verified Parameters:**
    - `domains=cams_global` forces Copernicus CAMS Global Atmospheric Composition Forecasts (~45 km / `0.4°` resolution, updated every 12h, worldwide coverage including India; `auto` default).
    - `past_days=1` (supported integer range `0..92`, enables rolling 8h/24h averaging prior to current hour).
    - `timezone=auto` or explicit IANA zone (e.g., `Asia/Kolkata`) aligns hourly timestamps to local time.
  - **Rate Limits & Commercial Restrictions:** Free tier requires **no API key** and permits up to **10,000 calls/day** (also capped at 5,000/hour and 600/minute) **strictly for non-commercial use** (excludes ads, paywalls, subscriptions, or internal commercial monetization). Commercial use requires a paid plan (`customer-api.open-meteo.com`).
- **Licensing / Attribution Notes:** Data licensed under **CC BY 4.0** (`https://creativecommons.org/licenses/by/4.0/`). UI and API footer must display required attribution: **"Open-Meteo / Copernicus CAMS"** (Copernicus Atmosphere Monitoring Service).

---

### S8 — CPCB National Air Quality Index (NAQI, 2014)
- **Title / Organization:** Central Pollution Control Board (CPCB), Ministry of Environment, Forest and Climate Change, Government of India
- **Exact URLs:**
  - `https://cpcb.nic.in/National-Air-Quality-Index/`
  - `https://cpcb.nic.in/upload/national-air-quality-index/AQI-Calculator.xls`
- **Access Date:** `2026-11-29`
- **Verification Status:** `Verified`
- **Verified Facts / Data Supported:**
  - **6 Categories:** Good (`0–50`), Satisfactory (`51–100`), Moderately Polluted (`101–200`), Poor (`201–300`), Very Poor (`301–400`), Severe (`401–500`).
  - **Averaging Periods:**
    - **24-hour average:** `PM2.5`, `PM10`, `NO2`, `SO2`, `NH3`, `Pb`
    - **8-hour average:** `O3`, `CO`
  - **Minimum Data Rule:** AQI is valid only when **at least 3 pollutants** have valid measurements, and **at least one of them is `PM2.5` or `PM10`**.
  - **Linear Interpolation Formula:**
    $$I_p = \frac{I_{HI} - I_{LO}}{B_{HI} - B_{LO}} \times (C_p - B_{LO}) + I_{LO}$$
    $$\text{Overall AQI} = \max(I_1, I_2, \dots, I_n)$$
  - **Verified Breakpoints Table** (`µg/m³` for all except `CO` in `mg/m³`):

| AQI Range | PM10 (24h) | PM2.5 (24h) | NO2 (24h) | O3 (8h) | CO (8h, mg/m³) | SO2 (24h) |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `0–50` (Good) | `0–50` | `0–30` | `0–40` | `0–50` | `0–1.0` | `0–40` |
| `51–100` (Satisfactory) | `51–100` | `31–60` | `41–80` | `51–100` | `1.1–2.0` | `41–80` |
| `101–200` (Moderate) | `101–250` | `61–90` | `81–180` | `101–168` | `2.1–10` | `81–380` |
| `201–300` (Poor) | `251–350` | `91–120` | `181–280` | `169–208` | `10.1–17` | `381–800` |
| `301–400` (Very Poor) | `351–430` | `121–250` | `281–400` | `209–748` | `17.1–34` | `801–1600` |
| `401–500` (Severe) | `430+` | `250+` | `400+` | `748+` | `34+` | `1600+` |

  *(Note: Open-Meteo returns `carbon_monoxide` in `µg/m³`; backend must convert `µg/m³ / 1000.0 = mg/m³` before applying CPCB CO breakpoints.)*
- **Licensing / Attribution Notes:** Public government standard (CPCB India, 2014). Cite "CPCB National Air Quality Index (2014)" in UI methodology modal.

---

### S9 — US EPA Exposure Factors Handbook (Chapter 6: Inhalation Rates)
- **Title / Organization:** U.S. Environmental Protection Agency — *Exposure Factors Handbook: 2011 Edition* (`EPA/600/R-09/052F`), Chapter 6: Inhalation Rates
- **Exact URLs:**
  - `https://www.epa.gov/expobox/exposure-factors-handbook-2011-edition`
  - `https://www.epa.gov/sites/default/files/2015-08/documents/efh-ch06.pdf`
- **Access Date:** `2026-11-29`
- **Verification Status:** `UNVERIFIED — check at Phase 2 start` *(official PDF URL verified; full multi-age Table 6-2 rows require direct PDF inspection before hardcoding age-stratified constants)*
- **Verified Facts / Data Supported (Preliminary from Search Grounding):**
  - **Table 6-1** covers recommended long-term inhalation rates (`m³/day`); **Table 6-2** covers recommended short-term inhalation rates (`m³/minute`) by activity intensity (sleep/nap, sedentary/passive, light, moderate, high/heavy).
  - Example adult cohort (ages 21 to <31 yr) short-term mean rates reported in search results:
    - Sleep / Nap: `0.0052 m³/min` (`~0.31 m³/hr`)
    - Sedentary / Passive (Rest): `0.0050 m³/min` (`~0.30 m³/hr`)
    - Light Intensity: `0.013 m³/min` (`~0.78 m³/hr`)
    - Moderate Intensity: `0.029 m³/min` (`~1.74 m³/hr`)
    - High / Heavy (Vigorous) Intensity: `0.053 m³/min` (`~3.18 m³/hr`)
  - Legacy / simplified EPA adult rule-of-thumb benchmarks also cited in risk summaries: Rest `0.4–0.5 m³/hr`, Light `1.0–1.1 m³/hr`, Moderate `1.5–1.6 m³/hr`, Heavy `2.5–3.2 m³/hr`.
  - Formula: $\text{Inhaled Dose (µg)} = C\ (\text{µg/m}^3) \times \text{IR}\ (\text{m}^3/\text{hr}) \times \text{Duration (hr)}$.
- **Licensing / Attribution Notes:** US Federal Government public domain work; verify exact Table 6-2 rows directly in `efh-ch06.pdf` at Phase 2 start.

---

### S10 — India GHG Program / ICCT / DMRC Transport CO₂ Emission Factors
- **Title / Organization:** India GHG Program (WRI India, CII, TERI) — *India Specific Road Transport Emission Factors* (2015); DMRC / TERI CarbonLite Metro Travel Studies; ICCT India transport benchmarks
- **Exact URLs:**
  - `https://shaktifoundation.in/wp-content/uploads/2017/06/WRI-2015-India-Specific-Road-Transport-Emission-Factors.pdf`
  - `https://www.delhimetrorail.com/` (DMRC CarbonLite / CDM ACM16 references)
- **Access Date:** `2026-11-29`
- **Verification Status:** `UNVERIFIED — check at Phase 2 start` *(official PDF URL located, but raw PDF tables and an authoritative India-wide Metro `g CO2/pax-km` factor require direct primary-document verification at Phase 2 start)*
- **Verified Facts / Data Supported (Preliminary from Search Grounding):**
  - **Walk / Cycle:** `0 g CO₂/km` (zero tailpipe emissions).
  - **Secondary-reported WRI India GHG Program (2015) road factors:**
    - Two-wheeler (petrol): `40.6 g CO₂/km` (`0.0406 kg CO₂/km`, per vehicle-km)
    - Auto-rickshaw (three-wheeler): `113.5 g CO₂/km` petrol / `107.7 g CO₂/km` CNG (`0.1135` / `0.1077 kg CO₂/km`, per vehicle-km)
    - Passenger car (four-wheeler): `182.0 g CO₂/km` petrol / `169.7 g CO₂/km` diesel (`0.1820` / `0.1697 kg CO₂/km`, per vehicle-km)
    - Public intracity bus: `15.2 g CO₂/pax-km` (`0.0152 kg CO₂/pax-km`, per passenger-km; `0.7375 kg CO₂/km` per vehicle-km)
  - **Metro rail:** Secondary summaries cite `~25.0 g CO₂e/pax-km` (varies strongly by regional grid intensity); DMRC/TERI reports net savings of `32.38 g CO₂/pkm` vs. a weighted road baseline rather than a single universal national metro emission factor.
- **Licensing / Attribution Notes:** Cite WRI India / India GHG Program (2015) for road factors once verified against the PDF, and clearly document grid-electricity assumptions for Metro rail.

---

### S11 — WHO Global Air Quality Guidelines (2021)
- **Title / Organization:** World Health Organization (WHO) — *WHO global air quality guidelines: particulate matter (PM₂.₅ and PM₁₀), ozone, nitrogen dioxide, sulfur dioxide and carbon monoxide* (September 2021, ISBN `978-92-4-003422-8`)
- **Exact URL:** `https://www.who.int/publications/i/item/9789240034228`
- **Access Date:** `2026-11-29`
- **Verification Status:** `Verified`
- **Verified Facts / Data Supported:**
  - **PM₂.₅:** Annual mean `5 µg/m³`; 24-hour mean `15 µg/m³` (99th percentile).
  - **PM₁₀:** Annual mean `15 µg/m³`; 24-hour mean `45 µg/m³` (99th percentile).
  - **NO₂:** Annual mean `10 µg/m³`; 24-hour mean `25 µg/m³`.
  - **O₃:** Peak season `60 µg/m³`; 8-hour daily maximum `100 µg/m³` (99th percentile).
  - **SO₂:** 24-hour mean `40 µg/m³`.
  - **CO:** 24-hour mean `4 mg/m³`.
  - Also defines step-wise Interim Targets (IT-1 through IT-4) and qualitative Good Practice Statements for black carbon, ultrafine particles, and dust storms.
- **Licensing / Attribution Notes:** WHO CC BY-NC-SA 3.0 IGO (check publication page for exact reuse license).

---

### S12 — US EPA Indoor Air / HEPA Guidance & CPCB / MoHFW Winter Smog Advisories
- **Title / Organization:**
  1. US EPA — *Air Cleaners and Air Filters in the Home* (*Guide to Air Cleaners in the Home*)
  2. Ministry of Health and Family Welfare (MoHFW) / NCDC (NPCCHH) & CPCB — Air Pollution Health Advisories & Winter Smog / GRAP Guidance
- **Exact URLs:**
  - `https://www.epa.gov/indoor-air-quality-iaq/air-cleaners-and-air-filters-home`
  - `https://cpcb.nic.in/`
  - `https://mohfw.gov.in/`
- **Access Date:** `2026-11-29`
- **Verification Status:** `Verified`
- **Verified Facts / Data Supported:**
  - **US EPA Indoor Air / HEPA:** Source control and clean-air ventilation come first; portable air cleaners with **HEPA** filters (sized by **CADR** to room area) effectively reduce indoor `PM2.5`; **activated carbon** is required for gaseous pollutants/VOCs; HVAC systems should use the highest MERV rating safely supported (replaced every 60–90 days); **explicitly avoid ozone-generating air cleaners/ionizers**.
  - **CPCB / MoHFW Winter Smog Advisories:** Winter inversions (Nov–Jan across the Indo-Gangetic Plain) trap `PM2.5`/`PM10`; MoHFW/NPCCHH advisories align with CPCB AQI categories (`Poor`, `Very Poor`, `Severe`) and recommend limiting outdoor exertion (especially morning/late evening peaks), wearing properly fitted **N95 respirators** when outdoor travel is unavoidable, keeping windows closed during ambient spikes, and heightened precautions for vulnerable groups (children, elderly, asthma/COPD/cardiovascular conditions).
- **Licensing / Attribution Notes:** US Federal public domain (EPA); Government of India public advisories (CPCB / MoHFW).

---

## Tool Usage Log (Research)

| Tool | Target / Query | Outcome | Notes |
| :--- | :--- | :--- | :--- |
| `context7_context7:resolve-library-id` | `google-genai`, `FastAPI`, `@supabase/supabase-js` | **Succeeded** | Resolved to `/websites/deepwiki_googleapis_python-genai`, `/websites/fastapi_tiangolo`, `/supabase/supabase-js` |
| `context7_context7:query-docs` | `google-genai` Pydantic `response_schema`, `GenerateContentConfig`, `client.models.list()` | **Succeeded** | Confirmed `response.parsed`, `response_mime_type='application/json'`, and `Pager` / `next_page()` |
| `context7_context7:query-docs` | `FastAPI` `StaticFiles`, `app.frontend`, `FileResponse`, `lifespan` | **Succeeded** | Confirmed `@asynccontextmanager lifespan`, `StaticFiles` signature, `app.frontend(..., fallback="index.html")` |
| `context7_context7:query-docs` | `@supabase/supabase-js` `signUp`, `signInWithPassword`, `signOut`, `resetPasswordForEmail`, `getSession` | **Succeeded** | Confirmed v2 signatures, `signUp` null-session email confirmation behavior, and `signOut({ scope: 'local' })` |
| `search_web` | `ai.google.dev` Gemini models, rate limits, pricing, terms | **Succeeded (with documented gap)** | Verified `gemini-3.5-flash-lite`, `gemini-3.8-flash`, Free Tier 500 RPD telemetry for `gemini-3.5-flash-lite`, and Unpaid Services training terms; exact static RPM/TPM/RPD for `gemini-3.8-flash` not statically published (must check AI Studio) |
| `search_web` | `open-meteo.com` Air Quality, Weather Forecast, Geocoding, Terms | **Succeeded** | Verified all 3 endpoint URLs, variables, `domains=cams_global`, `past_days`, `timezone`, 10,000/day non-commercial limit, CC BY 4.0 / CAMS attribution |
| `search_web` | CPCB NAQI 2014 breakpoints, averaging periods, interpolation formula | **Succeeded** | Verified 8 pollutants, 24h vs 8h averaging, `>=3` pollutants incl. PM2.5/PM10 rule, linear formula, and official `cpcb.nic.in` calculator/portal URLs |
| `search_web` | US EPA Exposure Factors Handbook Ch. 6 (`EPA/600/R-09/052F`) | **Partial** | Verified official EPA PDF URL and example adult short-term rates; full multi-age Table 6-2 PDF not directly parsed (`UNVERIFIED — check at Phase 2 start`) |
| `search_web` | India GHG Program (`WRI-2015-India-Specific-Road-Transport-Emission-Factors.pdf`), DMRC, ICCT | **Partial** | Verified official WRI PDF URL and DMRC `32.38 g CO₂/pkm` savings figure; raw WRI PDF & universal India Metro factor not directly parsed (`UNVERIFIED — check at Phase 2 start`) |
| `search_web` | WHO AQG 2021, US EPA Air Cleaners in the Home, CPCB/MoHFW winter smog | **Succeeded** | Verified WHO 2021 pollutant thresholds, EPA HEPA/CADR/no-ozone guidance, and MoHFW/CPCB winter smog advisories |
| `design-inspiration` MCP (`design_search_references`, `design_search_styles`) | Clean telemetry & environmental dashboards | **Succeeded** | Retrieved reference layouts and light-mode precision design tokens |
| `shadcn` MCP (`search_items_in_registries`, `list_items_in_registries`) | Core UI primitives (`card`, `tabs`, `sheet`, `dialog`, `form`, `sonner`, etc.) | **Succeeded** | Verified all `@shadcn` component names in `docs/UI_UX_SPEC.md` |
| `magicui` MCP (`searchRegistryItems`) | Subtle animated readout | **Succeeded** | Selected single subtle element (`number-ticker`, disabled on `prefers-reduced-motion`) |
| `mobbin_mobbin` (`search_screens`) + `mobbin` search skill | Mobile/web dashboard patterns | **Skipped (Plan Gate)** | Returned `"Mobbin MCP requires a paid plan."` |
| `stitch` MCP (`list_projects`) | Screen generation check | **Authenticated / Deferred** | Checked project list; deferred screen generation to stay within Phase 1 time-box |
| `@redocly/cli` (`npx @redocly/cli lint`) | `docs/API_CONTRACT.yaml` | **Succeeded** | Validated OpenAPI 3.1.0 contract with 0 errors and 0 warnings |
| Figma, Pinterest, Aceternity UI, MCPyDoc, DeepWiki, Hugging Face Skills | Optional / Phase 2 tools | **Not needed in Phase 1 / Deferred** | Context7 + official web docs covered SDKs; HF Docker deployment occurs in Phase 2 (`T20`) |
