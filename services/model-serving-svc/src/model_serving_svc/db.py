"""Database access for the deployment-binding registry.

Drizzle owns the table (packages/db migration 0201); this service reads and
writes rows through plain SQL. No DATABASE_URL → the registry is
unavailable and every route answers the honest unavailable envelope rather
than serving from memory.

A CONFIGURED registry can still be unusable — refused/unresolvable host,
failed authentication, a role without CONNECT or table grants, a database
the migrations never reached, a lock held by a migration, a network path
that goes silent under an ESTABLISHED pooled connection. Every such failure
is BOUNDED and TYPED (:func:`classify_registry_error` maps it onto the
closed :data:`REGISTRY_REASON_CODES` vocabulary):

* server side — ``statement_timeout`` / ``lock_timeout`` on every session;
* client side — every wait on a registry socket (connect, the pool's
  pre-ping, each statement, commit/rollback) runs under a deadline enforced
  by :func:`_bounded_wait` (psycopg2's wait callback), because libpq has no
  read timeout of its own: a silent path keeps a blocked read alive for the
  kernel's retransmission timeout (~15 min), or forever behind a middlebox
  that keeps the socket open and acknowledges nothing upstream. Connect and
  pre-ping waits use the connect bound; statement waits the I/O bound, which
  always exceeds ``statement_timeout`` so a merely slow statement still gets
  the server's own typed cancel (57014) first. libpq TCP keepalives,
  ``tcp_user_timeout`` and a pool recycle age back this up at the socket
  layer;
* pool checkout — ``pool_timeout``;
* per request — the bounds above are per wait and per statement, so a
  slow-but-ALIVE registry (every statement just under ``statement_timeout``)
  could still keep a read with several statements running far past the
  audit's deadline. The audited reads therefore run under
  :func:`request_budget` (main.py), which caps every registry wait of the
  request by what is left of ONE total budget
  (``MODEL_SERVING_DB_REQUEST_BUDGET_SECONDS``, default 8 s).

With the defaults a request whose registry path freezes answers within
connect (pre-ping) + connect (the replacement connection) = 6 s, or the 9 s
I/O bound when the path froze mid-statement, and an audited read spends at
most its 8 s budget waiting on the registry however many statements it
makes — inside the readiness audit's 10 s per-request deadline. Callers
answer a 503 unavailable envelope — or a
truthful BLOCKED_REAL_ENV read model — carrying that code and a
server-minted correlation id; the server log records the SAME id with the
exception class, SQLSTATE and a closed ``failureClass`` only. Raw driver
messages (hosts, roles, SQL text, bound parameter values) never reach a
response body or the log line.
"""

from __future__ import annotations

import contextlib
import json
import logging
import math
import os
import re
import secrets
import select
import threading
import time
from collections.abc import Callable, Iterator
from contextvars import ContextVar
from dataclasses import dataclass
from typing import Any, ClassVar, TypeVar

import psycopg2
from psycopg2 import extensions as pg_extensions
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
#: per-request deadline.
CONNECT_TIMEOUT_ENV = "MODEL_SERVING_DB_CONNECT_TIMEOUT_SECONDS"
STATEMENT_TIMEOUT_ENV = "MODEL_SERVING_DB_STATEMENT_TIMEOUT_MS"
LOCK_TIMEOUT_ENV = "MODEL_SERVING_DB_LOCK_TIMEOUT_MS"
POOL_TIMEOUT_ENV = "MODEL_SERVING_DB_POOL_TIMEOUT_SECONDS"
IO_TIMEOUT_ENV = "MODEL_SERVING_DB_IO_TIMEOUT_SECONDS"
POOL_RECYCLE_ENV = "MODEL_SERVING_DB_POOL_RECYCLE_SECONDS"
REQUEST_BUDGET_ENV = "MODEL_SERVING_DB_REQUEST_BUDGET_SECONDS"
#: The registry time ONE audited read may spend in total (every connect,
#: pre-ping and statement wait of the request together) — under the
#: readiness audit's 10 s per-request deadline with room for the rest.
DEFAULT_REQUEST_BUDGET_SECONDS = 8
DEFAULT_CONNECT_TIMEOUT_SECONDS = 3
DEFAULT_STATEMENT_TIMEOUT_MS = 8000
DEFAULT_LOCK_TIMEOUT_MS = 5000
DEFAULT_POOL_TIMEOUT_SECONDS = 5
#: Client-side deadline for one wait on an established registry socket —
#: never below statement_timeout + 1 s (:func:`io_timeout_seconds`).
DEFAULT_IO_TIMEOUT_SECONDS = 9
DEFAULT_POOL_RECYCLE_SECONDS = 1800
#: libpq socket-layer backstops (a DATABASE_URL query value for the same key
#: wins). Keepalives notice a dead peer under an IDLE pooled connection;
#: ``tcp_user_timeout`` (set to the I/O bound) drops a connection whose sent
#: data stays unacknowledged — a partition, a lost database node.
KEEPALIVE_SETTINGS: tuple[tuple[str, int], ...] = (
    ("keepalives", 1),
    ("keepalives_idle", 15),
    ("keepalives_interval", 5),
    ("keepalives_count", 3),
)

