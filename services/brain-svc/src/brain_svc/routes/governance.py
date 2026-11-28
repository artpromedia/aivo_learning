"""Erase the brain owner's records for an authorized family DSAR."""

import hmac
import os
from typing import Annotated, Literal, NoReturn
from uuid import UUID

from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.orm import Session

from brain_svc.models.database import get_db

router = APIRouter()


class _FamilyErasure(BaseModel):
    tenantId: UUID
    subjectId: UUID
    dsarId: UUID
    subjectType: Literal["learner", "user"]


# Legacy profile tables use text learner IDs. Join both immutable aliases to
# the one authorized canonical learner before using either for erasure.
_SCOPED = (
    "brain_profile_parent_corrections",
    "brain_profile_evidence",
    "brain_profile_decisions",
    "brain_profile_conflicts",
    "brain_profile_sources",
    "brain_profile_approvals",
    "brain_profile_changes",
    "brain_clone_job_events",
    "brain_clone_jobs",
    "brain_state_commands",
    "brain_recommendations",
    "learner_brain_profiles",
    "learning_paths",
    "main_brain_findings",
    "learner_observed_state_checkpoints",
)
_GLOBAL_CHILD = ("functional_milestones", "parent_reported_events", "causal_analyses")
_ALIASES = "learner_id::text = ANY(CAST(:aliases AS text[]))"
_TENANT = "tenant_id::text = :tenant"
_ADULT_REFS = (
    ("brain_insights", "source_user_id"),
    ("brain_profile_approvals", "actor_user_id"),
    ("brain_profile_sources", "contributor_user_id"),
    ("brain_profile_parent_corrections", "actor_user_id"),
    ("discovery_brain_events", "actor_id"),
    ("discovery_brain_versions", "approved_by"),
)


def _conflict(reason: str) -> NoReturn:
    raise HTTPException(409, reason)


