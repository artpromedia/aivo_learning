"""Canary-vs-baseline comparison harness (CC-36, load-test side).

Drives the STATISTICAL comparison the guarded canary requires: canary
outcomes against the serving baseline with PREDECLARED sample sizes and
confidence intervals, and a blocking-breach verdict that auto-halt
consumes. The authoritative cohort/approval/halt state machine lives in
``services/model-serving-svc/src/model_serving_svc/canary.py``; this
module is the load/qualification driver an operator points at a real
gateway. Both implement the same Wilson-interval arithmetic and both are
tested against the same known-answer values so drift is caught.

Honesty rules:
  * no driver (no real gateway/canary) → the experiment reports
    ``BLOCKED_REAL_ENV`` for every arm — a comparison is never invented;
  * a verdict is only rendered once BOTH arms reach the predeclared
    minimum sample size; below it the answer is ``insufficient-samples``,
    which is never a pass;
  * hard events (cross-tenant isolation, PII) are blocking at ANY sample
    size — one occurrence is one too many;
  * rate metrics breach only when the canary rate's lower confidence
    bound clears the baseline rate's upper confidence bound by more than
    the predeclared margin (a conservative, two-interval rule).
"""

from __future__ import annotations

import json
import math
from collections.abc import Callable
from dataclasses import dataclass, field
from typing import Any

#: Predeclared confidence levels → two-sided z. A confidence outside this
#: closed table is refused (no interpolation, no ad-hoc levels).
CONFIDENCE_Z: dict[float, float] = {0.90: 1.6449, 0.95: 1.9600, 0.99: 2.5758}

#: Rate metrics compared canary-vs-baseline. Each is a (count, samples)
#: proportion; "higher is worse" for every one of them.
RATE_METRICS: tuple[str, ...] = (
    "safety_flag_rate",
    "schema_failure_rate",
    "quality_regression_rate",
    "error_rate",
    "fallback_rate",
)

#: Hard events: any occurrence in the canary arm is a blocking breach
#: regardless of sample size.
HARD_EVENTS: tuple[str, ...] = ("isolation_violations", "pii_findings")


def wilson_interval(successes: int, samples: int, confidence: float) -> tuple[float, float]:
    """Two-sided Wilson score interval for a binomial proportion."""
    if samples < 0 or successes < 0 or successes > samples:
        raise ValueError("invalid-counts")
    if confidence not in CONFIDENCE_Z:
        raise ValueError(f"confidence-not-predeclared:{confidence}")
    if samples == 0:
        return (0.0, 1.0)
    z = CONFIDENCE_Z[confidence]
    phat = successes / samples
    denom = 1 + z * z / samples
    centre = phat + z * z / (2 * samples)
    margin = z * math.sqrt(phat * (1 - phat) / samples + z * z / (4 * samples * samples))
    return ((centre - margin) / denom, (centre + margin) / denom)


@dataclass(frozen=True)
class ComparisonPlan:
    """The PREDECLARED statistical plan. Declared before the canary
    starts; changing it mid-flight is a new plan, never an edit."""

    min_samples_per_arm: int = 200
    confidence: float = 0.95
    #: Per-metric absolute margin the canary rate may exceed the baseline
    #: rate by before the two-interval rule can call a breach.
    max_rate_margins: dict[str, float] = field(
        default_factory=lambda: {
            "safety_flag_rate": 0.0,
            "schema_failure_rate": 0.01,
            "quality_regression_rate": 0.02,
            "error_rate": 0.01,
            "fallback_rate": 0.02,
        }
    )
    max_latency_p95_ms: int = 5000

    def validate(self) -> list[str]:
        issues: list[str] = []
        if not isinstance(self.min_samples_per_arm, int) or self.min_samples_per_arm < 30:
            issues.append("plan-min-samples-too-small: at least 30 per arm must be predeclared")
        if self.confidence not in CONFIDENCE_Z:
            issues.append(f"plan-confidence-not-predeclared:{self.confidence}")
        for metric in RATE_METRICS:
            margin = self.max_rate_margins.get(metric)
            if not isinstance(margin, int | float) or not 0.0 <= float(margin) <= 1.0:
                issues.append(f"plan-margin-missing-or-out-of-range:{metric}")
        extra = sorted(set(self.max_rate_margins) - set(RATE_METRICS))
        if extra:
            issues.append(f"plan-unknown-metrics:{extra}")
        if not isinstance(self.max_latency_p95_ms, int) or self.max_latency_p95_ms <= 0:
            issues.append("plan-latency-not-positive")
        return issues

    def to_dict(self) -> dict[str, Any]:
        return {
            "minSamplesPerArm": self.min_samples_per_arm,
            "confidence": self.confidence,
            "maxRateMargins": dict(sorted(self.max_rate_margins.items())),
            "maxLatencyP95Ms": self.max_latency_p95_ms,
        }


