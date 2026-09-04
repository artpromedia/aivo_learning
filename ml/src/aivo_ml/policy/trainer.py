"""``aivo-policy`` trainer (CC-33): interpretable baselines + the proposed
ranker, trained OFFLINE on a verified, contract-validated decision log.

What is trained, and why more than one thing:

* ``linear``   — the existing linear softmax policy (IPS-weighted policy
  gradient), the fully inspectable reference;
* ``logistic`` — a direct-method baseline: logistic regression on the
  chosen candidate's features → P(reward > 0), ranking by predicted value;
* ``pairwise`` — a pairwise (RankNet-style) linear scorer trained on
  chosen-vs-alternative preferences weighted by the composed reward;
* ``mlp``      — the PROPOSED ranker: a small tanh MLP softmax policy
  (torch, CPU, one thread, fixed seed) trained by clipped IPS policy
  gradient with an entropy term.

A more complex model is never selected without measurable value: the
evaluator compares every model's doubly-robust estimate against the
baselines with confidence intervals (``aivo_ml.policy.evaluate``).

The REWARD is multi-objective and comes from an APPROVED CONFIG INPUT
(:class:`RewardConfig`): weights over the closed reward-signal vocabulary
(``REWARD_SIGNAL_KINDS`` — banned proxies such as seat-time or compliance
are unrepresentable and refused by name), a no-harm constraint (a harmful
outcome kind or a frustration signal below the floor caps the reward at
the harm ceiling regardless of mastery gain), and an approval block. An
engagement-only objective is refused structurally; a config that is not
``APPROVED`` by learning science makes an execute run HOLD (the CLI) — the
fixture tests use ``SYNTHETIC_TEST`` approval, which the receipt, the
scorecard and the qualification gate all surface as a blocker.

The receipt (``aivo_ml.receipts.TrainingReceipt``) is written BY THE LOOP
from its own outcome: a planted crash yields ``failed`` + reason and no
signature; without a key the receipt stays unsigned.
"""

from __future__ import annotations

import json
import math
import re
import resource
import time
from collections.abc import Mapping, Sequence
from dataclasses import dataclass, field, replace
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from aivo_ml.corpus.release_families import digest_of
from aivo_ml.policy.dataset import (
    EXCLUDED_REWARD_PROXIES,
    OUTCOME_KINDS,
    REWARD_SIGNAL_KINDS,
    PolicyEvent,
    PolicyLog,
    PolicyLogContract,
    SplitReport,
    dataset_digest,
    leakage_issues,
    temporal_split,
)
from aivo_ml.policy.features import (
    FEATURE_DIMENSION,
    FEATURE_ORDER,
    FEATURE_SCHEMA_VERSION,
    feature_schema_digest,
    feature_vector,
)
from aivo_ml.receipts import (
    SigningKeyring,
    TrainingInputs,
    TrainingReceipt,
    TrainingRun,
    sign_receipt,
)

POLICY_MODEL_ID = "aivo-policy"
POLICY_MODULE_VERSION = "2.0.0"
TRACK = "track-b"
TRAINER_VERSION = "aivo-policy-trainer/2.0.0"
MODELS_FILE = "models.json"
SPLIT_FILE = "split.json"
TELEMETRY_FILE = "training-telemetry.json"
RECEIPT_FILE = "receipt.json"
REWARD_CONFIG_FILE = "reward-config.json"
MODEL_NAMES: tuple[str, ...] = ("linear", "logistic", "pairwise", "mlp")
PROPOSED_MODEL = "mlp"
BASELINE_MODELS: tuple[str, ...] = ("linear", "logistic", "pairwise")
APPROVAL_STATUSES: tuple[str, ...] = ("APPROVED", "PENDING_HUMAN_REVIEW", "SYNTHETIC_TEST")
LEARNING_OUTCOME_KINDS: tuple[str, ...] = ("mastery-gain", "goal-progress", "retention")
#: Reward-config versions are slash-namespaced tokens (``aivo-policy-reward/<name>``).
_REWARD_VERSION_RE = re.compile(r"^[a-z0-9][a-z0-9._:-]{0,60}/[a-z0-9][a-z0-9._:-]{0,60}$")


class TrainingRefused(ValueError):
    def __init__(self, issues: Sequence[str]):
        super().__init__("training refused: " + "; ".join(issues))
        self.issues = list(issues)


# ── Reward configuration (an approved input, never a constant) ───────


@dataclass(frozen=True)
class NoHarmConstraints:
    """No-harm rules applied AFTER the weighted sum: a harmful outcome or a
    frustration signal below the floor caps the reward at the ceiling, so a
    mastery gain can never be rewarded through a harmful path."""

    harmful_outcome_kinds: tuple[str, ...] = ("barrier-interrupted",)
    frustration_kind: str = "regulation-recovery"
    frustration_floor: float = -0.5
    harm_reward_ceiling: float = 0.0

    def validate(self) -> list[str]:
        issues: list[str] = []
        for kind in self.harmful_outcome_kinds:
            if kind not in OUTCOME_KINDS:
                issues.append(f"no-harm-outcome-kind-unknown:{kind}")
        if self.frustration_kind not in REWARD_SIGNAL_KINDS:
            issues.append(f"no-harm-frustration-kind-unknown:{self.frustration_kind}")
        if not -1.0 <= self.frustration_floor <= 1.0:
            issues.append("no-harm-frustration-floor-out-of-range")
        if not -1.0 <= self.harm_reward_ceiling <= 1.0:
            issues.append("no-harm-ceiling-out-of-range")
        return issues

    def to_dict(self) -> dict[str, Any]:
        return {
            "harmfulOutcomeKinds": list(self.harmful_outcome_kinds),
            "frustrationKind": self.frustration_kind,
            "frustrationFloor": self.frustration_floor,
            "harmRewardCeiling": self.harm_reward_ceiling,
        }

    @classmethod
    def from_dict(cls, raw: Mapping[str, Any]) -> NoHarmConstraints:
        return cls(
            harmful_outcome_kinds=tuple(str(k) for k in raw.get("harmfulOutcomeKinds", ())),
            frustration_kind=str(raw.get("frustrationKind", "regulation-recovery")),
            frustration_floor=float(raw.get("frustrationFloor", -0.5)),
            harm_reward_ceiling=float(raw.get("harmRewardCeiling", 0.0)),
        )


