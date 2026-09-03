"""Off-policy evaluation for ``aivo-policy`` (CC-33) — honest by construction.

Every estimate here is a MEASUREMENT with the evidence a reader needs to
disbelieve it: the support of the logged behaviour under the target policy,
the effective sample size of the importance weights, the clipping that was
applied (and how often), and a seeded bootstrap confidence interval. A
report whose support / ESS / overlap evidence fails the configured floor is
``invalid``; a log with NO exploration (every behaviour propensity 1.0 —
the deterministic planner today) makes IPS / SNIPS / DR ``NOT_APPLICABLE``
by construction: the absence of exploration is never converted into an
uplift claim (``KT_POLICY_DATA_CONTRACT.md`` §4.3 rule 7).

Estimators (per logged row *i* with context x, logged action a, reward r,
behaviour propensity μ = P_b(a|x), target probability π = P_t(a|x),
importance weight w = min(clip, π/μ)):

* IPS    — mean(w·r)
* SNIPS  — Σ w·r / Σ w
* DM     — mean(Σ_a π(a|x)·q̂(x, a)) with a reward model q̂ fitted on TRAIN
* DR     — mean(DM_i + w·(r - q̂(x, a)))

``require_valid`` is the fail-closed reading: a claim built on an invalid
or NOT_APPLICABLE report raises :class:`OPEClaimRefused`.
"""

from __future__ import annotations

import math
import random
from collections.abc import Callable, Sequence
from dataclasses import dataclass, field
from typing import Any, Protocol

from aivo_ml.policy.dataset import PolicyEvent

OPE_METHOD_VERSION = "aivo-policy-ope/1.0.0"
ESTIMATORS: tuple[str, ...] = ("ips", "snips", "dm", "dr")


class TargetPolicy(Protocol):
    """A policy under evaluation: a distribution over the logged candidates."""

    name: str

    def probabilities(self, event: PolicyEvent) -> list[float]: ...


class RewardModel(Protocol):
    """q̂(x, a): expected reward of candidate ``index`` in ``event``."""

    def predict(self, event: PolicyEvent, index: int) -> float: ...


class OPEClaimRefused(RuntimeError):
    def __init__(self, reasons: Sequence[str]):
        super().__init__("off-policy claim refused: " + "; ".join(reasons))
        self.reasons = list(reasons)


@dataclass(frozen=True)
class OPEConfig:
    """Every knob that biases an estimate, recorded on the report."""

    #: Importance-weight ceiling (variance control; introduces bias — reported).
    clip: float = 10.0
    #: Target probability below which the logged action is "unsupported".
    support_floor: float = 1e-6
    min_ess: float = 30.0
    min_ess_fraction: float = 0.05
    #: Floor on the share of rows whose logged action the target supports.
    min_logged_action_support: float = 0.5
    #: Ceiling on the target's mean probability mass on actions the behaviour
    #: policy could never have taken (deterministic rows, μ = 1).
    max_unsupported_mass: float = 0.5
    bootstrap_samples: int = 200
    seed: int = 7
    ci_level: float = 0.95

    def validate(self) -> list[str]:
        issues: list[str] = []
        if self.clip <= 0:
            issues.append("clip must be positive")
        if not 0 < self.support_floor < 1:
            issues.append("support_floor must be in (0, 1)")
        if self.min_ess < 1:
            issues.append("min_ess must be >= 1")
        if not 0 < self.min_ess_fraction <= 1:
            issues.append("min_ess_fraction must be in (0, 1]")
        if not 0 <= self.min_logged_action_support <= 1:
            issues.append("min_logged_action_support must be in [0, 1]")
        if not 0 <= self.max_unsupported_mass <= 1:
            issues.append("max_unsupported_mass must be in [0, 1]")
        if self.bootstrap_samples < 10:
            issues.append("bootstrap_samples must be >= 10")
        if not 0.5 <= self.ci_level < 1:
            issues.append("ci_level must be in [0.5, 1)")
        return issues

    def to_dict(self) -> dict[str, Any]:
        return {
            "method": OPE_METHOD_VERSION,
            "clip": self.clip,
            "supportFloor": self.support_floor,
            "minEss": self.min_ess,
            "minEssFraction": self.min_ess_fraction,
            "minLoggedActionSupport": self.min_logged_action_support,
            "maxUnsupportedMass": self.max_unsupported_mass,
            "bootstrapSamples": self.bootstrap_samples,
            "seed": self.seed,
            "ciLevel": self.ci_level,
        }


