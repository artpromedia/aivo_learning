"""CC-32 — the ``aivo-kt`` shadow-estimate seam of the deterministic mastery
owner.

SQLite-backed like test_observe.py. Pins: the intake is dormant unless
``AIVO_KT_SHADOW`` is explicitly ``on``; a record is validated against
the closed contract before anything is read; the owner REBUILDS the
minimized window from its own observation log (only observations
strictly before the prediction time, no access-barrier rows) and refuses
a record whose window hash differs (a shadow that saw a future event or
another learner's history gets no row); a stale skill-graph version, a
cross-tenant learner, a tenant-less learner and an unknown learner are
refused with closed codes; an accepted record is a provenance row with
the owner's disposition ``ignored`` and the canonical mastery row is
byte-for-byte unchanged; a replay is ``duplicate``; rollback withdraws
an artifact's rows; deletion lineage erases a learner's rows; the
routes accept service identity only; and — structurally — the seam has
no write path to any canonical table (AST walk + grep gate + the
migration's guard trigger).
"""

from __future__ import annotations

import ast
import io
import re
import tokenize
from datetime import datetime, timedelta
from itertools import pairwise
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.dialects import postgresql, sqlite
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool
from sqlalchemy.schema import CreateTable

from mastery_svc.auth import AuthClaims, require_auth
from mastery_svc.models import shadow_estimates, tables  # noqa: F401 — register models on Base
from mastery_svc.models.database import Base, get_db
from mastery_svc.models.shadow_estimates import ShadowModelEstimate
from mastery_svc.models.tables import LearnerSkillMastery, MasteryObservation
from mastery_svc.services import kt_shadow, kt_shadow_ledger
from mastery_svc.services.kt_shadow import (
    FEATURE_SCHEMA_VERSION,
    KILL_SWITCH_ENV,
    OWNER_DISPOSITION,
    REJECTION_CODES,
    SHADOW_SCHEMA,
    SKILL_GRAPH_VERSION_ENV,
    T_REL_DAY_ANCHOR,
    OwnerWindow,
    ShadowEstimateRejected,
    adjudicate_estimate,
    build_owner_window,
    contract_pins,
    erase_learner_estimates,
    expected_skill_graph_version,
    list_estimates,
    owner_window_for_runner,
    redaction_issues,
    validate_estimate_record,
    withdraw_estimates,
)

SRC = Path(__file__).resolve().parents[1] / "src" / "mastery_svc"
REPO = Path(__file__).resolve().parents[3]
MIGRATION = REPO / "packages" / "db" / "drizzle" / "0257_shadow_model_estimates.sql"

LEARNER = "22222222-2222-4222-8222-222222222222"
OTHER_LEARNER = "44444444-4444-4444-8444-444444444444"
ORPHAN = "55555555-5555-4555-8555-555555555555"
TENANT = "33333333-3333-4333-8333-333333333333"
OTHER_TENANT = "66666666-6666-4666-8666-666666666666"
SKILL = "math.3.nf.1"
SGV = "sha256:" + "ab" * 32
ARTIFACT = "sha256:" + "11" * 32
T0 = datetime(2026, 3, 1, 10, 0, 0)
NOW = datetime(2026, 3, 2, 12, 0, 0)


@pytest.fixture()
def db():
    # One in-memory database shared across threads (the TestClient runs the
    # route in a worker thread); an in-memory SQLite is per connection otherwise.
    # The unit tests create the ledger on SQLite deliberately (the service
    # itself never does — see test_the_service_never_creates_the_ledger…).
    engine = create_engine(
        "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
    )
    Base.metadata.create_all(engine)
    session = sessionmaker(bind=engine)()
    kt_shadow_ledger.reset()
    try:
        yield session
    finally:
        session.close()
        kt_shadow_ledger.reset()


@pytest.fixture(autouse=True)
def _shadow_on(monkeypatch):
    monkeypatch.setenv(KILL_SWITCH_ENV, "on")
    monkeypatch.setenv(SKILL_GRAPH_VERSION_ENV, SGV)


def _seed(db, learner=LEARNER, tenant=TENANT, count=5):
    for i in range(count):
        db.add(
            MasteryObservation(
                learner_id=learner,
                tenant_id=tenant,
                skill_id=SKILL if i % 2 == 0 else "math.3.nf.2",
                subject="math",
                correct=i % 3 != 0,
                difficulty=["easy", "medium", "hard", None, "medium"][i],
                latency_ms=4_000 * (i + 1),
                supported=i == 1,
                hints_used=i % 3,
                event_id=f"{learner[:4]}-e{i}",
                model_version="bkt-v1",
                created_at=T0 + timedelta(hours=i),
            )
        )
    # An access barrier is never ability evidence and never enters a window.
    db.add(
        MasteryObservation(
            learner_id=learner,
            tenant_id=tenant,
            skill_id=SKILL,
            subject="math",
            correct=False,
            access_barrier=True,
            event_id=f"{learner[:4]}-barrier",
            created_at=T0 + timedelta(hours=2, minutes=30),
        )
    )
    db.add(
        LearnerSkillMastery(
            learner_id=learner,
            tenant_id=tenant,
            skill_id=SKILL,
            subject="math",
            p_mastery=0.42,
            theta=-0.32,
            p_init=0.2,
            n_obs=3,
            independent_obs=2,
            supported_obs=1,
            model_version="bkt-v1",
            calibration_version="bkt-v1-cal-2026-07",
            uncertainty=0.31,
        )
    )
    db.commit()


def _until():
    return T0 + timedelta(hours=4, minutes=30)  # after 5 observations (index 0..4)


def _record(db, *, until=None, learner=LEARNER, **over):
    until = until or _until()
    window = build_owner_window(
        db, learner_id=learner, skill_id=SKILL, subject="math", skill_graph_version=SGV, until=until
    )
    record = {
        "schema": SHADOW_SCHEMA,
        "version": "1.0.0",
        "outcome": "estimated",
        "model_id": "aivo-kt",
        "model_version": "0.1.0-fixture",
        "model_kind": "baseline_logistic",
        "artifact_digest": ARTIFACT,
        "bundle_digest": "sha256:" + "22" * 32,
        "feature_schema_version": FEATURE_SCHEMA_VERSION,
        "skill_graph_version": SGV,
        "training_release_id": "aivo_kt_event_sequences/fx-kt-event-sequences/1.0.0",
        "training_release_manifest_digest": "sha256:" + "33" * 32,
        "training_receipt_digest": "sha256:" + "44" * 32,
        "stage": "offline",
        "served_by": "deterministic",
        "owner_may_ignore": True,
        "estimate_kind": "independent_mastery",
        "window_ref": "wr-" + "ab" * 8,
        "input_window_hash": window.hash,
        "window_event_count": window.event_count,
        "query_skill_history_count": window.query_skill_history_count,
        "prediction_index": window.prediction_index,
        "estimate_p": 0.61,
        "uncertainty": 0.2,
        "reason_codes": ["estimated"],
        "produced_at": "2026-03-02T11:59:00Z",
    }
    record.update(over)
    return record, window


