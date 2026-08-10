"""Brain consolidation (ADR 0012 steps 3-5 — GL-A1-2/3/4).

The platform carried TWO Brain lifecycle stores: the canonical shared
``brain_states`` (this service's clone pipeline + approval routes) and the
web BFF's legacy ``learner_brain_profiles`` lifecycle rows, papered over by
family-svc's brain-approval sync. This module is the core-lane half of the
retirement:

  * ``detect_drift`` classifies every web-approved learner against the
    canonical store — the drift alerting ADR 0012 requires for the
    dual-write window;
  * ``maybe_run_drift_sweep`` runs it on a bounded cadence from the clone
    worker loop, emitting metrics + one log line (no PII, counts only);
  * ``plan_backfill`` / ``execute_backfill`` migrate the legacy store's
    HUMAN decisions into the canonical store provenance-preserved:
    an existing canonical row that the web store says a parent approved is
    flipped (approval only — profile content is never overwritten, exactly
    family-svc's contract), and a learner with NO canonical row gets a
    clone job enqueued so the build flows through the real gates. A rebuilt
    profile still parks at review_required — the parent's fresh look at a
    service-built profile is the one act software must not fabricate.

Drift classes:
  * ``missing_canonical`` — web store says approved, no shared row at all
    (teach gate permanently closed for a learner a parent already approved);
  * ``approval_mismatch`` — shared row exists but is not teachable while the
    web store carries a parent approval (the exact case the family-svc
    workaround papers over);
  * ``status_conflict`` — shared row is teachable while the web store says
    declined (reverse drift: canonical must win, but a human should look).
"""
from __future__ import annotations

import json
import logging
import os
import time
import uuid
from datetime import UTC, datetime
from typing import Any

from sqlalchemy import text
from sqlalchemy.orm import Session

from brain_svc._observability import inc_counter, record_histogram

logger = logging.getLogger("brain-svc.consolidation")

DRIFT_CLASSES = ("missing_canonical", "approval_mismatch", "status_conflict")

DRIFT_METRIC = "brain_consolidation_drift_rows"
BACKFILL_METRIC = "brain_consolidation_backfill_total"

_TEACHABLE = ("approved", "amended")

_sweep_state: dict[str, float | None] = {"last": None}


def _now() -> datetime:
    return datetime.now(UTC)


def sweep_interval_seconds() -> int:
    raw = os.environ.get("AIVO_BRAIN_DRIFT_SWEEP_SECONDS", "300").strip()
    try:
        parsed = int(raw)
        return parsed if parsed > 0 else 300
    except ValueError:
        return 300


def _web_approved_rows(db: Session, limit: int) -> list[dict[str, Any]]:
    """Latest web-store lifecycle row per learner that carries a parent
    decision (approved/amended/declined). Bounded; counts stay honest via
    the caller's `truncated` flag."""
    rows = db.execute(
        text(
            """SELECT DISTINCT ON (learner_id)
                      id, learner_id, tenant_id, approval_status,
                      approved_by_parent, revision, updated_at
               FROM learner_brain_profiles
               WHERE approved_by_parent = true
                  OR approval_status IN ('approved', 'amended', 'declined')
               ORDER BY learner_id, revision DESC"""
        )
    ).mappings().all()
    return [dict(r) for r in rows[:limit]]


def _canonical_status(db: Session, learner_id: str) -> dict[str, Any] | None:
    row = db.execute(
        text(
            """SELECT id, approval_status, version FROM brain_states
               WHERE learner_id = :lid ORDER BY version DESC LIMIT 1"""
        ),
        {"lid": learner_id},
    ).mappings().first()
    return dict(row) if row else None


def _web_row_teachable(row: dict[str, Any]) -> bool:
    return bool(row.get("approved_by_parent")) or row.get("approval_status") in _TEACHABLE


def detect_drift(db: Session, limit: int = 500) -> dict[str, Any]:
    """Classify web-approved learners against the canonical store.

    Returns counts per drift class plus bounded per-class samples (ids only —
    no profile content) and `scanned`/`truncated` so a capped scan can never
    read as a complete one.
    """
    web_rows = _web_approved_rows(db, limit + 1)
    truncated = len(web_rows) > limit
    web_rows = web_rows[:limit]

    counts = dict.fromkeys(DRIFT_CLASSES, 0)
    samples: dict[str, list[dict[str, Any]]] = {c: [] for c in DRIFT_CLASSES}

    def _record(cls: str, web: dict[str, Any], canonical: dict[str, Any] | None) -> None:
        counts[cls] += 1
        if len(samples[cls]) < 20:
            samples[cls].append(
                {
                    "learnerId": web["learner_id"],
                    "tenantId": web["tenant_id"],
                    "webProfileId": web["id"],
                    "webRevision": web.get("revision"),
                    "webStatus": web.get("approval_status"),
                    "canonicalStatus": canonical.get("approval_status") if canonical else None,
                    "canonicalVersion": canonical.get("version") if canonical else None,
                }
            )

    for web in web_rows:
        canonical = _canonical_status(db, web["learner_id"])
        web_teachable = _web_row_teachable(web)
        if canonical is None:
            if web_teachable:
                _record("missing_canonical", web, None)
            continue
        canonical_teachable = canonical.get("approval_status") in _TEACHABLE
        if web_teachable and not canonical_teachable:
            _record("approval_mismatch", web, canonical)
        elif not web_teachable and web.get("approval_status") == "declined" and canonical_teachable:
            _record("status_conflict", web, canonical)

    return {
        "scanned": len(web_rows),
        "truncated": truncated,
        "counts": counts,
        "samples": samples,
        "at": _now().isoformat(),
    }


