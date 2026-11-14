"""Durable pacing application receipts (Syllabus → Classroom Alignment, SG11).

A curriculum publication reaches the pacing plane in separate steps, and
only the last one means "pacing applied":

  1. publication committed — ``curriculum_assignments`` + the outbox row
     (family-svc / identity-svc, one transaction);
  2. event accepted — the ``pacing_curriculum_event_log`` claim, i.e. the
     2xx the outbox drain sees (:mod:`curriculum_event_worker`);
  3. pacing applied — every learner the assignment governs has had their
     plan created / re-laid (:mod:`pacing_refresh`).

Step 3 used to be a best-effort refresh after the event commit: an inline
batch, then an in-memory background task a pod restart drops, and a
replayed delivery never resumed it. Nothing durable recorded whether it
finished, so the only thing a status surface could report was step 2.

A receipt (``pacing_application_receipts``, migration 0399) is written in
the SAME transaction as the event-log claim. ``pending_learner_ids`` is the
durable fan-out remainder: a learner leaves it only after their refresh
transaction committed. ``applied`` is reached only when that list is empty
(the table CHECKs it), so a restart, a failed refresh or a replay leaves an
honest ``pending`` / ``failed`` and :func:`advance_receipt` resumes exactly
where the fan-out stopped.

States
    ``pending``     accepted; fan-out unfinished — in progress, deferred,
                    retrying after a failure, or waiting for the
                    assignment's effective date (``detail`` says which).
    ``applied``     every affected learner's refresh committed.
    ``failed``      learners are still unrefreshed after
                    ``BRAIN_PACING_RECEIPT_MAX_ATTEMPTS`` failing attempts.
                    Still retried by reconciliation; it becomes ``applied``
                    if a later attempt finishes the list.
    ``superseded``  the assignment was superseded or ended; the fan-out is
                    halted and the receipt no longer claims anything about
                    current pacing.

What a receipt does NOT claim: ``applied`` means the refresh ran to
completion for every learner in the fan-out. A learner the refresh
``skipped`` (no term calendar, not school-bound, no deterministic scope)
has no pacing plan to apply; they are counted in ``learners_skipped``, not
``learners_applied``. Lesson targeting never depended on any of this — it
re-resolves live through the canonical curriculum resolver — and the
nightly repair remains the backstop.

Effective time: a ``scheduled`` assignment's receipt stays ``pending``
(``awaiting_effective_date``) until ``effective_from`` (UTC date — the same
clock the producer uses to decide "scheduled"), and the learner fan-out is
re-resolved at activation because enrollment may have changed since.
"""

from __future__ import annotations

import asyncio
import json
import logging
import os
from collections.abc import Callable
from datetime import UTC, datetime
from typing import Any

from sqlalchemy import text

from brain_svc._observability import inc_counter

logger = logging.getLogger("brain-svc.pacing-receipts")

RECEIPT_STATUSES = ("pending", "applied", "failed", "superseded")
OPEN_STATUSES = ("pending", "failed")

DETAIL_FAN_OUT = "fan_out_in_progress"
DETAIL_AWAITING_EFFECTIVE = "awaiting_effective_date"
DETAIL_RETRYING = "refresh_failed_retrying"
DETAIL_FAILED = "refresh_failed"
DETAIL_NO_LEARNERS = "no_affected_learners"
DETAIL_SUPERSEDED = "assignment_superseded"
DETAIL_ENDED = "assignment_ended"
DETAIL_STALE = "stale_event_after_end"

#: Per-learner outcomes a refresh batch reports (see
#: ``pacing_refresh.refresh_learners_pacing(outcomes=...)``).
OUTCOME_APPLIED = "applied"
OUTCOME_SKIPPED = "skipped"
OUTCOME_FAILED = "failed"

def _int_env(name: str, default: int, *, minimum: int) -> int:
    try:
        return max(minimum, int(os.environ.get(name, str(default))))
    except (TypeError, ValueError):
        return default


def max_attempts() -> int:
    return _int_env("BRAIN_PACING_RECEIPT_MAX_ATTEMPTS", 5, minimum=1)


