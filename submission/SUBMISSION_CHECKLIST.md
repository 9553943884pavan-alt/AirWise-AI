# Hackathon Submission Checklist & Strategy — AirWise AI

**Submission Policy:** Only **3 attempts** are allowed. Submit Attempt #1 only after all release gates below are verified green.

## Release Gate Checklist

- [x] **Public GitHub Accessibility:** Verified unauthenticated at `https://github.com/9553943884pavan-alt/AirWise-AI` (`private: false`).
- [x] **Repository Size Budget (< 10 MB):** Non-ignored workspace `1.8 MB`; tracked source well below `10 MB` (live GitHub API KB count recorded in final delivery report after final push).
- [x] **Clean Repo & License:** MIT `LICENSE`, `.env.example` (placeholders only), lockfiles (`backend/uv.lock`, `frontend/pnpm-lock.yaml`), `supabase/migrations/0001_init.sql`, CI workflow (`.github/workflows/ci.yml`), automated tests, zero secrets (`gitleaks` `0` leaks).
- [x] **Working Public Deployment:** Verified live at `https://airwise-ai-5eco.onrender.com` (`19/19` live E2E checks passed, `/docs` live, Lighthouse `100/100/100/100`).
- [ ] **GitHub Actions CI All-Green Verification:** Verify latest commit CI run finishes all `4/4` jobs (`backend-quality-and-tests`, `frontend-quality-and-tests`, `security-and-repo-budget`, `docker-build-check`) as `success` immediately after pushing final docs.
- [ ] **Supabase Auth Production Redirect URLs (Optional for password resets/email links):** Confirm `https://airwise-ai-5eco.onrender.com` is set in Supabase Auth URL configuration.
- [ ] **Demo Video Recorded & Uploaded:** Record 2.5-minute walkthrough using [DEMO_VIDEO_SCRIPT.md](DEMO_VIDEO_SCRIPT.md), upload to unlisted YouTube or public Google Drive (`Anyone with the link can view`), and test playback in an incognito window.
- [ ] **Human Review & Portal Submission (Attempt #1):** Paste GitHub URL, Render live URL, and demo video link into the hackathon submission portal (never automated; preserves Attempts #2 and #3 for post-evaluator targeted fixes if needed).
