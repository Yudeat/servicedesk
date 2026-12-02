from fastapi import APIRouter, HTTPException, Response, status

from app.api.dependencies import CurrentUser, DbSession
from app.models.enums import UserRole
from app.schemas.bookings import (
    BookingCreateRequest,
    BookingResponse,
)
from app.services.bookings import (
    InvalidBookingTimeError,
    ServiceUnavailableError,
    create_booking,
)
from typing import Annotated
from uuid import UUID
from app.api.dependencies import AdminUser
from app.schemas.bookings import BookingTransitionRequest
from app.services.booking_states import InvalidBookingTransitionError
from app.services.bookings import (
    BookingNotFoundError,
    BookingPermissionError,
    change_booking_status,
)

from fastapi import Query
from app.models.enums import BookingStatus
from app.schemas.bookings import BookingListResponse
from app.services.bookings import get_booking, list_customer_bookings

router = APIRouter(prefix="/bookings", tags=["Bookings"])


@router.post(
    "",
    response_model=BookingResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_booking_endpoint(
    payload: BookingCreateRequest,
    user: CurrentUser,
    db: DbSession,
    response: Response,
):
    if user.role != UserRole.CUSTOMER:
        raise HTTPException(
            status_code=403,
            detail="Only customers can create bookings",
        )

    try:
        booking = create_booking(db, user.id, payload)
    except ServiceUnavailableError:
        raise HTTPException(
            status_code=404,
            detail="Active service not found",
        ) from None
    except InvalidBookingTimeError:
        raise HTTPException(
            status_code=422,
            detail="scheduled_at must be in the future",
        ) from None

    response.headers["Cache-Control"] = "no-store"
    return booking
@router.get("", response_model=BookingListResponse)
def list_customer_bookings_endpoint(
    user: CurrentUser,
    db: DbSession,
    response: Response,
    limit: Annotated[int, Query(ge=1, le=100)] = 20,
    offset: Annotated[int, Query(ge=0)] = 0,
    booking_status: Annotated[
        BookingStatus | None,
        Query(alias="status"),
    ] = None,
):
    if user.role != UserRole.CUSTOMER:
        raise HTTPException(
            status_code=403,
            detail="Customer booking history requires a customer account",
        )

    bookings, total = list_customer_bookings(
        db,
        user.id,
        booking_status=booking_status,
        limit=limit,
        offset=offset,
    )

    response.headers["Cache-Control"] = "no-store"

    return BookingListResponse(
        items=bookings,
        total=total,
        limit=limit,
        offset=offset,
    )


@router.get("/{booking_id}", response_model=BookingResponse)
def get_booking_endpoint(
    booking_id: UUID,
    user: CurrentUser,
    db: DbSession,
    response: Response,
):
    booking = get_booking(db, booking_id)

    if booking is None or (
        user.role != UserRole.ADMIN
        and booking.customer_id != user.id
    ):
        raise HTTPException(
            status_code=404,
            detail="Booking not found",
        )

    response.headers["Cache-Control"] = "no-store"
    return booking
def apply_booking_status_change(
    db,
    booking_id,
    *,
    user,
    target,
    customer_cancellation=False,
):
    try:
        return change_booking_status(
            db,
            booking_id,
            actor_id=user.id,
            actor_role=user.role,
            target=target,
            customer_cancellation=customer_cancellation,
        )
    except BookingNotFoundError:
        raise HTTPException(
            status_code=404,
            detail="Booking not found",
        ) from None
    except BookingPermissionError:
        raise HTTPException(
            status_code=403,
            detail="Booking action not permitted",
        ) from None
    except InvalidBookingTransitionError as exc:
        raise HTTPException(
            status_code=409,
            detail=str(exc),
        ) from None


@router.post(
    "/{booking_id}/cancel",
    response_model=BookingResponse,
)
def cancel_booking_endpoint(
    booking_id: UUID,
    user: CurrentUser,
    db: DbSession,
    response: Response,
):
    booking = apply_booking_status_change(
        db,
        booking_id,
        user=user,
        target=BookingStatus.CANCELLED,
        customer_cancellation=True,
    )

    response.headers["Cache-Control"] = "no-store"
    return booking


@router.patch(
    "/{booking_id}/status",
    response_model=BookingResponse,
)
def transition_booking_endpoint(
    booking_id: UUID,
    payload: BookingTransitionRequest,
    admin: AdminUser,
    db: DbSession,
    response: Response,
):
    booking = apply_booking_status_change(
        db,
        booking_id,
        user=admin,
        target=payload.status,
    )

    response.headers["Cache-Control"] = "no-store"
    return booking