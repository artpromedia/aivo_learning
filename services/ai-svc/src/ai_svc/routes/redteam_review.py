"""WS9 reviewer-model transport (ADR 0028).

learning-svc's red-team review agent builds the isolated reviewer payload
(no generator prompts, learner names, raw IEP text or answer keys) and asks
this route for one stage's structured verdict. The call runs as a
``verification`` task with purpose ``redteam_review`` so the interim test
bridge serves it with its reviewer model. Any failure is an error the agent
treats as ``unavailable_refused`` — never a pass.
"""
from __future__ import annotations

import json
import logging
from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field

from ..routing.orchestrator import RoutingContext
from ..routing.taxonomy import RoutingSignals
from ..services.budget_caps import BudgetExceeded, TenantBudgetRequired, require_tenant_budget
from ..services.llm_gateway import generate_completion
from .generate import _require_internal

PROMPT_VERSION = "redteam-review/1.0.0"

logger = logging.getLogger("ai-svc.redteam_review")

router = APIRouter(prefix="/api/ai/redteam", tags=["redteam-review"], dependencies=[Depends(_require_internal)])


class _ReviewCallRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    tenantId: str = Field(min_length=1, max_length=180)
    # Consent-only transport reference for hosted test-bridge/fallback permission
    # checks (Prompt T0 item 5). Never interpolated into systemPrompt or
    # userPrompt (ADR 0028 reviewer isolation).
    learnerId: str | None = Field(default=None, min_length=1, max_length=180)
    stage: Literal["independent_solve", "rubric_judge", "adversarial_probes"]
    systemPrompt: str = Field(min_length=1, max_length=8000)
    userPrompt: str = Field(min_length=1, max_length=60000)
    responseSchema: dict[str, Any]


def _decode(content: Any) -> dict:
    if isinstance(content, dict):
        return content
    if not isinstance(content, str):
        raise ValueError("no_content")
    text = content.strip()
    if text.startswith("```"):
        text = text.strip("`")
        text = text[text.find("{"):]
    start, end = text.find("{"), text.rfind("}")
    if start < 0 or end < start:
        raise ValueError("no_json_object")
    parsed = json.loads(text[start : end + 1])
    if not isinstance(parsed, dict):
        raise ValueError("not_an_object")
    return parsed


@router.post("/review-call")
async def _review_call(req: _ReviewCallRequest) -> dict:
    try:
        tenant = require_tenant_budget(req.tenantId, purpose="redteam.review-call")
    except TenantBudgetRequired as exc:
        raise HTTPException(422, "invalid_review_context") from exc
    routing = RoutingContext(
        signals=RoutingSignals(task_type="verification", latency_sensitive=False, structured_output=True),
        learner_ref=req.learnerId,
    )
    try:
        result = await generate_completion(
            system_prompt=req.systemPrompt,
            user_prompt=req.userPrompt,
            temperature=0.0,
            max_tokens=4096,
            tenant_id=tenant,
            response_format=req.responseSchema,
            prompt_version=PROMPT_VERSION,
            routing=routing,
            purpose=f"redteam_review.{req.stage}",
        )
    except BudgetExceeded as exc:
        logger.warning(
            json.dumps(
                {
                    "event": "redteam_review_budget_exhausted",
                    "stage": req.stage,
                    "tenant_id": tenant,
                }
            )
        )
        raise HTTPException(429, "budget_exhausted") from exc
    except Exception as exc:
        logger.warning(
            json.dumps(
                {
                    "event": "redteam_review_call_failed",
                    "stage": req.stage,
                    "tenant_id": tenant,
                    "error_type": type(exc).__name__,
                    "finish_reason": getattr(exc, "finish_reason", None),
                    "failed_stages": list(getattr(exc, "failed_stages", []) or []),
                    "attempted": getattr(exc, "attempted", None),
                },
                default=str,
            )
        )
        raise HTTPException(503, "reviewer_unavailable") from exc
    if result.get("finish_reason") in ("length", "max_tokens") or result.get("terminal_refusal"):
        logger.warning(
            json.dumps(
                {
                    "event": "redteam_review_call_truncated_or_refused",
                    "stage": req.stage,
                    "tenant_id": tenant,
                    "finish_reason": result.get("finish_reason"),
                    "terminal_refusal": bool(result.get("terminal_refusal")),
                }
            )
        )
        raise HTTPException(503, "reviewer_unavailable")
    try:
        output = _decode(result.get("content"))
    except (ValueError, json.JSONDecodeError) as exc:
        logger.warning(
            json.dumps(
                {
                    "event": "redteam_review_call_malformed",
                    "stage": req.stage,
                    "tenant_id": tenant,
                    "error_type": type(exc).__name__,
                }
            )
        )
        raise HTTPException(502, "malformed_verdict") from exc
    return {
        "stage": req.stage,
        "output": output,
        "model": result.get("model"),
        "provider": result.get("provider"),
        "servedBy": result.get("served_by"),
        "receiptId": result.get("receipt_id"),
        "promptVersion": PROMPT_VERSION,
    }
