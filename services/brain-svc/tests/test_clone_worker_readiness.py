"""ADR 0014 Decision 7 — canonical readiness recheck for Brain Clone builds.

Pins the contracts added this wave:
  * the worker asks assessment-svc's canonical readiness AFTER the consent
    gate and BEFORE building; canFinalize=false parks the job as
    awaiting_required_inputs with structured, PII-safe blocker CODES;
  * an unreachable/non-200 readiness endpoint fails CLOSED — the job parks
    with `readiness_unavailable`, it never builds blind;
  * a pinned policy_version that drifted from the live policyHash still
    builds under canFinalize=true, but the drift is recorded as an event;
  * POST /api/brain/internal/readiness-recheck is service-token-only (503
    when the token is unconfigured — fail closed), resets parked jobs'
    recheck clock and runs one immediate pass over them;
  * POST /api/brain/clone enforces the SAME consent (403 consent_required)
    and readiness (409 readiness_incomplete + blocker codes) gates, so no
    alternate route bypasses the worker's gates.

Same MagicMock dispatching-db style as tests/test_clone_job_worker.py.
"""
from unittest.mock import MagicMock

import pytest
from fastapi import HTTPException

import brain_svc.routes.brain as brain_module
import brain_svc.services.clone_job_worker as worker_module
from brain_svc.models.schemas import BrainCloneRequest
from brain_svc.routes.brain import clone_brain_endpoint, readiness_recheck
from brain_svc.services.clone_job_worker import (
    process_one_job,
    readiness_blocker_codes,
    recheck_learner_jobs,
)


class _R:
    def __init__(self, first=None, mapping=None, mappings_all=None, rowcount=1):
        self._first = first
        self._mapping = mapping
        self._all = mappings_all if mappings_all is not None else ([] if mapping is None else [mapping])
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
    "id": "bcj_r1",
    "tenant_id": "t_1",
    "learner_id": "lrn_1",
    "profile_revision": 3,
    "retry_count": 0,
    "status": "generating_profile",
    "updated_at": None,
    "policy_version": None,
}

CONSENT_OK = ("FROM consents", _R(first=(1,)))
APPROVED_NONE = ("review_status = 'approved'", _R(mapping=None))


def _events(db):
    return [p for s, p in db.executed if "brain_clone_job_events" in s]


def _patch_readiness(monkeypatch, result):
    async def _fetch(learner_id):
        return result

    # Patch BOTH namespaces: the worker calls its own module global; the
    # clone route imported the name into routes.brain.
    monkeypatch.setattr(worker_module, "fetch_baseline_readiness", _fetch)
    monkeypatch.setattr(brain_module, "fetch_baseline_readiness", _fetch)


@pytest.fixture
def clone_spy(monkeypatch):
    calls = {}

    def _clone(db, request):
        calls["request"] = request
        return calls.get("result", {"id": "bs_new", "version": 1})

    import brain_svc.services.clone_pipeline as pipeline

    monkeypatch.setattr(pipeline, "clone_brain", _clone)
    return calls


# ── worker: readiness gate ───────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_readiness_false_parks_with_blocker_codes(monkeypatch, clone_spy):
    _patch_readiness(monkeypatch, {
        "canFinalize": False,
        "policyHash": "sha256:live",
        "blockers": [
            {"code": "teacher_assessment_not_canonically_completed", "requirementId": "req_1"},
            {"code": "relationship_suspended", "requirementId": "req_2"},
        ],
    })
    db = _db([CONSENT_OK])
    outcome = await process_one_job(db, dict(JOB))
    assert outcome == "awaiting_required_inputs"
    assert "request" not in clone_spy  # never built
    events = _events(db)
    assert len(events) == 1
    # Structured CODES only — namespaced, no member names, no narratives.
    assert events[0]["failure"] == (
        "readiness:teacher_assessment_not_canonically_completed;"
        "readiness:relationship_suspended"
    )
    assert "readiness:teacher_assessment_not_canonically_completed" in events[0]["explanation"]


@pytest.mark.asyncio
async def test_readiness_unreachable_fails_closed(monkeypatch, clone_spy):
    _patch_readiness(monkeypatch, None)
    db = _db([CONSENT_OK])
    outcome = await process_one_job(db, dict(JOB))
    assert outcome == "awaiting_required_inputs"
    assert "request" not in clone_spy  # fail closed: no blind build
    events = _events(db)
    assert events[0]["failure"] == "readiness_unavailable"


