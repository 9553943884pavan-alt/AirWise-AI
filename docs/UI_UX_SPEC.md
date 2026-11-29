# AirWise AI — UI/UX Design Specification

**Project:** AirWise AI — Urban Air Quality Assistant (Hackathon Challenge 06)  
**Target Locale:** India (`lang="en-IN"`, IST timestamps, CPCB NAQI standards)  
**Design Posture:** Environmental Intelligence Telemetry Dashboard (NOT a chat-first wrapper)

---

## 1. Design Philosophy & Research Synthesis

AirWise AI is designed as a **calm, high-precision environmental intelligence workspace** that translates atmospheric telemetry (CPCB NAQI, pollutant sub-indices, CAMS 24h forecasts) into immediate, personalized daily protection and commute trade-off clarity.

### Core Principles
1. **Telemetry Before Conversation:** Every session opens on `Today` with the **Air Card**, pollutant sub-bars against CPCB limits, and the 24-hour forecast window. The `Ask` GenAI companion sits as a peer destination grounded in the user's current air snapshot—never an empty chat prompt on launch.
2. **Radical Provenance & Honesty:** Air quality telemetry explicitly distinguishes modelled forecasts (`Modelled (CAMS)`), stale snapshots (`stale: true`), demo datasets (`Demo data`), and AI modes (`Gemini` vs `Rules Fallback`). Impact numbers always carry `"Estimate — assumptions shown"`.
3. **Calm Urgency without Alarm Fatigue:** Light-mode clinical slate/ink surfaces keep dense numbers effortless to scan. CPCB category colors act **strictly as bounded accents** (left stripe, geometric category icon, progress bar marker, or tinted badge), paired with explicit text labels and distinct icon shapes so color is never the sole carrier of meaning.
4. **Actionable Time-Blocking:** Guidance is organized around **when** an Indian urban resident acts (`Morning`, `Commute`, `Midday`, `Evening`, `Home Air`) rather than generic health paragraphs.

