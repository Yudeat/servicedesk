# ServiceDesk

A service booking and order management application built with FastAPI,
Next.js, TypeScript, and PostgreSQL.

Customers can browse services, request bookings, and manage their booking
history. Administrators can manage the service catalog and oversee
customer bookings.

## Technology Stack

### Backend
- Python 3.11+
- FastAPI
- SQLAlchemy
- Alembic
- Pydantic
- PostgreSQL
- JWT authentication
- Argon2 password hashing

### Frontend
- Next.js
- React
- TypeScript
- Tailwind CSS
- Reusable UI components

### Infrastructure
- Docker and Docker Compose
- Persistent PostgreSQL storage for application data
- Isolated PostgreSQL instance for integration testing

## Project Structure

```text
servicedesk/
├── backend/
│   ├── app/
│   │   ├── api/          # Routes and authorization dependencies
│   │   ├── commands/     # Administrative CLI commands
│   │   ├── core/         # Configuration, database, security, errors
│   │   ├── models/       # SQLAlchemy models
│   │   ├── schemas/      # Request and response schemas
│   │   └── services/     # Business logic
│   ├── migrations/       # Alembic migrations
│   ├── scripts/          # Test and migration verification utilities
│   ├── tests/
│   ├── requirements.txt
│   ├── requirements-dev.txt
│   └── Dockerfile
├── frontend/
│   ├── src/
│   │   ├── app/          # Pages and frontend API routes
│   │   ├── components/   # Shared and feature-specific components
│   │   └── lib/          # API clients and supporting utilities
│   └── Dockerfile
├── docs/
│   └── architecture.md
├── compose.yaml
├── compose.test.yaml
└── .env.example
```

## Prerequisites

For the Docker setup:

- Docker Engine or Docker Desktop
- Docker Compose
- Git

For running verification tools directly on the host:

- Python 3.11+
- Node.js and npm compatible with the frontend dependencies

### Local Ports

| Component | Host port |
|---|---:|
| Frontend | 3000 |
| Backend | 8000 |
| Application PostgreSQL | 5433 |
| Integration-test PostgreSQL | 5434 |

Stop any local development servers or other applications occupying these
ports before starting the Docker stack.

## Quick Start

From the repository root:

```bash
cp .env.example .env
```

Edit `.env` and replace its placeholders with real configuration values.
Do not overwrite an existing `.env` containing credentials you need to
preserve.

Validate, build, and start:

```bash
docker compose --env-file .env config --quiet
docker compose --env-file .env build
docker compose --env-file .env up -d
```

Inspect startup:

```bash
docker compose --env-file .env ps -a
docker compose --env-file .env logs --tail=100 migrate backend frontend
```

Open:

- Application: `http://localhost:3000`
- Swagger UI: `http://localhost:8000/docs`

For an existing database, create a backup before starting the full stack,
because startup applies migrations. See the database backup section below.

## Environment Configuration

### Docker Compose

The root `.env` should contain:

```dotenv
POSTGRES_DB=servicedesk
POSTGRES_USER=servicedesk
POSTGRES_PASSWORD=YOUR_DATABASE_PASSWORD

DOCKER_DATABASE_URL=postgresql+psycopg://servicedesk:YOUR_URL_ENCODED_PASSWORD@db:5432/servicedesk

JWT_SECRET=YOUR_RANDOM_SECRET
ACCESS_TOKEN_EXPIRE_MINUTES=30
APP_ORIGIN=http://localhost:3000
```

Generate secrets locally:

```bash
# Database password for a NEW database
openssl rand -hex 24

# JWT signing secret
openssl rand -hex 32
```

Important:

- Retain the original credentials when using an existing database volume.
- `POSTGRES_PASSWORD` contains the original, unencoded password.
- Reserved characters in the URL password must be percent-encoded in
  `DOCKER_DATABASE_URL`.
- A randomly generated hex password avoids URL-encoding complications.
- The database hostname inside Docker is `db`, not `localhost`.
- The JWT secret must contain at least 32 characters.
- Keep real environment files and credentials out of Git.
- `.env.example` files contain placeholders only.

Compose supplies the frontend container with:

```dotenv
BACKEND_API_URL=http://backend:8000
APP_ORIGIN=http://localhost:3000
```

