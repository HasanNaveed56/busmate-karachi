# BusMate Karachi — Phase 1
Run (Windows PowerShell, Node 18+ required):
    npm install
    npm run dev
    npm test
Transit data lives in src/data/transit.json and is intentionally EMPTY until verified
routes/timetables from SMTA or operators are imported. The arrival engine (src/lib/arrivals.ts)
returns "Arrival estimate unavailable" when no data exists, and never labels schedule data as live GPS.

## Phase 4 update
Run `npm install` once (adds leaflet) before `npm run dev`.

## Phase 5
Routes page: bus-type dropdown, route cards with "See more" (full stop list from start to end, fare, map link).
Nearby stops widen the search radius (1.5 → 5 → 15 km) so you always get the closest stops.
Start the backend first (it seeds the routes automatically), then `npm run dev`.
