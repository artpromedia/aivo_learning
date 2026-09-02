"""Database access for the deployment-binding registry.

Drizzle owns the table (packages/db migration 0201); this service reads and
writes rows through plain SQL. No DATABASE_URL → the registry is
unavailable and every route answers the honest unavailable envelope rather
than serving from memory.
"""

from __future__ import annotations

import os
from collections.abc import Callable
from typing import TypeVar

from sqlalchemy import create_engine
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session, sessionmaker

T = TypeVar("T")

_state: dict[str, Engine | sessionmaker[Session] | None] = {
    "engine": None,
    "sessions": None,
}


def _database_url() -> str | None:
    url = os.environ.get("DATABASE_URL")
    if not url:
        return None
    # SQLAlchemy needs the psycopg2 driver marker for postgres:// URLs.
    if url.startswith("postgresql://"):
        url = url.replace("postgresql://", "postgresql+psycopg2://", 1)
    if url.startswith("postgres://"):
        url = url.replace("postgres://", "postgresql+psycopg2://", 1)
    return url


def get_engine() -> Engine | None:
    if _state["engine"] is None:
        url = _database_url()
        if url:
            _state["engine"] = create_engine(url, pool_pre_ping=True)
    engine = _state["engine"]
    return engine if isinstance(engine, Engine) else None


def get_session() -> Session | None:
    engine = get_engine()
    if engine is None:
        return None
    if _state["sessions"] is None:
        _state["sessions"] = sessionmaker(bind=engine)
    factory = _state["sessions"]
    return factory() if isinstance(factory, sessionmaker) else None


def registry_query(fn: Callable[[Session], T]) -> T | None:
    """Run ``fn`` against a registry session that is always closed after.

    Returns None when no registry is configured (the caller answers the
    honest unavailable envelope). Sync by design: async routes schedule it
    on a worker thread (``starlette.concurrency.run_in_threadpool``) so a
    registry round-trip never stalls the event loop that serves every other
    request — the same rule workload_identity.py applies to JWKS fetches.
    """
    session = get_session()
    if session is None:
        return None
    try:
        return fn(session)
    finally:
        session.close()
