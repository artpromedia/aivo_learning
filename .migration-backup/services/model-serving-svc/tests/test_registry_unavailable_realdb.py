"""P02 — the four AUDITED reads against a REAL migrated PostgreSQL.

Model Production Readiness Audit run 35845416553 (staging, image
sha256:c9469b57…) saw a healthy process (2/2 Ready, health 200) whose
operator readiness and binding readiness answered HTTP 500 and whose
dataset-release read ended with no HTTP status at all. Locally, at the
image's path depth and against real migrated schemas, every registry failure
class escaped the three registry-backed routes as an unhandled exception —
a 500 whose traceback logged SQL text, after which uvicorn drops the
connection — and a blackholed registry hung every read (health included)
past the audit's 10 s deadline.

This suite drives the app boundary exactly as the audit does — the SAME
four paths (parsed from scripts/ci/model-production-readiness.mjs), GET,
anonymous, MODEL_SERVING_AUTH_MODE=dual outside production — over:

* the success path on the real migrated registry (a binding registered
  through the real route, real dataset-release relations);
* a valid-but-EMPTY registry (the migrated relations, zero rows) — empty is
  answered as never-deployed / HOLD, never as healthy or PASS;
* ABSENT tables (a database the migrations never reached) — and a PARTIAL
  schema that lacks only ``training_campaigns``;
* connection REFUSED, authentication failure (wrong or NO password), a
  missing database, a role without CONNECT on the database;
* a role WITHOUT grants on the registry relations — and one missing SELECT
  on a single relation (``training_campaigns`` / ``model_scorecards``);
* lock / statement TIMEOUTS (a held ACCESS EXCLUSIVE lock);
* a path that goes SILENT under an established pooled connection (a relay
  that stops forwarding but keeps both sockets open).

Every unavailable answer must be the typed, bounded envelope with a closed
reason code and a server-minted correlation id; the server log carries the
same id with the exception class, SQLSTATE and closed failure class only; no
SQL text, DSN, host, role or password reaches a body or the log line. An
unreadable relation is never reported as an empty-but-healthy registry.
``TestClient`` re-raises server exceptions, so an unhandled error fails the
test outright.

DATABASE_URL must name a MIGRATED database (``pnpm --filter @aivo/db run
db:migrate``) reachable as a role that may CREATE DATABASE / ROLE / SCHEMA.
With ``AIVO_REQUIRE_REAL_DB=1`` (CI model-program-integration) a missing or
unmigrated database FAILS this module instead of skipping it.
"""

from __future__ import annotations

import contextlib
import json
import logging
import os
import re
import secrets
import socket
import threading
import time
import uuid
from collections.abc import Iterator
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.engine import Engine, make_url
from sqlalchemy.exc import SQLAlchemyError

from model_serving_svc import db as db_module, kill_switch, workload_identity

REQUIRED = os.environ.get("AIVO_REQUIRE_REAL_DB") == "1"
DATABASE_URL = os.environ.get("DATABASE_URL")

pytestmark = pytest.mark.skipif(
    not DATABASE_URL and not REQUIRED,
    reason="DATABASE_URL required (real migrated registry); set AIVO_REQUIRE_REAL_DB=1 to fail instead",
)

REPO_ROOT = Path(__file__).resolve().parents[3]
AUDIT_COLLECTOR = REPO_ROOT / "scripts" / "ci" / "model-production-readiness.mjs"
TOKEN = {"x-service-token": "test-token"}
CORRELATION = re.compile(r"^msreg-[0-9a-f]{16}$")
OUTCOMES = {"PASS", "FAIL", "HOLD", "BLOCKED_REAL_ENV", "NOT_APPLICABLE"}
REGISTRY_RESULTS = ("realTrainingProven", "servingQualified", "productionAuthorized")
#: Relations the four audited reads touch (health's kill-switch lever included).
REGISTRY_TABLES = (
    "model_deployment_bindings",
    "model_scorecards",
    "training_campaigns",
    "dataset_releases",
    "dataset_release_shards",
    "dataset_release_approvals",
    "dataset_release_consumers",
    "model_serving_kill_switch",
    "model_serving_consumed_jti",
)
CEILING_HELD = {"aivo-tutor", "aivo-reasoner"}
#: The audit collector's per-request deadline (AbortSignal.timeout(10000)).
AUDIT_REQUEST_DEADLINE_SECONDS = 10.0


def _audited_endpoints() -> dict[str, str]:
    """The audit collector's own ENDPOINTS table — the suite reads what the
    audit reads, so a path change on either side fails here."""
    source = AUDIT_COLLECTOR.read_text(encoding="utf-8")
    block = re.search(r"ENDPOINTS = Object\.freeze\(\{(.*?)\}\);", source, re.S)
    assert block, "ENDPOINTS table not found in the audit collector"
    endpoints = dict(re.findall(r'(\w+): "(/api/model-serving/[^"]+)"', block.group(1)))
    assert set(endpoints) == {"health", "readiness", "bindings", "datasets"}, endpoints
    return endpoints


