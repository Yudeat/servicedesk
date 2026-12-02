from pydantic import BaseModel

from app.schemas.auth import UserResponse


class UserListResponse(BaseModel):
    items: list[UserResponse]
    total: int
    limit: int
    offset: int