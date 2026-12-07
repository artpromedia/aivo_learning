"""``POST /api/mastery/observations/intake`` — versioned observation-batch
intake (CC-08). The owner-side twin of learning-svc's completion
validation: a batch is accepted, refused with a closed reason code, or
acknowledged as a duplicate. Service identity only — learners and adults
never post evidence here directly (``UNAUTHORIZED_SOURCE``); their surfaces
go through learning-svc, which validates against the session it served.
"""

from __future__ import annotations

from typing import Annotated, Any
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import text
from sqlalchemy.orm import Session

from mastery_svc.auth import AuthClaims, require_auth
from mastery_svc.error_envelopes import api_error
from mastery_svc.models.database import get_db
from mastery_svc.services.observation_intake import (
    CONTRACT_VERSION,
    REJECTION_CODES,
    adjudicate_batch,
    catalogue_version,
)
from mastery_svc.services.recompute import apply_adjudications

router = APIRouter()


def _require_service(auth: AuthClaims) -> None:
    if getattr(auth, "role", None) != "service":
        raise HTTPException(
            status_code=403,
            detail=api_error(
                "forbidden",
                "observation intake accepts owning-service batches only",
                details={"reasonCode": "UNAUTHORIZED_SOURCE"},
            ),
        )


@router.get("/trial-evidence")
def trial_evidence(
    learner_id: UUID,
    tenant_id: UUID,
    skill_id: Annotated[str, Query(min_length=1, max_length=160)],
    db: Annotated[Session, Depends(get_db)],
    auth: Annotated[AuthClaims, Depends(require_auth)],
) -> dict[str, Any]:
    """Report prompted and observed evidence from the canonical trial ledger.

    The ledger adjudicates kind and corrections at write time. This read
    projects the current evidence without passing it to a mastery model.
    """
    _require_service(auth)
    if auth.tenant_id and str(tenant_id) != auth.tenant_id:
        raise HTTPException(403, detail=api_error("tenant-scope-violation", "tenant scope mismatch"))
    scope = {"tenant": str(tenant_id), "learner": str(learner_id), "skill": skill_id}
    db.execute(text("SELECT set_config('app.tenant_id', :tenant, true)"), scope)
    rows = db.execute(text("""
        SELECT t.evidence_kind, t.prompt_level, t.response, count(*) AS trials
        FROM learner_trial_records t
        WHERE t.tenant_id = :tenant AND t.learner_id = :learner AND t.skill_id = :skill
          AND t.evidence_kind IN ('observational', 'prompt_level')
          AND NOT EXISTS (
              SELECT 1 FROM learner_trial_records correction
              WHERE correction.corrects_id = t.id
                AND correction.tenant_id = t.tenant_id AND correction.learner_id = t.learner_id
          )
        GROUP BY t.evidence_kind, t.prompt_level, t.response
        ORDER BY t.evidence_kind, t.prompt_level, t.response
    """), scope).mappings()
    return {
        "learnerId": str(learner_id),
        "tenantId": str(tenant_id),
        "skillId": skill_id,
        "evidence": [
            {
                "kind": row["evidence_kind"],
                "promptLevel": row["prompt_level"],
                "response": row["response"],
                "trials": row["trials"],
            }
            for row in rows
        ],
    }


@router.post("/intake")
def intake(
    body: dict[str, Any],
    db: Annotated[Session, Depends(get_db)],
    auth: Annotated[AuthClaims, Depends(require_auth)],
) -> dict[str, Any]:
    _require_service(auth)
    verdict = adjudicate_batch(db, body)
    if verdict.get("status") == "rejected":
        raise HTTPException(
            status_code=422,
            detail=api_error(
                "validation-failed",
                f"observation batch rejected: {verdict.get('reasonCode')}",
                details={
                    "reasonCode": verdict.get("reasonCode"),
                    "detail": verdict.get("detail"),
                    "intakeId": verdict.get("intakeId"),
                    "contractVersion": CONTRACT_VERSION,
                },
            ),
        )
    return verdict


@router.post("/adjudicate")
def adjudicate(
    body: dict[str, Any],
    db: Annotated[Session, Depends(get_db)],
    auth: Annotated[AuthClaims, Depends(require_auth)],
) -> dict[str, Any]:
    """F1 — record retraction/correction adjudications for one learner and
    deterministically recompute every affected (learner, skill) from the
    observation log (docs/product-success/feature-contracts.md#f1). Service
    identity only: the incident owner (learning-svc) calls this through its
    correction job; adults and learners never adjudicate evidence directly."""
    _require_service(auth)
    verdict = apply_adjudications(db, body)
    if verdict.get("status") == "rejected":
        raise HTTPException(
            status_code=422,
            detail=api_error(
                "validation-failed",
                f"adjudication rejected: {verdict.get('reasonCode')}",
                details={"reasonCode": verdict.get("reasonCode"), "detail": verdict.get("detail")},
            ),
        )
    return verdict


@router.get("/contract")
def contract(auth: Annotated[AuthClaims, Depends(require_auth)]) -> dict[str, Any]:
    """Contract pins producers verify at boot: version, rejection vocabulary,
    and the skill-graph catalogue digest observations are validated against."""
    _require_service(auth)
    return {
        "contractVersion": CONTRACT_VERSION,
        "rejectionCodes": sorted(REJECTION_CODES),
        "skillGraphVersion": catalogue_version(),
    }
