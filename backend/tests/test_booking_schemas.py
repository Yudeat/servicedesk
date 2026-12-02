from datetime import datetime, timedelta, timezone
from decimal import Decimal
from uuid import uuid4

import pytest
from pydantic import ValidationError

from app.models.booking import Booking
from app.models.enums import BookingStatus
from app.schemas.bookings import (
    BookingCreateRequest,
    BookingResponse,
)


def valid_payload():
    return {
        "service_id": str(uuid4()),
        "scheduled_at": "2027-01-15T10:00:00Z",
        "notes": "  Please check the battery  ",
    }


def test_booking_request_accepts_utc_and_trims_notes():
    payload = BookingCreateRequest(**valid_payload())

    assert payload.scheduled_at == datetime(
        2027, 1, 15, 10, 0, tzinfo=timezone.utc
    )
    assert payload.notes == "Please check the battery"


def test_booking_request_normalizes_offset_to_utc():
    data = valid_payload()
    data["scheduled_at"] = "2027-01-15T15:30:00+05:30"

    payload = BookingCreateRequest(**data)

    assert payload.scheduled_at == datetime(
        2027, 1, 15, 10, 0, tzinfo=timezone.utc
    )
    assert payload.scheduled_at.utcoffset() == timedelta(0)


def test_booking_request_accepts_aware_datetime_object():
    data = valid_payload()
    data["scheduled_at"] = datetime(
        2027, 1, 15, 10, 0, tzinfo=timezone.utc
    )

    payload = BookingCreateRequest(**data)

    assert payload.scheduled_at == data["scheduled_at"]


@pytest.mark.parametrize(
    "value",
    [
        "2027-01-15T10:00:00",
        datetime(2027, 1, 15, 10, 0),
        "2027-01-15",
        "not-a-date",
        1800000000,
        "1800000000",
        None,
    ],
)
def test_invalid_booking_timestamp_is_rejected(value):
    data = valid_payload()
    data["scheduled_at"] = value

    with pytest.raises(ValidationError):
        BookingCreateRequest(**data)


@pytest.mark.parametrize(
    ("field", "value"),
    [
        ("customer_id", str(uuid4())),
        ("status", "CONFIRMED"),
        ("total_price", "0.01"),
        ("duration_minutes", 1),
    ],
)
def test_client_cannot_supply_backend_owned_fields(field, value):
    data = valid_payload()
    data[field] = value

    with pytest.raises(ValidationError):
        BookingCreateRequest(**data)


@pytest.mark.parametrize("value", [None, "", "   "])
def test_empty_notes_become_none(value):
    data = valid_payload()
    data["notes"] = value

    assert BookingCreateRequest(**data).notes is None


def test_notes_can_be_omitted():
    data = valid_payload()
    del data["notes"]

    assert BookingCreateRequest(**data).notes is None


def test_excessively_long_notes_are_rejected():
    data = valid_payload()
    data["notes"] = "x" * 2001

    with pytest.raises(ValidationError):
        BookingCreateRequest(**data)


def test_invalid_service_id_is_rejected():
    data = valid_payload()
    data["service_id"] = "not-a-uuid"

    with pytest.raises(ValidationError):
        BookingCreateRequest(**data)


def test_booking_response_supports_orm_objects():
    now = datetime.now(timezone.utc)
    booking = Booking(
        id=uuid4(),
        customer_id=uuid4(),
        service_id=uuid4(),
        scheduled_at=datetime(
            2027, 1, 15, 10, 0, tzinfo=timezone.utc
        ),
        notes=None,
        status=BookingStatus.PENDING,
        total_price=Decimal("49.99"),
        duration_minutes=60,
        created_at=now,
        updated_at=now,
    )

    response = BookingResponse.model_validate(booking)

    assert response.id == booking.id
    assert response.customer_id == booking.customer_id
    assert response.status == BookingStatus.PENDING
    assert response.total_price == Decimal("49.99")
    assert response.duration_minutes == 60