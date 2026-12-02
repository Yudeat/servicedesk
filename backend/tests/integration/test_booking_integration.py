from decimal import Decimal
from uuid import UUID


def test_real_booking_ownership(booking_scenario):
    scenario = booking_scenario
    client = scenario.client
    booking_id = scenario.booking["id"]
    url = f"/api/v1/bookings/{booking_id}"

    response = client.get(url, headers=scenario.owner_headers)
    assert response.status_code == 200

    response = client.get(url, headers=scenario.other_headers)
    assert response.status_code == 404

    response = client.get(url, headers=scenario.admin_headers)
    assert response.status_code == 200

    response = client.get(
        "/api/v1/bookings",
        headers=scenario.owner_headers,
    )
    assert response.status_code == 200
    assert response.json()["total"] == 1
    assert response.json()["items"][0]["id"] == booking_id

    response = client.get(
        "/api/v1/bookings",
        headers=scenario.other_headers,
    )
    assert response.status_code == 200
    assert response.json()["total"] == 0
    assert response.json()["items"] == []

    response = client.post(
        f"{url}/cancel",
        headers=scenario.other_headers,
    )
    assert response.status_code == 404

    # The unauthorized attempt must not change the booking.
    response = client.get(url, headers=scenario.owner_headers)
    assert response.json()["status"] == "PENDING"


def test_persisted_snapshots_survive_service_changes(booking_scenario):
    from app.models.booking import Booking

    scenario = booking_scenario
    client = scenario.client

    response = client.patch(
        f"/api/v1/services/{scenario.service['id']}",
        headers=scenario.admin_headers,
        json={
            "price": "99.99",
            "duration_minutes": 120,
            "is_active": False,
        },
    )
    assert response.status_code == 200, response.text

    response = client.get(
        f"/api/v1/bookings/{scenario.booking['id']}",
        headers=scenario.owner_headers,
    )
    assert response.status_code == 200
    assert Decimal(response.json()["total_price"]) == Decimal("49.99")
    assert response.json()["duration_minutes"] == 60

    # Confirm actual stored snapshots using a separate session.
    with scenario.sessions() as db:
        booking = db.get(Booking, UUID(scenario.booking["id"]))
        assert booking.total_price == Decimal("49.99")
        assert booking.duration_minutes == 60

    # Deactivation prevents new requests, not access to old bookings.
    response = client.post(
        "/api/v1/bookings",
        headers=scenario.owner_headers,
        json=scenario.booking_payload,
    )
    assert response.status_code == 404


def test_real_customer_cancellation_persists(booking_scenario):
    from app.models.booking import Booking
    from app.models.enums import BookingStatus

    scenario = booking_scenario
    url = f"/api/v1/bookings/{scenario.booking['id']}/cancel"

    response = scenario.client.post(
        url,
        headers=scenario.owner_headers,
    )
    assert response.status_code == 200
    assert response.json()["status"] == "CANCELLED"

    response = scenario.client.post(
        url,
        headers=scenario.owner_headers,
    )
    assert response.status_code == 409

    with scenario.sessions() as db:
        booking = db.get(Booking, UUID(scenario.booking["id"]))
        assert booking.status == BookingStatus.CANCELLED
        assert booking.total_price == Decimal("49.99")
        assert booking.duration_minutes == 60


def test_real_admin_lifecycle_and_terminal_state(booking_scenario):
    from app.models.booking import Booking
    from app.models.enums import BookingStatus

    scenario = booking_scenario
    client = scenario.client
    url = f"/api/v1/bookings/{scenario.booking['id']}/status"

    response = client.patch(
        url,
        headers=scenario.owner_headers,
        json={"status": "CONFIRMED"},
    )
    assert response.status_code == 403

    response = client.patch(
        url,
        headers=scenario.admin_headers,
        json={"status": "COMPLETED"},
    )
    assert response.status_code == 409

    for target in ["CONFIRMED", "IN_PROGRESS", "COMPLETED"]:
        response = client.patch(
            url,
            headers=scenario.admin_headers,
            json={"status": target},
        )
        assert response.status_code == 200, response.text
        assert response.json()["status"] == target

    response = client.patch(
        url,
        headers=scenario.admin_headers,
        json={"status": "PENDING"},
    )
    assert response.status_code == 409

    with scenario.sessions() as db:
        booking = db.get(Booking, UUID(scenario.booking["id"]))
        assert booking.status == BookingStatus.COMPLETED


def test_real_same_time_requests_are_allowed(booking_scenario):
    from sqlalchemy import func, select

    from app.models.booking import Booking

    scenario = booking_scenario

    response = scenario.client.post(
        "/api/v1/bookings",
        headers=scenario.owner_headers,
        json=scenario.booking_payload,
    )

    assert response.status_code == 201
    assert response.json()["id"] != scenario.booking["id"]

    with scenario.sessions() as db:
        count = db.scalar(
            select(func.count())
            .select_from(Booking)
            .where(
                Booking.customer_id == UUID(scenario.owner["id"]),
                Booking.service_id == UUID(scenario.service["id"]),
            )
        )
        assert count == 2