def _body(record, **over):
    body = {
        "estimate": record,
        "learnerId": LEARNER,
        "tenantId": TENANT,
        "skillId": SKILL,
        "subject": "math",
        "until": _until().isoformat() + "Z",
    }
    body.update(over)
    return body


def _canonical_snapshot(db):
    row = db.query(LearnerSkillMastery).filter(LearnerSkillMastery.learner_id == LEARNER).one()
    return (
        row.p_mastery,
        row.theta,
        row.n_obs,
        row.independent_obs,
        row.supported_obs,
        row.model_version,
        row.calibration_version,
        row.uncertainty,
        row.updated_at,
        db.query(MasteryObservation).count(),
        db.query(LearnerSkillMastery).count(),
    )


# ── The owner-built window ───────────────────────────────────────────


def test_the_owner_rebuilds_a_minimized_window_before_the_prediction_time_only(db):
    _seed(db)
    window = build_owner_window(
        db,
        learner_id=LEARNER,
        skill_id=SKILL,
        subject="math",
        skill_graph_version=SGV,
        until=_until(),
    )
    assert window.event_count == 5  # the access-barrier row is excluded
    assert window.prediction_index == 5
    assert window.query_skill_history_count == 3
    assert window.canonical["featureSchemaVersion"] == FEATURE_SCHEMA_VERSION
    assert window.canonical["query"] == {"skillId": SKILL, "supported": False}
    for i, event in enumerate(window.canonical["history"]):
        assert set(event) == {
            "skillId",
            "correct",
            "supported",
            "hintsCapped",
            "latencyBucket",
            "difficultyEnum",
            "tRelDay",
            "seqIndex",
        }
        assert event["seqIndex"] == i and event["tRelDay"] == 0
    assert window.canonical["history"][1]["supported"] is True
    assert window.canonical["history"][3]["difficultyEnum"] == 3  # None → unknown, never imputed
    assert "learner" not in str(window.canonical).lower()
    earlier = build_owner_window(
        db,
        learner_id=LEARNER,
        skill_id=SKILL,
        subject="math",
        skill_graph_version=SGV,
        until=T0 + timedelta(hours=1, minutes=30),
    )
    assert earlier.event_count == 2 and earlier.hash != window.hash
    assert (
        OwnerWindow.from_events(
            [], skill_id=SKILL, skill_graph_version=SGV, subject=None, until=NOW
        ).event_count
        == 0
    )


# ── Adjudication ─────────────────────────────────────────────────────


def test_an_accepted_estimate_is_a_provenance_row_the_owner_ignores_and_mastery_is_untouched(db):
    _seed(db)
    before = _canonical_snapshot(db)
    record, window = _record(db)
    verdict = adjudicate_estimate(db, _body(record), now=NOW)
    assert verdict["status"] == "recorded" and verdict["recorded"] is True
    assert verdict["servedBy"] == "deterministic"
    assert verdict["ownerDisposition"] == OWNER_DISPOSITION == "ignored"
    assert verdict["comparison"]["deterministicP"] == 0.42
    assert verdict["comparison"]["deterministicModelVersion"] == "bkt-v1"
    assert verdict["comparison"]["absDelta"] == pytest.approx(0.19)
    assert _canonical_snapshot(db) == before  # NOTHING canonical moved
    row = db.query(ShadowModelEstimate).one()
    assert row.learner_id == LEARNER and row.tenant_id == TENANT
    assert row.model_id == "aivo-kt" and row.model_version == "0.1.0-fixture"
    assert row.artifact_digest == ARTIFACT and row.skill_graph_version == SGV
    assert row.input_window_hash == window.hash and row.window_event_count == 5
    assert row.window_until == _until() and row.stage == "offline"
    assert row.served_by == "deterministic" and row.owner_disposition == "ignored"
    assert row.estimate == {"independentMastery": 0.61}
    assert "history" not in row.provenance and "events" not in row.comparison
    replay = adjudicate_estimate(db, _body(record), now=NOW)
    assert replay["status"] == "duplicate" and replay["recorded"] is False
    assert replay["estimateId"] == verdict["estimateId"]
    assert db.query(ShadowModelEstimate).count() == 1
    listed = list_estimates(db, learner_id=LEARNER, tenant_id=TENANT)
    assert len(listed) == 1 and listed[0]["ownerDisposition"] == "ignored"
    assert not {"history", "events", "window", "observations"} & set(listed[0])


def test_abstentions_and_shadow_errors_are_acknowledged_never_stored(db):
    _seed(db)
    record, _ = _record(
        db,
        outcome="abstained",
        reason_codes=["abstained_stale_skill_graph_version"],
        estimate_p=None,
        uncertainty=None,
        input_window_hash=None,
        window_event_count=None,
        query_skill_history_count=None,
        prediction_index=None,
    )
    verdict = adjudicate_estimate(db, _body(record), now=NOW)
    assert verdict["status"] == "acknowledged" and verdict["recorded"] is False
    assert db.query(ShadowModelEstimate).count() == 0
    record["outcome"] = "error"
    record["reason_codes"] = ["shadow_error"]
    assert adjudicate_estimate(db, _body(record), now=NOW)["status"] == "acknowledged"
    assert db.query(ShadowModelEstimate).count() == 0


def _rejected(db, body, code, **kw):
    with pytest.raises(ShadowEstimateRejected) as exc:
        adjudicate_estimate(db, body, now=NOW, **kw)
    assert exc.value.code == code, (exc.value.code, exc.value.detail)
    assert db.query(ShadowModelEstimate).count() == 0


def test_the_kill_switch_refuses_everything_when_not_explicitly_on(db, monkeypatch):
    _seed(db)
    record, _ = _record(db)
    for value in ("", "off", "maybe", "ON "):
        monkeypatch.setenv(KILL_SWITCH_ENV, value)
        if value.strip().lower() == "on":
            continue
        _rejected(db, _body(record), "SHADOW_DISABLED")
    monkeypatch.delenv(KILL_SWITCH_ENV)
    _rejected(db, _body(record), "SHADOW_DISABLED")
    assert contract_pins()["killSwitch"] == "off"


