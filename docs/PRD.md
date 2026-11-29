# Product Requirements Document (PRD) — AirWise AI

## 1. Product Vision

AirWise AI is an accessible, scientifically honest **urban air quality intelligence assistant** tailored for Indian families and communities facing severe winter smog. Rather than acting as a generic chat wrapper, it pairs live location-based Indian CPCB NAQI estimates and weather context with deterministic household rules, an explainable exposure-vs-emissions impact calculator, and a strictly grounded GenAI assistant.

## 2. Target Personas

1. **Ananya (Parent in Delhi NCR)** — Lives with a 6-year-old child and an elderly parent with mild hypertension. Needs quick morning guidance on school/outdoor play timing, window ventilation windows, and indoor cooking/filtration habits without wading through raw pollutant tables.
2. **Rohan (Daily Commuter with Mild Asthma in Lucknow)** — Commutes 12 km daily by two-wheeler or metro. Needs low-exposure route/mode choices, N95 vs cloth mask clarity, and an honest view of how shifting commute modes affects both his lungs (exposure) and city emissions.
3. **Meera (Neighborhood RWA / Community Volunteer in Kanpur)** — Answers neighbors' questions during winter smog spikes and promotes low-emission habits (no leaf/waste burning, carpooling/public transit). Needs plain-language, source-cited checklists she can save and act on.

## 3. Core User Journeys

1. **Guest / Onboarding Journey**: User opens AirWise AI -> chooses browser geolocation (rounded to 2 decimal places before transmission) or searches an Indian city -> immediately views the Today Air Card, pollutant breakdown, and generic routine -> optionally signs up and fills a 60-second household/commute profile with explicit consent for sensitive-group health flags.
2. **Daily Morning Routine Check**: Authenticated user opens `Today` -> sees CPCB NAQI category (color + icon + text), dominant pollutant, `data_time` (IST), and "Best window to go out" summary -> navigates to `Plan` to check off morning/afternoon/evening actions and view `Home Air` indoor hacks.
3. **Grounded Smog Episode Query (`Ask`)**: User asks *"Can my father walk outside at 7 AM today?"* -> backend retrieves live NAQI + weather + household profile + curated knowledge-base candidates -> Gemini (or rules fallback) returns structured, cited actions explaining *why now* based on current PM2.5/wind, plus medical caveats and an explicit `Gemini` or `Rules Fallback` badge.
4. **Exposure vs Emissions Comparison (`Impact`)**: User compares *"60 min outdoor jog vs 60 min indoor workout"* (Personal Exposure panel) and *"10 km car/two-wheeler commute vs metro/bus"* (Avoided Emissions panel) -> sees estimated ranges/kg CO2 with explicit assumptions and source citations.

## 4. Feature Scope & Prioritization

### Mandatory MVP Features (P0)

