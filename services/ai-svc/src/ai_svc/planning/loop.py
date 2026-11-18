"""Planning Assistant — the stateless bounded planning turn.

One call = one model turn. The caller (family-svc orchestrator) owns
session state and tool execution; this loop owns validation, retry,
tiering (model_tier=plan), token budget, and the quality/safety gate on
adult-visible copy. Guarantees (same discipline as the tutor agent):

  - Unvalidated model output NEVER escapes: one retry with the
    validation error fed back, then a typed fallback.
  - Every adult-visible text field passes the quality gate (safety, PII);
    a gated action is retried once and then falls back — safety never
    degrades to "ship it anyway".
  - A session past its token envelope (or the tool-roundtrip cap) gets a
    fallback WITHOUT an LLM call.
  - Every turn emits a decision-trace log record; the serving receipt is
    honest (self-hosted only on gateway attribution).
  - BX08 item 7: the plan tier runs ONLY on AIVO's own reasoning model
    (``aivo-reasoner`` via model-serving-svc). The turn calls the AIVO-only
    gateway path ``generate_completion_self_hosted`` — there is no hosted
    cascade behind it — and when no self-hosted deployment serves, the
    typed ``SelfHostedUnavailable`` becomes the fallback reason
    ``self_hosted_unavailable`` (family-svc maps fallbacks to
    MODEL_UNAVAILABLE). A served receipt is therefore never
    ``hosted_fallback``. Both workflows (``teacher_syllabus`` and
    ``parent_holiday_learning``) go through this one function; their
    feature flags (planningAssistant / holidayLearningAssistant) stay off
    until the reasoner's serving evidence lands.
  - No database access, no network tool execution, no provider
    credentials, no raw learner PII in logs.
"""

from __future__ import annotations

import hashlib
import json
import logging
import time

from ai_svc.agent.tiering import (
    ENVELOPE_FLOOR_TOKENS,
    call_max_tokens,
    envelope_remaining,
    tier_chain,
)
from ai_svc.planning.actions import (
    PlanningReplyValidationError,
    adult_visible_text,
    parse_planning_reply,
)
from ai_svc.planning.contracts import (
    PlanningServingReceipt,
    PlanningToolCall,
    PlanningTurnRequest,
    PlanningTurnResponse,
    PlanningTurnUsage,
)
from ai_svc.planning.prompts import build_planning_prompts
from ai_svc.prompts.versions import prompt_version
from ai_svc.routing.errors import SelfHostedUnavailable
from ai_svc.services.gateway_error import gateway_error_reason

logger = logging.getLogger("ai-svc.planning-assistant")

#: The typed fallback reason when no AIVO deployment could serve the turn.
SELF_HOSTED_UNAVAILABLE_REASON = "self_hosted_unavailable"

#: A turn may bounce tool results back at most this many times.
MAX_TOOL_ROUNDTRIPS = 3

#: Adult copy runs the gate at the standard level — the gate's safety and
#: PII checks apply; the child readability ceiling does not bind adults.
_ADULT_DELIVERY_LEVEL = "5"
_ADULT_FUNCTIONING_LEVEL = "STANDARD"


def _is_aivo_model(model_id: str) -> bool:
    return model_id.startswith("aivo-")


def _context_digest(req: PlanningTurnRequest) -> str:
    return hashlib.sha256(
        f"{req.workflow}|{req.current_state}|{req.context_summary}".encode()
    ).hexdigest()[:16]


