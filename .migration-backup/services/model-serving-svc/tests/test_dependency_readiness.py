"""P03 — liveness vs bounded dependency readiness (DB-free parts).

Staging audit run 35845416553 observed 2/2 replicas Ready and health 200
while operator and binding readiness answered 500: the readinessProbe was
the shallow health route, so a gateway whose registry could not be read
stayed in the Service. The split pinned here:

* ``/livez`` touches NOTHING (no registry, no kill-switch refresh) — a
  dependency outage never restarts a healthy process;
* ``/readyz`` is a bounded, non-sensitive dependency check that answers 503
  with a closed reason code when the registry is unconfigured or
  unreachable — while ``/health`` (the process) still answers 200;
* checks are cached and single-flight, an overdue check is NOT ready, and a
  failure is logged once per change with the correlation id the response
  carries.

The real-Postgres half (absent schema, missing shared state, no grants,
held locks, the empty-but-healthy management plane) is
test_dependency_readiness_realdb.py.
"""

from __future__ import annotations

import json
import logging
import socket
import threading
import time
from typing import ClassVar

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import exc as sa_exc

from model_serving_svc import db as db_module, dependency_readiness, kill_switch, workload_identity

CORRELATION = "msreg-"


def _closed_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


@pytest.fixture(autouse=True)
def _fresh(monkeypatch):
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.setenv("MODEL_SERVING_AUTH_MODE", "dual")
    monkeypatch.setenv("NODE_ENV", "staging")
    monkeypatch.delenv("AIVO_ENV", raising=False)
    db_module.reset_for_tests()
    kill_switch.reset_for_tests()
    dependency_readiness.reset_for_tests()
    workload_identity.reset_state_for_tests()
    yield
    db_module.reset_for_tests()
    kill_switch.reset_for_tests()
    dependency_readiness.reset_for_tests()


@pytest.fixture()
def client():
    from model_serving_svc.main import app

    with TestClient(app) as test_client:
        yield test_client


def test_liveness_touches_no_dependency(client, monkeypatch):
    """A registry outage must never fail liveness: /livez may not even ask
    for the engine (the kill-switch refresh inside /health does)."""

    def forbidden():
        raise AssertionError("liveness touched the registry")

    monkeypatch.setattr(db_module, "get_engine", forbidden)
    for path in ("/livez", "/api/model-serving/livez"):
        response = client.get(path)
        assert response.status_code == 200
        assert response.json() == {"status": "alive", "service": "model-serving-svc"}


def test_unconfigured_registry_is_not_ready_while_the_process_is_healthy(client):
    health = client.get("/api/model-serving/health")
    assert health.status_code == 200 and health.json()["registryConfigured"] is False
    for path in ("/readyz", "/api/model-serving/readyz"):
        response = client.get(path)
        assert response.status_code == 503
        doc = response.json()
        assert doc["kind"] == "aivo.model-serving.dependency-readiness/1"
        assert doc["status"] == "not-ready"
        assert doc["reasonCodes"] == ["registry-database-unconfigured"]
        assert doc["checks"] == {
            "registry": "registry-database-unconfigured",
            "schema": "not-checked",
            "sharedState": "process-local",
        }
        assert response.headers["cache-control"] == "no-store"


