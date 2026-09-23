"""P03 — dependency readiness and the serving gate against REAL migrated Postgres.

Two acceptance statements from the release review, proven at the app
boundary on a real registry:

* **A healthy process with a broken registry must not remain Ready.** The
  process answers ``/livez`` and ``/health`` (200) while ``/readyz`` answers
  503 with a closed reason code for: a database the migrations never reached,
  missing cross-replica shared state (migration 0258 not applied), a missing
  scorecard ledger (the invoke path's join), a role without grants, and a
  migration holding ACCESS EXCLUSIVE (bounded by the probe's statement
  timeout, never a hang).
* **A healthy management plane with an unqualified model reports
  service-ready but serving HOLD.** On a valid-but-empty registry ``/readyz``
  answers 200 and the management reads stay reachable, while the serving
  gate answers HOLD per required pool with the exact reasons — and the
  post-rollout gate (serving_gate.py) never sends a canary to a refused pool.

The GO path runs end to end: a production binding registered through the
real route, a runtime whose own identity claim matches, a ``read`` workload
assertion for the gate read and a SEPARATE ``invoke`` assertion for one
synthetic canary transaction through the real invoke route, whose receipt
must name the same deployment and digest. A runtime reporting another digest
or an engaged kill switch turns the same setup into HOLD with no canary sent.

DATABASE_URL must name a migrated database (``pnpm --filter @aivo/db run
db:migrate``) reachable as a role that may CREATE DATABASE / ROLE / SCHEMA.
With ``AIVO_REQUIRE_REAL_DB=1`` a missing database FAILS instead of skipping.
"""

from __future__ import annotations

import contextlib
import json
import os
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

from model_serving_svc import (
    db as db_module,
    dependency_readiness,
    kill_switch,
    serving_gate,
    workload_identity as wi,
)
from tests.test_registry_unavailable_realdb import (
    REGISTRY_TABLES,
    _render,
    _search_path,
    _sqlalchemy_url,
    empty_registry_schema,
    lock_holder,
    role_without_grants,
    runtime_role_member,
    scratch_database,
)
from tests.workload_identity_testkit import K8S_ISSUER, jwks, k8s_claims, mint, rsa_key

REQUIRED = os.environ.get("AIVO_REQUIRE_REAL_DB") == "1"
pytestmark = pytest.mark.skipif(
    not os.environ.get("DATABASE_URL") and not REQUIRED,
    reason="DATABASE_URL required (real migrated registry); set AIVO_REQUIRE_REAL_DB=1 to fail instead",
)

TOKEN = {"x-service-token": "test-token"}
NS = "aivo-staging"
AUDITOR = f"system:serviceaccount:{NS}:model-readiness-auditor"
CANARY = f"system:serviceaccount:{NS}:canary-verifier"
KID = "rsa-p03-gate"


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


@pytest.mark.parametrize(
    "without",
    [
        ("model_serving_kill_switch", "model_serving_consumed_jti"),
        # Each relation on its own (P03 review: dropping either probe alone
        # survived every test, because both were only ever missing together).
        ("model_serving_kill_switch",),
        ("model_serving_consumed_jti",),
    ],
)
def test_missing_shared_state_is_not_ready(admin, base_url, monkeypatch, without):
    """Migration 0258 not applied: single-use replay and the runtime kill
    switch would be refused or per-replica — the replica is not ready."""
    with (
        empty_registry_schema(admin, without=without) as schema,
        gateway(monkeypatch, _search_path(base_url, schema)) as client,
    ):
        doc = assert_process_healthy_but_not_ready(client, "shared-state-unprovisioned")
    assert doc["checks"] == {"registry": "ok", "schema": "ok", "sharedState": "unprovisioned"}


