from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, joinedload
from app.database import get_db
from app.models import Fare, Route, RouteStop
from app.schemas.transit import FareOut, FareResponse, Page, RouteOut, RouteStopOut, TimetableRow
from app.services.timetable_service import timetable_rows

router = APIRouter(prefix="/api/routes", tags=["routes"])

def _route_or_404(db: Session, route_id: int) -> Route:
    r = db.get(Route, route_id)
    if not r:
        raise HTTPException(404, "Route not found")
    return r

@router.get("", response_model=Page[RouteOut])
def list_routes(search: str | None = None, transport_type: str | None = None, direction: str | None = None,
                service_status: str | None = None, verified_only: bool = True,
                page: int = Query(1, ge=1), page_size: int = Query(20, ge=1, le=100), db: Session = Depends(get_db)):
    q = select(Route)
    if verified_only: q = q.where(Route.data_verified.is_(True))
    if transport_type: q = q.where(Route.transport_type == transport_type)
    if direction: q = q.where(Route.direction == direction)
    if service_status: q = q.where(Route.service_status == service_status)
    if search:
        like = f"%{search}%"
        q = q.where(or_(Route.route_code.ilike(like), Route.route_name.ilike(like),
                        Route.origin_name.ilike(like), Route.destination_name.ilike(like)))
    total = db.scalar(select(func.count()).select_from(q.subquery())) or 0
    rows = db.scalars(q.order_by(Route.transport_type.desc(), func.length(Route.route_code), Route.route_code)
                      .offset((page - 1) * page_size).limit(page_size)).all()
    counts = dict(db.execute(select(RouteStop.route_id, func.count()).group_by(RouteStop.route_id)).all())
    items = [RouteOut.model_validate(r).model_copy(update={"stop_count": counts.get(r.id, 0)}) for r in rows]
    return Page(items=items, total=total, page=page, page_size=page_size)

@router.get("/{route_id}", response_model=RouteOut)
def get_route(route_id: int, db: Session = Depends(get_db)):
    return _route_or_404(db, route_id)

@router.get("/{route_id}/stops", response_model=list[RouteStopOut])
def route_stops(route_id: int, db: Session = Depends(get_db)):
    _route_or_404(db, route_id)
    return db.scalars(select(RouteStop).options(joinedload(RouteStop.stop))
                      .where(RouteStop.route_id == route_id).order_by(RouteStop.stop_sequence)).all()

@router.get("/{route_id}/timetable", response_model=list[TimetableRow])
def route_timetable(route_id: int, direction: str | None = None, day: str | None = None, db: Session = Depends(get_db)):
    _route_or_404(db, route_id)
    return timetable_rows(db, route_id=route_id, direction=direction, day=day)

@router.get("/{route_id}/fare", response_model=FareResponse)
def route_fare(route_id: int, db: Session = Depends(get_db)):
    _route_or_404(db, route_id)
    fares = db.scalars(select(Fare).where(Fare.route_id == route_id, Fare.verified.is_(True))).all()
    return FareResponse(status="available" if fares else "unavailable", fares=[FareOut.model_validate(f) for f in fares])
