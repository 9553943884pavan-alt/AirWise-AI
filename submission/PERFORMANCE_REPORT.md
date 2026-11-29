# Performance Report — AirWise AI

**Measured Date:** 2026-11-29  
**Targets Measured:** Local Docker container (`airwise-ai:local`) and live Render Free deployment (`https://airwise-ai-5eco.onrender.com`, Singapore region).

## 1. Frontend Bundle & Asset Optimization

Applied React route-level code splitting (`React.lazy` + `Suspense`) on secondary routes (`Plan`, `Ask`, `Impact`, `Profile`, `Auth`, `LandingOnboarding`) and manual vendor chunking (`react-vendor`, `supabase`, `query`, `radix`):

| Asset / Chunk | Minified Size | Gzip Size | Notes |
| :--- | :--- | :--- | :--- |
| `index` (app shell + `Today` route) | `337.84 kB` | `101.83 kB` | Down from `798.78 kB` (`228.90 kB` gzip) pre-audit; **0** `> 500 kB` warnings |
| `supabase` vendor chunk | `230.49 kB` | `60.05 kB` | Cached independently from app code |
| `radix` / `query` / `react-vendor` | `70.74` / `50.74` / `44.07 kB` | `22.28` / `15.59` / `15.78 kB` | Independent long-lived vendor chunks |
| Lazy route chunks (`Plan`, `Profile`, `Impact`, `Ask`, `LandingOnboarding`, `Auth`) | `3.96–15.83 kB` | `1.67–5.19 kB` | Fetched on navigation only |
| `index.css` | `43.84 kB` | `8.53 kB` | Tailwind v4 utility CSS |

## 2. Core Web Vitals & Chrome DevTools Trace (Cold Reload)

| Environment | Metric | Observed Value | Threshold / Status |
| :--- | :--- | :--- | :--- |
| **Local Docker (`127.0.0.1:7860`)** | **LCP** / **TTFB** / **CLS** | `297 ms` / `9 ms` / `0.01` | Good (`< 2,500 ms` LCP, `< 0.1` CLS) |
| **Live Render HTTPS (`singapore`)** | **LCP** / **TTFB** / **CLS** | `576 ms` / `131 ms` / `0.01` | Good (`< 2,500 ms` LCP, `< 0.1` CLS) |

## 3. Caching & API Latency

- **In-Process TTL Cache (`cachetools.TTLCache`):**
  - Air Quality: 15-minute TTL + 6-hour last-known-good fallback (`stale: true` if Open-Meteo fails).
  - Weather Forecast: 30-minute TTL; Geocoding: 24-hour `LRUCache`; Assistant Q&A: 30-minute TTL.
- **Measured `GET /api/v1/air-quality?lat=28.61&lon=77.21` Latency:**
  - Local Docker container: Cold `2,376.1 ms` -> Warm Cache **`9.49 ms`** (~250x faster, zero external API calls).
  - Live Render Public HTTPS: Cold `1,016.3 ms` -> Warm Cache **`235.2 ms`** (public internet RTT).
- **GenAI Token & Connection Efficiency:** Shared app-lifespan `httpx.AsyncClient` connection pool; cached singleton Gemini adapter with `thinking_level=None` and strict `600`/`900` output token limits; failed Gemini turns trigger deterministic `rules_fallback` without consuming user quota.
- **Docker Multi-Stage Image Size:** `129,431,534` bytes (~`123.4 MB`), excluding Node build tooling and frontend `node_modules`.
