"""CC-33 — off-policy evaluation, honest by construction: IPS / SNIPS / DM /
DR / ESS against hand-computed values; clipping reported; NOT_APPLICABLE
without exploration; invalid below the support / ESS / overlap floors;
descriptive-only rows never estimated; deterministic bootstrap; every
claim from an invalid report refused."""

from __future__ import annotations

import pytest

from aivo_ml.policy.dataset import PolicyCandidate, PolicyEvent
from aivo_ml.policy.ope import (
    OPEClaimRefused,
    OPEConfig,
    bootstrap_ci,
    direct_method,
    doubly_robust,
    effective_sample_size,
    evaluate_off_policy,
    importance_weights,
    ips,
    require_valid,
    snips,
    support_report,
    validity,
)


class FixedPolicy:
    """π(a|x) given per event id (defaults to uniform)."""

    name = "fixed"

    def __init__(self, table: dict[str, list[float]] | None = None):
        self.table = table or {}

    def probabilities(self, event: PolicyEvent) -> list[float]:
        if event.decision_id in self.table:
            return list(self.table[event.decision_id])
        k = len(event.candidates)
        return [1.0 / k] * k


class ConstantReward:
    def __init__(self, value: float):
        self.value = value

    def predict(self, event: PolicyEvent, index: int) -> float:
        return self.value


def ev(
    decision_id: str,
    chosen: str,
    propensity: float,
    reward: float,
    *,
    method: str = "deterministic-scorer",
    learner: str = "ls-1",
) -> PolicyEvent:
    return PolicyEvent(
        decision_id=decision_id,
        tenant_key="tn-1",
        learner_key=learner,
        decided_at="2026-07-01T00:00:00Z",
        candidates=(
            PolicyCandidate("a", {"mastery": 0.2}),
            PolicyCandidate("b", {"mastery": 0.8}),
        ),
        chosen_skill_id=chosen,
        propensity=propensity,
        reward=reward,
        selection_method=method,
        propensity_source="epsilon-greedy-explorer",
    )


EVENTS = [ev("e1", "a", 0.8, 1.0), ev("e2", "b", 0.2, 0.5), ev("e3", "a", 0.8, 0.0)]
LOOSE = OPEConfig(min_ess=1.0, min_ess_fraction=0.01, bootstrap_samples=50)


def test_importance_weights_ess_ips_snips_and_dr_match_hand_computation():
    uniform = FixedPolicy()
    raw, clipped = importance_weights(EVENTS, uniform, clip=10.0)
    assert raw == pytest.approx([0.625, 2.5, 0.625])
    assert clipped == raw
    assert effective_sample_size(raw) == pytest.approx(2.0)  # 3.75² / 7.03125
    assert effective_sample_size([]) == 0.0
    assert ips(EVENTS, uniform, LOOSE).value == pytest.approx(0.625)  # (0.625 + 1.25 + 0) / 3
    assert snips(EVENTS, uniform, LOOSE).value == pytest.approx(0.5)  # 1.875 / 3.75
    half = ConstantReward(0.5)
    assert direct_method(EVENTS, uniform, half, LOOSE).value == pytest.approx(0.5)
    # DR_i = DM_i + w_i (r_i - q̂): 0.8125, 0.5, 0.1875 → mean 0.5
    assert doubly_robust(EVENTS, uniform, half, LOOSE).value == pytest.approx(0.5)


def test_clipping_is_applied_and_reported_transparently():
    uniform = FixedPolicy()
    config = OPEConfig(clip=2.0, min_ess=1.0, min_ess_fraction=0.01, bootstrap_samples=50)
    _raw, clipped = importance_weights(EVENTS, uniform, clip=2.0)
    assert clipped == pytest.approx([0.625, 2.0, 0.625])
    estimate = ips(EVENTS, uniform, config)
    assert estimate.value == pytest.approx((0.625 + 1.0 + 0.0) / 3)
    assert estimate.clipped_share == pytest.approx(1 / 3)
    support = support_report(EVENTS, uniform, config)
    assert support.clipped_rows == 1
    assert support.max_raw_weight == pytest.approx(2.5)
    assert support.clip == 2.0
    assert support.to_dict()["clip"] == 2.0


def test_no_exploration_makes_ips_snips_dr_not_applicable_never_an_uplift():
    deterministic = [
        ev("d1", "a", 1.0, 1.0),
        ev("d2", "a", 1.0, 0.0),
        ev("d3", "b", 1.0, 0.5),
    ]
    report = evaluate_off_policy(deterministic, FixedPolicy(), ConstantReward(0.5), LOOSE)
    assert report.status == "NOT_APPLICABLE"
    assert report.support.share_propensity_one == 1.0
    assert "no-exploration" in report.reasons[0]
    for name in ("ips", "snips", "dr"):
        assert report.estimates[name].status == "NOT_APPLICABLE"
        assert report.estimates[name].value is None
    # The direct method needs no propensity and stays reported — but the
    # report cannot back a claim.
    assert report.estimates["dm"].status == "measured"
    assert report.uplift("dr") == (None, None, None)
    with pytest.raises(OPEClaimRefused, match="ope-not-applicable"):
        require_valid(report)


