"""Wave E (S7) — the tutor-agent turn endpoint.

POST /api/ai/tutor-agent/turn — one stateless agent step. tutor-svc owns
the session, the tools, and their execution; this route owns the model
turn: strict reply validation, tiering, per-session token envelopes, the
quality gate on learner-visible text, and the decision trace. Internal
service-to-service only (same X-Internal-Auth contract as the curriculum
parser routes — shared with tutor-svc).
"""
from __future__ import annotations

import os

from fastapi import APIRouter, Header, HTTPException

from ai_svc.agent.loop import AgentTurnRequest, TurnResult, run_turn
from ai_svc.agent.parent_summary import (
    ParentSummaryRequest,
    ParentSummaryResult,
    compose_parent_summary,
)
from ai_svc.routing.taxonomy import TUTOR_SUBJECT
from ai_svc.services.consent_client import LEARNER_HEADER, require_learner_ai_consent

_INTERNAL_TOKEN = os.environ.get("INTERNAL_AI_TOKEN") or (
    "dev-tutor-svc-internal"
    if os.environ.get("NODE_ENV", "development") != "production"
    else None
)
if _INTERNAL_TOKEN is None:
    raise RuntimeError(
        "INTERNAL_AI_TOKEN must be set in production (shared with tutor-svc)."
    )

router = APIRouter(prefix="/api/ai/tutor-agent", tags=["Tutor Agent"])


def _require_internal(x_internal_auth: str | None) -> None:
    if x_internal_auth != _INTERNAL_TOKEN:
        raise HTTPException(status_code=401, detail="Invalid internal auth token")


@router.post("/turn", response_model=TurnResult)
async def tutor_agent_turn(
    request: AgentTurnRequest,
    x_internal_auth: str | None = Header(default=None, alias="X-Internal-Auth"),
    x_aivo_learner_id: str | None = Header(default=None, alias=LEARNER_HEADER),
) -> TurnResult:
    _require_internal(x_internal_auth)
    # B08: consent before the turn; the loop's deterministic fallback still
    # answers every gateway outcome (unavailable, refused, unsupported, kill).
    await require_learner_ai_consent(
        x_aivo_learner_id,
        request.learner_id,
        subject=TUTOR_SUBJECT.get(request.tutor_key),
        grade=request.delivery_level,
        locale=request.locale,
    )
    return await run_turn(request)


@router.post("/parent-summary", response_model=ParentSummaryResult)
async def tutor_agent_parent_summary(
    request: ParentSummaryRequest,
    x_internal_auth: str | None = Header(default=None, alias="X-Internal-Auth"),
    x_aivo_learner_id: str | None = Header(default=None, alias=LEARNER_HEADER),
) -> ParentSummaryResult:
    """Wave E (S11) — compose a quality-gated parent note from a session
    digest. Returns summary=None with a fallback_reason when composition
    fails; the caller then keeps its deterministic summary."""
    _require_internal(x_internal_auth)
    # The note is FOR the parent and names the learner, so the first name is
    # not a forbidden identifier here; only the learner id is.
    await require_learner_ai_consent(x_aivo_learner_id, request.learner_id)
    return await compose_parent_summary(request)
