from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel

from app.core.database import get_db
from app.core.dates import month_range, validate_date, validate_month
from app.core.ids import parse_object_id
from app.core.user import current_user_id

router = APIRouter(prefix="/api/habit-records", tags=["habit-records"])

Status = Literal["done", "missed"]


class RecordIn(BaseModel):
    habit_id: str
    date: str
    status: Status | None  # None = back to "not recorded"


class RecordOut(BaseModel):
    habit_id: str
    date: str
    status: Status


@router.get("", response_model=list[RecordOut])
async def list_records(
    year: int = Query(...),
    month: int = Query(...),
    user_id: str = Depends(current_user_id),
    db=Depends(get_db),
):
    validate_month(year, month)
    start, end = month_range(year, month)
    cursor = db.habit_records.find(
        {"user_id": user_id, "date": {"$gte": start, "$lte": end}},
        {"_id": 0, "habit_id": 1, "date": 1, "status": 1},
    )
    return await cursor.to_list(length=None)


@router.put("", response_model=RecordIn)
async def set_record(body: RecordIn, user_id: str = Depends(current_user_id), db=Depends(get_db)):
    validate_date(body.date)
    habit = await db.habits.find_one(
        {"_id": parse_object_id(body.habit_id), "user_id": user_id}, {"_id": 1}
    )
    if habit is None:
        raise HTTPException(404, "Habit not found")
    key = {"user_id": user_id, "habit_id": body.habit_id, "date": body.date}
    if body.status is None:
        await db.habit_records.delete_one(key)
    else:
        await db.habit_records.update_one(key, {"$set": {"status": body.status}}, upsert=True)
    return body

