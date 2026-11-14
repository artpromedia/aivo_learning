"""SG11 — durable pacing application receipts, real Postgres (migration 0406).

"The curriculum event answered 2xx" and "pacing was applied for every
learner the assignment governs" are different facts. These tests pin the
difference against the migrated schema:

  * accepting an event writes a ``pending`` receipt in the event's own
    transaction — never ``applied``;
  * ``applied`` is reached only when every learner's refresh committed;
  * a failed refresh, a dropped background task (pod restart) and a
    replayed delivery all leave / find an honest ``pending`` and RESUME the
    remainder instead of answering as if the fan-out had finished;
  * ``failed`` after the attempt budget, still recoverable;
  * a scheduled assignment waits for its effective date and re-resolves the
    learner fan-out at activation;
  * superseded / ended assignments halt their receipts; a published event
    delivered after its assignment's ``ended`` event is stale and pins
    nothing.

Evidence level: DB-contract. The per-learner refresh is a controllable
stand-in here (the real refresh is covered by test_bx08_lifecycle_realdb);
no real outbox drain worker, broker or deployed service is exercised.

Skips without a database (AIVO_TEST_DATABASE_URL / DATABASE_URL).
"""

from __future__ import annotations

import asyncio
import os
import uuid
from datetime import UTC, datetime, timedelta

import pytest

DB_URL = os.environ.get("AIVO_TEST_DATABASE_URL") or os.environ.get("DATABASE_URL") or ""
if DB_URL.startswith("postgres://"):
    DB_URL = "postgresql://" + DB_URL[len("postgres://") :]

pytestmark = pytest.mark.skipif(not DB_URL, reason="no test database configured")

if DB_URL:
    from sqlalchemy import create_engine, text
    from sqlalchemy.orm import sessionmaker

    from brain_svc.services import pacing_receipts as receipts
    from brain_svc.services.curriculum_event_worker import apply_curriculum_event

    engine = create_engine(DB_URL)
    SessionLocal = sessionmaker(bind=engine, autoflush=False)

LEARNERS = ("l1", "l2", "l3")


def _today() -> str:
    return datetime.now(UTC).date().isoformat()


