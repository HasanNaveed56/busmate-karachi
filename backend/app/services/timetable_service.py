from sqlalchemy import select
from sqlalchemy.orm import Session
from fastapi import HTTPException
from app.models import Route, ScheduledTrip, ServiceCalendar, Stop, Timetable
from app.schemas.transit import TimetableRow

DAYS = {"monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"}

def timetable_rows(db: Session, route_id: int | None = None, stop_id: int | None = None,
                   direction: str | None = None, day: str | None = None, limit: int = 1000) -> list[TimetableRow]:
    q = (select(Timetable, ScheduledTrip, Route, Stop, ServiceCalendar)
         .join(ScheduledTrip, Timetable.scheduled_trip_id == ScheduledTrip.id)
         .join(Route, ScheduledTrip.route_id == Route.id)
         .join(Stop, Timetable.stop_id == Stop.id)
         .join(ServiceCalendar, ScheduledTrip.service_calendar_id == ServiceCalendar.id))
    if route_id: q = q.where(Route.id == route_id)
    if stop_id: q = q.where(Stop.id == stop_id)
    if direction: q = q.where(ScheduledTrip.direction == direction)
    if day:
        if day.lower() not in DAYS:
            raise HTTPException(422, f"day must be one of {sorted(DAYS)}")
        q = q.where(getattr(ServiceCalendar, day.lower()).is_(True))
    rows = db.execute(q.order_by(Timetable.arrival_time).limit(limit)).all()
    return [TimetableRow(trip_code=tr.trip_code, route_id=r.id, route_code=r.route_code, direction=tr.direction,
                         stop_id=s.id, stop_code=s.stop_code, stop_name=s.stop_name, stop_sequence=t.stop_sequence,
                         arrival_time=t.arrival_time, departure_time=t.departure_time, verified=t.verified,
                         service_calendar=c.service_name) for t, tr, r, s, c in rows]
