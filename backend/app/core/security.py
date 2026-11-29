"""Local JWT verification via Supabase JWKS (ES256/RS256 only)."""

from dataclasses import dataclass
from typing import Annotated, Any
from uuid import UUID

import httpx
import jwt
from fastapi import Depends, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jwt import PyJWKClient
from jwt.exceptions import InvalidTokenError, PyJWKClientError

from app.config import Settings, get_settings
from app.core.errors import AppError

ALLOWED_JWT_ALGORITHMS = ["ES256", "RS256"]

_bearer_scheme = HTTPBearer(auto_error=False)


@dataclass(frozen=True, slots=True)
class AuthenticatedUser:
    """Verified Supabase user identity extracted from JWT claims."""

    sub: UUID
    role: str = "authenticated"


class HttpxPyJWKClient(PyJWKClient):
    """PyJWKClient backed by httpx so HTTP transport is consistent and testable."""

    def fetch_data(self) -> Any:
        with httpx.Client(timeout=5.0, follow_redirects=False) as client:
            response = client.get(self.uri, headers=self.headers)
            response.raise_for_status()
            return response.json()


class JWKSAuthVerifier:
    """Verify Supabase JWT access tokens against JWKS endpoint using ES256/RS256."""

    def __init__(self, supabase_url: str) -> None:
        base_url = supabase_url.rstrip("/")
        self.issuer = f"{base_url}/auth/v1"
        self.jwks_url = f"{self.issuer}/.well-known/jwks.json"
        self.jwk_client = HttpxPyJWKClient(self.jwks_url, cache_keys=True)

    def verify_token(self, token: str) -> AuthenticatedUser:
        """Verify JWT signature, algorithm, exp, aud, and iss claims."""
        try:
            header = jwt.get_unverified_header(token)
        except InvalidTokenError as exc:
            raise AppError(
                status_code=401,
                title="Unauthorized",
                detail="Malformed authentication token header.",
                error_type="https://airwise.local/errors/unauthorized",
            ) from exc

        alg = header.get("alg")
        if alg not in ALLOWED_JWT_ALGORITHMS:
            raise AppError(
                status_code=401,
                title="Unauthorized",
                detail="Unsupported authentication token algorithm.",
                error_type="https://airwise.local/errors/unauthorized",
            )

        try:
            signing_key = self.jwk_client.get_signing_key_from_jwt(token)
            payload: dict[str, Any] = jwt.decode(
                token,
                signing_key.key,
                algorithms=ALLOWED_JWT_ALGORITHMS,
                audience="authenticated",
                issuer=self.issuer,
                leeway=30,
                options={"require": ["exp", "sub", "aud", "iss"]},
            )
            sub_raw = payload.get("sub")
            if not isinstance(sub_raw, str):
                raise ValueError("Missing sub claim")
            user_id = UUID(sub_raw)
            role = str(payload.get("role", "authenticated"))
            return AuthenticatedUser(sub=user_id, role=role)
        except (InvalidTokenError, PyJWKClientError, httpx.HTTPError, ValueError) as exc:
            raise AppError(
                status_code=401,
                title="Unauthorized",
                detail="Invalid or expired authentication token.",
                error_type="https://airwise.local/errors/unauthorized",
            ) from exc


_verifier_cache: dict[str, JWKSAuthVerifier] = {}


def get_jwks_verifier(
    settings: Annotated[Settings, Depends(get_settings)],
) -> JWKSAuthVerifier:
    """Return cached JWKSAuthVerifier for the configured Supabase project."""
    verifier = _verifier_cache.get(settings.SUPABASE_URL)
    if verifier is None:
        verifier = JWKSAuthVerifier(settings.SUPABASE_URL)
        _verifier_cache[settings.SUPABASE_URL] = verifier
    return verifier


def clear_verifier_cache() -> None:
    """Clear cached JWKS verifiers (intended for tests)."""
    _verifier_cache.clear()


def _extract_bearer_token(
    request: Request,
    credentials: HTTPAuthorizationCredentials | None,
) -> str | None:
    auth_header = request.headers.get("Authorization")
    if auth_header is None:
        return None
    if credentials is None or credentials.scheme.lower() != "bearer" or not credentials.credentials:
        raise AppError(
            status_code=401,
            title="Unauthorized",
            detail="Authorization header must use Bearer token format.",
            error_type="https://airwise.local/errors/unauthorized",
        )
    return credentials.credentials


def get_current_user(
    request: Request,
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer_scheme)],
    verifier: Annotated[JWKSAuthVerifier, Depends(get_jwks_verifier)],
) -> AuthenticatedUser:
    """Require and return an authenticated Supabase user."""
    token = _extract_bearer_token(request, credentials)
    if token is None:
        raise AppError(
            status_code=401,
            title="Unauthorized",
            detail="Authentication token is required.",
            error_type="https://airwise.local/errors/unauthorized",
        )
    user = verifier.verify_token(token)
    request.state.user_id = str(user.sub)
    return user


def get_optional_user(
    request: Request,
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer_scheme)],
    verifier: Annotated[JWKSAuthVerifier, Depends(get_jwks_verifier)],
) -> AuthenticatedUser | None:
    """Return authenticated user if Bearer token is provided, else None. Raises 401 if invalid."""
    token = _extract_bearer_token(request, credentials)
    if token is None:
        return None
    user = verifier.verify_token(token)
    request.state.user_id = str(user.sub)
    return user


CurrentUserDep = Annotated[AuthenticatedUser, Depends(get_current_user)]
OptionalUserDep = Annotated[AuthenticatedUser | None, Depends(get_optional_user)]
