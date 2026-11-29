"""Shared pytest fixtures, ephemeral ES256 JWKS, SQLite DB, and Open-Meteo mocks."""

import contextlib
import json
from collections.abc import AsyncGenerator
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any
from uuid import UUID, uuid4

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi import FastAPI
from httpx import ASGITransport, AsyncClient
from jwt.utils import to_base64url_uint
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.api.v1 import clear_gemini_adapter_cache
from app.config import Settings, get_settings
from app.core.rate_limit import limiter
from app.core.security import clear_verifier_cache
from app.db.models import Base
from app.db.session import get_db_session
from app.main import create_app
from app.services.air_quality import clear_air_quality_caches
from app.services.assistant import clear_assistant_cache

TEST_SUPABASE_URL = "https://test-project.supabase.co"
TEST_KID = "test-es256-kid"


def generate_es256_keypair() -> tuple[ec.EllipticCurvePrivateKey, dict[str, Any]]:
    """Generate an ephemeral ES256 EC private key and matching JWKS payload."""
    private_key = ec.generate_private_key(ec.SECP256R1())
    pub_numbers = private_key.public_key().public_numbers()
    jwk_dict = {
        "kty": "EC",
        "crv": "P-256",
        "use": "sig",
        "alg": "ES256",
        "kid": TEST_KID,
        "x": to_base64url_uint(pub_numbers.x).decode("ascii"),
        "y": to_base64url_uint(pub_numbers.y).decode("ascii"),
    }
    return private_key, {"keys": [jwk_dict]}


def make_test_jwt(
    private_key: ec.EllipticCurvePrivateKey,
    *,
    sub: UUID | str,
    aud: str = "authenticated",
    iss: str = f"{TEST_SUPABASE_URL}/auth/v1",
    exp_delta_seconds: int = 3600,
    kid: str = TEST_KID,
) -> str:
    """Sign a test Supabase-compatible ES256 JWT."""
    now = datetime.now(UTC)
    payload = {
        "sub": str(sub),
        "aud": aud,
        "iss": iss,
        "role": "authenticated",
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(seconds=exp_delta_seconds)).timestamp()),
    }
    return jwt.encode(payload, private_key, algorithm="ES256", headers={"kid": kid})


def build_open_meteo_aq_payload(
    *,
    pm25_val: float = 110.0,
    pm10_val: float = 190.0,
    no2_val: float = 55.0,
    o3_val: float = 65.0,
    co_ug_val: float = 1400.0,
    so2_val: float = 22.0,
) -> dict[str, Any]:
    """Generate 48h synthetic Open-Meteo hourly AQ payload aligned around current IST hour."""
    ist_now = datetime.now(UTC) + timedelta(hours=5, minutes=30)
    base_hour = ist_now.replace(minute=0, second=0, microsecond=0) - timedelta(hours=24)
    times = [(base_hour + timedelta(hours=i)).strftime("%Y-%m-%dT%H:%M") for i in range(48)]
    return {
        "latitude": 28.61,
        "longitude": 77.21,
        "utc_offset_seconds": 19800,
        "hourly": {
            "time": times,
            "pm2_5": [
                pm25_val if i <= 24 else max(10.0, pm25_val - (i - 24) * 2.0) for i in range(48)
            ],
            "pm10": [pm10_val for _ in range(48)],
            "nitrogen_dioxide": [no2_val for _ in range(48)],
            "sulphur_dioxide": [so2_val for _ in range(48)],
            "ozone": [o3_val for _ in range(48)],
            "carbon_monoxide": [co_ug_val for _ in range(48)],
            "us_aqi": [185 for _ in range(48)],
        },
    }


def build_open_meteo_weather_payload(
    *,
    temp: float = 18.5,
    humidity: float = 78.0,
    wind: float = 4.2,
) -> dict[str, Any]:
    """Generate synthetic Open-Meteo weather payload."""
    return {
        "latitude": 28.61,
        "longitude": 77.21,
        "utc_offset_seconds": 19800,
        "current": {
            "temperature_2m": temp,
            "relative_humidity_2m": humidity,
            "wind_speed_10m": wind,
        },
    }


