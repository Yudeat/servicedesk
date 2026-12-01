# ServiceDesk Architecture

## Stack
- FastAPI with synchronous SQLAlchemy
- PostgreSQL with Alembic migrations
- React, TypeScript, Vite, and Tailwind
- Pytest
- Docker Compose

## Booking model
Bookings are requests for a preferred service date and time.
Multiple customers may request the same service at the same time.
Staff assignment, guaranteed capacity, and overlap scheduling are
outside the MVP.

## Roles
- CUSTOMER
- ADMIN

Public registration always creates a CUSTOMER.
Admins are provisioned through an explicit management command.

## Authorization
Backend endpoints enforce authentication and role permissions.
Customer booking operations also enforce ownership.
Frontend route guards are for usability, not security.

## Booking transitions
PENDING -> CONFIRMED or CANCELLED
CONFIRMED -> IN_PROGRESS or CANCELLED
IN_PROGRESS -> COMPLETED

COMPLETED and CANCELLED are terminal.

Customers may cancel only their own PENDING or CONFIRMED bookings.
Admins may perform valid transitions, but cannot bypass the state machine.

## Historical records
Services are deactivated rather than deleted.
Bookings preserve price and duration snapshots.
Existing bookings remain available after service deactivation.

## Time handling
API booking timestamps must include a timezone.
The frontend displays the timezone alongside appointment times.

## Concurrency
Status changes must validate the current state within a transaction.
Competing updates must not overwrite each other silently.
Request duplication and service capacity are separate concerns.

## Non-goals
Payments, provider scheduling, recurring bookings, rescheduling,
notifications, Redis, and WebSockets.
