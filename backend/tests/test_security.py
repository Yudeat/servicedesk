from uuid import uuid4

import jwt
import pytest

from app.core.security import (
    create_access_token,
    decode_access_token,
    hash_password,
    verify_password,
)


# Test-only keys, never production credentials.
SECRET = "a" * 64
OTHER_SECRET = "b" * 64


def test_password_hashing():
    password = "Example-password-123!"
    hashed = hash_password(password)

    assert hashed != password
    assert verify_password(password, hashed)
    assert not verify_password("wrong-password", hashed)


def test_token_round_trip():
    user_id = uuid4()
    token = create_access_token(user_id, SECRET, 30)

    assert decode_access_token(token, SECRET) == user_id


def test_expired_token_is_rejected():
    token = create_access_token(uuid4(), SECRET, -1)

    with pytest.raises(jwt.ExpiredSignatureError):
        decode_access_token(token, SECRET)


def test_wrong_signature_is_rejected():
    token = create_access_token(uuid4(), SECRET, 30)

    with pytest.raises(jwt.InvalidSignatureError):
        decode_access_token(token, OTHER_SECRET)


def test_missing_expiration_is_rejected():
    token = jwt.encode(
        {
            "sub": str(uuid4()),
            "iat": 1,
            "iss": "servicedesk-api",
            "aud": "servicedesk-web",
        },
        SECRET,
        algorithm="HS256",
    )

    with pytest.raises(jwt.MissingRequiredClaimError):
        decode_access_token(token, SECRET)