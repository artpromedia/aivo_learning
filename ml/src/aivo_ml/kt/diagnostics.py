"""Offline learning-curve and forgetting-curve diagnostics for ``aivo-kt``.

WHAT THIS IS. Descriptive, reporting-only analytics over already-released
``aivo_kt_event_sequences`` (:mod:`aivo_ml.kt.dataset`). It fits the two
classical shapes — the power law of practice and exponential/power-law
retention decay — to aggregate cohort curves, reports fit quality, a
descriptive plateau summary, a retention-sensitivity sweep and seeded
bootstrap intervals, and binds the run to its data + code identity.

WHAT THIS IS NOT (the invariants the model program requires):

* It NEVER writes learner state, mastery, a profile revision or a
  recommendation, and it triggers no next-action decision. It returns a
  report object; the caller does what it likes with the numbers.
* It makes NO psychological claim. A curve is a curve. Nothing here labels
  a learner or a cohort as bored, frustrated, fatigued, "in flow", or
  regressing, and nothing here asserts a *cause* for a slope. Parameters
  are FITTED from the data and reported with uncertainty — they are never
  hard-coded half-lives or thresholds. Interpretation is a human's job.
* It reads only MINIMIZED events (:class:`aivo_ml.kt.features.KtEvent`),
  which by construction carry no identifier, no free text, no
  ``access_barrier`` and no diagnosis/accommodation field (those are
  denied by the feature vocabulary before a sequence is ever built), so a
  barrier observation cannot reach a curve.
* "Independent mastery" evidence follows the canonical rule
  (CC-21 §3.2 / :func:`aivo_ml.kt.features.response_category`): a success
  counts only when it is UNSUPPORTED. A scaffolded (supported) success is
  NOT independent evidence — by default it is treated as a non-success, so
  a curve fitted over independent mastery can never be inflated by
  scaffolding. ``count_supported_as_success`` opts into a raw-correctness
  curve instead, and every report states which convention it used.
* It is DETERMINISTIC and has NO third-party dependency, no wall clock and
  no network. Time comes only from the events' ``t_rel_day``; randomness
  is a seeded :class:`random.Random`. Same input + config + seed ⇒ byte
  identical report.

Cohort privacy mirrors the evaluator: a curve point (or a whole report)
computed over fewer than ``k_floor`` distinct learner surrogates is
SUPPRESSED — its count is kept, its value withheld.
"""

from __future__ import annotations

import hashlib
import json
import math
import random
from collections.abc import Iterable, Mapping, Sequence
from dataclasses import asdict, dataclass, field
from typing import Any

from aivo_ml.kt.features import KtEvent, KtSequence, response_category

DIAGNOSTICS_VERSION = "kt-diagnostics/1"

#: Contract cohort minimum (CC-21 §9.1): 20 distinct learner surrogates.
DEFAULT_K_FLOOR = 20
#: A decay fit needs at least this many usable (x, y>0) points to be reported.
MIN_FIT_POINTS = 3
#: Fits below this original-scale R² are flagged ``low-fit-quality``.
DEFAULT_LOW_R2 = 0.5

CURVE_KINDS: tuple[str, ...] = ("power_law", "exponential")
INDEPENDENT_RESPONSE = 2  # response_category(correct=True, supported=False)


def _canonical_digest(obj: Any) -> str:
    """``sha256:<hex>`` of the canonical JSON of ``obj`` (stdlib only)."""
    payload = json.dumps(obj, sort_keys=True, separators=(",", ":"), default=str)
    return "sha256:" + hashlib.sha256(payload.encode("utf-8")).hexdigest()


def _is_independent_success(ev: KtEvent, *, count_supported_as_success: bool) -> bool:
    """The success indicator for a curve. Independent mastery only, unless
    the caller explicitly asked for raw correctness."""
    if count_supported_as_success:
        return bool(ev.correct)
    return response_category(ev.correct, ev.supported) == INDEPENDENT_RESPONSE


