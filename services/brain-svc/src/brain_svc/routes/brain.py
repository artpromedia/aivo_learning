import contextlib
import json
import logging
import os
import uuid
from datetime import UTC, datetime
from typing import Any

import httpx
from fastapi import APIRouter, Body, Depends, Header, HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session

from brain_svc.audit import emit_brain_audit, emit_child_profile_disclosure
from brain_svc.auth import AuthClaims, require_auth
from brain_svc.contracts.approval_contract import (
    BrainProfileApprovalRecord,
    assert_can_teach,
)
from brain_svc.contracts.change_contract import (
    BrainProfileChangeRecord,
    change_requires_ack,
)
from brain_svc.models.database import get_db
from brain_svc.models.schemas import (
    BrainAmendRequest,
    BrainApproveRequest,
    BrainCloneRequest,
    BrainDeclineRequest,
    BrainRollbackRequest,
    DiscoveryResults,
    ParentAssessmentData,
)
from brain_svc.services.access_control import safe_json_parse, verify_learner_access
from brain_svc.services.amendments import apply_parent_modifications
from brain_svc.services.clone_job_worker import (
    _has_active_consent,
    fetch_baseline_readiness,
    readiness_blocker_codes,
    recheck_learner_jobs,
    run_worker_pass,
)
from brain_svc.services.clone_pipeline import SEED_TEMPLATES, clone_brain
from brain_svc.services.master_brain import (
    apply_master_upgrade,
    propagate_upgrade,
    seed_master_brain,
)
from brain_svc.services.regression import assess_skill_regression

logger = logging.getLogger("brain-svc.routes.brain")


def _current_learning_evidence(db: Session, learner_id: str) -> list[dict[str, Any]]:
    """Read the same learning-owned projection as planning/recommendations, never a best-ever fold."""
    rows = db.execute(text("""SELECT e.* FROM learning_current_skill_evidence e
        JOIN learners l ON l.id = e.learner_id AND l.tenant_id = e.tenant_id
        WHERE e.learner_id = :lid ORDER BY e.subject_key, e.skill_id"""), {"lid": learner_id}).mappings().all()
    return [_to_camel_case(dict(r)) for r in rows]

LEARNING_SVC_URL = os.environ.get("LEARNING_SVC_URL", "http://localhost:3005")
RECOMMENDATION_SVC_URL = os.environ.get(
    "RECOMMENDATION_SVC_URL", "http://localhost:3066"
)
# Sprint C-16 — web-v2 owns the contributor surfaces + acknowledgement records;
# on approval brain-svc signals it (best-effort) to derive + send the "your
# input shaped X" acknowledgements. Defaults to the dev web-v2 port.
WEB_SVC_URL = os.environ.get("WEB_SVC_URL", "http://localhost:5000")

router = APIRouter()


def _utcnow() -> datetime:
    """Naive UTC now — drop-in for the deprecated ``datetime.utcnow()``."""
    return datetime.now(UTC).replace(tzinfo=None)


def _profile_recommendations_v2_enabled() -> bool:
    """V2 recommendation loop flag. Default ON when unset — the TS emitters
    default ON, and the historic OFF default here silently severed the
    regression path in any environment that didn't set the flag."""
    raw = os.environ.get("AIVO_FEATURE_PROFILE_RECOMMENDATIONS_V2", "")
    if not raw.strip():
        return True
    return raw.strip().lower() not in {"0", "false", "no", "off"}


def build_regression_signals(regressions: list[dict]) -> list[dict]:
    """Map regression-evaluator output to recommendation-svc signals.

    The evaluator emits ``drop`` / ``previousMastery`` / ``currentMastery`` /
    ``skillId`` / ``confidence`` (plus ``nObs``/``trend`` when the model path
    ran). The historic emitter read ``delta``/``previous``/``current`` —
    keys that never existed — so every signal was value 0.0 with a
    "None -> None" summary. This mapping is pinned by
    tests/test_regression_signal_mapping.py.
    """
    signals: list[dict] = []
    for reg in regressions:
        drop = float(reg.get("drop") or 0.0)
        previous = reg.get("previousMastery")
        current = reg.get("currentMastery")
        domain = reg.get("domain", "domain")
        signals.append(
            {
                "source": "regression_check",
                "metric": "mastery_signal",
                # Negative: a regression signal proposes a DOWNWARD review.
                "value": -abs(drop),
                "summary": (
                    f"Sustained regression in {domain}: "
                    f"{previous} -> {current} (drop {drop:.3f})"
                ),
                "metadata": {
                    "subjectKey": domain,
                    "skillId": reg.get("skillId"),
                    "drop": drop,
                    "previousMastery": previous,
                    "currentMastery": current,
                    "nObs": reg.get("nObs"),
                    "trend": reg.get("trend", "declining"),
                    "confidence": reg.get("confidence"),
                    "analysisId": reg.get("analysisId"),
                },
            }
        )
    return signals


def _maybe_emit_regression_candidates(
    db, learner_id: str, tenant_id: str | None, regressions: list[dict]
) -> None:
    """Durable regression-signal emission (ADR 0011): enqueue ONE outbox row
    in the caller's transaction; the drain loop delivers with service auth,
    response inspection, and bounded retry. Never fire-and-forget HTTP."""
    if not _profile_recommendations_v2_enabled():
        return
    if not regressions:
        return
    from brain_svc.services.outbox import enqueue_adaptive_event

    analysis_ids = ",".join(
        str(reg.get("analysisId") or reg.get("skillId") or i)
        for i, reg in enumerate(regressions)
    )
    enqueue_adaptive_event(
        db,
        event_type="brain.regression_signals",
        payload={
            "learnerId": learner_id,
            "tenantId": tenant_id,
            "signals": build_regression_signals(regressions),
            "currentProfile": {},
        },
        audience="recommendation-svc",
        target_path="/api/recommendations/candidates",
        idempotency_key=f"regression-signals:{learner_id}:{analysis_ids}",
        tenant_id=tenant_id,
        learner_id=learner_id,
        aggregate_type="regression_check",
    )

# Roles that, when reading a child's profile, constitute a FERPA cross-role
# disclosure (ADR 0042 §5). A parent reading their own child, or a trusted
# service/admin principal, is not a cross-role read. TEACHER / CAREGIVER /
# THERAPIST reading a learner's profile IS — record it.
_CROSS_ROLE_READER_ROLES = {"TEACHER", "CAREGIVER", "THERAPIST"}


async def _maybe_record_disclosure(
    auth: AuthClaims, learner_id: str, *, surface: str, data_class: str
) -> None:
    """Emit a CHILD_PROFILE_DISCLOSED event when a non-parent role reads a
    child's brain profile. Best-effort; never raises."""
    role = getattr(auth, "role", None)
    if role not in _CROSS_ROLE_READER_ROLES:
        return
    await emit_child_profile_disclosure(
        tenant_id=getattr(auth, "tenant_id", None),
        learner_id=learner_id,
        reader_user_id=getattr(auth, "user_id", None) or getattr(auth, "sub", None),
        reader_role=role,
        surface=surface,
        data_class=data_class,
    )


def _snake_to_camel(name: str) -> str:
    components = name.split('_')
    return components[0] + ''.join(x.title() for x in components[1:])

def _to_camel_case(data: dict) -> dict:
    result = {}
    for key, value in data.items():
        camel_key = _snake_to_camel(key)
        parsed = value
        if isinstance(value, str):
            # Best effort: JSON columns arrive as text; non-JSON strings stay as-is.
            with contextlib.suppress(json.JSONDecodeError, TypeError):
                parsed = json.loads(value)
        result[camel_key] = parsed
    return result


def _emit_brain_change(
    db: Session,
    *,
    tenant_id: str,
    learner_id: str,
    brain_profile_id: str,
    revision: int,
    kind: str,
    fields: list,
    summary: str,
    source: str,
) -> None:
    """Sprint C-13 — write one shared-shape change record to the cross-stack
    ``brain_profile_changes`` table (the same table web-v2 reads for the "what
    changed since you approved" timeline; in production both stacks share one
    Postgres). Validated through ``BrainProfileChangeRecord`` so a drift from the
    shared contract is caught here, not downstream. ``requires_ack`` is the
    contract-derived structural flag — never set ad-hoc. Caller commits.

    Best-effort by contract: a change-capture failure must never break the
    mutation that triggered it (the brain must keep working). The
    ``brain_profile_changes`` table may not exist in every legacy schema, so the
    insert is guarded.
    """
    record = BrainProfileChangeRecord(
        id=str(uuid.uuid4()),
        tenantId=str(tenant_id or ""),
        learnerId=str(learner_id),
        brainProfileId=str(brain_profile_id),
        revision=int(revision or 1),
        kind=kind,
        fields=list(fields or []),
        summary=summary,
        source=source,
        requiresAck=change_requires_ack(kind),
        ackedAt=None,
        reminderSentAt=None,
        createdAt=_utcnow().isoformat(),
    )
    try:
        db.execute(
            text(
                """INSERT INTO brain_profile_changes
                    (id, tenant_id, learner_id, brain_profile_id, revision, kind,
                     fields, summary, source, requires_ack, acked_at,
                     reminder_sent_at, created_at)
                    VALUES (:id, :tid, :lid, :bpid, :rev, :kind, :fields, :summary,
                            :source, :req, NULL, NULL, :now)"""
            ),
            {
                "id": record.id,
                "tid": record.tenantId,
                "lid": record.learnerId,
                "bpid": record.brainProfileId,
                "rev": record.revision,
                "kind": record.kind,
                "fields": json.dumps(record.fields),
                "summary": record.summary,
                "source": record.source,
                "req": record.requiresAck,
                "now": record.createdAt,
            },
        )
    except Exception:  # pragma: no cover — table may be absent in legacy schema
        return

