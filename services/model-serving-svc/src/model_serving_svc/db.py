"""Database access for the deployment-binding registry.

Drizzle owns the table (packages/db migration 0201); this service reads and
writes rows through plain SQL. No DATABASE_URL → the registry is
unavailable and every route answers the honest unavailable envelope rather
than serving from memory.

A CONFIGURED registry can still be unusable — refused/unresolvable host,
failed authentication, a role without CONNECT or table grants, a database
the migrations never reached, a lock held by a migration. Every such failure is BOUNDED
(connect / statement / lock / pool-checkout timeouts below, so a request can
never hang past a probe or the readiness audit's own deadline) and TYPED
(:func:`classify_registry_error` maps it onto the closed
:data:`REGISTRY_REASON_CODES` vocabulary). Callers answer a 503 unavailable
envelope — or a truthful BLOCKED_REAL_ENV read model — carrying that code and
a server-minted correlation id; the server log records the SAME id with the
exception class, SQLSTATE and a closed ``failureClass`` only. Raw driver
messages (hosts, roles, SQL text, bound parameter values) never reach a
response body or the log line.
"""

from __future__ import annotations

import json
import logging
import os
import re
import secrets
from collections.abc import Callable
from typing import Any, TypeVar

from sqlalchemy import create_engine, event, exc as sa_exc
from sqlalchemy.engine import Engine, make_url
from sqlalchemy.orm import Session, sessionmaker

T = TypeVar("T")

logger = logging.getLogger("model-serving-svc.registry")

_state: dict[str, Engine | sessionmaker[Session] | None] = {
    "engine": None,
    "sessions": None,
}

#: Registry-access bounds (env overrides; ``0`` disables a server-side bound).
#: Defaults keep every audited GET well inside the readiness audit's 10 s
#: per-request deadline and the probes' timeouts.
CONNECT_TIMEOUT_ENV = "MODEL_SERVING_DB_CONNECT_TIMEOUT_SECONDS"
STATEMENT_TIMEOUT_ENV = "MODEL_SERVING_DB_STATEMENT_TIMEOUT_MS"
LOCK_TIMEOUT_ENV = "MODEL_SERVING_DB_LOCK_TIMEOUT_MS"
POOL_TIMEOUT_ENV = "MODEL_SERVING_DB_POOL_TIMEOUT_SECONDS"
DEFAULT_CONNECT_TIMEOUT_SECONDS = 3
DEFAULT_STATEMENT_TIMEOUT_MS = 8000
DEFAULT_LOCK_TIMEOUT_MS = 5000
DEFAULT_POOL_TIMEOUT_SECONDS = 5

#: The closed vocabulary a registry failure is reported under. Stable wire
#: values — scripts/ci/model-production-readiness.mjs allowlists them.
REGISTRY_UNCONFIGURED = "registry-database-unconfigured"
REGISTRY_REASON_CODES: tuple[str, ...] = (
    REGISTRY_UNCONFIGURED,  # no DATABASE_URL
    "registry-database-unreachable",  # refused / unresolvable / connect timeout / TLS / disconnect
    "registry-database-auth-failed",  # the configured role cannot authenticate (or has no password)
    "registry-database-missing",  # DATABASE_URL names a database that does not exist
    "registry-schema-missing",  # relation/column/schema absent: migrations not applied HERE
    "registry-permission-denied",  # the role lacks CONNECT on the database or a grant on a relation
    "registry-query-timeout",  # statement_timeout / lock_timeout fired
    "registry-pool-exhausted",  # no pooled connection within the checkout bound
    "registry-query-failed",  # any other database error
)

#: The server-minted correlation id shape (the audit collector allowlists it).
CORRELATION_ID_RE = re.compile(r"^msreg-[0-9a-f]{16}$")

#: SQLSTATEs that mean "this relation / column is not in the schema". A
#: schema-TOLERANT read (a pre-C07 campaign table, a pre-ledger registry) may
#: absorb exactly the code it tolerates; a privilege, timeout or connection
#: failure is never absorbed into an empty-but-healthy answer.
UNDEFINED_TABLE = "42P01"
UNDEFINED_COLUMN = "42703"

_SQLSTATE_REASONS: dict[str, str] = {
    UNDEFINED_TABLE: "registry-schema-missing",
    UNDEFINED_COLUMN: "registry-schema-missing",
    "3F000": "registry-schema-missing",  # invalid_schema_name
    "42883": "registry-schema-missing",  # undefined_function
    "42704": "registry-schema-missing",  # undefined_object (type, ...)
    "42501": "registry-permission-denied",  # insufficient_privilege
    "57014": "registry-query-timeout",  # query_canceled (statement_timeout)
    "55P03": "registry-query-timeout",  # lock_not_available (lock_timeout)
    "28P01": "registry-database-auth-failed",  # invalid_password
    "28000": "registry-database-auth-failed",  # invalid_authorization_specification
    "3D000": "registry-database-missing",  # invalid_catalog_name
    "57P01": "registry-database-unreachable",  # admin_shutdown
    "57P02": "registry-database-unreachable",  # crash_shutdown
    "57P03": "registry-database-unreachable",  # cannot_connect_now
}

