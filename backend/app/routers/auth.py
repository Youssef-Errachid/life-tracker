import re
import time
from datetime import datetime, timezone

from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field, field_validator
from pymongo.errors import DuplicateKeyError

from app.core.config import settings
from app.core.database import USER_DATA_COLLECTIONS, get_db
from app.core.security import (
    DUMMY_HASH,
    create_access_token,
    hash_password,
    verify_password,
)
from app.core.user import current_user
from app.core.user_defaults import LEGACY_USER_ID

router = APIRouter(prefix="/api/auth", tags=["auth"])

EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def _clean_email(value: str) -> str:
    value = value.strip().lower()
    if len(value) > 254 or not EMAIL_RE.match(value):
        raise ValueError("Enter a valid email address")
    return value


def _check_password(value: str) -> str:
    if len(value) < 8:
        raise ValueError("Password must be at least 8 characters")
    if len(value.encode("utf-8")) > 72:  # bcrypt ignores everything after 72 bytes
        raise ValueError("Password must be at most 72 bytes")
    return value


class RegisterIn(BaseModel):
    email: str
    password: str

    @field_validator("email")
    @classmethod
    def valid_email(cls, v: str) -> str:
        return _clean_email(v)

    @field_validator("password")
    @classmethod
    def valid_password(cls, v: str) -> str:
        return _check_password(v)


class LoginIn(BaseModel):
    email: str = Field(max_length=254)
    password: str = Field(max_length=200)


class ChangePasswordIn(BaseModel):
    current_password: str = Field(max_length=200)
    new_password: str

    @field_validator("new_password")
    @classmethod
    def valid_password(cls, v: str) -> str:
        return _check_password(v)


class UserOut(BaseModel):
    id: str
    email: str
    role: str


def to_user_out(doc: dict) -> dict:
    return {"id": doc["_id"], "email": doc["email"], "role": doc.get("role", "user")}


def set_auth_cookie(response: Response, user_id: str, token_version: int = 0) -> None:
    response.set_cookie(
        settings.cookie_name,
        create_access_token(user_id, token_version),
        max_age=settings.access_token_days * 86400,
        httponly=True,  # not readable from JavaScript, so XSS cannot steal it
        secure=settings.cookie_secure,
        samesite=settings.cookie_samesite,
        path="/",
    )


# ---- login throttling: 5 failures per email+IP per 15 minutes (in memory) ----
MAX_FAILURES = 5
WINDOW_SECONDS = 15 * 60
_failures: dict[str, list[float]] = {}


def _throttle_key(request: Request, email: str) -> str:
    ip = request.client.host if request.client else "?"
    return f"{email}|{ip}"


def _recent_failures(key: str) -> list[float]:
    cutoff = time.monotonic() - WINDOW_SECONDS
    recent = [t for t in _failures.get(key, []) if t > cutoff]
    if recent:
        _failures[key] = recent
    else:
        _failures.pop(key, None)
    return recent


async def claim_legacy_data(db, new_user_id: str) -> None:
    """Before auth existed, everything was stored under user_id "default".
    The first account to register adopts that data so nothing is lost."""
    for name in USER_DATA_COLLECTIONS:
        await db[name].update_many({"user_id": LEGACY_USER_ID}, {"$set": {"user_id": new_user_id}})
    legacy = await db.users.find_one_and_delete({"_id": LEGACY_USER_ID})
    if legacy and legacy.get("habits_seeded"):
        await db.users.update_one({"_id": new_user_id}, {"$set": {"habits_seeded": True}})


@router.post("/register", response_model=UserOut, status_code=201)
async def register(body: RegisterIn, response: Response, db=Depends(get_db)):
    # The first account becomes the admin; everyone after is a regular user.
    is_first = await db.users.count_documents({"email": {"$exists": True}}, limit=1) == 0
    user = {
        "_id": str(ObjectId()),
        "email": body.email,
        "password_hash": hash_password(body.password),
        "role": "admin" if is_first else "user",
        "is_active": True,
        "token_version": 0,
        "created_at": datetime.now(timezone.utc),
    }
    try:
        await db.users.insert_one(user)
    except DuplicateKeyError:
        raise HTTPException(409, "An account with this email already exists")
    if is_first:
        await claim_legacy_data(db, user["_id"])
    set_auth_cookie(response, user["_id"])
    return to_user_out(user)


@router.post("/login", response_model=UserOut)
async def login(body: LoginIn, request: Request, response: Response, db=Depends(get_db)):
    email = body.email.strip().lower()
    key = _throttle_key(request, email)
    if len(_recent_failures(key)) >= MAX_FAILURES:
        raise HTTPException(429, "Too many failed attempts. Try again in a few minutes.")
    user = await db.users.find_one({"email": email})
    # Always run one bcrypt check, so timing does not reveal whether the email exists.
    ok = verify_password(body.password, user["password_hash"] if user else DUMMY_HASH)
    if not (user and ok and user.get("is_active", True)):
        _failures.setdefault(key, []).append(time.monotonic())
        raise HTTPException(401, "Incorrect email or password")
    _failures.pop(key, None)
    set_auth_cookie(response, user["_id"], user.get("token_version", 0))
    return to_user_out(user)


@router.post("/logout", status_code=204)
async def logout(response: Response):
    response.delete_cookie(settings.cookie_name, path="/")


@router.get("/me", response_model=UserOut)
async def me(user: dict = Depends(current_user)):
    return to_user_out(user)


@router.post("/change-password", status_code=204)
async def change_password(
    body: ChangePasswordIn,
    response: Response,
    user: dict = Depends(current_user),
    db=Depends(get_db),
):
    """Also signs out every other device: the token version goes up by one."""
    if not verify_password(body.current_password, user["password_hash"]):
        raise HTTPException(400, "Current password is incorrect")
    version = user.get("token_version", 0) + 1
    await db.users.update_one(
        {"_id": user["_id"]},
        {"$set": {"password_hash": hash_password(body.new_password), "token_version": version}},
    )
    set_auth_cookie(response, user["_id"], version)  # keep this session logged in