@router.post("/clone")
async def clone_brain_endpoint(request: BrainCloneRequest, db: Session = Depends(get_db), auth: AuthClaims = Depends(require_auth)):
    _verify_parent_access(db, auth, request.learner_id)

    # COPPA gate (ADR 0014 Decision 7) — the SAME fail-closed predicate the
    # durable clone-job worker enforces (granted, unrevoked row in the shared
    # consents store). Without this, the direct clone route was an alternate
    # path around the worker's consent parking.
    if not _has_active_consent(db, request.learner_id):
        raise HTTPException(status_code=403, detail="consent_required")

    # Canonical readiness gate — same fail-closed recheck as the worker: an
    # unreachable readiness endpoint or canFinalize=false refuses the build
    # with structured, PII-safe blocker codes. No route may build blind.
    readiness = await fetch_baseline_readiness(request.learner_id)
    if readiness is None:
        raise HTTPException(
            status_code=409,
            detail={
                "error": "readiness_incomplete",
                "code": "readiness_unavailable",
                "blockers": ["readiness:readiness_unavailable"],
            },
        )
    if not readiness.get("canFinalize"):
        raise HTTPException(
            status_code=409,
            detail={
                "error": "readiness_incomplete",
                "code": "readiness_incomplete",
                "blockers": readiness_blocker_codes(readiness),
            },
        )

    completed_pa = db.execute(
        text("""SELECT id FROM parent_assessments WHERE learner_id = :lid
                AND completed_at IS NOT NULL ORDER BY created_at DESC LIMIT 1"""),
        {"lid": request.learner_id}
    ).first()
    if not completed_pa:
        raise HTTPException(status_code=403, detail="Parent assessment must be completed before building a Brain")

    # Baseline prerequisite — CURRENT tables first (P1 fix: this used to check
    # only assessment_attempts.type='discovery_adventure', a retired flow, so a
    # learner who completed the production server-authoritative adaptive
    # baseline could never build a Brain here). Order of proof:
    #   1. a learner_adaptive_profiles revision (written by adaptive finalize —
    #      the canonical "baseline produced a profile" record);
    #   2. a finalized adaptive_baseline_sessions row (finalized_at is set only
    #      after every downstream write committed);
    #   3. the legacy discovery_adventure attempt, kept ONLY as a fallback for
    #      pre-migration learners.
    completed_baseline = db.execute(
        text("""SELECT id FROM learner_adaptive_profiles WHERE learner_id = :lid
                ORDER BY profile_version DESC LIMIT 1"""),
        {"lid": request.learner_id}
    ).first()
    if not completed_baseline:
        completed_baseline = db.execute(
            text("""SELECT id FROM adaptive_baseline_sessions
                    WHERE learner_id = :lid AND finalized_at IS NOT NULL
                    ORDER BY finalized_at DESC LIMIT 1"""),
            {"lid": request.learner_id}
        ).first()
    if not completed_baseline:
        completed_baseline = db.execute(
            text("""SELECT id FROM assessment_attempts
                    WHERE learner_id = :lid AND type = 'discovery_adventure' AND status = 'COMPLETED'
                    ORDER BY created_at DESC LIMIT 1"""),
            {"lid": request.learner_id}
        ).first()
    if not completed_baseline:
        raise HTTPException(status_code=403, detail="Baseline assessment must be completed before building a Brain")

    # ADR 0009 §6 — resolve the PRIMARY clone input server-side. The request
    # model has carried the revision pin all along, but nothing resolved it
    # when the caller did not supply one, so clones built without a pinned
    # revision even when an approved one existed. Only an APPROVED revision
    # may drive the clone; an unapproved one must not leak into instruction.
    if not request.learning_profile_revision_id:
        approved_revision = db.execute(
            text("""SELECT id, profile_version, bundle_snapshot_id
                    FROM learner_adaptive_profiles
                    WHERE learner_id = :lid AND review_status = 'approved'
                    ORDER BY profile_version DESC LIMIT 1"""),
            {"lid": request.learner_id}
        ).mappings().first()
        if approved_revision:
            request.learning_profile_revision_id = str(approved_revision["id"])
            request.learning_profile_version = approved_revision["profile_version"]
            if approved_revision["bundle_snapshot_id"]:
                request.bundle_snapshot_id = str(approved_revision["bundle_snapshot_id"])

    if not request.tenant_id:
        learner = db.execute(
            text("SELECT tenant_id, functioning_level FROM learners WHERE id = :lid"),
            {"lid": request.learner_id}
        ).mappings().first()
        if not learner:
            raise HTTPException(status_code=404, detail="Learner not found")
        request.tenant_id = learner["tenant_id"]
        if not request.functioning_level or request.functioning_level == "STANDARD":
            request.functioning_level = learner.get("functioning_level") or "STANDARD"

    if not request.discovery_results:
        attempt = db.execute(
            text("""SELECT id, domain_scores, metadata FROM assessment_attempts
                    WHERE learner_id = :lid AND type = 'discovery_adventure' AND status = 'COMPLETED'
                    ORDER BY created_at DESC LIMIT 1"""),
            {"lid": request.learner_id}
        ).mappings().first()
        if attempt:
            request.assessment_id = attempt["id"]
            meta = safe_json_parse(attempt.get("metadata"), {})
            chapter_results = meta.get("chapterResults", [])
            request.discovery_results = DiscoveryResults(
                chapterResults=chapter_results,
                totalCorrect=meta.get("totalCorrect", 0),
                totalAttempts=meta.get("totalAttempts", 0),
                xpEarned=meta.get("xpEarned", 0),
                responseLatencies=meta.get("responseLatencies", []),
            )

    if not request.parent_assessment_data:
        pa = db.execute(
            text("""SELECT * FROM parent_assessments WHERE learner_id = :lid
                    AND completed_at IS NOT NULL ORDER BY created_at DESC LIMIT 1"""),
            {"lid": request.learner_id}
        ).mappings().first()
        if pa:
            request.parent_assessment_id = pa["id"]
            diagnoses = safe_json_parse(pa.get("diagnoses"), [])
            responses = safe_json_parse(pa.get("responses"), {})
            request.parent_assessment_data = ParentAssessmentData(
                communicationMode=pa.get("communication_mode"),
                deviceInteraction=pa.get("device_interaction"),
                responseMethod=pa.get("response_method"),
                attentionSpan=pa.get("attention_span"),
                diagnoses=diagnoses,
                responses=responses,
            )

    result = clone_brain(db, request)

    await emit_brain_audit(
        event_type="BRAIN_CLONED",
        tenant_id=getattr(auth, "tenant_id", None),
        learner_id=request.learner_id,
        resource_id=str(result.get("id")) if isinstance(result, dict) else None,
        actor_user_id=getattr(auth, "user_id", None) or getattr(auth, "sub", None),
        actor_role=getattr(auth, "role", None),
        details={
            "version": (result.get("version") if isinstance(result, dict) else None),
        },
    )

    return result


@router.post("/internal/readiness-recheck")
async def readiness_recheck(
    body: dict = Body(default_factory=dict),
    db: Session = Depends(get_db),
    x_service_token: str | None = Header(default=None, alias="x-service-token"),
):
    """Event-driven clone-job readiness recheck (ADR 0014 Decision 7).

    assessment-svc's transactional outbox delivers readiness-relevant events
    (baseline.readiness_changed / requirements_changed, assessment.*,
    relationship.*) here so PARKED clone jobs re-evaluate immediately instead
    of waiting on the 15s polling cadence. Internal-only: authenticated by
    x-service-token — fail closed (503) when INTERNAL_SERVICE_TOKEN is not
    configured, never open.

    Accepts either the direct body {learnerId, tenantId?, reason?} or the
    outbox delivery envelope {eventType, learnerId, payload: {learnerId, …}}.
    """
    token = os.environ.get("INTERNAL_SERVICE_TOKEN", "")
    if not token:
        raise HTTPException(
            status_code=503,
            detail="INTERNAL_SERVICE_TOKEN is not configured; internal recheck disabled",
        )
    if x_service_token != token:
        raise HTTPException(status_code=401, detail="service token required")

    raw_payload = body.get("payload")
    payload: dict[str, Any] = raw_payload if isinstance(raw_payload, dict) else {}
    learner_id = body.get("learnerId") or payload.get("learnerId")
    if not learner_id or not isinstance(learner_id, str):
        raise HTTPException(status_code=400, detail="learnerId required")

    rechecked = await recheck_learner_jobs(db, learner_id)
    return {"rechecked": rechecked}


@router.post("/internal/clone-jobs/run-pass")
async def clone_jobs_run_pass(
    body: dict = Body(default_factory=dict),
    db: Session = Depends(get_db),
    x_service_token: str | None = Header(default=None, alias="x-service-token"),
):
    """Run ONE clone-job worker pass synchronously and return its counters.

    The same claim → consent-recheck → build path the polling loop
    (run_clone_job_worker_loop) executes — exposed as an internal ops lever
    so an operator (or a deterministic test harness with the worker loop
    disabled) can force immediate processing of QUEUED jobs instead of
    waiting a poll interval. Internal-only: same fail-closed token posture
    as /internal/readiness-recheck.
    """
    token = os.environ.get("INTERNAL_SERVICE_TOKEN", "")
    if not token:
        raise HTTPException(
            status_code=503,
            detail="INTERNAL_SERVICE_TOKEN is not configured; internal run-pass disabled",
        )
    if x_service_token != token:
        raise HTTPException(status_code=401, detail="service token required")

    raw_limit = body.get("batchLimit")
    batch_limit = raw_limit if isinstance(raw_limit, int) and 0 < raw_limit <= 100 else 10
    stats = await run_worker_pass(db, batch_limit=batch_limit)
    return {"stats": stats}


def _require_internal_token(x_service_token: str | None) -> None:
    """Internal-route gate: fail closed (503) when the token is unconfigured,
    401 on mismatch — identical posture to /internal/readiness-recheck."""
    token = os.environ.get("INTERNAL_SERVICE_TOKEN", "")
    if not token:
        raise HTTPException(
            status_code=503,
            detail="INTERNAL_SERVICE_TOKEN is not configured; internal consolidation disabled",
        )
    if x_service_token != token:
        raise HTTPException(status_code=401, detail="service token required")


