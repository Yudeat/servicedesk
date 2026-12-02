import os
from pathlib import Path
import subprocess
import sys

from dotenv import dotenv_values
from sqlalchemy.engine import make_url


BACKEND_DIR = Path(__file__).resolve().parents[1]


def main() -> None:
    values = dotenv_values(BACKEND_DIR / ".env.test")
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
        raise SystemExit("Refusing to run against unexpected database")

    env = os.environ.copy()
    env.update(
        {
            "DATABASE_URL": database_url,
            "JWT_SECRET": jwt_secret,
            "TEST_DATABASE_URL": database_url,
            "RUN_INTEGRATION_TESTS": "1",
        }
    )

    result = subprocess.run(
        [
            sys.executable,
            "-m",
            "pytest",
            "tests/integration",
            "-q",
        ],
        cwd=BACKEND_DIR,
        env=env,
    )
    raise SystemExit(result.returncode)


if __name__ == "__main__":
    main()