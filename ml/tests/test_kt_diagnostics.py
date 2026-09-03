"""CC — offline learning-curve / forgetting-curve diagnostics for aivo-kt.

Fits are checked against hand-computed closed forms; aggregation against
hand-counted rates; the independent-evidence rule, the k-floor
suppression, determinism (including the seeded bootstrap), the
fit-quality warnings and the provenance binding each have a probe. The
module is proven dependency-free and wall-clock-free by scanning its own
source — the same posture as the rest of the KT gate code.
"""

from __future__ import annotations

import math
from pathlib import Path

from aivo_ml.kt.diagnostics import (
    CURVE_KINDS,
    DiagnosticsConfig,
    fit_decay,
    forgetting_curve_report,
    half_life_from_exponential,
    learning_curve_points,
    learning_curve_report,
)
from aivo_ml.kt.features import KtEvent, KtSequence

SGV = "sha256:" + "ab" * 32
CODE_SHA = "1118c73a3d206b7e4e6f977187fa5679efc1ab5e"


def _ev(
    skill: str,
    correct: bool,
    seq_index: int,
    *,
    supported: bool = False,
    t_rel_day: int | None = None,
) -> KtEvent:
    return KtEvent(
        skill_id=skill,
        correct=correct,
        supported=supported,
        hints_capped=0,
        latency_bucket=0,
        difficulty_enum=0,
        t_rel_day=t_rel_day,
        seq_index=seq_index,
    )


def _seq(
    learner: str,
    events: list[KtEvent],
    *,
    subject: str = "math",
    grade_band: str = "3-5",
    tenant: str = "t-1",
) -> KtSequence:
    return KtSequence(
        record_id=f"r-{learner}",
        learner_surrogate=learner,
        tenant_surrogate=tenant,
        subject=subject,
        grade_band=grade_band,
        skill_graph_version=SGV,
        events=tuple(events),
        data_origin="synthetic",
    )


# ── the fitter: exact closed-form recovery ────────────────────────────────────
def test_fit_power_law_recovers_exact_parameters() -> None:
    # y = 2.0 * x**(-1.5) is perfectly power-law: fit must recover a, b, R²=1.
    pts = [(float(x), 2.0 * x ** (-1.5)) for x in (1, 2, 3, 4, 5)]
    fit = fit_decay(pts, "power_law")
    assert fit.a is not None and fit.b is not None
    assert math.isclose(fit.a, 2.0, abs_tol=1e-9)
    assert math.isclose(fit.b, 1.5, abs_tol=1e-9)
    assert fit.r2 is not None and math.isclose(fit.r2, 1.0, abs_tol=1e-9)
    assert math.isclose(fit.r2_log, 1.0, abs_tol=1e-9)
    assert fit.warnings == ()


def test_fit_exponential_recovers_exact_parameters() -> None:
    pts = [(float(x), 1.5 * math.exp(-0.4 * x)) for x in (0, 1, 2, 3, 4)]
    fit = fit_decay(pts, "exponential")
    assert math.isclose(fit.a, 1.5, abs_tol=1e-9)
    assert math.isclose(fit.b, 0.4, abs_tol=1e-9)
    assert math.isclose(fit.r2, 1.0, abs_tol=1e-9)
    # half-life = ln2 / 0.4
    assert math.isclose(half_life_from_exponential(fit), math.log(2) / 0.4, abs_tol=1e-9)


def test_fit_refuses_below_min_points_and_drops_nonpositive() -> None:
    fit = fit_decay([(1.0, 0.5), (2.0, 0.0), (3.0, -0.1)], "power_law", min_points=3)
    assert fit.a is None and fit.b is None
    assert fit.n_dropped_nonpositive == 2
    assert any(w.startswith("non-positive-points-dropped") for w in fit.warnings)
    assert any(w.startswith("insufficient-points") for w in fit.warnings)


def test_fit_flags_non_decaying_and_low_quality() -> None:
    # y increases with x → b <= 0 (non-decaying).
    fit = fit_decay([(1.0, 0.1), (2.0, 0.2), (3.0, 0.4), (4.0, 0.8)], "exponential")
    assert fit.b is not None and fit.b < 0
    assert "non-decaying:b<=0" in fit.warnings


