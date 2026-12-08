from datetime import datetime, timezone

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel

from app.core.database import get_db
from app.core.dates import validate_date, validate_month
from app.core.streaks import streaks
from app.core.user import current_user_id

router = APIRouter(prefix="/api/stats", tags=["stats"])

PRAYERS = ("fajr", "dhuhr", "asr", "maghrib", "isha")


class HabitStat(BaseModel):
    id: str
    name: str
    done: int
    total: int  # recorded days only: unrecorded days are never failures
    current_streak: int
    best_streak: int


class MonthStat(BaseModel):
    month: int
    prayers_on_time: int
    prayers_late: int
    water_total: float
    water_days: int
    water_avg: float | None
    sleep_days: int
    sleep_avg_minutes: float | None
    sleep_sufficient: int


class YearStats(BaseModel):
    year: int
    habits: list[HabitStat]
    heatmap: dict[str, int]  # date -> number of habits done that day
    months: list[MonthStat]


@router.get("/year", response_model=YearStats)
async def year_stats(
    year: int = Query(...),
    today: str | None = Query(None, description="The user's local date (YYYY-MM-DD), for streaks"),
    user_id: str = Depends(current_user_id),
    db=Depends(get_db),
):
    validate_month(year, 1)
    today = validate_date(today) if today else datetime.now(timezone.utc).date().isoformat()
    prefix = f"{year:04d}-"
    in_year = {"user_id": user_id, "date": {"$gte": f"{year:04d}-01-01", "$lte": f"{year:04d}-12-31"}}

    habits = await db.habits.find({"user_id": user_id, "archived": {"$ne": True}}).sort("order", 1).to_list(length=500)
    # All-time records, so a streak can run across New Year.
    records = await db.habit_records.find(
        {"user_id": user_id}, {"_id": 0, "habit_id": 1, "date": 1, "status": 1}
    ).to_list(length=None)

    done_dates: dict[str, set[str]] = {}
    missed_dates: dict[str, set[str]] = {}
    year_done: dict[str, int] = {}
    year_total: dict[str, int] = {}
    heatmap: dict[str, int] = {}
    for r in records:
        hid, d = r["habit_id"], r["date"]
        bucket = done_dates if r["status"] == "done" else missed_dates
        bucket.setdefault(hid, set()).add(d)
        if d.startswith(prefix):
            year_total[hid] = year_total.get(hid, 0) + 1
            if r["status"] == "done":
                year_done[hid] = year_done.get(hid, 0) + 1
                heatmap[d] = heatmap.get(d, 0) + 1

    habit_stats = []
    for h in habits:
        hid = str(h["_id"])
        current, best = streaks(done_dates.get(hid, set()), today, missed_dates.get(hid, set()))
        habit_stats.append(
            HabitStat(
                id=hid,
                name=h["name"],
                done=year_done.get(hid, 0),
                total=year_total.get(hid, 0),
                current_streak=current,
                best_streak=best,
            )
        )

    months = {
        m: dict(on_time=0, late=0, w_total=0.0, w_days=0, s_minutes=0, s_days=0, s_ok=0)
        for m in range(1, 13)
    }
    async for r in db.prayer_records.find(in_year):
        m = months[int(r["date"][5:7])]
        for p in PRAYERS:
            if r.get(p) == "on_time":
                m["on_time"] += 1
            elif r.get(p) == "late":
                m["late"] += 1
    async for r in db.water_records.find(in_year):
        m = months[int(r["date"][5:7])]
        m["w_total"] += r["liters"]
        m["w_days"] += 1
    async for r in db.sleep_records.find(in_year):
        m = months[int(r["date"][5:7])]
        if r.get("duration_minutes") is not None:
            m["s_minutes"] += r["duration_minutes"]
            m["s_days"] += 1
        if r.get("sufficient") is True:
            m["s_ok"] += 1

    month_stats = [
        MonthStat(
            month=n,
            prayers_on_time=m["on_time"],
            prayers_late=m["late"],
            water_total=round(m["w_total"], 2),
            water_days=m["w_days"],
            water_avg=round(m["w_total"] / m["w_days"], 2) if m["w_days"] else None,
            sleep_days=m["s_days"],
            sleep_avg_minutes=round(m["s_minutes"] / m["s_days"], 1) if m["s_days"] else None,
            sleep_sufficient=m["s_ok"],
        )
        for n, m in months.items()
    ]
    return YearStats(year=year, habits=habit_stats, heatmap=heatmap, months=month_stats)
