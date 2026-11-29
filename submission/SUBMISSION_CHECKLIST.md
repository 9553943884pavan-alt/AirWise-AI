# Hackathon Submission Checklist & Strategy — AirWise AI

**Submission Policy:** Only **3 attempts** are allowed. Submit Attempt #1 only after all release gates below are verified green.

## Release Gate Checklist

- [x] **Public GitHub Accessibility:** Verified unauthenticated at `https://github.com/9553943884pavan-alt/AirWise-AI` (`private: false`).
- [x] **Repository Size Budget (< 10 MB):** Non-ignored workspace `1.8 MB`; tracked files `1.076 MiB` (`1,128,035` bytes); compressed Git pack `371.33 KiB`.
- [x] **Clean Repo & License:** MIT `LICENSE`, `.env.example` (placeholders only), lockfiles (`backend/uv.lock`, `frontend/pnpm-lock.yaml`), `supabase/migrations/0001_init.sql`, CI workflow (`.github/workflows/ci.yml`), automated tests, zero secrets (`gitleaks` `0` leaks).
- [x] **Working Public Deployment:** Verified live at `https://airwise-ai-5eco.onrender.com` (`19/19` live E2E checks passed, `/docs` live, Lighthouse `100/100/100/100`).
- [x] **GitHub Actions CI All-Green Verification:** Verified all `4/4` jobs (`backend-quality-and-tests`, `frontend-quality-and-tests`, `security-and-repo-budget`, `docker-build-check`) passed on `main`.
- [ ] **Supabase Auth Production Redirect URLs (Optional for password resets/email links):** Confirm `https://airwise-ai-5eco.onrender.com` and `https://airwise-ai-5eco.onrender.com/**` are set in Supabase Auth URL configuration.
- [ ] **Demo Video Recorded & Uploaded:** Record a 2–3 minute walkthrough, upload to Unlisted YouTube or Public Google Drive (`Anyone with the link can view`), and verify playback in an incognito browser tab.
- [ ] **PromptWars LinkedIn Build-in-Public Post:** Publish the PromptWars post tagging `@Hack2skill` and `@Google for Developers` (plus optional college/GDG chapter tag), crediting Google Antigravity, sharing live app + GitHub + demo links, and including `#PromptWars #PromptWarsVirtual #GoogleAntigravity #GoogleForDevelopers #Hack2skill #BuildWithAI #VibeCoding`.
- [ ] **Human Review & Portal Submission (Attempt #1):** Paste GitHub URL, Render live URL, and demo video link into the Hack2skill PromptWars Challenge 06 portal (never automated; preserves Attempts #2 and #3 for post-evaluator targeted fixes if needed).
