from concurrent.futures import ThreadPoolExecutor
from queue import Queue
import time
from uuid import UUID, uuid4

from sqlalchemy import text


def test_competing_transition_rechecks_committed_status(booking_scenario):
    from app.models.booking import Booking
    from app.models.enums import BookingStatus, UserRole
    from app.services.booking_states import InvalidBookingTransitionError
    from app.services.bookings import change_booking_status

    scenario = booking_scenario
    booking_id = UUID(scenario.booking["id"])
    worker_pid_queue = Queue()

    def attempt_confirmation():
        # This session belongs only to the worker thread.
        with scenario.sessions() as db:
            db.execute(text("SET LOCAL lock_timeout = '15s'"))
            db.execute(text("SET LOCAL statement_timeout = '20s'"))

            # Hold a reference so the stale ORM object stays cached.
            cached_booking = db.get(Booking, booking_id)
            assert cached_booking.status == BookingStatus.PENDING

            worker_pid = db.scalar(text("SELECT pg_backend_pid()"))
            worker_pid_queue.put(worker_pid)

            try:
                change_booking_status(
                    db,
                    booking_id,
                    actor_id=uuid4(),
                    actor_role=UserRole.ADMIN,
                    target=BookingStatus.CONFIRMED,
                )
            except InvalidBookingTransitionError:
                return "rejected"

            return "accepted"

    with ThreadPoolExecutor(max_workers=1) as executor:
        with scenario.sessions() as holder:
            holder.execute(text("SET LOCAL statement_timeout = '20s'"))
            holder_pid = holder.scalar(text("SELECT pg_backend_pid()"))

            locked_booking = holder.get(
                Booking,
                booking_id,
                with_for_update=True,
                populate_existing=True,
            )
            assert locked_booking.status == BookingStatus.PENDING

            future = executor.submit(attempt_confirmation)

            try:
                worker_pid = worker_pid_queue.get(timeout=10)
                deadline = time.monotonic() + 10
                blocked_by_holder = False

                with scenario.sessions() as observer:
                    observer.execute(
                        text("SET LOCAL statement_timeout = '5s'")
                    )

                    while time.monotonic() < deadline:
                        if future.done():
                            # Surface a worker exception immediately.
                            result = future.result()
                            raise AssertionError(
                                "Worker finished before lock contention "
                                f"was observed: {result}"
                            )

                        blockers = observer.scalar(
                            text("SELECT pg_blocking_pids(:pid)"),
                            {"pid": worker_pid},
                        )

                        if holder_pid in blockers:
                            blocked_by_holder = True
                            break

                        time.sleep(0.05)

                assert blocked_by_holder, (
                    "Worker was not observed waiting for the booking lock"
                )

                cancelled = change_booking_status(
                    holder,
                    booking_id,
                    actor_id=uuid4(),
                    actor_role=UserRole.ADMIN,
                    target=BookingStatus.CANCELLED,
                )
                assert cancelled.status == BookingStatus.CANCELLED
            finally:
                # Release the lock even if an assertion fails.
                holder.rollback()

        assert future.result(timeout=20) == "rejected"

    with scenario.sessions() as db:
        booking = db.get(Booking, booking_id)
        assert booking.status == BookingStatus.CANCELLED