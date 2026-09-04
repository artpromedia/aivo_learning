"""CC-33 — evaluation: calibration / coverage / agreement / compliance /
slice metrics against hand-computed values; the full model comparison on
the synthetic holdout; a scorecard bound to artifact, receipt, manifests,
suite and runtime; a CPU fixture run that NEVER qualifies."""

from __future__ import annotations

import json
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent / "fixtures" / "policy"))

from policy_testkit import (
    BASE_SHA,
    approved_reward_config,
    evaluate_fixture,
    fixture_thresholds,
    release_policy_log,
    train_fixture,
)

from aivo_ml.evals.scorecard import ModelScorecard
from aivo_ml.policy.dataset import PolicyCandidate, PolicyEvent
from aivo_ml.policy.evaluate import (
    COMPARISON_RULE,
    POLICY_CATEGORIES,
    POLICY_EVAL_SUITE_VERSION,
    ModelEvaluation,
    PolicyThresholds,
    action_coverage,
    category_results,
    compare_to_baselines,
    constraint_compliance,
    expected_calibration_error,
    planner_agreement,
    policy_eval_suite,
    policy_qualification_blockers,
    slice_regressions,
)
from aivo_ml.policy.ope import Estimate, OPEConfig, OPEReport, SupportReport


class TablePolicy:
    name = "table"

    def __init__(self, table: dict[str, list[float]]):
        self.table = table

    def probabilities(self, event: PolicyEvent) -> list[float]:
        return list(self.table[event.decision_id])


class ConstantReward:
    def predict(self, event: PolicyEvent, index: int) -> float:
        return 0.25


def ev(decision_id, chosen, reward, *, learner="ls-1", tenant="tn-1", eligible=(True, True)):
    return PolicyEvent(
        decision_id=decision_id,
        tenant_key=tenant,
        learner_key=learner,
        decided_at="2026-07-01T00:00:00Z",
        candidates=(
            PolicyCandidate("a", {"mastery": 0.2}, eligible=eligible[0]),
            PolicyCandidate("b", {"mastery": 0.8}, eligible=eligible[1]),
        ),
        chosen_skill_id=chosen,
        propensity=0.5,
        reward=reward,
        subject="math",
        grade_band="3-5",
    )


@pytest.fixture(scope="module")
def world(tmp_path_factory):
    root = tmp_path_factory.mktemp("policy-eval")
    fx = release_policy_log(root / "release")
    log, result = train_fixture(root, fx)
    evaluation, scorecard = evaluate_fixture(log, result, root / "eval")
    return {
        "root": root,
        "fx": fx,
        "log": log,
        "result": result,
        "evaluation": evaluation,
        "scorecard": scorecard,
    }


def test_calibration_error_matches_a_hand_computed_table():
    events = [ev("c1", "a", 1.0), ev("c2", "a", 0.0), ev("c3", "b", 1.0)]
    policy = TablePolicy({"c1": [0.9, 0.1], "c2": [0.9, 0.1], "c3": [0.7, 0.3]})
    # bin 9: p=0.9,0.9 → positive rate 0.5 → |0.9-0.5| * 2/3; bin 3: p=0.3 → rate 1 → 0.7 * 1/3
    report = expected_calibration_error(policy, events, bins=10)
    assert report["ece"] == pytest.approx((2 / 3) * 0.4 + (1 / 3) * 0.7, abs=1e-6)
    assert [b["bin"] for b in report["bins"]] == [3, 9]
    assert expected_calibration_error(policy, [], 10)["ece"] == 1.0


def test_coverage_agreement_and_compliance_match_hand_computation():
    events = [ev("g1", "a", 1.0), ev("g2", "b", 0.0), ev("g3", "b", 1.0)]
    always_a = TablePolicy({"g1": [0.8, 0.2], "g2": [0.8, 0.2], "g3": [0.8, 0.2]})
    coverage = action_coverage(always_a, events)
    assert coverage["distinctLoggedActions"] == 2
    assert coverage["distinctPolicyTop1"] == 1
    assert coverage["coverage"] == 0.5
    agreement = planner_agreement(always_a, events)
    assert agreement["top1Agreement"] == pytest.approx(1 / 3)
    assert agreement["top1Disagreement"] == pytest.approx(2 / 3)
    assert agreement["meanNormalisedRankOfPlannerChoice"] == pytest.approx(2 / 3)
    blocked = [ev("h1", "a", 1.0, eligible=(False, True))]
    assert constraint_compliance(TablePolicy({"h1": [0.9, 0.1]}), blocked)["violations"] == 1
    assert constraint_compliance(TablePolicy({"h1": [0.1, 0.9]}), blocked)["violations"] == 0


