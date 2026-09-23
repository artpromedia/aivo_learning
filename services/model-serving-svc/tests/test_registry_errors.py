"""P02 — the registry failure taxonomy, bounds and sanitized reporting (DB-free).

The real-Postgres proofs live in test_registry_unavailable_realdb.py; this
suite pins the pure parts every path shares: the closed reason vocabulary,
the SQLSTATE / connect-time mapping, the engine bounds and their env
clamping, the one-line log record (class + SQLSTATE + correlation id, no
driver text), and the app-level handler's refusal to relabel integrity or
data errors as "unavailable".
"""

from __future__ import annotations

import asyncio
import json
import logging

import pytest
from sqlalchemy import event, exc as sa_exc

from model_serving_svc import db as db_module

SECRET_SQL = "SELECT secret_column FROM model_deployment_bindings WHERE token = 'hunter2-token'"


class _DriverError(Exception):
    def __init__(self, message: str, pgcode: str | None = None) -> None:
        super().__init__(message)
        self.pgcode = pgcode


def _wrap(kind: type[sa_exc.DBAPIError], message: str, pgcode: str | None = None):
    return kind(SECRET_SQL, {"token": "hunter2-token"}, _DriverError(message, pgcode))


@pytest.mark.parametrize(
    ("error", "reason"),
    [
        (
            _wrap(sa_exc.ProgrammingError, 'relation "x" does not exist', "42P01"),
            "registry-schema-missing",
        ),
        (
            _wrap(sa_exc.ProgrammingError, 'column "y" does not exist', "42703"),
            "registry-schema-missing",
        ),
        (
            _wrap(sa_exc.ProgrammingError, "permission denied for table x", "42501"),
            "registry-permission-denied",
        ),
        (
            _wrap(sa_exc.OperationalError, "canceling statement due to statement timeout", "57014"),
            "registry-query-timeout",
        ),
        (
            _wrap(sa_exc.OperationalError, "canceling statement due to lock timeout", "55P03"),
            "registry-query-timeout",
        ),
        (
            _wrap(sa_exc.OperationalError, "terminating connection", "57P01"),
            "registry-database-unreachable",
        ),
        (
            _wrap(sa_exc.OperationalError, "connection failure", "08006"),
            "registry-database-unreachable",
        ),
        (
            _wrap(
                sa_exc.OperationalError,
                'connection to server at "db" (10.0.0.1), port 5432 failed: Connection refused',
            ),
            "registry-database-unreachable",
        ),
        (
            _wrap(sa_exc.OperationalError, 'could not translate host name "db.invalid" to address'),
            "registry-database-unreachable",
        ),
        (
            _wrap(sa_exc.OperationalError, 'FATAL:  password authentication failed for user "svc"'),
            "registry-database-auth-failed",
        ),
        (
            _wrap(sa_exc.OperationalError, "FATAL:  no pg_hba.conf entry for host"),
            "registry-database-auth-failed",
        ),
        (
            _wrap(sa_exc.OperationalError, 'FATAL:  role "svc" does not exist'),
            "registry-database-auth-failed",
        ),
        (
            _wrap(sa_exc.OperationalError, 'FATAL:  database "aivo" does not exist'),
            "registry-database-missing",
        ),
        (_wrap(sa_exc.IntegrityError, "duplicate key value", "23505"), "registry-query-failed"),
        (_wrap(sa_exc.DataError, "invalid input syntax", "22P02"), "registry-query-failed"),
        (
            _wrap(sa_exc.ProgrammingError, "syntax error at or near", "42601"),
            "registry-query-failed",
        ),
        (
            sa_exc.TimeoutError("QueuePool limit of size 5 overflow 10 reached"),
            "registry-pool-exhausted",
        ),
    ],
)
def test_every_failure_maps_into_the_closed_vocabulary(error, reason):
    assert reason in db_module.REGISTRY_REASON_CODES
    assert db_module.classify_registry_error(error) == reason


