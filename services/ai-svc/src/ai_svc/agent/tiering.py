"""Wave E (S7) — model tiering + per-session token envelopes.

Latency/cost discipline for the agent loop:

  - ``decision`` turns (pick one action from ≤8 kinds) run on the small,
    fast tier — they fire after every learner response and must land in
    ~a second.
  - ``teach`` turns (persona voice, explanations) run on the mid tier.
  - ``plan`` turns (whole-session planning; the planning and holiday
    learning assistants) run on the reasoning tier.

BX08 item 7 (2026-10-26) — every tier is SELF-HOSTED. AIVO serves only its
own Qwen models through model-serving-svc: ``aivo-educore`` (decisions),
``aivo-tutor`` → ``aivo-educore`` (teaching voice), ``aivo-reasoner``
(planning). No tier names a hosted vendor, and none can be made to:

  - ``tier_chain`` NEVER returns a non-``aivo-`` id. An env override
    (``AIVO_AGENT_MODELS_{DECISION,TEACH,PLAN}``) that names a hosted model
    has that entry dropped with a warning in dev/test; in a production-like
    environment (``AIVO_ENV``/``APP_ENV``/``ENVIRONMENT``/``NODE_ENV``/
    ``DEPLOY_ENV`` = production|prod, the model-serving-svc convention) the
    override is refused outright with the typed ``SelfHostedUnavailable``
    (``refused_hosted_entry`` per entry) — a misconfigured pod fails closed,
    it never silently retiers to a vendor.
  - ``assert_agent_tiers_self_hosted`` is the boot-time twin of
    ``assert_lesson_generation_chain_self_hosted`` (main.py). It refuses a
    hosted override in that production-like env AND wherever main.py's IX03
    guardrail check binds (``NODE_ENV``/``ENV`` = production|staging), so
    staging refuses to boot on what production refuses; ``tier_chain``'s
    call-time rule stays the production-like one (staging drops and warns).

The callers keep the failure typed: the planning loop calls the AIVO-only
gateway path (``generate_completion_self_hosted``) and maps
``SelfHostedUnavailable`` to the fallback reason ``self_hosted_unavailable``;
the tutor agent loop and parent summary hand an AIVO-only chain to
``generate_completion``, whose legacy ladder skips every ``aivo-`` id the
plane cannot serve and never hands one to a vendor SDK.

Each tier is an ordered model chain handed to the gateway (which does
per-tenant budget caps and cost accounting). The per-session token
ENVELOPE is the second guard: the caller (tutor-svc / family-svc)
accumulates usage across the session and passes it back; a session that
has spent its envelope gets a deterministic fallback, never an unbounded
bill.
"""
from __future__ import annotations

import json
import logging
import os
from collections.abc import Mapping

from pydantic import BaseModel, Field

from ai_svc.routing.errors import SelfHostedUnavailable

logger = logging.getLogger("ai-svc.agent-tiering")

MODEL_TIERS: dict[str, list[str]] = {
    "decision": ["aivo-educore"],
    "teach": ["aivo-tutor", "aivo-educore"],
    "plan": ["aivo-reasoner"],
}

_TIER_ENV = {
    "decision": "AIVO_AGENT_MODELS_DECISION",
    "teach": "AIVO_AGENT_MODELS_TEACH",
    "plan": "AIVO_AGENT_MODELS_PLAN",
}

#: Same convention as model-serving-svc's config validator and
#: ``self_hosted_route.is_production_like`` (kept local so tiering stays
#: importable without the gateway's HTTP stack and can read an injected env).
_PRODUCTION_ENV_KEYS = ("AIVO_ENV", "APP_ENV", "ENVIRONMENT", "NODE_ENV", "DEPLOY_ENV")

#: Where main.assert_guardrail_flags_configured binds (``NODE_ENV``/``ENV`` =
#: production|staging). The boot guard binds there too; tier_chain does not.
_BOOT_ENV_KEYS = ("NODE_ENV", "ENV")
_BOOT_ENV_VALUES = frozenset({"production", "staging"})

#: Per-call max_tokens per tier — decisions are tiny by design.
TIER_MAX_TOKENS = {"decision": 500, "teach": 1200, "plan": 2500}