### Host-Based Development

For applications running directly on the host, use the environment
examples in the respective directories.

Backend configuration:

```dotenv
DATABASE_URL=postgresql+psycopg://servicedesk:YOUR_URL_ENCODED_PASSWORD@localhost:5433/servicedesk
JWT_SECRET=YOUR_RANDOM_SECRET
ACCESS_TOKEN_EXPIRE_MINUTES=30
```

Frontend configuration:

```dotenv
BACKEND_API_URL=http://localhost:8000
APP_ORIGIN=http://localhost:3000
```

Do not use the integration-test credentials for the application database.

## Docker Startup and Health Checks

Startup follows this order:

1. PostgreSQL starts and passes its health check.
2. The migration container runs `alembic upgrade head`.
3. The backend starts and passes its database-readiness check.
4. The frontend starts.

Expected container states:

| Service | Expected state |
|---|---|
| `db` | Running and healthy |
| `migrate` | Exited with code `0` |
| `backend` | Running and healthy |
| `frontend` | Running and healthy |

The migration container exiting successfully is normal.

### Local Endpoints

| Endpoint | Purpose |
|---|---|
| `http://localhost:3000` | Frontend |
| `http://localhost:8000/docs` | Swagger UI |
| `http://localhost:8000/openapi.json` | OpenAPI schema |
| `http://localhost:8000/health` | Backend liveness |
| `http://localhost:8000/health/ready` | Database readiness |

Check availability:

```bash
curl -fsS http://localhost:8000/health/ready

curl -fsS -o /dev/null -w 'Frontend HTTP status: %{http_code}\n' \
  http://localhost:3000/login
```

Use `localhost` for local browser testing. The frontend uses secure
session cookies in production mode. Remote deployments should use HTTPS.

### Stop the Application

```bash
docker compose --env-file .env down
```

Do not add `-v` unless you intentionally want to delete persistent
database data.

### Rebuild After Changes

```bash
docker compose --env-file .env up -d --build
```

## Database Backup

Back up existing application data before applying migrations.

Start only the database and wait for its health check:

```bash
docker compose --env-file .env up -d --wait db
```

Create a private backup outside the repository:

```bash
(
  umask 077
  mkdir -p "$HOME/servicedesk-backups"

  docker compose --env-file .env exec -T db sh -c \
    'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB"' \
    > "$HOME/servicedesk-backups/backup-$(date +%Y%m%d-%H%M%S).sql" \
    && echo "Database backup succeeded."
)
```

Continue only if the command succeeds.

Backups can contain personal information. Do not commit them or publish
them as submission assets.

## Application Pages

### Customer

| Route | Purpose |
|---|---|
| `/register` | Create a customer account |
| `/login` | Sign in |
| `/dashboard` | Customer workspace |
| `/services` | Browse, search, filter, and sort services |
| `/services/[serviceId]` | View service details |
| `/services/[serviceId]/book` | Create a booking |
| `/bookings` | View and manage personal bookings |

### Administrator

| Route | Purpose |
|---|---|
| `/admin` | Administrator workspace |
| `/admin/services` | Manage services |
| `/admin/services/new` | Create a service |
| `/admin/services/[serviceId]/edit` | Edit a service |
| `/admin/bookings` | Review bookings and manage statuses |

## Administrator Setup

After migrations have succeeded and the backend is running, create an
administrator account:

```bash
docker compose --env-file .env exec backend \
  python -m app.commands.create_admin \
  --email admin@example.com \
  --name "ServiceDesk Administrator"
```

The command securely prompts for a password and confirmation. Use at
least 12 characters.

The utility creates an active administrator account. If the email
already exists, it exits without changing the existing account.

Choose an email appropriate for your environment. Do not publish real
administrator passwords or pass passwords as command-line arguments.

Sign in through the frontend after creating the account.

## Architecture

### Backend

The backend separates responsibilities into:

- **API routes:** HTTP requests, dependencies, and responses.
- **Schemas:** Pydantic request and response validation.
- **Models:** SQLAlchemy database entities.
- **Services:** Application and booking business logic.
- **Core:** Configuration, database connections, authentication utilities,
  and centralized exception handling.

Configuration is read from environment variables. Database changes are
managed through Alembic migrations.