# ── configuration ─────────────────────────────────────────────────────────────
@dataclass(frozen=True)
class DiagnosticsConfig:
    """Every knob that changes a number, so the config digest pins the run."""

    k_floor: int = DEFAULT_K_FLOOR
    min_fit_points: int = MIN_FIT_POINTS
    low_r2_threshold: float = DEFAULT_LOW_R2
    count_supported_as_success: bool = False
    #: Learning curve: longest opportunity index a curve point is built for.
    max_opportunity: int = 12
    #: Plateau summary: window of trailing opportunity points, the |slope|
    #: below which the tail is called flat, and the success floor a flat
    #: tail must clear to be described as a plateau.
    plateau_tail_window: int = 3
    plateau_flat_slope: float = 0.02
    plateau_min_success: float = 0.6
    #: Forgetting curve: right-closed gap-day bin edges. The primary scheme
    #: is the first; the rest drive the sensitivity sweep.
    forgetting_bin_schemes: tuple[tuple[int, ...], ...] = (
        (1, 3, 7, 14, 30),
        (2, 7, 30),
        (1, 2, 4, 8, 16, 32),
    )
    #: Seeded bootstrap for parameter intervals.
    bootstrap_resamples: int = 200
    bootstrap_seed: int = 20260903
    bootstrap_lo_pct: float = 2.5
    bootstrap_hi_pct: float = 97.5

    def digest(self) -> str:
        return _canonical_digest(asdict(self))


# ── curve fitting (pure-Python linearized OLS) ────────────────────────────────
def _ols(xs: Sequence[float], ys: Sequence[float]) -> tuple[float, float, float | None]:
    """Ordinary least squares ``y = slope*x + intercept``; returns
    ``(slope, intercept, r2)``. ``r2`` is None when x or y is constant."""
    n = len(xs)
    mx = sum(xs) / n
    my = sum(ys) / n
    sxx = sum((x - mx) ** 2 for x in xs)
    sxy = sum((x - mx) * (y - my) for x, y in zip(xs, ys, strict=True))
    if sxx == 0.0:
        return 0.0, my, None
    slope = sxy / sxx
    intercept = my - slope * mx
    sst = sum((y - my) ** 2 for y in ys)
    if sst == 0.0:
        return slope, intercept, None
    ss_res = sum((y - (slope * x + intercept)) ** 2 for x, y in zip(xs, ys, strict=True))
    return slope, intercept, 1.0 - ss_res / sst


def _r2_original(xs: Sequence[float], ys: Sequence[float], predict) -> float | None:
    """R² of ``predict`` against ``ys`` on the ORIGINAL (non-log) scale."""
    n = len(ys)
    my = sum(ys) / n
    sst = sum((y - my) ** 2 for y in ys)
    if sst == 0.0:
        return None
    ss_res = sum((y - predict(x)) ** 2 for x, y in zip(xs, ys, strict=True))
    return 1.0 - ss_res / sst


@dataclass(frozen=True)
class CurveFit:
    """A fitted decay of a positive quantity ``y`` against ``x``.

    ``power_law``:  y = a * x**(-b).   ``exponential``:  y = a * exp(-b*x).
    ``b > 0`` is the "expected" direction (practice lowers error, time
    lowers retention). ``r2`` is on the original scale; ``r2_log`` is the
    linearized regression's own R². ``None`` params mean the fit was
    refused — ``warnings`` says why."""

    kind: str
    a: float | None
    b: float | None
    r2: float | None
    r2_log: float | None
    n_points: int
    n_dropped_nonpositive: int
    warnings: tuple[str, ...]

    def predict(self, x: float) -> float | None:
        if self.a is None or self.b is None:
            return None
        if self.kind == "power_law":
            if x <= 0.0:
                return None
            return self.a * (x ** (-self.b))
        return self.a * math.exp(-self.b * x)

    def to_dict(self) -> dict[str, Any]:
        return {
            "kind": self.kind,
            "a": _round(self.a),
            "b": _round(self.b),
            "r2": _round(self.r2),
            "r2Log": _round(self.r2_log),
            "nPoints": self.n_points,
            "nDroppedNonPositive": self.n_dropped_nonpositive,
            "warnings": list(self.warnings),
        }


def _round(v: float | None, places: int = 6) -> float | None:
    return None if v is None else round(v, places)


