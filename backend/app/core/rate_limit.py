"""Rate limiting (slowapi) and assistant daily quota helpers."""

from fastapi import Request
from slowapi import Limiter
from slowapi.util import get_remote_address

from app.config import get_settings


def rate_limit_key(request: Request) -> str:
    """Rate limit key preferring authenticated user_id over client IP."""
    user_id = getattr(request.state, "user_id", None)
    if isinstance(user_id, str) and user_id:
        return f"user:{user_id}"
    return get_remote_address(request)


def _initial_rate_limit_enabled() -> bool:
    settings = get_settings()
    if settings.TESTING:
        return False
    return settings.RATE_LIMIT_ENABLED


limiter = Limiter(
    key_func=rate_limit_key,
    enabled=_initial_rate_limit_enabled(),
    headers_enabled=False,
)
