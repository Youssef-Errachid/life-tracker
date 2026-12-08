import os

# Must be set before the app is imported so tests never touch the real database.
os.environ["MONGODB_DB"] = "life_tracker_test"

import httpx
import pytest
from fastapi.testclient import TestClient

from app.core import database
from app.core.config import settings
from app.main import app
from app.routers import auth

# Set USE_MONGOMOCK=1 to run the tests without a MongoDB server.
USE_MONGOMOCK = os.environ.get("USE_MONGOMOCK") == "1"
if USE_MONGOMOCK:
    from mongomock_motor import AsyncMongoMockClient

    database.AsyncIOMotorClient = AsyncMongoMockClient

PASSWORD = "correct horse battery"


def register(c: TestClient, email: str, password: str = PASSWORD):
    """Register and log in (the server sets the auth cookie on this client)."""
    return c.post("/api/auth/register", json={"email": email, "password": password})


@pytest.fixture
def raw_client():
    """Lifespan running, nobody logged in. Also resets the login throttle."""
    auth._failures.clear()
    if not USE_MONGOMOCK:
        from pymongo import MongoClient

        sync = MongoClient(settings.mongodb_uri)
        sync.drop_database("life_tracker_test")
    with TestClient(app) as c:  # runs the lifespan: connects and creates indexes
        yield c
    if not USE_MONGOMOCK:
        sync.drop_database("life_tracker_test")
        sync.close()


@pytest.fixture
def client(raw_client):
    """A logged-in client (the first account, so it is also the admin)."""
    assert register(raw_client, "owner@example.com").status_code == 201
    return raw_client


class Session:
    """Another logged-in user sharing the one running app and event loop.

    A second TestClient would run on a different event loop, and the Mongo
    driver is bound to the first one. So we reuse the same client and just
    swap in this session's own cookie jar around every call.
    """

    def __init__(self, base: TestClient):
        self._base = base
        self._jar = httpx.Cookies()

    def __getattr__(self, name):
        attr = getattr(self._base, name)
        if not callable(attr):
            return attr

        def call(*args, **kwargs):
            saved = self._base.cookies
            self._base.cookies = self._jar
            try:
                return attr(*args, **kwargs)
            finally:
                self._jar = self._base.cookies
                self._base.cookies = saved

        return call


@pytest.fixture
def make_client(raw_client):
    """Factory for extra sessions with their own cookies (other users)."""
    return lambda: Session(raw_client)
