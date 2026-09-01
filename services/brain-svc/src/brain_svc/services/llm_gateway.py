"""Thin governed adapter — brain-svc's historical ``generate_completion`` name,
now a fail-closed call into ai-svc (CC-07, P1-BRAIN-SVC-HOSTED-GATEWAY).

Until CC-07 this module was brain-svc's OWN hosted-provider gateway: a
vendor-SDK cascade over vendor models (a twin model-priority literal of ai-svc's),
outside ai-svc's self-hosted-first routing, outside routing receipts and
outside the per-tenant budget. brain-svc is a profile/state authority, not a
model gateway, so the provider SDK, the model chain and every provider
environment variable are gone from this service.

What remains is the call signature the engine modules use
(``generate_completion(system_prompt, user_prompt, temperature, max_tokens,
preferred_model)``), delegating to :func:`ai_svc_client.generate`:

  * the call REFUSES — before any outbound byte — unless a
    :class:`ai_svc_client.GenerationScope` is active: either passed
    explicitly or established by the route that verified learner access,
    consent and Brain readiness (``with generation_scope(scope):``);
  * ``preferred_model`` may only name an AIVO family (``aivo-…``); hosted
    provider selection is a central routing decision in ai-svc, never a
    brain-svc caller's;
  * ``temperature`` is accepted for signature compatibility and NOT
    forwarded: sampling parameters are part of the central route's prompt
    policy, and the governed contract carries none;
  * the result keeps the historical keys (``content``, ``model``,
    ``prompt_tokens``, ``completion_tokens``, ``total_tokens``,
    ``latency_ms``) — ``model`` is now the AIVO family or the opaque
    ``hosted`` label — and adds the central receipt (``receipt_id``,
    ``receipt_hash``, ``route``, ``attribution``, ``request_id``,
    ``prompt_version``) for callers to store on any artefact they persist.
"""

from __future__ import annotations

import dataclasses
import logging
from typing import Any

from brain_svc.services import ai_svc_client
from brain_svc.services.ai_svc_client import (
    MAX_TOKENS_CEILING,
    GenerationRefused,
    GenerationScope,
    current_generation_scope,
    is_aivo_family,
    record_refusal,
)

logger = logging.getLogger("brain-svc.llm_gateway")


async def generate_completion(
    system_prompt: str,
    user_prompt: str,
    temperature: float = 0.7,
    max_tokens: int = 2000,
    preferred_model: str | None = None,
    *,
    scope: GenerationScope | None = None,
    governed_context: str | None = None,
) -> dict[str, Any]:
    active = scope if scope is not None else current_generation_scope()
    if active is None:
        raise record_refusal(
            GenerationRefused(
                "scope-missing",
                "generation requires a GenerationScope established by the route that "
                "verified learner access, consent and Brain readiness; refusing before "
                "any outbound call",
            ),
            None,
        )
    if preferred_model is not None:
        if not is_aivo_family(preferred_model):
            raise record_refusal(
                GenerationRefused(
                    "vendor-model-not-a-caller-decision",
                    "preferred_model must name an AIVO family id; hosted provider selection "
                    "is a central routing decision",
                    http_status=400,
                ),
                active,
            )
        active = dataclasses.replace(active, model_family=preferred_model)
    if max_tokens > MAX_TOKENS_CEILING:
        logger.info(
            "generate_completion max_tokens=%d clamped to the governed ceiling %d",
            max_tokens,
            MAX_TOKENS_CEILING,
        )
    logger.debug(
        "generate_completion temperature=%s is not forwarded (central sampling policy)",
        temperature,
    )
    result = await ai_svc_client.generate(
        scope=active,
        system=system_prompt,
        prompt=user_prompt,
        governed_context=governed_context,
        max_tokens=min(max_tokens, MAX_TOKENS_CEILING),
    )
    return result.as_completion_dict()