@router.get("/internal/consolidation/drift")
async def consolidation_drift(
    db: Session = Depends(get_db),
    x_service_token: str | None = Header(default=None, alias="x-service-token"),
):
    """ADR 0012 drift report (GL-A1-3): web-approved learners classified
    against the canonical store. Ids and statuses only — no profile content.
    """
    _require_internal_token(x_service_token)
    from brain_svc.services.consolidation import detect_drift

    return detect_drift(db)


@router.post("/internal/consolidation/backfill")
async def consolidation_backfill(
    body: dict = Body(default_factory=dict),
    db: Session = Depends(get_db),
    x_service_token: str | None = Header(default=None, alias="x-service-token"),
):
    """ADR 0012 provenance-preserving backfill (GL-A1-4). Dry-run by DEFAULT:
    the caller must send {"dryRun": false} to apply. Flips migrate a recorded
    parent approval only (never profile content); missing canonical rows get
    a clone job enqueued so the build flows through the real gates; a rebuilt
    profile still parks at review_required — the parent's fresh review is the
    one act software never fabricates."""
    _require_internal_token(x_service_token)
    from brain_svc.services.consolidation import execute_backfill, plan_backfill

    dry_run = body.get("dryRun", True) is not False
    raw_limit = body.get("limit")
    limit = raw_limit if isinstance(raw_limit, int) else 200
    actions = plan_backfill(db, limit=limit)
    return execute_backfill(db, actions, dry_run=dry_run)


@router.get("/{learner_id}/clone-jobs")
async def get_clone_jobs(learner_id: str, db: Session = Depends(get_db), auth: AuthClaims = Depends(require_auth)):
    """Durable clone-job status: the latest job plus its append-only event
    ledger. This is the REAL state a watch UI renders — no invented
    percentages, no fake timers; each event is a stage the worker actually
    reached, with its explanation (and failure reason when honest)."""
    verify_learner_access(db, auth, learner_id)

    job = db.execute(
        text("""SELECT * FROM brain_clone_jobs WHERE learner_id = :lid
                ORDER BY created_at DESC LIMIT 1"""),
        {"lid": learner_id}
    ).mappings().first()
    if not job:
        raise HTTPException(status_code=404, detail="No clone job for learner")

    events = db.execute(
        text("""SELECT * FROM brain_clone_job_events WHERE job_id = :jid
                ORDER BY created_at ASC"""),
        {"jid": job["id"]}
    ).mappings().all()

    return {
        "job": _to_camel_case(dict(job)),
        "events": [_to_camel_case(dict(e)) for e in events],
    }

@router.get("/{learner_id}/approved")
async def get_approved_brain_state(learner_id: str, db: Session = Depends(get_db), auth: AuthClaims = Depends(require_auth)):
    """The ACTIVE TEACHING revision — the highest-version brain state whose
    approval_status passes the teach gate ('approved' | 'amended', mirroring
    canTeach in packages/db approval-contract). 404 when no approved revision
    exists, even if unapproved revisions do: a consumer asking for the teaching
    revision must never be handed one a human has not approved.

    This endpoint exists because GET /{learner_id} serves LATEST-not-approved
    (by design, for review surfaces) — before it was added, no consumer could
    request the approved revision at all, so tutors/learning pinned whatever
    was newest, approved or not."""
    verify_learner_access(db, auth, learner_id)

    result = db.execute(
        text("""SELECT * FROM brain_states WHERE learner_id = :lid
                AND approval_status IN ('approved', 'amended')
                ORDER BY version DESC LIMIT 1"""),
        {"lid": learner_id}
    ).mappings().first()

    if not result:
        raise HTTPException(status_code=404, detail="No approved brain revision")

    await _maybe_record_disclosure(
        auth, learner_id, surface="brain-svc:GET /api/brain/{learner_id}/approved", data_class="brain_state"
    )

    response = _to_camel_case(dict(result))
    response["currentSkillEvidence"] = _current_learning_evidence(db, learner_id)
    response["progressionPolicyQualification"] = "pending_owner_review"
    return response

@router.get("/{learner_id}")
async def get_brain_state(
    learner_id: str,
    approved: bool = False,
    db: Session = Depends(get_db),
    auth: AuthClaims = Depends(require_auth),
):
    verify_learner_access(db, auth, learner_id)

    # `?approved=true` narrows to the teach-gate-passing revision — identical
    # semantics to GET /{learner_id}/approved (kept as a query form so existing
    # clients can opt in without a new path). The default remains latest-wins
    # for review surfaces, which legitimately show the pending revision.
    if approved:
        result = db.execute(
            text("""SELECT * FROM brain_states WHERE learner_id = :lid
                    AND approval_status IN ('approved', 'amended')
                    ORDER BY version DESC LIMIT 1"""),
            {"lid": learner_id}
        ).mappings().first()
    else:
        result = db.execute(
            text("SELECT * FROM brain_states WHERE learner_id = :lid ORDER BY version DESC LIMIT 1"),
            {"lid": learner_id}
        ).mappings().first()

    if not result:
        raise HTTPException(status_code=404, detail="Brain state not found")

    # ADR 0042 §5 — a non-parent role reading a child's profile is a FERPA
    # cross-role disclosure; record it (append-only, queryable).
    await _maybe_record_disclosure(
        auth, learner_id, surface="brain-svc:GET /api/brain/{learner_id}", data_class="brain_state"
    )

    return _to_camel_case(dict(result))

def _verify_parent_access(db: Session, auth: AuthClaims, learner_id: str, allow_self_learner: bool = False):
    if auth.role in ("admin", "service", "PLATFORM_ADMIN"):
        return
    if auth.role == "PARENT":
        learner = db.execute(
            text("SELECT parent_id FROM learners WHERE id = :lid"),
            {"lid": learner_id}
        ).first()
        if not learner or str(learner[0]) != auth.sub:
            raise HTTPException(status_code=403, detail="Not authorized for this learner")
        return
    if allow_self_learner and auth.role == "LEARNER" and auth.sub == learner_id:
        return
    raise HTTPException(status_code=403, detail="Only parents can review brain clones")


@router.get("/{learner_id}/pre-clone-data")
async def get_pre_clone_data(learner_id: str, db: Session = Depends(get_db), auth: AuthClaims = Depends(require_auth)):
    _verify_parent_access(db, auth, learner_id)

    learner = db.execute(
        text("SELECT id, name, grade_level, functioning_level, communication_mode, diagnoses FROM learners WHERE id = :lid"),
        {"lid": learner_id}
    ).mappings().first()
    if not learner:
        raise HTTPException(status_code=404, detail="Learner not found")

    parent_assessment = db.execute(
        text("""SELECT * FROM parent_assessments WHERE learner_id = :lid
                ORDER BY created_at DESC LIMIT 1"""),
        {"lid": learner_id}
    ).mappings().first()

    assessment_attempt = db.execute(
        text("""SELECT * FROM assessment_attempts
                WHERE learner_id = :lid AND type = 'discovery_adventure' AND status = 'COMPLETED'
                ORDER BY created_at DESC LIMIT 1"""),
        {"lid": learner_id}
    ).mappings().first()

    brain_exists = db.execute(
        text("SELECT id, approval_status FROM brain_states WHERE learner_id = :lid ORDER BY version DESC LIMIT 1"),
        {"lid": learner_id}
    ).mappings().first()

    pa_data = None
    if parent_assessment:
        pa_dict = dict(parent_assessment)
        for field in ["responses", "diagnoses"]:
            val = pa_dict.get(field)
            if isinstance(val, str):
                # Decode JSON-encoded text columns; keep non-JSON strings verbatim.
                pa_dict[field] = safe_json_parse(val, val)
        pa_data = pa_dict

    aa_data = None
    if assessment_attempt:
        aa_dict = dict(assessment_attempt)
        for field in ["domain_scores", "metadata"]:
            val = aa_dict.get(field)
            if isinstance(val, str):
                aa_dict[field] = safe_json_parse(val, val)
        aa_data = aa_dict

    l_dict = dict(learner)
    if isinstance(l_dict.get("diagnoses"), str):
        l_dict["diagnoses"] = safe_json_parse(l_dict["diagnoses"], l_dict["diagnoses"])

    fl = l_dict.get("functioning_level", "STANDARD") or "STANDARD"
    template = SEED_TEMPLATES.get(fl, SEED_TEMPLATES["STANDARD"])

    return {
        "learner": l_dict,
        "parent_assessment": pa_data,
        "baseline_assessment": aa_data,
        "brain_exists": brain_exists is not None,
        "brain_status": dict(brain_exists).get("approval_status") if brain_exists else None,
        "template_preview": {
            "functioning_level": fl,
            "accommodations": template["active_accommodations"],
            "tutors": template["active_tutors"],
            "domains": list(template["mastery_levels"].keys()),
        },
    }


@router.get("/{learner_id}/review")
async def get_brain_review(learner_id: str, db: Session = Depends(get_db), auth: AuthClaims = Depends(require_auth)):
    _verify_parent_access(db, auth, learner_id)

    result = db.execute(
        text("""SELECT bs.*, l.name as learner_name, l.grade_level, l.functioning_level,
                       l.communication_mode, l.diagnoses
                FROM brain_states bs
                JOIN learners l ON l.id = bs.learner_id
                WHERE bs.learner_id = :lid
                ORDER BY bs.version DESC LIMIT 1"""),
        {"lid": learner_id}
    ).mappings().first()

    if not result:
        raise HTTPException(status_code=404, detail="Brain state not found")

    data = dict(result)
    for field in ["mastery_levels", "disability_signals", "functioning_level_profile",
                  "active_accommodations", "active_tutors", "xai_explanation",
                  "episodic_memory", "curriculum_alignment", "functional_curriculum",
                  "iep_profile", "sensory_profile", "visual_identity"]:
        val = data.get(field)
        if isinstance(val, str):
            # Decode JSON-encoded text columns; keep non-JSON strings verbatim.
            data[field] = safe_json_parse(val, val)

    if isinstance(data.get("diagnoses"), str):
        data["diagnoses"] = safe_json_parse(data["diagnoses"], data["diagnoses"])

    return data

