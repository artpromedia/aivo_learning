"""The aivo-policy linear ranker (MTO Phase 9).

A small, fully-inspectable linear softmax policy over the allowlisted
feature vocabulary, trained by importance-weighted policy-gradient ascent
on logged rewards (the standard contextual-bandit correction: each logged
action's contribution is weighted by reward/propensity, so learning from
the deterministic planner's log does not just imitate the planner).

Evaluation is OFF-policy and honest:
  * SNIPS (self-normalized inverse propensity) estimates the trained
    policy's value on the TEMPORALLY HELD-OUT split, next to the logged
    behavior's own value — the comparison a promotion decision needs;
  * calibration (ECE over probability bins) measures whether the policy's
    confidence means anything.

The artifact is a content-addressed JSON document consumed by the
learning-svc SHADOW ranker only. Nothing here serves; the deterministic
planner remains the only decision-maker, and replacing it is explicitly
NOT this change (see MODEL_FAMILY_PLAN — aivo-policy is shadow-only).

Pure stdlib: the whole model is a weight vector; torch would be
obfuscation.
"""
from __future__ import annotations

import hashlib
import json
import math
from dataclasses import dataclass, field
from pathlib import Path

from aivo_ml.policy.dataset import (
    ALLOWED_FEATURES,
    PolicyEvent,
    SplitReport,
    temporal_split,
)

RANKER_ARTIFACT_KIND = "aivo-policy-linear-ranker"


@dataclass(frozen=True)
class RankerTrainingConfig:
    learning_rate: float = 0.1
    epochs: int = 40
    l2: float = 0.001
    eval_fraction: float = 0.2
    #: Importance weights are clipped to bound variance (standard IPS
    #: hygiene); recorded on the artifact because it biases the estimate.
    max_importance_weight: float = 10.0
    calibration_bins: int = 10

    def validate(self) -> list[str]:
        issues = []
        if self.learning_rate <= 0:
            issues.append("learning_rate must be positive")
        if self.epochs <= 0:
            issues.append("epochs must be positive")
        if self.l2 < 0:
            issues.append("l2 must be non-negative")
        if not 0 < self.eval_fraction < 1:
            issues.append("eval_fraction must be in (0,1)")
        if self.max_importance_weight <= 0:
            issues.append("max_importance_weight must be positive")
        return issues


def _score(weights: dict[str, float], features: dict[str, float]) -> float:
    return sum(weights.get(name, 0.0) * value for name, value in features.items())


def _softmax(scores: list[float]) -> list[float]:
    peak = max(scores)
    exps = [math.exp(s - peak) for s in scores]
    total = sum(exps)
    return [e / total for e in exps]


def _policy_probabilities(
    weights: dict[str, float], event: PolicyEvent
) -> tuple[list[float], int]:
    scores = [_score(weights, c.features) for c in event.candidates]
    chosen_index = next(
        i for i, c in enumerate(event.candidates) if c.skill_id == event.chosen_skill_id
    )
    return _softmax(scores), chosen_index


@dataclass
class TrainedPolicyRanker:
    """The content-addressed artifact the shadow ranker consumes."""

    weights: dict[str, float]
    feature_names: tuple[str, ...]
    config: RankerTrainingConfig
    split: SplitReport
    metrics: dict[str, float] = field(default_factory=dict)
    version: str = ""

    def score(self, features: dict[str, float]) -> float:
        return _score(self.weights, features)

    def rank(self, candidates: list[dict[str, float]]) -> list[int]:
        """Indices sorted best-first (deterministic tiebreak by index)."""
        scored = [(-_score(self.weights, f), i) for i, f in enumerate(candidates)]
        return [i for _s, i in sorted(scored)]

    def to_dict(self) -> dict:
        return {
            "kind": RANKER_ARTIFACT_KIND,
            "version": self.version,
            "weights": {k: round(v, 8) for k, v in sorted(self.weights.items())},
            "featureNames": list(self.feature_names),
            "config": {
                "learningRate": self.config.learning_rate,
                "epochs": self.config.epochs,
                "l2": self.config.l2,
                "evalFraction": self.config.eval_fraction,
                "maxImportanceWeight": self.config.max_importance_weight,
                "calibrationBins": self.config.calibration_bins,
            },
            "split": self.split.to_dict(),
            "metrics": {k: round(v, 6) for k, v in sorted(self.metrics.items())},
        }

    def digest(self) -> str:
        canonical = json.dumps(self.to_dict(), sort_keys=True, separators=(",", ":"))
        return "sha256:" + hashlib.sha256(canonical.encode("utf-8")).hexdigest()

    def save(self, path: str | Path) -> None:
        doc = self.to_dict()
        doc["digest"] = self.digest()
        Path(path).write_text(json.dumps(doc, indent=2, sort_keys=True) + "\n",
                              encoding="utf-8")

    @classmethod
    def load(cls, path: str | Path) -> TrainedPolicyRanker:
        raw = json.loads(Path(path).read_text(encoding="utf-8"))
        if raw.get("kind") != RANKER_ARTIFACT_KIND:
            raise ValueError(f"not a {RANKER_ARTIFACT_KIND} artifact")
        config_raw = raw.get("config") or {}
        split_raw = raw.get("split") or {}
        artifact = cls(
            weights={str(k): float(v) for k, v in (raw.get("weights") or {}).items()},
            feature_names=tuple(raw.get("featureNames") or ()),
            config=RankerTrainingConfig(
                learning_rate=float(config_raw.get("learningRate", 0.1)),
                epochs=int(config_raw.get("epochs", 40)),
                l2=float(config_raw.get("l2", 0.001)),
                eval_fraction=float(config_raw.get("evalFraction", 0.2)),
                max_importance_weight=float(config_raw.get("maxImportanceWeight", 10.0)),
                calibration_bins=int(config_raw.get("calibrationBins", 10)),
            ),
            split=SplitReport(
                train_events=int(split_raw.get("trainEvents", 0)),
                eval_events=int(split_raw.get("evalEvents", 0)),
                cutoff_decided_at=str(split_raw.get("cutoffDecidedAt", "")),
                leakage_dropped=int(split_raw.get("leakageDropped", 0)),
                train_learners=int(split_raw.get("trainLearners", 0)),
                eval_learners=int(split_raw.get("evalLearners", 0)),
            ),
            metrics={str(k): float(v) for k, v in (raw.get("metrics") or {}).items()},
            version=str(raw.get("version", "")),
        )
        claimed = raw.get("digest")
        if claimed and claimed != artifact.digest():
            raise ValueError("ranker artifact digest mismatch — refusing tampered weights")
        return artifact


