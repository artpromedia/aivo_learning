"""F1 — owner-side adjudication + deterministic recompute (migration 0310).

Acceptance cases (docs/product-success/feature-contracts.md#f1, F1-A*):
  F1-A1 retracting a bad-key observation rebuilds the posterior from the log
        exactly as if the observation had never been scored; an unaffected
        learner's row is untouched;
  F1-A2 correcting the truth of an observation replays with the corrected
        correctness; the original observation row is unchanged;
  F1-A3 replay is idempotent: a second delivery of the same incident is a
        duplicate and converges to the same state; the ledger holds one row
        per (event, incident) and one recompute per (learner, skill, incident);
  F1-A4 unknown corrected truth ⇒ review_required: posterior preserved,
        uncertainty raised explicitly, nothing invented;
  F1-A5 refusals: bad bodies, cross-learner evidence, cross-tenant learner,
        unknown evidence are closed reason codes; the route refuses non-service
        identities (403) before any read;
  F1-A6 newer, unrelated observations after the bad one are preserved in the
        replay (the posterior is not reset to zero knowledge).

SQLite-backed like test_observe.py; the real-Postgres contract is proven by
learning-svc's F1 suite against the shared database.
"""

from __future__ import annotations

from datetime import datetime, timedelta

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from mastery_svc.models import tables  # noqa: F401 — register models on Base
from mastery_svc.models.database import Base
from mastery_svc.models.schemas import ObserveRequest
from mastery_svc.models.tables import (
    LearnerSkillMastery,
    LearnerSkillMasteryRecompute,
    MasteryObservation,
    MasteryObservationAdjudication,
)
from mastery_svc.services import mastery_store, skill_registry
from mastery_svc.services.recompute import apply_adjudications

T0 = datetime(2026, 9, 1, 10, 0, 0)
LEARNER = "22222222-2222-4222-8222-222222222222"
OTHER = "33333333-3333-4333-8333-333333333333"
TENANT = "44444444-4444-4444-8444-444444444444"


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


def _observe(db, learner, event_id, correct, minutes, *, skill="math.add", supported=False):
    row, dup = mastery_store.observe(
        db,
        ObserveRequest(
            learner_id=learner,
            tenant_id=TENANT,
            skill_id=skill,
            subject="math",
            correct=correct,
            event_id=event_id,
            supported=supported,
            observed_at=T0 + timedelta(minutes=minutes),
        ),
    )
    assert dup is False
    return row


def _row(db, learner, skill="math.add"):
    return (
        db.query(LearnerSkillMastery)
        .filter(LearnerSkillMastery.learner_id == learner, LearnerSkillMastery.skill_id == skill)
        .first()
    )


def _body(event_ids, kind="retract", corrected=None, incident="inc-1", learner=LEARNER):
    return {
        "incidentKey": incident,
        "learnerId": learner,
        "tenantId": TENANT,
        "sourceService": "learning-svc",
        "adjudications": [
            {
                "eventId": e,
                "adjudication": kind,
                "correctedCorrect": corrected,
                "reason": "seeded bad key",
                "actorId": "platform-admin-1",
                "actorRole": "PLATFORM_ADMIN",
            }
            for e in event_ids
        ],
    }


def test_f1_a1_retraction_replays_as_if_never_scored_and_leaves_others_alone(db):
    # Reference learner: the SAME evidence minus the bad observation.
    _observe(db, OTHER, "o1", True, 1)
    _observe(db, OTHER, "o3", True, 3)
    reference = _row(db, OTHER)

    _observe(db, LEARNER, "e1", True, 1)
    _observe(db, LEARNER, "e2", False, 2)  # the bad-key observation
    _observe(db, LEARNER, "e3", True, 3)
    polluted = _row(db, LEARNER)
    assert polluted.p_mastery != reference.p_mastery
    before_other = (reference.p_mastery, reference.n_obs)

    verdict = apply_adjudications(db, _body(["e2"]))
    assert verdict["status"] == "accepted"
    assert verdict["recorded"] == 1
    assert verdict["skills"][0]["outcome"] == "recomputed"
    assert verdict["skills"][0]["retracted"] == 1
    assert verdict["skills"][0]["observationsReplayed"] == 2

    fixed = _row(db, LEARNER)
    assert fixed.p_mastery == pytest.approx(reference.p_mastery)
    assert fixed.n_obs == reference.n_obs == 2
    assert fixed.independent_obs == 2
    # The unaffected learner's row is byte-for-byte what it was.
    other = _row(db, OTHER)
    assert (other.p_mastery, other.n_obs) == before_other
    # The original observation is still there, immutable.
    original = db.query(MasteryObservation).filter(MasteryObservation.event_id == "e2").one()
    assert original.correct is False
    ledger = db.query(MasteryObservationAdjudication).all()
    assert len(ledger) == 1 and ledger[0].original_correct is False and ledger[0].adjudication == "retract"


