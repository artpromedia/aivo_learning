"""CC-05 — cross-replica state against a REAL PostgreSQL (DATABASE_URL required).

Two `IdentityState` / `KillSwitchState` instances sharing one registry ARE two
gateway replicas behind the Service (production runs 3..20). These tests
prove what the no-DB suites cannot: a single-use assertion consumed on
replica A is refused on replica B; a kill switch engaged on A stops
inference on B within one cache period; and every failure of the shared
store fails CLOSED and is disclosed — never downgraded to per-replica memory.

The tables are created here from `shared_state.SHARED_STATE_STATEMENTS` — the
same statements the orchestrator files as drizzle migration
`0258_model_serving_shared_state` (parity: tests/test_shared_state_ddl.py) —
on the throwaway database DATABASE_URL points at. Rows are cleared before
every test. No credentials appear in this file: the "unavailable" registry is
DATABASE_URL rewritten to a closed port, the "unprovisioned" one is the same
database with an empty schema on the search_path.
"""

from __future__ import annotations

import os
import time
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url

from model_serving_svc import db as db_module, kill_switch, shared_state, workload_identity as wi
from tests.test_workload_identity import GRANTS, RSA_OLD, SUBJECTS, Realm, rejected, write_json
from tests.workload_identity_testkit import (
    K8S_ISSUER,
    jwks,
    k8s_claims,
    mint,
    rsa_key,
    trust_document,
)

pytestmark = pytest.mark.skipif(
    not os.environ.get("DATABASE_URL"), reason="DATABASE_URL required (registry-backed tests)"
)

INVOKE = "/api/model-serving/v1/aivo-embed/invoke"
KILL = "/api/model-serving/internal/kill-switch"
HEALTH = "/api/model-serving/health"
MODEL = "aivo-embed"


@pytest.fixture(scope="module")
def engine():
    url = db_module._database_url()
    assert url
    eng = create_engine(url, pool_pre_ping=True)
    shared_state.apply_statements(eng, shared_state.SHARED_STATE_STATEMENTS)  # idempotent
    yield eng
    eng.dispose()


@pytest.fixture(scope="module")
def unprovisioned_engine(engine):
    """The same database with an EMPTY schema first on the search_path —
    exactly what a gateway sees before migration 0258 is applied."""
    with engine.begin() as conn:
        conn.execute(text("CREATE SCHEMA IF NOT EXISTS cc05_unprovisioned"))
    eng = create_engine(
        db_module._database_url(),
        connect_args={"options": "-c search_path=cc05_unprovisioned"},
    )
    yield eng
    eng.dispose()


@pytest.fixture(scope="module")
def unavailable_engine():
    """A registry nobody answers: DATABASE_URL with its port rewritten to a
    closed one (connection refused at once; no literal credentials here)."""
    eng = create_engine(
        make_url(db_module._database_url()).set(port=1), connect_args={"connect_timeout": 2}
    )
    yield eng
    eng.dispose()


def _clear(engine) -> None:
    with engine.begin() as conn:
        conn.execute(text("DELETE FROM model_serving_consumed_jti"))
        conn.execute(text("DELETE FROM model_serving_kill_switch"))


@pytest.fixture(autouse=True)
def _clean_tables(engine):
    # Before AND after: a kill switch left engaged in the registry would stop
    # inference for every later process sharing this database (which is the
    # point of the registry lever, and exactly why the fixture cleans up).
    _clear(engine)
    kill_switch.reset_for_tests()
    yield
    _clear(engine)
    kill_switch.reset_for_tests()


def registry_state(engine) -> wi.IdentityState:
    return wi.IdentityState(replay_store=wi.SharedReplayStore(engine_provider=lambda: engine))


# ── Single-use assertions: consumed once, everywhere ─────────────────────


def test_consumed_jti_is_refused_on_every_replica(tmp_path: Path, engine) -> None:
    realm = Realm(tmp_path)
    replica_a, replica_b = registry_state(engine), registry_state(engine)
    token = realm.token("release", "model-serving:promote")

    realm.state = replica_a
    principal = realm.authorize(token, "promote")
    assert principal.scope == "promote" and principal.replay_store == "registry"

    realm.state = replica_b  # never saw the token: the refusal comes from the registry
    exc = rejected(realm.authorize, token, "promote")
    assert (exc.status, exc.reason) == (401, "replay-detected")
    assert len(replica_b.replay.local) == 0
    assert realm.authorize(realm.token("release", "model-serving:promote"), "promote").scope

    # The row carries the audit dimensions and the exp + skew deadline.
    with engine.connect() as conn:
        row = conn.execute(
            text(
                "SELECT scope, subject, expires_at FROM model_serving_consumed_jti "
                "WHERE issuer = :iss ORDER BY consumed_at LIMIT 1"
            ),
            {"iss": K8S_ISSUER},
        ).one()
    assert (row.scope, row.subject) == ("promote", SUBJECTS["release"])
    assert abs(row.expires_at.timestamp() - (realm.now + 600 + wi.DEFAULT_CLOCK_SKEW_SECONDS)) < 2


