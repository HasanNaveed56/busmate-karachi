import logging
import re
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text
from app.api import admin, auth, favorites, journey, map as map_api, routes, stops, timetables
from app.config import settings
from app.database import Base, engine

log = logging.getLogger("busmate")
app = FastAPI(title="BusMate Karachi API", version="2.0")
app.add_middleware(CORSMiddleware, allow_origins=settings.cors_list, allow_methods=["GET", "POST", "DELETE"],
                   allow_headers=["Content-Type", "X-Admin-Key", "X-Tracker-Key", "Authorization"])
app.add_middleware(GZipMiddleware, minimum_size=800)   # route/stop lists compress ~5x: much faster on mobile data

# Data that only changes when the timetable is re-imported may be cached by the browser for a few minutes.
# Live things (arrivals, nearby, journeys, buses, favorites, auth) are deliberately not in this list.
_CACHEABLE = re.compile(r"^/api/(routes(/\d+(/stops|/fare)?)?|stops(/\d+(/routes)?)?|map/routes)$")
@app.middleware("http")
async def cache_static(request: Request, call_next):
    resp = await call_next(request)
    if request.method == "GET" and resp.status_code == 200 and _CACHEABLE.match(request.url.path):
        resp.headers.setdefault("Cache-Control", "public, max-age=300")
    return resp

@app.on_event("startup")
def seed_if_empty():
    """Make the app usable out of the box: create missing tables and load the bundled Karachi bus data once."""
    try:
        import app.models  # noqa: F401  (register tables)
        from app.seed import seed
        Base.metadata.create_all(engine, checkfirst=True)
        n = seed()
        if n:
            log.info("Seeded %s bus routes", n)
    except Exception:
        log.exception("Auto-seed failed - run `python -m app.seed` manually and check DATABASE_URL")

for r in (routes.router, stops.router, timetables.router, admin.router, auth.router, map_api.router, journey.router, favorites.router):
    app.include_router(r)

@app.exception_handler(Exception)
async def unhandled(_: Request, exc: Exception):
    log.exception("Unhandled error")  # details stay in logs, never in the response
    return JSONResponse({"detail": "Internal server error"}, status_code=500)

@app.get("/")
def root():
    return {"name": "BusMate Karachi API", "status": "running", "version": "2.0"}

@app.get("/health")
def health():
    return {"status": "ok"}

@app.get("/health/db")
def health_db():
    try:
        with engine.connect() as c:
            c.execute(text("SELECT 1"))
        return {"database": "ok"}
    except Exception:
        return JSONResponse({"database": "unavailable"}, status_code=503)