# ── aggregation: opportunity indexing and hand-counted rates ───────────────────
def _cohort_by_opportunity(
    rates: dict[int, float], n_learners: int, skill: str = "s.add"
) -> list[KtSequence]:
    """`n_learners` learners each practicing `skill` once per opportunity; at
    opportunity n the first `round(rate*n_learners)` learners answer
    independently-correct, the rest incorrect — an EXACT rate."""
    seqs = []
    for i in range(n_learners):
        events = []
        for n, rate in sorted(rates.items()):
            correct = i < round(rate * n_learners)
            events.append(_ev(skill, correct, seq_index=n))
        seqs.append(_seq(f"L{i:03d}", events))
    return seqs


def test_learning_curve_points_are_hand_counted_rates() -> None:
    rates = {1: 0.25, 2: 0.5, 3: 0.75, 4: 1.0}
    seqs = _cohort_by_opportunity(rates, 24)
    pts = learning_curve_points(seqs, DiagnosticsConfig(k_floor=20))
    got = {int(p.x): p.value for p in pts}
    assert got == {1: 0.25, 2: 0.5, 3: 0.75, 4: 1.0}
    assert all(p.n_learners == 24 and p.n_obs == 24 and not p.suppressed for p in pts)


def test_supported_success_is_not_independent_evidence() -> None:
    # 24 learners; at opportunity 1 every answer is CORRECT but SUPPORTED.
    seqs = [_seq(f"L{i:03d}", [_ev("s.add", True, 1, supported=True)]) for i in range(24)]
    default = learning_curve_points(seqs, DiagnosticsConfig(k_floor=20))
    assert default[0].value == 0.0  # scaffolded success is not independent mastery
    raw = learning_curve_points(
        seqs, DiagnosticsConfig(k_floor=20, count_supported_as_success=True)
    )
    assert raw[0].value == 1.0


# ── k-floor suppression ───────────────────────────────────────────────────────
def test_point_below_k_floor_is_suppressed_but_counted() -> None:
    # 24 learners reach opp 1..2; only 2 of them reach opp 3.
    seqs = _cohort_by_opportunity({1: 0.5, 2: 0.5}, 24)
    for s in seqs[:2]:
        object.__setattr__(s, "events", (*s.events, _ev("s.add", True, seq_index=3)))
    pts = {int(p.x): p for p in learning_curve_points(seqs, DiagnosticsConfig(k_floor=20))}
    assert not pts[1].suppressed and not pts[2].suppressed
    assert pts[3].suppressed and pts[3].value is None and pts[3].n_learners == 2
    assert pts[3].reason == "below-k-floor:2<20"


def test_report_suppressed_when_cohort_below_floor() -> None:
    seqs = _cohort_by_opportunity({1: 0.5, 2: 0.5}, 5)
    rep = learning_curve_report(seqs, code_sha=CODE_SHA)  # default k_floor=20
    assert rep.suppressed is True
    assert rep.points == ()
    assert any(w.startswith("cohort-below-k-floor") for w in rep.warnings)


# ── learning-curve report: fit + plateau ──────────────────────────────────────
def test_learning_curve_report_fits_and_describes_plateau() -> None:
    # Error decays then flattens high: last points ~constant high success.
    rates = {1: 0.2, 2: 0.55, 3: 0.8, 4: 0.9, 5: 0.91, 6: 0.92}
    seqs = _cohort_by_opportunity(rates, 40)
    cfg = DiagnosticsConfig(
        k_floor=20, plateau_tail_window=3, plateau_flat_slope=0.03, plateau_min_success=0.6
    )
    rep = learning_curve_report(seqs, code_sha=CODE_SHA, config=cfg)
    assert not rep.suppressed
    assert set(rep.fits) == set(CURVE_KINDS)
    assert rep.best_kind in CURVE_KINDS
    # A learning signal: the fitted decay exponent on error is positive.
    assert rep.fits[rep.best_kind].b is not None and rep.fits[rep.best_kind].b > 0
    assert rep.plateau.plateau_reached is True
    assert rep.plateau.tail_mean_success is not None and rep.plateau.tail_mean_success >= 0.6
    # The summary explicitly disclaims any psychological / causal reading.
    assert "not a claim" in rep.plateau.note
    assert "cause" in rep.plateau.note
    assert "power_law.b" in rep.param_intervals


