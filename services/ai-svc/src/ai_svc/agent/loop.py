"""Wave E (S7) — the stateless agent-turn loop.

One call = one model turn. The caller (tutor-svc) owns session state and
tool execution; this loop owns validation, retry, tiering, budget, and
the safety gate. Guarantees:

  - Unvalidated model output NEVER escapes: one retry with the
    validation error fed back, then a typed fallback.
  - Learner-visible text passes the existing quality gate (safety, PII,
    readability for the delivery level) — a gated action is retried once
    and then falls back; safety never degrades to "ship it anyway".
  - A session past its token envelope (or past the tool-roundtrip cap)
    gets a fallback WITHOUT an LLM call.
  - Every turn emits a decision-trace log record for the audit trail.
"""

from __future__ import annotations

import hashlib
import json
import logging
import time

from pydantic import BaseModel, Field, model_validator

from ai_svc.agent.actions import (
    ACTION_KINDS,
    AgentAction,
    ReplyValidationError,
    ToolCall,
    learner_visible_text,
    parse_agent_reply,
)
from ai_svc.agent.prompts import NO_FREE_TEXT_LEVELS, build_turn_prompts
from ai_svc.agent.tiering import (
    ENVELOPE_FLOOR_TOKENS,
    TokenEnvelope,
    call_max_tokens,
    envelope_remaining,
    tier_chain,
)
from ai_svc.prompts.versions import prompt_version
from ai_svc.routing.errors import AnthropicOutputRejected, SelfHostedUnavailable
from ai_svc.services.gateway_error import gateway_error_reason
from ai_svc.services.prompt_builder import explicit_response_locale

logger = logging.getLogger("ai-svc.tutor-agent")

#: A turn may bounce tool results back at most this many times.
MAX_TOOL_ROUNDTRIPS = 3


class ToolSchema(BaseModel):
    name: str = Field(min_length=1, max_length=64)
    description: str = ""
    parameters: dict = Field(default_factory=dict)


class ToolResult(BaseModel):
    name: str
    result: dict = Field(default_factory=dict)


class AgentTurnRequest(BaseModel):
    tutor_key: str = Field(min_length=1, max_length=32)
    tenant_id: str | None = None
    learner_id: str | None = None
    session_id: str | None = None
    persona_context: str = Field(min_length=1, max_length=20_000)
    observation: dict
    history_digest: str = Field(default="", max_length=4_000)
    allowed_actions: list[str] = Field(default_factory=lambda: list(ACTION_KINDS))
    allowed_tools: list[ToolSchema] = Field(default_factory=list)
    tool_results: list[ToolResult] = Field(default_factory=list)
    roundtrip: int = Field(default=0, ge=0)
    model_tier: str = Field(default="decision", pattern="^(decision|teach|plan)$")
    token_envelope: TokenEnvelope = Field(default_factory=lambda: TokenEnvelope(limit=8000))
    delivery_level: str = "3"
    functioning_level: str = "STANDARD"
    locale: str | None = None
    # K-T3: the lesson's response language; when it resolves it becomes the
    # explicit `locale` for the turn. Absent: unchanged.
    response_language: str | None = None
    # F01: only a program-authored evaluation lane (the agent-quality
    # certification runner, lesson:eval) may declare "synthetic"; anything
    # else stays real_learner, the restrictive class. The serving plane's
    # signed ceiling is the authority — this can only narrow what serves.
    traffic_data_class: str | None = None

    @model_validator(mode="after")
    def _response_language_is_the_explicit_locale(self) -> "AgentTurnRequest":
        self.locale = explicit_response_locale(self.response_language, self.locale)
        return self


class TurnUsage(BaseModel):
    prompt_tokens: int = 0
    completion_tokens: int = 0
    model: str = ""


class TurnServing(BaseModel):
    """Honest serving receipt for the model call behind a turn.

    ``mode`` follows the frozen contract vocabulary
    (@aivo/aivo-intelligence-contracts TUTOR_AGENT_SERVING_MODES):
    ``aivo_self_hosted`` requires the artifact identity the gateway
    attributed; a hosted-cascade answer is ``hosted_fallback``; a turn that
    never reached a model is ``deterministic_fallback``. This service never
    claims self-hosted without the gateway's own attribution.
    """

    mode: str = "deterministic_fallback"
    model: str = ""
    deployment_id: str | None = None
    artifact_digest: str | None = None
    serving_stage: str | None = None
    prompt_version: str = ""


class TurnResult(BaseModel):
    kind: str  # "action" | "tool_request" | "fallback"
    action: AgentAction | None = None
    tool_calls: list[ToolCall] | None = None
    rationale: str = ""
    fallback_reason: str | None = None
    usage: TurnUsage = Field(default_factory=TurnUsage)
    serving: TurnServing = Field(default_factory=TurnServing)


def _observation_digest(observation: dict) -> str:
    return hashlib.sha256(
        json.dumps(observation, sort_keys=True, ensure_ascii=False).encode()
    ).hexdigest()[:16]


