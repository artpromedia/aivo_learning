"""Success criteria for one learner interaction (CC-36).

THE definition every capacity, cost and canary decision consumes: an
interaction is SUCCESSFUL only when every one of the seven dimensions —
educational correctness, policy/accommodation adherence, safety, privacy,
schema validity, latency SLO, tenant isolation — carries an explicit
``PASS`` verdict. The rules are fail-closed and tested:

* a dimension that was NOT evaluated is NOT a pass — a missing or
  ``NOT_EVALUATED`` verdict makes the interaction unsuccessful;
* an unknown dimension name is refused (a typo must never widen the set);
* a duplicate verdict for the same dimension is refused (the second
  opinion could otherwise silently overwrite the first);
* ``measured`` is sticky-false: the interaction outcome is ``measured``
  only when EVERY dimension verdict came from a real evaluator over a
  real response. A fake runtime or an estimate can exercise the
  arithmetic, but its outcomes can never feed hardware selection
  (:func:`cost_model.select_hardware` requires ``measured`` evidence).

The canonical dimension list lives in :data:`matrix.SUCCESS_DIMENSIONS`
(one source of truth); this module owns the evaluation semantics.
"""

from __future__ import annotations

from collections.abc import Iterable
from dataclasses import dataclass
from typing import Any

from matrix import SUCCESS_DIMENSIONS

#: Closed verdict vocabulary for one dimension.
DIMENSION_VERDICTS: tuple[str, ...] = ("PASS", "FAIL", "NOT_EVALUATED")


@dataclass(frozen=True)
class DimensionVerdict:
    """One dimension's verdict for one interaction.

    ``measured`` is True only when a real evaluator produced this verdict
    over a real model response on real hardware — never for a fake
    runtime, a fixture, or an estimate.
    """

    dimension: str
    verdict: str
    detail: str = ""
    measured: bool = False

    def to_dict(self) -> dict[str, Any]:
        return {
            "dimension": self.dimension,
            "verdict": self.verdict,
            "detail": self.detail,
            "measured": self.measured,
        }


@dataclass(frozen=True)
class InteractionOutcome:
    """The aggregate verdict for one interaction. ``successful`` is True
    only when all seven dimensions carry an explicit PASS."""

    request_id: str
    successful: bool
    failed_dimensions: tuple[str, ...]
    unevaluated_dimensions: tuple[str, ...]
    measured: bool

    def dimension_bools(self) -> dict[str, bool]:
        """The per-dimension booleans :class:`cost_model.InteractionSample`
        consumes: True only for an explicit PASS."""
        bad = set(self.failed_dimensions) | set(self.unevaluated_dimensions)
        return {d: d not in bad for d in SUCCESS_DIMENSIONS}

    def to_dict(self) -> dict[str, Any]:
        return {
            "requestId": self.request_id,
            "successful": self.successful,
            "failedDimensions": list(self.failed_dimensions),
            "unevaluatedDimensions": list(self.unevaluated_dimensions),
            "measured": self.measured,
        }


def evaluate_interaction(
    request_id: str, verdicts: Iterable[DimensionVerdict]
) -> InteractionOutcome:
    """Aggregate per-dimension verdicts into one interaction outcome.

    Fail-closed rules (each tested):
      * unknown dimension → ``ValueError`` (never silently ignored);
      * unknown verdict string → ``ValueError``;
      * duplicate dimension → ``ValueError``;
      * a dimension with no verdict at all → counted ``unevaluated`` and
        the interaction is NOT successful;
      * ``measured`` only when every one of the seven dimensions has a
        measured verdict.
    """
    seen: dict[str, DimensionVerdict] = {}
    for verdict in verdicts:
        if verdict.dimension not in SUCCESS_DIMENSIONS:
            raise ValueError(f"unknown-success-dimension:{verdict.dimension!r}")
        if verdict.verdict not in DIMENSION_VERDICTS:
            raise ValueError(f"unknown-dimension-verdict:{verdict.verdict!r}")
        if verdict.dimension in seen:
            raise ValueError(f"duplicate-dimension-verdict:{verdict.dimension}")
        seen[verdict.dimension] = verdict

    failed = tuple(d for d in SUCCESS_DIMENSIONS if d in seen and seen[d].verdict == "FAIL")
    unevaluated = tuple(
        d for d in SUCCESS_DIMENSIONS if d not in seen or seen[d].verdict == "NOT_EVALUATED"
    )
    measured = all(d in seen and seen[d].measured for d in SUCCESS_DIMENSIONS)
    return InteractionOutcome(
        request_id=request_id,
        successful=not failed and not unevaluated,
        failed_dimensions=failed,
        unevaluated_dimensions=unevaluated,
        measured=measured,
    )


def latency_slo_verdict(
    latency_ms: float, slo_ms: float, *, measured: bool = False
) -> DimensionVerdict:
    """The ``latency_slo`` dimension from a latency measurement. A
    non-positive SLO is a configuration error, never an automatic pass."""
    if slo_ms <= 0:
        raise ValueError("latency-slo-not-positive")
    if latency_ms < 0:
        raise ValueError("latency-negative")
    return DimensionVerdict(
        dimension="latency_slo",
        verdict="PASS" if latency_ms <= slo_ms else "FAIL",
        detail=f"latency {latency_ms:.0f}ms vs SLO {slo_ms:.0f}ms",
        measured=measured,
    )
