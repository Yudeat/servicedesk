from fastapi import APIRouter, Response

from app.api.dependencies import CurrentUser, DbSession
from app.core.config import get_settings
from app.core.security import create_access_token
from app.schemas.auth import (
    LoginRequest,
    RegisterRequest,
    TokenResponse,
    UserResponse,
)
from app.services.auth import authenticate_user, register_user


router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.post("/register", response_model=UserResponse, status_code=201)
def register(payload: RegisterRequest, db: DbSession):
    return register_user(db, payload)


@router.post("/login", response_model=TokenResponse)
def login(
    payload: LoginRequest,
    db: DbSession,
    response: Response,
):
    user = authenticate_user(
        db,
        str(payload.email),
        payload.password,
    )
    settings = get_settings()

    response.headers["Cache-Control"] = "no-store"

    return TokenResponse(
        access_token=create_access_token(
            user.id,
            settings.jwt_secret.get_secret_value(),
            settings.access_token_expire_minutes,
        ),
        expires_in=settings.access_token_expire_minutes * 60,
    )


@router.get("/me", response_model=UserResponse)
def profile(user: CurrentUser, response: Response):
    response.headers["Cache-Control"] = "no-store"
    return user