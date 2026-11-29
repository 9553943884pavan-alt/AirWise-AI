# Accessibility Report — AirWise AI

**Standard Targeted:** WCAG 2.2 AA  
**Verified URL:** https://airwise-ai-5eco.onrender.com

## 1. Automated & Live Audit Results

| Check | Result | Evidence |
| :--- | :--- | :--- |
| **ESLint (`eslint-plugin-jsx-a11y`)** | **0 errors** | Checked all `frontend/src/` TSX components and routes |
| **Vitest + `vitest-axe`** | **0 violations** | Verified `AirCard`, `Ask`, `Impact`, and `Layout` navigation suites |
| **Chrome DevTools Lighthouse (Desktop)** | **Accessibility 100** | `Passed: 47, Failed: 0` (also `Best Practices 100`, `SEO 100`, `Agentic Browsing 100`) |
| **Chrome DevTools Lighthouse (Mobile)** | **Accessibility 100** | `Passed: 47, Failed: 0` (verified after fixing `Layout.tsx` button `aria-label` WCAG 2.5.3 label-in-name rule) |
| **Playwright Mobile (`390x844`) & Desktop (`1280x800`)** | **0 console errors/warnings** | Zero horizontal overflow (`scrollWidth <= innerWidth`) across `/`, `/plan`, `/ask`, `/impact`, `/profile` |

## 2. Accessibility Controls Implemented

- **No Color-Only Encoding:** CPCB NAQI categories (`Good` through `Severe`) always combine color badge styling, text category labels, and distinct category icons (`CategoryIcon.tsx`).
- **Semantic Landmarks & Keyboard Flow:** Skip-to-main-content link, desktop `<aside>` + `<nav aria-label="Primary">`, `<header>`, `<main id="main-content">`, mobile bottom navigation bar, visible focus rings (`focus-visible:outline-2`), and `>= 44px` minimum touch targets.
- **Dynamic Updates & Motion:** Polite `aria-live="polite"` route/city announcements (`Layout.tsx`), `<title>` document title updates on route change, tabular numerals for pollutant readings, accessible SVG sparkline labels (`role="img"` + `aria-label`), `prefers-reduced-motion` support, and `<html lang="en-IN">`.
