"""AIVO Adaptive Intelligence Engine (AAIE) — first-choice model routing.

AAIE is the in-house model. The intent is that it serves every tutor-facing
call, with the Anthropic chain behind it as the fallback while the model is
still being trained. This module is the routing seam that makes that true
without a code change per rollout stage:

  - **Off by default.** With ``AIVO_AAIE_BASE_URL`` unset, ``chain_head()``
    returns nothing and the model chain is byte-identical to what it was
    before AAIE existed. Deploying this file changes no behavior anywhere.
  - **On by configuration.** Set the base URL and AAIE is prepended to every
    chain the gateway builds — the default path for completions, chat, agent
    tiers, and any caller-supplied ``model_chain``.
  - **Fallback is the gateway's existing loop.** AAIE is an ordinary entry in
    ``models_to_try``; when the call raises, the loop advances to Anthropic
    exactly as it does for any other failing provider. There is no separate
    fallback code path to keep in sync.

The transport is OpenAI-compatible ``/v1/chat/completions``, which is already
the serving contract in this repo (``infra/lora/serving/README.md``, and the
adapter tier in ``apps/web/src/server/brain/llm.ts``). LiteLLM speaks it via
the ``openai/`` prefix plus ``api_base``, so no new dependency is needed.

Two guards matter while the engine is immature:

  1. **A short timeout.** AAIE gets its own, tighter ceiling than the shared
     upstream timeout. A slow in-house model must not spend the caller's whole
     allowance before Anthropic even gets a turn.
  2. **A cooldown breaker.** Without one, an AAIE that is down costs every
     single request a full timeout before falling back. After a failure the
     engine is skipped for ``AIVO_AAIE_COOLDOWN_SECONDS``, so an outage costs
     one slow request instead of all of them. The happy path adds no probe and
     no latency.

Cost is deliberately zero: AAIE runs on our own infrastructure, so there is no
per-token bill. Billing it at the gateway's placeholder rate would charge
tenants for self-hosted inference and trip their daily caps early.
"""
from __future__ import annotations

import logging
import os
import time

logger = logging.getLogger("ai-svc.aaie")

#: Namespace for AAIE entries inside a model chain. Chosen so it cannot
#: collide with a LiteLLM provider prefix — the id is rewritten to a real
#: routable one by :func:`call_overrides` at request time.
MODEL_PREFIX = "aivo/"

DEFAULT_MODEL = "aaie-v0"
DEFAULT_TIMEOUT_SECONDS = 20.0
DEFAULT_COOLDOWN_SECONDS = 60.0

#: Monotonic deadline before which AAIE is skipped. Module-level and
#: process-local by design: a breaker that needed shared state would need a
#: round trip to consult, which is the cost it exists to avoid. Held in a dict
#: so the writers mutate rather than rebind — no `global` needed.
_state = {"cooldown_until": 0.0}


def _env(name: str) -> str:
    return os.getenv(name, "").strip()


def _positive_float(name: str, default: float) -> float:
    raw = _env(name)
    if not raw:
        return default
    try:
        parsed = float(raw)
    except ValueError:
        logger.warning("%s=%s is not a number; using %s", name, raw, default)
        return default
    if parsed <= 0:
        logger.warning("%s=%s is not positive; using %s", name, raw, default)
        return default
    return parsed


def base_url() -> str:
    """Serving endpoint, or empty when AAIE is not configured."""
    return _env("AIVO_AAIE_BASE_URL").rstrip("/")


def is_configured() -> bool:
    return bool(base_url())


def model_id() -> str:
    """The chain id for AAIE, e.g. ``aivo/aaie-v0``."""
    return MODEL_PREFIX + (_env("AIVO_AAIE_MODEL") or DEFAULT_MODEL)


def is_aaie(model: str | None) -> bool:
    return bool(model) and str(model).startswith(MODEL_PREFIX)


def timeout_seconds() -> float:
    return _positive_float("AIVO_AAIE_TIMEOUT_SECONDS", DEFAULT_TIMEOUT_SECONDS)


def cooldown_seconds() -> float:
    return _positive_float("AIVO_AAIE_COOLDOWN_SECONDS", DEFAULT_COOLDOWN_SECONDS)


def note_failure() -> None:
    """Open the breaker: skip AAIE until the cooldown expires."""
    _state["cooldown_until"] = time.monotonic() + cooldown_seconds()


def note_success() -> None:
    """Close the breaker after a good call, so recovery is immediate."""
    _state["cooldown_until"] = 0.0


def reset_breaker() -> None:
    """Test hook — clear cooldown state between cases."""
    note_success()


def in_cooldown() -> bool:
    return time.monotonic() < _state["cooldown_until"]


def is_available() -> bool:
    """Configured, and not inside a post-failure cooldown."""
    return is_configured() and not in_cooldown()


def chain_head() -> list[str]:
    """AAIE's contribution to a model chain: one entry, or none."""
    return [model_id()] if is_available() else []


def prepend(chain: list) -> list:
    """Put AAIE at the front of ``chain``, skipping it when unavailable.

    Idempotent: a chain that already leads with an AAIE id is returned with a
    single AAIE entry, so callers may apply this at more than one layer
    without stacking duplicates.
    """
    rest = [m for m in chain if not is_aaie(m)]
    return chain_head() + rest


def call_overrides(model: str) -> dict:
    """LiteLLM kwargs that turn an AAIE chain id into a real routed call.

    The ``aivo/`` id exists only inside our chain; the wire call is an
    OpenAI-compatible one against our own endpoint. ``api_key`` is always set
    because the OpenAI client rejects an absent key even when the endpoint
    does not check it.
    """
    served_model = model[len(MODEL_PREFIX):]
    return {
        "model": "openai/" + served_model,
        "api_base": base_url() + "/v1",
        "api_key": _env("AIVO_AAIE_API_KEY") or "aivo-local",
        "timeout": timeout_seconds(),
    }
