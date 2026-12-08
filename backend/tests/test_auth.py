import pytest

from app.core.security import create_access_token
from app.routers import auth
from tests.conftest import PASSWORD, register

PROTECTED = [
    ("get", "/api/memories?year=2026&month=12"),
    ("put", "/api/memories/2026-12-01"),
    ("get", "/api/habits"),
    ("post", "/api/habits"),
    ("get", "/api/habit-records?year=2026&month=12"),
    ("get", "/api/prayers?year=2026&month=12"),
    ("get", "/api/sleep?year=2026&month=12"),
    ("get", "/api/water?year=2026&month=12"),
    ("get", "/api/monthly-reviews/2026/12"),
    ("get", "/api/auth/me"),
    ("get", "/api/admin/users"),
]


# ---------- registration ----------
def test_register_logs_in_and_hides_password(raw_client):
    res = register(raw_client, "  Mouad@Example.COM ")
    assert res.status_code == 201
    body = res.json()
    assert body["email"] == "mouad@example.com" and body["role"] == "admin"
    assert "password" not in str(body).lower()
    assert "httponly" in res.headers["set-cookie"].lower()
    assert raw_client.get("/api/auth/me").json()["email"] == "mouad@example.com"


def test_register_validation_and_duplicates(raw_client):
    assert register(raw_client, "not-an-email").status_code == 422
    assert register(raw_client, "a@b.co", "short").status_code == 422
    assert register(raw_client, "a@b.co", "x" * 73).status_code == 422
    assert register(raw_client, "a@b.co").status_code == 201
    assert register(raw_client, "A@B.co").status_code == 409  # emails are case-insensitive


def test_only_first_account_is_admin(raw_client, make_client):
    assert register(raw_client, "first@example.com").json()["role"] == "admin"
    other = make_client()
    assert register(other, "second@example.com").json()["role"] == "user"


# ---------- login / logout ----------
def test_login_logout_flow(raw_client, make_client):
    register(raw_client, "u@example.com")
    c = make_client()
    assert c.post("/api/auth/login", json={"email": "u@example.com", "password": "wrong-password"}).status_code == 401
    assert c.post("/api/auth/login", json={"email": "nobody@example.com", "password": PASSWORD}).status_code == 401
    assert c.get("/api/auth/me").status_code == 401
    assert c.post("/api/auth/login", json={"email": "U@example.com", "password": PASSWORD}).status_code == 200
    assert c.get("/api/auth/me").json()["email"] == "u@example.com"
    assert c.post("/api/auth/logout").status_code == 204
    assert c.get("/api/auth/me").status_code == 401


def test_login_is_throttled_after_repeated_failures(raw_client, make_client):
    register(raw_client, "u@example.com")
    c = make_client()
    bad = {"email": "u@example.com", "password": "wrong-password"}
    for _ in range(auth.MAX_FAILURES):
        assert c.post("/api/auth/login", json=bad).status_code == 401
    assert c.post("/api/auth/login", json=bad).status_code == 429
    # even the right password is refused while throttled
    assert c.post("/api/auth/login", json={"email": "u@example.com", "password": PASSWORD}).status_code == 429


def test_change_password(client, make_client):
    wrong = client.post("/api/auth/change-password", json={"current_password": "nope-nope", "new_password": "brand new pass"})
    assert wrong.status_code == 400
    ok = client.post("/api/auth/change-password", json={"current_password": PASSWORD, "new_password": "brand new pass"})
    assert ok.status_code == 204
    c = make_client()
    assert c.post("/api/auth/login", json={"email": "owner@example.com", "password": PASSWORD}).status_code == 401
    assert c.post("/api/auth/login", json={"email": "owner@example.com", "password": "brand new pass"}).status_code == 200


# ---------- authentication on every route ----------
@pytest.mark.parametrize("method,path", PROTECTED)
def test_routes_require_login(raw_client, method, path):
    assert getattr(raw_client, method)(path, **({"json": {}} if method in ("put", "post") else {})).status_code == 401


def test_bad_tokens_are_rejected(raw_client, make_client):
    register(raw_client, "u@example.com")
    c = make_client()
    assert c.get("/api/habits", headers={"Authorization": "Bearer garbage"}).status_code == 401
    forged = create_access_token("someone-who-does-not-exist")
    assert c.get("/api/habits", headers={"Authorization": f"Bearer {forged}"}).status_code == 401
    real = raw_client.cookies.get("access_token")
    assert c.get("/api/habits", headers={"Authorization": f"Bearer {real}"}).status_code == 200


