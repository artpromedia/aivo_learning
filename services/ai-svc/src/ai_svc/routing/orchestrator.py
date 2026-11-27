"""The bounded escalation / fallback flow (ADR 0024, Phase 5).

One request walks a STRICTLY ORDERED chain — the selected pool, then (for a
default-pool decision) the advanced pool — with at most one bounded retry
per model, only for a malformed contract reply, under one deadline. The
chain never loops back, never re-enters itself and never exceeds four
model calls, so an escalation storm is structurally impossible:

   1. build the routed request (family contract + pool thinking mode)
   2. call the selected pool through ``try_self_hosted`` (the ONE sanctioned
      gateway caller; its breaker / rollout / SLO halt still apply)
   3. drop private reasoning (third line of defence), parse the contract
   4. run the educational validation pipeline
   5. served on pass — receipt with routing / attribution / validation /
      escalation columns
   6. malformed contract → ONE retry with the contract feedback
   7. any other failure, or an unavailable pool → escalate to the next
      model in the chain, naming the cause
   8. chain exhausted, high-impact task → the human review queue, NEVER a
      downgrade (``review_queued``; unrecordable review is still refused)
   9. chain exhausted, ordinary task → ``fallback`` (the gateway's legacy
      chain / deterministic safe line decide what the learner sees)
  10. metrics + a content-free structured log for every attempt
"""

from __future__ import annotations

import json
import logging
import time
from collections.abc import Awaitable, Callable
from dataclasses import dataclass, field
from typing import Any

from ..services.capacity_context import TASK_CAPACITY_CLASS
from ..services.routing_receipts import emit_routing_receipt
from ..services.self_hosted_route import take_fallback_reason_class, try_self_hosted
from . import flags, metrics
from .redaction import extract_text
from .review_queue import enqueue_review
from .taxonomy import THINKING_TASKS, RoutingDecision, RoutingSignals, capacity_class_for_task
from .templates import PromptFamily, family_for_task
from .validation import ValidationContext, ValidationReport, validate_output

logger = logging.getLogger("ai-svc.routing.orchestrator")

MAX_ATTEMPTS_PER_MODEL = 2
MAX_TOTAL_ATTEMPTS = 4
InvokePlane = Callable[..., Awaitable[dict[str, Any] | None]]


@dataclass
class RoutingContext:
    """What a route knows that the policy and the validators need — beside
    the signals. Nothing here is persisted; verdicts are."""

    signals: RoutingSignals
    delivery_level: str = "12"
    curriculum_refs: frozenset[str] = frozenset()
    retrieval_reference_ids: frozenset[str] = frozenset()
    math_checks: list[dict[str, Any]] = field(default_factory=list)
    expected_answer: str | None = None
    learner_ref: str | None = None
    session_id: str | None = None
    tutor_sku: str | None = None
    sensory_profile: dict[str, Any] | None = None
    accommodations: list[str] | None = None
    access_plan: dict[str, Any] | None = None
    images: list[Any] = field(default_factory=list)
    is_staff: bool = False
    is_synthetic: bool = False
    #: Verified calling service identity (e.g. "brain-svc"), used only when
    #: checking the explicit AIVO_HOSTED_BYPASS_SERVICE_IDENTITIES allow-list.
    caller_service: str | None = None
    #: Override the family contract validator (e.g. the baseline validator).
    response_validator: Callable[[str], tuple[Any, list[str]]] | None = None
    response_schema: dict[str, Any] | None = None
    #: False when the CALLER owns the reply contract (the agent loop's action
    #: envelope, the baseline payload, a prose brain turn): the family's
    #: contract block is then NOT injected and ``response_validator`` /
    #: ``response_schema`` above are authoritative.
    use_family_contract: bool = True
    #: True when the CALLER owns the one repair of this request (the
    #: ``aivo.lesson.v1`` studio format): at most one model output is produced
    #: for it. An output that fails validation ends the routed turn — no
    #: contract retry, no escalation to the next pool and nothing behind it —
    #: and the gateway reports the rejection instead of trying again. A pool
    #: that could not serve produced no output, so moving on from it is not a
    #: second generation.
    single_generation: bool = False


#: Closed reasons an ``unavailable`` attempt may carry in ``stage``.
POLICY_REFUSAL_REASONS: frozenset[str] = frozenset({"serving_ceiling_refused"})