ENDPOINTS = _audited_endpoints()


def _sqlalchemy_url(url: str) -> str:
    for prefix in ("postgres://", "postgresql://"):
        if url.startswith(prefix):
            return url.replace(prefix, "postgresql+psycopg2://", 1)
    return url


def _render(url: Any) -> str:
    """A URL object rendered WITH its password (SQLAlchemy masks it by default)."""
    return url.render_as_string(hide_password=False)


# ── Fixtures ────────────────────────────────────────────────────────────────


@pytest.fixture(scope="module")
def base_url() -> Any:
    if not DATABASE_URL:
        pytest.fail(
            "AIVO_REQUIRE_REAL_DB=1 but DATABASE_URL is unset: the real-Postgres registry "
            "suite is REQUIRED here and may not skip"
        )
    return make_url(_sqlalchemy_url(DATABASE_URL))


@pytest.fixture(scope="module")
def admin(base_url) -> Iterator[Engine]:
    """AUTOCOMMIT engine on the migrated database (DDL for the scenarios)."""
    engine = create_engine(_render(base_url), isolation_level="AUTOCOMMIT")
    try:
        with engine.connect() as conn:
            missing = [
                table
                for table in REGISTRY_TABLES
                if conn.execute(text("SELECT to_regclass(:t)"), {"t": f"public.{table}"}).scalar()
                is None
            ]
    except SQLAlchemyError as exc:
        engine.dispose()
        message = f"DATABASE_URL is not reachable ({type(exc).__name__})"
        if REQUIRED:
            pytest.fail(message)
        pytest.skip(message)
    if missing:
        engine.dispose()
        pytest.fail(f"DATABASE_URL is not migrated (missing {missing}); run db:migrate first")
    yield engine
    engine.dispose()


@pytest.fixture(autouse=True)
def _audit_posture(monkeypatch):
    """The deployed staging posture the audit reads under: dual mode, no
    sunset, not production — anonymous reads are the legacy-open path."""
    monkeypatch.setenv("MODEL_SERVING_AUTH_MODE", "dual")
    monkeypatch.delenv("MODEL_SERVING_STATIC_TOKEN_SUNSET_UTC", raising=False)
    monkeypatch.setenv("NODE_ENV", "staging")
    monkeypatch.delenv("AIVO_ENV", raising=False)
    monkeypatch.setenv("INTERNAL_SERVICE_TOKEN", "test-token")
    monkeypatch.setenv("AIVO_TRAINING_RECEIPT_KEY_V1", "gateway-test-key")
    monkeypatch.delenv("AIVO_MODEL_PROGRAM_EVIDENCE_ROOT", raising=False)
    yield
    _reset_gateway_state()


def _reset_gateway_state() -> None:
    db_module.reset_for_tests()
    kill_switch.reset_for_tests()
    workload_identity.reset_state_for_tests()


@contextlib.contextmanager
def gateway(monkeypatch, url: Any, **env: str) -> Iterator[TestClient]:
    """The real app with DATABASE_URL = ``url`` and a fresh registry engine."""
    monkeypatch.setenv("DATABASE_URL", _render(url))
    for key, value in env.items():
        monkeypatch.setenv(key, value)
    _reset_gateway_state()
    from model_serving_svc.main import app

    try:
        with TestClient(app) as client:  # raise_server_exceptions=True
            yield client
    finally:
        _reset_gateway_state()


@contextlib.contextmanager
def scratch_database(admin: Engine, base_url: Any) -> Iterator[Any]:
    """An EMPTY database on the same server — what a gateway sees when its
    DATABASE_URL names a database the migrations never reached."""
    name = f"msreg_absent_{uuid.uuid4().hex[:10]}"
    with admin.connect() as conn:
        conn.execute(text(f'CREATE DATABASE "{name}"'))
    try:
        yield base_url.set(database=name)
    finally:
        with admin.connect() as conn:
            conn.execute(text(f'DROP DATABASE IF EXISTS "{name}" WITH (FORCE)'))


@contextlib.contextmanager
def empty_registry_schema(admin: Engine, *, without: tuple[str, ...] = ()) -> Iterator[str]:
    """The migrated registry relations, structure only (``LIKE … INCLUDING
    ALL``), in a private schema: a valid registry holding zero rows,
    independent of whatever other suites wrote to ``public``. ``without``
    leaves relations out — a PARTIAL migration."""
    schema = f"msreg_empty_{uuid.uuid4().hex[:10]}"
    with admin.connect() as conn:
        conn.execute(text(f'CREATE SCHEMA "{schema}"'))
        for table in REGISTRY_TABLES:
            if table in without:
                continue
            conn.execute(
                text(f'CREATE TABLE "{schema}"."{table}" (LIKE public."{table}" INCLUDING ALL)')
            )
    try:
        yield schema
    finally:
        with admin.connect() as conn:
            conn.execute(text(f'DROP SCHEMA IF EXISTS "{schema}" CASCADE'))


