from datetime import datetime, timezone
from typing import Literal

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field

from app.core.database import get_db
from app.core.dates import month_range, validate_date, validate_month
from app.core.user import current_user_id

router = APIRouter(prefix="/api/prayers", tags=["prayers"])

Status = Literal["on_time", "late"]  # missing / null = not recorded


class PrayerDay(BaseModel):
    fajr: Status | None = None
    dhuhr: Status | None = None
    asr: Status | None = None
    maghrib: Status | None = None
    isha: Status | None = None
    sunnah: int | None = Field(default=None, ge=0, le=200)


class PrayerOut(PrayerDay):
    date: str


FIELDS = list(PrayerDay.model_fields)


@router.get("", response_model=list[PrayerOut])
async def list_prayers(
    year: int = Query(...),
    month: int = Query(...),
    user_id: str = Depends(current_user_id),
    db=Depends(get_db),
):
    validate_month(year, month)
    start, end = month_range(year, month)
    projection = {"_id": 0, "date": 1, **{f: 1 for f in FIELDS}}
    cursor = db.prayer_records.find(
        {"user_id": user_id, "date": {"$gte": start, "$lte": end}}, projection
    ).sort("date", 1)
    return await cursor.to_list(length=None)


@router.put("/{entry_date}", response_model=PrayerOut)
async def save_prayer_day(
    entry_date: str,
    body: PrayerDay,
    user_id: str = Depends(current_user_id),
    db=Depends(get_db),
):
    """Save the whole day at once; a day with nothing recorded is removed."""
    validate_date(entry_date)
    values = body.model_dump()
    key = {"user_id": user_id, "date": entry_date}
    if all(v is None for v in values.values()):
        await db.prayer_records.delete_one(key)
    else:
        now = datetime.now(timezone.utc)
        await db.prayer_records.update_one(
            key,
            {"$set": {**values, "updated_at": now}, "$setOnInsert": {"created_at": now}},
            upsert=True,
        )
    return {"date": entry_date, **values}

