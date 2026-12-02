from datetime import datetime, timezone
from decimal import Decimal
from uuid import UUID

from pydantic import (
    AwareDatetime,
    BaseModel,
    ConfigDict,
    Field,
    field_validator,
)

from app.models.enums import BookingStatus


class BookingCreateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    service_id: UUID
    scheduled_at: AwareDatetime
    notes: str | None = Field(default=None, max_length=2000)

    @field_validator("scheduled_at", mode="before")
    @classmethod
    def require_explicit_datetime(cls, value):
        if isinstance(value, datetime):
            return value

        if isinstance(value, str) and "T" in value:
            return value

        raise ValueError(
            "Use an ISO 8601 datetime with a timezone, "
            "for example 2027-01-15T10:00:00Z"
        )

    @field_validator("scheduled_at", mode="after")
    @classmethod
    def normalize_to_utc(cls, value: datetime) -> datetime:
        return value.astimezone(timezone.utc)

    @field_validator("notes", mode="after")
    @classmethod
    def clean_notes(cls, value: str | None) -> str | None:
        if value is None:
            return None

        return value.strip() or None


class BookingResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    customer_id: UUID
    service_id: UUID
    scheduled_at: AwareDatetime
    notes: str | None
    status: BookingStatus
    total_price: Decimal
    duration_minutes: int
    created_at: AwareDatetime
    updated_at: AwareDatetime


class BookingListResponse(BaseModel):
    items: list[BookingResponse]
    total: int
    limit: int
    offset: int
    
class BookingTransitionRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    status: BookingStatus