def fit_decay(
    points: Sequence[tuple[float, float]],
    kind: str,
    *,
    low_r2: float = DEFAULT_LOW_R2,
    min_points: int = MIN_FIT_POINTS,
    x_offset: float = 0.0,
) -> CurveFit:
    """Fit ``power_law`` or ``exponential`` decay to ``(x, y)`` points via
    linearized OLS on ``ln y``. ``x_offset`` is added to every x before the
    power-law log (so a forgetting curve can include gap ``t = 0`` as
    ``ln(1 + t)``). Non-positive ``y`` points are dropped (they have no log)
    and reported. The fit is refused (params ``None``) below ``min_points``."""
    if kind not in CURVE_KINDS:
        raise ValueError(f"unknown curve kind: {kind}")
    usable: list[tuple[float, float]] = []
    dropped = 0
    for x, y in points:
        xt = x + x_offset
        if y <= 0.0 or (kind == "power_law" and xt <= 0.0):
            dropped += 1
            continue
        usable.append((xt, y))
    warnings: list[str] = []
    if dropped:
        warnings.append(f"non-positive-points-dropped:{dropped}")
    if len(usable) < min_points:
        warnings.append(f"insufficient-points:{len(usable)}<{min_points}")
        return CurveFit(kind, None, None, None, None, len(usable), dropped, tuple(warnings))

    if kind == "power_law":
        lin_x = [math.log(x) for x, _ in usable]
    else:
        lin_x = [x for x, _ in usable]
    lin_y = [math.log(y) for _, y in usable]
    slope, intercept, r2_log = _ols(lin_x, lin_y)
    a = math.exp(intercept)
    b = -slope  # y decays, so the linear slope on ln y is negative for b>0

    def _predict(x: float) -> float:
        return a * (x ** (-b)) if kind == "power_law" else a * math.exp(-b * x)

    r2 = _r2_original([x for x, _ in usable], [y for _, y in usable], _predict)
    if b <= 0.0:
        warnings.append("non-decaying:b<=0")
    if r2 is not None and r2 < low_r2:
        warnings.append(f"low-fit-quality:r2={round(r2, 4)}<{low_r2}")
    if r2 is None:
        warnings.append("degenerate-constant-y")
    return CurveFit(kind, a, b, r2, r2_log, len(usable), dropped, tuple(warnings))


def _best_kind(fits: Mapping[str, CurveFit]) -> str | None:
    """The curve kind with the highest original-scale R² among usable fits."""
    ranked = [(f.r2, k) for k, f in fits.items() if f.a is not None and f.r2 is not None]
    return max(ranked)[1] if ranked else None


# ── aggregation into curve points ─────────────────────────────────────────────
@dataclass(frozen=True)
class CurvePoint:
    """One aggregate point. ``value`` is withheld (None, ``suppressed``) when
    fewer than ``k_floor`` distinct learners contributed."""

    x: float
    value: float | None
    n_obs: int
    n_learners: int
    suppressed: bool
    reason: str | None = None

    def to_dict(self) -> dict[str, Any]:
        return {
            "x": self.x,
            "value": _round(self.value),
            "nObs": self.n_obs,
            "nLearners": self.n_learners,
            "suppressed": self.suppressed,
            "reason": self.reason,
        }


@dataclass
class _Bucket:
    successes: int = 0
    total: int = 0
    learners: set[str] = field(default_factory=set)

    def add(self, learner: str, success: bool) -> None:
        self.total += 1
        self.successes += 1 if success else 0
        self.learners.add(learner)


def _filtered(
    sequences: Iterable[KtSequence],
    *,
    subject: str | None,
    grade_band: str | None,
    skill_id: str | None,
) -> list[KtSequence]:
    out = []
    for seq in sequences:
        if subject is not None and seq.subject != subject:
            continue
        if grade_band is not None and seq.grade_band != grade_band:
            continue
        out.append(seq)
    return out


def _point_from_bucket(x: float, bucket: _Bucket, k_floor: int) -> CurvePoint:
    n_learners = len(bucket.learners)
    if n_learners < k_floor:
        return CurvePoint(
            x, None, bucket.total, n_learners, True, f"below-k-floor:{n_learners}<{k_floor}"
        )
    return CurvePoint(x, bucket.successes / bucket.total, bucket.total, n_learners, False)


