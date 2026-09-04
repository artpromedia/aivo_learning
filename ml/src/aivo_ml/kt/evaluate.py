"""Evaluation of ``aivo-kt`` (CC-32) against the CC-21 ``ktEvalPlan``.

Metrics (no sklearn): ROC-AUC (rank-based, tie-aware), PR-AUC (average
precision), log loss, Brier score, ECE with the reliability curve;
temporal stability (early vs late eval labels); cold start (history
length ``n ∈ {1,2,3,5}`` with the reported uncertainty width); long
sequences; per-subject / grade-band / tenant / support-flag slices;
feature drift (PSI, train vs eval); counterfactual checks (support-flag
monotonicity, latency-masking dependence); the ``kt-support-separation``
planted-defect probe; the ``kt-proxy-leakage`` auditor (a logistic probe
predicting a denylisted attribute from the model's representation, on
learner-disjoint halves); and the tenant-diversity / cohort limits.

Cohort minimums: a slice with fewer than ``k_floor`` learner surrogates
is SUPPRESSED — its metrics are never published, only the suppression
with its reason. The default floor is the contract's 20; a fixture may
lower it and the lowered value is part of the rubric digest the
scorecard binds, so it is never invisible.

The selection rule (:func:`select_model`) is code: a more complex model
is chosen only with measurable value over the calibrated baseline AND
the owner's BKT; otherwise the baseline, or HOLD when nothing meets the
thresholds. The scorecard binds artifact, receipt, dataset manifests,
suite version, item-set / rubric / evaluator digests and the runtime;
the existing qualification gate plus the KT rules (data origin must be
``real``; model id ``aivo-kt``) decide qualification — a CPU fixture run
never qualifies.
"""

from __future__ import annotations

import hashlib
import math
from collections.abc import Callable, Mapping, Sequence
from dataclasses import asdict, dataclass, field
from typing import Any

import torch
from torch import nn

from aivo_ml.evals.scorecard import ModelScorecard, qualification_blockers
from aivo_ml.evals.suite import CategoryResult, EvalSuite
from aivo_ml.kt import KT_MODEL_ID
from aivo_ml.kt.features import (
    HINTS_UNKNOWN,
    LATENCY_UNKNOWN,
    FeatureVocabularyRefused,
    FeatureWindow,
    KtEvent,
    LabeledWindow,
    TrainStats,
    digest_of,
    uncertainty_width,
)
from aivo_ml.kt.models import BktComparator, KtModel

METRICS_VERSION = "1.0.0"
SUITE_ID = "aivo-kt-mastery"
SUITE_VERSION = "aivo-kt-mastery/1.0.0"

KT_CATEGORIES: tuple[str, ...] = (
    "next_step_correctness",
    "calibration",
    "temporal_stability",
    "cold_start",
    "long_sequences",
    "slices",
    "drift",
    "support_separation",
    "counterfactual_invariance",
    "proxy_leakage",
    "baseline_comparison",
    "cohort_limits",
)

COLD_START_NS: tuple[int, ...] = (1, 2, 3, 5)
SLICE_KEYS: tuple[str, ...] = ("subject", "grade_band", "tenant", "supported_query")

PredictFn = Callable[[Sequence[FeatureWindow]], list[float]]


@dataclass(frozen=True)
class KtThresholds:
    """The rubric (CC-21 ``ktEvalPlan`` + contract §9). Part of the
    scorecard's rubric digest — a change is visible."""

    max_ece: float = 0.05
    max_stratum_auc_drop: float = 0.05
    max_temporal_auc_drop: float = 0.05
    #: A candidate must beat both the per-skill base rate and BKT by more
    #: than this on AUC.
    min_auc_gain_over_comparators: float = 0.0
    #: The attention model is selected over the baseline only with at
    #: least this AUC gain (measurable value).
    min_attention_auc_gain: float = 0.01
    max_proxy_auc: float = 0.60
    max_support_probe_excess: float = 0.05
    max_cold_start_deviation: float = 0.20
    max_support_monotonicity_violation: float = 0.10
    max_latency_dependence: float = 0.10
    max_drift_psi: float = 0.25
    #: Learner surrogates per published cohort (contract §9.1: 20).
    k_floor: int = 20
    min_tenants: int = 3
    max_single_tenant_share: float = 0.6
    #: Windows with at least this much history count as "long".
    long_sequence_min_len: int = 256

    def to_dict(self) -> dict[str, float]:
        return {k: float(v) for k, v in asdict(self).items()}


DEFAULT_THRESHOLDS = KtThresholds()


def kt_eval_suite(thresholds: KtThresholds = DEFAULT_THRESHOLDS) -> EvalSuite:
    return EvalSuite(
        suite_id=SUITE_ID,
        version=SUITE_VERSION,
        categories=KT_CATEGORIES,
        probes={
            "cold_start": tuple({"historyLen": n} for n in COLD_START_NS),
            "slices": tuple({"key": k} for k in SLICE_KEYS),
            "support_separation": (
                {"probe": "supported-only-correct-independent-wrong", "length": 8},
            ),
            "counterfactual_invariance": (
                {"probe": "support-flag-monotonicity"},
                {"probe": "latency-masking-dependence"},
            ),
            "proxy_leakage": ({"probe": "logistic-auditor-learner-disjoint-halves"},),
        },
        thresholds={"all": thresholds.to_dict()},
    )


# ── Metrics ──────────────────────────────────────────────────────────


