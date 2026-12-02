from uuid import UUID


def register_customer(context, email="customer@example.com"):
    response = context.client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "full_name": "Integration Customer",
            "password": context.password,
        },
    )
    assert response.status_code == 201, response.text
    return response.json()


def login(context, email="customer@example.com"):
    response = context.client.post(
        "/api/v1/auth/login",
        json={
            "email": email,
            "password": context.password,
        },
    )
    assert response.status_code == 200, response.text
    return {
        "Authorization": f"Bearer {response.json()['access_token']}"
    }


def test_real_registration_login_and_profile(integration_context):
    context = integration_context
    customer = register_customer(context)
    headers = login(context)

    response = context.client.get("/api/v1/auth/me", headers=headers)

    assert response.status_code == 200
    assert response.json()["id"] == customer["id"]
    assert response.json()["role"] == "CUSTOMER"

    for forbidden_field in ["password", "hashed_password", "password_hash"]:
        assert forbidden_field not in response.json()

    assert context.client.get("/api/v1/auth/me").status_code == 401
    assert context.client.get(
        "/api/v1/auth/me",
        headers={"Authorization": "Bearer invalid-token"},
    ).status_code == 401


def test_duplicate_email_uses_real_database_constraint(integration_context):
    context = integration_context
    register_customer(context)

    response = context.client.post(
        "/api/v1/auth/register",
        json={
            "email": "CUSTOMER@example.com",
            "full_name": "Duplicate Customer",
            "password": context.password,
        },
    )

    assert response.status_code == 409


def test_public_registration_cannot_create_admin(integration_context):
    context = integration_context

    response = context.client.post(
        "/api/v1/auth/register",
        json={
            "email": "admin-attempt@example.com",
            "full_name": "Admin Attempt",
            "password": context.password,
            "role": "ADMIN",
        },
    )

    assert response.status_code == 422


def test_existing_token_uses_current_database_role(integration_context):
    from app.models import User
    from app.models.enums import UserRole

    context = integration_context
    customer = register_customer(context)
    headers = login(context)

    assert context.client.get(
        "/api/v1/users", headers=headers
    ).status_code == 403

    # Test-only setup: do not expose promotion through public APIs.
    with context.sessions() as db:
        user = db.get(User, UUID(customer["id"]))
        user.role = UserRole.ADMIN
        db.commit()

    assert context.client.get(
        "/api/v1/users", headers=headers
    ).status_code == 200

    with context.sessions() as db:
        user = db.get(User, UUID(customer["id"]))
        user.role = UserRole.CUSTOMER
        db.commit()

    assert context.client.get(
        "/api/v1/users", headers=headers
    ).status_code == 403


def test_deactivation_invalidates_existing_token(integration_context):
    from app.models import User

    context = integration_context
    customer = register_customer(context)
    headers = login(context)

    with context.sessions() as db:
        user = db.get(User, UUID(customer["id"]))
        user.is_active = False
        db.commit()

    assert context.client.get(
        "/api/v1/auth/me", headers=headers
    ).status_code == 401

    response = context.client.post(
        "/api/v1/auth/login",
        json={
            "email": "customer@example.com",
            "password": context.password,
        },
    )
    assert response.status_code == 401