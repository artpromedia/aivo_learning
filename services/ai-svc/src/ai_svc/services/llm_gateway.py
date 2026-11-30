import asyncio
import json
import logging
import math
import os
import re
from typing import Any

import litellm

from ..routing.errors import (
    AnthropicFallbackUnavailable,
    AnthropicOutputRejected,
    GeneratedOutputRejected,
    HighImpactReviewQueued,
    SelfHostedUnavailable,
)
from ..routing.orchestrator import RoutedOutcome, RoutingContext, run_routed
from ..routing.redaction import extract_text
from ..routing.router import route as _route_decision
from ..routing.taxonomy import THINKING_TASKS, RoutingDecision
from . import hosted_reservations
from .ai_kill_switch import refuse_if_ai_killed
from .anthropic_fallback import AnthropicFallbackConfig, anthropic_fallback_config
from .anthropic_test_bridge import (
    SERVED_BY_TEST_BRIDGE,
    STREAMING_MAX_TOKENS_THRESHOLD,
    TestBridgeBudgetUnavailable,
    TestBridgeConfig,
    TestBridgeDegraded,
    TestBridgeRefusal,
    TestBridgeUnavailable,
    build_messages_kwargs,
    extract_message_text,
    invoke_test_bridge,
    refusal_category,
    resolve_bridge_role,
    test_bridge_config,
)
from .budget_caps import (
    FleetBudgetUnavailable,
    TenantBudgetRequired,
    get_ledger,
    require_tenant_budget,
)
from .owned_first_timeout import owned_first_timeout_seconds, record_owned_first_timeout
from .routing_receipts import attach_routing_outcome, emit_routing_receipt
from .self_hosted_route import (
    default_self_hosted_model,
    is_aivo_model,
    lesson_generation_model_chain,
    self_hosted_models,
    should_try_self_hosted,
    take_fallback_reason_class,
    try_self_hosted,
)
from .serving_ceiling_preflight import chain_refused_by_ceiling

logger = logging.getLogger("ai-svc.llm_gateway")

#: WS3: Service identities explicitly authorized to pass ``hosted_allowed=True``
#: as a verified third-party AI consent assertion. Empty by default: no caller
#: may bypass ``has_third_party_ai_permission`` unless explicitly allow-listed.
HOSTED_BYPASS_SERVICE_IDENTITIES_ENV = "AIVO_HOSTED_BYPASS_SERVICE_IDENTITIES"

#: WS3: Marker confirming legacy multi-vendor chains (MODEL_PRIORITY /
#: VISION_MODEL_PRIORITY) are isolated from all live generation entry points.
_LEGACY_CHAINS_ISOLATED = True

__all__ = [
    "COST_PER_1K_TOKENS",
    "HOSTED_BYPASS_SERVICE_IDENTITIES_ENV",
    "MODEL_PRIORITY",
    "VISION_MODEL_PRIORITY",
    "TenantBudgetRequired",
    "generate_chat_completion",
    "generate_completion",
    "generate_completion_self_hosted",
    "require_tenant_budget",
]

litellm.set_verbose = False


def _upstream_timeout_seconds() -> float:
    """Per-request ceiling on a single provider call.

    Without this the client socket is the ONLY bound: a provider that accepts
    a request and then never answers hangs the await forever. That is not
    theoretical — it failed a post-image certification run, where one Gemini
    turn went out and never returned while the service stayed healthy, and the
    eval died on its own 180 s budget having scored nothing.

    A hang is also the one failure the model-fallback loop below cannot see:
    that loop only advances `except Exception`, so a call that never raises
    never falls back. Bounding the call converts a silent hang into an
    ordinary error, which the existing fallback and circuit breaker already
    handle.

    Deliberately shorter than the certification client's 180 s budget so a
    stuck provider surfaces as a fast, retryable failure with room to try the
    next model, rather than consuming the caller's entire allowance.
    """
    raw = os.getenv("AIVO_LLM_UPSTREAM_TIMEOUT_SECONDS", "").strip()
    if raw:
        try:
            parsed = float(raw)
            if parsed > 0:
                return parsed
            logger.warning(
                "AIVO_LLM_UPSTREAM_TIMEOUT_SECONDS=%s is not positive; using default", raw
            )
        except ValueError:
            logger.warning(
                "AIVO_LLM_UPSTREAM_TIMEOUT_SECONDS=%s is not a number; using default", raw
            )
    return 45.0


def _tenant_budget_strict() -> bool:
    """CC-07 follow-up: when ``AIVO_LLM_REQUIRE_TENANT_BUDGET`` is on, the
    gateway itself refuses any completion that arrives with no tenant to
    attribute spend to (typed :class:`TenantBudgetRequired`), instead of the
    ledger's historical "no tenant context — caller's risk" pass-through.

    There is no system/service budget in this ledger, so an empty tenant is
    never mapped onto an invented one. Default off: every call site now
    names ``tenant_id=`` (enforced by tests/test_tenant_budget_call_sites.py)
    and the remediated routes refuse at their boundary, but routes whose
    tenant is a caller-asserted body field may still see ``None`` at runtime
    from an un-updated caller; operators flip this on once those callers are
    audited, and the switch is documented in the CC-07 follow-up evidence.
    """
    return os.getenv("AIVO_LLM_REQUIRE_TENANT_BUDGET", "").strip().lower() in {
        "1",
        "true",
        "yes",
        "on",
    }


def _preflight_tenant_budget(tenant_id: str | None, *, purpose: str) -> None:
    """Budget pre-flight shared by both completion entry points."""
    if _tenant_budget_strict():
        require_tenant_budget(tenant_id, purpose=purpose)


# DEPRECATED / ISOLATED (WS3): Legacy multi-vendor priority list retained ONLY
# for backward-compatible test/readiness imports (health.py, test_llm_model_registry.py).
# No live generation entry point (generate_completion, generate_completion_self_hosted,
# generate_chat_completion, _anthropic_fallback_completion) reads MODEL_PRIORITY.
MODEL_PRIORITY = [
    "anthropic/claude-opus-5",
    "anthropic/claude-opus-4-8",
    "anthropic/claude-sonnet-4-6",
    "anthropic/claude-haiku-4-5",
    "gemini/gemini-3.0-pro",
    "openai/gpt-5.5",
]

# Models that REJECT `temperature` (also `top_p`/`top_k`) with a 400.
# Anthropic removed tunable sampling on Opus 4.7 and every Opus after it —
# this is a hard rejection, not a deprecation, so a model missing from this
# set fails every call and silently cascades to a cheaper, weaker fallback.
# Any Opus added to a chain must be added here in the same commit; the
# accompanying test enforces that rather than trusting review to catch it.
MODELS_WITHOUT_TEMPERATURE = {
    "anthropic/claude-opus-5-5",
    "anthropic/claude-sonnet-5-5",
    "anthropic/claude-haiku-5-5",
    "claude-opus-5-5",
    "claude-sonnet-5-5",
    "claude-haiku-5-5",
    "anthropic/claude-opus-5",
    "anthropic/claude-opus-4-8",
    "anthropic/claude-opus-4-7",
}

# Models where adaptive thinking is ON when `thinking` is unset. Opus 5
# flipped this default; Opus 4.8 and 4.7 still run without thinking when the
# parameter is omitted. See `_thinking_config` for why we don't inherit it.
MODELS_THINKING_ON_BY_DEFAULT = {
    "anthropic/claude-opus-5-5",
    "claude-opus-5-5",
    "anthropic/claude-opus-5",
}

# Models that answer `thinking: {"type": "disabled"}` with a 400 at EVERY
# effort level. For these the parameter is omitted (adaptive thinking) and the
# thinking budget is bounded with `output_config.effort` plus max_tokens
# headroom instead — see `_fallback_effort` / `_fallback_max_tokens`.
MODELS_REJECTING_DISABLED_THINKING = {
    "anthropic/claude-opus-5-5",
    "claude-opus-5-5",
}

# USD per 1K tokens. These feed the per-tenant daily budget ledger, so an
# entry that is too low lets a tenant overspend before the cap trips — the
# failure mode that matters. Published rates are per MILLION tokens: divide
# by 1000 (Opus $5/$25 per MTok → 0.005/0.025 per 1K).
COST_PER_1K_TOKENS = {
    "anthropic/claude-opus-5-5": {"prompt": 0.005, "completion": 0.025},
    "anthropic/claude-sonnet-5-5": {"prompt": 0.003, "completion": 0.015},
    "anthropic/claude-haiku-5-5": {"prompt": 0.001, "completion": 0.005},
    "claude-opus-5-5": {"prompt": 0.005, "completion": 0.025},
    "claude-sonnet-5-5": {"prompt": 0.003, "completion": 0.015},
    "claude-haiku-5-5": {"prompt": 0.001, "completion": 0.005},
    "anthropic/claude-opus-5": {"prompt": 0.005, "completion": 0.025},
    "anthropic/claude-opus-4-8": {"prompt": 0.005, "completion": 0.025},
    "anthropic/claude-opus-4-7": {"prompt": 0.005, "completion": 0.025},
    "anthropic/claude-sonnet-4-6": {"prompt": 0.003, "completion": 0.015},
    "anthropic/claude-haiku-4-5": {"prompt": 0.001, "completion": 0.005},
    "gemini/gemini-3.0-pro": {"prompt": 0.00125, "completion": 0.005},
    "gemini/gemini-3.0-flash": {"prompt": 0.000075, "completion": 0.0003},
    "gemini/gemini-3.1-flash-lite": {"prompt": 0.000075, "completion": 0.0003},
    "openai/gpt-5.5": {"prompt": 0.0025, "completion": 0.01},
    "openai/gpt-5.5-mini": {"prompt": 0.00015, "completion": 0.0006},
}


