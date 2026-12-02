from datetime import datetime, timedelta, timezone
from decimal import Decimal
from unittest.mock import MagicMock, patch
from uuid import uuid4

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy.exc import SQLAlchemyError

from app.api.bookings import router
from app.api.dependencies import get_current_user
from app.core.database import get_db
from app.models import User
from app.models.booking import Booking
from app.models.enums import BookingStatus, UserRole
from app.models.service import Service
from app.schemas.bookings import BookingCreateRequest
from app.services.bookings import create_booking


NOW = datetime(2027, 1, 1, 12, 0, tzinfo=timezone.utc)


@pytest.fixture
def test_context():
    test_app = FastAPI()
    test_app.include_router(router, prefix="/api/v1")

    db = MagicMock()
    service = Service(
        id=uuid4(),
        name="Laptop Repair",
        description="Diagnosis and repair",
        price=Decimal("49.99"),
        duration_minutes=60,
        is_active=True,
    )
    db.get.return_value = service

    def refresh_booking(booking):
        booking.id = uuid4()
        booking.created_at = NOW
        booking.updated_at = NOW

    db.refresh.side_effect = refresh_booking

    def override_db():
        yield db

    test_app.dependency_overrides[get_db] = override_db

    with (
        patch("app.services.bookings.utc_now", return_value=NOW),
        TestClient(test_app) as client,
    ):
        yield test_app, client, db, service

    test_app.dependency_overrides.clear()


def authorize(test_app, role):
    user = User(
        id=uuid4(),
        role=role,
        is_active=True,
    )
    test_app.dependency_overrides[get_current_user] = lambda: user
    return user


def valid_payload(service):
    return {
        "service_id": str(service.id),
        "scheduled_at": (NOW + timedelta(days=1)).isoformat(),
        "notes": "  Please check the battery  ",
    }


def test_booking_creation_requires_authentication(test_context):
    _, client, db, service = test_context

    response = client.post(
        "/api/v1/bookings",
        json=valid_payload(service),
    )

    assert response.status_code == 401
    db.get.assert_not_called()
    db.add.assert_not_called()


def test_admin_cannot_create_booking(test_context):
    test_app, client, db, service = test_context
    authorize(test_app, UserRole.ADMIN)

    response = client.post(
        "/api/v1/bookings",
        json=valid_payload(service),
    )

    assert response.status_code == 403
    db.get.assert_not_called()
    db.add.assert_not_called()


def test_customer_booking_uses_identity_and_snapshots(test_context):
    test_app, client, db, service = test_context
    customer = authorize(test_app, UserRole.CUSTOMER)

    response = client.post(
        "/api/v1/bookings",
        json=valid_payload(service),
    )

    assert response.status_code == 201
    assert response.headers["Cache-Control"] == "no-store"

    body = response.json()
    assert body["customer_id"] == str(customer.id)
    assert body["service_id"] == str(service.id)
    assert body["status"] == "PENDING"
    assert Decimal(body["total_price"]) == Decimal("49.99")
    assert body["duration_minutes"] == 60
    assert body["notes"] == "Please check the battery"

    booking = db.add.call_args.args[0]
    assert isinstance(booking, Booking)
    assert booking.status == BookingStatus.PENDING

    # Editing the service object must not alter copied values.
    service.price = Decimal("99.99")
    service.duration_minutes = 120
    assert booking.total_price == Decimal("49.99")
    assert booking.duration_minutes == 60

    db.get.assert_called_once_with(
        Service,
        service.id,
        with_for_update={"read": True},
    )
    db.commit.assert_called_once_with()
    db.refresh.assert_called_once_with(booking)
    db.rollback.assert_not_called()


@pytest.mark.parametrize("missing", [True, False])
def test_missing_or_inactive_service_is_rejected(
    test_context,
    missing,
):
    test_app, client, db, service = test_context
    authorize(test_app, UserRole.CUSTOMER)

    if missing:
        db.get.return_value = None
    else:
        service.is_active = False

    response = client.post(
        "/api/v1/bookings",
        json=valid_payload(service),
    )

    assert response.status_code == 404
    db.add.assert_not_called()
    db.commit.assert_not_called()
    db.rollback.assert_called_once_with()


