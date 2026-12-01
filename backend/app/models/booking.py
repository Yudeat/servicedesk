from __future__ import annotations

from datetime import datetime
from decimal import Decimal
from typing import TYPE_CHECKING
from uuid import UUID

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    Enum,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    Text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, RecordMixin
from app.models.enums import BookingStatus

if TYPE_CHECKING:
    from app.models.service import Service
    from app.models.user import User


class Booking(RecordMixin, Base):
    __tablename__ = "bookings"

    __table_args__ = (
        CheckConstraint("total_price >= 0", name="price_nonnegative"),
        CheckConstraint("duration_minutes > 0", name="duration_positive"),
        Index("ix_bookings_customer_created", "customer_id", "created_at"),
        Index("ix_bookings_status_scheduled", "status", "scheduled_at"),
    )

    customer_id: Mapped[UUID] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"),
    )

    service_id: Mapped[UUID] = mapped_column(
        ForeignKey("services.id", ondelete="RESTRICT"),
        index=True,
    )

    scheduled_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        index=True,
    )

    notes: Mapped[str | None] = mapped_column(Text)

    status: Mapped[BookingStatus] = mapped_column(
        Enum(BookingStatus, name="booking_status"),
        default=BookingStatus.PENDING,
        server_default="PENDING",
    )

    total_price: Mapped[Decimal] = mapped_column(Numeric(12, 2))
    duration_minutes: Mapped[int] = mapped_column(Integer)

    customer: Mapped[User] = relationship(back_populates="bookings")
    service: Mapped[Service] = relationship(back_populates="bookings")