def test_the_log_line_carries_class_sqlstate_and_id_but_no_driver_text(caplog):
    caplog.set_level(logging.INFO, logger="model-serving-svc.registry")
    error = _wrap(
        sa_exc.OperationalError,
        'connection to server at "db.internal" (10.1.2.3), port 5432 failed: password=hunter2',
        None,
    )
    reason, correlation_id = db_module.report_registry_failure(error, route="GET /x")
    assert reason == "registry-database-unreachable"
    assert db_module.CORRELATION_ID_RE.match(correlation_id)
    [record] = [r for r in caplog.records if r.name == "model-serving-svc.registry"]
    line = record.getMessage()
    assert json.loads(line) == {
        "event": "registry_unavailable",
        "reasonCode": reason,
        "correlationId": correlation_id,
        "route": "GET /x",
        "exceptionClass": "OperationalError",
        "driverClass": "_DriverError",
        "sqlstate": None,
        "failureClass": "unclassified",
    }
    for leak in ("hunter2", "db.internal", "10.1.2.3", "5432", "SELECT", "secret_column"):
        assert leak not in line


@pytest.mark.parametrize(
    ("message", "reason", "failure_class"),
    [
        # A role that may log in but lacks CONNECT (REVOKE CONNECT ... FROM
        # PUBLIC) is a GRANT fault: not "unreachable", not a secret rotation.
        (
            'connection to server at "db" (10.0.0.1), port 5432 failed: FATAL:  '
            'permission denied for database "aivo"\nDETAIL:  User does not have CONNECT privilege.',
            "registry-permission-denied",
            "connect-privilege-denied",
        ),
        # A DATABASE_URL secret without a password.
        (
            'connection to server at "db" (10.0.0.1), port 5432 failed: '
            "fe_sendauth: no password supplied",
            "registry-database-auth-failed",
            "password-missing",
        ),
        (
            'FATAL:  password authentication failed for user "svc"',
            "registry-database-auth-failed",
            "password-rejected",
        ),
        (
            'FATAL:  role "svc" is not permitted to log in',
            "registry-database-auth-failed",
            "role-login-disabled",
        ),
        ('FATAL:  role "svc" does not exist', "registry-database-auth-failed", "role-missing"),
        (
            'FATAL:  no pg_hba.conf entry for host "10.0.0.9", user "svc", database "aivo", SSL off',
            "registry-database-auth-failed",
            "hba-rejected",
        ),
        ('FATAL:  database "aivo" does not exist', "registry-database-missing", "database-missing"),
        (
            'connection to server at "db" (10.0.0.1), port 5432 failed: Connection refused',
            "registry-database-unreachable",
            "connection-refused",
        ),
        (
            'could not translate host name "db.invalid" to address',
            "registry-database-unreachable",
            "host-unresolvable",
        ),
        ("timeout expired", "registry-database-unreachable", "connect-timeout"),
        (
            "FATAL:  sorry, too many clients already",
            "registry-database-unreachable",
            "connection-limit",
        ),
        (
            "server closed the connection unexpectedly",
            "registry-database-unreachable",
            "connection-lost",
        ),
        ("SSL error: certificate verify failed", "registry-database-unreachable", "tls-failure"),
        ("something new", "registry-database-unreachable", "unclassified"),
    ],
)
def test_connect_time_failures_name_the_remedy(message, reason, failure_class):
    """libpq reports connect-time failures without a SQLSTATE; the reason
    code (on the wire) and the failure class (log only) are chosen from the
    closed marker table — the text itself is never emitted."""
    error = _wrap(sa_exc.OperationalError, message)
    assert db_module.classify_registry_failure(error) == (reason, failure_class)
    assert db_module.classify_registry_error(error) == reason
    assert failure_class in db_module.FAILURE_CLASSES


@pytest.mark.parametrize("phase", ["connect", "ping", "io"])
def test_a_client_deadline_is_unreachable_with_its_phase(phase):
    deadline = db_module._deadline_exceeded(phase, 3.0)
    assert isinstance(deadline, db_module.RegistryDeadlineExceeded)
    assert "3 s" in str(deadline) and "SELECT" not in str(deadline)
    wrapped = sa_exc.OperationalError("SELECT 1", {}, deadline)
    assert db_module.classify_registry_failure(wrapped) == (
        "registry-database-unreachable",
        f"client-deadline-{phase}",
    )
    assert f"client-deadline-{phase}" in db_module.FAILURE_CLASSES


