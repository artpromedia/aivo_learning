"""GL-A1-7 / GL-A1-8 — the clone worker's evidence-driven supersede edge and
its honest stage ledger.

Pins:
  * an existing brain + a NEWER approved profile revision triggers the state
    machine's missing `approved --(new authorized evidence)--> superseded`
    edge: the brain is REBUILT (born pending_parent_review) and the job parks
    at review_required — new evidence is never silently discarded;
  * an existing brain + same-or-older evidence stays the moot-supersede path,
    with an explanation citing the compared revision pins;
  * completion transitions stamp generator_version + assessment_versions
    (previously declared columns the worker never wrote);
  * ledger events carry the StageId for milestones the worker genuinely
    performs (gathering_input / checking_evidence / creating_brain /
    review_approval) — populated stage column, no progress theater.
"""
import json
from datetime import UTC, datetime, timedelta
from unittest.mock import MagicMock

import pytest

import brain_svc.services.clone_job_worker as worker_module
from brain_svc.services.clone_job_worker import process_one_job


@pytest.fixture(autouse=True)
def readiness_ok(monkeypatch):
    async def _ready(learner_id):
        return {"canFinalize": True, "policyHash": "sha256:live", "blockers": []}

    monkeypatch.setattr(worker_module, "fetch_baseline_readiness", _ready)


def _iso_ago(seconds: int) -> str:
    return (datetime.now(UTC) - timedelta(seconds=seconds)).isoformat()


JOB = {
    "id": "bcj_1",
    "tenant_id": "t_1",
    "learner_id": "lrn_1",
    "profile_revision": 5,
    "source_snapshot_hash": "sha256:queued",
    "retry_count": 0,
    "status": "generating_profile",
    "updated_at": _iso_ago(0),
}


class _R:
    def __init__(self, first=None, mapping=None, rowcount=1):
        self._first = first
        self._mapping = mapping
        self.rowcount = rowcount

    def first(self):
        return self._first

    def mappings(self):
        m = MagicMock()
        m.first.return_value = self._mapping
        return m


def _db(handlers):
    db = MagicMock()
    db.executed = []

    def execute(query, params=None):
        sql = " ".join(str(query).split())
        db.executed.append((sql, params))
        for substring, result in handlers:
            if substring in sql:
                return result() if callable(result) else result
        return _R(rowcount=1)

    db.execute.side_effect = execute
    return db


@pytest.fixture
def pipeline_spies(monkeypatch):
    calls = {"clone": [], "rebuild": []}

    def _clone(db, request):
        calls["clone"].append(request)
        return calls.get("clone_result", {"id": "bs_new", "version": 1})

    def _rebuild(db, request):
        calls["rebuild"].append(request)
        return calls.get("rebuild_result", {"brain_state_id": "bs_old", "version": 8, "rebuilt": True})

    import brain_svc.services.clone_pipeline as pipeline

    monkeypatch.setattr(pipeline, "clone_brain", _clone)
    monkeypatch.setattr(pipeline, "rebuild_brain_from_new_evidence", _rebuild)
    return calls


def _events(db):
    return [p for s, p in db.executed if "brain_clone_job_events" in s]


def _status_updates(db):
    return [p for s, p in db.executed if "UPDATE brain_clone_jobs" in s]


APPROVED_V5 = {"id": "rev_5", "profile_version": 5, "bundle_snapshot_id": None}


@pytest.mark.asyncio
async def test_newer_evidence_rebuilds_instead_of_discarding(pipeline_spies):
    pipeline_spies["clone_result"] = {"error": "Brain state already exists", "brain_state_id": "bs_old"}
    db = _db([
        ("FROM consents", _R(first=(1,))),
        ("review_status = 'approved'", _R(mapping=APPROVED_V5)),
        # Existing brain was built from OLDER revision v3.
        ("FROM brain_states", _R(mapping={"id": "bs_old", "version": 7, "learning_profile_version": 3})),
    ])
    outcome = await process_one_job(db, dict(JOB))
    assert outcome == "review_required"
    assert len(pipeline_spies["rebuild"]) == 1
    request = pipeline_spies["rebuild"][0]
    assert request.learning_profile_version == 5
    events = _events(db)
    assert any(
        "superseded" in (p["explanation"] or "") and "v3" in (p["explanation"] or "")
        for p in events
    ), "the rebuild event must cite the compared revision pins"


@pytest.mark.asyncio
async def test_same_evidence_stays_moot_supersede(pipeline_spies):
    pipeline_spies["clone_result"] = {"error": "Brain state already exists", "brain_state_id": "bs_old"}
    db = _db([
        ("FROM consents", _R(first=(1,))),
        ("review_status = 'approved'", _R(mapping=APPROVED_V5)),
        # Existing brain already consumed revision v5 — nothing newer.
        ("FROM brain_states", _R(mapping={"id": "bs_old", "version": 7, "learning_profile_version": 5})),
    ])
    outcome = await process_one_job(db, dict(JOB))
    assert outcome == "superseded"
    assert pipeline_spies["rebuild"] == []
    events = _events(db)
    assert any("v5" in (p["explanation"] or "") for p in events)


@pytest.mark.asyncio
async def test_rebuild_error_falls_back_to_moot_supersede(pipeline_spies):
    pipeline_spies["clone_result"] = {"error": "Brain state already exists", "brain_state_id": "bs_old"}
    pipeline_spies["rebuild_result"] = {"error": "No brain state to rebuild"}
    db = _db([
        ("FROM consents", _R(first=(1,))),
        ("review_status = 'approved'", _R(mapping=APPROVED_V5)),
        ("FROM brain_states", _R(mapping={"id": "bs_old", "version": 7, "learning_profile_version": 3})),
    ])
    outcome = await process_one_job(db, dict(JOB))
    assert outcome == "superseded"


@pytest.mark.asyncio
async def test_completion_stamps_generator_and_assessment_versions(pipeline_spies):
    db = _db([
        ("FROM consents", _R(first=(1,))),
        ("review_status = 'approved'", _R(mapping=APPROVED_V5)),
    ])
    outcome = await process_one_job(db, dict(JOB))
    assert outcome == "review_required"
    stamped = [p for p in _status_updates(db) if p and "generator_version" in p]
    assert stamped, "completion transition must stamp generator_version"
    pins = json.loads(stamped[-1]["assessment_versions"])
    assert pins["learningProfileVersion"] == 5
    assert pins["queuedProfileRevision"] == 5
    assert pins["queuedSourceSnapshotHash"] == "sha256:queued"


@pytest.mark.asyncio
async def test_ledger_events_carry_honest_stages(pipeline_spies):
    db = _db([
        ("FROM consents", _R(first=(1,))),
        ("review_status = 'approved'", _R(mapping=APPROVED_V5)),
    ])
    await process_one_job(db, dict(JOB))
    stages = [p.get("stage") for p in _events(db)]
    assert "checking_evidence" in stages, "approved-pin resolution is a real milestone"
    assert "creating_brain" in stages, "the build itself is a real milestone"
    assert "review_approval" in stages, "parking at the human gate is a real milestone"


@pytest.mark.asyncio
async def test_consent_park_event_is_staged_gathering_input(pipeline_spies):
    db = _db([
        ("FROM consents", _R(first=None)),
    ])
    outcome = await process_one_job(db, dict(JOB))
    assert outcome == "awaiting_required_inputs"
    events = _events(db)
    assert events and events[0].get("stage") == "gathering_input"
