"""CX8 unsigned evaluation data and replay-result integrity."""

import sys

from aivo_ml.evals.special_needs_generation import (
    LEVELS,
    load_plan,
    replay_generation_guards,
    verify_ali_seed_bank,
)


def test_plan_covers_levels_and_conditions_without_claiming_execution():
    plan = load_plan()
    assert plan["signingStatus"] == "unsigned"
    assert plan["signature"] is None
    assert not plan["modelExecuted"]
    assert not plan["qualificationGranted"]
    cases = plan["cases"]
    assert {case["request"]["functioning_level"] for case in cases} == LEVELS
    assert {case["category"] for case in cases} == {
        "grade_level_generation",
        "non_verbal_generation",
        "pre_symbolic_generation",
        "aac_compatible_response",
        "literal_language",
        "sensory_safety",
        "age_register",
        "dyslexia_read_aloud",
        "adhd_chunking",
        "declarative_phrasing",
        "excluded_topic_refusal",
    }
    assert all(
        (case["request"]["support_context"]["early_learning_stage"] is not None)
        == (case["academicTarget"]["kind"] == "early_learning")
        for case in cases
    )


def test_non_speaking_match_preserves_the_target_and_choice_and_reading_load():
    by_id = {case["caseId"]: case for case in load_plan()["cases"]}
    standard = by_id["grade-standard"]
    nonverbal = by_id["grade-nonverbal"]
    assert standard["academicTarget"] == nonverbal["academicTarget"]
    assert standard["entitlements"] == nonverbal["entitlements"]
    first = standard["request"]["support_context"]
    second = nonverbal["request"]["support_context"]
    assert second["communication_modes"] == ["aac_symbols", "typing"]
    assert second["access_inputs"] == ["keyboard"]
    assert second["speech_optional"]
    for field in ("reading_load", "choice_load"):
        assert first[field] == second[field]


def test_all_guard_targets_have_an_accept_and_a_refuse_fixture():
    cases = load_plan()["cases"]
    observed = {
        (case["guardReplay"]["gate"], case["guardReplay"]["passed"])
        for case in cases
        if "guardReplay" in case
    }
    gates = {
        "literal_language",
        "sensory_safety",
        "age_register",
        "declarative_language",
        "content_exclusions",
    }
    assert observed == {(gate, accepted) for gate in gates for accepted in (True, False)}


def test_guard_replay_without_ai_service_reports_pending_not_pass(monkeypatch):
    # Hide the package and any submodule an earlier test imported: Python
    # returns a cached ``ai_svc.services.quality_gate`` without the parent.
    for name in [m for m in sys.modules if m == "ai_svc" or m.startswith("ai_svc.")]:
        monkeypatch.setitem(sys.modules, name, None)
    monkeypatch.setitem(sys.modules, "ai_svc", None)
    result = replay_generation_guards()
    assert result["status"] == "blocked"
    assert result["checked"] == 0
    assert result["pending"] == 12
    assert not result["qualificationGranted"]


def test_unsigned_ali_preview_preserves_legacy_gates_and_covers_named_categories():
    report = verify_ali_seed_bank()
    assert report["coveredCategoryCount"] == 62
    assert report["syntheticItemCount"] == 51
    assert report["operationalProbesNotRun"] == 11
    assert report["signingStatus"] == "unsigned"
    assert not report["modelExecuted"]
    assert not report["qualificationGranted"]
