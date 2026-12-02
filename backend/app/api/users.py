from typing import Annotated, Literal

from fastapi import APIRouter, Query, Response
from sqlalchemy import func, select

from app.api.dependencies import AdminUser, DbSession
from app.models import User
from app.models.enums import UserRole
from app.schemas.users import UserListResponse


router = APIRouter(prefix="/users", tags=["Users"])


@router.get("", response_model=UserListResponse)
def list_users(
    admin: AdminUser,
    db: DbSession,
    response: Response,
    limit: Annotated[int, Query(ge=1, le=100)] = 20,
    offset: Annotated[int, Query(ge=0)] = 0,
    role: UserRole | None = None,
    sort_by: Literal["created_at", "email"] = "created_at",
    order: Literal["asc", "desc"] = "desc",
):
    filters = []

    if role is not None:
        filters.append(User.role == role)

    total = db.scalar(
        select(func.count()).select_from(User).where(*filters)
    )

    sort_column = {
        "created_at": User.created_at,
        "email": User.email,
    }[sort_by]

    ordering = (
        sort_column.asc() if order == "asc" else sort_column.desc()
    )

    users = db.scalars(
        select(User)
        .where(*filters)
        .order_by(ordering, User.id)
        .offset(offset)
        .limit(limit)
    ).all()

    response.headers["Cache-Control"] = "no-store"

    return UserListResponse(
        items=users,
        total=total or 0,
        limit=limit,
        offset=offset,
    )