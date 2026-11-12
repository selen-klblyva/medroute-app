"""SQLite engine and session dependency."""
from collections.abc import Iterator

from sqlmodel import Session, SQLModel, create_engine

from app.config import get_settings

_url = get_settings().database_url
engine = create_engine(
    _url, connect_args={"check_same_thread": False} if _url.startswith("sqlite") else {}
)


def create_db() -> None:
    from app import models  # noqa: F401  (register tables)

    SQLModel.metadata.create_all(engine)
    _add_missing_columns()


# Columns added after the first release: (table, column, SQL type + default).
_ADDED_COLUMNS = [("hospitals", "resus_beds", "INTEGER NOT NULL DEFAULT 0")]


def _add_missing_columns() -> None:
    """Tiny forward-only migration for existing SQLite demo DBs (create_all never alters)."""
    if not _url.startswith("sqlite"):
        return
    with engine.begin() as conn:
        for table, col, ddl in _ADDED_COLUMNS:
            cols = {r[1] for r in conn.exec_driver_sql(f"PRAGMA table_info({table})")}
            if cols and col not in cols:
                conn.exec_driver_sql(f"ALTER TABLE {table} ADD COLUMN {col} {ddl}")


def drop_db() -> None:
    from app import models  # noqa: F401

    SQLModel.metadata.drop_all(engine)


def get_session() -> Iterator[Session]:
    with Session(engine) as session:
        yield session