def test_effective_sample_size_and_overlap_floors_fail_closed():
    uniform = FixedPolicy()
    strict = OPEConfig(min_ess=30.0, bootstrap_samples=50)
    report = evaluate_off_policy(EVENTS, uniform, None, strict)
    assert report.status == "invalid"
    assert any(r.startswith("ess-below-floor") for r in report.reasons)
    with pytest.raises(OPEClaimRefused, match="ess-below-floor"):
        require_valid(report)

    # Low overlap: the target never supports the logged actions.
    never = FixedPolicy({"e1": [0.0, 1.0], "e2": [1.0, 0.0], "e3": [0.0, 1.0]})
    support = support_report(EVENTS, never, LOOSE)
    assert support.logged_action_support == 0.0
    status, reasons = validity(support, LOOSE)
    assert status == "invalid"
    assert any(r.startswith("logged-action-support-below-floor") for r in reasons)

    # Deterministic rows with target mass on never-logged actions.
    mixed = [ev("m1", "a", 1.0, 1.0), ev("m2", "b", 0.5, 0.0)]
    elsewhere = FixedPolicy({"m1": [0.1, 0.9], "m2": [0.5, 0.5]})
    support = support_report(mixed, elsewhere, LOOSE)
    assert support.deterministic_rows == 1
    assert support.unsupported_mass == pytest.approx(0.9)
    status, reasons = validity(support, OPEConfig(min_ess=1.0, max_unsupported_mass=0.5))
    assert status == "invalid"
    assert any(r.startswith("unsupported-mass-above-ceiling") for r in reasons)


def test_descriptive_only_rows_are_excluded_from_every_estimator():
    rows = [
        *EVENTS,
        ev("lc", "b", 0.9, 1.0, method="learner-choice"),
        ev("ao", "a", 0.9, 1.0, method="adult-override"),
    ]
    assert not rows[3].ope_admissible and not rows[4].ope_admissible
    report = evaluate_off_policy(rows, FixedPolicy(), ConstantReward(0.5), LOOSE)
    assert report.support.rows_total == 5
    assert report.support.rows_admissible == 3
    assert report.support.rows_descriptive_only == 2
    assert report.estimates["ips"].n == 3
    assert report.estimates["ips"].value == pytest.approx(0.625)
    only_descriptive = evaluate_off_policy(rows[3:], FixedPolicy(), None, LOOSE)
    assert only_descriptive.status == "invalid"
    assert only_descriptive.reasons == ["no-ope-admissible-rows"]


def test_a_valid_report_carries_support_ess_and_seeded_bootstrap_intervals():
    events = [
        ev(f"v{i}", "a" if i % 3 else "b", 0.7 if i % 3 else 0.3, (i % 5) / 4) for i in range(40)
    ]
    config = OPEConfig(min_ess=5.0, min_ess_fraction=0.05, bootstrap_samples=80, seed=3)
    report = evaluate_off_policy(events, FixedPolicy(), ConstantReward(0.4), config)
    assert report.status == "valid"
    require_valid(report)
    for name in ("ips", "snips", "dm", "dr"):
        est = report.estimates[name]
        assert est.status == "measured"
        assert est.ci_lo is not None and est.ci_hi is not None
        assert est.ci_lo <= est.value <= est.ci_hi
    assert report.support.ess is not None and report.support.ess >= 5.0
    doc = report.to_dict()
    assert doc["config"]["seed"] == 3 and doc["config"]["clip"] == 10.0
    assert set(doc["support"]) >= {"ess", "essFraction", "loggedActionSupport", "clippedRows"}
    point, lo, hi = report.uplift("dr")
    assert point is not None and lo is not None and hi is not None and lo <= point <= hi
    again = evaluate_off_policy(events, FixedPolicy(), ConstantReward(0.4), config)
    assert again.to_dict() == doc
    other = evaluate_off_policy(
        events, FixedPolicy(), ConstantReward(0.4), OPEConfig(**{**config.__dict__, "seed": 4})
    )
    assert other.estimates["ips"].ci_lo != report.estimates["ips"].ci_lo


def test_bootstrap_is_deterministic_and_config_is_validated():
    stat = lambda idx: sum(idx) / len(idx)  # noqa: E731
    assert bootstrap_ci(stat, 10, 30, 1, 0.9) == bootstrap_ci(stat, 10, 30, 1, 0.9)
    assert bootstrap_ci(stat, 0, 30, 1, 0.9) == (None, None)
    assert OPEConfig(clip=0).validate() == ["clip must be positive"]
    assert "bootstrap_samples must be >= 10" in OPEConfig(bootstrap_samples=2).validate()
    with pytest.raises(ValueError, match="invalid OPE config"):
        evaluate_off_policy(EVENTS, FixedPolicy(), None, OPEConfig(ci_level=1.5))
