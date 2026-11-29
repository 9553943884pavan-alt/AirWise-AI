"""ASGI middleware for security headers, request ID, structured logging, and 64 KB body cap."""

import json
import re
import time
import uuid
from collections.abc import Awaitable, Callable
from typing import Any

from starlette.types import ASGIApp, Message, Receive, Scope, Send

from app.config import Settings
from app.core.errors import PROBLEM_MEDIA_TYPE
from app.core.logging import get_logger, log_http_request

MAX_BODY_BYTES = 65536
_REQUEST_ID_RE = re.compile(r"^[A-Za-z0-9_-]{8,64}$")


class SecurityAndObservabilityMiddleware:
    """Enforce 64 KB body cap, attach security headers + X-Request-ID, and log requests."""

    def __init__(self, app: ASGIApp, settings: Settings) -> None:
        self.app = app
        self.settings = settings
        self.logger = get_logger("airwise.http")

    def _build_csp(self) -> str:
        supabase_url = self.settings.SUPABASE_URL.rstrip("/")
        connect_hosts = [
            "'self'",
            "https://air-quality-api.open-meteo.com",
            "https://api.open-meteo.com",
            "https://geocoding-api.open-meteo.com",
        ]
        if supabase_url:
            connect_hosts.insert(1, supabase_url)
        connect_src = " ".join(connect_hosts)
        return (
            "default-src 'self'; "
            "script-src 'self'; "
            "style-src 'self' 'unsafe-inline'; "
            "img-src 'self' data:; "
            "font-src 'self'; "
            f"connect-src {connect_src}; "
            "frame-ancestors 'none'; "
            "base-uri 'self'; "
            "form-action 'self'"
        )

    def _security_headers(self, request_id: str) -> list[tuple[bytes, bytes]]:
        headers: list[tuple[bytes, bytes]] = [
            (b"x-request-id", request_id.encode("ascii")),
            (b"x-content-type-options", b"nosniff"),
            (b"referrer-policy", b"strict-origin-when-cross-origin"),
            (
                b"permissions-policy",
                b"geolocation=(self), camera=(), microphone=(), payment=()",
            ),
            (b"content-security-policy", self._build_csp().encode("ascii")),
        ]
        if self.settings.ENVIRONMENT == "production":
            headers.append((b"strict-transport-security", b"max-age=31536000; includeSubDomains"))
        return headers

    async def _send_413(
        self,
        send: Send,
        path: str,
        request_id: str,
    ) -> None:
        payload = json.dumps(
            {
                "type": "https://airwise.local/errors/payload-too-large",
                "title": "Payload Too Large",
                "status": 413,
                "detail": f"Request body exceeds maximum allowed size of {MAX_BODY_BYTES} bytes.",
                "instance": path,
            }
        ).encode("utf-8")
        headers: list[tuple[bytes, bytes]] = [
            (b"content-type", PROBLEM_MEDIA_TYPE.encode("ascii")),
            (b"content-length", str(len(payload)).encode("ascii")),
            *self._security_headers(request_id),
        ]
        await send({"type": "http.response.start", "status": 413, "headers": headers})
        await send({"type": "http.response.body", "body": payload})

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        start = time.perf_counter()
        raw_headers = dict(scope.get("headers", []))
        incoming_id = raw_headers.get(b"x-request-id", b"").decode("ascii", errors="ignore")
        request_id = incoming_id if _REQUEST_ID_RE.match(incoming_id) else uuid.uuid4().hex
        scope.setdefault("state", {})["request_id"] = request_id

        method: str = scope.get("method", "GET")
        path: str = scope.get("path", "/")

        content_length_raw = raw_headers.get(b"content-length")
        if content_length_raw is not None:
            try:
                content_length = int(content_length_raw.decode("ascii"))
            except ValueError:
                content_length = MAX_BODY_BYTES + 1
            if content_length > MAX_BODY_BYTES:
                await self._send_413(send, path, request_id)
                log_http_request(
                    self.logger,
                    request_id=request_id,
                    method=method,
                    path=path,
                    status=413,
                    latency_ms=(time.perf_counter() - start) * 1000,
                )
                return

        received_bytes = 0
        body_too_large = False

        async def limited_receive() -> Message:
            nonlocal received_bytes, body_too_large
            message = await receive()
            if message["type"] == "http.request":
                chunk = message.get("body", b"")
                received_bytes += len(chunk)
                if received_bytes > MAX_BODY_BYTES:
                    body_too_large = True
                    raise _BodyTooLargeError()
            return message

        status_code = 500
        sec_headers = self._security_headers(request_id)

        async def send_with_headers(message: Message) -> None:
            nonlocal status_code
            if message["type"] == "http.response.start":
                status_code = int(message["status"])
                existing = list(message.get("headers", []))
                existing_names = {name.lower() for name, _ in existing}
                for hdr_name, hdr_val in sec_headers:
                    if hdr_name not in existing_names:
                        existing.append((hdr_name, hdr_val))
                message = {**message, "headers": existing}
            await send(message)

        try:
            await self.app(scope, limited_receive, send_with_headers)
        except _BodyTooLargeError:
            await self._send_413(send, path, request_id)
            status_code = 413
        finally:
            if not body_too_large or status_code == 413:
                log_http_request(
                    self.logger,
                    request_id=request_id,
                    method=method,
                    path=path,
                    status=status_code,
                    latency_ms=(time.perf_counter() - start) * 1000,
                )


class _BodyTooLargeError(Exception):
    """Internal sentinel raised when streamed request body exceeds 64 KB."""


# Re-export Callable/Awaitable/Any cleanly for typing completeness if needed
_HandlerType = Callable[[Scope, Receive, Send], Awaitable[Any]]
