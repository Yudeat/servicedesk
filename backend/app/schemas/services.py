from datetime import datetime
from decimal import Decimal
from typing import Annotated
from uuid import UUID

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    field_validator,
    model_validator,
)


ServiceName = Annotated[str, Field(min_length=1, max_length=150)]
ServiceDescription = Annotated[str, Field(min_length=1)]
ServicePrice = Annotated[
    Decimal,
    Field(
        ge=0,
        le=Decimal("9999999999.99"),
        max_digits=12,
        decimal_places=2,
        allow_inf_nan=False,
    ),
]
ServiceDuration = Annotated[
    int,
    Field(strict=True, gt=0, le=2147483647),
]


class ServiceInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    @field_validator("name", "description", mode="before", check_fields=False)
    @classmethod
    def clean_text(cls, value):
        if isinstance(value, str):
            value = value.strip()
            if not value:
                raise ValueError("Value cannot be blank")
        return value


class ServiceCreateRequest(ServiceInput):
    name: ServiceName
    description: ServiceDescription
    price: ServicePrice
    duration_minutes: ServiceDuration


class ServiceUpdateRequest(ServiceInput):
    name: ServiceName | None = None
    description: ServiceDescription | None = None
    price: ServicePrice | None = None
    duration_minutes: ServiceDuration | None = None
    is_active: bool | None = Field(default=None, strict=True)

    @model_validator(mode="after")
    def validate_update(self) -> "ServiceUpdateRequest":
        if not self.model_fields_set:
            raise ValueError("Provide at least one field to update")

        for field_name in self.model_fields_set:
            if getattr(self, field_name) is None:
                raise ValueError(f"{field_name} cannot be null")

        return self


class ServiceResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    name: str
    description: str
    price: Decimal
    duration_minutes: int
    is_active: bool
    created_at: datetime
    updated_at: datetime


class ServiceListResponse(BaseModel):
    items: list[ServiceResponse]
    total: int
    limit: int
    offset: int