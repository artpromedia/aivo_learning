"""The model entry point for typed Homework Helper text (decision D2, option A).

Homework Helper text (the coaching chat and the adult-enabled worked
solution) is served by AIVO's own models first. When no owned model can
serve it, the Anthropic backup may, but only when all of these hold:

  * the hosted window is open (``hosted_vendor_window``; in production that
    is the time-boxed ``AIVO_HOSTED_VENDORS_PRODUCTION_UNTIL``);
  * the tenant is listed for the test bridge (``AIVO_TEST_BRIDGE_TENANTS``)
    or the legacy fallback (``AIVO_ANTHROPIC_FALLBACK_TENANTS``) and is not
    cut over;
  * the learner has an active guardian ``third_party_ai`` consent (read by
    the gateway on every hosted call, with no bypass from this entry point);
  * the request is plain text. Photos, scans and handwriting never reach a
    hosted model (LJ-D4, LJ-D6): a prompt that carries content parts stays
    on the owned plane.

This is the only place homework reaches the hosted-capable gateway.
``vision.homework_adapter.self_hosted_completion`` stays strict: AIVO models
only, and it is what homework adaptation keeps using.

When help cannot be served the caller gets ``HomeworkHelpUnavailable``, a
typed outcome with one reason from ``REASONS``. Every such outcome is logged
and counted (``aivo_homework_help_unavailable_total``), with no tenant,
learner or prompt content.
"""

from __future__ import annotations

import json
import logging
from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from typing import Any

from .._observability import inc_counter
from ..routing.errors import (
    AiKillSwitchEngaged,
    AnthropicFallbackUnavailable,
    AnthropicOutputRejected,
    GeneratedOutputRejected,
    SelfHostedUnavailable,
    ThirdPartyTransferNotPermitted,
)
from ..vision.homework_adapter import HOMEWORK_CHAT_MODEL_CHAIN, self_hosted_completion
from .ai_kill_switch import ai_kill_switch_engaged
from .anthropic_fallback import anthropic_fallback_config
from .anthropic_test_bridge import test_bridge_config
from .hosted_vendor_window import hosted_vendors_permitted
from .self_hosted_route import (
    default_self_hosted_model,
    gateway_url,
    self_hosted_enabled,
    self_hosted_models,
    tenant_eligible,
)
from .serving_ceiling_preflight import chain_refused_by_ceiling

logger = logging.getLogger("ai-svc.homework_text")

PURPOSE = "homework"

#: No owned model served, and this deployment has no hosted backup enabled.
REASON_OWNED_MODEL_UNAVAILABLE = "owned_model_unavailable"
#: Production is outside the hosted window, so the backup may not be used.
REASON_HOSTED_WINDOW_CLOSED = "hosted_window_closed"
#: The tenant is not listed for either hosted path (or is cut over).
REASON_TENANT_NOT_LISTED = "tenant_not_listed"
#: The backup could serve, but the learner has no guardian third_party_ai consent.
REASON_GUARDIAN_CONSENT_REQUIRED = "guardian_consent_required"
#: The backup was permitted and could not answer (provider error, cap, breaker).
REASON_BACKUP_UNAVAILABLE = "backup_unavailable"
#: A model answered and its output was not servable.
REASON_OUTPUT_REJECTED = "output_rejected"
#: The global AI kill switch is engaged.
REASON_AI_PAUSED = "ai_paused"
#: An unexpected failure inside ai-svc. Its text is never returned or logged.
REASON_INTERNAL_ERROR = "internal_error"

REASONS: tuple[str, ...] = (
    REASON_OWNED_MODEL_UNAVAILABLE,
    REASON_HOSTED_WINDOW_CLOSED,
    REASON_TENANT_NOT_LISTED,
    REASON_GUARDIAN_CONSENT_REQUIRED,
    REASON_BACKUP_UNAVAILABLE,
    REASON_OUTPUT_REJECTED,
    REASON_AI_PAUSED,
    REASON_INTERNAL_ERROR,
)

#: Whether the hosted backup was part of this request.
HOSTED_NOT_PERMITTED = "not_permitted"
HOSTED_REFUSED = "refused"
HOSTED_ATTEMPTED = "attempted"

_SURFACES: frozenset[str] = frozenset({"chat", "solution"})

UNAVAILABLE_METRIC = "aivo_homework_help_unavailable_total"
SERVED_METRIC = "aivo_homework_help_served_total"

#: Gateway outcomes that mean "consent refused the hosted transfer".
_CONSENT_OUTCOMES: frozenset[str] = frozenset(
    {
        "third_party_ai_permission_missing",
        "third_party_ai_learner_ref_missing",
        "third_party_ai_bypass_unauthorized",
    }
)