@pytest.mark.parametrize("seconds_from_now", [-1, 0])
def test_past_or_current_booking_time_is_rejected(
    test_context,
    seconds_from_now,
):
    test_app, client, db, service = test_context
    authorize(test_app, UserRole.CUSTOMER)
    payload = valid_payload(service)
    payload["scheduled_at"] = (
        NOW + timedelta(seconds=seconds_from_now)
    ).isoformat()

    response = client.post("/api/v1/bookings", json=payload)

    assert response.status_code == 422
    db.add.assert_not_called()
    db.commit.assert_not_called()
    db.rollback.assert_called_once_with()


@pytest.mark.parametrize(
    ("field", "value"),
    [
        ("customer_id", str(uuid4())),
        ("status", "CONFIRMED"),
        ("total_price", "0.01"),
        ("duration_minutes", 1),
        ("scheduled_at", "2027-01-02T12:00:00"),
    ],
)
def test_invalid_booking_request_does_not_access_service(
    test_context,
    field,
    value,
):
    test_app, client, db, service = test_context
    authorize(test_app, UserRole.CUSTOMER)
    payload = valid_payload(service)
    payload[field] = value

    response = client.post("/api/v1/bookings", json=payload)

    assert response.status_code == 422
    db.get.assert_not_called()
    db.add.assert_not_called()
    db.commit.assert_not_called()


def test_same_service_and_time_can_have_multiple_requests(test_context):
    test_app, client, db, service = test_context
    authorize(test_app, UserRole.CUSTOMER)
    payload = valid_payload(service)

    first = client.post("/api/v1/bookings", json=payload)
    second = client.post("/api/v1/bookings", json=payload)

    assert first.status_code == 201
    assert second.status_code == 201
    assert first.json()["id"] != second.json()["id"]
    assert db.add.call_count == 2
    assert db.commit.call_count == 2


def test_booking_commit_failure_rolls_back(test_context):
    _, _, db, service = test_context
    db.commit.side_effect = SQLAlchemyError("Simulated failure")

    payload = BookingCreateRequest(**valid_payload(service))

    with pytest.raises(SQLAlchemyError):
        create_booking(db, uuid4(), payload)

    db.rollback.assert_called_once_with()
    db.refresh.assert_not_called()

def persisted_booking(customer_id):
    return Booking(
        id=uuid4(),
        customer_id=customer_id,
        service_id=uuid4(),
        scheduled_at=NOW + timedelta(days=1),
        notes="Please check the battery",
        status=BookingStatus.PENDING,
        total_price=Decimal("49.99"),
        duration_minutes=60,
        created_at=NOW,
        updated_at=NOW,
    )


@pytest.mark.parametrize(
    "path",
    [
        "/api/v1/bookings",
        f"/api/v1/bookings/{uuid4()}",
    ],
)
def test_booking_reads_require_authentication(test_context, path):
    _, client, db, _ = test_context

    response = client.get(path)

    assert response.status_code == 401
    db.get.assert_not_called()
    db.scalar.assert_not_called()
    db.scalars.assert_not_called()


def test_customer_history_returns_own_booking(test_context):
    test_app, client, db, _ = test_context
    customer = authorize(test_app, UserRole.CUSTOMER)
    booking = persisted_booking(customer.id)

    db.scalar.return_value = 1
    db.scalars.return_value.all.return_value = [booking]

    response = client.get("/api/v1/bookings")

    assert response.status_code == 200
    assert response.headers["Cache-Control"] == "no-store"

    body = response.json()
    assert body["total"] == 1
    assert body["limit"] == 20
    assert body["offset"] == 0
    assert body["items"][0]["id"] == str(booking.id)
    assert body["items"][0]["customer_id"] == str(customer.id)

    count_query = db.scalar.call_args.args[0]
    items_query = db.scalars.call_args.args[0]

    assert count_query.whereclause.compare(items_query.whereclause)
    assert customer.id in count_query.compile().params.values()
    assert "bookings.customer_id =" in str(count_query)
    assert (
        "ORDER BY bookings.created_at DESC, bookings.id DESC"
        in str(items_query)
    )
    db.commit.assert_not_called()


