from decimal import Decimal
from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException, Query, Response, status

from app.api.dependencies import AdminUser, CurrentUser, DbSession
from app.models.enums import UserRole
from app.schemas.services import (
    ServiceCreateRequest,
    ServiceListResponse,
    ServiceResponse,
)
from app.services.services import create_service, list_services
from uuid import UUID

from app.schemas.services import ServiceUpdateRequest
from app.services.services import get_service, update_service


router = APIRouter(prefix="/services", tags=["Services"])


@router.post(
    "",
    response_model=ServiceResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_service_endpoint(
    payload: ServiceCreateRequest,
    admin: AdminUser,
    db: DbSession,
    response: Response,
):
    service = create_service(db, payload)
    response.headers["Cache-Control"] = "no-store"
    return service
@router.get("", response_model=ServiceListResponse)
def list_services_endpoint(
    user: CurrentUser,
    db: DbSession,
    response: Response,
    limit: Annotated[int, Query(ge=1, le=100)] = 20,
    offset: Annotated[int, Query(ge=0)] = 0,
    search: Annotated[str | None, Query(max_length=150)] = None,
    is_active: bool | None = None,
    min_price: Annotated[
        Decimal | None,
        Query(ge=0, allow_inf_nan=False),
    ] = None,
    max_price: Annotated[
        Decimal | None,
        Query(ge=0, allow_inf_nan=False),
    ] = None,
    sort_by: Literal[
        "name", "price", "duration_minutes", "created_at"
    ] = "created_at",
    order: Literal["asc", "desc"] = "desc",
):
    if user.role != UserRole.ADMIN:
        if is_active is False:
            raise HTTPException(
                status_code=403,
                detail="Only admins can list inactive services",
            )
        is_active = True

    if (
        min_price is not None
        and max_price is not None
        and min_price > max_price
    ):
        raise HTTPException(
            status_code=422,
            detail="min_price cannot exceed max_price",
        )

    normalized_search = search.strip() if search is not None else None

    services, total = list_services(
        db,
        is_active=is_active,
        search=normalized_search or None,
        min_price=min_price,
        max_price=max_price,
        limit=limit,
        offset=offset,
        sort_by=sort_by,
        order=order,
    )

    response.headers["Cache-Control"] = "no-store"

    return ServiceListResponse(
        items=services,
        total=total,
        limit=limit,
        offset=offset,
    )
@router.get("/{service_id}", response_model=ServiceResponse)
def get_service_endpoint(
    service_id: UUID,
    user: CurrentUser,
    db: DbSession,
    response: Response,
):
    service = get_service(db, service_id)

    if service is None or (
        not service.is_active
        and user.role != UserRole.ADMIN
    ):
        raise HTTPException(
            status_code=404,
            detail="Service not found",
        )

    response.headers["Cache-Control"] = "no-store"
    return service


@router.patch("/{service_id}", response_model=ServiceResponse)
def update_service_endpoint(
    service_id: UUID,
    payload: ServiceUpdateRequest,
    admin: AdminUser,
    db: DbSession,
    response: Response,
):
    service = update_service(db, service_id, payload)

    if service is None:
        raise HTTPException(
            status_code=404,
            detail="Service not found",
        )

    response.headers["Cache-Control"] = "no-store"
    return service