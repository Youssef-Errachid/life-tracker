from datetime import datetime, timezone

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field

from app.core.database import get_db
from app.core.dates import month_range, validate_date, validate_month
from app.core.user import current_user_id

router = APIRouter(prefix="/api/water", tags=["water"])


class WaterIn(BaseModel):
    liters: float | None = Field(default=None, ge=0, le=20)  # None = not recorded


class WaterOut(BaseModel):
    date: str
    liters: float


@router.get("", response_model=list[WaterOut])
async def list_water(
    year: int = Query(...),
    month: int = Query(...),
    user_id: str = Depends(current_user_id),
    db=Depends(get_db),
):
    validate_month(year, month)
    start, end = month_range(year, month)
    cursor = db.water_records.find(
        {"user_id": user_id, "date": {"$gte": start, "$lte": end}},
        {"_id": 0, "date": 1, "liters": 1},
    ).sort("date", 1)
    return await cursor.to_list(length=None)


@router.put("/{entry_date}", response_model=WaterIn)
async def save_water(
    entry_date: str,
    body: WaterIn,
    user_id: str = Depends(current_user_id),
    db=Depends(get_db),
):
    validate_date(entry_date)
    key = {"user_id": user_id, "date": entry_date}
    if body.liters is None:
        await db.water_records.delete_one(key)
        return body
    liters = round(body.liters, 2)
    now = datetime.now(timezone.utc)
    await db.water_records.update_one(
        key,
        {"$set": {"liters": liters, "updated_at": now}, "$setOnInsert": {"created_at": now}},
        upsert=True,
    )
    return {"liters": liters}

