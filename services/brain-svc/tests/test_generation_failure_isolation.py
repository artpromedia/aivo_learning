"""CC-07 — provider / governed-plane failures cannot mutate Brain state.

Acceptance: "Provider failure cannot mutate Brain incorrectly." For every
failure class the fake ai-svc can produce — socket timeout, gateway 504,
5xx, malformed JSON, truncated stream, budget refusal, contract rejection,
bad internal token, unreachable — this file proves, against a SQL-dispatching
fake session that records EVERY statement:

  * the analysis routes answer a structured error and execute NO
    INSERT/UPDATE/DELETE, never commit, never enqueue an outbox row, never
    emit a SERVED audit (the receipt exists only for served answers);
  * the curriculum pull-standards route builds its own governed scope and
    answers 403 before any request when consent is missing, and 502/503
    without ever reaching its ``UPDATE brain_states`` when the plane fails;
  * a clone JOB whose build raises the governed-plane failure classes is
    requeued with retry_count+1 under the SAME job id, dead-letters as
    ``failed`` after the retry budget with an explanatory event, and never
    inserts a Brain row (duplicate/partial state impossible);
  * a Brain that already exists is refused by ``clone_brain`` without a
    second row or any generation call (duplicate-revision refusal);
  * the adaptive outbox keeps its idempotency (ON CONFLICT DO NOTHING → not
    enqueued twice) and its retry/dead-letter behaviour under delivery
    failures — a generation failure has no outbox side effect at all.
"""

from __future__ import annotations

import json
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace
from unittest.mock import MagicMock

import pytest
from fastapi import HTTPException

import brain_svc.services.clone_job_worker as worker_module
import brain_svc.services.clone_pipeline as pipeline
import brain_svc.services.outbox as outbox
from brain_svc.models.schemas import BrainCloneRequest
from brain_svc.routes.analysis import analyze_regression, generate_brain_summary
from brain_svc.routes.curriculum import CurriculumPullRequest, pull_curriculum_standards
from brain_svc.services import ai_svc_client, curriculum_engine
from brain_svc.services.ai_svc_client import (
    GenerationBudgetRefused,
    GenerationUnavailable,
    generation_scope,
)
from brain_svc.services.clone_job_worker import MAX_RETRIES, run_worker_pass
from tests._governed_fakes import make_learner_scope

LEARNER = "lr_1"
TENANT = "t_1"
PARENT = SimpleNamespace(sub="parent_1", role="PARENT", tenant_id=TENANT)
WRITE_VERBS = ("INSERT", "UPDATE", "DELETE")

FAILURES = [
    ("socket_timeout", 503),
    ("gateway_timeout", 503),
    ("server_error", 503),
    ("malformed_json", 502),
    ("partial_stream", 503),
    ("budget_refusal", 429),
    ("contract_rejected", 502),
    ("bad_token", 502),
    ("unreachable", 503),
]


# ── a SQL-dispatching session that records every statement ───────────────


def _result(first=None, mfirst=None, mall=None):
    res = MagicMock()
    res.first.return_value = first
    res.mappings.return_value.first.return_value = mfirst
    res.mappings.return_value.all.return_value = mall if mall is not None else []
    return res


def _brain_row(approval_status="approved", version=3):
    return {
        "id": f"bs_{LEARNER}",
        "learner_id": LEARNER,
        "version": version,
        "approval_status": approval_status,
        "mastery_levels": json.dumps({"math": 0.5}),
        "disability_signals": json.dumps({}),
        "active_accommodations": json.dumps(["extended time"]),
        "active_tutors": json.dumps(["nova"]),
        "episodic_memory": json.dumps([{"type": "session", "note": "did fractions"}]),
        "sensory_profile": json.dumps({}),
        "iep_profile": json.dumps({}),
        "functioning_level_profile": json.dumps({"level": "STANDARD"}),
        "visual_identity": None,
        "curriculum_alignment": json.dumps({"framework": "CCSS"}),
    }


