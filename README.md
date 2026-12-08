# My Life Tracker

A digital A4 squared-notebook: daily memories, habits, prayers, sleep, water and monthly highlights.

- `backend/`  FastAPI + MongoDB (Motor)
- `frontend/` React + Tailwind + Lucide + Recharts (Vite)

## Requirements
Node 18+, Python 3.11+, and MongoDB running on `localhost:27017`.

## Run the backend
```
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
uvicorn app.main:app --reload
```
API docs: http://localhost:8000/docs

Set `JWT_SECRET` in `backend/.env` (`openssl rand -hex 32`) and `COOKIE_SECURE=true` behind HTTPS.

## Accounts and roles
- Register and log in from the app. The session is a JWT in an httpOnly cookie (7 days).
- The **first** account becomes `admin` and adopts any data saved before auth existed. Later accounts are `user`.
- Every record is scoped to its owner. Admin-only API: `GET /api/admin/users`, `PATCH|DELETE /api/admin/users/{id}` (see `/docs`).

## Features
- **Autosave:** notes and highlights save about 1 second after you stop typing, when you leave a field, and when you switch page or month. Closing the tab with unsaved text shows a warning.
- **Overview tab:** a year heatmap of habits done, completion and streaks per habit, and monthly charts for prayers, water and sleep.
- **Backup:** the download button in the header exports all your data as JSON (`GET /api/export`).
- **Sessions:** changing your password signs out every other device. `GET /api/health` also checks the database.

## Run the frontend
```
cd frontend
npm install
npm run dev
```
Open http://localhost:5173

## Tests
```
# frontend (date and sleep logic, no server needed)
cd frontend && npm test

# backend (needs MongoDB; uses a separate database called life_tracker_test)
cd backend && source .venv/bin/activate
pip install -r requirements-dev.txt
pytest

# no MongoDB installed? run the same tests against an in-memory stand-in
USE_MONGOMOCK=1 pytest
```


## Managing habits

Under the habit table, **Manage habits** lets you reorder habits (up/down buttons, touch friendly) and archive them. Archived habits disappear from the table and the yearly overview but keep all their history; restore them any time. A new habit cannot reuse the name of an archived one.

## Look and feel

Icons come from [Lucide](https://lucide.dev) (one icon per section, defined in `frontend/src/utils/sections.js`). Animations use [GSAP](https://gsap.com) and all go through `frontend/src/utils/motion.js`, which turns them off for users who set "reduce motion" in their operating system.