def test_f1_a2_correction_replays_with_corrected_truth(db):
    _observe(db, OTHER, "o1", True, 1)
    _observe(db, OTHER, "o2", True, 2)
    reference = _row(db, OTHER)

    _observe(db, LEARNER, "e1", True, 1)
    _observe(db, LEARNER, "e2", False, 2)  # was actually correct; the key was wrong
    verdict = apply_adjudications(db, _body(["e2"], kind="correct", corrected=True))
    assert verdict["status"] == "accepted"
    assert verdict["skills"][0]["corrected"] == 1
    fixed = _row(db, LEARNER)
    assert fixed.p_mastery == pytest.approx(reference.p_mastery)
    assert fixed.n_obs == 2
    assert db.query(MasteryObservation).filter(MasteryObservation.event_id == "e2").one().correct is False


def test_f1_a3_replay_is_idempotent_and_converges(db):
    _observe(db, LEARNER, "e1", True, 1)
    _observe(db, LEARNER, "e2", False, 2)
    _observe(db, LEARNER, "e3", True, 3)
    first = apply_adjudications(db, _body(["e2"]))
    p_after_first = _row(db, LEARNER).p_mastery
    second = apply_adjudications(db, _body(["e2"]))
    assert second["status"] == "accepted"
    assert second["recorded"] == 0 and second["duplicates"] == 1
    assert _row(db, LEARNER).p_mastery == pytest.approx(p_after_first)
    assert first["skills"][0]["after"] == second["skills"][0]["after"]
    assert db.query(MasteryObservationAdjudication).count() == 1
    assert db.query(LearnerSkillMasteryRecompute).count() == 1
    rec = db.query(LearnerSkillMasteryRecompute).one()
    assert rec.incident_key == "inc-1" and rec.retracted == 1


def test_f1_a4_unknown_truth_routes_review_and_preserves_posterior(db):
    _observe(db, LEARNER, "e1", True, 1)
    _observe(db, LEARNER, "e2", False, 2)
    p_before = _row(db, LEARNER).p_mastery
    verdict = apply_adjudications(db, _body(["e2"], kind="correct", corrected=None))
    assert verdict["status"] == "accepted"
    skill = verdict["skills"][0]
    assert skill["outcome"] == "review_required"
    assert skill["eventIds"] == ["e2"]
    row = _row(db, LEARNER)
    assert row.p_mastery == pytest.approx(p_before)
    assert row.uncertainty == 1.0
    rec = db.query(LearnerSkillMasteryRecompute).one()
    assert rec.outcome == "review_required"


def test_f1_a5_refusals_are_closed_codes(db):
    _observe(db, LEARNER, "e1", True, 1)
    _observe(db, OTHER, "o1", True, 1)
    assert apply_adjudications(db, "nope")["reasonCode"] == "INVALID_PAYLOAD"
    assert apply_adjudications(db, {"incidentKey": "x", "learnerId": LEARNER, "sourceService": "s", "adjudications": []})["reasonCode"] == "INVALID_PAYLOAD"
    bad_kind = _body(["e1"])
    bad_kind["adjudications"][0]["adjudication"] = "delete"
    assert apply_adjudications(db, bad_kind)["reasonCode"] == "UNKNOWN_ADJUDICATION"
    no_reason = _body(["e1"])
    no_reason["adjudications"][0]["reason"] = " "
    assert apply_adjudications(db, no_reason)["reasonCode"] == "INVALID_PAYLOAD"
    # Evidence that belongs to another learner is refused, not silently skipped.
    assert apply_adjudications(db, _body(["o1"]))["reasonCode"] == "CROSS_LEARNER_EVIDENCE"
    # Cross-tenant learner pin.
    cross = _body(["e1"])
    cross["tenantId"] = "55555555-5555-4555-8555-555555555555"
    assert apply_adjudications(db, cross)["reasonCode"] == "CROSS_TENANT_ID"
    # Unknown evidence: nothing to adjudicate.
    unknown = apply_adjudications(db, _body(["never-seen"]))
    assert unknown["status"] == "rejected" and unknown["reasonCode"] == "UNKNOWN_EVIDENCE"
    assert unknown["unknownEventIds"] == ["never-seen"]
    # Nothing moved.
    assert _row(db, LEARNER).n_obs == 1
    assert db.query(MasteryObservationAdjudication).count() == 0


def test_f1_a6_newer_unrelated_evidence_is_preserved(db):
    _observe(db, LEARNER, "e1", False, 1)  # bad key
    _observe(db, LEARNER, "e2", True, 2)
    _observe(db, LEARNER, "e3", True, 3, supported=True)
    _observe(db, LEARNER, "e4", True, 4)
    verdict = apply_adjudications(db, _body(["e1"]))
    assert verdict["skills"][0]["observationsReplayed"] == 3
    row = _row(db, LEARNER)
    assert row.n_obs == 3
    assert row.independent_obs == 2 and row.supported_obs == 1
    assert row.last_independent_at == T0 + timedelta(minutes=4)
    assert row.last_supported_at == T0 + timedelta(minutes=3)
    # Replaying the same log without the retraction (fresh learner) matches.
    _observe(db, OTHER, "o2", True, 2)
    _observe(db, OTHER, "o3", True, 3, supported=True)
    _observe(db, OTHER, "o4", True, 4)
    assert row.p_mastery == pytest.approx(_row(db, OTHER).p_mastery)