@dataclass
class Attempt:
    model: str
    pool: str
    outcome: str  # served | validation_failed | malformed_output | unavailable | deadline
    stage: str | None = None
    latency_ms: int = 0
    thinking_mode: str = "non_thinking"

    def receipt_view(self) -> dict[str, Any]:
        return {
            "model": self.model,
            "pool": self.pool,
            "outcome": self.outcome,
            "stage": self.stage,
            "latencyMs": self.latency_ms,
            "thinkingMode": self.thinking_mode,
        }


@dataclass
class RoutedOutcome:
    status: str  # served | fallback | review_queued | unavailable
    decision: RoutingDecision
    content: str = ""
    parsed: Any = None
    model: str | None = None
    pool: str | None = None
    receipt_id: str | None = None
    attribution: dict[str, Any] = field(default_factory=dict)
    validation: ValidationReport | None = None
    attempts: list[Attempt] = field(default_factory=list)
    escalation_codes: list[str] = field(default_factory=list)
    review_id: str | None = None
    usage: dict[str, int] = field(default_factory=dict)
    quality_gate: dict[str, Any] | None = None
    serving_stage: str | None = None
    #: The runtime's finish reason for the last output it returned, when it
    #: reports one ("length" = cut off at the output bound).
    finish_reason: str | None = None
    #: A ``single_generation`` request whose one output failed validation.
    generation_rejected: bool = False
    #: The model that produced the rejected output (never a served model),
    #: and the version its deployment reported.
    rejected_model: str | None = None
    rejected_model_version: str | None = None

    @property
    def retry_count(self) -> int:
        return sum(1 for a in self.attempts if a.outcome == "malformed_output")

    def escalation_view(self) -> dict[str, Any]:
        """Closed keys — the ``ai_routing_receipts_escalation_keys_ck`` twin."""
        return {
            "attempts": [a.receipt_view() for a in self.attempts],
            "finalOutcome": self.status,
            "retryCount": self.retry_count,
            "reviewQueued": self.review_id is not None,
            "reviewId": self.review_id,
        }

    def route_entries(self) -> list[dict[str, Any]]:
        """Entries for the gateway's attempted-chain receipt field."""
        # An owned attempt the plane's signed serving ceiling REFUSED says so
        # on its route entry: the receipt of whatever is served next can
        # never be read as that owned model having answered.
        return [
            {
                "model": a.model,
                "outcome": f"dual_model_{a.outcome}",
                **(
                    {"reason": a.stage}
                    if a.outcome == "unavailable" and a.stage in POLICY_REFUSAL_REASONS
                    else {}
                ),
            }
            for a in self.attempts
        ]


def pool_for_model(model_id: str) -> str:
    return "advanced-reasoning" if model_id == flags.advanced_model_id() else "default-tutoring"


def _as_text_and_images(user_prompt: Any) -> tuple[str, list[Any]]:
    """A legacy completion ``user_prompt`` may be OpenAI content parts."""
    if isinstance(user_prompt, str) or user_prompt is None:
        return str(user_prompt or ""), []
    texts: list[str] = []
    images: list[Any] = []
    for part in user_prompt:
        if not isinstance(part, dict):
            continue
        if part.get("type") == "text":
            texts.append(str(part.get("text") or ""))
        elif part.get("type") == "image_url":
            url = (part.get("image_url") or {}).get("url")
            if url:
                images.append(url)
    return "\n".join(texts), images


def build_payload(
    *,
    family: PromptFamily,
    system_prompt: str,
    turns: list[dict[str, Any]],
    images: list[Any],
    token_budget: int,
    temperature: float,
    thinking_mode: str,
    response_schema: dict[str, Any] | None,
    feedback: str | None,
    use_family_contract: bool = True,
) -> dict[str, Any]:
    """The gateway payload: contract-bearing system turn, the conversation,
    bounded output, the pool's thinking mode, the family's schema."""
    system = f"{system_prompt}\n\n{family.system_block()}" if use_family_contract else system_prompt
    messages: list[dict[str, Any]] = [
        {"role": "system", "content": system},
        *[{"role": t.get("role", "user"), "content": t.get("content", "")} for t in turns],
    ]
    if feedback:
        messages.append({"role": "user", "content": feedback})
    payload: dict[str, Any] = {
        "messages": messages,
        "maxNewTokens": token_budget,
        "temperature": temperature,
        "responseSchema": response_schema
        if response_schema is not None
        else family.response_schema(),
        "runtimeOptions": {"thinking": thinking_mode},
    }
    if images:
        payload["images"] = list(images)
    return payload