_MESSAGES: dict[str, str] = {
    REASON_OWNED_MODEL_UNAVAILABLE: (
        "Homework Helper chat is not available right now. Nothing was sent to a "
        "third-party provider."
    ),
    REASON_HOSTED_WINDOW_CLOSED: (
        "Homework Helper chat is not available right now. Nothing was sent to a "
        "third-party provider."
    ),
    REASON_TENANT_NOT_LISTED: (
        "Homework Helper chat is not available right now. Nothing was sent to a "
        "third-party provider."
    ),
    REASON_GUARDIAN_CONSENT_REQUIRED: ThirdPartyTransferNotPermitted.MESSAGE,
    REASON_BACKUP_UNAVAILABLE: "Homework Helper could not answer just now. Please try again.",
    REASON_OUTPUT_REJECTED: "Homework Helper could not answer that. Please try again.",
    REASON_AI_PAUSED: "AI help is switched off right now. Nothing was sent to any model.",
    REASON_INTERNAL_ERROR: "Homework Helper could not answer just now. Please try again.",
}


@dataclass(frozen=True)
class HostedTextPolicy:
    """Whether the hosted backup may be considered for one homework request,
    before consent (which the gateway reads only if the backup is needed)."""

    permitted: bool
    #: Why not, from ``REASONS``. None when permitted.
    reason: str | None = None


def hosted_text_policy(
    tenant_id: str | None,
    user_prompt: Any,
    *,
    routing: Any,
    env: Mapping[str, str] | None = None,
) -> HostedTextPolicy:
    """Decision D2, option A, in one place."""
    from .llm_gateway import COST_PER_1K_TOKENS

    bridge = test_bridge_config(env)
    fallback = anthropic_fallback_config(COST_PER_1K_TOKENS, env)
    if bridge is None and fallback is None:
        return HostedTextPolicy(False, REASON_OWNED_MODEL_UNAVAILABLE)
    if not hosted_vendors_permitted(env):
        return HostedTextPolicy(False, REASON_HOSTED_WINDOW_CLOSED)
    listed = bool(
        tenant_id
        and (
            (bridge is not None and bridge.allows(tenant_id))
            or (fallback is not None and fallback.allows(tenant_id, purpose=PURPOSE))
        )
    )
    if not listed:
        return HostedTextPolicy(False, REASON_TENANT_NOT_LISTED)
    if not isinstance(user_prompt, str) or routing is None:
        # Content parts (a photo, a scan, ink) or an unclassified call: owned only.
        return HostedTextPolicy(False, REASON_OWNED_MODEL_UNAVAILABLE)
    return HostedTextPolicy(True)


class HomeworkHelpUnavailable(SelfHostedUnavailable):
    """Homework Helper text could not be served, with the reason typed.

    A ``SelfHostedUnavailable`` so every existing handler still answers it
    without content. The envelope keeps the closed error vocabulary of
    packages/aivo-intelligence-contracts (``self_hosted_unavailable`` or
    ``dependency-unavailable``) and carries the specifics in
    ``details.homeworkHelp``.
    """

    def __init__(
        self,
        *,
        reason: str,
        hosted_text: str,
        retryable: bool,
        cause: SelfHostedUnavailable,
    ):
        super().__init__(task_type=cause.task_type, attempted=cause.attempted)
        self.reason = reason if reason in REASONS else REASON_OWNED_MODEL_UNAVAILABLE
        self.hosted_text = hosted_text
        self.retryable = retryable
        self._code = str(cause.envelope().get("code") or "self_hosted_unavailable")

    def envelope(self) -> dict[str, object]:
        return {
            "code": self._code,
            "message": _MESSAGES[self.reason],
            "retryable": self.retryable,
            "details": {
                "taskType": self.task_type,
                "attempted": self.attempted,
                "homeworkHelp": {
                    "reason": self.reason,
                    "hostedText": self.hosted_text,
                    "retryable": self.retryable,
                },
            },
        }


def _outcomes(exc: SelfHostedUnavailable) -> set[str]:
    return {str(entry.get("outcome")) for entry in exc.attempted if isinstance(entry, dict)}


