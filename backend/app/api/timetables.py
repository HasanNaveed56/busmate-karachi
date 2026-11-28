from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from app.database import get_db
from app.schemas.transit import TimetableRow
from app.services.timetable_service import timetable_rows

router = APIRouter(prefix="/api/timetables", tags=["timetables"])

@router.get("", response_model=list[TimetableRow])
def timetables(route_id: int | None = None, stop_id: int | None = None, direction: str | None = None,
               day: str | None = None, db: Session = Depends(get_db)):
    return timetable_rows(db, route_id=route_id, stop_id=stop_id, direction=direction, day=day)
