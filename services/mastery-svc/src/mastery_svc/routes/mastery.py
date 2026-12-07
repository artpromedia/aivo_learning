"""
The mastery model contract (stable across BKT → DKT):

    POST /api/mastery/observe                              record a graded answer
    POST /api/mastery/probe                                internal delayed-probe result (WS3)
    GET  /api/mastery/next-skill/{learner_id}/{subject}    lowest-mastery skill to work on
    GET  /api/mastery/difficulty-target/{learner_id}/{skill_id}   delivery band + next difficulty
    GET  /api/mastery/{learner_id}/review-due              retention reviews due (WS3)
    GET  /api/mastery/{learner_id}/{skill_id}/memory       one skill's memory state (WS3)
    GET  /api/mastery/{learner_id}/{skill_id}              one skill's state
    GET  /api/mastery/{learner_id}                         all tracked skills

Literal-prefixed routes are declared before the parametrized ``/{learner_id}`` ones
so FastAPI never mistakes ``next-skill``/``difficulty-target`` for a learner id —
and ``/{learner_id}/review-due`` is declared before ``/{learner_id}/{skill_id}``
so ``review-due`` is never mistaken for a skill id.

Every route here is service-token only (``require_learner_read`` /
``require_service_caller``); a user JWT answers 403 ``forbidden``.
"""
from datetime import UTC, datetime

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from mastery_svc.auth import (
    AuthClaims,
    require_auth,
    require_learner_read,
    require_service_caller,
)
from mastery_svc.codecs import mastery_wire_from_row
from mastery_svc.error_envelopes import api_error
from mastery_svc.models.database import get_db
from mastery_svc.models.schemas import (
    DelayedProbeRequest,
    DelayedProbeResponse,
    DifficultyTarget,
    NextSkill,
    ObserveRequest,
    ObserveResponse,
    SkillMastery,
)
from mastery_svc.models.tables import LearnerSkillMastery
from mastery_svc.services import mastery_store, memory_store, retention
from mastery_svc.services.banding import delivery_level_from_theta, target_difficulty_for_p
from mastery_svc.services.memory_store import TenantScopeViolation
from mastery_svc.services.skill_registry import UnknownSkillId, reading_component
from mastery_svc.services.theta_reconciliation import reconcile_learner_thetas

router = APIRouter()


def _to_out(row, memory: dict | None = None) -> SkillMastery:
    return SkillMastery(
        skill_id=row.skill_id,
        subject=row.subject,
        p=round(row.p_mastery, 4),
        theta=round(row.theta, 4),
        trend=row.last_trend,
        n_obs=row.n_obs,
        model_version=row.model_version,
        last_evidence_at=row.last_evidence_at,
        memory=memory,
    )


def _tenant_scope(claims: AuthClaims, tenant_id: str | None) -> str | None:
    """Resolve the effective tenant scope for a read.

    A JWT that carries a tenant claim pins the scope — asking for a different
    tenant is a scope violation, never a wider read. Service-token callers
    (trusted internal senders, no tenant claim) assert the scope per request.
    """
    claimed = getattr(claims, "tenant_id", None)
    if claimed:
        if tenant_id and tenant_id != claimed:
            raise HTTPException(
                status_code=403,
                detail=api_error(
                    "tenant-scope-violation",
                    "requested tenant does not match the caller's tenant",
                ),
            )
        return claimed
    return tenant_id


@router.post("/observe", response_model=ObserveResponse)
def observe(
    req: ObserveRequest,
    db: Session = Depends(get_db),
    claims: AuthClaims = Depends(require_auth),
) -> ObserveResponse:
    require_service_caller(claims, "mastery observations are internal (service token required)")
    try:
        row, duplicate = mastery_store.observe(db, req)
    except mastery_store.UnverifiedReadAloudEvidence as exc:
        raise HTTPException(
            status_code=422,
            detail=api_error("validation-failed", "read-aloud targets require a verified comprehension skill"),
        ) from exc
    except UnknownSkillId as exc:
        # Enforce mode (GL-A6-5): a new row may not be minted for a skill the
        # catalogue does not know. Contract envelope, not free text.
        raise HTTPException(
            status_code=422,
            detail=api_error(
                "validation-failed",
                f"unknown skill id: {exc.skill_id}",
                details={"skillId": exc.skill_id, "reason": "not-in-skill-catalogue"},
            ),
        ) from exc
    return ObserveResponse(
        applied=not duplicate,
        duplicate=duplicate,
        mastery=_to_out(row) if row else None,
    )


