"""Preflight check for signed serving ceilings in ai-svc (WS3).

Mirrors ``services/model-serving-svc/src/model_serving_svc/serving_ceiling.py``
(same twin-literal discipline as ``plane_limits.py``): Python services share no
runtime package, and ``tests/test_ws3_model_serving_path.py`` asserts exact
parity against ``model_serving_svc.serving_ceiling.SIGNED_CEILINGS`` so the two
cannot drift.

Purpose: when every target owned model for a request is already guaranteed to
be refused by a signed serving ceiling for the request's ``trafficDataClass``
and deployment stage, ``llm_gateway.generate_completion`` short-circuits
immediately before entering the 5 s owned-plane timeout — eliminating wasted
tail latency while still recording the honest
``{"model": ..., "outcome": "self_hosted_fell_back", "reason": "serving_ceiling_refused"}``
route entries.

Security invariant: this preflight can ONLY narrow/short-circuit when the
gateway's signed ceiling would refuse. It NEVER grants serving authority;
``model-serving-svc`` remains the authoritative enforcer on every call that
reaches the plane.
"""

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass

#: Deployment ladder order (twin of ``model_serving_svc.contracts.DEPLOYMENT_STAGES``).
DEPLOYMENT_STAGES: tuple[str, ...] = (
    "offline",
    "shadow",
    "staging",
    "canary",
    "production",
)

#: Maps ai-svc's ``AIVO_DUAL_MODEL_ROLLOUT_STAGE`` values onto the serving
#: deployment ladder so ceiling stage checks work with either vocabulary.
_ROLLOUT_TO_DEPLOYMENT_STAGE: dict[str, str] = {
    "disabled": "offline",
    "internal_eval": "shadow",
    "shadow": "shadow",
    "staff_synthetic": "shadow",
    "pilot_tenants": "canary",
    "percentage": "canary",
    "ga": "production",
}


@dataclass(frozen=True)
class ServingCeilingSpec:
    model_id: str
    name: str
    max_stage: str
    allowed_data_classes: tuple[str, ...]


#: Twin of ``model_serving_svc.serving_ceiling.SIGNED_CEILINGS``.
#: Lifted ONLY together with a new signed reviewer verdict set in
#: ``model_serving_svc/serving_ceiling.py``.
OWNED_SERVING_CEILINGS: tuple[ServingCeilingSpec, ...] = (
    ServingCeilingSpec(
        model_id="aivo-tutor",
        name="internal_eval",
        max_stage="shadow",
        allowed_data_classes=("synthetic",),
    ),
    ServingCeilingSpec(
        model_id="aivo-reasoner",
        name="adaptation_only",
        max_stage="shadow",
        allowed_data_classes=("synthetic",),
    ),
)

_CEILING_BY_MODEL: dict[str, ServingCeilingSpec] = {
    c.model_id: c for c in OWNED_SERVING_CEILINGS
}


def ceiling_for(model_id: str) -> ServingCeilingSpec | None:
    """Return the mirrored signed serving ceiling for ``model_id``, if any."""
    return _CEILING_BY_MODEL.get(model_id)


def _stage_rank(stage: str) -> int:
    normalized = stage.strip().lower()
    mapped = _ROLLOUT_TO_DEPLOYMENT_STAGE.get(normalized, normalized)
    try:
        return DEPLOYMENT_STAGES.index(mapped)
    except ValueError:
        return len(DEPLOYMENT_STAGES)


def model_refused_by_ceiling(
    model_id: str,
    *,
    traffic_data_class: str,
    stage: str | None = None,
) -> bool:
    """True when ``model_id``'s signed serving ceiling would refuse this request."""
    ceiling = ceiling_for(model_id)
    if ceiling is None:
        return False
    if traffic_data_class not in ceiling.allowed_data_classes:
        return True
    if stage is not None and _stage_rank(stage) > _stage_rank(ceiling.max_stage):
        return True
    return False


def chain_refused_by_ceiling(
    models: Sequence[str],
    *,
    traffic_data_class: str,
    stage: str | None = None,
) -> list[dict[str, str]] | None:
    """If EVERY model in ``models`` would be refused by a signed serving
    ceiling, return the route entries to record on short-circuit; otherwise
    return ``None`` so the caller proceeds to the owned plane."""
    if not models:
        return None
    if not all(
        model_refused_by_ceiling(
            model_id,
            traffic_data_class=traffic_data_class,
            stage=stage,
        )
        for model_id in models
    ):
        return None
    return [
        {
            "model": model_id,
            "outcome": "self_hosted_fell_back",
            "reason": "serving_ceiling_refused",
        }
        for model_id in models
    ]


__all__ = [
    "DEPLOYMENT_STAGES",
    "OWNED_SERVING_CEILINGS",
    "ServingCeilingSpec",
    "ceiling_for",
    "chain_refused_by_ceiling",
    "model_refused_by_ceiling",
]