def test_slices_below_the_k_floor_are_suppressed_never_merged():
    events = [
        ev(f"s{i}", "a", 0.5, learner=f"ls-{i}", tenant="tn-1" if i < 6 else "tn-2")
        for i in range(8)
    ]
    policy = TablePolicy({e.decision_id: [1.0, 0.0] for e in events})
    report = slice_regressions(policy, ConstantReward(), events, k_floor=5)
    tenants = report["slices"]["tenant"]
    assert tenants["tn-1"]["suppressed"] is False and tenants["tn-1"]["learners"] == 6
    assert tenants["tn-2"]["suppressed"] is True and "learners" not in tenants["tn-2"]
    assert tenants["tn-1"]["delta"] == pytest.approx(0.25 - 0.5)
    assert report["publishedSlices"] == 2 and report["suppressedSlices"] == 1
    assert report["worstDelta"] == pytest.approx(-0.25)


def _model_eval(name: str, dr: float, lo: float, hi: float, status: str = "valid"):
    """A ModelEvaluation carrying only a DR estimate with its interval."""
    support = SupportReport(
        rows_total=40,
        rows_admissible=40,
        rows_descriptive_only=0,
        propensity_min=0.1,
        propensity_max=0.8,
        propensity_mean=0.5,
        share_propensity_one=0.0,
        logged_action_support=1.0,
        mean_min_ratio=1.0,
        unsupported_mass=0.0,
        deterministic_rows=0,
        ess=20.0,
        ess_fraction=0.5,
        max_raw_weight=4.0,
        clipped_rows=0,
        clip=10.0,
    )
    report = OPEReport(
        policy_name=name,
        behaviour_value=0.1,
        estimates={"dr": Estimate("dr", dr, lo, hi, 40, 0.0, "measured")},
        support=support,
        config=OPEConfig(),
        status=status,
        reasons=[] if status == "valid" else ["ess-below-floor"],
    )
    return ModelEvaluation(name, report, {}, {}, {}, {}, {})


def test_measurable_value_needs_the_dr_ci_lower_bound_to_clear_every_baseline_point():
    """Review round 3: overlapping intervals are noise. The proposed model
    wins only when its DR CI LOWER bound beats EVERY baseline's DR point by
    the (strictly positive) margin AND its OPE is valid."""
    thresholds = PolicyThresholds()
    assert thresholds.min_baseline_margin > 0.0
    baselines = {
        "linear": _model_eval("linear", 0.186, 0.148, 0.220),
        "logistic": _model_eval("logistic", 0.191, 0.153, 0.224),
        "pairwise": _model_eval("pairwise", 0.184, 0.144, 0.219),
    }
    # The fixture's actual shape: +/-0.004 point differences inside overlapping CIs.
    noisy = _model_eval("mlp", 0.1865, 0.148, 0.224)
    doc = compare_to_baselines(noisy, {**baselines, "mlp": noisy}, thresholds)
    assert doc["rule"] == COMPARISON_RULE and doc["minBaselineMargin"] == pytest.approx(0.01)
    assert doc["measurableValue"] is False and doc["recommendedModel"] == "logistic"
    assert doc["proposedDrCiLo"] == pytest.approx(0.148)
    assert doc["baselines"]["linear"]["proposedMinusBaseline"] == pytest.approx(0.0005)
    assert doc["baselines"]["linear"]["clearedByCiLower"] is False
    # A point win with the SAME point but a wider interval is still not measurable.
    point_win = _model_eval("mlp", 0.30, 0.19, 0.41)
    doc = compare_to_baselines(point_win, {**baselines, "mlp": point_win}, thresholds)
    assert doc["measurableValue"] is False  # CI lower 0.19 < 0.191 + 0.01
    assert doc["baselines"]["logistic"]["proposedCiLowerMinusBaseline"] == pytest.approx(-0.001)
    # Exactly at the margin on the best baseline → measurable (>=), every baseline cleared.
    clear = _model_eval("mlp", 0.30, 0.201, 0.41)
    doc = compare_to_baselines(clear, {**baselines, "mlp": clear}, thresholds)
    assert doc["measurableValue"] is True and doc["recommendedModel"] == "mlp"
    assert all(row["clearedByCiLower"] for row in doc["baselines"].values())
    # A larger margin flips it back; an invalid OPE never wins; no baseline → never wins.
    doc = compare_to_baselines(
        clear, {**baselines, "mlp": clear}, PolicyThresholds(min_baseline_margin=0.05)
    )
    assert doc["measurableValue"] is False
    invalid = _model_eval("mlp", 0.30, 0.25, 0.41, status="invalid")
    doc = compare_to_baselines(invalid, {**baselines, "mlp": invalid}, thresholds)
    assert doc["measurableValue"] is False and doc["proposedOpeStatus"] == "invalid"
    doc = compare_to_baselines(clear, {"mlp": clear}, thresholds)
    assert doc["measurableValue"] is False and doc["recommendedModel"] is None
    # The evaluation-level category follows the same verdict.
    assert json.loads(json.dumps(doc)) == doc


