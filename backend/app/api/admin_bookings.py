from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, HTTPException, Query, Response
from pydantic import AwareDatetime

from app.api.dependencies import AdminUser, DbSession
from app.models.enums import BookingStatus
from app.schemas.bookings import BookingListResponse
from app.services.bookings import list_admin_bookings


router = APIRouter(
    prefix="/admin/bookings",
    tags=["Admin Bookings"],
)


@router.get("", response_model=BookingListResponse)
def list_admin_bookings_endpoint(
    admin: AdminUser,
    db: DbSession,
    response: Response,
    limit: Annotated[int, Query(ge=1, le=100)] = 20,
    offset: Annotated[int, Query(ge=0)] = 0,
    booking_status: Annotated[
        BookingStatus | None,
        Query(alias="status"),
    ] = None,
    scheduled_from: AwareDatetime | None = None,
    scheduled_to: AwareDatetime | None = None,
    customer_id: UUID | None = None,
    service_id: UUID | None = None,
    sort_by: Literal["scheduled_at", "created_at"] = "scheduled_at",
    order: Literal["asc", "desc"] = "asc",
):
    if (
        scheduled_from is not None
        and scheduled_to is not None
        and scheduled_from >= scheduled_to
    ):
        raise HTTPException(
            status_code=422,
            detail="scheduled_from must be earlier than scheduled_to",
        )

    bookings, total = list_admin_bookings(
        db,
        booking_status=booking_status,
        scheduled_from=scheduled_from,
        scheduled_to=scheduled_to,
        customer_id=customer_id,
        service_id=service_id,
        limit=limit,
        offset=offset,
        sort_by=sort_by,
        order=order,
    )

    response.headers["Cache-Control"] = "no-store"

    return BookingListResponse(
        items=bookings,
        total=total,
        limit=limit,
        offset=offset,
    )