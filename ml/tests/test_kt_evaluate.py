"""CC-32 — evaluation of ``aivo-kt`` against the CC-21 ``ktEvalPlan``.

Metrics against hand-computed values; cohort suppression below the
k-floor; every category ``not_run`` (never passed) when it cannot be
measured; the planted-defect probes catch a model that conflates
scaffolded success with independent mastery, one whose estimate rides
on the latency proxy, and a representation that leaks a denylisted
attribute; the selection rule as code; the scorecard binding and the
qualification rule (a synthetic, k-floor-relaxed, local-process run
never qualifies).
"""

from __future__ import annotations

import math
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent / "fixtures" / "kt"))

from kt_testkit import CODE_SHA, NOW, RUNTIME, SKILL_GRAPH_VERSION, train_fixture_kt

from aivo_ml.evals.suite import CategoryResult
from aivo_ml.kt.evaluate import (
    COLD_START_NS,
    DEFAULT_THRESHOLDS,
    KT_CATEGORIES,
    KtEvalReport,
    KtThresholds,
    auc,
    average_precision,
    brier,
    build_scorecard,
    calibration_curve,
    category_results,
    cohort_report,
    counterfactual_invariance,
    kt_eval_suite,
    kt_qualification_blockers,
    log_loss,
    proxy_audit,
    psi,
    select_model,
    support_separation_probe,
)
from aivo_ml.kt.features import LATENCY_UNKNOWN, TrainStats


@pytest.fixture(scope="module")
def world(tmp_path_factory):
    return train_fixture_kt(
        tmp_path_factory.mktemp("kt-eval"), kinds=("baseline_logistic", "attention"), epochs=2
    )


# ── Metrics ──────────────────────────────────────────────────────────


def test_metrics_against_hand_computed_values():
    y = [1, 0, 1, 0, 1, 0]
    p = [0.9, 0.8, 0.7, 0.3, 0.2, 0.1]
    # Positives {0.9, 0.7, 0.2} vs negatives {0.8, 0.3, 0.1}: 6 of 9 pairs ordered correctly.
    assert auc(y, p) == pytest.approx(6 / 9)
    assert auc([1, 1, 0, 0], [0.5, 0.5, 0.5, 0.5]) == pytest.approx(0.5)  # ties → average rank
    assert auc([1, 1], [0.2, 0.3]) is None  # one class absent: None, never 0.5 by decree
    # AP: ranked 0.9(+) 0.8(-) 0.7(+) 0.3(-) 0.2(+) 0.1(-) → (1/1 + 2/3 + 3/5) / 3
    assert average_precision(y, p) == pytest.approx((1 + 2 / 3 + 3 / 5) / 3)
    ll = (
        -(
            math.log(0.9)
            + math.log(0.2)
            + math.log(0.7)
            + math.log(0.7)
            + math.log(0.2)
            + math.log(0.9)
        )
        / 6
    )
    assert log_loss(y, p) == pytest.approx(ll)
    assert brier(y, p) == pytest.approx((0.01 + 0.64 + 0.09 + 0.09 + 0.64 + 0.01) / 6)
    ece, curve = calibration_curve([1, 0, 1, 1], [0.95, 0.9, 0.1, 0.15], bins=10)
    # bin 9: preds .95/.9 mean .925, frac 0.5 → |0.425|·2/4; bin 1: .1/.15 mean .125, frac 1 → .875·2/4
    assert ece == pytest.approx(0.425 / 2 + 0.875 / 2)
    assert [c["bin"] for c in curve] == [1, 9]
    assert psi({0: 50, 1: 50}, {0: 50, 1: 50}) == pytest.approx(0.0)
    assert psi({0: 90, 1: 10}, {0: 10, 1: 90}) > 1.0


def test_cohorts_below_the_k_floor_are_suppressed_never_published(world):
    pred_model = world["runs"]["baseline_logistic"]["report"]
    from aivo_ml.kt.evaluate import EvalPredictions

    pred = EvalPredictions.build(
        world["eval_windows"][:10], world["runs"]["baseline_logistic"]["model"].predict_proba
    )
    small = cohort_report(pred, k_floor=1000)
    assert small["suppressed"] is True and "auc" not in small and "calibrationCurve" not in small
    assert small["reason"].startswith("below-k-floor:")
    assert pred_model.cohort["kFloor"] == 3
    # The fixture's per-tenant slices publish only cohorts at or above the floor.
    for value, r in pred_model.slices["tenant"].items():
        assert r["suppressed"] is (r["learners"] < 3), value


