import dataclasses
import os
from datetime import timedelta

import pytest

if "TEST_DATABASE_URL" not in os.environ:
    pytest.exit("Set TEST_DATABASE_URL to an empty, disposable PostgreSQL database.", returncode=2)


def _worker_database(url: str, worker: str) -> str:
    """Under pytest-xdist each worker gets a database of its own, beside the one named in TEST_DATABASE_URL."""
    from sqlalchemy import create_engine, make_url, text

    base = make_url(url)
    # Tests that import from tests.conftest run this file a second time.
    if base.database.endswith(f"_{worker}"):
        return url
    name = f"{base.database}_{worker}"
    server = create_engine(base, isolation_level="AUTOCOMMIT")
    with server.connect() as conn:
        conn.execute(text(f'DROP DATABASE IF EXISTS "{name}" WITH (FORCE)'))
        conn.execute(text(f'CREATE DATABASE "{name}"'))
    server.dispose()
    return base.set(database=name).render_as_string(hide_password=False)


if worker := os.environ.get("PYTEST_XDIST_WORKER"):
    os.environ["TEST_DATABASE_URL"] = _worker_database(os.environ["TEST_DATABASE_URL"], worker)
os.environ["DATABASE_URL"] = os.environ["TEST_DATABASE_URL"]

from alembic import command  # noqa: E402
from alembic.config import Config  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import bindparam, text  # noqa: E402
from sqlalchemy.dialects.postgresql import JSONB  # noqa: E402

from blog import audit, auth, config, release  # noqa: E402
from blog.api import app  # noqa: E402
from blog.db import engine  # noqa: E402

ADMIN_PASSWORD = "correct horse battery staple"
# Production cost makes every sign-in take about 0.1 s; hashes record their own
# cost, so a cheaper one only speeds the tests up.
auth._SCRYPT["n"] = 2**10
# The address the CMS is served on (docs/local-setup.md); the API refuses other hosts.
BASE_URL = "http://127.0.0.1:8000"


@pytest.fixture(scope="session", autouse=True)
def schema():
    config = Config(os.path.join(os.path.dirname(__file__), "..", "alembic.ini"))
    command.downgrade(config, "base")
    command.upgrade(config, "head")


@pytest.fixture(scope="session")
def profile_seed(schema):
    with engine.connect() as conn:
        return conn.execute(text("SELECT content FROM profile")).scalar_one()


@pytest.fixture(autouse=True)
def no_release_cooldown(monkeypatch):
    monkeypatch.setattr(release, "COOLDOWN", timedelta(0))


@pytest.fixture(autouse=True)
def clean_tables(profile_seed):
    yield
    with engine.begin() as conn:
        # The single profile row is part of the schema, so it is reset rather than truncated.
        conn.execute(text("UPDATE profile SET revision = 1, content = :seed, updated_at = now()").bindparams(bindparam("seed", profile_seed, type_=JSONB)))
        conn.execute(
            text(
                "TRUNCATE articles, topics, tags, series, images, retired_doc_ids, admin_credentials, admin_sessions, releases,"
                " sign_in_attempts, traffic_days, search_days, analytics_sources"
                " RESTART IDENTITY CASCADE"
            )
        )


@pytest.fixture(autouse=True)
def empty_audit_trail():
    audit.trail.clear()


@pytest.fixture(scope="session")
def admin_hash():
    return auth.hash_password(ADMIN_PASSWORD)


@pytest.fixture
def admin(admin_hash):
    with engine.begin() as conn:
        conn.execute(text("INSERT INTO admin_credentials (id, password_hash) VALUES (1, :h)"), {"h": admin_hash})


def sign_in(c: TestClient) -> TestClient:
    r = c.post("/api/session", json={"password": ADMIN_PASSWORD})
    assert r.status_code == 204, r.text
    return c


@pytest.fixture
def anon(admin):
    return TestClient(app, base_url=BASE_URL)


@pytest.fixture
def client(admin):
    return sign_in(TestClient(app, base_url=BASE_URL))


@pytest.fixture
def configure(monkeypatch):
    """Overrides settings for one test, as if the environment had set them."""

    def apply(**values):
        monkeypatch.setattr(config, "settings", dataclasses.replace(config.settings, **values))

    return apply


@pytest.fixture
def content(tmp_path):
    """A content repository behind a fake GitHub API (tests/local_git_api.py)."""
    from tests.local_git_api import Content

    return Content(tmp_path / "content.git")