def _validation_context(
    ctx: RoutingContext, decision: RoutingDecision, family: PromptFamily, model: str
) -> ValidationContext:
    signals = ctx.signals.normalized()
    return ValidationContext(
        task_type=signals.task_type,
        requirements=decision.validation_requirements,
        delivery_level=ctx.delivery_level,
        functioning_level=signals.functioning_level,
        grade_band=signals.grade_band,
        subject=signals.subject,
        tutor_key=signals.tutor_key,
        tutor_sku=ctx.tutor_sku,
        locale=signals.locale,
        curriculum_refs=ctx.curriculum_refs,
        retrieval_reference_ids=ctx.retrieval_reference_ids,
        math_checks=list(ctx.math_checks),
        expected_answer=ctx.expected_answer,
        accessibility_needs=signals.accessibility_needs,
        response_validator=ctx.response_validator or family.validator(),
        sensory_profile=ctx.sensory_profile,
        accommodations=ctx.accommodations,
        access_plan=ctx.access_plan,
        learner_id=ctx.learner_ref,
        tenant_id=None,  # the gate's moderation log keys on the route's own ids
        session_id=ctx.session_id,
        model_used=model,
    )


def _contract_feedback(
    report: ValidationReport, family: PromptFamily, family_contract: bool
) -> str:
    failed = report.first_failure or "schema"
    contract = (
        f"the {family.family} response contract" if family_contract else "the required reply format"
    )
    return (
        f"Your previous reply did not satisfy {contract} (stage: {failed}). Answer again in "
        "exactly the required format — no prose around it and no markdown fences."
    )


async def run_routed(
    *,
    ctx: RoutingContext,
    decision: RoutingDecision,
    system_prompt: str,
    turns: list[dict[str, Any]],
    user_prompt: Any = None,
    temperature: float = 0.2,
    tenant_id: str | None,
    requested_model: str | None,
    invoke: InvokePlane | None = None,
) -> RoutedOutcome:
    """Execute the decision. Never raises; every outcome is typed.

    SG-3: shared-capacity work is classified by TASK for every plane call
    this routed turn makes — a reasoner homework/verification turn is
    interactive, a generation pipeline is background, whatever the pool —
    request-locally, through the same contextvar discipline the verified
    middleware uses."""
    token = TASK_CAPACITY_CLASS.set(capacity_class_for_task(ctx.signals.task_type))
    try:
        return await _run_routed(
            ctx=ctx,
            decision=decision,
            system_prompt=system_prompt,
            turns=turns,
            user_prompt=user_prompt,
            temperature=temperature,
            tenant_id=tenant_id,
            requested_model=requested_model,
            invoke=invoke,
        )
    finally:
        TASK_CAPACITY_CLASS.reset(token)