def lease_seconds() -> int:
    return _int_env("BRAIN_PACING_RECEIPT_LEASE_SECONDS", 900, minimum=30)


def batch_size() -> int:
    return _int_env("BRAIN_PACING_RECEIPT_BATCH_SIZE", 50, minimum=1)


def today_utc() -> str:
    return datetime.now(UTC).date().isoformat()


def _iso(value: Any) -> str | None:
    if value is None:
        return None
    return value.isoformat() if hasattr(value, "isoformat") else str(value)


def _pending_list(value: Any) -> list[str]:
    if isinstance(value, str):
        try:
            value = json.loads(value)
        except ValueError:
            return []
    return [str(v) for v in value] if isinstance(value, list) else []


def receipt_view(row: Any) -> dict:
    """The wire shape of one receipt (route responses, audit details)."""
    r = dict(row)
    pending = _pending_list(r.get("pending_learner_ids"))
    return {
        "receiptId": str(r["id"]),
        "status": r["status"],
        "detail": r.get("detail"),
        "curriculumVersionId": str(r["curriculum_version_id"]),
        "assignmentId": str(r["curriculum_assignment_id"]),
        "scopeType": r["scope_type"],
        "scopeId": r["scope_id"],
        "subject": r["subject"],
        "effectiveFrom": _iso(r.get("effective_from")),
        "learners": {
            "total": int(r["learners_total"]),
            "applied": int(r["learners_applied"]),
            "skipped": int(r["learners_skipped"]),
            "failed": int(r["learners_failed"]),
            "pending": len(pending),
        },
        "attempts": int(r["attempts"]),
        "acceptedAt": _iso(r.get("accepted_at")),
        "appliedAt": _iso(r.get("applied_at")),
        "updatedAt": _iso(r.get("updated_at")),
    }


def _effective(effective_from: Any, today: str) -> bool:
    iso = _iso(effective_from)
    return iso is None or iso[:10] <= today


def open_receipt(
    db: Any,
    *,
    idempotency_key: str,
    event_type: str,
    payload: dict,
    tenant_id: str | None,
    learner_ids: list[str],
    today: str | None = None,
    stale: bool = False,
) -> dict:
    """Record that a published/scheduled event was ACCEPTED, inside the
    caller's (event-application) transaction. Never ``applied`` unless there
    is provably nothing to fan out to. Idempotent on the event key."""
    today = today or today_utc()
    ids = list(dict.fromkeys(str(i) for i in learner_ids if i))
    raw_from = str(payload.get("effectiveFrom") or "")[:10] or None
    effective = _effective(raw_from, today)
    if stale:
        status, detail, pending, applied_at = "superseded", DETAIL_STALE, [], None
    elif not effective:
        status, detail, pending, applied_at = "pending", DETAIL_AWAITING_EFFECTIVE, ids, None
    elif not ids:
        status, detail, pending, applied_at = "applied", DETAIL_NO_LEARNERS, [], "now"
    else:
        status, detail, pending, applied_at = "pending", DETAIL_FAN_OUT, ids, None
    row = (
        db.execute(
            text(
                """INSERT INTO pacing_application_receipts
                       (idempotency_key, event_type, tenant_id, curriculum_version_id,
                        curriculum_assignment_id, scope_type, scope_id, subject,
                        effective_from, status, detail, learners_total,
                        pending_learner_ids, lease_until, applied_at)
                   VALUES (:key, :etype, CAST(:tid AS uuid), CAST(:vid AS uuid),
                           CAST(:aid AS uuid), :stype, :sid, :subject,
                           CAST(:eff AS date), :status, :detail, :total,
                           CAST(:pending AS jsonb),
                           CASE WHEN :lease THEN NOW() + make_interval(secs => :lease_secs) END,
                           CASE WHEN :applied THEN NOW() END)
                   ON CONFLICT (idempotency_key) DO NOTHING
                   RETURNING *"""
            ),
            {
                "key": idempotency_key,
                "etype": event_type,
                "tid": tenant_id,
                "vid": str(payload["curriculumVersionId"]),
                "aid": str(payload["assignmentId"]),
                "stype": str(payload["scopeType"]),
                "sid": str(payload["scopeId"])[:64],
                "subject": str(payload["subject"])[:64],
                "eff": raw_from,
                "status": status,
                "detail": detail,
                "total": len(ids),
                "pending": json.dumps(pending),
                # The accepting request owns the first fan-out attempt.
                "lease": status == "pending" and effective,
                "lease_secs": lease_seconds(),
                "applied": applied_at is not None,
            },
        )
        .mappings()
        .first()
    )
    if row is None:
        row = load_receipt_by_key(db, idempotency_key)
    return receipt_view(row)


