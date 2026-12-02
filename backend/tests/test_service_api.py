from datetime import datetime, timezone
from decimal import Decimal
from unittest.mock import MagicMock
from uuid import uuid4
from unittest.mock import patch
from uuid import UUID

from app.schemas.services import ServiceUpdateRequest
from app.schemas.services import ServiceUpdateRequest
from app.services.services import update_service

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy.exc import SQLAlchemyError

from app.api.dependencies import get_current_user
from app.api.services import router
from app.core.database import get_db
from app.models import User
from app.models.enums import UserRole
from app.models.service import Service
from app.schemas.services import ServiceCreateRequest
from app.services.services import create_service


@pytest.fixture
def test_context():
    test_app = FastAPI()
    test_app.include_router(router, prefix="/api/v1")

    db = MagicMock()

    def refresh_service(service):
        service.id = uuid4()
        service.created_at = datetime.now(timezone.utc)
        service.updated_at = service.created_at

    db.refresh.side_effect = refresh_service

    def override_db():
        yield db

    test_app.dependency_overrides[get_db] = override_db

    with TestClient(test_app) as client:
        yield test_app, client, db

    test_app.dependency_overrides.clear()


def authorize(test_app, role):
    test_app.dependency_overrides[get_current_user] = lambda: User(
        role=role,
        is_active=True,
    )


def valid_payload():
    return {
        "name": "  Laptop Repair  ",
        "description": "  Diagnosis and repair  ",
        "price": "49.99",
        "duration_minutes": 60,
    }


def test_service_creation_requires_authentication(test_context):
    _, client, db = test_context

    response = client.post(
        "/api/v1/services",
        json=valid_payload(),
    )

    assert response.status_code == 401
    db.add.assert_not_called()
    db.commit.assert_not_called()


def test_customer_cannot_create_service(test_context):
    test_app, client, db = test_context
    authorize(test_app, UserRole.CUSTOMER)

    response = client.post(
        "/api/v1/services",
        json=valid_payload(),
    )

    assert response.status_code == 403
    db.add.assert_not_called()
    db.commit.assert_not_called()


def test_admin_can_create_service(test_context):
    test_app, client, db = test_context
    authorize(test_app, UserRole.ADMIN)

    response = client.post(
        "/api/v1/services",
        json=valid_payload(),
    )

    assert response.status_code == 201
    assert response.headers["Cache-Control"] == "no-store"

    body = response.json()
    assert body["name"] == "Laptop Repair"
    assert body["description"] == "Diagnosis and repair"
    assert Decimal(body["price"]) == Decimal("49.99")
    assert body["duration_minutes"] == 60
    assert body["is_active"] is True
    assert body["id"]
    assert body["created_at"]
    assert body["updated_at"]

    service = db.add.call_args.args[0]
    assert isinstance(service, Service)
    assert service.price == Decimal("49.99")
    assert service.is_active is True

    db.add.assert_called_once()
    db.commit.assert_called_once_with()
    db.refresh.assert_called_once_with(service)
    db.rollback.assert_not_called()


@pytest.mark.parametrize(
    ("field", "value"),
    [
        ("name", "   "),
        ("price", "-1.00"),
        ("duration_minutes", 0),
        ("is_active", False),
    ],
)
def test_invalid_service_creation_does_not_write(
    test_context,
    field,
    value,
):
    test_app, client, db = test_context
    authorize(test_app, UserRole.ADMIN)

    payload = valid_payload()
    payload[field] = value

    response = client.post("/api/v1/services", json=payload)

    assert response.status_code == 422
    db.add.assert_not_called()
    db.commit.assert_not_called()


def test_create_service_rolls_back_on_commit_failure():
    db = MagicMock()
    db.commit.side_effect = SQLAlchemyError("Simulated failure")
    payload = ServiceCreateRequest(**valid_payload())

    with pytest.raises(SQLAlchemyError):
        create_service(db, payload)

    db.commit.assert_called_once_with()
    db.rollback.assert_called_once_with()
    db.refresh.assert_not_called()
    
def test_service_listing_requires_authentication(test_context):
    _, client, db = test_context

    response = client.get("/api/v1/services")

    assert response.status_code == 401
    db.scalar.assert_not_called()
    db.scalars.assert_not_called()