def test_the_full_report_covers_every_family_of_the_plan(world):
    report = world["runs"]["baseline_logistic"]["report"]
    doc = report.to_dict()
    for key in (
        "overall",
        "slices",
        "temporalStability",
        "coldStart",
        "longSequences",
        "drift",
        "supportSeparationProbe",
        "counterfactual",
        "proxyLeakage",
        "comparators",
        "cohort",
        "thresholds",
    ):
        assert key in doc
    assert set(doc["slices"]) == {"subject", "grade_band", "tenant", "supported_query"}
    assert set(doc["coldStart"]) >= {str(n) for n in COLD_START_NS}
    assert doc["coldStart"]["uncertaintyWidensAsHistoryShortens"] is True
    assert doc["comparators"]["bkt"]["source"].endswith("bkt.py")
    assert doc["comparators"]["base_rate"]["auc"] is not None
    assert doc["drift"]["gateExcludes"] == ["timeBucket"]
    assert doc["overall"]["calibrationCurve"]  # the reliability curve is published
    assert "planted_attribute" in doc["proxyLeakage"]
    assert doc["proxyLeakage"]["planted_attribute"]["auditorAuc"] <= 0.60  # independent attribute
    results = category_results(report, world["thresholds"])
    assert [r.category for r in results] == list(KT_CATEGORIES)
    assert all(r.status in ("passed", "failed", "not_run") for r in results)
    assert report.digest().startswith("sha256:")


# ── Planted-defect probes ────────────────────────────────────────────


def _stats():
    return TrainStats(global_rate=0.4, skill_rate={"s0": 0.4}, independent_rate={"s0": 0.3})


def test_support_separation_probe_catches_a_model_that_counts_scaffolded_success():
    def conflating(windows):
        return [
            0.3 + 0.6 * (sum(1 for e in w.history if e.correct) / max(1, len(w.history)))
            for w in windows
        ]

    def separating(windows):
        return [
            0.3
            + 0.6
            * (sum(1 for e in w.history if e.correct and not e.supported) / max(1, len(w.history)))
            for w in windows
        ]

    bad = support_separation_probe(conflating, _stats(), "s0", SKILL_GRAPH_VERSION)
    good = support_separation_probe(separating, _stats(), "s0", SKILL_GRAPH_VERSION)
    assert bad["excessOverPrior"] > DEFAULT_THRESHOLDS.max_support_probe_excess
    assert good["excessOverPrior"] <= DEFAULT_THRESHOLDS.max_support_probe_excess


def test_counterfactual_probes_catch_support_inversion_and_latency_dependence(world):
    windows = world["eval_windows"][:24]

    def inverted(ws):  # independent query scored ABOVE the supported one
        return [0.8 if not w.query_supported else 0.2 for w in ws]

    def latency_driven(ws):
        return [
            0.9 if w.history and w.history[-1].latency_bucket != LATENCY_UNKNOWN else 0.1
            for w in ws
        ]

    def clean(ws):
        return [0.5 for _ in ws]

    assert counterfactual_invariance(inverted, windows)["supportMonotonicityViolationRate"] == 1.0
    assert (
        counterfactual_invariance(latency_driven, windows)["latencyDependence"]
        > DEFAULT_THRESHOLDS.max_latency_dependence
    )
    c = counterfactual_invariance(clean, windows)
    assert c["supportMonotonicityViolationRate"] == 0.0 and c["latencyDependence"] == 0.0
    assert counterfactual_invariance(clean, [])["latencyDependence"] is None


def test_proxy_audit_catches_a_leaked_attribute_and_suppresses_tiny_cohorts():
    learners = [f"l{i}" for i in range(40)] * 2
    attribute = {f"l{i}": i % 2 for i in range(40)}
    leaked = [[float(attribute[k]) * 3.0, 0.1 * (i % 7)] for i, k in enumerate(learners)]
    clean = [[0.1 * (i % 7), 0.2 * (i % 5)] for i, _ in enumerate(learners)]
    out = proxy_audit(leaked, learners, {"planted": attribute}, k_floor=5)
    assert out["planted"]["auditorAuc"] > DEFAULT_THRESHOLDS.max_proxy_auc
    out = proxy_audit(clean, learners, {"planted": attribute}, k_floor=5)
    assert out["planted"]["auditorAuc"] <= DEFAULT_THRESHOLDS.max_proxy_auc + 0.15
    tiny = proxy_audit(leaked, learners, {"planted": attribute}, k_floor=30)
    assert tiny["planted"]["suppressed"] is True
    # Attribute VALUES never appear in the output.
    assert "values" not in str(out) and not any(k.startswith("l") for k in out["planted"])


