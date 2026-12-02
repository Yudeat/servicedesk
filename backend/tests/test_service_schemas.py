from decimal import Decimal

import pytest
from pydantic import ValidationError

from app.schemas.services import (
    ServiceCreateRequest,
    ServiceUpdateRequest,
)


def valid_payload():
    return {
        "name": "  Laptop Repair  ",
        "description": "  Diagnosis and repair  ",
        "price": "49.99",
        "duration_minutes": 60,
    }


def test_create_normalizes_text_and_preserves_decimal():
    payload = ServiceCreateRequest(**valid_payload())

    assert payload.name == "Laptop Repair"
    assert payload.description == "Diagnosis and repair"
    assert payload.price == Decimal("49.99")
    assert payload.duration_minutes == 60


@pytest.mark.parametrize(
    ("field", "value"),
    [
        ("name", "   "),
        ("name", "x" * 151),
        ("description", "   "),
        ("price", "-0.01"),
        ("price", "12.345"),
        ("price", "10000000000.00"),
        ("price", "NaN"),
        ("price", "Infinity"),
        ("duration_minutes", 0),
        ("duration_minutes", -1),
        ("duration_minutes", 1.5),
        ("duration_minutes", True),
        ("duration_minutes", 2147483648),
    ],
)
def test_invalid_create_values_are_rejected(field, value):
    data = valid_payload()
    data[field] = value

    with pytest.raises(ValidationError):
        ServiceCreateRequest(**data)


def test_zero_price_is_allowed():
    data = valid_payload()
    data["price"] = "0.00"

    assert ServiceCreateRequest(**data).price == Decimal("0.00")


def test_unexpected_create_field_is_rejected():
    data = valid_payload()
    data["customer_id"] = "not-allowed"

    with pytest.raises(ValidationError):
        ServiceCreateRequest(**data)


def test_partial_update_contains_only_supplied_fields():
    payload = ServiceUpdateRequest(price="25.00")

    assert payload.model_dump(exclude_unset=True) == {
        "price": Decimal("25.00"),
    }


def test_empty_update_is_rejected():
    with pytest.raises(ValidationError):
        ServiceUpdateRequest()


@pytest.mark.parametrize(
    "field",
    [
        "name",
        "description",
        "price",
        "duration_minutes",
        "is_active",
    ],
)
def test_explicit_null_update_is_rejected(field):
    with pytest.raises(ValidationError):
        ServiceUpdateRequest(**{field: None})


def test_deactivation_update_is_allowed():
    payload = ServiceUpdateRequest(is_active=False)

    assert payload.model_dump(exclude_unset=True) == {
        "is_active": False,
    }


def test_unexpected_update_field_is_rejected():
    with pytest.raises(ValidationError):
        ServiceUpdateRequest(status="COMPLETED")