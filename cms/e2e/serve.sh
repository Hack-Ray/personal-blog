#!/usr/bin/env bash
# Usage: serve.sh <port> <admin password>
# Serves the built CMS on a new, empty database. E2E_DATABASE_URL names that database, which is DROPPED first, so its
# name must end in _e2e. The backend gets no other settings, so it has no GitHub credentials and cannot publish the site.
set -euo pipefail
url="${E2E_DATABASE_URL:-postgresql+psycopg://blog:blog@127.0.0.1:5432/blog_e2e}"
cd "$(dirname "$0")/../../backend"
clean_env=(env -i PATH="$PATH" HOME="$HOME" DATABASE_URL="$url" ALLOWED_HOSTS=127.0.0.1)
"${clean_env[@]}" uv run python - <<'PY'
import os
import sys

from sqlalchemy import create_engine, make_url, text

url = make_url(os.environ["DATABASE_URL"])
if not url.database.endswith("_e2e"):
    sys.exit("the database name in E2E_DATABASE_URL must end in _e2e")
with create_engine(url.set(database="postgres"), isolation_level="AUTOCOMMIT").connect() as conn:
    conn.execute(text(f'DROP DATABASE IF EXISTS "{url.database}" WITH (FORCE)'))
    conn.execute(text(f'CREATE DATABASE "{url.database}"'))
PY
"${clean_env[@]}" uv run alembic upgrade head
"${clean_env[@]}" uv run python -c "
import sys
from blog.auth import set_password
from blog.db import SessionLocal
with SessionLocal() as s:
    set_password(s, sys.argv[1])" "$2"
exec "${clean_env[@]}" uv run uvicorn blog.api:app --host 127.0.0.1 --port "$1" --log-level warning
