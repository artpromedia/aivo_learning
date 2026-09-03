"""CC-36 — canary-vs-baseline comparison harness (load-test side)."""

from __future__ import annotations

import canary_controller as cc
import pytest


def test_wilson_interval_known_answers_match_the_service_implementation():
    # 8/100 at 95%: Wilson ≈ (0.0410, 0.1500) — the same known answers the
    # model-serving-svc canary tests assert, so the two implementations
    # cannot drift apart unnoticed.
    low, high = cc.wilson_interval(8, 100, 0.95)
    assert low == pytest.approx(0.0410, abs=5e-4)
    assert high == pytest.approx(0.1500, abs=5e-4)
    assert cc.wilson_interval(0, 0, 0.95) == (0.0, 1.0)
    with pytest.raises(ValueError, match="confidence-not-predeclared"):
        cc.wilson_interval(1, 10, 0.85)
    with pytest.raises(ValueError, match="invalid-counts"):
        cc.wilson_interval(11, 10, 0.95)


def test_plan_must_be_predeclared_and_complete():
    assert cc.ComparisonPlan().validate() == []
    assert any(
        "plan-min-samples-too-small" in i
        for i in cc.ComparisonPlan(min_samples_per_arm=10).validate()
    )
    assert any(
        "plan-confidence-not-predeclared" in i for i in cc.ComparisonPlan(confidence=0.5).validate()
    )
    missing = cc.ComparisonPlan(max_rate_margins={"safety_flag_rate": 0.0})
    assert any("plan-margin-missing-or-out-of-range" in i for i in missing.validate())


def test_insufficient_samples_is_never_a_pass():
    plan = cc.ComparisonPlan()
    report = cc.compare_arms(plan, cc.ArmObservations(samples=10), cc.ArmObservations(samples=10))
    assert report["verdict"] == "insufficient-samples"


def test_hard_events_block_at_any_sample_size():
    plan = cc.ComparisonPlan()
    report = cc.compare_arms(
        plan,
        cc.ArmObservations(samples=1),
        cc.ArmObservations(samples=1, isolation_violations=1),
    )
    assert report["verdict"] == "blocking-breach"
    assert report["breaches"][0]["metric"] == "isolation_violations"
    report = cc.compare_arms(
        plan, cc.ArmObservations(samples=1), cc.ArmObservations(samples=1, pii_findings=2)
    )
    assert report["verdict"] == "blocking-breach"


def test_rate_regression_uses_the_two_interval_rule():
    plan = cc.ComparisonPlan()
    baseline = cc.ArmObservations(samples=500, safety_flags=2)
    fine = cc.ArmObservations(samples=500, safety_flags=3)
    assert cc.compare_arms(plan, baseline, fine)["verdict"] == "no-blocking-breach"
    regressed = cc.ArmObservations(samples=500, safety_flags=300)
    report = cc.compare_arms(plan, baseline, regressed)
    assert report["verdict"] == "blocking-breach"
    assert any(b["metric"] == "safety_flag_rate" for b in report["breaches"])


def test_latency_slo_breach_blocks():
    plan = cc.ComparisonPlan()
    report = cc.compare_arms(
        plan,
        cc.ArmObservations(samples=500),
        cc.ArmObservations(samples=500, latency_p95_ms=9000),
    )
    assert report["verdict"] == "blocking-breach"
    assert any(b["metric"] == "latency_p95_ms" for b in report["breaches"])


def test_experiment_without_a_real_canary_is_blocked_never_invented():
    report = cc.run_comparison_experiment(cc.ComparisonPlan(), driver=None, experiment_id="e1")
    assert report["verdict"] == "BLOCKED_REAL_ENV"
    assert "SHADOW_CANARY_RUNBOOK" in report["detail"]


def test_experiment_with_an_injected_driver_compares_both_arms():
    def driver(_experiment_id):
        return (
            cc.ArmObservations(samples=500, safety_flags=2),
            cc.ArmObservations(samples=500, safety_flags=2),
        )

    report = cc.run_comparison_experiment(cc.ComparisonPlan(), driver, "e2")
    assert report["verdict"] == "no-blocking-breach"
    assert report["experimentId"] == "e2"
    assert "safety_flag_rate" in report["metrics"]
