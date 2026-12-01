from datetime import datetime, timedelta, timezone
from uuid import UUID

import jwt
from pwdlib import PasswordHash


password_hasher = PasswordHash.recommended()

ALGORITHM = "HS256"
ISSUER = "servicedesk-api"
AUDIENCE = "servicedesk-web"


def hash_password(password: str) -> str:
    return password_hasher.hash(password)


def verify_password(password: str, hashed_password: str) -> bool:
    return password_hasher.verify(password, hashed_password)


def create_access_token(
    user_id: UUID,
    secret: str,
    expires_minutes: int,
) -> str:
    now = datetime.now(timezone.utc)

    return jwt.encode(
        {
            "sub": str(user_id),
            "iat": now,
            "exp": now + timedelta(minutes=expires_minutes),
            "iss": ISSUER,
            "aud": AUDIENCE,
        },
        secret,
        algorithm=ALGORITHM,
    )


def decode_access_token(token: str, secret: str) -> UUID:
    payload = jwt.decode(
        token,
        secret,
        algorithms=[ALGORITHM],
        issuer=ISSUER,
        audience=AUDIENCE,
        options={
            "require": ["sub", "iat", "exp", "iss", "aud"],
        },
    )

    try:
        return UUID(payload["sub"])
    except (ValueError, TypeError, AttributeError) as exc:
        raise jwt.InvalidTokenError("Invalid token subject") from exc