def test_customer_history_status_and_pagination(test_context):
    test_app, client, db, _ = test_context
    customer = authorize(test_app, UserRole.CUSTOMER)

    with patch(
        "app.api.bookings.list_customer_bookings",
        return_value=([], 3),
    ) as listing:
        response = client.get(
            "/api/v1/bookings",
            params={
                "status": "PENDING",
                "limit": 5,
                "offset": 10,
            },
        )

    assert response.status_code == 200
    assert response.json() == {
        "items": [],
        "total": 3,
        "limit": 5,
        "offset": 10,
    }
    listing.assert_called_once_with(
        db,
        customer.id,
        booking_status=BookingStatus.PENDING,
        limit=5,
        offset=10,
    )


def test_customer_history_empty_result(test_context):
    test_app, client, db, _ = test_context
    authorize(test_app, UserRole.CUSTOMER)
    db.scalar.return_value = 0
    db.scalars.return_value.all.return_value = []

    response = client.get("/api/v1/bookings")

    assert response.status_code == 200
    assert response.json() == {
        "items": [],
        "total": 0,
        "limit": 20,
        "offset": 0,
    }


def test_admin_cannot_use_customer_history_endpoint(test_context):
    test_app, client, db, _ = test_context
    authorize(test_app, UserRole.ADMIN)

    response = client.get("/api/v1/bookings")

    assert response.status_code == 403
    db.scalar.assert_not_called()
    db.scalars.assert_not_called()


@pytest.mark.parametrize(
    "query",
    [
        "limit=0",
        "limit=101",
        "offset=-1",
        "status=UNKNOWN",
    ],
)
def test_invalid_history_parameters_are_rejected(test_context, query):
    test_app, client, db, _ = test_context
    authorize(test_app, UserRole.CUSTOMER)

    response = client.get(f"/api/v1/bookings?{query}")

    assert response.status_code == 422
    db.scalar.assert_not_called()
    db.scalars.assert_not_called()


@pytest.mark.parametrize(
    ("role", "owns_booking", "expected_status"),
    [
        (UserRole.CUSTOMER, True, 200),
        (UserRole.CUSTOMER, False, 404),
        (UserRole.ADMIN, False, 200),
    ],
)
def test_booking_details_enforce_ownership(
    test_context,
    role,
    owns_booking,
    expected_status,
):
    test_app, client, db, _ = test_context
    user = authorize(test_app, role)

    booking = persisted_booking(
        user.id if owns_booking else uuid4()
    )
    db.get.return_value = booking

    response = client.get(f"/api/v1/bookings/{booking.id}")

    assert response.status_code == expected_status
    db.get.assert_called_once_with(Booking, booking.id)

    if expected_status == 200:
        assert response.json()["id"] == str(booking.id)
        assert response.headers["Cache-Control"] == "no-store"
    else:
        assert response.json() == {"detail": "Booking not found"}

    db.commit.assert_not_called()


def test_missing_booking_details_return_404(test_context):
    test_app, client, db, _ = test_context
    authorize(test_app, UserRole.CUSTOMER)
    db.get.return_value = None

    response = client.get(f"/api/v1/bookings/{uuid4()}")

    assert response.status_code == 404
    assert response.json() == {"detail": "Booking not found"}


def test_invalid_booking_id_is_rejected(test_context):
    test_app, client, db, _ = test_context
    authorize(test_app, UserRole.CUSTOMER)

    response = client.get("/api/v1/bookings/not-a-uuid")

    assert response.status_code == 422
    db.get.assert_not_called()


def test_history_query_filters_customer_and_status():
    from app.services.bookings import list_customer_bookings

    db = MagicMock()
    db.scalar.return_value = 0
    db.scalars.return_value.all.return_value = []
    customer_id = uuid4()

    items, total = list_customer_bookings(
        db,
        customer_id,
        booking_status=BookingStatus.CONFIRMED,
        limit=5,
        offset=10,
    )

    assert items == []
    assert total == 0

    count_query = db.scalar.call_args.args[0]
    items_query = db.scalars.call_args.args[0]
    assert count_query.whereclause.compare(items_query.whereclause)

    parameters = items_query.compile().params
    assert customer_id in parameters.values()
    assert BookingStatus.CONFIRMED in parameters.values()
    assert "bookings.customer_id =" in str(items_query)
    assert "bookings.status =" in str(items_query)
    assert "LIMIT" in str(items_query)
    assert "OFFSET" in str(items_query)

    db.commit.assert_not_called()


