
# ServiceDesk
### Service Booking & Order Management System

A full-stack application built for the **Fourteen Zones Technology PL assessment**.

ServiceDesk enables customers to browse services, submit booking requests, and track their progress. Administrators manage the service catalog and oversee bookings through a defined status lifecycle.

## Live Demo

| Resource | URL |
|---|---|
| Application | https://servicedesk-bay.vercel.app |
| Login | https://servicedesk-bay.vercel.app/login |
| Backend API | https://servicedesk-kjrm.onrender.com |
| API documentation | https://servicedesk-kjrm.onrender.com/docs |
| Database readiness | https://servicedesk-kjrm.onrender.com/health/ready |

**Reviewer access:** Register a customer account through the application. Administrator credentials are provided privately with the submission.

> **Demo hosting note:** The backend runs on a Render Free instance and may take time to wake after inactivity. If the first request times out, open the readiness endpoint, wait for a successful response, and retry. The frontend currently uses a 10-second backend request timeout.

## Features

### Customer
- Account registration and login.
- Customer dashboard.
- Service listing and detail pages.
- Booking requests with a preferred date/time and optional notes.
- Personal booking history and status tracking.
- Logout and protected account pages.

### Administrator
- Role-protected administration dashboard.
- Service creation, editing, and availability management.
- Booking management.
- Booking status updates.

### Booking Lifecycle

```text
PENDING ────────→ CONFIRMED ────────→ IN_PROGRESS ────────→ COMPLETED
   │                 │
   └──→ CANCELLED ←──┘
```

`COMPLETED` and `CANCELLED` are terminal states.

Bookings are preferred-time requests rather than guaranteed staff reservations. Capacity allocation and overlapping-request prevention are outside the current scope.

## Technology Stack

| Layer | Technology |
|---|---|
| Frontend | Next.js App Router, React, TypeScript, Tailwind CSS |
| Backend | Python 3.11+, FastAPI, Pydantic |
| Persistence | Synchronous SQLAlchemy, Psycopg 3, PostgreSQL |
| Migrations | Alembic |
| Authentication | JWT, Argon2 password hashing |
| Local infrastructure | Docker, Docker Compose |
| Hosting | Vercel, Render, Neon |

## Architecture

```text
Browser
   │ HTTPS
   ▼
Next.js application
   │ Server-side backend requests
   ▼
FastAPI REST API
   │ SQLAlchemy / Psycopg 3
   ▼
PostgreSQL
```

The Next.js server layer handles session cookies and forwards authenticated requests to FastAPI. FastAPI implements application behavior and database access.

Database credentials and the JWT signing secret remain backend configuration; they are not exposed through frontend public environment variables.

### Repository Structure

```text
servicedesk/
├── backend/
│   ├── app/
│   │   ├── api/
│   │   ├── commands/
│   │   ├── core/
│   │   ├── models/
│   │   └── schemas/
│   ├── migrations/
│   ├── scripts/
│   ├── tests/
│   ├── Dockerfile
│   ├── requirements.txt
│   └── requirements-dev.txt
├── frontend/
│   ├── src/
│   │   ├── app/
│   │   └── lib/
│   ├── Dockerfile
│   ├── package.json
│   └── package-lock.json
├── docs/
│   └── architecture.md
├── compose.yaml
├── compose.test.yaml
└── README.md
```

## Security

- Argon2 password hashing.
- JWT authentication.
- HTTP-only session cookies.
- `SameSite=Lax` cookies.
- Secure production cookies with a `__Host-` prefix.
- Origin validation for frontend mutation requests.
- Role-specific customer and administrator access.
- Backend input validation.
- TLS-encrypted Neon database connections.
- Separate application and integration-test databases.

## Data Model