def _fake_db(*, approval_status="approved", consent=True, regressions=True):
    db = MagicMock()
    db.statements: list[str] = []

    def execute(stmt, params=None):
        sql = " ".join(str(stmt).split())
        db.statements.append(sql)
        p = params or {}
        if "SELECT parent_id FROM learners" in sql:
            return _result(first=("parent_1",))
        if "SELECT tenant_id FROM learners" in sql:
            return _result(first=(TENANT,))
        if "FROM consents" in sql:
            return _result(first=(1,) if consent else None)
        if "FROM brain_states" in sql:
            return _result(mfirst=_brain_row(approval_status))
        if "FROM learners WHERE id" in sql:
            return _result(
                mfirst={
                    "name": "Liam Secret",
                    "grade_level": "3",
                    "communication_mode": "verbal",
                    "diagnoses": ["ADHD"],
                    "curriculum_framework": "CCSS",
                    "curriculum_alignment": json.dumps({"framework": "CCSS", "standards": "CCSS"}),
                    "functioning_level": "STANDARD",
                    "zip_code": "94110",
                    "country": "US",
                }
            )
        if "FROM iep_goals" in sql:
            return _result(mall=[])
        if "FROM causal_analyses" in sql:
            return _result(
                mall=(
                    [
                        {
                            "domain": "math",
                            "mastery_drop": 0.2,
                            "previous_mastery": 0.7,
                            "current_mastery": 0.5,
                            "hypothesis": None,
                        }
                    ]
                    if regressions
                    else []
                )
            )
        if "FROM parent_reported_events" in sql:
            return _result(mall=[])
        assert p is not None
        return _result()

    db.execute.side_effect = execute
    return db


def _assert_no_brain_mutation(db, fake_ai_svc, spy):
    writes = [s for s in db.statements if s.upper().startswith(WRITE_VERBS)]
    assert writes == [], f"a failed generation wrote: {writes}"
    assert db.commit.call_count == 0
    assert spy.calls == [], "a failed generation must never enqueue an outbox row"
    assert not [a for a in fake_ai_svc.audits if a["event_type"] == "BRAIN_GENERATION_SERVED"]


@pytest.fixture
def outbox_spy(monkeypatch):
    spy = SimpleNamespace(calls=[])

    def _enqueue(db, **kwargs):
        spy.calls.append(kwargs)
        return True

    monkeypatch.setattr(outbox, "enqueue_adaptive_event", _enqueue)
    return spy


# ── analysis routes ──────────────────────────────────────────────────────


@pytest.mark.parametrize(("responder", "status"), FAILURES)
@pytest.mark.asyncio
async def test_ai_summary_failure_leaves_no_state_behind(
    fake_ai_svc, outbox_spy, responder, status
):
    fake_ai_svc.responder = getattr(fake_ai_svc, responder)
    db = _fake_db()
    with pytest.raises(HTTPException) as err:
        await generate_brain_summary(LEARNER, db=db, auth=PARENT)
    assert err.value.status_code == status
    assert err.value.detail["retryable"] in (True, False)
    assert len(fake_ai_svc.requests) == 1
    _assert_no_brain_mutation(db, fake_ai_svc, outbox_spy)


@pytest.mark.parametrize(("responder", "status"), FAILURES)
@pytest.mark.asyncio
async def test_regression_analysis_failure_leaves_no_state_behind(
    fake_ai_svc, outbox_spy, responder, status
):
    fake_ai_svc.responder = getattr(fake_ai_svc, responder)
    db = _fake_db()
    with pytest.raises(HTTPException) as err:
        await analyze_regression(LEARNER, db=db, auth=PARENT)
    assert err.value.status_code == status
    assert len(fake_ai_svc.requests) == 1
    _assert_no_brain_mutation(db, fake_ai_svc, outbox_spy)


@pytest.mark.asyncio
async def test_budget_refusal_is_not_retried_by_the_route(fake_ai_svc, outbox_spy):
    fake_ai_svc.responder = fake_ai_svc.budget_refusal
    db = _fake_db()
    for _ in range(3):
        with pytest.raises(HTTPException) as err:
            await generate_brain_summary(LEARNER, db=db, auth=PARENT)
        assert err.value.status_code == 429
        assert err.value.detail["code"] == "quota-exhausted"
        assert err.value.detail["retryable"] is False
    # Three caller attempts → three requests: the ROUTE never retries on its own.
    assert len(fake_ai_svc.requests) == 3
    _assert_no_brain_mutation(db, fake_ai_svc, outbox_spy)


# ── curriculum route (governed scope built by the route itself, CC-07) ────


@pytest.mark.asyncio
async def test_curriculum_pull_without_consent_is_refused_before_any_request(
    fake_ai_svc, outbox_spy, monkeypatch
):
    """The route builds its own GenerationScope (grant -> consent -> readiness)
    BEFORE any outbound call; a missing consent refuses with 403 and the plane
    never sees a request, so nothing can be written."""

    async def _codes(**kwargs):
        return {"ccss.math.3.oa.a.1"}

    monkeypatch.setattr(curriculum_engine, "fetch_valid_codes", _codes)
    db = _fake_db(consent=False)
    with pytest.raises(HTTPException) as err:
        await pull_curriculum_standards(
            LEARNER, CurriculumPullRequest(subject="math"), db=db, auth=PARENT
        )
    assert err.value.status_code == 403
    assert fake_ai_svc.requests == []
    assert not any("UPDATE brain_states" in s for s in db.statements)
    _assert_no_brain_mutation(db, fake_ai_svc, outbox_spy)