@pytest.mark.parametrize(
    ("pgcode", "columns_only", "absent"),
    [
        ("42703", True, True),
        ("42703", False, True),
        ("42P01", False, True),
        ("42P01", True, False),  # a missing TABLE is not a missing column
        ("42501", False, False),  # a missing grant is never "schema absent"
        ("57014", False, False),
        (None, False, False),  # no SQLSTATE: never assumed to be a schema gap
    ],
)
def test_schema_absent_is_decided_by_sqlstate_only(pgcode, columns_only, absent):
    error = _wrap(sa_exc.ProgrammingError, 'relation "x" does not exist', pgcode)
    assert db_module.schema_absent(error, columns_only=columns_only) is absent


def test_correlation_ids_are_fresh_per_failure():
    ids = {db_module.new_correlation_id() for _ in range(64)}
    assert len(ids) == 64
    assert all(db_module.CORRELATION_ID_RE.match(i) for i in ids)


def test_unavailable_envelope_keeps_the_existing_shape():
    assert db_module.unavailable_envelope(
        "model-serving.readiness", "registry-database-unconfigured"
    ) == {
        "unavailable": {
            "state": "unavailable",
            "capabilityId": "model-serving.readiness",
            "reasonCodes": ["registry-database-unconfigured"],
            "fallback": "none",
        }
    }
    envelope = db_module.unavailable_envelope(
        "c", "registry-schema-missing", "msreg-0123456789abcdef"
    )
    assert envelope["unavailable"]["correlationId"] == "msreg-0123456789abcdef"


@pytest.mark.parametrize(
    ("env", "io"),
    [
        ({}, 9),
        ({"MODEL_SERVING_DB_IO_TIMEOUT_SECONDS": "30"}, 30),
        ({"MODEL_SERVING_DB_IO_TIMEOUT_SECONDS": "0"}, 9),  # never "wait forever"
        # Always above statement_timeout: the server's typed cancel wins.
        ({"MODEL_SERVING_DB_IO_TIMEOUT_SECONDS": "4"}, 9),
        ({"MODEL_SERVING_DB_STATEMENT_TIMEOUT_MS": "20000"}, 21),
        (
            {
                "MODEL_SERVING_DB_STATEMENT_TIMEOUT_MS": "0",
                "MODEL_SERVING_DB_IO_TIMEOUT_SECONDS": "2",
            },
            2,
        ),
        ({"MODEL_SERVING_DB_IO_TIMEOUT_SECONDS": "not-a-number"}, 9),
    ],
)
def test_the_client_io_bound_never_undercuts_the_statement_bound(monkeypatch, env, io):
    for key in (db_module.IO_TIMEOUT_ENV, db_module.STATEMENT_TIMEOUT_ENV):
        monkeypatch.delenv(key, raising=False)
    for key, value in env.items():
        monkeypatch.setenv(key, value)
    assert db_module.io_timeout_seconds() == io


@pytest.mark.parametrize(
    ("env", "connect", "statement", "lock", "pool"),
    [
        ({}, 3, 8000, 5000, 5),
        (
            {"MODEL_SERVING_DB_CONNECT_TIMEOUT_SECONDS": "0"},
            2,
            8000,
            5000,
            5,
        ),  # 0 = wait forever: refused
        ({"MODEL_SERVING_DB_CONNECT_TIMEOUT_SECONDS": "not-a-number"}, 3, 8000, 5000, 5),
        (
            {"MODEL_SERVING_DB_STATEMENT_TIMEOUT_MS": "0", "MODEL_SERVING_DB_LOCK_TIMEOUT_MS": "0"},
            3,
            0,
            0,
            5,
        ),
        ({"MODEL_SERVING_DB_POOL_TIMEOUT_SECONDS": "999"}, 3, 8000, 5000, 60),
    ],
)
def test_bounds_are_clamped_env_overrides(monkeypatch, env, connect, statement, lock, pool):
    for key in (
        db_module.CONNECT_TIMEOUT_ENV,
        db_module.STATEMENT_TIMEOUT_ENV,
        db_module.LOCK_TIMEOUT_ENV,
        db_module.POOL_TIMEOUT_ENV,
    ):
        monkeypatch.delenv(key, raising=False)
    for key, value in env.items():
        monkeypatch.setenv(key, value)
    assert db_module.connect_timeout_seconds() == connect
    assert db_module.statement_timeout_ms() == statement
    assert db_module.lock_timeout_ms() == lock
    assert db_module.pool_timeout_seconds() == pool


