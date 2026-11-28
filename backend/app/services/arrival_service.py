"""Python port of src/lib/arrivals.ts — same rules, compatible output (timetable | frequency | unavailable)."""
from dataclasses import dataclass
from datetime import date, datetime, time, timedelta
from math import ceil
from typing import Callable
from zoneinfo import ZoneInfo
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.models import Route, RouteStop, ScheduledTrip, ServiceCalendar, Stop, Timetable

KHI = ZoneInfo("Asia/Karachi")

@dataclass
class Service:
    runs_on: Callable[[date], bool]
    stop_offset_min: int = 0
    departures: list[int] | None = None   # minutes after service-date midnight; may exceed 1440 (past midnight)
    first: int | None = None
    last: int | None = None
    headway: int | None = None

@dataclass
class Arrival:
    at: datetime | None
    minutes: int | None
    source: str
    label: str

def _none(label: str) -> list[Arrival]:
    return [Arrival(None, None, "unavailable", label)]

def next_arrivals(s: Service | None, now: datetime, count: int = 3) -> list[Arrival]:
    if s is None:
        return _none("Arrival estimate unavailable")
    if s.departures:
        deps, source = sorted(s.departures), "timetable"
    elif s.headway and s.headway > 0 and s.first is not None and s.last is not None and s.last >= s.first:
        deps, source = list(range(s.first, s.last + 1, s.headway)), "frequency"
    else:
        return _none("Arrival estimate unavailable")
    now = now.astimezone(KHI)
    found: list[Arrival] = []
    for d in range(-1, 3):  # -1 catches trips that started yesterday and run past midnight
        day = now.date() + timedelta(days=d)
        if not s.runs_on(day):
            continue
        midnight = datetime.combine(day, time(0), tzinfo=KHI)
        for dep in deps:
            at = midnight + timedelta(minutes=dep + s.stop_offset_min)
            if at < now:
                continue
            mins = ceil((at - now).total_seconds() / 60)
            found.append(Arrival(at, mins, source, f"Expected in {mins} min — {source} estimate"))
    found.sort(key=lambda a: a.at)
    return found[:count] or _none("No more scheduled buses")

def describe_past(mins: int) -> str:  # schedule alone never confirms arrival
    return f"Scheduled arrival was {mins} min ago — actual arrival not confirmed"

def now_khi() -> datetime:
    return datetime.now(KHI)

def _m(t: time) -> int:
    return t.hour * 60 + t.minute

def arrivals_for_stop(db: Session, stop: Stop, now: datetime | None = None, limit: int = 3) -> list[dict]:
    now = now or now_khi()
    out: list[dict] = []
    rows = db.execute(select(RouteStop, Route).join(Route, RouteStop.route_id == Route.id)
                      .where(RouteStop.stop_id == stop.id, Route.service_status == "active")).all()
    for rs, route in rows:
        tt = db.execute(select(Timetable, ScheduledTrip, ServiceCalendar)
                        .join(ScheduledTrip, Timetable.scheduled_trip_id == ScheduledTrip.id)
                        .join(ServiceCalendar, ScheduledTrip.service_calendar_id == ServiceCalendar.id)
                        .where(Timetable.stop_id == stop.id, ScheduledTrip.route_id == route.id,
                               ScheduledTrip.is_active.is_(True), ServiceCalendar.is_active.is_(True))).all()
        groups: dict = {}
        for t, trip, cal in tt:
            m = _m(t.arrival_time) + (1440 if t.arrival_time < trip.scheduled_start_time else 0)
            g = groups.setdefault((cal.id, t.service_date), {"cal": cal, "deps": [], "verified": True})
            g["deps"].append(m)
            g["verified"] = g["verified"] and t.verified
        services: list[tuple[Service, bool]] = []
        for (_, sd), g in groups.items():
            runs = lambda d, c=g["cal"], sd=sd: c.runs_on(d) and (sd is None or d == sd)
            services.append((Service(runs_on=runs, departures=g["deps"]), g["verified"]))
        if not services and route.headway_minutes and route.first_departure_time and route.last_departure_time \
                and route.frequency_calendar_id:
            cal = db.get(ServiceCalendar, route.frequency_calendar_id)
            first, last = _m(route.first_departure_time), _m(route.last_departure_time)
            if last < first:
                last += 1440
            if cal:
                services.append((Service(runs_on=cal.runs_on, stop_offset_min=rs.arrival_offset_minutes or 0,
                                         first=first, last=last, headway=route.headway_minutes), route.data_verified))
        arr: list[tuple[Arrival, bool]] = []
        for svc, ver in services:
            arr += [(a, ver) for a in next_arrivals(svc, now, limit) if a.source != "unavailable"]
        arr.sort(key=lambda x: x[0].at)
        base = {"route_id": route.id, "route_code": route.route_code, "route_name": route.route_name}
        if not arr:
            out.append({**base, "scheduled_arrival": None, "minutes_remaining": None, "estimate_type": "unavailable",
                        "label": "Arrival estimate unavailable", "data_verified": False})
        for a, ver in arr[:limit]:
            out.append({**base, "scheduled_arrival": a.at, "minutes_remaining": a.minutes, "estimate_type": a.source,
                        "label": a.label, "data_verified": bool(ver and route.data_verified)})
    out.sort(key=lambda x: (x["scheduled_arrival"] is None, x["scheduled_arrival"] or now))
    return out