Application API routers are registered under `/api/v1`. Swagger documents
the available operations and request/response schemas.

### Frontend

The frontend uses the Next.js App Router.

Server-side utilities communicate with FastAPI. Frontend API routes
handle authentication and mutation requests.

Authentication tokens are stored in HTTP-only cookies. Protected pages
retrieve the current user profile from the backend. Administrator pages
require an administrator role.

Role-aware navigation is a usability feature, not a substitute for
backend authorization.

### Database Relationships

The core entities are users, services, and bookings.

- One user can have multiple bookings.
- One service can be associated with multiple bookings.
- Each booking references a user and a service.

```mermaid
erDiagram
    USERS ||--o{ BOOKINGS : creates
    SERVICES ||--o{ BOOKINGS : associated_with
```

Booking records retain the booked price and duration independently of
later service edits.

See `docs/architecture.md`, the SQLAlchemy models, and the migration files
for detailed schema definitions and technical decisions.

## Booking Lifecycle

Booking statuses:

```text
PENDING
CONFIRMED
IN_PROGRESS
COMPLETED
CANCELLED
```

The required lifecycle is:

```text
PENDING      → CONFIRMED or CANCELLED
CONFIRMED    → IN_PROGRESS or CANCELLED
IN_PROGRESS  → COMPLETED
COMPLETED    → terminal
CANCELLED    → terminal
```

Booking transition logic is located in:

```text
backend/app/services/booking_states.py
```

The repository includes tests for booking-state behavior and concurrent
booking operations.

Completed or cancelled bookings should not be reopened through the
ordinary status-update workflow.

## API Documentation

FastAPI provides interactive documentation:

```text
http://localhost:8000/docs
```

The OpenAPI schema is available at:

```text
http://localhost:8000/openapi.json
```

API modules include:

- Authentication
- Users
- Services
- Customer bookings
- Administrator booking management

For protected endpoints, obtain a JWT through the login operation and use
Swagger's authentication controls according to the generated schema.

## Verification

A successful image build does not by itself verify runtime behavior.
Run automated checks and exercise the customer and administrator flows
before submission.

### Frontend

From the repository root:

```bash
cd frontend

npm ci
npm run lint
npm run build

cd ..
```

### Backend

Backend verification uses a dedicated PostgreSQL instance on port `5434`.
Never point these tests at the application database.

#### Install Test Dependencies

From the repository root:

```bash
python3 -m venv backend/.venv
source backend/.venv/bin/activate

python -m pip install -r backend/requirements-dev.txt
```

#### Configure the Isolated Test Database

Create a private `backend/.env.test` file:

```dotenv
TEST_POSTGRES_PASSWORD=YOUR_RANDOM_TEST_PASSWORD
DATABASE_URL=postgresql+psycopg://servicedesk_test:YOUR_RANDOM_TEST_PASSWORD@127.0.0.1:5434/servicedesk_test
JWT_SECRET=YOUR_RANDOM_TEST_JWT_SECRET
```

Generate separate test secrets:

```bash
openssl rand -hex 24
openssl rand -hex 32
```

Use the first output as the test password in both password fields.
Use the second output as the test JWT secret.

Do not commit `.env.test`.

#### Start the Test Database

From the repository root:

```bash
docker compose \
  -p servicedesk-tests \
  --env-file backend/.env.test \
  -f compose.test.yaml \
  up -d --wait
```

The test database uses temporary storage. Do not store application data
in it.

#### Initialize Migrations and Run Tests

Run the following against a fresh, empty test database.

The command validates the database target, applies migrations, verifies
the migration cycle, runs non-integration tests, and then runs integration
tests.

Ensure the backend virtual environment is activated:

