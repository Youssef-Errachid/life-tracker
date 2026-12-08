import pytest

from app.core.streaks import streaks
from tests.conftest import PASSWORD, register


# ---------- streak maths (pure) ----------
def test_streaks_current_and_best():
    done = {"2026-12-01", "2026-12-02", "2026-12-03", "2026-12-05", "2026-12-06"}
    assert streaks(done, "2026-12-06") == (2, 3)
    assert streaks(done, "2026-12-07") == (2, 3)  # today still open: yesterday keeps it alive
    assert streaks(done, "2026-12-08") == (0, 3)  # a whole day missed: streak is over
    assert streaks(set(), "2026-12-06") == (0, 0)
    assert streaks({"2026-12-05"}, "2026-12-06", {"2026-12-06"}) == (0, 1)  # today marked missed


def test_streak_runs_across_new_year_and_leap_day():
    assert streaks({"2026-12-31", "2027-01-01", "2027-01-02"}, "2027-01-02") == (3, 3)
    assert streaks({"2028-02-28", "2028-02-29", "2028-03-01"}, "2028-03-01") == (3, 3)


# ---------- stats endpoint ----------
def test_year_stats(client):
    habits = client.get("/api/habits").json()
    a, b = habits[0]["id"], habits[1]["id"]
    for d in ("2026-12-01", "2026-12-02", "2026-12-03"):
        client.put("/api/habit-records", json={"habit_id": a, "date": d, "status": "done"})
    client.put("/api/habit-records", json={"habit_id": b, "date": "2026-12-02", "status": "done"})
    client.put("/api/habit-records", json={"habit_id": b, "date": "2026-12-03", "status": "missed"})
    client.put("/api/habit-records", json={"habit_id": a, "date": "2025-12-31", "status": "done"})
    client.put("/api/prayers/2026-12-01", json={"fajr": "on_time", "dhuhr": "late", "isha": "on_time"})
    client.put("/api/water/2026-12-01", json={"liters": 2})
    client.put("/api/water/2026-12-02", json={"liters": 1})
    client.put("/api/sleep/2026-12-01", json={"bedtime": "23:00", "wake_time": "07:00", "sufficient": True})

    s = client.get("/api/stats/year?year=2026&today=2026-12-03").json()
    first = next(h for h in s["habits"] if h["id"] == a)
    second = next(h for h in s["habits"] if h["id"] == b)
    assert (first["done"], first["total"], first["current_streak"], first["best_streak"]) == (3, 3, 3, 3)
    assert (second["done"], second["total"], second["current_streak"]) == (1, 2, 0)  # missed today ends it
    assert s["heatmap"] == {"2026-12-01": 1, "2026-12-02": 2, "2026-12-03": 1}  # 2025 not included
    dec = s["months"][11]
    assert (dec["prayers_on_time"], dec["prayers_late"]) == (2, 1)
    assert (dec["water_total"], dec["water_avg"]) == (3.0, 1.5)
    assert (dec["sleep_avg_minutes"], dec["sleep_sufficient"]) == (480.0, 1)
    assert s["months"][0]["water_avg"] is None and len(s["months"]) == 12


def test_stats_validation_and_isolation(client, make_client):
    assert client.get("/api/stats/year?year=1800").status_code == 422
    assert client.get("/api/stats/year?year=2026&today=nope").status_code == 422
    other = make_client()
    register(other, "other@example.com")
    client.put("/api/water/2026-12-01", json={"liters": 2})
    assert other.get("/api/stats/year?year=2026").json()["months"][11]["water_total"] == 0


# ---------- export ----------
def test_export_contains_only_my_data(client, make_client):
    client.put("/api/memories/2026-12-01", json={"text": "hello"})
    client.put("/api/water/2026-12-01", json={"liters": 1.5})
    client.put("/api/monthly-reviews/2026/12", json={"best_moment": "shipping"})
    other = make_client()
    register(other, "other@example.com")
    other.put("/api/memories/2026-12-01", json={"text": "secret"})

    res = client.get("/api/export")
    assert res.status_code == 200
    assert "attachment" in res.headers["content-disposition"]
    data = res.json()
    assert data["account"] == {"email": "owner@example.com"}
    assert data["memories"] == [{"date": "2026-12-01", "text": "hello"}]
    assert data["water"] == [{"date": "2026-12-01", "liters": 1.5}]
    assert data["monthly_reviews"][0]["best_moment"] == "shipping"
    assert "secret" not in res.text and "user_id" not in res.text and "password" not in res.text


def test_export_and_stats_need_login(raw_client):
    assert raw_client.get("/api/export").status_code == 401
    assert raw_client.get("/api/stats/year?year=2026").status_code == 401


# ---------- health + session revocation ----------
def test_health_checks_database(raw_client):
    assert raw_client.get("/api/health").json() == {"status": "ok"}


def test_password_change_signs_out_other_devices(client, make_client):
    other_device = make_client()
    assert other_device.post("/api/auth/login", json={"email": "owner@example.com", "password": PASSWORD}).status_code == 200
    assert other_device.get("/api/habits").status_code == 200
    new = "brand new pass"
    assert client.post("/api/auth/change-password", json={"current_password": PASSWORD, "new_password": new}).status_code == 204
    assert client.get("/api/habits").status_code == 200  # the device that changed it stays in
    assert other_device.get("/api/habits").status_code == 401  # every other session is out