@pytest.mark.asyncio
async def test_readiness_true_builds(monkeypatch, clone_spy):
    _patch_readiness(monkeypatch, {"canFinalize": True, "policyHash": "sha256:live", "blockers": []})
    db = _db([CONSENT_OK, APPROVED_NONE])
    outcome = await process_one_job(db, dict(JOB))
    assert outcome == "review_required"
    assert "request" in clone_spy


@pytest.mark.asyncio
async def test_policy_drift_is_evented_but_builds(monkeypatch, clone_spy):
    _patch_readiness(monkeypatch, {"canFinalize": True, "policyHash": "sha256:NEW", "blockers": []})
    job = {**JOB, "policy_version": "sha256:OLD"}
    db = _db([CONSENT_OK, APPROVED_NONE])
    outcome = await process_one_job(db, job)
    assert outcome == "review_required"
    drift_events = [e for e in _events(db) if "drift" in (e["explanation"] or "")]
    assert len(drift_events) == 1
    assert "sha256:OLD" in drift_events[0]["explanation"]
    assert "sha256:NEW" in drift_events[0]["explanation"]


@pytest.mark.asyncio
async def test_matching_pinned_policy_produces_no_drift_event(monkeypatch, clone_spy):
    _patch_readiness(monkeypatch, {"canFinalize": True, "policyHash": "sha256:SAME", "blockers": []})
    job = {**JOB, "policy_version": "sha256:SAME"}
    db = _db([CONSENT_OK, APPROVED_NONE])
    assert await process_one_job(db, job) == "review_required"
    assert not [e for e in _events(db) if "drift" in (e["explanation"] or "")]


def test_blocker_codes_are_pii_safe_and_never_empty():
    codes = readiness_blocker_codes({
        "blockers": [{"code": "parent_assessment_missing"}, {"notACode": True}],
    })
    assert codes == ["readiness:parent_assessment_missing"]
    assert readiness_blocker_codes({"blockers": []}) == ["readiness:not_finalizable"]
    assert readiness_blocker_codes({}) == ["readiness:not_finalizable"]


# ── recheck_learner_jobs (the event-driven un-parker) ────────────────────────

@pytest.mark.asyncio
async def test_recheck_resets_and_processes_parked_jobs(monkeypatch, clone_spy):
    _patch_readiness(monkeypatch, {"canFinalize": True, "policyHash": "sha256:live", "blockers": []})
    parked = {**JOB, "status": "awaiting_required_inputs"}
    db = _db([
        ("WHERE learner_id = :lid AND status = 'awaiting_required_inputs' ORDER BY created_at",
         _R(mappings_all=[dict(parked)])),
        CONSENT_OK,
        APPROVED_NONE,
    ])
    n = await recheck_learner_jobs(db, "lrn_1")
    assert n == 1
    # The reset ran: updated_at=now + retry_count=0 against the parked set.
    resets = [
        (s, p) for s, p in db.executed
        if "UPDATE brain_clone_jobs SET updated_at = :now, retry_count = 0" in s
    ]
    assert len(resets) == 1
    assert resets[0][1]["lid"] == "lrn_1"
    # And the job was actually driven to its next state (built → review).
    assert "request" in clone_spy


@pytest.mark.asyncio
async def test_recheck_with_no_parked_jobs_is_a_zero_noop(monkeypatch, clone_spy):
    _patch_readiness(monkeypatch, {"canFinalize": True, "policyHash": "x", "blockers": []})
    db = _db([
        ("WHERE learner_id = :lid AND status = 'awaiting_required_inputs' ORDER BY created_at",
         _R(mappings_all=[])),
    ])
    assert await recheck_learner_jobs(db, "lrn_1") == 0
    assert "request" not in clone_spy


@pytest.mark.asyncio
async def test_recheck_lost_claim_race_is_skipped(monkeypatch, clone_spy):
    _patch_readiness(monkeypatch, {"canFinalize": True, "policyHash": "x", "blockers": []})
    parked = {**JOB, "status": "awaiting_required_inputs"}
    db = _db([
        ("WHERE learner_id = :lid AND status = 'awaiting_required_inputs' ORDER BY created_at",
         _R(mappings_all=[dict(parked)])),
        ("UPDATE brain_clone_jobs SET status = :status", _R(rowcount=0)),  # claim lost
        ("UPDATE brain_clone_jobs SET", _R(rowcount=0)),
    ])
    assert await recheck_learner_jobs(db, "lrn_1") == 0
    assert "request" not in clone_spy


