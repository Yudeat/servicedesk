from app.models.enums import BookingStatus


ALLOWED_TRANSITIONS: dict[BookingStatus, frozenset[BookingStatus]] = {
    BookingStatus.PENDING: frozenset(
        {
            BookingStatus.CONFIRMED,
            BookingStatus.CANCELLED,
        }
    ),
    BookingStatus.CONFIRMED: frozenset(
        {
            BookingStatus.IN_PROGRESS,
            BookingStatus.CANCELLED,
        }
    ),
    BookingStatus.IN_PROGRESS: frozenset(
        {
            BookingStatus.COMPLETED,
        }
    ),
    BookingStatus.COMPLETED: frozenset(),
    BookingStatus.CANCELLED: frozenset(),
}


CUSTOMER_CANCELLABLE_STATUSES = frozenset(
    {
        BookingStatus.PENDING,
        BookingStatus.CONFIRMED,
    }
)


class InvalidBookingTransitionError(Exception):
    pass


def validate_booking_transition(
    current: BookingStatus,
    target: BookingStatus,
) -> None:
    if target not in ALLOWED_TRANSITIONS[current]:
        raise InvalidBookingTransitionError(
            f"Cannot transition booking from {current.value} "
            f"to {target.value}"
        )