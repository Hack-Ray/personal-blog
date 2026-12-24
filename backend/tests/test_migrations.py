from pathlib import Path

from alembic import command
from alembic.config import Config


def test_the_migrations_build_the_tables_the_models_describe():
    command.check(Config(Path(__file__).parents[1] / "alembic.ini"))
