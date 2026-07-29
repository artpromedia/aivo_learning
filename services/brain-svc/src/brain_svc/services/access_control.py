import json

from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session

from brain_svc.auth import AuthClaims


def _verify_same_tenant(db: Session, auth: AuthClaims, learner_id: str) -> None:
    """CM-22 — tenant isolation on top of the relationship check. When the
    caller's JWT carries a tenant, the learner must belong to that tenant;
    a relationship row alone must never bridge tenants. Tokens without a
    tenant claim (legacy service-minted user tokens) keep the pre-existing
    relationship-only behavior rather than failing closed on old sessions."""
    caller_tenant = getattr(auth, "tenant_id", None)
    if not caller_tenant:
        return
    row = db.execute(
        text("SELECT tenant_id FROM learners WHERE id = :lid"),
        {"lid": learner_id},
    ).first()
    if row is None:
        raise HTTPException(status_code=403, detail="Not authorized for this learner")
    learner_tenant = row[0]
    if learner_tenant is not None and str(learner_tenant) != str(caller_tenant):
        raise HTTPException(status_code=403, detail="Not authorized for this learner")


def verify_learner_access(db: Session, auth: AuthClaims, learner_id: str):
    if auth.role in ("admin", "service", "PLATFORM_ADMIN"):
        return
    _verify_same_tenant(db, auth, learner_id)
    if auth.role == "PARENT":
        learner = db.execute(
            text("SELECT parent_id FROM learners WHERE id = :lid"),
            {"lid": learner_id}
        ).first()
        if not learner or str(learner[0]) != auth.sub:
            raise HTTPException(status_code=403, detail="Not authorized for this learner")
        return
    if auth.role == "TEACHER":
        access = db.execute(
            text("SELECT 1 FROM learner_teachers WHERE learner_id = :lid AND teacher_user_id = :uid AND status = 'ACCEPTED' LIMIT 1"),
            {"lid": learner_id, "uid": auth.sub}
        ).first()
        if access:
            return
    if auth.role == "CAREGIVER":
        access = db.execute(
            text("SELECT 1 FROM learner_caregivers WHERE learner_id = :lid AND caregiver_user_id = :uid AND status = 'ACCEPTED' LIMIT 1"),
            {"lid": learner_id, "uid": auth.sub}
        ).first()
        if access:
            return
    if auth.role == "THERAPIST":
        access = db.execute(
            text("SELECT 1 FROM learner_therapists WHERE learner_id = :lid AND therapist_user_id = :uid AND status = 'ACCEPTED' LIMIT 1"),
            {"lid": learner_id, "uid": auth.sub}
        ).first()
        if access:
            return
    raise HTTPException(status_code=403, detail="Not authorized to access this learner's data")


def safe_json_parse(val, default=None):
    if default is None:
        default = {}
    if val is None:
        return default
    if isinstance(val, (dict, list)):
        return val
    if isinstance(val, str):
        try:
            return json.loads(val)
        except (json.JSONDecodeError, TypeError):
            return default
    return default