### Reference & Component Verification Notes
- **Design Inspiration References (`design-inspiration` MCP):**
  - [Air Quality Smart Dashboard UI (Behance)](https://www.behance.net/gallery/173114497/Air-Quality-Smart-Dashboard-UI) — clean card hierarchy for pollutant tiles and hourly windows.
  - [Weather Dashboard Screen Patterns (Mobbin Web)](https://mobbin.com/explore/web/screens/weather-dashboard) — compact telemetry hero + forecast sparkline density.
  - [Driftline Telemetry Web UI/UX (Dribbble)](https://dribbble.com/shots/27768468-Driftline-Smart-Angling-River-Telemetry-Web-UI-UX-Design) & [Network Requests Analytics Dashboard (Dribbble)](https://dribbble.com/shots/27383461-Network-Requests-Analytics-Dashboard-UI-Design-for-Developers) — light-mode precision grid, muted slate borders, and tabular numeric discipline.
- **Verified `@shadcn` UI Registry Primitives:** `card`, `tabs`, `sheet`, `dialog`, `alert-dialog`, `form`, `field`, `input`, `label`, `select`, `switch`, `checkbox`, `combobox`, `command`, `sonner` (toast notifications), `skeleton`, `progress`, `badge`, `alert`, `accordion`, `button`, `toggle-group`.
- **Verified `@magicui` Accent Element (Single Selective Use):** `number-ticker` (for the Air Card NAQI headline numeral only; **strictly bypassed** under `prefers-reduced-motion: reduce`, rendering the target integer immediately).

---

## 2. User Journeys

```mermaid
flowchart LR
    U[User Arrives] --> J1{First Visit?}
    J1 -- Yes --> OB[Onboarding: Geo / City Search + Optional Profile + Health Consent]
    J1 -- No --> TD[Today: Air Card + Pollutants + 24h Sparkline]
    OB --> TD
    TD --> J2[Daily Morning Check: View Best Outdoor Window & Today Plan]
    J2 --> PL[Plan: Check Off Routine & Open Home Air Tab]
    TD --> J3[Severe Smog Episode: Severe Badge + Alert]
    J3 --> ASK[Ask: Context Prompt -> Grounded Card + Citations]
    ASK --> HA[Home Air: Ventilation Timing + HEPA/DIY + Exhaust]
    TD --> J4[Commute Check]
    J4 --> IMP[Impact: Exposure vs Emissions Comparator + Assumptions]
```

### Journey 1 — First-Time Guest / Onboarding
1. User opens AirWise AI (`/`). Without forcing sign-up, an unobtrusive **Onboarding flow** (`/onboarding` or full-height setup sheet) prompts for location.
2. User taps **"Use my current location"** (Browser Geolocation API) **or** immediately uses the **Indian City Search fallback** (`@shadcn/combobox` / `@shadcn/command`, e.g., Delhi, Bengaluru, Mumbai, Lucknow, Kanpur, Patna, Kolkata, Chennai, Hyderabad, Pune).
3. User sees an **optional quick profile setup** (sensitive-group tag, primary commute mode, commute duration, home filtration) with a prominent **"Skip for now (Continue as Guest)"** action.
4. If the user selects any health sensitivity tag (e.g., asthma, elderly, child), an **explicit Health-Data Consent toggle** (`@shadcn/switch`) must be checked before storing or personalizing on health attributes. Declining consent defaults cleanly to general-adult guidance without blocking app use.

### Journey 2 — Daily Morning Check & Routine Execution
1. User opens `Today` at breakfast. The **Air Card** displays current NAQI in large tabular numerals, CPCB category badge with distinct geometric icon, dominant pollutant, and `data_time` (IST) + `fetched_at`.
2. User scans **Pollutant Breakdown** bars to see PM2.5 vs CPCB 24h limit (`60 µg/m³` reference marker), then reads the **24h Forecast SVG Sparkline** plain-text summary (e.g., *"Example: Best window to go out: 14:00–16:00 IST"*).
3. User scrolls to **"Your plan today"** time-blocked cards and taps through to `Plan` to check off morning actions (`@shadcn/checkbox`) with instant toast (`@shadcn/sonner`) and `aria-live` confirmation.

### Journey 3 — Severe Smog Episode Query & Indoor Protection
1. During a high-pollution episode (e.g., `Very Poor` or `Severe` NAQI), the Air Card surfaces the severe category icon/stripe and an indoor protection link (`Home Air`).
2. User navigates to `Ask` and taps a context-aware suggested prompt (e.g., *"Example: How should I ventilate my home while NAQI is Severe?"*).
3. AirWise returns a **structured response card** (not an unstructured essay) citing `recommendation_id` and source IDs (`CPCB-NAQI-2014`, `WHO-AQG-2021`), labeled explicitly with `Gemini` or `Rules Fallback`, beneath a persistent medical disclaimer banner.
4. User taps the inline link to `Home Air` (inside `Plan` or `Today` sheet) to follow ventilation-window timing, DIY/HEPA sizing, cooking exhaust, and zero-indoor-smoke checklists.

### Journey 4 — Commute Exposure vs. Emissions Comparison
1. User opens `Impact` to decide between riding a two-wheeler vs. taking the Metro with an N95 mask.
2. Screen presents **two visually separated panels** — **"Your Personal Exposure"** (inhaled PM dose estimate) and **"Environmental Emissions You Avoid"** (`kg CO₂e` / tailpipe PM avoided) — updated side-by-side by a scenario comparator.
3. User expands/reads the **Visible Assumptions Disclosure** (`@shadcn/accordion`) marked `"Estimate — assumptions shown"` to inspect breathing-rate, filtration, and emission-factor assumptions before choosing their commute plan.

---

## 3. Information Architecture & Responsive Navigation

```mermaid
flowchart TD
    APP[AirWise AI Shell] --> NAV{Viewport Breakpoint}
    NAV -- "< 1024px Mobile" --> BNAV["Bottom Nav (5 items, >=44x44px)"]
    NAV -- ">= 1024px Desktop" --> SNAV["Fixed Left Sidebar (240px) + 12-Col Grid"]
    BNAV --> T[Today /]
    BNAV --> P[Plan /plan]
    BNAV --> A[Ask /ask]
    BNAV --> I[Impact /impact]
    BNAV --> PR[Profile /profile]
    SNAV --> T
    SNAV --> P
    SNAV --> A
    SNAV --> I
    SNAV --> PR
    T -. "Quick Card / Sheet" .-> HA[Home Air]
    P --> HA["Home Air Tab (/plan?tab=home-air)"]
```

### Navigation Rules
| Breakpoint | Shell Pattern | Primary Items | `Home Air` Access |
| :--- | :--- | :--- | :--- |
| **Mobile (`< 1024px`)** | Fixed bottom navigation bar (`56px`–`64px` height + safe-area inset) + sticky compact top bar (City selector + Status/Demo badges) | `Today`, `Plan`, `Ask`, `Impact`, `Profile` (exactly 5 items; each item `min-height: 44px`, `min-width: 44px`) | Quick-action link on `Today` (opens Home Air `@shadcn/sheet` or jumps to `/plan?tab=home-air`) **and** dedicated `Home Air` tab inside `Plan` |
| **Desktop (`>= 1024px`)** | Fixed left sidebar (`240px`, `<nav aria-label="Primary">`) + top utility bar + **12-column responsive content grid** (`max-width: 1280px`, `24px` gutters, `24px`–`32px` page padding) | `Today`, `Plan`, `Ask`, `Impact`, `Profile` + secondary indented shortcut to `Home Air` | Accessible from `Today` quick card, `Plan` tabs (`Daily Routine` \| `Home Air`), and sidebar sub-link |

---

## 4. Screen-by-Screen Layouts & Wireframes

> **Note:** All numeric AQI scores, pollutant concentrations, timestamps, and exposure/emission values shown in wireframes are **illustrative examples only**.

### 4.1 Onboarding (`/onboarding` & Guest Quick-Setup)
- **Purpose:** Establish Indian city/locality quickly with minimal friction; enforce explicit opt-in before storing any health sensitivity data.
- **Components:** `@shadcn/card`, `@shadcn/button`, `@shadcn/combobox` / `@shadcn/command`, `@shadcn/form`, `@shadcn/radio-group`, `@shadcn/switch`, `@shadcn/alert`.

```text
+-------------------------------------------------------------------+
|  AirWise AI                               [Skip -> Guest Mode]    |
+-------------------------------------------------------------------+
|  Step 1 of 3: Where are you breathing today?                      |
|  [ (o) Use my current location ]  (Geolocation API)               |
|  ---- or search Indian city / locality ----                       |
|  [ Search city (e.g., Delhi, Bengaluru, Lucknow)...         v ]   |
|                                                                   |
|  Step 2 of 3 (Optional): Tailor your daily plan                   |
|  Commute:  ( ) Metro/Bus  (*) Two-wheeler  ( ) Car  ( ) WFH       |
|  Duration: [ 45 min/day v ]   Home filter: [ None / Exhaust v ]   |
|  Sensitivity tags (optional):                                     |
|  [ ] Asthma / Respiratory  [ ] Elderly (65+)  [ ] Child (<12)     |
|                                                                   |
|  Step 3 of 3: Health-Data Consent                                 |
|  +-------------------------------------------------------------+  |
|  | [Switch: OFF] Store sensitivity tags to personalize tips    |  |
|  | Plain-language note: Only used for your plan & Ask context. |  |
|  | You can turn this off or delete your account anytime.       |  |
|  +-------------------------------------------------------------+  |
|                                                                   |
|  [ Back ]                            [ Save & View Today's Air ]  |
+-------------------------------------------------------------------+
```

### 4.2 Today (`/` — Primary Landing Dashboard)
- **Desktop 12-Col Grid:**
  - Row 1: **Air Card** (`col-span-7`) + **24h Forecast Sparkline Card** (`col-span-5`)
  - Row 2: **Pollutant Breakdown Bars** (`col-span-7`) + **Your Plan Today + Home Air Shortcut** (`col-span-5`)
- **Mobile Stack:** Air Card -> 24h Forecast Sparkline -> Pollutant Breakdown -> Your Plan Today -> Home Air Quick Card.
- **Key Elements on Air Card (`16px` radius):**
  - Large NAQI integer in `Space Grotesk` (`tabular-nums`), optionally using Magic UI `number-ticker` (disabled when `prefers-reduced-motion: reduce`).
  - Category label pill (`Good` … `Severe`) paired with its **distinct geometric SVG icon** + 4px left accent stripe.
  - Dominant pollutant (e.g., *"Example: Dominant: PM2.5"*).
  - Provenance row: `data_time` in IST (e.g., *"Example: Data: 29 Nov, 08:30 IST"*), `fetched_at` (e.g., *"Example: Fetched 4m ago"*), and **`Modelled (CAMS)`** `@shadcn/badge` when sourced from CAMS forecast/reanalysis.

```text
+-----------------------------------------------------------------------------+
| [City: Delhi - RK Puram v]   [Modelled (CAMS)]   [Demo data]  [Refresh]     |
+--------------------------------------+--------------------------------------+
| AIR CARD (16px radius, 4px stripe)   | 24H FORECAST (SVG Sparkline)         |
|  /\  POOR   (Diamond icon + label)   |  NAQI                                |
|  \/  248    (Space Grotesk tabular)  |  300 |   /\                         |
|  Dominant pollutant: PM2.5 (Example) |  200 |--/--\----_-------             |
|                                      |  100 |            \___/---           |
|  Data: 29 Nov, 08:30 IST (Example)   |      06h  10h  14h  18h  22h  02h    |
|  Fetched: 08:34 IST  | [Home Air ->] |  Example: Best window to go out:     |
|                                      |  14:00-16:00 IST (lowest projected)  |
+--------------------------------------+--------------------------------------+
| POLLUTANT BREAKDOWN (vs CPCB limits) | YOUR PLAN TODAY (Time-blocked)       |
|  PM2.5  112 ug/m3 (Ex.) [====|===  ] |  [Morning]   Mask up (N95) for 08:30 |
|         ^ 24h limit: 60 ug/m3 (Ex.)  |              commute -> [View in Plan] |
|  PM10   194 ug/m3 (Ex.) [======|== ] |  [Midday]    Open windows 14:00-16:00|
|         ^ 24h limit: 100 ug/m3       |  [Home Air]  Run kitchen exhaust on  |
|  NO2     44 ug/m3 (Ex.) [===   |   ] |              high during cooking ->   |
|  O3      38 ug/m3 (Ex.) [==    |   ] |              [Open Home Air Guide]   |
+--------------------------------------+--------------------------------------+
```

### 4.3 Plan (`/plan` — Routine Checklist & Home Air Tab)
- **Purpose:** Turn daily intelligence into trackable, persistent habits and provide immediate indoor mitigation (`Home Air`).
- **Components:** `@shadcn/tabs` (`Daily Routine` | `Home Air` | `Saved`), `@shadcn/card`, `@shadcn/checkbox`, `@shadcn/badge`, `@shadcn/button`, `@shadcn/sonner`.

```text
+-------------------------------------------------------------------+
|  Your Protection Plan            [NAQI 248 - Poor (Example)]      |
|  [ Daily Routine ]   [ Home Air ]   [ Saved (3) ]                 |
+-------------------------------------------------------------------+
|  MORNING (06:00 - 10:00 IST)                                      |
|  +-------------------------------------------------------------+  |
|  | [x] Wear snug N95/FFP2 respirator for outdoor commute       |  |
|  |     Matches: PM2.5 > 90 ug/m3 (Example)   [Saved *] [Info]  |  |
|  +-------------------------------------------------------------+  |
|  MIDDAY (12:00 - 16:00 IST)                                       |
|  +-------------------------------------------------------------+  |
|  | [ ] Cross-ventilate living room during 14:00-16:00 window   |  |
|  |     Matches: Forecast trough (Example)    [Save]    [Info]  |  |
|  +-------------------------------------------------------------+  |
|  EVENING (18:00 - 23:00 IST)                                      |
|  +-------------------------------------------------------------+  |
|  | [ ] Keep balcony doors sealed; run HEPA / DIY box fan       |  |
|  +-------------------------------------------------------------+  |
+-------------------------------------------------------------------+
```

### 4.4 Ask (`/ask` — Grounded GenAI Assistant)
- **Purpose:** Answer situational user questions strictly grounded in current city telemetry, user profile (if consented), and curated guidance—never hallucinating medical advice.
- **Components:** `@shadcn/alert`, `@shadcn/card`, `@shadcn/badge`, `@shadcn/button`, `@shadcn/input`, `@shadcn/accordion`, `@shadcn/skeleton`.
- **Mandatory Guardrails in UI:**
  1. Persistent **Medical Disclaimer Banner** (`@shadcn/alert`) at top of view.
  2. Context-aware **Suggested Prompt Chips** (44px min height) anchored to live conditions.
  3. **Structured Response Card** showing:
     - Answer summary + concise bulleted actions
     - Explicit mode badge: **`Gemini`** (primary grounded model) OR **`Rules Fallback`** (`source: "rules_fallback"`)
     - Explicit **Citations strip**: `recommendation_id` (e.g., `REC-COMMUTE-N95-02`) + source IDs (e.g., `CPCB-NAQI-2014`, `CAMS-24H-FCST`) expandable via `@shadcn/accordion`.
  4. **Out-of-Scope / Refusal Card:** When a query asks for medical diagnosis, prescriptions, or non-air-quality tasks, render a neutral informational `@shadcn/alert` explaining the scope boundary and offering 2 grounded follow-up chips.

```text
+-------------------------------------------------------------------+
| [!] Medical Disclaimer: Informational environmental guidance only.  |
|     Not medical advice. Seek urgent care for breathing distress.  |
+-------------------------------------------------------------------+
| Suggested for Delhi (NAQI 248 - Poor, Example):                   |
| [Is 15:00 safe for a walk?] [Best mask for 2-wheeler?] [Ventilate?]|
+-------------------------------------------------------------------+
| +---------------------------------------------------------------+ |
| | Q: Should I open windows right now (08:30 IST)?               | |
| +---------------------------------------------------------------+ |
| | STRUCTURED GUIDANCE                         [Badge: Gemini]   | |
| | Hold off on natural ventilation until midday. Outdoor PM2.5   | |
| | is elevated above your indoor baseline (Example).             | |
| |  * Keep exterior doors/windows latched 07:00-11:00 IST.       | |
| |  * Ventilate briefly during 14:00-16:00 IST forecast trough.  | |
| |                                                               | |
| | Citations: [REC-HOME-VENT-01] [CPCB-NAQI-2014] [CAMS-FCST]    | |
| | [v Inspect cited rules & telemetry snapshot]  [Save to Plan]  | |
| +---------------------------------------------------------------+ |
|                                                                   |
| (Fallback example badge when Gemini unavailable: [Rules Fallback])|
+-------------------------------------------------------------------+
| [ Ask about outdoor timing, commute, masks, or home air... ] [Ask]|
+-------------------------------------------------------------------+
```

### 4.5 Impact (`/impact` — Personal Exposure vs. Emissions Avoided)
- **Purpose:** Prevent conflating **personal health exposure** with **ambient/carbon emissions** by separating them into two dedicated panels with transparent formulas.
- **Components:** `@shadcn/badge`, `@shadcn/card`, `@shadcn/select`, `@shadcn/toggle-group`, `@shadcn/accordion`.

```text
+-------------------------------------------------------------------+
| Commute & Habit Impact          [Badge: Estimate - assumptions shown] |
+-------------------------------------------------------------------+
| Scenario Comparator:                                              |
| Current: [Two-wheeler (30m) v]  vs  Alternative: [Metro + N95 v]  |
+---------------------------------+---------------------------------+
| PANEL A: YOUR PERSONAL EXPOSURE | PANEL B: ENVIRONMENTAL EMISSIONS|
| (Inhaled particulate dose)      | YOU AVOID (Community / Climate) |
|                                 |                                 |
| Estimated PM2.5 Dose Reduction  | Tailpipe CO2e & PM Avoided      |
|  -78% inhaled PM2.5 (Example)   |  -1.4 kg CO2e / day (Example)   |
|                                 |                                 |
| Baseline: ~185 ug/day (Example) | Baseline: ~1.9 kg CO2e (Example)|
| Alternative: ~41 ug/day (Ex.)   | Alternative: ~0.5 kg CO2e (Ex.) |
|                                 |                                 |
| Note: N95 fit + Metro cabin     | Note: Grid-adjusted Metro share |
| filtration drive dose drop.     | vs ICE 2-wheeler factor.        |
+---------------------------------+---------------------------------+
| [v Assumptions & Methodology (Visible Disclosure)]                |
|  * Breathing rate: Example 15 L/min moderate commute              |
|  * N95 effective reduction: Example 80% real-world fit factor     |
|  * Emission factors: Example India CEA grid + ARAI 2W baseline    |
+-------------------------------------------------------------------+
```

### 4.6 Home Air (`/plan?tab=home-air` & Quick Sheet from `Today`)
- **Purpose:** Practical, budget-inclusive Indian household indoor air guidance across 4 pillars.
- **Components:** `@shadcn/card`, `@shadcn/checkbox`, `@shadcn/accordion`, `@shadcn/badge`.
- **4 Required Pillars:**
  1. **Ventilation Timing:** Tied to the city's 24h sparkline trough (when to open cross-windows vs. seal drafts).
  2. **DIY / HEPA Filtration:** Room-size CADR sizing guide, low-cost DIY box-fan + MERV-13 / HEPA filter option alongside commercial purifiers, filter check reminder.
  3. **Cooking Fuel & Exhaust:** Running chimney/exhaust fan before & 15 min after tadka/high-heat frying; prioritizing LPG/induction and avoiding indoor biomass/coal.
  4. **No Indoor Smoking / Combustion:** Avoiding indoor tobacco smoke, mosquito coils, and minimizing heavy incense/dhoop during Poor–Severe days.

### 4.7 Profile / Account (`/profile`)
- **Purpose:** User-controlled settings, consent management, saved guidance archive, and safe account deletion.
- **Components:** `@shadcn/form`, `@shadcn/input`, `@shadcn/select`, `@shadcn/switch`, `@shadcn/card`, `@shadcn/button`, `@shadcn/alert-dialog`.
- **Sections:**
  1. **Household & Commute Profile Form:** Default city, commute mode, commute duration, home filtration type, cooking fuel — all with explicit `<label>` and inline validation messages.
  2. **Privacy & Health-Data Consent:** `@shadcn/switch` toggling health-sensitivity personalization on/off immediately with plain-text explanation.
  3. **Saved Recommendations:** List of bookmarked `recommendation_id` cards with one-click **Remove** and **Jump to Plan**.
  4. **Session & Account Danger Zone:** **Log out** button + **Delete Account** button opening a `@shadcn/alert-dialog` confirmation modal requiring explicit confirmation before erasing profile, consent, and saved items.

---

## 5. Design Tokens, Typography & Color Palette

### 5.1 CPCB NAQI Category Tokens & Verified WCAG 2.2 AA Contrast
CPCB colors are **never used as bare text colors** and **never as the sole indicator** of air quality. Every category pairs:
1. **Text label** (`Good` … `Severe`)
2. **Distinct geometric SVG icon** (shape differs per tier)
3. **4px card stripe / pill accent dot** using the official CPCB hex
4. **High-contrast pill surface** guaranteeing **>= 4.5:1** contrast (`#0F172A` dark ink on soft tinted pills; `#FFFFFF` on `#C00000` solid or `#0F172A` on `#FBEAEA`).

> **Important Contrast Finding:** Direct text on `#FF0000` (`Very Poor`) achieves only `4.46:1` with `#0F172A` and `4.00:1` with `#FFFFFF`—failing WCAG AA (`4.5:1`) for normal text. Therefore, **all category badges default to soft tinted pill surfaces with `#0F172A` ink** (all > 15:1 contrast) + a solid CPCB swatch/stripe/icon!

| CPCB Category | NAQI Range | Official CPCB Hex (Accent Only) | Distinct Geometric Icon | Tinted Pill Surface + Ink (`#0F172A`) | Verified Pill Contrast | Direct Hex Contrast (`#0F172A` / `#FFFFFF`) |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Good** | `0–50` | `#00B050` | Solid Circle (`●`) | `#E6F7EE` + `#0F172A` | **16.07:1** | `6.23:1` / `2.87:1` |
| **Satisfactory** | `51–100` | `#92D050` | Rounded Square (`■`) | `#F1FAE6` + `#0F172A` | **16.63:1** | `9.66:1` / `1.85:1` |
| **Moderate** | `101–200` | `#FFFF00` | Upright Triangle (`▲`) | `#FEFCE8` + `#0F172A` | **17.26:1** | `16.62:1` / `1.07:1` |
| **Poor** | `201–300` | `#FF9900` | Diamond (`◆`) | `#FFF4E5` + `#0F172A` | **16.43:1** | `8.34:1` / `2.14:1` |
| **Very Poor** | `301–400` | `#FF0000` | Octagon (`⬢`) | `#FEECEC` + `#0F172A` | **15.66:1** | `4.46:1` / `4.00:1` *(fails normal AA)* |
| **Severe** | `401–500` | `#C00000` | Double-Border Hexagon (`⬡`) | `#FBEAEA` + `#0F172A` *(or `#C00000` + `#FFFFFF`)* | **15.35:1** *(or **6.48:1**)* | `2.76:1` / `6.48:1` |

### 5.2 Neutral Base Palette (Light Mode Slate / Ink)
| Token | Hex | Usage | Verified Contrast vs `#FFFFFF` |
| :--- | :--- | :--- | :--- |
| `--bg-canvas` | `#F8FAFC` | App shell background (Slate-50) | — |
| `--bg-surface` | `#FFFFFF` | Cards, Air Card, dialogs | — |
| `--bg-subtle` | `#F1F5F9` | Secondary panels, hover rows, table headers | — |
| `--border-default` | `#E2E8F0` | 1px crisp card & divider borders | — |
| `--border-strong` | `#94A3B8` | Input borders, chart reference ticks | — |
| `--text-primary` | `#0F172A` | Headings, NAQI numerals, body copy (Slate-900) | **17.85:1** (`17.06:1` on `#F8FAFC`) |
| `--text-secondary` | `#475569` | Labels, timestamps, units, disclaimers (Slate-600) | **7.58:1** (`7.24:1` on `#F8FAFC`) |
| `--accent-primary` | `#0369A1` | Primary CTA, active nav indicator, focus ring | **5.93:1** (white on `#0369A1`) |

### 5.3 Atmospheric "Haze" Background Gradient
A calm, top-edge radial gradient (`linear-gradient` / `radial-gradient` behind `--bg-canvas`) subtly echoes the current AQI band without harming card contrast:
- **Opacity Scale:** `0.04` (`Good`) -> `0.06` (`Satisfactory`/`Moderate`) -> `0.09` (`Poor`) -> `0.12` (`Very Poor`) -> `0.14` (`Severe`), fading to `0` by `260px` vertical depth.
- **Safety Override:** Completely **disabled (`background-image: none`)** under `@media (prefers-reduced-motion: reduce)` and `@media (forced-colors: active)` / high-contrast mode.

### 5.4 Typography (Self-Hosted via `@fontsource`)
- **Headings & Display Numerals:** `@fontsource/space-grotesk` (`500`, `600`, `700`)
  - Hero NAQI value: `clamp(2.5rem, 5vw, 3.5rem)`, `font-weight: 700`, `line-height: 1`, `font-variant-numeric: tabular-nums`.
  - Section Headings: `1.25rem`–`1.5rem` (`20px`–`24px`), `font-weight: 600`.
- **Body, Telemetry & UI Controls:** `@fontsource/inter` (`400`, `500`, `600`)
  - Body default: `1rem` (`16px`, `line-height: 1.5`) or dense telemetry `0.875rem` (`14px`, `line-height: 1.43`), `tabular-nums` on all pollutant numbers, timestamps, and percentages.
  - Minimum label/caption size: `0.75rem` (`12px`)—avoid sub-12px text.

### 5.5 Spacing & Border Radius
- **4px / 8px Spacing Scale:** `4px` (`--space-1`), `8px` (`--space-2`), `12px` (`--space-3`), `16px` (`--space-4`), `24px` (`--space-6`), `32px` (`--space-8`), `48px` (`--space-12`).
- **Border Radius:**
  - `--radius-card: 12px` — Standard cards (`Plan`, `Pollutant Breakdown`, `Ask` response cards, `Impact` panels).
  - `--radius-hero: 16px` — Hero **Air Card** and modals/dialogs (`@shadcn/dialog`, `@shadcn/alert-dialog`).
  - `--radius-pill: 9999px` — Category pills, status badges, prompt chips.

---

## 6. Accessibility Checklist (WCAG 2.2 AA)

- **Document Language:** `<html lang="en-IN">` set at root.
- **Skip Navigation:** First focusable element is `<a href="#main-content">Skip to main content</a>` styled with `.sr-only focus:not-sr-only` and high-contrast ring.
- **Semantic Landmarks:**
  - `<header>` for top city/status bar
  - `<nav aria-label="Primary">` for sidebar / bottom navigation
  - `<main id="main-content" tabindex="-1">` for primary view
  - `<aside aria-label="Plan and Home Air Summary">` for secondary desktop column
- **Focus Visibility:** Consistent `2px solid #0369A1` focus ring with `2px` offset (`focus-visible:outline-2 focus-visible:outline-offset-2`), never suppressed with `outline: none`.
- **Touch Targets:** All buttons, bottom-nav items, prompt chips, checkboxes, switches, and close icons enforce **`min-width: 44px; min-height: 44px`** (using hit-area padding where visual icon is `16px`–`20px`).
- **Live Regions (`aria-live="polite"`):**
  - City / geolocation update confirmation
  - `Today` skeleton-to-data resolution announcement
  - `Plan` checklist toggle confirmation
  - `Ask` query submission, loading, and response/fallback arrival
- **Forms & Errors:** Every `@shadcn/input`, `@shadcn/select`, and `@shadcn/switch` uses an explicit `<label for="...">` (no placeholder-only inputs) and links validation errors via `aria-invalid="true"` + `aria-describedby`.
- **Charts & Visuals:** 24h forecast `<svg>` includes `role="img"`, `<title>`, `<desc>`, and an adjacent plain-text summary; pollutant limit markers include text labels, not lines alone.
- **Reduced Motion & High Contrast:**
  - `@media (prefers-reduced-motion: reduce)` disables Magic UI `number-ticker` animation, transitions, and atmospheric haze wash.
  - `@media (forced-colors: active)` uses system `Canvas`/`CanvasText`/`Highlight` borders on Air Card stripes and chart bars.

---

## 7. System States & Operational Resilience

| State | Trigger | UI Treatment |
| :--- | :--- | :--- |
| **Skeleton Loading** | Initial fetch or city switch | `@shadcn/skeleton` matching exact dimensions of Air Card, 4 pollutant bars, sparkline box, and 3 routine cards (zero layout shift). |
| **Empty — No Location** | Geolocation denied & no city chosen | Clean empty card on `Today` with city combobox + quick Indian metro buttons (`Delhi`, `Mumbai`, `Bengaluru`, `Kolkata`, `Chennai`). |
| **Empty — No Profile** | Guest mode / skipped onboarding | General-adult plan active; subtle dismissible info banner offering 30-second personalization in `Profile` or `Onboarding`. |
| **Error + Retry** | Network/API `5xx` or timeout | `@shadcn/alert` (`variant="destructive"`) explaining failure in plain language with a 44px **"Retry"** button; preserves last good cached reading below if available. |
| **Stale Data Banner** | API payload `stale: true` | Top amber-accented `@shadcn/alert` showing *"Showing cached reading from `<fetched_at>` IST — live station update delayed"* + **"Refresh"** button. |
| **Offline Banner** | `navigator.onLine === false` | Persistent top banner: *"You're offline. Showing last saved Air Card & Plan. Live `Ask` queries require connectivity."* Disables `Ask` submit cleanly. |
| **AI Fallback Notice** | `source: "rules_fallback"` | `Ask` card badge switches from `Gemini` to **`Rules Fallback`** with 1-line note: *"Answered using verified CPCB/WHO rules while Gemini is unavailable."* |
| **Demo Data Badge** | `demo: true` | Persistent **`Demo data`** `@shadcn/badge` in the header utility bar and Air Card metadata row so synthetic readings are never mistaken for live telemetry. |
| **Animation Policy** | Always | Minimal functional transitions only (`150ms`–`200ms` max); no decorative loops, parallax, or continuous pulses. |

---

## 8. Optional P2 UI Enhancements (Post-MVP Scope)

> Clearly separated from P0/P1 hackathon MVP; implement only after core English (`en-IN`) telemetry, `Plan`, `Ask`, and `Impact` flows are complete and verified.

1. **Hindi (`hi-IN`) Localization (`i18n`):**
   - Language switcher (`English` \| `हिन्दी`) in `Profile` and top utility bar, toggling `<html lang="hi-IN">` and loading `@fontsource/noto-sans-devanagari` for clean Devanagari rendering alongside `tabular-nums`.
   - Localized CPCB category names (`अच्छा`, `संतोषजनक`, `मध्यम`, `खराब`, `बहुत खराब`, `गंभीर`), routine items, and `Ask` prompt chips.
2. **PWA Offline Shell:**
   - Web app manifest + Workbox/Service Worker precaching the app shell, `@fontsource` fonts, `Home Air` reference cards, and latest `Today` + `Plan` JSON snapshot in IndexedDB/localStorage so commuters retain access in low-connectivity metro tunnels.
