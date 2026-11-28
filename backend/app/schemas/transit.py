from datetime import date, datetime, time
from decimal import Decimal
from typing import Generic, Literal, TypeVar
from pydantic import BaseModel, ConfigDict, Field

T = TypeVar("T")
TransportType = Literal["red_bus", "brt", "ev_bus", "pink_bus", "other"]
Direction = Literal["outbound", "inbound"]

class ORM(BaseModel):
    model_config = ConfigDict(from_attributes=True)

class Page(BaseModel, Generic[T]):
    items: list[T]
    total: int
    page: int
    page_size: int

class RouteOut(ORM):
    id: int; route_code: str; route_name: str; transport_type: TransportType
    origin_name: str; destination_name: str; direction: str
    estimated_duration_minutes: int | None = None
    service_status: str; data_verified: bool; headway_minutes: int | None = None
    stop_count: int = 0
    first_departure_time: time | None = None
    last_departure_time: time | None = None

class StopOut(ORM):
    id: int; stop_code: str; stop_name: str; latitude: float; longitude: float
    address: str | None = None; landmark: str | None = None

class StopNearby(StopOut):
    distance_km: float

class RouteStopOut(ORM):
    stop_sequence: int
    distance_from_origin_km: float | None = None
    scheduled_travel_minutes_from_previous_stop: int | None = None
    arrival_offset_minutes: int | None = None
    departure_offset_minutes: int | None = None
    stop: StopOut

class ArrivalOut(BaseModel):  # compatible with src/lib/arrivals.ts
    route_id: int; route_code: str; route_name: str
    scheduled_arrival: datetime | None
    minutes_remaining: int | None
    estimate_type: Literal["timetable", "frequency", "unavailable"]
    label: str
    data_verified: bool

class TimetableRow(BaseModel):
    trip_code: str; route_id: int; route_code: str; direction: str
    stop_id: int; stop_code: str; stop_name: str; stop_sequence: int
    arrival_time: time; departure_time: time | None; verified: bool; service_calendar: str

class FareOut(ORM):
    fare_type: str; amount: Decimal; currency: str
    effective_from: date | None = None; effective_until: date | None = None; data_source: str | None = None

class FareResponse(BaseModel):
    status: Literal["available", "unavailable"]
    fares: list[FareOut]

# ---- import records ----
class RouteIn(BaseModel):
    route_code: str = Field(min_length=1, max_length=30)
    route_name: str = Field(min_length=1, max_length=200)
    transport_type: TransportType
    origin_name: str = Field(min_length=1, max_length=200)
    destination_name: str = Field(min_length=1, max_length=200)
    direction: Direction = "outbound"
    estimated_duration_minutes: int | None = Field(default=None, ge=1, le=600)
    service_status: Literal["active", "inactive", "suspended"] = "active"
    data_verified: bool = False

class StopIn(BaseModel):
    stop_code: str = Field(min_length=1, max_length=30)
    stop_name: str = Field(min_length=1, max_length=200)
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    address: str | None = Field(default=None, max_length=300)
    landmark: str | None = Field(default=None, max_length=200)

class RouteStopIn(BaseModel):
    route_code: str
    direction: Direction = "outbound"
    stop_code: str
    stop_sequence: int = Field(ge=1)
    distance_from_origin_km: float | None = Field(default=None, ge=0)
    scheduled_travel_minutes_from_previous_stop: int | None = Field(default=None, ge=0)
    arrival_offset_minutes: int | None = Field(default=None, ge=0)
    departure_offset_minutes: int | None = Field(default=None, ge=0)

class ImportReport(BaseModel):
    dry_run: bool; total: int; created: int; committed: bool
    errors: list[dict]