def test_missing_binding_management_columns_are_not_ready(admin, base_url, monkeypatch):
    """The management and readiness routes read binding columns the invoke
    join does not (gateway_route, rollback_deployment_id). A registry whose
    bindings lack them cannot be managed: not ready (P03 review: dropping
    the management-column probe survived every test)."""
    with empty_registry_schema(admin) as schema:
        with admin.connect() as conn:
            conn.execute(
                text(f'ALTER TABLE "{schema}".model_deployment_bindings DROP COLUMN gateway_route')
            )
        with gateway(monkeypatch, _search_path(base_url, schema)) as client:
            doc = assert_process_healthy_but_not_ready(client, "registry-schema-missing")
    assert doc["checks"] == {
        "registry": "ok",
        "schema": "registry-schema-missing",
        "sharedState": "ok",
    }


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
        with (
            lock_holder(
                admin,
                base_url,
                f'LOCK TABLE "{schema}".model_deployment_bindings IN ACCESS EXCLUSIVE MODE',
            ) as release,
            gateway(monkeypatch, url) as client,
        ):
            # On a worker thread with a deadline: a regressed probe bound
            # FAILS here instead of hanging the required CI leg.
            doc = within(
                30,
                lambda: assert_process_healthy_but_not_ready(client, "registry-query-timeout"),
                release=release,
            )
    assert doc["checks"]["schema"] == "registry-query-timeout"


def within(limit: float, fn: Any, *, release: Any) -> Any:
    result: list[Any] = []
    failure: list[BaseException] = []

    def run() -> None:
        try:
            result.append(fn())
        except BaseException as exc:  # surfaced below, on the test's thread
            failure.append(exc)

    worker = threading.Thread(target=run, daemon=True)
    worker.start()
    worker.join(limit)
    if worker.is_alive():
        release()
        worker.join(15)
        pytest.fail(f"/readyz was still blocked {limit:.0f} s behind a held lock: unbounded probe")
    if failure:
        raise failure[0]
    return result[0]


# ── The migration-granted runtime role ─────────────────────────────────────


def test_the_runtime_role_is_ready_and_can_read_the_serving_gate(admin, base_url, monkeypatch):
    """As a role holding ONLY the migrations' app_runtime grants, /readyz is
    ready (every probed relation readable) and the gate's read half
    answers — a future migration that forgets a grant fails here."""
    with runtime_role_member(admin) as (role, password):
        url = base_url.set(username=role, password=password)
        with gateway(monkeypatch, url) as client:
            ready = client.get("/readyz")
            gate = client.get("/api/model-serving/serving-gate", params={"pools": "aivo-educore"})
    assert ready.status_code == 200, ready.text
    assert ready.json()["checks"] == {"registry": "ok", "schema": "ok", "sharedState": "ok"}
    assert gate.status_code == 200, gate.text
    assert gate.json()["ledgerState"] == "ok"


# ── Service-ready, serving HOLD ─────────────────────────────────────────────


def test_empty_registry_is_service_ready_but_serving_hold(admin, base_url, monkeypatch):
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
        gate = client.get(
            "/api/model-serving/serving-gate", params={"pools": "aivo-educore,aivo-tutor"}
        )
    assert ready.status_code == 200, ready.text
    assert ready.json()["checks"] == {"registry": "ok", "schema": "ok", "sharedState": "ok"}
    assert ready.json()["correlationId"] is None
    # Remediation stays reachable with nothing qualified.
    assert [r.status_code for r in management] == [200, 200, 200]
    assert gate.status_code == 200, gate.text
    doc = gate.json()
    assert doc["decision"] == "HOLD"
    assert doc["requiredPools"] == ["aivo-educore", "aivo-tutor"]
    pools = {p["modelId"]: p for p in doc["pools"]}
    assert pools["aivo-educore"]["reasonCodes"] == ["no-active-traffic-deployment"]
    assert pools["aivo-tutor"]["reasonCodes"] == [
        "no-active-traffic-deployment",
        "serving-ceiling-active",
    ]
    assert all(p["decision"] == "HOLD" and p["servable"] is False for p in pools.values())
    assert all(p["runtimeIdentity"]["status"] == "not-probed" for p in pools.values())
    assert doc["canaryTransaction"]["observedHere"] is False


def test_the_serving_gate_requires_an_explicit_known_scope(admin, base_url, monkeypatch):
    with (
        empty_registry_schema(admin) as schema,
        gateway(monkeypatch, _search_path(base_url, schema)) as client,
    ):
        missing = client.get("/api/model-serving/serving-gate")
        unknown = client.get("/api/model-serving/serving-gate", params={"pools": "gpt-4o"})
        duplicate = client.get(
            "/api/model-serving/serving-gate", params={"pools": "aivo-tutor,aivo-tutor"}
        )
    assert missing.status_code == 422
    assert missing.json()["detail"]["reasonCodes"] == ["serving-gate-pools-required"]
    for response in (unknown, duplicate):
        assert response.status_code == 422
        assert response.json()["detail"]["reasonCodes"] == ["serving-gate-pools-invalid"]


