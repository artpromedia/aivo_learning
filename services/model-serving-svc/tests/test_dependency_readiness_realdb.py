"""P03 — dependency readiness against REAL migrated Postgres.

**A healthy process with a broken registry must not remain Ready.** The
process answers ``/livez`` and ``/health`` (200) while ``/readyz`` answers
503 with a closed reason code for: a database the migrations never reached,
missing cross-replica shared state (migration 0258 not applied), a missing
scorecard ledger (the invoke path's join), a role without grants, and a
migration holding ACCESS EXCLUSIVE (bounded by the probe's statement
timeout, never a hang). And the converse: on a valid-but-EMPTY registry —
nothing deployed, nothing qualified — the replica IS ready and its
management reads stay reachable for remediation.

DATABASE_URL must name a migrated database (``pnpm --filter @aivo/db run
db:migrate``) reachable as a role that may CREATE DATABASE / ROLE / SCHEMA.
With ``AIVO_REQUIRE_REAL_DB=1`` a missing database FAILS instead of skipping.
"""

from __future__ import annotations

import contextlib
import json
import os
import time
from collections.abc import Iterator
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.engine import Engine, make_url
from sqlalchemy.exc import SQLAlchemyError

from model_serving_svc import (
    db as db_module,
    dependency_readiness,
    kill_switch,
    workload_identity as wi,
)
from tests.test_registry_unavailable_realdb import (
    REGISTRY_TABLES,
    _render,
    _search_path,
    _sqlalchemy_url,
    empty_registry_schema,
    role_without_grants,
    scratch_database,
)

REQUIRED = os.environ.get("AIVO_REQUIRE_REAL_DB") == "1"
pytestmark = pytest.mark.skipif(
    not os.environ.get("DATABASE_URL") and not REQUIRED,
    reason="DATABASE_URL required (real migrated registry); set AIVO_REQUIRE_REAL_DB=1 to fail instead",
)


@pytest.fixture(scope="module")
def base_url() -> Any:
    url = os.environ.get("DATABASE_URL")
    if not url:
        pytest.fail("AIVO_REQUIRE_REAL_DB=1 but DATABASE_URL is unset: this suite may not skip")
    return make_url(_sqlalchemy_url(url))


@pytest.fixture(scope="module")
def admin(base_url) -> Iterator[Engine]:
    """AUTOCOMMIT engine on the MIGRATED database (scenario DDL)."""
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
def _posture(monkeypatch):
    """The deployed staging posture: dual mode, not production."""
    monkeypatch.setenv("MODEL_SERVING_AUTH_MODE", "dual")
    monkeypatch.delenv("MODEL_SERVING_STATIC_TOKEN_SUNSET_UTC", raising=False)
    monkeypatch.setenv("NODE_ENV", "staging")
    monkeypatch.delenv("AIVO_ENV", raising=False)
    monkeypatch.delenv("AIVO_MODEL_KILL_SWITCH", raising=False)
    monkeypatch.setenv("INTERNAL_SERVICE_TOKEN", "test-token")
    monkeypatch.setenv("AIVO_TRAINING_RECEIPT_KEY_V1", "gateway-test-key")
    yield
    _reset()


def _reset() -> None:
    db_module.reset_for_tests()
    kill_switch.reset_for_tests()
    wi.reset_state_for_tests()
    dependency_readiness.reset_for_tests()


@contextlib.contextmanager
def gateway(monkeypatch, url: Any, **env: str) -> Iterator[TestClient]:
    monkeypatch.setenv("DATABASE_URL", _render(url))
    for key, value in env.items():
        monkeypatch.setenv(key, value)
    _reset()
    from model_serving_svc.main import app

    try:
        with TestClient(app) as client:
            yield client
    finally:
        _reset()


def assert_process_healthy_but_not_ready(client: TestClient, *reasons: str) -> dict[str, Any]:
    assert client.get("/livez").status_code == 200
    assert client.get("/api/model-serving/health").status_code == 200
    started = time.monotonic()
    response = client.get("/readyz")
    assert time.monotonic() - started < 5.0
    assert response.status_code == 503, response.text
    doc = response.json()
    assert doc["status"] == "not-ready"
    assert doc["reasonCodes"] == list(reasons), doc
    assert doc["correlationId"].startswith("msreg-")
    return doc