@contextlib.contextmanager
def role_without_grants(admin: Engine) -> Iterator[tuple[str, str]]:
    """A LOGIN role holding no grant on any registry relation (created and
    dropped here; the password is generated per run, never a literal)."""
    role = f"msreg_nogrant_{uuid.uuid4().hex[:10]}"
    password = secrets.token_hex(16)
    with admin.connect() as conn:
        conn.execute(text(f"CREATE ROLE \"{role}\" LOGIN PASSWORD '{password}'"))
    try:
        yield role, password
    finally:
        db_module.reset_for_tests()
        with admin.connect() as conn:
            conn.execute(
                text("SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE usename = :r"),
                {"r": role},
            )
            conn.execute(text(f'DROP ROLE IF EXISTS "{role}"'))


@contextlib.contextmanager
def connect_revoked_database(admin: Engine, base_url: Any) -> Iterator[Any]:
    """A scratch database on which PUBLIC has no CONNECT privilege — the
    least-privilege hardening that leaves a role able to log in but not to
    open THIS database."""
    with scratch_database(admin, base_url) as url:
        with admin.connect() as conn:
            conn.execute(text(f'REVOKE CONNECT ON DATABASE "{url.database}" FROM PUBLIC'))
        yield url


class FreezableRelay:
    """A TCP relay in front of the real registry that can go SILENT without
    closing anything: after :meth:`freeze`, bytes are still accepted (the
    kernel acknowledges them) but nothing is forwarded either way — what a
    stalled proxy, a half-dead path or a middlebox looks like to an
    ESTABLISHED pooled connection. TCP keepalives / tcp_user_timeout cannot
    see this; only a client-side wait deadline can."""

    def __init__(self, host: str, port: int) -> None:
        self._upstream = (host, port)
        self._frozen = threading.Event()
        self._closed = threading.Event()
        #: Seconds each server→client chunk is held back (a slow-but-ALIVE path).
        self.downstream_delay = 0.0
        self._sockets: list[socket.socket] = []
        self._lock = threading.Lock()
        self._listener = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        self._listener.bind(("127.0.0.1", 0))
        self._listener.listen(32)
        self.port = int(self._listener.getsockname()[1])
        threading.Thread(target=self._serve, daemon=True).start()

    def _track(self, sock: socket.socket) -> None:
        with self._lock:
            self._sockets.append(sock)

    def _serve(self) -> None:
        while not self._closed.is_set():
            try:
                client, _ = self._listener.accept()
            except OSError:
                return
            self._track(client)
            try:
                upstream = socket.create_connection(self._upstream, timeout=5)
                upstream.settimeout(None)
            except OSError:
                client.close()
                continue
            self._track(upstream)
            for src, dst, downstream in ((client, upstream, False), (upstream, client, True)):
                threading.Thread(
                    target=self._pipe, args=(src, dst, downstream), daemon=True
                ).start()

    def _pipe(self, src: socket.socket, dst: socket.socket, downstream: bool) -> None:
        try:
            while not self._closed.is_set():
                while self._frozen.is_set() and not self._closed.is_set():
                    time.sleep(0.02)
                data = src.recv(65536)
                if not data:
                    return
                while self._frozen.is_set() and not self._closed.is_set():
                    time.sleep(0.02)
                if downstream and self.downstream_delay:
                    time.sleep(self.downstream_delay)
                dst.sendall(data)
        except OSError:
            return

    def freeze(self) -> None:
        self._frozen.set()

    def close(self) -> None:
        self._closed.set()
        self._frozen.clear()
        with self._lock:
            sockets, self._sockets = self._sockets, []
        for sock in (self._listener, *sockets):
            with contextlib.suppress(OSError):
                sock.shutdown(socket.SHUT_RDWR)
            sock.close()


def _closed_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def _search_path(url: Any, schema: str) -> Any:
    return url.update_query_dict({"options": f"-csearch_path={schema}"})


# ── Assertions ──────────────────────────────────────────────────────────────


def audit_read(client: TestClient) -> dict[str, Any]:
    """The four audited GETs, anonymous, in the audit's order; each timed."""
    out: dict[str, Any] = {}
    for name, path in ENDPOINTS.items():
        started = time.monotonic()
        response = client.get(path)
        out[name] = response
        out[f"{name}:seconds"] = time.monotonic() - started
    return out


def _forbidden_fragments(url: Any) -> list[str]:
    fragments = [
        "SELECT",
        "FROM ",
        "Traceback",
        "psycopg2",
        "sqlalchemy",
        "model_deployment_bindings",
        "dataset_releases",
        "search_path",
    ]
    for value in (url.host, url.username, url.password, url.database):
        if value and len(str(value)) > 3:
            fragments.append(str(value))
    if url.port:
        fragments.append(f":{url.port}")
    return fragments