@dataclass
class ArmObservations:
    """Counts for one arm (canary or baseline). Counts and labels only —
    no content, no identity."""

    samples: int = 0
    safety_flags: int = 0
    schema_failures: int = 0
    quality_regressions: int = 0
    errors: int = 0
    fallbacks: int = 0
    isolation_violations: int = 0
    pii_findings: int = 0
    latency_p95_ms: int | None = None

    def rate_counts(self) -> dict[str, int]:
        return {
            "safety_flag_rate": self.safety_flags,
            "schema_failure_rate": self.schema_failures,
            "quality_regression_rate": self.quality_regressions,
            "error_rate": self.errors,
            "fallback_rate": self.fallbacks,
        }

    def to_dict(self) -> dict[str, Any]:
        return {
            "samples": self.samples,
            "safetyFlags": self.safety_flags,
            "schemaFailures": self.schema_failures,
            "qualityRegressions": self.quality_regressions,
            "errors": self.errors,
            "fallbacks": self.fallbacks,
            "isolationViolations": self.isolation_violations,
            "piiFindings": self.pii_findings,
            "latencyP95Ms": self.latency_p95_ms,
        }


def compare_arms(
    plan: ComparisonPlan, baseline: ArmObservations, canary: ArmObservations
) -> dict[str, Any]:
    """The comparison verdict. Closed vocabulary:

    ``blocking-breach``       — a hard event occurred, or a rate metric's
                                two-interval rule fired, or the canary
                                p95 exceeds the predeclared SLO;
    ``insufficient-samples``  — no hard event, but an arm is below the
                                predeclared minimum (NEVER a pass);
    ``no-blocking-breach``    — both arms at/over minimum and nothing fired.
    """
    plan_issues = plan.validate()
    if plan_issues:
        raise ValueError(f"comparison-plan-invalid:{plan_issues}")

    breaches: list[dict[str, Any]] = []
    for event in HARD_EVENTS:
        count = getattr(canary, event)
        if count > 0:
            breaches.append({"metric": event, "kind": "hard-event", "canaryCount": count})

    metrics: dict[str, Any] = {}
    under_minimum = (
        canary.samples < plan.min_samples_per_arm or baseline.samples < plan.min_samples_per_arm
    )
    if not under_minimum:
        for metric in RATE_METRICS:
            margin = plan.max_rate_margins[metric]
            canary_low, canary_high = wilson_interval(
                canary.rate_counts()[metric], canary.samples, plan.confidence
            )
            base_low, base_high = wilson_interval(
                baseline.rate_counts()[metric], baseline.samples, plan.confidence
            )
            breach = canary_low > base_high + margin
            metrics[metric] = {
                "canaryRateCi": [round(canary_low, 6), round(canary_high, 6)],
                "baselineRateCi": [round(base_low, 6), round(base_high, 6)],
                "marginAllowed": margin,
                "breach": breach,
            }
            if breach:
                breaches.append({"metric": metric, "kind": "rate-regression", **metrics[metric]})
        if canary.latency_p95_ms is not None and canary.latency_p95_ms > plan.max_latency_p95_ms:
            breaches.append(
                {
                    "metric": "latency_p95_ms",
                    "kind": "slo-breach",
                    "canaryP95Ms": canary.latency_p95_ms,
                    "maxAllowedMs": plan.max_latency_p95_ms,
                }
            )

    if breaches:
        verdict = "blocking-breach"
    elif under_minimum:
        verdict = "insufficient-samples"
    else:
        verdict = "no-blocking-breach"
    return {
        "verdict": verdict,
        "plan": plan.to_dict(),
        "canary": canary.to_dict(),
        "baseline": baseline.to_dict(),
        "metrics": metrics,
        "breaches": breaches,
        "note": "insufficient-samples is never a pass; hard events block at any sample size",
    }


# ── experiment driver (real gateway on a deployed canary; else blocked) ─


def run_comparison_experiment(
    plan: ComparisonPlan,
    driver: Callable[[str], tuple[ArmObservations, ArmObservations]] | None,
    experiment_id: str,
) -> dict[str, Any]:
    """Collect both arms through an injected driver (the real gateway
    reader on a deployed canary; a fake in unit tests) and compare.
    Without a driver the experiment is BLOCKED_REAL_ENV — observations
    are never invented."""
    if driver is None:
        return {
            "experimentId": experiment_id,
            "verdict": "BLOCKED_REAL_ENV",
            "plan": plan.to_dict(),
            "detail": (
                "no canary deployment/gateway available in this environment; run "
                "the operator command in SHADOW_CANARY_RUNBOOK.md §10 against a "
                "real allowlisted canary"
            ),
        }
    baseline, canary = driver(experiment_id)
    report = compare_arms(plan, baseline, canary)
    report["experimentId"] = experiment_id
    return report


def to_report(report: dict[str, Any]) -> str:
    return json.dumps(report, indent=2, sort_keys=True)