# ── A broken registry is never Ready ────────────────────────────────────────


def test_absent_schema_is_not_ready(admin, base_url, monkeypatch):
    with scratch_database(admin, base_url) as url, gateway(monkeypatch, url) as client:
        doc = assert_process_healthy_but_not_ready(
            client, "registry-schema-missing", "shared-state-unprovisioned"
        )
    assert doc["checks"] == {
        "registry": "ok",
        "schema": "registry-schema-missing",
        "sharedState": "unprovisioned",
    }


def test_missing_shared_state_is_not_ready(admin, base_url, monkeypatch):
    """Migration 0258 not applied: single-use replay and the runtime kill
    switch would be refused or per-replica — the replica is not ready."""
    without = ("model_serving_kill_switch", "model_serving_consumed_jti")
    with (
        empty_registry_schema(admin, without=without) as schema,
        gateway(monkeypatch, _search_path(base_url, schema)) as client,
    ):
        doc = assert_process_healthy_but_not_ready(client, "shared-state-unprovisioned")
    assert doc["checks"] == {"registry": "ok", "schema": "ok", "sharedState": "unprovisioned"}


def test_missing_scorecard_ledger_is_not_ready(admin, base_url, monkeypatch):
    """The invoke path's own join (bindings ⋈ ledger) cannot run."""
    with (
        empty_registry_schema(admin, without=("model_scorecards",)) as schema,
        gateway(monkeypatch, _search_path(base_url, schema)) as client,
    ):
        doc = assert_process_healthy_but_not_ready(client, "registry-schema-missing")
    assert doc["checks"]["schema"] == "registry-schema-missing"
    assert doc["checks"]["sharedState"] == "ok"


def test_role_without_grants_is_not_ready(admin, base_url, monkeypatch):
    with role_without_grants(admin) as (role, password):
        url = base_url.set(username=role, password=password)
        with gateway(monkeypatch, url) as client:
            doc = assert_process_healthy_but_not_ready(client, "registry-permission-denied")
    assert doc["checks"] == {
        "registry": "ok",
        "schema": "registry-permission-denied",
        "sharedState": "unavailable",
    }
    assert role not in json.dumps(doc) and password not in json.dumps(doc)


def test_a_held_migration_lock_is_bounded_not_a_hang(admin, base_url, monkeypatch):
    with empty_registry_schema(admin) as schema:
        url = _search_path(base_url, schema)
        holder = create_engine(_render(base_url))
        try:
            with holder.connect() as conn:
                tx = conn.begin()
                conn.execute(
                    text(
                        f'LOCK TABLE "{schema}".model_deployment_bindings IN ACCESS EXCLUSIVE MODE'
                    )
                )
                with gateway(monkeypatch, url) as client:
                    doc = assert_process_healthy_but_not_ready(client, "registry-query-timeout")
                tx.rollback()
        finally:
            holder.dispose()
    assert doc["checks"]["schema"] == "registry-query-timeout"


# ── Service-ready with nothing qualified ────────────────────────────────────


def test_empty_registry_is_service_ready_and_management_stays_reachable(
    admin, base_url, monkeypatch
):
    with (
        empty_registry_schema(admin) as schema,
        gateway(monkeypatch, _search_path(base_url, schema)) as client,
    ):
        ready = client.get("/readyz")
        management = [
            client.get("/api/model-serving/readiness"),
            client.get("/api/model-serving/deployments"),
            client.get("/api/model-serving/model-program/status/readiness"),
        ]
    assert ready.status_code == 200, ready.text
    assert ready.json()["checks"] == {"registry": "ok", "schema": "ok", "sharedState": "ok"}
    assert ready.json()["correlationId"] is None
    # Remediation stays reachable with nothing qualified.
    assert [r.status_code for r in management] == [200, 200, 200]
