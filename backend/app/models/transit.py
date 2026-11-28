from datetime import date, datetime, time
from decimal import Decimal
from sqlalchemy import (Boolean, CheckConstraint, Date, DateTime, Float, ForeignKey, Index, Integer,
                        Numeric, String, Time, UniqueConstraint, func)
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.database import Base

class Stamps:
    created_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now(), onupdate=func.now())

class ServiceCalendar(Base):
    __tablename__ = "service_calendars"
    id: Mapped[int] = mapped_column(primary_key=True)
    service_name: Mapped[str] = mapped_column(String(80), unique=True)
    monday: Mapped[bool] = mapped_column(Boolean, default=False)
    tuesday: Mapped[bool] = mapped_column(Boolean, default=False)
    wednesday: Mapped[bool] = mapped_column(Boolean, default=False)
    thursday: Mapped[bool] = mapped_column(Boolean, default=False)
    friday: Mapped[bool] = mapped_column(Boolean, default=False)
    saturday: Mapped[bool] = mapped_column(Boolean, default=False)
    sunday: Mapped[bool] = mapped_column(Boolean, default=False)
    start_date: Mapped[date | None] = mapped_column(Date)
    end_date: Mapped[date | None] = mapped_column(Date)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)

    def runs_on(self, d: date) -> bool:
        if not self.is_active or (self.start_date and d < self.start_date) or (self.end_date and d > self.end_date):
            return False
        return bool([self.monday, self.tuesday, self.wednesday, self.thursday, self.friday, self.saturday, self.sunday][d.weekday()])

class Route(Stamps, Base):
    __tablename__ = "routes"
    __table_args__ = (UniqueConstraint("route_code", "direction", name="uq_route_code_direction"),
                      CheckConstraint("transport_type in ('red_bus','brt','ev_bus','pink_bus','other')", name="ck_transport_type"),
                      Index("ix_routes_type", "transport_type"))
    id: Mapped[int] = mapped_column(primary_key=True)
    route_code: Mapped[str] = mapped_column(String(30), index=True)
    route_name: Mapped[str] = mapped_column(String(200))
    transport_type: Mapped[str] = mapped_column(String(20))
    origin_name: Mapped[str] = mapped_column(String(200))
    destination_name: Mapped[str] = mapped_column(String(200))
    direction: Mapped[str] = mapped_column(String(20), default="outbound")
    estimated_duration_minutes: Mapped[int | None] = mapped_column(Integer)
    service_status: Mapped[str] = mapped_column(String(20), default="active")
    data_verified: Mapped[bool] = mapped_column(Boolean, default=False)
    # Frequency-based fallback (only when a verified headway is known)
    headway_minutes: Mapped[int | None] = mapped_column(Integer)
    first_departure_time: Mapped[time | None] = mapped_column(Time)
    last_departure_time: Mapped[time | None] = mapped_column(Time)
    frequency_calendar_id: Mapped[int | None] = mapped_column(ForeignKey("service_calendars.id"))
    stops: Mapped[list["RouteStop"]] = relationship(back_populates="route", order_by="RouteStop.stop_sequence", cascade="all, delete-orphan")

class Stop(Stamps, Base):
    __tablename__ = "stops"
    __table_args__ = (CheckConstraint("latitude between -90 and 90", name="ck_lat"),
                      CheckConstraint("longitude between -180 and 180", name="ck_lng"),
                      Index("ix_stops_latlng", "latitude", "longitude"))
    id: Mapped[int] = mapped_column(primary_key=True)
    stop_code: Mapped[str] = mapped_column(String(30), unique=True)
    stop_name: Mapped[str] = mapped_column(String(200), index=True)
    latitude: Mapped[float] = mapped_column(Float)
    longitude: Mapped[float] = mapped_column(Float)
    address: Mapped[str | None] = mapped_column(String(300))
    landmark: Mapped[str | None] = mapped_column(String(200))

class RouteStop(Base):
    __tablename__ = "route_stops"
    __table_args__ = (UniqueConstraint("route_id", "stop_sequence", name="uq_route_sequence"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    route_id: Mapped[int] = mapped_column(ForeignKey("routes.id", ondelete="CASCADE"), index=True)
    stop_id: Mapped[int] = mapped_column(ForeignKey("stops.id"), index=True)
    stop_sequence: Mapped[int] = mapped_column(Integer)
    distance_from_origin_km: Mapped[float | None] = mapped_column(Float)
    scheduled_travel_minutes_from_previous_stop: Mapped[int | None] = mapped_column(Integer)
    arrival_offset_minutes: Mapped[int | None] = mapped_column(Integer)
    departure_offset_minutes: Mapped[int | None] = mapped_column(Integer)
    route: Mapped[Route] = relationship(back_populates="stops")
    stop: Mapped[Stop] = relationship()

class ScheduledTrip(Base):
    __tablename__ = "scheduled_trips"
    id: Mapped[int] = mapped_column(primary_key=True)
    route_id: Mapped[int] = mapped_column(ForeignKey("routes.id", ondelete="CASCADE"), index=True)
    service_calendar_id: Mapped[int] = mapped_column(ForeignKey("service_calendars.id"))
    trip_code: Mapped[str] = mapped_column(String(50), unique=True)
    direction: Mapped[str] = mapped_column(String(20), default="outbound")
    scheduled_start_time: Mapped[time] = mapped_column(Time)   # stop times earlier than this belong to the NEXT day
    first_stop_id: Mapped[int | None] = mapped_column(ForeignKey("stops.id"))
    last_stop_id: Mapped[int | None] = mapped_column(ForeignKey("stops.id"))
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    calendar: Mapped[ServiceCalendar] = relationship()

class Timetable(Base):
    __tablename__ = "timetables"
    __table_args__ = (UniqueConstraint("scheduled_trip_id", "stop_sequence", "service_date", name="uq_tt_trip_seq_date"),
                      Index("ix_tt_stop_arrival", "stop_id", "arrival_time"))
    id: Mapped[int] = mapped_column(primary_key=True)
    scheduled_trip_id: Mapped[int] = mapped_column(ForeignKey("scheduled_trips.id", ondelete="CASCADE"), index=True)
    stop_id: Mapped[int] = mapped_column(ForeignKey("stops.id"))
    arrival_time: Mapped[time] = mapped_column(Time)
    departure_time: Mapped[time | None] = mapped_column(Time)
    stop_sequence: Mapped[int] = mapped_column(Integer)
    service_date: Mapped[date | None] = mapped_column(Date)   # NULL = recurring per calendar
    data_source: Mapped[str | None] = mapped_column(String(200))
    verified: Mapped[bool] = mapped_column(Boolean, default=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now(), onupdate=func.now())
    trip: Mapped[ScheduledTrip] = relationship()
    stop: Mapped[Stop] = relationship()

class Fare(Base):
    __tablename__ = "fares"
    id: Mapped[int] = mapped_column(primary_key=True)
    route_id: Mapped[int] = mapped_column(ForeignKey("routes.id", ondelete="CASCADE"), index=True)
    fare_type: Mapped[str] = mapped_column(String(40))
    amount: Mapped[Decimal] = mapped_column(Numeric(8, 2))
    currency: Mapped[str] = mapped_column(String(3), default="PKR")
    effective_from: Mapped[date | None] = mapped_column(Date)
    effective_until: Mapped[date | None] = mapped_column(Date)
    verified: Mapped[bool] = mapped_column(Boolean, default=False)
    data_source: Mapped[str | None] = mapped_column(String(200))
