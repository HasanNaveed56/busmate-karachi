# Phase 13 changes — mobile map page + live buses

## Mobile map fixes
- The map now fits the screen exactly (`.map-h` in `index.css`, uses `dvh` and the real header height) and stops above the floating bottom bar, so nothing is hidden behind it and the page no longer scrolls under the map. This was why the "Where to?" button and bottom controls went missing.
- "Where to?" starts **closed**. Closed = one small pill (shows the chosen destination once there is one). Open = compact card. It folds away again after Find Route / picking on map.
- Route list is now a bottom sheet (about 2/3 of the screen) with its own scrolling, search box, All / None / Red / EV chips and a Done button. On desktop it is a card on the right.
- Bus card is fixed above the bottom bar (before, on phones it was positioned against the page and could be off-screen).

## Route lines are back
- All route lines are drawn by default. Use the layers button to narrow down. Stop dots appear when zoomed in (or when only 1–2 routes are chosen) so the map stays readable.

## Live buses
- New **Live buses** chip (top right, pulsing dot + number of buses). Tap it for the list: every bus with route badge, direction, next stop and minutes. Tap a row to jump to that bus.
- The sheet says plainly whether positions are **GPS** or **timetable estimates**.
- Real GPS: `POST /api/buses/gps` (header `X-Tracker-Key`, value from env `TRACKER_API_KEY`; empty = off). Driver phones open `/driver`, enter key + bus number + route, tap Start: location is sent every 5 s. `GET /api/buses/live` then returns it and the map switches from estimates to real positions on its own. Fixes older than 2 min are never shown; coordinates outside Karachi are rejected.

## Files
Frontend: `MapPage.tsx`, `RoutePanel.tsx`, `LiveBuses.tsx` (new), `WhereToCard.tsx`, `BusCard.tsx`, `Driver.tsx` (new), `App.tsx`, `api.ts`, `strings.ts`, `index.css`.
Backend: `api/map.py`, `config.py`, `main.py`, `.env.example`.