def test_a_stale_skill_graph_version_is_refused(db, monkeypatch):
    _seed(db)
    record, _ = _record(db, skill_graph_version="sha256:" + "cd" * 32)
    _rejected(db, _body(record), "STALE_SKILL_GRAPH_VERSION")
    record, _ = _record(db)
    monkeypatch.setenv(SKILL_GRAPH_VERSION_ENV, "sha256:" + "ef" * 32)  # the owner moved on
    _rejected(db, _body(record), "STALE_SKILL_GRAPH_VERSION")
    monkeypatch.delenv(SKILL_GRAPH_VERSION_ENV)
    expected = expected_skill_graph_version()
    assert expected is None or expected.startswith("catalogue:")
    _rejected(db, _body(record), "STALE_SKILL_GRAPH_VERSION")


def test_cross_tenant_tenantless_and_unknown_learners_are_refused(db):
    _seed(db)
    _seed(db, learner=ORPHAN, tenant=None, count=3)
    record, _ = _record(db)
    _rejected(db, _body(record, tenantId=OTHER_TENANT), "CROSS_TENANT_ID")
    _rejected(db, _body(record, tenantId=None), "CROSS_TENANT_ID")
    _rejected(db, {k: v for k, v in _body(record).items() if k != "tenantId"}, "CROSS_TENANT_ID")
    orphan_record, _ = _record(db, learner=ORPHAN)
    _rejected(db, _body(orphan_record, learnerId=ORPHAN, tenantId=TENANT), "CROSS_TENANT_ID")
    _rejected(db, _body(record, learnerId=OTHER_LEARNER), "UNKNOWN_LEARNER")
    _rejected(db, _body(record, learnerId=""), "LEARNER_ID_MISSING")
    _rejected(db, _body(record, skillId=""), "SKILL_ID_MISSING")


def test_a_window_hash_that_is_not_the_owners_history_is_refused(db):
    _seed(db)
    _seed(db, learner=OTHER_LEARNER, tenant=TENANT, count=4)
    # 1. The shadow saw a FUTURE observation: hash over history until later.
    db.add(
        MasteryObservation(
            learner_id=LEARNER,
            tenant_id=TENANT,
            skill_id=SKILL,
            subject="math",
            correct=True,
            event_id="future-1",
            created_at=_until() + timedelta(minutes=5),
        )
    )
    db.commit()
    leaked, _ = _record(db, until=_until() + timedelta(hours=1))
    _rejected(db, _body(leaked), "INPUT_WINDOW_HASH_MISMATCH")
    # 2. Another learner's history under this learner's id.
    foreign, _ = _record(db, learner=OTHER_LEARNER)
    _rejected(db, _body(foreign), "INPUT_WINDOW_HASH_MISMATCH")
    # 3. A hand-edited hash.
    record, _ = _record(db, input_window_hash="sha256:" + "99" * 32)
    _rejected(db, _body(record), "INPUT_WINDOW_HASH_MISMATCH")
    # 4. The access-barrier row is not part of the owner's window either.
    record, window = _record(db)
    assert window.event_count == 5
    assert adjudicate_estimate(db, _body(record), now=NOW)["status"] == "recorded"


def test_prediction_time_and_record_shape_are_validated_before_anything_is_read(db):
    _seed(db)
    record, _ = _record(db)
    _rejected(
        db,
        _body(record, until=(NOW + timedelta(seconds=1)).isoformat() + "Z"),
        "PREDICTION_TIME_INVALID",
    )
    _rejected(db, _body(record, until="yesterday"), "PREDICTION_TIME_INVALID")
    _rejected(
        db, {k: v for k, v in _body(record).items() if k != "until"}, "PREDICTION_TIME_INVALID"
    )
    _rejected(db, "not-an-object", "RECORD_INVALID")
    _rejected(db, {"learnerId": LEARNER}, "RECORD_INVALID")
    for mutation in (
        {"stage": "canary"},
        {"served_by": "aivo-kt"},
        {"owner_may_ignore": False},
        {"model_id": "aivo-policy"},
        {"feature_schema_version": "kt-features/0"},
        {"estimate_p": 1.7},
        {"history": []},
        {"learnerId": LEARNER},
        {"reason_codes": ["served"]},
        {"model_version": "please contact someone@example.com"},
        {"artifact_digest": "not-a-digest"},
        {"schema": "aivo.kt-shadow-estimate/0"},
    ):
        _rejected(db, _body({**record, **mutation}), "RECORD_INVALID")
    assert validate_estimate_record(record) == []
    assert any(
        i.startswith("forbidden-key")
        for i in redaction_issues({"provenance": {"tenantSurrogate": "x"}})
    )
    assert any(
        i.startswith("free-text") for i in redaction_issues({"n": "a b c d e f g h i j k l m"})
    )
    assert {
        "SHADOW_DISABLED",
        "STALE_SKILL_GRAPH_VERSION",
        "CROSS_TENANT_ID",
        "INPUT_WINDOW_HASH_MISMATCH",
    }.issubset(REJECTION_CODES)


# ── Lineage: rollback and deletion ───────────────────────────────────