def learning_curve_points(
    sequences: Iterable[KtSequence],
    config: DiagnosticsConfig,
    *,
    skill_id: str | None = None,
) -> list[CurvePoint]:
    """Independent-success rate at each practice OPPORTUNITY index (the
    learner's 1st, 2nd, … attempt at a skill, in ``seq_index`` order).
    Restricted to one ``skill_id`` when given, else pooled across skills
    with a per-(learner, skill) opportunity counter."""
    buckets: dict[int, _Bucket] = {}
    for seq in sequences:
        counters: dict[str, int] = {}
        for ev in sorted(seq.events, key=lambda e: e.seq_index):
            if skill_id is not None and ev.skill_id != skill_id:
                continue
            n = counters.get(ev.skill_id, 0) + 1
            counters[ev.skill_id] = n
            if n > config.max_opportunity:
                continue
            success = _is_independent_success(
                ev, count_supported_as_success=config.count_supported_as_success
            )
            buckets.setdefault(n, _Bucket()).add(seq.learner_surrogate, success)
    return [_point_from_bucket(float(n), buckets[n], config.k_floor) for n in sorted(buckets)]


def _gap_bin(gap: int, edges: Sequence[int]) -> float:
    """Right-closed bin label (its upper edge) for a gap in days; the last
    bin is open-ended and labelled by its lower edge + 1."""
    for e in edges:
        if gap <= e:
            return float(e)
    return float(edges[-1] + 1)


def forgetting_curve_points(
    sequences: Iterable[KtSequence],
    config: DiagnosticsConfig,
    edges: Sequence[int],
    *,
    skill_id: str | None = None,
) -> list[CurvePoint]:
    """Independent-success rate as a function of the ELAPSED GAP (days,
    from ``t_rel_day``) since the learner's previous observation of the SAME
    skill. Events with no time, or the first observation of a skill (no
    prior gap), do not contribute."""
    buckets: dict[float, _Bucket] = {}
    for seq in sequences:
        last_day: dict[str, int] = {}
        for ev in sorted(seq.events, key=lambda e: e.seq_index):
            if skill_id is not None and ev.skill_id != skill_id:
                continue
            if ev.t_rel_day is None:
                continue
            prev = last_day.get(ev.skill_id)
            last_day[ev.skill_id] = ev.t_rel_day
            if prev is None:
                continue
            gap = ev.t_rel_day - prev
            if gap < 0:  # non-monotone time within a sequence: skip defensively
                continue
            label = _gap_bin(gap, edges)
            success = _is_independent_success(
                ev, count_supported_as_success=config.count_supported_as_success
            )
            buckets.setdefault(label, _Bucket()).add(seq.learner_surrogate, success)
    return [_point_from_bucket(x, buckets[x], config.k_floor) for x in sorted(buckets)]


def _published_xy(points: Sequence[CurvePoint]) -> list[tuple[float, float]]:
    return [(p.x, p.value) for p in points if not p.suppressed and p.value is not None]


# ── plateau (descriptive only) ────────────────────────────────────────────────
@dataclass(frozen=True)
class PlateauStats:
    tail_window: int
    tail_mean_success: float | None
    tail_slope: float | None
    plateau_reached: bool
    note: str

    def to_dict(self) -> dict[str, Any]:
        return {
            "tailWindow": self.tail_window,
            "tailMeanSuccess": _round(self.tail_mean_success),
            "tailSlope": _round(self.tail_slope),
            "plateauReached": self.plateau_reached,
            "note": self.note,
        }


_PLATEAU_NOTE = (
    "descriptive summary of the trailing success rate only; not a claim of "
    "mastery, engagement, boredom, fatigue or any cause"
)


def plateau_stats(points: Sequence[CurvePoint], config: DiagnosticsConfig) -> PlateauStats:
    """Trailing success rate of the learning curve: mean and OLS slope over
    the last ``plateau_tail_window`` published points. ``plateau_reached``
    is a flat, high tail — purely descriptive."""
    xy = _published_xy(points)
    w = min(config.plateau_tail_window, len(xy))
    if w < 2:
        return PlateauStats(w, None, None, False, _PLATEAU_NOTE)
    tail = xy[-w:]
    mean = sum(y for _, y in tail) / w
    slope, _, _ = _ols([x for x, _ in tail], [y for _, y in tail])
    reached = abs(slope) <= config.plateau_flat_slope and mean >= config.plateau_min_success
    return PlateauStats(w, mean, slope, reached, _PLATEAU_NOTE)


