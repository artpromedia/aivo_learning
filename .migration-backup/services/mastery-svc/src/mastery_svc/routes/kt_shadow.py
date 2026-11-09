"""``/api/mastery/shadow/kt/*`` — the ``aivo-kt`` shadow-estimate seam
(CC-32). Service identity only: the shadow runner submits versioned
estimate / provenance records; the deterministic owner adjudicates and
records them (``kt_shadow.py``) and never lets one become mastery.

    GET    /api/mastery/shadow/kt/status                    kill switch + contract pins + ledger
    GET    /api/mastery/shadow/kt/window/{learner}/{skill}  owner-built canonical window
    POST   /api/mastery/shadow/kt/estimates                 submit one estimate record
    GET    /api/mastery/shadow/kt/estimates/{learner_id}?tenantId=  provenance rows (no windows)
    POST   /api/mastery/shadow/kt/withdraw                  rollback: withdraw an artifact's rows
    DELETE /api/mastery/shadow/kt/estimates/{learner_id}?tenantId=  deletion lineage: erase a learner

The per-learner routes are tenant-scoped like the intake: ``tenantId`` is
required and a learner the owner places in another tenant is refused
(``CROSS_TENANT_ID``) — no service identity can enumerate or erase
another tenant's rows by learner id.

Every route is closed (503 ``LEDGER_UNAVAILABLE``) until the startup
probe (``services/kt_shadow_ledger.py``) has proven that migration 0257
created the ``shadow_model_estimates`` ledger with its CHECKs and guard
triggers — the service never creates the ledger itself. ``/status``
stays answerable so an operator can see WHY the seam is closed.
"""

from __future__ import annotations

from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from mastery_svc.auth import AuthClaims, require_auth
from mastery_svc.error_envelopes import api_error
from mastery_svc.models.database import get_db
from mastery_svc.services import kt_shadow_ledger
from mastery_svc.services.kt_shadow import (
    ShadowEstimateRejected,
    adjudicate_estimate,
    contract_pins,
    erase_learner_estimates,
    list_estimates,
    owner_window_for_runner,
    withdraw_estimates,
)

router = APIRouter()


def _require_ledger() -> None:
    status = kt_shadow_ledger.current()
    if not status.available:
        raise HTTPException(
            status_code=503,
            detail=api_error(
                "dependency-unavailable",
                "the kt shadow ledger is not available: migration 0257 must be applied "
                "before the seam opens",
                retryable=False,
                details={
                    "reasonCode": "LEDGER_UNAVAILABLE",
                    "ledger": status.to_dict(),
                },
            ),
        )


def _require_service(auth: AuthClaims) -> None:
    if getattr(auth, "role", None) != "service":
        raise HTTPException(
            status_code=403,
            detail=api_error(
                "forbidden",
                "the kt shadow seam accepts service identities only",
                details={"reasonCode": "UNAUTHORIZED_SOURCE"},
            ),
        )


def _rejected(exc: ShadowEstimateRejected) -> HTTPException:
    return HTTPException(
        status_code=422,
        detail=api_error(
            "validation-failed",
            f"shadow estimate rejected: {exc.code}",
            details={"reasonCode": exc.code, "detail": exc.detail},
        ),
    )


@router.get("/status")
def status(auth: Annotated[AuthClaims, Depends(require_auth)]) -> dict[str, Any]:
    _require_service(auth)
    return contract_pins()


@router.get("/window/{learner_id}/{skill_id}")
def owner_window(
    learner_id: str,
    skill_id: str,
    db: Annotated[Session, Depends(get_db)],
    auth: Annotated[AuthClaims, Depends(require_auth)],
    until: str | None = None,
    tenantId: str | None = None,
    subject: str | None = None,
) -> dict[str, Any]:
    """The owner-built canonical window for the runner (read only; the
    same kill switch / tenant / learner refusals as the intake)."""
    _require_service(auth)
    _require_ledger()
    try:
        return owner_window_for_runner(
            db,
            learner_id=learner_id,
            tenant_id=tenantId,
            skill_id=skill_id,
            subject=subject,
            until_raw=until,
        )
    except ShadowEstimateRejected as exc:
        raise _rejected(exc) from exc


@router.post("/estimates")
def submit_estimate(
    body: dict[str, Any],
    db: Annotated[Session, Depends(get_db)],
    auth: Annotated[AuthClaims, Depends(require_auth)],
) -> dict[str, Any]:
    _require_service(auth)
    _require_ledger()
    try:
        return adjudicate_estimate(db, body)
    except ShadowEstimateRejected as exc:
        raise _rejected(exc) from exc


@router.get("/estimates/{learner_id}")
def get_estimates(
    learner_id: str,
    db: Annotated[Session, Depends(get_db)],
    auth: Annotated[AuthClaims, Depends(require_auth)],
    tenantId: str | None = None,
) -> dict[str, Any]:
    _require_service(auth)
    _require_ledger()
    try:
        rows = list_estimates(db, learner_id=learner_id, tenant_id=tenantId)
    except ShadowEstimateRejected as exc:
        raise _rejected(exc) from exc
    return {"estimates": rows, "count": len(rows), "servedBy": "deterministic"}


@router.post("/withdraw")
def withdraw(
    body: dict[str, Any],
    db: Annotated[Session, Depends(get_db)],
    auth: Annotated[AuthClaims, Depends(require_auth)],
) -> dict[str, Any]:
    _require_service(auth)
    _require_ledger()
    try:
        count = withdraw_estimates(
            db,
            artifact_digest=str(body.get("artifactDigest") or ""),
            reason=str(body.get("reason") or ""),
        )
    except ShadowEstimateRejected as exc:
        raise _rejected(exc) from exc
    return {"withdrawn": count, "artifactDigest": body.get("artifactDigest")}


@router.delete("/estimates/{learner_id}")
def erase(
    learner_id: str,
    db: Annotated[Session, Depends(get_db)],
    auth: Annotated[AuthClaims, Depends(require_auth)],
    tenantId: str | None = None,
) -> dict[str, Any]:
    _require_service(auth)
    _require_ledger()
    try:
        count = erase_learner_estimates(db, learner_id=learner_id, tenant_id=tenantId)
    except ShadowEstimateRejected as exc:
        raise _rejected(exc) from exc
    return {"erased": count}