def test_rollback_withdraws_an_artifacts_rows_and_erasure_deletes_a_learners_rows(db):
    _seed(db)
    _seed(db, learner=OTHER_LEARNER, tenant=TENANT, count=4)
    record, _ = _record(db)
    assert adjudicate_estimate(db, _body(record), now=NOW)["status"] == "recorded"
    other, _ = _record(db, learner=OTHER_LEARNER, artifact_digest="sha256:" + "77" * 32)
    assert (
        adjudicate_estimate(db, _body(other, learnerId=OTHER_LEARNER), now=NOW)["status"]
        == "recorded"
    )
    assert (
        withdraw_estimates(db, artifact_digest=ARTIFACT, reason="rollback:0.1.0->0.0.9", now=NOW)
        == 1
    )
    assert withdraw_estimates(db, artifact_digest=ARTIFACT, reason="again", now=NOW) == 0
    rows = list_estimates(db, learner_id=LEARNER, tenant_id=TENANT)
    assert (
        rows[0]["withdrawnAt"] is not None and rows[0]["withdrawnReason"] == "rollback:0.1.0->0.0.9"
    )
    assert list_estimates(db, learner_id=OTHER_LEARNER, tenant_id=TENANT)[0]["withdrawnAt"] is None
    with pytest.raises(ShadowEstimateRejected):
        withdraw_estimates(db, artifact_digest="bogus", reason="x")
    with pytest.raises(ShadowEstimateRejected):
        withdraw_estimates(db, artifact_digest=ARTIFACT, reason="")
    # Listing and erasure are tenant-scoped like the intake (fail closed).
    for bad_tenant in (OTHER_TENANT, None, ""):
        with pytest.raises(ShadowEstimateRejected) as exc:
            list_estimates(db, learner_id=LEARNER, tenant_id=bad_tenant)
        assert exc.value.code == "CROSS_TENANT_ID"
        with pytest.raises(ShadowEstimateRejected) as exc:
            erase_learner_estimates(db, learner_id=LEARNER, tenant_id=bad_tenant)
        assert exc.value.code == "CROSS_TENANT_ID"
    assert db.query(ShadowModelEstimate).count() == 2  # nothing erased across tenants
    assert erase_learner_estimates(db, learner_id=LEARNER, tenant_id=TENANT) == 1
    assert list_estimates(db, learner_id=LEARNER, tenant_id=TENANT) == []
    assert db.query(ShadowModelEstimate).count() == 1
    with pytest.raises(ShadowEstimateRejected):
        erase_learner_estimates(db, learner_id="", tenant_id=TENANT)
    # Erasure of shadow rows never touches the owner's canonical rows.
    assert (
        db.query(LearnerSkillMastery).filter(LearnerSkillMastery.learner_id == LEARNER).count() == 1
    )
    assert (
        db.query(MasteryObservation).filter(MasteryObservation.learner_id == LEARNER).count() == 6
    )


# ── Routes: service identity only ────────────────────────────────────


@pytest.fixture()
def client(db):
    from mastery_svc.main import app

    app.dependency_overrides[get_db] = lambda: db
    app.dependency_overrides[require_auth] = lambda: AuthClaims("service", "", "service")
    # What the lifespan does on a real boot: prove the ledger before the seam opens.
    status = kt_shadow_ledger.probe_and_install(db.get_bind())
    assert status.available and status.dialect == "sqlite" and status.structural is False
    try:
        yield TestClient(app)
    finally:
        app.dependency_overrides.clear()


def test_routes_accept_service_identity_only_and_return_closed_verdicts(client, db):
    _seed(db)
    record, _ = _record(db)
    status = client.get("/api/mastery/shadow/kt/status")
    assert status.status_code == 200
    pins = status.json()
    assert pins["killSwitch"] == "on" and pins["expectedSkillGraphVersion"] == SGV
    assert pins["ownerDisposition"] == "ignored" and pins["stages"] == ["offline", "shadow"]
    posted = client.post("/api/mastery/shadow/kt/estimates", json=_body(record))
    assert posted.status_code == 200 and posted.json()["status"] == "recorded"
    stale = client.post(
        "/api/mastery/shadow/kt/estimates",
        json=_body({**record, "skill_graph_version": "sha256:" + "cd" * 32}),
    )
    assert stale.status_code == 422
    assert stale.json()["error"]["details"]["reasonCode"] == "STALE_SKILL_GRAPH_VERSION"
    listed = client.get(f"/api/mastery/shadow/kt/estimates/{LEARNER}", params={"tenantId": TENANT})
    assert listed.status_code == 200 and listed.json()["count"] == 1
    assert listed.json()["servedBy"] == "deterministic"
    withdrawn = client.post(
        "/api/mastery/shadow/kt/withdraw", json={"artifactDigest": ARTIFACT, "reason": "rollback"}
    )
    assert withdrawn.status_code == 200 and withdrawn.json()["withdrawn"] == 1
    erased = client.delete(
        f"/api/mastery/shadow/kt/estimates/{LEARNER}", params={"tenantId": TENANT}
    )
    assert erased.status_code == 200 and erased.json()["erased"] == 1
    from mastery_svc.main import app

    app.dependency_overrides[require_auth] = lambda: AuthClaims(
        "u-1", "teacher@example.com", "teacher"
    )
    for method, path, body in (
        ("get", "/api/mastery/shadow/kt/status", None),
        ("post", "/api/mastery/shadow/kt/estimates", _body(record)),
        ("get", f"/api/mastery/shadow/kt/estimates/{LEARNER}?tenantId={TENANT}", None),
        ("post", "/api/mastery/shadow/kt/withdraw", {"artifactDigest": ARTIFACT, "reason": "x"}),
        ("delete", f"/api/mastery/shadow/kt/estimates/{LEARNER}?tenantId={TENANT}", None),
    ):
        response = (
            getattr(client, method)(path, json=body)
            if body is not None
            else getattr(client, method)(path)
        )
        assert response.status_code == 403, (method, path)
        assert response.json()["error"]["details"]["reasonCode"] == "UNAUTHORIZED_SOURCE"


def test_listing_and_erasure_routes_deny_cross_tenant_access_by_learner_id(client, db):
    """A service identity cannot enumerate or erase another tenant's rows
    by learner id: ``tenantId`` is required on the per-learner routes, a
    mismatch is ``CROSS_TENANT_ID`` and no row is listed or erased."""
    _seed(db)
    record, _ = _record(db)
    assert client.post("/api/mastery/shadow/kt/estimates", json=_body(record)).json()["status"] == (
        "recorded"
    )
    path = f"/api/mastery/shadow/kt/estimates/{LEARNER}"
    for params in ({"tenantId": OTHER_TENANT}, {}, {"tenantId": ""}):
        listed = client.get(path, params=params)
        assert listed.status_code == 422, params
        assert listed.json()["error"]["details"]["reasonCode"] == "CROSS_TENANT_ID"
        assert "estimates" not in listed.json()
        erased = client.delete(path, params=params)
        assert erased.status_code == 422, params
        assert erased.json()["error"]["details"]["reasonCode"] == "CROSS_TENANT_ID"
        assert db.query(ShadowModelEstimate).count() == 1  # nothing erased
    own = client.get(path, params={"tenantId": TENANT})
    assert own.status_code == 200 and own.json()["count"] == 1
    # A learner the owner no longer knows (canonical rows erased first) is
    # still erasable, but only within the tenant recorded on the ledger rows.
    db.query(MasteryObservation).filter(MasteryObservation.learner_id == LEARNER).delete()
    db.query(LearnerSkillMastery).filter(LearnerSkillMastery.learner_id == LEARNER).delete()
    db.commit()
    assert client.get(path, params={"tenantId": OTHER_TENANT}).json()["count"] == 0
    assert client.delete(path, params={"tenantId": OTHER_TENANT}).json()["erased"] == 0
    assert db.query(ShadowModelEstimate).count() == 1
    assert client.delete(path, params={"tenantId": TENANT}).json()["erased"] == 1
    assert db.query(ShadowModelEstimate).count() == 0