def classify(exc: SelfHostedUnavailable, policy: HostedTextPolicy) -> HomeworkHelpUnavailable:
    """The typed outcome for one failed homework text request."""
    if isinstance(exc, HomeworkHelpUnavailable):
        return exc
    if isinstance(exc, AiKillSwitchEngaged):
        return HomeworkHelpUnavailable(
            reason=REASON_AI_PAUSED, hosted_text=HOSTED_NOT_PERMITTED, retryable=False, cause=exc
        )
    if isinstance(exc, AnthropicOutputRejected):
        return HomeworkHelpUnavailable(
            reason=REASON_OUTPUT_REJECTED,
            hosted_text=HOSTED_ATTEMPTED,
            retryable=bool(exc.retryable),
            cause=exc,
        )
    if isinstance(exc, AnthropicFallbackUnavailable):
        return HomeworkHelpUnavailable(
            reason=REASON_BACKUP_UNAVAILABLE,
            hosted_text=HOSTED_ATTEMPTED,
            retryable=True,
            cause=exc,
        )
    if isinstance(exc, GeneratedOutputRejected):
        return HomeworkHelpUnavailable(
            reason=REASON_OUTPUT_REJECTED,
            hosted_text=HOSTED_NOT_PERMITTED,
            retryable=True,
            cause=exc,
        )
    if not policy.permitted:
        return HomeworkHelpUnavailable(
            reason=policy.reason or REASON_OWNED_MODEL_UNAVAILABLE,
            hosted_text=HOSTED_NOT_PERMITTED,
            retryable=False,
            cause=exc,
        )
    outcomes = _outcomes(exc)
    if outcomes & _CONSENT_OUTCOMES:
        return HomeworkHelpUnavailable(
            reason=REASON_GUARDIAN_CONSENT_REQUIRED,
            hosted_text=HOSTED_REFUSED,
            retryable=False,
            cause=exc,
        )
    # The backup was permitted, and the gateway still refused before or at the
    # provider: a daily cap, the bridge kill switch, a disabled model, or a
    # prompt it would not transfer. Nothing was served; a retry may succeed.
    return HomeworkHelpUnavailable(
        reason=REASON_BACKUP_UNAVAILABLE,
        hosted_text=HOSTED_REFUSED,
        retryable=True,
        cause=exc,
    )


def _record_unavailable(outcome: HomeworkHelpUnavailable, surface: str) -> None:
    inc_counter(
        UNAVAILABLE_METRIC,
        {"surface": surface, "reason": outcome.reason, "hosted_text": outcome.hosted_text},
    )
    logger.warning(
        json.dumps(
            {
                "event": "homework_help_unavailable",
                "surface": surface,
                "reason": outcome.reason,
                "hosted_text": outcome.hosted_text,
                "retryable": outcome.retryable,
                "outcomes": sorted(_outcomes(outcome)),
            }
        )
    )


def _owned_text_ready(tenant_id: str | None) -> bool:
    """Whether an owned model could be asked for this tenant's homework text
    now, from the same settings the owned route reads (the served model list,
    the gateway, the tenant rollout, the signed serving ceilings). Calls
    nothing, so it cannot tell a healthy deployment from a failing one; a
    failure at call time is still answered with a typed reason."""
    from ..routing import flags as routing_flags

    if not self_hosted_enabled() or not gateway_url():
        return False
    served = self_hosted_models()
    default = default_self_hosted_model()
    candidates = [
        model
        for model in HOMEWORK_CHAT_MODEL_CHAIN
        if (model in served or model == default) and tenant_eligible(model, tenant_id)
    ]
    if not candidates:
        return False
    refused = chain_refused_by_ceiling(
        candidates, traffic_data_class="real_learner", stage=routing_flags.rollout_stage()
    )
    return refused is None


async def chat_availability(tenant_id: str | None, learner_id: str | None) -> dict[str, Any]:
    """Whether typed Homework Helper chat can be served now for this learner.

    Read from configuration and the guardian consent record; no model is
    called. ``chat`` is ``available`` or ``unavailable``; ``chat_reason`` is
    one of ``REASONS`` when unavailable; ``chat_served_by`` says whether an
    owned model or the consented hosted backup would answer. Clients use it
    to say up front what works, and parents to see what is switched off and
    why, instead of finding out from a failed turn.
    """
    from .third_party_ai_permission import has_third_party_ai_permission

    def unavailable(reason: str) -> dict[str, Any]:
        return {"chat": "unavailable", "chat_reason": reason, "chat_served_by": None}

    if ai_kill_switch_engaged():
        return unavailable(REASON_AI_PAUSED)
    if _owned_text_ready(tenant_id):
        return {"chat": "available", "chat_reason": None, "chat_served_by": "owned"}
    # ``routing`` only has to be present: a chat turn always carries one.
    policy = hosted_text_policy(tenant_id, "", routing=True)
    if not policy.permitted:
        return unavailable(policy.reason or REASON_OWNED_MODEL_UNAVAILABLE)
    learner = (learner_id or "").strip()
    if not tenant_id or not learner or not await has_third_party_ai_permission(tenant_id, learner):
        return unavailable(REASON_GUARDIAN_CONSENT_REQUIRED)
    return {"chat": "available", "chat_reason": None, "chat_served_by": "hosted_backup"}


