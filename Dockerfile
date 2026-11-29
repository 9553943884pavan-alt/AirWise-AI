# Stage 1: Build Vite + React + TypeScript SPA
FROM node:24-alpine AS frontend-builder

WORKDIR /app/frontend
RUN corepack enable pnpm
COPY frontend/package.json frontend/pnpm-lock.yaml frontend/pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY frontend/ ./
RUN pnpm build

# Stage 2: Production Python 3.12 FastAPI + Static SPA Container
FROM python:3.12-slim AS runtime

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PORT=7860

WORKDIR /app

# Install uv for fast, deterministic lockfile-managed dependency install
COPY --from=ghcr.io/astral-sh/uv:latest /uv /usr/local/bin/uv

COPY backend/pyproject.toml backend/uv.lock ./backend/
WORKDIR /app/backend
RUN uv sync --frozen --no-dev --no-install-project

COPY backend/app ./app
COPY --from=frontend-builder /app/frontend/dist /app/frontend/dist

# Non-root user for container hardening (compatible with Hugging Face Spaces UID 1000)
RUN useradd -m -u 1000 airwise && chown -R airwise:airwise /app
USER airwise

EXPOSE 7860

CMD ["sh", "-c", ".venv/bin/uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-7860}"]
