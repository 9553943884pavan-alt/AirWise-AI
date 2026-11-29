# Demo Video Narration & Recording Script — AirWise AI (2m 45s)

> **Status Note:** This script has **not yet been recorded or uploaded**. Follow Section 2 below to record with OBS Studio and upload to unlisted YouTube or publicly shareable Google Drive before submitting Attempt #1.

---

## 1. Scene-by-Scene Script (~2:45)

| Timestamp | Screen / Route | Mouse & UI Actions | Narration |
| :--- | :--- | :--- | :--- |
| **0:00–0:20** | Slide / Today `/` (`https://airwise-ai-5eco.onrender.com`) | Show `/` loaded cleanly on **Delhi**. Hover over the `Very Poor` NAQI card and `"Modelled (CAMS)"` badge. | *"Every winter, cities across northern India face severe smog events — yet generic US-EPA indices and microgram numbers rarely tell a family what to actually do today. I built **AirWise AI**, an open-source urban air quality assistant designed specifically for Indian households using **CPCB National AQI** standards."* |
| **0:20–0:50** | Today Dashboard `/` | Point to live CPCB NAQI badge (`PM2.5` dominant pollutant), scroll gently through the 6 pollutant bars, weather dispersion note, 24-hour PM2.5 sparkline, and best outdoor window. Click location picker modal to search **Bengaluru** or **Mumbai** briefly, then switch back to **Delhi**. | *"On the Today view, AirWise fetches Copernicus CAMS atmospheric data via Open-Meteo and computes CPCB NAQI server-side. Notice our data-honesty badge: it always states this is a **modelled ~45 km CAMS estimate, not a ground station reading**, with exact IST timestamps and weather trapping context."* |
| **0:50–1:15** | Auth / Onboarding (`/auth`, `/profile`) | Show signed-in **Profile** page with Delhi (rounded to 2 decimal places), household size, commute mode (`Metro`, 40 mins), air purifier flag, LPG cooking, and explicit health-consent toggle. | *"Personalization starts with consent and privacy. Coordinates are rounded to 2 decimal places (~1.1 km) on both client and server, and sensitive respiratory flags require explicit consent enforced in both Pydantic validation and PostgreSQL Row-Level Security."* |
| **1:15–1:40** | Ask Assistant (`/ask`) | Type *"Should children play outdoors this evening?"* and submit. Highlight the `Gemini` attribution badge, structured grounded action cards, CAMS caveat, and medical disclaimer. | *"Our **Ask** assistant routes requests server-side through Google's Free-Tier Gemini model chain with strict prompt-injection delimiters and zero PII sent externally. Answers are constrained to source-cited recommendations — and if Gemini hits quota or fails, AirWise falls back gracefully to deterministic rules and clearly labels the source."* |
| **1:40–2:15** | Plan & Home Air (`/plan`, `/plan?tab=home-air`) | Check off an item in the daily checklist, switch to **Home Air** tab to show indoor air guidance and ozone-purifier warning, then save an item. | *"In **Plan** and **Home Air**, guidance turns into time-blocked daily habits and safe indoor air hacks — like running exhaust ventilation while cooking and avoiding ozone-generating purifiers — with checklist items persisted per user in Supabase PostgreSQL."* |
| **2:15–2:35** | Impact (`/impact`) | Switch scenarios (Car -> Metro + N95) and expand `"Assumptions & citations"`. | *"Finally, **Impact** avoids a common air-quality myth: wearing an N95 mask or running a HEPA purifier reduces **your personal inhaled exposure** (`µg PM2.5` estimate), whereas shifting a commute from car to metro reduces **environmental CO2 emissions**. Both are separated clearly with transparent EPA and WRI/DMRC assumptions."* |
| **2:35–2:45** | Architecture / Repo Closing (`https://github.com/9553943884pavan-alt/AirWise-AI`) | Briefly show `https://airwise-ai-5eco.onrender.com/docs` and the public GitHub repository (`README.md`). | *"AirWise AI runs as a single Dockerized FastAPI + React container on Render's free tier, backed by 78 automated tests at ~92% backend coverage and 100/100 Lighthouse Accessibility. Links to the live app, API docs, and source code are in the description."* |

---

## 2. Recording & Upload Instructions (Free Setup)

1. **Before Recording:** Open `https://airwise-ai-5eco.onrender.com` ~45 seconds early so the Render Free container wakes cleanly from sleep, and sign in with a demo account (`has_children: true`, `sensitive_groups: ["asthma"]`, Delhi selected).
2. **Record with OBS Studio (Free, Windows 11/WSL):**
   - Add a **Window Capture** (Chrome/Edge browser at `1280x800` or `1920x1080`) and **Audio Input Capture** (microphone).
   - Output settings: `1080p`, `30 fps`, MP4 (`H.264`). Keep recording between **2 and 3 minutes**.
   - Avoid zooming into `.env`, Supabase dashboard keys, or terminal secrets.
3. **Upload Externally (Do NOT commit MP4 to Git — keeps repo `< 10 MB`):**
   - **YouTube:** Upload via YouTube Studio and set **Visibility -> Unlisted**, copy `https://youtu.be/...`.
   - **Google Drive Alternative:** Upload `.mp4`, click **Share -> Anyone with the link (Viewer)**, and test in an incognito browser tab.