# ── seeded bootstrap over observations ────────────────────────────────────────
@dataclass(frozen=True)
class Interval:
    point: float | None
    lo: float | None
    hi: float | None
    n_resamples: int
    seed: int

    def to_dict(self) -> dict[str, Any]:
        return {
            "point": _round(self.point),
            "lo": _round(self.lo),
            "hi": _round(self.hi),
            "nResamples": self.n_resamples,
            "seed": self.seed,
        }


def _percentile(values: Sequence[float], pct: float) -> float:
    """Linear-interpolation percentile of a NON-empty sorted-able list."""
    s = sorted(values)
    if len(s) == 1:
        return s[0]
    rank = (pct / 100.0) * (len(s) - 1)
    lo = math.floor(rank)
    hi = math.ceil(rank)
    if lo == hi:
        return s[int(rank)]
    return s[lo] + (s[hi] - s[lo]) * (rank - lo)


@dataclass(frozen=True)
class _Obs:
    """A flat record for bootstrap resampling: which curve bucket it lands
    in (``x``), whether it was an independent success, and its learner."""

    x: float
    success: bool
    learner: str


def _bootstrap_param(
    obs: Sequence[_Obs],
    kind: str,
    config: DiagnosticsConfig,
    extract,
    *,
    x_offset: float,
) -> Interval:
    """Resample ``obs`` with replacement (seeded), rebuild the curve, refit,
    and apply ``extract`` (fit → scalar). Returns the point estimate on the
    full sample with a percentile interval, or an all-None interval when too
    few resamples yield a value."""

    def _curve(sample: Sequence[_Obs]) -> list[tuple[float, float]]:
        agg: dict[float, list[int]] = {}
        for o in sample:
            cell = agg.setdefault(o.x, [0, 0])
            cell[1] += 1
            cell[0] += 1 if o.success else 0
        return [(x, s / t) for x, (s, t) in sorted(agg.items()) if t > 0]

    point_fit = fit_decay(
        _curve(obs),
        kind,
        low_r2=config.low_r2_threshold,
        min_points=config.min_fit_points,
        x_offset=x_offset,
    )
    point = extract(point_fit)
    if not obs or config.bootstrap_resamples <= 0:
        return Interval(point, None, None, 0, config.bootstrap_seed)
    rng = random.Random(config.bootstrap_seed)  # noqa: S311 — statistical bootstrap resampling, not security
    n = len(obs)
    draws: list[float] = []
    for _ in range(config.bootstrap_resamples):
        sample = [obs[rng.randrange(n)] for _ in range(n)]
        fit = fit_decay(
            _curve(sample),
            kind,
            low_r2=config.low_r2_threshold,
            min_points=config.min_fit_points,
            x_offset=x_offset,
        )
        v = extract(fit)
        if v is not None and math.isfinite(v):
            draws.append(v)
    if not draws:
        return Interval(point, None, None, 0, config.bootstrap_seed)
    return Interval(
        point,
        _percentile(draws, config.bootstrap_lo_pct),
        _percentile(draws, config.bootstrap_hi_pct),
        len(draws),
        config.bootstrap_seed,
    )


def half_life_from_exponential(fit: CurveFit) -> float | None:
    """Exponential retention ``R = a*exp(-b*t)`` ⇒ half-life ``ln2 / b``."""
    if fit.a is None or fit.b is None or fit.b <= 0.0:
        return None
    return math.log(2.0) / fit.b


# ── provenance ────────────────────────────────────────────────────────────────
def _provenance(
    sequences: Sequence[KtSequence],
    config: DiagnosticsConfig,
    code_sha: str,
    dataset_digest: str | None,
) -> dict[str, Any]:
    versions = {s.skill_graph_version for s in sequences}
    origins = {s.data_origin for s in sequences}
    return {
        "diagnosticsVersion": DIAGNOSTICS_VERSION,
        "skillGraphVersion": sorted(versions),
        "dataOrigin": sorted(origins),
        "datasetDigest": dataset_digest,
        "codeSha": code_sha,
        "configDigest": config.digest(),
        "independentEvidenceRule": (
            "raw-correctness" if config.count_supported_as_success else "unsupported-success-only"
        ),
    }


