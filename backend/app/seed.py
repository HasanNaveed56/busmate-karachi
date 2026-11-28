"""Loads the bundled Karachi People's Bus + EV Bus data (app/data/seed_data.json).
Runs automatically on API startup when the routes table is empty, or manually:  python -m app.seed
Existing data is never overwritten. Stop coordinates are approximate (see tools/build_seed.py)."""
import json
from datetime import time
from pathlib import Path
from sqlalchemy import func, select
from app.database import Base, SessionLocal, engine
from app.models import Fare, Route, RouteStop, ServiceCalendar, Stop

DATA = Path(__file__).parent / "data" / "seed_data.json"
SRC = "People's Bus / EV Bus route list; Think Transportation map (public)"

def _t(s: str) -> time:
    h, m = map(int, s.split(":"))
    return time(h, m)

def seed(force: bool = False) -> int:
    d = json.loads(DATA.read_text(encoding="utf-8"))
    with SessionLocal() as db:
        if not force and (db.scalar(select(func.count()).select_from(Route)) or 0) > 0:
            return 0
        cal = db.scalar(select(ServiceCalendar).where(ServiceCalendar.service_name == "Daily"))
        if not cal:
            cal = ServiceCalendar(service_name="Daily", monday=True, tuesday=True, wednesday=True, thursday=True,
                                  friday=True, saturday=True, sunday=True, is_active=True)
            db.add(cal); db.flush()
        stops = {s.stop_code: s for s in db.scalars(select(Stop))}
        for s in d["stops"]:
            if s["stop_code"] not in stops:
                stops[s["stop_code"]] = Stop(**s); db.add(stops[s["stop_code"]])
        db.flush()
        routes = {}
        for r in d["routes"]:
            r = {k: v for k, v in r.items() if k != "note"}
            routes[r["route_code"]] = Route(**r, headway_minutes=d["headway_minutes"], first_departure_time=_t(d["first_departure"]),
                                            last_departure_time=_t(d["last_departure"]), frequency_calendar_id=cal.id)
            db.add(routes[r["route_code"]])
        db.flush()
        for rs in d["route_stops"]:
            db.add(RouteStop(route_id=routes[rs["route_code"]].id, stop_id=stops[rs["stop_code"]].id, stop_sequence=rs["stop_sequence"],
                             distance_from_origin_km=rs["distance_from_origin_km"], arrival_offset_minutes=rs["arrival_offset_minutes"]))
        for r in routes.values():
            for f in d["fares"]:
                db.add(Fare(route_id=r.id, fare_type=f["fare_type"], amount=f["amount"], currency="PKR", verified=True, data_source=SRC))
        db.commit()
        return len(routes)

if __name__ == "__main__":
    Base.metadata.create_all(engine, checkfirst=True)
    n = seed()
    print(f"Seeded {n} routes." if n else "Routes already exist - nothing to do. (Use `python -c \"from app.seed import seed; seed(True)\"` to force.)")
