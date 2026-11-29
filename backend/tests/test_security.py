"""Tests for local JWKS JWT verification, algorithm enforcement, headers, and 64KB body cap."""

from datetime import UTC, datetime, timedelta
from uuid import uuid4

import httpx
import jwt
import pytest
import respx
from cryptography.hazmat.primitives.asymmetric import ec, rsa
from fastapi import FastAPI
from httpx import ASGITransport, AsyncClient
from jwt.utils import to_base64url_uint

from app.config import Settings
from app.core.security import JWKSAuthVerifier
from app.main import create_app
from tests.conftest import TEST_KID, TEST_SUPABASE_URL, make_test_jwt


@pytest.mark.asyncio
async def test_jwks_http_fetch_and_rs256_es256_verification(
    es256_keys: tuple[ec.EllipticCurvePrivateKey, dict[str, object]],
) -> None:
    private_ec, ec_jwks = es256_keys
    rsa_priv = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    rsa_pub = rsa_priv.public_key().public_numbers()
    rsa_jwk = {
        "kty": "RSA",
        "use": "sig",
        "alg": "RS256",
        "kid": "test-rs256-kid",
        "n": to_base64url_uint(rsa_pub.n).decode("ascii"),
        "e": to_base64url_uint(rsa_pub.e).decode("ascii"),
    }
    combined_jwks = {"keys": [*ec_jwks["keys"], rsa_jwk]}  # type: ignore[misc]

    uid = uuid4()
    es_token = make_test_jwt(private_ec, sub=uid)
    now = datetime.now(UTC)
    rs_token = jwt.encode(
        {
            "sub": str(uid),
            "aud": "authenticated",
            "iss": f"{TEST_SUPABASE_URL}/auth/v1",
            "exp": int((now + timedelta(hours=1)).timestamp()),
        },
        rsa_priv,
        algorithm="RS256",
        headers={"kid": "test-rs256-kid"},
    )

    with respx.mock() as mock_router:
        mock_router.get(f"{TEST_SUPABASE_URL}/auth/v1/.well-known/jwks.json").mock(
            return_value=httpx.Response(200, json=combined_jwks)
        )
        verifier = JWKSAuthVerifier(TEST_SUPABASE_URL)
        assert verifier.verify_token(es_token).sub == uid
        assert verifier.verify_token(rs_token).sub == uid


@pytest.mark.asyncio
async def test_jwt_rejection_cases(
    async_client: AsyncClient,
    es256_keys: tuple[ec.EllipticCurvePrivateKey, dict[str, object]],
) -> None:
    private_key, _ = es256_keys
    uid = uuid4()

    # 1. Missing token
    r_missing = await async_client.get("/api/v1/me/profile")
    assert r_missing.status_code == 401
    assert r_missing.headers["content-type"].startswith("application/problem+json")

    # 2. Expired token
    expired = make_test_jwt(private_key, sub=uid, exp_delta_seconds=-60)
    r_exp = await async_client.get(
        "/api/v1/me/profile", headers={"Authorization": f"Bearer {expired}"}
    )
    assert r_exp.status_code == 401

    # 3. Wrong audience
    wrong_aud = make_test_jwt(private_key, sub=uid, aud="anon")
    r_aud = await async_client.get(
        "/api/v1/me/profile", headers={"Authorization": f"Bearer {wrong_aud}"}
    )
    assert r_aud.status_code == 401

    # 4. Wrong issuer
    wrong_iss = make_test_jwt(private_key, sub=uid, iss="https://evil.example.com/auth/v1")
    r_iss = await async_client.get(
        "/api/v1/me/profile", headers={"Authorization": f"Bearer {wrong_iss}"}
    )
    assert r_iss.status_code == 401

    # 5. HS256 algorithm downgrade
    hs_token = jwt.encode(
        {
            "sub": str(uid),
            "aud": "authenticated",
            "iss": f"{TEST_SUPABASE_URL}/auth/v1",
            "exp": int((datetime.now(UTC) + timedelta(hours=1)).timestamp()),
        },
        "weak-hmac-secret-at-least-32-bytes",
        algorithm="HS256",
        headers={"kid": TEST_KID},
    )
    r_hs = await async_client.get(
        "/api/v1/me/profile", headers={"Authorization": f"Bearer {hs_token}"}
    )
    assert r_hs.status_code == 401

    # 6. alg=none token
    none_token = jwt.encode(
        {
            "sub": str(uid),
            "aud": "authenticated",
            "iss": f"{TEST_SUPABASE_URL}/auth/v1",
            "exp": int((datetime.now(UTC) + timedelta(hours=1)).timestamp()),
        },
        None,
        algorithm="none",
    )
    r_none = await async_client.get(
        "/api/v1/me/profile", headers={"Authorization": f"Bearer {none_token}"}
    )
    assert r_none.status_code == 401

    # 7. Tampered signature
    valid = make_test_jwt(private_key, sub=uid)
    parts = valid.split(".")
    tampered = f"{parts[0]}.{parts[1]}.tamperedsig"
    r_tampered = await async_client.get(
        "/api/v1/me/profile", headers={"Authorization": f"Bearer {tampered}"}
    )
    assert r_tampered.status_code == 401

    # 8. Malformed header / non-Bearer scheme
    r_malformed = await async_client.get(
        "/api/v1/me/profile", headers={"Authorization": "Bearer not-a-jwt"}
    )
    assert r_malformed.status_code == 401
    r_basic = await async_client.get(
        "/api/v1/me/profile", headers={"Authorization": "Basic abc123"}
    )
    assert r_basic.status_code == 401


@pytest.mark.asyncio
async def test_security_headers_and_body_size_cap(app_with_db: FastAPI) -> None:
    prod_settings = Settings(
        ENVIRONMENT="production",
        SUPABASE_URL=TEST_SUPABASE_URL,
        TESTING=True,
    )
    prod_app = create_app(prod_settings)
    transport = ASGITransport(app=prod_app)
    async with AsyncClient(transport=transport, base_url="http://testserver") as client:
        resp = await client.get("/api/v1/health")
        assert resp.status_code == 200
        assert resp.headers["x-content-type-options"] == "nosniff"
        assert resp.headers["referrer-policy"] == "strict-origin-when-cross-origin"
        assert "geolocation=(self)" in resp.headers["permissions-policy"]
        assert "frame-ancestors 'none'" in resp.headers["content-security-policy"]
        assert TEST_SUPABASE_URL in resp.headers["content-security-policy"]
        assert "max-age=31536000" in resp.headers["strict-transport-security"]
        assert resp.headers["x-request-id"]

        # Request > 64 KB rejected with RFC 9457 413
        oversized = "x" * 70000
        r_big = await client.post(
            "/api/v1/assistant/chat",
            content=oversized,
            headers={"Content-Type": "application/json"},
        )
        assert r_big.status_code == 413
        assert r_big.headers["content-type"].startswith("application/problem+json")
        assert r_big.json()["status"] == 413
