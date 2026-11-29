"""Supabase Admin API adapter used solely for permanent account deletion (DELETE /api/v1/me)."""

from uuid import UUID

import httpx

from app.config import Settings
from app.core.errors import AppError


class SupabaseAdminClient:
    """Calls Supabase Auth Admin API using server-only SUPABASE_SERVICE_ROLE_KEY."""

    def __init__(
        self,
        settings: Settings,
        http_client: httpx.AsyncClient | None = None,
    ) -> None:
        self.settings = settings
        self._external_client = http_client

    async def delete_user(self, user_id: UUID) -> None:
        """Delete user from Supabase Auth (triggers ON DELETE CASCADE in Postgres)."""
        if not self.settings.SUPABASE_SERVICE_ROLE_KEY:
            raise AppError(
                status_code=502,
                title="Bad Gateway",
                detail="Supabase Admin service key is not configured for account deletion.",
                error_type="https://airwise.local/errors/admin-not-configured",
            )

        base_url = self.settings.SUPABASE_URL.rstrip("/")
        url = f"{base_url}/auth/v1/admin/users/{user_id}"
        headers = {
            "Authorization": f"Bearer {self.settings.SUPABASE_SERVICE_ROLE_KEY}",
            "apikey": self.settings.SUPABASE_SERVICE_ROLE_KEY,
        }

        try:
            if self._external_client is not None:
                response = await self._external_client.delete(url, headers=headers)
            else:
                async with httpx.AsyncClient(
                    timeout=httpx.Timeout(10.0, connect=5.0),
                    follow_redirects=False,
                ) as client:
                    response = await client.delete(url, headers=headers)
            # Treat 200/204/404 as user absent/deleted
            if response.status_code not in (200, 204, 404):
                response.raise_for_status()
        except (httpx.HTTPStatusError, httpx.HTTPError) as exc:
            raise AppError(
                status_code=502,
                title="Bad Gateway",
                detail="Failed to delete account from Supabase Auth.",
                error_type="https://airwise.local/errors/supabase-admin-error",
            ) from exc