@dataclass(frozen=True)
class Estimate:
    estimator: str
    value: float | None
    ci_lo: float | None
    ci_hi: float | None
    n: int
    #: Share of rows whose raw weight exceeded the clip (bias indicator).
    clipped_share: float
    status: str  # measured | NOT_APPLICABLE

    def to_dict(self) -> dict[str, Any]:
        return {
            "estimator": self.estimator,
            "value": _r(self.value),
            "ciLo": _r(self.ci_lo),
            "ciHi": _r(self.ci_hi),
            "n": self.n,
            "clippedShare": round(self.clipped_share, 6),
            "status": self.status,
        }


def _r(value: float | None) -> float | None:
    return None if value is None else round(value, 8)


@dataclass(frozen=True)
class SupportReport:
    rows_total: int
    rows_admissible: int
    rows_descriptive_only: int
    propensity_min: float | None
    propensity_max: float | None
    propensity_mean: float | None
    share_propensity_one: float | None
    #: Fraction of admissible rows whose logged action the target supports.
    logged_action_support: float | None
    #: mean_i min(1, π_i/μ_i) — 1 when the target never under-covers the log.
    mean_min_ratio: float | None
    #: Deterministic rows (μ = 1): mean target mass on never-logged actions.
    unsupported_mass: float | None
    deterministic_rows: int
    ess: float | None
    ess_fraction: float | None
    max_raw_weight: float | None
    clipped_rows: int
    clip: float

    def to_dict(self) -> dict[str, Any]:
        return {
            "rowsTotal": self.rows_total,
            "rowsAdmissible": self.rows_admissible,
            "rowsDescriptiveOnly": self.rows_descriptive_only,
            "propensityMin": _r(self.propensity_min),
            "propensityMax": _r(self.propensity_max),
            "propensityMean": _r(self.propensity_mean),
            "sharePropensityOne": _r(self.share_propensity_one),
            "loggedActionSupport": _r(self.logged_action_support),
            "meanMinRatio": _r(self.mean_min_ratio),
            "unsupportedMass": _r(self.unsupported_mass),
            "deterministicRows": self.deterministic_rows,
            "ess": _r(self.ess),
            "essFraction": _r(self.ess_fraction),
            "maxRawWeight": _r(self.max_raw_weight),
            "clippedRows": self.clipped_rows,
            "clip": self.clip,
        }


@dataclass
class OPEReport:
    policy_name: str
    behaviour_value: float | None
    estimates: dict[str, Estimate]
    support: SupportReport
    config: OPEConfig
    status: str  # valid | invalid | NOT_APPLICABLE
    reasons: list[str] = field(default_factory=list)

    @property
    def valid(self) -> bool:
        return self.status == "valid"

    def uplift(self, estimator: str = "dr") -> tuple[float | None, float | None, float | None]:
        """(point, ci_lo, ci_hi) of estimate - behaviour value, or Nones."""
        est = self.estimates.get(estimator)
        if est is None or est.value is None or self.behaviour_value is None:
            return None, None, None
        base = self.behaviour_value
        return (
            est.value - base,
            None if est.ci_lo is None else est.ci_lo - base,
            None if est.ci_hi is None else est.ci_hi - base,
        )

    def to_dict(self) -> dict[str, Any]:
        return {
            "policy": self.policy_name,
            "behaviourValue": _r(self.behaviour_value),
            "estimates": {k: v.to_dict() for k, v in sorted(self.estimates.items())},
            "support": self.support.to_dict(),
            "config": self.config.to_dict(),
            "status": self.status,
            "reasons": list(self.reasons),
        }