def _connect_params(url: str) -> dict:
    """The DBAPI connect() keyword arguments the registry engine would use
    (captured at do_connect; no connection is attempted)."""
    engine = db_module._create_registry_engine(url)
    captured: dict = {}

    @event.listens_for(engine, "do_connect")
    def _capture(dialect, conn_rec, cargs, cparams):
        captured.update(cparams)
        raise RuntimeError("captured, not connecting")

    try:
        with pytest.raises(Exception, match="captured"):
            engine.connect()
        assert engine.pool.timeout() == db_module.pool_timeout_seconds()
    finally:
        engine.dispose()
    return captured


def test_engine_bounds_connect_and_pool_but_keeps_an_explicit_url_timeout(monkeypatch):
    monkeypatch.delenv(db_module.CONNECT_TIMEOUT_ENV, raising=False)
    assert _connect_params("postgresql+psycopg2://u:p@127.0.0.1:1/db")["connect_timeout"] == 3
    explicit = _connect_params("postgresql+psycopg2://u:p@127.0.0.1:1/db?connect_timeout=9")
    assert explicit["connect_timeout"] == "9"
    # The explicit value also bounds the client-side connect/pre-ping waits.
    assert explicit["connection_factory"].wait_bounds.connect_seconds == 9.0


def test_engine_bounds_an_established_connection_client_side(monkeypatch):
    """libpq has no read timeout: without these a pooled connection whose
    path goes silent blocks every read (health included) indefinitely."""
    import psycopg2.extensions

    for key in (
        db_module.CONNECT_TIMEOUT_ENV,
        db_module.STATEMENT_TIMEOUT_ENV,
        db_module.IO_TIMEOUT_ENV,
        db_module.POOL_RECYCLE_ENV,
    ):
        monkeypatch.delenv(key, raising=False)
    db_module.reset_for_tests()
    params = _connect_params("postgresql+psycopg2://u:p@127.0.0.1:1/db")
    factory = params["connection_factory"]
    assert issubclass(factory, db_module.RegistryConnection)
    assert factory.wait_bounds == db_module.WaitBounds(connect_seconds=3.0, io_seconds=9.0)
    assert params["keepalives"] == 1
    assert params["keepalives_idle"] == 15
    assert params["keepalives_interval"] == 5
    assert params["keepalives_count"] == 3
    assert params["tcp_user_timeout"] == 9000
    # Worst case for one audited read on a frozen path: pre-ping + one
    # replacement connection (both connect-bounded), or one I/O wait —
    # inside the readiness audit's 10 s per-request deadline.
    bounds = factory.wait_bounds
    assert max(2 * bounds.connect_seconds, bounds.io_seconds) < 10
    # psycopg2's waits go through the bounded callback from engine creation.
    assert psycopg2.extensions.get_wait_callback() is db_module._bounded_wait
    engine = db_module._create_registry_engine("postgresql+psycopg2://u:p@127.0.0.1:1/db")
    try:
        assert engine.pool._recycle == 1800
    finally:
        engine.dispose()
    db_module.reset_for_tests()
    assert psycopg2.extensions.get_wait_callback() is None


def test_explicit_url_socket_settings_win():
    params = _connect_params(
        "postgresql+psycopg2://u:p@127.0.0.1:1/db?keepalives_idle=60&tcp_user_timeout=2000"
    )
    assert params["keepalives_idle"] == "60"
    assert params["tcp_user_timeout"] == "2000"
    assert params["keepalives"] == 1
    db_module.reset_for_tests()