def test_the_serving_gate_answers_a_typed_503_for_an_unreadable_registry(
    admin, base_url, monkeypatch
):
    with scratch_database(admin, base_url) as url, gateway(monkeypatch, url) as client:
        response = client.get("/api/model-serving/serving-gate", params={"pools": "aivo-tutor"})
    assert response.status_code == 503
    envelope = response.json()["detail"]["unavailable"]
    assert envelope["reasonCodes"] == ["registry-schema-missing"]
    assert envelope["capabilityId"] == "model-serving.serving-gate"
    assert envelope["correlationId"].startswith("msreg-")


# ── The post-rollout gate, end to end ───────────────────────────────────────


class Realm:
    """Trust for two DISTINCT workload identities: the auditor holds only
    ``read``, the canary verifier only ``invoke``."""

    def __init__(self, root: Path, monkeypatch):
        self.key = rsa_key(KID)
        jwks_path = root / "jwks.json"
        trust_path = root / "trust.json"
        jwks_path.write_text(json.dumps(jwks(self.key)), encoding="utf-8")
        trust_path.write_text(
            json.dumps(
                {
                    "issuers": [{"issuer": K8S_ISSUER, "jwksFile": str(jwks_path)}],
                    "grants": [
                        {"issuer": K8S_ISSUER, "subject": AUDITOR, "scopes": ["read"]},
                        {"issuer": K8S_ISSUER, "subject": CANARY, "scopes": ["invoke"]},
                    ],
                }
            ),
            encoding="utf-8",
        )
        monkeypatch.setenv(wi.TRUST_FILE_ENV, str(trust_path))
        monkeypatch.setattr(wi, "TRUST_RELOAD_CHECK_SECONDS", 0.0)

    def token(self, subject: str, audience: str | list[str], **overrides: Any) -> str:
        _, _, namespace, name = subject.split(":", 3)
        return mint(self.key, k8s_claims(namespace, name, audience, **overrides))


class Runtime:
    """A runtime whose /healthz and replies claim ``digest[0]``; counts POSTs."""

    def __init__(self, digest: str):
        from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

        self.digest = [digest]
        self.posts = 0
        runtime = self

        class Handler(BaseHTTPRequestHandler):
            def log_message(self, *_args):
                pass

            def _reply(self, payload):
                data = json.dumps(payload).encode("utf-8")
                self.send_response(200)
                self.send_header("content-type", "application/json")
                self.send_header("content-length", str(len(data)))
                self.end_headers()
                self.wfile.write(data)

            def do_GET(self):
                self._reply({"status": "ok", "artifactDigest": runtime.digest[0]})

            def do_POST(self):
                runtime.posts += 1
                length = int(self.headers.get("content-length") or 0)
                self.rfile.read(length)
                self._reply({"text": "a synthetic reply", "artifactDigest": runtime.digest[0]})

        self.server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)

    @property
    def url(self) -> str:
        return f"http://127.0.0.1:{self.server.server_address[1]}"

    def __enter__(self) -> Runtime:
        self.thread.start()
        return self

    def __exit__(self, *_exc: Any) -> None:
        self.server.shutdown()


MODEL = "aivo-kt"  # a family member with no signed ceiling


def _seed(client: TestClient) -> dict[str, Any]:
    from tests.test_gateway import _seed_production

    return _seed_production(client, model_id=MODEL, version=f"9.3.{uuid.uuid4().hex[:6]}")


