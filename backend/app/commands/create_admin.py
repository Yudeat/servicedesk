import argparse
from getpass import getpass

from pydantic import ValidationError
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from app.core.database import SessionLocal
from app.core.security import hash_password
from app.models import User
from app.models.enums import UserRole
from app.schemas.auth import RegisterRequest


def main() -> None:
    parser = argparse.ArgumentParser(description="Create an admin account")
    parser.add_argument("--email", required=True)
    parser.add_argument("--name", required=True)
    args = parser.parse_args()

    password = getpass("Admin password (minimum 12 characters): ")
    confirmation = getpass("Confirm password: ")

    if password != confirmation:
        raise SystemExit("Passwords do not match")

    try:
        payload = RegisterRequest(
            email=args.email,
            full_name=args.name,
            password=password,
        )
    except ValidationError:
        raise SystemExit(
            "Invalid input: check email, name, and password length"
        ) from None

    with SessionLocal() as db:
        existing = db.scalar(
            select(User).where(User.email == str(payload.email))
        )

        if existing is not None:
            raise SystemExit(
                "Email already exists; no account was changed"
            )

        admin = User(
            email=str(payload.email),
            full_name=payload.full_name,
            hashed_password=hash_password(payload.password),
            role=UserRole.ADMIN,
            is_active=True,
        )
        db.add(admin)

        try:
            db.commit()
        except IntegrityError:
            db.rollback()
            raise SystemExit(
                "Admin creation failed due to a database constraint"
            ) from None

    print("Admin account created")


if __name__ == "__main__":
    main()