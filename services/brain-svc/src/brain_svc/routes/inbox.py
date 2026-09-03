"""``POST /api/brain/inbox/commands`` — the brain-svc command inbox (CC-08).

The only sanctioned write path into ``brain_states`` for a non-owner.
Producers (learning-svc, recommendation-svc) deliver typed commands here
from their transactional outbox; brain-svc adjudicates and writes official
state (``brain_svc.services.inbox``). Service identity only — a learner,
parent or teacher JWT cannot reach this endpoint (``UNAUTHORIZED_SOURCE``),
which is what keeps "client cannot set mastery/scaffold/accommodations"
true even for a caller who knows the command shape.
"""

from __future__ import annotations

from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from brain_svc.auth import AuthClaims, require_auth
from brain_svc.error_envelopes import api_error
from brain_svc.models.database import get_db
from brain_svc.services.inbox import COMMAND_TYPES, adjudicate_command

router = APIRouter()


def _require_service(auth: AuthClaims) -> None:
    if getattr(auth, "role", None) != "service":
        raise HTTPException(
            status_code=403,
            detail=api_error(
                "forbidden",
                "brain inbox accepts owning-service commands only",
                details={"reasonCode": "UNAUTHORIZED_SOURCE"},
            ),
        )


@router.post("/commands")
async def submit_command(
    command: dict[str, Any],
    db: Annotated[Session, Depends(get_db)],
    auth: Annotated[AuthClaims, Depends(require_auth)],
) -> dict[str, Any]:
    """Adjudicate one command. 200 for applied/duplicate/superseded,
    422 for a rejected command (closed reasonCode in the envelope)."""
    _require_service(auth)
    verdict = adjudicate_command(db, command)
    if verdict.get("status") == "rejected":
        raise HTTPException(
            status_code=422,
            detail=api_error(
                "validation-failed",
                f"brain command rejected: {verdict.get('reasonCode')}",
                details={
                    "reasonCode": verdict.get("reasonCode"),
                    "detail": verdict.get("detail"),
                    "commandId": verdict.get("commandId"),
                    "acceptedCommandTypes": sorted(COMMAND_TYPES),
                },
            ),
        )
    return verdict


@router.get("/command-types")
async def command_types(auth: Annotated[AuthClaims, Depends(require_auth)]) -> dict[str, Any]:
    """The closed command vocabulary (for producers' contract tests)."""
    _require_service(auth)
    return {"commandTypes": sorted(COMMAND_TYPES)}
