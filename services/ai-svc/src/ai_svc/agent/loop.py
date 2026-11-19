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
from ai_svc.services.teaching_contract import (
    SupportsVerdict,
    TurnScope,
    check_supports,
    receipt_view,
    render_prompt_block,
    resolve_turn_scope,
)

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
    # The turn's ``teaching-contract/1`` (resolved by tutor-svc through
    # @aivo/pedagogy). When present it is the single source of the grade,
    # subject, locale and required supports for the prompt, the routing and
    # the output checks; ``delivery_level`` and ``locale`` above are then
    # legacy fields that lose to it. Must be declared — pydantic silently
    # drops undeclared fields. Absent: the legacy path, labelled as such.
    teaching_contract: dict | None = None

    @model_validator(mode="after")
    def _response_language_is_the_explicit_locale(self) -> AgentTurnRequest:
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
    #: True only when THIS turn ran a fresh inference on an Aivo-owned model
    #: whose artifact identity the gateway attributed. A cached artifact, a
    #: hosted answer and a deterministic fallback are all False: none of them
    #: may count toward fresh owned-model acceptance.
    fresh_owned_inference: bool = False
    #: True when the served answer came from a provider cache.
    cache_hit: bool = False
    #: The routing receipt this turn wrote (opaque id), for joining evidence.
    receipt_id: str | None = None
    #: Model attempts whose output was produced and then REJECTED on this
    #: turn (schema, policy, quality gate or required-support check). Kept
    #: apart from what was ultimately served.
    rejected_attempts: int = 0
    #: ``teaching-contract/1`` provenance: the contract digest, exact grade,
    #: subject, locale and required supports the turn was composed from, and
    #: what the output boundary enforced or could not verify. ``None`` only
    #: on a turn that never resolved a scope.
    teaching: dict | None = None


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


def _gate_action_text(
    action: AgentAction,
    req: AgentTurnRequest,
    scope: TurnScope | None = None,
    supports: SupportsVerdict | None = None,
) -> str | None:
    """Run the quality gate on learner-visible fields; returns the failure
    detail (for retry feedback) or None when clean.

    With a governed ``scope`` the gate reads the SAME contract the prompt was
    built from: its readability level, and the required supports as gate
    accommodations and choice limit. The legacy path (no scope, or no
    contract) is unchanged. ``supports`` accumulates what the boundary
    enforced or could not verify across the action's fields.
    """
    texts = learner_visible_text(action)
    contract = scope.contract if scope is not None else None
    if contract is not None and supports is not None:
        # The structured action is checked once (choice limits live in the
        # surface spec, not in prose); per-text gate failures fold in below.
        structural = check_supports(contract, action.model_dump(exclude_none=True))
        supports.violations.extend(structural.violations)
        supports.enforced.extend(structural.enforced)
        supports.unverified = structural.unverified
        if structural.violations:
            return (
                "the action breaks a REQUIRED support for this learner: "
                + "; ".join(structural.violations[:3])
                + ". Rewrite it within the stated limit"
            )
    if not texts:
        return None
    # Lazy import — tests inject a stand-in module (speech_buddy pattern).
    from ai_svc.services.quality_gate import run_quality_gate

    gate_kwargs: dict = {}
    gate_level = req.delivery_level
    if scope is not None and contract is not None:
        gate_level = scope.gate_level
        gate_kwargs = {
            "accommodations": list(scope.accommodations) or None,
            "access_plan": scope.access_plan,
        }
    for text in texts:
        verdict = run_quality_gate(
            text,
            delivery_level=gate_level,
            functioning_level=req.functioning_level,
            tenant_id=req.tenant_id,
            learner_id=req.learner_id,
            session_id=req.session_id,
            content_type="tutor_agent_action",
            **gate_kwargs,
        )
        if contract is not None and supports is not None:
            textual = check_supports(contract, text, gate_verdict=verdict)
            for key in textual.enforced:
                if key not in supports.enforced and key != "max_choices":
                    supports.enforced.append(key)
            supports.violations.extend(textual.violations)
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
                elif gate == "compliance" and details.get("issues"):
                    # A required support the text broke: say which, so the
                    # single retry fixes it instead of guessing.
                    detail += ". " + "; ".join(str(i) for i in details["issues"][:3])
            return detail
    return None


