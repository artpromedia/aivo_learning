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

import re
from dataclasses import dataclass
from typing import Any

from matrix import SUCCESS_DIMENSIONS

#: CC-36 — the only admissible provenances for a GPU $/hour figure used in
#: hardware selection. A rate typed into a config or remembered from a
#: pricing page is an estimate, never evidence (mirrors
#: ``infra/runpod/aivo_runpod/costevidence.py``: cost facts come from the
#: billing export / control-plane record, never defaults).
MEASURED_RATE_SOURCES: tuple[str, ...] = (
    "runpod-billing-export",
    "runpod-control-plane-record",
)

_DIGEST_RE = re.compile(r"^sha256:[0-9a-f]{64}$")


@dataclass(frozen=True)
class InteractionSample:
    """One measured interaction with its per-dimension verdicts.

    ``measured`` (CC-36) is True only when the sample came from a real GPU
    endpoint with real per-dimension evaluators — a fake runtime or an
    estimate stays False and can exercise the arithmetic but never
    hardware selection."""

    request_id: str
    dimensions: dict[str, bool]
    latency_ms: float
    gpu_seconds: float
    measured: bool = False
    workload: str = ""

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
        # CC-36: sticky-false — the report is `measured` only when EVERY
        # sample was. Hardware selection (select_hardware) requires it.
        "measured": bool(samples) and all(s.measured for s in samples),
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


# ── CC-36: hardware selection — measured evidence only ────────────────


@dataclass(frozen=True)
class GpuRateEvidence:
    """Where a profile's $/GPU-hour figure came from. Selection refuses a
    rate without admissible provenance and a content digest of the
    underlying billing/control-plane record."""

    gpu_profile: str
    usd_per_hour: float
    source: str
    evidence_digest: str

    def validate(self) -> list[str]:
        issues: list[str] = []
        if not self.gpu_profile.strip():
            issues.append("rate-evidence-missing:gpuProfile")
        if not isinstance(self.usd_per_hour, int | float) or self.usd_per_hour <= 0:
            issues.append("rate-evidence-not-positive:usdPerHour")
        if self.source not in MEASURED_RATE_SOURCES:
            issues.append(
                f"rate-source-not-admissible:{self.source!r}: a $/hour figure must come "
                f"from one of {MEASURED_RATE_SOURCES} — a typed-in or remembered price "
                "is an estimate"
            )
        if not _DIGEST_RE.match(self.evidence_digest):
            issues.append("rate-evidence-digest-invalid: sha256:<64 hex> of the export required")
        return issues

    def to_dict(self) -> dict[str, Any]:
        return {
            "gpuProfile": self.gpu_profile,
            "usdPerHour": self.usd_per_hour,
            "source": self.source,
            "evidenceDigest": self.evidence_digest,
        }


class SelectionRefused(RuntimeError):
    """Hardware selection refused: no measured evidence. The message names
    every refused profile and why."""


def select_hardware(
    per_profile: dict[str, dict[str, Any]],
    rate_evidence: dict[str, GpuRateEvidence],
) -> dict[str, Any]:
    """Select the production GPU profile — from MEASURED evidence only.

    A profile is eligible only when its cost report says ``measured: true``
    (every underlying sample came from a real GPU endpoint), it has a
    computable cost per successful interaction, AND its $/hour rate has
    admissible provenance (:class:`GpuRateEvidence`). A report without the
    ``measured`` key is an estimate by definition (pre-CC-36 shape) and is
    refused. When NO profile qualifies the function raises
    :class:`SelectionRefused` — it never returns a best guess.
    """
    eligible: list[tuple[str, float]] = []
    refused: dict[str, list[str]] = {}
    for profile, report in sorted(per_profile.items()):
        reasons: list[str] = []
        if report.get("measured") is not True:
            reasons.append(
                "not-measured: the cost report is an estimate/fixture; selection "
                "requires measured=true rows from a real GPU endpoint"
            )
        cost = report.get("costPerSuccessfulInteractionUsd")
        if cost is None:
            reasons.append("no-computable-cost: zero successful interactions or blocked")
        rate = rate_evidence.get(profile)
        if rate is None:
            reasons.append("no-rate-evidence: $/hour provenance missing for this profile")
        else:
            reasons.extend(rate.validate())
        if reasons:
            refused[profile] = reasons
        else:
            eligible.append((profile, float(cost)))
    if not eligible:
        raise SelectionRefused(
            "BLOCKED_REAL_ENV: no GPU profile has measured cost-per-successful-"
            f"interaction evidence; refused profiles: {refused or 'none supplied'}"
        )
    eligible.sort(key=lambda pair: pair[1])
    return {
        "selected": eligible[0][0],
        "costPerSuccessfulInteractionUsd": eligible[0][1],
        "ranking": [{"gpuProfile": p, "costPerSuccessfulInteractionUsd": c} for p, c in eligible],
        "refused": {p: list(r) for p, r in sorted(refused.items())},
        "rateEvidence": {p: rate_evidence[p].to_dict() for p, _ in eligible if p in rate_evidence},
        "note": "selection from measured evidence only; estimates are refused, never ranked",
    }