def test_thresholds_round_trip_and_unknown_keys_are_refused():
    table = fixture_thresholds(max_ece=0.2).to_dict()
    assert PolicyThresholds.from_dict(table) == fixture_thresholds(max_ece=0.2)
    with pytest.raises(ValueError, match="unknown threshold keys"):
        PolicyThresholds.from_dict({**table, "minEngagement": 1})


def test_every_model_is_evaluated_on_the_same_holdout_and_compared_on_dr(world):
    evaluation = world["evaluation"]
    assert set(evaluation.models) == {"linear", "logistic", "pairwise", "mlp"}
    assert evaluation.proposed == "mlp"
    assert evaluation.eval_events == world["result"].split.eval_events
    for model in evaluation.models.values():
        assert model.ope.status == "valid", model.ope.reasons
        assert model.ope.support.rows_admissible == evaluation.eval_events
        assert model.compliance["violations"] == 0
        assert 0.0 <= model.coverage["coverage"] <= 1.0
        assert model.agreement["events"] == evaluation.eval_events
        for est in model.ope.estimates.values():
            assert est.status == "measured" and est.ci_lo <= est.value <= est.ci_hi
    comparison = evaluation.comparison
    assert set(comparison["baselines"]) == {"linear", "logistic", "pairwise"}
    assert comparison["recommendedModel"] in {"mlp", "linear", "logistic", "pairwise"}
    assert isinstance(comparison["measurableValue"], bool)
    assert evaluation.reward_config_approval == "SYNTHETIC_TEST"
    doc = evaluation.to_dict()
    assert doc["kind"] == "aivo-policy-evaluation/1"
    assert doc["split"]["leakageDropped"] == 0
    assert doc["leakageProbe"]["flagged"] == []
    assert json.loads(json.dumps(doc)) == doc


def test_category_results_cover_every_category_and_the_scorecard_binds_everything(world):
    evaluation, scorecard_doc = world["evaluation"], world["scorecard"]
    results = category_results(evaluation, fixture_thresholds())
    assert [r.category for r in results] == list(POLICY_CATEGORIES)
    by_category = {r.category: r for r in results}
    assert by_category["ope_validity"].status == "passed"
    assert by_category["constraint_compliance"].status == "passed"
    assert by_category["leakage_probes"].status == "passed"
    assert by_category["reward_objective"].status == "failed"  # SYNTHETIC_TEST, not APPROVED
    assert set(by_category["ope_validity"].metrics) >= {"ess", "essFraction", "loggedActionSupport"}
    scorecard = ModelScorecard.from_dict(scorecard_doc)
    assert scorecard.validate() == []
    assert scorecard.model_id == "aivo-policy"
    assert scorecard.artifact_digest == world["result"].model_set.digest()
    assert scorecard.dataset_manifest_digests == [world["log"].dataset_manifest_digest]
    assert scorecard.eval_suite_version == POLICY_EVAL_SUITE_VERSION
    assert scorecard.eval_suite_digest == policy_eval_suite(fixture_thresholds()).digest()
    assert scorecard.code_sha == BASE_SHA
    assert scorecard.data_origin == "synthetic"
    assert scorecard.runtime_descriptor["kind"] == "local-process"


def test_a_cpu_fixture_run_never_qualifies_and_says_why(world):
    scorecard = ModelScorecard.from_dict(world["scorecard"])
    blockers = policy_qualification_blockers(scorecard, fixture_thresholds())
    assert "runtime-not-container-image:local-process" in blockers
    assert "log-data-origin-not-real:synthetic" in blockers
    assert "category-failed:reward_objective" in blockers
    # A foreign threshold table cannot pretend to be the bound suite.
    assert "suite-digest-mismatch" in policy_qualification_blockers(scorecard, PolicyThresholds())
    other = ModelScorecard.from_dict({**world["scorecard"], "modelId": "aivo-kt"})
    assert "model-id-not-aivo-policy:aivo-kt" in policy_qualification_blockers(
        other, fixture_thresholds()
    )


def test_an_approved_reward_config_passes_the_objective_category_but_nothing_else_changes(
    world, tmp_path
):
    log, result = train_fixture(tmp_path, world["fx"], reward_config=approved_reward_config())
    evaluation, scorecard_doc = evaluate_fixture(
        log, result, tmp_path / "eval", reward_config=approved_reward_config()
    )
    by_category = {r.category: r for r in category_results(evaluation, fixture_thresholds())}
    assert by_category["reward_objective"].status == "passed"
    blockers = policy_qualification_blockers(
        ModelScorecard.from_dict(scorecard_doc), fixture_thresholds()
    )
    assert "category-failed:reward_objective" not in blockers
    assert "log-data-origin-not-real:synthetic" in blockers
    assert "runtime-not-container-image:local-process" in blockers
