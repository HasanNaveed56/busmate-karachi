from decimal import Decimal
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import Stop
from app.schemas.transit import StopOut
from app.services.journey_service import plan_journey

router = APIRouter(prefix="/api/journey", tags=["journey"])

class LegOut(BaseModel):
    route_id: int; route_code: str; route_name: str; transport_type: str
    board_stop: str; alight_stop: str; alight_lat: float; alight_lng: float; stop_names: list[str]; stops_count: int
    distance_km: float | None; ride_minutes: int | None; fare: Decimal | None
    return_direction: bool   # True = route stored only the other way; assumed to run back along the same stops

class OptionOut(BaseModel):
    kind: str                # direct | transfer
    legs: list[LegOut]; transfers: int; transfer_wait_minutes: int | None
    total_minutes: int | None; total_fare: Decimal | None
    estimated: bool; next_bus_minutes: int | None

class JourneyOut(BaseModel):
    from_stop: StopOut; to_stop: StopOut; options: list[OptionOut]

@router.get("", response_model=JourneyOut)
def journey(from_stop: int = Query(..., ge=1), to_stop: int = Query(..., ge=1), db: Session = Depends(get_db)):
    if from_stop == to_stop:
        raise HTTPException(400, "Start and destination are the same stop")
    for sid in (from_stop, to_stop):
        if not db.get(Stop, sid):
            raise HTTPException(404, "Stop not found")
    return plan_journey(db, from_stop, to_stop)
