from datetime import datetime
from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Index, String, func
from sqlalchemy.orm import Mapped, mapped_column
from app.database import Base

class Vehicle(Base):  # prepared for authorized GPS; registration_reference is never exposed by the public API
    __tablename__ = "vehicles"
    id: Mapped[int] = mapped_column(primary_key=True)
    vehicle_code: Mapped[str] = mapped_column(String(40), unique=True)
    route_id: Mapped[int | None] = mapped_column(ForeignKey("routes.id"), index=True)
    registration_reference: Mapped[str | None] = mapped_column(String(60))
    tracking_enabled: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())

class GPSUpdate(Base):  # stays empty until a real authorized feed is connected
    __tablename__ = "gps_updates"
    __table_args__ = (Index("ix_gps_vehicle_time", "vehicle_id", "recorded_at"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    vehicle_id: Mapped[int] = mapped_column(ForeignKey("vehicles.id", ondelete="CASCADE"))
    latitude: Mapped[float] = mapped_column(Float)
    longitude: Mapped[float] = mapped_column(Float)
    speed: Mapped[float | None] = mapped_column(Float)
    heading: Mapped[float | None] = mapped_column(Float)
    recorded_at: Mapped[datetime] = mapped_column(DateTime)
    data_source: Mapped[str | None] = mapped_column(String(100))