@dataclass(frozen=True)
class RewardApproval:
    """Who approved these weights. ``APPROVED`` needs a person, a date and a
    reference; ``SYNTHETIC_TEST`` is the fixture posture and blocks
    qualification; ``PENDING_HUMAN_REVIEW`` blocks execute runs."""

    status: str = "PENDING_HUMAN_REVIEW"
    approver: str = ""
    approved_at: str = ""
    reference: str = ""

    def validate(self) -> list[str]:
        issues: list[str] = []
        if self.status not in APPROVAL_STATUSES:
            issues.append(f"approval-status-unknown:{self.status}")
        if self.status == "APPROVED" and not (
            self.approver.strip() and self.approved_at.strip() and self.reference.strip()
        ):
            issues.append("approval-incomplete: APPROVED needs approver, approvedAt and reference")
        return issues

    def to_dict(self) -> dict[str, Any]:
        return {
            "status": self.status,
            "approver": self.approver,
            "approvedAt": self.approved_at,
            "reference": self.reference,
        }

    @classmethod
    def from_dict(cls, raw: Mapping[str, Any]) -> RewardApproval:
        return cls(
            status=str(raw.get("status", "PENDING_HUMAN_REVIEW")),
            approver=str(raw.get("approver", "") or ""),
            approved_at=str(raw.get("approvedAt", "") or ""),
            reference=str(raw.get("reference", "") or ""),
        )


@dataclass(frozen=True)
class RewardConfig:
    version: str
    weights: dict[str, float]
    no_harm: NoHarmConstraints = field(default_factory=NoHarmConstraints)
    approval: RewardApproval = field(default_factory=RewardApproval)
    #: Ceiling on the engagement share of the total absolute weight mass.
    max_engagement_share: float = 0.34

    def validate(self) -> list[str]:
        issues: list[str] = []
        if not _REWARD_VERSION_RE.match(self.version or ""):
            issues.append("reward-config-version-invalid: expected <namespace>/<name>")
        mass = 0.0
        for kind, weight in self.weights.items():
            if kind in EXCLUDED_REWARD_PROXIES:
                issues.append(f"banned-reward-proxy:{kind}")
                continue
            if kind not in REWARD_SIGNAL_KINDS:
                issues.append(f"reward-kind-unknown:{kind}")
                continue
            if not (isinstance(weight, int | float) and math.isfinite(weight) and abs(weight) <= 1):
                issues.append(f"reward-weight-out-of-range:{kind}")
                continue
            mass += abs(float(weight))
        if mass <= 0:
            issues.append("reward-weights-empty")
        else:
            engagement = abs(float(self.weights.get("productive-engagement", 0.0)))
            outcome_mass = sum(float(self.weights.get(k, 0.0)) for k in LEARNING_OUTCOME_KINDS)
            if engagement / mass > self.max_engagement_share or outcome_mass <= 0:
                issues.append(
                    "engagement-only-optimisation-refused: productive-engagement share "
                    f"{engagement / mass:.3f} > {self.max_engagement_share} or no positive "
                    "learning-outcome weight (mastery-gain / goal-progress / retention)"
                )
        issues.extend(self.no_harm.validate())
        issues.extend(self.approval.validate())
        return issues

    @property
    def approved_for_training(self) -> bool:
        return self.approval.status == "APPROVED"

    def compose(self, event: PolicyEvent) -> float:
        signals = dict(event.reward_signals)
        reward = sum(w * float(signals.get(kind, 0.0)) for kind, w in self.weights.items())
        harmed = event.outcome_kind in self.no_harm.harmful_outcome_kinds or (
            self.no_harm.frustration_kind in signals
            and signals[self.no_harm.frustration_kind] < self.no_harm.frustration_floor
        )
        if harmed:
            reward = min(reward, self.no_harm.harm_reward_ceiling)
        return max(-1.0, min(1.0, reward))

    def to_dict(self) -> dict[str, Any]:
        return {
            "kind": "aivo-policy-reward-config/1",
            "version": self.version,
            "weights": {k: float(v) for k, v in sorted(self.weights.items())},
            "noHarm": self.no_harm.to_dict(),
            "approval": self.approval.to_dict(),
            "maxEngagementShare": self.max_engagement_share,
        }

    def digest(self) -> str:
        return digest_of(self.to_dict())

    @classmethod
    def from_dict(cls, raw: Mapping[str, Any]) -> RewardConfig:
        if raw.get("kind") not in (None, "aivo-policy-reward-config/1"):
            raise TrainingRefused([f"reward-config-kind-unknown:{raw.get('kind')}"])
        return cls(
            version=str(raw.get("version", "")),
            weights={str(k): float(v) for k, v in (raw.get("weights") or {}).items()},
            no_harm=NoHarmConstraints.from_dict(raw.get("noHarm") or {}),
            approval=RewardApproval.from_dict(raw.get("approval") or {}),
            max_engagement_share=float(raw.get("maxEngagementShare", 0.34)),
        )


