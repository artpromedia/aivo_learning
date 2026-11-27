"""Operator surfaces for dual-model routing (ADR 0024).

  GET  /api/ai/routing/status                    flags, rollout stage, counters
  GET  /api/ai/routing/review-queue?tenant_id=…  a tenant's pending reviews
  POST /api/ai/routing/review-queue/{id}/resolve approve / reject one review

Internal auth (X-Internal-Auth), tenant-scoped by construction: a review
is listed or resolved only under the tenant that owns it. Nothing here
serves a learner; the queue is the fail-safe destination of high-impact
tasks the pools could not serve with a validated answer.
"""

from __future__ import annotations

import hmac
from typing import Any, Literal

from fastapi import APIRouter, Depends, Header, HTTPException, Query
from pydantic import BaseModel, Field

from ..internal_secret import internal_sender_secret
from ..routing import flags, review_queue
from ..services.anthropic_test_bridge import test_bridge_status_snapshot
from ..services.self_hosted_route import halt_status, routing_counters

# The public dev default in local development only; production and staging
# refuse to boot without INTERNAL_AI_TOKEN (X9).
_INTERNAL_TOKEN = internal_sender_secret("INTERNAL_AI_TOKEN") or None
if _INTERNAL_TOKEN is None:
    raise RuntimeError(
        "INTERNAL_AI_TOKEN must be set in production (shared with the calling services)."
    )


async def _require_internal(
    x_internal_auth: str | None = Header(default=None, alias="X-Internal-Auth"),
) -> None:
    if (
        x_internal_auth is None
        or _INTERNAL_TOKEN is None
        or not hmac.compare_digest(x_internal_auth.encode("utf-8"), _INTERNAL_TOKEN.encode("utf-8"))
    ):
        raise HTTPException(status_code=401, detail="Invalid internal auth token")


router = APIRouter(
    prefix="/api/ai/routing",
    tags=["dual-model-routing"],
    dependencies=[Depends(_require_internal)],
)


@router.get("/status")
async def routing_status() -> dict[str, Any]:
    return {
        "dualModelRouting": flags.snapshot(),
        "selfHostedRouting": {"counters": routing_counters(), "halted": halt_status()},
        "testBridge": test_bridge_status_snapshot(),
    }


@router.get("/review-queue")
async def list_review_queue(
    tenant_id: str = Query(min_length=1, max_length=255),
    status: str = Query(default="pending"),
    limit: int = Query(default=50, ge=1, le=200),
) -> dict[str, Any]:
    try:
        items = review_queue.list_reviews(tenant_id, status=status, limit=limit)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return {"tenantId": tenant_id, "status": status, "items": items}


class ResolveRequest(BaseModel):
    tenant_id: str = Field(min_length=1, max_length=255)
    decision: Literal["approved", "rejected"]
    resolved_by: str = Field(min_length=1, max_length=255)
    resolution: str | None = Field(default=None, max_length=2000)


@router.post("/review-queue/{review_id}/resolve")
async def resolve_review(review_id: str, body: ResolveRequest) -> dict[str, Any]:
    try:
        resolved = review_queue.resolve_review(
            tenant_id=body.tenant_id,
            review_id=review_id,
            decision=body.decision,
            resolved_by=body.resolved_by,
            resolution=body.resolution,
        )
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    if not resolved:
        raise HTTPException(
            status_code=404,
            detail={"code": "review-not-found", "message": "no pending review for this tenant"},
        )
    return {"reviewId": review_id, "status": body.decision}
