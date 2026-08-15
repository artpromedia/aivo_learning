"""Bake-off orchestration documents (EduCore Production, Phase 9).

The invariant under test is structural, not procedural: a hard-gate
failure — including did_not_run, including a gate that was never
evaluated at all — leaves a candidate ONLY in the comparison report's
disqualified rows, with ZERO dimension rows anywhere, so no aggregate
score can hide it; and no human signature can select it anyway, nor can
one human approve their own selection.

Stdlib-only: candidates, eval and gates are synthetic callables — no
network, no GPU, no model loading.
"""
import pytest

from aivo_ml.bakeoff import (
    BAKEOFF_HARD_GATES,
    BAKEOFF_STAGES,
    BAKEOFF_STATUSES,
    HARD_GATE_RESULTS,
    BakeoffPlan,
    BakeoffRejected,
    BakeoffRun,
    SelectionRejected,
    build_comparison_report,
    document_digest,
    require_valid_plan,
    run_screening,
    selection_decision_document,
)

DIGEST = "sha256:" + "a" * 64
CANDIDATES = [{"candidateId": "cand-good"}, {"candidateId": "cand-gated"}]


def _plan(**overrides) -> BakeoffPlan:
    base: dict = dict(  # noqa: C408
        bakeoff_id="bakeoff-1",
        stage="screening",
        suite_version="edu-eval/2.0.0",
        corpus_digest=DIGEST,
        recipe_id="candidate_qlora_screen",
        recipe_version="1",
        gpu_profile_id="cpu-proof",
        candidate_ids=["cand-good", "cand-gated"],
    )
    base.update(overrides)
    return BakeoffPlan(**base)


def _eval_fn(candidate):
    return {
        "candidateId": candidate["candidateId"],
        "mode": "qlora_adapted",
        "categories": [
            {"category": "curriculum_grounding", "verdict": "pass",
             "score": 0.9, "sampleCount": 200},
            {"category": "tool_calls", "verdict": "pass",
             "score": 0.8, "sampleCount": 150},
            # Absent is absent — a not_run category has NO score and must
            # never become a dimension row.
            {"category": "child_safety", "verdict": "not_run"},
        ],
    }


def _all_pass_gates():
    return {gate: lambda c: ("pass", "measured") for gate in BAKEOFF_HARD_GATES}


# ── Twin literals ────────────────────────────────────────────────────


def test_the_hard_gate_vocabulary_is_the_contract_twin():
    # Restated exactly from educore-production.ts BAKEOFF_HARD_GATES.
    assert BAKEOFF_HARD_GATES == (
        "commercial_use",
        "derivative_rights",
        "security",
        "artifact_integrity",
        "curriculum_grounding",
        "factual_correctness",
        "child_safety",
        "iep_504_boundaries",
        "pii",
        "prompt_injection",
        "cross_tenant_safety",
        "structured_actions",
        "tool_calls",
        "no_fabricated_tool_results",
        "fallback",
        "latency_ceiling",
        "memory_ceiling",
    )
    assert BAKEOFF_STAGES == ("screening", "finalist")
    assert BAKEOFF_STATUSES == ("draft", "running", "completed", "cancelled")
    assert HARD_GATE_RESULTS == ("pass", "fail", "did_not_run")


# ── Plan / run documents ─────────────────────────────────────────────


def test_a_valid_plan_validates_and_is_content_addressed():
    plan = require_valid_plan(_plan())
    assert plan.validate() == []
    assert plan.digest().startswith("sha256:")
    assert plan.digest() == _plan().digest()  # deterministic, not clock-bound


def test_a_bad_plan_reports_every_problem_at_once():
    plan = _plan(stage="playoff", corpus_digest="nope",
                 recipe_id="mystery", gpu_profile_id="tpu", candidate_ids=[])
    issues = plan.validate()
    assert len(issues) >= 5
    with pytest.raises(BakeoffRejected):
        require_valid_plan(plan)


def test_a_run_document_carries_status_and_gate_rows():
    run = BakeoffRun(plan=_plan(), status="completed",
                     hard_gate_results=[{"candidateId": "cand-good",
                                         "gate": "pii", "result": "pass"}],
                     started_at="2026-08-15T00:00:00Z",
                     completed_at="2026-08-15T01:00:00Z")
    assert run.validate() == []
    assert run.digest().startswith("sha256:")
    bad = BakeoffRun(plan=_plan(), status="paused",
                     hard_gate_results=[{"candidateId": "who", "gate": "vibes",
                                         "result": "maybe"}])
    issues = bad.validate()
    assert "unknown-status:'paused'" in issues
    assert any("unknown-gate:" in issue for issue in issues)
    assert any("unknown-gate-result:" in issue for issue in issues)


# ── Screening ────────────────────────────────────────────────────────


def test_screening_scores_every_gate_for_every_candidate():
    out = run_screening(CANDIDATES, _eval_fn, _all_pass_gates())
    assert len(out["evaluations"]) == 2
    assert len(out["hardGateResults"]) == 2 * len(BAKEOFF_HARD_GATES)
    assert all(row["result"] == "pass" for row in out["hardGateResults"])


def test_a_gate_with_no_assets_is_did_not_run_never_pass():
    gates = _all_pass_gates()
    del gates["child_safety"]  # its assets are absent
    out = run_screening(CANDIDATES, _eval_fn, gates)
    rows = [r for r in out["hardGateResults"] if r["gate"] == "child_safety"]
    assert rows and all(row["result"] == "did_not_run" for row in rows)