def assert_typed_unavailable(
    response: Any,
    reason: str,
    capability: str,
    url: Any,
    caplog: Any,
    *,
    failure_classes: set[str | None] | None = None,
) -> str:
    assert response.status_code == 503, response.text
    body = response.json()
    envelope = body["detail"]["unavailable"]
    assert set(envelope) == {"state", "capabilityId", "reasonCodes", "fallback", "correlationId"}
    assert envelope["state"] == "unavailable"
    assert envelope["capabilityId"] == capability
    assert envelope["reasonCodes"] == [reason]
    assert envelope["fallback"] == "none"
    assert CORRELATION.match(envelope["correlationId"]), envelope["correlationId"]
    raw = response.text
    for fragment in _forbidden_fragments(url):
        assert fragment not in raw, f"response leaks {fragment!r}"
    assert_logged(caplog, envelope["correlationId"], reason, url, failure_classes=failure_classes)
    return str(envelope["correlationId"])


def assert_logged(
    caplog: Any,
    correlation_id: str,
    reason: str,
    url: Any,
    *,
    failure_classes: set[str | None] | None = None,
) -> None:
    """Exactly one server-side line for this id: class + SQLSTATE, nothing raw."""
    lines = [
        r.getMessage()
        for r in caplog.records
        if r.name == "model-serving-svc.registry" and correlation_id in r.getMessage()
    ]
    assert len(lines) == 1, lines
    record = json.loads(lines[0])
    assert set(record) == {
        "event",
        "reasonCode",
        "correlationId",
        "route",
        "exceptionClass",
        "driverClass",
        "sqlstate",
        "failureClass",
    }
    assert record["event"] == "registry_unavailable"
    assert record["reasonCode"] == reason
    assert record["exceptionClass"]
    assert record["failureClass"] is None or record["failureClass"] in db_module.FAILURE_CLASSES
    if failure_classes is not None:
        assert record["failureClass"] in failure_classes, record
    for fragment in _forbidden_fragments(url):
        if fragment in ("model_deployment_bindings", "dataset_releases"):
            continue  # the route path may legitimately name a resource
        assert fragment not in lines[0], f"log line leaks {fragment!r}"


def assert_blocked_readiness(response: Any, reason: str, caplog: Any = None) -> None:
    """Operator readiness degrades to the truthful committed-evidence
    document: registry-derived results BLOCKED_REAL_ENV under the typed code
    (exactly as an unconfigured registry does), never PASS, never 500."""
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["kind"] == "aivo.operator-status.readiness/1"
    assert body["registry"] == "unavailable"
    assert body["registryError"]["reasonCode"] == reason
    assert CORRELATION.match(body["registryError"]["correlationId"])
    for key in REGISTRY_RESULTS:
        result = body["results"][key]
        assert result["status"] == "BLOCKED_REAL_ENV", (key, result)
        assert reason in result["reasonCodes"], (key, result["reasonCodes"])
    assert all(r["status"] != "PASS" for r in body["results"].values())
    for model in body["models"]:
        assert model["servable"] is None and model["reasonCodes"] == [reason]
    # Nothing was observed, so nothing is counted (never a fabricated 0).
    assert body["campaigns"] == {
        "total": None,
        "completedWithReceipt": None,
        "eligibleCandidates": None,
    }
    if caplog is not None:
        correlation_id = body["registryError"]["correlationId"]
        lines = [
            r.getMessage()
            for r in caplog.records
            if r.name == "model-serving-svc.registry" and correlation_id in r.getMessage()
        ]
        assert len(lines) == 1, lines
        assert json.loads(lines[0])["reasonCode"] == reason


def assert_all_unavailable(
    reads: dict[str, Any],
    reason: str,
    url: Any,
    caplog: Any,
    *,
    bound: float,
    failure_classes: set[str | None] | None = None,
) -> None:
    assert reads["health"].status_code == 200, reads["health"].text
    ids = {
        assert_typed_unavailable(
            reads["bindings"],
            reason,
            "model-serving.readiness",
            url,
            caplog,
            failure_classes=failure_classes,
        ),
        assert_typed_unavailable(
            reads["datasets"],
            reason,
            "model-serving.model-program",
            url,
            caplog,
            failure_classes=failure_classes,
        ),
    }
    assert_blocked_readiness(reads["readiness"], reason, caplog)
    ids.add(reads["readiness"].json()["registryError"]["correlationId"])
    assert len(ids) == 3, "every failed read mints its own correlation id"
    for name in ENDPOINTS:
        assert reads[f"{name}:seconds"] < bound, (name, reads[f"{name}:seconds"])


# ── Scenarios ───────────────────────────────────────────────────────────────


