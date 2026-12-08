from datetime import datetime, timezone

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field

from app.core.database import get_db
from app.core.dates import month_range, validate_date, validate_month
from app.core.user import current_user_id

router = APIRouter(prefix="/api/sleep", tags=["sleep"])

TIME_PATTERN = r"^([01]\d|2[0-3]):[0-5]\d$"  # HH:MM, 24-hour


class SleepIn(BaseModel):
    bedtime: str | None = Field(default=None, pattern=TIME_PATTERN)
    wake_time: str | None = Field(default=None, pattern=TIME_PATTERN)
    sufficient: bool | None = None  # None = not marked


class SleepOut(SleepIn):
    date: str
    duration_minutes: int | None = None


def to_minutes(value: str) -> int:
    return int(value[:2]) * 60 + int(value[3:])


def compute_duration(bedtime: str | None, wake_time: str | None) -> int | None:
    """Minutes slept. The modulo makes bedtimes before midnight and wake-ups after it work."""
    if bedtime is None or wake_time is None:
        return None
    return (to_minutes(wake_time) - to_minutes(bedtime)) % 1440


@router.get("", response_model=list[SleepOut])
async def list_sleep(
    year: int = Query(...),
    month: int = Query(...),
    user_id: str = Depends(current_user_id),
    db=Depends(get_db),
):
    validate_month(year, month)
    start, end = month_range(year, month)
    cursor = db.sleep_records.find(
        {"user_id": user_id, "date": {"$gte": start, "$lte": end}},
        {"_id": 0, "date": 1, "bedtime": 1, "wake_time": 1, "sufficient": 1, "duration_minutes": 1},
    ).sort("date", 1)
    return await cursor.to_list(length=None)


@router.put("/{entry_date}", response_model=SleepOut)
async def save_sleep(
    entry_date: str,
    body: SleepIn,
    user_id: str = Depends(current_user_id),
    db=Depends(get_db),
):
    validate_date(entry_date)
    values = body.model_dump()
    duration = compute_duration(body.bedtime, body.wake_time)
    key = {"user_id": user_id, "date": entry_date}
    if all(v is None for v in values.values()):
        await db.sleep_records.delete_one(key)
    else:
        now = datetime.now(timezone.utc)
        await db.sleep_records.update_one(
            key,
            {
                "$set": {**values, "duration_minutes": duration, "updated_at": now},
                "$setOnInsert": {"created_at": now},
            },
            upsert=True,
        )
    return {"date": entry_date, **values, "duration_minutes": duration}

