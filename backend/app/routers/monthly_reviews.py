from datetime import datetime, timezone

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from app.core.database import get_db
from app.core.dates import validate_month
from app.core.user import current_user_id

router = APIRouter(prefix="/api/monthly-reviews", tags=["monthly-reviews"])


class ReviewIn(BaseModel):
    important_events: str = Field(default="", max_length=10000)
    best_moment: str = Field(default="", max_length=10000)
    biggest_achievement: str = Field(default="", max_length=10000)
    learned: str = Field(default="", max_length=10000)
    improvements: str = Field(default="", max_length=10000)


class ReviewOut(ReviewIn):
    year: int
    month: int


FIELDS = list(ReviewIn.model_fields)


@router.get("/{year}/{month}", response_model=ReviewOut)
async def get_review(
    year: int, month: int, user_id: str = Depends(current_user_id), db=Depends(get_db)
):
    """A month with no review yet returns empty fields instead of an error."""
    validate_month(year, month)
    doc = await db.monthly_reviews.find_one(
        {"user_id": user_id, "year": year, "month": month}, {"_id": 0, **{f: 1 for f in FIELDS}}
    )
    return {"year": year, "month": month, **ReviewIn().model_dump(), **(doc or {})}


@router.put("/{year}/{month}", response_model=ReviewOut)
async def save_review(
    year: int,
    month: int,
    body: ReviewIn,
    user_id: str = Depends(current_user_id),
    db=Depends(get_db),
):
    validate_month(year, month)
    now = datetime.now(timezone.utc)
    await db.monthly_reviews.update_one(
        {"user_id": user_id, "year": year, "month": month},
        {"$set": {**body.model_dump(), "updated_at": now}, "$setOnInsert": {"created_at": now}},
        upsert=True,
    )
    return {"year": year, "month": month, **body.model_dump()}


@router.delete("/{year}/{month}", status_code=204)
async def delete_review(
    year: int, month: int, user_id: str = Depends(current_user_id), db=Depends(get_db)
):
    validate_month(year, month)
    await db.monthly_reviews.delete_one({"user_id": user_id, "year": year, "month": month})