def test_serving_gate_go_needs_accepted_identity_and_a_bound_canary(
    admin, base_url, monkeypatch, tmp_path
):
    realm = Realm(tmp_path, monkeypatch)
    read = realm.token(AUDITOR, "model-serving:read")
    invoke = realm.token(CANARY, "model-serving:invoke")
    body = serving_gate.canary_body(serving_gate.default_canary_inputs())
    with gateway(monkeypatch, base_url) as client:
        registered = _seed(client)
        with Runtime(registered["artifactDigest"]) as runtime:
            monkeypatch.setenv("AIVO_MODEL_RUNTIME_AIVO_KT_URL", runtime.url)
            gate = client.get(
                "/api/model-serving/serving-gate",
                params={"pools": MODEL},
                headers={"authorization": f"Bearer {read}"},
            )
            evidence = serving_gate.run_gate(
                client, pools=[MODEL], read_token=read, invoke_token=invoke, body=body
            )
            posts_after_go = runtime.posts

            # The SAME release, the runtime now serving another artifact.
            runtime.digest[0] = "sha256:" + "0" * 64
            mismatch = serving_gate.run_gate(
                client, pools=[MODEL], read_token=read, invoke_token=invoke, body=body
            )
            posts_after_mismatch = runtime.posts

            # The same release with the durable kill switch engaged.
            runtime.digest[0] = registered["artifactDigest"]
            monkeypatch.setenv("AIVO_MODEL_KILL_SWITCH", MODEL)
            killed = serving_gate.run_gate(
                client, pools=[MODEL], read_token=read, invoke_token=invoke, body=body
            )
            posts_after_kill = runtime.posts

    assert gate.status_code == 200, gate.text
    pool = gate.json()["pools"][0]
    assert pool["decision"] == "PASS" and pool["reasonCodes"] == []
    assert pool["runtimeIdentity"]["status"] == "accepted"
    assert pool["binding"]["deploymentId"] == registered["deploymentId"]

    assert evidence["decision"] == "GO", evidence
    assert evidence["readiness"]["status"] == "ready"
    [transaction] = evidence["transactions"]
    assert transaction["deploymentId"] == registered["deploymentId"]
    assert transaction["artifactDigest"] == registered["artifactDigest"]
    assert transaction["runtimeArtifactDigest"] == registered["artifactDigest"]
    assert transaction["identityVerified"] is True and transaction["lane"] == "traffic"
    assert transaction["outputReturned"] is True
    assert posts_after_go == 1
    # The model's output is never recorded, nor any credential.
    serialized = json.dumps(evidence)
    assert "a synthetic reply" not in serialized
    assert read not in serialized and invoke not in serialized

    assert mismatch["decision"] == "HOLD"
    assert f"required-pool-hold:{MODEL}" in mismatch["reasonCodes"]
    assert "runtime-identity-mismatch" in mismatch["reasonCodes"]
    assert posts_after_mismatch == posts_after_go  # no canary to a refused pool

    assert killed["decision"] == "HOLD"
    assert "kill-switch-engaged" in killed["reasonCodes"]
    assert posts_after_kill == posts_after_go


def test_serving_gate_refuses_an_unqualified_pool_and_elevated_identities(
    admin, base_url, monkeypatch, tmp_path
):
    realm = Realm(tmp_path, monkeypatch)
    read = realm.token(AUDITOR, "model-serving:read")
    invoke = realm.token(CANARY, "model-serving:invoke")
    body = serving_gate.canary_body(serving_gate.default_canary_inputs())
    with gateway(monkeypatch, base_url) as client:
        # Service-ready, serving HOLD: the signed ceiling caps aivo-tutor.
        held = serving_gate.run_gate(
            client, pools=["aivo-tutor"], read_token=read, invoke_token=invoke, body=body
        )
        # A read assertion that ALSO names a mutation audience is never sent.
        elevated = serving_gate.run_gate(
            client,
            pools=["aivo-tutor"],
            read_token=realm.token(AUDITOR, ["model-serving:read", "model-serving:promote"]),
            invoke_token=invoke,
            body=body,
        )
        unconfigured = serving_gate.run_gate(
            client, pools=["aivo-tutor"], read_token=read, invoke_token=None, body=body
        )
        # The gateway itself refuses a read identity presented for invoke.
        wrong_identity = client.get(
            "/api/model-serving/serving-gate",
            params={"pools": "aivo-tutor"},
            headers={"authorization": f"Bearer {invoke}"},
        )
    assert held["readiness"]["status"] == "ready"
    assert held["decision"] == "HOLD"
    assert "serving-ceiling-active" in held["reasonCodes"]
    assert held["transactions"] == []
    assert elevated["decision"] == "HOLD"
    assert elevated["reasonCodes"] == ["read-identity-audience-invalid"]
    assert elevated["readiness"] is None  # nothing was sent
    assert unconfigured["decision"] == "BLOCKED_REAL_ENV"
    assert unconfigured["reasonCodes"] == ["canary-identity-unconfigured"]
    assert wrong_identity.status_code == 403
