"""REGRESSION (P1 — AIVO-P1-10): brain-svc must gate cloning on the CURRENT
baseline tables and must be able to serve the APPROVED revision.

Two defects pinned here:

1. The clone gate checked only `assessment_attempts.type='discovery_adventure'`
   — a retired assessment flow. A learner who completed the production
   server-authoritative adaptive baseline (which writes
   `learner_adaptive_profiles` / finalizes `adaptive_baseline_sessions`) was
   403'd as "no baseline" forever. The gate now proves the baseline through the
   current tables first, keeping discovery_adventure only as a legacy fallback,
   and resolves the latest APPROVED profile revision onto the request so the
   built clone pins it.

2. `GET /api/brain/{learner_id}` serves LATEST-not-approved by design (review
   surfaces need the pending revision) — but no endpoint could serve the
   teach-gate-passing revision, so a consumer wanting the approved revision
   could not ask for it. `?approved=true` and `GET /{learner_id}/approved`
   filter `approval_status IN ('approved','amended')` and 404 when only
   unapproved revisions exist.

Same direct-call + mocked-session pattern as test_services_teach_gate.py.
"""
from types import SimpleNamespace
from unittest.mock import MagicMock

import pytest
from fastapi import HTTPException

import brain_svc.routes.brain as brain_module
from brain_svc.models.schemas import BrainCloneRequest
from brain_svc.routes.brain import (
    clone_brain_endpoint,
    get_approved_brain_state,
    get_brain_state,
)


def _fake_auth(sub="parent_123", role="PARENT", tenant_id="t_1"):
    return SimpleNamespace(sub=sub, role=role, user_id=sub, tenant_id=tenant_id)


class _R:
    """A minimal SQLAlchemy result double supporting .first() and .mappings().first()."""

    def __init__(self, first=None, mapping=None):
        self._first = first
        self._mapping = mapping

    def first(self):
        return self._first

    def mappings(self):
        m = MagicMock()
        m.first.return_value = self._mapping
        return m


def _dispatching_db(handlers):
    """db.execute routed by SQL substring; first matching (substring, result) wins.

    Also records every executed SQL string on db.executed for assertions.
    """
    db = MagicMock()
    db.executed = []

    def execute(query, params=None):
        sql = " ".join(str(query).split())
        db.executed.append(sql)
        for substring, result in handlers:
            if substring in sql:
                return result
        return _R()

    db.execute.side_effect = execute
    return db


@pytest.fixture
def quiet(monkeypatch):
    """Neutralise auth/audit side channels; capture the clone_brain call."""
    calls = {}

    async def _noop_async(*a, **k):
        return None

    def _fake_clone(db, request):
        calls["request"] = request
        return {"id": "bs_new", "version": 1}

    async def _ready(learner_id):
        return {"canFinalize": True, "policyHash": "sha256:live", "blockers": []}

    monkeypatch.setattr(brain_module, "_verify_parent_access", lambda *a, **k: None)
    monkeypatch.setattr(brain_module, "fetch_baseline_readiness", _ready)
    monkeypatch.setattr(brain_module, "verify_learner_access", lambda *a, **k: None)
    monkeypatch.setattr(brain_module, "emit_brain_audit", _noop_async, raising=False)
    monkeypatch.setattr(brain_module, "_maybe_record_disclosure", _noop_async, raising=False)
    monkeypatch.setattr(brain_module, "clone_brain", _fake_clone)
    return calls


PA_GATE = ("FROM parent_assessments WHERE learner_id = :lid AND completed_at", _R(first=("pa_1",)))
# The clone route now enforces the worker's COPPA gate too (ADR 0014 D7).
CONSENT_OK = ("FROM consents", _R(first=(1,)))
PA_BACKFILL = ("SELECT * FROM parent_assessments", _R(mapping=None))
ATTEMPT_NONE = ("FROM assessment_attempts", _R(first=None, mapping=None))


@pytest.mark.asyncio
async def test_adaptive_profile_learner_clones_without_discovery_adventure(quiet):
    """THE defect: an adaptive-baseline learner has no discovery_adventure
    attempt. The old gate 403'd them; the fixed gate accepts the current
    tables and resolves the approved revision pin."""
    db = _dispatching_db([
        CONSENT_OK,
        PA_GATE,
        PA_BACKFILL,
        (
            "FROM learner_adaptive_profiles WHERE learner_id = :lid AND review_status = 'approved'",
            _R(mapping={"id": "rev_9", "profile_version": 3, "bundle_snapshot_id": "bundle_4"}),
        ),
        ("FROM learner_adaptive_profiles", _R(first=("rev_9",))),
        ("FROM adaptive_baseline_sessions", _R(first=None)),
        ATTEMPT_NONE,
    ])
    req = BrainCloneRequest(learner_id="lrn_1", tenant_id="t_1")

    result = await clone_brain_endpoint(req, db=db, auth=_fake_auth())

    assert result["id"] == "bs_new"
    pinned = quiet["request"]
    assert pinned.learning_profile_revision_id == "rev_9"
    assert pinned.learning_profile_version == 3
    assert pinned.bundle_snapshot_id == "bundle_4"
    # And the retired flow was not what admitted them.
    assert not any("discovery_adventure" in sql and "SELECT id" in sql for sql in db.executed[:3])


