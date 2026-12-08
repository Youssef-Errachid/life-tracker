from datetime import datetime, timezone

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field

from app.core.database import get_db
from app.core.dates import month_range, validate_date, validate_month
from app.core.user import current_user_id

router = APIRouter(prefix="/api/memories", tags=["memories"])


class MemoryIn(BaseModel):
    text: str = Field(max_length=10000)


class MemoryOut(BaseModel):
    date: str
    text: str


@router.get("", response_model=list[MemoryOut])
async def list_memories(
    year: int = Query(...),
    month: int = Query(...),
    user_id: str = Depends(current_user_id),
    db=Depends(get_db),
):
    validate_month(year, month)
    start, end = month_range(year, month)
    cursor = db.daily_entries.find(
        {"user_id": user_id, "date": {"$gte": start, "$lte": end}},
        {"_id": 0, "date": 1, "text": 1},
    ).sort("date", 1)
    return await cursor.to_list(length=31)


@router.put("/{entry_date}", response_model=MemoryOut)
async def save_memory(
    entry_date: str,
    body: MemoryIn,
    user_id: str = Depends(current_user_id),
    db=Depends(get_db),
):
    """Create or update the memory for one exact date."""
    validate_date(entry_date)
    now = datetime.now(timezone.utc)
    await db.daily_entries.update_one(
        {"user_id": user_id, "date": entry_date},
        {"$set": {"text": body.text, "updated_at": now}, "$setOnInsert": {"created_at": now}},
        upsert=True,
    )
    return {"date": entry_date, "text": body.text}


@router.delete("/{entry_date}", status_code=204)
async def delete_memory(
    entry_date: str,
    user_id: str = Depends(current_user_id),
    db=Depends(get_db),
):
    validate_date(entry_date)
    await db.daily_entries.delete_one({"user_id": user_id, "date": entry_date})

