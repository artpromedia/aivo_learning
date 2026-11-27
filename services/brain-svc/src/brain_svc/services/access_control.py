import json
from typing import Any

from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session

from brain_svc.auth import AuthClaims
from brain_svc.models.database import bind_tenant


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


def _bind_learner_tenant(db: Session, learner_id: str) -> None:
    """Scope the rest of the request to the learner's tenant (RLS)."""
    if not isinstance(db, Session):
        return
    try:
        row = db.execute(
            text("SELECT tenant_id FROM learners WHERE id = :lid"), {"lid": learner_id}
        ).first()
    except Exception:  # unit-test doubles without a learners table
        return
    if row is not None and row[0] is not None:
        bind_tenant(db, str(row[0]))


def verify_learner_access(db: Session, auth: AuthClaims, learner_id: str):
    if auth.role in ("admin", "service", "PLATFORM_ADMIN"):
        _bind_learner_tenant(db, learner_id)
        return
    _verify_same_tenant(db, auth, learner_id)
    _bind_learner_tenant(db, learner_id)
    if auth.role == "PARENT":
        learner = db.execute(
            text("SELECT parent_id FROM learners WHERE id = :lid"), {"lid": learner_id}
        ).first()
        if not learner or str(learner[0]) != auth.sub:
            raise HTTPException(status_code=403, detail="Not authorized for this learner")
        return
    if auth.role == "TEACHER":
        access = db.execute(
            text(
                "SELECT 1 FROM learner_teachers WHERE learner_id = :lid AND teacher_user_id = :uid AND status = 'ACCEPTED' LIMIT 1"
            ),
            {"lid": learner_id, "uid": auth.sub},
        ).first()
        if access:
            return
    if auth.role == "CAREGIVER":
        access = db.execute(
            text(
                "SELECT 1 FROM learner_caregivers WHERE learner_id = :lid AND caregiver_user_id = :uid AND status = 'ACCEPTED' LIMIT 1"
            ),
            {"lid": learner_id, "uid": auth.sub},
        ).first()
        if access:
            return
    if auth.role == "THERAPIST":
        access = db.execute(
            text(
                "SELECT 1 FROM learner_therapists WHERE learner_id = :lid AND therapist_user_id = :uid AND status = 'ACCEPTED' LIMIT 1"
            ),
            {"lid": learner_id, "uid": auth.sub},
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


# ── CC-07: gates a route runs BEFORE any governed generation call ─────────────
#
# Every learner-bound generation needs (a) the caller's verified relationship
# to the learner AND the learner's tenant, (b) granted, unrevoked guardian
# consent from the shared consent store, (c) a canonical Brain in a teaching
# status, and (d) a minimized context. The builders below produce the typed
# evidence `ai_svc_client.GenerationScope.validate` demands; a route that
# skips one cannot build a valid scope, so it cannot generate.

#: Keys scrubbed (recursively) from any context handed to a model. The
#: model never needs a child's identity to reason about a profile.
PII_CONTEXT_KEYS = frozenset(
    {
        "name",
        "first_name",
        "last_name",
        "full_name",
        "display_name",
        "preferred_name",
        "email",
        "phone",
        "phone_number",
        "address",
        "street",
        "zip_code",
        "zip",
        "postal_code",
        "date_of_birth",
        "dob",
        "birth_date",
        "birthdate",
        "parent_id",
        "parent_email",
        "parent_name",
        "guardian_name",
        "guardian_email",
        "ip",
        "ip_address",
        "ssn",
        "student_number",
        "student_id",
        "external_id",
    }
)
_PII_SUFFIXES = ("_email", "_phone", "_address", "_name")


def minimize_context(value: Any) -> Any:
    """Return a copy of ``value`` with identifying keys removed (recursively).

    Dict keys in :data:`PII_CONTEXT_KEYS` — or ending with an identity
    suffix — are dropped wherever they occur; lists/tuples are walked; other
    values pass through unchanged. Pure and idempotent.
    """
    if isinstance(value, dict):
        out: dict[Any, Any] = {}
        for key, item in value.items():
            k = str(key).strip().lower()
            if k in PII_CONTEXT_KEYS or k.endswith(_PII_SUFFIXES):
                continue
            out[key] = minimize_context(item)
        return out
    if isinstance(value, list | tuple):
        return [minimize_context(v) for v in value]
    return value


def resolve_learner_generation_grant(db: Session, auth: AuthClaims, learner_id: str):
    """Verify access (the existing relationship + tenant guard) AND resolve the
    learner's tenant. Fails closed: a learner without a resolvable tenant, or
    a tenant-bearing caller whose tenant differs from the learner's, cannot
    obtain a grant even with an admin role."""
    from brain_svc.services.ai_svc_client import LearnerGrant

    verify_learner_access(db, auth, learner_id)
    row = db.execute(
        text("SELECT tenant_id FROM learners WHERE id = :lid"), {"lid": learner_id}
    ).first()
    if row is None:
        raise HTTPException(status_code=404, detail="Learner not found")
    learner_tenant = row[0]
    caller_tenant = getattr(auth, "tenant_id", None)
    if learner_tenant is not None and caller_tenant and str(learner_tenant) != str(caller_tenant):
        raise HTTPException(
            status_code=403,
            detail={
                "code": "tenant-scope-violation",
                "message": "caller tenant does not match the learner's tenant",
                "retryable": False,
            },
        )
    tenant = (
        str(learner_tenant)
        if learner_tenant is not None
        else (str(caller_tenant) if caller_tenant else None)
    )
    if not tenant:
        raise HTTPException(
            status_code=403,
            detail={
                "code": "tenant-missing",
                "message": "no tenant resolved for this learner; generation refused",
                "retryable": False,
            },
        )
    return LearnerGrant(
        learner_id=learner_id,
        tenant_id=tenant,
        actor_sub=str(getattr(auth, "sub", "") or ""),
        actor_role=str(getattr(auth, "role", "") or ""),
    )


def resolve_consent_evidence(db: Session, learner_id: str):
    """Granted, unrevoked consent of the configured types in the SHARED
    consent store (the same predicate the clone worker parks on). None when
    absent — the scope then refuses ``consent-missing``."""
    from brain_svc.services.ai_svc_client import ConsentEvidence
    from brain_svc.services.clone_job_worker import consent_types

    types = tuple(consent_types())
    if not types:
        return None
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
    if row is None:
        return None
    return ConsentEvidence(learner_id=learner_id, consent_types=types)


def readiness_from_brain_row(learner_id: str, row: Any):
    """Readiness evidence from an already-loaded ``brain_states`` row (must
    carry ``id``, ``version`` and ``approval_status``)."""
    from brain_svc.services.ai_svc_client import ReadinessEvidence

    if row is None:
        return None
    getter = row.get if hasattr(row, "get") else (lambda k, d=None: getattr(row, k, d))
    brain_id = getter("id")
    if brain_id is None:
        return None
    try:
        version = int(getter("version") or 0)
    except (TypeError, ValueError):
        version = 0
    status = getter("approval_status")
    return ReadinessEvidence(
        learner_id=learner_id,
        brain_state_id=str(brain_id),
        brain_version=version,
        approval_status=str(status) if status is not None else None,
    )


def resolve_brain_readiness(db: Session, learner_id: str):
    """Latest canonical Brain row → readiness evidence, or None when the
    learner has no Brain yet (the scope then refuses ``readiness-missing``)."""
    row = (
        db.execute(
            text(
                "SELECT id, version, approval_status FROM brain_states "
                "WHERE learner_id = :lid ORDER BY version DESC LIMIT 1"
            ),
            {"lid": learner_id},
        )
        .mappings()
        .first()
    )
    return readiness_from_brain_row(learner_id, row)