def require_valid(report: OPEReport) -> None:
    """Fail closed: no off-policy claim from an invalid / N/A report."""
    if not report.valid:
        raise OPEClaimRefused([f"ope-{report.status.lower().replace('_', '-')}", *report.reasons])


# ── Primitives (unit-tested against hand-computed values) ────────────


def effective_sample_size(weights: Sequence[float]) -> float:
    """Kish ESS: (Σw)² / Σw². 0 for an empty sequence."""
    total = sum(weights)
    squares = sum(w * w for w in weights)
    return (total * total / squares) if squares > 0 else 0.0


def importance_weights(
    events: Sequence[PolicyEvent], target: TargetPolicy, clip: float
) -> tuple[list[float], list[float]]:
    """(raw, clipped) weights π(a_i|x_i) / μ_i for every event."""
    raw: list[float] = []
    clipped: list[float] = []
    for event in events:
        pi = target.probabilities(event)[event.chosen_index]
        w = pi / event.propensity
        raw.append(w)
        clipped.append(min(clip, w))
    return raw, clipped


def bootstrap_ci(
    statistic: Callable[[Sequence[int]], float],
    n: int,
    samples: int,
    seed: int,
    level: float,
) -> tuple[float | None, float | None]:
    """Seeded percentile bootstrap over row indices. Deterministic."""
    if n == 0:
        return None, None
    rng = random.Random(seed)  # noqa: S311 — reproducible resampling, not security
    values: list[float] = []
    for _ in range(samples):
        indices = [rng.randrange(n) for _ in range(n)]
        values.append(statistic(indices))
    values.sort()
    alpha = (1.0 - level) / 2.0
    lo_index = min(len(values) - 1, max(0, math.floor(alpha * (len(values) - 1))))
    hi_index = min(len(values) - 1, max(0, math.ceil((1.0 - alpha) * (len(values) - 1))))
    return values[lo_index], values[hi_index]


def _mean(values: Sequence[float]) -> float | None:
    return (sum(values) / len(values)) if values else None


# ── Support ──────────────────────────────────────────────────────────


def support_report(
    events: Sequence[PolicyEvent], target: TargetPolicy, config: OPEConfig
) -> SupportReport:
    admissible = [e for e in events if e.ope_admissible]
    if not admissible:
        return SupportReport(
            rows_total=len(events),
            rows_admissible=0,
            rows_descriptive_only=len(events),
            propensity_min=None,
            propensity_max=None,
            propensity_mean=None,
            share_propensity_one=None,
            logged_action_support=None,
            mean_min_ratio=None,
            unsupported_mass=None,
            deterministic_rows=0,
            ess=None,
            ess_fraction=None,
            max_raw_weight=None,
            clipped_rows=0,
            clip=config.clip,
        )
    propensities = [e.propensity for e in admissible]
    raw, clipped = importance_weights(admissible, target, config.clip)
    supported = 0
    min_ratios: list[float] = []
    unsupported: list[float] = []
    for event in admissible:
        probs = target.probabilities(event)
        pi = probs[event.chosen_index]
        if pi >= config.support_floor:
            supported += 1
        min_ratios.append(min(1.0, pi / event.propensity))
        if event.propensity >= 1.0:
            unsupported.append(max(0.0, 1.0 - pi))
    ess = effective_sample_size(clipped)
    return SupportReport(
        rows_total=len(events),
        rows_admissible=len(admissible),
        rows_descriptive_only=len(events) - len(admissible),
        propensity_min=min(propensities),
        propensity_max=max(propensities),
        propensity_mean=_mean(propensities),
        share_propensity_one=sum(1 for p in propensities if p >= 1.0) / len(propensities),
        logged_action_support=supported / len(admissible),
        mean_min_ratio=_mean(min_ratios),
        unsupported_mass=_mean(unsupported),
        deterministic_rows=len(unsupported),
        ess=ess,
        ess_fraction=ess / len(admissible),
        max_raw_weight=max(raw),
        clipped_rows=sum(1 for w in raw if w > config.clip),
        clip=config.clip,
    )