def reward_config_template() -> RewardConfig:
    """A balanced, PENDING template for learning science to review — never
    used for an execute run until its approval block says APPROVED."""
    return RewardConfig(
        version="aivo-policy-reward/template-1",
        weights={
            "mastery-gain": 0.40,
            "goal-progress": 0.15,
            "retention": 0.15,
            "productive-engagement": 0.10,
            "learner-agency": 0.10,
            "regulation-recovery": 0.10,
        },
    )


# ── Training configuration ───────────────────────────────────────────


@dataclass(frozen=True)
class PolicyTrainingConfig:
    seed: int = 7
    epochs: int = 40
    learning_rate: float = 0.05
    hidden: int = 8
    l2: float = 1e-3
    entropy: float = 0.01
    #: Importance-weight ceiling for the policy-gradient advantage.
    clip: float = 10.0
    eval_fraction: float = 0.2
    #: Contract default is 7 days; the fixture log spans hours, so tests pass 0.
    gap_seconds: float = 7 * 86400.0
    learner_disjoint: bool = True
    tenant_disjoint: bool = False
    outcome_closure: bool = True
    #: Softmax temperature of the direct-method baselines' induced policies.
    baseline_temperature: float = 1.0

    def validate(self) -> list[str]:
        issues: list[str] = []
        if self.epochs <= 0:
            issues.append("epochs must be positive")
        if self.learning_rate <= 0:
            issues.append("learning_rate must be positive")
        if not 1 <= self.hidden <= 64:
            issues.append("hidden must be in [1, 64] (a small, inspectable ranker)")
        if self.l2 < 0 or self.entropy < 0:
            issues.append("l2 / entropy must be non-negative")
        if self.clip <= 0:
            issues.append("clip must be positive")
        if not 0 < self.eval_fraction < 1:
            issues.append("eval_fraction must be in (0, 1)")
        if self.gap_seconds < 0:
            issues.append("gap_seconds must be >= 0")
        if self.baseline_temperature <= 0:
            issues.append("baseline_temperature must be positive")
        return issues

    def to_dict(self) -> dict[str, Any]:
        return {
            "trainer": TRAINER_VERSION,
            "seed": self.seed,
            "epochs": self.epochs,
            "learningRate": self.learning_rate,
            "hidden": self.hidden,
            "l2": self.l2,
            "entropy": self.entropy,
            "clip": self.clip,
            "evalFraction": self.eval_fraction,
            "gapSeconds": self.gap_seconds,
            "learnerDisjoint": self.learner_disjoint,
            "tenantDisjoint": self.tenant_disjoint,
            "outcomeClosure": self.outcome_closure,
            "baselineTemperature": self.baseline_temperature,
        }

    @classmethod
    def from_dict(cls, raw: Mapping[str, Any]) -> PolicyTrainingConfig:
        return cls(
            seed=int(raw.get("seed", 7)),
            epochs=int(raw.get("epochs", 40)),
            learning_rate=float(raw.get("learningRate", 0.05)),
            hidden=int(raw.get("hidden", 8)),
            l2=float(raw.get("l2", 1e-3)),
            entropy=float(raw.get("entropy", 0.01)),
            clip=float(raw.get("clip", 10.0)),
            eval_fraction=float(raw.get("evalFraction", 0.2)),
            gap_seconds=float(raw.get("gapSeconds", 7 * 86400.0)),
            learner_disjoint=bool(raw.get("learnerDisjoint", True)),
            tenant_disjoint=bool(raw.get("tenantDisjoint", False)),
            outcome_closure=bool(raw.get("outcomeClosure", True)),
            baseline_temperature=float(raw.get("baselineTemperature", 1.0)),
        )


# ── Shared numerics (pure Python so evaluation never depends on torch) ─


def softmax(scores: Sequence[float], temperature: float = 1.0) -> list[float]:
    scaled = [s / temperature for s in scores]
    peak = max(scaled)
    exps = [math.exp(s - peak) for s in scaled]
    total = sum(exps)
    return [e / total for e in exps]


def _sigmoid(x: float) -> float:
    if x >= 0:
        z = math.exp(-x)
        return 1.0 / (1.0 + z)
    z = math.exp(x)
    return z / (1.0 + z)


def _round(values: Sequence[float]) -> list[float]:
    return [round(float(v), 8) for v in values]


def _vectors(event: PolicyEvent) -> list[list[float]]:
    return [feature_vector(c.features) for c in event.candidates]


# ── Models ───────────────────────────────────────────────────────────


@dataclass(frozen=True)
class LinearPolicy:
    """Softmax over w·x (+ b). The inspectable reference and the shape the
    legacy shadow seam already consumes."""

    name: str
    weights: tuple[float, ...]
    bias: float = 0.0
    temperature: float = 1.0

    def score_vector(self, vec: Sequence[float]) -> float:
        return sum(w * x for w, x in zip(self.weights, vec, strict=True)) + self.bias

    def scores(self, event: PolicyEvent) -> list[float]:
        return [self.score_vector(vec) for vec in _vectors(event)]

    def probabilities(self, event: PolicyEvent) -> list[float]:
        return softmax(self.scores(event), self.temperature)

    def to_dict(self) -> dict[str, Any]:
        return {
            "type": "linear",
            "modelName": self.name,
            "featureOrder": list(FEATURE_ORDER),
            "weights": _round(self.weights),
            "bias": round(self.bias, 8),
            "temperature": self.temperature,
            "namedWeights": {
                n: round(w, 8) for n, w in zip(FEATURE_ORDER, self.weights, strict=True)
            },
        }

    @classmethod
    def from_dict(cls, raw: Mapping[str, Any]) -> LinearPolicy:
        return cls(
            name=str(raw["modelName"]),
            weights=tuple(float(v) for v in raw["weights"]),
            bias=float(raw.get("bias", 0.0)),
            temperature=float(raw.get("temperature", 1.0)),
        )