def test_registry_store_keeps_a_jti_until_the_skew_deadline_then_prunes(engine) -> None:
    store_a = wi.SharedReplayStore(engine_provider=lambda: engine, prune_interval_seconds=0)
    store_b = wi.SharedReplayStore(engine_provider=lambda: engine, prune_interval_seconds=0)
    assert store_a.kind == "registry"
    now = time.time()
    deadline = now + 90
    assert (
        store_a.check_and_record(K8S_ISSUER, "jti-1", deadline, now, scope="promote", subject="s")
        is None
    )
    # Up to the last acceptable instant, every other replica refuses it.
    assert (
        store_b.check_and_record(
            K8S_ISSUER, "jti-1", deadline, deadline - 1, scope="promote", subject="s"
        )
        == "replay-detected"
    )
    # Past the deadline (the token is expired by then) the row is pruned by
    # the next registry round-trip.
    assert (
        store_b.check_and_record(
            K8S_ISSUER, "jti-2", deadline + 100, deadline + 1, scope="rollback", subject="s"
        )
        is None
    )
    with engine.connect() as conn:
        remaining = (
            conn.execute(text("SELECT jti FROM model_serving_consumed_jti ORDER BY jti"))
            .scalars()
            .all()
        )
    assert remaining == ["jti-2"]


def test_unprovisioned_store_refuses_single_use_operations_and_is_reported(
    tmp_path: Path, unprovisioned_engine
) -> None:
    realm = Realm(tmp_path)
    realm.state = registry_state(unprovisioned_engine)
    exc = rejected(realm.authorize, realm.token("release", "model-serving:promote"), "promote")
    assert (exc.status, exc.reason) == (503, "replay-store-unprovisioned")
    # Reusable scopes never touch the store.
    assert realm.authorize(realm.token("ai-svc", "model-serving:invoke"), "invoke").scope
    probe = shared_state.probe(unprovisioned_engine)
    assert probe["status"] == "unprovisioned"
    assert probe["tables"] == {
        "model_serving_consumed_jti": "missing",
        "model_serving_kill_switch": "missing",
    }
    report = wi.trust_check(realm.env, realm.state)  # production posture
    assert report["ok"] is False
    assert report["sharedState"]["status"] == "unprovisioned"
    assert any(shared_state.MIGRATION_TAG in p for p in report["problems"])


def test_unavailable_store_refuses_single_use_operations(
    tmp_path: Path, unavailable_engine
) -> None:
    realm = Realm(tmp_path)
    realm.state = registry_state(unavailable_engine)
    exc = rejected(realm.authorize, realm.token("ops", "model-serving:kill-switch"), "kill-switch")
    assert (exc.status, exc.reason) == (503, "replay-store-unavailable")
    assert shared_state.probe(unavailable_engine)["status"] == "unavailable"


# ── Runtime kill switch: one POST, every replica ─────────────────────────


def test_kill_switch_engaged_on_one_replica_stops_inference_on_every_replica(engine) -> None:
    t0 = time.time()
    replica_a = kill_switch.KillSwitchState(engine_provider=lambda: engine)
    replica_b = kill_switch.KillSwitchState(engine_provider=lambda: engine)
    assert replica_b.blocking_reason(MODEL, now=t0) is None  # B caches "not engaged" at t0

    record = replica_a.engage(MODEL, actor="ops", reason="INC-1", now=t0 + 0.5)
    assert record["propagation"] == "all-replicas" and record["replicaLocal"] is False
    assert record["convergenceSeconds"] == kill_switch.CACHE_TTL_SECONDS
    assert replica_a.blocking_reason(MODEL, now=t0 + 0.5) == "kill-switch"
    assert replica_b.blocking_reason(MODEL, now=t0 + 1.0) is None  # inside B's cache period
    assert replica_b.blocking_reason(MODEL, now=t0 + 2.5) == "kill-switch"  # converged
    snapshot = replica_b.snapshot(now=t0 + 2.5)
    assert snapshot["store"] == "registry" and snapshot["storeStatus"] == "ok"
    assert snapshot["replicaLocal"] is False and snapshot["engagedModels"] == [MODEL]
    assert snapshot["runtime"][0]["actor"] == "ops" and snapshot["runtime"][0]["reason"] == "INC-1"

    assert replica_a.blocking_reason(MODEL, now=t0 + 2.4) == "kill-switch"  # A still cached
    released = replica_b.release(MODEL, actor="ops", reason="resolved", now=t0 + 3)
    assert released["wasEngaged"] is True and released["propagation"] == "all-replicas"
    assert replica_a.blocking_reason(MODEL, now=t0 + 3) is None  # A refreshed: converged
    with engine.connect() as conn:
        row = conn.execute(
            text(
                "SELECT engaged, actor, reason FROM model_serving_kill_switch WHERE model_id = :m"
            ),
            {"m": MODEL},
        ).one()
    assert (row.engaged, row.actor, row.reason) == (False, "ops", "resolved")  # audit trail kept