def test_the_window_endpoint_returns_the_owner_built_window_under_the_same_refusals(client, db):
    _seed(db)
    _seed(db, learner=ORPHAN, tenant=None, count=3)
    expected = build_owner_window(
        db,
        learner_id=LEARNER,
        skill_id=SKILL,
        subject="math",
        skill_graph_version=SGV,
        until=_until(),
    )
    path = f"/api/mastery/shadow/kt/window/{LEARNER}/{SKILL}"
    params = {"until": _until().isoformat() + "Z", "tenantId": TENANT, "subject": "math"}
    got = client.get(path, params=params)
    assert got.status_code == 200, got.text
    doc = got.json()
    assert doc["window"] == expected.canonical and doc["inputWindowHash"] == expected.hash
    assert doc["windowEventCount"] == 5 and doc["querySkillHistoryCount"] == 3
    assert doc["predictionIndex"] == 5 and doc["skillGraphVersion"] == SGV
    assert doc["tRelDayAnchor"] == T_REL_DAY_ANCHOR and doc["servedBy"] == "deterministic"
    # No identifier and no absolute time leave the owner inside the window.
    text = str(doc["window"]).lower()
    assert LEARNER not in text and TENANT not in text and "2026" not in text
    # The loop closes: an estimate built on exactly this window is recorded.
    record, _ = _record(db)
    assert record["input_window_hash"] == doc["inputWindowHash"]
    assert client.post("/api/mastery/shadow/kt/estimates", json=_body(record)).json()["status"] == (
        "recorded"
    )
    # Same closed refusals as the intake.
    for over, code in (
        ({"tenantId": OTHER_TENANT}, "CROSS_TENANT_ID"),
        ({"tenantId": None}, "CROSS_TENANT_ID"),
        ({"until": (NOW + timedelta(days=400)).isoformat() + "Z"}, "PREDICTION_TIME_INVALID"),
        ({"until": "yesterday"}, "PREDICTION_TIME_INVALID"),
        ({"until": None}, "PREDICTION_TIME_INVALID"),
    ):
        q = {k: v for k, v in {**params, **over}.items() if v is not None}
        r = client.get(path, params=q)
        assert r.status_code == 422 and r.json()["error"]["details"]["reasonCode"] == code, over
    r = client.get(f"/api/mastery/shadow/kt/window/{OTHER_LEARNER}/{SKILL}", params=params)
    assert r.json()["error"]["details"]["reasonCode"] == "UNKNOWN_LEARNER"
    r = client.get(
        f"/api/mastery/shadow/kt/window/{ORPHAN}/{SKILL}", params={**params, "tenantId": TENANT}
    )
    assert r.json()["error"]["details"]["reasonCode"] == "CROSS_TENANT_ID"
    with pytest.raises(ShadowEstimateRejected) as exc:
        owner_window_for_runner(
            db, learner_id="", tenant_id=TENANT, skill_id=SKILL, subject=None, until_raw="x"
        )
    assert exc.value.code == "LEARNER_ID_MISSING"


def test_the_window_endpoint_is_dormant_under_the_kill_switch(client, db, monkeypatch):
    _seed(db)
    monkeypatch.setenv(KILL_SWITCH_ENV, "off")
    r = client.get(
        f"/api/mastery/shadow/kt/window/{LEARNER}/{SKILL}",
        params={"until": _until().isoformat() + "Z", "tenantId": TENANT},
    )
    assert r.status_code == 422
    assert r.json()["error"]["details"]["reasonCode"] == "SHADOW_DISABLED"


def test_t_rel_day_is_anchored_on_the_first_kept_observation_of_the_window(db):
    """The pinned rule: day 0 is the first KEPT observation before
    ``until`` (barrier rows excluded, same subject filter) — so the anchor
    moves with ``until`` and the subject filter, never with the learner's
    lifetime (a day-0 barrier row does not anchor)."""
    for i, (days, barrier) in enumerate(((0, True), (1, False), (3, False), (9, False))):
        db.add(
            MasteryObservation(
                learner_id=LEARNER,
                tenant_id=TENANT,
                skill_id=SKILL,
                subject="math",
                correct=True,
                access_barrier=barrier,
                event_id=f"anchor-{i}",
                created_at=T0 + timedelta(days=days, hours=1),
            )
        )
    db.commit()
    window = build_owner_window(
        db,
        learner_id=LEARNER,
        skill_id=SKILL,
        subject="math",
        skill_graph_version=SGV,
        until=T0 + timedelta(days=30),
    )
    # The day-0 barrier row is not kept, so the day-1 observation is day 0.
    assert [e["tRelDay"] for e in window.canonical["history"]] == [0, 2, 8]
    later = build_owner_window(
        db,
        learner_id=LEARNER,
        skill_id=SKILL,
        subject="math",
        skill_graph_version=SGV,
        until=T0 + timedelta(days=2),
    )
    assert [e["tRelDay"] for e in later.canonical["history"]] == [0]
    assert contract_pins()["tRelDayAnchor"] == T_REL_DAY_ANCHOR
    assert kt_shadow.WINDOW_ENDPOINT in contract_pins()["windowEndpoint"]