def _thinking_config(model: str) -> dict | None:
    """Thinking policy for one model, or None when the param must be omitted.

    Opus 5 runs adaptive thinking when `thinking` is unset — a silent flip
    from Opus 4.7/4.8, where unset meant no thinking at all. That matters
    here because `max_tokens` bounds thinking AND the answer *together*:
    a 500-token decision turn, or a `json_object` response sized around its
    payload, can be eaten by reasoning and come back truncated — which for
    the JSON callers is a parse failure, not a shorter answer.

    So moving to Opus 5 keeps the pre-migration contract explicitly instead
    of inheriting the new default. Set AIVO_LLM_THINKING=adaptive to opt in,
    and raise the caller's max_tokens when doing so — thinking spends from it.

    Only models that accept the parameter get it: `thinking` is not a defined
    request field for the Gemini and OpenAI entries in the fallback chain.

    Opus 5.5 rejects `disabled` at every effort, so it never gets it: the
    parameter is omitted (adaptive) and callers bound thinking with
    `output_config.effort` and extra max_tokens headroom instead.
    """
    if model not in MODELS_THINKING_ON_BY_DEFAULT:
        return None
    if model in MODELS_REJECTING_DISABLED_THINKING:
        return None
    if os.getenv("AIVO_LLM_THINKING", "").strip().lower() == "adaptive":
        return {"type": "adaptive"}
    # `disabled` is accepted only at effort `high` or below. This gateway
    # never sets output_config.effort, so the default (`high`) applies. If an
    # effort of `xhigh`/`max` is ever introduced, this must become adaptive.
    return {"type": "disabled"}


#: Extra max_tokens per effort for the Anthropic fallback. `max_tokens` bounds
#: adaptive thinking AND the answer together, so the caller's answer budget is
#: kept intact and thinking spends from this headroom instead (A1).
FALLBACK_THINKING_HEADROOM_TOKENS = {"low": 2048, "medium": 8192}


def _fallback_effort(routing: RoutingContext | None, response_format: dict | None) -> str:
    """``low`` for tutoring turns; ``medium`` for structured or reasoning turns."""
    if response_format is not None:
        return "medium"
    if routing is not None:
        signals = routing.signals
        if (
            signals.structured_output
            or signals.task_type in THINKING_TASKS
            or (signals.requested_thinking or "").strip().lower() == "thinking"
        ):
            return "medium"
    return "low"


def _fallback_max_tokens(max_tokens: int, effort: str) -> int:
    return max_tokens + FALLBACK_THINKING_HEADROOM_TOKENS.get(effort, 8192)


async def _anthropic_fallback_messages(*, timeout: float, **request: Any) -> Any:
    """One official-SDK Messages API call for the Anthropic fallback (A2).

    Never LiteLLM, never retried here (one bounded vendor call per turn).
    Large requests are streamed internally so the SDK's long-request guard
    does not refuse them, but only the complete final message (with its
    usage) is returned, so nothing partial reaches the caller unreceipted.
    """
    import anthropic

    client = anthropic.AsyncAnthropic(
        api_key=os.environ["ANTHROPIC_API_KEY"], timeout=timeout, max_retries=0
    )
    if int(request.get("max_tokens") or 0) >= STREAMING_MAX_TOKENS_THRESHOLD:
        async with client.beta.messages.stream(**request) as stream_ctx:
            return await stream_ctx.get_final_message()
    return await client.beta.messages.create(**request)


def _usage_field(obj: Any, name: str) -> int:
    raw = obj.get(name) if isinstance(obj, dict) else getattr(obj, name, None)
    return int(raw or 0)


def _fallback_cost_cents(usage: Any, configured_model: str) -> int:
    """Integer-cent cost, per attempt when server-side fallbacks served more than one.

    Each attempt is priced at the dearer of its own model and the configured
    model, so a fallback to an unpriced model is never billed below the
    configured rate. Cache reads bill at 0.1x and cache writes at 1.25x input.
    """
    configured = COST_PER_1K_TOKENS[configured_model]
    iterations = usage.get("iterations") if isinstance(usage, dict) else getattr(usage, "iterations", None)
    total = 0.0
    for attempt in list(iterations or []) or [usage]:
        name = (attempt.get("model") if isinstance(attempt, dict) else getattr(attempt, "model", None)) or ""
        own = COST_PER_1K_TOKENS.get(f"anthropic/{name}", configured)
        prompt_rate = max(own["prompt"], configured["prompt"])
        completion_rate = max(own["completion"], configured["completion"])
        total += (
            _usage_field(attempt, "input_tokens") * prompt_rate
            + _usage_field(attempt, "output_tokens") * completion_rate
            + _usage_field(attempt, "cache_read_input_tokens") * prompt_rate * 0.1
            + _usage_field(attempt, "cache_creation_input_tokens") * prompt_rate * 1.25
        )
    return math.ceil(total / 10)


# DEPRECATED / ISOLATED (WS3): Legacy hosted vision priority list retained ONLY
# for backward-compatible capability/test imports (multimodal_capabilities.py,
# test_llm_model_registry.py). No live generation path dispatches to it.
VISION_MODEL_PRIORITY = [
    "anthropic/claude-sonnet-4-6",
    "gemini/gemini-3.0-pro",
    "openai/gpt-5.5",
]


def _hosted_bypass_service_identities() -> frozenset[str]:
    """Explicit service-identity allow-list permitted to assert
    ``hosted_allowed=True`` to skip the redundant consent lookup.
    Default is empty (no caller may bypass consent verification)."""
    raw = os.environ.get(HOSTED_BYPASS_SERVICE_IDENTITIES_ENV, "")
    return frozenset(s.strip() for s in raw.split(",") if s.strip())


def _traffic_data_class(routing: RoutingContext | None) -> str:
    """F01: what this request declares to the serving plane about where its
    prompt text came from (POST /v1/{model}/invoke `trafficDataClass`).

    Only a caller-built RoutingContext marked ``is_synthetic`` (program-
    authored evaluation lanes) is `synthetic`; everything else — including a
    call with no routing context at all, where this path cannot know — is
    declared `real_learner`, the restrictive class. The serving gateway's
    ceiling enforcement is the authority either way; this declaration can
    only narrow what serves, never widen it.
    """
    if routing is not None and routing.is_synthetic:
        return "synthetic"
    return "real_learner"


def _declaring_invoke(traffic_data_class: str):
    """This module's self-hosted seam with the F01 traffic-class declaration
    attached to every payload (used by the legacy branches below)."""

    async def call(model_id: str, payload: dict, tenant_id: str | None = None):
        return await try_self_hosted(
            model_id,
            {**payload, "trafficDataClass": traffic_data_class},
            tenant_id=tenant_id,
        )

    return call


def _declaring_pool_invoke(traffic_data_class: str):
    """The declaration wrapper for ``run_routed``: it resolves the
    ORCHESTRATOR's own ``try_self_hosted`` seam at call time (so its tests'
    and tools' monkeypatches keep working) and only adds the F01 field —
    every pool payload this gateway sends declares its traffic class."""
    from ..routing import orchestrator as _routing_orchestrator

    async def call(model_id: str, payload: dict, tenant_id: str | None = None):
        return await _routing_orchestrator.try_self_hosted(
            model_id,
            {**payload, "trafficDataClass": traffic_data_class},
            tenant_id=tenant_id,
        )

    return call


#: C11 — a learner-safe fallback message when the plane's refusal carries none.
_TERMINAL_REFUSAL_MESSAGE = (
    "I can't help with that request. Let's try a different question about your lesson."
)


def _fell_back_entry(model: str) -> dict:
    """The route entry for an owned-model attempt that fell back.

    When the plane's signed serving ceiling refused the request's traffic
    class, the entry says so (``reason: serving_ceiling_refused``): a receipt
    that then records a hosted answer shows the owned model was REFUSED, not
    merely unavailable, and the hosted answer can never be read as an
    owned-model success. Every other fallback keeps the entry it always had.
    """
    entry: dict = {"model": model, "outcome": "self_hosted_fell_back"}
    reason = take_fallback_reason_class()
    if reason:
        entry["reason"] = reason
    return entry


def _terminal_refusal_result(
    model: str,
    refusal: dict,
    *,
    route: list[dict],
    tenant_id: str | None,
    preferred_model: str | None,
    system_prompt: str,
    prompt_version: str | None,
) -> dict:
    """The gateway result for a TERMINAL self-hosted refusal (C11): the
    plane's guardrail refused or declared the ask unsupported/ungrounded,
    so the learner receives the plane's own safe message and the prompt is
    NEVER re-sent to a hosted provider (``fallback: none`` is honoured, not
    retried). Same result shape as a served answer, marked ``refused``."""
    route.append({"model": model, "outcome": "self_hosted_refused"})
    content = str(refusal.get("message") or _TERMINAL_REFUSAL_MESSAGE)
    reason_codes = [str(c) for c in (refusal.get("reasonCodes") or [])]
    return {
        "content": content,
        "model": model,
        "prompt_tokens": 0,
        "completion_tokens": 0,
        "total_tokens": 0,
        "cost_cents": 0,
        "cache_hit": False,
        "cache_read_tokens": 0,
        "self_hosted": True,
        "refused": True,
        "refusal_state": str(refusal.get("state") or "refused"),
        "refusal_reason_codes": reason_codes,
        "deployment_id": None,
        "artifact_digest": None,
        "serving_stage": None,
        "receipt_id": emit_routing_receipt(
            tenant_id=tenant_id,
            requested_model=preferred_model,
            served_model=model,
            route=route,
            system_prompt=system_prompt,
            response_content=content,
            prompt_tokens=0,
            completion_tokens=0,
            cost_cents=0,
            cache_hit=False,
            prompt_version=prompt_version,
        ),
    }


def _render_legacy_plane_prompt(system_prompt: str, turns: list[dict]) -> str:
    """Flat-prompt rendering for the legacy self-hosted branches — the
    legacy-plane twin of ``routing/orchestrator.build_payload``.

    The deployed runtimes read ONE representation: the reference runtime
    (ml/src/aivo_ml/runtime.py) generates from ``prompt`` only, and the
    serving gateway's admission layer counts every string it sees toward the
    token bound (prompt AND messages[].content), so sending both would
    double-count the input. The system prompt leads (persona/safety/format
    instructions are part of the request, never dropped); a single user turn
    is appended verbatim, a multi-turn conversation is rendered
    role-prefixed.
    """
    parts: list[str] = []
    if system_prompt:
        parts.append(str(system_prompt))
    if len(turns) == 1 and turns[0].get("role", "user") == "user":
        parts.append(str(turns[0].get("content", "")))
    else:
        for turn in turns:
            role = str(turn.get("role", "user")).strip().lower() or "user"
            parts.append(f"{role.capitalize()}: {turn.get('content', '')}")
    return "\n\n".join(parts)


def _build_system_message(model: str, system_prompt: str) -> dict:
    """Build the system message, attaching Anthropic prompt-cache markers when
    the chosen model is an Anthropic Claude variant. LiteLLM passes the
    `cache_control` field through to Anthropic's API for 5-minute ephemeral
    prompt caching, which materially reduces cost on repeated system prompts.
    Other providers do not understand the field and would error on the list
    form, so we keep their payload as plain strings.
    """
    if model.startswith("anthropic/"):
        return {
            "role": "system",
            "content": [
                {
                    "type": "text",
                    "text": system_prompt,
                    "cache_control": {"type": "ephemeral"},
                }
            ],
        }
    return {"role": "system", "content": system_prompt}


