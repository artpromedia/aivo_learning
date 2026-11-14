"""Publication→pacing orchestration worker (syllabus-sync WS9, Slice 5).

Consumes the transactional-outbox curriculum events that
``publishCurriculumVersion`` / ``endCurriculumAssignments`` (@aivo/db)
enqueue in the SAME transaction as the publication itself, delivered by the
family-svc / identity-svc drain loops to
``POST /api/brain/pacing/internal/curriculum-event`` with body
``{eventType, payload}`` and the producer's ``x-idempotency-key``.

Semantics (all exactly-once via ``pacing_curriculum_event_log``):

``curriculum.assignment.published`` / ``.scheduled``
    Fan the assignment's scope out to concrete learners (LEARNER →
    themselves, CLASSROOM → active enrollments, SCHOOL/DISTRICT → learner
    rows, always tenant-guarded), then re-pin every ACTIVE pacing plan for
    the event's subject onto the new assignment/version and flag it
    ``rebase_required`` — its week map was paced against the previous
    truth. A plan already pinned to the same version stays ``in_sync``
    (replays and duplicate scopes are no-ops by construction).

``curriculum.assignment.superseded`` / ``.ended``
    Touch ONLY plans pinned to that exact assignment id: ``superseded`` →
    ``rebase_required`` (its replacement's published event re-pins in the
    same delivery batch); ``ended`` with no replacement → ``detached`` (no
    live published assignment backs the plan any more). Because the guard
    is the pin, arrival order against the published event does not matter.

BX08 item 1: after an applied (not replayed) published/scheduled event
commits, the route hands the same fan-out to ``pacing_refresh`` so a learner
with no plan gets one built from the published version, and a flagged plan
is re-laid (:func:`pacing_refresh_targets`). Best effort — a refresh
failure never fails the event; the nightly repair converges.

The worker never touches lesson targeting: instructional targets re-resolve
live through the canonical curriculum resolver on every session. What it
guarantees is that the *pacing* surface can never silently keep serving a
week map derived from a curriculum that is no longer the published truth —
the divergence is pinned, flagged, and visible on every pacing read.

Failure contract (mirrors the producers' drain loops): a payload that can
never succeed (unknown event type, malformed scope) must answer 4xx so the
producer dead-letters it; store failures raise so the route answers 5xx and
the producer retries with backoff.
"""

from __future__ import annotations

import json
import logging
from typing import Any

from sqlalchemy import text

logger = logging.getLogger("brain-svc.curriculum-event-worker")

WORKER_VERSION = "pacing-curriculum-event-worker/1"

SUPPORTED_EVENT_TYPES = frozenset(
    {
        "curriculum.assignment.published",
        "curriculum.assignment.scheduled",
        "curriculum.assignment.superseded",
        "curriculum.assignment.ended",
    }
)

_VALID_SCOPE_TYPES = frozenset({"LEARNER", "CLASSROOM", "SCHOOL", "DISTRICT"})

# Events that (re)pin plans to the event's assignment vs. events that only
# act on plans already pinned to it.
_PIN_EVENTS = frozenset(
    {"curriculum.assignment.published", "curriculum.assignment.scheduled"}
)


def validate_curriculum_event(event_type: Any, payload: Any) -> list[str]:
    """Every reason this delivery can NEVER succeed (→ 400 → dead-letter).

    Pure — exhaustively unit-tested; the route just relays the list.
    """
    problems: list[str] = []
    if not isinstance(event_type, str) or not event_type:
        problems.append("eventType is required")
        return problems
    if event_type not in SUPPORTED_EVENT_TYPES:
        problems.append(f"unsupported eventType: {event_type}")
        return problems
    if not isinstance(payload, dict):
        problems.append("payload must be an object")
        return problems
    if not str(payload.get("assignmentId") or "").strip():
        problems.append("payload.assignmentId is required")
    if event_type in _PIN_EVENTS:
        if not str(payload.get("curriculumVersionId") or "").strip():
            problems.append("payload.curriculumVersionId is required")
        scope_type = str(payload.get("scopeType") or "").strip()
        if scope_type not in _VALID_SCOPE_TYPES:
            problems.append(
                f"payload.scopeType must be one of {sorted(_VALID_SCOPE_TYPES)}"
            )
        if not str(payload.get("scopeId") or "").strip():
            problems.append("payload.scopeId is required")
        if not str(payload.get("subject") or "").strip():
            problems.append("payload.subject is required")
    return problems


