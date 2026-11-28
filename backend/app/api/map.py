import secrets
from datetime import datetime, timedelta, timezone
from math import atan2, cos, degrees, floor, ceil, radians, sin
from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import delete, select
from sqlalchemy.orm import Session
from app.config import settings
from app.database import get_db
from app.models import GPSUpdate, Route, RouteStop, Stop, Vehicle
from app.utils.timezone import now_khi

router = APIRouter(tags=["map"])
LIVE_WINDOW_SECONDS = 120   # older GPS fixes are stale and are never shown as live

class MapPoint(BaseModel):
    stop_id: int; stop_name: str; lat: float; lng: float; sequence: int
    distance_km: float | None = None    # km from the first stop (lets the phone place buses between stops)
    offset_min: int | None = None       # minutes from departure until the bus reaches this stop

class MapRoute(BaseModel):
    id: int; route_code: str; route_name: str; transport_type: str; points: list[MapPoint]
    headway_minutes: int | None = None  # a bus leaves each terminal every N minutes
    first_departure: str | None = None  # "HH:MM", Asia/Karachi
    last_departure: str | None = None

class LiveBus(BaseModel):
    vehicle_code: str; route_id: int | None; latitude: float; longitude: float
    heading: float | None; speed: float | None; recorded_at: datetime

@router.get("/api/map/routes", response_model=list[MapRoute])
def map_routes(db: Session = Depends(get_db)):
    rows = db.execute(select(Route, RouteStop, Stop).join(RouteStop, RouteStop.route_id == Route.id)
                      .join(Stop, Stop.id == RouteStop.stop_id)
                      .where(Route.data_verified.is_(True), Route.service_status == "active")
                      .order_by(Route.id, RouteStop.stop_sequence)).all()
    out: dict[int, MapRoute] = {}
    for r, rs, s in rows:
        m = out.setdefault(r.id, MapRoute(
            id=r.id, route_code=r.route_code, route_name=r.route_name, transport_type=r.transport_type, points=[],
            headway_minutes=r.headway_minutes,
            first_departure=r.first_departure_time.strftime("%H:%M") if r.first_departure_time else None,
            last_departure=r.last_departure_time.strftime("%H:%M") if r.last_departure_time else None))
        m.points.append(MapPoint(stop_id=s.id, stop_name=s.stop_name, lat=s.latitude, lng=s.longitude, sequence=rs.stop_sequence,
                                 distance_km=rs.distance_from_origin_km, offset_min=rs.arrival_offset_minutes))
    return list(out.values())

@router.get("/api/buses/live", response_model=list[LiveBus])
def live_buses(db: Session = Depends(get_db)):
    """Only genuinely fresh GPS fixes from tracking-enabled vehicles. Empty until a real feed is connected."""
    cutoff = datetime.now(timezone.utc).replace(tzinfo=None) - timedelta(seconds=LIVE_WINDOW_SECONDS)
    rows = db.execute(select(GPSUpdate, Vehicle).join(Vehicle, Vehicle.id == GPSUpdate.vehicle_id)
                      .where(Vehicle.tracking_enabled.is_(True), GPSUpdate.recorded_at >= cutoff)
                      .order_by(GPSUpdate.recorded_at.desc())).all()
    seen, out = set(), []
    for g, v in rows:
        if v.id in seen: continue
        seen.add(v.id)
        out.append(LiveBus(vehicle_code=v.vehicle_code, route_id=v.route_id, latitude=g.latitude, longitude=g.longitude,
                           heading=g.heading, speed=g.speed, recorded_at=g.recorded_at))  # registration_reference never exposed
    return out


class GpsIn(BaseModel):
    vehicle_code: str = Field(min_length=2, max_length=40, pattern=r"^[A-Za-z0-9_-]+$")
    route_id: int
    latitude: float = Field(ge=24.6, le=25.4)      # Karachi area only: rejects junk and spoofed far-away fixes
    longitude: float = Field(ge=66.6, le=67.7)
    speed: float | None = Field(default=None, ge=0, le=150)       # km/h
    heading: float | None = Field(default=None, ge=0, le=360)