def test_a_foreign_wait_callback_never_unbounds_a_registry_connect(monkeypatch, caplog):
    """P02 review round 2: when another library had installed a psycopg2
    wait callback, the registry left it in place and claimed "the socket
    backstops still apply". Under ANY wait callback libpq connects
    asynchronously and does not enforce connect_timeout, so a registry peer
    that accepts TCP but never answers blocked the connect without limit
    (reproduced with psycopg2.extras.wait_select: still blocked after 8 s).
    Now registry connections keep their client-side deadlines, every other
    psycopg2 connection still waits through the foreign callback, and the
    foreign callback is handed back on reset."""
    import socket
    import threading
    import time

    import psycopg2
    import psycopg2.extensions
    import psycopg2.extras

    other_waits: list[str] = []

    def foreign(conn):
        if isinstance(conn, db_module.RegistryConnection):
            # What a green-thread shim does: psycopg2's unbounded wait.
            psycopg2.extras.wait_select(conn)
            return
        other_waits.append(type(conn).__name__)
        raise psycopg2.OperationalError("foreign callback refused the wait")

    # Accepts TCP (kernel backlog) and never answers the startup packet.
    silent = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    silent.bind(("127.0.0.1", 0))
    silent.listen(8)
    port = silent.getsockname()[1]
    caplog.set_level(logging.WARNING, logger="model-serving-svc.registry")
    monkeypatch.setenv(db_module.CONNECT_TIMEOUT_ENV, "2")
    db_module.reset_for_tests()
    psycopg2.extensions.set_wait_callback(foreign)
    try:
        engine = db_module._create_registry_engine(f"postgresql+psycopg2://u:p@127.0.0.1:{port}/db")
        assert psycopg2.extensions.get_wait_callback() is db_module._registry_first_wait
        outcome: dict[str, object] = {}

        def connect() -> None:
            started = time.monotonic()
            try:
                with engine.connect():
                    pass
            except Exception as exc:  # surfaced below, on the test's thread
                outcome["error"] = exc
            outcome["seconds"] = time.monotonic() - started

        worker = threading.Thread(target=connect, daemon=True)
        worker.start()
        worker.join(15)
        assert not worker.is_alive(), (
            "a registry connect under a foreign wait callback was unbounded"
        )
        assert float(outcome["seconds"]) < 6.0, outcome
        assert db_module.classify_registry_failure(outcome["error"]) == (  # type: ignore[arg-type]
            "registry-database-unreachable",
            "client-deadline-connect",
        )
        engine.dispose()
        # Any other psycopg2 connection still waits through the foreign callback.
        with pytest.raises(psycopg2.OperationalError):
            psycopg2.connect(host="127.0.0.1", port=port, dbname="x", user="u", connect_timeout=2)
        assert other_waits, "the foreign callback no longer serves non-registry connections"
        db_module.reset_for_tests()
        assert psycopg2.extensions.get_wait_callback() is foreign
    finally:
        psycopg2.extensions.set_wait_callback(None)
        silent.close()
        db_module.reset_for_tests()
    assert any("registry_wait_callback_wrapped" in r.getMessage() for r in caplog.records)


def test_a_request_budget_caps_every_registry_wait_of_the_request(monkeypatch):
    """P02 review: the bounds were per wait/statement, so a read with several
    statements against a slow-but-alive registry outlived the audit's 10 s
    deadline. Inside ``request_budget`` a registry wait ends when the
    REQUEST's budget does — typed registry-query-timeout /
    client-deadline-request — even though its own (connect) bound is longer."""
    import socket
    import threading
    import time

    silent = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    silent.bind(("127.0.0.1", 0))
    silent.listen(8)
    monkeypatch.setenv(db_module.CONNECT_TIMEOUT_ENV, "5")
    db_module.reset_for_tests()
    engine = db_module._create_registry_engine(
        f"postgresql+psycopg2://u:p@127.0.0.1:{silent.getsockname()[1]}/db"
    )
    outcome: dict[str, object] = {}

    def connect() -> None:
        started = time.monotonic()
        try:
            with db_module.request_budget(1.0), engine.connect():
                pass
        except Exception as exc:  # surfaced below, on the test's thread
            outcome["error"] = exc
        outcome["seconds"] = time.monotonic() - started

    try:
        worker = threading.Thread(target=connect, daemon=True)
        worker.start()
        worker.join(15)
        assert not worker.is_alive()
        assert 0.8 <= float(outcome["seconds"]) < 3.0, outcome  # the budget, not the 5 s bound
        assert db_module.classify_registry_failure(outcome["error"]) == (  # type: ignore[arg-type]
            "registry-query-timeout",
            "client-deadline-request",
        )
        # Outside a budgeted request the wait's own bound applies again.
        assert db_module._request_deadline.get() is None
    finally:
        engine.dispose()
        silent.close()
        db_module.reset_for_tests()
    assert "client-deadline-request" in db_module.FAILURE_CLASSES


