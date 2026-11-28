# Phase 12 changes

## Buses: smoother and live
- New engine `frontend/src/lib/busSim.ts`. Each bus is placed from the route's own timetable (`arrival_offset_minutes`, headway, first/last departure), stands ~24 s at every stop, then eases to the next one. It moves every frame instead of jumping every 5 s.
- Real GPS (`/api/buses/live`) still wins automatically when a feed exists (polled every 8 s and glided smoothly).
- `/api/map/routes` now also returns headway, first/last departure and per-stop distance/offset (backend `app/api/map.py`).

## Clear "which bus is coming / which one left"
- Tap a bus on the map: a card shows "Next stop in N min", every upcoming stop with minutes and clock time, a bell to be alerted at that stop, Follow bus, and Only this route.
- Stop sheets and the Home box now show two groups: coming to this stop (minutes, stops away, or when it leaves the terminal) and just left (N min ago). Reminders still work on each arrival.
- Outside service hours the app says when service runs and falls back to the server timetable list.

## Calmer UI
- Home: one hero line, one search card, four quiet action tiles, one stop card. No amber blocks or staggered animations.
- Same features as before; nothing removed.

## First-visit tour and cookies
- Auto tour (7 steps, Next / Back / Skip, Esc to skip, works in English, Urdu and Roman Urdu). `Settings > Cookies` can replay it.
- Cookie banner slides up from the bottom 2 minutes after the tour ends or is skipped, then slides down after Accept or Reject. Reject only stops "recent trips" being remembered; language, theme, login and favourites are essential and always kept.

## Tests
- `npm test` includes new `src/lib/busSim.test.ts`.
