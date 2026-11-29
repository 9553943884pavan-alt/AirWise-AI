"""Portable SQLAlchemy 2.0 ORM models compatible with PostgreSQL and SQLite."""

import json
import uuid
from datetime import UTC, date, datetime
from typing import Any

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    Enum,
    Index,
    Integer,
    Numeric,
    SmallInteger,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.dialects.postgresql import ARRAY as PG_ARRAY
from sqlalchemy.dialects.postgresql import UUID as PG_UUID
from sqlalchemy.engine import Dialect
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column
from sqlalchemy.types import CHAR, TypeDecorator


class PortableUUID(TypeDecorator[uuid.UUID]):
    """Platform-independent UUID type: native UUID on Postgres, CHAR(36) on SQLite."""

    impl = CHAR(36)
    cache_ok = True

    def load_dialect_impl(self, dialect: Dialect) -> Any:
        if dialect.name == "postgresql":
            return dialect.type_descriptor(PG_UUID(as_uuid=True))
        return dialect.type_descriptor(CHAR(36))

    def process_bind_param(self, value: uuid.UUID | str | None, dialect: Dialect) -> Any:
        if value is None:
            return None
        if dialect.name == "postgresql":
            return value if isinstance(value, uuid.UUID) else uuid.UUID(value)
        return str(value)

    def process_result_value(self, value: Any, dialect: Dialect) -> uuid.UUID | None:
        if value is None:
            return None
        if isinstance(value, uuid.UUID):
            return value
        return uuid.UUID(str(value))


class PortableStringList(TypeDecorator[list[str]]):
    """Platform-independent string array: TEXT[] on Postgres, JSON on SQLite."""

    impl = Text
    cache_ok = True

    def load_dialect_impl(self, dialect: Dialect) -> Any:
        if dialect.name == "postgresql":
            return dialect.type_descriptor(PG_ARRAY(Text()))
        return dialect.type_descriptor(Text())

    def process_bind_param(self, value: list[str] | None, dialect: Dialect) -> Any:
        if value is None:
            return None
        if dialect.name == "postgresql":
            return list(value)
        return json.dumps(list(value))

    def process_result_value(self, value: Any, dialect: Dialect) -> list[str] | None:
        if value is None:
            return None
        if isinstance(value, list):
            return [str(v) for v in value]
        return [str(v) for v in json.loads(str(value))]


def _utc_now() -> datetime:
    return datetime.now(UTC)


class Base(DeclarativeBase):
    """Declarative base for all ORM models."""


COMMUTE_MODE_ENUM = Enum(
    "walk",
    "cycle",
    "bus",
    "metro",
    "auto_rickshaw",
    "two_wheeler",
    "car",
    "wfh",
    name="commute_mode_enum",
    create_type=False,
)

ACTIVITY_LEVEL_ENUM = Enum(
    "low",
    "moderate",
    "high",
    name="activity_level_enum",
    create_type=False,
)

COOKING_FUEL_ENUM = Enum(
    "lpg",
    "png",
    "electric",
    "biomass",
    "other",
    name="cooking_fuel_enum",
    create_type=False,
)

RECOMMENDATION_CATEGORY_ENUM = Enum(
    "routine",
    "indoor",
    "transport",
    "health",
    "sustainable",
    name="recommendation_category_enum",
    create_type=False,
)


class Profile(Base):
    """User household and lifestyle profile (1:0..1 with auth.users)."""

    __tablename__ = "profiles"
    __table_args__ = (
        CheckConstraint("household_size BETWEEN 1 AND 20", name="chk_household_size"),
        CheckConstraint("commute_minutes BETWEEN 0 AND 360", name="chk_commute_minutes"),
    )

    id: Mapped[uuid.UUID] = mapped_column(PortableUUID(), primary_key=True)
    display_name: Mapped[str | None] = mapped_column(String(60), nullable=True)
    city_label: Mapped[str | None] = mapped_column(String(80), nullable=True)
    home_lat: Mapped[float | None] = mapped_column(Numeric(5, 2, asdecimal=False), nullable=True)
    home_lon: Mapped[float | None] = mapped_column(Numeric(5, 2, asdecimal=False), nullable=True)
    household_size: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=1)
    has_children: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    has_elderly: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    sensitive_groups: Mapped[list[str]] = mapped_column(
        PortableStringList(), nullable=False, default=lambda: ["none"]
    )
    health_data_consent: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    commute_mode: Mapped[str] = mapped_column(COMMUTE_MODE_ENUM, nullable=False, default="metro")
    commute_minutes: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=30)
    outdoor_activity: Mapped[str] = mapped_column(
        ACTIVITY_LEVEL_ENUM, nullable=False, default="moderate"
    )
    has_air_purifier: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    cooking_fuel: Mapped[str] = mapped_column(COOKING_FUEL_ENUM, nullable=False, default="lpg")
    smoking_indoors: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utc_now
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utc_now, onupdate=_utc_now
    )


class ChecklistItem(Base):
    """Daily personal action checklist item."""

    __tablename__ = "checklist_items"
    __table_args__ = (
        UniqueConstraint(
            "user_id",
            "recommendation_id",
            "for_date",
            name="uq_checklist_user_rec_date",
        ),
        Index("idx_checklist_user_date", "user_id", "for_date"),
    )

    id: Mapped[uuid.UUID] = mapped_column(PortableUUID(), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(PortableUUID(), nullable=False)
    recommendation_id: Mapped[str] = mapped_column(String(64), nullable=False)
    title: Mapped[str] = mapped_column(String(140), nullable=False)
    category: Mapped[str] = mapped_column(RECOMMENDATION_CATEGORY_ENUM, nullable=False)
    for_date: Mapped[date] = mapped_column(Date, nullable=False)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utc_now
    )


class SavedRecommendation(Base):
    """Bookmarked recommendation with optional personal note."""

    __tablename__ = "saved_recommendations"
    __table_args__ = (
        UniqueConstraint("user_id", "recommendation_id", name="uq_saved_user_rec"),
        Index("idx_saved_user_created", "user_id", "created_at"),
    )

    id: Mapped[uuid.UUID] = mapped_column(PortableUUID(), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(PortableUUID(), nullable=False)
    recommendation_id: Mapped[str] = mapped_column(String(64), nullable=False)
    note: Mapped[str | None] = mapped_column(String(280), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utc_now
    )


class AssistantUsage(Base):
    """Per-user daily assistant quota counter."""

    __tablename__ = "assistant_usage"

    user_id: Mapped[uuid.UUID] = mapped_column(PortableUUID(), primary_key=True)
    usage_date: Mapped[date] = mapped_column(Date, primary_key=True)
    count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