@pytest.fixture()
def ids():
    """Tenant + school + classroom with three enrolled learners (each with an
    ACTIVE math plan) + a published version."""
    ids = {
        k: str(uuid.uuid4())
        for k in ("tenant", "school", "classroom", "empty_classroom", "parent", "source", "version")
    }
    for learner in LEARNERS:
        ids[learner] = str(uuid.uuid4())
        ids[f"{learner}_user"] = str(uuid.uuid4())
        ids[f"{learner}_plan"] = str(uuid.uuid4())
    db = SessionLocal()
    try:
        db.execute(text("INSERT INTO tenants (id, name) VALUES (:id, 'sg11-receipts')"), {"id": ids["tenant"]})
        db.execute(
            text("INSERT INTO schools (id, tenant_id, name) VALUES (:id, :tid, 'SG11 School')"),
            {"id": ids["school"], "tid": ids["tenant"]},
        )
        for key in ("classroom", "empty_classroom"):
            db.execute(
                text(
                    """INSERT INTO classrooms (id, school_id, tenant_id, name, grade_level)
                       VALUES (:id, :sid, :tid, :name, '4')"""
                ),
                {"id": ids[key], "sid": ids["school"], "tid": ids["tenant"], "name": key},
            )
        db.execute(
            text(
                """INSERT INTO users (id, tenant_id, email, name, role)
                   VALUES (:id, :tid, :email, 'SG11 Parent', 'PARENT')"""
            ),
            {"id": ids["parent"], "tid": ids["tenant"], "email": f"sg11-{ids['parent']}@test.local"},
        )
        for learner in LEARNERS:
            db.execute(
                text(
                    """INSERT INTO users (id, tenant_id, email, name, role)
                       VALUES (:id, :tid, :email, 'SG11 Learner', 'LEARNER')"""
                ),
                {
                    "id": ids[f"{learner}_user"],
                    "tid": ids["tenant"],
                    "email": f"sg11-{ids[f'{learner}_user']}@test.local",
                },
            )
            db.execute(
                text(
                    """INSERT INTO learners
                           (id, tenant_id, user_id, parent_id, name, grade_level,
                            school_id, affiliation_status)
                       VALUES (:id, :tid, :uid, :pid, :name, '4', :sid, 'confirmed')"""
                ),
                {
                    "id": ids[learner],
                    "tid": ids["tenant"],
                    "uid": ids[f"{learner}_user"],
                    "pid": ids["parent"],
                    "name": f"SG11 {learner}",
                    "sid": ids["school"],
                },
            )
            db.execute(
                text(
                    """INSERT INTO learner_pacing_plans
                           (id, tenant_id, learner_id, subject, status, plan_start)
                       VALUES (:id, :tid, :lid, 'math', 'active', '2026-08-24')"""
                ),
                {"id": ids[f"{learner}_plan"], "tid": ids["tenant"], "lid": ids[learner]},
            )
            db.execute(
                text("INSERT INTO classroom_enrollments (classroom_id, learner_id) VALUES (:cid, :lid)"),
                {"cid": ids["classroom"], "lid": ids[learner]},
            )
        db.execute(
            text(
                """INSERT INTO curriculum_sources
                       (id, tenant_id, authority_type, authority_name, source_type, verification_status)
                   VALUES (:id, :tid, 'school', 'SG11 School', 'upload', 'verified')"""
            ),
            {"id": ids["source"], "tid": ids["tenant"]},
        )
        db.execute(
            text(
                """INSERT INTO curriculum_versions
                       (id, tenant_id, source_id, title, subject, term_count, status,
                        version_number, provenance, created_by)
                   VALUES (:id, :tid, :src, 'Grade 4 Math', 'math', 4, 'PUBLISHED', 1, '{}', :actor)"""
            ),
            {"id": ids["version"], "tid": ids["tenant"], "src": ids["source"], "actor": ids["parent"]},
        )
        db.commit()
        yield ids
    finally:
        db.rollback()
        for sql, param in [
            ("DELETE FROM pacing_application_receipts WHERE tenant_id = :id", "tenant"),
            ("DELETE FROM pacing_curriculum_event_log WHERE tenant_id = :id", "tenant"),
            ("DELETE FROM learner_pacing_plans WHERE tenant_id = :id", "tenant"),
            ("DELETE FROM curriculum_assignments WHERE tenant_id = :id", "tenant"),
            ("DELETE FROM curriculum_versions WHERE tenant_id = :id", "tenant"),
            ("DELETE FROM curriculum_sources WHERE tenant_id = :id", "tenant"),
            ("DELETE FROM classroom_enrollments WHERE classroom_id = :id", "classroom"),
            ("DELETE FROM classrooms WHERE tenant_id = :id", "tenant"),
            ("DELETE FROM learners WHERE tenant_id = :id", "tenant"),
            ("DELETE FROM users WHERE tenant_id = :id", "tenant"),
            ("DELETE FROM schools WHERE id = :id", "school"),
            ("DELETE FROM tenants WHERE id = :id", "tenant"),
        ]:
            db.execute(text(sql), {"id": ids[param]})
        db.commit()
        db.close()


def _assignment(ids, *, scope: str, effective_from: str) -> str:
    """A real curriculum_assignments row (pacing plans FK onto it)."""
    aid = str(uuid.uuid4())
    db = SessionLocal()
    try:
        db.execute(
            text(
                """INSERT INTO curriculum_assignments
                       (id, curriculum_version_id, tenant_id, scope_type, scope_id,
                        subject, effective_from, precedence, status, assigned_by)
                   VALUES (:id, :vid, :tid, 'CLASSROOM', :sid, 'math',
                           CAST(:eff AS date), 0, 'active', :actor)"""
            ),
            {
                "id": aid,
                "vid": ids["version"],
                "tid": ids["tenant"],
                "sid": ids[scope],
                "eff": effective_from,
                "actor": ids["parent"],
            },
        )
        db.commit()
    finally:
        db.close()
    return aid


def _payload(ids, *, assignment=None, scope="classroom", effective_from=None) -> dict:
    return {
        "assignmentId": assignment
        or _assignment(ids, scope=scope, effective_from=effective_from or _today()),
        "curriculumVersionId": ids["version"],
        "tenantId": ids["tenant"],
        "scopeType": "CLASSROOM",
        "scopeId": ids[scope],
        "subject": "math",
        "authorityLevel": "school",
        "effectiveFrom": effective_from or _today(),
    }


