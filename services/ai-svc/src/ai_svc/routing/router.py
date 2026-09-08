"""flags + policy → one :class:`RoutingDecision` per request."""

from __future__ import annotations

import json
import logging

from . import flags, metrics
from .policy import decide
from .taxonomy import TASK_TYPES, RoutingDecision, RoutingSignals

logger = logging.getLogger("ai-svc.routing")


def route(
    signals: RoutingSignals,
    *,
    tenant_id: str | None,
    is_staff: bool = False,
    is_synthetic: bool = False,
) -> RoutingDecision:
    """Decide for one request. ``mode == "off"`` means the legacy chain
    serves and nothing was decided; ``shadow`` means the decision is
    recorded beside the legacy answer; ``active`` means it is applied."""
    if signals.task_type not in TASK_TYPES:
        raise ValueError(f"unknown task type: {signals.task_type!r}")
    mode, mode_reason = flags.resolve_mode(tenant_id, is_staff=is_staff, is_synthetic=is_synthetic)
    if mode == "off":
        decision = RoutingDecision(
            mode="off",
            rollout_stage=flags.rollout_stage(),
            reason_codes=[mode_reason],
            policy_version="aivo-routing-policy/none",
            task_type=signals.task_type,
            tutor_key=signals.tutor_key,
            grade_band=signals.normalized().grade_band,
            surface=signals.normalized().surface,
            tenancy_kind=signals.normalized().tenancy_kind,
        )
        metrics.record_decision(decision)
        return decision
    decision = decide(
        signals,
        default_model=flags.default_model_id(),
        advanced_model=flags.advanced_model_id(),
        threshold=flags.complexity_threshold(),
        share_target=flags.default_share_target(),
        experiment_id=flags.experiment_id(),
        repeated_failure_threshold=flags.repeated_failure_threshold(),
    )
    decision = decision.model_copy(
        update={
            "mode": mode,
            "rollout_stage": flags.rollout_stage(),
            "reason_codes": [mode_reason, *decision.reason_codes],
        }
    )
    metrics.record_decision(decision)
    logger.info(
        json.dumps(
            {
                "event": "dual_model_routing_decision",
                "mode": decision.mode,
                **decision.receipt_view(),
            }
        )
    )
    return decision
