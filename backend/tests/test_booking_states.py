import pytest
from pydantic import ValidationError

from app.models.enums import BookingStatus
from app.schemas.bookings import BookingTransitionRequest
from app.services.booking_states import (
    CUSTOMER_CANCELLABLE_STATUSES,
    InvalidBookingTransitionError,
    validate_booking_transition,
)


EXPECTED_ALLOWED_TRANSITIONS = {
    (BookingStatus.PENDING, BookingStatus.CONFIRMED),
    (BookingStatus.PENDING, BookingStatus.CANCELLED),
    (BookingStatus.CONFIRMED, BookingStatus.IN_PROGRESS),
    (BookingStatus.CONFIRMED, BookingStatus.CANCELLED),
    (BookingStatus.IN_PROGRESS, BookingStatus.COMPLETED),
}


@pytest.mark.parametrize("current", list(BookingStatus))
@pytest.mark.parametrize("target", list(BookingStatus))
def test_all_booking_state_transitions(current, target):
    if (current, target) in EXPECTED_ALLOWED_TRANSITIONS:
        assert validate_booking_transition(current, target) is None
    else:
        with pytest.raises(InvalidBookingTransitionError):
            validate_booking_transition(current, target)


def test_customer_cancellation_is_limited_to_pending_and_confirmed():
    assert CUSTOMER_CANCELLABLE_STATUSES == frozenset(
        {
            BookingStatus.PENDING,
            BookingStatus.CONFIRMED,
        }
    )


@pytest.mark.parametrize("status", list(BookingStatus))
def test_transition_request_accepts_known_status(status):
    payload = BookingTransitionRequest(status=status.value)

    assert payload.status == status


@pytest.mark.parametrize(
    "payload",
    [
        {},
        {"status": "UNKNOWN"},
        {"status": None},
        {"status": "COMPLETED", "customer_id": "not-allowed"},
    ],
)
def test_invalid_transition_request_is_rejected(payload):
    with pytest.raises(ValidationError):
        BookingTransitionRequest(**payload)