def _cohort(sequences: Sequence[KtSequence]) -> dict[str, Any]:
    return {
        "sequences": len(sequences),
        "learners": len({s.learner_surrogate for s in sequences}),
        "tenants": len({s.tenant_surrogate for s in sequences}),
        "events": sum(len(s.events) for s in sequences),
    }


def _skill_graph_issue(sequences: Sequence[KtSequence]) -> str | None:
    versions = {s.skill_graph_version for s in sequences}
    if len(versions) > 1:
        return f"mixed-skill-graph-version:{sorted(versions)}"
    return None


# ── public reports ────────────────────────────────────────────────────────────
@dataclass(frozen=True)
class LearningCurveReport:
    kind: str
    subject: str | None
    grade_band: str | None
    skill_id: str | None
    points: tuple[CurvePoint, ...]
    fits: dict[str, CurveFit]
    best_kind: str | None
    plateau: PlateauStats
    param_intervals: dict[str, Interval]
    cohort: dict[str, Any]
    provenance: dict[str, Any]
    suppressed: bool
    warnings: tuple[str, ...]

    def to_dict(self) -> dict[str, Any]:
        return {
            "kind": self.kind,
            "subject": self.subject,
            "gradeBand": self.grade_band,
            "skillId": self.skill_id,
            "points": [p.to_dict() for p in self.points],
            "fits": {k: f.to_dict() for k, f in self.fits.items()},
            "bestKind": self.best_kind,
            "plateau": self.plateau.to_dict(),
            "paramIntervals": {k: v.to_dict() for k, v in self.param_intervals.items()},
            "cohort": self.cohort,
            "provenance": self.provenance,
            "suppressed": self.suppressed,
            "warnings": list(self.warnings),
        }


@dataclass(frozen=True)
class SensitivityRow:
    scheme: tuple[int, ...]
    half_life_days: float | None
    r2: float | None
    n_points: int

    def to_dict(self) -> dict[str, Any]:
        return {
            "scheme": list(self.scheme),
            "halfLifeDays": _round(self.half_life_days),
            "r2": _round(self.r2),
            "nPoints": self.n_points,
        }


@dataclass(frozen=True)
class ForgettingCurveReport:
    kind: str
    subject: str | None
    grade_band: str | None
    skill_id: str | None
    points: tuple[CurvePoint, ...]
    fits: dict[str, CurveFit]
    best_kind: str | None
    half_life_days: float | None
    half_life_interval: Interval
    sensitivity: tuple[SensitivityRow, ...]
    cohort: dict[str, Any]
    provenance: dict[str, Any]
    suppressed: bool
    warnings: tuple[str, ...]

    def to_dict(self) -> dict[str, Any]:
        return {
            "kind": self.kind,
            "subject": self.subject,
            "gradeBand": self.grade_band,
            "skillId": self.skill_id,
            "primaryBinScheme": list(self.sensitivity[0].scheme) if self.sensitivity else [],
            "points": [p.to_dict() for p in self.points],
            "fits": {k: f.to_dict() for k, f in self.fits.items()},
            "bestKind": self.best_kind,
            "halfLifeDays": _round(self.half_life_days),
            "halfLifeInterval": self.half_life_interval.to_dict(),
            "sensitivity": [r.to_dict() for r in self.sensitivity],
            "cohort": self.cohort,
            "provenance": self.provenance,
            "suppressed": self.suppressed,
            "warnings": list(self.warnings),
        }