# libpq reports connect-time failures without a SQLSTATE (psycopg2 builds the
# exception from PQerrorMessage, even for a server FATAL that carried one).
# These markers — all of a row's fragments, first matching row wins — CHOOSE
# a reason code and a closed ``failureClass`` for the log line; the text
# itself is never emitted anywhere.
_CONNECT_MESSAGE_REASONS: tuple[tuple[tuple[str, ...], str, str], ...] = (
    # The role may log in but lacks CONNECT on the database (least-privilege
    # REVOKE CONNECT … FROM PUBLIC): a GRANT fix, not a secret or network fix.
    (("permission denied for database",), "registry-permission-denied", "connect-privilege-denied"),
    (("no password supplied",), "registry-database-auth-failed", "password-missing"),
    (("password authentication failed",), "registry-database-auth-failed", "password-rejected"),
    (("authentication failed",), "registry-database-auth-failed", "auth-rejected"),
    (("no pg_hba.conf entry",), "registry-database-auth-failed", "hba-rejected"),
    (("is not permitted to log in",), "registry-database-auth-failed", "role-login-disabled"),
    (('role "', "does not exist"), "registry-database-auth-failed", "role-missing"),
    (('database "', "does not exist"), "registry-database-missing", "database-missing"),
    (("connection refused",), "registry-database-unreachable", "connection-refused"),
    (("could not translate host name",), "registry-database-unreachable", "host-unresolvable"),
    (("timeout expired",), "registry-database-unreachable", "connect-timeout"),
    (("too many clients",), "registry-database-unreachable", "connection-limit"),
    (("too many connections",), "registry-database-unreachable", "connection-limit"),
    (("connection slots are reserved",), "registry-database-unreachable", "connection-limit"),
    (("server closed the connection",), "registry-database-unreachable", "connection-lost"),
    (("ssl connection has been closed",), "registry-database-unreachable", "connection-lost"),
    (("terminating connection",), "registry-database-unreachable", "connection-lost"),
    (("connection already closed",), "registry-database-unreachable", "connection-lost"),
    (("could not receive data",), "registry-database-unreachable", "connection-lost"),
    (("could not send data",), "registry-database-unreachable", "connection-lost"),
    (("ssl error",), "registry-database-unreachable", "tls-failure"),
    (("ssl syscall",), "registry-database-unreachable", "tls-failure"),
    (("does not support ssl",), "registry-database-unreachable", "tls-failure"),
    (("certificate",), "registry-database-unreachable", "tls-failure"),
)

#: The closed ``failureClass`` vocabulary of the log line. ``None`` when a
#: SQLSTATE already names the failure exactly.
FAILURE_CLASSES: frozenset[str] = frozenset(
    {row[2] for row in _CONNECT_MESSAGE_REASONS}
    | {
        "pool-checkout-timeout",
        "unclassified",
    }
)


def _int_env(name: str, default: int, minimum: int, maximum: int) -> int:
    raw = os.environ.get(name, "").strip()
    if not raw:
        return default
    try:
        value = int(raw)
    except ValueError:
        return default
    return max(minimum, min(maximum, value))


def connect_timeout_seconds() -> int:
    # libpq treats anything below 2 as 2; 0 would mean "wait forever".
    return _int_env(CONNECT_TIMEOUT_ENV, DEFAULT_CONNECT_TIMEOUT_SECONDS, 2, 60)


def statement_timeout_ms() -> int:
    return _int_env(STATEMENT_TIMEOUT_ENV, DEFAULT_STATEMENT_TIMEOUT_MS, 0, 600_000)


def lock_timeout_ms() -> int:
    return _int_env(LOCK_TIMEOUT_ENV, DEFAULT_LOCK_TIMEOUT_MS, 0, 600_000)


def pool_timeout_seconds() -> int:
    return _int_env(POOL_TIMEOUT_ENV, DEFAULT_POOL_TIMEOUT_SECONDS, 1, 60)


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


def _create_registry_engine(url: str) -> Engine:
    """The bounded registry engine. ``connect_timeout`` is a libpq client
    setting (an explicit value in DATABASE_URL wins); statement/lock timeouts
    are session settings applied by a plain ``SET`` on every new connection —
    never a startup ``options`` parameter, which a connection pooler may
    refuse."""
    connect_args: dict[str, Any] = {}
    if "connect_timeout" not in make_url(url).query:
        connect_args["connect_timeout"] = connect_timeout_seconds()
    engine = create_engine(
        url,
        pool_pre_ping=True,
        pool_timeout=pool_timeout_seconds(),
        connect_args=connect_args,
    )
    settings = [
        ("statement_timeout", statement_timeout_ms()),
        ("lock_timeout", lock_timeout_ms()),
    ]
    settings = [(name, value) for name, value in settings if value > 0]
    if settings:

        @event.listens_for(engine, "connect")
        def _bound_session(dbapi_connection: Any, _record: Any) -> None:
            # Outside any transaction, so a later rollback cannot undo it.
            previous = dbapi_connection.autocommit
            dbapi_connection.autocommit = True
            try:
                cursor = dbapi_connection.cursor()
                try:
                    for name, value in settings:
                        # Names are module literals; the value is an int.
                        cursor.execute(f"SET {name} = {int(value)}")
                finally:
                    cursor.close()
            finally:
                dbapi_connection.autocommit = previous

    return engine