def load_receipt_by_key(db: Any, idempotency_key: str) -> Any | None:
    return (
        db.execute(
            text(
                "SELECT * FROM pacing_application_receipts WHERE idempotency_key = :key"
            ),
            {"key": idempotency_key},
        )
        .mappings()
        .first()
    )


def supersede_receipts(db: Any, *, assignment_id: str, detail: str) -> int:
    """Halt every receipt of an assignment that was superseded or ended —
    it no longer says anything about current pacing. Runs in the caller's
    (event-application) transaction."""
    result = db.execute(
        text(
            """UPDATE pacing_application_receipts
               SET status = 'superseded', detail = :detail,
                   pending_learner_ids = '[]'::jsonb, lease_until = NULL,
                   updated_at = NOW()
               WHERE curriculum_assignment_id = CAST(:aid AS uuid)
                 AND status <> 'superseded'"""
        ),
        {"aid": assignment_id, "detail": detail},
    )
    return int(getattr(result, "rowcount", 0) or 0)


def assignment_already_ended(db: Any, assignment_id: str) -> bool:
    """True when an ``ended`` event for this assignment was already applied
    — a published/scheduled event delivered after it is stale and must not
    re-pin plans onto an assignment that no longer governs anyone."""
    row = db.execute(
        text(
            """SELECT 1 FROM pacing_curriculum_event_log
               WHERE aggregate_id = :aid
                 AND event_type = 'curriculum.assignment.ended'
               LIMIT 1"""
        ),
        {"aid": assignment_id[:64]},
    ).first()
    return row is not None


def claim_receipt(db: Any, receipt_id: str, *, takeover: bool = False) -> Any | None:
    """Lease an OPEN receipt for one fan-out worker. ``None`` when it is
    closed or another worker holds a live lease (``takeover`` is for the
    request that already owns the lease it took at accept time)."""
    return (
        db.execute(
            text(
                """UPDATE pacing_application_receipts
                   SET lease_until = NOW() + make_interval(secs => :secs), updated_at = NOW()
                   WHERE id = CAST(:id AS uuid)
                     AND status IN ('pending', 'failed')
                     AND (:takeover OR lease_until IS NULL OR lease_until < NOW())
                   RETURNING *"""
            ),
            {"id": receipt_id, "secs": lease_seconds(), "takeover": takeover},
        )
        .mappings()
        .first()
    )