def _snapshot_fields(current, fields: list[str], overrides: dict | None = None) -> dict:
    """Copy ``fields`` from the current brain row into a snapshot dict, decoding
    JSON-encoded text columns (non-JSON strings are kept verbatim). ``overrides``
    supplies already-folded values that take precedence over the stored row."""
    overrides = overrides or {}
    snap_data: dict = {}
    for field in fields:
        if field in overrides:
            snap_data[field] = overrides[field]
            continue
        val = current.get(field)
        if isinstance(val, str):
            val = safe_json_parse(val, val)
        snap_data[field] = val
    return snap_data


def _internal_service_token() -> str:
    return os.environ.get("INTERNAL_SERVICE_TOKEN") or (
        "" if os.environ.get("NODE_ENV") == "production" else "aivo-internal-dev-token"
    )


def _signal_contribution_acknowledgement(
    learner_id: str, tenant_id: str, profile_revision: int
) -> None:
    """Sprint C-16 — close the orchestration loop from the contributor's side.

    web-v2 owns the contributor surfaces, the acknowledgement records, and the
    notification machinery (the privacy logic lives in one place). On approval
    we signal it best-effort to derive + send each contributor's "your input
    shaped X" acknowledgement from the approved profile's collaborator-sourced
    decisions. Idempotent on (contributor, learner, revision), so this firing
    alongside the web-v2 ceremony's own trigger never double-sends. A failure
    here never breaks the approval (the brain keeps teaching) — same best-effort
    posture as the learning-path init and the C-13 change capture.
    """
    try:
        httpx.post(
            f"{WEB_SVC_URL}/api/internal/contribution-acknowledge",
            json={
                "learnerId": learner_id,
                "tenantId": tenant_id,
                "profileRevision": profile_revision,
            },
            headers={"x-service-token": _internal_service_token()},
            timeout=5.0,
        )
    except Exception as exc:  # best-effort by design — approval must not break
        logger.warning("contribution-acknowledge signal failed for %s: %s", learner_id, exc)


def _init_learning_paths(learner_id: str, mastery: dict, current) -> None:
    """Best-effort learning-path init for each mastery subject; never raises."""
    try:
        fl = current.get("functioning_level_profile", {})
        if isinstance(fl, str):
            fl = json.loads(fl)
        headers = {
            "x-internal-service": "brain-svc",
            "x-service-token": _internal_service_token(),
        }
        for subject in list(mastery.keys()):
            httpx.post(
                f"{LEARNING_SVC_URL}/api/learning/path/{learner_id}/{subject}/init",
                json={"functioning_level": fl.get("level", "STANDARD")},
                headers=headers,
                timeout=5.0,
            )
    except Exception as exc:  # best-effort by design — approval must not break
        logger.warning("learning-path init failed for %s: %s", learner_id, exc)


@router.post("/{learner_id}/approve")
async def approve_brain(learner_id: str, request: BrainApproveRequest, db: Session = Depends(get_db), auth: AuthClaims = Depends(require_auth)):
    _verify_parent_access(db, auth, learner_id)

    if not request.consent_given:
        raise HTTPException(status_code=400, detail="COPPA consent is required before approving the brain clone")

    # Sprint A4: Responsible-AI disclosures must be explicitly
    # acknowledged. The frontend gate (Sprint A4 frontend) disables
    # the Approve button until the parent expands the RAI panel and
    # checks the consent box; this is the server-side defense-in-depth
    # guard so a misbehaving client cannot bypass it.
    if not request.rai_acknowledged:
        raise HTTPException(
            status_code=400,
            detail="Responsible-AI disclosures must be acknowledged before approving the brain clone",
        )

    current = db.execute(
        text("SELECT * FROM brain_states WHERE learner_id = :lid ORDER BY version DESC LIMIT 1"),
        {"lid": learner_id}
    ).mappings().first()
    if not current:
        raise HTTPException(status_code=404, detail="Brain state not found")
    if current.get("approval_status") not in ("pending_parent_review", None):
        raise HTTPException(status_code=400, detail=f"Brain already {current.get('approval_status')}")

    # WS6 — the approval pins the EXACT canonical profile revision the parent
    # is approving. A brain built from a since-superseded revision cannot be
    # approved: the parent must review the new revision and rebuild (a
    # guardian-decided recommendation-effect revision is the one sanctioned
    # exception — it flows into the next lesson without a rebuild). A null
    # pin with a canonical revision present adopts the governing revision at
    # approval time, so the approval row always says WHICH revision it is
    # about.
    governing = db.execute(
        text(
            """SELECT id, profile_version, revision_reason FROM learner_adaptive_profiles
               WHERE learner_id = :lid AND review_status = 'approved'
               ORDER BY profile_version DESC LIMIT 1"""
        ),
        {"lid": learner_id},
    ).mappings().first()
    pinned_revision_id = current.get("learning_profile_revision_id")
    pin_update_id = pinned_revision_id
    pin_update_version = current.get("learning_profile_version")
    # Defensive shape check: only a row that actually carries the revision
    # columns counts as a governing revision (test doubles that answer every
    # SELECT with the brain row fall through to the legacy no-revision path).
    if governing and governing.get("profile_version") is not None and governing.get("id") is not None:
        if (
            pinned_revision_id
            and str(pinned_revision_id) != str(governing["id"])
            and governing.get("revision_reason") != "recommendation_effect"
        ):
            raise HTTPException(
                status_code=409,
                detail={
                    "error": "stale_profile_revision",
                    "pinnedRevisionId": str(pinned_revision_id),
                    "currentRevisionId": str(governing["id"]),
                    "currentProfileVersion": governing["profile_version"],
                    "message": "A newer profile revision exists. Review it, then rebuild the brain before approving.",
                },
            )
        if not pinned_revision_id:
            pin_update_id = str(governing["id"])
            pin_update_version = governing["profile_version"]

    now = _utcnow()
    new_version = (current["version"] or 1) + 1

    mastery = safe_json_parse(current.get("mastery_levels"), {})
    accommodations = safe_json_parse(current.get("active_accommodations"), [])
    tutors = safe_json_parse(current.get("active_tutors"), [])
    xai = safe_json_parse(current.get("xai_explanation"), {})
    if not isinstance(xai, dict):
        xai = {}

    parent_mods_record: list[dict] = []
    if request.parent_modifications:
        # Same fold as the /amend path (P6) — shared, unit-tested logic.
        mastery, accommodations, tutors, parent_mods_record = apply_parent_modifications(
            mastery, accommodations, tutors, request.parent_modifications
        )
        for entry in parent_mods_record:
            entry["modified_at"] = entry["modified_at"] or now.isoformat()
        xai["parent_modifications"] = parent_mods_record

    consent_record = {
        "consent_given": True,
        "consent_version": request.consent_version,
        "consent_timestamp": now.isoformat(),
        "parent_id": auth.sub,
    }
    xai["coppa_consent"] = consent_record

    # Sprint A4: persist the RAI acknowledgement alongside the COPPA
    # consent. `rai_version` defaults to the brain-state version the
    # parent reviewed when the client doesn't pin it explicitly — that
    # way a later re-clone (which bumps `version`) means a stale
    # acknowledgement won't satisfy a future approval round.
    rai_acknowledgement: dict[str, Any] = {
        "rai_acknowledged": True,
        "rai_version": request.rai_version or str(current.get("version") or 1),
        "rai_timestamp": now.isoformat(),
        "parent_id": auth.sub,
    }
    xai["rai_acknowledgement"] = rai_acknowledgement

    db.execute(
        text("""UPDATE brain_states
                SET approval_status = 'approved', parent_notes = :notes,
                    mastery_levels = :ml, active_accommodations = :aa,
                    active_tutors = :at, xai_explanation = :xai,
                    learning_profile_revision_id = :lpr_id,
                    learning_profile_version = :lpr_version,
                    version = :v, updated_at = :now
                WHERE id = :id"""),
        {
            "notes": request.parent_notes,
            "ml": json.dumps(mastery),
            "aa": json.dumps(accommodations),
            "at": json.dumps(tutors),
            "xai": json.dumps(xai),
            "lpr_id": pin_update_id,
            "lpr_version": pin_update_version,
            "v": new_version,
            "now": now,
            "id": current["id"],
        }
    )

    snap_id = str(uuid.uuid4())
    snap_data = _snapshot_fields(current, [
        "disability_signals", "functioning_level_profile",
        "iep_profile", "sensory_profile",
        "functional_curriculum", "episodic_memory",
        "visual_identity",
    ])
    snap_data["mastery_levels"] = mastery
    snap_data["active_accommodations"] = accommodations
    snap_data["active_tutors"] = tutors

    db.execute(
        text("""INSERT INTO brain_state_snapshots
                (id, brain_state_id, learner_id, version, trigger, snapshot, created_at)
                VALUES (:id, :bsid, :lid, :v, 'parent_approved', :snap, :now)"""),
        {"id": snap_id, "bsid": current["id"], "lid": learner_id, "v": new_version,
         "snap": json.dumps(snap_data), "now": now}
    )

    db.commit()

    # Sprint C-06: emit a BRAIN_APPROVED audit event in parity with
    # BRAIN_CLONED (clone route, above). Approval is the single most
    # consequential parent act — it must leave the same hash-chained audit
    # trail as the clone that preceded it. Best-effort: emit_brain_audit
    # never raises, so a degraded audit-svc cannot break the approval.
    await emit_brain_audit(
        event_type="BRAIN_APPROVED",
        tenant_id=getattr(auth, "tenant_id", None),
        learner_id=learner_id,
        resource_id=str(current["id"]),
        actor_user_id=getattr(auth, "user_id", None) or getattr(auth, "sub", None),
        actor_role=getattr(auth, "role", None),
        details={
            "version": new_version,
            "consent_version": request.consent_version,
            "rai_version": rai_acknowledgement["rai_version"],
            "modifications": len(parent_mods_record),
        },
    )

    # Sprint C-12 (ADR 0042): build the shared-shape approval record in parity
    # with web-v2's `brain_profile_approvals`. This supplements the C-06 audit
    # event (above) and the consent fields persisted in xai_explanation — it is
    # the cross-stack contract record, validated before we proceed so a drift
    # from the shared contract is caught here, not downstream. consent/RAI
    # versions are the cross-stack consent anchor.
    approval_record = BrainProfileApprovalRecord(
        id=str(uuid.uuid4()),
        tenantId=str(getattr(auth, "tenant_id", None) or ""),
        learnerId=learner_id,
        brainProfileId=str(current["id"]),
        profileRevision=new_version,
        actorUserId=str(getattr(auth, "user_id", None) or getattr(auth, "sub", None) or ""),
        action="amended" if parent_mods_record else "approved",
        consentVersion=request.consent_version,
        raiVersion=rai_acknowledgement["rai_version"],
        modifications=parent_mods_record,
        ipHash=None,
        createdAt=now.isoformat(),
    )

    # Sprint C-16 — best-effort contributor acknowledgement signal (see helper).
    _signal_contribution_acknowledgement(
        learner_id, str(getattr(auth, "tenant_id", None) or ""), new_version
    )

    # Sprint C-12 (ADR 0042) — EXPLICIT teach gate, not sequencing-only. The
    # status we just wrote must be teachable before we initialise any learning
    # path. `assert_can_teach` raises 403 brain_not_approved otherwise; here it
    # always passes (we set 'approved'), but the guard makes the Python intent
    # explicit and is the same predicate the services path-init enforces.
    assert_can_teach("approved")

    _init_learning_paths(learner_id, mastery, current)

    return {
        "status": "approved",
        "version": new_version,
        "snapshot_id": snap_id,
        "consent": consent_record,
        "rai_acknowledgement": rai_acknowledgement,
        "approval_record": approval_record.model_dump(),
    }