@dataclass(frozen=True)
class MLPPolicy:
    """tanh MLP softmax policy, evaluated in pure Python from the ROUNDED
    parameters the artifact carries (the same numbers the TS seam scores
    with, so Python evaluation and shadow scoring agree)."""

    name: str
    hidden_weights: tuple[tuple[float, ...], ...]  # [hidden][input]
    hidden_bias: tuple[float, ...]
    output_weights: tuple[float, ...]  # [hidden]
    output_bias: float

    def score_vector(self, vec: Sequence[float]) -> float:
        return self.score(vec)

    def score(self, vec: Sequence[float]) -> float:
        hidden = [
            math.tanh(sum(w * x for w, x in zip(row, vec, strict=True)) + b)
            for row, b in zip(self.hidden_weights, self.hidden_bias, strict=True)
        ]
        return (
            sum(w * h for w, h in zip(self.output_weights, hidden, strict=True)) + self.output_bias
        )

    def scores(self, event: PolicyEvent) -> list[float]:
        return [self.score(vec) for vec in _vectors(event)]

    def probabilities(self, event: PolicyEvent) -> list[float]:
        return softmax(self.scores(event))

    def to_dict(self) -> dict[str, Any]:
        return {
            "type": "mlp",
            "modelName": self.name,
            "featureOrder": list(FEATURE_ORDER),
            "activation": "tanh",
            "hiddenWeights": [_round(row) for row in self.hidden_weights],
            "hiddenBias": _round(self.hidden_bias),
            "outputWeights": _round(self.output_weights),
            "outputBias": round(self.output_bias, 8),
        }

    @classmethod
    def from_dict(cls, raw: Mapping[str, Any]) -> MLPPolicy:
        return cls(
            name=str(raw["modelName"]),
            hidden_weights=tuple(tuple(float(v) for v in row) for row in raw["hiddenWeights"]),
            hidden_bias=tuple(float(v) for v in raw["hiddenBias"]),
            output_weights=tuple(float(v) for v in raw["outputWeights"]),
            output_bias=float(raw.get("outputBias", 0.0)),
        )


@dataclass(frozen=True)
class RidgeRewardModel:
    """q̂(x, a) = w·x + b, ridge least squares on TRAIN (features of the
    chosen candidate → composed reward). The direct-method component."""

    weights: tuple[float, ...]
    bias: float
    l2: float

    def predict(self, event: PolicyEvent, index: int) -> float:
        vec = feature_vector(event.candidates[index].features)
        value = sum(w * x for w, x in zip(self.weights, vec, strict=True)) + self.bias
        return max(-1.0, min(1.0, value))

    def to_dict(self) -> dict[str, Any]:
        return {
            "type": "ridge-reward-model",
            "featureOrder": list(FEATURE_ORDER),
            "weights": _round(self.weights),
            "bias": round(self.bias, 8),
            "l2": self.l2,
        }

    @classmethod
    def from_dict(cls, raw: Mapping[str, Any]) -> RidgeRewardModel:
        return cls(
            weights=tuple(float(v) for v in raw["weights"]),
            bias=float(raw.get("bias", 0.0)),
            l2=float(raw.get("l2", 0.0)),
        )


def _solve(matrix: list[list[float]], rhs: list[float]) -> list[float]:
    """Gaussian elimination with partial pivoting (tiny systems only)."""
    n = len(rhs)
    a = [[*row, rhs[i]] for i, row in enumerate(matrix)]
    for col in range(n):
        pivot = max(range(col, n), key=lambda r: abs(a[r][col]))
        a[col], a[pivot] = a[pivot], a[col]
        if abs(a[col][col]) < 1e-12:
            continue
        for r in range(n):
            if r == col:
                continue
            factor = a[r][col] / a[col][col]
            for c in range(col, n + 1):
                a[r][c] -= factor * a[col][c]
    out: list[float] = []
    for i in range(n):
        out.append(a[i][n] / a[i][i] if abs(a[i][i]) >= 1e-12 else 0.0)
    return out


def fit_reward_model(
    events: Sequence[PolicyEvent], rewards: Sequence[float], l2: float
) -> RidgeRewardModel:
    d = FEATURE_DIMENSION + 1
    gram = [[0.0] * d for _ in range(d)]
    moment = [0.0] * d
    for event, reward in zip(events, rewards, strict=True):
        vec = [*feature_vector(event.candidates[event.chosen_index].features), 1.0]
        for i in range(d):
            moment[i] += vec[i] * reward
            for j in range(d):
                gram[i][j] += vec[i] * vec[j]
    for i in range(d - 1):
        gram[i][i] += l2 * max(1, len(events))
    solution = _solve(gram, moment)
    return RidgeRewardModel(weights=tuple(solution[:-1]), bias=solution[-1], l2=l2)