# ── internal recheck route: auth + behaviour ─────────────────────────────────

@pytest.mark.asyncio
async def test_recheck_route_fails_closed_when_token_unconfigured(monkeypatch):
    monkeypatch.delenv("INTERNAL_SERVICE_TOKEN", raising=False)
    with pytest.raises(HTTPException) as err:
        await readiness_recheck(body={"learnerId": "lrn_1"}, db=MagicMock(), x_service_token="anything")
    assert err.value.status_code == 503


@pytest.mark.asyncio
async def test_recheck_route_rejects_wrong_token(monkeypatch):
    monkeypatch.setenv("INTERNAL_SERVICE_TOKEN", "sekrit")
    for presented in (None, "", "wrong"):
        with pytest.raises(HTTPException) as err:
            await readiness_recheck(body={"learnerId": "lrn_1"}, db=MagicMock(), x_service_token=presented)
        assert err.value.status_code == 401


@pytest.mark.asyncio
async def test_recheck_route_requires_learner_id(monkeypatch):
    monkeypatch.setenv("INTERNAL_SERVICE_TOKEN", "sekrit")
    with pytest.raises(HTTPException) as err:
        await readiness_recheck(body={}, db=MagicMock(), x_service_token="sekrit")
    assert err.value.status_code == 400


@pytest.mark.asyncio
async def test_recheck_route_resets_and_returns_count(monkeypatch):
    monkeypatch.setenv("INTERNAL_SERVICE_TOKEN", "sekrit")
    seen = {}

    async def _spy(db, learner_id):
        seen["learner_id"] = learner_id
        return 2

    monkeypatch.setattr(brain_module, "recheck_learner_jobs", _spy)
    result = await readiness_recheck(
        body={"learnerId": "lrn_9", "tenantId": "t_1", "reason": "consent_granted"},
        db=MagicMock(),
        x_service_token="sekrit",
    )
    assert result == {"rechecked": 2}
    assert seen["learner_id"] == "lrn_9"


@pytest.mark.asyncio
async def test_recheck_route_accepts_outbox_delivery_envelope(monkeypatch):
    """assessment-svc's outbox deliverer posts {eventType, payload:{learnerId}}."""
    monkeypatch.setenv("INTERNAL_SERVICE_TOKEN", "sekrit")
    seen = {}

    async def _spy(db, learner_id):
        seen["learner_id"] = learner_id
        return 1

    monkeypatch.setattr(brain_module, "recheck_learner_jobs", _spy)
    result = await readiness_recheck(
        body={
            "eventType": "baseline.readiness_changed",
            "idempotencyKey": "x",
            "payload": {"learnerId": "lrn_env", "canFinalize": True},
        },
        db=MagicMock(),
        x_service_token="sekrit",
    )
    assert result == {"rechecked": 1}
    assert seen["learner_id"] == "lrn_env"


# ── clone route: consent + readiness gates ───────────────────────────────────

def _fake_auth():
    from types import SimpleNamespace

    return SimpleNamespace(sub="parent_1", role="PARENT", user_id="parent_1", tenant_id="t_1")


@pytest.fixture
def quiet_route(monkeypatch):
    async def _noop_async(*a, **k):
        return None

    monkeypatch.setattr(brain_module, "_verify_parent_access", lambda *a, **k: None)
    monkeypatch.setattr(brain_module, "emit_brain_audit", _noop_async, raising=False)
    monkeypatch.setattr(brain_module, "clone_brain", lambda db, request: {"id": "bs_new", "version": 1})


@pytest.mark.asyncio
async def test_clone_route_403s_without_consent(monkeypatch, quiet_route):
    _patch_readiness(monkeypatch, {"canFinalize": True, "policyHash": "x", "blockers": []})
    db = _db([("FROM consents", _R(first=None))])
    with pytest.raises(HTTPException) as err:
        await clone_brain_endpoint(
            BrainCloneRequest(learner_id="lrn_1", tenant_id="t_1"), db=db, auth=_fake_auth()
        )
    assert err.value.status_code == 403
    assert err.value.detail == "consent_required"


