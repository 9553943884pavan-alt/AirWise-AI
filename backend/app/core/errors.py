"""RFC 9457 (application/problem+json) error types and FastAPI exception handlers."""

from typing import Any

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from slowapi.errors import RateLimitExceeded
from starlette.exceptions import HTTPException as StarletteHTTPException
from starlette.routing import compile_path

PROBLEM_MEDIA_TYPE = "application/problem+json"


class AppError(Exception):
    """Domain or upstream error serialized as RFC 9457 problem+json."""

    def __init__(
        self,
        *,
        status_code: int,
        title: str,
        detail: str,
        error_type: str = "about:blank",
        headers: dict[str, str] | None = None,
    ) -> None:
        super().__init__(detail)
        self.status_code = status_code
        self.title = title
        self.detail = detail
        self.error_type = error_type
        self.headers = headers


def build_problem_response(
    *,
    request: Request,
    status_code: int,
    title: str,
    detail: str,
    error_type: str = "about:blank",
    headers: dict[str, str] | None = None,
) -> JSONResponse:
    """Construct an RFC 9457 application/problem+json JSONResponse."""
    payload: dict[str, Any] = {
        "type": error_type,
        "title": title,
        "status": status_code,
        "detail": detail,
        "instance": str(request.url.path),
    }
    return JSONResponse(
        status_code=status_code,
        content=payload,
        media_type=PROBLEM_MEDIA_TYPE,
        headers=headers,
    )


async def app_error_handler(request: Request, exc: AppError) -> JSONResponse:
    """Handle application-specific AppError exceptions."""
    return build_problem_response(
        request=request,
        status_code=exc.status_code,
        title=exc.title,
        detail=exc.detail,
        error_type=exc.error_type,
        headers=exc.headers,
    )


async def http_exception_handler(
    request: Request, exc: HTTPException | StarletteHTTPException
) -> JSONResponse:
    """Handle FastAPI and Starlette HTTPException instances as RFC 9457."""
    detail = exc.detail if isinstance(exc.detail, str) else "HTTP error"
    title_map = {
        400: "Bad Request",
        401: "Unauthorized",
        403: "Forbidden",
        404: "Not Found",
        405: "Method Not Allowed",
        409: "Conflict",
        413: "Payload Too Large",
        422: "Unprocessable Content",
        429: "Too Many Requests",
        502: "Bad Gateway",
        503: "Service Unavailable",
    }
    title = title_map.get(exc.status_code, "HTTP Error")
    raw_headers = getattr(exc, "headers", None)
    headers = dict(raw_headers) if raw_headers is not None else None
    if exc.status_code == 405:
        allowed_methods: set[str] = set()
        app_obj = request.scope.get("app")
        openapi_fn = getattr(app_obj, "openapi", None)
        if callable(openapi_fn):
            spec = openapi_fn()
            if isinstance(spec, dict):
                paths = spec.get("paths", {})
                if isinstance(paths, dict):
                    http_methods = {"get", "post", "put", "patch", "delete", "head", "options"}
                    for path_template, path_item in paths.items():
                        if not isinstance(path_template, str) or not isinstance(path_item, dict):
                            continue
                        path_regex, _, _ = compile_path(path_template)
                        if path_regex.match(request.url.path):
                            allowed_methods.update(
                                method.upper()
                                for method in path_item
                                if isinstance(method, str) and method.lower() in http_methods
                            )
        if allowed_methods:
            headers = headers or {}
            headers["Allow"] = ", ".join(sorted(allowed_methods))
    return build_problem_response(
        request=request,
        status_code=exc.status_code,
        title=title,
        detail=detail,
        error_type=f"https://airwise.local/errors/{exc.status_code}",
        headers=headers,
    )


async def validation_exception_handler(
    request: Request, exc: RequestValidationError
) -> JSONResponse:
    """Handle request validation errors as RFC 9457 422 responses."""
    errors = exc.errors()
    first = errors[0] if errors else {}
    loc = ".".join(str(part) for part in first.get("loc", []))
    msg = str(first.get("msg", "Invalid request parameters."))
    detail = f"{loc}: {msg}" if loc else msg
    return build_problem_response(
        request=request,
        status_code=422,
        title="Validation Error",
        detail=detail,
        error_type="https://airwise.local/errors/validation",
    )


async def rate_limit_exception_handler(request: Request, exc: RateLimitExceeded) -> JSONResponse:
    """Handle slowapi RateLimitExceeded as RFC 9457 429 response."""
    return build_problem_response(
        request=request,
        status_code=429,
        title="Rate Limit Exceeded",
        detail=f"Too many requests: {exc.detail}. Please slow down and try again shortly.",
        error_type="https://airwise.local/errors/rate-limit",
        headers={"Retry-After": "60"},
    )


async def unhandled_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    """Catch-all handler returning generic RFC 9457 500 without leaking internals."""
    return build_problem_response(
        request=request,
        status_code=500,
        title="Internal Server Error",
        detail="An unexpected error occurred while processing the request.",
        error_type="https://airwise.local/errors/internal",
    )


def register_exception_handlers(app: FastAPI) -> None:
    """Register all RFC 9457 exception handlers on the FastAPI app."""
    app.add_exception_handler(AppError, app_error_handler)  # type: ignore[arg-type]
    app.add_exception_handler(HTTPException, http_exception_handler)  # type: ignore[arg-type]
    app.add_exception_handler(StarletteHTTPException, http_exception_handler)  # type: ignore[arg-type]
    app.add_exception_handler(RequestValidationError, validation_exception_handler)  # type: ignore[arg-type]
    app.add_exception_handler(RateLimitExceeded, rate_limit_exception_handler)  # type: ignore[arg-type]
    app.add_exception_handler(Exception, unhandled_exception_handler)