def _mark_first_system_message_cached(messages: list[dict], model: str) -> list[dict]:
    """For chat completion: convert the first system message into the cached
    block form when targeting Anthropic. Returns a *new* list — the caller's
    messages aren't mutated.
    """
    if not model.startswith("anthropic/"):
        return messages
    out: list[dict] = []
    cached = False
    for m in messages:
        if not cached and m.get("role") == "system" and isinstance(m.get("content"), str):
            out.append(_build_system_message(model, m["content"]))
            cached = True
        else:
            out.append(m)
    return out


def _extract_cache_metrics(usage) -> tuple[int, bool]:
    """Pull cache_read_input_tokens off the LiteLLM usage object when the
    provider returned it (Anthropic does, others don't). Returns
    (cache_read_tokens, cache_hit).
    """
    if usage is None:
        return 0, False
    cache_read = (
        getattr(usage, "cache_read_input_tokens", None)
        or getattr(usage, "cache_read_tokens", None)
        or 0
    )
    try:
        cache_read = int(cache_read or 0)
    except (TypeError, ValueError):
        cache_read = 0
    return cache_read, cache_read > 0


def _log_completion(
    *,
    model: str,
    prompt_tokens: int,
    completion_tokens: int,
    cost_cents: int,
    cache_hit: bool,
    cache_read_tokens: int,
) -> None:
    """Single-line structured JSON log for every completion. Downstream
    aggregation (and the per-tenant LLM cost watchdog) parses these lines.
    """
    payload = {
        "event": "llm_completion",
        "model": model,
        "prompt_tokens": prompt_tokens,
        "completion_tokens": completion_tokens,
        "total_tokens": prompt_tokens + completion_tokens,
        "cost_cents": cost_cents,
        "cache_hit": cache_hit,
        "cache_read_tokens": cache_read_tokens,
    }
    logger.info(json.dumps(payload))


async def _generate_completion_legacy(
    system_prompt: str,
    user_prompt: str | list,
    temperature: float = 0.7,
    max_tokens: int = 2000,
    preferred_model: str | None = None,
    model_chain: list | None = None,
    tenant_id: str | None = None,
    response_format: dict | None = None,
    prompt_version: str | None = None,
    _route_seed: list[dict] | None = None,
    _traffic_class: str = "real_learner",
) -> dict:
    # Per-tenant daily budget cap (§5 ai-svc cost/reliability). Pre-flight
    # check: if the tenant has already burned through their daily cap, fail
    # fast with a structured error rather than spending more money on the
    # outbound LLM call. In strict mode an EMPTY tenant is itself refused.
    refuse_if_ai_killed(model=preferred_model)  # B8: before any model call
    _preflight_tenant_budget(tenant_id, purpose="llm_gateway.generate_completion")
    if tenant_id:
        await get_ledger().check(tenant_id)

    if model_chain:
        models_to_try = list(model_chain)
    elif preferred_model:
        models_to_try = [preferred_model] + [m for m in MODEL_PRIORITY if m != preferred_model]
    else:
        models_to_try = list(MODEL_PRIORITY)

    # AIVO-engine-first (operator opt-in, AIVO_SELF_HOSTED_DEFAULT_MODEL):
    # every completion tries the self-hosted plane before ANY hosted
    # provider, and falls back to the Anthropic-first cascade when the plane
    # cannot serve. Until a trained deployment exists the plane answers with
    # its honest unavailable envelope and the per-model circuit breaker keeps
    # the fallback cheap; the moment one goes live, this same chain serves it
    # with no code change.
    default_self_hosted = default_self_hosted_model()
    if default_self_hosted and default_self_hosted not in models_to_try:
        models_to_try = [default_self_hosted, *models_to_try]

    try:
        from .moderation_client import is_model_disabled
    except Exception:

        def is_model_disabled(_m: str) -> bool:  # type: ignore
            return False

    last_error = None
    # Attempted chain with outcomes (GL-A9-1 receipt); ADR 0024 seeds it with
    # the dual-model attempts that preceded a fallback into this chain.
    route: list[dict] = list(_route_seed or [])
    for model in models_to_try:
        if model is None:
            continue
        if is_model_disabled(model):
            logger.warning("Skipping model %s (disabled by safety circuit breaker)", model)
            route.append({"model": model, "outcome": "skipped_breaker"})
            continue
        # GL-A8-2 / invariant 13: a model AIVO genuinely serves itself is
        # served from the self-hosted plane. Any problem there falls back to
        # the hosted cascade below — a degraded self-hosted plane is a
        # routing fallback, never a learner-visible outage.
        # F06d: the plane receives the SAME request contract the hosted
        # branch sends — system prompt, output bound, temperature, response
        # schema — as ONE flat-prompt representation (the admission layer
        # counts every string toward the token bound, so prompt+messages
        # together would double-count; the reference runtime reads `prompt`).
        # Checked ONCE: should_try_self_hosted counts not_in_rollout.
        try_plane = should_try_self_hosted(model, tenant_id)
        if try_plane and isinstance(user_prompt, list):
            # Vision content-parts: the legacy plane path has no media
            # contract — skip the plane rather than silently dropping the
            # images from the request; the hosted vision cascade serves it.
            route.append({"model": model, "outcome": "self_hosted_skipped_media"})
            if is_aivo_model(model):
                continue
        elif try_plane:
            plane_payload: dict = {
                "prompt": _render_legacy_plane_prompt(
                    system_prompt, [{"role": "user", "content": user_prompt}]
                ),
                "maxNewTokens": max_tokens,
                "temperature": temperature,
            }
            if response_format is not None:
                # The admission layer validates the key; the reference
                # runtime ignores it (forward-compatible with a schema-
                # honoring runtime); the route layer's pydantic validation
                # stays the backstop, exactly as on the hosted
                # prompt-instructed fallback.
                plane_payload["responseSchema"] = response_format
            self_hosted = await _declaring_invoke(_traffic_class)(
                model, plane_payload, tenant_id=tenant_id
            )
            if self_hosted is not None and self_hosted.get("terminalRefusal"):
                # C11: a guardrail refusal is terminal — never the hosted cascade.
                return _terminal_refusal_result(
                    model,
                    self_hosted,
                    route=route,
                    tenant_id=tenant_id,
                    preferred_model=preferred_model,
                    system_prompt=system_prompt,
                    prompt_version=prompt_version,
                )
            if self_hosted is not None:
                route.append({"model": model, "outcome": "served_self_hosted"})
                # Structural extraction (matches the ADR 0024 path): the
                # runtime's output is a dict {"text", "usage", ...} — never
                # its Python repr — and reasoning keys are dropped.
                content, _usage = extract_text(self_hosted.get("output"))
                return {
                    "content": content,
                    "model": model,
                    "prompt_tokens": 0,
                    "completion_tokens": 0,
                    "total_tokens": 0,
                    "cost_cents": 0,
                    "cache_hit": False,
                    "cache_read_tokens": 0,
                    "self_hosted": True,
                    "deployment_id": self_hosted.get("deploymentId"),
                    # Serving receipt fields — a self-hosted claim downstream
                    # is only as good as the artifact identity behind it.
                    "artifact_digest": self_hosted.get("artifactDigest"),
                    "serving_stage": self_hosted.get("stage"),
                    "receipt_id": emit_routing_receipt(
                        tenant_id=tenant_id,
                        requested_model=preferred_model,
                        served_model=model,
                        route=route,
                        system_prompt=system_prompt,
                        response_content=content,
                        prompt_tokens=0,
                        completion_tokens=0,
                        cost_cents=0,
                        cache_hit=False,
                        prompt_version=prompt_version,
                    ),
                }
            route.append(_fell_back_entry(model))
            if is_aivo_model(model):
                # LiteLLM has never heard of an AIVO family id — handing it
                # one would burn an error on a call that cannot succeed.
                continue
        elif is_aivo_model(model):
            # An AIVO id with self-hosted routing off/unconfigured: skip it
            # rather than sending it to a vendor SDK.
            route.append({"model": model, "outcome": "skipped_self_hosted_unconfigured"})
            continue
        try:
            # Sprint 2 — forward response_format when the caller asks for
            # structured output (typically {"type": "json_object"} for
            # baseline / IEP / homework parsers). LiteLLM passes it through
            # to the provider; providers that don't natively support it
            # fall back to prompt-instructed JSON, which our pydantic
            # validator in the route layer still catches.
            kwargs: dict = {
                "model": model,
                "messages": [
                    _build_system_message(model, system_prompt),
                    {"role": "user", "content": user_prompt},
                ],
                "max_tokens": max_tokens,
                # Bound the provider call so a hang raises instead of blocking
                # forever — the `except` below then tries the next model.
                "timeout": _upstream_timeout_seconds(),
            }
            if model not in MODELS_WITHOUT_TEMPERATURE:
                kwargs["temperature"] = temperature
            thinking = _thinking_config(model)
            if thinking is not None:
                kwargs["thinking"] = thinking
            if response_format is not None:
                kwargs["response_format"] = response_format
            attempt = await hosted_reservations.reserve(tenant_id, kwargs)
            if attempt:
                kwargs["num_retries"] = 0
            response = await litellm.acompletion(**kwargs)

            content = response.choices[0].message.content
            usage = response.usage

            prompt_tokens = usage.prompt_tokens if usage else 0
            completion_tokens = usage.completion_tokens if usage else 0
            cost_cents = _calculate_cost(model, prompt_tokens, completion_tokens) if usage else 0
            cache_read_tokens, cache_hit = _extract_cache_metrics(usage)
            _log_completion(
                model=model,
                prompt_tokens=prompt_tokens,
                completion_tokens=completion_tokens,
                cost_cents=cost_cents,
                cache_hit=cache_hit,
                cache_read_tokens=cache_read_tokens,
            )
            if attempt and usage and model in COST_PER_1K_TOKENS:
                rates = COST_PER_1K_TOKENS[model]
                cost_cents = math.ceil((prompt_tokens*rates["prompt"] + completion_tokens*rates["completion"]) / 10)
            cost_cents = await hosted_reservations.settle(attempt, tenant_id,
                None if attempt and (not usage or model not in COST_PER_1K_TOKENS) else cost_cents)

            route.append({"model": model, "outcome": "served"})
            receipt_id = emit_routing_receipt(
                tenant_id=tenant_id,
                requested_model=preferred_model,
                served_model=model,
                route=route,
                system_prompt=system_prompt,
                response_content=content or "",
                prompt_tokens=prompt_tokens,
                completion_tokens=completion_tokens,
                cost_cents=cost_cents,
                cache_hit=cache_hit,
                prompt_version=prompt_version,
            )
            return {
                "content": content,
                "model": model,
                "prompt_tokens": prompt_tokens,
                "completion_tokens": completion_tokens,
                "total_tokens": prompt_tokens + completion_tokens,
                "cost_cents": cost_cents,
                "cache_hit": cache_hit,
                "cache_read_tokens": cache_read_tokens,
                "receipt_id": receipt_id,
            }
        except FleetBudgetUnavailable:
            raise
        except Exception as e:
            logger.warning("Model %s failed: %s", model, e)
            route.append({"model": model, "outcome": "error", "error": type(e).__name__})
            last_error = e
            continue

    raise Exception(f"All models failed. Last error: {last_error}")


