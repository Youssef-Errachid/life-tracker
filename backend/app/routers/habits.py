from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, field_validator
from pymongo.errors import DuplicateKeyError

from app.core.database import get_db
from app.core.ids import parse_object_id
from app.core.user import current_user_id

router = APIRouter(prefix="/api/habits", tags=["habits"])

DEFAULT_HABITS = ["Reading", "Programming", "Exercise", "French", "English", "Early Wake-up"]


class HabitIn(BaseModel):
    name: str = Field(min_length=1, max_length=50)

    @field_validator("name")
    @classmethod
    def not_blank(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("Name cannot be empty")
        return v


class HabitOut(BaseModel):
    id: str
    name: str
    archived: bool = False


class ArchiveIn(BaseModel):
    archived: bool


class OrderIn(BaseModel):
    ids: list[str] = Field(min_length=1, max_length=500)


def to_out(doc: dict) -> dict:
    return {"id": str(doc["_id"]), "name": doc["name"], "archived": bool(doc.get("archived"))}


EXISTS = "A habit with this name already exists (it may be archived)"


async def seed_defaults(db, user_id: str) -> None:
    """First visit only: create the six starter habits (idempotent, safe under concurrent calls)."""
    user = await db.users.find_one({"_id": user_id})
    if user and user.get("habits_seeded"):
        return
    for order, name in enumerate(DEFAULT_HABITS):
        try:
            await db.habits.update_one(
                {"user_id": user_id, "name": name},
                {"$setOnInsert": {"order": order}},
                upsert=True,
            )
        except DuplicateKeyError:
            pass
    await db.users.update_one({"_id": user_id}, {"$set": {"habits_seeded": True}}, upsert=True)


@router.get("", response_model=list[HabitOut])
async def list_habits(
    include_archived: bool = False, user_id: str = Depends(current_user_id), db=Depends(get_db)
):
    await seed_defaults(db, user_id)
    query = {"user_id": user_id}
    if not include_archived:
        query["archived"] = {"$ne": True}
    docs = await db.habits.find(query).sort("order", 1).to_list(length=500)
    return [to_out(d) for d in docs]


@router.post("", response_model=HabitOut, status_code=201)
async def create_habit(body: HabitIn, user_id: str = Depends(current_user_id), db=Depends(get_db)):
    last = await db.habits.find_one({"user_id": user_id}, sort=[("order", -1)])
    order = (last["order"] + 1) if last else 0
    try:
        res = await db.habits.insert_one({"user_id": user_id, "name": body.name, "order": order})
    except DuplicateKeyError:
        raise HTTPException(409, EXISTS)
    return {"id": str(res.inserted_id), "name": body.name, "archived": False}


@router.patch("/{habit_id}", response_model=HabitOut)
async def rename_habit(
    habit_id: str, body: HabitIn, user_id: str = Depends(current_user_id), db=Depends(get_db)
):
    try:
        res = await db.habits.update_one(
            {"_id": parse_object_id(habit_id), "user_id": user_id}, {"$set": {"name": body.name}}
        )
    except DuplicateKeyError:
        raise HTTPException(409, EXISTS)
    if res.matched_count == 0:
        raise HTTPException(404, "Habit not found")
    doc = await db.habits.find_one({"_id": parse_object_id(habit_id), "user_id": user_id})
    return to_out(doc)


# Declared before "/{habit_id}" routes so "order" is never read as an id.
@router.put("/order", status_code=204)
async def reorder_habits(body: OrderIn, user_id: str = Depends(current_user_id), db=Depends(get_db)):
    """Save a new display order. `ids` is the full list of habits in the order they should appear
    (archived habits may be left out; they keep their relative position after the listed ones)."""
    if len(set(body.ids)) != len(body.ids):
        raise HTTPException(422, "Duplicate habit id")
    oids = [parse_object_id(i) for i in body.ids]
    owned = await db.habits.count_documents({"_id": {"$in": oids}, "user_id": user_id})
    if owned != len(oids):
        raise HTTPException(404, "Habit not found")
    for position, oid in enumerate(oids):
        await db.habits.update_one({"_id": oid, "user_id": user_id}, {"$set": {"order": position}})
    # Anything not listed (archived habits) goes after, keeping its old relative order.
    rest = await db.habits.find({"user_id": user_id, "_id": {"$nin": oids}}).sort("order", 1).to_list(length=500)
    for offset, doc in enumerate(rest, start=len(oids)):
        await db.habits.update_one({"_id": doc["_id"]}, {"$set": {"order": offset}})


@router.patch("/{habit_id}/archive", response_model=HabitOut)
async def archive_habit(
    habit_id: str, body: ArchiveIn, user_id: str = Depends(current_user_id), db=Depends(get_db)
):
    res = await db.habits.update_one(
        {"_id": parse_object_id(habit_id), "user_id": user_id}, {"$set": {"archived": body.archived}}
    )
    if res.matched_count == 0:
        raise HTTPException(404, "Habit not found")
    doc = await db.habits.find_one({"_id": parse_object_id(habit_id), "user_id": user_id})
    return to_out(doc)


@router.delete("/{habit_id}", status_code=204)
async def delete_habit(habit_id: str, user_id: str = Depends(current_user_id), db=Depends(get_db)):
    res = await db.habits.delete_one({"_id": parse_object_id(habit_id), "user_id": user_id})
    if res.deleted_count == 0:
        raise HTTPException(404, "Habit not found")
    await db.habit_records.delete_many({"user_id": user_id, "habit_id": habit_id})