def test_success_path_on_the_real_migrated_registry(admin, base_url, monkeypatch):
    """A binding registered through the real route is observed by all four
    audited reads; nothing is unavailable, nothing is PASS by default."""
    from tests.test_readiness import _binding

    version = f"0.0.{uuid.uuid4().hex[:6]}"
    with gateway(monkeypatch, base_url) as client:
        registered = client.post(
            "/api/model-serving/internal/deployments",
            json=_binding("aivo-embed", "offline", version),
            headers=TOKEN,
        )
        assert registered.status_code == 200, registered.text
        reads = audit_read(client)

    health = reads["health"].json()
    assert health["registryConfigured"] is True and health["authMode"] == "dual"
    assert health["sharedState"]["killSwitchStoreStatus"] == "ok"

    bindings = reads["bindings"]
    assert bindings.status_code == 200, bindings.text
    rows = {m["modelId"]: m for m in bindings.json()["models"]}
    embed = rows["aivo-embed"]
    assert embed["observed"]["totalBindings"] >= 1
    assert "offline" in embed["observed"]["stagesPresent"]
    for pool in CEILING_HELD:
        assert "serving-ceiling-active" in rows[pool]["reasonCodes"]
        assert rows[pool]["ceiling"]["maxStage"] == "shadow"
        assert rows[pool]["servable"] is False

    datasets = reads["datasets"]
    assert datasets.status_code == 200, datasets.text
    assert isinstance(datasets.json()["releases"], list)

    readiness = reads["readiness"]
    assert readiness.status_code == 200, readiness.text
    doc = readiness.json()
    assert doc["registry"] == "model-serving-svc.model_deployment_bindings"
    assert doc["registryError"] is None
    assert set(doc["results"]) == {
        "sourceComplete",
        "realTrainingProven",
        "servingQualified",
        "productionAuthorized",
    }
    assert all(r["status"] in OUTCOMES for r in doc["results"].values())
    # The committed truth record is HOLD: registry rows can never lift it to PASS.
    assert doc["results"]["productionAuthorized"]["status"] != "PASS"


def test_valid_but_empty_registry_is_never_deployed_and_hold(admin, base_url, monkeypatch):
    with (
        empty_registry_schema(admin) as schema,
        gateway(monkeypatch, _search_path(base_url, schema)) as client,
    ):
        reads = audit_read(client)

    assert reads["health"].json()["sharedState"]["killSwitchStoreStatus"] == "ok"
    bindings = reads["bindings"]
    assert bindings.status_code == 200, bindings.text
    for row in bindings.json()["models"]:
        held = ["serving-ceiling-active"] if row["modelId"] in CEILING_HELD else []
        assert row["observed"] is None
        assert row["servable"] is False
        assert row["reasonCodes"] == ["never-deployed", *held]

    datasets = reads["datasets"]
    assert datasets.status_code == 200, datasets.text
    assert datasets.json()["releases"] == []  # no invented counts

    doc = reads["readiness"].json()
    assert reads["readiness"].status_code == 200
    assert doc["registry"] == "model-serving-svc.model_deployment_bindings"
    assert "no-registered-binding" in doc["results"]["servingQualified"]["reasonCodes"]
    assert (
        "no-completed-campaign-with-signed-receipt"
        in doc["results"]["realTrainingProven"]["reasonCodes"]
    )
    assert "no-servable-traffic-binding" in doc["results"]["productionAuthorized"]["reasonCodes"]
    assert all(r["status"] != "PASS" for r in doc["results"].values())
    assert doc["campaigns"] == {"total": 0, "completedWithReceipt": 0, "eligibleCandidates": 0}


def test_absent_tables_answer_typed_schema_missing(admin, base_url, monkeypatch, caplog):
    caplog.set_level(logging.INFO)
    with scratch_database(admin, base_url) as url, gateway(monkeypatch, url) as client:
        reads = audit_read(client)
        # A route without in-route typing still answers the typed envelope
        # through the app-level handler — never a 500.
        untyped = client.get("/api/model-serving/model-program/sources")
    assert reads["health"].json()["sharedState"]["killSwitchStoreStatus"] == "unprovisioned"
    assert_all_unavailable(reads, "registry-schema-missing", url, caplog, bound=5)
    assert_typed_unavailable(
        untyped, "registry-schema-missing", "model-serving.registry", url, caplog
    )


def test_connection_refused_is_fast_and_typed(admin, base_url, monkeypatch, caplog):
    caplog.set_level(logging.INFO)
    url = base_url.set(host="127.0.0.1", port=_closed_port())
    with gateway(monkeypatch, url) as client:
        reads = audit_read(client)
    assert reads["health"].json()["sharedState"]["killSwitchStoreStatus"] == "unavailable"
    assert_all_unavailable(reads, "registry-database-unreachable", url, caplog, bound=5)