async def _generate_chat_completion_legacy(
    messages: list[dict],
    temperature: float = 0.7,
    max_tokens: int = 2000,
    preferred_model: str | None = None,
    tenant_id: str | None = None,
    prompt_version: str | None = None,
    _route_seed: list[dict] | None = None,
    _traffic_class: str = "real_learner",
):
    """Multi-turn completion. Request/response ONLY.

    CC-07 follow-up (NEW-AI-SVC-STREAM-PATH-UNRECEIPTED): the former
    ``stream=True`` branch handed the caller the raw provider stream before
    any routing decision was recorded — no receipt, no ledger charge, and it
    skipped self-hosted-first routing. No caller ever used it, so it is
    removed rather than instrumented: a future streaming caller must go
    through a receipted path, and ``stream`` is deliberately NOT a parameter
    (``TypeError`` on use — tests/test_tenant_budget_call_sites.py pins this).
    """
    refuse_if_ai_killed(model=preferred_model)  # B8: before any model call
    # Per-tenant daily budget cap (§5 ai-svc cost/reliability).
    _preflight_tenant_budget(tenant_id, purpose="llm_gateway.generate_chat_completion")
    if tenant_id:
        await get_ledger().check(tenant_id)

    # Dedupe the preferred model so it is not double-tried when it is already
    # in MODEL_PRIORITY (matches generate_completion's chain construction).
    models_to_try = (
        [preferred_model] + [m for m in MODEL_PRIORITY if m != preferred_model]
        if preferred_model
        else list(MODEL_PRIORITY)
    )

    # AIVO-engine-first (see generate_completion).
    default_self_hosted = default_self_hosted_model()
    if default_self_hosted and default_self_hosted not in models_to_try:
        models_to_try = [default_self_hosted, *models_to_try]

    try:
        from .moderation_client import is_model_disabled
    except Exception:

        def is_model_disabled(_m: str) -> bool:  # type: ignore
            return False

    last_error = None
    # Attempted chain with outcomes (GL-A9-1 receipt); ADR 0024 seeds it with
    # the dual-model attempts that preceded a fallback into this chain.
    route: list[dict] = list(_route_seed or [])
    for model in models_to_try:
        if model is None:
            continue
        if is_model_disabled(model):
            logger.warning("Skipping model %s (disabled by safety circuit breaker)", model)
            route.append({"model": model, "outcome": "skipped_breaker"})
            continue
        # F06d: same contract as the completion branch — ONE flat-prompt
        # representation carrying the system turn plus the conversation
        # role-prefixed (the shipped runtime reads only `prompt`, so a
        # messages-only payload would generate from ""), with the caller's
        # output bound and temperature, never the plane's defaults.
        # Checked ONCE: should_try_self_hosted counts not_in_rollout.
        try_plane = should_try_self_hosted(model, tenant_id)
        if try_plane and any(not isinstance(m.get("content", ""), str) for m in messages):
            # Non-string content parts (vision turns): no legacy media
            # contract — skip the plane, never silently drop the parts.
            route.append({"model": model, "outcome": "self_hosted_skipped_media"})
            if is_aivo_model(model):
                continue
        elif try_plane:
            system_text = next(
                (str(m.get("content", "")) for m in messages if m.get("role") == "system"),
                "",
            )
            chat_payload: dict = {
                "prompt": _render_legacy_plane_prompt(
                    system_text, [m for m in messages if m.get("role") != "system"]
                ),
                "maxNewTokens": max_tokens,
                "temperature": temperature,
            }
            self_hosted = await _declaring_invoke(_traffic_class)(
                model, chat_payload, tenant_id=tenant_id
            )
            if self_hosted is not None and self_hosted.get("terminalRefusal"):
                # C11: a guardrail refusal is terminal — never the hosted cascade.
                return _terminal_refusal_result(
                    model,
                    self_hosted,
                    route=route,
                    tenant_id=tenant_id,
                    preferred_model=preferred_model,
                    system_prompt=system_text,
                    prompt_version=prompt_version,
                )
            if self_hosted is not None:
                route.append({"model": model, "outcome": "served_self_hosted"})
                content, _usage = extract_text(self_hosted.get("output"))
                return {
                    "content": content,
                    "model": model,
                    "prompt_tokens": 0,
                    "completion_tokens": 0,
                    "total_tokens": 0,
                    "cost_cents": 0,
                    "cache_hit": False,
                    "cache_read_tokens": 0,
                    "self_hosted": True,
                    "deployment_id": self_hosted.get("deploymentId"),
                    # Serving receipt fields — a self-hosted claim downstream
                    # is only as good as the artifact identity behind it.
                    "artifact_digest": self_hosted.get("artifactDigest"),
                    "serving_stage": self_hosted.get("stage"),
                    "receipt_id": emit_routing_receipt(
                        tenant_id=tenant_id,
                        requested_model=preferred_model,
                        served_model=model,
                        route=route,
                        system_prompt=system_text,
                        response_content=content,
                        prompt_tokens=0,
                        completion_tokens=0,
                        cost_cents=0,
                        cache_hit=False,
                        prompt_version=prompt_version,
                    ),
                }, model
            route.append(_fell_back_entry(model))
            if is_aivo_model(model):
                continue
        elif is_aivo_model(model):
            route.append({"model": model, "outcome": "skipped_self_hosted_unconfigured"})
            continue
        try:
            shaped_messages = _mark_first_system_message_cached(messages, model)
            chat_kwargs: dict = {
                "model": model,
                "messages": shaped_messages,
                "max_tokens": max_tokens,
                # Same bound as the completion path: a provider that accepts
                # the request and never answers must not hang this await.
                "timeout": _upstream_timeout_seconds(),
            }
            if model not in MODELS_WITHOUT_TEMPERATURE:
                chat_kwargs["temperature"] = temperature
            chat_thinking = _thinking_config(model)
            if chat_thinking is not None:
                chat_kwargs["thinking"] = chat_thinking
            attempt = await hosted_reservations.reserve(tenant_id, chat_kwargs)
            if attempt:
                chat_kwargs["num_retries"] = 0
            response = await litellm.acompletion(**chat_kwargs)
            content = response.choices[0].message.content
            usage = response.usage
            prompt_tokens = usage.prompt_tokens if usage else 0
            completion_tokens = usage.completion_tokens if usage else 0
            cost_cents = _calculate_cost(model, prompt_tokens, completion_tokens) if usage else 0
            cache_read_tokens, cache_hit = _extract_cache_metrics(usage)
            _log_completion(
                model=model,
                prompt_tokens=prompt_tokens,
                completion_tokens=completion_tokens,
                cost_cents=cost_cents,
                cache_hit=cache_hit,
                cache_read_tokens=cache_read_tokens,
            )
            if attempt and usage and model in COST_PER_1K_TOKENS:
                rates = COST_PER_1K_TOKENS[model]
                cost_cents = math.ceil((prompt_tokens*rates["prompt"] + completion_tokens*rates["completion"]) / 10)
            cost_cents = await hosted_reservations.settle(attempt, tenant_id,
                None if attempt and (not usage or model not in COST_PER_1K_TOKENS) else cost_cents)
            route.append({"model": model, "outcome": "served"})
            system_text = next(
                (str(m.get("content", "")) for m in messages if m.get("role") == "system"),
                "",
            )
            receipt_id = emit_routing_receipt(
                tenant_id=tenant_id,
                requested_model=preferred_model,
                served_model=model,
                route=route,
                system_prompt=system_text,
                response_content=content or "",
                prompt_tokens=prompt_tokens,
                completion_tokens=completion_tokens,
                cost_cents=cost_cents,
                cache_hit=cache_hit,
                prompt_version=prompt_version,
            )
            return {
                "content": content,
                "model": model,
                "prompt_tokens": prompt_tokens,
                "completion_tokens": completion_tokens,
                "total_tokens": prompt_tokens + completion_tokens,
                "cost_cents": cost_cents,
                "cache_hit": cache_hit,
                "cache_read_tokens": cache_read_tokens,
                "receipt_id": receipt_id,
            }, model
        except FleetBudgetUnavailable:
            raise
        except Exception as e:
            logger.warning("Model %s failed: %s", model, e)
            route.append({"model": model, "outcome": "error", "error": type(e).__name__})
            last_error = e
            continue

    raise Exception(f"All models failed. Last error: {last_error}")


def _calculate_cost(model: str, prompt_tokens: int, completion_tokens: int) -> int:
    costs = COST_PER_1K_TOKENS.get(model)
    if costs is None:
        # The placeholder rate is far below every frontier model, so an
        # unpriced model bills at a fraction of reality and the tenant's
        # daily cap never trips. Cheap to add an entry, expensive to miss
        # one — say so out loud rather than under-billing in silence.
        logger.warning(
            "No COST_PER_1K_TOKENS entry for %s; billing at the placeholder rate. "
            "Per-tenant budget caps will under-count until an entry is added.",
            model,
        )
        costs = {"prompt": 0.001, "completion": 0.002}
    cost_dollars = (prompt_tokens / 1000 * costs["prompt"]) + (
        completion_tokens / 1000 * costs["completion"]
    )
    return int(cost_dollars * 100)


# ── ADR 0024: dual-model routing in front of the legacy chain ─────────────
#
# A route that knows its task passes a ``RoutingContext``; the router
# decides (flag + rollout stage + policy) and, when the decision applies,
# the orchestrator serves it through the self-hosted plane's pools with
# validation and bounded escalation. Every other case — flag off, shadow
# stage, a caller pinning another AIVO family, a fallback-eligible task the
# pools could not serve — runs the legacy chain below EXACTLY as before,
# and the decision (if any) is attached to the legacy receipt afterwards.
# A high-impact task the pools could not serve is NEVER downgraded here: it
# raises ``HighImpactReviewQueued`` for the route to answer safely.