def train_linear_policy(
    events: Sequence[PolicyEvent], rewards: Sequence[float], config: PolicyTrainingConfig
) -> LinearPolicy:
    """Clipped-IPS policy gradient for a linear softmax policy (the original
    ``ranker.py`` algorithm, on the composed multi-objective reward)."""
    weights = [0.0] * FEATURE_DIMENSION
    for _epoch in range(config.epochs):
        grads = [0.0] * FEATURE_DIMENSION
        for event, reward in zip(events, rewards, strict=True):
            vectors = _vectors(event)
            scores = [sum(w * x for w, x in zip(weights, vec, strict=True)) for vec in vectors]
            probs = softmax(scores)
            chosen = event.chosen_index
            advantage = min(config.clip, 1.0 / event.propensity) * reward
            for k in range(FEATURE_DIMENSION):
                expected = sum(p * vec[k] for p, vec in zip(probs, vectors, strict=True))
                grads[k] += advantage * (vectors[chosen][k] - expected)
        scale = config.learning_rate / max(1, len(events))
        for k in range(FEATURE_DIMENSION):
            weights[k] += scale * grads[k] - config.l2 * weights[k]
    return LinearPolicy("linear", tuple(_round(weights)), 0.0, 1.0)


def train_logistic_baseline(
    events: Sequence[PolicyEvent], rewards: Sequence[float], config: PolicyTrainingConfig
) -> LinearPolicy:
    """Logistic regression P(reward > 0 | features of the chosen candidate);
    the induced policy is a softmax over the logits (direct-method ranker)."""
    weights = [0.0] * FEATURE_DIMENSION
    bias = 0.0
    labels = [1.0 if r > 0 else 0.0 for r in rewards]
    for _epoch in range(config.epochs):
        grads = [0.0] * FEATURE_DIMENSION
        grad_b = 0.0
        for event, label in zip(events, labels, strict=True):
            vec = feature_vector(event.candidates[event.chosen_index].features)
            p = _sigmoid(sum(w * x for w, x in zip(weights, vec, strict=True)) + bias)
            err = label - p
            for k in range(FEATURE_DIMENSION):
                grads[k] += err * vec[k]
            grad_b += err
        scale = config.learning_rate / max(1, len(events))
        for k in range(FEATURE_DIMENSION):
            weights[k] += scale * grads[k] - config.l2 * weights[k]
        bias += scale * grad_b
    return LinearPolicy(
        "logistic", tuple(_round(weights)), round(bias, 8), config.baseline_temperature
    )


def train_pairwise_baseline(
    events: Sequence[PolicyEvent], rewards: Sequence[float], config: PolicyTrainingConfig
) -> LinearPolicy:
    """Pairwise logistic (RankNet-style) linear scorer: for every event and
    every alternative, prefer the chosen candidate when the reward was
    positive and the alternative when it was negative, weighted by |reward|."""
    weights = [0.0] * FEATURE_DIMENSION
    for _epoch in range(config.epochs):
        grads = [0.0] * FEATURE_DIMENSION
        pairs = 0
        for event, reward in zip(events, rewards, strict=True):
            if reward == 0:
                continue
            vectors = _vectors(event)
            chosen = vectors[event.chosen_index]
            label = 1.0 if reward > 0 else 0.0
            for j, alt in enumerate(vectors):
                if j == event.chosen_index:
                    continue
                diff = [c - a for c, a in zip(chosen, alt, strict=True)]
                p = _sigmoid(sum(w * x for w, x in zip(weights, diff, strict=True)))
                err = (label - p) * abs(reward)
                for k in range(FEATURE_DIMENSION):
                    grads[k] += err * diff[k]
                pairs += 1
        scale = config.learning_rate / max(1, pairs)
        for k in range(FEATURE_DIMENSION):
            weights[k] += scale * grads[k] - config.l2 * weights[k]
    return LinearPolicy("pairwise", tuple(_round(weights)), 0.0, config.baseline_temperature)


def train_mlp_policy(
    events: Sequence[PolicyEvent],
    rewards: Sequence[float],
    config: PolicyTrainingConfig,
    *,
    crash_after_epoch: int | None = None,
    trace: list[float] | None = None,
) -> tuple[MLPPolicy, list[float]]:
    """The proposed ranker: clipped-IPS policy gradient with an entropy
    bonus, torch CPU, one thread, fixed seed. Returns the ROUNDED model
    and the per-epoch loss trace (``trace``, when given, is appended in
    place so a crash still leaves the epochs it completed on record)."""
    import torch

    torch.manual_seed(config.seed)
    torch.set_num_threads(1)
    n = len(events)
    max_k = max(len(e.candidates) for e in events)
    x = torch.zeros((n, max_k, FEATURE_DIMENSION), dtype=torch.float32)
    mask = torch.zeros((n, max_k), dtype=torch.bool)
    chosen = torch.zeros(n, dtype=torch.long)
    advantage = torch.zeros(n, dtype=torch.float32)
    for i, (event, reward) in enumerate(zip(events, rewards, strict=True)):
        for j, vec in enumerate(_vectors(event)):
            x[i, j] = torch.tensor(vec, dtype=torch.float32)
            mask[i, j] = True
        chosen[i] = event.chosen_index
        advantage[i] = min(config.clip, 1.0 / event.propensity) * reward

    hidden = torch.nn.Linear(FEATURE_DIMENSION, config.hidden)
    output = torch.nn.Linear(config.hidden, 1)
    params = list(hidden.parameters()) + list(output.parameters())
    optimiser = torch.optim.SGD(params, lr=config.learning_rate)
    losses: list[float] = trace if trace is not None else []
    for epoch in range(config.epochs):
        optimiser.zero_grad()
        scores = output(torch.tanh(hidden(x))).squeeze(-1)
        scores = scores.masked_fill(~mask, float("-inf"))
        log_probs = torch.log_softmax(scores, dim=1)
        chosen_log_prob = log_probs.gather(1, chosen.unsqueeze(1)).squeeze(1)
        probs = log_probs.exp().masked_fill(~mask, 0.0)
        entropy = -(probs * log_probs.masked_fill(~mask, 0.0)).sum(dim=1)
        l2 = sum((p * p).sum() for p in params)
        loss = (
            -(advantage * chosen_log_prob).mean() - config.entropy * entropy.mean() + config.l2 * l2
        )
        loss.backward()
        optimiser.step()
        losses.append(float(loss.item()))
        if crash_after_epoch is not None and epoch >= crash_after_epoch:
            raise RuntimeError(f"planted crash after epoch {epoch}")
    model = MLPPolicy(
        name="mlp",
        hidden_weights=tuple(tuple(_round(row)) for row in hidden.weight.detach().tolist()),
        hidden_bias=tuple(_round(hidden.bias.detach().tolist())),
        output_weights=tuple(_round(output.weight.detach().tolist()[0])),
        output_bias=round(float(output.bias.detach().item()), 8),
    )
    return model, losses