def maybe_run_drift_sweep(db: Session, *, force: bool = False) -> dict[str, Any] | None:
    """Bounded-cadence drift sweep for the worker loop. Exception-safe: a
    sweep failure must never break job processing."""
    now = time.monotonic()
    last = _sweep_state["last"]
    if not force and last is not None and now - last < sweep_interval_seconds():
        return None
    _sweep_state["last"] = now
    try:
        report = detect_drift(db)
    except Exception as exc:  # sweep is observability, not control flow
        logger.warning("brain consolidation drift sweep failed: %s", exc)
        return None
    for cls, count in report["counts"].items():
        record_histogram(DRIFT_METRIC, float(count), {"class": cls})
    total = sum(report["counts"].values())
    if total > 0:
        logger.warning(
            "brain consolidation drift: %s (scanned=%d truncated=%s)",
            json.dumps(report["counts"]),
            report["scanned"],
            report["truncated"],
        )
    return report


def plan_backfill(db: Session, limit: int = 200) -> list[dict[str, Any]]:
    """Derive backfill actions from the current drift report.

    * approval_mismatch → ``flip_approval`` (canonical row exists; only the
      approval status moves, provenance cites the web row);
    * missing_canonical → ``enqueue_build`` (the profile must be BUILT by the
      real pipeline through the real gates — never fabricated here);
    * status_conflict → ``manual_review`` (canonical wins by rule, but a
      recorded decline against a teachable row deserves a human look; no
      automatic action).
    """
    report = detect_drift(db, limit=limit)
    actions: list[dict[str, Any]] = []
    for sample in report["samples"]["approval_mismatch"]:
        actions.append({"action": "flip_approval", **sample})
    for sample in report["samples"]["missing_canonical"]:
        actions.append({"action": "enqueue_build", **sample})
    for sample in report["samples"]["status_conflict"]:
        actions.append({"action": "manual_review", **sample})
    return actions


def execute_backfill(
    db: Session, actions: list[dict[str, Any]], *, dry_run: bool = True
) -> dict[str, Any]:
    """Apply backfill actions. Every applied action emits a durable receipt
    row (brain_state_snapshots trigger ``consolidation_backfill`` for flips;
    a queued brain_clone_jobs row for builds). Dry-run returns the same
    receipt shape with applied=false, so operators diff before acting."""
    receipts: list[dict[str, Any]] = []
    now = _now()
    now_iso = now.isoformat()

    for action in actions:
        kind = str(action.get("action") or "unknown")
        learner_id = str(action.get("learnerId") or "")
        receipt: dict[str, Any] = {**action, "applied": False}

        if kind == "flip_approval" and not dry_run:
            canonical = _canonical_status(db, learner_id)
            if canonical is None or canonical.get("approval_status") in _TEACHABLE:
                receipt["skippedReason"] = "state_changed_since_plan"
            else:
                db.execute(
                    text(
                        """UPDATE brain_states
                           SET approval_status = 'approved', updated_at = :now
                           WHERE id = :bid AND approval_status NOT IN ('approved', 'amended')"""
                    ),
                    {"bid": canonical["id"], "now": now},
                )
                db.execute(
                    text(
                        """INSERT INTO brain_state_snapshots
                            (id, brain_state_id, learner_id, version, trigger, snapshot, created_at)
                           VALUES (:id, :bsid, :lid, :v, 'consolidation_backfill', :snap, :now)"""
                    ),
                    {
                        "id": str(uuid.uuid4()),
                        "bsid": canonical["id"],
                        "lid": learner_id,
                        "v": canonical.get("version") or 1,
                        "snap": json.dumps(
                            {
                                "approvalStatus": "approved",
                                "provenance": {
                                    "source": "brain-svc:consolidation-backfill",
                                    "webProfileId": action.get("webProfileId"),
                                    "webRevision": action.get("webRevision"),
                                    "reason": "parent approval recorded in legacy web store",
                                },
                            }
                        ),
                        "now": now,
                    },
                )
                receipt["applied"] = True

        elif kind == "enqueue_build" and not dry_run:
            open_job = db.execute(
                text(
                    """SELECT id FROM brain_clone_jobs
                       WHERE learner_id = :lid
                         AND status IN ('queued', 'awaiting_required_inputs',
                                        'generating_profile', 'review_required')
                       LIMIT 1"""
                ),
                {"lid": learner_id},
            ).first()
            if open_job:
                receipt["skippedReason"] = "open_job_exists"
            else:
                job_id = f"bcj_{uuid.uuid4()}"
                db.execute(
                    text(
                        """INSERT INTO brain_clone_jobs
                            (id, tenant_id, learner_id, status, created_by,
                             created_at, updated_at)
                           VALUES (:id, :tid, :lid, 'queued',
                                   'brain-svc:consolidation-backfill', :now, :now)"""
                    ),
                    {
                        "id": job_id,
                        "tid": action.get("tenantId"),
                        "lid": learner_id,
                        "now": now_iso,
                    },
                )
                receipt["applied"] = True
                receipt["jobId"] = job_id

        elif kind == "manual_review":
            receipt["skippedReason"] = "requires_human_decision"

        receipts.append(receipt)
        if receipt["applied"]:
            inc_counter(BACKFILL_METRIC, {"action": kind})

    if not dry_run:
        db.commit()
    return {
        "dryRun": dry_run,
        "planned": len(actions),
        "applied": sum(1 for r in receipts if r["applied"]),
        "receipts": receipts,
        "at": now_iso,
    }