@router.post("/probe", response_model=DelayedProbeResponse)
def ingest_delayed_probe(
    req: DelayedProbeRequest,
    db: Session = Depends(get_db),
    claims: AuthClaims = Depends(require_auth),
) -> DelayedProbeResponse:
    """Internal delayed-retrieval probe result (Workstream 3).

    Service-token callers only: probe results assert learner/tenant identity,
    so they may arrive only over the trusted inter-service seam (the same
    trust level as the outbox-driven /observe senders). Idempotent per
    probe_id — a replay changes nothing and answers duplicate=true.
    """
    require_service_caller(claims, "delayed-probe ingestion is internal (service token required)")
    try:
        memory_row, duplicate = memory_store.ingest_probe(db, req)
    except TenantScopeViolation as exc:
        raise HTTPException(
            status_code=403,
            detail=api_error(
                "tenant-scope-violation",
                "probe tenant does not match the learner's stored tenant",
                details={"learnerId": exc.learner_id, "skillId": exc.skill_id},
            ),
        ) from exc
    except UnknownSkillId as exc:
        raise HTTPException(
            status_code=422,
            detail=api_error(
                "validation-failed",
                f"unknown skill id: {exc.skill_id}",
                details={"skillId": exc.skill_id, "reason": "not-in-skill-catalogue"},
            ),
        ) from exc
    mastery_row = mastery_store.get_skill(db, req.learner_id, req.skill_id)
    memory = (
        memory_store.memory_state_wire(memory_row, mastery_row) if mastery_row else None
    )
    return DelayedProbeResponse(applied=not duplicate, duplicate=duplicate, memory=memory)


@router.get("/next-skill/{learner_id}/{subject}", response_model=NextSkill)
def next_skill(
    learner_id: str,
    subject: str,
    db: Session = Depends(get_db),
    claims: AuthClaims = Depends(require_auth),
) -> NextSkill:
    require_learner_read(claims, learner_id)
    row = mastery_store.next_skill(db, learner_id, subject)
    if not row:
        raise HTTPException(status_code=404, detail="No skills tracked for this learner/subject yet")
    return NextSkill(
        skill_id=row.skill_id,
        rationale=f"Lowest demonstrated mastery in {subject}: p={row.p_mastery:.2f} ({row.last_trend}).",
    )


@router.get("/difficulty-target/{learner_id}/{skill_id}", response_model=DifficultyTarget)
def difficulty_target(
    learner_id: str,
    skill_id: str,
    enrolled_band: str = Query("12", description="Enrolled grade band the delivery level is relative to"),
    db: Session = Depends(get_db),
    claims: AuthClaims = Depends(require_auth),
) -> DifficultyTarget:
    require_learner_read(claims, learner_id)
    row = mastery_store.get_skill(db, learner_id, skill_id)
    if not row:
        raise HTTPException(status_code=404, detail="Skill not tracked yet")
    return DifficultyTarget(
        skill_id=skill_id,
        delivery_level=delivery_level_from_theta(row.theta, enrolled_band),
        theta=round(row.theta, 4),
        target_difficulty=target_difficulty_for_p(row.p_mastery),
    )


@router.get("/theta-reconciliation/{learner_id}")
def theta_reconciliation(
    learner_id: str,
    db: Session = Depends(get_db),
    claims: AuthClaims = Depends(require_auth),
) -> dict:
    """Baseline-θ ↔ BKT-θ reconciliation report (GL-A6-7): per-subject anchor
    vs observation-weighted live θ, drift classified in logit units, both
    sides' versions carried together. Registered BEFORE the
    /{learner_id}/{skill_id} catch-all so the path is not swallowed."""
    require_learner_read(claims, learner_id)
    return reconcile_learner_thetas(db, learner_id)


@router.get("/{learner_id}/reading-evidence")
def reading_evidence(
    learner_id: str,
    tenant_id: str = Query(..., min_length=1),
    db: Session = Depends(get_db),
    claims: AuthClaims = Depends(require_auth),
) -> dict:
    """Separate measured reading components. An empty component is unmeasured."""
    require_learner_read(claims, learner_id)
    scope = _tenant_scope(claims, tenant_id)
    rows = db.query(LearnerSkillMastery).filter_by(learner_id=learner_id, tenant_id=scope).all()
    evidence: dict[str, list[dict]] = {"decoding": [], "comprehension": []}
    for row in sorted(rows, key=lambda item: item.skill_id):
        component = reading_component(row.skill_id)
        if component and row.n_obs > 0:
            evidence[component].append(mastery_wire_from_row(row))
    return {"learnerId": learner_id, "tenantId": scope, **evidence}