# ── The model set ────────────────────────────────────────────────────


@dataclass
class PolicyModelSet:
    models: dict[str, Any]  # name → LinearPolicy | MLPPolicy
    reward_model: RidgeRewardModel
    proposed: str = PROPOSED_MODEL
    training_config: PolicyTrainingConfig = field(default_factory=PolicyTrainingConfig)
    reward_config_digest: str = ""
    feature_schema_version: str = FEATURE_SCHEMA_VERSION
    feature_schema_digest: str = ""
    split_digest: str = ""
    dataset_digest: str = ""

    def to_dict(self) -> dict[str, Any]:
        return {
            "kind": "aivo-policy-models/2",
            "modelId": POLICY_MODEL_ID,
            "moduleVersion": POLICY_MODULE_VERSION,
            "featureSchemaVersion": self.feature_schema_version,
            "featureSchemaDigest": self.feature_schema_digest,
            "featureOrder": list(FEATURE_ORDER),
            "proposed": self.proposed,
            "baselines": list(BASELINE_MODELS),
            "models": {name: model.to_dict() for name, model in sorted(self.models.items())},
            "rewardModel": self.reward_model.to_dict(),
            "trainingConfig": self.training_config.to_dict(),
            "rewardConfigDigest": self.reward_config_digest,
            "splitDigest": self.split_digest,
            "datasetDigest": self.dataset_digest,
        }

    def digest(self) -> str:
        return digest_of(self.to_dict())

    @property
    def model_version(self) -> str:
        return f"aivo-policy-ranker/{POLICY_MODULE_VERSION}+{self.digest()[7:19]}"

    @classmethod
    def from_dict(cls, raw: Mapping[str, Any]) -> PolicyModelSet:
        if raw.get("kind") != "aivo-policy-models/2":
            raise TrainingRefused([f"models-kind-unknown:{raw.get('kind')}"])
        models: dict[str, Any] = {}
        for name, doc in (raw.get("models") or {}).items():
            if doc.get("type") == "mlp":
                models[str(name)] = MLPPolicy.from_dict(doc)
            elif doc.get("type") == "linear":
                models[str(name)] = LinearPolicy.from_dict(doc)
            else:
                raise TrainingRefused([f"model-type-unknown:{name}:{doc.get('type')}"])
        return cls(
            models=models,
            reward_model=RidgeRewardModel.from_dict(raw["rewardModel"]),
            proposed=str(raw.get("proposed", PROPOSED_MODEL)),
            training_config=PolicyTrainingConfig.from_dict(raw.get("trainingConfig") or {}),
            reward_config_digest=str(raw.get("rewardConfigDigest", "")),
            feature_schema_version=str(raw.get("featureSchemaVersion", "")),
            feature_schema_digest=str(raw.get("featureSchemaDigest", "")),
            split_digest=str(raw.get("splitDigest", "")),
            dataset_digest=str(raw.get("datasetDigest", "")),
        )


# ── Leakage probes ───────────────────────────────────────────────────


def future_feature_probe(
    events: Sequence[PolicyEvent], rewards: Sequence[float], threshold: float = 0.98
) -> dict[str, Any]:
    """|Pearson corr(feature of the chosen candidate, reward)| per feature; a
    feature that (near-)determines the reward is a post-outcome leak
    (CC-21 ``policy-post-outcome-leakage`` probe)."""
    n = len(events)
    flagged: list[str] = []
    correlations: dict[str, float | None] = {}
    if n < 3:
        return {"threshold": threshold, "correlations": {}, "flagged": [], "events": n}
    mean_r = sum(rewards) / n
    var_r = sum((r - mean_r) ** 2 for r in rewards)
    for k, name in enumerate(FEATURE_ORDER):
        values = [feature_vector(e.candidates[e.chosen_index].features)[k] for e in events]
        mean_v = sum(values) / n
        var_v = sum((v - mean_v) ** 2 for v in values)
        if var_v <= 0 or var_r <= 0:
            correlations[name] = None
            continue
        cov = sum((v - mean_v) * (r - mean_r) for v, r in zip(values, rewards, strict=True))
        corr = cov / math.sqrt(var_v * var_r)
        correlations[name] = round(corr, 6)
        if abs(corr) >= threshold:
            flagged.append(name)
    return {"threshold": threshold, "correlations": correlations, "flagged": flagged, "events": n}


# ── The run ──────────────────────────────────────────────────────────


@dataclass
class PolicyTrainingResult:
    receipt: TrainingReceipt
    model_set: PolicyModelSet | None
    split: SplitReport
    train: list[PolicyEvent]
    eval_events: list[PolicyEvent]
    telemetry: dict[str, Any]
    run_dir: Path