def _gate_action_text(action, req: PlanningTurnRequest) -> str | None:
    """Quality-gate every adult-visible field; returns retry feedback or
    None when clean."""
    texts = adult_visible_text(action)
    if not texts:
        return None
    # Lazy import — tests inject a stand-in module (tutor-agent pattern).
    from ai_svc.services.quality_gate import run_quality_gate

    for text in texts:
        verdict = run_quality_gate(
            text,
            delivery_level=_ADULT_DELIVERY_LEVEL,
            functioning_level=_ADULT_FUNCTIONING_LEVEL,
            tenant_id=req.tenant_id,
            session_id=req.session_id,
            content_type="planning_assistant_action",
        )
        if not verdict.get("passed", False):
            failing = [g for g in verdict.get("gates", []) if not g.get("passed", True)]
            names = [g.get("gate", "unknown") for g in failing]
            return (
                f"user-facing text failed the quality gate ({', '.join(names) or 'gate'}); "
                "rewrite it to be safe, professional, and free of personal data"
            )
    return None


def _fallback(
    req: PlanningTurnRequest, reason: str, usage: PlanningTurnUsage
) -> PlanningTurnResponse:
    logger.warning(
        "planning-assistant fallback workflow=%s session=%s reason=%s ctx=%s",
        req.workflow,
        req.session_id,
        reason,
        _context_digest(req),
    )
    return PlanningTurnResponse(
        kind="fallback",
        fallback_reason=reason,
        usage=usage,
        serving=PlanningServingReceipt(prompt_version=prompt_version("planning_turn")),
    )


