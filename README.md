# ServiceDesk

### Service Booking & Order Management System

A full-stack application built for the **Fourteen Zones Technology PL** Full-Stack Developer assessment.

Customers browse services, submit booking requests, and track their progress. Administrators manage the service catalog and move bookings through a controlled status lifecycle.

## Quick Links

| Resource | URL |
|---|---|
| Application | https://servicedesk-bay.vercel.app |
| Backend API | https://servicedesk-kjrm.onrender.com |
| API documentation | https://servicedesk-kjrm.onrender.com/docs |
| Readiness check | https://servicedesk-kjrm.onrender.com/health/ready |
| Demo video | https://youtu.be/b2GQPgpR_vU |
| Frontend CI | https://github.com/Yudeat/servicedesk/actions/workflows/ci.yml |
| Architecture notes | [docs/architecture.md](docs/architecture.md) |

**Reviewer access:** register a customer account in the application. Administrator credentials are supplied separately with the submission.

> **Hosting note:** the backend runs on a Render free instance and may sleep after inactivity. The first request can be slow. If it times out, open the readiness endpoint, wait for a successful response, and retry.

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
10. [Testing and Code Quality](#testing-and-code-quality)
11. [Continuous Integration](#continuous-integration)
12. [Deployment](#deployment)
13. [Technical Decisions](#technical-decisions)
14. [Scaling and Performance Notes](#scaling-and-performance-notes)
15. [Known Limitations](#known-limitations)
16. [Reviewer Walkthrough](#reviewer-walkthrough)
17. [Troubleshooting](#troubleshooting)
18. [Submission](#submission)

## Features

### Customer

- Registration, login, and logout.
- Customer dashboard.
- Service catalog with search, filtering, and pagination.
- Service detail pages.
- Booking requests with a preferred date/time and optional notes.
- Personal booking history and status tracking.
- Cancellation of eligible bookings.

### Administrator

- Role-protected dashboard.
- Create and edit services.
- Activate and deactivate services.
- Manage service pricing and duration.
- View bookings and filter by status and date.
- Update booking status through validated transitions.
- List users.

## Business Rules

### Booking status lifecycle

```text
PENDING ───────→ CONFIRMED ───────→ IN_PROGRESS ───────→ COMPLETED
   │                │
   └──→ CANCELLED ←─┘
```

| Current status | Allowed next status |
|---|---|
| `PENDING` | `CONFIRMED`, `CANCELLED` |
| `CONFIRMED` | `IN_PROGRESS`, `CANCELLED` |
| `IN_PROGRESS` | `COMPLETED` |
| `COMPLETED` | None — terminal |
| `CANCELLED` | None — terminal |

The transition map is maintained in the service layer. Both administrator updates and customer cancellations must follow it.

Invalid transitions return `409 Conflict`. Completed and cancelled bookings cannot be reopened.

### Customer cancellation

A customer can cancel a booking only when:

- The booking belongs to that customer.
- Its current status is `PENDING` or `CONFIRMED`.

Cancellation is not permitted once a booking is `IN_PROGRESS`, `COMPLETED`, or already `CANCELLED`.

### Booking creation

- Only active services can be booked.
- `scheduled_at` must be in the future.
- The service price and duration are copied onto the booking as `total_price` and `duration_minutes`.
- Later catalog changes do not alter those stored booking values.

### Service deactivation

Services referenced by bookings cannot be hard-deleted because of foreign key restrictions.

Administrators deactivate services using `is_active = false`. Deactivated services disappear from the active customer catalog while their booking history remains available.

## Concurrency and Data Integrity

Bookings are **preferred-time requests**, not guaranteed staff reservations.

The current model does not assign staff, enforce capacity, or reject overlapping requests. Two customers may request the same service at the same time.

### Duplicate registration

A database `UNIQUE` constraint on `users.email` prevents duplicate accounts even when registrations race.

A conflicting insert is translated into `409 Conflict` rather than an unhandled server error.

### Competing booking updates

Booking status changes use a transaction and a row lock:

```python
booking = session.execute(
    select(Booking)
    .where(Booking.id == booking_id)
    .with_for_update()
).scalar_one_or_none()

assert_transition_allowed(booking.status, new_status)
booking.status = new_status
session.commit()
```

The booking lookup must also handle missing records and enforce ownership or administrator access.

The lock serializes competing updates. Transition validation and the status write happen within the same transaction.

### Ownership enforcement

Customer booking queries include the authenticated customer's ID.

A customer requesting another customer's booking receives `404 Not Found`. Administrator endpoints use separate role checks.

### Booking snapshots

Each booking stores the price and duration read at creation time. Subsequent service edits do not update the booking snapshot.

A transaction alone does not guarantee that the service remains unchanged throughout booking creation. Stronger coordination with simultaneous service edits or deactivation requires explicit locking or another concurrency-control mechanism.

### Database guarantees

| Guarantee | Mechanism |
|---|---|
| Unique emails | `UNIQUE` constraint |
| Valid relationships | Foreign keys |
| Preservation of referenced records | `ON DELETE RESTRICT` |
| Non-negative prices | `CHECK` constraints |
| Positive durations | `CHECK` constraints |
| Valid roles and booking statuses | PostgreSQL enums |
| Efficient common lookups | Indexes on customer, service, and status/date fields |

### Future capacity-aware booking

Capacity enforcement is not implemented.

Possible extensions include:

- Staff or resource assignments.
- An explicit booking end time.
- Database exclusion constraints for single-resource overlap prevention.
- Resource-level locking and overlap checks for limited capacity.
- `409 Conflict` responses when a requested reservation cannot be accepted.

## Technology Stack

| Layer | Technology |
|---|---|
| Frontend | Next.js App Router, React, TypeScript, Tailwind CSS |
| Backend | Python 3.11+, FastAPI, Pydantic |
| Persistence | Synchronous SQLAlchemy, Psycopg 3, PostgreSQL |
| Migrations | Alembic |
| Authentication | JWT, Argon2 password hashing |
| Code quality | Prettier, Tailwind Prettier plugin, ESLint, TypeScript |
| CI | GitHub Actions |
| Security checks | Gitleaks, npm audit, Trivy |
| Container tooling | Docker, Docker Compose, Docker Buildx |
| Container registry | GitHub Container Registry |
| Hosting | Vercel, Render, Neon |

## Architecture

```text
Browser
   │ HTTPS
   ▼
Next.js application
   │ Server-side requests with Authorization header
   ▼
FastAPI REST API
   │ SQLAlchemy / Psycopg 3
   ▼
PostgreSQL
```

The Next.js server layer manages the session through an HTTP-only cookie and forwards authenticated requests to FastAPI.

The JWT is not exposed to browser JavaScript. Database credentials and the JWT signing secret belong in backend configuration.

### Backend layering

```text
API routers → Service layer → SQLAlchemy models
     │              │
 Pydantic       Configuration,
 schemas        security, errors
```

- **Routers:** request handling and response shaping.
- **Services:** business rules, ownership checks, status transitions, and transactions.
- **Schemas:** API request and response validation.
- **Models:** database mappings and relationships.
- **Exception handlers:** consistent mapping of application errors to HTTP responses.

### Repository structure

```text
servicedesk/
├── .github/
│   └── workflows/
│       └── ci.yml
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
│   │   ├── components/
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

## Authentication and Authorization

- Passwords are hashed with Argon2.
- Registration validates email format and password length.
- JWT claims include `sub`, `iat`, `exp`, `iss`, and `aud`.
- Token lifetime is configured through `ACCESS_TOKEN_EXPIRE_MINUTES`.
- Invalid or expired tokens return `401 Unauthorized`.
- Roles are `CUSTOMER` and `ADMIN`.
- Registration does not accept an administrator role.
- The initial administrator is created through a CLI command.
- Backend role checks are the source of truth for authorization.
- Session cookies are HTTP-only and use `SameSite=Lax`.
- Production cookies use `Secure` and a `__Host-` prefix.
- Frontend mutation requests validate their origin against `APP_ORIGIN`.
- Login responses use `Cache-Control: no-store`.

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

### Design notes

- UUID primary keys.
- Timezone-aware timestamps.
- Price and duration snapshots on bookings.
- Referenced users and services cannot be deleted.
- `updated_at` is maintained on application updates through SQLAlchemy, not through a database trigger.
- Schema changes are managed with Alembic migrations.

## API Overview

Interactive documentation is available at `/docs`. The OpenAPI schema is available at `/openapi.json`.

| Module | Operations | Access |
|---|---|---|
| Authentication | Register, login, profile | Public / authenticated |
| Services | Read, create, update, delete or deactivate | Read: authenticated; write: administrator |
| Bookings | Create, list own, details, cancel | Customer, own bookings only |
| Administration | List bookings, update status | Administrator |
| Users | List users | Administrator |

Common response codes:

| Status | Meaning |
|---|---|
| `201` | Resource created |
| `401` | Unauthenticated or invalid token |
| `403` | Insufficient role |
| `404` | Resource missing or not accessible to the customer |
| `409` | Conflict or invalid status transition |
| `422` | Request validation failure |

**Swagger authentication:** log in through `POST /api/v1/auth/login`, copy `access_token`, click **Authorize**, and enter the token without the `Bearer` prefix.

## Run Locally

### Prerequisites

For Docker-based setup:

- Git
- Docker
- Docker Compose

For development without Docker:

- Python 3.11+
- Node.js 22 and npm
- PostgreSQL

### 1. Clone

```bash
git clone https://github.com/Yudeat/servicedesk.git
cd servicedesk
```

### 2. Configure environment variables

```bash
cp .env.example .env
```

Review and update the values before starting the application.

| Variable | Purpose |
|---|---|
| `POSTGRES_DB` | Local database name |
| `POSTGRES_USER` | Local database user |
| `POSTGRES_PASSWORD` | Local database password |
| `DOCKER_DATABASE_URL` | SQLAlchemy URL using `postgresql+psycopg`, host `db`, and port `5432` |
| `JWT_SECRET` | Long, randomly generated signing secret |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | Access token lifetime |
| `APP_ORIGIN` | `http://localhost:3000` locally |

Percent-encode special characters in database URL credentials.

> Starting the stack runs migrations. Back up existing databases before applying migrations. Do not overwrite an existing environment file without reviewing it.

### 3. Start the stack

```bash
docker compose --env-file .env up --build -d
docker compose --env-file .env ps
```

| Component | Address |
|---|---|
| Frontend | http://localhost:3000 |
| Backend | http://localhost:8000 |
| API documentation | http://localhost:8000/docs |
| Application PostgreSQL | localhost:5433 |
| Test PostgreSQL, when started separately | localhost:5434 |

### 4. Create an administrator

```bash
docker compose --env-file .env exec backend \
  python -m app.commands.create_admin \
  --email admin@example.com \
  --name "ServiceDesk Administrator"
```

The command prompts for a password with a minimum length of 12 characters.

An existing account with the same email is left unchanged. This command targets the local database, not the deployed database.

### 5. Verify backend health

```bash
curl --fail http://localhost:8000/health
curl --fail http://localhost:8000/health/ready
```

### Stop the stack

```bash
docker compose --env-file .env down
```

Do not add `-v` unless you intend to delete the database volume.

### Run without Docker

Configure `backend/.env` from `backend/.env.example`, prepare PostgreSQL, and apply the required Alembic migrations before starting the backend.

```bash
# From the repository root
python3.11 -m venv backend/.venv
source backend/.venv/bin/activate

cd backend
pip install -r requirements-dev.txt
uvicorn app.main:app --reload
```

In another terminal:

```bash
cd frontend
npm ci
npm run dev
```

## Testing and Code Quality

### Backend integration tests

Integration tests use an isolated PostgreSQL instance and a private `backend/.env.test` file.

```bash
# From the repository root
docker compose \
  --env-file backend/.env.test \
  -f compose.test.yaml \
  up -d postgres-test

# With the backend virtual environment active
cd backend
python scripts/run_integration_tests.py
```

The runner checks that the database URL targets the expected test database at `127.0.0.1:5434` before executing tests.

### Migration round-trip verification

```bash
cd backend
python scripts/verify_test_migrations.py
```

> This command runs downgrades. Use it only against the isolated test database, never against production.

### Frontend checks

```bash
cd frontend
npm ci
npx prettier --check .
npm run lint
npx tsc --noEmit
npm test --if-present
npm run build
```

`npm test --if-present` runs tests only when a `test` script exists. Its successful exit does not establish that a frontend test suite exists.

### Fix formatting

```bash
cd frontend
npx prettier --write .
npx prettier --check .
```

Review and commit formatting changes before pushing. CI checks formatting; it does not automatically commit fixes.

## Continuous Integration

The frontend workflow is defined in:

```text
.github/workflows/ci.yml
```

### Triggers

The workflow is configured for:

- Pushes to `main`.
- Pull requests targeting `main`.
- Manual runs through `workflow_dispatch`.

Manual runs require the workflow to exist on the repository's default branch.

The workflow has no top-level path filter. Instead, a change-detection job determines whether frontend-specific jobs are required.

Frontend work is triggered by changes to:

```text
frontend/**
.github/workflows/ci.yml
```

Manual runs force frontend verification when the workflow's manual-run override is enabled.

### Pipeline

```text
Secrets scan ───────────────────────────────┐
                                            │
Detect frontend changes                     │
          │                                 │
          ▼                                 │
Format → Lint → Typecheck → Tests → Build    │
          │                                 │
          └──────────────┬──────────────────┘
                         ▼
                   Docker build
                         │
                         ▼
                    Trivy scan
                         │
                         ▼
             Publish image on push events
                         │
                         ▼
                  Frontend CI gate
```

### Jobs

| Job | Purpose |
|---|---|
| `secrets-scan` | Runs Gitleaks regardless of changed paths |
| `changes` | Determines whether frontend verification is needed |
| `verify` | Installs dependencies and checks formatting, linting, types, optional tests, and the production build |
| `docker` | Builds and scans the frontend image; publishes on push events |
| `ci-gate` | Validates required job results and provides a stable final check |

### Blocking and informational checks

| Check | Policy |
|---|---|
| Gitleaks | Blocking |
| Change detection | Blocking |
| Prettier | Blocking |
| ESLint | Blocking |
| TypeScript | Blocking |
| Frontend tests, when configured | Blocking |
| Next.js production build | Blocking |
| Docker build | Blocking |
| npm dependency vulnerability findings | Report-only |
| Trivy vulnerability findings | Report-only |
| Image publication on push events | Blocking |

The dependency audit uses:

```bash
npm audit --omit=dev --audit-level=high
```

It is configured with `continue-on-error: true`.

Trivy reports high and critical vulnerabilities with available fixes. Its `exit-code: "0"` makes vulnerability findings informational. Action setup or execution errors can still fail the job.

### Docker image publication

The image is built once, loaded locally, and scanned. The existing local image is then pushed without rebuilding.

On push events, the workflow publishes to GitHub Container Registry with:

- A short commit SHA tag.
- A `latest` tag for `main`.

Pull requests and manual runs build and scan the image but do not publish it under the current push-only conditions.

Publishing to GHCR is separate from deployment to Vercel and Render. This workflow does not itself deploy those applications.

### Required status check

Configure **Frontend CI gate** as the required check in branch protection or a repository ruleset.

The gate runs even if another job fails or is skipped. It requires:

- Successful change detection.
- A successful secrets scan.
- Successful verification and Docker jobs when frontend work is required.
- Skipped frontend jobs when frontend work is not required.

Do not treat a skipped downstream job alone as proof that upstream checks passed.

### Performance and permissions

- npm's download cache reduces dependency installation overhead.
- Next.js build cache speeds up subsequent builds.
- Docker Buildx uses GitHub Actions layer caching.
- Superseded pull-request runs are cancelled.
- Active `main` runs are not cancelled by the workflow's cancellation setting.
- Default token permissions are read-only.
- The Docker job requests package-write permission for publication.

Organization-owned repositories must configure the license required by the selected Gitleaks action.

### Running and retrying CI

To start a manual run:

```text
Actions → Frontend CI → Run workflow
```

To retry failures on the same commit:

```text
Actions → failed run → Re-run jobs → Re-run failed jobs
```

Or:

```bash
gh run rerun RUN_ID --failed
```

A retry uses the original commit. After changing source code or workflow configuration, push the fix and inspect the new run.

Formatting, linting, typechecking, tests, and building are steps within one `verify` job. Retrying that job restarts it from the beginning.

## Deployment

| Component | Provider | Configuration |
|---|---|---|
| Frontend | Vercel | Root directory: `frontend` |
| Backend | Render | Docker runtime; root directory: `backend` |
| Database | Neon | PostgreSQL with TLS |

### Vercel environment

```dotenv
BACKEND_API_URL=https://servicedesk-kjrm.onrender.com
APP_ORIGIN=https://servicedesk-bay.vercel.app
```

`APP_ORIGIN` must match the deployed frontend origin.

Redeploy after changing environment variables. Keep database credentials and the JWT signing secret out of frontend configuration.

### Render environment

Configure the backend's required settings, including:

```text
DATABASE_URL
JWT_SECRET
ACCESS_TOKEN_EXPIRE_MINUTES
PORT
```

Set the health-check path to:

```text
/health/ready
```

### Database migrations

Apply schema changes using Alembic.

Local, test, and deployed databases are independent. Creating an account locally does not create it in the deployed application.

Check the current migration revision rather than relying on a revision copied into documentation:

```bash
alembic current
```

## Technical Decisions

| Decision | Reason |
|---|---|
| Synchronous SQLAlchemy | Straightforward transaction handling and testing |
| Layered backend | Keeps business rules separate from HTTP handlers |
| Service deactivation | Preserves booking history |
| Price and duration snapshots | Protects historical booking values from catalog edits |
| Central transition map | One source of truth for booking lifecycle rules |
| Row locks for status changes | Serializes competing booking updates |
| Ownership-scoped queries | Prevents access to other customers' bookings |
| HTTP-only session cookie | Keeps tokens out of browser JavaScript |
| Argon2 password hashing | Memory-hard password hashing |
| Alembic migrations | Reproducible schema changes |
| Final CI gate | Explicitly validates upstream results |
| Scan before image publication | Provides vulnerability visibility before publishing |

## Scaling and Performance Notes

Potential bottlenecks include large administrator booking lists, read-heavy service catalog queries, and competing updates to individual bookings.

Current measures include pagination and indexes for common access patterns.

Potential extensions:

- Cache active service listings with short TTLs and explicit invalidation.
- Add connection pooling for multiple backend instances.
- Add rate limiting to registration and login.
- Move notifications into background workers.
- Add read replicas for reporting workloads.
- Introduce staff/resource capacity and reservation conflict handling.
- Add dedicated frontend tests and backend CI automation.

User-specific booking data requires careful authorization and cache isolation; it should not be placed in a shared public cache.

## Known Limitations

- Bookings are requests, not guaranteed capacity reservations.
- No overlap prevention or staff scheduling.
- No reopening of completed or cancelled bookings.
- No Redis caching, background jobs, WebSockets, or refresh tokens.
- Frontend tests are optional in CI until a `test` script is configured.
- Dependency and image vulnerability findings are currently report-only.
- The frontend workflow does not run backend integration tests or migration checks.
- GHCR publication does not automatically deploy the hosted application.
- Free-tier backend hosting can cause cold-start delays.

## Reviewer Walkthrough

1. Open the live application and register a customer account.
2. Browse the catalog and open a service.
3. Submit a booking with a future preferred date/time.
4. Find the request in **My bookings**.
5. Cancel a pending booking to exercise the cancellation rule.
6. Log in with the administrator credentials supplied with the submission.
7. Create, edit, or deactivate a service.
8. Review bookings and filter by status or date.
9. Move a booking through:
   `PENDING → CONFIRMED → IN_PROGRESS → COMPLETED`.
10. Try an invalid transition and confirm it is rejected.
11. Return to the customer account to view the updated status.
12. Review the GitHub Actions run for the submitted commit.

## Troubleshooting

| Issue | Resolution |
|---|---|
| First backend request times out | Open `/health/ready`, wait for the backend to wake, then retry |
| Frontend reports configuration unavailable | Check `BACKEND_API_URL` and `APP_ORIGIN`, then redeploy |
| Mutation rejected because of origin | Match `APP_ORIGIN` to the browser's origin |
| Local account does not work online | Register separately on the deployed application |
| Render cannot find the Dockerfile | Check the backend root directory and Dockerfile path |
| Backend reports missing settings | Configure all required backend environment variables |
| Incorrect Vercel build command | Use `npm run build`, not `next run build` |
| No manual workflow button | Add `workflow_dispatch` and commit the workflow to the default branch |
| Prettier fails CI | Run `npx prettier --write .` inside `frontend`, review, commit, and push |
| TypeScript cannot find `LayoutProps` | Generate supported Next.js types before typechecking, or use explicit layout props |
| Gate reports literal `\$1`, `\$2`, `\$3` | Remove backslashes from shell argument references or use direct result validation |
| Gate fails after another job fails | Fix the upstream job; the gate is enforcing its result |
| Action version cannot be resolved | Use a verified release tag or commit SHA |
| A rerun still shows an old error | Check the run's commit SHA; retries use the original commit |
| Manual run skips frontend jobs | Check that manual events force the frontend output to `true` |
| Docker job does not publish during a manual run | Publication is restricted to push events |

## Submission

- **Repository:** https://github.com/Yudeat/servicedesk
- **Live application:** https://servicedesk-bay.vercel.app
- **Backend API:** https://servicedesk-kjrm.onrender.com
- **API documentation:** https://servicedesk-kjrm.onrender.com/docs
- **Demo video:** https://youtu.be/b2GQPgpR_vU
- **Frontend CI:** https://github.com/Yudeat/servicedesk/actions/workflows/ci.yml
- **Administrator access:** supplied separately with the submission

Passwords, JWT secrets, database connection strings, private environment files, and database backups must never be committed. Committed environment examples contain placeholders only.