#: The closed vocabulary a registry failure is reported under. Stable wire
#: values — scripts/ci/model-production-readiness.mjs allowlists them.
REGISTRY_UNCONFIGURED = "registry-database-unconfigured"
REGISTRY_REASON_CODES: tuple[str, ...] = (
    REGISTRY_UNCONFIGURED,  # no DATABASE_URL
    "registry-database-unreachable",  # refused / unresolvable / connect or I/O deadline / TLS / disconnect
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
        "client-deadline-connect",
        "client-deadline-ping",
        "client-deadline-io",
        "client-deadline-request",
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


def io_timeout_seconds() -> int:
    """The client-side deadline for one wait on an established registry
    socket. Never "wait forever", and never below statement_timeout + 1 s:
    a slow statement must be cancelled by the SERVER (typed 57014) before
    the client gives up on the path as unreachable."""
    configured = _int_env(IO_TIMEOUT_ENV, DEFAULT_IO_TIMEOUT_SECONDS, 2, 600)
    statement = statement_timeout_ms()
    return max(configured, math.ceil(statement / 1000) + 1 if statement > 0 else 2)


def pool_recycle_seconds() -> int:
    return _int_env(POOL_RECYCLE_ENV, DEFAULT_POOL_RECYCLE_SECONDS, 60, 86_400)


def request_budget_seconds() -> int:
    return _int_env(REQUEST_BUDGET_ENV, DEFAULT_REQUEST_BUDGET_SECONDS, 1, 60)


#: The monotonic instant the CURRENT request's registry budget ends (None
#: outside a budgeted request). A ContextVar, so it follows the request into
#: the worker thread Starlette runs a sync route or run_in_threadpool on.
_request_deadline: ContextVar[float | None] = ContextVar("registry_request_deadline", default=None)


@contextlib.contextmanager
def request_budget(seconds: float | None = None) -> Iterator[None]:
    """Bound the TOTAL registry wait of one request (P02 review): the
    per-statement and per-wait bounds alone let a slow-but-alive registry —
    every statement just under ``statement_timeout`` — keep an audited read
    running far past the audit's 10 s deadline (observed: 52 s for operator
    readiness), a status-less audit read again. Inside this block every
    registry socket wait is also capped by what is left of the budget; when
    it runs out the wait fails as ``registry-query-timeout``
    (``client-deadline-request``) and the route answers its typed response."""
    budget = float(seconds if seconds is not None else request_budget_seconds())
    token = _request_deadline.set(time.monotonic() + budget)
    try:
        yield
    finally:
        _request_deadline.reset(token)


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


# ── Client-side deadlines (psycopg2 wait callback) ─────────────────────────


class RegistryDeadlineExceeded(psycopg2.OperationalError):
    """A registry socket wait outlived its client-side deadline.

    Raised from :func:`_bounded_wait`; psycopg2 then closes the connection
    (its green-mode panic path), so SQLAlchemy sees a disconnect and never
    hands that connection out again. ``phase`` (``connect`` | ``ping`` |
    ``io`` | ``request`` — the request's total budget ran out first) becomes
    the log line's ``failureClass``; the message names no host, role or
    statement."""

    phase = "io"


@dataclass(frozen=True)
class WaitBounds:
    connect_seconds: float
    io_seconds: float


class RegistryConnection(pg_extensions.connection):
    """The psycopg2 connection class of REGISTRY connections — the only ones
    :func:`_bounded_wait` holds to client-side deadlines. Any other psycopg2
    connection in the process waits exactly as psycopg2's own ``wait_select``
    would (honoring its DSN's ``connect_timeout``)."""

    wait_bounds: ClassVar[WaitBounds] = WaitBounds(
        float(DEFAULT_CONNECT_TIMEOUT_SECONDS), float(DEFAULT_IO_TIMEOUT_SECONDS)
    )


def _registry_connection_class(bounds: WaitBounds) -> type[RegistryConnection]:
    class BoundedRegistryConnection(RegistryConnection):
        wait_bounds = bounds

    return BoundedRegistryConnection


#: Set (per thread) while the pool pre-pings a registry connection: that
#: round-trip is held to the connect bound, not the statement I/O bound.
_wait_phase = threading.local()


def _deadline_exceeded(phase: str, seconds: float) -> RegistryDeadlineExceeded:
    error = RegistryDeadlineExceeded(
        f"registry {phase} wait exceeded its {seconds:g} s client-side deadline"
    )
    error.phase = phase
    return error


def _dsn_connect_timeout(conn: Any) -> float | None:
    try:
        raw = pg_extensions.parse_dsn(conn.dsn).get("connect_timeout")
        value = int(raw) if raw else 0
    except (psycopg2.Error, TypeError, ValueError):
        return None
    return float(max(value, 2)) if value > 0 else None


def _bounded_wait(conn: Any) -> None:
    """psycopg2 wait callback: psycopg2's ``wait_select`` loop with a
    deadline. A registry connection waits at most its connect bound while
    connecting or pre-pinging and its I/O bound for anything else, then
    raises :class:`RegistryDeadlineExceeded`; other connections wait as
    psycopg2 itself would (unbounded after connect). ``select.poll`` rather
    than ``select.select``: no FD_SETSIZE ceiling."""
    connecting = conn.status == pg_extensions.STATUS_SETUP
    limit: float | None
    if isinstance(conn, RegistryConnection):
        bounds = conn.wait_bounds
        if connecting:
            phase, limit = "connect", bounds.connect_seconds
        elif getattr(_wait_phase, "ping", False):
            phase, limit = "ping", bounds.connect_seconds
        else:
            phase, limit = "io", bounds.io_seconds
        # Inside a budgeted request no wait may outlive what is left of it.
        request_deadline = _request_deadline.get()
        if request_deadline is not None:
            left = request_deadline - time.monotonic()
            if left < limit:
                phase, limit = "request", max(left, 0.0)
    else:
        phase, limit = "connect", _dsn_connect_timeout(conn) if connecting else None
    deadline = None if limit is None else time.monotonic() + limit
    while True:
        state = conn.poll()
        if state == pg_extensions.POLL_OK:
            return
        if state == pg_extensions.POLL_READ:
            events = select.POLLIN
        elif state == pg_extensions.POLL_WRITE:
            events = select.POLLOUT
        else:
            raise conn.OperationalError(f"bad state from poll: {state}")
        timeout_ms: int | None = None
        if deadline is not None and limit is not None:
            remaining = deadline - time.monotonic()
            if remaining <= 0:
                if isinstance(conn, RegistryConnection):
                    raise _deadline_exceeded(phase, limit)
                raise psycopg2.OperationalError("timeout expired")
            timeout_ms = max(1, math.ceil(remaining * 1000))
        poller = select.poll()
        # Re-read the descriptor each round: libpq may move to the next
        # address (a new socket) while connecting.
        poller.register(conn.fileno(), events)
        poller.poll(timeout_ms)


#: A wait callback another library installed before the registry engine
#: (e.g. a green-thread shim); it keeps serving every NON-registry connection.
_foreign_wait: dict[str, Callable[[Any], None] | None] = {"callback": None}


def _registry_first_wait(conn: Any) -> None:
    """Installed when a foreign wait callback was already present: registry
    connections keep their client-side deadlines, every other psycopg2
    connection keeps waiting exactly as the foreign callback makes it wait.

    Leaving the foreign callback alone is NOT an option (P02 review): under
    ANY wait callback libpq connects asynchronously and no longer enforces
    ``connect_timeout`` (it only bounds a blocking connect), so a registry
    peer that accepts TCP but never answers would block the connect without
    limit — not merely lose the I/O deadline. (Under a green-thread shim a
    registry wait blocks the loop, but only for its bounded time.)"""
    foreign = _foreign_wait["callback"]
    if foreign is None or isinstance(conn, RegistryConnection):
        _bounded_wait(conn)
    else:
        foreign(conn)


def _install_wait_callback() -> None:
    current = pg_extensions.get_wait_callback()
    if current is _bounded_wait or current is _registry_first_wait:
        return
    if current is not None:
        _foreign_wait["callback"] = current
        pg_extensions.set_wait_callback(_registry_first_wait)
        logger.warning(
            json.dumps(
                {
                    "event": "registry_wait_callback_wrapped",
                    "clientDeadlines": True,
                    "foreignCallbackServes": "non-registry-connections",
                }
            )
        )
        return
    pg_extensions.set_wait_callback(_bounded_wait)


def _uninstall_wait_callback() -> None:
    current = pg_extensions.get_wait_callback()
    if current is _bounded_wait:
        pg_extensions.set_wait_callback(None)
    elif current is _registry_first_wait:
        # Hand psycopg2 back to the library that owned its waits before us.
        pg_extensions.set_wait_callback(_foreign_wait["callback"])
    _foreign_wait["callback"] = None


def _bound_pre_ping(engine: Engine) -> None:
    """Hold the pool's pre-ping (``SELECT 1`` on checkout) to the connect
    bound: a ping that does not answer that fast means the path is gone, and
    the pool's one replacement connection is itself connect-bounded."""
    dialect = engine.dialect
    unbounded_ping = dialect.do_ping

    def do_ping(dbapi_connection: Any) -> bool:
        _wait_phase.ping = True
        try:
            return unbounded_ping(dbapi_connection)
        finally:
            _wait_phase.ping = False

    dialect.do_ping = do_ping  # type: ignore[method-assign]


def _create_registry_engine(url: str) -> Engine:
    """The bounded registry engine. ``connect_timeout`` and the socket-layer
    backstops are libpq client settings (an explicit value in DATABASE_URL
    wins); statement/lock timeouts are session settings applied by a plain
    ``SET`` on every new connection — never a startup ``options`` parameter,
    which a connection pooler may refuse; the client-side deadlines ride on
    the connection class (:class:`RegistryConnection`)."""
    query = make_url(url).query
    connect_args: dict[str, Any] = {}
    connect_bound = float(connect_timeout_seconds())
    explicit_connect = query.get("connect_timeout")
    if explicit_connect is None:
        connect_args["connect_timeout"] = connect_timeout_seconds()
    elif (
        isinstance(explicit_connect, str)
        and explicit_connect.strip().isdigit()
        and int(explicit_connect) > 0
    ):
        connect_bound = float(max(2, int(explicit_connect)))
    io_seconds = io_timeout_seconds()
    for key, value in (*KEEPALIVE_SETTINGS, ("tcp_user_timeout", io_seconds * 1000)):
        if key not in query:
            connect_args[key] = value
    connect_args["connection_factory"] = _registry_connection_class(
        WaitBounds(connect_seconds=connect_bound, io_seconds=float(io_seconds))
    )
    _install_wait_callback()
    engine = create_engine(
        url,
        pool_pre_ping=True,
        pool_timeout=pool_timeout_seconds(),
        pool_recycle=pool_recycle_seconds(),
        connect_args=connect_args,
    )
    _bound_pre_ping(engine)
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
    re-reads DATABASE_URL and the bound settings; the wait callback is
    removed with it (the next registry engine installs it again)."""
    engine = _state["engine"]
    if isinstance(engine, Engine):
        engine.dispose()
    _state["engine"] = None
    _state["sessions"] = None
    _uninstall_wait_callback()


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
    orig = getattr(exc, "orig", None)
    for candidate in (orig, exc):
        if isinstance(candidate, RegistryDeadlineExceeded):
            if candidate.phase == "request":
                # The registry answers, but not within the request's budget.
                return "registry-query-timeout", "client-deadline-request"
            return "registry-database-unreachable", f"client-deadline-{candidate.phase}"
    code = sqlstate(exc)
    if code is not None:
        if code in _SQLSTATE_REASONS:
            return _SQLSTATE_REASONS[code], None
        if code.startswith("08"):  # connection_exception class
            return "registry-database-unreachable", None
        return "registry-query-failed", None
    if isinstance(
        exc,
        sa_exc.OperationalError
        | sa_exc.InterfaceError
        | sa_exc.DisconnectionError
        | psycopg2.OperationalError
        | psycopg2.InterfaceError,
    ):
        text = str(orig or exc).lower()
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