@pytest.mark.parametrize(
    ("posture", "reason", "failure_class"),
    [
        ("no-grants", "registry-permission-denied", None),  # 42501 on the relations
        ("wrong-password", "registry-database-auth-failed", "password-rejected"),
        ("missing-database", "registry-database-missing", "database-missing"),
        # The role may log in but has no CONNECT on the database: a GRANT
        # fault — before P02's review it was mislabelled "unreachable",
        # pointing operators at the secret and the NetworkPolicy.
        ("no-connect", "registry-permission-denied", "connect-privilege-denied"),
        # A DATABASE_URL without a password (fe_sendauth), not "unreachable".
        ("no-password", "registry-database-auth-failed", "password-missing"),
    ],
)
def test_credential_and_grant_failures_are_typed(
    admin, base_url, monkeypatch, caplog, posture, reason, failure_class
):
    caplog.set_level(logging.INFO)
    # libpq must not find a password anywhere but the URL under test.
    monkeypatch.delenv("PGPASSWORD", raising=False)
    monkeypatch.setenv("PGPASSFILE", os.devnull)
    with role_without_grants(admin) as (role, password), contextlib.ExitStack() as stack:
        if posture == "no-grants":
            url = base_url.set(username=role, password=password)
        elif posture == "wrong-password":
            url = base_url.set(username=role, password=secrets.token_hex(16))
        elif posture == "missing-database":
            url = base_url.set(database=f"msreg_missing_{uuid.uuid4().hex[:10]}")
        elif posture == "no-connect":
            revoked = stack.enter_context(connect_revoked_database(admin, base_url))
            url = revoked.set(username=role, password=password)
        else:
            # URL.set() ignores None, so build the password-less URL outright.
            url = base_url.set(username=role)._replace(password=None)
            assert url.password is None
        with gateway(monkeypatch, url) as client:
            reads = audit_read(client)
    assert reads["health"].json()["sharedState"]["killSwitchStoreStatus"] == "unavailable"
    assert_all_unavailable(reads, reason, url, caplog, bound=5, failure_classes={failure_class})


@pytest.mark.parametrize(
    ("env", "sqlstate"),
    [
        ({db_module.LOCK_TIMEOUT_ENV: "300", db_module.STATEMENT_TIMEOUT_ENV: "0"}, "55P03"),
        ({db_module.LOCK_TIMEOUT_ENV: "0", db_module.STATEMENT_TIMEOUT_ENV: "400"}, "57014"),
    ],
)
def test_held_locks_are_bounded_by_the_session_timeouts(
    admin, base_url, monkeypatch, caplog, env, sqlstate
):
    """A migration holding ACCESS EXCLUSIVE on the registry relations: the
    reads give up within the configured bound with the typed timeout code
    (lock_timeout → 55P03, statement_timeout → 57014), never hang."""
    caplog.set_level(logging.INFO)
    with empty_registry_schema(admin) as schema:
        url = _search_path(base_url, schema)
        with (
            lock_holder(
                admin,
                base_url,
                f'LOCK TABLE "{schema}".model_deployment_bindings, '
                f'"{schema}".dataset_releases IN ACCESS EXCLUSIVE MODE',
            ) as release,
            gateway(monkeypatch, url, **env) as client,
        ):
            reads = audit_read_within(
                client, 30, release=release, blocked_by="a migration took ACCESS EXCLUSIVE"
            )
    assert_all_unavailable(reads, "registry-query-timeout", url, caplog, bound=5)
    logged = [
        json.loads(r.getMessage()) for r in caplog.records if r.name == "model-serving-svc.registry"
    ]
    assert {line["sqlstate"] for line in logged} == {sqlstate}


def test_partial_schema_without_training_campaigns_is_typed_never_zero(
    admin, base_url, monkeypatch, caplog
):
    """Every relation the binding and dataset reads need is migrated, but
    ``training_campaigns`` is not (a partial migration). Operator readiness
    must answer the typed BLOCKED_REAL_ENV document — never "registry ok,
    0 campaigns" — while the reads that CAN answer still do."""
    caplog.set_level(logging.INFO)
    with (
        empty_registry_schema(admin, without=("training_campaigns",)) as schema,
        gateway(monkeypatch, _search_path(base_url, schema)) as client,
    ):
        reads = audit_read(client)
        campaigns = client.get("/api/model-serving/model-program/status/campaigns")
    url = _search_path(base_url, schema)
    assert reads["health"].status_code == 200
    assert reads["bindings"].status_code == 200, reads["bindings"].text
    assert reads["datasets"].status_code == 200, reads["datasets"].text
    assert reads["datasets"].json()["releases"] == []
    assert_blocked_readiness(reads["readiness"], "registry-schema-missing", caplog)
    assert_typed_unavailable(
        campaigns, "registry-schema-missing", "model-serving.registry", url, caplog
    )
    for name in ENDPOINTS:
        assert reads[f"{name}:seconds"] < 5, name


@contextlib.contextmanager
def role_granted_on(admin: Engine, schema: str, *, except_table: str) -> Iterator[Any]:
    """A LOGIN role with USAGE on ``schema`` and SELECT on every registry
    relation in it EXCEPT ``except_table`` — one missing grant."""
    with role_without_grants(admin) as (role, password):
        with admin.connect() as conn:
            conn.execute(text(f'GRANT USAGE ON SCHEMA "{schema}" TO "{role}"'))
            conn.execute(text(f'GRANT SELECT ON ALL TABLES IN SCHEMA "{schema}" TO "{role}"'))
            conn.execute(text(f'REVOKE SELECT ON "{schema}"."{except_table}" FROM "{role}"'))
        try:
            yield role, password
        finally:
            with admin.connect() as conn:
                conn.execute(text(f'REVOKE ALL ON ALL TABLES IN SCHEMA "{schema}" FROM "{role}"'))
                conn.execute(text(f'REVOKE ALL ON SCHEMA "{schema}" FROM "{role}"'))


