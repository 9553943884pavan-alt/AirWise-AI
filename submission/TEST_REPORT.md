# Test Report — AirWise AI

**Verified Date:** 2026-11-29  
**Test Scope:** Local WSL automated suites, Schemathesis OpenAPI fuzzing, Docker container parity, and live production E2E verification against `https://airwise-ai-5eco.onrender.com`.

## 1. Automated Backend Suites (Mocked/Local, WSL Python 3.12.10)

| Tool / Suite | Result | Verified Scope |
| :--- | :--- | :--- |
| `uv run ruff check .` & `ruff format --check .` | **PASS (`0` issues)** | `42` files formatted cleanly |
| `uv run mypy app --strict` | **PASS (`0` issues)** | `32` source files |
| `uvx pyright --pythonpath .venv/bin/python app` | **PASS (`0` errors)** | Fixed all 5 baseline strict typing findings |
| `uvx deptry .` | **PASS (`0` issues)** | Clean dependency hygiene across `32` files |
| `uv run bandit -r app` | **PASS (`0` issues)** | `3,436` lines scanned, `0` `#nosec` |
| `uvx --from semgrep semgrep scan --config p/python --config p/fastapi` | **PASS (`0` findings)** | `151` rules across `32` files |
| `uv run pip-audit` | **PASS (`0` vulns)** | Runtime and dev Python dependencies clean |
| `uv run pytest --cov=app --cov-fail-under=90` | **PASS (`78/78`, 91.97% cov)** | `1,707` stmts; `repositories.py` `100%`, `errors.py` `97%`, `session.py` `97%`, `naqi.py` `98%`, `impact.py` `100%` |
| `uvx schemathesis run .../openapi.json --checks all` | **PASS (`315/315`, 0 failures)** | Coverage `4/4` + Fuzzing `4/4` on `/health`, `/config`, `/me/profile` GET/PUT with ES256 Bearer auth |

## 2. Automated Frontend Suites (WSL Node, `pnpm`)

- `pnpm lint` (`eslint .` + `jsx-a11y`): **PASS (`0` errors)**
- `pnpm typecheck` (`tsc --noEmit`): **PASS (`0` errors)**
- `pnpm test` (`vitest run`): **4 test files, 7/7 tests passed** with `MSW` API mocks and `vitest-axe` (**0 accessibility violations**)
- `pnpm build` (`vite build`): **PASS** (`index` `337.84 kB` / `101.83 kB` gzip; split chunks `supabase`, `radix`, `query`, `react-vendor`, lazy routes; `0` >500 kB chunk warnings)

## 3. Live Production E2E Suite (`https://airwise-ai-5eco.onrender.com`, 19/19 Passed)

1. `GET /` & `GET /plan`: `200 OK` + HTML + `Strict-Transport-Security: max-age=31536000; includeSubDomains`, `CSP`, `nosniff`.
2. `GET /api/v1/health` (`200 OK`), `GET /api/v1/config` (`200`, `environment: "production"`), `GET /docs` (`200 OK`).
3. `GET /api/v1/geocode?q=Delhi`: `200` (`8` matches).
4. `GET /api/v1/air-quality?lat=28.61&lon=77.21`: live CAMS NAQI `324 (Very Poor)`, `is_modelled: true`, cold `1016.3 ms`, cached `235.2 ms`.
5. `GET /api/v1/recommendations`: `200` (`17` recommendations).
6. Unauthenticated `GET /api/v1/me/profile`: `401 Unauthorized` (`application/problem+json`).
7. Live Supabase Auth User A & B signup + `ES256` JWT validation: `PASS`.
8. Profile `GET`/`PUT`, Checklist `POST`/`PATCH`, Saved `POST`/`GET`: persisted cleanly in Supabase PostgreSQL.
9. **Cross-user authorization isolation:** User B `PATCH` & `DELETE` against User A's checklist item returned `404` for both.
10. `POST /api/v1/impact/estimate`: `200` with separated personal dose & CO2 emissions.
11. `POST /api/v1/assistant/chat`: live Gemini Free Tier returned `200`, `source="gemini"`, `2` grounded actions.
12. `DELETE /api/v1/me`: `204 No Content` cleaned up both test accounts & cascaded Postgres rows.