def _snips(weights: dict[str, float], events: list[PolicyEvent], clip: float) -> float:
    """Self-normalized IPS estimate of the policy's value on logged data."""
    numerator, denominator = 0.0, 0.0
    for event in events:
        probabilities, chosen_index = _policy_probabilities(weights, event)
        importance = min(clip, probabilities[chosen_index] / event.propensity)
        numerator += importance * event.reward
        denominator += importance
    return numerator / denominator if denominator > 0 else 0.0


def _expected_calibration_error(
    weights: dict[str, float], events: list[PolicyEvent], bins: int
) -> float:
    """ECE of P(logged action) vs the observed positive-reward rate.

    Not a perfect calibration target for a bandit log, but an honest,
    mechanical one: a policy whose confidence tracks nothing shows up.
    """
    bucketed: dict[int, list[tuple[float, float]]] = {}
    for event in events:
        probabilities, chosen_index = _policy_probabilities(weights, event)
        p = probabilities[chosen_index]
        outcome = 1.0 if event.reward > 0 else 0.0
        bucketed.setdefault(min(bins - 1, int(p * bins)), []).append((p, outcome))
    total = sum(len(v) for v in bucketed.values())
    if total == 0:
        return 1.0
    ece = 0.0
    for bucket in bucketed.values():
        mean_p = sum(p for p, _o in bucket) / len(bucket)
        mean_outcome = sum(o for _p, o in bucket) / len(bucket)
        ece += (len(bucket) / total) * abs(mean_p - mean_outcome)
    return ece


def train_policy_ranker(
    events: list[PolicyEvent],
    config: RankerTrainingConfig | None = None,
) -> TrainedPolicyRanker:
    """Train on the temporal-train split, evaluate OFF-policy on the
    held-out split, and return the content-addressed artifact.

    Deterministic: zero-initialized weights, fixed iteration order — the
    same log always produces byte-identical weights.
    """
    config = config or RankerTrainingConfig()
    config_issues = config.validate()
    if config_issues:
        raise ValueError("invalid config: " + "; ".join(config_issues))

    train, eval_events, split = temporal_split(events, config.eval_fraction)
    weights: dict[str, float] = dict.fromkeys(sorted(ALLOWED_FEATURES), 0.0)

    for _epoch in range(config.epochs):
        gradients: dict[str, float] = dict.fromkeys(weights, 0.0)
        for event in train:
            probabilities, chosen_index = _policy_probabilities(weights, event)
            advantage = min(
                config.max_importance_weight, event.reward / event.propensity
            )
            # grad of log pi(a|x) for a linear softmax: phi(a) - E_pi[phi].
            for name in weights:
                chosen_value = event.candidates[chosen_index].features.get(name, 0.0)
                expected_value = sum(
                    p * c.features.get(name, 0.0)
                    for p, c in zip(probabilities, event.candidates, strict=True)
                )
                gradients[name] += advantage * (chosen_value - expected_value)
        scale = config.learning_rate / max(1, len(train))
        for name in list(weights):
            weights[name] += scale * gradients[name] - config.l2 * weights[name]

    behavior_value = (
        sum(e.reward for e in eval_events) / len(eval_events) if eval_events else 0.0
    )
    metrics = {
        "snipsValue": _snips(weights, eval_events, config.max_importance_weight)
        if eval_events
        else 0.0,
        "behaviorValue": behavior_value,
        "ece": _expected_calibration_error(weights, eval_events, config.calibration_bins)
        if eval_events
        else 1.0,
        "trainEvents": float(split.train_events),
        "evalEvents": float(split.eval_events),
    }

    artifact = TrainedPolicyRanker(
        weights=weights,
        feature_names=tuple(sorted(ALLOWED_FEATURES)),
        config=config,
        split=split,
        metrics=metrics,
    )
    # Version carries the weight digest so any retrain is a NEW version.
    content_digest = hashlib.sha256(
        json.dumps({k: round(v, 8) for k, v in sorted(weights.items())}).encode()
    ).hexdigest()[:12]
    artifact.version = f"aivo-policy-ranker/1.0.0+{content_digest}"
    return artifact
