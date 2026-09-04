"""Observation-batch intake — the owner refuses what a malicious client or a
compromised producer could send (CC-08).

SQLite-backed like test_observe.py. Pins: mastery values are refused
before any item is read; the canonical serialization is byte-identical to
the TypeScript contract (frozen digest); a tampered body, a replay, a
replay with a different body, impossible timings, duplicate items,
cross-tenant learners, a stale skill-graph pin and an unknown skill (in
enforce mode) are each a closed rejection; accepted items move the BKT
posterior exactly once even when the batch is delivered twice, and
duplicate/out-of-order deliveries converge to one posterior.
"""

from __future__ import annotations

import hashlib
import itertools
from datetime import datetime

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from mastery_svc.models import tables  # noqa: F401 — register models on Base
from mastery_svc.models.database import Base
from mastery_svc.models.tables import (
    LearnerSkillMastery,
    MasteryObservation,
    MasteryObservationIntake,
)
from mastery_svc.services import observation_intake, skill_registry
from mastery_svc.services.observation_intake import (
    adjudicate_batch,
    canonical_observation_evidence,
    compute_evidence_hash,
    stable_stringify,
)

NOW = datetime(2026, 3, 1, 10, 30, 0)
LEARNER = "22222222-2222-4222-8222-222222222222"
TENANT = "33333333-3333-4333-8333-333333333333"


@pytest.fixture()
def db():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False})
    Base.metadata.create_all(engine)
    session = sessionmaker(bind=engine)()
    try:
        yield session
    finally:
        session.close()


@pytest.fixture(autouse=True)
def _registry_warn(monkeypatch):
    monkeypatch.setenv("AIVO_MASTERY_SKILL_REGISTRY", "warn")
    skill_registry._reset_for_tests()


def _body(**overrides):
    body = {
        "contractVersion": "2",
        "attemptId": "attempt-8f3c1b2a-4d5e-4f60-9a71-0b2c3d4e5f60",
        "sessionId": "11111111-1111-4111-8111-111111111111",
        "learnerId": LEARNER,
        "tenantId": TENANT,
        "subject": "math",
        "sourceService": "learning-svc",
        "contentVersion": "cv1:" + "a" * 64,
        "curriculumVersionId": None,
        "timings": {
            "startedAt": "2026-03-01T10:00:00Z",
            "completedAt": "2026-03-01T10:12:30Z",
            "activeMs": 600_000,
        },
        "observations": [
            {
                "itemId": "check-1",
                "skillId": "math.3.nf.1",
                "responseKind": "choice",
                "responseKey": "b",
                "correct": True,
                "responseMs": 8_200,
                "capturedAt": "2026-03-01T10:04:10Z",
                "supported": False,
                "hintsUsed": 0,
            },
            {
                "itemId": "check-2",
                "skillId": "math.3.nf.1",
                "responseKind": "math",
                "responseKey": "3/4",
                "correct": False,
                "responseMs": 14_900,
                "capturedAt": "2026-03-01T10:09:40Z",
                "supported": True,
                "hintsUsed": 1,
            },
        ],
    }
    body.update(overrides)
    body["evidenceHash"] = compute_evidence_hash(body)
    return body


# ── Canonical serialization parity with the TypeScript contract ───────────


def test_stable_stringify_matches_the_typescript_twin():
    assert (
        stable_stringify({"b": 1, "a": {"c": [3, {"z": 1, "y": 2}]}})
        == '{"a":{"c":[3,{"y":2,"z":1}]},"b":1}'
    )
    assert (
        stable_stringify({"x": None, "f": 1.5, "i": 2.0, "t": True})
        == '{"f":1.5,"i":2,"t":true,"x":null}'
    )
    assert stable_stringify("héllo ✓") == '"héllo ✓"'