@router.post("/{learner_id}/amend")
async def amend_brain(learner_id: str, request: BrainAmendRequest, db: Session = Depends(get_db), auth: AuthClaims = Depends(require_auth)):
    _verify_parent_access(db, auth, learner_id)

    current = db.execute(
        text("SELECT * FROM brain_states WHERE learner_id = :lid ORDER BY version DESC LIMIT 1"),
        {"lid": learner_id}
    ).mappings().first()
    if not current:
        raise HTTPException(status_code=404, detail="Brain state not found")
    if current.get("approval_status") not in ("pending_parent_review", None):
        raise HTTPException(status_code=400, detail=f"Brain already {current.get('approval_status')}")

    now = _utcnow()
    new_version = (current["version"] or 1) + 1

    # P6 — apply the parent's amended VALUES (not just the note). Mirror the approve path's fold so an
    # amendment actually mutates mastery / accommodations / tutors that get taught.
    mastery = safe_json_parse(current.get("mastery_levels"), {})
    accommodations = safe_json_parse(current.get("active_accommodations"), [])
    tutors = safe_json_parse(current.get("active_tutors"), [])
    mastery, accommodations, tutors, parent_mods_record = apply_parent_modifications(
        mastery, accommodations, tutors, request.parent_modifications
    )

    episodic = safe_json_parse(current.get("episodic_memory"), [])
    if not isinstance(episodic, list):
        episodic = []

    episodic.append({
        "type": "parent_amendment",
        "timestamp": now.isoformat(),
        "notes": request.parent_notes,
        "context": request.context_additions or {},
        "modifications": parent_mods_record,
    })

    xai = safe_json_parse(current.get("xai_explanation"), {})
    if not isinstance(xai, dict):
        xai = {}
    if "amendments" not in xai:
        xai["amendments"] = []
    xai["amendments"].append({
        "timestamp": now.isoformat(),
        "notes": request.parent_notes,
        "context": request.context_additions or {},
        "modifications": parent_mods_record,
    })
    if parent_mods_record:
        xai["parent_modifications"] = parent_mods_record

    db.execute(
        text("""UPDATE brain_states
                SET approval_status = 'amended', parent_notes = :notes,
                    mastery_levels = :ml, active_accommodations = :aa, active_tutors = :at,
                    episodic_memory = :em, xai_explanation = :xai,
                    version = :v, updated_at = :now
                WHERE id = :id"""),
        {"notes": request.parent_notes, "ml": json.dumps(mastery),
         "aa": json.dumps(accommodations), "at": json.dumps(tutors),
         "em": json.dumps(episodic), "xai": json.dumps(xai),
         "v": new_version, "now": now, "id": current["id"]}
    )

    # Snapshot reflects the AMENDED values (the folded mastery/accommodations/tutors), not a copy of
    # the pre-amendment state.
    folded = {"mastery_levels": mastery, "active_accommodations": accommodations, "active_tutors": tutors}
    snap_data = _snapshot_fields(current, [
        "mastery_levels", "disability_signals", "functioning_level_profile",
        "iep_profile", "sensory_profile", "active_accommodations",
        "active_tutors", "functional_curriculum", "visual_identity",
    ], overrides=folded)
    snap_data["episodic_memory"] = episodic

    snap_id = str(uuid.uuid4())
    db.execute(
        text("""INSERT INTO brain_state_snapshots
                (id, brain_state_id, learner_id, version, trigger, snapshot, created_at)
                VALUES (:id, :bsid, :lid, :v, 'parent_amended', :snap, :now)"""),
        {"id": snap_id, "bsid": current["id"], "lid": learner_id, "v": new_version,
         "snap": json.dumps(snap_data), "now": now}
    )

    db.commit()

    # Sprint C-06: BRAIN_AMENDED audit event, parity with BRAIN_APPROVED /
    # BRAIN_CLONED. An amendment is a recorded parent act too.
    await emit_brain_audit(
        event_type="BRAIN_AMENDED",
        tenant_id=getattr(auth, "tenant_id", None),
        learner_id=learner_id,
        resource_id=str(current["id"]),
        actor_user_id=getattr(auth, "user_id", None) or getattr(auth, "sub", None),
        actor_role=getattr(auth, "role", None),
        details={"version": new_version},
    )

    # Sprint C-12 (ADR 0042): shared-shape approval record (action "amended"),
    # in parity with web-v2's `brain_profile_approvals`. An amendment is a
    # recorded parent act and a teaching status.
    approval_record = BrainProfileApprovalRecord(
        id=str(uuid.uuid4()),
        tenantId=str(getattr(auth, "tenant_id", None) or ""),
        learnerId=learner_id,
        brainProfileId=str(current["id"]),
        profileRevision=new_version,
        actorUserId=str(getattr(auth, "user_id", None) or getattr(auth, "sub", None) or ""),
        action="amended",
        # Amend does not re-collect consent/RAI; the prior approval's versions
        # remain the consent anchor. "1.0" is the legacy default (ADR 0042 §4).
        consentVersion="1.0",
        raiVersion=str(new_version),
        modifications=parent_mods_record,
        ipHash=None,
        createdAt=now.isoformat(),
    )

    # Sprint C-12 (ADR 0042) — EXPLICIT teach gate before path init.
    assert_can_teach("amended")

    # Use the AMENDED mastery (folded above), not the pre-amendment copy.
    _init_learning_paths(learner_id, mastery, current)

    return {
        "status": "amended",
        "version": new_version,
        "snapshot_id": snap_id,
        "approval_record": approval_record.model_dump(),
    }

@router.post("/{learner_id}/decline")
async def decline_brain(learner_id: str, request: BrainDeclineRequest, db: Session = Depends(get_db), auth: AuthClaims = Depends(require_auth)):
    _verify_parent_access(db, auth, learner_id)

    current = db.execute(
        text("SELECT * FROM brain_states WHERE learner_id = :lid ORDER BY version DESC LIMIT 1"),
        {"lid": learner_id}
    ).mappings().first()
    if not current:
        raise HTTPException(status_code=404, detail="Brain state not found")
    if current.get("approval_status") not in ("pending_parent_review", None):
        raise HTTPException(status_code=400, detail=f"Brain already {current.get('approval_status')}")

    # Sprint C-06: ARCHIVE, never destroy. The previous behaviour deleted the
    # brain, every snapshot, AND the child's discovery_adventure
    # assessment_attempts — wiping out the baseline work the child actually
    # did. Declining a profile is a guardian rejecting the AI's *inference*,
    # not the child's effort. We keep the brain row (status 'declined'), keep
    # the snapshot history, write a parent_declined snapshot for the trail,
    # and leave assessment_attempts untouched so the parent can rebuild from
    # the same baseline with corrections.
    now = _utcnow()

    snap_data = _snapshot_fields(current, [
        "mastery_levels", "disability_signals", "functioning_level_profile",
        "iep_profile", "sensory_profile", "active_accommodations",
        "active_tutors", "functional_curriculum", "episodic_memory",
        "visual_identity",
    ])
    snap_data["declined_reason"] = request.reason

    db.execute(
        text("""UPDATE brain_states
                SET approval_status = 'declined', parent_notes = :reason, updated_at = :now
                WHERE id = :id"""),
        {"reason": request.reason, "now": now, "id": current["id"]}
    )

    snap_id = str(uuid.uuid4())
    db.execute(
        text("""INSERT INTO brain_state_snapshots
                (id, brain_state_id, learner_id, version, trigger, snapshot, created_at)
                VALUES (:id, :bsid, :lid, :v, 'parent_declined', :snap, :now)"""),
        {"id": snap_id, "bsid": current["id"], "lid": learner_id,
         "v": current["version"] or 1, "snap": json.dumps(snap_data), "now": now}
    )

    db.commit()

    await emit_brain_audit(
        event_type="BRAIN_DECLINED",
        tenant_id=getattr(auth, "tenant_id", None),
        learner_id=learner_id,
        resource_id=str(current["id"]),
        actor_user_id=getattr(auth, "user_id", None) or getattr(auth, "sub", None),
        actor_role=getattr(auth, "role", None),
        details={"version": current["version"] or 1, "reason": request.reason},
    )

    return {
        "status": "declined",
        "reason": request.reason,
        "snapshot_id": snap_id,
        "message": "Profile set aside. The baseline is kept — you can rebuild this profile with your corrections.",
    }

