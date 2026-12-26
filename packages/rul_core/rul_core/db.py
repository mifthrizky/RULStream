"""Shared SQLAlchemy 2 ORM models for PostgreSQL (engine, model_version, alert)."""

from __future__ import annotations

from datetime import datetime
from uuid import UUID

# pyrefly: ignore[missing-import]
from sqlalchemy import (
    DateTime,
    Float,
    ForeignKey,
    Integer,
    MetaData,
    Text,
    UniqueConstraint,
    Uuid,
    func,
)
# pyrefly: ignore[missing-import]
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship

NAMING_CONVENTION: dict[str, str] = {
    "ix": "ix_%(column_0_label)s",
    "uq": "uq_%(table_name)s_%(column_0_name)s",
    "ck": "ck_%(table_name)s_%(constraint_name)s",
    "fk": "fk_%(table_name)s_%(column_0_name)s_%(referred_table_name)s",
    "pk": "pk_%(table_name)s",
}


class Base(DeclarativeBase):
    metadata = MetaData(naming_convention=NAMING_CONVENTION)


class Engine(Base):
    __tablename__ = "engine"

    unit_id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=False)
    dataset: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )

    alerts: Mapped[list[Alert]] = relationship(back_populates="engine")


class ModelVersion(Base):
    __tablename__ = "model_version"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(Text, nullable=False)
    onnx_sha256: Mapped[str] = mapped_column(Text, nullable=False, unique=True)
    rmse: Mapped[float] = mapped_column(Float, nullable=False)
    nasa_score: Mapped[float] = mapped_column(Float, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )

    alerts: Mapped[list[Alert]] = relationship(back_populates="model_version")


class Alert(Base):
    __tablename__ = "alert"
    __table_args__ = (
        UniqueConstraint("run_id", "unit_id", name="uq_alert_run_id_unit_id"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    run_id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), nullable=False)
    unit_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("engine.unit_id", ondelete="RESTRICT"),
        nullable=False,
    )
    level: Mapped[str] = mapped_column(Text, nullable=False)
    first_cycle: Mapped[int] = mapped_column(Integer, nullable=False)
    last_cycle: Mapped[int] = mapped_column(Integer, nullable=False)
    rul_at_open: Mapped[float] = mapped_column(Float, nullable=False)
    latest_rul: Mapped[float] = mapped_column(Float, nullable=False)
    model_version_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("model_version.id", ondelete="RESTRICT"),
        nullable=False,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )

    engine: Mapped[Engine] = relationship(back_populates="alerts")
    model_version: Mapped[ModelVersion] = relationship(back_populates="alerts")