@pytest.mark.asyncio
async def test_curriculum_pull_builds_governed_scope_and_failing_plane_never_writes(
    fake_ai_svc, outbox_spy, monkeypatch
):
    """With consent and readiness the route reaches ai-svc under the closed
    ``curriculum_scaffold`` purpose (versioned prompt identity on the wire);
    a malformed answer is a 502 and still writes nothing."""

    async def _codes(**kwargs):
        return {"ccss.math.3.oa.a.1"}

    monkeypatch.setattr(curriculum_engine, "fetch_valid_codes", _codes)
    fake_ai_svc.responder = fake_ai_svc.malformed_json
    db = _fake_db()
    with pytest.raises(HTTPException) as err:
        await pull_curriculum_standards(
            LEARNER, CurriculumPullRequest(subject="math"), db=db, auth=PARENT
        )
    assert err.value.status_code == 502
    assert len(fake_ai_svc.requests) == 1
    body = fake_ai_svc.requests[0]["body"]
    assert body["prompt_version"] == ai_svc_client.PURPOSES["curriculum_scaffold"]
    assert body["learner_id"] == LEARNER
    assert not any("UPDATE brain_states" in s for s in db.statements)
    _assert_no_brain_mutation(db, fake_ai_svc, outbox_spy)


@pytest.mark.parametrize(("responder", "status"), FAILURES)
@pytest.mark.asyncio
async def test_curriculum_pull_with_scope_and_failing_plane_never_writes(
    fake_ai_svc, outbox_spy, monkeypatch, responder, status
):
    async def _codes(**kwargs):
        return {"ccss.math.3.oa.a.1"}

    monkeypatch.setattr(curriculum_engine, "fetch_valid_codes", _codes)
    fake_ai_svc.responder = getattr(fake_ai_svc, responder)
    db = _fake_db()
    with (
        generation_scope(make_learner_scope(purpose="curriculum_scaffold")),
        pytest.raises(HTTPException) as err,
    ):
        await pull_curriculum_standards(
            LEARNER, CurriculumPullRequest(subject="math"), db=db, auth=PARENT
        )
    assert err.value.status_code == 502
    assert len(fake_ai_svc.requests) == 1
    assert not any("UPDATE brain_states" in s for s in db.statements)
    _assert_no_brain_mutation(db, fake_ai_svc, outbox_spy)


# ── clone job worker: failure → retry/dead-letter under the same job id ──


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


def _job_db(handlers):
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


def _iso_ago(seconds: int) -> str:
    return (datetime.now(UTC) - timedelta(seconds=seconds)).isoformat()


JOB = {
    "id": "bcj_1",
    "tenant_id": TENANT,
    "learner_id": LEARNER,
    "profile_revision": 3,
    "retry_count": 0,
    "status": "queued",
    "updated_at": None,
}


@pytest.fixture(autouse=True)
def _readiness_ok(monkeypatch):
    async def _ready(learner_id):
        return {"canFinalize": True, "policyHash": "sha256:live", "blockers": []}

    monkeypatch.setattr(worker_module, "fetch_baseline_readiness", _ready)


