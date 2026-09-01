"""Operator AI playground — an access-controlled, budget-isolated call through
the governed plane (CC-07, P1-BRAIN-SVC-HOSTED-GATEWAY).

Before CC-07 this endpoint called the vendor SDK directly with a vendor model
chosen by the caller, no budget, no receipt. It now:

  * is admin-only (``PLATFORM_ADMIN`` / ``DISTRICT_ADMIN``) with a kill switch
    (``AIVO_BRAIN_PLAYGROUND_ENABLED=false`` → 403 ``playground_disabled``);
  * never lets the caller pick a vendor: ``model`` is ``governed-default`` or
    an AIVO family id (``aivo-…``); anything else is refused (400) — hosted
    fallback is a CENTRAL decision inside ai-svc;
  * charges an ISOLATED operator budget tenant (``AIVO_PLAYGROUND_BUDGET_TENANT``,
    default ``operator-playground``), never a learner tenant's daily cap, so an
    operator can neither drain a district's budget nor evade a cap;
  * carries no learner context (no ``learner_id``; the transcript is the
    operator's own text) and is audited per call with the actor id/role;
  * returns the central routing receipt with every answer, and the budget
    refusal / unavailability envelopes on failure. ``temperature`` is accepted
    for request compatibility and not forwarded (central sampling policy).
"""

import logging
import os
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from brain_svc.auth import AuthClaims, require_auth
from brain_svc.services.ai_svc_client import (
    MAX_TOKENS_CEILING,
    OPERATOR_ROLES,
    GenerationBudgetRefused,
    GenerationRefused,
    GenerationScope,
    GenerationUnavailable,
    OperatorGrant,
    generate,
    http_exception_for,
    is_aivo_family,
    playground_budget_tenant,
    record_refusal,
)

logger = logging.getLogger("brain-svc.playground")

router = APIRouter()

ADMIN_ROLES = OPERATOR_ROLES
GOVERNED_DEFAULT = "governed-default"
DEFAULT_SYSTEM_PROMPT = (
    "You are an AIVO tutor persona under evaluation by a platform operator. "
    "Answer the operator's test transcript."
)
MAX_TRANSCRIPT_MESSAGES = 40


def playground_enabled() -> bool:
    raw = os.environ.get("AIVO_BRAIN_PLAYGROUND_ENABLED", "true").strip().lower()
    return raw not in {"0", "false", "no", "off"}


class PlaygroundMessage(BaseModel):
    role: Literal["user", "assistant", "system"]
    content: str = Field(..., min_length=1, max_length=8000)


class PlaygroundRequest(BaseModel):
    # ``governed-default`` (central routing decides) or an AIVO family id.
    # Vendor ids are refused: hosted selection is never a caller decision.
    model: str = Field(GOVERNED_DEFAULT, max_length=128)
    tutorKey: str | None = Field(None, max_length=64)
    systemPrompt: str = Field("", max_length=12000)
    messages: list[PlaygroundMessage] = Field(..., max_length=MAX_TRANSCRIPT_MESSAGES)
    temperature: float = 0.7
    maxTokens: int = Field(500, ge=1, le=4000)


def resolve_model_family(requested: str | None) -> str | None:
    """``governed-default``/empty → None (central routing); ``aivo-…`` → that
    family; anything else (a vendor id) → 400."""
    value = (requested or "").strip()
    if not value or value == GOVERNED_DEFAULT:
        return None
    if is_aivo_family(value):
        return value
    raise HTTPException(
        status_code=400,
        detail={
            "code": "vendor-model-not-a-caller-decision",
            "message": (
                f"Unsupported model {value!r}: hosted provider selection is a central routing "
                f"decision. Use {GOVERNED_DEFAULT!r} or an AIVO family id (aivo-…)."
            ),
            "retryable": False,
        },
    )


def flatten_transcript(messages: list[PlaygroundMessage]) -> tuple[str | None, str]:
    """Fold a multi-turn transcript into the governed single-turn contract:
    in-transcript ``system`` lines join the system prompt; the rest becomes a
    labelled transcript whose last line is the operator's question."""
    system_lines = [m.content.strip() for m in messages if m.role == "system" and m.content.strip()]
    turns = [m for m in messages if m.role != "system"]
    if len(turns) == 1 and turns[0].role == "user":
        prompt = turns[0].content.strip()
    else:
        prompt = "\n".join(f"{m.role.upper()}: {m.content.strip()}" for m in turns)
    return ("\n".join(system_lines) or None), prompt


@router.post("")
async def playground_complete(
    body: PlaygroundRequest,
    auth: AuthClaims = Depends(require_auth),
):
    if auth.role not in ADMIN_ROLES:
        raise HTTPException(status_code=403, detail="Admin access required")
    if not playground_enabled():
        raise HTTPException(
            status_code=403,
            detail={
                "code": "playground_disabled",
                "message": "the operator playground is disabled (AIVO_BRAIN_PLAYGROUND_ENABLED)",
                "retryable": False,
            },
        )

    model_family = resolve_model_family(body.model)

    if not any(m.role == "user" for m in body.messages):
        raise HTTPException(status_code=400, detail="At least one user message is required")

    transcript_system, prompt = flatten_transcript(body.messages)
    system_parts = [p for p in (body.systemPrompt.strip(), transcript_system) if p]
    system_prompt = "\n\n".join(system_parts) or DEFAULT_SYSTEM_PROMPT

    scope = GenerationScope(
        purpose="operator_playground",
        operator=OperatorGrant(
            actor_sub=str(auth.sub),
            actor_role=str(auth.role),
            actor_tenant_id=getattr(auth, "tenant_id", None),
            budget_tenant_id=playground_budget_tenant(),
        ),
        model_family=model_family,
    )
    try:
        scope.validate()
    except GenerationRefused as exc:
        raise http_exception_for(record_refusal(exc, scope), request_id=scope.request_id) from exc

    logger.debug(
        "playground temperature=%s is not forwarded (central sampling policy)", body.temperature
    )
    try:
        result = await generate(
            scope=scope,
            system=system_prompt,
            prompt=prompt,
            max_tokens=min(body.maxTokens, MAX_TOKENS_CEILING),
        )
    except (GenerationRefused, GenerationBudgetRefused, GenerationUnavailable) as exc:
        raise http_exception_for(exc, request_id=scope.request_id) from exc

    return {
        "response": result.content,
        # The AIVO family or the opaque "hosted" label — never a vendor id.
        "model": result.model_family,
        "route": result.route,
        "requestedModel": body.model,
        "tutorKey": body.tutorKey,
        "requestId": result.request_id,
        "budgetTenant": scope.tenant_id,
        "receipt": result.receipt_reference(),
        "usage": {
            "promptTokens": result.prompt_tokens,
            "completionTokens": result.completion_tokens,
            "totalTokens": result.prompt_tokens + result.completion_tokens,
            "costCents": result.cost_cents,
        },
    }