def _erase_child(db: Session, values: dict) -> dict[str, int]:
    learner = (
        db.execute(
            text("""
        SELECT id,user_id FROM learners WHERE tenant_id=CAST(:tenant AS uuid)
          AND id=CAST(:subject AS uuid) AND parent_id=CAST(:parent AS uuid) FOR UPDATE
    """),
            values,
        )
        .mappings()
        .first()
    )
    if learner is None:
        _conflict("brain_family_ownership_changed")
    values["aliases"] = [str(learner["id"]), str(learner["user_id"])]
    ambiguous = db.execute(
        text("""
        SELECT id FROM learners WHERE id<>CAST(:subject AS uuid)
          AND (id::text=ANY(CAST(:aliases AS text[])) OR user_id::text=ANY(CAST(:aliases AS text[]))) LIMIT 1
    """),
        values,
    ).first()
    if ambiguous:
        _conflict("brain_learner_alias_ambiguous")

    counts: dict[str, int] = {}

    def remove(table: str, predicate: str):
        # Both SQL identifiers and predicates come exclusively from the inventory above.
        res = db.execute(
            text(f"DELETE FROM {table} WHERE {predicate}"), values  # noqa: S608
        )
        counts[table] = int(getattr(res, "rowcount", 0) or 0)

    # Serialize with both existing outbox delivery and the clone-job executor
    # before removing in-flight work. Contention yields a retry.
    for lock in (0x6272_6169_6E5F_6F62, 0x41F0_C10E):
        if not db.execute(
            text("SELECT pg_try_advisory_xact_lock(:key)"), {"key": lock}
        ).scalar_one():
            _conflict("brain_worker_busy")

    # Keep a permanent digest for both historical aliases. The legacy write
    # trigger shares these same rows, including at repeatable-read isolation.
    # Writers already in flight commit first and are included in this purge.
    for alias in sorted(set(values["aliases"])):
        db.execute(
            text("""
            INSERT INTO family_brain_write_guards(alias_digest,erased_at,dsar_id)
            VALUES(family_brain_alias_digest(:tenant,:alias),now(),CAST(:dsar AS uuid))
            ON CONFLICT(alias_digest) DO UPDATE SET erased_at=COALESCE(family_brain_write_guards.erased_at,EXCLUDED.erased_at),
              dsar_id=COALESCE(family_brain_write_guards.dsar_id,EXCLUDED.dsar_id)
        """),
            {**values, "alias": alias},
        )

    # Discovery's own function serializes its revision and consent gates,
    # retires serving pointers and clears attributable audit references.
    db.execute(
        text(
            "SELECT erase_discovery_brain(CAST(:tenant AS uuid), CAST(:subject AS uuid), NULL)"
        ),
        values,
    )
    scoped = f"({_TENANT} AND {_ALIASES})"
    legacy_scoped = f"(({_TENANT} OR tenant_id IS NULL) AND {_ALIASES})"
    for table in _SCOPED:
        remove(table, scoped)
    for table in _GLOBAL_CHILD:
        remove(table, _ALIASES)
    remove("brain_insights", legacy_scoped)
    remove("observation_corroborations", legacy_scoped)
    remove("brain_state_snapshots", _ALIASES)
    remove("brain_states", scoped)
    # The signed-off learner's revisions may predate the discovery registry.
    remove("learner_adaptive_profiles", scoped)
    remove(
        "learner_pacing_weeks",
        f"pacing_plan_id IN (SELECT id FROM learner_pacing_plans WHERE {scoped})",  # noqa: S608
    )
    remove("learner_pacing_plans", scoped)
    private_calendar = f"{_TENANT} AND scope_type='LEARNER' AND {_ALIASES}"
    for child_table in ("school_calendar_terms", "school_calendar_breaks"):
        remove(
            child_table,
            f"calendar_id IN (SELECT id FROM school_calendars WHERE {private_calendar})",  # noqa: S608
        )
    remove("school_calendars", private_calendar)
    # A district/classroom receipt belongs to many learners. Remove only this
    # pending learner's IDs, retaining the aggregate counters and all other work.
    pacing_res = db.execute(
        text(f"""
        UPDATE pacing_application_receipts SET pending_learner_ids=pending_learner_ids - CAST(:aliases AS text[])
        WHERE ({_TENANT} OR tenant_id IS NULL) AND pending_learner_ids ?| CAST(:aliases AS text[])
    """),  # noqa: S608
        values,
    )
    counts["pacing_pending_references"] = int(getattr(pacing_res, "rowcount", 0) or 0)
    remove(
        "pacing_application_receipts",
        f"({_TENANT} OR tenant_id IS NULL) AND scope_type='LEARNER' AND scope_id=ANY(CAST(:aliases AS text[]))",
    )
    remove(
        "pacing_curriculum_event_log",
        f"({_TENANT} OR tenant_id IS NULL) AND payload->>'scopeType'='LEARNER' AND payload->>'scopeId'=ANY(CAST(:aliases AS text[]))",
    )
    remove(
        "adaptive_event_outbox",
        f"""source_service='brain-svc' AND ({_TENANT} OR tenant_id IS NULL) AND
       ({_ALIASES} OR (learner_id IS NULL AND payload->>'learnerId'=ANY(CAST(:aliases AS text[]))))""",
    )
    # Unknown historical payload shapes cannot be safely edited when mixed
    # with another student's records. A physical owner must review them.
    for table, extra in (
        ("adaptive_event_outbox", "source_service='brain-svc' AND"),
        ("pacing_curriculum_event_log", ""),
    ):
        if db.execute(
            text(f"""SELECT 1 FROM {table} WHERE {extra} ({_TENANT} OR tenant_id IS NULL)
            AND EXISTS(SELECT 1 FROM unnest(CAST(:aliases AS text[])) a WHERE strpos(payload::text,a)>0) LIMIT 1"""),  # noqa: S608
            values,
        ).first():
            _conflict("brain_historical_payload_review")
    return counts