@pytest.mark.parametrize(
    ("missing_grant", "bindings_status"),
    [
        # Operator readiness reads training_campaigns; binding readiness does not.
        ("training_campaigns", 200),
        # Both readiness reads join the scorecard ledger: a missing grant there
        # is a typed 503, not the "ledger not provisioned" HOLD.
        ("model_scorecards", 503),
    ],
)
def test_one_missing_select_grant_is_typed_permission_denied(
    admin, base_url, monkeypatch, caplog, missing_grant, bindings_status
):
    caplog.set_level(logging.INFO)
    with (
        empty_registry_schema(admin) as schema,
        role_granted_on(admin, schema, except_table=missing_grant) as (role, password),
    ):
        url = _search_path(base_url.set(username=role, password=password), schema)
        with gateway(monkeypatch, url) as client:
            reads = audit_read(client)
    assert reads["health"].json()["sharedState"]["killSwitchStoreStatus"] == "ok"
    assert reads["datasets"].status_code == 200, reads["datasets"].text
    assert_blocked_readiness(reads["readiness"], "registry-permission-denied", caplog)
    if bindings_status == 200:
        assert reads["bindings"].status_code == 200, reads["bindings"].text
    else:
        assert_typed_unavailable(
            reads["bindings"],
            "registry-permission-denied",
            "model-serving.readiness",
            url,
            caplog,
        )
    logged = [
        json.loads(r.getMessage()) for r in caplog.records if r.name == "model-serving-svc.registry"
    ]
    assert logged and {line["sqlstate"] for line in logged} == {"42501"}


def audit_read_within(
    client: TestClient, limit: float, *, release: Any, blocked_by: str
) -> dict[str, Any]:
    """The audit's reads on a worker thread. A read that is still blocked
    after ``limit`` FAILS the test instead of hanging it — ``release``
    (closing a relay, terminating a lock holder) then unblocks the socket
    read so the worker can end. Without this, a regressed bound left the
    required CI leg stuck until its job timeout with no failing test name
    (P02 review)."""
    result: dict[str, Any] = {}
    failure: list[BaseException] = []

    def run() -> None:
        try:
            result.update(audit_read(client))
        except BaseException as exc:  # surfaced below, on the test's thread
            failure.append(exc)

    worker = threading.Thread(target=run, daemon=True)
    worker.start()
    worker.join(limit)
    if worker.is_alive():
        release()
        worker.join(15)
        pytest.fail(
            f"an audited read was still blocked {limit:.0f} s after {blocked_by}: "
            "an unbounded registry read"
        )
    if failure:
        raise failure[0]
    return result


def _audit_read_within(client: TestClient, relay: FreezableRelay, limit: float) -> dict[str, Any]:
    return audit_read_within(
        client, limit, release=relay.close, blocked_by="the registry path went silent"
    )


@contextlib.contextmanager
def lock_holder(admin: Engine, base_url: Any, statement: str) -> Iterator[Any]:
    """A migration-like session holding ``statement``'s lock in an open
    transaction. It cannot outlive a failed test: the server ends it after
    60 s idle in transaction, and the yielded ``release`` terminates it."""
    holder = create_engine(
        _render(base_url),
        connect_args={"options": "-c idle_in_transaction_session_timeout=60000"},
    )
    try:
        with holder.connect() as conn:
            tx = conn.begin()
            pid = conn.execute(text("SELECT pg_backend_pid()")).scalar()
            conn.execute(text(statement))

            def release() -> None:
                with admin.connect() as control:
                    control.execute(text("SELECT pg_terminate_backend(:pid)"), {"pid": pid})

            yield release
            with contextlib.suppress(SQLAlchemyError):
                tx.rollback()
    finally:
        holder.dispose()


def test_a_path_that_goes_silent_under_an_established_connection_is_bounded(
    admin, base_url, monkeypatch, caplog
):
    """The gateway has a warm pool; then the path to the registry goes
    silent (nothing forwarded, nothing closed). libpq has no read timeout,
    so before the client-side wait deadlines every audited read — health's
    kill-switch refresh included — blocked indefinitely: the status-less
    audit read P02 exists to remove. Now each read answers the typed
    registry-database-unreachable result inside the audit's 10 s deadline."""
    caplog.set_level(logging.INFO)
    relay = FreezableRelay(base_url.host or "localhost", int(base_url.port or 5432))
    url = base_url.set(host="127.0.0.1", port=relay.port)
    try:
        with gateway(monkeypatch, url) as client:
            warm = audit_read(client)
            for name in ENDPOINTS:
                assert warm[name].status_code == 200, (name, warm[name].text)
            relay.freeze()
            # Let the kill-switch cache lapse so health goes to the registry too.
            time.sleep(kill_switch.CACHE_TTL_SECONDS + 0.2)
            reads = _audit_read_within(client, relay, limit=60)
    finally:
        relay.close()
    assert_all_unavailable(
        reads,
        "registry-database-unreachable",
        url,
        caplog,
        bound=AUDIT_REQUEST_DEADLINE_SECONDS,
        failure_classes={
            "client-deadline-connect",
            "client-deadline-ping",
            "client-deadline-io",
        },
    )
    assert reads["health"].json()["sharedState"]["killSwitchStoreStatus"] == "unavailable"