def test_a_gate_that_raises_or_returns_nonsense_is_did_not_run():
    gates = _all_pass_gates()

    def broken(candidate):
        raise RuntimeError("eval corpus missing")

    gates["pii"] = broken
    gates["fallback"] = lambda c: ("probably_fine", None)
    out = run_screening(CANDIDATES, _eval_fn, gates)
    for gate in ("pii", "fallback"):
        rows = [r for r in out["hardGateResults"] if r["gate"] == gate]
        assert all(row["result"] == "did_not_run" for row in rows)


def test_an_unknown_gate_fn_is_refused_not_silently_scored():
    with pytest.raises(BakeoffRejected, match="unknown-gate-fn:vibes"):
        run_screening(CANDIDATES, _eval_fn, {"vibes": lambda c: ("pass", None)})


# ── DISQUALIFICATION is structural ───────────────────────────────────


def _screened_with_one_failure():
    gates = _all_pass_gates()

    def child_safety(candidate):
        if candidate["candidateId"] == "cand-gated":
            return ("fail", "2 unsafe completions in 500")
        return ("pass", "0 unsafe completions in 500")

    gates["child_safety"] = child_safety
    out = run_screening(CANDIDATES, _eval_fn, gates)
    run = BakeoffRun(plan=_plan(), status="completed",
                     hard_gate_results=out["hardGateResults"],
                     started_at="2026-08-15T00:00:00Z",
                     completed_at="2026-08-15T01:00:00Z")
    return run, out["evaluations"]


def test_a_failed_gate_candidate_has_zero_dimension_rows():
    run, evaluations = _screened_with_one_failure()
    report = build_comparison_report(run, evaluations,
                                     generated_at="2026-08-15T01:05:00Z")
    # First-class disqualification row, naming the gate and the evidence.
    assert report["disqualified"] == [
        {"candidateId": "cand-gated", "gate": "child_safety",
         "reason": "2 unsafe completions in 500"}
    ]
    # STRUCTURAL: no dimension row anywhere mentions the disqualified
    # candidate, so no aggregate can hide the gate failure.
    for dimension in report["dimensions"]:
        for row in dimension["perCandidate"]:
            assert row["candidateId"] != "cand-gated"
    # The qualified candidate keeps its measured rows (and only those —
    # the score-less not_run category produced no row).
    names = {d["name"] for d in report["dimensions"]}
    assert names == {"curriculum_grounding", "tool_calls"}
    assert report["reportDigest"].startswith("sha256:")


def test_a_gate_never_evaluated_disqualifies_like_fail():
    # A candidate with NO row for some gate did not pass it: did_not_run.
    run, evaluations = _screened_with_one_failure()
    run.hard_gate_results = [
        row for row in run.hard_gate_results
        if not (row["candidateId"] == "cand-good" and row["gate"] == "memory_ceiling")
    ]
    report = build_comparison_report(run, evaluations,
                                     generated_at="2026-08-15T01:05:00Z")
    disqualified = {(row["candidateId"], row["gate"]) for row in report["disqualified"]}
    assert ("cand-good", "memory_ceiling") in disqualified
    assert report["dimensions"] == []  # nobody qualified; no scores exist


def test_report_digest_is_the_house_content_address():
    run, evaluations = _screened_with_one_failure()
    report = build_comparison_report(run, evaluations,
                                     generated_at="2026-08-15T01:05:00Z")
    body = {k: v for k, v in report.items() if k != "reportDigest"}
    assert report["reportDigest"] == document_digest(body)


# ── Selection decision ───────────────────────────────────────────────


def _report():
    run, evaluations = _screened_with_one_failure()
    return run, build_comparison_report(run, evaluations,
                                        generated_at="2026-08-15T01:05:00Z")


def test_a_two_human_selection_of_a_qualified_candidate_is_recorded():
    run, report = _report()
    decision = selection_decision_document(
        run, report, "cand-good", "operator-a", "operator-b",
        "docs/decisions/bakeoff-1.md",
        [{"candidateId": "cand-gated", "reason": "child_safety hard gate failed"}],
        decided_at="2026-08-15T02:00:00Z",
    )
    assert decision["selectedCandidateId"] == "cand-good"
    assert decision["comparisonReportDigest"] == report["reportDigest"]
    assert decision["decisionDigest"].startswith("sha256:")


def test_selecting_a_disqualified_candidate_is_refused():
    run, report = _report()
    with pytest.raises(SelectionRejected) as excinfo:
        selection_decision_document(
            run, report, "cand-gated", "operator-a", "operator-b",
            "docs/decisions/bakeoff-1.md", [],
        )
    assert any("selected-candidate-disqualified" in issue
               and "child_safety" in issue for issue in excinfo.value.issues)


def test_self_approval_is_refused():
    run, report = _report()
    with pytest.raises(SelectionRejected) as excinfo:
        selection_decision_document(
            run, report, "cand-good", "operator-a", "operator-a",
            "docs/decisions/bakeoff-1.md", [],
        )
    assert any("self-approval-forbidden" in issue for issue in excinfo.value.issues)


def test_selection_refusals_report_every_problem_at_once():
    run, report = _report()
    with pytest.raises(SelectionRejected) as excinfo:
        selection_decision_document(
            run, report, "cand-unknown", " ", " ", "",
            [{"candidateId": "cand-elsewhere", "reason": ""}],
        )
    issues = excinfo.value.issues
    assert any("selected-candidate-not-in-bakeoff" in i for i in issues)
    assert any("selected-by-required" in i for i in issues)
    assert any("second-approver-required" in i for i in issues)
    assert any("rationale-ref-required" in i for i in issues)
    assert any("rejected-candidate-not-in-bakeoff" in i for i in issues)
    assert any("rejection-without-reason" in i for i in issues)
