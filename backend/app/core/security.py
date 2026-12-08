"""Password hashing (bcrypt) and signed access tokens (JWT)."""
from datetime import datetime, timedelta, timezone

import bcrypt
import jwt

from app.core.config import settings


def _prepare(password: str) -> bytes:
    return password.encode("utf-8")


def hash_password(password: str) -> str:
    return bcrypt.hashpw(_prepare(password), bcrypt.gensalt()).decode("ascii")


def verify_password(password: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(_prepare(password), hashed.encode("ascii"))
    except ValueError:
        return False


# Used to spend the same time on unknown emails as on wrong passwords,
# so the login endpoint does not reveal which emails are registered.
DUMMY_HASH = hash_password("not-a-real-password")


def create_access_token(user_id: str, token_version: int = 0) -> str:
    now = datetime.now(timezone.utc)
    payload = {
        "sub": user_id,
        "tv": token_version,  # bumped on password change: old tokens stop working
        "iat": now,
        "exp": now + timedelta(days=settings.access_token_days),
    }
    return jwt.encode(payload, settings.jwt_secret, algorithm=settings.jwt_algorithm)


def decode_access_token(token: str) -> tuple[str, int] | None:
    """Return (user id, token version) of a valid, unexpired token, else None."""
    try:
        payload = jwt.decode(token, settings.jwt_secret, algorithms=[settings.jwt_algorithm])
    except jwt.PyJWTError:
        return None
    sub = payload.get("sub")
    tv = payload.get("tv", 0)  # tokens issued before versioning count as version 0
    return (sub, tv) if isinstance(sub, str) and isinstance(tv, int) else None
