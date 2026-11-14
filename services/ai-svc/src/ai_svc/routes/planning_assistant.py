"""Planning Assistant — the bounded planning-turn endpoint.

POST /api/ai/planning-assistant/turn — one stateless planning step.
family-svc owns the session, the tools, and their execution; this route
owns the model turn: strict reply validation against the workflow's own
action union, tiering (model_tier=plan), per-session token envelopes, the
quality gate on adult-visible text, and the decision trace. Internal
service-to-service only (same X-Internal-Auth contract as the tutor
agent and curriculum parser routes).
"""

from __future__ import annotations

import hmac
import os

from fastapi import APIRouter, Header, HTTPException

from ai_svc.planning.contracts import PlanningTurnRequest, PlanningTurnResponse
from ai_svc.planning.loop import run_planning_turn

_INTERNAL_TOKEN = os.environ.get("INTERNAL_AI_TOKEN") or (
    "dev-tutor-svc-internal"
    if os.environ.get("NODE_ENV", "development") != "production"
    else None
)
if _INTERNAL_TOKEN is None:
    raise RuntimeError(
        "INTERNAL_AI_TOKEN must be set in production (shared with family-svc)."
    )

router = APIRouter(prefix="/api/ai/planning-assistant", tags=["Planning Assistant"])


def _require_internal(x_internal_auth: str | None) -> None:
    if (
        x_internal_auth is None
        or _INTERNAL_TOKEN is None
        or not hmac.compare_digest(x_internal_auth.encode(), _INTERNAL_TOKEN.encode())
    ):
        raise HTTPException(status_code=401, detail="Invalid internal auth token")


@router.post("/turn", response_model=PlanningTurnResponse)
async def planning_assistant_turn(
    request: PlanningTurnRequest,
    x_internal_auth: str | None = Header(default=None, alias="X-Internal-Auth"),
) -> PlanningTurnResponse:
    _require_internal(x_internal_auth)
    return await run_planning_turn(request)