def test_kill_switch_store_failure_is_disclosed_never_claimed(unavailable_engine) -> None:
    t0 = time.time()
    replica_a = kill_switch.KillSwitchState(engine_provider=lambda: unavailable_engine)
    with pytest.raises(kill_switch.KillSwitchStoreError) as excinfo:
        replica_a.engage(MODEL, actor="ops", reason="INC-2", now=t0)
    assert excinfo.value.status == "unavailable"
    record = excinfo.value.record
    assert record["replicaLocal"] is True and record["propagation"] == "this-replica-only"
    assert record["storeStatus"] == "unavailable"
    assert replica_a.blocking_reason(MODEL, now=t0) == "kill-switch"  # best effort, here only
    # Another replica with no last-known state: FAIL CLOSED, for every model.
    replica_b = kill_switch.KillSwitchState(engine_provider=lambda: unavailable_engine)
    assert replica_b.blocking_reason(MODEL, now=t0) == "kill-switch-state-unavailable"
    assert replica_b.blocking_reason("aivo-kt", now=t0) == "kill-switch-state-unavailable"
    assert replica_b.snapshot(now=t0)["storeStatus"] == "unavailable"
    # A release that cannot be persisted releases nothing.
    with pytest.raises(kill_switch.KillSwitchStoreError) as excinfo:
        replica_a.release(MODEL, actor="ops", reason="x", now=t0)
    assert excinfo.value.record["released"] is False
    assert replica_a.blocking_reason(MODEL, now=t0) == "kill-switch"


def test_last_known_kill_switch_state_is_served_only_within_the_staleness_bound(
    engine, unavailable_engine
) -> None:
    current = {"engine": engine}
    replica = kill_switch.KillSwitchState(
        engine_provider=lambda: current["engine"], max_stale_seconds=60
    )
    t0 = time.time()
    assert replica.blocking_reason(MODEL, now=t0) is None  # loaded from the registry
    current["engine"] = unavailable_engine
    assert replica.blocking_reason(MODEL, now=t0 + 10) is None  # last-known (10 s old)
    assert replica.snapshot(now=t0 + 10)["storeStatus"] == "unavailable"
    assert replica.blocking_reason(MODEL, now=t0 + 61) == "kill-switch-state-unavailable"
    current["engine"] = engine
    assert replica.blocking_reason(MODEL, now=t0 + 64) is None  # recovered


def test_unprovisioned_kill_switch_store_keeps_the_env_lever_and_is_reported(
    unprovisioned_engine, monkeypatch: pytest.MonkeyPatch
) -> None:
    t0 = time.time()
    replica = kill_switch.KillSwitchState(engine_provider=lambda: unprovisioned_engine)
    assert replica.blocking_reason(MODEL, now=t0) is None
    assert replica.snapshot(now=t0)["storeStatus"] == "unprovisioned"
    monkeypatch.setenv("AIVO_MODEL_KILL_SWITCH", MODEL)
    assert replica.blocking_reason(MODEL, now=t0) == "kill-switch"  # the durable lever
    monkeypatch.delenv("AIVO_MODEL_KILL_SWITCH")
    with pytest.raises(kill_switch.KillSwitchStoreError) as excinfo:
        replica.engage("aivo-kt", actor="ops", reason="x", now=t0)
    assert excinfo.value.status == "unprovisioned"
    assert excinfo.value.record["replicaLocal"] is True
    assert replica.blocking_reason("aivo-kt", now=t0) == "kill-switch"


# ── Through the real routes ──────────────────────────────────────────────


@pytest.fixture
def static_client(monkeypatch: pytest.MonkeyPatch, engine):
    monkeypatch.setenv("AIVO_ENV", "development")
    monkeypatch.setenv(wi.AUTH_MODE_ENV, "static")
    monkeypatch.setenv("INTERNAL_SERVICE_TOKEN", "test-token")
    monkeypatch.delenv("AIVO_MODEL_KILL_SWITCH", raising=False)
    wi.reset_state_for_tests()
    from model_serving_svc.main import app

    with TestClient(app) as client:
        yield client
    wi.reset_state_for_tests()


