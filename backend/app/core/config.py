import secrets

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env")

    mongodb_uri: str = "mongodb://localhost:27017"
    mongodb_db: str = "life_tracker"
    cors_origins: str = "http://localhost:5173"

    # Auth. If JWT_SECRET is not set, a random one is generated at startup:
    # fine for local development, but everyone is logged out on each restart.
    # Set a fixed value (e.g. `openssl rand -hex 32`) in production.
    jwt_secret: str = secrets.token_hex(32)
    jwt_algorithm: str = "HS256"
    access_token_days: int = 7
    cookie_name: str = "access_token"
    cookie_secure: bool = False  # set COOKIE_SECURE=true when served over HTTPS
    cookie_samesite: str = "lax"

    @field_validator("jwt_secret")
    @classmethod
    def not_empty(cls, v: str) -> str:
        return v.strip() or secrets.token_hex(32)  # `JWT_SECRET=` left blank in .env


settings = Settings()