@pytest.mark.asyncio
async def test_clone_route_409s_when_readiness_incomplete(monkeypatch, quiet_route):
    _patch_readiness(monkeypatch, {
        "canFinalize": False,
        "policyHash": "x",
        "blockers": [{"code": "teacher_assessment_not_canonically_completed"}],
    })
    db = _db([CONSENT_OK])
    with pytest.raises(HTTPException) as err:
        await clone_brain_endpoint(
            BrainCloneRequest(learner_id="lrn_1", tenant_id="t_1"), db=db, auth=_fake_auth()
        )
    assert err.value.status_code == 409
    assert err.value.detail["error"] == "readiness_incomplete"
    assert err.value.detail["blockers"] == [
        "readiness:teacher_assessment_not_canonically_completed"
    ]


@pytest.mark.asyncio
async def test_clone_route_409s_fail_closed_when_readiness_unreachable(monkeypatch, quiet_route):
    _patch_readiness(monkeypatch, None)
    db = _db([CONSENT_OK])
    with pytest.raises(HTTPException) as err:
        await clone_brain_endpoint(
            BrainCloneRequest(learner_id="lrn_1", tenant_id="t_1"), db=db, auth=_fake_auth()
        )
    assert err.value.status_code == 409
    assert err.value.detail["code"] == "readiness_unavailable"


@pytest.mark.asyncio
async def test_clone_route_proceeds_when_gates_pass(monkeypatch, quiet_route):
    _patch_readiness(monkeypatch, {"canFinalize": True, "policyHash": "x", "blockers": []})
    db = _db([
        CONSENT_OK,
        ("FROM parent_assessments WHERE learner_id = :lid AND completed_at", _R(first=("pa_1",))),
        ("SELECT * FROM parent_assessments", _R(mapping=None)),
        ("review_status = 'approved'", _R(mapping=None)),
        ("FROM learner_adaptive_profiles", _R(first=("rev_1",))),
        ("FROM assessment_attempts", _R(first=None, mapping=None)),
    ])
    result = await clone_brain_endpoint(
        BrainCloneRequest(learner_id="lrn_1", tenant_id="t_1"), db=db, auth=_fake_auth()
    )
    assert result["id"] == "bs_new"


# ── httpx-level behaviour of fetch_baseline_readiness ────────────────────────

@pytest.mark.asyncio
async def test_fetch_baseline_readiness_returns_none_on_non_200(monkeypatch):
    class _Resp:
        status_code = 503

        def json(self):  # pragma: no cover — not reached on non-200
            return {}

    class _Client:
        def __init__(self, *a, **k): ...

        async def __aenter__(self):
            return self

        async def __aexit__(self, *a):
            return False

        async def get(self, url, headers=None):
            return _Resp()

    monkeypatch.setattr(worker_module.httpx, "AsyncClient", _Client)
    assert await worker_module.fetch_baseline_readiness("lrn_1") is None


@pytest.mark.asyncio
async def test_fetch_baseline_readiness_returns_none_on_connection_error(monkeypatch):
    class _Client:
        def __init__(self, *a, **k): ...

        async def __aenter__(self):
            return self

        async def __aexit__(self, *a):
            return False

        async def get(self, url, headers=None):
            raise RuntimeError("connection refused")

    monkeypatch.setattr(worker_module.httpx, "AsyncClient", _Client)
    assert await worker_module.fetch_baseline_readiness("lrn_1") is None


@pytest.mark.asyncio
async def test_fetch_baseline_readiness_sends_service_token(monkeypatch):
    monkeypatch.setenv("INTERNAL_SERVICE_TOKEN", "sekrit")
    monkeypatch.setenv("ASSESSMENT_SVC_URL", "http://assessment:3012")
    seen = {}

    class _Resp:
        status_code = 200

        def json(self):
            return {"canFinalize": True, "policyHash": "h", "blockers": []}

    class _Client:
        def __init__(self, *a, **k):
            seen["timeout"] = k.get("timeout")

        async def __aenter__(self):
            return self

        async def __aexit__(self, *a):
            return False

        async def get(self, url, headers=None):
            seen["url"] = url
            seen["headers"] = headers
            return _Resp()

    monkeypatch.setattr(worker_module.httpx, "AsyncClient", _Client)
    result = await worker_module.fetch_baseline_readiness("lrn_7")
    assert result == {"canFinalize": True, "policyHash": "h", "blockers": []}
    assert seen["url"] == "http://assessment:3012/api/assessments/baseline/lrn_7/readiness"
    assert seen["headers"]["x-service-token"] == "sekrit"
    assert seen["timeout"] == 5.0