def test_t_rel_day_is_anchored_before_the_cap_when_history_exceeds_max_sequence_len(db):
    """The documented pin is PRE-CAP: with more than MAX_SEQUENCE_LEN kept
    observations the window keeps the most recent 512 events, and their
    ``tRelDay`` stays anchored on the learner's FIRST kept observation
    before ``until`` — the window's first event is NOT day 0 (exactly how
    ``KtSequence.capped`` keeps the training sequences' ``tRelDay``)."""
    total = kt_shadow.MAX_SEQUENCE_LEN + 40
    # One observation per hour → 552 observations over 23 days; the first
    # (day 0) is a barrier row that must not anchor.
    for i in range(total):
        db.add(
            MasteryObservation(
                learner_id=LEARNER,
                tenant_id=TENANT,
                skill_id=SKILL if i % 2 == 0 else "math.3.nf.2",
                subject="math",
                correct=i % 3 != 0,
                access_barrier=i == 0,
                event_id=f"cap-{i}",
                created_at=T0 + timedelta(hours=i),
            )
        )
    db.commit()
    until = T0 + timedelta(hours=total)
    window = build_owner_window(
        db, learner_id=LEARNER, skill_id=SKILL, subject="math", skill_graph_version=SGV, until=until
    )
    history = window.canonical["history"]
    kept = total - 1  # the barrier row is never kept
    assert window.event_count == kt_shadow.MAX_SEQUENCE_LEN == len(history)
    # seqIndex counts over the FULL kept history: the window starts at kept - 512.
    assert history[0]["seqIndex"] == kept - kt_shadow.MAX_SEQUENCE_LEN
    assert history[-1]["seqIndex"] == kept - 1 and window.prediction_index == kept
    # Anchor = the first KEPT observation (hour 1), pre-cap: the window's first
    # event is hour (kept - 512 + 1) → whole days since hour 1.
    first_kept_hour = 1
    first_window_hour = (kept - kt_shadow.MAX_SEQUENCE_LEN) + first_kept_hour
    expected_first_day = (first_window_hour - first_kept_hour) // 24
    assert history[0]["tRelDay"] == expected_first_day > 0  # NOT re-anchored on the cap
    assert history[-1]["tRelDay"] == (total - 1 - first_kept_hour) // 24
    assert all(a["tRelDay"] <= b["tRelDay"] for a, b in pairwise(history))
    assert T_REL_DAY_ANCHOR == "whole-days-since-first-kept-observation-before-until-pre-cap"


# ── The ledger is Drizzle-owned: the service never creates it ────────


def test_the_service_never_creates_the_ledger_and_the_seam_is_closed_until_it_is_proven(db):
    from mastery_svc import main

    table = ShadowModelEstimate.__table__
    assert table.info.get("drizzle_owned") is True
    assert table.info.get("migration") == "0257_shadow_model_estimates"
    startup = {t.name for t in main._startup_tables()}
    assert "shadow_model_estimates" not in startup
    assert {"learner_skill_mastery", "mastery_observations"} <= startup
    # An EMPTY database + the service's startup create_all: no ledger appears.
    bare = create_engine("sqlite://", poolclass=StaticPool)
    Base.metadata.create_all(bind=bare, checkfirst=True, tables=main._startup_tables())
    from sqlalchemy import inspect

    assert not inspect(bare).has_table("shadow_model_estimates")
    assert inspect(bare).has_table("learner_skill_mastery")
    probe = kt_shadow_ledger.probe_ledger(bare)
    assert probe.available is False and probe.missing == ("table:shadow_model_estimates",)
    assert "0257" in probe.reason
    # Not probed (the default) is closed too — fail closed.
    kt_shadow_ledger.reset()
    assert kt_shadow_ledger.current().available is False
    assert kt_shadow_ledger.current().reason == "not-probed"
    assert contract_pins()["ledger"]["available"] is False


def test_every_seam_route_answers_503_until_the_ledger_is_proven(db):
    from mastery_svc.main import app

    _seed(db)
    record, _ = _record(db)
    app.dependency_overrides[get_db] = lambda: db
    app.dependency_overrides[require_auth] = lambda: AuthClaims("service", "", "service")
    kt_shadow_ledger.reset()  # a boot where 0257 was never proven
    try:
        client = TestClient(app)
        status = client.get("/api/mastery/shadow/kt/status")
        assert status.status_code == 200  # the operator can see WHY the seam is closed
        assert status.json()["ledger"] == {**kt_shadow_ledger.current().to_dict()}
        assert status.json()["ledger"]["available"] is False
        until = _until().isoformat() + "Z"
        for method, path, body in (
            (
                "get",
                f"/api/mastery/shadow/kt/window/{LEARNER}/{SKILL}?until={until}&tenantId={TENANT}",
                None,
            ),
            ("post", "/api/mastery/shadow/kt/estimates", _body(record)),
            ("get", f"/api/mastery/shadow/kt/estimates/{LEARNER}", None),
            (
                "post",
                "/api/mastery/shadow/kt/withdraw",
                {"artifactDigest": ARTIFACT, "reason": "x"},
            ),
            ("delete", f"/api/mastery/shadow/kt/estimates/{LEARNER}", None),
        ):
            response = (
                getattr(client, method)(path, json=body)
                if body is not None
                else getattr(client, method)(path)
            )
            assert response.status_code == 503, (method, path, response.text)
            details = response.json()["error"]["details"]
            assert details["reasonCode"] == "LEDGER_UNAVAILABLE"
            assert details["ledger"]["reason"] == "not-probed"
        assert db.query(ShadowModelEstimate).count() == 0
        # A probe that finds the ledger (this SQLite engine) opens the seam;
        # a production-like process on a non-PostgreSQL engine stays closed.
        kt_shadow_ledger.probe_and_install(db.get_bind())
        assert (
            client.post("/api/mastery/shadow/kt/estimates", json=_body(record)).status_code == 200
        )
    finally:
        app.dependency_overrides.clear()
        kt_shadow_ledger.reset()


def test_a_production_like_process_refuses_a_non_postgresql_ledger(db, monkeypatch):
    monkeypatch.setenv("NODE_ENV", "production")
    probe = kt_shadow_ledger.probe_ledger(db.get_bind())
    assert probe.available is False and probe.missing == ("dialect:postgresql",)
    monkeypatch.setenv("NODE_ENV", "development")
    assert kt_shadow_ledger.probe_ledger(db.get_bind()).available is True


