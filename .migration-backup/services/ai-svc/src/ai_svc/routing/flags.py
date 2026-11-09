"""Feature flag, kill switch and staged rollout for dual-model routing.

Disabled by default. The stages are a LADDER the operator climbs with one
env var (``AIVO_DUAL_MODEL_ROLLOUT_STAGE``); every stage except ``ga`` keeps
some traffic on the legacy path, and the kill switch
(``AIVO_KILL_DUAL_MODEL_ROUTING=1``) or the flag itself
(``AIVO_FEATURE_DUAL_MODEL_ROUTING=false``) returns EVERY request to the
legacy chain instantly — no deploy, no restart.

  disabled        nothing is decided; the legacy chain serves everything
  internal_eval   decisions are computed for synthetic evaluation traffic
                  only; real learners stay on the legacy chain (shadow)
  shadow          every request gets a decision that is RECORDED but not
                  applied (compare, never serve)
  staff_synthetic staff tenants and synthetic traffic are served by the
                  router; everyone else shadows
  pilot_tenants   the named pilot tenants are served; everyone else shadows
  percentage      a deterministic tenant cohort (stable bucket) is served
  ga              everyone is served
"""

from __future__ import annotations

import json
import logging
import os

from ..services.self_hosted_route import cohort_bucket, is_aivo_model

logger = logging.getLogger("ai-svc.routing.flags")

FEATURE_ENV = "AIVO_FEATURE_DUAL_MODEL_ROUTING"
KILL_ENV = "AIVO_KILL_DUAL_MODEL_ROUTING"
STAGE_ENV = "AIVO_DUAL_MODEL_ROLLOUT_STAGE"
PILOT_TENANTS_ENV = "AIVO_DUAL_MODEL_PILOT_TENANTS"
STAFF_TENANTS_ENV = "AIVO_DUAL_MODEL_STAFF_TENANTS"
PERCENT_ENV = "AIVO_DUAL_MODEL_ROLLOUT_PERCENT"
SHARE_TARGET_ENV = "AIVO_DUAL_MODEL_DEFAULT_SHARE_TARGET"
COMPLEXITY_THRESHOLD_ENV = "AIVO_DUAL_MODEL_COMPLEXITY_THRESHOLD"
EXPERIMENT_ID_ENV = "AIVO_DUAL_MODEL_EXPERIMENT_ID"
DEFAULT_MODEL_ENV = "AIVO_DUAL_MODEL_DEFAULT_MODEL_ID"
ADVANCED_MODEL_ENV = "AIVO_DUAL_MODEL_ADVANCED_MODEL_ID"
REPEATED_FAILURE_THRESHOLD_ENV = "AIVO_DUAL_MODEL_REPEATED_FAILURE_THRESHOLD"

ROLLOUT_STAGES: tuple[str, ...] = (
    "disabled",
    "internal_eval",
    "shadow",
    "staff_synthetic",
    "pilot_tenants",
    "percentage",
    "ga",
)

DEFAULT_MODEL_ID = "aivo-tutor"
ADVANCED_MODEL_ID = "aivo-reasoner"
#: The operational default-pool share band (fraction of routed requests the
#: default pool should serve). Monitored, alerted — never enforced by
#: downgrading a request that needs the advanced pool.
SHARE_TARGET_MIN, SHARE_TARGET_MAX, SHARE_TARGET_DEFAULT = 0.70, 0.85, 0.80
COMPLEXITY_THRESHOLD_MIN, COMPLEXITY_THRESHOLD_MAX = 0.50, 0.95
COMPLEXITY_THRESHOLD_DEFAULT = 0.70
REPEATED_FAILURE_THRESHOLD_DEFAULT = 2

_TRUTHY = {"1", "true", "on", "yes"}


def _truthy(name: str) -> bool:
    return os.environ.get(name, "").strip().lower() in _TRUTHY


def feature_enabled() -> bool:
    """The flag is on AND the kill switch is not engaged."""
    return _truthy(FEATURE_ENV) and not _truthy(KILL_ENV)


def kill_switch_engaged() -> bool:
    return _truthy(KILL_ENV)


def rollout_stage() -> str:
    raw = os.environ.get(STAGE_ENV, "disabled").strip().lower() or "disabled"
    if raw not in ROLLOUT_STAGES:
        logger.warning(json.dumps({"event": "dual_model_rollout_stage_invalid", "value": raw}))
        return "disabled"
    return raw


def _csv(name: str) -> frozenset[str]:
    return frozenset(t.strip() for t in os.environ.get(name, "").split(",") if t.strip())