def _decide(
    routing: RoutingContext | None, preferred_model: str | None, tenant_id: str | None
) -> RoutingDecision | None:
    if routing is None:
        return None
    from ..routing import flags

    if (
        preferred_model
        and is_aivo_model(preferred_model)
        and preferred_model not in (flags.default_model_id(), flags.advanced_model_id())
    ):
        # An explicit caller pin to another AIVO family is a contract, not a
        # routing question.
        return None
    return _route_decision(
        routing.signals,
        tenant_id=tenant_id,
        is_staff=routing.is_staff,
        is_synthetic=routing.is_synthetic,
    )


def _routed_result(outcome: RoutedOutcome, requested_model: str | None) -> dict:
    """The gateway's result shape for a served routed outcome. ``content`` is
    the learner-visible prose for the prose families (the route layer serves
    it exactly as it serves a legacy completion) and the validated JSON text
    for structured families (their routes parse it as before)."""
    from ..routing.templates import family_for_task

    family = family_for_task(outcome.decision.task_type)
    prose = family.learner_text(outcome.parsed)
    return {
        "content": prose if prose is not None else outcome.content,
        "model": outcome.model,
        "prompt_tokens": outcome.usage.get("prompt_tokens", 0),
        "completion_tokens": outcome.usage.get("completion_tokens", 0),
        "total_tokens": outcome.usage.get("prompt_tokens", 0)
        + outcome.usage.get("completion_tokens", 0),
        "cost_cents": 0,
        "cache_hit": False,
        "cache_read_tokens": 0,
        "self_hosted": True,
        "deployment_id": outcome.attribution.get("deploymentId"),
        "artifact_digest": outcome.attribution.get("artifactDigest"),
        "serving_stage": outcome.serving_stage,
        "receipt_id": outcome.receipt_id,
        "requested_model": requested_model,
        # ADR 0024 attribution for the route layer (never for a learner client).
        "served_pool": outcome.pool,
        "routing": outcome.decision.receipt_view(),
        "validation": outcome.validation.receipt_view() if outcome.validation else None,
        "quality_gate": outcome.quality_gate,
        "structured": (
            outcome.parsed.model_dump() if hasattr(outcome.parsed, "model_dump") else None
        ),
        "escalation": outcome.escalation_view(),
        # What the plane reported for this output: the bound deployment's
        # model version and the runtime's finish reason (None when absent).
        "model_version": outcome.attribution.get("modelVersion"),
        "finish_reason": outcome.finish_reason,
    }


def _attach_legacy_outcome(
    result: dict, decision: RoutingDecision, outcome: RoutedOutcome | None
) -> dict:
    served_pool = None if result.get("self_hosted") else "hosted-fallback"
    escalation = (
        outcome.escalation_view()
        if outcome is not None
        else {
            "attempts": [],
            "finalOutcome": "shadow" if decision.mode == "shadow" else "legacy",
            "retryCount": 0,
            "reviewQueued": False,
            "reviewId": None,
        }
    )
    attach_routing_outcome(
        result.get("receipt_id"),
        routing=decision.receipt_view(),
        served_pool=served_pool,
        escalation=escalation,
    )
    result["routing"] = decision.receipt_view()
    result["served_pool"] = served_pool
    result["escalation"] = escalation
    return result


async def _hosted_consent_denial(
    *,
    bridge_eligible: bool,
    routing: RoutingContext,
    tenant_id: str,
    hosted_allowed: bool | None,
) -> str | None:
    """The outcome code that refuses hosted egress for this request, or None.

    One place for the consent rule of both hosted paths, so the gateway can
    ask it before it abandons an owned generation as well as before it calls
    a vendor.

    Test bridge (Prompt T0 item 5): every request must carry ``learner_ref``
    and pass the per-learner third-party consent check, with NO bypass
    (``hosted_allowed=True`` never skips consent on the bridge).

    Legacy fallback (WS3 item 1): the same for any non-synthetic request; a
    ``hosted_allowed=True`` bypass is restricted to the explicit
    service-identity allow-list (empty by default) and is audit-logged.
    """
    from .third_party_ai_permission import has_third_party_ai_permission

    learner_ref = (routing.learner_ref or "").strip()
    if bridge_eligible:
        if not learner_ref:
            return "third_party_ai_learner_ref_missing"
        if not await has_third_party_ai_permission(tenant_id, learner_ref):
            return "third_party_ai_permission_missing"
        return None
    if routing.is_synthetic:
        return None
    if not learner_ref:
        return "third_party_ai_learner_ref_missing"
    if hosted_allowed is True:
        caller_service = (routing.caller_service or "").strip()
        if caller_service and caller_service in _hosted_bypass_service_identities():
            logger.info(
                json.dumps(
                    {
                        "event": "hosted_consent_bypass_authorized",
                        "service": caller_service,
                        "tenant_id": tenant_id,
                        "task_type": routing.signals.task_type,
                    }
                )
            )
            return None
        logger.warning(
            json.dumps(
                {
                    "event": "hosted_consent_bypass_denied",
                    "service": caller_service or "none",
                    "tenant_id": tenant_id,
                    "task_type": routing.signals.task_type,
                }
            )
        )
        return "third_party_ai_bypass_unauthorized"
    if not await has_third_party_ai_permission(tenant_id, learner_ref):
        return "third_party_ai_permission_missing"
    return None


async def generate_completion(
    system_prompt: str,
    user_prompt: str | list,
    temperature: float = 0.7,
    max_tokens: int = 2000,
    preferred_model: str | None = None,
    model_chain: list | None = None,
    tenant_id: str | None = None,
    response_format: dict | None = None,
    prompt_version: str | None = None,
    routing: RoutingContext | None = None,
    hosted_allowed: bool | None = None,
    *,
    _fallback_messages: list[dict] | None = None,
    hosted_response_format: dict | None = None,
    purpose: str | None = None,
) -> dict:
    """Owned inference first, then an explicitly enabled Anthropic fallback.

    False is a transfer veto; True cannot enable the operator flag and may only
    bypass the per-learner permission check when ``routing.caller_service`` is
    explicitly allow-listed in ``AIVO_HOSTED_BYPASS_SERVICE_IDENTITIES`` (empty
    by default, emitting a structured audit event). None delegates to operator
    policy. A task routing context is required for fallback eligibility;
    unclassified calls, lesson generation, and certification stay owned.

    ``response_format`` reaches the owned plane as its ``responseSchema`` (a
    JSON Schema). ``hosted_response_format``, when given, is what the hosted
    fallback is sent instead (a provider ``response_format`` object); absent,
    the fallback receives ``response_format`` as before.

    B8: the global AI kill switch refuses first, with the typed
    ``AiKillSwitchEngaged``; its outcome is never a fallback grant.
    """
    refuse_if_ai_killed(
        task_type=routing.signals.task_type if routing is not None else None,
        model=preferred_model,
    )
    chain = model_chain
    if preferred_model:
        if not is_aivo_model(preferred_model):
            raise SelfHostedUnavailable(
                attempted=[{"model": preferred_model, "outcome": "refused_hosted_entry"}]
            )
        chain = [preferred_model, *(model_chain or lesson_generation_model_chain())]
    hosted_entries = [m for m in chain or [] if not is_aivo_model(m)]
    if hosted_entries:
        raise SelfHostedUnavailable(
            task_type=routing.signals.task_type if routing is not None else None,
            attempted=[{"model": m, "outcome": "refused_hosted_entry"} for m in hosted_entries],
        )
    from ..routing import flags as routing_flags
    from ..routing.taxonomy import HIGH_IMPACT_TASKS

    bridge_cfg = test_bridge_config() if hosted_allowed is not False else None
    bridge_eligible = bool(
        bridge_cfg
        and routing is not None
        and bridge_cfg.allows(tenant_id)
        and isinstance(user_prompt, str)
    )

    config = anthropic_fallback_config(COST_PER_1K_TOKENS) if hosted_allowed is not False else None
    high_impact = routing is not None and (
        routing.signals.task_type in HIGH_IMPACT_TASKS or routing.signals.high_impact_iep
    )
    effective_purposes = (
        purpose,
        prompt_version,
        routing.signals.task_type if routing is not None else None,
    )
    purpose_excluded = bool(
        config is not None and any(config.is_purpose_excluded(p) for p in effective_purposes)
    )
    legacy_eligible = bool(
        config
        and routing is not None
        and config.allows(tenant_id, purpose=purpose)
        and not purpose_excluded
        and not high_impact
        and isinstance(user_prompt, str)
    )
    eligible = bridge_eligible or legacy_eligible

    # WS3 item 2: Short-circuit the owned plane BEFORE calling
    # generate_completion_self_hosted or entering the owned-first timeout when
    # every target owned model is already refused by a signed serving ceiling
    # for this request's trafficDataClass and stage.
    traffic_class = _traffic_data_class(routing)
    effective_chain = tuple(chain) if chain else lesson_generation_model_chain()
    configured_models = self_hosted_models()
    candidate_models = (
        tuple(m for m in effective_chain if m in configured_models)
        if configured_models
        else effective_chain
    )
    ceiling_refused = chain_refused_by_ceiling(
        candidate_models,
        traffic_data_class=traffic_class,
        stage=routing_flags.rollout_stage(),
    )

    task_type = routing.signals.task_type if routing is not None else None
    consent_denials: list[str | None] = []

    async def hosted_denial() -> str | None:
        """Why the backup may not serve this request, read at most once."""
        if not consent_denials:
            assert routing is not None and tenant_id is not None
            consent_denials.append(
                await _hosted_consent_denial(
                    bridge_eligible=bridge_eligible,
                    routing=routing,
                    tenant_id=tenant_id,
                    hosted_allowed=hosted_allowed,
                )
            )
        return consent_denials[0]

    attempted: list[dict]
    if ceiling_refused is not None and (eligible or not high_impact):
        if not eligible:
            raise SelfHostedUnavailable(
                task_type=task_type,
                attempted=ceiling_refused,
            )
        attempted = ceiling_refused
    else:
        owned = generate_completion_self_hosted(
            system_prompt,
            user_prompt,
            temperature=temperature,
            max_tokens=max_tokens,
            model_chain=chain,
            tenant_id=tenant_id,
            response_format=response_format,
            prompt_version=prompt_version,
            routing=routing,
            requested_model=preferred_model,
        )
        if not eligible:
            # No backup may serve this request, so the owned model is never
            # put on a clock here: its own deadlines are the only bound.
            return await owned
        # Serving plan A7: one owned-first timeout per surface. It decides
        # when the backup is CONSIDERED. If consent or listing then refuses
        # the backup, the owned generation is kept, never abandoned.
        surface, owned_timeout = owned_first_timeout_seconds(
            purpose=purpose, prompt_version=prompt_version, task_type=task_type
        )
        owned_task = asyncio.ensure_future(owned)
        try:
            try:
                async with asyncio.timeout(owned_timeout):
                    return await asyncio.shield(owned_task)
            except TimeoutError:
                if owned_task.done():
                    raise  # the owned call's own deadline, not ours
                denial = await hosted_denial()
                if denial is None and not owned_task.done():
                    record_owned_first_timeout(surface, "hosted_backup")
                    raise
                if denial is not None:
                    record_owned_first_timeout(surface, "owned_kept")
                    logger.info(
                        json.dumps(
                            {
                                "event": "owned_first_wait_extended",
                                "surface": surface,
                                "task_type": task_type,
                                "reason": denial,
                            }
                        )
                    )
                return await owned_task
        except TimeoutError:
            attempted = [{"outcome": "owned_timeout"}]
        except SelfHostedUnavailable as exc:
            if isinstance(exc, GeneratedOutputRejected):
                # A rejected single generation is never an egress grant.
                raise
            attempted = exc.attempted
            # Availability only: rejected media, safety breakers, validation
            # failures and malformed/explicit model requests are not egress grants.
            allowed_outcomes = {
                "skipped_self_hosted_unconfigured",
                "self_hosted_fell_back",
                "dual_model_unavailable",
                "dual_model_deadline",
            }
            if any(a.get("outcome") not in allowed_outcomes for a in attempted):
                raise
        finally:
            if not owned_task.done():
                owned_task.cancel()
                await asyncio.gather(owned_task, return_exceptions=True)

    assert tenant_id is not None and routing is not None
    assert isinstance(user_prompt, str)
    # Every hosted request passes the consent rule of its path first (Prompt
    # T0 item 5 for the bridge, WS3 item 1 for the legacy fallback).
    denial = await hosted_denial()
    if denial is not None:
        raise SelfHostedUnavailable(attempted=[*attempted, {"outcome": denial}])

    hosted_user_prompt = _minimize_prompt_for_hosted_egress(user_prompt)

    if bridge_eligible:
        assert bridge_cfg is not None
        return await _anthropic_test_bridge_completion(
            config=bridge_cfg,
            system_prompt=system_prompt,
            user_prompt=hosted_user_prompt,
            messages=_fallback_messages,
            max_tokens=max_tokens,
            tenant_id=tenant_id,
            response_format=(
                hosted_response_format if hosted_response_format is not None else response_format
            ),
            prompt_version=prompt_version,
            routing=routing,
            requested_model=preferred_model,
            purpose=purpose,
            attempted=attempted,
        )

    assert config is not None
    return await _anthropic_fallback_completion(
        config=config,
        system_prompt=system_prompt,
        user_prompt=hosted_user_prompt,
        messages=_fallback_messages,
        max_tokens=max_tokens,
        tenant_id=tenant_id,
        response_format=(
            hosted_response_format if hosted_response_format is not None else response_format
        ),
        prompt_version=prompt_version,
        routing=routing,
        requested_model=preferred_model,
        attempted=attempted,
    )


