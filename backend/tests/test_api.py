from tests.conftest import register
from app.core.dates import days_in_month, month_range


def test_health(client):
    assert client.get("/api/health").json() == {"status": "ok"}


def test_calendar_rules():
    assert [days_in_month(2026, m) for m in (2, 4, 12)] == [28, 30, 31]
    assert days_in_month(2028, 2) == 29
    assert days_in_month(2100, 2) == 28
    assert month_range(2028, 2) == ("2028-02-01", "2028-02-29")


# ---------- memories ----------
def test_memories_roundtrip_and_month_isolation(client):
    client.put("/api/memories/2026-12-06", json={"text": "Started React"})
    client.put("/api/memories/2026-11-30", json={"text": "Visited a library"})
    assert client.get("/api/memories?year=2026&month=12").json() == [
        {"date": "2026-12-06", "text": "Started React"}
    ]
    assert client.get("/api/memories?year=2026&month=11").json() == [
        {"date": "2026-11-30", "text": "Visited a library"}
    ]
    client.put("/api/memories/2026-12-06", json={"text": "Edited"})
    assert client.get("/api/memories?year=2026&month=12").json()[0]["text"] == "Edited"
    assert client.delete("/api/memories/2026-12-06").status_code == 204
    assert client.get("/api/memories?year=2026&month=12").json() == []


def test_memories_validate_dates(client):
    body = {"text": "x"}
    assert client.put("/api/memories/2026-02-30", json=body).status_code == 422
    assert client.put("/api/memories/2027-02-29", json=body).status_code == 422
    assert client.put("/api/memories/2028-02-29", json=body).status_code == 200
    assert client.put("/api/memories/06-12-2026", json=body).status_code == 422
    assert client.get("/api/memories?year=2026&month=13").status_code == 422


# ---------- habits ----------
def test_default_habits_seeded_once(client):
    first = [h["name"] for h in client.get("/api/habits").json()]
    second = [h["name"] for h in client.get("/api/habits").json()]
    assert first == second == ["Reading", "Programming", "Exercise", "French", "English", "Early Wake-up"]


def test_habit_crud_and_duplicates(client):
    created = client.post("/api/habits", json={"name": "Meditation"})
    assert created.status_code == 201
    hid = created.json()["id"]
    assert client.post("/api/habits", json={"name": "Meditation"}).status_code == 409
    assert client.post("/api/habits", json={"name": "   "}).status_code == 422
    assert client.patch(f"/api/habits/{hid}", json={"name": "Yoga"}).json()["name"] == "Yoga"
    assert client.delete(f"/api/habits/{hid}").status_code == 204
    assert client.delete(f"/api/habits/{hid}").status_code == 404
    assert client.delete("/api/habits/not-an-id").status_code == 404


def test_habit_records_and_cascade(client):
    hid = client.get("/api/habits").json()[0]["id"]
    for date, status in [("2026-12-01", "done"), ("2026-12-02", "missed"), ("2026-11-30", "done")]:
        assert client.put("/api/habit-records", json={"habit_id": hid, "date": date, "status": status}).status_code == 200
    dec = client.get("/api/habit-records?year=2026&month=12").json()
    assert {(r["date"], r["status"]) for r in dec} == {("2026-12-01", "done"), ("2026-12-02", "missed")}
    # back to "not recorded" removes the record (nothing is stored as a failure)
    client.put("/api/habit-records", json={"habit_id": hid, "date": "2026-12-02", "status": None})
    assert len(client.get("/api/habit-records?year=2026&month=12").json()) == 1
    bad = client.put("/api/habit-records", json={"habit_id": "0" * 24, "date": "2026-12-01", "status": "done"})
    assert bad.status_code == 404
    client.delete(f"/api/habits/{hid}")
    assert client.get("/api/habit-records?year=2026&month=12").json() == []
    assert client.get("/api/habit-records?year=2026&month=11").json() == []


# ---------- prayers ----------
def test_prayers(client):
    day = {"fajr": "on_time", "isha": "late", "sunnah": 12}
    saved = client.put("/api/prayers/2026-12-01", json=day).json()
    assert saved["fajr"] == "on_time" and saved["dhuhr"] is None and saved["sunnah"] == 12
    listed = client.get("/api/prayers?year=2026&month=12").json()
    assert len(listed) == 1 and listed[0]["isha"] == "late"
    assert client.put("/api/prayers/2026-12-01", json={"fajr": "skipped"}).status_code == 422
    assert client.put("/api/prayers/2026-12-01", json={"sunnah": -1}).status_code == 422
    client.put("/api/prayers/2026-12-01", json={})  # nothing recorded -> record removed
    assert client.get("/api/prayers?year=2026&month=12").json() == []


# ---------- sleep ----------
def test_sleep_duration_across_midnight(client):
    a = client.put("/api/sleep/2026-12-01", json={"bedtime": "23:00", "wake_time": "07:00", "sufficient": True}).json()
    b = client.put("/api/sleep/2026-12-02", json={"bedtime": "00:30", "wake_time": "07:00", "sufficient": False}).json()
    assert a["duration_minutes"] == 480 and b["duration_minutes"] == 390
    listed = client.get("/api/sleep?year=2026&month=12").json()
    assert [r["duration_minutes"] for r in listed] == [480, 390]
    assert listed[1]["sufficient"] is False


