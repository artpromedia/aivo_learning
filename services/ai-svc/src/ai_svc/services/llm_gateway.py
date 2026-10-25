import json
import logging
import os

import litellm

from ..routing.errors import HighImpactReviewQueued, ThirdPartyTransferNotPermitted
from ..routing.orchestrator import RoutedOutcome, RoutingContext, run_routed
from ..routing.redaction import extract_text
from ..routing.router import route as _route_decision
from ..routing.taxonomy import RoutingDecision
from . import grounding_client
from .ai_errors import (
    AiUnsupportedScope,
    HostedProviderForbidden,
    ProcessorUnavailable,
    SelfHostedUnavailable,
)
from .budget_caps import TenantBudgetRequired, get_ledger, require_tenant_budget
from .inference_policy import (
    SERVING_MODEL_ID,
    ai_killed,
    resolve_serving_model,
    self_hosted_only,
    vision_model,
)
from .learner_ai_context import LearnerAIContext, current_learner_context, wire_grade_band
from .routing_receipts import attach_routing_outcome, emit_routing_receipt
from .self_hosted_route import (
    default_self_hosted_model,
    invoke_self_hosted_strict,
    is_aivo_model,
    should_try_self_hosted,
    try_self_hosted,
)

logger = logging.getLogger("ai-svc.llm_gateway")

