"""Durable Brain Clone job worker (AIVO-P1-09 — the consumer half).

assessment-svc's baseline finalize commits a `brain_clone_jobs` row in THE SAME
transaction as the baseline result and profile revision (the transactional
outbox). This worker is the durable consumer: it claims queued jobs, re-checks
the consent gate, resolves the approved profile revision, and runs the clone
pipeline — turning "a baseline was finalized" into "a Brain Clone exists in
review" without any fire-and-forget HTTP call between services.

Design constraints, stated so they cannot rot silently:

  * STATUS VOCABULARY is the canonical CLONE_STATUSES set
    (docs/brain-clone-state-machine.md). In-flight is `generating_profile`;
    a consent-blocked job parks in `awaiting_required_inputs` and is re-checked
    every pass; a retry goes back to `queued` (backoff = retry_count +
    updated_at); terminal states are `review_required` (built, awaiting the
    human gate), `superseded` (a brain already exists), and `failed`
    (retry budget exhausted — the dead-letter state, carrying failure_code).
  * COPPA GATE: no child's brain is built without a granted, unrevoked consent
    row in the shared `consents` store (data-governance-svc's table). No row =
    fail closed = `awaiting_required_inputs`, with an explanation event a
    parent-facing surface can show truthfully. This is deliberate: if a
    deployment does not sync consent into the canonical store, jobs park
    visibly instead of silently building an AI model of a child.
  * READINESS GATE (ADR 0014 Decision 7): after the consent gate the worker
    rechecks assessment-svc's CANONICAL baseline readiness
    (GET /api/assessments/baseline/{learner_id}/readiness with the internal
    service token). canFinalize=false parks the job with structured,
    PII-safe blocker CODES; an unreachable/non-200 readiness endpoint parks
    it too (`readiness_unavailable`) — the worker never builds blind. A
    pinned policy (brain_clone_jobs.policy_version) that differs from the
    live policyHash still builds when canFinalize=true, but the drift is
    recorded as an event.
  * CLAIMING is a single-row optimistic UPDATE ... WHERE status = :expected —
    atomic under READ COMMITTED, so N replicas never double-build. The loop
    itself is additionally elected by a pg advisory lock, mirroring
    services/outbox.py.
  * EVERY transition appends a brain_clone_job_events row — the append-only
    ledger the watch UI replays instead of invented percentages.
"""
from __future__ import annotations

import json
import logging
import os
import time
import uuid
from datetime import UTC, datetime, timedelta
from typing import Any, cast

import httpx
from sqlalchemy import text
from sqlalchemy.engine import CursorResult
from sqlalchemy.orm import Session

from brain_svc._observability import inc_counter, record_histogram

logger = logging.getLogger("brain-svc.clone-job-worker")

# ── Phase 12 observability (ADR 0014 Decision 7) ────────────────────────────
# Counter: one increment per PARK DECISION REASON when a claimed job goes
# (back) to awaiting_required_inputs. Reason labels are bounded machine code
# FAMILIES only — consent_missing / readiness_unavailable / the blocker-code
# family before any ':' detail — never member names, ids, or narratives.
CLONE_WAITING_METRIC = "clone_waiting_required_inputs_total"
# Histogram: wall-clock seconds of one canonical readiness recheck call
# against assessment-svc (success or fail — the fail-closed path is exactly
# the one worth watching).
READINESS_RECHECK_LATENCY_METRIC = "clone_readiness_recheck_duration_seconds"


def park_reason_families(readiness: dict[str, Any]) -> list[str]:
    """Bounded reason-label families for a canFinalize=false park.

    Strips each blocker code to its family (the part before ':'), dedupes
    preserving order, and falls back to `not_finalizable` when the projection
    carries no usable codes — mirroring readiness_blocker_codes' fallback.
    """
    families: list[str] = []
    for blocker in readiness.get("blockers") or []:
        if isinstance(blocker, dict) and blocker.get("code"):
            family = str(blocker["code"]).split(":", 1)[0]
            if family and family not in families:
                families.append(family)
    return families or ["not_finalizable"]


