"""Authentication and authorization dependencies.

The token is read from the httpOnly cookie set at login, or from an
`Authorization: Bearer <token>` header (handy for API tools and tests).
Every router already scopes its queries by `user_id`, so they keep using
`current_user_id` unchanged; it now returns the real, authenticated user.
"""
from fastapi import Depends, HTTPException, Request

from app.core.config import settings
from app.core.database import get_db
from app.core.security import decode_access_token

ROLES = ("user", "admin")


def _token_from(request: Request) -> str | None:
    token = request.cookies.get(settings.cookie_name)
    if token:
        return token
    header = request.headers.get("Authorization", "")
    scheme, _, value = header.partition(" ")
    return value if scheme.lower() == "bearer" and value else None


async def current_user(request: Request, db=Depends(get_db)) -> dict:
    """The logged-in user's document, or 401. Role and active state are read
    from the database on every request, so changes take effect immediately."""
    token = _token_from(request)
    claims = decode_access_token(token) if token else None
    user = await db.users.find_one({"_id": claims[0]}) if claims else None
    if (
        user is None
        or "email" not in user
        or not user.get("is_active", True)
        or user.get("token_version", 0) != claims[1]  # password changed since this token
    ):
        raise HTTPException(401, "Not authenticated")
    return user


async def current_user_id(user: dict = Depends(current_user)) -> str:
    return user["_id"]


async def require_admin(user: dict = Depends(current_user)) -> dict:
    if user.get("role") != "admin":
        raise HTTPException(403, "Admin access required")
    return user
