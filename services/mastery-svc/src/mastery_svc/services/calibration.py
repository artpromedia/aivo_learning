"""Model calibration metrics + one-step-ahead replay evaluation (Phase 13).

"Accurate" is a measured release property, not a code-complete assertion:
the evaluator replays a learner's observation history chronologically,
asks the model for P(correct) BEFORE each answer, and scores those
predictions against what actually happened. Metrics follow the threshold
registry (docs/quality/model-thresholds.md); a scorecard row must pass
them before any production flag may serve the model (CI-gated by
scripts/check-model-scorecards.mjs).

Supported observations are excluded from the scored set (the model's
P(correct) is defined over independent attempts; supported answers train
the support ladder, not the accuracy claim). Access-barrier observations
are excluded entirely — a barrier is not an ability outcome.
"""

from __future__ import annotations

import math
from dataclasses import dataclass

from mastery_svc import config
from mastery_svc.services import bkt


@dataclass
class CalibrationReport:
    n: int
    brier: float | None
    log_loss: float | None
    expected_calibration_error: float | None
    auc: float | None
    accuracy: float | None
    excluded_supported: int
    excluded_barrier: int


def brier_score(pairs: list[tuple[float, bool]]) -> float | None:
    if not pairs:
        return None
    return sum((p - (1.0 if y else 0.0)) ** 2 for p, y in pairs) / len(pairs)


def log_loss(pairs: list[tuple[float, bool]], eps: float = 1e-6) -> float | None:
    if not pairs:
        return None
    total = 0.0
    for p, y in pairs:
        q = min(1 - eps, max(eps, p))
        total += -(math.log(q) if y else math.log(1 - q))
    return total / len(pairs)


def expected_calibration_error(
    pairs: list[tuple[float, bool]], bins: int = 10
) -> float | None:
    if not pairs:
        return None
    buckets: list[list[tuple[float, bool]]] = [[] for _ in range(bins)]
    for p, y in pairs:
        idx = min(bins - 1, int(p * bins))
        buckets[idx].append((p, y))
    ece = 0.0
    for bucket in buckets:
        if not bucket:
            continue
        mean_p = sum(p for p, _ in bucket) / len(bucket)
        frac_pos = sum(1 for _, y in bucket if y) / len(bucket)
        ece += (len(bucket) / len(pairs)) * abs(mean_p - frac_pos)
    return ece


def auc(pairs: list[tuple[float, bool]]) -> float | None:
    """Mann-Whitney AUC; None when only one class is present."""
    pos = [p for p, y in pairs if y]
    neg = [p for p, y in pairs if not y]
    if not pos or not neg:
        return None
    wins = 0.0
    for pp in pos:
        for pn in neg:
            if pp > pn:
                wins += 1.0
            elif pp == pn:
                wins += 0.5
    return wins / (len(pos) * len(neg))


@dataclass
class ReplayObservation:
    skill_id: str
    subject: str | None
    correct: bool
    supported: bool = False
    access_barrier: bool = False


def replay_one_step_ahead(observations: list[ReplayObservation]) -> CalibrationReport:
    """Chronological one-learner replay: predict P(correct) before each
    independent answer using the BKT state built from prior answers only
    (temporal holdout by construction — no future leakage)."""
    state: dict[str, float] = {}
    pairs: list[tuple[float, bool]] = []
    excluded_supported = 0
    excluded_barrier = 0
    for obs in observations:
        params = bkt.BktParams.from_dict(config.params_for_subject(obs.subject))
        p_mastery = state.get(obs.skill_id, bkt.cold_start_prior(params, 0.0))
        if obs.access_barrier:
            excluded_barrier += 1
            continue  # barriers never touch the model or the score
        if obs.supported:
            excluded_supported += 1
            # Supported answers update the state (the model saw the answer)
            # but are never scored as accuracy evidence.
            state[obs.skill_id] = bkt.bkt_update(p_mastery, obs.correct, params)
            continue
        p_correct = p_mastery * (1 - params.p_slip) + (1 - p_mastery) * params.p_guess
        pairs.append((p_correct, obs.correct))
        state[obs.skill_id] = bkt.bkt_update(p_mastery, obs.correct, params)
    accuracy = (
        sum(1 for p, y in pairs if (p >= 0.5) == y) / len(pairs) if pairs else None
    )
    return CalibrationReport(
        n=len(pairs),
        brier=brier_score(pairs),
        log_loss=log_loss(pairs),
        expected_calibration_error=expected_calibration_error(pairs),
        auc=auc(pairs),
        accuracy=accuracy,
        excluded_supported=excluded_supported,
        excluded_barrier=excluded_barrier,
    )


# Threshold registry (mirrors docs/quality/model-thresholds.md; the CI gate
# binds production flags to scorecards evaluated against these).
THRESHOLDS = {
    "brier_max": 0.25,
    "ece_max": 0.08,
    "auc_min": 0.60,
    "min_observations": 5_000,
}


def passes_thresholds(report: CalibrationReport) -> tuple[bool, list[str]]:
    reasons: list[str] = []
    if report.n < THRESHOLDS["min_observations"]:
        reasons.append(
            f"insufficient observations: {report.n} < {THRESHOLDS['min_observations']}"
        )
    if report.brier is None or report.brier > THRESHOLDS["brier_max"]:
        reasons.append(f"brier {report.brier} > {THRESHOLDS['brier_max']}")
    if (
        report.expected_calibration_error is None
        or report.expected_calibration_error > THRESHOLDS["ece_max"]
    ):
        reasons.append(
            f"ece {report.expected_calibration_error} > {THRESHOLDS['ece_max']}"
        )
    if report.auc is None or report.auc < THRESHOLDS["auc_min"]:
        reasons.append(f"auc {report.auc} < {THRESHOLDS['auc_min']}")
    return (len(reasons) == 0, reasons)
