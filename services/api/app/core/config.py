import os
import secrets
import tempfile
from functools import lru_cache
from pathlib import Path

from pydantic import Field, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


def _default_database_url() -> str:
    if os.getenv("VERCEL"):
        tmp_db = (Path(tempfile.gettempdir()) / "care_sense_dev.db").as_posix()
        return f"sqlite+aiosqlite:///{tmp_db}"
    return "sqlite+aiosqlite:///./care_sense_dev.db"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "CARE-SENSE AI API"
    environment: str = Field(
        default="development",
        pattern="^(development|test|staging|production)$",
    )
    debug: bool = False

    # PostgreSQL is standard for dev/prod; SQLite async is allowed for zero-infra/Vercel demo fallback.
    database_url: str = Field(default_factory=_default_database_url)
    redis_url: str = "redis://localhost:6379/0"

    session_cookie_name: str = "caresense_session"
    session_ttl_hours: int = 12
    session_secret_pepper: str = Field(default_factory=lambda: secrets.token_urlsafe(32))
    cookie_secure: bool = False
    cookie_samesite: str = "lax"

    cors_origins: list[str] = ["http://localhost:3000"]

    login_rate_limit_max: int = 5
    login_rate_limit_window_seconds: int = 900
    account_lockout_minutes: int = 15

    ml_service_url: str = "http://127.0.0.1:8001"
    ml_modal_key: str = ""
    ml_modal_secret: str = ""
    ml_request_timeout_seconds: float = 90.0
    ml_health_timeout_seconds: float = 15.0
    ml_cold_start_retries: int = 2
    gemini_api_key: str = ""
    gemini_model: str = "gemini-3.5-flash-lite"
    s3_endpoint_url: str = "http://localhost:9000"
    s3_bucket_name: str = "caresense-private-medical"

    @field_validator("database_url", mode="before")
    @classmethod
    def normalize_postgres_scheme(cls, value: str) -> str:
        if isinstance(value, str):
            if value.startswith("postgres://"):
                return value.replace("postgres://", "postgresql+asyncpg://", 1)
            if value.startswith("postgresql://"):
                return value.replace("postgresql://", "postgresql+asyncpg://", 1)
        return value

    @model_validator(mode="after")
    def validate_production_secrets(self) -> "Settings":
        for host_env in ("VERCEL_URL", "VERCEL_PROJECT_PRODUCTION_URL"):
            host = os.getenv(host_env)
            if host:
                origin = f"https://{host}"
                if origin not in self.cors_origins:
                    self.cors_origins.append(origin)
        for url_env in ("RENDER_EXTERNAL_URL", "FRONTEND_URL"):
            url_val = os.getenv(url_env)
            if url_val:
                origin = url_val.rstrip("/")
                if origin not in self.cors_origins:
                    self.cors_origins.append(origin)
        if self.environment in {"staging", "production"} and len(self.session_secret_pepper) < 32:
            raise ValueError("SESSION_SECRET_PEPPER must be at least 32 characters in prod.")
        return self


@lru_cache
def get_settings() -> Settings:
    return Settings()