def record_progress(
    db: Any,
    receipt_id: str,
    outcomes: dict[str, str],
    *,
    release: bool = False,
    hook_failed: bool = False,
) -> dict | None:
    """Fold one refresh batch into the receipt, in the caller's transaction.

    A learner leaves ``pending_learner_ids`` only on ``applied``/``skipped``
    (their refresh transaction committed). Counting is keyed on what was
    actually removed, so a batch folded twice (two workers racing the same
    learner) never double-counts. ``failed`` learners stay pending.
    """
    row = (
        db.execute(
            text(
                """SELECT * FROM pacing_application_receipts
                   WHERE id = CAST(:id AS uuid) FOR UPDATE"""
            ),
            {"id": receipt_id},
        )
        .mappings()
        .first()
    )
    if row is None:
        return None
    if row["status"] not in OPEN_STATUSES:
        return receipt_view(row)
    pending = _pending_list(row["pending_learner_ids"])
    in_pending = set(pending)
    done_applied = {
        lid for lid, o in outcomes.items() if o == OUTCOME_APPLIED and lid in in_pending
    }
    done_skipped = {
        lid for lid, o in outcomes.items() if o == OUTCOME_SKIPPED and lid in in_pending
    }
    remaining = [lid for lid in pending if lid not in done_applied and lid not in done_skipped]
    failed_now = [lid for lid in remaining if outcomes.get(lid) == OUTCOME_FAILED]
    had_failure = bool(failed_now) or hook_failed
    attempts = int(row["attempts"]) + (1 if had_failure else 0)
    if not remaining:
        status, detail = "applied", None
    elif had_failure and attempts >= max_attempts():
        status, detail = "failed", DETAIL_FAILED
    elif had_failure:
        status, detail = "pending", DETAIL_RETRYING
    elif row["status"] == "failed":
        # Progress without new failures does not clear a failed receipt
        # until the list is actually empty.
        status, detail = "failed", DETAIL_FAILED
    else:
        status, detail = "pending", DETAIL_FAN_OUT
    updated = (
        db.execute(
            text(
                """UPDATE pacing_application_receipts
                   SET status = :status, detail = :detail,
                       pending_learner_ids = CAST(:pending AS jsonb),
                       learners_applied = learners_applied + :applied,
                       learners_skipped = learners_skipped + :skipped,
                       learners_failed = :failed,
                       attempts = :attempts,
                       applied_at = CASE WHEN :status = 'applied' THEN NOW() ELSE NULL END,
                       lease_until = CASE
                           WHEN :status = 'applied' OR :release THEN NULL
                           ELSE NOW() + make_interval(secs => :secs) END,
                       updated_at = NOW()
                   WHERE id = CAST(:id AS uuid)
                   RETURNING *"""
            ),
            {
                "id": receipt_id,
                "status": status,
                "detail": detail,
                "pending": json.dumps(remaining),
                "applied": len(done_applied),
                "skipped": len(done_skipped),
                "failed": len(failed_now) if failed_now else (len(remaining) if hook_failed else 0),
                "attempts": attempts,
                "release": release,
                "secs": lease_seconds(),
            },
        )
        .mappings()
        .first()
    )
    if status in ("applied", "failed") and status != row["status"]:
        inc_counter("brain_pacing_receipts_total", {"status": status})
    return receipt_view(updated)


def _activate_if_due(db: Any, row: Any, today: str) -> Any:
    """A scheduled receipt whose effective date arrived: re-resolve the
    learner fan-out (enrollment may have changed since it was accepted)."""
    if row["detail"] != DETAIL_AWAITING_EFFECTIVE:
        return row
    # Late import: curriculum_event_worker opens receipts through this module.
    from brain_svc.services.curriculum_event_worker import resolve_affected_learner_ids

    tenant = str(row["tenant_id"]) if row["tenant_id"] else None
    ids = list(
        dict.fromkeys(
            resolve_affected_learner_ids(db, row["scope_type"], row["scope_id"], tenant)
        )
    )
    return (
        db.execute(
            text(
                """UPDATE pacing_application_receipts
                   SET detail = :detail, learners_total = :total,
                       pending_learner_ids = CAST(:pending AS jsonb), updated_at = NOW()
                   WHERE id = CAST(:id AS uuid)
                   RETURNING *"""
            ),
            {
                "id": str(row["id"]),
                "detail": DETAIL_FAN_OUT,
                "total": len(ids),
                "pending": json.dumps(ids),
            },
        )
        .mappings()
        .first()
    )


def _with_session(session_factory: Callable[[], Any], work: Callable[[Any], Any]) -> Any:
    db = session_factory()
    try:
        out = work(db)
        db.commit()
        return out
    except BaseException:
        db.rollback()
        raise
    finally:
        db.close()


RefreshBatch = Callable[..., Any]

_AGG_KEYS = ("learners", "refreshed", "created", "relaid", "unchanged", "skipped", "failed")