def pilot_tenants() -> frozenset[str]:
    return _csv(PILOT_TENANTS_ENV)


def staff_tenants() -> frozenset[str]:
    return _csv(STAFF_TENANTS_ENV)


def rollout_percent() -> int:
    raw = os.environ.get(PERCENT_ENV, "").strip()
    if not raw:
        return 0
    try:
        return max(0, min(100, int(raw)))
    except ValueError:
        logger.warning(json.dumps({"event": "dual_model_rollout_percent_invalid", "value": raw}))
        return 0


def _bounded_float(name: str, default: float, low: float, high: float) -> float:
    raw = os.environ.get(name, "").strip()
    if not raw:
        return default
    try:
        value = float(raw)
    except ValueError:
        logger.warning(json.dumps({"event": "dual_model_setting_invalid", "name": name}))
        return default
    return max(low, min(high, value))


def default_share_target() -> float:
    return _bounded_float(
        SHARE_TARGET_ENV, SHARE_TARGET_DEFAULT, SHARE_TARGET_MIN, SHARE_TARGET_MAX
    )


def complexity_threshold() -> float:
    return _bounded_float(
        COMPLEXITY_THRESHOLD_ENV,
        COMPLEXITY_THRESHOLD_DEFAULT,
        COMPLEXITY_THRESHOLD_MIN,
        COMPLEXITY_THRESHOLD_MAX,
    )


def repeated_failure_threshold() -> int:
    raw = os.environ.get(REPEATED_FAILURE_THRESHOLD_ENV, "").strip()
    try:
        return max(1, int(raw)) if raw else REPEATED_FAILURE_THRESHOLD_DEFAULT
    except ValueError:
        return REPEATED_FAILURE_THRESHOLD_DEFAULT


def experiment_id() -> str | None:
    raw = os.environ.get(EXPERIMENT_ID_ENV, "").strip()
    return raw[:64] if raw else None


def _model_id(name: str, default: str) -> str:
    raw = os.environ.get(name, "").strip()
    if raw and is_aivo_model(raw):
        return raw
    if raw:
        logger.warning(json.dumps({"event": "dual_model_model_id_ignored", "name": name}))
    return default


def default_model_id() -> str:
    return _model_id(DEFAULT_MODEL_ENV, DEFAULT_MODEL_ID)


def advanced_model_id() -> str:
    return _model_id(ADVANCED_MODEL_ENV, ADVANCED_MODEL_ID)


def resolve_mode(
    tenant_id: str | None,
    *,
    is_staff: bool = False,
    is_synthetic: bool = False,
) -> tuple[str, str]:
    """``(mode, reason_code)`` for one request: ``off`` (legacy chain, no
    decision), ``shadow`` (decide + record, never apply) or ``active``."""
    if kill_switch_engaged():
        return "off", "kill_switch"
    if not feature_enabled():
        return "off", "feature_disabled"
    stage = rollout_stage()
    staff = is_staff or (tenant_id is not None and tenant_id in staff_tenants())
    if stage == "disabled":
        return "off", "rollout_stage_off"
    if stage == "internal_eval":
        return ("active", "rollout_active") if is_synthetic else ("shadow", "rollout_shadow")
    if stage == "shadow":
        return "shadow", "rollout_shadow"
    if stage == "staff_synthetic":
        return (
            ("active", "rollout_active")
            if (staff or is_synthetic)
            else ("shadow", "rollout_shadow")
        )
    if stage == "pilot_tenants":
        if staff or is_synthetic or (tenant_id is not None and tenant_id in pilot_tenants()):
            return "active", "rollout_active"
        return "shadow", "rollout_shadow"
    if stage == "percentage":
        if staff or is_synthetic:
            return "active", "rollout_active"
        if tenant_id is None:
            return "shadow", "rollout_shadow"
        if cohort_bucket("dual-model-routing", tenant_id) < rollout_percent():
            return "active", "rollout_active"
        return "shadow", "rollout_shadow"
    return "active", "rollout_active"  # ga


def snapshot() -> dict[str, object]:
    """Operator-visible posture (readiness / health surfaces). No secrets."""
    return {
        "featureEnabled": feature_enabled(),
        "killSwitch": kill_switch_engaged(),
        "rolloutStage": rollout_stage(),
        "rolloutPercent": rollout_percent(),
        "pilotTenantCount": len(pilot_tenants()),
        "defaultShareTarget": default_share_target(),
        "complexityThreshold": complexity_threshold(),
        "experimentId": experiment_id(),
        "defaultModelId": default_model_id(),
        "advancedModelId": advanced_model_id(),
    }