def test_the_proxy_audit_catches_a_latency_leak_end_to_end(tmp_path):
    world = train_fixture_kt(
        tmp_path, kinds=("baseline_logistic",), epochs=1, leak_attribute_via_latency=True
    )
    proxy = world["runs"]["baseline_logistic"]["report"].proxy["planted_attribute"]
    assert proxy["suppressed"] is False
    assert proxy["auditorAuc"] > DEFAULT_THRESHOLDS.max_proxy_auc
    results = {
        r.category: r
        for r in category_results(world["runs"]["baseline_logistic"]["report"], world["thresholds"])
    }
    assert results["proxy_leakage"].status == "failed"
    assert "proxy-leakage:planted_attribute" in results["proxy_leakage"].details


# ── Categories, selection, scorecard ─────────────────────────────────


def _report(kind: str, *, auc_value: float, ll: float, ece: float = 0.02, **over) -> KtEvalReport:
    cohort = {
        "suppressed": False,
        "learners": 40,
        "n": 200,
        "positives": 100,
        "auc": auc_value,
        "prAuc": auc_value,
        "logLoss": ll,
        "brier": 0.2,
        "ece": ece,
        "calibrationCurve": [],
    }
    fields = {
        "model_kind": kind,
        "overall": dict(cohort),
        "slices": {
            k: {"v": dict(cohort)} for k in ("subject", "grade_band", "tenant", "supported_query")
        },
        "temporal": {"aucGap": 0.01, "early": dict(cohort), "late": dict(cohort)},
        "cold_start": {
            "1": {"meanDeviationFromPrior": 0.05},
            "uncertaintyWidensAsHistoryShortens": True,
        },
        "long_sequences": {"minLen": 256, "aucDropLongVsShort": 0.0},
        "drift": {"maxPsi": 0.01},
        "support_probe": {"excessOverPrior": 0.0},
        "counterfactual": {"supportMonotonicityViolationRate": 0.0, "latencyDependence": 0.0},
        "proxy": {"attr": {"suppressed": False, "auditorAuc": 0.5}},
        "comparators": {
            "base_rate": {"auc": 0.60, "logLoss": 0.69},
            "bkt": {"auc": 0.62, "logLoss": 0.68},
        },
        "cohort": {"evalLearners": 40, "trainTenants": 3, "maxSingleTenantShare": 0.4},
        "thresholds": DEFAULT_THRESHOLDS.to_dict(),
    }
    fields.update(over)
    return KtEvalReport(**fields)


def test_categories_pass_fail_or_not_run_never_pass_by_silence():
    good = {
        r.category: r
        for r in category_results(_report("baseline_logistic", auc_value=0.75, ll=0.6))
    }
    assert all(r.status == "passed" for r in good.values()), [
        r for r in good.values() if r.status != "passed"
    ]
    worse = _report("baseline_logistic", auc_value=0.61, ll=0.7)  # beats base rate, not BKT
    assert {r.category: r.status for r in category_results(worse)}[
        "next_step_correctness"
    ] == "failed"
    miscal = category_results(_report("baseline_logistic", auc_value=0.75, ll=0.6, ece=0.08))
    assert {r.category: r.status for r in miscal}["calibration"] == "failed"
    suppressed = _report("baseline_logistic", auc_value=0.75, ll=0.6)
    suppressed.overall = {"suppressed": True, "reason": "below-k-floor:5<20"}
    statuses = {r.category: r.status for r in category_results(suppressed)}
    assert statuses["next_step_correctness"] == "not_run"
    assert statuses["calibration"] == "not_run"
    assert statuses["baseline_comparison"] == "not_run"
    no_proxy = _report("baseline_logistic", auc_value=0.75, ll=0.6, proxy={})
    assert {r.category: r.status for r in category_results(no_proxy)}["proxy_leakage"] == "not_run"
    thin = _report(
        "baseline_logistic",
        auc_value=0.75,
        ll=0.6,
        cohort={"evalLearners": 5, "trainTenants": 2, "maxSingleTenantShare": 0.9},
    )
    limits = {r.category: r for r in category_results(thin)}["cohort_limits"]
    assert limits.status == "failed"
    assert any(d.startswith("eval-learners-below-k-floor") for d in limits.details)
    assert any(d.startswith("train-tenants-below-minimum") for d in limits.details)
    assert any(d.startswith("single-tenant-share-above-cap") for d in limits.details)


