import secrets

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.security import hash_password, verify_password
from app.models import User
from app.models.enums import UserRole
from app.schemas.auth import RegisterRequest


# Used so unknown-email attempts still perform password verification.
DUMMY_PASSWORD_HASH = hash_password(secrets.token_urlsafe(32))


def register_user(db: Session, payload: RegisterRequest) -> User:
    user = User(
        email=str(payload.email),
        full_name=payload.full_name,
        hashed_password=hash_password(payload.password),
        role=UserRole.CUSTOMER,
    )

    db.add(user)

    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()

        diagnostic = getattr(exc.orig, "diag", None)
        constraint = getattr(diagnostic, "constraint_name", None)

        if constraint == "uq_users_email":
            raise HTTPException(
                status_code=409,
                detail="Email already registered",
            ) from None

        raise

    db.refresh(user)
    return user


def authenticate_user(
    db: Session,
    email: str,
    password: str,
) -> User:
    user = db.scalar(select(User).where(User.email == email))

    stored_hash = (
        user.hashed_password if user is not None else DUMMY_PASSWORD_HASH
    )
    password_valid = verify_password(password, stored_hash)

    if user is None or not password_valid or not user.is_active:
        raise HTTPException(
            status_code=401,
            detail="Invalid email or password",
            headers={"WWW-Authenticate": "Bearer"},
        )

    return user