def _count_park(reason: str) -> None:
    inc_counter(CLONE_WAITING_METRIC, {"reason": reason})

# Advisory-lock key for single-drainer election (distinct from the adaptive
# outbox drain key in services/outbox.py).
_WORKER_LOCK_KEY = 0x41F0_C10E

MAX_RETRIES = 5
_BASE_BACKOFF_SECONDS = 15
_MAX_BACKOFF_SECONDS = 600


def _now() -> datetime:
    return datetime.now(UTC)


def _iso(dt: datetime) -> str:
    return dt.isoformat()


def backoff_seconds(retry_count: int) -> int:
    """Exponential backoff, capped: 15s, 30s, 60s, ... up to 10 minutes."""
    return min(_MAX_BACKOFF_SECONDS, _BASE_BACKOFF_SECONDS * (2 ** max(0, retry_count)))


def is_due(status: str, retry_count: int, updated_at: str | None, now: datetime | None = None) -> bool:
    """Claim-eligibility for a candidate row (pure — unit-tested).

    `queued` with retries waits out its backoff (updated_at is the time of the
    last failure); `awaiting_required_inputs` is re-checked on a fixed cadence
    so a consent granted later un-parks the job without any extra signal.
    """
    now = now or _now()
    if status not in ("queued", "awaiting_required_inputs"):
        return False
    if updated_at is None:
        return True
    try:
        last = datetime.fromisoformat(updated_at)
        if last.tzinfo is None:
            last = last.replace(tzinfo=UTC)
    except ValueError:
        return True
    if status == "awaiting_required_inputs":
        return now - last >= timedelta(seconds=_BASE_BACKOFF_SECONDS)
    if retry_count <= 0:
        return True
    return now - last >= timedelta(seconds=backoff_seconds(retry_count - 1))


def consent_types() -> list[str]:
    raw = os.environ.get("BRAIN_CLONE_CONSENT_TYPES", "child_data_collection,ai_personalization")
    return [t.strip() for t in raw.split(",") if t.strip()]


def _assessment_svc_url() -> str:
    """assessment-svc base URL; dev default mirrors its default port (3012).
    In production the env var must point at the real service — an unreachable
    URL fails CLOSED (jobs park as awaiting_required_inputs, never build)."""
    return (os.environ.get("ASSESSMENT_SVC_URL") or "http://localhost:3012").rstrip("/")


async def fetch_baseline_readiness(learner_id: str) -> dict[str, Any] | None:
    """Fetch canonical baseline readiness from assessment-svc (ADR 0014 D7).

    Returns the readiness projection dict on HTTP 200, or None for ANY other
    outcome (non-200, timeout, connection failure, non-JSON body). Callers
    must treat None as "readiness unavailable" and fail CLOSED. Module-level
    and injected by name so tests monkeypatch it without touching httpx.
    """
    url = f"{_assessment_svc_url()}/api/assessments/baseline/{learner_id}/readiness"
    headers = {
        "x-service-token": os.environ.get("INTERNAL_SERVICE_TOKEN", ""),
        "x-internal-service": "brain-svc",
    }
    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            resp = await client.get(url, headers=headers)
        if resp.status_code != 200:
            logger.warning(
                "baseline readiness fetch for learner returned HTTP %s", resp.status_code
            )
            return None
        body = resp.json()
        if not isinstance(body, dict):
            return None
        return body
    except Exception as exc:  # unreachable / timeout / bad JSON — fail closed
        logger.warning("baseline readiness fetch failed: %s", exc)
        return None


def readiness_blocker_codes(readiness: dict[str, Any]) -> list[str]:
    """PII-safe machine codes from the readiness projection's blockers.

    Only the `code` field is kept (never member names/emails), namespaced
    `readiness:` so downstream consumers can tell these from consent parking.
    """
    codes: list[str] = []
    for blocker in readiness.get("blockers") or []:
        if isinstance(blocker, dict) and blocker.get("code"):
            codes.append(f"readiness:{blocker['code']}")
    if not codes:
        codes.append("readiness:not_finalizable")
    return codes


