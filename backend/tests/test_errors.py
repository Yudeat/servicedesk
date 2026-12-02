import logging

import pytest
from fastapi import FastAPI, HTTPException
from fastapi.testclient import TestClient
from pydantic import BaseModel, Field
from sqlalchemy.exc import SQLAlchemyError

from app.core.errors import register_exception_handlers


class ExampleRequest(BaseModel):
    password: str = Field(min_length=12)


@pytest.fixture
def client():
    test_app = FastAPI()
    register_exception_handlers(test_app)

    @test_app.get("/http/{code}")
    def known_error(code: int):
        raise HTTPException(
            status_code=code,
            detail="Known error",
            headers={"WWW-Authenticate": "Bearer"},
        )

    @test_app.post("/validate")
    def validate(payload: ExampleRequest):
        return {"ok": True}

    @test_app.get("/unexpected")
    def unexpected_error():
        raise RuntimeError("PRIVATE_EXCEPTION_CONTENT")

    @test_app.get("/database-error")
    def database_error():
        raise SQLAlchemyError("PRIVATE_SQL_AND_PARAMETERS")

    # Allow inspection of the generated 500 response.
    with TestClient(
        test_app,
        raise_server_exceptions=False,
    ) as test_client:
        yield test_client


@pytest.mark.parametrize("code", [401, 403, 404, 409, 503])
def test_known_http_errors_preserve_contract_and_headers(client, code):
    response = client.get(f"/http/{code}")

    assert response.status_code == code
    assert response.json() == {"detail": "Known error"}
    assert response.headers["WWW-Authenticate"] == "Bearer"
    assert response.headers["Cache-Control"] == "no-store"


def test_validation_error_does_not_echo_password(client):
    response = client.post(
        "/validate",
        json={"password": "secret"},
    )

    assert response.status_code == 422
    assert response.headers["Cache-Control"] == "no-store"
    assert "secret" not in response.text

    errors = response.json()["detail"]
    assert errors
    assert errors[0]["loc"] == ["body", "password"]

    for error in errors:
        assert "input" not in error
        assert "ctx" not in error


def test_unknown_route_has_consistent_error_response(client):
    response = client.get("/does-not-exist")

    assert response.status_code == 404
    assert response.json() == {"detail": "Not Found"}
    assert response.headers["Cache-Control"] == "no-store"


@pytest.mark.parametrize(
    ("path", "private_content", "error_type"),
    [
        (
            "/unexpected",
            "PRIVATE_EXCEPTION_CONTENT",
            "RuntimeError",
        ),
        (
            "/database-error",
            "PRIVATE_SQL_AND_PARAMETERS",
            "SQLAlchemyError",
        ),
    ],
)
def test_unexpected_errors_are_generic_and_logged_safely(
    client,
    caplog,
    path,
    private_content,
    error_type,
):
    with caplog.at_level(logging.ERROR, logger="app.core.errors"):
        response = client.get(path)

    assert response.status_code == 500
    assert response.json() == {"detail": "Internal server error"}
    assert response.headers["Cache-Control"] == "no-store"
    assert private_content not in response.text
    assert private_content not in caplog.text
    assert error_type in caplog.text


def test_main_registers_handlers_and_admin_listing():
    from fastapi.exceptions import RequestValidationError
    from starlette.exceptions import HTTPException as StarletteHTTPException

    from app.main import app

    assert StarletteHTTPException in app.exception_handlers
    assert RequestValidationError in app.exception_handlers
    assert Exception in app.exception_handlers

    # Check the public API schema, not internal router objects.
    paths = app.openapi()["paths"]
    assert "/api/v1/admin/bookings" in paths
    assert "get" in paths["/api/v1/admin/bookings"]