```bash
source backend/.venv/bin/activate
cd backend

python - <<'PY'
import os
import subprocess
import sys

from dotenv import dotenv_values
from sqlalchemy.engine import make_url

values = dotenv_values(".env.test")
database_url = values.get("DATABASE_URL")
jwt_secret = values.get("JWT_SECRET")

if not database_url or not jwt_secret:
    raise SystemExit("Missing .env.test database or JWT settings")

url = make_url(database_url)

if (
    url.drivername != "postgresql+psycopg"
    or url.host != "127.0.0.1"
    or url.port != 5434
    or url.database != "servicedesk_test"
    or url.username != "servicedesk_test"
):
    raise SystemExit("Refusing to run against an unexpected database")

env = os.environ.copy()
env.update({
    "DATABASE_URL": database_url,
    "JWT_SECRET": jwt_secret,
    "TEST_DATABASE_URL": database_url,
})
env.pop("RUN_INTEGRATION_TESTS", None)

commands = [
    ["-m", "alembic", "upgrade", "head"],
    ["scripts/verify_test_migrations.py"],
    ["-m", "pytest", "tests", "--ignore=tests/integration", "-q"],
    ["scripts/run_integration_tests.py"],
]

for command in commands:
    subprocess.run(
        [sys.executable, *command],
        env=env,
        check=True,
    )

print("Backend verification completed successfully.")
PY

cd ..
```

The migration verification script expects revision `6fdc72762a4f` and
empty application tables.

It intentionally downgrades and restores the isolated test schema. It
refuses to proceed against another database target or nonempty application
tables.

If migrations change, review and update the expected revision in the
verification script.

#### Rerun Integration Tests

With the test database running and initialized:

```bash
cd backend
python scripts/run_integration_tests.py
cd ..
```

#### Stop the Test Database

From the repository root:

```bash
docker compose \
  -p servicedesk-tests \
  --env-file backend/.env.test \
  -f compose.test.yaml \
  down
```

Treat the test database as disposable. Stopping or recreating it may
remove its data; rerun initialization when necessary.

### Manual Workflow Checks

Before submission, verify:

- Customer registration and login.
- Service search, price filtering, sorting, and pagination.
- Service details and booking creation.
- Booking history and eligible cancellation.
- Administrator service creation and editing.
- Administrator booking filtering and status updates.
- Rejection of invalid booking transitions.
- Customer restrictions on administrator operations.
- Logout and authentication expiration behavior.
- Loading, error, and empty states.
- Mobile and desktop layouts.

## Troubleshooting

### Missing Compose Variables

Ensure the required settings exist in the root `.env`, not only in
`.env.example`.

```bash
docker compose --env-file .env config --quiet
```

Exported shell variables can override values in the environment file.
Remove an unwanted override when necessary:

```bash
unset DOCKER_DATABASE_URL
```

Do not print the resolved Compose configuration publicly; it may contain
secrets.

### Application Uses `servicedesk_test`

The application configuration has accidentally picked up test credentials.

The application URL should target:

```text
User: servicedesk
Host: db
Database: servicedesk
```

Integration tests must remain separate on `127.0.0.1:5434`.

### Incorrect Database User or Password

Ensure the connection URL matches the credentials already stored in the
application database.

Changing PostgreSQL container environment variables does not change
existing database roles or passwords.

Do not delete the persistent volume to fix authentication errors.

### Hostname Appears as `@db`

Check for an extra `@` or an unencoded special character in the URL
password. The hostname must be `db`.

### Port Already in Use

Stop the local development server or other application occupying the
required port.

### Migration or Startup Failure

Inspect logs:

```bash
docker compose --env-file .env logs --tail=100 migrate backend frontend
```

Do not share logs containing credentials, tokens, or personal information.

## Screenshots and Demo

Recommended screenshots:

- Customer dashboard
- Service listing and service details
- Booking creation and history
- Administrator service management
- Administrator booking management
- An error or empty state

Recommended demo sequence:

1. Register or sign in as a customer.
2. Search for a service and create a booking.
3. Review booking history and cancel an eligible request.
4. Sign in as an administrator.
5. Create or edit a service.
6. Update a booking status.
7. Demonstrate validation or an invalid operation.
8. Briefly explain the architecture and database relationships.

Demo video and deployment links can be included in the submission message
when available. Deployment is optional.

## Submission Checklist

- [ ] Docker startup and health checks verified
- [ ] Customer and administrator workflows tested
- [ ] Frontend lint and build pass
- [ ] Backend verification passes
- [x] Backend test commands documented
- [x] Administrator setup command documented
- [ ] Environment examples tracked in Git
- [ ] No secrets or private backups committed
- [ ] Architecture and database documentation reviewed
- [ ] Screenshots included
- [ ] Demo video recorded, if available
- [ ] Reviewer access to the repository confirmed