@pytest.mark.parametrize(
    "failure",
    [
        GenerationUnavailable("timeout", "ai-svc did not answer"),
        GenerationUnavailable("http_5xx", "HTTP 503", status=503),
        GenerationUnavailable("malformed_response", "junk"),
        GenerationUnavailable("transport_error", "cut off"),
        GenerationBudgetRefused(TENANT, "budget exhausted", {}),
    ],
)
@pytest.mark.asyncio
async def test_job_build_failure_requeues_same_job_then_dead_letters(monkeypatch, failure):
    def _boom(db, request):
        raise failure

    monkeypatch.setattr(pipeline, "clone_brain", _boom)
    monkeypatch.setattr(pipeline, "rebuild_brain_from_new_evidence", _boom)

    db = _job_db(
        [
            ("FROM brain_clone_jobs WHERE status IN", lambda: _R(mappings_all=[dict(JOB)])),
            ("FROM consents", _R(first=(1,))),
            ("review_status = 'approved'", _R(mapping=None)),
        ]
    )
    stats = await run_worker_pass(db)
    assert stats["claimed"] == 1 and stats["requeued"] == 1 and stats["failed"] == 0
    requeues = [
        (sql, p)
        for sql, p in db.executed
        if sql.startswith("UPDATE brain_clone_jobs") and p and p.get("status") == "queued"
    ]
    assert len(requeues) == 1
    assert requeues[0][1]["id"] == "bcj_1"  # SAME job id — never a new job
    assert requeues[0][1]["retry_count"] == 1
    assert requeues[0][1]["expected"] == "generating_profile"  # optimistic transition
    assert not any(sql.startswith("INSERT INTO brain_states") for sql, _ in db.executed)
    events = [p for sql, p in db.executed if "INSERT INTO brain_clone_job_events" in sql]
    assert any(e["status"] == "queued" and e["failure"] for e in events)

    # Retry budget exhausted → dead-letter as failed, still the same job id.
    exhausted = {**JOB, "retry_count": MAX_RETRIES, "updated_at": _iso_ago(100_000)}
    db2 = _job_db(
        [
            ("FROM brain_clone_jobs WHERE status IN", lambda: _R(mappings_all=[dict(exhausted)])),
            ("FROM consents", _R(first=(1,))),
            ("review_status = 'approved'", _R(mapping=None)),
        ]
    )
    stats2 = await run_worker_pass(db2)
    assert stats2["failed"] == 1
    dead = [
        p
        for sql, p in db2.executed
        if sql.startswith("UPDATE brain_clone_jobs") and p and p.get("status") == "failed"
    ]
    assert dead and dead[0]["id"] == "bcj_1"
    assert dead[0]["failure_code"] == "max_retries_exceeded"
    assert not any(sql.startswith("INSERT INTO brain_states") for sql, _ in db2.executed)


def test_existing_brain_is_refused_without_generation_or_a_second_row(monkeypatch):
    def _explode(*args, **kwargs):
        raise AssertionError("clone must not generate")

    monkeypatch.setattr(ai_svc_client, "generate", _explode)
    monkeypatch.setattr(ai_svc_client, "_make_client", _explode)
    db = _job_db([("SELECT id FROM brain_states WHERE learner_id", _R(first=("bs_existing",)))])
    out = pipeline.clone_brain(db, BrainCloneRequest(learner_id=LEARNER, tenant_id=TENANT))
    assert out == {"error": "Brain state already exists", "brain_state_id": "bs_existing"}
    assert not any(sql.startswith("INSERT") for sql, _ in db.executed)
    assert db.commit.call_count == 0


# ── adaptive outbox: idempotent enqueue, bounded retry, no generation coupling


def test_outbox_enqueue_is_idempotent_on_conflict():
    db = MagicMock()
    db.execute.return_value.first.return_value = None  # ON CONFLICT DO NOTHING → no row
    assert (
        outbox.enqueue_adaptive_event(
            db,
            event_type="regression_signal",
            payload={"domain": "math"},
            audience="recommendation-svc",
            target_path="/api/recommendations/signals",
            idempotency_key="brain:lr_1:math:v3",
        )
        is False
    )
    sql = " ".join(str(db.execute.call_args[0][0]).split())
    assert "ON CONFLICT (idempotency_key) DO NOTHING" in sql
    assert db.execute.call_args[0][1]["idempotency_key"] == "brain:lr_1:math:v3"


@pytest.mark.asyncio
async def test_outbox_delivery_failure_retries_then_dead_letters(monkeypatch):
    row = {
        "id": 7,
        "tenant_id": TENANT,
        "learner_id": LEARNER,
        "event_type": "regression_signal",
        "payload": {"domain": "math"},
        "audience": "recommendation-svc",
        "target_path": "/api/recommendations/signals",
        "correlation_id": None,
        "causation_id": None,
        "idempotency_key": "k1",
        "attempts": 0,
        "max_attempts": 5,
    }
    monkeypatch.setattr(
        outbox, "drain_once_sync", lambda db, n: {"claimed": 1, "rows": [dict(row)]}
    )

    async def _deliver_503(r):
        return False, "http_503: unavailable", True

    monkeypatch.setattr(outbox, "_deliver_row", _deliver_503)
    db = MagicMock()
    stats = await outbox.drain_adaptive_outbox_once(lambda: db)
    assert stats == {"claimed": 1, "delivered": 0, "retried": 1, "dead_lettered": 0}
    update = db.execute.call_args[0][1]
    assert update["status"] == "failed" and update["attempts"] == 1

    async def _deliver_400(r):
        return False, "http_400: bad payload", False

    monkeypatch.setattr(outbox, "_deliver_row", _deliver_400)
    db2 = MagicMock()
    stats2 = await outbox.drain_adaptive_outbox_once(lambda: db2)
    assert stats2["dead_lettered"] == 1
    assert db2.execute.call_args[0][1]["status"] == "dead_letter"