@pytest.fixture(autouse=True)
def reset_caches_and_limiter() -> None:
    """Isolate in-process caches and rate limiter state across every test."""
    clear_air_quality_caches()
    clear_assistant_cache()
    clear_gemini_adapter_cache()
    clear_verifier_cache()
    limiter.enabled = False
    with contextlib.suppress(Exception):
        limiter._storage.reset()


@pytest.fixture(scope="session")
def es256_keys() -> tuple[ec.EllipticCurvePrivateKey, dict[str, Any]]:
    """Session-scoped ephemeral ES256 keypair and JWKS document."""
    return generate_es256_keypair()


@pytest.fixture
def test_settings(tmp_path: Path) -> Settings:
    """Isolated Settings pointing at a temp SQLite database."""
    db_file = tmp_path / "test_airwise.db"
    return Settings(
        ENVIRONMENT="development",
        APP_VERSION="1.0.0",
        CORS_ORIGINS="http://localhost:5173",
        GEMINI_API_KEY="test-gemini-key",
        SUPABASE_URL=TEST_SUPABASE_URL,
        SUPABASE_PUBLISHABLE_KEY="sb_publishable_test",
        SUPABASE_SERVICE_ROLE_KEY="test-service-role-key",
        DATABASE_URL=f"sqlite+aiosqlite:///{db_file}",
        RATE_LIMIT_ENABLED=False,
        TESTING=True,
    )


@pytest.fixture
async def db_session(test_settings: Settings) -> AsyncGenerator[AsyncSession, None]:
    """Create schema on temp SQLite DB and yield an async session."""
    engine = create_async_engine(test_settings.DATABASE_URL)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    session_factory = async_sessionmaker(bind=engine, class_=AsyncSession, expire_on_commit=False)
    async with session_factory() as session:
        yield session
    await engine.dispose()


@pytest.fixture
async def app_with_db(
    test_settings: Settings,
    db_session: AsyncSession,
    es256_keys: tuple[ec.EllipticCurvePrivateKey, dict[str, Any]],
) -> AsyncGenerator[FastAPI, None]:
    """FastAPI app wired to temp SQLite DB and local ES256 JWKS verifier."""
    app = create_app(test_settings)
    app.dependency_overrides[get_settings] = lambda: test_settings

    async def _override_db() -> AsyncGenerator[AsyncSession, None]:
        yield db_session

    app.dependency_overrides[get_db_session] = _override_db

    # Prime the verifier with our ephemeral JWKS without needing live network
    from app.core.security import JWKSAuthVerifier, get_jwks_verifier

    _, jwks_doc = es256_keys
    verifier = JWKSAuthVerifier(TEST_SUPABASE_URL)
    verifier.jwk_client.fetch_data = lambda: jwks_doc  # type: ignore[method-assign]
    app.dependency_overrides[get_jwks_verifier] = lambda: verifier

    yield app
    app.dependency_overrides.clear()


@pytest.fixture
async def async_client(app_with_db: FastAPI) -> AsyncGenerator[AsyncClient, None]:
    """Async HTTP test client against the FastAPI ASGI app."""
    transport = ASGITransport(app=app_with_db)
    async with AsyncClient(transport=transport, base_url="http://testserver") as client:
        yield client


@pytest.fixture
def user_a_id() -> UUID:
    return uuid4()


@pytest.fixture
def user_b_id() -> UUID:
    return uuid4()


@pytest.fixture
def auth_headers_a(
    es256_keys: tuple[ec.EllipticCurvePrivateKey, dict[str, Any]],
    user_a_id: UUID,
) -> dict[str, str]:
    private_key, _ = es256_keys
    token = make_test_jwt(private_key, sub=user_a_id)
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture
def auth_headers_b(
    es256_keys: tuple[ec.EllipticCurvePrivateKey, dict[str, Any]],
    user_b_id: UUID,
) -> dict[str, str]:
    private_key, _ = es256_keys
    token = make_test_jwt(private_key, sub=user_b_id)
    return {"Authorization": f"Bearer {token}"}


def serialize_json(obj: Any) -> str:
    return json.dumps(obj)