@router.get("/{learner_id}/history")
async def get_brain_history(learner_id: str, db: Session = Depends(get_db), auth: AuthClaims = Depends(require_auth)):
    verify_learner_access(db, auth, learner_id)

    results = db.execute(
        text("SELECT * FROM brain_state_snapshots WHERE learner_id = :lid ORDER BY version DESC"),
        {"lid": learner_id}
    ).mappings().all()

    # ADR 0042 §5 — snapshot history exposes prior profile states; a non-parent
    # read is a cross-role disclosure.
    await _maybe_record_disclosure(
        auth, learner_id, surface="brain-svc:GET /api/brain/{learner_id}/history", data_class="brain_history"
    )

    return [dict(r) for r in results]

@router.post("/{learner_id}/rollback")
async def rollback_brain(learner_id: str, request: BrainRollbackRequest, db: Session = Depends(get_db), auth: AuthClaims = Depends(require_auth)):
    # Rolling a child's brain back to an earlier snapshot is a guardian
    # act: parent of this learner (or admin / trusted service) only.
    _verify_parent_access(db, auth, learner_id)

    snapshot = db.execute(
        text("SELECT * FROM brain_state_snapshots WHERE id = :sid AND learner_id = :lid"),
        {"sid": request.snapshot_id, "lid": learner_id}
    ).mappings().first()

    if not snapshot:
        raise HTTPException(status_code=404, detail="Snapshot not found")

    snapshot_data = snapshot["snapshot"]
    if isinstance(snapshot_data, str):
        snapshot_data = json.loads(snapshot_data)

    current = db.execute(
        text("SELECT * FROM brain_states WHERE learner_id = :lid ORDER BY version DESC LIMIT 1"),
        {"lid": learner_id}
    ).mappings().first()

    new_version = (current["version"] if current else 0) + 1

    db.execute(
        text("""UPDATE brain_states SET
            mastery_levels = :ml, disability_signals = :ds, functioning_level_profile = :flp,
            iep_profile = :ip, sensory_profile = :sp, active_accommodations = :aa,
            active_tutors = :at, version = :v, updated_at = :now
            WHERE learner_id = :lid AND id = :bsid"""),
        {
            "ml": json.dumps(snapshot_data.get("mastery_levels", {})),
            "ds": json.dumps(snapshot_data.get("disability_signals", {})),
            "flp": json.dumps(snapshot_data.get("functioning_level_profile", {})),
            "ip": json.dumps(snapshot_data.get("iep_profile", {})),
            "sp": json.dumps(snapshot_data.get("sensory_profile", {})),
            "aa": json.dumps(snapshot_data.get("active_accommodations", [])),
            "at": json.dumps(snapshot_data.get("active_tutors", [])),
            "v": new_version,
            "now": _utcnow(),
            "lid": learner_id,
            "bsid": current["id"] if current else None,
        }
    )

    new_snap_id = str(uuid.uuid4())
    db.execute(
        text("""INSERT INTO brain_state_snapshots
            (id, brain_state_id, learner_id, version, trigger, snapshot, created_at)
            VALUES (:id, :bsid, :lid, :v, 'rebaseline', :snap, :now)"""),
        {
            "id": new_snap_id,
            "bsid": current["id"] if current else None,
            "lid": learner_id,
            "v": new_version,
            "snap": json.dumps(snapshot_data),
            "now": _utcnow(),
        }
    )

    # Sprint C-13: a rollback restores an earlier profile — supports, tutors and
    # functioning level can all shift — so it is a STRUCTURAL change the parent
    # should re-acknowledge. Emit a shared-shape change record to the timeline.
    _emit_brain_change(
        db,
        tenant_id=getattr(auth, "tenant_id", None) or "",
        learner_id=learner_id,
        brain_profile_id=str(current["id"]) if current else "",
        revision=new_version,
        kind="structural",
        fields=["activeAccommodations", "activeTutors", "functioningLevel"],
        summary=(
            "This learner's profile was restored to an earlier version. "
            "Their supports, tutors and learning pace were set back to how they "
            "were at that point — take a look and confirm it's right."
        ),
        source="rollback",
    )

    db.commit()
    return {"status": "rolled_back", "version": new_version, "snapshot_id": new_snap_id}

@router.get("/{learner_id}/context")
async def get_brain_context(learner_id: str, db: Session = Depends(get_db), auth: AuthClaims = Depends(require_auth)):
    verify_learner_access(db, auth, learner_id)

    brain = db.execute(
        text("SELECT * FROM brain_states WHERE learner_id = :lid ORDER BY version DESC LIMIT 1"),
        {"lid": learner_id}
    ).mappings().first()
    if not brain:
        raise HTTPException(status_code=404, detail="Brain state not found")

    sensory = db.execute(
        text("SELECT * FROM sensory_profiles WHERE learner_id = :lid ORDER BY created_at DESC LIMIT 1"),
        {"lid": learner_id}
    ).mappings().first()

    iep = db.execute(
        text("SELECT * FROM iep_profiles WHERE learner_id = :lid ORDER BY created_at DESC LIMIT 1"),
        {"lid": learner_id}
    ).mappings().first()

    iep_goals = db.execute(
        text("SELECT * FROM iep_goals WHERE learner_id = :lid AND status = 'active'"),
        {"lid": learner_id}
    ).mappings().all()

    functioning = db.execute(
        text("SELECT * FROM learner_functioning_levels WHERE learner_id = :lid ORDER BY created_at DESC LIMIT 1"),
        {"lid": learner_id}
    ).mappings().first()

    milestones = db.execute(
        text("SELECT * FROM functional_milestones WHERE learner_id = :lid"),
        {"lid": learner_id}
    ).mappings().all()

    learner = db.execute(
        text("SELECT name, grade_level, communication_mode, diagnoses, curriculum_framework FROM learners WHERE id = :lid"),
        {"lid": learner_id}
    ).mappings().first()

    lang_profile = db.execute(
        text("SELECT * FROM language_profiles WHERE learner_id = :lid ORDER BY created_at DESC LIMIT 1"),
        {"lid": learner_id}
    ).mappings().first()

    # ADR 0042 §5 — context is the richest scoped read (full brain + IEP +
    # sensory); a non-parent read is a cross-role disclosure.
    await _maybe_record_disclosure(
        auth, learner_id, surface="brain-svc:GET /api/brain/{learner_id}/context", data_class="brain_context"
    )

    brain_dict = dict(brain)
    return {
        "learner": dict(learner) if learner else {},
        "brainState": brain_dict,
        "sensoryProfile": dict(sensory) if sensory else None,
        "iepProfile": dict(iep) if iep else None,
        "iepGoals": [dict(g) for g in iep_goals],
        "functioningLevel": dict(functioning) if functioning else None,
        "functionalMilestones": [dict(m) for m in milestones],
        "languageProfile": dict(lang_profile) if lang_profile else None,
        "activeTutors": brain_dict.get("active_tutors", []),
        "activeAccommodations": brain_dict.get("active_accommodations", []),
        "masteryLevels": brain_dict.get("mastery_levels", {}),
        "currentSkillEvidence": _current_learning_evidence(db, learner_id),
        "progressionPolicyQualification": "pending_owner_review",
        "episodicMemory": brain_dict.get("episodic_memory", []),
    }


MASTERY_SVC_URL = os.environ.get("MASTERY_SVC_URL", "http://localhost:3067")


def _mastery_model_enabled() -> bool:
    return os.environ.get("AIVO_MASTERY_MODEL_ENABLED", "").strip().lower() in (
        "1", "true", "yes", "on", "enabled",
    )


def _detect_regressions_via_model(db: Session, learner_id: str) -> list[dict] | None:
    """P2 — per-skill, confidence-aware regression from the local model's series. Inserts a
    causal_analyses row per flagged skill and returns the list (uncommitted). Returns None when the
    model is unreachable / has no data, so the caller falls back to the legacy per-subject path."""
    token = _internal_service_token()
    try:
        resp = httpx.get(
            f"{MASTERY_SVC_URL}/api/mastery/{learner_id}",
            headers={"x-internal-service": "brain-svc", "x-service-token": token},
            timeout=5.0,
        )
        if resp.status_code != 200:
            return None
        skills = resp.json()
    except Exception:
        return None
    if not skills:
        return None

    regressions: list[dict] = []
    for skill_id, st in skills.items():
        current = float(st.get("p", 0) or 0)
        assessment = assess_skill_regression(
            p=current,
            trend=st.get("trend", "stable"),
            n_obs=int(st.get("n_obs", 0) or 0),
            recent_p=st.get("recent_p") or [],
        )
        if not assessment.flag:
            continue
        previous = round(current + assessment.drop, 4)
        analysis_id = str(uuid.uuid4())
        domain = st.get("subject") or skill_id
        hypothesis = (
            f"Sustained decline in {skill_id}: mastery fell {assessment.rel:.0%} from "
            f"{previous:.2f} to {current:.2f} over {st.get('n_obs')} observations."
        )
        db.execute(
            text(
                """INSERT INTO causal_analyses
                    (id, learner_id, domain, mastery_drop, previous_mastery, current_mastery,
                     correlated_factors, hypothesis, confidence, status, created_at)
                    VALUES (:id, :lid, :domain, :drop, :prev, :curr, :factors, :hyp, :conf, 'DETECTED', :now)"""
            ),
            {
                "id": analysis_id,
                "lid": learner_id,
                "domain": domain,
                "drop": assessment.drop,
                "prev": previous,
                "curr": current,
                "factors": json.dumps([]),
                "hyp": hypothesis,
                "conf": assessment.confidence,
                "now": _utcnow(),
            },
        )
        regressions.append({
            "skillId": skill_id,
            "domain": domain,
            "drop": assessment.drop,
            "previousMastery": previous,
            "currentMastery": current,
            "confidence": assessment.confidence,
            "correlatedFactors": [],
            "hypothesis": hypothesis,
            "analysisId": analysis_id,
        })
    return regressions