def _gate_action_text(action: AgentAction, req: AgentTurnRequest) -> str | None:
    """Run the quality gate on learner-visible fields; returns the failure
    detail (for retry feedback) or None when clean."""
    texts = learner_visible_text(action)
    if not texts:
        return None
    # Lazy import — tests inject a stand-in module (speech_buddy pattern).
    from ai_svc.services.quality_gate import run_quality_gate

    for text in texts:
        verdict = run_quality_gate(
            text,
            delivery_level=req.delivery_level,
            functioning_level=req.functioning_level,
            tenant_id=req.tenant_id,
            learner_id=req.learner_id,
            session_id=req.session_id,
            content_type="tutor_agent_action",
        )
        if not verdict.get("passed", False):
            failing = [g for g in verdict.get("gates", []) if not g.get("passed", True)]
            names = [g.get("gate", "unknown") for g in failing]
            detail = (
                f"learner-visible text failed the quality gate ({', '.join(names) or 'gate'}); "
                "rewrite it to be safe, calm, and level-appropriate"
            )
            # Concrete, actionable feedback per gate — a vague "rewrite it"
            # burns the single retry; the numbers tell the model exactly
            # what to change.
            for g in failing:
                gate = g.get("gate")
                details = g.get("details") or {}
                if gate == "readability" and "flesch_kincaid_grade" in details:
                    detail += (
                        f". Your text scored Flesch-Kincaid grade "
                        f"{details['flesch_kincaid_grade']} but the ceiling for this "
                        f"learner is {details['max_allowed_grade']}: use sentences of "
                        "8 words or fewer and simple one- or two-syllable words"
                    )
                elif gate == "safety":
                    detail += (
                        ". Remove every word about weapons, violence, harm, or other "
                        "unsafe topics — talk only about the next safe step in the lesson"
                    )
            return detail
    return None


def _fallback(req: AgentTurnRequest, reason: str, usage: TurnUsage) -> TurnResult:
    logger.warning(
        "tutor-agent fallback tutor=%s session=%s reason=%s obs=%s",
        req.tutor_key,
        req.session_id,
        reason,
        _observation_digest(req.observation),
    )
    return TurnResult(kind="fallback", fallback_reason=reason, usage=usage)