@pytest.mark.parametrize(
    ("role", "query", "expected_active"),
    [
        (UserRole.CUSTOMER, "", True),
        (UserRole.CUSTOMER, "?is_active=true", True),
        (UserRole.ADMIN, "", None),
        (UserRole.ADMIN, "?is_active=true", True),
        (UserRole.ADMIN, "?is_active=false", False),
    ],
)
def test_listing_applies_role_visibility(
    test_context,
    role,
    query,
    expected_active,
):
    test_app, client, _ = test_context
    authorize(test_app, role)

    with patch(
        "app.api.services.list_services",
        return_value=([], 0),
    ) as listing:
        response = client.get(f"/api/v1/services{query}")

    assert response.status_code == 200
    assert response.headers["Cache-Control"] == "no-store"
    assert response.json() == {
        "items": [],
        "total": 0,
        "limit": 20,
        "offset": 0,
    }
    assert listing.call_args.kwargs["is_active"] is expected_active


def test_customer_cannot_request_inactive_services(test_context):
    test_app, client, db = test_context
    authorize(test_app, UserRole.CUSTOMER)

    response = client.get("/api/v1/services?is_active=false")

    assert response.status_code == 403
    db.scalar.assert_not_called()
    db.scalars.assert_not_called()


def test_listing_forwards_search_filters_and_pagination(test_context):
    test_app, client, db = test_context
    authorize(test_app, UserRole.ADMIN)

    with patch(
        "app.api.services.list_services",
        return_value=([], 3),
    ) as listing:
        response = client.get(
            "/api/v1/services",
            params={
                "search": "  laptop  ",
                "min_price": "10.00",
                "max_price": "100.00",
                "limit": 5,
                "offset": 10,
                "sort_by": "price",
                "order": "asc",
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
        is_active=None,
        search="laptop",
        min_price=Decimal("10.00"),
        max_price=Decimal("100.00"),
        limit=5,
        offset=10,
        sort_by="price",
        order="asc",
    )


@pytest.mark.parametrize(
    "query",
    [
        "limit=0",
        "limit=101",
        "offset=-1",
        "sort_by=password",
        "order=sideways",
        "is_active=invalid",
        "min_price=-1",
        "max_price=-1",
        "min_price=NaN",
        "max_price=Infinity",
        "min_price=100&max_price=10",
        "search=" + "x" * 151,
    ],
)
def test_invalid_listing_parameters_do_not_query_database(
    test_context,
    query,
):
    test_app, client, db = test_context
    authorize(test_app, UserRole.ADMIN)

    response = client.get(f"/api/v1/services?{query}")

    assert response.status_code == 422
    db.scalar.assert_not_called()
    db.scalars.assert_not_called()


def test_listing_logic_builds_filtered_paginated_queries():
    from app.services.services import list_services

    db = MagicMock()
    db.scalar.return_value = 2
    db.scalars.return_value.all.return_value = []

    items, total = list_services(
        db,
        is_active=True,
        search="50%_off",
        min_price=Decimal("10.00"),
        max_price=Decimal("100.00"),
        limit=5,
        offset=10,
        sort_by="price",
        order="asc",
    )

    assert items == []
    assert total == 2

    count_query = db.scalar.call_args.args[0]
    items_query = db.scalars.call_args.args[0]

    # Both queries must use the same filters.
    assert count_query.whereclause.compare(items_query.whereclause)

    compiled = items_query.compile()
    parameters = compiled.params

    assert Decimal("10.00") in parameters.values()
    assert Decimal("100.00") in parameters.values()
    assert "50/%/_off" in parameters.values()

    sql = str(compiled)
    assert "services.is_active IS true" in sql
    assert "ORDER BY services.price ASC, services.id ASC" in sql
    assert "LIMIT" in sql
    assert "OFFSET" in sql

    db.commit.assert_not_called()


def persisted_service(*, is_active=True):
    now = datetime.now(timezone.utc)

    return Service(
        id=uuid4(),
        name="Laptop Repair",
        description="Diagnosis and repair",
        price=Decimal("49.99"),
        duration_minutes=60,
        is_active=is_active,
        created_at=now,
        updated_at=now,
    )


@pytest.mark.parametrize("method", ["get", "patch"])
def test_service_details_and_updates_require_authentication(
    test_context,
    method,
):
    _, client, db = test_context
    url = f"/api/v1/services/{uuid4()}"

    if method == "patch":
        response = client.patch(url, json={"price": "25.00"})
    else:
        response = client.get(url)

    assert response.status_code == 401
    db.get.assert_not_called()
    db.commit.assert_not_called()


@pytest.mark.parametrize(
    ("role", "is_active", "expected_status"),
    [
        (UserRole.CUSTOMER, True, 200),
        (UserRole.CUSTOMER, False, 404),
        (UserRole.ADMIN, True, 200),
        (UserRole.ADMIN, False, 200),
    ],
)
def test_service_details_visibility(
    test_context,
    role,
    is_active,
    expected_status,
):
    test_app, client, db = test_context
    authorize(test_app, role)

    service = persisted_service(is_active=is_active)
    db.get.return_value = service

    response = client.get(f"/api/v1/services/{service.id}")

    assert response.status_code == expected_status

    if expected_status == 200:
        assert response.json()["id"] == str(service.id)
        assert response.json()["is_active"] is is_active
        assert response.headers["Cache-Control"] == "no-store"

    db.commit.assert_not_called()


@pytest.mark.parametrize("method", ["get", "patch"])
def test_missing_service_returns_404(test_context, method):
    test_app, client, db = test_context
    authorize(test_app, UserRole.ADMIN)
    db.get.return_value = None
    url = f"/api/v1/services/{uuid4()}"

    if method == "patch":
        response = client.patch(url, json={"price": "25.00"})
    else:
        response = client.get(url)

    assert response.status_code == 404
    db.commit.assert_not_called()
    db.refresh.assert_not_called()


def test_customer_cannot_update_service(test_context):
    test_app, client, db = test_context
    authorize(test_app, UserRole.CUSTOMER)

    response = client.patch(
        f"/api/v1/services/{uuid4()}",
        json={"is_active": False},
    )

    assert response.status_code == 403
    db.get.assert_not_called()
    db.commit.assert_not_called()


def test_admin_partial_update_preserves_other_fields(test_context):
    test_app, client, db = test_context
    authorize(test_app, UserRole.ADMIN)
    service = persisted_service()
    original_id = service.id
    db.get.return_value = service
    db.refresh.side_effect = None

    response = client.patch(
        f"/api/v1/services/{original_id}",
        json={"price": "25.00"},
    )

    assert response.status_code == 200
    body = response.json()
    assert body["id"] == str(original_id)
    assert Decimal(body["price"]) == Decimal("25.00")
    assert body["name"] == "Laptop Repair"
    assert body["description"] == "Diagnosis and repair"
    assert body["duration_minutes"] == 60
    assert body["is_active"] is True

    db.get.assert_called_once_with(
        Service,
        original_id,
        with_for_update=True,
    )
    db.commit.assert_called_once_with()
    db.refresh.assert_called_once_with(service)
    db.delete.assert_not_called()


@pytest.mark.parametrize("target_active", [False, True])
def test_admin_can_deactivate_and_reactivate(
    test_context,
    target_active,
):
    test_app, client, db = test_context
    authorize(test_app, UserRole.ADMIN)
    service = persisted_service(is_active=not target_active)
    db.get.return_value = service
    db.refresh.side_effect = None

    response = client.patch(
        f"/api/v1/services/{service.id}",
        json={"is_active": target_active},
    )

    assert response.status_code == 200
    assert response.json()["is_active"] is target_active
    assert service.is_active is target_active
    db.commit.assert_called_once_with()
    db.delete.assert_not_called()


@pytest.mark.parametrize(
    "payload",
    [
        {},
        {"price": None},
        {"name": "   "},
        {"price": "-1.00"},
        {"duration_minutes": 0},
        {"is_active": "false"},
        {"customer_id": str(uuid4())},
    ],
)
def test_invalid_update_does_not_access_service(
    test_context,
    payload,
):
    test_app, client, db = test_context
    authorize(test_app, UserRole.ADMIN)

    response = client.patch(
        f"/api/v1/services/{uuid4()}",
        json=payload,
    )

    assert response.status_code == 422
    db.get.assert_not_called()
    db.commit.assert_not_called()


@pytest.mark.parametrize("method", ["get", "patch"])
def test_invalid_service_uuid_is_rejected(test_context, method):
    test_app, client, db = test_context
    authorize(test_app, UserRole.ADMIN)
    url = "/api/v1/services/not-a-uuid"

    if method == "patch":
        response = client.patch(url, json={"price": "25.00"})
    else:
        response = client.get(url)

    assert response.status_code == 422
    db.get.assert_not_called()


def test_update_rolls_back_on_commit_failure():
    db = MagicMock()
    service = persisted_service()
    db.get.return_value = service
    db.commit.side_effect = SQLAlchemyError("Simulated failure")

    with pytest.raises(SQLAlchemyError):
        update_service(
            db,
            service.id,
            ServiceUpdateRequest(price="25.00"),
        )

    db.rollback.assert_called_once_with()
    db.refresh.assert_not_called()