from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from app.core.database import USER_DATA_COLLECTIONS, get_db
from app.core.user import ROLES, require_admin

router = APIRouter(prefix="/api/admin", tags=["admin"], dependencies=[Depends(require_admin)])


class AdminUserOut(BaseModel):
    id: str
    email: str
    role: str
    is_active: bool


class AdminUserPatch(BaseModel):
    role: str | None = None
    is_active: bool | None = None


def to_out(doc: dict) -> dict:
    return {
        "id": doc["_id"],
        "email": doc["email"],
        "role": doc.get("role", "user"),
        "is_active": doc.get("is_active", True),
    }


def _not_self(target_id: str, admin: dict) -> None:
    if target_id == admin["_id"]:
        raise HTTPException(400, "You cannot change or delete your own account here")


@router.get("/users", response_model=list[AdminUserOut])
async def list_users(db=Depends(get_db)):
    docs = await db.users.find({"email": {"$exists": True}}).sort("created_at", 1).to_list(length=1000)
    return [to_out(d) for d in docs]


@router.patch("/users/{user_id}", response_model=AdminUserOut)
async def update_user(
    user_id: str, body: AdminUserPatch, admin: dict = Depends(require_admin), db=Depends(get_db)
):
    _not_self(user_id, admin)
    changes = body.model_dump(exclude_none=True)
    if "role" in changes and changes["role"] not in ROLES:
        raise HTTPException(422, f"Role must be one of: {', '.join(ROLES)}")
    if not changes:
        raise HTTPException(422, "Nothing to update")
    doc = await db.users.find_one_and_update(
        {"_id": user_id, "email": {"$exists": True}}, {"$set": changes}, return_document=True
    )
    if doc is None:
        raise HTTPException(404, "User not found")
    return to_out(doc)


@router.delete("/users/{user_id}", status_code=204)
async def delete_user(user_id: str, admin: dict = Depends(require_admin), db=Depends(get_db)):
    _not_self(user_id, admin)
    res = await db.users.delete_one({"_id": user_id, "email": {"$exists": True}})
    if res.deleted_count == 0:
        raise HTTPException(404, "User not found")
    for name in USER_DATA_COLLECTIONS:
        await db[name].delete_many({"user_id": user_id})
