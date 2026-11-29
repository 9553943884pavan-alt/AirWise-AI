"""Common system and error schemas."""

from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel


class Problem(BaseModel):
    """RFC 9457 application/problem+json payload."""

    type: str
    title: str
    status: int
    detail: str
    instance: str


PROBLEM_SCHEMA: dict[str, Any] = {
    "type": "object",
    "required": ["type", "title", "status", "detail", "instance"],
    "properties": {
        "type": {"type": "string"},
        "title": {"type": "string"},
        "status": {"type": "integer"},
        "detail": {"type": "string"},
        "instance": {"type": "string"},
    },
}


def problem_response_doc(description: str) -> dict[str, Any]:
    """Build an OpenAPI RFC 9457 application/problem+json response entry."""
    return {
        "description": description,
        "content": {
            "application/problem+json": {
                "schema": PROBLEM_SCHEMA,
            }
        },
    }


class HealthResponse(BaseModel):
    """Response for GET /api/v1/health."""

    status: Literal["ok", "degraded"]
    version: str
    timestamp: datetime


class ConfigResponse(BaseModel):
    """Public runtime configuration for frontend auth bootstrap."""

    supabase_url: str
    supabase_publishable_key: str
    environment: Literal["development", "production"]