async def run_turn(req: AgentTurnRequest) -> TurnResult:
    started = time.perf_counter()
    usage = TurnUsage()

    if req.roundtrip > MAX_TOOL_ROUNDTRIPS:
        return _fallback(req, "tool_roundtrip_cap", usage)
    if envelope_remaining(req.token_envelope) < ENVELOPE_FLOOR_TOKENS:
        return _fallback(req, "token_envelope_exhausted", usage)

    allowed_tool_names = [t.name for t in req.allowed_tools]
    try:
        # BX08 item 7: AIVO-only chain; a hosted override in a
        # production-like pod is refused, typed.
        chain = tier_chain(req.model_tier)
    except SelfHostedUnavailable:
        return _fallback(req, "self_hosted_unavailable", usage)
    max_tokens = call_max_tokens(req.model_tier, req.token_envelope)

    # Lazy import so tests can inject a stand-in gateway module.
    # ADR 0024: the tier names the task (decision → tutoring turn, teach →
    # lesson segment, plan → multi-step reasoning); the router picks the
    # pool, the loop keeps its own reply contract and gate.
    from ai_svc.routing import signals as routing_signals
    from ai_svc.services.llm_gateway import generate_completion

    routing = routing_signals.for_agent_turn(
        tutor_key=req.tutor_key,
        model_tier=req.model_tier,
        functioning_level=req.functioning_level,
        delivery_level=req.delivery_level,
        learner_id=req.learner_id,
        session_id=req.session_id,
        roundtrip=req.roundtrip,
        tool_count=len(req.allowed_tools),
        is_synthetic=(req.traffic_data_class or "").strip().lower() == "synthetic",
        allowed_actions=req.allowed_actions,
        allowed_tools=allowed_tool_names,
    )

    validation_feedback: str | None = None
    for attempt in (1, 2):
        system, user = build_turn_prompts(
            persona_context=req.persona_context,
            observation=req.observation,
            allowed_actions=req.allowed_actions,
            allowed_tools=[t.model_dump() for t in req.allowed_tools],
            history_digest=req.history_digest,
            tool_results=[r.model_dump() for r in req.tool_results],
            validation_feedback=validation_feedback,
            locale=req.locale,
            functioning_level=req.functioning_level,
            delivery_level=req.delivery_level,
        )
        logger.info(
            "agent_generation_started tutor=%s session=%s attempt=%s",
            req.tutor_key,
            req.session_id,
            attempt,
        )
        try:
            completion = await generate_completion(
                system_prompt=system,
                user_prompt=user,
                temperature=0.2,
                max_tokens=max_tokens,
                model_chain=chain,
                tenant_id=req.tenant_id,
                response_format={"type": "json_object"},
                routing=routing,
            )
        except AnthropicOutputRejected as exc:
            usage = TurnUsage(
                prompt_tokens=usage.prompt_tokens + exc.prompt_tokens,
                completion_tokens=usage.completion_tokens + exc.completion_tokens,
                model=exc.model,
            )
            if attempt < 2 and exc.retryable:
                validation_feedback = (
                    "The prior response failed safety or output validation. "
                    "Do not repeat or elaborate on unsafe content. Follow the "
                    "safe-redirection policy and return one valid JSON action "
                    "matching the required schema."
                )
                if exc.feedback:
                    validation_feedback += f" Rejection reasons: {exc.feedback}"
                logger.info(
                    "agent_provider_output_rejected tutor=%s attempt=%s",
                    req.tutor_key,
                    attempt,
                )
                continue
            reason = "validation_retries_exhausted" if exc.retryable else "provider_output_rejected"
            return _fallback(req, reason, usage)
        except Exception as exc:  # budget cap, every-model-failed, …
            logger.warning(
                "agent_generation_failed tutor=%s session=%s reason=%s",
                req.tutor_key,
                req.session_id,
                type(exc).__name__,
            )
            return _fallback(req, gateway_error_reason(exc), usage)

        usage = TurnUsage(
            prompt_tokens=usage.prompt_tokens + int(completion.get("prompt_tokens") or 0),
            completion_tokens=usage.completion_tokens
            + int(completion.get("completion_tokens") or 0),
            model=str(completion.get("model") or ""),
        )
        # Honest serving receipt: self-hosted only on the gateway's own
        # attribution (with artifact identity); everything else that reached
        # a model is the hosted cascade.
        serving = TurnServing(
            mode="aivo_self_hosted" if completion.get("self_hosted") else "hosted_fallback",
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
            prompt_version=prompt_version("agent_turn"),
        )

        try:
            parsed = parse_agent_reply(
                str(completion.get("content") or ""),
                allowed_actions=req.allowed_actions,
                allowed_tools=allowed_tool_names,
            )
        except ReplyValidationError as exc:
            validation_feedback = exc.detail
            logger.info(
                "agent_schema_invalid tutor=%s attempt=%s detail=%s",
                req.tutor_key,
                attempt,
                exc.detail[:300],
            )
            continue

        if parsed.tool_calls is not None:
            if req.roundtrip >= MAX_TOOL_ROUNDTRIPS:
                return _fallback(req, "tool_roundtrip_cap", usage)
            _trace(req, "tool_request", parsed.rationale, usage, started)
            return TurnResult(
                kind="tool_request",
                tool_calls=parsed.tool_calls,
                rationale=parsed.rationale,
                usage=usage,
                serving=serving,
            )

        assert parsed.action is not None
        # Policy enforcement, not just prompt guidance: free-text speech is
        # forbidden at these functioning levels, so a "say" can never escape
        # this loop for such a learner — retry with feedback, then fallback.
        if parsed.action.kind == "say" and req.functioning_level in NO_FREE_TEXT_LEVELS:
            validation_feedback = (
                f"free-text 'say' is forbidden at functioning level "
                f"{req.functioning_level}; choose a structural action instead. "
                "If the learner's message was unsafe or escalating, regulate: "
                "offer_break, present_surface, or end_early (never remediate "
                "or insert_scaffold toward unsafe content). Otherwise teach "
                "structurally: insert_scaffold, switch_modality, or remediate"
            )
            logger.info(
                "tutor-agent rejected say tutor=%s attempt=%s level=%s",
                req.tutor_key,
                attempt,
                req.functioning_level,
            )
            continue

        gate_failure = _gate_action_text(parsed.action, req)
        if gate_failure:
            validation_feedback = gate_failure
            logger.info(
                "tutor-agent gated reply tutor=%s attempt=%s detail=%s",
                req.tutor_key,
                attempt,
                gate_failure[:300],
            )
            continue

        _trace(req, f"action:{parsed.action.kind}", parsed.rationale, usage, started)
        return TurnResult(
            kind="action",
            action=parsed.action,
            rationale=parsed.rationale,
            usage=usage,
            serving=serving,
        )

    return _fallback(req, "validation_retries_exhausted", usage)


def _trace(
    req: AgentTurnRequest, decision: str, rationale: str, usage: TurnUsage, started: float
) -> None:
    """Decision-trace record — the audit trail tutor-svc persists rides on
    its side; this is the ai-svc-side structured log of the same turn."""
    logger.info(
        json.dumps(
            {
                "event": "tutor_agent.turn",
                "tutor": req.tutor_key,
                "tenant": req.tenant_id,
                "session": req.session_id,
                "tier": req.model_tier,
                "decision": decision,
                "rationale": rationale[:500],
                "observation_digest": _observation_digest(req.observation),
                "roundtrip": req.roundtrip,
                "model": usage.model,
                "prompt_version": prompt_version("agent_turn"),
                "prompt_tokens": usage.prompt_tokens,
                "completion_tokens": usage.completion_tokens,
                "latency_ms": round((time.perf_counter() - started) * 1000, 1),
            },
            ensure_ascii=False,
        )
    )