def test_every_audited_read_runs_under_the_request_budget():
    """The middleware's path set is the audit collector's own read set
    (scripts/ci/model-production-readiness.mjs ENDPOINTS + the gate read)."""
    import re
    from pathlib import Path

    from model_serving_svc.main import AUDITED_READ_PATHS

    collector = (
        Path(__file__).resolve().parents[3] / "scripts" / "ci" / "model-production-readiness.mjs"
    ).read_text(encoding="utf-8")
    block = re.search(r"export const ENDPOINTS = Object\.freeze\(\{(.*?)\}\);", collector, re.S)
    gate = re.search(r'servingGate: "(/api/model-serving/[^"]+)"', collector)
    assert block and gate
    audited = set(re.findall(r'"(/api/model-serving/[^"]+)"', block.group(1))) | {gate.group(1)}
    assert len(audited) == 5
    assert audited <= AUDITED_READ_PATHS


def test_an_untyped_failure_on_an_audited_read_is_a_sanitized_500_with_a_correlation_id(
    monkeypatch, caplog
):
    """P02 review (rounds 1 and 2): only database-class failures were typed,
    so the unknown staging binding-readiness 500 would stay unknown if it is
    a data-shape / serialization / aivo_ml failure: a bare 500, a full
    traceback in the log, no correlation id. An audited read now answers a
    500 carrying a correlation id that names ONE sanitized log line
    (exception class + this service's frames) — and still fails (500)."""
    import re

    from fastapi.testclient import TestClient

    from model_serving_svc.main import app
    from model_serving_svc.routes import (
        deployments as deployments_route,
        readiness as readiness_route,
    )

    def explode():
        raise KeyError("hunter2-secret-row-value")

    monkeypatch.setenv("MODEL_SERVING_AUTH_MODE", "dual")
    monkeypatch.setenv("NODE_ENV", "staging")
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.setattr(readiness_route, "get_session", explode)
    monkeypatch.setattr(deployments_route, "get_session", explode)
    caplog.set_level(logging.INFO)
    db_module.reset_for_tests()
    with TestClient(app) as client:  # raise_server_exceptions: an escape would raise here
        response = client.get("/api/model-serving/readiness")
        # Outside the audited reads nothing changes: the error still escapes.
        with pytest.raises(KeyError):
            client.get("/api/model-serving/deployments")
    assert response.status_code == 500
    assert response.headers["cache-control"] == "no-store"
    detail = response.json()["detail"]
    assert set(detail) == {"error", "correlationId"}
    assert detail["error"] == "internal-error"
    assert re.match(r"^msreg-[0-9a-f]{16}$", detail["correlationId"])
    lines = [
        json.loads(r.getMessage())
        for r in caplog.records
        if r.name == "model-serving-svc.audited-read"
    ]
    assert len(lines) == 1, lines
    line = lines[0]
    assert set(line) == {"event", "correlationId", "route", "exceptionClass", "frames"}
    assert line["event"] == "audited_read_failed"
    assert line["correlationId"] == detail["correlationId"]
    assert line["route"] == "GET /api/model-serving/readiness"
    assert line["exceptionClass"] == "builtins.KeyError"
    assert any(f.startswith("model_serving_svc/routes/readiness.py:") for f in line["frames"])
    assert all(f.split("/")[0] in ("model_serving_svc", "aivo_ml") for f in line["frames"])
    for text in (response.text, caplog.text):
        assert "hunter2" not in text
        assert "Traceback" not in text


def test_the_app_handler_never_relabels_integrity_or_data_errors():
    """An integrity/data error on a write path is not "the registry is
    unavailable": the app-level handler re-raises it (a real error), and only
    availability classes become the typed 503."""
    from starlette.requests import Request

    from model_serving_svc.main import registry_unavailable_handler

    request = Request({"type": "http", "method": "POST", "path": "/x", "headers": []})
    for error in (
        _wrap(sa_exc.IntegrityError, "duplicate key value", "23505"),
        _wrap(sa_exc.DataError, "invalid input syntax", "22P02"),
        _wrap(sa_exc.ProgrammingError, "syntax error", "42601"),
    ):
        with pytest.raises(type(error)):
            asyncio.run(registry_unavailable_handler(request, error))
    response = asyncio.run(
        registry_unavailable_handler(
            request, _wrap(sa_exc.ProgrammingError, "relation does not exist", "42P01")
        )
    )
    assert response.status_code == 503
    body = json.loads(bytes(response.body))
    assert body["detail"]["unavailable"]["reasonCodes"] == ["registry-schema-missing"]
    assert body["detail"]["unavailable"]["capabilityId"] == "model-serving.registry"
    assert "hunter2" not in bytes(response.body).decode()