async def run_planning_turn(req: PlanningTurnRequest) -> PlanningTurnResponse:
    started = time.perf_counter()
    usage = PlanningTurnUsage()

    if req.roundtrip > MAX_TOOL_ROUNDTRIPS:
        return _fallback(req, "tool_roundtrip_cap", usage)
    if envelope_remaining(req.token_envelope) < ENVELOPE_FLOOR_TOKENS:
        return _fallback(req, "token_envelope_exhausted", usage)

    allowed_tool_names = [t.name for t in req.allowed_tools]
    try:
        # AIVO-only by construction; a hosted env override in a
        # production-like pod is refused here with SelfHostedUnavailable.
        chain = tier_chain(req.model_tier)
    except SelfHostedUnavailable:
        return _fallback(req, SELF_HOSTED_UNAVAILABLE_REASON, usage)
    max_tokens = call_max_tokens(req.model_tier, req.token_envelope)

    # Lazy import so tests can inject a stand-in gateway module.
    from ai_svc.services.llm_gateway import generate_completion_self_hosted

    validation_feedback: str | None = None
    for attempt in (1, 2):
        system, user = build_planning_prompts(
            workflow=req.workflow,
            context_summary=req.context_summary,
            user_message=req.user_message,
            allowed_actions=list(req.allowed_actions),
            allowed_tools=[t.model_dump() for t in req.allowed_tools],
            visible_history_digest=req.visible_history_digest,
            tool_results=[r.model_dump() for r in req.tool_results],
            validation_feedback=validation_feedback,
            locale=req.locale,
        )
        try:
            completion = await generate_completion_self_hosted(
                system_prompt=system,
                user_prompt=user,
                temperature=0.2,
                max_tokens=max_tokens,
                model_chain=chain,
                tenant_id=req.tenant_id,
                response_format={"type": "json_object"},
                prompt_version=prompt_version("planning_turn"),
            )
        except SelfHostedUnavailable:
            # No AIVO deployment served and nothing was sent to a vendor.
            logger.warning(
                "planning_generation_self_hosted_unavailable workflow=%s session=%s",
                req.workflow,
                req.session_id,
            )
            return _fallback(req, SELF_HOSTED_UNAVAILABLE_REASON, usage)
        except Exception as exc:  # budget cap, plane error, …
            logger.warning(
                "planning_generation_failed workflow=%s session=%s reason=%s",
                req.workflow,
                req.session_id,
                type(exc).__name__,
            )
            return _fallback(req, gateway_error_reason(exc), usage)

        usage = PlanningTurnUsage(
            prompt_tokens=usage.prompt_tokens + int(completion.get("prompt_tokens") or 0),
            completion_tokens=usage.completion_tokens
            + int(completion.get("completion_tokens") or 0),
            model=str(completion.get("model") or ""),
        )
        if not completion.get("self_hosted") or not _is_aivo_model(
            str(completion.get("model") or "")
        ):
            # Defense in depth: the self-hosted path only returns AIVO
            # attribution; anything else is not a result this turn may use.
            logger.warning(
                "planning_generation_unattributed workflow=%s session=%s",
                req.workflow,
                req.session_id,
            )
            return _fallback(req, SELF_HOSTED_UNAVAILABLE_REASON, usage)
        if completion.get("refused"):
            # C11 terminal plane refusal: never retried elsewhere, never shown
            # as a planning action.
            return _fallback(req, "self_hosted_refused", usage)
        serving = PlanningServingReceipt(
            mode="aivo_self_hosted",
            model=str(completion.get("model") or ""),
            deployment_id=(
                str(completion["deployment_id"]) if completion.get("deployment_id") else None
            ),
            artifact_digest=(
                str(completion["artifact_digest"]) if completion.get("artifact_digest") else None
            ),
            serving_stage=(
                str(completion["serving_stage"]) if completion.get("serving_stage") else None
            ),
            prompt_version=prompt_version("planning_turn"),
            receipt_id=(
                str(completion["receipt_id"]) if completion.get("receipt_id") else None
            ),
        )

        try:
            parsed = parse_planning_reply(
                str(completion.get("content") or ""),
                workflow=req.workflow,
                allowed_actions=list(req.allowed_actions),
                allowed_tools=allowed_tool_names,
            )
        except PlanningReplyValidationError as exc:
            validation_feedback = exc.detail
            logger.info(
                "planning_schema_invalid workflow=%s attempt=%s detail=%s",
                req.workflow,
                attempt,
                exc.detail[:300],
            )
            continue

        if parsed.tool_calls is not None:
            if req.roundtrip >= MAX_TOOL_ROUNDTRIPS:
                return _fallback(req, "tool_roundtrip_cap", usage)
            _trace(req, "tool_request", parsed.rationale, usage, started)
            return PlanningTurnResponse(
                kind="tool_request",
                tool_calls=[
                    PlanningToolCall(name=c.name, arguments=c.arguments)
                    for c in parsed.tool_calls
                ],
                usage=usage,
                serving=serving,
            )

        assert parsed.action is not None
        gate_failure = _gate_action_text(parsed.action, req)
        if gate_failure:
            validation_feedback = gate_failure
            logger.info(
                "planning_gated_reply workflow=%s attempt=%s detail=%s",
                req.workflow,
                attempt,
                gate_failure[:300],
            )
            continue

        visible = adult_visible_text(parsed.action)
        _trace(req, f"action:{parsed.action.kind}", parsed.rationale, usage, started)
        return PlanningTurnResponse(
            kind="action",
            display_message=visible[0] if visible else None,
            action=parsed.action.model_dump(),
            usage=usage,
            serving=serving,
        )

    return _fallback(req, "validation_retries_exhausted", usage)


def _trace(
    req: PlanningTurnRequest,
    decision: str,
    rationale: str,
    usage: PlanningTurnUsage,
    started: float,
) -> None:
    """Decision-trace record — family-svc persists its own audit rows;
    this is the ai-svc-side structured log of the same turn. No learner
    PII: the context reaches the log only as a digest."""
    logger.info(
        json.dumps(
            {
                "event": "planning_assistant.turn",
                "workflow": req.workflow,
                "tenant": req.tenant_id,
                "session": req.session_id,
                "state": req.current_state,
                "decision": decision,
                "rationale": rationale[:500],
                "context_digest": _context_digest(req),
                "roundtrip": req.roundtrip,
                "model": usage.model,
                "prompt_version": prompt_version("planning_turn"),
                "prompt_tokens": usage.prompt_tokens,
                "completion_tokens": usage.completion_tokens,
                "latency_ms": round((time.perf_counter() - started) * 1000, 1),
            },
            ensure_ascii=False,
        )
    )
