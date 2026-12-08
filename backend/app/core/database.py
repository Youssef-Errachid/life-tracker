from motor.motor_asyncio import AsyncIOMotorClient, AsyncIOMotorDatabase
from pymongo import ASCENDING

from app.core.config import settings

_client: AsyncIOMotorClient | None = None

# Every collection that stores per-user data (used for migration and account deletion).
USER_DATA_COLLECTIONS = (
    "daily_entries",
    "prayer_records",
    "sleep_records",
    "water_records",
    "habit_records",
    "habits",
    "monthly_reviews",
)


def get_db() -> AsyncIOMotorDatabase:
    return _client[settings.mongodb_db]


async def connect() -> None:
    global _client
    _client = AsyncIOMotorClient(settings.mongodb_uri)
    await _client.admin.command("ping")
    await create_indexes(get_db())


async def disconnect() -> None:
    if _client:
        _client.close()


async def create_indexes(db: AsyncIOMotorDatabase) -> None:
    """One record per user per date (or per month for reviews / per habit per date)."""
    u, d = ("user_id", ASCENDING), ("date", ASCENDING)
    await db.users.create_index("email", unique=True, sparse=True)
    await db.daily_entries.create_index([u, d], unique=True)
    await db.prayer_records.create_index([u, d], unique=True)
    await db.sleep_records.create_index([u, d], unique=True)
    await db.water_records.create_index([u, d], unique=True)
    await db.habit_records.create_index([u, ("habit_id", ASCENDING), d], unique=True)
    await db.habits.create_index([u, ("order", ASCENDING)])
    await db.habits.create_index([u, ("name", ASCENDING)], unique=True)
    await db.monthly_reviews.create_index(
        [u, ("year", ASCENDING), ("month", ASCENDING)], unique=True
    )

