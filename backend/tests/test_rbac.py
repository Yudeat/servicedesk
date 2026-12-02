from unittest.mock import MagicMock

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.api.dependencies import get_current_user
from app.api.users import router
from app.core.database import get_db
from app.models import User
from app.models.enums import UserRole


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


def test_users_requires_authentication(test_context):
    _, client, db = test_context

    response = client.get("/api/v1/users")

    assert response.status_code == 401
    db.scalar.assert_not_called()


def test_customer_cannot_list_users(test_context):
    test_app, client, db = test_context

    test_app.dependency_overrides[get_current_user] = lambda: User(
        role=UserRole.CUSTOMER,
        is_active=True,
    )

    response = client.get("/api/v1/users")

    assert response.status_code == 403
    db.scalar.assert_not_called()


def test_admin_can_list_users(test_context):
    test_app, client, _ = test_context

    test_app.dependency_overrides[get_current_user] = lambda: User(
        role=UserRole.ADMIN,
        is_active=True,
    )

    response = client.get("/api/v1/users")

    assert response.status_code == 200
    assert response.json() == {
        "items": [],
        "total": 0,
        "limit": 20,
        "offset": 0,
    }


def test_invalid_pagination_is_rejected(test_context):
    test_app, client, _ = test_context

    test_app.dependency_overrides[get_current_user] = lambda: User(
        role=UserRole.ADMIN,
        is_active=True,
    )

    response = client.get("/api/v1/users?limit=101")

    assert response.status_code == 422