@router.post("/__governance/erase")
def erase(
    request: _FamilyErasure,
    db: Annotated[Session, Depends(get_db)],
    x_internal_key: Annotated[str, Header()] = "",
):
    key = os.environ.get("INTERNAL_SERVICE_KEY", "")
    if not key:
        raise HTTPException(503, "brain_governance_unconfigured")
    if not hmac.compare_digest(x_internal_key.encode(), key.encode()):
        raise HTTPException(401, "governance_auth_required")
    tenant, subject, dsar = (
        str(request.tenantId),
        str(request.subjectId),
        str(request.dsarId),
    )
    values = {
        "tenant": tenant,
        "subject": subject,
        "dsar": dsar,
        "kind": request.subjectType,
    }
    with db.begin():
        db.execute(text("SELECT set_config('app.tenant_id',:tenant,true)"), values)
        bound = (
            db.execute(
                text("""
            SELECT q.user_id,t.type AS tenant_type,s.district_id FROM family_erasure_owner_tasks w
            JOIN family_deletion_subjects s ON s.dsar_id=w.dsar_id
            JOIN account_deletion_requests q ON q.id=s.request_id
            JOIN dsar_requests d ON d.id=s.dsar_id JOIN tenants t ON t.id=q.tenant_id
            WHERE w.owner='brain-svc' AND w.tenant_id=q.tenant_id AND w.dsar_id=CAST(:dsar AS uuid)
              AND w.status='dispatching' AND w.next_attempt_at>now()
              AND q.tenant_id=CAST(:tenant AS uuid) AND q.status='processing' AND q.billing_receipt IS NOT NULL
              AND s.subject_id=CAST(:subject AS uuid) AND s.subject_type=:kind AND s.disposition='erase'
              AND d.status='fulfilling' AND d.identity_verified AND d.type='erasure' AND d.subject_id=s.subject_id
              AND d.tenant_id=q.tenant_id AND d.subject_type=s.subject_type FOR SHARE OF w,s,d
        """),
                values,
            )
            .mappings()
            .first()
        )
        if bound is None:
            _conflict("brain_erasure_dispatch_required")
        values["parent"] = str(bound["user_id"])
        values["district"] = bound["district_id"]
        held = db.execute(
            text("""SELECT 1 FROM legal_holds WHERE tenant_id=CAST(:tenant AS uuid)
          AND released_at IS NULL AND (expires_at IS NULL OR expires_at>now())
          AND ((scope_type='tenant' AND scope_id=:tenant) OR (scope_type='learner' AND scope_id=:subject)
             OR (scope_type='district' AND (scope_id=CAST(:district AS text) OR scope_id IN
               (SELECT district_id FROM learners WHERE tenant_id=CAST(:tenant AS uuid) AND id=CAST(:subject AS uuid))))) LIMIT 1"""),
            values,
        ).first()
        if held:
            _conflict("legal_hold")
        if request.subjectType == "learner":
            if bound["tenant_type"] != "B2C_FAMILY":
                _conflict("school_managed_learner")
            counts = _erase_child(db, values)
        else:
            if subject != values["parent"]:
                _conflict("brain_account_ownership_changed")
            # Governance verifies the independently signed historical footprint
            # before it issues this dispatch. A surviving author/approver field
            # still requires adjudication without disturbing other learners.
            proof = db.execute(
                text("""SELECT 1 FROM family_erasure_owner_proofs WHERE tenant_id=CAST(:tenant AS uuid)
                AND dsar_id=CAST(:dsar AS uuid) AND owner='brain-adult-footprint' AND proof->>'subjectId'=:subject"""),
                values,
            ).first()
            if not proof:
                _conflict("brain_adult_footprint_pending")
            for table, actor in _ADULT_REFS:
                if db.execute(
                    text(f"SELECT 1 FROM {table} WHERE {actor}::text=:subject LIMIT 1"),  # noqa: S608
                    values,
                ).first():
                    _conflict("brain_contributor_records_require_review")
            counts = {"adult_footprint_reviewed": 1}
    return {
        "ok": True,
        "receiptVersion": 1,
        "operation": "erase",
        "service": "brain-svc",
        "tenantId": tenant,
        "subjectId": subject,
        "subjectType": request.subjectType,
        "dsarId": dsar,
        "counts": counts,
    }