__all__ = [
    "COST_PER_1K_TOKENS",
    "HOSTED_MODEL_PRIORITY",
    "HOSTED_VISION_MODEL_PRIORITY",
    "MODEL_PRIORITY",
    "VISION_MODEL_PRIORITY",
    "TenantBudgetRequired",
    "generate_chat_completion",
    "generate_completion",
    "model_priority",
    "require_tenant_budget",
    "vision_model_priority",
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


#: B08: the production chain is the self-hosted serving model only. The
#: hosted chains below are reachable solely in ``hybrid`` mode, which is
#: honoured on local developer machines (AIVO_ENV=local) and nowhere else.
MODEL_PRIORITY = [SERVING_MODEL_ID]

HOSTED_MODEL_PRIORITY = [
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
    "anthropic/claude-opus-5",
    "anthropic/claude-opus-4-8",
    "anthropic/claude-opus-4-7",
}

# Models where adaptive thinking is ON when `thinking` is unset. Opus 5
# flipped this default; Opus 4.8 and 4.7 still run without thinking when the
# parameter is omitted. See `_thinking_config` for why we don't inherit it.
MODELS_THINKING_ON_BY_DEFAULT = {
    "anthropic/claude-opus-5",
}

# USD per 1K tokens. These feed the per-tenant daily budget ledger, so an
# entry that is too low lets a tenant overspend before the cap trips — the
# failure mode that matters. Published rates are per MILLION tokens: divide
# by 1000 (Opus $5/$25 per MTok → 0.005/0.025 per 1K).
COST_PER_1K_TOKENS = {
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
    """
    if model not in MODELS_THINKING_ON_BY_DEFAULT:
        return None
    if os.getenv("AIVO_LLM_THINKING", "").strip().lower() == "adaptive":
        return {"type": "adaptive"}
    # `disabled` is accepted only at effort `high` or below. This gateway
    # never sets output_config.effort, so the default (`high`) applies. If an
    # effort of `xhigh`/`max` is ever introduced, this must become adaptive.
    return {"type": "disabled"}


VISION_MODEL_PRIORITY = [SERVING_MODEL_ID]

HOSTED_VISION_MODEL_PRIORITY = [
    "anthropic/claude-sonnet-4-6",
    "gemini/gemini-3.0-pro",
    "openai/gpt-5.5",
]


def model_priority() -> list[str]:
    """The text chain for the effective inference mode."""
    return list(MODEL_PRIORITY if self_hosted_only() else HOSTED_MODEL_PRIORITY)


def vision_model_priority() -> list[str]:
    """The vision chain for the effective inference mode."""
    return list(VISION_MODEL_PRIORITY if self_hosted_only() else HOSTED_VISION_MODEL_PRIORITY)


async def _invoke_litellm(**kwargs):
    """The ONE LiteLLM completion call site. In ``self_hosted_only`` mode a
    non-``aivo-*`` id here is a programming error and nothing is sent."""
    model = str(kwargs.get("model") or "")
    if self_hosted_only() and not is_aivo_model(model):
        logger.error(json.dumps({"event": "hosted_provider_forbidden", "model": model}))
        raise HostedProviderForbidden(model)
    return await litellm.acompletion(**kwargs)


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
    _preflight_tenant_budget(tenant_id, purpose="llm_gateway.generate_completion")
    if tenant_id:
        await get_ledger().check(tenant_id)

    if model_chain:
        models_to_try = list(model_chain)
    elif preferred_model:
        models_to_try = [preferred_model] + [m for m in HOSTED_MODEL_PRIORITY if m != preferred_model]
    else:
        models_to_try = list(HOSTED_MODEL_PRIORITY)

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
            route.append({"model": model, "outcome": "self_hosted_fell_back"})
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
            response = await _invoke_litellm(**kwargs)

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
            if tenant_id and cost_cents > 0:
                await get_ledger().record(tenant_id, cost_cents)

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
    # Per-tenant daily budget cap (§5 ai-svc cost/reliability).
    _preflight_tenant_budget(tenant_id, purpose="llm_gateway.generate_chat_completion")
    if tenant_id:
        await get_ledger().check(tenant_id)

    # Dedupe the preferred model so it is not double-tried when it is already
    # in MODEL_PRIORITY (matches generate_completion's chain construction).
    models_to_try = (
        [preferred_model] + [m for m in HOSTED_MODEL_PRIORITY if m != preferred_model]
        if preferred_model
        else list(HOSTED_MODEL_PRIORITY)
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
            route.append({"model": model, "outcome": "self_hosted_fell_back"})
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
            response = await _invoke_litellm(**chat_kwargs)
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
            if tenant_id and cost_cents > 0:
                await get_ledger().record(tenant_id, cost_cents)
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
#
# B08: in ``self_hosted_only`` mode none of that runs. The dual-model ladder
# needs an advanced pool, and aivo-reasoner is approved for adaptation only,
# so every request is served by the one serving model through
# ``_serve_self_hosted_only`` below, or ends in a typed outcome.


def _split_media(turns: list[dict]) -> tuple[list[dict], list[str]]:
    """Text-only turns plus any image URLs found in content parts."""
    images: list[str] = []
    out: list[dict] = []
    for turn in turns:
        content = turn.get("content", "")
        if isinstance(content, str):
            out.append(turn)
            continue
        texts: list[str] = []
        for part in content or []:
            if not isinstance(part, dict):
                continue
            if part.get("type") == "text":
                texts.append(str(part.get("text") or ""))
            elif part.get("type") == "image_url":
                url = (part.get("image_url") or {}).get("url")
                if url:
                    images.append(str(url))
        out.append({**turn, "content": "\n".join(texts)})
    return out, images


def _curriculum_scope(ctx: LearnerAIContext, routing: RoutingContext | None) -> dict[str, str]:
    """The learner context's scope, gaps filled from the route's signals."""
    signals = routing.signals if routing is not None else None
    subject = ctx.subject or (signals.subject if signals is not None else None)
    grade_band = ctx.grade_band or (
        wire_grade_band(signals.grade_band) if signals is not None else None
    )
    language = ctx.language
    if not language and signals is not None and signals.locale:
        language = str(signals.locale).split("-")[0].lower()
    from dataclasses import replace

    return replace(ctx, subject=subject, grade_band=grade_band, language=language).curriculum_scope()


def _scope_complete(scope: dict[str, str]) -> bool:
    return all(scope.get(k) for k in ("subject", "gradeBand", "language", "jurisdiction"))


async def _serve_self_hosted_only(
    *,
    system_prompt: str,
    turns: list[dict],
    temperature: float,
    max_tokens: int,
    preferred_model: str | None,
    model_chain: list | None,
    tenant_id: str | None,
    response_format: dict | None,
    prompt_version: str | None,
    routing: RoutingContext | None,
    learner_context: LearnerAIContext | None,
    purpose: str,
) -> dict:
    """Serve one call from the self-hosted gateway or raise a typed outcome.

    Gateway application contract (SERVING_GUARDRAILS.md §4): the flat
    ``prompt`` with the caller's bounds, ``trafficDataClass``, and for a
    learner-bound call ``knownIdentifiers``, ``curriculumScope`` and the
    ``curriculumReferences`` curriculum-svc returned for that scope. A scope
    curriculum-svc reports unsupported (or answers with no references) ends
    here as ``ai.unsupported_scope``; the gateway is not called.
    """
    _preflight_tenant_budget(tenant_id, purpose=purpose)
    if tenant_id:
        await get_ledger().check(tenant_id)

    text_turns, images = _split_media(turns)
    if images:
        model = vision_model()
        if model is None:
            raise ProcessorUnavailable("vision")
    else:
        model = resolve_serving_model([preferred_model, *(model_chain or [])])

    payload: dict = {
        "prompt": _render_legacy_plane_prompt(system_prompt, text_turns),
        "maxNewTokens": max_tokens,
        "temperature": temperature,
        "trafficDataClass": _traffic_data_class(routing),
    }
    if response_format is not None:
        payload["responseSchema"] = response_format
    if images:
        payload["images"] = images

    ctx = learner_context or current_learner_context()
    route: list[dict] = []
    if ctx is not None:
        payload["knownIdentifiers"] = list(ctx.known_identifiers)
        scope = _curriculum_scope(ctx, routing)
        if not _scope_complete(scope):
            raise AiUnsupportedScope(scope, ["grounding.scope_incomplete"])
        query = next(
            (str(t.get("content") or "") for t in reversed(text_turns) if t.get("role") == "user"),
            "",
        )
        standard_codes = list(ctx.standard_codes) or sorted(
            routing.curriculum_refs if routing is not None else []
        )
        grounding = await grounding_client.fetch_references(
            scope, query=query, standard_codes=standard_codes, skill_id=ctx.skill_id
        )
        # Unchanged: the provider's scope carries the registered curriculum
        # and its references the full official standard codes.
        payload["curriculumScope"] = grounding.scope
        payload["curriculumReferences"] = grounding.references

    body = await invoke_self_hosted_strict(model, payload, tenant_id=tenant_id)
    content, usage = extract_text(body.get("output"))
    prompt_tokens = int(usage.get("inputTokens") or usage.get("promptTokens") or 0)
    completion_tokens = int(usage.get("outputTokens") or usage.get("completionTokens") or 0)
    route.append({"model": model, "outcome": "served_self_hosted", "provider": "self_hosted"})
    return {
        "content": content,
        "model": model,
        "prompt_tokens": prompt_tokens,
        "completion_tokens": completion_tokens,
        "total_tokens": prompt_tokens + completion_tokens,
        "cost_cents": 0,
        "cache_hit": False,
        "cache_read_tokens": 0,
        "self_hosted": True,
        "provider": "self_hosted",
        "deployment_id": body.get("deploymentId"),
        "artifact_digest": body.get("artifactDigest"),
        "serving_stage": body.get("stage"),
        "receipt_id": emit_routing_receipt(
            tenant_id=tenant_id,
            requested_model=preferred_model,
            served_model=model,
            route=route,
            system_prompt=system_prompt,
            response_content=content,
            prompt_tokens=prompt_tokens,
            completion_tokens=completion_tokens,
            cost_cents=0,
            cache_hit=False,
            prompt_version=prompt_version,
        ),
    }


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
    hosted_allowed: bool = True,
    learner_context: LearnerAIContext | None = None,
) -> dict:
    """Generate one completion.

    B08: ``AIVO_KILL_AI`` refuses first; in ``self_hosted_only`` mode (the
    default) the call is served by the self-hosted serving model or raises a
    typed outcome (see ``ai_errors``) — nothing reaches a vendor, and
    ``hosted_allowed`` has nothing left to gate.

    ``hybrid`` mode (local only): ``hosted_allowed=False`` means this request
    may NOT reach a third-party provider: the self-hosted pools may serve it,
    and if they cannot, the call raises ``ThirdPartyTransferNotPermitted``
    instead of cascading to the hosted chain.
    """
    if ai_killed():
        raise SelfHostedUnavailable("kill_switch")
    if self_hosted_only():
        return await _serve_self_hosted_only(
            system_prompt=system_prompt,
            turns=[{"role": "user", "content": user_prompt}],
            temperature=temperature,
            max_tokens=max_tokens,
            preferred_model=preferred_model,
            model_chain=model_chain,
            tenant_id=tenant_id,
            response_format=response_format,
            prompt_version=prompt_version,
            routing=routing,
            learner_context=learner_context,
            purpose="llm_gateway.generate_completion",
        )
    # F01: every plane call from this gateway declares its traffic class
    # (only routing.is_synthetic — program-authored eval lanes — is
    # `synthetic`; unknown defaults to the restrictive `real_learner`).
    traffic_class = _traffic_data_class(routing)
    decision = _decide(routing, preferred_model, tenant_id)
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
            requested_model=preferred_model,
            invoke=_declaring_pool_invoke(traffic_class),
        )
        if outcome.status == "served":
            return _routed_result(outcome, preferred_model)
        if decision.high_impact:
            raise HighImpactReviewQueued(
                task_type=decision.task_type,
                review_id=outcome.review_id,
                reason_codes=[*decision.reason_codes, *outcome.escalation_codes],
            )
    if not hosted_allowed:
        # The self-hosted pools did not serve it and the hosted cascade is
        # the only thing left — which is exactly the transfer that is not
        # permitted. Refuse here, BEFORE _generate_completion_legacy: that
        # function's first model is a hosted one, so reaching it at all is
        # the disclosure.
        raise ThirdPartyTransferNotPermitted()
    result = await _generate_completion_legacy(
        system_prompt,
        user_prompt,
        temperature=temperature,
        max_tokens=max_tokens,
        preferred_model=preferred_model,
        model_chain=model_chain,
        tenant_id=tenant_id,
        response_format=response_format,
        prompt_version=prompt_version,
        _route_seed=outcome.route_entries() if outcome is not None else None,
        _traffic_class=traffic_class,
    )
    if decision is not None and decision.mode != "off":
        _attach_legacy_outcome(result, decision, outcome)
    return result


async def generate_chat_completion(
    messages: list[dict],
    temperature: float = 0.7,
    max_tokens: int = 2000,
    preferred_model: str | None = None,
    tenant_id: str | None = None,
    prompt_version: str | None = None,
    routing: RoutingContext | None = None,
    hosted_allowed: bool = True,
    learner_context: LearnerAIContext | None = None,
):
    """Chat-shaped twin of ``generate_completion``; the kill switch, the
    self-hosted-only path and ``hosted_allowed`` mean the same there."""
    if ai_killed():
        raise SelfHostedUnavailable("kill_switch")
    if self_hosted_only():
        system_text = next(
            (str(m.get("content", "")) for m in messages if m.get("role") == "system"), ""
        )
        result = await _serve_self_hosted_only(
            system_prompt=system_text,
            turns=[m for m in messages if m.get("role") != "system"],
            temperature=temperature,
            max_tokens=max_tokens,
            preferred_model=preferred_model,
            model_chain=None,
            tenant_id=tenant_id,
            response_format=None,
            prompt_version=prompt_version,
            routing=routing,
            learner_context=learner_context,
            purpose="llm_gateway.generate_chat_completion",
        )
        return result, result["model"]
    traffic_class = _traffic_data_class(routing)
    decision = _decide(routing, preferred_model, tenant_id)
    outcome: RoutedOutcome | None = None
    if routing is not None and decision is not None and decision.applies:
        system_text = next(
            (str(m.get("content", "")) for m in messages if m.get("role") == "system"), ""
        )
        turns = [m for m in messages if m.get("role") != "system"]
        outcome = await run_routed(
            ctx=routing,
            decision=decision,
            system_prompt=system_text,
            turns=turns,
            temperature=temperature,
            tenant_id=tenant_id,
            requested_model=preferred_model,
            invoke=_declaring_pool_invoke(traffic_class),
        )
        if outcome.status == "served":
            return _routed_result(outcome, preferred_model), outcome.model
        if decision.high_impact:
            raise HighImpactReviewQueued(
                task_type=decision.task_type,
                review_id=outcome.review_id,
                reason_codes=[*decision.reason_codes, *outcome.escalation_codes],
            )
    if not hosted_allowed:
        # Same transfer gate as generate_completion: the hosted chain is the
        # disclosure, so it is never reached without permission.
        raise ThirdPartyTransferNotPermitted()
    result, model = await _generate_chat_completion_legacy(
        messages,
        temperature=temperature,
        max_tokens=max_tokens,
        preferred_model=preferred_model,
        tenant_id=tenant_id,
        prompt_version=prompt_version,
        _route_seed=outcome.route_entries() if outcome is not None else None,
        _traffic_class=traffic_class,
    )
    if decision is not None and decision.mode != "off":
        _attach_legacy_outcome(result, decision, outcome)
    return result, model