def test_the_orm_ddl_mirrors_migration_0257_on_postgresql():
    """Column types and the closed-vocabulary CHECKs the migration declares
    are what the ORM would emit on PostgreSQL (compile only — the service
    never runs this DDL; it is here so the mapping cannot drift from the
    migration unnoticed)."""
    ddl = str(CreateTable(ShadowModelEstimate.__table__).compile(dialect=postgresql.dialect()))
    for fragment in (
        "id UUID NOT NULL",
        "tenant_id UUID NOT NULL",
        "learner_id UUID NOT NULL",
        "estimate JSONB NOT NULL",
        "comparison JSONB NOT NULL",
        "provenance JSONB NOT NULL",
        "reason_codes JSONB NOT NULL",
        "model_id VARCHAR(32) NOT NULL",
        "artifact_digest VARCHAR(71) NOT NULL",
        "CONSTRAINT shadow_model_estimates_stage_ck CHECK (stage IN ('offline', 'shadow'))",
        "CONSTRAINT shadow_model_estimates_served_by_ck CHECK (served_by = 'deterministic')",
        "CONSTRAINT shadow_model_estimates_model_id_ck CHECK (model_id IN ('aivo-kt', 'aivo-policy'))",
        "CONSTRAINT shadow_model_estimates_disposition_ck CHECK (owner_disposition IN ('ignored', 'compared', 'recorded'))",
        "CONSTRAINT shadow_model_estimates_outcome_ck CHECK (outcome IN ('estimated', 'abstained', 'error'))",
        "CONSTRAINT shadow_model_estimates_estimated_ck CHECK (outcome <> 'estimated' OR estimate_p IS NOT NULL)",
        "CONSTRAINT shadow_model_estimates_withdrawn_ck CHECK ((withdrawn_at IS NULL) = (withdrawn_reason IS NULL))",
        "CONSTRAINT uq_shadow_model_estimate_replay UNIQUE (learner_id, skill_id, artifact_digest, input_window_hash)",
    ):
        assert fragment in ddl, fragment
    # Every CHECK name the migration declares on the table is mirrored (the
    # content guard needs the migration's plpgsql function and is migration-only).
    migration = MIGRATION.read_text(encoding="utf-8")
    declared = set(re.findall(r'CONSTRAINT "(shadow_model_estimates_\w+_ck)"', migration))
    mirrored = {c.name for c in ShadowModelEstimate.__table__.constraints if c.name}
    assert declared - mirrored <= {
        "shadow_model_estimates_content_guard_ck",
        "shadow_model_estimates_digest_ck",
        "shadow_model_estimates_policy_kind_ck",
    }, declared - mirrored
    # SQLite (tests) still gets portable types.
    lite = str(CreateTable(ShadowModelEstimate.__table__).compile(dialect=sqlite.dialect()))
    assert "VARCHAR(36)" in lite and "JSON" in lite and "UUID" not in lite


# ── Structural: no write path from the seam to any canonical table ───

_CANONICAL = {"LearnerSkillMastery", "MasteryObservation", "MasteryObservationIntake"}
_CANONICAL_COLUMNS = {
    "p_mastery",
    "theta",
    "p_init",
    "n_obs",
    "independent_obs",
    "supported_obs",
    "access_barrier_count",
    "mastered_independently",
    "mastered_with_support",
    "calibration_version",
    "recent_p",
    "last_trend",
    "correct",
    "hints_used",
    "latency_ms",
}
_OWNER_WRITE_MODULES = ("mastery_store", "dkt", "aggregate", "bkt", "theta_reconciliation")
_SQL_WRITE_RE = re.compile(
    r"\b(INSERT\s+INTO|UPDATE\s+\w+\s+SET|DELETE\s+FROM|TRUNCATE)\b", re.IGNORECASE
)


def _code_and_strings(path: Path) -> tuple[str, list[str]]:
    """Source with comments and docstrings removed → (code tokens joined,
    the non-docstring string literals). A grep over prose proves nothing;
    a grep over code and SQL literals does."""
    text = path.read_text(encoding="utf-8")
    tree = ast.parse(text)
    doc_lines: set[int] = set()
    for node in ast.walk(tree):
        if isinstance(node, ast.Module | ast.ClassDef | ast.FunctionDef | ast.AsyncFunctionDef):
            body = getattr(node, "body", [])
            if body and isinstance(body[0], ast.Expr) and isinstance(body[0].value, ast.Constant):
                doc_lines.add(body[0].lineno)
    code: list[str] = []
    strings: list[str] = []
    for tok in tokenize.generate_tokens(io.StringIO(text).readline):
        if tok.type == tokenize.COMMENT:
            continue
        if tok.type == tokenize.STRING:
            if tok.start[0] not in doc_lines:
                strings.append(tok.string)
            continue
        if tok.type in (tokenize.NAME, tokenize.OP, tokenize.NUMBER):
            code.append(tok.string)
    return " ".join(code), strings


def test_the_seam_module_has_no_write_path_to_brain_or_mastery_tables():
    path = SRC / "services" / "kt_shadow.py"
    tree = ast.parse(path.read_text(encoding="utf-8"))
    imported: set[str] = set()
    for node in ast.walk(tree):
        if isinstance(node, ast.ImportFrom):
            imported.add(node.module or "")
            imported.update(f"{node.module}.{a.name}" for a in node.names)
        elif isinstance(node, ast.Import):
            imported.update(a.name for a in node.names)
    for owner in _OWNER_WRITE_MODULES:
        assert not any(name.endswith(owner) for name in imported), (owner, imported)
    assert (
        not {"sqlalchemy.text", "sqlalchemy.update", "sqlalchemy.insert", "sqlalchemy.delete"}
        & imported
    )
    added: list[str] = []
    deleted: list[str] = []
    assigned_columns: set[str] = set()
    for node in ast.walk(tree):
        if isinstance(node, ast.Call) and isinstance(node.func, ast.Attribute):
            if node.func.attr in ("add", "add_all", "merge") and node.args:
                added.append(ast.unparse(node.args[0]))
            if node.func.attr == "delete" and node.args:
                deleted.append(ast.unparse(node.args[0]))
            assert node.func.attr not in ("execute", "bulk_update_mappings", "bulk_save_objects"), (
                ast.unparse(node)
            )
        if isinstance(node, ast.Assign):
            for target in node.targets:
                # ``self.x = …`` inside the seam's own classes is not a row write.
                if isinstance(target, ast.Attribute) and not (
                    isinstance(target.value, ast.Name) and target.value.id == "self"
                ):
                    assigned_columns.add(target.attr)
    assert added == ["row"]  # exactly one insert: the ShadowModelEstimate row
    assert deleted == ["estimate"]  # exactly one delete: a shadow estimate row (erasure)
    assert not assigned_columns & _CANONICAL_COLUMNS, assigned_columns
    assert assigned_columns <= {"withdrawn_at", "withdrawn_reason"}, assigned_columns
    constructed = {
        node.func.id
        for node in ast.walk(tree)
        if isinstance(node, ast.Call) and isinstance(node.func, ast.Name)
    }
    assert "ShadowModelEstimate" in constructed and not constructed & _CANONICAL
    code, strings = _code_and_strings(path)
    for token in (
        "mastery_store",
        "sync_brain_state_aggregate",
        "brain_states",
        "dkt",
        "bkt_update",
    ):
        assert token not in code, token
    for literal in strings:
        assert not _SQL_WRITE_RE.search(literal), literal