def get_engine() -> Engine | None:
    if _state["engine"] is None:
        url = _database_url()
        if url:
            _state["engine"] = _create_registry_engine(url)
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


def reset_for_tests() -> None:
    """Drop the cached engine (disposing its pool) so the next access
    re-reads DATABASE_URL and the bound settings."""
    engine = _state["engine"]
    if isinstance(engine, Engine):
        engine.dispose()
    _state["engine"] = None
    _state["sessions"] = None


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


# ── Typed, sanitized failure reporting ─────────────────────────────────────


def sqlstate(exc: BaseException) -> str | None:
    """The 5-character SQLSTATE a server error carried, else None."""
    orig = getattr(exc, "orig", None)
    code = getattr(orig, "pgcode", None) or getattr(exc, "pgcode", None)
    return code if isinstance(code, str) and len(code) == 5 else None


def schema_absent(exc: BaseException, *, columns_only: bool = False) -> bool:
    """True only when the SERVER said a column (42703) — or, unless
    ``columns_only``, a relation (42P01) — is not in the schema: the one
    failure a schema-tolerant read may absorb. A missing grant (42501), a
    timeout or a connection failure is never absorbed."""
    code = sqlstate(exc)
    return code == UNDEFINED_COLUMN or (not columns_only and code == UNDEFINED_TABLE)


def classify_registry_failure(exc: BaseException) -> tuple[str, str | None]:
    """``(reasonCode, failureClass)`` for a registry failure: the
    :data:`REGISTRY_REASON_CODES` member, plus the :data:`FAILURE_CLASSES`
    member that tells an operator WHICH remedy applies (``None`` when the
    SQLSTATE already says it)."""
    if isinstance(exc, sa_exc.TimeoutError):  # QueuePool checkout bound
        return "registry-pool-exhausted", "pool-checkout-timeout"
    code = sqlstate(exc)
    if code is not None:
        if code in _SQLSTATE_REASONS:
            return _SQLSTATE_REASONS[code], None
        if code.startswith("08"):  # connection_exception class
            return "registry-database-unreachable", None
        return "registry-query-failed", None
    if isinstance(exc, sa_exc.OperationalError | sa_exc.InterfaceError | sa_exc.DisconnectionError):
        text = str(getattr(exc, "orig", None) or exc).lower()
        for fragments, reason, failure_class in _CONNECT_MESSAGE_REASONS:
            if all(fragment in text for fragment in fragments):
                return reason, failure_class
        return "registry-database-unreachable", "unclassified"
    return "registry-query-failed", "unclassified"


def classify_registry_error(exc: BaseException) -> str:
    """The :data:`REGISTRY_REASON_CODES` member for a registry failure."""
    return classify_registry_failure(exc)[0]


def new_correlation_id() -> str:
    return "msreg-" + secrets.token_hex(8)


def report_registry_failure(exc: BaseException, *, route: str) -> tuple[str, str]:
    """Classify ``exc``, log it ONCE with a fresh correlation id — exception
    class, driver class, SQLSTATE and the closed failure class only — and
    return ``(reasonCode, correlationId)`` for the response."""
    reason, failure_class = classify_registry_failure(exc)
    correlation_id = new_correlation_id()
    orig = getattr(exc, "orig", None)
    logger.error(
        json.dumps(
            {
                "event": "registry_unavailable",
                "reasonCode": reason,
                "correlationId": correlation_id,
                "route": route,
                "exceptionClass": type(exc).__name__,
                "driverClass": type(orig).__name__ if orig is not None else None,
                "sqlstate": sqlstate(exc),
                "failureClass": failure_class,
            },
            sort_keys=True,
        )
    )
    return reason, correlation_id


def unavailable_envelope(
    capability_id: str, reason_code: str, correlation_id: str | None = None
) -> dict[str, Any]:
    """The service's existing 503 ``unavailable`` envelope (as returned for
    an unconfigured registry), extended with the sanitized correlation id."""
    envelope: dict[str, Any] = {
        "state": "unavailable",
        "capabilityId": capability_id,
        "reasonCodes": [reason_code],
        "fallback": "none",
    }
    if correlation_id is not None:
        envelope["correlationId"] = correlation_id
    return {"unavailable": envelope}