async def advance_receipt(
    session_factory: Callable[[], Any],
    receipt_id: str,
    *,
    refresh: RefreshBatch,
    limit: int | None = None,
    takeover: bool = False,
    hold_lease: bool = False,
    today: str | None = None,
) -> dict | None:
    """Run (or resume) one receipt's fan-out for up to ``limit`` learners.

    ``hold_lease`` keeps the lease after this slice (the request path hands
    the remainder to a background task on the same pod; if that task never
    runs, the lease simply expires and reconciliation resumes).

    Returns ``{"receipt": <view>, "refresh": <aggregate counts>}``, or
    ``None`` when the receipt is closed or leased by another live worker.
    Never raises for a refresh failure: it is folded into the receipt
    (``pending`` → retry, ``failed`` after the attempt budget).
    """
    today = today or today_utc()

    def _claim(db: Any) -> Any | None:
        row = claim_receipt(db, receipt_id, takeover=takeover)
        if row is None:
            return None
        if not _effective(row["effective_from"], today):
            db.execute(
                text(
                    """UPDATE pacing_application_receipts SET lease_until = NULL
                       WHERE id = CAST(:id AS uuid)"""
                ),
                {"id": receipt_id},
            )
            return {**dict(row), "_not_effective": True}
        return dict(_activate_if_due(db, row, today))

    row = await asyncio.to_thread(_with_session, session_factory, _claim)
    if row is None:
        return None
    agg = dict.fromkeys(_AGG_KEYS, 0)
    if row.get("_not_effective"):
        return {"receipt": receipt_view(row), "refresh": {**agg, "deferred": row["learners_total"]}}

    pending = _pending_list(row["pending_learner_ids"])
    todo = pending if limit is None else pending[: max(0, limit)]
    view = receipt_view(row)
    size = batch_size()
    if not todo:
        # Nothing to refresh in this slice (limit 0, or an activated scope
        # that turned out empty): fold an empty batch so an empty list
        # closes the receipt and a non-empty one releases the lease.
        view = await asyncio.to_thread(
            _with_session,
            session_factory,
            lambda db: record_progress(db, receipt_id, {}, release=not hold_lease),
        )
    for start in range(0, len(todo), size):
        chunk = todo[start : start + size]
        last = start + size >= len(todo) and not hold_lease
        outcomes: dict[str, str] = {}
        hook_failed = False
        try:
            batch = await refresh(
                session_factory,
                chunk,
                reason="curriculum_published",
                subject=row["subject"],
                limit=len(chunk),
                outcomes=outcomes,
            )
            for key in _AGG_KEYS:
                agg[key] += int((batch or {}).get(key) or 0)
        except Exception as exc:  # the batch itself broke — nothing committed is lost
            hook_failed = True
            agg["failed"] += len(chunk)
            agg["learners"] += len(chunk)
            logger.warning("pacing receipt batch failed: %s", type(exc).__name__)
        # A batch runner that reports no per-learner outcome proves nothing
        # about those learners: they stay pending.
        folded = dict(outcomes)

        # The loop's values are bound as typed defaults, so this iteration's
        # batch is the one folded whenever the worker thread runs it.
        def _fold(
            db: Any,
            folded: dict[str, str] = folded,
            hook_failed: bool = hook_failed,
            release: bool = last,
        ) -> dict | None:
            return record_progress(db, receipt_id, folded, release=release, hook_failed=hook_failed)

        view = await asyncio.to_thread(_with_session, session_factory, _fold)
        if view is None or view["status"] not in OPEN_STATUSES:
            break
        if hook_failed:
            break
    agg["deferred"] = (view or {}).get("learners", {}).get("pending", 0) if view else 0
    return {"receipt": view, "refresh": agg}


#: Strong references to in-flight background fan-outs.
_BACKGROUND: set[asyncio.Task] = set()


def schedule_receipt_advance(
    session_factory: Callable[[], Any], receipt_id: str, *, refresh: RefreshBatch
) -> bool:
    """Continue a receipt's fan-out on this pod after the request answered.
    NOT the durability mechanism — a pod restart drops the task, the lease
    expires and :func:`reconcile_receipts` resumes from the receipt."""
    try:
        loop = asyncio.get_running_loop()
    except RuntimeError:
        return False

    async def _run() -> None:
        try:
            await advance_receipt(session_factory, receipt_id, refresh=refresh, takeover=True)
        except Exception:
            logger.exception("background pacing receipt fan-out failed")

    task = loop.create_task(_run())
    _BACKGROUND.add(task)
    task.add_done_callback(_BACKGROUND.discard)
    return True


