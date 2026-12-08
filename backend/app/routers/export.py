from datetime import datetime, timezone

from fastapi import APIRouter, Depends
from fastapi.responses import JSONResponse

from app.core.database import get_db
from app.core.user import current_user

router = APIRouter(prefix="/api/export", tags=["export"])

HIDE = {"_id": 0, "user_id": 0, "created_at": 0, "updated_at": 0}


@router.get("")
async def export_everything(user: dict = Depends(current_user), db=Depends(get_db)):
    """Everything this user has stored, as one downloadable JSON file (a personal backup)."""
    uid = user["_id"]

    async def rows(collection: str, sort: str):
        return await db[collection].find({"user_id": uid}, HIDE).sort(sort, 1).to_list(length=None)

    habits = await db.habits.find({"user_id": uid}).sort("order", 1).to_list(length=None)
    now = datetime.now(timezone.utc)
    data = {
        "exported_at": now.isoformat(),
        "account": {"email": user["email"]},
        "memories": await rows("daily_entries", "date"),
        "monthly_reviews": await rows("monthly_reviews", "year"),
        "habits": [{"id": str(h["_id"]), "name": h["name"], "order": h["order"], "archived": bool(h.get("archived"))} for h in habits],
        "habit_records": await rows("habit_records", "date"),
        "prayers": await rows("prayer_records", "date"),
        "sleep": await rows("sleep_records", "date"),
        "water": await rows("water_records", "date"),
    }
    filename = f"life-tracker-export-{now.date().isoformat()}.json"
    return JSONResponse(data, headers={"Content-Disposition": f'attachment; filename="{filename}"'})