| ID | Feature | Description & Acceptance Criteria |
| :--- | :--- | :--- |
| **F1** | **Live Location-Based AQI Dashboard** | Displays server-computed CPCB NAQI (0–500+), category label, distinct category icon, dominant pollutant, 6 pollutant sub-cards/bars (PM2.5, PM10, NO2, O3, CO, SO2) with units and CPCB limits, weather context (temp, humidity, wind), 24h forecast sparkline, `data_time` (IST) & `fetched_at`, Open-Meteo/CAMS attribution, and explicit `"Modelled estimate (CAMS), not a station measurement"` badge. Secondary `us_aqi` shown only as labelled reference. |
| **F2** | **Personalized Household & Lifestyle Profiles** | Authenticated users configure city/rounded coords, household size, children/elderly flags, opt-in `health_data_consent` + `sensitive_groups`, commute mode & minutes, outdoor activity level, air purifier ownership, cooking fuel, and indoor smoking flag. All fields validated; sensitive flags rejected/cleared unless consent is `true`. |
| **F3** | **Grounded GenAI Air Quality Assistant (`Ask`)** | Server-side Gemini integration constrained to curated `recommendations.json` candidates + live NAQI/weather/profile context (no PII). Returns structured JSON `{summary, actions, caveats, out_of_scope}` rendered as plain text with cited recommendation IDs/sources. Automatically degrades to deterministic `rules_fallback` on timeout/429/5xx/quota exhaustion/validation error, clearly badged in UI. Refuses medical diagnosis. |
| **F4** | **Personalized Daily Routines (`Plan`)** | Time-blocked plan (`Morning`, `Midday`, `Evening`, `Commute`) generated deterministically from live NAQI, 24h forecast window, weather, and user profile (or generic guest defaults). |
| **F5** | **Indoor Air Quality Recommendations (`Home Air`)** | Actionable indoor guidance tailored to cooking fuel (LPG/PNG/biomass/electric), air purifier ownership, indoor smoking, and outdoor-to-indoor ventilation windows (e.g., avoid opening windows during peak inversion hours). |
| **F6** | **Low-Emission Transport & Sustainable Alternatives** | Tailored commute and community alternatives (metro/bus/walk/cycle, peak-hour avoidance, avoiding waste/biomass burning) surfaced in Plan, Ask, and Impact. |
| **F7** | **Explainable Personal Exposure & Environmental Impact (`Impact`)** | Two visually and conceptually separate panels: (1) **Personal Exposure** (estimated inhaled PM2.5 µg range = concentration × US EPA breathing rate × duration × indoor/outdoor assumption) and (2) **Environmental Emissions Avoided** (CO2 kg estimate per mode/km + qualitative PM/NOx note). Every output carries `"Estimate — assumptions shown"` with expandable assumptions & source IDs. |
| **F8** | **Personal Action Checklist & Saved Recommendations** | Authenticated users add routine/assistant items to a daily checklist (`for_date`), toggle completion, delete items, and save/bookmark recommendations with optional short notes (`<= 280` chars). |
| **F9** | **Secure Login, Signup & Account Management** | Email + password signup, login, logout, password reset via Supabase Auth (`supabase-js`), local JWKS verification on FastAPI, profile editing, and full `DELETE /api/v1/me` account + cascade data deletion. |
| **F10** | **Responsive Mobile & Desktop Interfaces** | Mobile-first (<1024px) 5-tab bottom navigation + desktop (>=1024px) sidebar + 12-column grid, WCAG 2.2 AA accessible, skeleton/empty/error/stale/offline states. |

### Optional Post-MVP Enhancements (P2 — Out of Scope Unless P0 Complete & Tested)

- **P2.1** Nearest ground-station comparison via OpenAQ v3 or data.gov.in CPCB feed.
- **P2.2** Hindi (`hi-IN`) UI localization.
- **P2.3** PWA service worker for offline cached checklist/last-viewed AQI read-only shell.
- **P2.4** Multi-member household sub-profiles.
- **P2.5** Shareable community smog advisory card (static image/text export).
- **P2.6** Interactive regional pollution map overlay.

## 5. Non-Goals

- **Not a medical device**: Must never diagnose respiratory/cardiac illness or prescribe medication.
- **No ungrounded free-form LLM advice**: Assistant must not invent scientific statistics, station readings, or arbitrary URLs.
- **No chat history surveillance**: Assistant Q&A turns are stateless (not stored in Postgres) to minimize sensitive health/lifestyle data retention.
- **No real-time IoT hardware integration** in MVP.

## 6. Success Metrics & Quality Gates

- End-to-end Today dashboard renders live CPCB NAQI + routine in **< 2 s** on warm cache.
- Assistant fallback rate = **100% graceful** (zero raw 500s when Gemini quota is exhausted or unreachable).
- **>= 85%** backend test coverage; **0** critical/high Bandit or npm/pip audit vulnerabilities; Lighthouse Accessibility **>= 95**.
- Public GitHub repo size **< 10 MB**; total monthly cloud spend **₹0**.
