"""FastAPI application entrypoint, middleware, API v1 mounting, and SPA static serving."""

from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager
from pathlib import Path

import httpx
from fastapi import APIRouter, FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1 import account, air_quality, guidance, system
from app.config import Settings, get_settings
from app.core.errors import register_exception_handlers
from app.core.headers import SecurityAndObservabilityMiddleware
from app.core.rate_limit import limiter
from app.db.models import Base
from app.db.session import dispose_engines, get_engine


def create_app(settings_override: Settings | None = None) -> FastAPI:
    """Construct and configure the FastAPI application."""
    settings = settings_override or get_settings()

    @asynccontextmanager
    async def lifespan(app_instance: FastAPI) -> AsyncGenerator[None, None]:
        shared_client = httpx.AsyncClient(
            timeout=httpx.Timeout(10.0, connect=5.0),
            follow_redirects=False,
        )
        app_instance.state.http_client = shared_client
        if not settings.is_postgres:
            engine = get_engine(settings)
            async with engine.begin() as conn:
                await conn.run_sync(Base.metadata.create_all)
        try:
            yield
        finally:
            await shared_client.aclose()
            await dispose_engines()

    application = FastAPI(
        title="AirWise AI API",
        version=settings.APP_VERSION,
        description=(
            "REST API for AirWise AI — Urban Air Quality Assistant (Challenge 06). "
            "Provides CPCB NAQI computation over Open-Meteo/CAMS modelled data, "
            "deterministic household routines, grounded GenAI guidance, explainable "
            "exposure vs emissions impact estimates, and user checklist/saved management."
        ),
        lifespan=lifespan,
    )

    application.state.limiter = limiter
    register_exception_handlers(application)

    application.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins_list,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type", "X-Request-ID"],
    )
    application.add_middleware(SecurityAndObservabilityMiddleware, settings=settings)

    api_v1 = APIRouter(prefix="/api/v1")
    api_v1.include_router(system.router)
    api_v1.include_router(air_quality.router)
    api_v1.include_router(guidance.router)
    api_v1.include_router(account.router)
    application.include_router(api_v1)

    frontend_dist = Path(__file__).resolve().parents[2] / "frontend" / "dist"
    if frontend_dist.is_dir():
        if hasattr(application, "frontend"):
            application.frontend("/", directory=str(frontend_dist), fallback="index.html")
        else:
            from fastapi.staticfiles import StaticFiles

            application.mount("/", StaticFiles(directory=str(frontend_dist), html=True), name="spa")

    return application


app = create_app()
