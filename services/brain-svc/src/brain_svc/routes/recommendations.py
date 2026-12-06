import json
import uuid
from datetime import UTC, datetime
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session

from brain_svc.auth import AuthClaims, require_auth
from brain_svc.models.database import get_db
from brain_svc.models.schemas import RecommendationCreate, RecommendationResolve
from brain_svc.services.access_control import verify_learner_access
from brain_svc.services.recommendation_generator import collect_support_review_candidates, generate_for_learner

router = APIRouter()


def _utcnow() -> datetime:
    """Naive UTC now — drop-in for the deprecated ``datetime.utcnow()``."""
    return datetime.now(UTC).replace(tzinfo=None)


@router.post("/generate/{learner_id}")
async def generate_recommendations(
    learner_id: str,
    db: Session = Depends(get_db),
    auth: AuthClaims = Depends(require_auth),
):
    """Run the automatic recommendation generator for one learner.

    This inspects causal analyses, canonical accommodations, assessment attempts and
    iep_goals, then emits new PENDING brain_recommendations rows for any
    signal that does not already have a pending recommendation. Safe to
    call repeatedly — duplicates are skipped via a payload-based dedup key.
    """
    verify_learner_access(db, auth, learner_id)
    return generate_for_learner(db, learner_id)


@router.get("/{learner_id}/support-review-candidates")
def support_review_candidates(
    learner_id: UUID,
    tenant_id: UUID,
    db: Session = Depends(get_db),
    auth: AuthClaims = Depends(require_auth),
):
    """Source signals for the governed recommendation pipeline."""
    if auth.role != "service" or (auth.tenant_id and auth.tenant_id != str(tenant_id)):
        raise HTTPException(status_code=403, detail="Learner support review requires tenant-scoped service access")
    result = collect_support_review_candidates(db, str(learner_id), str(tenant_id))
    if result is None:
        raise HTTPException(status_code=404, detail="Learner not found")
    return result

@router.post("/")
async def create_recommendation(request: RecommendationCreate, db: Session = Depends(get_db), auth: AuthClaims = Depends(require_auth)):
    # ADR 0011 §5 — one system of record. Learner-profile recommendation
    # creation goes through recommendation-svc's validated pipeline when v2
    # is on; only the master-template propagation consent (brain_upgrade)
    # remains a legacy-row workflow.
    from brain_svc.services.recommendation_generator import (
        _profile_recommendations_v2_enabled,
    )

    if _profile_recommendations_v2_enabled() and request.type != "brain_upgrade":
        raise HTTPException(
            status_code=409,
            detail=(
                "legacy brain_recommendations creation is disabled: "
                "profile recommendations flow through recommendation-svc "
                "(profile_recommendations_v2)"
            ),
        )
    rec_id = str(uuid.uuid4())
    db.execute(
        text("""INSERT INTO brain_recommendations
            (id, tenant_id, learner_id, type, status, title, description, payload, created_at)
            VALUES (:id, :tid, :lid, :type, 'PENDING', :title, :desc, :payload, :now)"""),
        {
            "id": rec_id,
            "tid": request.tenant_id,
            "lid": request.learner_id,
            "type": request.type,
            "title": request.title,
            "desc": request.description,
            "payload": json.dumps(request.payload),
            "now": _utcnow(),
        }
    )
    db.commit()
    return {"id": rec_id, "status": "PENDING"}

@router.get("/{learner_id}")
async def list_recommendations(learner_id: str, status: str | None = None, db: Session = Depends(get_db), auth: AuthClaims = Depends(require_auth)):
    query = "SELECT * FROM brain_recommendations WHERE learner_id = :lid"
    params = {"lid": learner_id}
    if status:
        query += " AND status = :status"
        params["status"] = status
    query += " ORDER BY created_at DESC"
    results = db.execute(text(query), params).mappings().all()
    return [dict(r) for r in results]

@router.put("/{recommendation_id}/resolve")
async def resolve_recommendation(recommendation_id: str, request: RecommendationResolve, db: Session = Depends(get_db), auth: AuthClaims = Depends(require_auth)):
    result = db.execute(
        text("SELECT id FROM brain_recommendations WHERE id = :id"),
        {"id": recommendation_id}
    ).first()
    if not result:
        raise HTTPException(status_code=404, detail="Recommendation not found")

    db.execute(
        text("""UPDATE brain_recommendations SET
            status = :status, parent_notes = :notes, resolved_at = :now
            WHERE id = :id"""),
        {
            "status": request.status,
            "notes": request.parent_notes,
            "now": _utcnow(),
            "id": recommendation_id,
        }
    )
    db.commit()
    return {"id": recommendation_id, "status": request.status}