#: Below this remaining-envelope floor a call cannot complete usefully —
#: the loop returns a fallback instead of burning the tail of the budget.
ENVELOPE_FLOOR_TOKENS = 200


def _is_aivo_model(model_id: str) -> bool:
    """Twin of ``self_hosted_route.is_aivo_model`` (pinned by a test)."""
    return model_id.startswith("aivo-")


def _production_like(env: Mapping[str, str]) -> bool:
    return any(
        (env.get(key) or "").strip().lower() in ("production", "prod")
        for key in _PRODUCTION_ENV_KEYS
    )


def _boot_guarded(env: Mapping[str, str]) -> bool:
    """The boot guard's binding: the production-like env, or any env the
    IX03 guardrail check binds (staging included)."""
    return _production_like(env) or any(
        (env.get(key) or "").strip().lower() in _BOOT_ENV_VALUES for key in _BOOT_ENV_KEYS
    )


def _override_entries(tier: str, env: Mapping[str, str]) -> list[str]:
    env_name = _TIER_ENV.get(tier)
    if not env_name:
        return []
    raw = env.get(env_name) or ""
    return [m.strip() for m in raw.split(",") if m.strip()]


def hosted_entries_in_tier_overrides(env: Mapping[str, str] | None = None) -> dict[str, list[str]]:
    """Every env-override entry, per tier, that is NOT an AIVO-family id —
    each one is a misconfiguration (BX08 item 7)."""
    e = env if env is not None else os.environ
    found: dict[str, list[str]] = {}
    for tier in _TIER_ENV:
        hosted = [m for m in _override_entries(tier, e) if not _is_aivo_model(m)]
        if hosted:
            found[tier] = hosted
    return found


def assert_agent_tiers_self_hosted(env: Mapping[str, str] | None = None) -> None:
    """Boot guard: refuse a production-like or staging pod whose agent tier
    overrides name a hosted model. Dev/test only warns (``tier_chain`` drops
    the entries there). No opt-out env, same posture as the BX03 guard."""
    e = env if env is not None else os.environ
    hosted = hosted_entries_in_tier_overrides(e)
    if hosted and _boot_guarded(e):
        raise RuntimeError(
            "ai-svc refused to boot: AIVO_AGENT_MODELS_* overrides name non-self-hosted "
            f"model id(s) {hosted!r}. Agent and planning tiers run only on AIVO's own "
            "models (aivo-educore, aivo-tutor, aivo-reasoner)."
        )


def tier_chain(tier: str, env: Mapping[str, str] | None = None) -> list[str]:
    """Model chain for a tier — AIVO-family ids only, always.

    The env override is a comma-separated list. Hosted entries are dropped
    with a warning (dev/test) or refused with ``SelfHostedUnavailable``
    (production-like env). An override left empty after dropping falls back
    to the tier default. An unknown tier gets the decision tier."""
    e = env if env is not None else os.environ
    models = _override_entries(tier, e)
    hosted = [m for m in models if not _is_aivo_model(m)]
    if hosted:
        if _production_like(e):
            raise SelfHostedUnavailable(
                task_type=f"agent_tier:{tier}",
                attempted=[{"model": m, "outcome": "refused_hosted_entry"} for m in hosted],
            )
        logger.warning(
            json.dumps(
                {
                    "event": "agent_tier_hosted_override_dropped",
                    "tier": tier,
                    "env": _TIER_ENV.get(tier),
                    "dropped": hosted,
                }
            )
        )
        models = [m for m in models if _is_aivo_model(m)]
    if models:
        return models
    return list(MODEL_TIERS.get(tier, MODEL_TIERS["decision"]))


class TokenEnvelope(BaseModel):
    """Session-scoped spend tracker, owned by the caller."""

    limit: int = Field(ge=0)
    used: int = Field(default=0, ge=0)


def envelope_remaining(envelope: TokenEnvelope) -> int:
    return max(0, envelope.limit - envelope.used)


def call_max_tokens(tier: str, envelope: TokenEnvelope) -> int:
    """Per-call budget: the tier's cap, clamped to what's left in the
    session envelope."""
    return max(0, min(TIER_MAX_TOKENS.get(tier, 500), envelope_remaining(envelope)))