@pytest.mark.parametrize("action", ["cancel", "status"])
def test_booking_mutations_require_authentication(test_context, action):
    _, client, db, _ = test_context
    url = f"/api/v1/bookings/{uuid4()}/{action}"

    if action == "cancel":
        response = client.post(url)
    else:
        response = client.patch(url, json={"status": "CONFIRMED"})

    assert response.status_code == 401
    db.get.assert_not_called()
    db.commit.assert_not_called()


@pytest.mark.parametrize(
    "current_status",
    [BookingStatus.PENDING, BookingStatus.CONFIRMED],
)
def test_customer_can_cancel_own_eligible_booking(
    test_context,
    current_status,
):
    test_app, client, db, _ = test_context
    customer = authorize(test_app, UserRole.CUSTOMER)
    booking = persisted_booking(customer.id)
    booking.status = current_status
    db.get.return_value = booking
    db.refresh.side_effect = None

    response = client.post(
        f"/api/v1/bookings/{booking.id}/cancel"
    )

    assert response.status_code == 200
    assert response.json()["status"] == "CANCELLED"
    assert response.headers["Cache-Control"] == "no-store"

    assert booking.total_price == Decimal("49.99")
    assert booking.duration_minutes == 60
    db.get.assert_called_once_with(
        Booking,
        booking.id,
        with_for_update=True,
        populate_existing=True,
    )
    db.commit.assert_called_once_with()
    db.rollback.assert_not_called()
    db.delete.assert_not_called()


def test_customer_cannot_cancel_another_customers_booking(test_context):
    test_app, client, db, _ = test_context
    authorize(test_app, UserRole.CUSTOMER)
    booking = persisted_booking(uuid4())
    db.get.return_value = booking

    response = client.post(
        f"/api/v1/bookings/{booking.id}/cancel"
    )

    assert response.status_code == 404
    assert booking.status == BookingStatus.PENDING
    db.commit.assert_not_called()
    db.rollback.assert_called_once_with()


@pytest.mark.parametrize(
    "current_status",
    [
        BookingStatus.IN_PROGRESS,
        BookingStatus.COMPLETED,
        BookingStatus.CANCELLED,
    ],
)
def test_customer_cannot_cancel_ineligible_booking(
    test_context,
    current_status,
):
    test_app, client, db, _ = test_context
    customer = authorize(test_app, UserRole.CUSTOMER)
    booking = persisted_booking(customer.id)
    booking.status = current_status
    db.get.return_value = booking

    response = client.post(
        f"/api/v1/bookings/{booking.id}/cancel"
    )

    assert response.status_code == 409
    assert booking.status == current_status
    db.commit.assert_not_called()
    db.rollback.assert_called_once_with()


def test_admin_uses_status_route_not_customer_cancel_route(test_context):
    test_app, client, db, _ = test_context
    authorize(test_app, UserRole.ADMIN)

    response = client.post(
        f"/api/v1/bookings/{uuid4()}/cancel"
    )

    assert response.status_code == 403
    db.get.assert_not_called()
    db.commit.assert_not_called()


def test_customer_cannot_use_admin_status_route(test_context):
    test_app, client, db, _ = test_context
    authorize(test_app, UserRole.CUSTOMER)

    response = client.patch(
        f"/api/v1/bookings/{uuid4()}/status",
        json={"status": "CONFIRMED"},
    )

    assert response.status_code == 403
    db.get.assert_not_called()
    db.commit.assert_not_called()