def _accept(ids, payload=None, *, event_type="curriculum.assignment.published", key=None) -> tuple[dict, str]:
    payload = payload or _payload(ids)
    key = key or f"sg11|{event_type}|{payload['assignmentId']}"
    db = SessionLocal()
    try:
        outcome = apply_curriculum_event(db, event_type=event_type, payload=payload, idempotency_key=key)
        db.commit()
        return outcome, key
    finally:
        db.close()


def _receipt(key: str) -> dict:
    db = SessionLocal()
    try:
        return receipts.receipt_view(receipts.load_receipt_by_key(db, key))
    finally:
        db.close()


def _expire_lease(receipt_id: str) -> None:
    db = SessionLocal()
    try:
        db.execute(
            text(
                """UPDATE pacing_application_receipts
                   SET lease_until = NOW() - interval '1 minute' WHERE id = :id"""
            ),
            {"id": receipt_id},
        )
        db.commit()
    finally:
        db.close()


def _refresher(plan: dict[str, str] | None = None, calls: list | None = None):
    """A controllable batch refresh: ``plan`` maps learner id → outcome
    (default ``applied``); a learner mapped to ``failed`` rolls back."""

    async def _refresh(_factory, learner_ids, *, outcomes=None, **_kw):
        agg = dict.fromkeys(
            ("learners", "refreshed", "created", "relaid", "unchanged", "skipped", "failed", "deferred"), 0
        )
        agg["learners"] = len(learner_ids)
        for lid in learner_ids:
            if calls is not None:
                calls.append(lid)
            outcome = (plan or {}).get(lid, "applied")
            if outcomes is not None:
                outcomes[lid] = outcome
            agg["failed" if outcome == "failed" else "skipped" if outcome == "skipped" else "created"] += 1
        return agg

    return _refresh


def _advance(receipt_id, refresh, **kw):
    return asyncio.run(receipts.advance_receipt(SessionLocal, receipt_id, refresh=refresh, **kw))


# ----------------------------------------------------------------------------
# accepted is not applied
# ----------------------------------------------------------------------------


def test_accepting_the_event_records_pending_not_applied(ids):
    outcome, key = _accept(ids)
    assert outcome["replayed"] is False
    assert outcome["affectedLearners"] == 3
    assert outcome["pacingReceipt"]["status"] == "pending"
    view = _receipt(key)
    assert view["status"] == "pending"
    assert view["detail"] == "fan_out_in_progress"
    assert view["appliedAt"] is None
    assert view["learners"] == {"total": 3, "applied": 0, "skipped": 0, "failed": 0, "pending": 3}
    # The event IS accepted (the 2xx the outbox drain sees) …
    db = SessionLocal()
    try:
        logged = db.execute(
            text("SELECT count(*) FROM pacing_curriculum_event_log WHERE idempotency_key = :k"), {"k": key}
        ).scalar()
    finally:
        db.close()
    assert logged == 1  # … and that alone never reads as "pacing applied".


def test_applied_only_when_every_learner_refresh_committed(ids):
    _, key = _accept(ids)
    rid = _receipt(key)["receiptId"]
    out = _advance(rid, _refresher(), takeover=True)
    assert out["receipt"]["status"] == "applied"
    assert out["receipt"]["appliedAt"] is not None
    assert out["receipt"]["learners"] == {"total": 3, "applied": 3, "skipped": 0, "failed": 0, "pending": 0}
    # A closed receipt is not advanced again.
    assert _advance(rid, _refresher()) is None


def test_skipped_learners_are_counted_apart_from_applied(ids):
    _, key = _accept(ids)
    rid = _receipt(key)["receiptId"]
    out = _advance(rid, _refresher({ids["l2"]: "skipped"}), takeover=True)
    assert out["receipt"]["status"] == "applied"
    assert out["receipt"]["learners"]["applied"] == 2
    assert out["receipt"]["learners"]["skipped"] == 1


def test_a_scope_with_no_learners_is_applied_with_an_explicit_reason(ids):
    outcome, key = _accept(ids, _payload(ids, scope="empty_classroom"))
    assert outcome["affectedLearners"] == 0
    view = _receipt(key)
    assert view["status"] == "applied"
    assert view["detail"] == "no_affected_learners"
    assert view["learners"]["total"] == 0


