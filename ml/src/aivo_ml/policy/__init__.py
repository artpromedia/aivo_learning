"""aivo-policy ranker training (MTO Phase 9, CC-33) — shadow-only by contract.

Modules: ``features`` (closed allowlist + categorised denylist), ``dataset``
(contract-validated log, verified release loader, leakage-safe splits),
``ope`` (IPS / SNIPS / DM / DR with support, ESS, clipping and bootstrap
CIs — fail closed), ``trainer`` (approved multi-objective reward config,
interpretable baselines, the proposed CPU MLP ranker, the receipt written
by the loop), ``evaluate`` (calibration, coverage, planner disagreement,
per-slice regressions, constraint compliance, scorecard), ``artifact``
(signed bundle, shadow export, ladder binding, rollback), ``ranker`` and
``promotion`` (the original linear ranker and its promotion scorecard).
Nothing here serves a decision: the deterministic planner remains the
only production decision-maker.
"""

from aivo_ml.policy.dataset import (
    ALLOWED_FEATURES,
    PolicyCandidate,
    PolicyEvent,
    PolicyLog,
    PolicyLogContract,
    load_policy_events,
    load_released_policy_log,
    temporal_split,
    validate_event,
)
from aivo_ml.policy.features import FEATURE_ORDER, FEATURE_SCHEMA_VERSION
from aivo_ml.policy.promotion import (
    PromotionThresholds,
    RankerPromotionScorecard,
    dataset_digest,
    evaluate_promotion,
)
from aivo_ml.policy.ranker import (
    RankerTrainingConfig,
    TrainedPolicyRanker,
    train_policy_ranker,
)
from aivo_ml.policy.trainer import POLICY_MODEL_ID, POLICY_MODULE_VERSION

__all__ = [
    "ALLOWED_FEATURES",
    "FEATURE_ORDER",
    "FEATURE_SCHEMA_VERSION",
    "POLICY_MODEL_ID",
    "POLICY_MODULE_VERSION",
    "PolicyCandidate",
    "PolicyEvent",
    "PolicyLog",
    "PolicyLogContract",
    "PromotionThresholds",
    "RankerPromotionScorecard",
    "RankerTrainingConfig",
    "TrainedPolicyRanker",
    "dataset_digest",
    "evaluate_promotion",
    "load_policy_events",
    "load_released_policy_log",
    "temporal_split",
    "train_policy_ranker",
    "validate_event",
]
