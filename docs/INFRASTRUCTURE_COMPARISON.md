# Infrastructure & Provider Comparison — AirWise AI

All selections strictly adhere to a **₹0 budget**, **no credit-card-required billing risk**, and **zero unapproved paid resource provisioning**.

## 1. Air Quality & Weather Data Providers

| Provider | Free Limits | API Key | Card Required | Latency / Resolution | Reliability & Coverage | License / Terms | Billing Risk | Verdict |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Open-Meteo AQ + Forecast + Geocoding** | **10,000 calls/day** (5,000/hr, 600/min) | No | No | Low (~150–300 ms); CAMS Global ~0.4° (~45 km) | High; full India hourly + 5-day forecast + `past_days=1` | CC BY 4.0; **non-commercial only**; attribution *"Open-Meteo / Copernicus CAMS"* required | None | **SELECTED (Primary)** |
| **OpenAQ v3** | Free community rate limits | Yes | No | Moderate; variable station latency | Sparse/intermittent in some Tier-2/3 Indian cities | Open data (CC / public) | None | **P2 Optional** (nearest station check) |
| **data.gov.in CPCB** | Free API limits | Yes | No | Variable (often slower/flaky) | Official Indian stations, but frequent downtime/gaps | Govt. Open Data India | None | **P2 Optional** (fallback station check) |
| **WAQI** | Free limited key | Yes | No | Fast | Good urban coverage; uses US-EPA AQI natively | Strict non-commercial & attribution terms | Low | Rejected (US-EPA default + attribution limits) |
| **Google Air Quality API** | Free monthly credit | Yes | **Yes** (GCP billing) | Very low | High | Commercial GCP terms | **High** (billing account required) | **Rejected** (billing risk) |
| **OpenWeather Air Pollution** | 1,000 calls/day (One Call / free tier) | Yes | Sometimes | Low | Global ~0.4° model; uses custom 1–5 index | CC BY-SA 4.0 / ODbL | Low-Medium | Rejected (key required, non-CPCB 1–5 index) |
| **IQAir AirVisual** | Tight free community key limits | Yes | No | Moderate | Good city coverage | Strict non-commercial + display limits | Low | Rejected (tight limits, restrictive terms) |

## 2. GenAI Model Providers

| Provider / Model | Free Limits | Key Required | Card Required | Structured Output | Reliability & Privacy | Billing Risk | Verdict |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Gemini Developer API — Free Tier (`gemini-3.5-flash-lite` primary + `gemini-3.5-flash` smart + `gemma-4-31b-it` fallback)** | 100% Free Tier (no billing/prepay required). Live-verified on project key: `gemini-3.5-flash-lite` (~500 RPD observed), `gemini-3.5-flash`, and `gemma-4-31b-it` open-weight fallback. | Yes (`GEMINI_API_KEY`) | **No** | Native `google-genai` Pydantic `response_schema` JSON (Gemini 3.5) + strict JSON-validated fallback (Gemma 4) | High; **free-tier prompts may be used by Google for training/review** -> strict zero-PII prompt policy | **None (₹0)** | **SELECTED** (Free Tier only: 3.5 Flash-Lite + 3.5 Flash + Gemma 4 31B + `rules_fallback`) |
| **Groq Free Tier** | Free RPM/RPD caps (Llama/Mixtral) | Yes | No | JSON mode | Very low latency; strict token/minute bursts | None | Rejected as primary (less Google ecosystem alignment) |
| **Hugging Face Inference Providers** | Small free monthly credits | Yes | No | Varies by model | Cold starts / credit exhaustion risk | None | Rejected (monthly credit cap too small) |
| **OpenRouter Free Models** | ~50–200 RPD on `:free` variants | Yes | No | Varies by routed model | Variable upstream availability | None | Rejected (variable upstream reliability) |

## 3. Database & Authentication

| Service | Free Limits | Card Required | Auth & Security | Constraints & Risks | Verdict |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Supabase (Free)** | **500 MB** Postgres, **50,000 MAUs**, **5 GB** egress, 2 active projects | **No** | Built-in Auth + **asymmetric JWKS (`ES256`/`RS256`)** + Postgres **RLS** | Pauses after **7 days of complete inactivity** (manual unpause; zero data loss) | **SELECTED** |
| **Neon + Neon Auth** | 0.5 GB storage, 100 CU-hours/mo | No | Postgres + Neon Auth | Good alternative; Supabase ecosystem & MCP integration stronger here | Alternative |
| **Firebase Auth + Firestore** | Generous Spark free tier | No (Spark) | Firebase Auth + Security Rules | NoSQL data model less suited to relational SQL constraints & Postgres parity | Rejected |

## 4. Application Hosting (Single-Container Monolith)

| Platform | Compute / RAM | Card Required | Sleep / Cold Start | Fit for FastAPI + Vite SPA | Billing Risk | Verdict |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Hugging Face Spaces (Docker SDK, CPU Basic)** | **2 vCPU / 16 GB RAM** | **No** | Sleeps after extended inactivity (~48h / idle balancing); ~30–60s cold start | Native port `7860`, built-in Space Secrets, TLS included | **None** | **SELECTED (Primary)** |
| **Render Free Web Service** | Shared fractional CPU / **512 MB RAM** | **No** | Sleeps after **15 min** inactivity; ~30–60s cold start; 750 hrs/mo | Tight 512 MB RAM ceiling, but viable for lightweight FastAPI + static SPA | **None** | **Fallback** |
| **Google Cloud Run** | Pay-per-use with free tier (2M req/mo) | **Yes** (GCP billing) | Scale-to-zero (~1–3s cold start) | Great runtime, but violates strict no-billing-account guardrail | **Medium/High** | **Excluded** (unless explicit user approval) |
| **Vercel / Netlify + Separate Backend** | Edge/Serverless frontend | No | Fast frontend; splits API onto Render/HF anyway | Adds cross-origin CORS & two-service deployment complexity | None | Rejected (monolith container is simpler) |
| **Koyeb / Fly.io** | Free/trial tiers | Often **Yes** | Varies | Card verification friction | Medium | Rejected |

## 5. Expected Monthly Infrastructure Cost

| Component | Tier | Expected Cost |
| :--- | :--- | :--- |
| Open-Meteo AQ + Weather + Geocoding | Free Non-Commercial | **₹0** |
| Google AI Studio Gemini API | Free Tier (`gemini-3.5-flash-lite` + `gemini-3.5-flash` + `gemma-4-31b-it` fallback) | **₹0** |
| Supabase Postgres + Auth | Free Tier | **₹0** |
| Hugging Face Spaces (CPU Basic) | Free Tier | **₹0** |
| GitHub Public Repo + GitHub Actions | Free Public Repo | **₹0** |
| **Total Expected Cost** | | **₹0 / month** |