def _has_active_consent(db: Session, learner_id: str) -> bool:
    """Granted, unrevoked consent in the SHARED consent store (fail closed)."""
    types = consent_types()
    placeholders = ", ".join(f":t{i}" for i in range(len(types)))
    params: dict[str, Any] = {f"t{i}": t for i, t in enumerate(types)}
    params["lid"] = learner_id
    # S608: the interpolated fragment is ":t0, :t1, ..." — parameter NAMES
    # generated from enumerate() above, never input text; every VALUE is bound.
    row = db.execute(
        text(
            f"""SELECT 1 FROM consents
                WHERE subject_id = :lid AND granted = true AND revoked_at IS NULL
                AND consent_type IN ({placeholders}) LIMIT 1"""  # noqa: S608
        ),
        params,
    ).first()
    return row is not None


def _append_event(
    db: Session,
    job: dict[str, Any],
    status: str,
    explanation: str,
    failure_reason: str | None = None,
    stage: str | None = None,
) -> None:
    """Append one ledger row. `stage` is the explanatory StageId
    (packages/db STAGE_IDS) for the pipeline milestone this event narrates —
    populated ONLY for milestones the worker genuinely performs, never as
    progress theater (GL-A1-7)."""
    db.execute(
        text(
            """INSERT INTO brain_clone_job_events
               (id, job_id, tenant_id, learner_id, status, stage, source, explanation,
                failure_reason, profile_revision, created_at)
               VALUES (:id, :jid, :tid, :lid, :status, :stage, :source, :explanation,
                       :failure, :rev, :now)"""
        ),
        {
            "id": f"bcje_{uuid.uuid4()}",
            "jid": job["id"],
            "tid": job["tenant_id"],
            "lid": job["learner_id"],
            "status": status,
            "stage": stage,
            "source": "brain-svc:clone-job-worker",
            "explanation": explanation,
            "failure": failure_reason,
            "rev": job.get("profile_revision"),
            "now": _iso(_now()),
        },
    )


def _set_status(db: Session, job_id: str, expected: str, **fields: Any) -> bool:
    """Optimistic single-row transition; returns False when a peer won."""
    # S608: `sets` interpolates COLUMN NAMES supplied by this module's own
    # call sites (status/started_at/...), never external input; values bound.
    sets = ", ".join(f"{k} = :{k}" for k in fields)
    result = db.execute(
        text(f"UPDATE brain_clone_jobs SET {sets} WHERE id = :id AND status = :expected"),  # noqa: S608
        {**fields, "id": job_id, "expected": expected},
    )
    # DML executes return a CursorResult at runtime; the base Result type the
    # stubs infer has no rowcount, so narrow explicitly.
    return cast("CursorResult[Any]", result).rowcount > 0


def _hold_claim(db: Session, job: dict[str, Any], now: str) -> bool:
    """Lock only the still-claimed revision. A rebaseline may re-point the
    open job while readiness is in flight or when the generator commits.
    Never stamp the old build's result on a replacement revision.
    """
    held = db.execute(
        text(
            """UPDATE brain_clone_jobs SET updated_at = :now
               WHERE id = :jid AND tenant_id = :tid AND learner_id = :lid
                 AND status = 'generating_profile'
                 AND profile_revision IS NOT DISTINCT FROM :rev
                 AND source_snapshot_hash IS NOT DISTINCT FROM :snapshot"""
        ),
        {"jid": job["id"], "tid": job["tenant_id"], "lid": job["learner_id"], "now": now,
         "rev": job.get("profile_revision"), "snapshot": job.get("source_snapshot_hash")},
    )
    if cast("CursorResult[Any]", held).rowcount > 0:
        return True
    # A re-pointed in-flight job must be claimed again and pass both gates
    # under its new pins. Leave a completed or cancelled job alone.
    db.execute(
        text(
            """UPDATE brain_clone_jobs SET status = 'queued', updated_at = :now
               WHERE id = :jid AND tenant_id = :tid AND learner_id = :lid AND status = 'generating_profile'"""
        ),
        {"jid": job["id"], "tid": job["tenant_id"], "lid": job["learner_id"], "now": now},
    )
    db.commit()
    return False