def resolve_affected_learner_ids(
    db: Any, scope_type: str, scope_id: str, tenant_id: str | None
) -> list[str]:
    """Concrete learner ids an assignment scope covers, tenant-guarded.

    A tenant-scoped event never crosses into another tenant's learners;
    a tenant-NULL (platform/jurisdiction) event applies within any tenant.
    """
    if scope_type == "LEARNER":
        rows = db.execute(
            text(
                """SELECT id, tenant_id FROM learners WHERE id = :sid"""
            ),
            {"sid": scope_id},
        ).mappings().all()
        return [
            str(r["id"])
            for r in rows
            if tenant_id is None or str(r["tenant_id"] or "") == tenant_id
        ]
    if scope_type == "CLASSROOM":
        rows = db.execute(
            text(
                """SELECT e.learner_id
                   FROM classroom_enrollments e
                   JOIN learners l ON l.id = e.learner_id
                   WHERE e.classroom_id = :sid
                     AND e.removed_at IS NULL
                     AND (CAST(:tid AS uuid) IS NULL OR l.tenant_id = CAST(:tid AS uuid))"""
            ),
            {"sid": scope_id, "tid": tenant_id},
        ).mappings().all()
        return [str(r["learner_id"]) for r in rows]
    if scope_type == "SCHOOL":
        rows = db.execute(
            text(
                """SELECT id FROM learners
                   WHERE school_id = CAST(:sid AS uuid)
                     AND (CAST(:tid AS uuid) IS NULL OR tenant_id = CAST(:tid AS uuid))"""
            ),
            {"sid": scope_id, "tid": tenant_id},
        ).mappings().all()
        return [str(r["id"]) for r in rows]
    if scope_type == "DISTRICT":
        rows = db.execute(
            text(
                """SELECT id FROM learners
                   WHERE district_id = :sid
                     AND (CAST(:tid AS uuid) IS NULL OR tenant_id = CAST(:tid AS uuid))"""
            ),
            {"sid": scope_id, "tid": tenant_id},
        ).mappings().all()
        return [str(r["id"]) for r in rows]
    return []


def _claim_event(
    db: Any,
    *,
    idempotency_key: str,
    event_type: str,
    payload: dict,
    tenant_id: str | None,
) -> dict | None:
    """Claim the idempotency key inside the caller's transaction.

    Returns None when this delivery is the first (claimed — proceed to
    apply), or the recorded outcome of the original application when the
    key was already processed (replay — answer 200 without re-applying).
    """
    inserted = db.execute(
        text(
            """INSERT INTO pacing_curriculum_event_log
                   (idempotency_key, event_type, aggregate_id, tenant_id, payload)
               VALUES (:key, :etype, :agg, CAST(:tid AS uuid), CAST(:payload AS jsonb))
               ON CONFLICT (idempotency_key) DO NOTHING
               RETURNING id"""
        ),
        {
            "key": idempotency_key,
            "etype": event_type,
            "agg": str(payload.get("assignmentId") or "")[:64] or None,
            "tid": tenant_id,
            "payload": json.dumps(payload),
        },
    ).first()
    if inserted is not None:
        return None
    prior = db.execute(
        text(
            """SELECT outcome FROM pacing_curriculum_event_log
               WHERE idempotency_key = :key"""
        ),
        {"key": idempotency_key},
    ).mappings().first()
    return dict((prior or {}).get("outcome") or {})


