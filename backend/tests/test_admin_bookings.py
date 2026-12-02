from datetime import datetime, timezone
from decimal import Decimal
from unittest.mock import MagicMock, patch
from uuid import uuid4

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.api.admin_bookings import router
from app.api.dependencies import get_current_user
from app.core.database import get_db
from app.models import User
from app.models.booking import Booking
from app.models.enums import BookingStatus, UserRole
from app.services.bookings import list_admin_bookings


@pytest.fixture
def test_context():
    test_app = FastAPI()
    test_app.include_router(router, prefix="/api/v1")

    db = MagicMock()
    db.scalar.return_value = 0
    db.scalars.return_value.all.return_value = []

    def override_db():
        yield db

    test_app.dependency_overrides[get_db] = override_db

    with TestClient(test_app) as client:
        yield test_app, client, db

    test_app.dependency_overrides.clear()


def authorize(test_app, role):
    test_app.dependency_overrides[get_current_user] = lambda: User(
        id=uuid4(),
        role=role,
        is_active=True,
    )


def test_admin_listing_requires_authentication(test_context):
    _, client, db = test_context

    response = client.get("/api/v1/admin/bookings")

    assert response.status_code == 401
    db.scalar.assert_not_called()
    db.scalars.assert_not_called()


def test_customer_cannot_use_admin_listing(test_context):
    test_app, client, db = test_context
    authorize(test_app, UserRole.CUSTOMER)

    response = client.get("/api/v1/admin/bookings")

    assert response.status_code == 403
    db.scalar.assert_not_called()
    db.scalars.assert_not_called()


def test_admin_listing_returns_bookings(test_context):
    test_app, client, db = test_context
    authorize(test_app, UserRole.ADMIN)
    now = datetime.now(timezone.utc)

    booking = Booking(
        id=uuid4(),
        customer_id=uuid4(),
        service_id=uuid4(),
        scheduled_at=now,
        notes=None,
        status=BookingStatus.COMPLETED,
        total_price=Decimal("49.99"),
        duration_minutes=60,
        created_at=now,
        updated_at=now,
    )

    db.scalar.return_value = 1
    db.scalars.return_value.all.return_value = [booking]

    response = client.get("/api/v1/admin/bookings")

    assert response.status_code == 200
    assert response.headers["Cache-Control"] == "no-store"
    assert response.json()["total"] == 1
    assert response.json()["items"][0]["id"] == str(booking.id)
    db.commit.assert_not_called()


def test_admin_listing_forwards_filters(test_context):
    test_app, client, db = test_context
    authorize(test_app, UserRole.ADMIN)

    customer_id = uuid4()
    service_id = uuid4()
    start = datetime(2027, 1, 1, tzinfo=timezone.utc)
    end = datetime(2027, 2, 1, tzinfo=timezone.utc)

    with patch(
        "app.api.admin_bookings.list_admin_bookings",
        return_value=([], 7),
    ) as listing:
        response = client.get(
            "/api/v1/admin/bookings",
            params={
                "status": "COMPLETED",
                "scheduled_from": start.isoformat(),
                "scheduled_to": end.isoformat(),
                "customer_id": str(customer_id),
                "service_id": str(service_id),
                "limit": 5,
                "offset": 10,
                "sort_by": "created_at",
                "order": "desc",
            },
        )

    assert response.status_code == 200
    assert response.json() == {
        "items": [],
        "total": 7,
        "limit": 5,
        "offset": 10,
    }
    listing.assert_called_once_with(
        db,
        booking_status=BookingStatus.COMPLETED,
        scheduled_from=start,
        scheduled_to=end,
        customer_id=customer_id,
        service_id=service_id,
        limit=5,
        offset=10,
        sort_by="created_at",
        order="desc",
    )


@pytest.mark.parametrize(
    "params",
    [
        {"limit": 0},
        {"limit": 101},
        {"offset": -1},
        {"status": "UNKNOWN"},
        {"customer_id": "invalid"},
        {"service_id": "invalid"},
        {"sort_by": "password"},
        {"order": "sideways"},
        {"scheduled_from": "2027-01-01T10:00:00"},
        {"scheduled_to": "2027-02-01T10:00:00"},
        {
            "scheduled_from": "2027-02-01T00:00:00Z",
            "scheduled_to": "2027-01-01T00:00:00Z",
        },
        {
            "scheduled_from": "2027-01-01T00:00:00Z",
            "scheduled_to": "2027-01-01T00:00:00Z",
        },
    ],
)
def test_invalid_admin_filters_do_not_query_database(
    test_context,
    params,
):
    test_app, client, db = test_context
    authorize(test_app, UserRole.ADMIN)

    response = client.get("/api/v1/admin/bookings", params=params)

    assert response.status_code == 422
    db.scalar.assert_not_called()
    db.scalars.assert_not_called()


def test_admin_query_uses_all_filters_and_same_count_conditions():
    db = MagicMock()
    db.scalar.return_value = 0
    db.scalars.return_value.all.return_value = []

    customer_id = uuid4()
    service_id = uuid4()
    start = datetime(2027, 1, 1, tzinfo=timezone.utc)
    end = datetime(2027, 2, 1, tzinfo=timezone.utc)

    items, total = list_admin_bookings(
        db,
        booking_status=BookingStatus.COMPLETED,
        scheduled_from=start,
        scheduled_to=end,
        customer_id=customer_id,
        service_id=service_id,
        limit=5,
        offset=10,
        sort_by="scheduled_at",
        order="asc",
    )

    assert items == []
    assert total == 0

    count_query = db.scalar.call_args.args[0]
    items_query = db.scalars.call_args.args[0]

    assert count_query.whereclause.compare(items_query.whereclause)

    parameters = items_query.compile().params
    for value in [
        customer_id,
        service_id,
        start,
        end,
        BookingStatus.COMPLETED,
    ]:
        assert value in parameters.values()

    sql = str(items_query)
    assert "bookings.scheduled_at >=" in sql
    assert "bookings.scheduled_at <" in sql
    assert "ORDER BY bookings.scheduled_at ASC, bookings.id ASC" in sql
    assert "LIMIT" in sql
    assert "OFFSET" in sql
    db.commit.assert_not_called()