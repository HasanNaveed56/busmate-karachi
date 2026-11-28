from math import asin, cos, radians, sin, sqrt
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import Route, RouteStop, Stop
from app.schemas.transit import ArrivalOut, Page, RouteOut, StopNearby, StopOut, TimetableRow
from app.services.arrival_service import arrivals_for_stop
from app.services.timetable_service import timetable_rows

router = APIRouter(prefix="/api/stops", tags=["stops"])

def _stop_or_404(db: Session, stop_id: int) -> Stop:
    s = db.get(Stop, stop_id)
    if not s:
        raise HTTPException(404, "Stop not found")
    return s

def _km(lat1, lng1, lat2, lng2) -> float:
    p1, p2 = radians(lat1), radians(lat2)
    a = sin((p2 - p1) / 2) ** 2 + cos(p1) * cos(p2) * sin(radians(lng2 - lng1) / 2) ** 2
    return 6371.0 * 2 * asin(sqrt(a))

@router.get("", response_model=Page[StopOut])
def list_stops(search: str | None = None, route_id: int | None = None, transport_type: str | None = None, page: int = Query(1, ge=1),
               page_size: int = Query(20, ge=1, le=100), db: Session = Depends(get_db)):
    q = select(Stop)
    if transport_type:  # only stops on VERIFIED routes of this type
        q = q.where(Stop.id.in_(select(RouteStop.stop_id).join(Route, Route.id == RouteStop.route_id)
                                .where(Route.transport_type == transport_type, Route.data_verified.is_(True))))
    if search: q = q.where(Stop.stop_name.ilike(f"%{search}%"))
    if route_id: q = q.where(Stop.id.in_(select(RouteStop.stop_id).where(RouteStop.route_id == route_id)))
    total = db.scalar(select(func.count()).select_from(q.subquery())) or 0
    items = db.scalars(q.order_by(Stop.stop_name).offset((page - 1) * page_size).limit(page_size)).all()
    return Page(items=items, total=total, page=page, page_size=page_size)

@router.get("/nearby", response_model=list[StopNearby])  # declared before /{stop_id}
def nearby(lat: float = Query(ge=-90, le=90), lng: float = Query(ge=-180, le=180),
           radius_km: float = Query(1.0, gt=0, le=20), limit: int = Query(20, ge=1, le=50), db: Session = Depends(get_db)):
    dlat = radius_km / 111.0
    dlng = radius_km / (111.0 * max(cos(radians(lat)), 0.01))
    cands = db.scalars(select(Stop).where(Stop.latitude.between(lat - dlat, lat + dlat),
                                          Stop.longitude.between(lng - dlng, lng + dlng))).all()
    res = [(d, s) for s in cands if (d := _km(lat, lng, s.latitude, s.longitude)) <= radius_km]
    res.sort(key=lambda x: x[0])
    return [StopNearby(**StopOut.model_validate(s).model_dump(), distance_km=round(d, 3)) for d, s in res[:limit]]

@router.get("/{stop_id}", response_model=StopOut)
def get_stop(stop_id: int, db: Session = Depends(get_db)):
    return _stop_or_404(db, stop_id)

@router.get("/{stop_id}/routes", response_model=list[RouteOut])
def stop_routes(stop_id: int, db: Session = Depends(get_db)):
    _stop_or_404(db, stop_id)
    return db.scalars(select(Route).where(Route.id.in_(select(RouteStop.route_id).where(RouteStop.stop_id == stop_id)))
                      .order_by(Route.route_code)).all()

@router.get("/{stop_id}/timetable", response_model=list[TimetableRow])
def stop_timetable(stop_id: int, route_id: int | None = None, direction: str | None = None, day: str | None = None,
                   db: Session = Depends(get_db)):
    _stop_or_404(db, stop_id)
    return timetable_rows(db, route_id=route_id, stop_id=stop_id, direction=direction, day=day)

@router.get("/{stop_id}/arrivals", response_model=list[ArrivalOut])
def stop_arrivals(stop_id: int, limit: int = Query(3, ge=1, le=10), db: Session = Depends(get_db)):
    return arrivals_for_stop(db, _stop_or_404(db, stop_id), limit=limit)