# ---------- data isolation (ownership) ----------
def test_users_cannot_see_or_touch_each_others_data(client, make_client):
    other = make_client()
    register(other, "other@example.com")

    client.put("/api/memories/2026-12-01", json={"text": "mine"})
    client.put("/api/water/2026-12-01", json={"liters": 2})
    mine = client.post("/api/habits", json={"name": "Meditation"}).json()["id"]
    client.put("/api/habit-records", json={"habit_id": mine, "date": "2026-12-01", "status": "done"})

    assert other.get("/api/memories?year=2026&month=12").json() == []
    assert other.get("/api/water?year=2026&month=12").json() == []
    assert "Meditation" not in [h["name"] for h in other.get("/api/habits").json()]
    assert other.get("/api/habit-records?year=2026&month=12").json() == []
    # another user's habit id behaves as "not found" for every write
    assert other.patch(f"/api/habits/{mine}", json={"name": "Hacked"}).status_code == 404
    assert other.delete(f"/api/habits/{mine}").status_code == 404
    rec = {"habit_id": mine, "date": "2026-12-02", "status": "done"}
    assert other.put("/api/habit-records", json=rec).status_code == 404
    # ...and their own data is untouched
    assert client.get("/api/memories?year=2026&month=12").json()[0]["text"] == "mine"
    assert any(h["name"] == "Meditation" for h in client.get("/api/habits").json())


# ---------- authorization (roles) ----------
def test_admin_endpoints_are_admin_only(client, make_client):
    user = make_client()
    uid = register(user, "user@example.com").json()["id"]
    assert user.get("/api/admin/users").status_code == 403
    assert user.patch(f"/api/admin/users/{uid}", json={"role": "admin"}).status_code == 403
    assert user.delete(f"/api/admin/users/{uid}").status_code == 403
    emails = [u["email"] for u in client.get("/api/admin/users").json()]
    assert emails == ["owner@example.com", "user@example.com"]


def test_admin_can_promote_disable_and_delete(client, make_client):
    user = make_client()
    uid = register(user, "user@example.com").json()["id"]
    user.put("/api/water/2026-12-01", json={"liters": 1.5})

    assert client.patch(f"/api/admin/users/{uid}", json={"role": "wizard"}).status_code == 422
    assert client.patch(f"/api/admin/users/{uid}", json={"role": "admin"}).json()["role"] == "admin"
    assert user.get("/api/admin/users").status_code == 200  # takes effect immediately
    assert client.patch(f"/api/admin/users/{uid}", json={"role": "user", "is_active": False}).status_code == 200
    assert user.get("/api/habits").status_code == 401  # disabled accounts are locked out at once
    assert user.post("/api/auth/login", json={"email": "user@example.com", "password": PASSWORD}).status_code == 401

    assert client.delete(f"/api/admin/users/{uid}").status_code == 204
    assert client.delete(f"/api/admin/users/{uid}").status_code == 404
    assert [u["email"] for u in client.get("/api/admin/users").json()] == ["owner@example.com"]


def test_admin_cannot_demote_or_delete_self(client):
    me = client.get("/api/auth/me").json()["id"]
    assert client.patch(f"/api/admin/users/{me}", json={"role": "user"}).status_code == 400
    assert client.delete(f"/api/admin/users/{me}").status_code == 400


# ---------- upgrading an existing single-user install ----------
def test_first_account_adopts_pre_auth_data(raw_client):
    from app.core.database import get_db

    async def seed():
        db = get_db()
        await db.daily_entries.insert_one({"user_id": "default", "date": "2026-12-01", "text": "old note"})
        await db.habits.insert_one({"user_id": "default", "name": "Reading", "order": 0})
        await db.users.insert_one({"_id": "default", "habits_seeded": True})

    raw_client.portal.call(seed)  # runs in the app's own event loop
    register(raw_client, "owner@example.com")
    assert raw_client.get("/api/memories?year=2026&month=12").json() == [{"date": "2026-12-01", "text": "old note"}]
    habits = [h["name"] for h in raw_client.get("/api/habits").json()]
    assert habits == ["Reading"]  # default habits are not re-seeded on top of the adopted ones