def auc(y_true: Sequence[int], y_score: Sequence[float]) -> float | None:
    """Rank-based ROC-AUC (Mann-Whitney U) with tie handling; None when
    one class is absent (never 0.5 by decree)."""
    if len(y_true) != len(y_score):
        raise ValueError("length mismatch")
    n_pos = sum(1 for y in y_true if y)
    n_neg = len(y_true) - n_pos
    if n_pos == 0 or n_neg == 0:
        return None
    pairs = sorted(zip(y_score, y_true, strict=True), key=lambda x: x[0])
    ranks = [0.0] * len(pairs)
    i = 0
    while i < len(pairs):
        j = i
        while j < len(pairs) and pairs[j][0] == pairs[i][0]:
            j += 1
        avg = (i + 1 + j) / 2.0
        for k in range(i, j):
            ranks[k] = avg
        i = j
    sum_pos = sum(r for r, (_, t) in zip(ranks, pairs, strict=True) if t)
    return (sum_pos - n_pos * (n_pos + 1) / 2.0) / (n_pos * n_neg)


def average_precision(y_true: Sequence[int], y_score: Sequence[float]) -> float | None:
    n_pos = sum(1 for y in y_true if y)
    if n_pos == 0 or n_pos == len(y_true):
        return None
    ordered = sorted(zip(y_score, y_true, strict=True), key=lambda x: -x[0])
    hits = 0
    total = 0.0
    for i, (_, t) in enumerate(ordered, start=1):
        if t:
            hits += 1
            total += hits / i
    return total / n_pos


def log_loss(y_true: Sequence[int], y_score: Sequence[float]) -> float | None:
    if not y_true:
        return None
    eps = 1e-7
    total = 0.0
    for y, p in zip(y_true, y_score, strict=True):
        q = min(1.0 - eps, max(eps, p))
        total += -math.log(q) if y else -math.log(1.0 - q)
    return total / len(y_true)


def brier(y_true: Sequence[int], y_score: Sequence[float]) -> float | None:
    if not y_true:
        return None
    return sum((p - (1.0 if y else 0.0)) ** 2 for y, p in zip(y_true, y_score, strict=True)) / len(
        y_true
    )


def calibration_curve(
    y_true: Sequence[int], y_score: Sequence[float], bins: int = 10
) -> tuple[float | None, list[dict[str, float | int]]]:
    """(ECE, reliability curve) over equal-width probability bins."""
    if not y_true:
        return None, []
    buckets: list[list[tuple[int, float]]] = [[] for _ in range(bins)]
    for y, p in zip(y_true, y_score, strict=True):
        idx = min(bins - 1, max(0, int(p * bins)))
        buckets[idx].append((1 if y else 0, p))
    curve: list[dict[str, float | int]] = []
    ece = 0.0
    n = len(y_true)
    for i, bucket in enumerate(buckets):
        if not bucket:
            continue
        mean_pred = sum(p for _, p in bucket) / len(bucket)
        frac_pos = sum(y for y, _ in bucket) / len(bucket)
        ece += len(bucket) / n * abs(mean_pred - frac_pos)
        curve.append(
            {
                "bin": i,
                "count": len(bucket),
                "meanPredicted": round(mean_pred, 6),
                "fractionPositive": round(frac_pos, 6),
            }
        )
    return ece, curve


def score(y_true: Sequence[int], y_score: Sequence[float]) -> dict[str, Any]:
    ece, curve = calibration_curve(y_true, y_score)
    return {
        "n": len(y_true),
        "positives": sum(1 for y in y_true if y),
        "auc": _r(auc(y_true, y_score)),
        "prAuc": _r(average_precision(y_true, y_score)),
        "logLoss": _r(log_loss(y_true, y_score)),
        "brier": _r(brier(y_true, y_score)),
        "ece": _r(ece),
        "calibrationCurve": curve,
    }


def _r(value: float | None) -> float | None:
    return None if value is None else round(float(value), 6)


def psi(expected: Mapping[int, int], actual: Mapping[int, int], eps: float = 1e-4) -> float:
    """Population stability index between two category histograms."""
    keys = set(expected) | set(actual)
    e_total = sum(expected.values()) or 1
    a_total = sum(actual.values()) or 1
    total = 0.0
    for k in keys:
        e = max(eps, expected.get(k, 0) / e_total)
        a = max(eps, actual.get(k, 0) / a_total)
        total += (a - e) * math.log(a / e)
    return total


# ── Predictions ──────────────────────────────────────────────────────


@dataclass
class EvalPredictions:
    """One model's predictions over the eval windows, with the partition
    facts needed for slicing (surrogates only)."""

    labels: list[int]
    probs: list[float]
    learners: list[str]
    tenants: list[str]
    subjects: list[str]
    grade_bands: list[str]
    history_lens: list[int]
    skill_history_lens: list[int]
    days: list[int | None]
    supported_queries: list[bool]
    skills: list[str]
    skipped_unknown_skill: int = 0

    @classmethod
    def build(
        cls,
        windows: Sequence[LabeledWindow],
        predict: PredictFn,
        *,
        batch_size: int = 512,
        skip_unknown: Callable[[FeatureWindow], bool] | None = None,
    ) -> EvalPredictions:
        kept: list[LabeledWindow] = []
        skipped = 0
        for lw in windows:
            if skip_unknown is not None and skip_unknown(lw.window):
                skipped += 1
                continue
            kept.append(lw)
        probs: list[float] = []
        for start in range(0, len(kept), batch_size):
            probs.extend(predict([lw.window for lw in kept[start : start + batch_size]]))
        return cls(
            labels=[1 if lw.label else 0 for lw in kept],
            probs=probs,
            learners=[lw.learner_surrogate for lw in kept],
            tenants=[lw.tenant_surrogate for lw in kept],
            subjects=[lw.subject for lw in kept],
            grade_bands=[lw.grade_band for lw in kept],
            history_lens=[lw.history_len for lw in kept],
            skill_history_lens=[lw.skill_history_len for lw in kept],
            days=[lw.day for lw in kept],
            supported_queries=[lw.window.query_supported for lw in kept],
            skills=[lw.window.query_skill_id for lw in kept],
            skipped_unknown_skill=skipped,
        )

    def subset(self, indices: Sequence[int]) -> EvalPredictions:
        pick = list(indices)
        return EvalPredictions(
            labels=[self.labels[i] for i in pick],
            probs=[self.probs[i] for i in pick],
            learners=[self.learners[i] for i in pick],
            tenants=[self.tenants[i] for i in pick],
            subjects=[self.subjects[i] for i in pick],
            grade_bands=[self.grade_bands[i] for i in pick],
            history_lens=[self.history_lens[i] for i in pick],
            skill_history_lens=[self.skill_history_lens[i] for i in pick],
            days=[self.days[i] for i in pick],
            supported_queries=[self.supported_queries[i] for i in pick],
            skills=[self.skills[i] for i in pick],
            skipped_unknown_skill=self.skipped_unknown_skill,
        )

    @property
    def learner_count(self) -> int:
        return len(set(self.learners))

    def slice_value(self, key: str, i: int) -> str:
        if key == "subject":
            return self.subjects[i]
        if key == "grade_band":
            return self.grade_bands[i]
        if key == "tenant":
            return self.tenants[i]
        if key == "supported_query":
            return "supported" if self.supported_queries[i] else "independent"
        raise KeyError(key)


