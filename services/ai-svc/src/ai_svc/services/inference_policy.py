"""Inference mode, serving model and the AI kill switch (B08).

AIVO serves AI only from its own open-weight models through model-serving-svc.
``AIVO_INFERENCE_MODE`` has two values:

  ``self_hosted_only``  the default everywhere. Every text call goes to the
                        gateway with the serving model; any failure is a typed
                        unavailable state. LiteLLM is never called with a
                        vendor id, and audio/image processors are unavailable.
  ``hybrid``            the historical self-hosted-first / hosted-fallback
                        cascade. Honoured ONLY when ``AIVO_ENV=local``
                        (developer machines); anywhere else it is ignored and
                        logged, and production/staging refuse to boot with it.
"""

from __future__ import annotations

import json
import logging
import os
from collections.abc import Mapping

logger = logging.getLogger("ai-svc.inference_policy")

INFERENCE_MODE_ENV = "AIVO_INFERENCE_MODE"
SELF_HOSTED_ONLY = "self_hosted_only"
HYBRID = "hybrid"
INFERENCE_MODES: tuple[str, ...] = (SELF_HOSTED_ONLY, HYBRID)

SERVING_MODEL_ENV = "AIVO_SERVING_MODEL"
SERVING_MODEL_ID = "aivo-tutor"
VISION_MODEL_ENV = "AIVO_SELF_HOSTED_VISION_MODEL"
KILL_ENV = "AIVO_KILL_AI"

#: AIVO family ids that must never be selected for learner traffic, with the
#: registry/serving-ceiling reason. aivo-reasoner is approved for adaptation
#: only; aivo-educore is the offline CPU toy.
NEVER_SERVE: Mapping[str, str] = {
    "aivo-reasoner": "adaptation_only",
    "aivo-educore": "offline_not_servable",
}

#: Models whose registry record (ml/model-registry/<id>.json ``modalities``)
#: declares image input. Vision additionally needs an operator to name one in
#: AIVO_SELF_HOSTED_VISION_MODEL once a binding with image coverage exists.
IMAGE_CAPABLE_MODELS: frozenset[str] = frozenset({"aivo-tutor"})

#: Vendor credentials and endpoints whose presence in production or staging is
#: a boot failure (the value is never logged, only the name).
HOSTED_PROVIDER_ENV_VARS: tuple[str, ...] = (
    "ANTHROPIC_API_KEY",
    "OPENAI_API_KEY",
    "GEMINI_API_KEY",
    "GOOGLE_API_KEY",
    "GROQ_API_KEY",
    "OPENAI_API_BASE_URL",
)

_ENV_KEYS = ("AIVO_ENV", "APP_ENV", "ENVIRONMENT", "NODE_ENV", "DEPLOY_ENV", "ENV")
_TRUTHY = {"1", "true", "yes", "on"}


def _deployment_envs(env: Mapping[str, str]) -> set[str]:
    return {str(env.get(k, "")).strip().lower() for k in _ENV_KEYS} - {""}


def is_production_or_staging(env: Mapping[str, str] | None = None) -> bool:
    e = os.environ if env is None else env
    return bool(_deployment_envs(e) & {"production", "prod", "staging", "stage"})


def is_local(env: Mapping[str, str] | None = None) -> bool:
    e = os.environ if env is None else env
    return str(e.get("AIVO_ENV", "")).strip().lower() == "local"


def configured_inference_mode(env: Mapping[str, str] | None = None) -> str:
    """The raw configured value (unknown → ``self_hosted_only``)."""
    e = os.environ if env is None else env
    raw = str(e.get(INFERENCE_MODE_ENV, "")).strip().lower() or SELF_HOSTED_ONLY
    return raw if raw in INFERENCE_MODES else SELF_HOSTED_ONLY


def inference_mode(env: Mapping[str, str] | None = None) -> str:
    """The EFFECTIVE mode: ``hybrid`` only on a local developer machine."""
    e = os.environ if env is None else env
    mode = configured_inference_mode(e)
    if mode == HYBRID and not is_local(e):
        logger.warning(
            json.dumps({"event": "inference_mode_hybrid_ignored", "reason": "AIVO_ENV is not local"})
        )
        return SELF_HOSTED_ONLY
    return mode


def self_hosted_only(env: Mapping[str, str] | None = None) -> bool:
    return inference_mode(env) == SELF_HOSTED_ONLY


def servable_aivo_model(model_id: str | None) -> bool:
    return bool(model_id) and str(model_id).startswith("aivo-") and model_id not in NEVER_SERVE


def serving_model() -> str:
    """The one model learner traffic is served by (default ``aivo-tutor``).
    A configured id that is not a servable AIVO id is ignored and logged."""
    raw = os.environ.get(SERVING_MODEL_ENV, "").strip()
    if not raw:
        return SERVING_MODEL_ID
    if servable_aivo_model(raw):
        return raw
    logger.warning(
        json.dumps(
            {
                "event": "serving_model_ignored",
                "value": raw,
                "reason": NEVER_SERVE.get(raw, "not-an-aivo-family-id"),
            }
        )
    )
    return SERVING_MODEL_ID


def resolve_serving_model(candidates: list[str | None]) -> str:
    """First servable ``aivo-*`` id among the caller's preferences, else the
    serving model. Vendor ids and never-serve ids are skipped."""
    for candidate in candidates:
        if candidate and servable_aivo_model(candidate):
            return candidate
    return serving_model()


def vision_model() -> str | None:
    """The image-capable bound model the operator declared, or None (vision
    is then ``ai.processor_unavailable``)."""
    raw = os.environ.get(VISION_MODEL_ENV, "").strip()
    if raw and servable_aivo_model(raw) and raw in IMAGE_CAPABLE_MODELS:
        return raw
    if raw:
        logger.warning(json.dumps({"event": "vision_model_ignored", "value": raw}))
    return None


def ai_killed() -> bool:
    """``AIVO_KILL_AI`` — stops every model call (text, speech, image) at once.
    The enterprise flag ``aiKill`` reads the same variable."""
    return os.environ.get(KILL_ENV, "").strip().lower() in _TRUTHY


def assert_self_hosted_boot(env: Mapping[str, str] | None = None) -> None:
    """Production/staging boot guard: no vendor credentials, no hybrid mode."""
    e = dict(os.environ) if env is None else dict(env)
    if not is_production_or_staging(e):
        return
    present = [name for name in HOSTED_PROVIDER_ENV_VARS if str(e.get(name, "")).strip()]
    if present:
        raise RuntimeError(
            "ai-svc refuses to boot: hosted model provider configuration is set ("
            + ", ".join(present)
            + "). AIVO serves only its own models through model-serving-svc; "
            "remove these variables from the deployment."
        )
    raw_mode = str(e.get(INFERENCE_MODE_ENV, "")).strip().lower() or SELF_HOSTED_ONLY
    if raw_mode != SELF_HOSTED_ONLY:
        raise RuntimeError(
            f"ai-svc refuses to boot: {INFERENCE_MODE_ENV} must be {SELF_HOSTED_ONLY} "
            "in production and staging."
        )


def posture() -> dict[str, object]:
    """Operator-visible inference posture (no secrets)."""
    return {
        "inferenceMode": inference_mode(),
        "servingModel": serving_model(),
        "visionModel": vision_model(),
        "aiKilled": ai_killed(),
        "gatewayConfigured": bool(os.environ.get("AIVO_MODEL_GATEWAY_URL")),
    }