```mermaid
erDiagram
    USERS ||--o{ BOOKINGS : submits
    SERVICES ||--o{ BOOKINGS : requested_for

    USERS {
        uuid id PK
        varchar email UK
        varchar full_name
        varchar hashed_password
        enum role
        boolean is_active
        timestamptz created_at
        timestamptz updated_at
    }

    SERVICES {
        uuid id PK
        varchar name
        text description
        numeric price
        integer duration_minutes
        boolean is_active
        timestamptz created_at
        timestamptz updated_at
    }

    BOOKINGS {
        uuid id PK
        uuid customer_id FK
        uuid service_id FK
        timestamptz scheduled_at
        text notes
        enum status
        numeric total_price
        integer duration_minutes
        timestamptz created_at
        timestamptz updated_at
    }
```

### Database Design
- UUID primary keys.
- Unique customer email addresses.
- Timezone-aware timestamps.
- Non-negative service and booking prices.
- Positive service and booking durations.
- Restricted deletion of users and services referenced by bookings.
- Booking price and duration snapshots captured at creation.
- Indexes supporting customer history, service lookup, and status/date queries.

`updated_at` is maintained through SQLAlchemy application updates, not a database trigger for arbitrary SQL.

See [Architecture Documentation](docs/architecture.md) for additional details.

## Run Locally

### Prerequisites
- Git
- Docker
- Docker Compose

For development outside Docker:
- Python 3.11+
- Node.js 22 and npm
- PostgreSQL

### 1. Clone

```bash
git clone https://github.com/Yudeat/servicedesk.git
cd servicedesk
```

### 2. Configure Environment Variables

For a fresh checkout:

```bash
cp .env.example .env
```

Configure the root `.env` using the supplied example:

```text
POSTGRES_DB
POSTGRES_USER
POSTGRES_PASSWORD
DOCKER_DATABASE_URL
JWT_SECRET
ACCESS_TOKEN_EXPIRE_MINUTES
APP_ORIGIN
```

Use a strong JWT secret of at least 32 characters.

`DOCKER_DATABASE_URL` must use:
- The `postgresql+psycopg` driver.
- The Compose hostname `db`.
- PostgreSQL container port `5432`.
- Percent-encoded credentials where necessary.

Use `http://localhost:3000` as the local `APP_ORIGIN`.

> **Existing installation:** Back up the database and preserve current credentials before starting the stack, because startup runs migrations. Do not overwrite an existing `.env` blindly, reuse test credentials, or delete persistent database volumes.

### 3. Start the Application

```bash
docker compose --env-file .env up --build -d
docker compose --env-file .env ps
```

Compose starts PostgreSQL, applies Alembic migrations, and starts the backend and frontend with health-based dependencies.

| Component | Local Address |
|---|---|
| Frontend | http://localhost:3000 |
| Backend | http://localhost:8000 |
| API documentation | http://localhost:8000/docs |
| Application PostgreSQL | localhost:5433 |
| Integration-test PostgreSQL | localhost:5434 |

### 4. Create a Local Administrator

```bash
docker compose --env-file .env exec backend \
  python -m app.commands.create_admin \
  --email admin@example.com \
  --name "ServiceDesk Administrator"
```

The command prompts for a password and confirmation. The password must contain at least 12 characters.

An existing account with the same email is not modified.

This command targets the local Compose database, not Neon.

### 5. Check Health

```bash
curl --fail http://localhost:8000/health
curl --fail http://localhost:8000/health/ready
```

### Stop Services

```bash
docker compose --env-file .env down
```

Do not add `-v` unless intentionally deleting database volumes after a reviewed backup.

## Deployment

The deployed application uses:

| Component | Provider |
|---|---|
| Next.js frontend | Vercel |
| FastAPI backend | Render |
| PostgreSQL | Neon |

### Vercel

| Setting | Value |
|---|---|
| Framework | Next.js |
| Root directory | `frontend` |
| Install command | `npm ci` |
| Build command | `npm run build` |
| Output directory | Framework default |

Production environment:

```dotenv
BACKEND_API_URL=https://servicedesk-kjrm.onrender.com
APP_ORIGIN=https://servicedesk-bay.vercel.app
```

`APP_ORIGIN` must match the exact frontend origin used for authentication and mutations. Redeploy after changing environment variables.

Do not place database credentials or the JWT signing secret in Vercel frontend configuration.

### Render

| Setting | Value |
|---|---|
| Runtime | Docker |
| Root directory | `backend` |
| Dockerfile | `./Dockerfile` |
| Build context | `.` |
| Port | `8000` |
| Health check | `/health/ready` |

Required environment variables:

```text
DATABASE_URL
JWT_SECRET
ACCESS_TOKEN_EXPIRE_MINUTES
PORT
```

### Neon

The backend uses `postgresql+psycopg` with TLS-enabled connection parameters.

The deployment database was initialized to Alembic revision:

```text
6fdc72762a4f
```

Local and deployed databases are independent. Accounts, services, and bookings created locally are not automatically available in the live application.

**Neon CLI caution:** Initialization and deployment commands may update local environment files. Back up existing configuration and use an isolated private file when pulling deployment credentials.

## Development and Testing

### Frontend

```bash
cd frontend
npm ci
npm run dev
```

Quality checks:

```bash
npm run lint
npm run build
```

### Backend

From the repository root:

```bash
python3.11 -m venv backend/.venv
source backend/.venv/bin/activate

cd backend
pip install -r requirements-dev.txt
```

Configure backend environment variables using `backend/.env.example`, then run:

```bash
uvicorn app.main:app --reload
```

### Integration Tests

Integration tests use a dedicated PostgreSQL service and a private `backend/.env.test`.

Configure:

```text
TEST_POSTGRES_PASSWORD
DATABASE_URL
JWT_SECRET
```

The test database URL must target:

```text
Driver:   postgresql+psycopg
Host:     127.0.0.1
Port:     5434
User:     servicedesk_test
Database: servicedesk_test
```

Start the isolated test database from the repository root:

```bash
docker compose \
  --env-file backend/.env.test \
  -f compose.test.yaml \
  up -d postgres-test
```

With the backend virtual environment active:

```bash
cd backend
python scripts/run_integration_tests.py
```

The runner validates the database target before executing integration tests.

For migration round-trip verification on an empty test database:

```bash
python scripts/verify_test_migrations.py
```

> Migration round-trip verification performs downgrade operations. It must only target the isolated test database—never the local application database or Neon.

### Deployment Validation

Deployment setup included:
- Successful Psycopg 3 connection to Neon.
- Client-side TLS verification.
- Successful `SELECT 1`.
- Alembic migration application.
- Required-table verification.
- Alembic schema/model consistency check.

## Reviewer Walkthrough

1. Register and log in as a customer.
2. Browse the service catalog.
3. Open a service and submit a booking.
4. View the booking in My bookings.
5. Log in using the privately supplied administrator credentials.
6. Review services and bookings.
7. Update a booking status.
8. Return to the customer account to view the updated status.

## Troubleshooting

| Issue | Resolution |
|---|---|
| First request times out | Allow the free backend to wake, then retry |
| Frontend reports configuration unavailable | Check `BACKEND_API_URL` and `APP_ORIGIN`, then redeploy |
| Mutation rejected because of origin | Use the exact domain configured in `APP_ORIGIN` |
| Local account does not work online | Register a deployed account; databases are separate |
| Render cannot find Dockerfile | Check root directory and Dockerfile path |
| Backend reports missing settings | Save the required Render environment variables |
| Build runs `next run build` | Use `npm run build` instead |

## Submission

- **Repository:** https://github.com/Yudeat/servicedesk
- **Live application:** https://servicedesk-bay.vercel.app
- **Demo video:** Provided with the submission.
- **Administrator access:** Provided privately.

Passwords, JWT secrets, database connection strings, private environment files, and database backups must never be committed to the repository.
````