async def process_one_job(db: Session, job: dict[str, Any]) -> str:
    """Drive one claimed job to its next state. Returns the resulting status.

    The job is already in `generating_profile` (claimed by the caller). This
    function must not raise for business outcomes — only for infrastructure
    errors, which the caller converts into a retry/failed transition.
    """
    from brain_svc.models.database import bind_tenant
    from brain_svc.models.schemas import BrainCloneRequest
    from brain_svc.services.clone_inputs import hydrate_clone_request

    bind_tenant(db, job.get("tenant_id"))
    from brain_svc.services.clone_pipeline import (
        GENERATOR_VERSION,
        clone_brain,
        rebuild_brain_from_new_evidence,
    )

    now_iso = _iso(_now())
    learner_id = job["learner_id"]

    # COPPA gate — fail closed on the canonical consent store.
    if not _has_active_consent(db, learner_id):
        _set_status(
            db, job["id"], "generating_profile",
            status="awaiting_required_inputs", updated_at=now_iso,
        )
        _append_event(
            db, job, "awaiting_required_inputs",
            "Waiting for a guardian consent record before building — no granted, "
            "unrevoked consent found in the consent store.",
            stage="gathering_input",
        )
        db.commit()
        _count_park("consent_missing")
        return "awaiting_required_inputs"

    # Canonical readiness recheck (ADR 0014 Decision 7) — fail closed.
    recheck_started = time.monotonic()
    readiness = await fetch_baseline_readiness(learner_id)
    record_histogram(READINESS_RECHECK_LATENCY_METRIC, time.monotonic() - recheck_started)
    if readiness is None:
        _set_status(
            db, job["id"], "generating_profile",
            status="awaiting_required_inputs", updated_at=now_iso,
        )
        _append_event(
            db, job, "awaiting_required_inputs",
            "Could not verify care-team baseline readiness (assessment-svc "
            "unreachable or returned an error). Building without the canonical "
            "readiness answer is not allowed; this job will be rechecked.",
            failure_reason="readiness_unavailable",
            stage="gathering_input",
        )
        db.commit()
        _count_park("readiness_unavailable")
        return "awaiting_required_inputs"

    if not readiness.get("canFinalize"):
        codes = readiness_blocker_codes(readiness)
        _set_status(
            db, job["id"], "generating_profile",
            status="awaiting_required_inputs", updated_at=now_iso,
        )
        # Structured blocker CODES only — never member names or narratives.
        _append_event(
            db, job, "awaiting_required_inputs",
            "Waiting for required care-team inputs before building: "
            + ", ".join(codes),
            failure_reason=";".join(codes)[:500],
            stage="gathering_input",
        )
        db.commit()
        for family in park_reason_families(readiness):
            _count_park(family)
        return "awaiting_required_inputs"

    if not _hold_claim(db, job, now_iso):
        return "queued"

    # Policy drift: the job was queued under a pinned policy hash. A differing
    # live hash does NOT block (canFinalize above is the gate) but must be
    # visible in the ledger — the build proceeds under a newer policy than the
    # one the finalize pinned.
    pinned_policy = job.get("policy_version")
    live_policy = readiness.get("policyHash")
    if pinned_policy and live_policy and pinned_policy != live_policy:
        _append_event(
            db, job, "generating_profile",
            "Readiness policy drift: this job was queued under pinned policy "
            f"{pinned_policy} but the live requirement policy is {live_policy}. "
            "canFinalize=true under the live policy, so the build proceeds.",
            stage="gathering_input",
        )

    # Resolve the approved revision pin (same rule as the clone route: only a
    # human-approved revision may drive instruction-facing content).
    request = BrainCloneRequest(learner_id=learner_id, tenant_id=job["tenant_id"])
    approved = db.execute(
        text(
            """SELECT id, profile_version, bundle_snapshot_id, source_baseline_session_id, measured_from_revision_id
               FROM learner_adaptive_profiles
               WHERE tenant_id = :tid AND learner_id = :lid AND review_status = 'approved'
               ORDER BY profile_version DESC LIMIT 1"""
        ),
        {"tid": job["tenant_id"], "lid": learner_id},
    ).mappings().first()
    queued = job.get("profile_revision")
    if queued is not None and (not approved or approved["profile_version"] != queued):
        # Jobs predating both the readiness pin and Discovery linkage used
        # the latest approved revision. A tracked round must match exactly.
        tracked = job.get("source_snapshot_hash") or (approved and (
            approved.get("source_baseline_session_id") or approved.get("measured_from_revision_id")
        ))
        if not tracked:
            tracked = db.execute(
                text(
                    """SELECT id FROM learner_adaptive_profiles
                       WHERE tenant_id = :tid AND learner_id = :lid AND profile_version = :version
                         AND (source_baseline_session_id IS NOT NULL OR measured_from_revision_id IS NOT NULL)"""
                ),
                {"tid": job["tenant_id"], "lid": learner_id, "version": queued},
            ).first()
        if tracked:
            newer = bool(approved and approved["profile_version"] > queued)
            status = "superseded" if newer else "awaiting_required_inputs"
            _set_status(db, job["id"], "generating_profile", status=status, updated_at=now_iso,
                        **({"completed_at": now_iso} if newer else {}))
            _append_event(
                db, job, status,
                "A newer approved profile governs this learner." if newer
                else "Waiting for approval of the queued profile revision.",
                failure_reason=None if newer else "profile_revision_unavailable",
                stage="checking_evidence",
            )
            db.commit()
            if not newer:
                _count_park("profile_revision_unavailable")
            return status
    if approved:
        request.learning_profile_revision_id = str(approved["id"])
        request.learning_profile_version = approved["profile_version"]
        if approved["bundle_snapshot_id"]:
            request.bundle_snapshot_id = str(approved["bundle_snapshot_id"])
        _append_event(
            db, job, "generating_profile",
            f"Pinned approved profile revision v{approved['profile_version']} "
            f"({approved['id']}) as this build's evidence source.",
            stage="checking_evidence",
        )

    # The exact pins this build consumes, stamped on the job so a completed
    # row always answers WHICH generator ran over WHICH evidence (GL-A1-8:
    # generator_version / assessment_versions were declared but never
    # written by the worker).
    build_pins = json.dumps(
        {
            "learningProfileRevisionId": request.learning_profile_revision_id,
            "learningProfileVersion": request.learning_profile_version,
            "bundleSnapshotId": request.bundle_snapshot_id,
            "queuedProfileRevision": job.get("profile_revision"),
            "queuedSourceSnapshotHash": job.get("source_snapshot_hash"),
        }
    )

    # J4: the build reads the learner's real evidence, not just the pin.
    loaded = hydrate_clone_request(db, request)
    _append_event(
        db, job, "generating_profile",
        "Building the Brain profile from the pinned evidence"
        + (f" ({', '.join(loaded)})." if loaded else "."),
        stage="creating_brain",
    )
    result = clone_brain(db, request)
    if not _hold_claim(db, job, now_iso):
        return "queued"

    if isinstance(result, dict) and result.get("error"):
        # A brain already exists (built by another path, or by a previous
        # baseline). The missing state-machine edge (GL-A1-8): when this job
        # pins a NEWER approved revision than the one the existing brain was
        # built from, the existing revision is superseded by new authorized
        # evidence — rebuild it (born pending_parent_review) instead of
        # silently discarding the new evidence.
        existing = db.execute(
            text(
                """SELECT id, version, learning_profile_version FROM brain_states
                   WHERE learner_id = :lid ORDER BY version DESC LIMIT 1"""
            ),
            {"lid": learner_id},
        ).mappings().first()
        existing_lpv = existing.get("learning_profile_version") if existing else None
        job_lpv = request.learning_profile_version
        has_newer_evidence = (
            existing is not None
            and job_lpv is not None
            and (existing_lpv is None or int(job_lpv) > int(existing_lpv))
        )

        if has_newer_evidence:
            rebuild = rebuild_brain_from_new_evidence(db, request)
            if not _hold_claim(db, job, now_iso):
                return "queued"
            if not (isinstance(rebuild, dict) and rebuild.get("error")):
                _set_status(
                    db, job["id"], "generating_profile",
                    status="review_required", completed_at=now_iso, updated_at=now_iso,
                    generator_version=GENERATOR_VERSION, assessment_versions=build_pins,
                )
                _append_event(
                    db, job, "review_required",
                    "Existing brain was built from profile revision "
                    f"v{existing_lpv if existing_lpv is not None else 'unknown'}; this job "
                    f"carries newly approved revision v{job_lpv}. The prior revision is "
                    f"superseded: rebuilt as version {rebuild.get('version')} and waiting "
                    "for guardian review and approval.",
                    stage="review_approval",
                )
                db.commit()
                return "review_required"
            # Fall through to moot-supersede when the rebuild found nothing to
            # rebuild (raced with a concurrent deletion).

        _set_status(
            db, job["id"], "generating_profile",
            status="superseded", completed_at=now_iso, updated_at=now_iso,
            generator_version=GENERATOR_VERSION, assessment_versions=build_pins,
        )
        _append_event(
            db, job, "superseded",
            f"A brain already exists for this learner ({result.get('brain_state_id', 'unknown')}) "
            f"built from profile revision v{existing_lpv if existing_lpv is not None else 'unknown'}, "
            f"which is not older than this job's evidence (v{job_lpv if job_lpv is not None else 'unknown'}); "
            "this build is superseded, not failed.",
            stage="checking_evidence",
        )
        db.commit()
        return "superseded"

    # Built. The clone is born pending_parent_review — the job parks at
    # review_required and the HUMAN gate takes over from here.
    _set_status(
        db, job["id"], "generating_profile",
        status="review_required", completed_at=now_iso, updated_at=now_iso,
        generator_version=GENERATOR_VERSION, assessment_versions=build_pins,
    )
    _append_event(
        db, job, "review_required",
        "Brain Clone generated and validated; waiting for guardian review and approval.",
        stage="review_approval",
    )
    db.commit()
    return "review_required"