def test_sleep_validation_and_partial_records(client):
    assert client.put("/api/sleep/2026-12-01", json={"bedtime": "24:00"}).status_code == 422
    assert client.put("/api/sleep/2026-12-01", json={"bedtime": "7:00"}).status_code == 422
    only_bed = client.put("/api/sleep/2026-12-01", json={"bedtime": "23:00"}).json()
    assert only_bed["duration_minutes"] is None
    client.put("/api/sleep/2026-12-01", json={})
    assert client.get("/api/sleep?year=2026&month=12").json() == []


# ---------- water ----------
def test_water_decimals_and_clearing(client):
    assert client.put("/api/water/2026-12-01", json={"liters": 2.0}).status_code == 200
    client.put("/api/water/2026-12-02", json={"liters": 1.25})
    listed = client.get("/api/water?year=2026&month=12").json()
    assert [r["liters"] for r in listed] == [2.0, 1.25]
    assert client.put("/api/water/2026-12-01", json={"liters": -1}).status_code == 422
    client.put("/api/water/2026-12-01", json={"liters": None})
    assert len(client.get("/api/water?year=2026&month=12").json()) == 1


# ---------- monthly reviews ----------
def test_monthly_reviews(client):
    empty = client.get("/api/monthly-reviews/2026/12").json()
    assert empty["best_moment"] == "" and empty["year"] == 2026 and empty["month"] == 12
    client.put("/api/monthly-reviews/2026/12", json={"best_moment": "Finished step 12", "learned": "FastAPI"})
    assert client.get("/api/monthly-reviews/2026/12").json()["best_moment"] == "Finished step 12"
    assert client.get("/api/monthly-reviews/2026/11").json()["best_moment"] == ""
    assert client.get("/api/monthly-reviews/2026/13").status_code == 422



# ---------- habit order and archive ----------
def test_reorder_habits(client):
    ids = [h["id"] for h in client.get("/api/habits").json()]
    new = [ids[-1], *ids[:-1]]  # last habit moves to the front
    assert client.put("/api/habits/order", json={"ids": new}).status_code == 204
    assert [h["id"] for h in client.get("/api/habits").json()] == new


def test_reorder_rejects_bad_ids(client):
    ids = [h["id"] for h in client.get("/api/habits").json()]
    assert client.put("/api/habits/order", json={"ids": [ids[0], ids[0]]}).status_code == 422
    assert client.put("/api/habits/order", json={"ids": ["64b7f0f0f0f0f0f0f0f0f0f0"]}).status_code == 404
    assert client.put("/api/habits/order", json={"ids": []}).status_code == 422


def test_cannot_reorder_or_archive_other_users_habits(client, make_client):
    mine = client.get("/api/habits").json()[0]["id"]
    other = make_client()
    register(other, "someone@example.com")
    assert other.put("/api/habits/order", json={"ids": [mine]}).status_code == 404
    assert other.patch(f"/api/habits/{mine}/archive", json={"archived": True}).status_code == 404


def test_archive_hides_habit_but_keeps_history(client):
    habits = client.get("/api/habits").json()
    victim = habits[0]["id"]
    client.put("/api/habit-records", json={"habit_id": victim, "date": "2026-12-01", "status": "done"})

    r = client.patch(f"/api/habits/{victim}/archive", json={"archived": True})
    assert r.status_code == 200 and r.json()["archived"] is True
    assert victim not in [h["id"] for h in client.get("/api/habits").json()]
    shown = client.get("/api/habits?include_archived=true").json()
    assert victim in [h["id"] for h in shown]
    # history is untouched and the habit can come back
    recs = client.get("/api/habit-records?year=2026&month=12").json()
    assert any(x["habit_id"] == victim for x in recs)
    stats = client.get("/api/stats/year?year=2026&today=2026-12-03").json()
    assert victim not in [h["id"] for h in stats["habits"]]
    client.patch(f"/api/habits/{victim}/archive", json={"archived": False})
    assert victim in [h["id"] for h in client.get("/api/habits").json()]


def test_reorder_keeps_archived_after_listed(client):
    ids = [h["id"] for h in client.get("/api/habits").json()]
    client.patch(f"/api/habits/{ids[0]}/archive", json={"archived": True})
    active = ids[1:][::-1]
    client.put("/api/habits/order", json={"ids": active})
    assert [h["id"] for h in client.get("/api/habits?include_archived=true").json()] == [*active, ids[0]]


def test_new_habit_may_not_reuse_archived_name(client):
    h = client.get("/api/habits").json()[0]
    client.patch(f"/api/habits/{h['id']}/archive", json={"archived": True})
    r = client.post("/api/habits", json={"name": h["name"]})
    assert r.status_code == 409 and "archived" in r.json()["detail"]