def test_the_table_refuses_applied_with_learners_still_pending(ids):
    _, key = _accept(ids)
    rid = _receipt(key)["receiptId"]
    db = SessionLocal()
    try:
        with pytest.raises(Exception, match="pacing_application_receipts_applied_check"):
            db.execute(
                text(
                    """UPDATE pacing_application_receipts
                       SET status = 'applied', applied_at = NOW() WHERE id = :id"""
                ),
                {"id": rid},
            )
    finally:
        db.rollback()
        db.close()


# ----------------------------------------------------------------------------
# failure, restart, replay, reconciliation
# ----------------------------------------------------------------------------


def test_a_failed_learner_stays_pending_and_only_they_are_retried(ids):
    _, key = _accept(ids)
    rid = _receipt(key)["receiptId"]
    out = _advance(rid, _refresher({ids["l2"]: "failed"}), takeover=True)
    assert out["receipt"]["status"] == "pending"
    assert out["receipt"]["detail"] == "refresh_failed_retrying"
    assert out["receipt"]["learners"] == {"total": 3, "applied": 2, "skipped": 0, "failed": 1, "pending": 1}
    assert out["receipt"]["attempts"] == 1
    calls: list[str] = []
    again = _advance(rid, _refresher(calls=calls))
    assert calls == [ids["l2"]], "the learners whose refresh committed are not refreshed again"
    assert again["receipt"]["status"] == "applied"
    assert again["receipt"]["learners"]["applied"] == 3


def test_failed_after_the_attempt_budget_and_still_recoverable(ids, monkeypatch):
    monkeypatch.setenv("BRAIN_PACING_RECEIPT_MAX_ATTEMPTS", "2")
    _, key = _accept(ids)
    rid = _receipt(key)["receiptId"]
    broken = _refresher({ids["l1"]: "failed"})
    assert _advance(rid, broken, takeover=True)["receipt"]["status"] == "pending"
    failed = _advance(rid, broken)
    assert failed["receipt"]["status"] == "failed"
    assert failed["receipt"]["detail"] == "refresh_failed"
    assert failed["receipt"]["appliedAt"] is None
    # Reconciliation keeps retrying a failed receipt; success closes it.
    totals = asyncio.run(receipts.reconcile_receipts(SessionLocal, refresh=_refresher()))
    assert totals["applied"] >= 1
    assert _receipt(key)["status"] == "applied"


def test_a_batch_that_raises_marks_nothing_applied(ids):
    _, key = _accept(ids)
    rid = _receipt(key)["receiptId"]

    async def _boom(*_a, **_k):
        raise RuntimeError("engine gone")

    out = _advance(rid, _boom, takeover=True)
    assert out["receipt"]["status"] == "pending"
    assert out["receipt"]["learners"]["pending"] == 3
    assert out["receipt"]["learners"]["applied"] == 0


def test_a_batch_runner_that_reports_no_outcomes_proves_nothing(ids):
    _, key = _accept(ids)
    rid = _receipt(key)["receiptId"]

    async def _silent(_factory, learner_ids, **_kw):
        return {"learners": len(learner_ids), "created": len(learner_ids)}

    out = _advance(rid, _silent, takeover=True)
    assert out["receipt"]["status"] == "pending"
    assert out["receipt"]["learners"]["pending"] == 3


def test_a_dropped_background_task_is_resumed_by_reconciliation(ids):
    """Pod restart: the request refreshed one learner, the in-memory task
    for the other two never ran. The receipt says so, and reconciliation —
    not a hopeful 2xx — finishes the job once the dead worker's lease ends."""
    _, key = _accept(ids)
    rid = _receipt(key)["receiptId"]
    first = _advance(rid, _refresher(), limit=1, takeover=True)
    assert first["receipt"]["status"] == "pending"
    assert first["receipt"]["learners"]["pending"] == 2
    assert first["refresh"]["deferred"] == 2
    calls: list[str] = []
    totals = asyncio.run(receipts.reconcile_receipts(SessionLocal, refresh=_refresher(calls=calls)))
    assert sorted(calls) == sorted([ids["l2"], ids["l3"]])
    assert totals["applied"] >= 1
    assert _receipt(key)["status"] == "applied"
    # Idempotent: nothing open, nothing done.
    calls.clear()
    asyncio.run(receipts.reconcile_receipts(SessionLocal, refresh=_refresher(calls=calls)))
    assert calls == []


