"""Async SQLAlchemy engine and session dependency."""

from collections.abc import AsyncGenerator
from typing import Annotated

from fastapi import Depends
from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)

from app.config import Settings, get_settings

_engine_cache: dict[str, AsyncEngine] = {}
_sessionmaker_cache: dict[str, async_sessionmaker[AsyncSession]] = {}


def get_engine(settings: Settings) -> AsyncEngine:
    """Create or retrieve cached async SQLAlchemy engine for configured DATABASE_URL."""
    url = settings.DATABASE_URL
    if url not in _engine_cache:
        connect_args: dict[str, object] = {}
        if settings.is_postgres:
            # Supabase Transaction Pooler (PgBouncer) requires statement_cache_size=0
            connect_args = {"statement_cache_size": 0}
        _engine_cache[url] = create_async_engine(
            url,
            pool_pre_ping=True,
            connect_args=connect_args,
        )
    return _engine_cache[url]


def get_session_factory(settings: Settings) -> async_sessionmaker[AsyncSession]:
    """Return cached async_sessionmaker bound to the configured engine."""
    url = settings.DATABASE_URL
    if url not in _sessionmaker_cache:
        engine = get_engine(settings)
        _sessionmaker_cache[url] = async_sessionmaker(
            bind=engine,
            class_=AsyncSession,
            expire_on_commit=False,
        )
    return _sessionmaker_cache[url]


async def get_db_session(
    settings: Annotated[Settings, Depends(get_settings)],
) -> AsyncGenerator[AsyncSession, None]:
    """Yield an async database session for request handling."""
    session_factory = get_session_factory(settings)
    async with session_factory() as session:
        yield session


async def dispose_engines() -> None:
    """Dispose all cached engines on application shutdown."""
    for engine in _engine_cache.values():
        await engine.dispose()
    _engine_cache.clear()
    _sessionmaker_cache.clear()


DbSessionDep = Annotated[AsyncSession, Depends(get_db_session)]