# ── Master brain (P3) ────────────────────────────────────────────────────────
@router.post("/master/seed")
async def master_seed(db: Session = Depends(get_db), auth: AuthClaims = Depends(require_auth)):
    """Idempotently seed the central master brain (versioned templates + KT priors)."""
    return {"seeded_levels": seed_master_brain(db)}


@router.post("/master/{functioning_level}/upgrade")
async def master_upgrade(
    functioning_level: str,
    body: dict = Body(...),
    db: Session = Depends(get_db),
    auth: AuthClaims = Depends(require_auth),
):
    """Upgrade the master brain for a functioning level and propagate: a pending brain_upgrade
    recommendation per APPROVED learner; new defaults applied directly to PENDING learners."""
    template = body.get("template")
    if not isinstance(template, dict):
        raise HTTPException(status_code=400, detail="template (object) required")
    return propagate_upgrade(
        db, functioning_level, template, kt_priors=body.get("kt_priors"), actor=getattr(auth, "sub", "system")
    )


@router.post("/master/apply/{recommendation_id}")
async def master_apply(
    recommendation_id: str,
    db: Session = Depends(get_db),
    auth: AuthClaims = Depends(require_auth),
):
    """Apply an APPROVED brain_upgrade recommendation (parent-approval path) — applies the delta and
    writes a main_brain_upgrade snapshot with lineage."""
    return apply_master_upgrade(db, recommendation_id)


def _legacy_snapshot_regressions(db: Session, learner_id: str, mastery: dict) -> list[dict]:
    """Legacy per-subject regression scan: diff current mastery against the most
    recent snapshot and insert a causal_analyses row (uncommitted) per >=15% drop."""
    snapshots = db.execute(
        text("""SELECT snapshot FROM brain_state_snapshots
                WHERE learner_id = :lid
                ORDER BY created_at DESC LIMIT 5"""),
        {"lid": learner_id}
    ).mappings().all()

    regressions: list[dict] = []
    if not snapshots:
        return regressions

    prev_snap = snapshots[0]["snapshot"]
    if isinstance(prev_snap, str):
        prev_snap = json.loads(prev_snap)
    prev_mastery = prev_snap.get("mastery_levels", {})

    for domain, current_val in mastery.items():
        if isinstance(current_val, dict):
            current_score = current_val.get("score", 0)
        else:
            current_score = float(current_val) if current_val else 0

        prev_val = prev_mastery.get(domain)
        if prev_val is None:
            continue
        if isinstance(prev_val, dict):
            prev_score = prev_val.get("score", 0)
        else:
            prev_score = float(prev_val) if prev_val else 0

        if prev_score > 0 and (prev_score - current_score) / prev_score >= 0.15:
            drop = prev_score - current_score

            events = db.execute(
                text("""SELECT * FROM parent_reported_events
                        WHERE learner_id = :lid
                        ORDER BY occurred_at DESC LIMIT 5"""),
                {"lid": learner_id}
            ).mappings().all()

            factors = []
            for ev in events:
                factors.append({
                    "type": "parent_reported_event",
                    "eventType": ev["event_type"],
                    "description": ev.get("description"),
                    "occurredAt": ev["occurred_at"].isoformat() if ev.get("occurred_at") else None,
                })

            analysis_id = str(uuid.uuid4())
            hypothesis = f"Mastery in {domain} dropped by {drop:.1%} (from {prev_score:.2f} to {current_score:.2f})."
            if factors:
                hypothesis += f" {len(factors)} recent parent-reported event(s) may be correlated."

            db.execute(
                text("""INSERT INTO causal_analyses
                    (id, learner_id, domain, mastery_drop, previous_mastery, current_mastery,
                     correlated_factors, hypothesis, confidence, status, created_at)
                    VALUES (:id, :lid, :domain, :drop, :prev, :curr, :factors, :hyp, :conf, 'DETECTED', :now)"""),
                {
                    "id": analysis_id,
                    "lid": learner_id,
                    "domain": domain,
                    "drop": drop,
                    "prev": prev_score,
                    "curr": current_score,
                    "factors": json.dumps(factors),
                    "hyp": hypothesis,
                    "conf": 0.6 if factors else 0.3,
                    "now": _utcnow(),
                }
            )

            regressions.append({
                "domain": domain,
                "drop": round(drop, 4),
                "previousMastery": round(prev_score, 4),
                "currentMastery": round(current_score, 4),
                "correlatedFactors": factors,
                "hypothesis": hypothesis,
                "analysisId": analysis_id,
            })

    return regressions


@router.post("/{learner_id}/regression-check")
async def check_regression(learner_id: str, db: Session = Depends(get_db), auth: AuthClaims = Depends(require_auth)):
    verify_learner_access(db, auth, learner_id)

    # P2 — when the local model is on, assess regression on the per-skill SERIES (confidence-aware:
    # needs enough observations + a sustained declining trend), which stops a single noisy session
    # from false-firing. Falls back to the legacy per-subject snapshot diff when the model is off or
    # has no data for this learner.
    learner_row = db.execute(
        text("SELECT tenant_id FROM learners WHERE id = :lid"), {"lid": learner_id}
    ).mappings().first()
    tenant_id = str(learner_row["tenant_id"]) if learner_row else None

    if _mastery_model_enabled():
        model_regressions = _detect_regressions_via_model(db, learner_id)
        if model_regressions is not None:
            if model_regressions:
                # Outbox row commits WITH the causal-analysis rows — one tx.
                _maybe_emit_regression_candidates(
                    db, learner_id, tenant_id, model_regressions
                )
                db.commit()
            return {
                "learnerId": learner_id,
                "regressionsDetected": len(model_regressions),
                "regressions": model_regressions,
            }

    brain = db.execute(
        text("SELECT * FROM brain_states WHERE learner_id = :lid ORDER BY version DESC LIMIT 1"),
        {"lid": learner_id}
    ).mappings().first()
    if not brain:
        raise HTTPException(status_code=404, detail="Brain state not found")

    mastery = brain.get("mastery_levels", {})
    if isinstance(mastery, str):
        mastery = json.loads(mastery)

    regressions = _legacy_snapshot_regressions(db, learner_id, mastery)

    if regressions:
        # Durable emission: the outbox row commits atomically with the
        # regression analysis rows.
        _maybe_emit_regression_candidates(db, learner_id, tenant_id, regressions)
        db.commit()

    return {
        "learnerId": learner_id,
        "regressionsDetected": len(regressions),
        "regressions": regressions,
    }


# Sprint C-13 — domain → warm parent label + a constructive, non-alarmist next
# step. Regression detections must read as care, never as a deficit verdict, so
# a stored `causal_analyses` hypothesis ("Mastery in {domain} dropped by {x}%…")
# is NEVER shown raw to a parent — it is rewritten through this map.
_DOMAIN_PARENT_LABEL = {
    "math": "math", "mathematics": "math",
    "ela": "reading and writing", "english": "reading and writing",
    "reading": "reading", "writing": "writing",
    "science": "science", "history": "history",
    "social_studies": "social studies",
    "coding": "coding", "speech": "speech and language",
    "language": "language", "sel": "social-emotional skills",
}


def _parent_regression_label(domain: str) -> str:
    key = (domain or "").lower()
    return _DOMAIN_PARENT_LABEL.get(key, (domain or "this area").replace("_", " "))


@router.get("/{learner_id}/regression-insights")
async def get_regression_insights(learner_id: str, db: Session = Depends(get_db), auth: AuthClaims = Depends(require_auth)):
    """Sprint C-13 — parent-readable regression insights.

    Surfaces the detector's `causal_analyses` rows as warm, plain-language
    cards instead of leaving them as unread DB rows. The raw hypothesis ("Mastery
    in {domain} dropped by {x}%…") is rewritten to a strengths-respecting,
    never-alarmist message ALWAYS paired with a constructive next step.

    Scoped per C-02: `_verify_parent_access` (parent / admin / service only) —
    a regression insight reveals a learning-difficulty signal, which a teacher
    must not read (the disability-signal rule). This is deliberately stricter
    than the engagement/context reads, which use `verify_learner_access`.
    """
    _verify_parent_access(db, auth, learner_id)

    learner = db.execute(
        text("SELECT name FROM learners WHERE id = :lid"),
        {"lid": learner_id},
    ).mappings().first()
    name = (learner.get("name") if learner else None) or "your learner"

    rows = db.execute(
        text(
            """SELECT id, domain, mastery_drop, previous_mastery, current_mastery,
                      hypothesis, confidence, status, created_at
               FROM causal_analyses
               WHERE learner_id = :lid AND status = 'DETECTED'
               ORDER BY created_at DESC LIMIT 10"""
        ),
        {"lid": learner_id},
    ).mappings().all()

    insights = []
    for r in rows:
        area = _parent_regression_label(str(r.get("domain") or ""))
        # Warm, non-alarmist headline + body. We frame a dip as a normal,
        # temporary fluctuation and lead with what we'll do about it.
        headline = f"We're giving {name} some extra practice in {area}"
        body = (
            f"{name}'s {area} has dipped a little recently. Dips like this are a "
            f"normal part of learning — they often bounce back with a bit of "
            f"focused practice. We've already started weaving more {area} into "
            f"{name}'s lessons."
        )
        next_step = (
            f"Nothing for you to do right now. If you've noticed anything going on "
            f"for {name} lately — a change in routine, sleep, or mood — adding a "
            f"quick note helps us understand the bigger picture."
        )
        insights.append({
            "id": r.get("id"),
            "domain": r.get("domain"),
            "area": area,
            "headline": headline,
            "body": body,
            "nextStep": next_step,
            "createdAt": (
                r["created_at"].isoformat()
                if hasattr(r.get("created_at"), "isoformat")
                else r.get("created_at")
            ),
        })

    return {"learnerId": learner_id, "insights": insights}