def validity(support: SupportReport, config: OPEConfig) -> tuple[str, list[str]]:
    """``valid`` | ``invalid`` | ``NOT_APPLICABLE`` with every reason."""
    reasons: list[str] = []
    if support.rows_admissible == 0:
        return "invalid", ["no-ope-admissible-rows"]
    if support.share_propensity_one is not None and support.share_propensity_one >= 1.0:
        return "NOT_APPLICABLE", [
            "no-exploration: every behaviour propensity is 1.0 (deterministic planner); "
            "IPS/SNIPS/DR cannot estimate a counterfactual — only direct-method and "
            "planner-agreement metrics are admissible"
        ]
    if support.ess is not None and support.ess < config.min_ess:
        reasons.append(f"ess-below-floor:{support.ess:.2f}<{config.min_ess}")
    if support.ess_fraction is not None and support.ess_fraction < config.min_ess_fraction:
        reasons.append(
            f"ess-fraction-below-floor:{support.ess_fraction:.4f}<{config.min_ess_fraction}"
        )
    if (
        support.logged_action_support is not None
        and support.logged_action_support < config.min_logged_action_support
    ):
        reasons.append(
            f"logged-action-support-below-floor:{support.logged_action_support:.4f}"
            f"<{config.min_logged_action_support}"
        )
    if (
        support.unsupported_mass is not None
        and support.unsupported_mass > config.max_unsupported_mass
    ):
        reasons.append(
            f"unsupported-mass-above-ceiling:{support.unsupported_mass:.4f}"
            f">{config.max_unsupported_mass}"
        )
    return ("invalid" if reasons else "valid"), reasons


# ── Estimators ───────────────────────────────────────────────────────


def _estimate(
    name: str,
    terms: Sequence[float],
    config: OPEConfig,
    clipped_share: float,
    *,
    ratio_denominator: Sequence[float] | None = None,
) -> Estimate:
    n = len(terms)
    if n == 0:
        return Estimate(name, None, None, None, 0, clipped_share, "NOT_APPLICABLE")
    if ratio_denominator is None:

        def stat(indices: Sequence[int]) -> float:
            return sum(terms[i] for i in indices) / len(indices)

        value = sum(terms) / n
    else:
        den = ratio_denominator

        def stat(indices: Sequence[int]) -> float:
            d = sum(den[i] for i in indices)
            return (sum(terms[i] for i in indices) / d) if d > 0 else 0.0

        total = sum(den)
        value = (sum(terms) / total) if total > 0 else 0.0
    lo, hi = bootstrap_ci(stat, n, config.bootstrap_samples, config.seed, config.ci_level)
    return Estimate(name, value, lo, hi, n, clipped_share, "measured")


def ips(events: Sequence[PolicyEvent], target: TargetPolicy, config: OPEConfig) -> Estimate:
    raw, clipped = importance_weights(events, target, config.clip)
    share = (sum(1 for w in raw if w > config.clip) / len(raw)) if raw else 0.0
    return _estimate(
        "ips", [w * e.reward for w, e in zip(clipped, events, strict=True)], config, share
    )


def snips(events: Sequence[PolicyEvent], target: TargetPolicy, config: OPEConfig) -> Estimate:
    raw, clipped = importance_weights(events, target, config.clip)
    share = (sum(1 for w in raw if w > config.clip) / len(raw)) if raw else 0.0
    return _estimate(
        "snips",
        [w * e.reward for w, e in zip(clipped, events, strict=True)],
        config,
        share,
        ratio_denominator=clipped,
    )