def apply_curriculum_event(
    db: Any,
    *,
    event_type: str,
    payload: dict,
    idempotency_key: str,
) -> dict:
    """Apply one curriculum event to the pacing plane, exactly once.

    Runs inside the caller's transaction (the route commits); raising rolls
    back BOTH the log claim and any plan updates, so a retried delivery
    re-applies cleanly. Returns the outcome dict (also persisted on the log
    row): ``{replayed, eventType, affectedLearners, plansPinned,
    plansFlagged, plansDetached}``.
    """
    raw_tenant = payload.get("tenantId")
    tenant_id = str(raw_tenant).strip() or None if raw_tenant is not None else None
    replayed_outcome = _claim_event(
        db,
        idempotency_key=idempotency_key,
        event_type=event_type,
        payload=payload,
        tenant_id=tenant_id,
    )
    if replayed_outcome is not None:
        return {**replayed_outcome, "replayed": True}

    # Late import: pacing_receipts resolves scopes through this module.
    from brain_svc.services import pacing_receipts

    assignment_id = str(payload["assignmentId"])
    outcome: dict[str, Any] = {
        "replayed": False,
        "eventType": event_type,
        "workerVersion": WORKER_VERSION,
        "affectedLearners": 0,
        "plansPinned": 0,
        "plansFlagged": 0,
        "plansDetached": 0,
    }

    if event_type in _PIN_EVENTS and pacing_receipts.assignment_already_ended(db, assignment_id):
        # SG11 (stale / out-of-order): the assignment's ``ended`` event was
        # already applied, so this late published/scheduled delivery must not
        # re-pin plans onto an assignment that governs no one. It stays an
        # immutable log fact; the receipt records why nothing was applied.
        outcome["stale"] = True
        outcome["pacingReceipt"] = _open_receipt_safely(
            db,
            idempotency_key=idempotency_key,
            event_type=event_type,
            payload=payload,
            tenant_id=tenant_id,
            learner_ids=[],
            stale=True,
        )
    elif event_type in _PIN_EVENTS:
        subject = str(payload["subject"])
        learner_ids = resolve_affected_learner_ids(
            db, str(payload["scopeType"]), str(payload["scopeId"]), tenant_id
        )
        outcome["affectedLearners"] = len(learner_ids)
        # SG11: "event accepted" becomes a durable receipt in THIS
        # transaction; "pacing applied" is only ever written by the fan-out.
        outcome["pacingReceipt"] = _open_receipt_safely(
            db,
            idempotency_key=idempotency_key,
            event_type=event_type,
            payload=payload,
            tenant_id=tenant_id,
            learner_ids=learner_ids,
        )
        if learner_ids:
            result = db.execute(
                text(
                    """UPDATE learner_pacing_plans
                       SET curriculum_assignment_id = CAST(:aid AS uuid),
                           curriculum_version_id = CAST(:vid AS uuid),
                           curriculum_authority = :authority,
                           curriculum_synced_at = NOW(),
                           rebase_state = 'rebase_required',
                           updated_at = NOW()
                       WHERE learner_id = ANY(CAST(:lids AS uuid[]))
                         AND lower(subject) = lower(:subject)
                         AND status = 'active'
                         AND curriculum_version_id IS DISTINCT FROM CAST(:vid AS uuid)"""
                ),
                {
                    "aid": assignment_id,
                    "vid": str(payload["curriculumVersionId"]),
                    "authority": (str(payload.get("authorityLevel") or "") or None),
                    "lids": learner_ids,
                    "subject": subject,
                },
            )
            flagged = int(getattr(result, "rowcount", 0) or 0)
            outcome["plansPinned"] = flagged
            outcome["plansFlagged"] = flagged
    else:
        # superseded / ended: only plans pinned to THIS assignment. The pin
        # is the guard — a plan the published event already re-pinned to the
        # replacement assignment is untouched regardless of arrival order.
        next_state = (
            "detached" if event_type == "curriculum.assignment.ended" else "rebase_required"
        )
        result = db.execute(
            text(
                """UPDATE learner_pacing_plans
                   SET rebase_state = :state,
                       curriculum_synced_at = NOW(),
                       updated_at = NOW()
                   WHERE curriculum_assignment_id = CAST(:aid AS uuid)
                     AND status = 'active'
                     AND rebase_state <> :state"""
            ),
            {"state": next_state, "aid": assignment_id},
        )
        touched = int(getattr(result, "rowcount", 0) or 0)
        # SG11: that assignment's receipts stop claiming anything about
        # current pacing (an unfinished fan-out for it is halted).
        outcome["receiptsSuperseded"] = _supersede_receipts_safely(
            db,
            assignment_id=assignment_id,
            detail=(
                pacing_receipts.DETAIL_ENDED
                if next_state == "detached"
                else pacing_receipts.DETAIL_SUPERSEDED
            ),
        )
        if next_state == "detached":
            outcome["plansDetached"] = touched
        else:
            outcome["plansFlagged"] = touched

    db.execute(
        text(
            """UPDATE pacing_curriculum_event_log
               SET outcome = CAST(:outcome AS jsonb)
               WHERE idempotency_key = :key"""
        ),
        {"outcome": json.dumps(outcome), "key": idempotency_key},
    )
    logger.info(
        "curriculum event applied",
        extra={
            "event_type": event_type,
            "assignment_id": assignment_id,
            "affected_learners": outcome["affectedLearners"],
            "plans_flagged": outcome["plansFlagged"],
            "plans_detached": outcome["plansDetached"],
            "worker_version": WORKER_VERSION,
        },
    )
    return outcome