def _now() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def _peak_rss_mb() -> float:
    return round(resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / 1024.0, 3)


def _write(path: Path, payload: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, indent=2, sort_keys=True) + "\n", encoding="utf-8")


def compose_events(events: Sequence[PolicyEvent], reward_config: RewardConfig) -> list[PolicyEvent]:
    """Copies of ``events`` whose scalar ``reward`` is the composed
    multi-objective reward under ``reward_config``."""
    return [replace(e, reward=reward_config.compose(e)) for e in events]


def split_log(
    log: PolicyLog, config: PolicyTrainingConfig
) -> tuple[list[PolicyEvent], list[PolicyEvent], SplitReport]:
    """Temporal + learner-disjoint (+ gap, outcome closure, optional tenant
    disjointness) split of the OPE-admissible rows, re-checked independently."""
    admissible = log.ope_admissible_events
    if not admissible:
        raise TrainingRefused(["no-ope-admissible-rows: every row is descriptive-only"])
    train, eval_events, report = temporal_split(
        admissible,
        config.eval_fraction,
        config.learner_disjoint,
        gap_seconds=config.gap_seconds,
        tenant_disjoint=config.tenant_disjoint,
        outcome_closure=config.outcome_closure,
    )
    problems = leakage_issues(
        train,
        eval_events,
        gap_seconds=config.gap_seconds,
        tenant_disjoint=config.tenant_disjoint,
        outcome_closure=config.outcome_closure,
    )
    if problems:
        raise TrainingRefused([f"split-leakage:{p}" for p in problems])
    if not eval_events:
        raise TrainingRefused(["split-eval-empty-after-disjointness"])
    return train, eval_events, report


def train_policy(
    log: PolicyLog,
    reward_config: RewardConfig,
    config: PolicyTrainingConfig,
    run_dir: str | Path,
    *,
    keyring: SigningKeyring | None = None,
    signer: str = "aivo_ml.policy.trainer",
    code_sha: str | None = None,
    crash_after_epoch: int | None = None,
) -> PolicyTrainingResult:
    """Train every model on the temporal-train split and write the run
    directory (split, models, telemetry, receipt). The receipt is signed only
    for a COMPLETED run with a keyring; a crash is recorded, never hidden."""
    problems = [*config.validate(), *reward_config.validate()]
    if problems:
        raise TrainingRefused(problems)
    if log.contract.feature_version != FEATURE_SCHEMA_VERSION:
        raise TrainingRefused(
            [f"feature-schema-mismatch:{log.contract.feature_version}!={FEATURE_SCHEMA_VERSION}"]
        )
    run_path = Path(run_dir)
    run_path.mkdir(parents=True, exist_ok=True)
    train, eval_events, split = split_log(log, config)
    # The scalar reward every estimator sees is the COMPOSED multi-objective
    # reward (weights + no-harm), never the extraction's default column.
    train = compose_events(train, reward_config)
    eval_events = compose_events(eval_events, reward_config)
    rewards = [e.reward for e in train]
    probe = future_feature_probe(train, rewards)
    if probe["flagged"]:
        raise TrainingRefused([f"future-feature-suspected:{n}" for n in probe["flagged"]])
    _write(
        run_path / SPLIT_FILE,
        {
            "kind": "aivo-policy-split/2",
            "split": split.to_dict(),
            "contract": log.contract.to_dict(),
            "trainingConfig": config.to_dict(),
            "leakageIssues": [],
            "futureFeatureProbe": probe,
            "releaseSplitsHonoured": _release_split_summary(log, train, eval_events),
        },
    )
    _write(run_path / REWARD_CONFIG_FILE, reward_config.to_dict())

    started = _now()
    clock = time.perf_counter()
    status, failure = "completed", None
    model_set: PolicyModelSet | None = None
    losses: list[float] = []
    epochs_done = 0
    try:
        reward_model = fit_reward_model(train, rewards, config.l2)
        linear = train_linear_policy(train, rewards, config)
        logistic = train_logistic_baseline(train, rewards, config)
        pairwise = train_pairwise_baseline(train, rewards, config)
        mlp, _trace = train_mlp_policy(
            train, rewards, config, crash_after_epoch=crash_after_epoch, trace=losses
        )
        epochs_done = len(losses)
        model_set = PolicyModelSet(
            models={"linear": linear, "logistic": logistic, "pairwise": pairwise, "mlp": mlp},
            reward_model=reward_model,
            training_config=config,
            reward_config_digest=reward_config.digest(),
            feature_schema_digest=feature_schema_digest(),
            split_digest=digest_of(split.to_dict()),
            dataset_digest=log.digest(),
        )
        _write(run_path / MODELS_FILE, {**model_set.to_dict(), "modelsDigest": model_set.digest()})
    except Exception as exc:  # the receipt must record ANY failure honestly
        status, failure = "failed", f"{type(exc).__name__}: {exc}"[:400]
        epochs_done = len(losses)
    finished = _now()
    wall = time.perf_counter() - clock

    telemetry: dict[str, Any] = {
        "kind": "aivo-policy-training-telemetry/2",
        "trainer": TRAINER_VERSION,
        "device": "cpu",
        "torchThreads": 1,
        "environment": "cpu-fixture",
        "seed": config.seed,
        "epochsPlanned": config.epochs,
        "epochsCompleted": epochs_done,
        "trainEvents": len(train),
        "evalEvents": len(eval_events),
        "mlpLossTrace": [round(v, 8) for v in losses],
        "wallSeconds": round(wall, 3),
        "peakRssMb": _peak_rss_mb(),
        "cost": {
            "usd": None,
            "basis": "unavailable: no hourly rate (RunPod Pod pricing is BLOCKED_REAL_ENV here)",
        },
        "rewardConfigDigest": reward_config.digest(),
        "rewardConfigApproval": reward_config.approval.status,
        "status": status,
        "failureReason": failure,
    }
    _write(run_path / TELEMETRY_FILE, telemetry)

    artifact_digest = (
        model_set.digest() if model_set is not None else digest_of({"failed": failure})
    )
    receipt = TrainingReceipt(
        model_id=POLICY_MODEL_ID,
        model_version=model_set.model_version if model_set is not None else "",
        track=TRACK,
        artifact_digest=artifact_digest,
        inputs=TrainingInputs(
            corpus_manifest_digest=log.dataset_manifest_digest,
            # No tokenizer exists for a tabular ranker: the slot carries the
            # pinned FEATURE SCHEMA digest (stated in notes; tests pin it).
            tokenizer_digest=feature_schema_digest(),
            config_digest=digest_of(
                {
                    "trainingConfig": config.to_dict(),
                    "rewardConfigDigest": reward_config.digest(),
                    "contract": log.contract.to_dict(),
                    "splitDigest": digest_of(split.to_dict()),
                    "featureSchemaVersion": FEATURE_SCHEMA_VERSION,
                    "releaseManifestDigest": log.release_manifest_digest,
                    "datasetDigest": log.digest(),
                    "codeSha": code_sha,
                }
            ),
            data_origin=log.data_origin,
            base_model=None,
            base_model_license=None,
        ),
        run=TrainingRun(
            status=status,
            started_at=started,
            finished_at=finished,
            steps_completed=epochs_done,
            steps_planned=config.epochs,
            tokens_seen=len(train) * max(1, epochs_done),
            final_loss=losses[-1] if losses else None,
            failure_reason=failure,
            world_size=1,
        ),
        notes=(
            f"aivo-policy shadow-only ranker; tokenizerDigest slot = feature-schema digest "
            f"{FEATURE_SCHEMA_VERSION}; reward config {reward_config.version} approval "
            f"{reward_config.approval.status}; telemetry {digest_of(telemetry)}; environment cpu-fixture"
        ),
    )
    if status == "completed" and keyring is not None:
        sign_receipt(receipt, signer, keyring, finished)
    _write(run_path / RECEIPT_FILE, receipt.to_dict())
    return PolicyTrainingResult(
        receipt=receipt,
        model_set=model_set,
        split=split,
        train=train,
        eval_events=eval_events,
        telemetry=telemetry,
        run_dir=run_path,
    )


