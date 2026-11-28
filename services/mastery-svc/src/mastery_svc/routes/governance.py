"""Subject-scoped mastery erasure requested by the governance dispatcher."""
import hmac
import os
from datetime import UTC, datetime
from typing import Any, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel
from sqlalchemy import delete, select, text, update
from sqlalchemy.orm import Session

from mastery_svc.models.database import get_db
from mastery_svc.models.shadow_estimates import ShadowModelEstimate
from mastery_svc.models.tables import (
    LearnerSkillMastery,
    LearnerSkillMasteryRecompute,
    LearnerSkillMemory,
    MasteryObservation,
    MasteryObservationAdjudication,
    MasteryObservationIntake,
)

router = APIRouter()
_LEARNER_STORES: tuple[Any, ...] = (
    MasteryObservationAdjudication, LearnerSkillMasteryRecompute, MasteryObservationIntake,
    MasteryObservation, LearnerSkillMemory, LearnerSkillMastery, ShadowModelEstimate,
)


class Subject(BaseModel):
    subjectId: UUID
    subjectType: Literal["learner", "user"]
    tenantId: UUID
    dsarId: UUID


def _require_governance_key(x_internal_key: str | None = Header(None, alias="x-internal-key")) -> None:
    expected = os.environ.get("INTERNAL_SERVICE_KEY")
    if not expected:
        raise HTTPException(503, "Governance key is not configured")
    if not x_internal_key or not hmac.compare_digest(x_internal_key.encode(), expected.encode()):
        raise HTTPException(401, "Internal key required")


def _erase(db: Session, subject: Subject) -> tuple[dict[str, int], dict[str, int]]:
    params = {"tenant": str(subject.tenantId), "id": str(subject.subjectId),
              "kind": subject.subjectType, "dsar": str(subject.dsarId)}
    if db.get_bind().dialect.name == "postgresql":
        db.execute(text("SELECT set_config('app.tenant_id', :tenant, true)"), params)
    scope = db.execute(text("""
        SELECT q.user_id, t.type AS tenant_type
        FROM family_deletion_subjects s
        JOIN account_deletion_requests q ON q.id = s.request_id
        JOIN tenants t ON t.id = q.tenant_id
        JOIN dsar_requests d ON d.id = s.dsar_id AND d.tenant_id = q.tenant_id
        WHERE s.dsar_id = :dsar AND s.subject_id = :id AND s.subject_type = :kind
          AND s.disposition = 'erase' AND q.status = 'processing' AND q.billing_receipt IS NOT NULL
          AND q.tenant_id = :tenant AND d.subject_id = s.subject_id AND d.subject_type = s.subject_type
          AND d.type = 'erasure' AND d.status IN ('approved','fulfilling') AND d.identity_verified
          AND (q.scope = 'account' OR (q.scope = 'learner' AND q.learner_id = s.subject_id AND s.subject_type = 'learner'))
    """), params).mappings().one_or_none()
    if not scope:
        raise HTTPException(409, "Verified family deletion scope required")

    hold = db.execute(text("""
        SELECT 1 FROM legal_holds h
        WHERE h.tenant_id = :tenant AND h.released_at IS NULL
          AND (h.expires_at IS NULL OR h.expires_at > CURRENT_TIMESTAMP)
          AND ((h.scope_type = 'tenant' AND h.scope_id = :tenant)
            OR (h.scope_type = 'learner' AND h.scope_id = :id)
            OR (h.scope_type = 'district' AND h.scope_id IN (
                SELECT district_id FROM family_deletion_subjects WHERE dsar_id = :dsar)))
        LIMIT 1
    """), params).first()
    if hold:
        raise HTTPException(409, "Legal hold requires review")

    if subject.subjectType == "user":
        if str(scope["user_id"]) != params["id"]:
            raise HTTPException(409, "Account owner changed")
        # Preserve the learner's correction record and remove the adult's identifier.
        model = MasteryObservationAdjudication
        if db.execute(select(model.id).where(model.actor_id == params["id"], model.tenant_id.is_(None)).limit(1)).first():
            raise HTTPException(409, "Historical mastery ownership requires review")
        result = db.execute(update(model).where(
            model.tenant_id == params["tenant"], model.actor_id == params["id"],
        ).values(actor_id="erased-actor"))
        return {}, {model.__tablename__: result.rowcount}

    learner = db.execute(text("""
        SELECT id, user_id, parent_id, district_id FROM learners WHERE id = :id AND tenant_id = :tenant
    """), params).mappings().one_or_none()
    if (not learner or str(learner["parent_id"]) != str(scope["user_id"]) or
            scope["tenant_type"] != "B2C_FAMILY" or learner["district_id"]):
        raise HTTPException(409, "Family learner ownership changed")
    aliases = {str(learner["id"])}
    login = str(learner["user_id"] or learner["id"])
    collision = db.execute(text("""
        SELECT 1 FROM learners WHERE id <> :id AND
          (id = :login OR user_id = :login OR user_id = :id) LIMIT 1
    """), {**params, "login": login}).first()
    if collision:
        raise HTTPException(409, "Learner identity requires review")
    aliases.add(login)
    counts = {}
    for model in _LEARNER_STORES:
        # Older observation rows may lack a tenant; their school/family
        # provenance must be reconciled before issuing a completion receipt.
        ambiguous = db.execute(select(model.id).where(
            model.learner_id.in_(aliases), model.tenant_id.is_(None),
        ).limit(1)).first()
        if ambiguous:
            raise HTTPException(409, "Historical mastery ownership requires review")
        result = db.execute(delete(model).where(
            model.learner_id.in_(aliases), model.tenant_id == params["tenant"],
        ))
        counts[model.__tablename__] = result.rowcount
    return counts, {}


@router.post("/__governance/erase", dependencies=[Depends(_require_governance_key)])
def erase(subject: Subject, db: Session = Depends(get_db)):
    with db.begin():
        counts, anonymized = _erase(db, subject)
    return {
        "receiptVersion": 1, "service": "mastery-svc", "operation": "erase", "ok": True,
        **subject.model_dump(mode="json"), "counts": counts, "anonymizedCounts": anonymized,
        "completedAt": datetime.now(UTC).isoformat(),
    }