def _minimize_prompt_for_hosted_egress(user_prompt: str) -> str:
    """BE-12: Remove free-text adult-written IEP goal statements before a prompt
    leaves AIVO's owned boundary to a hosted vendor (Anthropic test bridge or
    legacy fallback). Structured supports, reading load, accommodations, goal
    domains, and aligned-goal counts remain intact; owned self-hosted inference
    still receives the full de-identified goal summary."""
    from .lesson_shell_activities import GOAL_DATA_CLOSE, GOAL_DATA_OPEN

    if GOAL_DATA_OPEN not in user_prompt and GOAL_DATA_CLOSE not in user_prompt:
        return user_prompt

    lines = user_prompt.splitlines()
    out: list[str] = []
    skipping_block = False
    for line in lines:
        stripped = line.strip()
        if not skipping_block and stripped.startswith("- Individual goal context ("):
            skipping_block = True
            continue
        if not skipping_block and GOAL_DATA_OPEN in line:
            skipping_block = True
            continue
        if skipping_block:
            if GOAL_DATA_CLOSE in line:
                skipping_block = False
            continue
        out.append(line)
    return "\n".join(out)


def _provider_string(value: Any) -> str | None:
    """A provider-reported identifier as a plain, bounded string, or None."""
    if not isinstance(value, str):
        return None
    text = value.strip()
    return text[:512] if text else None


def _rejection_feedback(
    report: Any, ctx: Any, content: str, schema_ok: bool, finish_reason: str | None
) -> str:
    """Code-owned reasons a provider reply was withheld, for the retry prompt.

    Stage names/codes and reply-contract field errors only; the rejected
    content itself is never echoed back.
    """
    reasons: list[str] = []
    for stage in report.failures:
        if stage.stage == "schema" and ctx.response_validator is not None:
            try:
                _, errors = ctx.response_validator(content)
            except Exception:  # feedback is best-effort; the reply stays withheld
                errors = []
            if errors:
                reasons.append("reply contract: " + "; ".join(str(e) for e in errors))
                continue
        reasons.append(f"{stage.stage}: {stage.code}")
    if not schema_ok:
        reasons.append("reply was not valid JSON for the requested format")
    if finish_reason in {"length", "max_tokens"}:
        reasons.append("reply was cut off at the token limit; keep it shorter")
    return " | ".join(reasons)[:800]


async def _anthropic_fallback_completion(
    *,
    config: AnthropicFallbackConfig,
    system_prompt: str,
    user_prompt: str,
    messages: list[dict] | None,
    max_tokens: int,
    tenant_id: str,
    response_format: dict | None,
    prompt_version: str | None,
    routing: RoutingContext | None,
    requested_model: str | None,
    attempted: list[dict],
) -> dict:
    """One bounded vendor call. Never invokes the legacy multi-vendor chain."""
    from ..routing.policy import validation_requirements
    from ..routing.validation import ValidationContext, validate_output
    from .moderation_client import is_model_disabled
    from .quality_gate import PII_PATTERNS

    # B8: re-checked here so no path reaches the vendor while the switch is on.
    refuse_if_ai_killed(
        task_type=routing.signals.task_type if routing is not None else None,
        model=config.model,
    )
    require_tenant_budget(tenant_id, purpose="anthropic_fallback")
    await get_ledger().check(tenant_id)
    if is_model_disabled(config.model):
        raise SelfHostedUnavailable(
            attempted=[*attempted, {"model": config.model, "outcome": "skipped_breaker"}]
        )
    outbound = (
        messages
        if messages is not None
        else [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ]
    )
    # Reuse the platform's known direct-identifier patterns before egress.
    # Do not silently rewrite learner context or send detected identifiers.
    # Non-string content (image/document blocks) is refused here too (LJ-D4).
    if any(
        not isinstance(m.get("content"), str)
        or any(re.search(pattern, m["content"]) for pattern in PII_PATTERNS.values())
        for m in outbound
    ):
        raise SelfHostedUnavailable(attempted=[*attempted, {"outcome": "input_transfer_blocked"}])
    effort = _fallback_effort(routing, response_format)
    effective_max_tokens = _fallback_max_tokens(max_tokens, effort)
    try:
        # Official SDK request shape (A2): adaptive thinking, output_config
        # effort/format, server-side fallbacks; no temperature/top_p/top_k/prefill.
        request = build_messages_kwargs(
            model=config.model,
            effort=effort,
            system_prompt=system_prompt if messages is None else "",
            user_prompt=user_prompt,
            messages=messages,
            max_tokens=effective_max_tokens,
            response_format=response_format,
        )
    except TestBridgeDegraded:
        raise SelfHostedUnavailable(
            attempted=[*attempted, {"outcome": "input_transfer_blocked"}]
        ) from None
    attempt = await hosted_reservations.reserve(tenant_id, {**request, "model": config.model})
    try:
        async with asyncio.timeout(config.provider_timeout):
            response = await _anthropic_fallback_messages(
                timeout=config.provider_timeout,
                **request,
            )
    except Exception as exc:
        # SDK exception text may contain request data or credentials.
        logger.warning("anthropic_fallback_failed error_type=%s", type(exc).__name__)
        raise AnthropicFallbackUnavailable(
            attempted=[*attempted, {"model": config.model, "outcome": "anthropic_unavailable"}]
        ) from None

    finish_reason = getattr(response, "stop_reason", None)
    # stop_reason is checked BEFORE any content is read: a refusal's partial
    # content is never validated, logged or returned.
    if finish_reason == "refusal":
        logger.warning(
            "anthropic_fallback_refusal category=%s", refusal_category(response) or "unknown"
        )
        content = ""
    else:
        content = extract_message_text(response)
    usage = getattr(response, "usage", None)
    # Missing usage is charged at a conservative request ceiling rather than
    # silently allowing free calls.
    if usage is not None:
        prompt_tokens = (
            _usage_field(usage, "input_tokens")
            + _usage_field(usage, "cache_read_input_tokens")
            + _usage_field(usage, "cache_creation_input_tokens")
        )
        completion_tokens = _usage_field(usage, "output_tokens")
        cost_cents = _fallback_cost_cents(usage, config.model)
    else:
        prompt_tokens = sum(len(str(m.get("content", "")).encode("utf-8")) for m in outbound)
        completion_tokens = effective_max_tokens
        costs = COST_PER_1K_TOKENS[config.model]
        cost_cents = math.ceil(
            (prompt_tokens * costs["prompt"] + completion_tokens * costs["completion"]) / 10
        )
    cache_read_tokens = _usage_field(usage, "cache_read_input_tokens") if usage is not None else 0
    cost_cents = await hosted_reservations.settle(attempt, tenant_id, None if attempt and not usage else cost_cents)

    ctx = ValidationContext(
        task_type=routing.signals.task_type if routing else "tutor_conversation",
        requirements=validation_requirements(routing.signals)
        if routing
        else [
            "schema",
            "policy",
            "age_appropriateness",
            "hallucination_indicators",
            "safety_escalation",
            "pii",
        ],
        tenant_id=tenant_id,
        model_used=config.model,
    )
    if routing:
        signals = routing.signals.normalized()
        ctx.delivery_level, ctx.functioning_level = (
            routing.delivery_level,
            signals.functioning_level,
        )
        ctx.grade_band, ctx.subject, ctx.tutor_key = (
            signals.grade_band,
            signals.subject,
            signals.tutor_key,
        )
        ctx.curriculum_refs, ctx.retrieval_reference_ids = (
            routing.curriculum_refs,
            routing.retrieval_reference_ids,
        )
        ctx.math_checks, ctx.expected_answer = list(routing.math_checks), routing.expected_answer
        ctx.response_validator = routing.response_validator
        ctx.accessibility_needs = signals.accessibility_needs
        ctx.sensory_profile, ctx.accommodations, ctx.access_plan = (
            routing.sensory_profile,
            routing.accommodations,
            routing.access_plan,
        )
        ctx.learner_id, ctx.session_id, ctx.tutor_sku = (
            routing.learner_ref,
            routing.session_id,
            routing.tutor_sku,
        )
    report = validate_output(content, ctx)
    schema_ok = True
    if response_format and finish_reason != "refusal":
        try:
            import jsonschema

            parsed = json.loads(content)
            if response_format.get("type") == "json_schema":
                jsonschema.validate(parsed, response_format["json_schema"]["schema"])
        except (ValueError, KeyError, jsonschema.ValidationError, jsonschema.SchemaError):
            schema_ok = False
    served = (
        finish_reason in {"end_turn", "stop_sequence"}
        and report.verdict == "pass"
        and schema_ok
    )
    route = [
        *attempted,
        {"model": config.model, "outcome": "served" if served else "anthropic_validation_failed"},
    ]
    receipt_id = emit_routing_receipt(
        tenant_id=tenant_id,
        requested_model=requested_model,
        served_model=config.model,
        route=route,
        system_prompt=system_prompt,
        response_content=content,
        prompt_tokens=prompt_tokens,
        completion_tokens=completion_tokens,
        cost_cents=cost_cents,
        cache_hit=False,
        prompt_version=prompt_version,
        served_pool="hosted-fallback",
        validation=report.receipt_view(),
    )
    if not served:
        raise AnthropicOutputRejected(
            attempted=route,
            model=config.model,
            prompt_tokens=prompt_tokens,
            completion_tokens=completion_tokens,
            retryable=finish_reason not in {"refusal", "content_filter"},
            feedback=_rejection_feedback(report, ctx, content, schema_ok, finish_reason),
            finish_reason=str(finish_reason) if finish_reason is not None else None,
            failed_stages=[s.receipt_view() for s in report.failures],
            receipt_id=receipt_id,
            model_version=_provider_string(getattr(response, "model", None)),
            provider_request_id=_provider_string(getattr(response, "id", None)),
        )
    return {
        "content": content,
        "model": config.model,
        "self_hosted": False,
        "served_pool": "hosted-fallback",
        "provider": "anthropic",
        # What the provider itself reported for this response: its model
        # string, its response id and its finish reason (None when absent).
        "model_version": _provider_string(getattr(response, "model", None)),
        "provider_request_id": _provider_string(getattr(response, "id", None)),
        "finish_reason": str(finish_reason) if finish_reason is not None else None,
        "prompt_tokens": prompt_tokens,
        "completion_tokens": completion_tokens,
        "total_tokens": prompt_tokens + completion_tokens,
        "cost_cents": cost_cents,
        "cache_hit": False,
        "cache_read_tokens": cache_read_tokens,
        "receipt_id": receipt_id,
        "requested_model": requested_model,
        "validation": report.receipt_view(),
        "quality_gate": report.quality_gate,
    }