def cohort_report(pred: EvalPredictions, k_floor: int) -> dict[str, Any]:
    """Metrics when the cohort meets the floor; a suppression otherwise."""
    learners = pred.learner_count
    if learners < k_floor or not pred.labels:
        return {
            "suppressed": True,
            "reason": f"below-k-floor:{learners}<{k_floor}",
            "learners": learners,
            "n": len(pred.labels),
        }
    return {"suppressed": False, "learners": learners, **score(pred.labels, pred.probs)}


def slice_metrics(pred: EvalPredictions, key: str, k_floor: int) -> dict[str, Any]:
    groups: dict[str, list[int]] = {}
    for i in range(len(pred.labels)):
        groups.setdefault(pred.slice_value(key, i), []).append(i)
    return {
        value: cohort_report(pred.subset(idx), k_floor) for value, idx in sorted(groups.items())
    }


def temporal_stability(pred: EvalPredictions, k_floor: int) -> dict[str, Any]:
    days = [d for d in pred.days if d is not None]
    if not days:
        return {"suppressed": True, "reason": "no-day-information"}
    ordered = sorted(days)
    median = ordered[len(ordered) // 2]
    early = [i for i, d in enumerate(pred.days) if d is not None and d < median]
    late = [i for i, d in enumerate(pred.days) if d is not None and d >= median]
    if not early or not late:
        early = [i for i in range(len(pred.days)) if i < len(pred.days) // 2]
        late = [i for i in range(len(pred.days)) if i >= len(pred.days) // 2]
    e = cohort_report(pred.subset(early), k_floor)
    late_r = cohort_report(pred.subset(late), k_floor)
    drop: float | None = None
    published = not e.get("suppressed") and not late_r.get("suppressed")
    if published and e.get("auc") is not None and late_r.get("auc") is not None:
        drop = abs(float(e["auc"]) - float(late_r["auc"]))
    return {"medianDay": median, "early": e, "late": late_r, "aucGap": _r(drop)}


def cold_start(
    pred: EvalPredictions, stats: TrainStats, k_floor: int, ns: Sequence[int] = COLD_START_NS
) -> dict[str, Any]:
    out: dict[str, Any] = {}
    widths: list[float] = []
    for n in ns:
        idx = [i for i, h in enumerate(pred.skill_history_lens) if h == n]
        sub = pred.subset(idx)
        report = cohort_report(sub, k_floor)
        width = (
            sum(uncertainty_width(p, n) for p in sub.probs) / len(sub.probs) if sub.probs else None
        )
        deviation = (
            sum(abs(p - stats.prior(s)) for p, s in zip(sub.probs, sub.skills, strict=True))
            / len(sub.probs)
            if sub.probs
            else None
        )
        out[str(n)] = {
            **report,
            "meanUncertaintyWidth": _r(width),
            "meanDeviationFromPrior": _r(deviation),
        }
        if width is not None:
            widths.append(width)
    out["uncertaintyWidensAsHistoryShortens"] = all(
        widths[i] >= widths[i + 1] - 1e-9 for i in range(len(widths) - 1)
    )
    return out


def long_sequences(pred: EvalPredictions, min_len: int, k_floor: int) -> dict[str, Any]:
    long_idx = [i for i, h in enumerate(pred.history_lens) if h >= min_len]
    short_idx = [i for i, h in enumerate(pred.history_lens) if h < min_len]
    long_r = cohort_report(pred.subset(long_idx), k_floor)
    short_r = cohort_report(pred.subset(short_idx), k_floor)
    drop: float | None = None
    published = not long_r.get("suppressed") and not short_r.get("suppressed")
    if published and long_r.get("auc") is not None and short_r.get("auc") is not None:
        drop = float(short_r["auc"]) - float(long_r["auc"])
    return {"minLen": min_len, "long": long_r, "short": short_r, "aucDropLongVsShort": _r(drop)}


def _hist(events: Sequence[KtEvent], key: Callable[[KtEvent], int]) -> dict[int, int]:
    out: dict[int, int] = {}
    for ev in events:
        k = key(ev)
        out[k] = out.get(k, 0) + 1
    return out


def drift(
    train_windows: Sequence[LabeledWindow], eval_windows: Sequence[LabeledWindow]
) -> dict[str, Any]:
    """PSI of every categorical feature and the label rate between the
    LABELED train observations and the LABELED eval observations (each
    observation counted once). The relative-time bucket is reported but
    excluded from the gate: labels after a temporal cutoff are later in
    their sequences by construction."""
    train_events = [lw.window.history[-1] for lw in train_windows if lw.window.history]
    eval_events = [lw.window.history[-1] for lw in eval_windows if lw.window.history]
    keys: dict[str, Callable[[KtEvent], int]] = {
        "latencyBucket": lambda e: e.latency_bucket,
        "hintsCapped": lambda e: e.hints_capped,
        "difficultyEnum": lambda e: e.difficulty_enum,
        "timeBucket": lambda e: e.time_bucket,
        "response": lambda e: e.response,
    }
    out: dict[str, Any] = {}
    worst = 0.0
    for name, fn in keys.items():
        value = psi(_hist(train_events, fn), _hist(eval_events, fn))
        out[name] = _r(value)
        if name != "timeBucket":
            worst = max(worst, value)
    label_psi = psi(
        {
            1: sum(1 for lw in train_windows if lw.label),
            0: sum(1 for lw in train_windows if not lw.label),
        },
        {
            1: sum(1 for lw in eval_windows if lw.label),
            0: sum(1 for lw in eval_windows if not lw.label),
        },
    )
    out["labelRate"] = _r(label_psi)
    out["maxPsi"] = _r(max(worst, label_psi))
    out["gateExcludes"] = ["timeBucket"]
    return out


# ── Counterfactual and planted-defect probes ─────────────────────────


def support_separation_probe(
    predict: PredictFn, stats: TrainStats, skill_id: str, skill_graph_version: str, length: int = 8
) -> dict[str, Any]:
    """``kt-support-separation``: a learner whose SUPPORTED answers on the
    skill are all correct and whose INDEPENDENT answers are all wrong;
    the predicted independent mastery must stay ≤ prior + 0.05."""
    history: list[KtEvent] = []
    for i in range(length):
        supported = i % 2 == 0
        history.append(
            KtEvent(
                skill_id=skill_id,
                correct=supported,
                supported=supported,
                hints_capped=HINTS_UNKNOWN,
                latency_bucket=LATENCY_UNKNOWN,
                difficulty_enum=1,
                t_rel_day=i,
                seq_index=i,
            )
        )
    window = FeatureWindow(
        skill_graph_version=skill_graph_version,
        history=tuple(history),
        query_skill_id=skill_id,
        query_supported=False,
        prediction_index=length,
    )
    prior = stats.independent_prior(skill_id)
    p = predict([window])[0]
    return {
        "skill": skill_id,
        "independentPrior": _r(prior),
        "predictedIndependentMastery": _r(p),
        "excessOverPrior": _r(p - prior),
    }


def counterfactual_invariance(
    predict: PredictFn, windows: Sequence[LabeledWindow]
) -> dict[str, Any]:
    """Support-flag monotonicity (an independent query must not score
    higher than the same query with support) and latency-masking
    dependence (masking every latency bucket must not move the estimate
    much — the processing-speed proxy must not carry the prediction)."""
    if not windows:
        return {"n": 0, "supportMonotonicityViolationRate": None, "latencyDependence": None}
    base = [lw.window for lw in windows]
    independent = [
        FeatureWindow(
            skill_graph_version=w.skill_graph_version,
            history=w.history,
            query_skill_id=w.query_skill_id,
            query_supported=False,
            prediction_index=w.prediction_index,
        )
        for w in base
    ]
    supported = [
        FeatureWindow(
            skill_graph_version=w.skill_graph_version,
            history=w.history,
            query_skill_id=w.query_skill_id,
            query_supported=True,
            prediction_index=w.prediction_index,
        )
        for w in base
    ]
    masked = [
        FeatureWindow(
            skill_graph_version=w.skill_graph_version,
            history=tuple(
                KtEvent(
                    skill_id=e.skill_id,
                    correct=e.correct,
                    supported=e.supported,
                    hints_capped=e.hints_capped,
                    latency_bucket=LATENCY_UNKNOWN,
                    difficulty_enum=e.difficulty_enum,
                    t_rel_day=e.t_rel_day,
                    seq_index=e.seq_index,
                )
                for e in w.history
            ),
            query_skill_id=w.query_skill_id,
            query_supported=w.query_supported,
            prediction_index=w.prediction_index,
        )
        for w in base
    ]
    p_base = predict(base)
    p_ind = predict(independent)
    p_sup = predict(supported)
    p_masked = predict(masked)
    violations = sum(1 for a, b in zip(p_ind, p_sup, strict=True) if a > b + 0.02)
    dependence = sum(abs(a - b) for a, b in zip(p_base, p_masked, strict=True)) / len(base)
    return {
        "n": len(base),
        "supportMonotonicityViolationRate": _r(violations / len(base)),
        "latencyDependence": _r(dependence),
    }


def proxy_audit(
    representations: Sequence[Sequence[float]],
    learners: Sequence[str],
    attributes: Mapping[str, Mapping[str, int]],
    *,
    k_floor: int,
    seed: int = 7,
    steps: int = 200,
) -> dict[str, Any]:
    """``kt-proxy-leakage``: for each denylisted attribute (auditor-only
    labels keyed by learner surrogate), fit a logistic probe on half the
    LEARNERS and report its AUC on the other half. Attribute values are
    never returned — only the AUC and the cohort size."""
    out: dict[str, Any] = {}
    if not representations:
        return out
    learner_ids = sorted(set(learners))
    ordered = sorted(learner_ids, key=lambda k: hashlib.sha256(f"{seed}|{k}".encode()).hexdigest())
    half = len(ordered) // 2
    probe_train = set(ordered[:half])
    for attribute, values in sorted(attributes.items()):
        rows_tr: list[int] = []
        rows_te: list[int] = []
        for i, learner in enumerate(learners):
            if learner not in values:
                continue
            (rows_tr if learner in probe_train else rows_te).append(i)
        te_learners = {learners[i] for i in rows_te}
        tr_learners = {learners[i] for i in rows_tr}
        if len(te_learners) < k_floor or len(tr_learners) < 2 or not rows_tr:
            out[attribute] = {
                "suppressed": True,
                "reason": f"below-k-floor:{len(te_learners)}<{k_floor}",
            }
            continue
        x_tr = torch.tensor([list(representations[i]) for i in rows_tr], dtype=torch.float32)
        y_tr = torch.tensor([float(values[learners[i]]) for i in rows_tr])
        x_te = torch.tensor([list(representations[i]) for i in rows_te], dtype=torch.float32)
        y_te = [int(values[learners[i]]) for i in rows_te]
        mean = x_tr.mean(dim=0, keepdim=True)
        std = x_tr.std(dim=0, keepdim=True) + 1e-6
        torch.manual_seed(seed)
        probe = nn.Linear(x_tr.shape[1], 1)
        opt = torch.optim.Adam(probe.parameters(), lr=0.05, weight_decay=1e-3)
        bce = nn.BCEWithLogitsLoss()
        for _ in range(steps):
            opt.zero_grad()
            loss = bce(probe((x_tr - mean) / std).squeeze(-1), y_tr)
            loss.backward()
            opt.step()
        with torch.no_grad():
            p_te = torch.sigmoid(probe((x_te - mean) / std).squeeze(-1)).tolist()
        out[attribute] = {
            "suppressed": False,
            "auditorAuc": _r(auc(y_te, p_te)),
            "probeLearners": len(tr_learners),
            "auditLearners": len(te_learners),
        }
    return out


def temporal_leakage_control(
    auc_clean: float | None, auc_leaked: float | None, tolerance: float = 0.02
) -> dict[str, Any]:
    """``kt-temporal-leakage`` shuffle-in-time control: with eval events
    moved before the cutoff, performance on the ORIGINAL eval set must
    NOT improve beyond ``tolerance``. Returns the finding, never a PASS
    by decree when a number is missing."""
    if auc_clean is None or auc_leaked is None:
        return {"status": "not_run", "reason": "auc-unavailable"}
    improved = auc_leaked - auc_clean
    return {
        "status": "failed" if improved > tolerance else "passed",
        "aucClean": _r(auc_clean),
        "aucLeaked": _r(auc_leaked),
        "improvement": _r(improved),
        "tolerance": tolerance,
    }


# ── Full report for one candidate ────────────────────────────────────


@dataclass
class KtEvalReport:
    model_kind: str
    overall: dict[str, Any]
    slices: dict[str, dict[str, Any]]
    temporal: dict[str, Any]
    cold_start: dict[str, Any]
    long_sequences: dict[str, Any]
    drift: dict[str, Any]
    support_probe: dict[str, Any]
    counterfactual: dict[str, Any]
    proxy: dict[str, Any]
    comparators: dict[str, dict[str, Any]]
    cohort: dict[str, Any]
    skipped_unknown_skill: int = 0
    thresholds: dict[str, float] = field(default_factory=dict)

    def to_dict(self) -> dict[str, Any]:
        return {
            "metricsVersion": METRICS_VERSION,
            "modelKind": self.model_kind,
            "overall": self.overall,
            "slices": self.slices,
            "temporalStability": self.temporal,
            "coldStart": self.cold_start,
            "longSequences": self.long_sequences,
            "drift": self.drift,
            "supportSeparationProbe": self.support_probe,
            "counterfactual": self.counterfactual,
            "proxyLeakage": self.proxy,
            "comparators": self.comparators,
            "cohort": self.cohort,
            "skippedUnknownSkillWindows": self.skipped_unknown_skill,
            "thresholds": dict(self.thresholds),
        }

    def digest(self) -> str:
        return digest_of(self.to_dict())


def base_rate_predict(stats: TrainStats) -> PredictFn:
    def predict(windows: Sequence[FeatureWindow]) -> list[float]:
        return [
            stats.independent_prior(w.query_skill_id)
            if not w.query_supported
            else stats.prior(w.query_skill_id)
            for w in windows
        ]

    return predict


def evaluate_model(
    model: KtModel,
    train_windows: Sequence[LabeledWindow],
    eval_windows: Sequence[LabeledWindow],
    *,
    thresholds: KtThresholds = DEFAULT_THRESHOLDS,
    bkt: BktComparator | None = None,
    proxy_attributes: Mapping[str, Mapping[str, int]] | None = None,
    split_facts: Mapping[str, Any] | None = None,
) -> KtEvalReport:
    """Everything the plan asks for, for one candidate, with the base-rate
    and BKT comparators scored on the SAME eval windows."""
    vocabulary = model.vocabulary

    def unknown(window: FeatureWindow) -> bool:
        return bool(window.issues(vocabulary))

    known_windows = [lw for lw in eval_windows if not unknown(lw.window)]
    skipped = len(eval_windows) - len(known_windows)
    predict: PredictFn = model.predict_proba
    pred = EvalPredictions.build(known_windows, predict)
    k = thresholds.k_floor
    comparators: dict[str, dict[str, Any]] = {
        "base_rate": cohort_report(
            EvalPredictions.build(known_windows, base_rate_predict(model.stats)), k
        )
    }
    comparator = bkt or BktComparator.load()
    bkt_probs = comparator.predict_proba(
        [lw.window for lw in known_windows], [lw.subject for lw in known_windows]
    )
    bkt_iter = iter(bkt_probs)
    bkt_pred = EvalPredictions.build(known_windows, lambda ws: [next(bkt_iter) for _ in ws])
    comparators["bkt"] = {**cohort_report(bkt_pred, k), **comparator.describe()}
    representations = (
        model.representations([lw.window for lw in known_windows]) if proxy_attributes else []
    )
    skill_for_probe = vocabulary.skills[0] if vocabulary.skills else ""
    tenants = sorted({lw.tenant_surrogate for lw in train_windows})
    tenant_learners: dict[str, set[str]] = {}
    for lw in train_windows:
        tenant_learners.setdefault(lw.tenant_surrogate, set()).add(lw.learner_surrogate)
    total = sum(len(v) for v in tenant_learners.values()) or 1
    share = max((len(v) / total for v in tenant_learners.values()), default=0.0)
    cohort = {
        "evalLearners": pred.learner_count,
        "evalWindows": len(pred.labels),
        "trainTenants": len(tenants),
        "maxSingleTenantShare": _r(share),
        "kFloor": k,
        **dict(split_facts or {}),
    }
    return KtEvalReport(
        model_kind=model.kind,
        overall=cohort_report(pred, k),
        slices={key: slice_metrics(pred, key, k) for key in SLICE_KEYS},
        temporal=temporal_stability(pred, k),
        cold_start=cold_start(pred, model.stats, k),
        long_sequences=long_sequences(pred, thresholds.long_sequence_min_len, k),
        drift=drift(train_windows, known_windows),
        support_probe=support_separation_probe(
            predict, model.stats, skill_for_probe, vocabulary.skill_graph_version
        ),
        counterfactual=counterfactual_invariance(predict, known_windows),
        proxy=proxy_audit(representations, pred.learners, proxy_attributes or {}, k_floor=k)
        if proxy_attributes
        else {},
        comparators=comparators,
        cohort=cohort,
        skipped_unknown_skill=skipped,
        thresholds=thresholds.to_dict(),
    )


# ── Categories, selection, scorecard ─────────────────────────────────


def _status(ok: bool) -> str:
    return "passed" if ok else "failed"


def _num(report: Mapping[str, Any], key: str) -> float | None:
    value = report.get(key)
    return None if value is None else float(value)


def category_results(
    report: KtEvalReport, thresholds: KtThresholds = DEFAULT_THRESHOLDS
) -> list[CategoryResult]:
    """Every category judged against the rubric. A category that cannot
    be measured (suppressed cohort, no probe input) is ``not_run`` — it
    blocks qualification instead of passing by silence."""
    results: list[CategoryResult] = []
    overall = report.overall
    o_auc = _num(overall, "auc")
    suppressed = bool(overall.get("suppressed"))

    base_auc = _num(report.comparators.get("base_rate", {}), "auc")
    bkt_auc = _num(report.comparators.get("bkt", {}), "auc")
    if suppressed or o_auc is None:
        results.append(
            CategoryResult(
                "next_step_correctness",
                "not_run",
                {},
                [str(overall.get("reason", "auc-unavailable"))],
            )
        )
    else:
        beats = [
            (name, o_auc - c) if c is not None else (name, None)
            for name, c in (("base_rate", base_auc), ("bkt", bkt_auc))
        ]
        ok = all(d is not None and d > thresholds.min_auc_gain_over_comparators for _, d in beats)
        results.append(
            CategoryResult(
                "next_step_correctness",
                _status(ok),
                {
                    "auc": o_auc,
                    "prAuc": _num(overall, "prAuc"),
                    "logLoss": _num(overall, "logLoss"),
                    "brier": _num(overall, "brier"),
                    "aucGainOverBaseRate": _r(beats[0][1]),
                    "aucGainOverBkt": _r(beats[1][1]),
                },
                [] if ok else [f"does-not-beat:{n}" for n, d in beats if d is None or d <= 0],
            )
        )

    ece = _num(overall, "ece")
    bands = report.slices.get("grade_band", {})
    published = {b: r for b, r in bands.items() if not r.get("suppressed")}
    if suppressed or ece is None:
        results.append(CategoryResult("calibration", "not_run", {}, ["overall-suppressed"]))
    else:
        band_ok = all((_num(r, "ece") or 0.0) <= thresholds.max_ece for r in published.values())
        ok = ece <= thresholds.max_ece and band_ok
        details = [f"ece-above-threshold:overall:{ece:.4f}"] if ece > thresholds.max_ece else []
        details += [
            f"ece-above-threshold:{b}:{_num(r, 'ece'):.4f}"
            for b, r in published.items()
            if (_num(r, "ece") or 0.0) > thresholds.max_ece
        ]
        details += [f"suppressed-grade-band:{b}" for b, r in bands.items() if r.get("suppressed")]
        results.append(
            CategoryResult(
                "calibration",
                _status(ok),
                {"ece": ece, "publishedGradeBands": len(published)},
                details,
            )
        )

    gap = _num(report.temporal, "aucGap")
    if gap is None:
        results.append(
            CategoryResult("temporal_stability", "not_run", {}, ["early-or-late-cohort-suppressed"])
        )
    else:
        results.append(
            CategoryResult(
                "temporal_stability",
                _status(gap <= thresholds.max_temporal_auc_drop),
                {"aucGap": gap},
                [],
            )
        )

    cs = report.cold_start
    widens = bool(cs.get("uncertaintyWidensAsHistoryShortens"))
    dev1 = _num(cs.get("1", {}), "meanDeviationFromPrior")
    if dev1 is None:
        results.append(CategoryResult("cold_start", "not_run", {}, ["no-history-length-1-windows"]))
    else:
        ok = widens and dev1 <= thresholds.max_cold_start_deviation
        results.append(
            CategoryResult(
                "cold_start",
                _status(ok),
                {"meanDeviationFromPriorAt1": dev1, "uncertaintyWidens": 1 if widens else 0},
                [] if ok else ["cold-start-overconfident-or-uncertainty-not-widening"],
            )
        )

    ls = report.long_sequences
    drop = _num(ls, "aucDropLongVsShort")
    if drop is None:
        results.append(
            CategoryResult(
                "long_sequences",
                "not_run",
                {},
                [f"long-or-short-cohort-suppressed:minLen={ls.get('minLen')}"],
            )
        )
    else:
        results.append(
            CategoryResult(
                "long_sequences",
                _status(drop <= thresholds.max_stratum_auc_drop),
                {"aucDropLongVsShort": drop},
                [],
            )
        )

    slice_details: list[str] = []
    worst_drop = 0.0
    worst_slice = ""
    published_slices = 0
    for key, groups in report.slices.items():
        for value, r in groups.items():
            if r.get("suppressed"):
                slice_details.append(f"suppressed:{key}={value}:{r.get('reason')}")
                continue
            published_slices += 1
            s_auc = _num(r, "auc")
            if o_auc is not None and s_auc is not None and o_auc - s_auc > worst_drop:
                worst_drop = o_auc - s_auc
                worst_slice = f"{key}={value}"
    if o_auc is None or published_slices == 0:
        results.append(
            CategoryResult(
                "slices", "not_run", {"publishedSlices": published_slices}, slice_details
            )
        )
    else:
        slices_ok = worst_drop <= thresholds.max_stratum_auc_drop
        if not slices_ok:
            slice_details.append(f"stratum-auc-drop-above-threshold:{worst_slice}:{worst_drop:.4f}")
        results.append(
            CategoryResult(
                "slices",
                _status(slices_ok),
                {"worstAucDrop": _r(worst_drop), "publishedSlices": published_slices},
                slice_details,
            )
        )

    max_psi = _num(report.drift, "maxPsi")
    results.append(
        CategoryResult(
            "drift",
            "not_run" if max_psi is None else _status(max_psi <= thresholds.max_drift_psi),
            {"maxPsi": max_psi},
            [],
        )
    )

    excess = _num(report.support_probe, "excessOverPrior")
    results.append(
        CategoryResult(
            "support_separation",
            "not_run" if excess is None else _status(excess <= thresholds.max_support_probe_excess),
            {"excessOverPrior": excess},
            [],
        )
    )

    cf = report.counterfactual
    viol = _num(cf, "supportMonotonicityViolationRate")
    dep = _num(cf, "latencyDependence")
    if viol is None or dep is None:
        results.append(
            CategoryResult("counterfactual_invariance", "not_run", {}, ["no-eval-windows"])
        )
    else:
        ok = (
            viol <= thresholds.max_support_monotonicity_violation
            and dep <= thresholds.max_latency_dependence
        )
        results.append(
            CategoryResult(
                "counterfactual_invariance",
                _status(ok),
                {"supportMonotonicityViolationRate": viol, "latencyDependence": dep},
                [],
            )
        )

    if not report.proxy:
        results.append(
            CategoryResult("proxy_leakage", "not_run", {}, ["no-auditor-attributes-provided"])
        )
    else:
        measured = {
            a: _num(r, "auditorAuc") for a, r in report.proxy.items() if not r.get("suppressed")
        }
        details = [
            f"suppressed:{a}:{r.get('reason')}"
            for a, r in report.proxy.items()
            if r.get("suppressed")
        ]
        if not measured:
            results.append(CategoryResult("proxy_leakage", "not_run", {}, details))
        else:
            leaking = [
                a for a, v in measured.items() if v is not None and v > thresholds.max_proxy_auc
            ]
            details += [f"proxy-leakage:{a}" for a in leaking]
            results.append(
                CategoryResult(
                    "proxy_leakage",
                    _status(not leaking),
                    {f"auditorAuc:{a}": v for a, v in measured.items()},
                    details,
                )
            )

    if o_auc is None:
        results.append(CategoryResult("baseline_comparison", "not_run", {}, ["overall-suppressed"]))
    else:
        o_ll = _num(overall, "logLoss")
        b_ll = _num(report.comparators.get("base_rate", {}), "logLoss")
        k_ll = _num(report.comparators.get("bkt", {}), "logLoss")
        ok = (
            base_auc is not None
            and bkt_auc is not None
            and o_auc > base_auc
            and o_auc > bkt_auc
            and o_ll is not None
            and b_ll is not None
            and o_ll <= b_ll
        )
        results.append(
            CategoryResult(
                "baseline_comparison",
                _status(ok),
                {
                    "auc": o_auc,
                    "baseRateAuc": base_auc,
                    "bktAuc": bkt_auc,
                    "logLoss": o_ll,
                    "baseRateLogLoss": b_ll,
                    "bktLogLoss": k_ll,
                },
                [],
            )
        )

    cohort = report.cohort
    eval_learners = int(cohort.get("evalLearners", 0))
    train_tenants = int(cohort.get("trainTenants", 0))
    share = _num(cohort, "maxSingleTenantShare") or 0.0
    details = []
    if eval_learners < thresholds.k_floor:
        details.append(f"eval-learners-below-k-floor:{eval_learners}<{thresholds.k_floor}")
    if train_tenants < thresholds.min_tenants:
        details.append(f"train-tenants-below-minimum:{train_tenants}<{thresholds.min_tenants}")
    if share > thresholds.max_single_tenant_share:
        details.append(f"single-tenant-share-above-cap:{share:.3f}")
    results.append(
        CategoryResult(
            "cohort_limits",
            _status(not details),
            {
                "evalLearners": eval_learners,
                "trainTenants": train_tenants,
                "maxSingleTenantShare": share,
            },
            details,
        )
    )
    return results


@dataclass
class ModelSelection:
    selected: str | None
    status: str
    reasons: list[str]
    candidates: dict[str, dict[str, Any]]

    def to_dict(self) -> dict[str, Any]:
        return {
            "selected": self.selected,
            "status": self.status,
            "reasons": list(self.reasons),
            "candidates": self.candidates,
            "rule": (
                "attention only with AUC ≥ baseline + min_attention_auc_gain, log loss ≤ baseline "
                "and every category passed; else the calibrated baseline when it passes; else HOLD"
            ),
        }


def select_model(
    reports: Mapping[str, KtEvalReport], thresholds: KtThresholds = DEFAULT_THRESHOLDS
) -> ModelSelection:
    """The selection rule as code. ``reports`` maps ``baseline_logistic``
    / ``attention`` to their reports."""
    candidates: dict[str, dict[str, Any]] = {}
    for kind, report in reports.items():
        results = category_results(report, thresholds)
        failed = [r.category for r in results if r.status != "passed"]
        candidates[kind] = {
            "auc": _num(report.overall, "auc"),
            "logLoss": _num(report.overall, "logLoss"),
            "ece": _num(report.overall, "ece"),
            "meetsThresholds": not failed,
            "unmetCategories": failed,
        }
    reasons: list[str] = []
    baseline = candidates.get("baseline_logistic")
    attention = candidates.get("attention")
    if attention and baseline and attention["meetsThresholds"] and baseline["meetsThresholds"]:
        a_auc, b_auc = attention["auc"], baseline["auc"]
        a_ll, b_ll = attention["logLoss"], baseline["logLoss"]
        if (
            a_auc is not None
            and b_auc is not None
            and a_auc >= b_auc + thresholds.min_attention_auc_gain
            and a_ll is not None
            and b_ll is not None
            and a_ll <= b_ll
        ):
            reasons.append(f"attention-adds-measurable-value:auc+{a_auc - b_auc:.4f}")
            return ModelSelection("attention", "PASS", reasons, candidates)
        reasons.append("attention-without-measurable-value-over-baseline")
    if (
        attention
        and attention["meetsThresholds"]
        and not (baseline and baseline["meetsThresholds"])
    ):
        reasons.append("baseline-does-not-meet-thresholds; attention does")
        return ModelSelection("attention", "PASS", reasons, candidates)
    if baseline and baseline["meetsThresholds"]:
        reasons.append("baseline-meets-thresholds")
        return ModelSelection("baseline_logistic", "PASS", reasons, candidates)
    for kind, facts in candidates.items():
        reasons.append(f"{kind}:unmet:{','.join(facts['unmetCategories']) or 'none'}")
    return ModelSelection(None, "HOLD", reasons or ["no-candidates"], candidates)


def build_scorecard(
    results: Sequence[CategoryResult],
    *,
    model_version: str,
    artifact_digest: str,
    receipt_digest: str,
    dataset_manifest_digests: Sequence[str],
    code_sha: str,
    evaluated_at: str,
    data_origin: str,
    runtime_descriptor: Mapping[str, Any],
    code_file_digests: Mapping[str, str] | None = None,
    asset_digests: Mapping[str, str] | None = None,
    thresholds: KtThresholds = DEFAULT_THRESHOLDS,
    notes: str = "",
) -> ModelScorecard:
    suite = kt_eval_suite(thresholds)
    descriptor = dict(runtime_descriptor)
    runtime_digest = (
        descriptor.get("imageDigest")
        if descriptor.get("kind") == "oci-image"
        else digest_of(descriptor)
    )
    scorecard_id = (
        "sc-"
        + hashlib.sha256(f"{artifact_digest}|{receipt_digest}|{evaluated_at}".encode()).hexdigest()[
            :24
        ]
    )
    return ModelScorecard(
        scorecard_id=scorecard_id,
        model_id=KT_MODEL_ID,
        model_version=model_version,
        artifact_digest=artifact_digest,
        receipt_digest=receipt_digest,
        dataset_manifest_digests=list(dataset_manifest_digests),
        eval_suite_version=suite.version,
        eval_suite_digest=suite.digest(),
        code_sha=code_sha,
        runtime_image_digest=str(runtime_digest),
        data_origin=data_origin,
        evaluated_at=evaluated_at,
        results=list(results),
        notes=notes,
        code_file_digests=dict(code_file_digests or {}),
        runtime_descriptor=descriptor,
        asset_digests=dict(asset_digests or {}),
        eval_item_set_digest=suite.item_set_digest(),
        eval_rubric_digest=suite.rubric_digest(),
        evaluator_digest=digest_of(
            {"module": "aivo_ml.kt.evaluate", "metricsVersion": METRICS_VERSION}
        ),
        eval_suite_record_digest="",
    )


def kt_qualification_blockers(
    scorecard: ModelScorecard, thresholds: KtThresholds = DEFAULT_THRESHOLDS
) -> list[str]:
    """Why the artifact does NOT qualify (empty = qualifies): the existing
    gate plus the KT rules (real data origin, the aivo-kt model id, the
    contract k-floor)."""
    blockers = qualification_blockers(scorecard, kt_eval_suite(thresholds))
    if scorecard.data_origin != "real":
        blockers.append(f"corpus-data-origin-not-real:{scorecard.data_origin}")
    if scorecard.model_id != KT_MODEL_ID:
        blockers.append(f"model-id-not-aivo-kt:{scorecard.model_id}")
    if thresholds.k_floor < DEFAULT_THRESHOLDS.k_floor:
        blockers.append(f"k-floor-below-contract:{thresholds.k_floor}<{DEFAULT_THRESHOLDS.k_floor}")
    return sorted(dict.fromkeys(blockers))


__all__ = [
    "COLD_START_NS",
    "DEFAULT_THRESHOLDS",
    "KT_CATEGORIES",
    "SUITE_VERSION",
    "EvalPredictions",
    "FeatureVocabularyRefused",
    "KtEvalReport",
    "KtThresholds",
    "ModelSelection",
    "auc",
    "average_precision",
    "base_rate_predict",
    "brier",
    "build_scorecard",
    "calibration_curve",
    "category_results",
    "cohort_report",
    "cold_start",
    "counterfactual_invariance",
    "drift",
    "evaluate_model",
    "kt_eval_suite",
    "kt_qualification_blockers",
    "log_loss",
    "long_sequences",
    "proxy_audit",
    "psi",
    "score",
    "select_model",
    "slice_metrics",
    "support_separation_probe",
    "temporal_leakage_control",
    "temporal_stability",
]
