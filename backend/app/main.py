from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.core import database
from app.core.config import settings
from app.routers import (
    admin,
    auth,
    export,
    habit_records,
    habits,
    memories,
    monthly_reviews,
    prayers,
    sleep,
    stats,
    water,
)


@asynccontextmanager
async def lifespan(_: FastAPI):
    await database.connect()
    yield
    await database.disconnect()


app = FastAPI(title="My Life Tracker API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in settings.cors_origins.split(",")],
    allow_credentials=True,  # the auth cookie must be allowed on cross-origin requests
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(admin.router)
app.include_router(memories.router)
app.include_router(habits.router)
app.include_router(habit_records.router)
app.include_router(prayers.router)
app.include_router(sleep.router)
app.include_router(water.router)
app.include_router(monthly_reviews.router)
app.include_router(stats.router)
app.include_router(export.router)


@app.get("/api/health")
async def health():
    """Healthy only if MongoDB answers, so a dead database is visible to monitors."""
    try:
        await database.get_db().command("ping")
    except Exception:
        return JSONResponse({"status": "error", "database": "unreachable"}, status_code=503)
    return {"status": "ok"}

