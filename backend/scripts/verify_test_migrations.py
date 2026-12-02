import os
from pathlib import Path
import subprocess
import sys

from dotenv import dotenv_values
from sqlalchemy import create_engine, inspect, text
from sqlalchemy.engine import make_url


BACKEND_DIR = Path(__file__).resolve().parents[1]
EXPECTED_REVISION = "6fdc72762a4f"
TABLES = {"users", "services", "bookings"}
ENUMS = {"user_role", "booking_status"}


def require(condition: bool, message: str) -> None:
    if not condition:
        raise SystemExit(message)


def main() -> None:
    values = dotenv_values(BACKEND_DIR / ".env.test")
    database_url = values.get("DATABASE_URL")
    jwt_secret = values.get("JWT_SECRET")

    require(
        bool(database_url and jwt_secret),
        "Missing private test settings",
    )

    url = make_url(database_url)

    require(
        url.drivername == "postgresql+psycopg"
        and url.host == "127.0.0.1"
        and url.port == 5434
        and url.database == "servicedesk_test"
        and url.username == "servicedesk_test",
        "Refusing migration cycle: unexpected database target",
    )

    env = os.environ.copy()
    env["DATABASE_URL"] = database_url
    env["JWT_SECRET"] = jwt_secret

    engine = create_engine(
        database_url,
        connect_args={"connect_timeout": 5},
    )

    def check_identity(connection):
        database, user = connection.execute(
            text("SELECT current_database(), current_user")
        ).one()
        require(
            database == "servicedesk_test"
            and user == "servicedesk_test",
            "Database identity mismatch; operation refused",
        )

    def enum_names(connection):
        return set(
            connection.execute(
                text(
                    """
                    SELECT t.typname
                    FROM pg_type AS t
                    JOIN pg_namespace AS n ON n.oid = t.typnamespace
                    WHERE n.nspname = 'public'
                      AND t.typtype = 'e'
                    """
                )
            ).scalars()
        )

    def alembic(*args):
        subprocess.run(
            [sys.executable, "-m", "alembic", *args],
            cwd=BACKEND_DIR,
            env=env,
            check=True,
        )

    try:
        # Refuse to remove a schema containing application data.
        with engine.connect() as connection:
            check_identity(connection)

            revisions = set(
                connection.execute(
                    text("SELECT version_num FROM public.alembic_version")
                ).scalars()
            )
            require(
                revisions == {EXPECTED_REVISION},
                "Unexpected migration revision; inspect before proceeding",
            )

            for table in sorted(TABLES):
                count = connection.scalar(
                    text(f"SELECT count(*) FROM public.{table}")
                )
                require(
                    count == 0,
                    f"Test table {table} contains data; downgrade refused",
                )

        print("Verified empty isolated test database", flush=True)

        alembic("downgrade", "base")

        with engine.connect() as connection:
            check_identity(connection)

            remaining_tables = set(
                inspect(connection).get_table_names(schema="public")
            )
            require(
                not TABLES.intersection(remaining_tables),
                "Downgrade left application tables behind",
            )
            require(
                not ENUMS.intersection(enum_names(connection)),
                "Downgrade left enum types behind",
            )

        print("Downgrade verified: tables and enums removed", flush=True)

        alembic("upgrade", "head")

        with engine.connect() as connection:
            check_identity(connection)

            restored_tables = set(
                inspect(connection).get_table_names(schema="public")
            )
            require(
                TABLES.issubset(restored_tables),
                "Upgrade did not restore application tables",
            )
            require(
                ENUMS.issubset(enum_names(connection)),
                "Upgrade did not restore enum types",
            )

            revisions = set(
                connection.execute(
                    text("SELECT version_num FROM public.alembic_version")
                ).scalars()
            )
            require(
                revisions == {EXPECTED_REVISION},
                "Unexpected revision after re-upgrade",
            )

        alembic("current")
        alembic("check")
        print("Migration cycle verified successfully")
    finally:
        engine.dispose()


if __name__ == "__main__":
    main()