@pytest.mark.parametrize(
    ("current_status", "target_status"),
    [
        (BookingStatus.PENDING, BookingStatus.CONFIRMED),
        (BookingStatus.PENDING, BookingStatus.CANCELLED),
        (BookingStatus.CONFIRMED, BookingStatus.IN_PROGRESS),
        (BookingStatus.CONFIRMED, BookingStatus.CANCELLED),
        (BookingStatus.IN_PROGRESS, BookingStatus.COMPLETED),
    ],
)
def test_admin_can_apply_allowed_transition(
    test_context,
    current_status,
    target_status,
):
    test_app, client, db, _ = test_context
    authorize(test_app, UserRole.ADMIN)
    booking = persisted_booking(uuid4())
    booking.status = current_status
    db.get.return_value = booking
    db.refresh.side_effect = None

    response = client.patch(
        f"/api/v1/bookings/{booking.id}/status",
        json={"status": target_status.value},
    )

    assert response.status_code == 200
    assert response.json()["status"] == target_status.value
    assert booking.total_price == Decimal("49.99")
    assert booking.duration_minutes == 60

    db.get.assert_called_once_with(
        Booking,
        booking.id,
        with_for_update=True,
        populate_existing=True,
    )
    db.commit.assert_called_once_with()
    db.rollback.assert_not_called()


@pytest.mark.parametrize(
    ("current_status", "target_status"),
    [
        (BookingStatus.PENDING, BookingStatus.COMPLETED),
        (BookingStatus.CONFIRMED, BookingStatus.PENDING),
        (BookingStatus.IN_PROGRESS, BookingStatus.CANCELLED),
        (BookingStatus.COMPLETED, BookingStatus.PENDING),
        (BookingStatus.CANCELLED, BookingStatus.CONFIRMED),
        (BookingStatus.CANCELLED, BookingStatus.CANCELLED),
    ],
)
def test_admin_cannot_bypass_state_machine(
    test_context,
    current_status,
    target_status,
):
    test_app, client, db, _ = test_context
    authorize(test_app, UserRole.ADMIN)
    booking = persisted_booking(uuid4())
    booking.status = current_status
    db.get.return_value = booking

    response = client.patch(
        f"/api/v1/bookings/{booking.id}/status",
        json={"status": target_status.value},
    )

    assert response.status_code == 409
    assert booking.status == current_status
    db.commit.assert_not_called()
    db.rollback.assert_called_once_with()


@pytest.mark.parametrize("action", ["cancel", "status"])
def test_missing_booking_mutation_returns_404(test_context, action):
    test_app, client, db, _ = test_context
    authorize(
        test_app,
        UserRole.CUSTOMER if action == "cancel" else UserRole.ADMIN,
    )
    db.get.return_value = None
    url = f"/api/v1/bookings/{uuid4()}/{action}"

    if action == "cancel":
        response = client.post(url)
    else:
        response = client.patch(url, json={"status": "CONFIRMED"})

    assert response.status_code == 404
    db.commit.assert_not_called()
    db.rollback.assert_called_once_with()


@pytest.mark.parametrize("action", ["cancel", "status"])
def test_invalid_mutation_booking_id_is_rejected(test_context, action):
    test_app, client, db, _ = test_context
    authorize(
        test_app,
        UserRole.CUSTOMER if action == "cancel" else UserRole.ADMIN,
    )
    url = f"/api/v1/bookings/not-a-uuid/{action}"

    if action == "cancel":
        response = client.post(url)
    else:
        response = client.patch(url, json={"status": "CONFIRMED"})

    assert response.status_code == 422
    db.get.assert_not_called()


@pytest.mark.parametrize(
    "payload",
    [
        {},
        {"status": "UNKNOWN"},
        {"status": "CONFIRMED", "total_price": "0.01"},
    ],
)
def test_invalid_admin_transition_body_is_rejected(
    test_context,
    payload,
):
    test_app, client, db, _ = test_context
    authorize(test_app, UserRole.ADMIN)

    response = client.patch(
        f"/api/v1/bookings/{uuid4()}/status",
        json=payload,
    )

    assert response.status_code == 422
    db.get.assert_not_called()
    db.commit.assert_not_called()


def test_status_change_commit_failure_rolls_back(test_context):
    from app.services.bookings import change_booking_status

    _, _, db, _ = test_context
    booking = persisted_booking(uuid4())
    db.get.return_value = booking
    db.commit.side_effect = SQLAlchemyError("Simulated failure")

    with pytest.raises(SQLAlchemyError):
        change_booking_status(
            db,
            booking.id,
            actor_id=uuid4(),
            actor_role=UserRole.ADMIN,
            target=BookingStatus.CONFIRMED,
        )

    db.rollback.assert_called_once_with()
    db.refresh.assert_not_called()