def test_refused_registry_is_not_ready_fast_typed_and_sanitized(client, monkeypatch, caplog):
    """The process is healthy (/livez, /health 200); the registry refuses
    connections: /readyz answers 503 typed within the probe budget, the body
    and the log line carry no host, port, role or password."""
    caplog.set_level(logging.INFO)
    port = _closed_port()
    url = f"postgresql://auditor:hunter2-secret@127.0.0.1:{port}/aivo"
    monkeypatch.setenv("DATABASE_URL", url)
    db_module.reset_for_tests()
    started = time.monotonic()
    response = client.get("/readyz")
    elapsed = time.monotonic() - started
    assert client.get("/livez").status_code == 200
    assert client.get("/api/model-serving/health").status_code == 200
    assert response.status_code == 503
    assert elapsed < 5.0, elapsed
    doc = response.json()
    assert doc["reasonCodes"] == ["registry-database-unreachable"]
    assert doc["checks"]["registry"] == "registry-database-unreachable"
    assert doc["checks"]["schema"] == "not-checked"
    assert doc["correlationId"].startswith(CORRELATION)
    text = response.text + caplog.text
    for fragment in ("hunter2-secret", "auditor", str(port), "127.0.0.1"):
        assert fragment not in text, fragment
    logged = [
        json.loads(r.getMessage())
        for r in caplog.records
        if r.name == "model-serving-svc.registry" and "registry_unavailable" in r.getMessage()
    ]
    assert [line["correlationId"] for line in logged] == [doc["correlationId"]]
    assert logged[0]["route"] == "GET /readyz"


class _Engine:
    """A stand-in engine whose connect() blocks until released, or raises."""

    def __init__(self, *, gate: threading.Event | None = None, error: Exception | None = None):
        self.gate = gate
        self.error = error
        self.connects = 0

    def connect(self):
        self.connects += 1
        if self.gate is not None:
            self.gate.wait(10)
        raise self.error or sa_exc.OperationalError("SELECT 1", {}, Exception("server closed"))


def test_checks_are_single_flight_and_an_overdue_check_is_not_ready():
    gate = threading.Event()
    engine = _Engine(gate=gate)
    state = dependency_readiness.DependencyReadiness(
        engine_provider=lambda: engine, cache_ttl_seconds=60.0, overdue_seconds=0.3
    )
    results: list[dict] = []
    first = threading.Thread(target=lambda: results.append(state.evaluate()))
    first.start()
    time.sleep(0.05)
    # A second caller never starts a second check; once the running one is
    # overdue it answers NOT ready rather than waiting or replaying "ready".
    started = time.monotonic()
    overdue = state.evaluate()
    assert time.monotonic() - started < 2.0
    assert overdue["status"] == "not-ready"
    assert overdue["reasonCodes"] == ["dependency-check-overdue"]
    assert engine.connects == 1
    gate.set()
    first.join(5)
    assert results and results[0]["reasonCodes"] == ["registry-database-unreachable"]
    # The finished result is cached: no third connect inside the TTL.
    assert state.evaluate()["reasonCodes"] == ["registry-database-unreachable"]
    assert engine.connects == 1


class _Scripted(dependency_readiness.DependencyReadiness):
    """A check whose FIRST run answers ready and whose later runs hang until
    released (a registry that has just stopped answering)."""

    READY: ClassVar[dict[str, str]] = {"registry": "ok", "schema": "ok", "sharedState": "ok"}

    def __init__(self, **kwargs):
        super().__init__(engine_provider=lambda: None, **kwargs)
        self.release = threading.Event()
        self.hanging = threading.Event()
        self.runs = 0
        self.first_ready = True

    def _check(self):
        self.runs += 1
        if self.runs == 1:
            if self.first_ready:
                return dependency_readiness._document(dict(self.READY), [], None)
            return dependency_readiness._document(
                {
                    "registry": "registry-query-timeout",
                    "schema": "not-checked",
                    "sharedState": "not-checked",
                },
                ["registry-query-timeout"],
                None,
            )
        self.hanging.set()
        self.release.wait(10)
        return dependency_readiness._document(dict(self.READY), [], None)


def _start_hanging_check(state: _Scripted) -> threading.Thread:
    worker = threading.Thread(target=state.evaluate, daemon=True)
    worker.start()
    assert state.hanging.wait(5), "the second check never started"
    return worker