def _open_receipt_ids(db: Any, today: str, limit: int) -> list[str]:
    rows = (
        db.execute(
            text(
                """SELECT id FROM pacing_application_receipts
                   WHERE status IN ('pending', 'failed')
                     AND (lease_until IS NULL OR lease_until < NOW())
                     AND (effective_from IS NULL OR effective_from <= CAST(:today AS date))
                   ORDER BY updated_at ASC
                   LIMIT :limit"""
            ),
            {"today": today, "limit": limit},
        )
        .mappings()
        .all()
    )
    return [str(r["id"]) for r in rows]


async def reconcile_receipts(
    session_factory: Callable[[], Any],
    *,
    refresh: RefreshBatch,
    max_receipts: int = 25,
    learner_limit: int = 500,
    today: str | None = None,
) -> dict:
    """One reconciliation pass: resume every OPEN, effective, un-leased
    receipt (oldest first). Fleet-safe through the per-receipt lease — two
    pods never run the same receipt, and a crashed worker's lease expires.
    Idempotent: a pass over nothing open does nothing."""
    today = today or today_utc()
    ids = await asyncio.to_thread(
        _with_session, session_factory, lambda db: _open_receipt_ids(db, today, max_receipts)
    )
    totals = {"receipts": 0, "applied": 0, "pending": 0, "failed": 0, "skippedLeased": 0}
    for rid in ids:
        out = await advance_receipt(
            session_factory, rid, refresh=refresh, limit=learner_limit, today=today
        )
        if out is None or out["receipt"] is None:
            totals["skippedLeased"] += 1
            continue
        totals["receipts"] += 1
        status = out["receipt"]["status"]
        if status in totals:
            totals[status] += 1
    if totals["receipts"]:
        logger.info("pacing receipt reconciliation: %s", totals)
    return totals


def reconcile_enabled(env: dict | None = None) -> bool:
    source = env if env is not None else os.environ
    return (
        str(source.get("BRAIN_PACING_RECEIPT_RECONCILE_ENABLED", "true")).strip().lower()
        != "false"
    )


async def run_receipt_reconcile_loop(
    session_factory: Callable[[], Any], *, refresh: RefreshBatch
) -> None:
    """Durable resumption of unfinished fan-outs (registered in main.py's
    lifespan). Default cadence 5 minutes — far tighter than the nightly
    repair, which stays the last-resort backstop."""
    if not reconcile_enabled():
        logger.info("pacing receipt reconciliation disabled")
        return
    interval = _int_env("BRAIN_PACING_RECEIPT_RECONCILE_INTERVAL_SECONDS", 300, minimum=30)
    await asyncio.sleep(_int_env("BRAIN_PACING_RECEIPT_RECONCILE_INITIAL_DELAY_SECONDS", 60, minimum=0))
    while True:
        try:
            await reconcile_receipts(session_factory, refresh=refresh)
        except Exception:  # the loop must survive transient DB outages
            logger.exception("pacing receipt reconciliation pass failed")
        await asyncio.sleep(interval)


__all__ = [
    "DETAIL_AWAITING_EFFECTIVE",
    "DETAIL_ENDED",
    "DETAIL_FAILED",
    "DETAIL_FAN_OUT",
    "DETAIL_NO_LEARNERS",
    "DETAIL_RETRYING",
    "DETAIL_STALE",
    "DETAIL_SUPERSEDED",
    "OPEN_STATUSES",
    "OUTCOME_APPLIED",
    "OUTCOME_FAILED",
    "OUTCOME_SKIPPED",
    "RECEIPT_STATUSES",
    "advance_receipt",
    "assignment_already_ended",
    "claim_receipt",
    "load_receipt_by_key",
    "open_receipt",
    "receipt_view",
    "reconcile_receipts",
    "record_progress",
    "run_receipt_reconcile_loop",
    "schedule_receipt_advance",
    "supersede_receipts",
]
