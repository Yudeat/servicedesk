from datetime import datetime, timezone
from uuid import UUID
from app.models.enums import UserRole
from app.services.booking_states import (
    CUSTOMER_CANCELLABLE_STATUSES,
    InvalidBookingTransitionError,
    validate_booking_transition,
)
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session
from sqlalchemy import func, select
from app.models.booking import Booking
from app.models.enums import BookingStatus
from app.models.service import Service
from app.schemas.bookings import BookingCreateRequest
from typing import Literal

class ServiceUnavailableError(Exception):
    pass


class InvalidBookingTimeError(Exception):
    pass


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def create_booking(
    db: Session,
    customer_id: UUID,
    payload: BookingCreateRequest,
) -> Booking:
    try:
        service = db.get(
            Service,
            payload.service_id,
            with_for_update={"read": True},
        )

        if service is None or not service.is_active:
            raise ServiceUnavailableError

        # Check after acquiring the lock, in case the request waited.
        if payload.scheduled_at <= utc_now():
            raise InvalidBookingTimeError

        booking = Booking(
            customer_id=customer_id,
            service_id=service.id,
            scheduled_at=payload.scheduled_at,
            notes=payload.notes,
            status=BookingStatus.PENDING,
            total_price=service.price,
            duration_minutes=service.duration_minutes,
        )

        db.add(booking)
        db.commit()
    except (
        SQLAlchemyError,
        ServiceUnavailableError,
        InvalidBookingTimeError,
    ):
        db.rollback()
        raise

    db.refresh(booking)
    return booking
def list_customer_bookings(
    db: Session,
    customer_id: UUID,
    *,
    booking_status: BookingStatus | None,
    limit: int,
    offset: int,
) -> tuple[list[Booking], int]:
    filters = [Booking.customer_id == customer_id]

    if booking_status is not None:
        filters.append(Booking.status == booking_status)

    total = db.scalar(
        select(func.count())
        .select_from(Booking)
        .where(*filters)
    )

    bookings = db.scalars(
        select(Booking)
        .where(*filters)
        .order_by(Booking.created_at.desc(), Booking.id.desc())
        .offset(offset)
        .limit(limit)
    ).all()

    return bookings, total or 0


def get_booking(
    db: Session,
    booking_id: UUID,
) -> Booking | None:
    return db.get(Booking, booking_id)
class BookingNotFoundError(Exception):
    pass


class BookingPermissionError(Exception):
    pass


def change_booking_status(
    db: Session,
    booking_id: UUID,
    *,
    actor_id: UUID,
    actor_role: UserRole,
    target: BookingStatus,
    customer_cancellation: bool = False,
) -> Booking:
    try:
        # Check role before accessing the booking.
        if customer_cancellation:
            if actor_role != UserRole.CUSTOMER:
                raise BookingPermissionError
        elif actor_role != UserRole.ADMIN:
            raise BookingPermissionError

        booking = db.get(
            Booking,
            booking_id,
            with_for_update=True,
            populate_existing=True,
        )

        if booking is None:
            raise BookingNotFoundError

        if customer_cancellation:
            if booking.customer_id != actor_id:
                raise BookingNotFoundError

            if (
                target != BookingStatus.CANCELLED
                or booking.status not in CUSTOMER_CANCELLABLE_STATUSES
            ):
                raise InvalidBookingTransitionError(
                    "Customers can cancel only PENDING or CONFIRMED bookings"
                )

        validate_booking_transition(booking.status, target)

        booking.status = target
        db.commit()
    except (
        SQLAlchemyError,
        BookingNotFoundError,
        BookingPermissionError,
        InvalidBookingTransitionError,
    ):
        db.rollback()
        raise

    db.refresh(booking)
    return booking
def list_admin_bookings(
    db: Session,
    *,
    booking_status: BookingStatus | None,
    scheduled_from: datetime | None,
    scheduled_to: datetime | None,
    customer_id: UUID | None,
    service_id: UUID | None,
    limit: int,
    offset: int,
    sort_by: Literal["scheduled_at", "created_at"],
    order: Literal["asc", "desc"],
) -> tuple[list[Booking], int]:
    filters = []

    if booking_status is not None:
        filters.append(Booking.status == booking_status)

    if scheduled_from is not None:
        filters.append(Booking.scheduled_at >= scheduled_from)

    if scheduled_to is not None:
        filters.append(Booking.scheduled_at < scheduled_to)

    if customer_id is not None:
        filters.append(Booking.customer_id == customer_id)

    if service_id is not None:
        filters.append(Booking.service_id == service_id)

    total = db.scalar(
        select(func.count())
        .select_from(Booking)
        .where(*filters)
    )

    sort_column = {
        "scheduled_at": Booking.scheduled_at,
        "created_at": Booking.created_at,
    }[sort_by]

    ordering = (
        sort_column.asc() if order == "asc" else sort_column.desc()
    )

    bookings = db.scalars(
        select(Booking)
        .where(*filters)
        .order_by(ordering, Booking.id.asc())
        .offset(offset)
        .limit(limit)
    ).all()

    return bookings, total or 0