async def _run_routed(
    *,
    ctx: RoutingContext,
    decision: RoutingDecision,
    system_prompt: str,
    turns: list[dict[str, Any]],
    user_prompt: Any = None,
    temperature: float = 0.2,
    tenant_id: str | None,
    requested_model: str | None,
    invoke: InvokePlane | None = None,
) -> RoutedOutcome:
    call: InvokePlane = invoke if invoke is not None else try_self_hosted
    family = ctx.signals.task_type and family_for_task(ctx.signals.task_type)
    assert isinstance(family, PromptFamily)
    prompt_text, prompt_images = _as_text_and_images(user_prompt)
    conversation = list(turns)
    if prompt_text and not conversation:
        conversation = [{"role": "user", "content": prompt_text}]
    images = [*ctx.images, *prompt_images]
    request_material = json.dumps(
        {"system": system_prompt, "turns": conversation, "images": len(images)}, sort_keys=True
    )

    chain: list[str] = [str(decision.selected_model)]
    if decision.escalation_eligible:
        advanced = flags.advanced_model_id()
        if advanced not in chain:
            chain.append(advanced)
    deadline = time.monotonic() + decision.latency_budget_ms / 1000.0
    outcome = RoutedOutcome(status="unavailable", decision=decision)
    total_calls = 0

    for index, model in enumerate(chain):
        pool = pool_for_model(model)
        thinking = decision.thinking_mode if pool == decision.pool else "non_thinking"
        if index > 0 and pool == "advanced-reasoning" and ctx.signals.task_type in THINKING_TASKS:
            thinking = "thinking"
        feedback: str | None = None
        last_stage: str | None = None
        for _attempt in range(MAX_ATTEMPTS_PER_MODEL):
            if total_calls >= MAX_TOTAL_ATTEMPTS:
                outcome.attempts.append(
                    Attempt(model, pool, "deadline", "attempt_cap", 0, thinking)
                )
                outcome.escalation_codes.append("attempt_cap_reached")
                break
            remaining = deadline - time.monotonic()
            if remaining <= 0:
                outcome.attempts.append(Attempt(model, pool, "deadline", None, 0, thinking))
                outcome.escalation_codes.append("deadline_exceeded")
                break
            payload = build_payload(
                family=family,
                system_prompt=system_prompt,
                turns=conversation,
                images=images,
                token_budget=decision.token_budget,
                temperature=temperature,
                thinking_mode=thinking,
                response_schema=ctx.response_schema,
                feedback=feedback,
                use_family_contract=ctx.use_family_contract,
            )
            started = time.monotonic()
            total_calls += 1
            result = await call(model, payload, tenant_id=tenant_id)
            latency_ms = int((time.monotonic() - started) * 1000)
            if result is None:
                # Why the plane did not serve, when it was a policy refusal
                # of this request rather than an outage (closed vocabulary).
                outcome.attempts.append(
                    Attempt(
                        model, pool, "unavailable", take_fallback_reason_class(), latency_ms, thinking
                    )
                )
                last_stage = "unavailable"
                break
            raw_output = result.get("output")
            outcome.finish_reason = (
                str(raw_output.get("finishReason"))
                if isinstance(raw_output, dict) and raw_output.get("finishReason") is not None
                else None
            )
            text, usage = extract_text(raw_output)
            report = validate_output(text, _validation_context(ctx, decision, family, model))
            for stage in report.stages:
                metrics.record_validation(
                    stage=stage.stage,
                    verdict=stage.verdict,
                    pool=pool,
                    task_type=ctx.signals.task_type,
                )
            reasoning_tokens = int(usage.get("reasoningTokens") or 0)
            metrics.record_reasoning_tokens(pool=pool, tokens=reasoning_tokens)
            if report.verdict == "pass":
                outcome.attempts.append(Attempt(model, pool, "served", None, latency_ms, thinking))
                outcome.status = "served"
                outcome.content = text
                outcome.parsed = report.parsed
                outcome.model = model
                outcome.pool = pool
                outcome.validation = report
                outcome.quality_gate = report.quality_gate
                outcome.serving_stage = (
                    str(result.get("stage")) if result.get("stage") is not None else None
                )
                outcome.usage = {
                    "prompt_tokens": int(
                        usage.get("inputTokens") or usage.get("promptTokens") or 0
                    ),
                    "completion_tokens": int(
                        usage.get("outputTokens") or usage.get("completionTokens") or 0
                    ),
                    "reasoning_tokens": reasoning_tokens,
                }
                outcome.attribution = {
                    "modelId": model,
                    "servingMode": "aivo_self_hosted",
                    "modelVersion": result.get("modelVersion"),
                    "artifactDigest": result.get("artifactDigest"),
                    "deploymentId": result.get("deploymentId"),
                    "promptTemplate": family.family,
                    "promptVersion": family.version,
                    "thinkingMode": thinking,
                    "pool": pool,
                }
                outcome.receipt_id = emit_routing_receipt(
                    tenant_id=tenant_id,
                    requested_model=requested_model,
                    served_model=model,
                    route=outcome.route_entries(),
                    system_prompt=system_prompt,
                    response_content=text,
                    prompt_tokens=outcome.usage["prompt_tokens"],
                    completion_tokens=outcome.usage["completion_tokens"],
                    cost_cents=0,
                    cache_hit=False,
                    prompt_version=family.version,
                    routing=decision.receipt_view(),
                    served_pool=pool,
                    model_attribution=outcome.attribution,
                    validation=report.receipt_view(),
                    escalation=outcome.escalation_view(),
                )
                metrics.record_outcome(
                    outcome="served",
                    pool=pool,
                    task_type=ctx.signals.task_type,
                    latency_seconds=latency_ms / 1000.0,
                )
                _log(outcome, tenant_present=tenant_id is not None)
                return outcome
            if ctx.single_generation:
                # The caller owns the repair: this output is the request's one
                # generation, and it was rejected. Stop here.
                last_stage = report.first_failure or "schema"
                outcome.attempts.append(
                    Attempt(model, pool, "validation_failed", last_stage, latency_ms, thinking)
                )
                outcome.validation = report
                outcome.generation_rejected = True
                outcome.rejected_model = model
                outcome.rejected_model_version = (
                    str(result.get("modelVersion"))
                    if result.get("modelVersion") is not None
                    else None
                )
                outcome.escalation_codes.append("single_generation_rejected")
                break
            if report.first_failure == "schema" and feedback is None:
                outcome.attempts.append(
                    Attempt(model, pool, "malformed_output", "schema", latency_ms, thinking)
                )
                outcome.escalation_codes.append("retry_malformed_output")
                feedback = _contract_feedback(report, family, ctx.use_family_contract)
                outcome.validation = report
                continue
            last_stage = report.first_failure or "schema"
            outcome.attempts.append(
                Attempt(model, pool, "validation_failed", last_stage, latency_ms, thinking)
            )
            outcome.validation = report
            outcome.parsed = report.parsed
            outcome.content = text
            break
        if outcome.generation_rejected:
            break
        if index + 1 < len(chain):
            cause = last_stage or "malformed_output"
            outcome.escalation_codes.append(f"escalated:{cause}")
            metrics.record_escalation(task_type=ctx.signals.task_type, cause=cause)

    # Nothing served. Decide what "safe" means for this task.
    if decision.high_impact:
        review_id: str | None = None
        durable = False
        if tenant_id:
            candidate = (
                outcome.parsed.model_dump()
                if hasattr(outcome.parsed, "model_dump")
                else (outcome.parsed if isinstance(outcome.parsed, dict) else None)
            )
            review_id, durable = enqueue_review(
                tenant_id=tenant_id,
                learner_ref=ctx.learner_ref,
                task_type=ctx.signals.task_type,
                reason_codes=[*decision.reason_codes, *outcome.escalation_codes, "review_queued"],
                request_material=request_material,
                candidate_output=candidate,
                validation=outcome.validation.receipt_view() if outcome.validation else None,
                receipt_id=None,
            )
        outcome.review_id = review_id if durable else None
        outcome.status = "review_queued" if durable else "unavailable"
        outcome.escalation_codes.append("review_queued" if durable else "review_unrecordable")
        metrics.record_review_queued(task_type=ctx.signals.task_type, durable=durable)
    elif decision.fallback_eligible and not outcome.generation_rejected:
        outcome.status = "fallback"
        outcome.escalation_codes.append("fallback_hosted")
    outcome.receipt_id = emit_routing_receipt(
        tenant_id=tenant_id,
        requested_model=requested_model,
        served_model="none",
        route=outcome.route_entries(),
        system_prompt=system_prompt,
        response_content="",
        prompt_tokens=0,
        completion_tokens=0,
        cost_cents=0,
        cache_hit=False,
        prompt_version=family.version,
        routing=decision.receipt_view(),
        served_pool=None,
        model_attribution=None,
        validation=outcome.validation.receipt_view() if outcome.validation else None,
        escalation=outcome.escalation_view(),
    )
    metrics.record_outcome(outcome=outcome.status, pool=None, task_type=ctx.signals.task_type)
    _log(outcome, tenant_present=tenant_id is not None)
    return outcome


def _log(outcome: RoutedOutcome, *, tenant_present: bool) -> None:
    """Content-free structured record of the whole flow."""
    logger.info(
        json.dumps(
            {
                "event": "dual_model_routed",
                "status": outcome.status,
                "pool": outcome.pool,
                "task_type": outcome.decision.task_type,
                "policy_version": outcome.decision.policy_version,
                "reason_codes": outcome.decision.reason_codes,
                "escalation": outcome.escalation_view(),
                "validation": outcome.validation.receipt_view() if outcome.validation else None,
                "receipt_id": outcome.receipt_id,
                "review_id": outcome.review_id,
                "tenant_present": tenant_present,
            }
        )
    )
