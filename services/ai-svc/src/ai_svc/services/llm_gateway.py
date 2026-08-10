import json
import logging
import os

import litellm

from .budget_caps import get_ledger
from .routing_receipts import emit_routing_receipt
from .self_hosted_route import (
    default_self_hosted_model,
    is_aivo_model,
    should_try_self_hosted,
    try_self_hosted,
)

logger = logging.getLogger("ai-svc.llm_gateway")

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

MODEL_PRIORITY = [
    "anthropic/claude-opus-4-7",
    "anthropic/claude-sonnet-4-6",
    "anthropic/claude-haiku-4-5",
    "gemini/gemini-3.0-pro",
    "openai/gpt-5.5",
]

# Models that reject the `temperature` request parameter (Anthropic
# deprecated tunable temperature on some Claude 4.5+ "extended
# thinking" SKUs). For these we omit the field so the provider uses
# its default; otherwise the call 400s and we cascade to a fallback
# model that is both more expensive AND lower quality for our use.
MODELS_WITHOUT_TEMPERATURE = {
    "anthropic/claude-opus-4-7",
}

COST_PER_1K_TOKENS = {
    "anthropic/claude-opus-4-7": {"prompt": 0.015, "completion": 0.075},
    "anthropic/claude-sonnet-4-6": {"prompt": 0.003, "completion": 0.015},
    "anthropic/claude-haiku-4-5": {"prompt": 0.0008, "completion": 0.004},
    "gemini/gemini-3.0-pro": {"prompt": 0.00125, "completion": 0.005},
    "gemini/gemini-3.0-flash": {"prompt": 0.000075, "completion": 0.0003},
    "openai/gpt-5.5": {"prompt": 0.0025, "completion": 0.01},
    "openai/gpt-5.5-mini": {"prompt": 0.00015, "completion": 0.0006},
}


VISION_MODEL_PRIORITY = [
    "anthropic/claude-sonnet-4-6",
    "gemini/gemini-3.0-pro",
    "openai/gpt-5.5",
]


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
) -> dict:
    # Per-tenant daily budget cap (§5 ai-svc cost/reliability). Pre-flight
    # check: if the tenant has already burned through their daily cap, fail
    # fast with a structured error rather than spending more money on the
    # outbound LLM call.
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
    route: list[dict] = []  # attempted chain with outcomes (GL-A9-1 receipt)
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
        if should_try_self_hosted(model):
            self_hosted = await try_self_hosted(model, {"prompt": user_prompt})
            if self_hosted is not None:
                route.append({"model": model, "outcome": "served_self_hosted"})
                content = str(self_hosted.get("output", ""))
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
            if response_format is not None:
                kwargs["response_format"] = response_format
            response = await litellm.acompletion(**kwargs)

            content = response.choices[0].message.content
            usage = response.usage

            prompt_tokens = usage.prompt_tokens if usage else 0
            completion_tokens = usage.completion_tokens if usage else 0
            cost_cents = (
                _calculate_cost(model, prompt_tokens, completion_tokens) if usage else 0
            )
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
            logger.warning(f"Model {model} failed: {e}")
            route.append({"model": model, "outcome": "error", "error": type(e).__name__})
            last_error = e
            continue

    raise Exception(f"All models failed. Last error: {last_error}")


async def generate_chat_completion(
    messages: list[dict],
    temperature: float = 0.7,
    max_tokens: int = 2000,
    preferred_model: str | None = None,
    stream: bool = False,
    tenant_id: str | None = None,
    prompt_version: str | None = None,
):
    # Per-tenant daily budget cap (§5 ai-svc cost/reliability).
    if tenant_id:
        await get_ledger().check(tenant_id)

    # Dedupe the preferred model so it is not double-tried when it is already
    # in MODEL_PRIORITY (matches generate_completion's chain construction).
    models_to_try = (
        [preferred_model] + [m for m in MODEL_PRIORITY if m != preferred_model]
        if preferred_model
        else list(MODEL_PRIORITY)
    )

    # AIVO-engine-first (see generate_completion). Not applied to streaming
    # requests: the self-hosted invoke surface is request/response, and
    # serving a stream caller a non-stream body would break its contract —
    # honest skip, not a shimmed stream.
    default_self_hosted = None if stream else default_self_hosted_model()
    if default_self_hosted and default_self_hosted not in models_to_try:
        models_to_try = [default_self_hosted, *models_to_try]

    try:
        from .moderation_client import is_model_disabled
    except Exception:
        def is_model_disabled(_m: str) -> bool:  # type: ignore
            return False

    last_error = None
    route: list[dict] = []  # attempted chain with outcomes (GL-A9-1 receipt)
    for model in models_to_try:
        if model is None:
            continue
        if is_model_disabled(model):
            logger.warning("Skipping model %s (disabled by safety circuit breaker)", model)
            route.append({"model": model, "outcome": "skipped_breaker"})
            continue
        if not stream and should_try_self_hosted(model):
            self_hosted = await try_self_hosted(model, {"messages": messages})
            if self_hosted is not None:
                route.append({"model": model, "outcome": "served_self_hosted"})
                content = str(self_hosted.get("output", ""))
                system_text = next(
                    (str(m.get("content", "")) for m in messages if m.get("role") == "system"),
                    "",
                )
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
            if stream:
                return litellm.acompletion(**chat_kwargs, stream=True), model
            else:
                response = await litellm.acompletion(**chat_kwargs)
                content = response.choices[0].message.content
                usage = response.usage
                prompt_tokens = usage.prompt_tokens if usage else 0
                completion_tokens = usage.completion_tokens if usage else 0
                cost_cents = (
                    _calculate_cost(model, prompt_tokens, completion_tokens) if usage else 0
                )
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
            logger.warning(f"Model {model} failed: {e}")
            route.append({"model": model, "outcome": "error", "error": type(e).__name__})
            last_error = e
            continue

    raise Exception(f"All models failed. Last error: {last_error}")


def _calculate_cost(model: str, prompt_tokens: int, completion_tokens: int) -> int:
    costs = COST_PER_1K_TOKENS.get(model, {"prompt": 0.001, "completion": 0.002})
    cost_dollars = (prompt_tokens / 1000 * costs["prompt"]) + (completion_tokens / 1000 * costs["completion"])
    return int(cost_dollars * 100)