@router.post("/api/buses/gps", status_code=204)
def post_gps(p: GpsIn, x_tracker_key: str = Header(default=""), db: Session = Depends(get_db)):
    """A driver phone or GPS tracker reports where a bus is. Needs the shared TRACKER_API_KEY (header X-Tracker-Key).
    The first report of a new vehicle_code registers it; /api/buses/live then shows it for LIVE_WINDOW_SECONDS after the last fix."""
    key = settings.tracker_api_key
    if not key:
        raise HTTPException(503, "Live tracking is not enabled")
    if not secrets.compare_digest(x_tracker_key.encode(), key.encode()):
        raise HTTPException(401, "Invalid tracker key")
    if db.get(Route, p.route_id) is None:
        raise HTTPException(422, "Unknown route")
    v = db.scalar(select(Vehicle).where(Vehicle.vehicle_code == p.vehicle_code))
    if v is None:
        v = Vehicle(vehicle_code=p.vehicle_code, route_id=p.route_id, tracking_enabled=True)
        db.add(v); db.flush()
    else:
        v.route_id, v.tracking_enabled = p.route_id, True
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    db.add(GPSUpdate(vehicle_id=v.id, latitude=p.latitude, longitude=p.longitude, speed=p.speed, heading=p.heading, recorded_at=now, data_source="driver-app"))
    db.execute(delete(GPSUpdate).where(GPSUpdate.vehicle_id == v.id, GPSUpdate.recorded_at < now - timedelta(minutes=30)))   # keep the table small
    db.commit()


# ---------- schedule-based ESTIMATED buses (used when no real GPS feed exists) ----------
SPEED_KMH = 18.0   # same average speed used to build arrival offsets in the seed data

class EstimatedBus(BaseModel):
    bus_id: str; route_id: int; route_code: str; route_name: str; transport_type: str
    direction: str; toward: str; latitude: float; longitude: float; heading: float
    next_stop: str | None; minutes_to_next: int | None; estimated: bool = True

def _bearing(a, b) -> float:
    la1, la2, dl = radians(a[0]), radians(b[0]), radians(b[1] - a[1])
    return (degrees(atan2(sin(dl) * cos(la2), cos(la1) * sin(la2) - sin(la1) * cos(la2) * cos(dl))) + 360) % 360

@router.get("/api/buses/estimated", response_model=list[EstimatedBus])
def estimated_buses(route_id: int | None = None, db: Session = Depends(get_db)):
    """Where buses SHOULD be right now, from the timetable (headway, first/last departure) and route distances.
    Both directions are simulated (return trips leave the far terminal half a headway later). Never presented as GPS."""
    now = now_khi()
    nowmin = now.hour * 60 + now.minute + now.second / 60
    q = select(Route).where(Route.data_verified.is_(True), Route.service_status == "active", Route.headway_minutes.is_not(None),
                            Route.first_departure_time.is_not(None), Route.last_departure_time.is_not(None))
    if route_id: q = q.where(Route.id == route_id)
    routes = db.scalars(q).all()
    if not routes: return []
    rows = db.execute(select(RouteStop, Stop).join(Stop, Stop.id == RouteStop.stop_id)
                      .where(RouteStop.route_id.in_([r.id for r in routes])).order_by(RouteStop.route_id, RouteStop.stop_sequence)).all()
    by: dict[int, list] = {}
    for rs, s in rows:
        by.setdefault(rs.route_id, []).append((rs.distance_from_origin_km, s))
    out: list[EstimatedBus] = []
    for r in routes:
        pts = by.get(r.id) or []
        if len(pts) < 2 or any(d is None for d, _ in pts): continue
        total = pts[-1][0]
        if total <= 0: continue
        dur = total / SPEED_KMH * 60                       # minutes for one full trip
        f = r.first_departure_time.hour * 60 + r.first_departure_time.minute
        l = r.last_departure_time.hour * 60 + r.last_departure_time.minute
        h = r.headway_minutes
        for direction, shift in (("outbound", 0), ("inbound", h / 2)):
          for nm in (nowmin, nowmin + 1440):                 # second pass: trips that left before midnight
            k0, k1 = ceil((nm - dur - f - shift) / h), floor((nm - f - shift) / h)
            for k in range(k0, k1 + 1):
                dep = f + shift + k * h
                if dep < f + shift or dep > l + shift: continue     # outside service hours
                e = nm - dep                                 # minutes since this bus left its terminal
                if not 0 <= e <= dur: continue
                km = e * SPEED_KMH / 60
                path = pts if direction == "outbound" else [(total - d, s) for d, s in reversed(pts)]
                for i in range(len(path) - 1):
                    d1, s1 = path[i]; d2, s2 = path[i + 1]
                    if d1 <= km <= d2:
                        t = 0 if d2 == d1 else (km - d1) / (d2 - d1)
                        out.append(EstimatedBus(
                            bus_id=f"{r.route_code}-{direction[:3]}-{dep:g}", route_id=r.id, route_code=r.route_code, route_name=r.route_name,
                            transport_type=r.transport_type, direction=direction,
                            toward=path[-1][1].stop_name, latitude=s1.latitude + (s2.latitude - s1.latitude) * t,
                            longitude=s1.longitude + (s2.longitude - s1.longitude) * t,
                            heading=_bearing((s1.latitude, s1.longitude), (s2.latitude, s2.longitude)),
                            next_stop=s2.stop_name, minutes_to_next=max(0, round((d2 - km) / SPEED_KMH * 60))))
                        break
    return out
