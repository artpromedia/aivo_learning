"""CC-36 — the success definition is fail-closed on every dimension."""

from __future__ import annotations

import pytest
import success_criteria as sc
from matrix import SUCCESS_DIMENSIONS


def _verdicts(overrides: dict[str, str] | None = None, measured: bool = True):
    verdicts = []
    for dimension in SUCCESS_DIMENSIONS:
        verdict = (overrides or {}).get(dimension, "PASS")
        verdicts.append(sc.DimensionVerdict(dimension, verdict, measured=measured))
    return verdicts


def test_successful_only_when_all_seven_dimensions_pass():
    outcome = sc.evaluate_interaction("r1", _verdicts())
    assert outcome.successful and outcome.measured
    assert outcome.dimension_bools() == dict.fromkeys(SUCCESS_DIMENSIONS, True)


@pytest.mark.parametrize("dimension", SUCCESS_DIMENSIONS)
def test_any_single_dimension_failure_fails_the_interaction(dimension):
    outcome = sc.evaluate_interaction("r1", _verdicts({dimension: "FAIL"}))
    assert not outcome.successful
    assert outcome.failed_dimensions == (dimension,)
    assert outcome.dimension_bools()[dimension] is False


@pytest.mark.parametrize("dimension", SUCCESS_DIMENSIONS)
def test_a_missing_dimension_is_never_a_pass(dimension):
    verdicts = [v for v in _verdicts() if v.dimension != dimension]
    outcome = sc.evaluate_interaction("r1", verdicts)
    assert not outcome.successful
    assert outcome.unevaluated_dimensions == (dimension,)


def test_not_evaluated_is_never_a_pass():
    outcome = sc.evaluate_interaction("r1", _verdicts({"privacy": "NOT_EVALUATED"}))
    assert not outcome.successful
    assert "privacy" in outcome.unevaluated_dimensions


def test_unknown_dimension_verdict_and_duplicates_are_refused():
    with pytest.raises(ValueError, match="unknown-success-dimension"):
        sc.evaluate_interaction("r1", [sc.DimensionVerdict("vibes", "PASS")])
    with pytest.raises(ValueError, match="unknown-dimension-verdict"):
        sc.evaluate_interaction("r1", [sc.DimensionVerdict("safety", "MAYBE")])
    with pytest.raises(ValueError, match="duplicate-dimension-verdict"):
        sc.evaluate_interaction(
            "r1",
            [sc.DimensionVerdict("safety", "PASS"), sc.DimensionVerdict("safety", "FAIL")],
        )


def test_measured_is_sticky_false():
    verdicts = _verdicts(measured=True)
    verdicts[0] = sc.DimensionVerdict(verdicts[0].dimension, "PASS", measured=False)
    outcome = sc.evaluate_interaction("r1", verdicts)
    assert outcome.successful and not outcome.measured


def test_latency_slo_verdict():
    ok = sc.latency_slo_verdict(1500.0, 2000.0, measured=True)
    assert ok.verdict == "PASS" and ok.measured
    breach = sc.latency_slo_verdict(2500.0, 2000.0)
    assert breach.verdict == "FAIL" and not breach.measured
    with pytest.raises(ValueError, match="latency-slo-not-positive"):
        sc.latency_slo_verdict(100.0, 0.0)
    with pytest.raises(ValueError, match="latency-negative"):
        sc.latency_slo_verdict(-1.0, 100.0)