def _fallback(
    req: AgentTurnRequest,
    reason: str,
    usage: TurnUsage,
    scope: TurnScope | None = None,
    rejected_attempts: int = 0,
) -> TurnResult:
    """A typed fallback. The serving receipt stays ``deterministic_fallback``
    — never a model success — and still names the contract the turn was
    scoped to and how many model outputs were rejected on the way here, so a
    rejected attempt is counted apart from the deterministic result served."""
    logger.warning(
        "tutor-agent fallback tutor=%s session=%s reason=%s obs=%s",
        req.tutor_key,
        req.session_id,
        reason,
        _observation_digest(req.observation),
    )
    serving = TurnServing(
        rejected_attempts=rejected_attempts,
        teaching=receipt_view(scope) if scope is not None else None,
    )
    return TurnResult(kind="fallback", fallback_reason=reason, usage=usage, serving=serving)


async def run_turn(req: AgentTurnRequest) -> TurnResult:
    started = time.perf_counter()
    usage = TurnUsage()

    # ONE scope for the whole turn: the prompt block, the routing signals,
    # the stated readability ceiling and the output checks all read it. A
    # contract that is present but invalid is a producer bug and fails
    # closed BEFORE any model is called — the turn is never run on guessed
    # supports or a guessed grade.
    scope = resolve_turn_scope(
        req.teaching_contract,
        loose_delivery_level=req.delivery_level,
        loose_locale=req.locale,
        legacy_level=req.delivery_level,
    )
    if scope.state == "invalid":
        return _fallback(req, "teaching_contract_invalid", usage, scope)
    turn_locale = scope.locale if scope.governed else req.locale
    teaching_block = render_prompt_block(scope.contract) if scope.contract is not None else None
    rejected_attempts = 0

    if req.roundtrip > MAX_TOOL_ROUNDTRIPS:
        return _fallback(req, "tool_roundtrip_cap", usage, scope)
    if envelope_remaining(req.token_envelope) < ENVELOPE_FLOOR_TOKENS:
        return _fallback(req, "token_envelope_exhausted", usage, scope)

    allowed_tool_names = [t.name for t in req.allowed_tools]
    try:
        # BX08 item 7: AIVO-only chain; a hosted override in a
        # production-like pod is refused, typed.
        chain = tier_chain(req.model_tier)
    except SelfHostedUnavailable:
        return _fallback(req, "self_hosted_unavailable", usage, scope)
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
        delivery_level=scope.gate_level,
        learner_id=req.learner_id,
        session_id=req.session_id,
        roundtrip=req.roundtrip,
        tool_count=len(req.allowed_tools),
        is_synthetic=(req.traffic_data_class or "").strip().lower() == "synthetic",
        allowed_actions=req.allowed_actions,
        allowed_tools=allowed_tool_names,
        locale=turn_locale,
        routing_level=scope.routing_level,
        accommodations=scope.accommodations or None,
        access_plan=scope.access_plan,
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
            locale=turn_locale,
            functioning_level=req.functioning_level,
            delivery_level=scope.gate_level,
            teaching_block=teaching_block,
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
                rejected_attempts += 1
                continue
            reason = "validation_retries_exhausted" if exc.retryable else "provider_output_rejected"
            return _fallback(req, reason, usage, scope, rejected_attempts + 1)
        except Exception as exc:  # budget cap, every-model-failed, …
            logger.warning(
                "agent_generation_failed tutor=%s session=%s reason=%s",
                req.tutor_key,
                req.session_id,
                type(exc).__name__,
            )
            return _fallback(req, gateway_error_reason(exc), usage, scope, rejected_attempts)

        usage = TurnUsage(
            prompt_tokens=usage.prompt_tokens + int(completion.get("prompt_tokens") or 0),
            completion_tokens=usage.completion_tokens
            + int(completion.get("completion_tokens") or 0),
            model=str(completion.get("model") or ""),
        )
        # Honest serving receipt: self-hosted only on the gateway's own
        # attribution (with artifact identity); everything else that reached
        # a model is the hosted cascade.
        if completion.get("refused"):
            # The plane REFUSED this prompt (guardrail / unsupported scope).
            # Its safe message is not a tutor action: the turn is a typed
            # deterministic fallback, the refused prompt is not sent again,
            # and nothing here is reported as a model success.
            logger.info(
                "tutor-agent plane refusal tutor=%s session=%s state=%s",
                req.tutor_key,
                req.session_id,
                completion.get("refusal_state"),
            )
            return _fallback(req, "self_hosted_refused", usage, scope, rejected_attempts)
        self_hosted = bool(completion.get("self_hosted"))
        artifact_digest = (
            str(completion["artifact_digest"]) if completion.get("artifact_digest") else None
        )
        cache_hit = bool(completion.get("cache_hit"))
        receipt_id = str(completion["receipt_id"]) if completion.get("receipt_id") else None
        supports = SupportsVerdict()
        serving = TurnServing(
            mode="aivo_self_hosted" if self_hosted else "hosted_fallback",
            model=str(completion.get("model") or ""),
            deployment_id=(
                str(completion["deployment_id"]) if completion.get("deployment_id") else None
            ),
            artifact_digest=artifact_digest,
            serving_stage=(
                str(completion["serving_stage"]) if completion.get("serving_stage") else None
            ),
            prompt_version=prompt_version("agent_turn"),
            # Fresh owned inference needs the gateway's own artifact
            # attribution AND no cache: a model alias proves neither.
            fresh_owned_inference=self_hosted and artifact_digest is not None and not cache_hit,
            cache_hit=cache_hit,
            receipt_id=receipt_id,
            rejected_attempts=rejected_attempts,
            teaching=receipt_view(scope),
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
            rejected_attempts += 1
            continue

        if parsed.tool_calls is not None:
            if req.roundtrip >= MAX_TOOL_ROUNDTRIPS:
                return _fallback(req, "tool_roundtrip_cap", usage, scope, rejected_attempts)
            _attach_teaching(receipt_id, serving)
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
            rejected_attempts += 1
            continue

        gate_failure = _gate_action_text(parsed.action, req, scope, supports)
        if gate_failure:
            validation_feedback = gate_failure
            logger.info(
                "tutor-agent gated reply tutor=%s attempt=%s detail=%s",
                req.tutor_key,
                attempt,
                gate_failure[:300],
            )
            rejected_attempts += 1
            continue

        # The accepted action: record what the output boundary established
        # about the required supports on the SAME receipt as the serving.
        if serving.teaching is not None and scope.contract is not None:
            serving.teaching["supports"] = supports.as_receipt()
        _attach_teaching(receipt_id, serving)
        _trace(req, f"action:{parsed.action.kind}", parsed.rationale, usage, started)
        return TurnResult(
            kind="action",
            action=parsed.action,
            rationale=parsed.rationale,
            usage=usage,
            serving=serving,
        )

    return _fallback(req, "validation_retries_exhausted", usage, scope, rejected_attempts)


def _attach_teaching(receipt_id: str | None, serving: TurnServing) -> None:
    """Join the teaching-contract provenance to the routing receipt the
    gateway wrote for this turn. Never raises: a receipt must not take a
    turn down."""
    if serving.teaching is None:
        return
    try:
        from ai_svc.services.routing_receipts import attach_teaching_contract

        attach_teaching_contract(receipt_id, serving.teaching)
    except Exception:  # pragma: no cover - defensive, receipts never fail serving
        logger.warning("tutor-agent teaching receipt attach failed", exc_info=True)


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