@router.get("/{learner_id}/review-due")
def review_due(
    learner_id: str,
    tenant_id: str | None = Query(None, description="Tenant scope (required for service callers)"),
    subject: str | None = Query(None),
    limit: int = Query(20, ge=1, le=100),
    db: Session = Depends(get_db),
    claims: AuthClaims = Depends(require_auth),
) -> dict:
    """Retention reviews due for a learner (Workstream 3) — tenant-scoped,
    most urgent first (reviewPriority desc, nextReviewAt asc). Declared
    BEFORE /{learner_id}/{skill_id} so "review-due" is never a skill id."""
    require_learner_read(claims, learner_id)
    scope = _tenant_scope(claims, tenant_id)
    if not scope:
        raise HTTPException(
            status_code=422,
            detail=api_error(
                "validation-failed",
                "tenant_id is required (review-due reads are tenant-scoped)",
            ),
        )
    now = datetime.now(UTC).replace(tzinfo=None)
    due = []
    for memory_row in memory_store.review_due(
        db, learner_id, scope, subject=subject, now=now, limit=limit
    ):
        mastery_row = mastery_store.get_skill(db, learner_id, memory_row.skill_id)
        if mastery_row is None:
            continue  # memory without mastery cannot occur via the pipeline
        state = memory_store.memory_state_wire(memory_row, mastery_row)
        if state is not None:
            due.append(state)
    return {
        "learnerId": learner_id,
        "tenantId": scope,
        "generatedAt": now.isoformat() + "Z",
        "policyVersion": retention.POLICY_VERSION,
        "due": due,
    }


@router.get("/{learner_id}/{skill_id}/memory")
def get_memory_state(
    learner_id: str,
    skill_id: str,
    tenant_id: str | None = Query(None, description="Optional tenant scope filter"),
    db: Session = Depends(get_db),
    claims: AuthClaims = Depends(require_auth),
) -> dict:
    """One skill's LearnerSkillMemoryState (Workstream 3). Honest fallback:
    a mastery row that predates the memory engine answers with the synthetic
    unverified/insufficient-evidence state (all estimates null)."""
    require_learner_read(claims, learner_id)
    scope = _tenant_scope(claims, tenant_id)
    row = mastery_store.get_skill(db, learner_id, skill_id)
    if not row or (scope is not None and row.tenant_id is not None and row.tenant_id != scope):
        raise HTTPException(status_code=404, detail="Skill not tracked yet")
    memory_row = memory_store.get_memory(db, learner_id, skill_id, tenant_id=scope)
    state = memory_store.memory_state_wire(memory_row, row)
    if state is None:
        # Uncanonicalizable subject — the codec refuses to invent one.
        raise HTTPException(
            status_code=422,
            detail=api_error(
                "validation-failed",
                f"subject {row.subject!r} is not a canonical subject id",
                details={"skillId": skill_id, "subject": row.subject},
            ),
        )
    return state


@router.get("/{learner_id}/{skill_id}", response_model=SkillMastery)
def get_one(
    learner_id: str,
    skill_id: str,
    db: Session = Depends(get_db),
    claims: AuthClaims = Depends(require_auth),
) -> SkillMastery:
    require_learner_read(claims, learner_id)
    row = mastery_store.get_skill(db, learner_id, skill_id)
    if not row:
        raise HTTPException(status_code=404, detail="Skill not tracked yet")
    # WS3 natural read seam: the per-skill state carries its memory state
    # (additive field; None only if the subject cannot canonicalize).
    memory_row = memory_store.get_memory(db, learner_id, skill_id)
    return _to_out(row, memory=memory_store.memory_state_wire(memory_row, row))


@router.get("/{learner_id}")
def get_all(
    learner_id: str,
    subject: str | None = Query(None),
    db: Session = Depends(get_db),
    claims: AuthClaims = Depends(require_auth),
) -> dict:
    require_learner_read(claims, learner_id)
    rows = mastery_store.list_skills(db, learner_id, subject)
    # The wire entry shape is owned by the codec module (GL-A6-1): one
    # encoder, parity-tested against the TS decoder, so the live read and
    # the canonical LearnerSkillState can never drift apart silently.
    return {r.skill_id: mastery_wire_from_row(r) for r in rows}