def test_a_live_lease_keeps_a_second_worker_off_the_same_receipt(ids):
    _, key = _accept(ids)
    rid = _receipt(key)["receiptId"]
    # The accepting request holds the lease it took at accept time.
    assert _advance(rid, _refresher()) is None
    assert _receipt(key)["learners"]["pending"] == 3
    _expire_lease(rid)  # that worker died
    assert _advance(rid, _refresher())["receipt"]["status"] == "applied"


def test_folding_the_same_batch_twice_never_double_counts(ids):
    _, key = _accept(ids)
    rid = _receipt(key)["receiptId"]
    outcomes = {ids["l1"]: "applied", ids["l2"]: "applied"}
    for _ in range(2):
        db = SessionLocal()
        try:
            view = receipts.record_progress(db, rid, outcomes)
            db.commit()
        finally:
            db.close()
    assert view["learners"] == {"total": 3, "applied": 2, "skipped": 0, "failed": 0, "pending": 1}
    assert view["status"] == "pending"


# ----------------------------------------------------------------------------
# effective time, supersession, stale events
# ----------------------------------------------------------------------------


def test_a_scheduled_assignment_waits_for_its_effective_date_then_re_resolves_learners(ids):
    future = (datetime.now(UTC).date() + timedelta(days=10)).isoformat()
    outcome, key = _accept(
        ids, _payload(ids, effective_from=future), event_type="curriculum.assignment.scheduled"
    )
    assert outcome["pacingReceipt"] == {
        "receiptId": outcome["pacingReceipt"]["receiptId"],
        "status": "pending",
        "detail": "awaiting_effective_date",
    }
    rid = outcome["pacingReceipt"]["receiptId"]
    calls: list[str] = []
    # Before the date: reconciliation does not touch it, and a direct
    # advance refuses to apply it.
    asyncio.run(receipts.reconcile_receipts(SessionLocal, refresh=_refresher(calls=calls)))
    early = _advance(rid, _refresher(calls=calls))
    assert calls == []
    assert early["receipt"]["status"] == "pending"
    assert early["receipt"]["detail"] == "awaiting_effective_date"
    # Enrollment changes before activation: l3 leaves the class.
    db = SessionLocal()
    try:
        db.execute(
            text(
                """UPDATE classroom_enrollments SET removed_at = NOW()
                   WHERE classroom_id = :cid AND learner_id = :lid"""
            ),
            {"cid": ids["classroom"], "lid": ids["l3"]},
        )
        db.commit()
    finally:
        db.close()
    asyncio.run(receipts.reconcile_receipts(SessionLocal, refresh=_refresher(calls=calls), today=future))
    assert sorted(calls) == sorted([ids["l1"], ids["l2"]]), "the fan-out is re-resolved at activation"
    view = _receipt(key)
    assert view["status"] == "applied"
    assert view["learners"]["total"] == 2


@pytest.mark.parametrize(
    ("event_type", "detail"),
    [
        ("curriculum.assignment.superseded", "assignment_superseded"),
        ("curriculum.assignment.ended", "assignment_ended"),
    ],
)
def test_superseding_or_ending_the_assignment_halts_its_receipt(ids, event_type, detail):
    payload = _payload(ids)
    _, key = _accept(ids, payload)
    rid = _receipt(key)["receiptId"]
    outcome, _ = _accept(ids, payload, event_type=event_type)
    assert outcome["receiptsSuperseded"] == 1
    view = _receipt(key)
    assert view["status"] == "superseded"
    assert view["detail"] == detail
    assert view["learners"]["pending"] == 0
    assert view["appliedAt"] is None
    _expire_lease(rid)
    calls: list[str] = []
    assert _advance(rid, _refresher(calls=calls)) is None
    assert calls == []


def test_a_published_event_delivered_after_its_ended_event_is_stale_and_pins_nothing(ids):
    payload = _payload(ids)
    _accept(ids, payload, event_type="curriculum.assignment.ended")
    outcome, key = _accept(ids, payload)
    assert outcome["stale"] is True
    assert outcome["plansPinned"] == 0 and outcome["affectedLearners"] == 0
    view = _receipt(key)
    assert view["status"] == "superseded"
    assert view["detail"] == "stale_event_after_end"
    db = SessionLocal()
    try:
        pinned = db.execute(
            text(
                """SELECT count(*) FROM learner_pacing_plans
                   WHERE curriculum_assignment_id = CAST(:aid AS uuid)"""
            ),
            {"aid": payload["assignmentId"]},
        ).scalar()
    finally:
        db.close()
    assert pinned == 0, "no plan is re-pinned onto an assignment that already ended"


