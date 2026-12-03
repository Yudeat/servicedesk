# ServiceDesk

### Service Booking & Order Management System

A full-stack application built for the **Fourteen Zones Technology PL** Full-Stack Developer assessment.

Customers browse services, submit booking requests, and track their progress. Administrators manage the service catalog and move bookings through a controlled status lifecycle.

## Quick Links

| Resource | URL |
|---|---|
| Application | https://servicedesk-bay.vercel.app |
| Backend API | https://servicedesk-kjrm.onrender.com |
| API documentation (Swagger) | https://servicedesk-kjrm.onrender.com/docs |
| Readiness check | https://servicedesk-kjrm.onrender.com/health/ready |
| Demo video | <!-- TODO: paste video link --> |
| Architecture notes | [docs/architecture.md](docs/architecture.md) |

**Reviewer access:** register a customer account in the app. Administrator credentials are supplied with the submission.

<!-- TODO (optional): replace the line above with a demo credentials table if you seed an admin on the deployed database. -->

> **Hosting note:** the backend runs on a Render free instance and sleeps after inactivity. The first request after a quiet period can take up to a minute. If it times out, open the readiness endpoint, wait for a successful response, then retry.

## Table of Contents

1. [Features](#features)
2. [Business Rules](#business-rules)
3. [Concurrency and Data Integrity](#concurrency-and-data-integrity)
4. [Technology Stack](#technology-stack)
5. [Architecture](#architecture)
6. [Authentication and Authorization](#authentication-and-authorization)
7. [Data Model](#data-model)
8. [API Overview](#api-overview)
9. [Run Locally](#run-locally)
10. [Testing](#testing)
11. [Deployment](#deployment)
12. [Technical Decisions](#technical-decisions)
13. [Scaling and Performance Notes](#scaling-and-performance-notes)
14. [Known Limitations](#known-limitations)
15. [Screenshots](#screenshots)
16. [Reviewer Walkthrough](#reviewer-walkthrough)
17. [Troubleshooting](#troubleshooting)

## Features

### Customer
- Registration, login, and logout.
- Customer dashboard.
- Service listing with search, filtering, and pagination.
- Service detail page.
- Booking creation with a preferred date/time and optional notes.
- Personal booking history with status tracking.
- Cancellation of eligible bookings.

### Administrator
- Role-protected admin dashboard.
- Create, edit, activate, and deactivate services; manage price and availability.
- View all bookings, filter by status and date, and open individual booking details.
- Update booking status through validated transitions.
- List users.

<!-- TODO: confirm every feature above is implemented. Delete any line that is not. -->

## Business Rules

### Booking status lifecycle

```text
PENDING ───────→ CONFIRMED ───────→ IN_PROGRESS ───────→ COMPLETED
   │                │
   └──→ CANCELLED ←─┘
```

| From | Allowed next status |
|---|---|
| `PENDING` | `CONFIRMED`, `CANCELLED` |
| `CONFIRMED` | `IN_PROGRESS`, `CANCELLED` |
| `IN_PROGRESS` | `COMPLETED` |
| `COMPLETED` | none (terminal) |
| `CANCELLED` | none (terminal) |

- The transition map lives in one place in the service layer. Every status change goes through it, whether it comes from an admin or from a customer cancellation.
- An invalid transition returns `409 Conflict` with a message naming the current and requested status.
- Reopening a terminal booking is not supported. The assessment allows this only through an explicitly defined administrative process, and none is defined here (see [Known Limitations](#known-limitations)).

### Cancellation (assumption)

The assessment says "eligible bookings" without defining eligibility. This project defines it as:

- A customer can cancel only their own booking.
- Only while it is `PENDING` or `CONFIRMED`.
- Bookings that are `IN_PROGRESS`, `COMPLETED`, or already `CANCELLED` cannot be cancelled by the customer.

<!-- TODO: if you also enforce a minimum notice window (for example 24 hours before scheduled_at), add it here. -->

### Booking creation

- Only active services can be booked.
- `scheduled_at` must be in the future.
- The service's price and duration are copied onto the booking at creation (`total_price`, `duration_minutes`). Later edits to the service do not change existing bookings.

### Deactivation instead of deletion

Services referenced by bookings cannot be hard-deleted (`ON DELETE RESTRICT`). Admins deactivate a service instead (`is_active = false`). It disappears from the customer catalog while its booking history stays intact.

## Concurrency and Data Integrity

Bookings are **preferred-time requests**, not guaranteed staff reservations. A service has no capacity limit, so two customers requesting the same time slot are both accepted. This is a deliberate scope decision and is stated here so it is not mistaken for an oversight. Everything else that can race is handled in the database or inside a transaction.

### 1. Duplicate registration

Two concurrent registrations with the same email would both pass an application-level "does this email exist?" check. The `UNIQUE` constraint on `users.email` is the real guard. The loser gets an `IntegrityError`, which is translated into `409 Conflict`, not a `500`.

### 2. Two actors changing the same booking

Example: an admin confirms a booking at the same moment the customer cancels it.

Status changes run inside a single transaction that loads the booking with a row lock:

```python
booking = session.execute(
    select(Booking).where(Booking.id == booking_id).with_for_update()
).scalar_one_or_none()

assert_transition_allowed(booking.status, new_status)  # raises 409 if invalid
booking.status = new_status
session.commit()
```

- The second request blocks until the first commits.
- It then re-reads the **new** status and validates against it, so the booking cannot end up in an impossible state such as `CANCELLED → CONFIRMED`.
- The validation and the write happen under the same lock, so there is no check-then-act gap.

### 3. Unauthorized modification

Customer booking queries filter by `customer_id == current_user.id` in the query itself. A customer requesting someone else's booking gets `404 Not Found`, not `403`, so booking IDs cannot be probed. Admin endpoints are protected by a role dependency that runs before the handler.

### 4. Price changes during booking

A booking reads the service row and writes its snapshot in one transaction. An admin changing the price mid-request cannot produce a booking with a mixed or stale price. A service deactivated between page load and submission is rejected at creation time.

### 5. Database-level guarantees

| Guarantee | Mechanism |
|---|---|
| Unique emails | `UNIQUE` on `users.email` |
| Valid relationships | Foreign keys with `ON DELETE RESTRICT` |
| Non-negative prices, positive durations | `CHECK` constraints |
| Valid roles and statuses | PostgreSQL enums |
| Fast lookups | Indexes on customer, service, and status/date |

### Adding capacity-aware booking (not implemented)

If a service needed to reject overlapping bookings, the clean approach is a PostgreSQL exclusion constraint, so the database rejects the conflict even when requests race:

```sql
CREATE EXTENSION IF NOT EXISTS btree_gist;

ALTER TABLE bookings ADD COLUMN ends_at timestamptz NOT NULL;

ALTER TABLE bookings ADD CONSTRAINT no_overlapping_bookings
  EXCLUDE USING gist (
    service_id WITH =,
    tstzrange(scheduled_at, ends_at) WITH &&
  ) WHERE (status IN ('PENDING', 'CONFIRMED', 'IN_PROGRESS'));
```

- `ends_at` is stored explicitly because `timestamptz + interval` is not immutable and cannot be used inside an index expression.
- The API would catch the exclusion violation and return `409 Conflict`.
- For limited capacity (N slots instead of one), lock the service row with `SELECT ... FOR UPDATE`, count overlapping active bookings, and insert only if under capacity.

## Technology Stack

| Layer | Technology |
|---|---|
| Frontend | Next.js App Router, React, TypeScript, Tailwind CSS |
| Backend | Python 3.11+, FastAPI, Pydantic |
| Persistence | SQLAlchemy (synchronous), Psycopg 3, PostgreSQL |
| Migrations | Alembic |
| Authentication | JWT, Argon2 password hashing |
| Local infrastructure | Docker, Docker Compose |
| Hosting | Vercel (frontend), Render (backend), Neon (database) |

## Architecture

```text
Browser
   │ HTTPS
   ▼
Next.js application (server layer holds the session cookie)
   │ server-side requests with Authorization header
   ▼
FastAPI REST API
   │ SQLAlchemy / Psycopg 3
   ▼
PostgreSQL
```

The Next.js server layer stores the session in an HTTP-only cookie and forwards authenticated requests to FastAPI. The browser never sees the JWT. Database credentials and the JWT signing secret exist only in backend configuration.

### Backend layering

```text
api/ (routers)  →  services (business rules)  →  models (SQLAlchemy)
        ↑                      ↑
    schemas (Pydantic)     core (config, security, errors)
```

- **Routers** parse requests, call a service, and shape responses. They hold no business logic.
- **Services** hold the rules: transition validation, ownership checks, price snapshots, and transactions.
- **Schemas** (Pydantic) are separate from **models** (SQLAlchemy), so API contracts and table definitions can change independently.
- **Centralized exception handlers** map domain errors to HTTP responses with a consistent body.

### Repository structure

```text
servicedesk/
├── backend/
│   ├── app/
│   │   ├── api/
│   │   ├── commands/       # CLI, e.g. create_admin
│   │   ├── core/           # config, security, DB session, error handlers
│   │   ├── models/
│   │   └── schemas/
│   ├── migrations/         # Alembic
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
│   └── package.json
├── docs/
│   └── architecture.md
├── compose.yaml
├── compose.test.yaml
└── README.md
```

## Authentication and Authorization

- **Passwords:** hashed with Argon2. Registration validates email format and password length.
- **Tokens:** JWT with `sub`, `iat`, `exp`, `iss`, and `aud` claims. Default lifetime is 30 minutes (`ACCESS_TOKEN_EXPIRE_MINUTES`). Expired or malformed tokens return `401` with `WWW-Authenticate: Bearer`, without revealing which check failed.
- **Roles:** `CUSTOMER` and `ADMIN`. Registration never accepts a role. The first admin is created through a CLI command.
- **RBAC:** role-checking dependencies guard admin endpoints. Frontend routes are also role-protected, but the backend is the source of truth.
- **Session cookies:** HTTP-only, `SameSite=Lax`, and `Secure` with a `__Host-` prefix in production.
- **CSRF:** the frontend validates the request origin on mutations against `APP_ORIGIN`.
- **Login responses** are sent with `Cache-Control: no-store`.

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

**Relationships**
- One user has many bookings. A user with bookings cannot be deleted.
- One service has many bookings. A service with bookings cannot be deleted, only deactivated.
- `total_price` and `duration_minutes` on a booking are snapshots of the service at creation time.

**Design notes**
- UUID primary keys and timezone-aware timestamps throughout.
- `updated_at` is maintained by SQLAlchemy on application updates, not by a database trigger, so raw SQL edits will not touch it.
- Schema changes go through Alembic migrations only.

## API Overview

Interactive documentation is available at `/docs` (Swagger UI) and `/openapi.json`.

| Module | Operations | Access |
|---|---|---|
| Authentication | Register, Login, Get profile | Public / authenticated |
| Services | Create, Read, Update, Delete or deactivate | Read: authenticated. Write: admin |
| Bookings | Create, List own, Get details, Cancel | Customer (own bookings only) |
| Admin | List all bookings, Update booking status | Admin |
| Users | List users | Admin |

- List endpoints support pagination, filtering, and sorting.
- Responses use appropriate status codes: `201` create, `401` unauthenticated, `403` wrong role, `404` not found or not yours, `409` conflict or invalid transition, `422` validation.
- Request and response bodies are validated with Pydantic.

**Testing protected endpoints in Swagger:** log in through `POST /api/v1/auth/login`, copy the `access_token`, click **Authorize**, and paste the token without the `Bearer` prefix.

## Run Locally

### Prerequisites

- Git, Docker, and Docker Compose

For development outside Docker: Python 3.11+, Node.js 22 with npm, and PostgreSQL.

### 1. Clone

```bash
git clone https://github.com/Yudeat/servicedesk.git
cd servicedesk
```

### 2. Configure environment variables

```bash
cp .env.example .env
```

Edit `.env`:

| Variable | Purpose |
|---|---|
| `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD` | Local database credentials |
| `DOCKER_DATABASE_URL` | Must use the `postgresql+psycopg` driver, host `db`, port `5432`, with percent-encoded credentials |
| `JWT_SECRET` | At least 32 random characters |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | Token lifetime, for example `30` |
| `APP_ORIGIN` | `http://localhost:3000` locally |

> Starting the stack runs migrations. If you already have a local database, back it up first and do not overwrite an existing `.env`.

### 3. Start the stack

```bash
docker compose --env-file .env up --build -d
docker compose --env-file .env ps
```

| Component | Address |
|---|---|
| Frontend | http://localhost:3000 |
| Backend | http://localhost:8000 |
| API docs | http://localhost:8000/docs |
| Application PostgreSQL | localhost:5433 |
| Test PostgreSQL | localhost:5434 |

### 4. Create an administrator

```bash
docker compose --env-file .env exec backend \
  python -m app.commands.create_admin \
  --email admin@example.com \
  --name "ServiceDesk Administrator"
```

The command prompts for a password (minimum 12 characters). An existing account with the same email is left unchanged. This targets the local database only.

### 5. Verify

```bash
curl --fail http://localhost:8000/health
curl --fail http://localhost:8000/health/ready
```

### Stop

```bash
docker compose --env-file .env down
```

Do not add `-v` unless you intend to delete the database volume.

### Running without Docker

```bash
# Backend
python3.11 -m venv backend/.venv
source backend/.venv/bin/activate
cd backend
pip install -r requirements-dev.txt
uvicorn app.main:app --reload   # configure backend/.env from backend/.env.example first

# Frontend (new terminal)
cd frontend
npm ci
npm run dev
```

## Testing

### Backend

Integration tests use an isolated PostgreSQL service and a private `backend/.env.test` (never committed).

```bash
# from the repository root
docker compose --env-file backend/.env.test -f compose.test.yaml up -d postgres-test

# then, with the backend virtualenv active
cd backend
python scripts/run_integration_tests.py
```

The runner validates that the database URL targets `127.0.0.1:5434` with the `servicedesk_test` user and database before running anything.

Migration round-trip check (runs downgrades, so it must only ever target the test database):

```bash
python scripts/verify_test_migrations.py
```

<!-- TODO: list what the tests cover, e.g. auth, RBAC, every status transition pair, ownership checks, duplicate registration. -->

### Frontend

```bash
cd frontend
npm run lint
npm run build
```

## Deployment

| Component | Provider | Notes |
|---|---|---|
| Next.js frontend | Vercel | Root directory `frontend` |
| FastAPI backend | Render | Docker runtime, root `backend`, health check `/health/ready` |
| PostgreSQL | Neon | TLS required |

**Vercel environment**

```dotenv
BACKEND_API_URL=https://servicedesk-kjrm.onrender.com
APP_ORIGIN=https://servicedesk-bay.vercel.app
```

`APP_ORIGIN` must exactly match the deployed frontend origin, or mutations are rejected. Redeploy after changing environment variables. Never put database credentials or the JWT secret in Vercel.

**Render environment:** `DATABASE_URL`, `JWT_SECRET`, `ACCESS_TOKEN_EXPIRE_MINUTES`, `PORT`.

**Database:** migrations were applied to Neon with Alembic (current revision `6fdc72762a4f`). Local and deployed databases are independent, so local accounts do not exist online.

## Technical Decisions

| Decision | Reasoning |
|---|---|
| Synchronous SQLAlchemy | Simpler to reason about and test. The workload is I/O-light and FastAPI runs sync handlers in a threadpool. |
| Layered backend (router → service → model) | Business rules are testable without HTTP, and routers stay thin. |
| Soft deactivation of services | Preserves booking history and satisfies the foreign key restriction. |
| Price and duration snapshots on bookings | Historical bookings stay correct after catalog edits. |
| Single transition map | One source of truth for lifecycle rules, covered by tests. |
| Row lock for status changes | Serializes competing updates so validation always sees the latest status. |
| 404 instead of 403 for others' bookings | Prevents enumeration of booking IDs. |
| Session cookie via Next.js server layer | Keeps the JWT out of browser JavaScript, which reduces XSS exposure. |
| Argon2 | Current recommended password hashing, memory-hard. |
| Alembic-only schema changes | Reproducible schema across local, test, and deployed databases. |

## Scaling and Performance Notes

- **Likely bottlenecks:** the admin booking list (large result sets), the public service listing (read-heavy), and status updates on hot rows.
- **Already in place:** pagination on list endpoints, indexes for customer history, service lookup, and status/date filters, and eager loading where relations are returned to avoid N+1 queries.
- **Redis caching (not implemented):** cache the active service list under a key such as `services:list:{filters}` with a short TTL (30 to 60 seconds). Invalidate on any service create, update, or deactivate. Bookings and anything user-specific should not be cached.
- **Horizontal scaling:** the API is stateless because the JWT carries identity, so multiple backend instances can run behind a load balancer. Add a connection pooler (such as PgBouncer or Neon's pooled endpoint) so instance count does not exhaust database connections.
- **Further steps:** read replicas for reporting queries, background workers for notifications, and rate limiting on login and registration.

## Known Limitations

- No capacity or overlap prevention: bookings are requests (see [Concurrency](#concurrency-and-data-integrity) for the design to add it).
- No administrative "reopen" flow for completed or cancelled bookings.
- No Redis caching, background jobs, WebSockets, or refresh tokens.
- The Render free tier sleeps after inactivity, so the first request can be slow.

## Screenshots

<!-- TODO: add images to docs/screenshots/ and uncomment. -->

<!--
| Page | Screenshot |
|---|---|
| Login | ![Login](docs/screenshots/login.png) |
| Service listing | ![Services](docs/screenshots/services.png) |
| Booking creation | ![Booking](docs/screenshots/booking-create.png) |
| My bookings | ![My bookings](docs/screenshots/my-bookings.png) |
| Admin dashboard | ![Admin](docs/screenshots/admin-dashboard.png) |
| Admin bookings | ![Admin bookings](docs/screenshots/admin-bookings.png) |
| Empty state | ![Empty](docs/screenshots/empty-state.png) |
| Error state | ![Error](docs/screenshots/error-state.png) |
-->

## Reviewer Walkthrough

1. Open the live app and register a customer account.
2. Browse the service catalog and open a service.
3. Submit a booking and find it in **My bookings**.
4. Cancel a pending booking to see the cancellation rule.
5. Log in with the administrator credentials supplied with the submission.
6. Review services (create, edit, deactivate) and all bookings (filter by status and date).
7. Move a booking through `PENDING → CONFIRMED → IN_PROGRESS → COMPLETED`, then try an invalid transition to see the `409`.
8. Return to the customer account to see the updated status.

## Troubleshooting

| Issue | Resolution |
|---|---|
| First request times out | The free backend is waking. Open `/health/ready`, wait for success, retry. |
| "Configuration unavailable" in the frontend | Check `BACKEND_API_URL` and `APP_ORIGIN`, then redeploy. |
| Mutation rejected for origin | `APP_ORIGIN` must exactly match the browser's origin. |
| Local account does not work online | Register again on the deployed app. Databases are separate. |
| Render cannot find the Dockerfile | Check the root directory (`backend`) and Dockerfile path. |
| Backend reports missing settings | Set all required Render environment variables. |
| Vercel build runs `next run build` | Use `npm run build`. |

## Submission

- **Repository:** https://github.com/Yudeat/servicedesk
- **Live application:** https://servicedesk-bay.vercel.app
- **Demo video:** <!-- TODO: paste link -->
- **Administrator access:** supplied with the submission

Passwords, JWT secrets, database connection strings, private environment files, and database backups are never committed. The committed `.env.example` files contain placeholders only.