def test_grep_gate_the_owner_write_paths_do_not_know_the_shadow_and_vice_versa():
    seam = {
        "services/kt_shadow.py",
        "services/kt_shadow_ledger.py",
        "routes/kt_shadow.py",
        "models/shadow_estimates.py",
        "main.py",
        # Family erasure deletes every learner store, the shadow's rows included.
        "routes/governance.py",
    }
    referencing = set()
    for path in SRC.rglob("*.py"):
        code, strings = _code_and_strings(path)
        if re.search(
            r"ShadowModelEstimate|shadow_model_estimates|kt_shadow", code + " ".join(strings)
        ):
            referencing.add(path.relative_to(SRC).as_posix())
    assert referencing == seam, referencing
    for owner in _OWNER_WRITE_MODULES:
        code, strings = _code_and_strings(SRC / "services" / f"{owner}.py")
        assert "kt_shadow" not in code and "ShadowModelEstimate" not in code, owner
        assert "shadow_model_estimates" not in " ".join(strings), owner
    # The routes module reaches the seam service only, never the owner's store.
    code, _ = _code_and_strings(SRC / "routes" / "kt_shadow.py")
    assert "mastery_store" not in code and "observation_intake" not in code
    # The ledger probe reads pg_catalog / information_schema only: no write
    # statement, no DDL — it proves the migration ran, it never runs it.
    code, strings = _code_and_strings(SRC / "services" / "kt_shadow_ledger.py")
    assert "create_all" not in code and "mastery_store" not in code
    for literal in strings:
        assert not _SQL_WRITE_RE.search(literal), literal
        assert not re.search(r"\b(CREATE|ALTER|DROP|GRANT)\b", literal), literal


def test_the_migration_refuses_a_shadow_model_on_the_canonical_tables_at_the_database():
    sql = MIGRATION.read_text(encoding="utf-8")
    assert 'CREATE TABLE IF NOT EXISTS "shadow_model_estimates"' in sql
    assert "shadow_model_version_guard" in sql
    for table in ("learner_skill_mastery", "mastery_observations"):
        assert f'{table}_shadow_model_guard_trg" ON "{table}"' in sql or f'ON "{table}"' in sql, (
            table
        )
    assert "to_jsonb(NEW)" in sql and "LIKE 'aivo-kt%'" in sql and "LIKE 'aivo-policy%'" in sql
    assert "->> 'calibration_version'" in sql
    assert "CHECK (\"served_by\" = 'deterministic')" in sql
    assert "CHECK (\"stage\" IN ('offline', 'shadow'))" in sql
    assert (
        "REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON learner_skill_mastery, mastery_observations FROM aivo_kt_shadow_writer"
        in sql
    )
    assert "REVOKE ALL ON brain_states FROM aivo_kt_shadow_writer" in sql
    down = (MIGRATION.parent / "down" / "0257_shadow_model_estimates.down.sql").read_text(
        encoding="utf-8"
    )
    assert 'DROP TABLE IF EXISTS "shadow_model_estimates"' in down
    assert "learner_skill_mastery_shadow_model_guard_trg" in down
    assert 'DROP TABLE IF EXISTS "learner_skill_mastery"' not in down  # never touches learner rows
    # The REVOKEs live in their own DO block so a DROP ROLE that fails because
    # the cluster-wide role has dependents elsewhere cannot roll them back.
    kt_section = down.split("SECTION CC-32 (aivo-kt shadow estimates) — BEGIN", 1)[1]
    blocks = re.findall(r"DO \$\$(.*?)END\$\$;", kt_section, re.DOTALL)
    revoke_blocks = [b for b in blocks if "REVOKE ALL ON learner_skill_mastery" in b]
    drop_blocks = [b for b in blocks if "DROP ROLE" in b]
    assert len(revoke_blocks) == 1 and len(drop_blocks) == 1
    assert "DROP ROLE" not in revoke_blocks[0]
    assert "dependent_objects_still_exist" not in revoke_blocks[0]
    assert "dependent_objects_still_exist" in drop_blocks[0]
    # …and the REVOKEs are guarded by table existence so a second run is a no-op.
    assert revoke_blocks[0].count("to_regclass(") == 3


def test_the_runner_submission_envelope_is_the_body_the_owner_reads():
    """Twin pin of the submission envelope: the keys ``aivo_ml.kt.shadow``
    posts (``SUBMISSION_ENVELOPE_KEYS``, read here by AST so the owner's
    tests need no torch) are exactly the keys ``adjudicate_estimate``
    reads, and a body of exactly those keys is recorded then duplicate."""
    ml_shadow = REPO / "ml" / "src" / "aivo_ml" / "kt" / "shadow.py"
    tree = ast.parse(ml_shadow.read_text(encoding="utf-8"))
    ml_keys = None
    for node in tree.body:
        target = getattr(node, "target", None) or (
            node.targets[0] if isinstance(node, ast.Assign) and len(node.targets) == 1 else None
        )
        if isinstance(target, ast.Name) and target.id == "SUBMISSION_ENVELOPE_KEYS":
            ml_keys = tuple(ast.literal_eval(node.value))
    assert (
        ml_keys
        == kt_shadow.SUBMISSION_ENVELOPE_KEYS
        == (
            "estimate",
            "learnerId",
            "tenantId",
            "skillId",
            "subject",
            "until",
        )
    )
    # Every key the owner's adjudication reads from the body is in the envelope.
    source = (SRC / "services" / "kt_shadow.py").read_text(encoding="utf-8")
    body_reads = set(re.findall(r'raw\.get\("([A-Za-z]+)"\)', source))
    assert body_reads == set(ml_keys)
    assert set(_body({})) == set(ml_keys)
    assert contract_pins()["submissionEnvelopeKeys"] == list(ml_keys)


def test_contract_pins_and_encodings_are_the_ml_vocabulary():
    pins = contract_pins()
    assert pins["schema"] == "aivo.kt-shadow-estimate/1" and pins["modelId"] == "aivo-kt"
    assert pins["featureSchemaVersion"] == "kt-features/1" and pins["servedBy"] == "deterministic"
    assert kt_shadow.latency_bucket(4_999) == 0 and kt_shadow.latency_bucket(300_000) == 4
    assert kt_shadow.latency_bucket(None) == 5 and kt_shadow.hints_capped(9) == 3
    assert kt_shadow.hints_capped(None) == 4 and kt_shadow.difficulty_enum("Hard") == 2
    assert kt_shadow.difficulty_enum(None) == 3