def test_replaying_the_accept_does_not_reset_the_receipt(ids):
    payload = _payload(ids)
    _, key = _accept(ids, payload)
    rid = _receipt(key)["receiptId"]
    _advance(rid, _refresher(), takeover=True)
    replay, _ = _accept(ids, payload, key=key)
    assert replay["replayed"] is True
    assert _receipt(key)["status"] == "applied"
    assert _receipt(key)["receiptId"] == rid


# ----------------------------------------------------------------------------
# the route: a replay resumes an unfinished fan-out
# ----------------------------------------------------------------------------


class _Auth:
    def __init__(self, role: str = "service"):
        self.role = role
        self.sub = self.user_id = "sg11"
        self.tenant_id = None


@pytest.fixture()
def route(monkeypatch):
    import brain_svc.routes.pacing as pacing_routes

    async def _noop(**_kwargs):
        return None

    monkeypatch.setattr(pacing_routes, "emit_brain_audit", _noop)
    # The pod "dies" before any background continuation runs.
    monkeypatch.setattr(pacing_routes, "schedule_receipt_advance", lambda *_a, **_k: False)
    return pacing_routes


def _ingest(route, payload, key, *, role="service"):
    db = SessionLocal()
    try:
        return asyncio.run(
            route.ingest_curriculum_event(
                route.CurriculumEventEnvelope(eventType="curriculum.assignment.published", payload=payload),
                db=db,
                auth=_Auth(role),
                x_idempotency_key=key,
            )
        )
    finally:
        db.close()


def test_route_reports_pending_when_the_fan_out_is_unfinished_and_a_replay_resumes_it(ids, route, monkeypatch):
    monkeypatch.setenv("BRAIN_PACING_REFRESH_INLINE_LIMIT", "1")
    calls: list[str] = []
    monkeypatch.setattr(route, "refresh_learners_pacing", _refresher(calls=calls))
    payload = _payload(ids)
    key = f"sg11-route|{payload['assignmentId']}"
    first = _ingest(route, payload, key)
    assert first["replayed"] is False
    assert first["pacingReceipt"]["status"] == "pending", "a 2xx with learners left is not `applied`"
    assert first["pacingReceipt"]["learners"]["pending"] == 2
    assert first["pacingRefresh"]["deferred"] == 2
    assert len(calls) == 1

    # Redelivered while the first worker's lease is live: report, no stampede.
    held = _ingest(route, payload, key)
    assert held["replayed"] is True
    assert held["pacingReceipt"]["status"] == "pending"
    assert len(calls) == 1

    # The first worker is gone; the replay resumes from the receipt.
    monkeypatch.setenv("BRAIN_PACING_REFRESH_INLINE_LIMIT", "50")
    _expire_lease(first["pacingReceipt"]["receiptId"])
    resumed = _ingest(route, payload, key)
    assert resumed["replayed"] is True
    assert resumed["pacingRefresh"]["resumed"] is True
    assert resumed["pacingReceipt"]["status"] == "applied"
    assert resumed["pacingReceipt"]["appliedAt"] is not None
    assert len(calls) == 3 and len(set(calls)) == 3, "each learner refreshed exactly once overall"

    # A replay of a finished receipt does nothing more.
    done = _ingest(route, payload, key)
    assert done["pacingReceipt"]["status"] == "applied"
    assert "pacingRefresh" not in done
    assert len(calls) == 3


def test_route_reconcile_is_service_only_and_finishes_open_receipts(ids, route, monkeypatch):
    from fastapi import HTTPException

    monkeypatch.setattr(route, "refresh_learners_pacing", _refresher())
    _, key = _accept(ids)
    _expire_lease(_receipt(key)["receiptId"])
    db = SessionLocal()
    try:
        with pytest.raises(HTTPException) as denied:
            asyncio.run(route.reconcile_pacing_receipts_route(None, db=db, auth=_Auth("teacher")))
        assert denied.value.status_code == 403
        assert _receipt(key)["status"] == "pending"
        totals = asyncio.run(route.reconcile_pacing_receipts_route(None, db=db, auth=_Auth("service")))
    finally:
        db.close()
    assert totals["applied"] >= 1
    assert _receipt(key)["status"] == "applied"
