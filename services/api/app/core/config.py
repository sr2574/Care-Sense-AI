import secrets
from functools import lru_cache

from pydantic import Field, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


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

    # PostgreSQL is standard for dev/prod; SQLite async is allowed for zero-infra unit/CI runs.
    database_url: str = "sqlite+aiosqlite:///./care_sense_dev.db"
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

    ml_service_url: str = "http://localhost:8001"
    s3_endpoint_url: str = "http://localhost:9000"
    s3_bucket_name: str = "caresense-private-medical"

    @model_validator(mode="after")
    def validate_production_secrets(self) -> "Settings":
        if self.environment in {"staging", "production"} and len(self.session_secret_pepper) < 32:
            raise ValueError("SESSION_SECRET_PEPPER must be at least 32 characters in prod.")
        return self


@lru_cache
def get_settings() -> Settings:
    return Settings()