def learning_curve_report(
    sequences: Iterable[KtSequence],
    *,
    code_sha: str,
    dataset_digest: str | None = None,
    subject: str | None = None,
    grade_band: str | None = None,
    skill_id: str | None = None,
    config: DiagnosticsConfig | None = None,
) -> LearningCurveReport:
    """Fit the power law of practice (and an exponential alternative) to the
    cohort's independent-success rate vs practice opportunity, with a
    descriptive plateau summary and bootstrap intervals on the decay
    exponent. Reporting only — writes nothing."""
    cfg = config or DiagnosticsConfig()
    seqs = _filtered(sequences, subject=subject, grade_band=grade_band, skill_id=skill_id)
    warnings: list[str] = []
    issue = _skill_graph_issue(seqs)
    if issue:
        warnings.append(issue)
    cohort = _cohort(seqs)
    provenance = _provenance(seqs, cfg, code_sha, dataset_digest)
    empty_fits = {k: fit_decay([], k, min_points=cfg.min_fit_points) for k in CURVE_KINDS}

    if cohort["learners"] < cfg.k_floor:
        warnings.append(f"cohort-below-k-floor:{cohort['learners']}<{cfg.k_floor}")
        return LearningCurveReport(
            "kt_learning_curve",
            subject,
            grade_band,
            skill_id,
            (),
            empty_fits,
            None,
            PlateauStats(0, None, None, False, _PLATEAU_NOTE),
            {},
            cohort,
            provenance,
            True,
            tuple(warnings),
        )

    points = learning_curve_points(seqs, cfg, skill_id=skill_id)
    xy = _published_xy(points)
    # error = 1 - success; a decaying positive quantity the practice law fits.
    err_points = [(x, 1.0 - y) for x, y in xy]
    fits = {
        k: fit_decay(err_points, k, low_r2=cfg.low_r2_threshold, min_points=cfg.min_fit_points)
        for k in CURVE_KINDS
    }
    obs = [
        _Obs(
            float(n),
            _is_independent_success(ev, count_supported_as_success=cfg.count_supported_as_success),
            seq.learner_surrogate,
        )
        for seq in seqs
        for n, ev in _opportunity_events(seq, cfg, skill_id)
    ]
    err_obs = [_Obs(o.x, not o.success, o.learner) for o in obs]  # error rate per bucket
    intervals = {
        f"{k}.b": _bootstrap_param(err_obs, k, cfg, lambda f: f.b, x_offset=0.0)
        for k in CURVE_KINDS
    }
    plateau = plateau_stats(points, cfg)
    if len(xy) < cfg.min_fit_points:
        warnings.append(f"too-few-published-points:{len(xy)}<{cfg.min_fit_points}")
    return LearningCurveReport(
        "kt_learning_curve",
        subject,
        grade_band,
        skill_id,
        tuple(points),
        fits,
        _best_kind(fits),
        plateau,
        intervals,
        cohort,
        provenance,
        False,
        tuple(warnings),
    )


def _opportunity_events(seq: KtSequence, cfg: DiagnosticsConfig, skill_id: str | None):
    counters: dict[str, int] = {}
    for ev in sorted(seq.events, key=lambda e: e.seq_index):
        if skill_id is not None and ev.skill_id != skill_id:
            continue
        n = counters.get(ev.skill_id, 0) + 1
        counters[ev.skill_id] = n
        if n <= cfg.max_opportunity:
            yield n, ev


def _gap_events(seq: KtSequence, skill_id: str | None):
    last_day: dict[str, int] = {}
    for ev in sorted(seq.events, key=lambda e: e.seq_index):
        if skill_id is not None and ev.skill_id != skill_id:
            continue
        if ev.t_rel_day is None:
            continue
        prev = last_day.get(ev.skill_id)
        last_day[ev.skill_id] = ev.t_rel_day
        if prev is None:
            continue
        gap = ev.t_rel_day - prev
        if gap >= 0:
            yield gap, ev