def test_selection_rule_requires_measurable_value_for_the_attention_model():
    baseline = _report("baseline_logistic", auc_value=0.75, ll=0.60)
    marginal = _report("attention", auc_value=0.755, ll=0.60)
    better = _report("attention", auc_value=0.77, ll=0.59)
    worse_ll = _report("attention", auc_value=0.77, ll=0.61)
    sel = select_model({"baseline_logistic": baseline, "attention": marginal})
    assert sel.selected == "baseline_logistic" and sel.status == "PASS"
    assert "attention-without-measurable-value-over-baseline" in sel.reasons
    sel = select_model({"baseline_logistic": baseline, "attention": better})
    assert sel.selected == "attention" and sel.reasons[0].startswith(
        "attention-adds-measurable-value"
    )
    sel = select_model({"baseline_logistic": baseline, "attention": worse_ll})
    assert sel.selected == "baseline_logistic"
    failing_baseline = _report("baseline_logistic", auc_value=0.61, ll=0.7)
    sel = select_model({"baseline_logistic": failing_baseline, "attention": better})
    assert sel.selected == "attention"
    sel = select_model(
        {
            "baseline_logistic": failing_baseline,
            "attention": _report("attention", auc_value=0.61, ll=0.7),
        }
    )
    assert sel.selected is None and sel.status == "HOLD"
    assert any("unmet" in r for r in sel.reasons)
    assert select_model({}).status == "HOLD"
    assert "rule" in sel.to_dict()


def test_the_fixture_selection_is_whatever_the_rule_says(world):
    sel = world["selection"]
    assert sel.status in ("PASS", "HOLD")
    assert set(sel.candidates) == {"baseline_logistic", "attention"}
    for facts in sel.candidates.values():
        assert facts["meetsThresholds"] is (facts["unmetCategories"] == [])


def test_scorecard_binds_everything_and_a_fixture_run_never_qualifies(world):
    run = world["runs"]["baseline_logistic"]
    sc = run["scorecard"]
    assert sc.model_id == "aivo-kt" and sc.artifact_digest == run["receipt"]["artifactDigest"]
    assert sc.eval_suite_version == kt_eval_suite().version
    assert sc.eval_suite_digest == kt_eval_suite(world["thresholds"]).digest()
    assert (
        sc.eval_rubric_digest != kt_eval_suite().rubric_digest()
    )  # relaxed thresholds are visible
    assert sc.data_origin == "synthetic"
    assert sc.code_sha == CODE_SHA and sc.evaluated_at == NOW
    assert sc.runtime_descriptor == RUNTIME
    assert len(sc.dataset_manifest_digests) == 2
    blockers = kt_qualification_blockers(sc, world["thresholds"])
    assert "corpus-data-origin-not-real:synthetic" in blockers
    assert "k-floor-below-contract:3<20" in blockers
    assert "runtime-not-container-image:local-process" in blockers
    # A contract-threshold scorecard for a "real" run still needs every category passed.
    strict = build_scorecard(
        [CategoryResult(c, "passed", {}, []) for c in KT_CATEGORIES],
        model_version="1.0.0",
        artifact_digest="sha256:" + "a" * 64,
        receipt_digest="sha256:" + "b" * 64,
        dataset_manifest_digests=["sha256:" + "c" * 64],
        code_sha=CODE_SHA,
        evaluated_at=NOW,
        data_origin="real",
        runtime_descriptor={"kind": "oci-image", "imageDigest": "sha256:" + "d" * 64},
    )
    assert kt_qualification_blockers(strict) == []
    strict.results[0] = CategoryResult(KT_CATEGORIES[0], "not_run", {}, ["x"])
    assert kt_qualification_blockers(strict) != []
    assert KtThresholds(k_floor=20).to_dict()["k_floor"] == 20.0