async def _anthropic_test_bridge_completion(
    *,
    config: TestBridgeConfig,
    system_prompt: str,
    user_prompt: str,
    messages: list[dict] | None,
    max_tokens: int,
    tenant_id: str,
    response_format: dict | None,
    prompt_version: str | None,
    routing: RoutingContext | None,
    requested_model: str | None,
    purpose: str | None,
    attempted: list[dict],
) -> dict:
    """Interim Anthropic test bridge completion (Prompt T0 / D7).

    Uses the official ``anthropic`` Python SDK Messages API via
    ``anthropic_test_bridge.invoke_test_bridge``, never LiteLLM. Every
    response carries ``provider="anthropic"``, ``model=<id>``, and
    ``served_by="test_bridge"``.
    """
    from ..routing.policy import validation_requirements
    from ..routing.validation import ValidationContext, validate_output
    from .moderation_client import is_model_disabled
    from .quality_gate import PII_PATTERNS

    role = resolve_bridge_role(
        purpose=purpose,
        prompt_version=prompt_version,
        task_type=routing.signals.task_type if routing is not None else None,
    )
    model = config.model_for_role(role)
    refuse_if_ai_killed(
        task_type=routing.signals.task_type if routing is not None else None,
        model=model,
    )
    require_tenant_budget(tenant_id, purpose=f"test_bridge.{role}")
    await get_ledger().check(tenant_id)
    if is_model_disabled(model):
        raise SelfHostedUnavailable(
            attempted=[*attempted, {"model": model, "outcome": "skipped_breaker"}]
        )

    msgs_to_check = (
        messages
        if messages is not None
        else [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ]
    )
    if any(
        not isinstance(m.get("content"), str)
        or any(re.search(pattern, m["content"]) for pattern in PII_PATTERNS.values())
        for m in msgs_to_check
    ):
        raise SelfHostedUnavailable(attempted=[*attempted, {"outcome": "input_transfer_blocked"}])

    try:
        bridge_res = await invoke_test_bridge(
            config=config,
            tenant_id=tenant_id,
            role=role,
            system_prompt=system_prompt,
            user_prompt=user_prompt,
            messages=messages,
            max_tokens=max_tokens,
            response_format=response_format,
        )
    except TestBridgeDegraded as exc:
        raise SelfHostedUnavailable(
            attempted=[*attempted, {"model": model, "outcome": exc.reason}]
        ) from None
    except TestBridgeRefusal as exc:
        refusal_cost_cents = int(getattr(exc, "cost_cents", 0) or 0)
        if refusal_cost_cents > 0:
            await get_ledger().record(tenant_id, refusal_cost_cents)
        route = [*attempted, {"model": model, "outcome": "test_bridge_refused"}]
        receipt_id = emit_routing_receipt(
            tenant_id=tenant_id,
            requested_model=requested_model,
            served_model=model,
            route=route,
            system_prompt=system_prompt,
            response_content="",
            prompt_tokens=0,
            completion_tokens=0,
            cost_cents=refusal_cost_cents,
            cache_hit=False,
            prompt_version=prompt_version,
            served_pool="hosted-fallback",
        )
        raise AnthropicOutputRejected(
            attempted=route,
            model=model,
            prompt_tokens=0,
            completion_tokens=0,
            retryable=False,
            feedback=f"test_bridge_refusal:{exc.category}",
            finish_reason="refusal",
            failed_stages=[],
            receipt_id=receipt_id,
            model_version=model,
            provider_request_id=exc.request_id,
        ) from None
    except TestBridgeBudgetUnavailable:
        # D-21: the fleet daily cap could not be read; refuse (retryable) rather than spend.
        raise AnthropicFallbackUnavailable(
            attempted=[
                *attempted,
                {"model": model, "outcome": "test_bridge_fleet_budget_unavailable"},
            ]
        ) from None
    except TestBridgeUnavailable:
        raise AnthropicFallbackUnavailable(
            attempted=[*attempted, {"model": model, "outcome": "test_bridge_unavailable"}]
        ) from None

    content = bridge_res["content"]
    prompt_tokens = int(bridge_res["prompt_tokens"])
    completion_tokens = int(bridge_res["completion_tokens"])
    cost_cents = int(bridge_res["cost_cents"])
    await get_ledger().record(tenant_id, cost_cents)

    ctx = ValidationContext(
        task_type=routing.signals.task_type if routing else "tutor_conversation",
        requirements=validation_requirements(routing.signals)
        if routing
        else [
            "schema",
            "policy",
            "age_appropriateness",
            "hallucination_indicators",
            "safety_escalation",
            "pii",
        ],
        tenant_id=tenant_id,
        model_used=model,
    )
    if routing:
        signals = routing.signals.normalized()
        ctx.delivery_level, ctx.functioning_level = (
            routing.delivery_level,
            signals.functioning_level,
        )
        ctx.grade_band, ctx.subject, ctx.tutor_key = (
            signals.grade_band,
            signals.subject,
            signals.tutor_key,
        )
        ctx.curriculum_refs, ctx.retrieval_reference_ids = (
            routing.curriculum_refs,
            routing.retrieval_reference_ids,
        )
        ctx.math_checks, ctx.expected_answer = list(routing.math_checks), routing.expected_answer
        ctx.response_validator = routing.response_validator
        ctx.accessibility_needs = signals.accessibility_needs
        ctx.sensory_profile, ctx.accommodations, ctx.access_plan = (
            routing.sensory_profile,
            routing.accommodations,
            routing.access_plan,
        )
        ctx.learner_id, ctx.session_id, ctx.tutor_sku = (
            routing.learner_ref,
            routing.session_id,
            routing.tutor_sku,
        )
    report = validate_output(content, ctx)
    schema_ok = True
    if response_format:
        try:
            import jsonschema

            parsed = json.loads(content)
            if response_format.get("type") == "json_schema":
                schema_obj = (
                    response_format["json_schema"]["schema"]
                    if isinstance(response_format.get("json_schema"), dict)
                    else response_format.get("schema")
                )
                if schema_obj:
                    jsonschema.validate(parsed, schema_obj)
        except (ValueError, KeyError, jsonschema.ValidationError, jsonschema.SchemaError):
            schema_ok = False

    finish_reason = bridge_res.get("finish_reason")
    served = (
        report.verdict == "pass"
        and schema_ok
        and finish_reason not in {"length", "max_tokens", "refusal", "content_filter"}
    )
    route = [
        *attempted,
        {
            "model": model,
            "served_by": SERVED_BY_TEST_BRIDGE,
            "outcome": "served" if served else "test_bridge_validation_failed",
        },
    ]
    receipt_id = emit_routing_receipt(
        tenant_id=tenant_id,
        requested_model=requested_model,
        served_model=model,
        route=route,
        system_prompt=system_prompt,
        response_content=content,
        prompt_tokens=prompt_tokens,
        completion_tokens=completion_tokens,
        cost_cents=cost_cents,
        cache_hit=bool(bridge_res.get("cache_hit")),
        prompt_version=prompt_version,
        served_pool="hosted-fallback",
        validation=report.receipt_view(),
    )
    if not served:
        raise AnthropicOutputRejected(
            attempted=route,
            model=model,
            prompt_tokens=prompt_tokens,
            completion_tokens=completion_tokens,
            retryable=finish_reason not in {"refusal", "content_filter"},
            feedback=_rejection_feedback(report, ctx, content, schema_ok, finish_reason),
            finish_reason=str(finish_reason) if finish_reason is not None else None,
            failed_stages=[s.receipt_view() for s in report.failures],
            receipt_id=receipt_id,
            model_version=_provider_string(bridge_res.get("model_version")),
            provider_request_id=_provider_string(bridge_res.get("provider_request_id")),
        )
    return {
        "content": content,
        "model": model,
        "self_hosted": False,
        "served_pool": "hosted-fallback",
        "provider": "anthropic",
        "served_by": SERVED_BY_TEST_BRIDGE,
        "bridge_role": role,
        "model_version": _provider_string(bridge_res.get("model_version")),
        "provider_request_id": _provider_string(bridge_res.get("provider_request_id")),
        "finish_reason": str(finish_reason) if finish_reason is not None else None,
        "prompt_tokens": prompt_tokens,
        "completion_tokens": completion_tokens,
        "total_tokens": prompt_tokens + completion_tokens,
        "cost_cents": cost_cents,
        "latency_ms": bridge_res.get("latency_ms"),
        "cache_hit": bool(bridge_res.get("cache_hit")),
        "cache_read_tokens": int(bridge_res.get("cache_read_tokens") or 0),
        "receipt_id": receipt_id,
        "requested_model": requested_model,
        "validation": report.receipt_view(),
        "quality_gate": report.quality_gate,
    }


