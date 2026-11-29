"""Runtime configuration for AirWise AI backend."""

from functools import lru_cache
from typing import Literal

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from environment variables and optional .env files."""

    model_config = SettingsConfigDict(
        env_file=("../.env", ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=True,
    )

    ENVIRONMENT: Literal["development", "production"] = "development"
    APP_VERSION: str = "1.0.0"
    PORT: int = 7860
    CORS_ORIGINS: str = "http://localhost:5173"

    # Gemini Developer API
    GEMINI_API_KEY: str = ""
    GEMINI_MODEL: str = "gemini-3.5-flash-lite"
    GEMINI_SMART_MODEL: str = "gemini-3.5-flash"
    GEMINI_FALLBACK_MODEL: str = "gemma-4-31b-it"
    GEMINI_MAX_OUTPUT_TOKENS: int = 600
    GEMINI_SMART_MAX_OUTPUT_TOKENS: int = 900
    ASSISTANT_DAILY_USER_QUOTA: int = 25
    ASSISTANT_DAILY_GLOBAL_CAP: int = 400

    # Supabase
    SUPABASE_URL: str = "https://placeholder.supabase.co"
    SUPABASE_PUBLISHABLE_KEY: str = "sb_publishable_placeholder"
    SUPABASE_SERVICE_ROLE_KEY: str = ""
    DATABASE_URL: str = "sqlite+aiosqlite:///./airwise_dev.db"

    # Runtime testing / rate-limit flags
    RATE_LIMIT_ENABLED: bool = True
    TESTING: bool = False

    @field_validator("DATABASE_URL", mode="before")
    @classmethod
    def normalize_database_url(cls, value: str) -> str:
        """Normalize postgres:// or postgresql:// URLs to postgresql+asyncpg://."""
        if not isinstance(value, str):
            return value
        if value.startswith("postgres://"):
            return "postgresql+asyncpg://" + value[len("postgres://") :]
        if value.startswith("postgresql://") and not value.startswith("postgresql+asyncpg://"):
            return "postgresql+asyncpg://" + value[len("postgresql://") :]
        return value

    @field_validator("SUPABASE_URL", mode="before")
    @classmethod
    def strip_trailing_slash(cls, value: str) -> str:
        """Normalize Supabase URL by stripping trailing slash."""
        if isinstance(value, str):
            return value.rstrip("/")
        return value

    @property
    def cors_origins_list(self) -> list[str]:
        """Parse comma-separated CORS origins."""
        return [origin.strip() for origin in self.CORS_ORIGINS.split(",") if origin.strip()]

    @property
    def is_postgres(self) -> bool:
        """Return True if DATABASE_URL targets PostgreSQL."""
        return self.DATABASE_URL.startswith("postgresql")


@lru_cache
def get_settings() -> Settings:
    """Return cached application settings instance."""
    return Settings()
