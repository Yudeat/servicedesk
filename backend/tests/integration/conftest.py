import os
import secrets
from types import SimpleNamespace

import pytest
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url
from sqlalchemy.orm import sessionmaker


@pytest.fixture
def integration_context():
    if os.environ.get("RUN_INTEGRATION_TESTS") != "1":
        pytest.skip("Run with python scripts/run_integration_tests.py")

    database_url = os.environ.get("TEST_DATABASE_URL")

    if not database_url or os.environ.get("DATABASE_URL") != database_url:
        pytest.fail("Integration database environment mismatch")

    url = make_url(database_url)

    if (
        url.drivername != "postgresql+psycopg"
        or url.host != "127.0.0.1"
        or url.port != 5434
        or url.database != "servicedesk_test"
        or url.username != "servicedesk_test"
    ):
        pytest.fail("Unsafe integration database target")

    # Import the application only after checking the environment.
    from fastapi.testclient import TestClient

    from app.core.config import get_settings
    from app.core.database import get_db
    from app.main import app

    if get_settings().database_url != database_url:
        pytest.fail("Application settings do not match test database")

    engine = create_engine(
        database_url,
        pool_pre_ping=True,
        connect_args={"connect_timeout": 5},
    )
    sessions = sessionmaker(bind=engine, expire_on_commit=False)

    def clear_test_data():
        with engine.begin() as connection:
            database, user = connection.execute(
                text("SELECT current_database(), current_user")
            ).one()

            if database != "servicedesk_test" or user != "servicedesk_test":
                pytest.fail("Unsafe database identity; cleanup refused")

            connection.execute(
                text(
                    "TRUNCATE TABLE "
                    "public.bookings, public.services, public.users"
                )
            )

    def override_db():
        with sessions() as session:
            yield session

    previous_overrides = app.dependency_overrides.copy()

    try:
        clear_test_data()
        app.dependency_overrides[get_db] = override_db

        with TestClient(app) as client:
            yield SimpleNamespace(
                client=client,
                sessions=sessions,
                password=secrets.token_urlsafe(24),
            )
    finally:
        app.dependency_overrides.clear()
        app.dependency_overrides.update(previous_overrides)
        try:
            clear_test_data()
        finally:
            engine.dispose()
@pytest.fixture
def booking_scenario(integration_context):
    from datetime import datetime, timedelta, timezone

    from app.core.security import hash_password
    from app.models import User
    from app.models.enums import UserRole

    context = integration_context
    client = context.client

    customers = []
    for email in ["owner@example.com", "other@example.com"]:
        response = client.post(
            "/api/v1/auth/register",
            json={
                "email": email,
                "full_name": "Integration Customer",
                "password": context.password,
            },
        )
        assert response.status_code == 201, response.text
        customers.append(response.json())

    # Explicit test-only admin setup, never public registration.
    with context.sessions() as db:
        db.add(
            User(
                email="admin@example.com",
                full_name="Integration Admin",
                hashed_password=hash_password(context.password),
                role=UserRole.ADMIN,
                is_active=True,
            )
        )
        db.commit()

    def login_headers(email):
        response = client.post(
            "/api/v1/auth/login",
            json={
                "email": email,
                "password": context.password,
            },
        )
        assert response.status_code == 200, response.text
        return {
            "Authorization": f"Bearer {response.json()['access_token']}"
        }

    owner_headers = login_headers("owner@example.com")
    other_headers = login_headers("other@example.com")
    admin_headers = login_headers("admin@example.com")

    response = client.post(
        "/api/v1/services",
        headers=admin_headers,
        json={
            "name": "Integration Repair",
            "description": "Test service",
            "price": "49.99",
            "duration_minutes": 60,
        },
    )
    assert response.status_code == 201, response.text
    service = response.json()

    booking_payload = {
        "service_id": service["id"],
        "scheduled_at": (
            datetime.now(timezone.utc) + timedelta(days=7)
        ).isoformat(),
        "notes": "Integration booking",
    }

    response = client.post(
        "/api/v1/bookings",
        headers=owner_headers,
        json=booking_payload,
    )
    assert response.status_code == 201, response.text

    return SimpleNamespace(
        client=client,
        sessions=context.sessions,
        owner=customers[0],
        other=customers[1],
        owner_headers=owner_headers,
        other_headers=other_headers,
        admin_headers=admin_headers,
        service=service,
        booking=response.json(),
        booking_payload=booking_payload,
    )