def _handle_failure(db: Session, job: dict[str, Any], err: Exception) -> str:
    db.rollback()
    now_iso = _iso(_now())
    retry_count = int(job.get("retry_count") or 0) + 1
    if retry_count > MAX_RETRIES:
        _set_status(
            db, job["id"], "generating_profile",
            status="failed", failed_at=now_iso, updated_at=now_iso,
            retry_count=retry_count, failure_code="max_retries_exceeded",
        )
        _append_event(
            db, job, "failed",
            f"Build failed {retry_count} times; giving up (dead-letter). Last error: {err}",
            failure_reason="max_retries_exceeded",
        )
        db.commit()
        return "failed"
    _set_status(
        db, job["id"], "generating_profile",
        status="queued", updated_at=now_iso, retry_count=retry_count,
    )
    _append_event(
        db, job, "queued",
        f"Build attempt {retry_count} failed; retrying in ~{backoff_seconds(retry_count - 1)}s. Error: {err}",
        failure_reason=str(err)[:500],
    )
    db.commit()
    return "queued"


async def run_worker_pass(db: Session, batch_limit: int = 10) -> dict[str, int]:
    """Claim and process due jobs once. Returns counters for logging/tests."""
    stats = {"claimed": 0, "review_required": 0, "superseded": 0, "awaiting": 0, "requeued": 0, "failed": 0}
    rows = db.execute(
        text(
            """SELECT id, tenant_id, learner_id, profile_revision, retry_count, status,
                      updated_at, policy_version, source_snapshot_hash
               FROM brain_clone_jobs
               WHERE status IN ('queued', 'awaiting_required_inputs')
               ORDER BY created_at LIMIT :n"""
        ),
        {"n": batch_limit},
    ).mappings().all()

    for row in rows:
        job = dict(row)
        if not is_due(job["status"], int(job.get("retry_count") or 0), job.get("updated_at")):
            continue
        claimed = _set_status(
            db, job["id"], job["status"],
            status="generating_profile", started_at=_iso(_now()), updated_at=_iso(_now()),
        )
        db.commit()
        if not claimed:
            continue  # a peer worker won the row
        stats["claimed"] += 1
        try:
            outcome = await process_one_job(db, job)
        except Exception as err:  # infrastructure failure → retry/dead-letter
            logger.exception("clone job %s failed", job["id"])
            outcome = _handle_failure(db, job, err)
        if outcome == "review_required":
            stats["review_required"] += 1
        elif outcome == "superseded":
            stats["superseded"] += 1
        elif outcome == "awaiting_required_inputs":
            stats["awaiting"] += 1
        elif outcome == "queued":
            stats["requeued"] += 1
        elif outcome == "failed":
            stats["failed"] += 1

    # ADR 0012 drift alerting (GL-A1-3): bounded-cadence sweep of the legacy
    # web lifecycle store against the canonical one. Observability only —
    # exception-safe inside, never affects job processing.
    from brain_svc.services.consolidation import maybe_run_drift_sweep

    maybe_run_drift_sweep(db)
    return stats


