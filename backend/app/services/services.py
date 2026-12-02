from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session
from decimal import Decimal
from typing import Literal

from sqlalchemy import func, or_, select

from app.models.service import Service
from app.schemas.services import ServiceCreateRequest
from uuid import UUID

from app.schemas.services import ServiceUpdateRequest


def create_service(
    db: Session,
    payload: ServiceCreateRequest,
) -> Service:
    service = Service(
        **payload.model_dump(),
        is_active=True,
    )
    db.add(service)

    try:
        db.commit()
    except SQLAlchemyError:
        db.rollback()
        raise

    db.refresh(service)
    return service
def list_services(
    db: Session,
    *,
    is_active: bool | None,
    search: str | None,
    min_price: Decimal | None,
    max_price: Decimal | None,
    limit: int,
    offset: int,
    sort_by: Literal["name", "price", "duration_minutes", "created_at"],
    order: Literal["asc", "desc"],
) -> tuple[list[Service], int]:
    filters = []

    if is_active is not None:
        filters.append(Service.is_active.is_(is_active))

    if search:
        filters.append(
            or_(
                Service.name.icontains(search, autoescape=True),
                Service.description.icontains(search, autoescape=True),
            )
        )

    if min_price is not None:
        filters.append(Service.price >= min_price)

    if max_price is not None:
        filters.append(Service.price <= max_price)

    total = db.scalar(
        select(func.count())
        .select_from(Service)
        .where(*filters)
    )

    sort_column = {
        "name": Service.name,
        "price": Service.price,
        "duration_minutes": Service.duration_minutes,
        "created_at": Service.created_at,
    }[sort_by]

    ordering = (
        sort_column.asc() if order == "asc" else sort_column.desc()
    )

    services = db.scalars(
        select(Service)
        .where(*filters)
        .order_by(ordering, Service.id.asc())
        .offset(offset)
        .limit(limit)
    ).all()

    return services, total or 0
def get_service(
    db: Session,
    service_id: UUID,
) -> Service | None:
    return db.get(Service, service_id)


def update_service(
    db: Session,
    service_id: UUID,
    payload: ServiceUpdateRequest,
) -> Service | None:
    try:
        service = db.get(
            Service,
            service_id,
            with_for_update=True,
        )

        if service is None:
            return None

        for field_name, value in payload.model_dump(
            exclude_unset=True,
        ).items():
            setattr(service, field_name, value)

        db.commit()
    except SQLAlchemyError:
        db.rollback()
        raise

    db.refresh(service)
    return service