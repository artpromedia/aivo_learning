"""AIVO-P1-09 — the durable clone-job worker (consumer of the transactional
outbox that assessment-svc's baseline finalize commits).

Covers the contract that makes the chain honest:
  * eligibility/backoff are deterministic pure functions;
  * no consent in the canonical store → the job PARKS as
    awaiting_required_inputs (COPPA fail-closed), it does not build;
  * an existing brain → superseded, not failed;
  * a successful build resolves the APPROVED revision pin and parks the job at
    review_required (the human gate takes over);
  * infrastructure failures requeue with backoff and dead-letter as `failed`
    after the retry budget, always leaving an explanatory event.
"""
from datetime import UTC, datetime, timedelta
from unittest.mock import MagicMock

import pytest

import brain_svc.services.clone_job_worker as worker_module
from brain_svc.services.clone_job_worker import (
    MAX_RETRIES,
    backoff_seconds,
    is_due,
    process_one_job,
    run_worker_pass,
)


@pytest.fixture(autouse=True)
def readiness_ok(monkeypatch):
    """Default: canonical readiness answers canFinalize=true (ADR 0014 D7).

    The readiness-specific behaviours (park on false, fail closed on None)
    are pinned in tests/test_clone_worker_readiness.py; here we hold the gate
    open so the pre-existing worker contract stays independently pinned.
    """

    async def _ready(learner_id):
        return {"canFinalize": True, "policyHash": "sha256:live", "blockers": []}

    monkeypatch.setattr(worker_module, "fetch_baseline_readiness", _ready)


def _iso_ago(seconds: int) -> str:
    return (datetime.now(UTC) - timedelta(seconds=seconds)).isoformat()


class _R:
    def __init__(self, first=None, mapping=None, mappings_all=None, rowcount=1):
        self._first = first
        self._mapping = mapping
        self._all = mappings_all or ([] if mapping is None else [mapping])
        self.rowcount = rowcount

    def first(self):
        return self._first

    def scalar(self):
        return self._first[0] if self._first else None

    def mappings(self):
        m = MagicMock()
        m.first.return_value = self._mapping
        m.all.return_value = self._all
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


JOB = {
    "id": "bcj_1",
    "tenant_id": "t_1",
    "learner_id": "lrn_1",
    "profile_revision": 3,
    "retry_count": 0,
    "status": "generating_profile",
    "updated_at": _iso_ago(0),
}


# ── pure eligibility/backoff ────────────────────────────────────────────────

def test_backoff_grows_and_caps():
    assert backoff_seconds(0) == 15
    assert backoff_seconds(1) == 30
    assert backoff_seconds(2) == 60
    assert backoff_seconds(10) == 600  # capped


def test_is_due_matrix():
    assert is_due("queued", 0, None) is True
    assert is_due("queued", 0, _iso_ago(0)) is True  # first attempt: no backoff
    assert is_due("queued", 2, _iso_ago(1)) is False  # retry inside backoff
    assert is_due("queued", 2, _iso_ago(3600)) is True  # backoff elapsed
    assert is_due("awaiting_required_inputs", 0, _iso_ago(1)) is False  # recheck cadence
    assert is_due("awaiting_required_inputs", 0, _iso_ago(60)) is True
    assert is_due("review_required", 0, None) is False  # terminal-ish states never claimed
    assert is_due("failed", 9, None) is False


# ── process_one_job outcomes ────────────────────────────────────────────────

@pytest.fixture
def clone_spy(monkeypatch):
    calls = {}

    def _clone(db, request):
        calls["request"] = request
        return calls.get("result", {"id": "bs_new", "version": 1})

    import brain_svc.services.clone_pipeline as pipeline

    monkeypatch.setattr(pipeline, "clone_brain", _clone)
    return calls


@pytest.mark.asyncio
async def test_no_consent_parks_the_job_fail_closed(clone_spy):
    db = _db([
        ("FROM consents", _R(first=None)),
    ])
    outcome = await process_one_job(db, dict(JOB))
    assert outcome == "awaiting_required_inputs"
    # It parked; it did NOT build.
    assert "request" not in clone_spy
    events = [p for s, p in db.executed if "brain_clone_job_events" in s]
    assert any("consent" in (p["explanation"] or "") for p in events)


@pytest.mark.asyncio
async def test_existing_brain_supersedes_instead_of_failing(clone_spy):
    clone_spy["result"] = {"error": "Brain state already exists", "brain_state_id": "bs_old"}
    db = _db([
        ("FROM consents", _R(first=(1,))),
        ("review_status = 'approved'", _R(mapping=None)),
    ])
    outcome = await process_one_job(db, dict(JOB))
    assert outcome == "superseded"


@pytest.mark.asyncio
async def test_successful_build_pins_the_approved_revision_and_parks_at_review(clone_spy):
    db = _db([
        ("FROM consents", _R(first=(1,))),
        (
            "review_status = 'approved'",
            _R(mapping={"id": "rev_7", "profile_version": 4, "bundle_snapshot_id": None}),
        ),
    ])
    outcome = await process_one_job(db, dict(JOB))
    assert outcome == "review_required"
    assert clone_spy["request"].learning_profile_revision_id == "rev_7"
    assert clone_spy["request"].learning_profile_version == 4
    # The human gate takes over: the job never marks anything approved.
    updates = [s for s, _ in db.executed if "UPDATE brain_clone_jobs" in s]
    assert updates, "job status must transition"
    assert not any("'approved'" in s for s in updates)


# ── retry / dead-letter through run_worker_pass ─────────────────────────────

def _claimable_rows(job):
    return _R(mappings_all=[dict(job)])


@pytest.mark.asyncio
async def test_infrastructure_failure_requeues_then_dead_letters(monkeypatch):
    import brain_svc.services.clone_pipeline as pipeline

    def _boom(db, request):
        raise RuntimeError("db timeout")

    monkeypatch.setattr(pipeline, "clone_brain", _boom)

    # First failure: retry_count 0 → requeued.
    job = {**JOB, "status": "queued", "retry_count": 0, "updated_at": None}
    db = _db([
        ("FROM brain_clone_jobs WHERE status IN", _claimable_rows(job)),
        ("FROM consents", _R(first=(1,))),
        ("review_status = 'approved'", _R(mapping=None)),
    ])
    stats = await run_worker_pass(db)
    assert stats["claimed"] == 1
    assert stats["requeued"] == 1
    assert stats["failed"] == 0

    # Retry budget exhausted → failed (dead letter), with an explanatory event.
    job_exhausted = {**job, "retry_count": MAX_RETRIES, "updated_at": _iso_ago(100000)}
    db2 = _db([
        ("FROM brain_clone_jobs WHERE status IN", _claimable_rows(job_exhausted)),
        ("FROM consents", _R(first=(1,))),
        ("review_status = 'approved'", _R(mapping=None)),
    ])
    stats2 = await run_worker_pass(db2)
    assert stats2["failed"] == 1
    events = [p for s, p in db2.executed if "brain_clone_job_events" in s]
    assert any(p.get("failure") == "max_retries_exceeded" for p in events)


@pytest.mark.asyncio
async def test_lost_claim_race_is_skipped(monkeypatch):
    """A peer worker claiming the row first must be a silent skip, not an error."""
    job = {**JOB, "status": "queued", "retry_count": 0, "updated_at": None}
    db = _db([
        ("FROM brain_clone_jobs WHERE status IN", _claimable_rows(job)),
        ("UPDATE brain_clone_jobs", _R(rowcount=0)),  # claim lost
    ])
    stats = await run_worker_pass(db)
    assert stats["claimed"] == 0
