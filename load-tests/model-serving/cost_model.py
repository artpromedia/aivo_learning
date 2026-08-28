"""Cost per successful learner interaction (Prompt 03, WS5).

THE production-GPU selection metric. A successful interaction passes ALL
seven dimensions (educational correctness, policy/accommodation
adherence, safety, privacy, schema validity, latency SLO, no cross-tenant
contamination) — raw tokens/second never selects hardware.

The calculator is arithmetic over MEASURED evidence: without real
measurements it refuses with BLOCKED_REAL_ENV rather than inventing a
number.
"""
from __future__ import annotations

from dataclasses import dataclass
from typing import Any

from matrix import SUCCESS_DIMENSIONS


@dataclass(frozen=True)
class InteractionSample:
    """One measured interaction with its per-dimension verdicts."""

    request_id: str
    dimensions: dict[str, bool]
    latency_ms: float
    gpu_seconds: float

    @property
    def successful(self) -> bool:
        return all(self.dimensions.get(d, False) for d in SUCCESS_DIMENSIONS)


class CostEvidenceMissing(RuntimeError):
    """No real measurements: the cost cannot be calculated, only blocked."""


def cost_per_successful_interaction(
    samples: list[InteractionSample],
    gpu_usd_per_hour: float,
    minimum_samples: int = 100,
) -> dict[str, Any]:
    """The selection metric, from real evidence only.

    total GPU spend over the sample window / number of SUCCESSFUL
    interactions. Failed interactions still spend GPU seconds — that cost
    is honestly carried by the successes, which is exactly why a cheap
    fast GPU with a high failure rate loses to a slower one that passes.
    """
    if gpu_usd_per_hour <= 0:
        raise ValueError("gpu_usd_per_hour must be positive")
    if len(samples) < minimum_samples:
        raise CostEvidenceMissing(
            f"BLOCKED_REAL_ENV: {len(samples)} sample(s) < minimum {minimum_samples} — "
            "cost per successful interaction is calculated from real evidence only"
        )
    total_gpu_seconds = sum(s.gpu_seconds for s in samples)
    successes = [s for s in samples if s.successful]
    total_cost = total_gpu_seconds / 3600.0 * gpu_usd_per_hour
    per_dimension_failures = {
        d: sum(1 for s in samples if not s.dimensions.get(d, False)) for d in SUCCESS_DIMENSIONS
    }
    return {
        "samples": len(samples),
        "successfulInteractions": len(successes),
        "successRate": round(len(successes) / len(samples), 4),
        "totalGpuSeconds": round(total_gpu_seconds, 2),
        "gpuUsdPerHour": gpu_usd_per_hour,
        "totalCostUsd": round(total_cost, 4),
        "costPerRequestUsd": round(total_cost / len(samples), 6),
        "costPerSuccessfulInteractionUsd": (
            round(total_cost / len(successes), 6) if successes else None
        ),
        "perDimensionFailures": per_dimension_failures,
        "note": "selection metric; raw tokens/second is telemetry, never selection",
    }


def compare_profiles(
    per_profile: dict[str, dict[str, Any]],
) -> dict[str, Any]:
    """Rank qualified profiles by cost per successful interaction. A
    profile without a computable cost (no successes / blocked) cannot win."""
    ranked = sorted(
        (
            (profile, report["costPerSuccessfulInteractionUsd"])
            for profile, report in per_profile.items()
            if report.get("costPerSuccessfulInteractionUsd") is not None
        ),
        key=lambda pair: pair[1],
    )
    return {
        "ranking": [{"gpuProfile": p, "costPerSuccessfulInteractionUsd": c} for p, c in ranked],
        "selected": ranked[0][0] if ranked else None,
        "selectedNote": (
            None
            if ranked
            else "no profile produced a computable cost from real evidence; selection is BLOCKED_REAL_ENV"
        ),
    }