def forgetting_curve_report(
    sequences: Iterable[KtSequence],
    *,
    code_sha: str,
    dataset_digest: str | None = None,
    subject: str | None = None,
    grade_band: str | None = None,
    skill_id: str | None = None,
    config: DiagnosticsConfig | None = None,
) -> ForgettingCurveReport:
    """Fit exponential (and power-law) retention decay to independent-success
    rate vs the gap since the previous same-skill observation, report the
    FITTED half-life with a bootstrap interval, and sweep the gap-bin scheme
    so the estimate's fragility is visible (retention sensitivity). Reporting
    only — writes nothing, and hard-codes no half-life."""
    cfg = config or DiagnosticsConfig()
    seqs = _filtered(sequences, subject=subject, grade_band=grade_band, skill_id=skill_id)
    warnings: list[str] = []
    issue = _skill_graph_issue(seqs)
    if issue:
        warnings.append(issue)
    cohort = _cohort(seqs)
    provenance = _provenance(seqs, cfg, code_sha, dataset_digest)
    empty_fits = {k: fit_decay([], k, min_points=cfg.min_fit_points) for k in CURVE_KINDS}

    if cohort["learners"] < cfg.k_floor:
        warnings.append(f"cohort-below-k-floor:{cohort['learners']}<{cfg.k_floor}")
        return ForgettingCurveReport(
            "kt_forgetting_curve",
            subject,
            grade_band,
            skill_id,
            (),
            empty_fits,
            None,
            None,
            Interval(None, None, None, 0, cfg.bootstrap_seed),
            (),
            cohort,
            provenance,
            True,
            tuple(warnings),
        )
    if not cfg.forgetting_bin_schemes:
        raise ValueError("forgetting_bin_schemes is empty")

    primary = cfg.forgetting_bin_schemes[0]
    points = forgetting_curve_points(seqs, cfg, primary, skill_id=skill_id)
    xy = _published_xy(points)
    # retention R(t) is itself the decaying positive quantity; x_offset=1 lets
    # a gap of 0 days enter the power-law log as ln(1 + t).
    fits = {
        k: fit_decay(
            xy,
            k,
            low_r2=cfg.low_r2_threshold,
            min_points=cfg.min_fit_points,
            x_offset=(1.0 if k == "power_law" else 0.0),
        )
        for k in CURVE_KINDS
    }
    half_life = half_life_from_exponential(fits["exponential"])

    obs = [
        _Obs(
            _gap_bin(gap, primary),
            _is_independent_success(ev, count_supported_as_success=cfg.count_supported_as_success),
            seq.learner_surrogate,
        )
        for seq in seqs
        for gap, ev in _gap_events(seq, skill_id)
    ]
    hl_interval = _bootstrap_param(
        obs, "exponential", cfg, half_life_from_exponential, x_offset=0.0
    )

    sensitivity: list[SensitivityRow] = []
    for scheme in cfg.forgetting_bin_schemes:
        pts = _published_xy(forgetting_curve_points(seqs, cfg, scheme, skill_id=skill_id))
        f = fit_decay(
            pts, "exponential", low_r2=cfg.low_r2_threshold, min_points=cfg.min_fit_points
        )
        sensitivity.append(
            SensitivityRow(tuple(scheme), half_life_from_exponential(f), f.r2, f.n_points)
        )

    hls = [r.half_life_days for r in sensitivity if r.half_life_days is not None]
    if len(hls) >= 2 and min(hls) > 0 and max(hls) / min(hls) >= 2.0:
        warnings.append(f"half-life-bin-sensitive:{round(min(hls), 2)}..{round(max(hls), 2)}days")
    if half_life is None:
        warnings.append("half-life-unavailable:non-decaying-or-unfit-exponential")
    if len(xy) < cfg.min_fit_points:
        warnings.append(f"too-few-published-points:{len(xy)}<{cfg.min_fit_points}")
    return ForgettingCurveReport(
        "kt_forgetting_curve",
        subject,
        grade_band,
        skill_id,
        tuple(points),
        fits,
        _best_kind(fits),
        half_life,
        hl_interval,
        tuple(sensitivity),
        cohort,
        provenance,
        False,
        tuple(warnings),
    )


__all__ = [
    "CURVE_KINDS",
    "DEFAULT_K_FLOOR",
    "DIAGNOSTICS_VERSION",
    "CurveFit",
    "CurvePoint",
    "DiagnosticsConfig",
    "ForgettingCurveReport",
    "Interval",
    "LearningCurveReport",
    "PlateauStats",
    "SensitivityRow",
    "fit_decay",
    "forgetting_curve_points",
    "forgetting_curve_report",
    "half_life_from_exponential",
    "learning_curve_points",
    "learning_curve_report",
    "plateau_stats",
]