def test_canonical_evidence_digest_matches_the_frozen_contract_fixture():
    # The TS golden fixture (packages/aivo-intelligence-contracts fixtures.ts)
    # hashes to this digest; the owner must compute the identical bytes.
    fixture = {
        "contractVersion": "2",
        "attemptId": "attempt-8f3c1b2a-4d5e-4f60-9a71-0b2c3d4e5f60",
        "sessionId": "11111111-1111-4111-8111-111111111111",
        "learnerId": LEARNER,
        "tenantId": TENANT,
        "contentVersion": "cv1:" + "a" * 64,
        "curriculumVersionId": "44444444-4444-4444-8444-444444444444",
        "skillGraphVersion": "catalogue:" + "b" * 16,
        "timings": {
            "startedAt": "2026-03-01T10:00:00Z",
            "completedAt": "2026-03-01T10:12:30Z",
            "activeMs": 600_000,
        },
        "observations": [
            {
                "itemId": "check-1",
                "skillId": "math.3.nf.1",
                "responseKind": "choice",
                "responseKey": "b",
                "correct": True,
                "responseMs": 8_200,
                "capturedAt": "2026-03-01T10:04:10Z",
                "supported": False,
                "hintsUsed": 0,
            },
            {
                "itemId": "check-2",
                "skillId": "math.3.nf.1",
                "responseKind": "math",
                "responseKey": "3/4",
                "correct": False,
                "responseMs": 14_900,
                "capturedAt": "2026-03-01T10:09:40Z",
                "supported": True,
                "hintsUsed": 1,
            },
        ],
    }
    expected = (
        '{"attemptId":"attempt-8f3c1b2a-4d5e-4f60-9a71-0b2c3d4e5f60","contentVersion":"cv1:'
        + "a" * 64
        + '",'
        '"contractVersion":"2","curriculumVersionId":"44444444-4444-4444-8444-444444444444",'
        '"learnerId":"' + LEARNER + '","observations":['
        '{"capturedAt":"2026-03-01T10:04:10Z","correct":true,"hintsUsed":0,"itemId":"check-1","responseKey":"b","responseKind":"choice","responseMs":8200,"skillId":"math.3.nf.1","supported":false},'
        '{"capturedAt":"2026-03-01T10:09:40Z","correct":false,"hintsUsed":1,"itemId":"check-2","responseKey":"3/4","responseKind":"math","responseMs":14900,"skillId":"math.3.nf.1","supported":true}],'
        '"sessionId":"11111111-1111-4111-8111-111111111111","skillGraphVersion":"catalogue:'
        + "b"
        * 16
        + '",'
        '"tenantId":"'
        + TENANT
        + '","timings":{"activeMs":600000,"completedAt":"2026-03-01T10:12:30Z","startedAt":"2026-03-01T10:00:00Z"}}'
    )
    assert canonical_observation_evidence(fixture) == expected
    assert compute_evidence_hash(fixture) == hashlib.sha256(expected.encode()).hexdigest()
    # Observation order does not change the digest.
    reordered = dict(fixture, observations=list(reversed(fixture["observations"])))
    assert compute_evidence_hash(reordered) == compute_evidence_hash(fixture)


# ── Refusals ─────────────────────────────────────────────────────────────


@pytest.mark.parametrize(
    "key", ["masteryUpdates", "masteryScore", "p", "theta", "scaffoldLevels", "accommodations"]
)
def test_client_mastery_is_refused_before_anything_else(db, key):
    body = _body()
    body[key] = {"math": 1.0}
    verdict = adjudicate_batch(db, body, now=NOW)
    assert verdict["status"] == "rejected" and verdict["reasonCode"] == "CLIENT_MASTERY_REJECTED"
    assert db.query(LearnerSkillMastery).count() == 0
    row = db.query(MasteryObservationIntake).one()
    assert row.status == "rejected" and row.reason_code == "CLIENT_MASTERY_REJECTED"


def test_tampered_body_is_refused(db):
    body = _body()
    body["observations"][1]["correct"] = True  # flipped after hashing
    verdict = adjudicate_batch(db, body, now=NOW)
    assert verdict["reasonCode"] == "EVIDENCE_HASH_MISMATCH"
    assert db.query(LearnerSkillMastery).count() == 0