async def recheck_learner_jobs(db: Session, learner_id: str) -> int:
    """Event-driven readiness recheck (ADR 0014 Decision 7).

    Called by the internal recheck route when assessment-svc (or any producer
    of readiness-relevant events) signals that a learner's readiness inputs
    moved. Resets the recheck clock (updated_at=now, retry_count=0) on the
    learner's PARKED jobs and immediately runs one worker pass over them —
    so a consent grant / teacher submission un-parks the clone within the
    request, not on the next 15s poll. Returns the number of jobs rechecked.
    """
    now_iso = _iso(_now())
    db.execute(
        text(
            """UPDATE brain_clone_jobs SET updated_at = :now, retry_count = 0
               WHERE learner_id = :lid AND status = 'awaiting_required_inputs'"""
        ),
        {"now": now_iso, "lid": learner_id},
    )
    db.commit()

    rows = db.execute(
        text(
            """SELECT id, tenant_id, learner_id, profile_revision, retry_count, status,
                      updated_at, policy_version, source_snapshot_hash
               FROM brain_clone_jobs
               WHERE learner_id = :lid AND status = 'awaiting_required_inputs'
               ORDER BY created_at"""
        ),
        {"lid": learner_id},
    ).mappings().all()

    rechecked = 0
    for row in rows:
        job = dict(row)
        claimed = _set_status(
            db, job["id"], "awaiting_required_inputs",
            status="generating_profile", started_at=now_iso, updated_at=now_iso,
        )
        db.commit()
        if not claimed:
            continue  # a peer worker claimed it first — it IS being rechecked
        rechecked += 1
        try:
            await process_one_job(db, job)
        except Exception as err:  # infrastructure failure → retry/dead-letter
            logger.exception("clone job %s recheck failed", job["id"])
            _handle_failure(db, job, err)
    return rechecked


async def run_clone_job_worker_loop(session_factory, interval_seconds: int = 10) -> None:
    """Fleet-safe worker loop: pg advisory lock elects one worker at a time
    (mirrors services/outbox.py run_outbox_drain_loop)."""
    import asyncio

    while True:
        try:
            db: Session = session_factory()
            try:
                acquired = db.execute(
                    text("SELECT pg_try_advisory_lock(:key)"), {"key": _WORKER_LOCK_KEY}
                ).scalar()
                if acquired:
                    try:
                        stats = await run_worker_pass(db)
                        if stats["claimed"]:
                            logger.info("clone-job worker pass: %s", stats)
                    finally:
                        db.execute(
                            text("SELECT pg_advisory_unlock(:key)"), {"key": _WORKER_LOCK_KEY}
                        )
                        db.commit()
            finally:
                db.close()
        except Exception:  # loop must survive transient DB outages / absent tables
            logger.exception("clone-job worker pass failed")
        await asyncio.sleep(interval_seconds)