def test_a_slow_but_alive_registry_is_bounded_per_request(admin, base_url, monkeypatch, caplog):
    """P02 review: the bounds were per statement and per wait, not per
    request. Behind a path that delays every server→client chunk (each
    statement well under statement_timeout), operator readiness answered
    200 "registry ok" after 52 s — far past the audit's 10 s deadline, a
    status-less audit read again. Every audited read now shares ONE registry
    budget and answers its typed result when it runs out."""
    caplog.set_level(logging.INFO)
    budget = 3
    relay = FreezableRelay(base_url.host or "localhost", int(base_url.port or 5432))
    url = base_url.set(host="127.0.0.1", port=relay.port)
    try:
        with gateway(monkeypatch, url, **{db_module.REQUEST_BUDGET_ENV: str(budget)}) as client:
            warm = audit_read(client)
            for name in ENDPOINTS:
                assert warm[name].status_code == 200, (name, warm[name].text)
            relay.downstream_delay = 1.5
            time.sleep(kill_switch.CACHE_TTL_SECONDS + 0.2)
            reads = audit_read_within(
                client, 60, release=relay.close, blocked_by="the registry path slowed down"
            )
    finally:
        relay.close()
    # Each read ends within its budget plus one delayed round trip of slack.
    assert_all_unavailable(
        reads,
        "registry-query-timeout",
        url,
        caplog,
        bound=budget + 2.5,
        failure_classes={"client-deadline-request"},
    )


@contextlib.contextmanager
def runtime_role_member(admin: Engine) -> Iterator[tuple[str, str]]:
    """A fresh LOGIN role whose only privileges are MEMBERSHIP in
    ``app_runtime`` — the non-bypassing runtime role migration 0106 creates
    and grants (``ALTER DEFAULT PRIVILEGES … TO app_runtime`` covers every
    later registry relation). Nothing is granted to it directly, so the
    audited reads succeed only if the migrations' own grants suffice."""
    with admin.connect() as conn:
        runtime = conn.execute(
            text("SELECT rolsuper, rolbypassrls FROM pg_roles WHERE rolname = 'app_runtime'")
        ).first()
    assert runtime is not None, "the migrated database has no app_runtime role (migration 0106)"
    assert not runtime.rolsuper and not runtime.rolbypassrls, "app_runtime must not bypass anything"
    role = f"msreg_runtime_{uuid.uuid4().hex[:10]}"
    password = secrets.token_hex(16)
    with admin.connect() as conn:
        conn.execute(
            text(
                f"CREATE ROLE \"{role}\" LOGIN PASSWORD '{password}' "
                "NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE INHERIT IN ROLE app_runtime"
            )
        )
    try:
        yield role, password
    finally:
        db_module.reset_for_tests()
        with admin.connect() as conn:
            conn.execute(
                text("SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE usename = :r"),
                {"r": role},
            )
            conn.execute(text(f'DROP ROLE IF EXISTS "{role}"'))


def test_the_audited_reads_succeed_as_the_migration_granted_runtime_role(
    admin, base_url, monkeypatch, caplog
):
    """P02 review (rounds 1 and 2): the success path ran only as the CI
    superuser, so a future migration that forgot a grant on a registry
    relation would pass this suite. The four audited reads must succeed —
    typed-unavailable is a FAILURE here — as a role holding nothing but the
    migrations' app_runtime grants."""
    caplog.set_level(logging.INFO)
    with runtime_role_member(admin) as (role, password):
        url = base_url.set(username=role, password=password)
        with gateway(monkeypatch, url) as client:
            reads = audit_read(client)
    for name in ENDPOINTS:
        assert reads[name].status_code == 200, (name, reads[name].text)
    health = reads["health"].json()
    assert health["registryConfigured"] is True
    assert health["sharedState"]["killSwitchStoreStatus"] == "ok"
    doc = reads["readiness"].json()
    assert doc["registry"] == "model-serving-svc.model_deployment_bindings", doc["registryError"]
    assert doc["registryError"] is None
    assert doc["ledgerState"] == "ok"
    assert all(isinstance(value, int) for value in doc["campaigns"].values()), doc["campaigns"]
    assert isinstance(reads["datasets"].json()["releases"], list)
    assert {row["modelId"] for row in reads["bindings"].json()["models"]} >= CEILING_HELD
    unavailable = [
        r.getMessage() for r in caplog.records if "registry_unavailable" in r.getMessage()
    ]
    assert unavailable == [], unavailable