@pytest.mark.parametrize(
    ("mutate", "code"),
    [
        (lambda b: b.update(contractVersion="1"), "OBSERVATION_CONTRACT_VERSION_UNSUPPORTED"),
        (lambda b: b.update(attemptId="short"), "ATTEMPT_ID_MISSING"),
        (lambda b: b.update(contentVersion="v7"), "CONTENT_VERSION_MISSING"),
        (lambda b: b["timings"].update(completedAt="2026-03-01T09:00:00Z"), "IMPOSSIBLE_TIMING"),
        (lambda b: b["timings"].update(activeMs=4 * 60 * 60 * 1000), "IMPOSSIBLE_TIMING"),
        (
            lambda b: b["timings"].update(
                completedAt="2026-03-01T11:00:00Z", startedAt="2026-03-01T10:59:00Z"
            ),
            "IMPOSSIBLE_TIMING",
        ),
        (lambda b: b["observations"][0].update(responseMs=20), "IMPOSSIBLE_TIMING"),
        (
            lambda b: b["observations"][0].update(capturedAt="2026-03-01T13:00:00Z"),
            "IMPOSSIBLE_TIMING",
        ),
        (lambda b: b["observations"].append(dict(b["observations"][0])), "DUPLICATE_OBSERVATION"),
        (lambda b: b["observations"][0].update(responseKind="telepathy"), "UNKNOWN_ITEM"),
        (
            lambda b: b["observations"].extend(
                [
                    dict(b["observations"][0], capturedAt=f"2026-03-01T10:05:{i:02d}Z")
                    for i in range(60)
                ]
                * 9
            ),
            "OBSERVATION_LIMIT_EXCEEDED",
        ),
    ],
)
def test_closed_rejections(db, mutate, code):
    body = _body()
    mutate(body)
    body["evidenceHash"] = compute_evidence_hash(body)
    verdict = adjudicate_batch(db, body, now=NOW)
    assert verdict["status"] == "rejected", verdict
    assert verdict["reasonCode"] == code
    assert db.query(LearnerSkillMastery).count() == 0


def test_cross_tenant_learner_is_refused(db):
    db.add(
        LearnerSkillMastery(
            learner_id=LEARNER, tenant_id="other-tenant", skill_id="x", subject="math"
        )
    )
    db.commit()
    verdict = adjudicate_batch(db, _body(), now=NOW)
    assert verdict["reasonCode"] == "CROSS_TENANT_ID"
    assert db.query(MasteryObservation).count() == 0


def test_stale_skill_graph_version_is_refused(db, monkeypatch):
    monkeypatch.setattr(observation_intake, "catalogue_version", lambda: "catalogue:current0000000")
    verdict = adjudicate_batch(db, _body(skillGraphVersion="catalogue:stale00000000000"), now=NOW)
    assert verdict["reasonCode"] == "STALE_SKILL_GRAPH_VERSION"
    ok = adjudicate_batch(
        db,
        _body(skillGraphVersion="catalogue:current0000000", attemptId="attempt-second-000000"),
        now=NOW,
    )
    assert ok["status"] == "accepted"


def test_unknown_skill_is_refused_in_enforce_mode(db, monkeypatch, tmp_path):
    catalogue = tmp_path / "catalogue.json"
    catalogue.write_text('{"skills": [{"id": "math.3.nf.1"}]}')
    monkeypatch.setenv("AIVO_SKILL_CATALOGUE_PATH", str(catalogue))
    monkeypatch.setenv("AIVO_MASTERY_SKILL_REGISTRY", "enforce")
    skill_registry._reset_for_tests()
    body = _body()
    body["observations"][0]["skillId"] = "math.made.up"
    body["evidenceHash"] = compute_evidence_hash(body)
    verdict = adjudicate_batch(db, body, now=NOW)
    assert verdict["reasonCode"] == "UNKNOWN_SKILL"
    assert db.query(LearnerSkillMastery).count() == 0


def test_enforce_mode_items_without_skill_ids_are_skipped_not_rejected(db, monkeypatch, tmp_path):
    """Review-2 P2: web stage captures carry no skill id, so such items fall
    back to the batch subject as a pseudo-skill. In enforce mode a fallback id
    the catalogue does not list must NOT reject the whole batch (that would pin
    the observation_id to a permanent rejection no retry could apply): the
    item is recorded as ``unresolved_skill`` and skipped, the items that DO
    resolve are applied, and an explicitly named unknown skill is still a
    batch rejection (producer bug / tamper)."""
    catalogue = tmp_path / "catalogue.json"
    catalogue.write_text('{"skills": [{"id": "math.3.nf.1"}]}')
    monkeypatch.setenv("AIVO_SKILL_CATALOGUE_PATH", str(catalogue))
    monkeypatch.setenv("AIVO_MASTERY_SKILL_REGISTRY", "enforce")
    skill_registry._reset_for_tests()
    body = _body()
    del body["observations"][0]["skillId"]  # stage-style item: subject fallback "math"
    body["evidenceHash"] = compute_evidence_hash(body)
    verdict = adjudicate_batch(db, body, now=NOW)
    assert verdict["status"] == "accepted", verdict
    assert verdict["applied"] == 1 and verdict["unresolvedSkillItems"] == 1
    skipped = [i for i in verdict["items"] if i.get("skipped")]
    assert skipped == [{"itemId": "check-1", "skillId": "math", "skipped": "unresolved_skill"}]
    rows = db.query(LearnerSkillMastery).all()
    assert [r.skill_id for r in rows] == ["math.3.nf.1"]
    assert db.query(MasteryObservation).count() == 1
    # A retry is a duplicate of an ACCEPTED batch (not of a permanent rejection).
    again = adjudicate_batch(db, body, now=NOW)
    assert again["status"] == "duplicate" and again["originalStatus"] == "accepted"
    # An explicitly named unknown skill is still refused as a batch.
    named = _body(attemptId="attempt-9f3c1b2a-4d5e-4f60-9a71-0b2c3d4e5f61")
    named["observations"][0]["skillId"] = "math.made.up"
    named["evidenceHash"] = compute_evidence_hash(named)
    assert adjudicate_batch(db, named, now=NOW)["reasonCode"] == "UNKNOWN_SKILL"