def test_http_kill_switch_over_the_registry_reaches_a_second_replica(static_client, engine):
    headers = {"x-service-token": "test-token"}
    health = static_client.get(HEALTH).json()
    assert health["registryConfigured"] is True
    assert health["sharedState"] == {
        "replayStore": "registry",
        "killSwitchStore": "registry",
        "killSwitchStoreStatus": "ok",
        "replicaLocal": False,
    }
    engaged = static_client.post(
        KILL, json={"modelId": MODEL, "engaged": True, "reason": "INC-3"}, headers=headers
    )
    assert engaged.status_code == 200, engaged.text
    assert engaged.json()["killSwitch"]["propagation"] == "all-replicas"
    assert engaged.json()["state"]["storeStatus"] == "ok"
    assert engaged.json()["state"]["replicaLocal"] is False
    # A second replica — its own process state, the same registry — is stopped too.
    replica_b = kill_switch.KillSwitchState(engine_provider=lambda: engine)
    assert replica_b.blocking_reason(MODEL) == "kill-switch"
    blocked = static_client.post(INVOKE, json={}, headers=headers)
    assert blocked.status_code == 503
    assert blocked.json()["unavailable"]["reasonCodes"] == ["kill-switch"]
    # Released from replica B; this replica converges once its cache period ends
    # (expired here instead of slept through).
    replica_b.release(MODEL, actor="replica-b", reason="resolved")
    kill_switch.reset_for_tests()
    after = static_client.post(INVOKE, json={}, headers=headers)
    assert "kill-switch" not in after.json()["unavailable"]["reasonCodes"]
    state = static_client.get(KILL).json()
    assert state["engagedModels"] == [] and state["storeStatus"] == "ok"


class IdentityRealm:
    def __init__(self, root: Path, monkeypatch: pytest.MonkeyPatch):
        self.jwks_path = root / "jwks.json"
        self.trust_path = root / "trust.json"
        write_json(self.jwks_path, jwks(rsa_key(RSA_OLD)))
        write_json(self.trust_path, trust_document(K8S_ISSUER, str(self.jwks_path), GRANTS))
        self.env = {
            "AIVO_ENV": "development",
            wi.AUTH_MODE_ENV: "identity",
            wi.TRUST_FILE_ENV: str(self.trust_path),
        }
        for key, value in self.env.items():
            monkeypatch.setenv(key, value)
        monkeypatch.delenv("INTERNAL_SERVICE_TOKEN", raising=False)
        monkeypatch.delenv("AIVO_MODEL_KILL_SWITCH", raising=False)
        monkeypatch.setattr(wi, "TRUST_RELOAD_CHECK_SECONDS", 0.0)

    def token(self, who: str, audience: str) -> str:
        _, _, namespace, name = SUBJECTS[who].split(":", 3)
        return mint(rsa_key(RSA_OLD), k8s_claims(namespace, name, audience))


@pytest.fixture
def identity_client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch, engine):
    realm = IdentityRealm(tmp_path, monkeypatch)
    wi.reset_state_for_tests()
    from model_serving_svc.main import app

    with TestClient(app) as client:
        yield client, realm
    wi.reset_state_for_tests()


def test_http_single_use_token_consumed_by_the_app_is_refused_on_another_replica(
    identity_client, engine
):
    client, realm = identity_client
    token = realm.token("ops", "model-serving:kill-switch")
    body = {"modelId": MODEL, "engaged": True, "reason": "INC-4"}
    first = client.post(KILL, json=body, headers={"authorization": f"Bearer {token}"})
    assert first.status_code == 200, first.text
    assert first.json()["killSwitch"]["propagation"] == "all-replicas"
    # Replica B: its own verifier state, the same registry — the token is spent.
    replica_b = registry_state(engine)
    exc = rejected(
        wi.authorize,
        {"authorization": f"Bearer {token}"},
        ("kill-switch",),
        env=realm.env,
        state=replica_b,
        route="replica-b",
    )
    assert (exc.status, exc.reason) == (401, "replay-detected")
    replay = client.post(KILL, json=body, headers={"authorization": f"Bearer {token}"})
    assert replay.status_code == 401 and replay.json()["detail"]["reason"] == "replay-detected"
    # The operator preflight in PRODUCTION posture passes with this registry.
    report = wi.trust_check(
        {**realm.env, "AIVO_ENV": "production", "DATABASE_URL": os.environ["DATABASE_URL"]},
        registry_state(engine),
    )
    assert report["ok"] is True, report["problems"]
    assert report["sharedState"]["status"] == "ok"
    assert report["sharedState"]["tables"] == {
        "model_serving_consumed_jti": "ok",
        "model_serving_kill_switch": "ok",
    }