@pytest.mark.asyncio
async def test_finalized_session_also_satisfies_the_gate(quiet):
    db = _dispatching_db([
        CONSENT_OK,
        PA_GATE,
        PA_BACKFILL,
        ("review_status = 'approved'", _R(mapping=None)),
        ("FROM learner_adaptive_profiles", _R(first=None)),
        ("FROM adaptive_baseline_sessions", _R(first=("sess_1",))),
        ATTEMPT_NONE,
    ])
    result = await clone_brain_endpoint(
        BrainCloneRequest(learner_id="lrn_1", tenant_id="t_1"), db=db, auth=_fake_auth()
    )
    assert result["id"] == "bs_new"


@pytest.mark.asyncio
async def test_legacy_discovery_learner_still_clones(quiet):
    """Pre-migration learners keep working: discovery_adventure remains a fallback."""
    db = _dispatching_db([
        CONSENT_OK,
        PA_GATE,
        PA_BACKFILL,
        ("review_status = 'approved'", _R(mapping=None)),
        ("FROM learner_adaptive_profiles", _R(first=None)),
        ("FROM adaptive_baseline_sessions", _R(first=None)),
        ("FROM assessment_attempts", _R(first=("att_1",), mapping=None)),
    ])
    result = await clone_brain_endpoint(
        BrainCloneRequest(learner_id="lrn_1", tenant_id="t_1"), db=db, auth=_fake_auth()
    )
    assert result["id"] == "bs_new"


@pytest.mark.asyncio
async def test_no_baseline_evidence_is_still_refused(quiet):
    db = _dispatching_db([
        CONSENT_OK,
        PA_GATE,
        PA_BACKFILL,
        ("review_status = 'approved'", _R(mapping=None)),
        ("FROM learner_adaptive_profiles", _R(first=None)),
        ("FROM adaptive_baseline_sessions", _R(first=None)),
        ATTEMPT_NONE,
    ])
    with pytest.raises(HTTPException) as err:
        await clone_brain_endpoint(
            BrainCloneRequest(learner_id="lrn_1", tenant_id="t_1"), db=db, auth=_fake_auth()
        )
    assert err.value.status_code == 403
    assert "Baseline" in err.value.detail


APPROVED_ROW = {"id": "bs_1", "learner_id": "lrn_1", "version": 2, "approval_status": "approved"}
PENDING_ROW = {"id": "bs_2", "learner_id": "lrn_1", "version": 3, "approval_status": "pending_parent_review"}


@pytest.mark.asyncio
async def test_approved_selector_serves_only_teach_gate_passing_revisions(quiet):
    db = _dispatching_db([
        ("approval_status IN ('approved', 'amended')", _R(mapping=APPROVED_ROW)),
        ("FROM brain_states", _R(mapping=PENDING_ROW)),
    ])

    latest = await get_brain_state("lrn_1", db=db, auth=_fake_auth())
    assert latest["approvalStatus"] == "pending_parent_review"  # review surfaces: latest wins

    approved = await get_brain_state("lrn_1", approved=True, db=db, auth=_fake_auth())
    assert approved["approvalStatus"] == "approved"
    assert approved["version"] == 2

    alias = await get_approved_brain_state("lrn_1", db=db, auth=_fake_auth())
    assert alias["approvalStatus"] == "approved"


@pytest.mark.asyncio
async def test_approved_selector_404s_when_only_unapproved_revisions_exist(quiet):
    db = _dispatching_db([
        ("approval_status IN ('approved', 'amended')", _R(mapping=None)),
        ("FROM brain_states", _R(mapping=PENDING_ROW)),
    ])
    with pytest.raises(HTTPException) as err:
        await get_approved_brain_state("lrn_1", db=db, auth=_fake_auth())
    assert err.value.status_code == 404
    with pytest.raises(HTTPException) as err2:
        await get_brain_state("lrn_1", approved=True, db=db, auth=_fake_auth())
    assert err2.value.status_code == 404