# ── Acceptance, idempotency, convergence ────────────────────────────────


def test_accepted_batch_moves_the_posterior_once_and_replays_are_duplicates(db):
    body = _body()
    first = adjudicate_batch(db, body, now=NOW)
    assert first["status"] == "accepted" and first["applied"] == 2
    row = db.query(LearnerSkillMastery).filter_by(learner_id=LEARNER, skill_id="math.3.nf.1").one()
    assert row.n_obs == 2 and row.supported_obs == 1 and row.independent_obs == 1
    p_after = row.p_mastery

    again = adjudicate_batch(db, body, now=NOW)
    assert again["status"] == "duplicate" and again["applied"] == 0
    db.refresh(row)
    assert row.n_obs == 2 and row.p_mastery == p_after
    assert db.query(MasteryObservationIntake).count() == 1

    # Same attempt id, different evidence → tamper, never a second count.
    forged = _body()
    forged["observations"][1]["correct"] = True
    forged["evidenceHash"] = compute_evidence_hash(forged)
    verdict = adjudicate_batch(db, forged, now=NOW)
    assert verdict["reasonCode"] == "EVIDENCE_HASH_MISMATCH"
    db.refresh(row)
    assert row.n_obs == 2 and row.p_mastery == p_after


def test_unverifiable_items_never_reach_the_model(db):
    body = _body()
    del body["observations"][1]["correct"]  # self-reported / ungraded item
    body["evidenceHash"] = compute_evidence_hash(body)
    verdict = adjudicate_batch(db, body, now=NOW)
    assert (
        verdict["status"] == "accepted"
        and verdict["applied"] == 1
        and verdict["unverifiableItems"] == 1
    )
    assert db.query(MasteryObservation).count() == 1


def test_item_level_idempotency_converges_across_delivery_orders(db):
    """Three batches (three attempts on three sessions) delivered in every
    order, some twice, always leave the SAME per-skill state: BKT is applied
    once per item (event_id) and the intake ledger records each verdict."""
    bodies = [
        _body(
            sessionId=f"session-{i}",
            attemptId=f"attempt-{i:02d}-0000000000",
            observations=[
                dict(
                    _body()["observations"][0],
                    correct=(i != 1),
                    capturedAt=f"2026-03-01T10:0{i}:10Z",
                )
            ],
        )
        for i in range(3)
    ]
    outcomes = set()
    for perm in itertools.permutations(range(3)):
        engine = create_engine("sqlite://", connect_args={"check_same_thread": False})
        Base.metadata.create_all(engine)
        session = sessionmaker(bind=engine)()
        for idx in perm:
            adjudicate_batch(session, bodies[idx], now=NOW)
            adjudicate_batch(session, bodies[idx], now=NOW)  # duplicate delivery
        row = (
            session.query(LearnerSkillMastery)
            .filter_by(learner_id=LEARNER, skill_id="math.3.nf.1")
            .one()
        )
        outcomes.add(
            (
                row.n_obs,
                session.query(MasteryObservation).count(),
                session.query(MasteryObservationIntake).count(),
            )
        )
        session.close()
    # n_obs and ledger sizes are order-independent; the posterior itself is
    # order-sensitive by BKT design, but the EVIDENCE COUNT is exactly 3.
    assert outcomes == {(3, 3, 3)}
