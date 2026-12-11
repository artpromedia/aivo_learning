"""A Discovery job cannot consume another round's assessment or approval."""
from unittest.mock import MagicMock

import pytest

from brain_svc.models.schemas import BrainCloneRequest
from brain_svc.services import clone_job_worker, clone_pipeline
from brain_svc.services.clone_inputs import hydrate_clone_request

APPROVED = {
    "id": "rev-a", "profile_version": 3, "source_baseline_session_id": "session-a",
    "bundle_snapshot_id": None,
}
JOB = {
    "id": "job", "learner_id": "learner", "tenant_id": "tenant",
    "profile_revision": 3, "source_snapshot_hash": "snapshot-a", "status": "generating_profile",
}
RECEIPT = {
    "learnerId": "learner", "sessionId": "session-a", "adaptiveProfileId": "rev-a",
    "adaptiveProfileVersion": 3, "thetaPlacement": 0, "subjectThetas": {"math": 0.1},
    "finalizedAt": "2026-01-01T13:12:00.000Z",
}
SOURCE = {
    "measurement_id": "rev-a", "measurement_version": 3, "session_id": "session-a",
    "completed_at": "2026-01-01 13:12:00", "finalized_at": "2026-01-01 13:12:00",
    "receipt": {"version": 1, "response": RECEIPT},
}


def _db(approved=APPROVED, source=SOURCE, lose_pin_on=None):
    db = MagicMock()
    db.calls = []

    def run(query, params=None):
        sql = " ".join(str(query).split())
        db.calls.append((sql, params))
        response = MagicMock(rowcount=1)
        response.mappings.return_value.all.return_value = []
        row = None
        if "FROM consents" in sql:
            response.first.return_value = (1,)
        elif "JOIN adaptive_baseline_sessions" in sql:
            row = source
        elif "FROM learner_adaptive_profiles" in sql:
            row = approved
        elif "profile_revision IS NOT DISTINCT FROM" in sql:
            holds = sum("profile_revision IS NOT DISTINCT FROM" in stmt for stmt, _ in db.calls)
            response.rowcount = 0 if holds == lose_pin_on else 1
        elif "FROM learner_profiles" in sql:
            row = {"theta_placement": 2, "subject_thetas": {"reading": 2}, "baseline_completed_at": "later"}
        elif "FROM assessment_attempts" in sql:
            row = {"id": "unrelated-attempt", "metadata": {}}
        response.mappings.return_value.first.return_value = row
        return response

    db.execute.side_effect = run
    return db


def _hydrate(db):
    request = BrainCloneRequest(
        learner_id="learner", tenant_id="tenant", learning_profile_revision_id="rev-a", learning_profile_version=3,
    )
    hydrate_clone_request(db, request)
    assert not any("FROM learner_profiles" in s or "FROM assessment_attempts" in s for s, _ in db.calls)
    assert request.discovery_results is None
    return request.baseline_placement


def test_bound_clone_uses_its_own_exact_measurement_twice_even_when_the_projection_is_newer():
    for _ in range(2):
        db = _db()
        assert _hydrate(db) == {"theta": 0, "subjectThetas": {"math": 0.1}, "completedAt": SOURCE["completed_at"]}
        query, params = next((s, p) for s, p in db.calls if "JOIN adaptive_baseline_sessions" in s)
        assert "review_status = 'approved'" in query and "source_baseline_session_id" in query
        assert "measured_from_revision_id" in query
        assert {"tenant", "learner", "rev-a", 3} <= set(params.values())


def test_legacy_linked_run_uses_the_served_estimator_and_its_own_measurements_only():
    db = _db(source={
        **SOURCE, "receipt": None,
        "shadow": {"servingEstimator": "sgd", "sgd": {"theta": -0.5}, "posterior": {"theta": 2}},
        "placements": {
            "math": {"source": "baseline", "measurement": {"basis": "estimated", "theta": -0.33}},
            "reading": {"source": "carried_forward", "measurement": {"basis": "estimated", "theta": 2}},
        },
    })
    assert _hydrate(db) == {"theta": -0.5, "subjectThetas": {"math": -0.3}, "completedAt": SOURCE["completed_at"]}


@pytest.mark.parametrize("source", [
    None, {**SOURCE, "receipt": None},
    *[{**SOURCE, "receipt": {"version": 1, "response": {**RECEIPT, key: "different"}}}
      for key in ("sessionId", "learnerId", "adaptiveProfileId", "adaptiveProfileVersion", "finalizedAt")],
])
def test_unlinked_unmeasured_or_mismatched_sources_never_fall_back_to_a_later_run(source):
    assert _hydrate(_db(source=source)) is None


@pytest.fixture
def builds(monkeypatch):
    async def ready(_learner):
        return {"canFinalize": True, "policyHash": "current", "blockers": []}

    calls = []

    def clone(_db, request):
        calls.append(request)
        return {"id": "new"}

    monkeypatch.setattr(clone_job_worker, "fetch_baseline_readiness", ready)
    monkeypatch.setattr(clone_pipeline, "clone_brain", clone)
    return calls


@pytest.mark.asyncio
@pytest.mark.parametrize(("approved", "expected"), [
    (None, "awaiting_required_inputs"),
    ({**APPROVED, "id": "prior", "profile_version": 2}, "awaiting_required_inputs"),
    ({**APPROVED, "id": "newer", "profile_version": 4}, "superseded"),
])
async def test_no_build_from_a_different_or_unapproved_round(approved, expected, builds):
    db = _db(approved=approved)
    assert await clone_job_worker.process_one_job(db, dict(JOB)) == expected
    assert builds == []
    assert not any("FROM learner_profiles" in s for s, _ in db.calls)


@pytest.mark.asyncio
async def test_matching_approved_job_still_requires_human_review(builds):
    db = _db()
    assert await clone_job_worker.process_one_job(db, dict(JOB)) == "review_required"
    assert len(builds) == 1
    assert builds[0].learning_profile_revision_id == "rev-a"
    assert builds[0].baseline_placement["theta"] == 0
    assert builds[0].discovery_results is None

@pytest.mark.asyncio
@pytest.mark.parametrize("lose_pin_on", [1, 2])
async def test_repointed_job_is_requeued_without_stamping_a_stale_build(lose_pin_on, builds):
    db = _db(lose_pin_on=lose_pin_on)
    assert await clone_job_worker.process_one_job(db, dict(JOB)) == "queued"
    assert len(builds) == lose_pin_on - 1
    assert any("SET status = 'queued'" in s for s, _ in db.calls)
    assert not any(p and p.get("status") == "review_required" for _, p in db.calls)