@router.post("/{learner_id}/engagement")
async def update_engagement_profile(learner_id: str, request: dict | None = None, db: Session = Depends(get_db), auth: AuthClaims = Depends(require_auth)):
    # Trusted service principals and a learner syncing their own brain are
    # allowed; every other caller must hold a verified relationship to this
    # learner (parent via learners.parent_id, teacher/caregiver/therapist via
    # an ACCEPTED link, admin bypass) — a bare role string is not enough.
    if auth.role != "service" and auth.sub != learner_id:
        verify_learner_access(db, auth, learner_id)

    current = db.execute(
        text("SELECT * FROM brain_states WHERE learner_id = :lid ORDER BY version DESC LIMIT 1"),
        {"lid": learner_id}
    ).mappings().first()

    if not current:
        return {"status": "no_brain_state", "learner_id": learner_id}

    engagement_data = {}
    if request and isinstance(request, dict):
        engagement_data = request.get("engagement", {})

    episodic = current.get("episodic_memory", [])
    if isinstance(episodic, str):
        episodic = json.loads(episodic)
    if not isinstance(episodic, list):
        episodic = []

    episodic.append({
        "type": "engagement_sync",
        "timestamp": _utcnow().isoformat(),
        "totalXp": engagement_data.get("totalXp"),
        "level": engagement_data.get("level"),
        "eventType": engagement_data.get("eventType"),
        "newBadges": engagement_data.get("newBadges", []),
    })

    if len(episodic) > 100:
        episodic = episodic[-100:]

    db.execute(
        text("UPDATE brain_states SET episodic_memory = :em, updated_at = :now WHERE id = :id"),
        {
            "em": json.dumps(episodic),
            "now": _utcnow(),
            "id": current["id"],
        }
    )
    db.commit()

    return {"status": "engagement_synced", "learner_id": learner_id}


@router.get("/{learner_id}/next-action")
async def get_next_action(learner_id: str, db: Session = Depends(get_db), auth: AuthClaims = Depends(require_auth)):
    _verify_parent_access(db, auth, learner_id, allow_self_learner=True)

    # Adaptation may only read a teach-gate-passing revision ('approved' |
    # 'amended', mirroring canTeach). A learner whose only revisions are
    # pending or declined gets the same cold-start suggestion as a learner
    # with no Brain at all — never a recommendation derived from state no
    # human has approved.
    brain = db.execute(
        text("""SELECT * FROM brain_states WHERE learner_id = :lid
                AND approval_status IN ('approved', 'amended')
                ORDER BY version DESC LIMIT 1"""),
        {"lid": learner_id}
    ).mappings().first()

    tutors_catalog = {
        "nova": {"name": "Nova", "domain": "Mathematics", "icon": "🔢", "color": "#7C3AED"},
        "sage": {"name": "Sage", "domain": "English Language Arts", "icon": "📚", "color": "#10B981"},
        "spark": {"name": "Spark", "domain": "Science", "icon": "🔬", "color": "#F59E0B"},
        "chrono": {"name": "Chrono", "domain": "History & Social Studies", "icon": "🏛️", "color": "#6366F1"},
        "pixel": {"name": "Pixel", "domain": "Coding", "icon": "💻", "color": "#06B6D4"},
        "echo": {"name": "Echo", "domain": "Speech & Language", "icon": "🗣️", "color": "#EC4899"},
        "harmony": {"name": "Harmony", "domain": "Social-Emotional Learning", "icon": "💜", "color": "#8B5CF6"},
        "atlas": {"name": "Atlas", "domain": "Geography", "icon": "🌍", "color": "#14B8A6"},
        "cadence": {"name": "Cadence", "domain": "Music & Rhythm", "icon": "🎵", "color": "#D946EF"},
        "vigor": {"name": "Vigor", "domain": "Physical Education", "icon": "🏃", "color": "#22C55E"},
        "lingua": {"name": "Lingua", "domain": "World Languages", "icon": "🌐", "color": "#0EA5E9"},
        "forge": {"name": "Forge", "domain": "STEM & Engineering", "icon": "⚙️", "color": "#EF4444"},
        "compass": {"name": "Compass", "domain": "Life Skills", "icon": "🧭", "color": "#F97316"},
        "muse": {"name": "Muse", "domain": "Creative Arts", "icon": "🎨", "color": "#A855F7"},
    }

    domain_to_tutor = {
        "math": "nova", "mathematics": "nova",
        "ela": "sage", "english": "sage", "reading": "sage",
        "science": "spark",
        "history": "chrono", "social_studies": "chrono",
        "coding": "pixel", "executive_function": "pixel", "programming": "pixel",
        "speech": "echo", "language": "echo",
        "sel": "harmony", "social_emotional": "harmony",
        "geography": "atlas",
        "music": "cadence",
        "pe": "vigor", "physical_education": "vigor",
        "languages": "lingua", "world_languages": "lingua",
        "stem": "forge", "engineering": "forge",
        "life_skills": "compass",
        "creative_arts": "muse", "art": "muse",
    }

    if not brain:
        default_tutor = "nova"
        info = tutors_catalog[default_tutor]
        return {
            "type": "lesson",
            "tutorKey": default_tutor,
            "tutorName": info["name"],
            "tutorColor": info["color"],
            "tutorIcon": info["icon"],
            "title": f"Start learning with {info['name']}",
            "subtitle": info["domain"],
        }

    mastery = brain.get("mastery_scores") or brain.get("mastery_levels")
    if isinstance(mastery, str):
        try:
            mastery = json.loads(mastery)
        except (json.JSONDecodeError, TypeError):
            mastery = {}

    if not mastery or not isinstance(mastery, dict):
        mastery = {}

    weakest_tutor = None
    lowest_score = 999.0
    for domain_key, score_data in mastery.items():
        score: float = float(score_data) if isinstance(score_data, (int, float)) else (float(score_data.get("score", 50)) if isinstance(score_data, dict) else 50.0)
        tutor_key = domain_to_tutor.get(domain_key.lower(), domain_key)
        if tutor_key in tutors_catalog and score < lowest_score:
            lowest_score = score
            weakest_tutor = tutor_key

    if not weakest_tutor:
        weakest_tutor = "nova"

    info = tutors_catalog[weakest_tutor]
    return {
        "type": "lesson",
        "tutorKey": weakest_tutor,
        "tutorName": info["name"],
        "tutorColor": info["color"],
        "tutorIcon": info["icon"],
        "title": f"Continue with {info['name']} → {info['domain']}",
        "subtitle": f"Practice {info['domain'].lower()}",
    }


FL_CSS_PROFILES = {
    "STANDARD": {
        "--learner-base-font": "16px",
        "--learner-hit-target": "48px",
        "--learner-motion-ms": "300",
        "--learner-saturation": "1",
        "--learner-max-concurrent-anim": "10",
        "--learner-max-choices": "4",
        "--learner-text-weight": "normal",
    },
    "SUPPORTED": {
        "--learner-base-font": "18px",
        "--learner-hit-target": "56px",
        "--learner-motion-ms": "200",
        "--learner-saturation": "0.85",
        "--learner-max-concurrent-anim": "3",
        "--learner-max-choices": "3",
        "--learner-text-weight": "normal",
    },
    "LOW_VERBAL": {
        "--learner-base-font": "20px",
        "--learner-hit-target": "64px",
        "--learner-motion-ms": "150",
        "--learner-saturation": "0.7",
        "--learner-max-concurrent-anim": "0",
        "--learner-max-choices": "2",
        "--learner-text-weight": "bold",
    },
    "NON_VERBAL": {
        "--learner-base-font": "24px",
        "--learner-hit-target": "72px",
        "--learner-motion-ms": "100",
        "--learner-saturation": "0.6",
        "--learner-max-concurrent-anim": "0",
        "--learner-max-choices": "2",
        "--learner-text-weight": "bold",
    },
    "PRE_SYMBOLIC": {
        "--learner-base-font": "28px",
        "--learner-hit-target": "80px",
        "--learner-motion-ms": "0",
        "--learner-saturation": "0.5",
        "--learner-max-concurrent-anim": "0",
        "--learner-max-choices": "2",
        "--learner-text-weight": "bold",
    },
}


@router.get("/{learner_id}/sensory-css-vars")
async def get_sensory_css_vars(learner_id: str, db: Session = Depends(get_db), auth: AuthClaims = Depends(require_auth)):
    _verify_parent_access(db, auth, learner_id)

    brain = db.execute(
        text("SELECT functioning_level_profile, sensory_profile FROM brain_states WHERE learner_id = :lid ORDER BY version DESC LIMIT 1"),
        {"lid": learner_id}
    ).mappings().first()

    fl = "STANDARD"
    if brain:
        fl_profile = brain.get("functioning_level_profile")
        raw_fl = brain.get("functioning_level")
        if isinstance(fl_profile, str):
            try:
                fl_data = json.loads(fl_profile)
                if isinstance(fl_data, dict) and fl_data.get("level"):
                    fl = str(fl_data["level"]).upper().replace(" ", "_")
            except (json.JSONDecodeError, TypeError):
                pass
        if fl == "STANDARD" and raw_fl and isinstance(raw_fl, str):
            fl = raw_fl.upper().replace(" ", "_")

    css_vars = dict(FL_CSS_PROFILES.get(fl, FL_CSS_PROFILES["STANDARD"]))

    if brain:
        profile = brain.get("sensory_profile")
        if isinstance(profile, str):
            try:
                profile = json.loads(profile)
            except (json.JSONDecodeError, TypeError):
                profile = None
        if isinstance(profile, dict):
            if profile.get("reducedMotion"):
                css_vars["--learner-motion-ms"] = "0"
                css_vars["--learner-max-concurrent-anim"] = "0"
            if profile.get("highContrast"):
                css_vars["--learner-saturation"] = "1.2"
            if profile.get("largerText"):
                current_size = int(css_vars["--learner-base-font"].replace("px", ""))
                css_vars["--learner-base-font"] = f"{current_size + 4}px"

    return {
        "functioningLevel": fl,
        "cssVars": css_vars,
    }