def direct_method(
    events: Sequence[PolicyEvent],
    target: TargetPolicy,
    reward_model: RewardModel,
    config: OPEConfig,
) -> Estimate:
    terms: list[float] = []
    for event in events:
        probs = target.probabilities(event)
        terms.append(sum(p * reward_model.predict(event, i) for i, p in enumerate(probs)))
    return _estimate("dm", terms, config, 0.0)


def doubly_robust(
    events: Sequence[PolicyEvent],
    target: TargetPolicy,
    reward_model: RewardModel,
    config: OPEConfig,
) -> Estimate:
    raw, clipped = importance_weights(events, target, config.clip)
    share = (sum(1 for w in raw if w > config.clip) / len(raw)) if raw else 0.0
    terms: list[float] = []
    for w, event in zip(clipped, events, strict=True):
        probs = target.probabilities(event)
        dm = sum(p * reward_model.predict(event, i) for i, p in enumerate(probs))
        terms.append(dm + w * (event.reward - reward_model.predict(event, event.chosen_index)))
    return _estimate("dr", terms, config, share)


def evaluate_off_policy(
    events: Sequence[PolicyEvent],
    target: TargetPolicy,
    reward_model: RewardModel | None,
    config: OPEConfig | None = None,
) -> OPEReport:
    """The full report for one target policy over one (held-out) log.

    Descriptive-only rows (no behaviour policy) are excluded from every
    estimator and counted in the support report; NOT_APPLICABLE logs still
    carry the direct-method estimate (it needs no propensity) but the
    report's status makes any uplift claim refusable.
    """
    config = config or OPEConfig()
    problems = config.validate()
    if problems:
        raise ValueError("invalid OPE config: " + "; ".join(problems))
    admissible = [e for e in events if e.ope_admissible]
    support = support_report(events, target, config)
    status, reasons = validity(support, config)
    behaviour = _mean([e.reward for e in admissible])
    estimates: dict[str, Estimate] = {}
    if status == "NOT_APPLICABLE" or not admissible:
        na = Estimate("ips", None, None, None, len(admissible), 0.0, "NOT_APPLICABLE")
        estimates["ips"] = na
        estimates["snips"] = Estimate(
            "snips", None, None, None, len(admissible), 0.0, "NOT_APPLICABLE"
        )
        estimates["dr"] = Estimate("dr", None, None, None, len(admissible), 0.0, "NOT_APPLICABLE")
    else:
        estimates["ips"] = ips(admissible, target, config)
        estimates["snips"] = snips(admissible, target, config)
        if reward_model is not None:
            estimates["dr"] = doubly_robust(admissible, target, reward_model, config)
        else:
            estimates["dr"] = Estimate(
                "dr", None, None, None, len(admissible), 0.0, "NOT_APPLICABLE"
            )
    if reward_model is not None and admissible:
        estimates["dm"] = direct_method(admissible, target, reward_model, config)
    else:
        estimates["dm"] = Estimate("dm", None, None, None, len(admissible), 0.0, "NOT_APPLICABLE")
    return OPEReport(
        policy_name=target.name,
        behaviour_value=behaviour,
        estimates=estimates,
        support=support,
        config=config,
        status=status,
        reasons=reasons,
    )


__all__ = [
    "ESTIMATORS",
    "OPE_METHOD_VERSION",
    "Estimate",
    "OPEClaimRefused",
    "OPEConfig",
    "OPEReport",
    "RewardModel",
    "SupportReport",
    "TargetPolicy",
    "bootstrap_ci",
    "direct_method",
    "doubly_robust",
    "effective_sample_size",
    "evaluate_off_policy",
    "importance_weights",
    "ips",
    "require_valid",
    "snips",
    "support_report",
    "validity",
]