async def generate_completion_self_hosted(
    system_prompt: str,
    user_prompt: str | list,
    temperature: float = 0.7,
    max_tokens: int = 2000,
    model_chain: list | None = None,
    tenant_id: str | None = None,
    response_format: dict | None = None,
    prompt_version: str | None = None,
    routing: RoutingContext | None = None,
    requested_model: str | None = None,
) -> dict:
    """Generate one completion that may NEVER reach a hosted vendor (BX03:
    lesson / practice content generation).

    Order: the routed AIVO pools first (ADR 0024 — they carry the
    complexity-based escalation between aivo-educore / aivo-tutor /
    aivo-reasoner), then the validated lesson-generation ladder straight
    against the self-hosted plane. There is no hosted cascade behind this
    function: when nothing self-hosted serves, it raises the typed
    ``SelfHostedUnavailable`` (routes answer a retryable 503), and a plane
    guardrail refusal stays terminal exactly as on the legacy path (C11).

    This differs from ``hosted_allowed=False`` on ``generate_completion``
    (the learner-permission transfer gate, which refuses the moment the
    routed pools cannot serve): here the AIVO-only ladder is still honestly
    tried — the request is allowed to run, just never on a vendor.
    """
    refuse_if_ai_killed(
        task_type=routing.signals.task_type if routing is not None else None,
        model=requested_model,
    )  # B8
    traffic_class = _traffic_data_class(routing)
    chain = tuple(model_chain) if model_chain else lesson_generation_model_chain()
    hosted_entries = [m for m in chain if not is_aivo_model(m)]
    if hosted_entries:
        # Defense in depth behind the boot guard (main.py refuses to boot on
        # a hosted entry): a chain mutated at runtime still never reaches a
        # vendor SDK from here.
        raise SelfHostedUnavailable(
            task_type=routing.signals.task_type if routing is not None else None,
            attempted=[{"model": m, "outcome": "refused_hosted_entry"} for m in hosted_entries],
        )

    decision = _decide(routing, requested_model, tenant_id)
    outcome: RoutedOutcome | None = None
    if routing is not None and decision is not None and decision.applies:
        outcome = await run_routed(
            ctx=routing,
            decision=decision,
            system_prompt=system_prompt,
            turns=[],
            user_prompt=user_prompt,
            temperature=temperature,
            tenant_id=tenant_id,
            requested_model=None,
            invoke=_declaring_pool_invoke(traffic_class),
        )
        if outcome.status == "served":
            return _routed_result(outcome, None)
        if outcome.generation_rejected:
            # The caller owns the repair (``single_generation``): the one
            # output this request may produce was rejected, so neither the
            # ladder below nor a hosted fallback runs a second generation.
            raise GeneratedOutputRejected(
                task_type=decision.task_type,
                attempted=outcome.route_entries(),
                model=outcome.rejected_model,
                failed_stages=(
                    [s.receipt_view() for s in outcome.validation.failures]
                    if outcome.validation
                    else []
                ),
                finish_reason=outcome.finish_reason,
                receipt_id=outcome.receipt_id,
                model_version=outcome.rejected_model_version,
            )
        if decision.high_impact:
            raise HighImpactReviewQueued(
                task_type=decision.task_type,
                review_id=outcome.review_id,
                reason_codes=[*decision.reason_codes, *outcome.escalation_codes],
            )

    # Plane-only ladder — same per-model semantics as the legacy loop's
    # self-hosted branch (breaker skip, no media contract, terminal refusal
    # is terminal), minus the one thing this function exists to remove: the
    # hosted cascade behind it.
    _preflight_tenant_budget(tenant_id, purpose="llm_gateway.generate_completion_self_hosted")
    if tenant_id:
        await get_ledger().check(tenant_id)
    try:
        from .moderation_client import is_model_disabled
    except Exception:

        def is_model_disabled(_m: str) -> bool:  # type: ignore
            return False

    route: list[dict] = list(outcome.route_entries()) if outcome is not None else []
    for model in chain:
        if is_model_disabled(model):
            logger.warning("Skipping model %s (disabled by safety circuit breaker)", model)
            route.append({"model": model, "outcome": "skipped_breaker"})
            continue
        if not should_try_self_hosted(model, tenant_id):
            route.append({"model": model, "outcome": "skipped_self_hosted_unconfigured"})
            continue
        if isinstance(user_prompt, list):
            # Vision content-parts: the plane path has no media contract —
            # and there is no hosted vision cascade here by design.
            route.append({"model": model, "outcome": "self_hosted_skipped_media"})
            continue
        plane_payload: dict = {
            "prompt": _render_legacy_plane_prompt(
                system_prompt, [{"role": "user", "content": user_prompt}]
            ),
            "maxNewTokens": max_tokens,
            "temperature": temperature,
        }
        if response_format is not None:
            plane_payload["responseSchema"] = response_format
        self_hosted = await _declaring_invoke(traffic_class)(
            model, plane_payload, tenant_id=tenant_id
        )
        result: dict | None = None
        if self_hosted is not None and self_hosted.get("terminalRefusal"):
            # C11: a guardrail refusal is terminal — served as the refusal.
            result = _terminal_refusal_result(
                model,
                self_hosted,
                route=route,
                tenant_id=tenant_id,
                preferred_model=None,
                system_prompt=system_prompt,
                prompt_version=prompt_version,
            )
        elif self_hosted is not None:
            route.append({"model": model, "outcome": "served_self_hosted"})
            plane_output = self_hosted.get("output")
            finish_reason = (
                plane_output.get("finishReason") if isinstance(plane_output, dict) else None
            )
            content, _usage = extract_text(plane_output)
            result = {
                "content": content,
                "model": model,
                "prompt_tokens": 0,
                "completion_tokens": 0,
                "total_tokens": 0,
                "cost_cents": 0,
                "cache_hit": False,
                "cache_read_tokens": 0,
                "self_hosted": True,
                "deployment_id": self_hosted.get("deploymentId"),
                "artifact_digest": self_hosted.get("artifactDigest"),
                "serving_stage": self_hosted.get("stage"),
                # What the plane reported for this output: the bound
                # deployment's model version and the runtime's finish reason.
                "model_version": _provider_string(self_hosted.get("modelVersion")),
                "finish_reason": str(finish_reason) if finish_reason is not None else None,
                "receipt_id": emit_routing_receipt(
                    tenant_id=tenant_id,
                    requested_model=None,
                    served_model=model,
                    route=route,
                    system_prompt=system_prompt,
                    response_content=content,
                    prompt_tokens=0,
                    completion_tokens=0,
                    cost_cents=0,
                    cache_hit=False,
                    prompt_version=prompt_version,
                ),
            }
        if result is not None:
            # Same as generate_completion's legacy tail: a shadow decision, or
            # an active one whose pools could not serve, completes the ladder's
            # receipt (ADR 0024 decision, served_pool, escalation), so receipt
            # comparison keeps the traffic the ladder served or refused.
            if decision is not None and decision.mode != "off":
                _attach_legacy_outcome(result, decision, outcome)
            return result
        route.append(_fell_back_entry(model))

    raise SelfHostedUnavailable(
        task_type=routing.signals.task_type if routing is not None else None,
        attempted=route,
    )


async def generate_chat_completion(
    messages: list[dict],
    temperature: float = 0.7,
    max_tokens: int = 2000,
    preferred_model: str | None = None,
    tenant_id: str | None = None,
    prompt_version: str | None = None,
    routing: RoutingContext | None = None,
    hosted_allowed: bool | None = None,
    *,
    purpose: str | None = None,
):
    """Text chat with owned-first, operator-controlled fallback."""
    refuse_if_ai_killed(
        task_type=routing.signals.task_type if routing is not None else None,
        model=preferred_model,
    )  # B8
    system_text = "\n".join(
        str(m.get("content", "")) for m in messages if m.get("role") == "system"
    )
    turns = [m for m in messages if m.get("role") != "system"]
    if any(isinstance(m.get("content"), list) for m in turns):
        # Content parts (vision/media): the plane has no media contract and
        # there is no vendor cascade behind it — refuse, never serve a
        # stringified parts list as the prompt.
        raise SelfHostedUnavailable(
            attempted=[{"model": preferred_model or "", "outcome": "self_hosted_skipped_media"}]
        )
    result = await generate_completion(
        system_text,
        _render_legacy_plane_prompt("", turns),
        temperature=temperature,
        max_tokens=max_tokens,
        preferred_model=preferred_model,
        tenant_id=tenant_id,
        prompt_version=prompt_version,
        routing=routing,
        hosted_allowed=hosted_allowed,
        _fallback_messages=messages,
        purpose=purpose,
    )
    return result, result["model"]