def _open_receipt_safely(db: Any, **kwargs: Any) -> dict | None:
    """Open the pacing application receipt in a SAVEPOINT. A receipt store
    that is unavailable (e.g. migration 0399 not applied yet) must not make
    event application less available than it was: the event still applies
    and the route falls back to the receipt-less best-effort refresh. With
    no receipt, every status surface reports ``unknown`` — never applied."""
    from brain_svc.services import pacing_receipts

    try:
        with db.begin_nested():
            view = pacing_receipts.open_receipt(db, **kwargs)
    except Exception as exc:
        logger.warning("pacing application receipt not recorded: %s", type(exc).__name__)
        return None
    return {"receiptId": view["receiptId"], "status": view["status"], "detail": view["detail"]}


def _supersede_receipts_safely(db: Any, **kwargs: Any) -> int:
    from brain_svc.services import pacing_receipts

    try:
        with db.begin_nested():
            return pacing_receipts.supersede_receipts(db, **kwargs)
    except Exception as exc:
        logger.warning("pacing application receipts not superseded: %s", type(exc).__name__)
        return 0


#: BX08 item 1: events after which the affected learners' pacing plans are
#: generated or refreshed (pacing_refresh), not merely flagged. Superseded /
#: ended events need no refresh of their own: the replacement's published
#: event refreshes, and an ended assignment detaches (detached plans are
#: left alone).
PACING_REFRESH_EVENT_TYPES = _PIN_EVENTS


def pacing_refresh_targets(
    db: Any, *, event_type: str, payload: dict
) -> tuple[list[str], str | None]:
    """``(learner_ids, subject)`` whose pacing the route refreshes after an
    APPLIED (not replayed) event commits — ``([], None)`` for events that do
    not create or re-lay plans. Same tenant-guarded scope fan-out as the
    pin."""
    if event_type not in PACING_REFRESH_EVENT_TYPES:
        return [], None
    raw_tenant = payload.get("tenantId")
    tenant_id = str(raw_tenant).strip() or None if raw_tenant is not None else None
    learner_ids = resolve_affected_learner_ids(
        db, str(payload.get("scopeType") or ""), str(payload.get("scopeId") or ""), tenant_id
    )
    subject = str(payload.get("subject") or "").strip() or None
    return learner_ids, subject


def pin_plan_to_live_assignment(
    db: Any, *, plan_id: str, assignment_row: dict | None
) -> None:
    """Stamp a freshly generated plan with the assignment it was paced
    against (``in_sync``) — or leave it explicitly unpinned when no
    published assignment governs the subject (parent/AI scope)."""
    if not assignment_row:
        return
    db.execute(
        text(
            """UPDATE learner_pacing_plans
               SET curriculum_assignment_id = CAST(:aid AS uuid),
                   curriculum_version_id = CAST(:vid AS uuid),
                   curriculum_authority = :authority,
                   curriculum_synced_at = NOW(),
                   rebase_state = 'in_sync'
               WHERE id = CAST(:pid AS uuid)"""
        ),
        {
            "aid": str(assignment_row.get("assignment_id") or assignment_row.get("id")),
            "vid": str(assignment_row.get("version_id") or assignment_row.get("curriculum_version_id")),
            "authority": (str(assignment_row.get("authority_type") or "") or None),
            "pid": plan_id,
        },
    )