def test_a_waiter_never_gets_an_expired_ready_while_a_check_hangs():
    """P03 review (rounds 1 and 2): while a check was in flight, waiters got
    the cached document whatever its age — an expired "ready" for up to
    OVERDUE_SECONDS after the registry started hanging."""
    state = _Scripted(cache_ttl_seconds=0.2, overdue_seconds=1.0)
    assert state.evaluate()["status"] == "ready"
    time.sleep(0.3)  # the cached "ready" has expired
    worker = _start_hanging_check(state)
    try:
        started = time.monotonic()
        waiter = state.evaluate()
        waited = time.monotonic() - started
        assert waiter["status"] == "not-ready", waiter
        assert waiter["reasonCodes"] == ["dependency-check-overdue"]
        # It waited for the running check's overdue deadline, never beyond it.
        assert 0.4 < waited < 3.0, waited
        assert state.runs == 2  # still single-flight
    finally:
        state.release.set()
        worker.join(5)


def test_a_waiter_gets_the_running_checks_fresh_result_when_it_finishes_in_time():
    state = _Scripted(cache_ttl_seconds=0.2, overdue_seconds=5.0)
    assert state.evaluate()["status"] == "ready"
    time.sleep(0.3)
    worker = _start_hanging_check(state)
    threading.Timer(0.2, state.release.set).start()
    fresh = state.evaluate()
    worker.join(5)
    assert fresh["status"] == "ready"
    assert state.runs == 2


def test_an_expired_not_ready_is_served_at_once_to_a_waiter_failing_closed():
    state = _Scripted(cache_ttl_seconds=0.2, overdue_seconds=5.0)
    state.first_ready = False
    assert state.evaluate()["status"] == "not-ready"
    time.sleep(0.3)
    worker = _start_hanging_check(state)
    try:
        started = time.monotonic()
        waiter = state.evaluate()
        assert time.monotonic() - started < 1.0
        assert waiter["status"] == "not-ready"
        assert waiter["reasonCodes"] == ["registry-query-timeout"]
    finally:
        state.release.set()
        worker.join(5)


def test_results_expire_and_failures_log_once_per_change(caplog):
    caplog.set_level(logging.INFO)
    clock = [100.0]
    engine = _Engine()
    state = dependency_readiness.DependencyReadiness(
        engine_provider=lambda: engine, cache_ttl_seconds=2.0, clock=lambda: clock[0]
    )
    first = state.evaluate()
    clock[0] += 1.0
    assert state.evaluate() is first  # cached
    clock[0] += 5.0
    second = state.evaluate()  # expired: checked again
    assert engine.connects == 2
    # Same failure → same log line / correlation id, not a new line per probe.
    assert second["correlationId"] == first["correlationId"]
    lines = [r for r in caplog.records if "registry_unavailable" in r.getMessage()]
    assert len(lines) == 1


def test_an_unexpected_error_fails_closed_never_500():
    class Broken:
        def connect(self):
            raise RuntimeError("driver exploded: password=hunter2")

    state = dependency_readiness.DependencyReadiness(engine_provider=Broken)
    doc = state.evaluate()
    assert doc["status"] == "not-ready"
    assert doc["reasonCodes"] == ["registry-query-failed"]
    assert "hunter2" not in json.dumps(doc)


def test_the_reason_vocabulary_is_closed():
    assert set(dependency_readiness.READINESS_REASON_CODES) >= set(db_module.REGISTRY_REASON_CODES)
    assert {
        "shared-state-unprovisioned",
        "dependency-check-overdue",
    } <= set(dependency_readiness.READINESS_REASON_CODES)


def test_statement_bound_is_clamped(monkeypatch):
    monkeypatch.setenv(dependency_readiness.STATEMENT_TIMEOUT_ENV, "0")
    assert dependency_readiness.statement_timeout_ms() == 100
    monkeypatch.setenv(dependency_readiness.STATEMENT_TIMEOUT_ENV, "999999")
    assert dependency_readiness.statement_timeout_ms() == 8000
    monkeypatch.setenv(dependency_readiness.STATEMENT_TIMEOUT_ENV, "not-a-number")
    assert dependency_readiness.statement_timeout_ms() == 2000
