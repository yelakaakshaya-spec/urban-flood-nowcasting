
from sqlalchemy import Column, Integer, String, Float, DateTime
from sqlalchemy.sql import func
from database import Base


class RainfallData(Base):
    __tablename__ = "rainfall_data"

    id = Column(Integer, primary_key=True, index=True)
    location = Column(String(100), nullable=False)
    rainfall = Column(Float, nullable=False)
    recorded_at = Column(DateTime, server_default=func.now())


class DrainageData(Base):
    __tablename__ = "drainage_data"

    id = Column(Integer, primary_key=True, index=True)
    location = Column(String(100), nullable=False)
    drainage_capacity = Column(Float, nullable=False)
    water_level = Column(Float, nullable=True)
    condition = Column(String(100))
    recorded_at = Column(DateTime, server_default=func.now())


class FloodAlert(Base):
    __tablename__ = "flood_alerts"

    id = Column(Integer, primary_key=True, index=True)
    location = Column(String(100), nullable=False)
    risk_level = Column(String(20), nullable=False)
    message = Column(String(255))
    status = Column(
        String(20),
        nullable=False,
        default="Recorded",
        server_default="Recorded"
    )
    created_at = Column(DateTime, server_default=func.now())