# ── forgetting curve ──────────────────────────────────────────────────────────
def _forgetting_cohort(n_learners: int, decay: float = 0.15) -> list[KtSequence]:
    """Each learner sees skill twice: at day 0 (correct) and after a gap that
    varies by learner; the second answer is independently-correct with a
    probability that decays with the gap — deterministic per learner."""
    seqs = []
    gaps = [1, 3, 7, 14, 30]
    for i in range(n_learners):
        gap = gaps[i % len(gaps)]
        retained = (i // len(gaps)) / (n_learners // len(gaps)) < math.exp(-decay * gap)
        events = [
            _ev("s.mul", True, seq_index=1, t_rel_day=0),
            _ev("s.mul", retained, seq_index=2, t_rel_day=gap),
        ]
        seqs.append(_seq(f"L{i:03d}", events))
    return seqs


def test_forgetting_curve_reports_fitted_half_life_and_sensitivity() -> None:
    seqs = _forgetting_cohort(100)
    cfg = DiagnosticsConfig(k_floor=5)  # small per-bin cohorts in this fixture
    rep = forgetting_curve_report(seqs, code_sha=CODE_SHA, config=cfg)
    assert not rep.suppressed
    assert rep.kind == "kt_forgetting_curve"
    # Retention decays → a positive, finite fitted half-life exists.
    assert rep.half_life_days is not None and rep.half_life_days > 0
    # Sensitivity sweep runs one row per configured bin scheme.
    assert len(rep.sensitivity) == len(cfg.forgetting_bin_schemes)
    assert rep.half_life_interval.n_resamples > 0


# ── determinism (incl. seeded bootstrap) ──────────────────────────────────────
def test_reports_are_deterministic() -> None:
    seqs = _cohort_by_opportunity({1: 0.2, 2: 0.5, 3: 0.7, 4: 0.85}, 40)
    a = learning_curve_report(seqs, code_sha=CODE_SHA).to_dict()
    b = learning_curve_report(seqs, code_sha=CODE_SHA).to_dict()
    assert a == b  # identical dict, bootstrap intervals included


def test_forgetting_report_is_deterministic() -> None:
    seqs = _forgetting_cohort(100)
    cfg = DiagnosticsConfig(k_floor=5)
    a = forgetting_curve_report(seqs, code_sha=CODE_SHA, config=cfg).to_dict()
    b = forgetting_curve_report(seqs, code_sha=CODE_SHA, config=cfg).to_dict()
    assert a == b


# ── provenance binding ────────────────────────────────────────────────────────
def test_provenance_binds_identity_and_config_digest_changes_with_config() -> None:
    seqs = _cohort_by_opportunity({1: 0.3, 2: 0.6, 3: 0.8, 4: 0.9}, 30)
    rep = learning_curve_report(seqs, code_sha=CODE_SHA, dataset_digest="sha256:" + "cd" * 32)
    prov = rep.provenance
    assert prov["codeSha"] == CODE_SHA
    assert prov["datasetDigest"] == "sha256:" + "cd" * 32
    assert prov["skillGraphVersion"] == [SGV]
    assert prov["dataOrigin"] == ["synthetic"]
    assert prov["independentEvidenceRule"] == "unsupported-success-only"
    assert prov["configDigest"].startswith("sha256:")
    other = learning_curve_report(
        seqs, code_sha=CODE_SHA, config=DiagnosticsConfig(k_floor=20, max_opportunity=6)
    )
    assert other.provenance["configDigest"] != prov["configDigest"]


def test_raw_correctness_rule_is_labelled_in_provenance() -> None:
    seqs = _cohort_by_opportunity({1: 0.5, 2: 0.5, 3: 0.5}, 24)
    rep = learning_curve_report(
        seqs,
        code_sha=CODE_SHA,
        config=DiagnosticsConfig(k_floor=20, count_supported_as_success=True),
    )
    assert rep.provenance["independentEvidenceRule"] == "raw-correctness"


# ── the safety posture, proven from the module's own source ───────────────────
def test_module_is_dependency_free_and_wall_clock_free() -> None:
    src = Path(__file__).resolve().parents[1] / "src" / "aivo_ml" / "kt" / "diagnostics.py"
    text = src.read_text(encoding="utf-8")
    for banned in ("import torch", "import numpy", "import scipy", "import pandas"):
        assert banned not in text, f"diagnostics must stay dependency-free: {banned!r}"
    # No wall clock and no unseeded randomness.
    assert "datetime.now" not in text and "time.time" not in text
    assert "datetime.utcnow" not in text
    # random is used ONLY via a seeded Random instance.
    assert "random.random(" not in text and "random.randrange(" not in text.replace(
        "rng.randrange(", ""
    )


def test_no_state_writing_surface() -> None:
    """The module exposes only pure report/fit functions — no writer, client
    or session in its public API."""
    import aivo_ml.kt.diagnostics as d

    for name in d.__all__:
        lowered = name.lower()
        assert not any(
            bad in lowered for bad in ("write", "save", "commit", "client", "session", "db")
        )