def typed_unavailable(
    exc: SelfHostedUnavailable,
    *,
    tenant_id: str | None,
    user_prompt: Any,
    routing: Any,
    surface: str = "chat",
) -> HomeworkHelpUnavailable:
    """The typed outcome for a route's ``except SelfHostedUnavailable``.

    ``homework_text_completion`` already raises the typed outcome (and has
    counted it). Anything else reaching the route untyped is classified here
    against the same policy, and counted, so no homework 503 leaves ai-svc
    without a reason."""
    if isinstance(exc, HomeworkHelpUnavailable):
        return exc
    outcome = classify(exc, hosted_text_policy(tenant_id, user_prompt, routing=routing))
    _record_unavailable(outcome, surface if surface in _SURFACES else "chat")
    return outcome


def classify_unexpected(surface: str = "chat") -> HomeworkHelpUnavailable:
    """The typed outcome for an unexpected exception in a homework text route."""
    outcome = HomeworkHelpUnavailable(
        reason=REASON_INTERNAL_ERROR,
        hosted_text=HOSTED_NOT_PERMITTED,
        retryable=True,
        cause=AnthropicFallbackUnavailable(),
    )
    _record_unavailable(outcome, surface if surface in _SURFACES else "chat")
    return outcome


def _served_by(result: Mapping[str, Any]) -> str:
    hosted = (
        result.get("self_hosted") is False
        or result.get("served_by") == "test_bridge"
        or result.get("served_pool") == "hosted-fallback"
    )
    return "hosted_backup" if hosted else "owned"


async def homework_text_completion(
    system_prompt: str,
    user_prompt: str,
    *,
    model_chain: Sequence[str],
    hosted_allowed: bool = False,
    temperature: float = 0.7,
    max_tokens: int = 2000,
    tenant_id: str | None = None,
    routing: Any = None,
    prompt_version: str | None = None,
    response_format: dict | None = None,
    surface: str = "chat",
) -> dict:
    """Owned first; then the consented hosted backup where D2 permits it.

    The signature matches ``self_hosted_completion`` so the homework routes
    call either through one module-level name. ``hosted_allowed`` is the
    caller's own flag and must stay False: this entry point decides hosted
    use from operator policy and consent, never from a caller assertion.
    ``surface`` (``chat`` or ``solution``) only labels the metric and log.
    """
    from .llm_gateway import generate_completion as gateway_generate

    label = surface if surface in _SURFACES else "chat"
    policy = hosted_text_policy(tenant_id, user_prompt, routing=routing)
    structured: dict[str, Any] = (
        {"response_format": response_format} if response_format is not None else {}
    )
    try:
        if hosted_allowed or not policy.permitted:
            result = await self_hosted_completion(
                system_prompt,
                user_prompt,
                model_chain=model_chain,
                hosted_allowed=hosted_allowed,
                temperature=temperature,
                max_tokens=max_tokens,
                tenant_id=tenant_id,
                routing=routing,
                prompt_version=prompt_version,
                **structured,
            )
        else:
            result = await gateway_generate(
                system_prompt=system_prompt,
                user_prompt=user_prompt,
                temperature=temperature,
                max_tokens=max_tokens,
                model_chain=[str(m) for m in model_chain],
                tenant_id=tenant_id,
                prompt_version=prompt_version,
                routing=routing,
                purpose=PURPOSE,
                **structured,
            )
    except SelfHostedUnavailable as exc:
        outcome = classify(exc, policy)
        _record_unavailable(outcome, label)
        raise outcome from exc
    inc_counter(SERVED_METRIC, {"surface": label, "served_by": _served_by(result)})
    return result


__all__ = [
    "HOSTED_ATTEMPTED",
    "HOSTED_NOT_PERMITTED",
    "HOSTED_REFUSED",
    "PURPOSE",
    "REASONS",
    "SERVED_METRIC",
    "UNAVAILABLE_METRIC",
    "HomeworkHelpUnavailable",
    "HostedTextPolicy",
    "chat_availability",
    "classify",
    "classify_unexpected",
    "homework_text_completion",
    "hosted_text_policy",
    "typed_unavailable",
]