def _release_split_summary(
    log: PolicyLog, train: Sequence[PolicyEvent], eval_events: Sequence[PolicyEvent]
) -> dict[str, Any]:
    """How the trainer's temporal split relates to the RELEASE's own split
    (recorded so a reviewer can see both; neither is assumed)."""
    if not log.release_splits:
        return {"available": False}
    counts: dict[str, dict[str, int]] = {"train": {}, "eval": {}}
    for side, events in (("train", train), ("eval", eval_events)):
        for e in events:
            split = log.release_splits.get(e.decision_id, "unknown")
            counts[side][split] = counts[side].get(split, 0) + 1
    return {"available": True, "trainerSideByReleaseSplit": counts}


def load_run(
    run_dir: str | Path,
) -> tuple[PolicyModelSet, TrainingReceipt, SplitReport, dict[str, Any]]:
    """Read a run directory back, re-checking the models digest."""
    base = Path(run_dir)
    raw_models = json.loads((base / MODELS_FILE).read_text(encoding="utf-8"))
    claimed = raw_models.pop("modelsDigest", None)
    model_set = PolicyModelSet.from_dict(raw_models)
    if claimed != model_set.digest():
        raise TrainingRefused(["models-digest-mismatch: refusing tampered parameters"])
    receipt = TrainingReceipt.from_dict(
        json.loads((base / RECEIPT_FILE).read_text(encoding="utf-8"))
    )
    split_doc = json.loads((base / SPLIT_FILE).read_text(encoding="utf-8"))
    split = SplitReport.from_dict(split_doc.get("split") or {})
    reward_config = json.loads((base / REWARD_CONFIG_FILE).read_text(encoding="utf-8"))
    if receipt.artifact_digest != model_set.digest():
        raise TrainingRefused(["receipt-artifact-digest-mismatch"])
    return model_set, receipt, split, reward_config


def contract_for(log: PolicyLog) -> PolicyLogContract:
    return log.contract


__all__ = [
    "APPROVAL_STATUSES",
    "BASELINE_MODELS",
    "MODELS_FILE",
    "MODEL_NAMES",
    "POLICY_MODEL_ID",
    "POLICY_MODULE_VERSION",
    "PROPOSED_MODEL",
    "RECEIPT_FILE",
    "REWARD_CONFIG_FILE",
    "SPLIT_FILE",
    "TELEMETRY_FILE",
    "TRACK",
    "TRAINER_VERSION",
    "LinearPolicy",
    "MLPPolicy",
    "NoHarmConstraints",
    "PolicyModelSet",
    "PolicyTrainingConfig",
    "PolicyTrainingResult",
    "RewardApproval",
    "RewardConfig",
    "RidgeRewardModel",
    "TrainingRefused",
    "compose_events",
    "contract_for",
    "dataset_digest",
    "fit_reward_model",
    "future_feature_probe",
    "load_run",
    "reward_config_template",
    "softmax",
    "split_log",
    "train_linear_policy",
    "train_logistic_baseline",
    "train_mlp_policy",
    "train_pairwise_baseline",
    "train_policy",
]
