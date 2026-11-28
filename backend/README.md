# BusMate Karachi — Backend (Phase 2)
## Windows setup (PowerShell)
1. Install **MySQL Server 8** (MySQL Installer) and note the root password.
2. In MySQL Workbench run:
       CREATE DATABASE busmate_karachi CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
3. `cd backend`, then `copy .env.example .env` and edit DATABASE_URL (user:password) and ADMIN_API_KEY.
4. `python -m venv .venv` ; `.venv\Scripts\Activate.ps1` ; `pip install -r requirements.txt`
5. Create and apply migrations (run this once yourself, it reads your real MySQL):
       alembic revision --autogenerate -m "initial schema"
       alembic upgrade head          # roll back: alembic downgrade -1
6. `uvicorn app.main:app --reload` then open http://localhost:8000/docs
7. Frontend (project root): `copy .env.example .env`, `npm install`, `npm run dev`
## Importing verified data (Swagger: Authorize not needed, add header X-Admin-Key)
Order: stops -> routes -> route-stops. Use `?dry_run=true` first. Templates are in `templates/`.
Imports are all-or-nothing and never overwrite existing records.
## Tests
`pytest` (uses in-memory SQLite, no MySQL needed).

## Phase 4 update
The `users` table now has a `username` column (email is optional). If you already applied the first migration run:
    alembic revision --autogenerate -m "add username to users"
    alembic upgrade head
Set APP_SECRET_KEY in .env (long random text); accounts are disabled without it.

## Phase 5 — data now included (routes work out of the box)
The empty database was why the app said "No verified routes". The bundled Karachi data
(`app/data/seed_data.json`: 15 People's Bus + EV Bus routes, ~160 stops, fares PKR 80 / 120) is now loaded
automatically the first time the API starts (tables are created if missing). Manual option:

    python -m app.seed

Quick start without MySQL: set `DATABASE_URL=sqlite:///./busmate.db` in `.env`.
Notes: stop COORDINATES are approximate (placed from the route map) and arrival offsets / headway (15 min, 07:00–22:00)
are estimates from public sources — replace with surveyed/official data via the admin import
(`templates/karachi/*` are import-ready copies of the same data). Regenerate with `python tools/build_seed.py`.

## Phase 6 — estimated live buses
`GET /api/buses/estimated[?route_id=]` returns where buses should be right now (headway 15 min, 07:00–22:00, 18 km/h along the
route distances, both directions). It is schedule-based, NOT GPS, and the map labels it that way. When a real GPS feed
exists, `/api/buses/live` is used automatically instead.

## Phase 7 — journey planner
`GET /api/journey?from_stop=<id>&to_stop=<id>` returns up to 5 options: direct routes first, then one-change trips (only when no
forward direct bus exists or the change is faster). Each leg has board/alight stop, stops in between, km, ride minutes and fare
(tier from the route's fare rows: "Up to 15 km" / "Above 15 km"). Transfer wait = half the 2nd route's headway.
Limits: data is one-direction only, so return legs are assumed (`estimated: true`); no walking between stops; max one change.
Tests: `pytest` (22 pass). Frontend: `npm run build` and `npm test` both pass.

## Phase 8 — favorites
Needs sign-in (Bearer token). `GET /api/favorites` -> `{routes, stops}`; `POST|DELETE /api/favorites/routes/{id}` and `/stops/{id}`.
Adding twice or removing twice is safe; each user only sees their own. CORS now also allows DELETE.
The tables already exist in the initial Alembic migration, so no new migration is needed.
Frontend: heart on route cards (Routes), on the From stop (Home), and a Favorites page with next buses for saved stops.
Tests: `pytest` (25 pass). `npm run build` and `npm test` pass.

## Phase 9 — stop page
Frontend route `/stops/:id`: stop name, heart, next buses (live countdown), every route that stops there with headway/hours, map link.
Stop names on the Routes page and Favorites link to it. No new backend endpoint (uses `/api/stops/{id}`, `/routes`, `/arrivals`). `pytest`: 26 pass.

## Phase 10 — settings, languages, reminders, trip alerts, PWA
- **Settings** (gear in the header, `/settings`): language (English / اردو / Roman Urdu), reminder lead time (2/5/10 min), arrival distance
  (250/400/700 m), sound + volume, vibration, notification permission + test, text size, my reminders, install app, clear recent trips.
- **Languages:** all screen text is in `frontend/src/lib/strings.ts` as [English, Urdu, Roman Urdu]. Urdu switches the page to right-to-left.
  Route names, stop names and server messages (e.g. wrong password) come from the data and stay in English.
- **Bus reminder:** the bell on any next-bus row. Rings (sound + vibration + notification) N minutes before the scheduled arrival.
- **Trip alerts:** "Alert me when I reach my stop" on a journey option or a stop page. Uses the phone GPS; "ting-ting" chime, vibration and
  notification when you are near the change stop and the final stop. The screen is kept awake while it runs.
- **PWA:** `public/manifest.webmanifest`, `public/sw.js`, icons. Works offline for the app screen, routes/stops you opened and map tiles you viewed.
- **Also:** recent trips on Home, share a journey, pages load on demand, API responses gzip-compressed and static data cached 5 min.
- New API field: journey legs now include `alight_lat` / `alight_lng`.
Tests: `pytest` 28 pass, `npm test` 9 pass, `npm run build` ok.
Limits: alerts need the page open (installed app is best); live arrivals, journeys, login and favorites need internet.

## Phase 11 — new Map page
- **Where to? card:** departure / destination search, blue dot = "use my current location", **Map** pill = tap the map to pick the nearest stop, **Find Route** = the journey planner. The best option's routes and buses are then shown on the map.
- **Layers button → Bus Routes panel:** Select All, R-routes (numbered order) and EV routes in two separate lists with their own select-all, a colour dot per route, "Show buses" switch, "x of 15 routes visible".
- Only ticked routes are drawn, and only their buses (live GPS if a feed exists, else timetable estimates), each route in its own colour.
- Fixed: bottom sheets were drawn under the bottom navigation bar.
Tests: `npm test` 11 pass, `pytest` 28 pass.
