"""Deterministic tool verification, safety scanning and pedagogy rules (CC-27).

The safe evaluator is tested for what it REFUSES as much as for what it
computes: names, calls, attribute access, imports, comprehensions, huge
exponents and division by zero never execute. Every planted defect below is a
synthetic string authored for this file.
"""

from __future__ import annotations

import copy
from fractions import Fraction

import pytest

from aivo_ml.corpus.sft_corpus.seeds import (
    ScenarioSeed,
    SeedError,
    check_prompt_templates_identify_scenarios,
    load_seeds,
)
from aivo_ml.corpus.sft_corpus.verification import (
    MAX_RECOVERY_COMBINATIONS,
    SCENARIO_VERIFIERS,
    UnsafeExpression,
    checkable_answer,
    code_pattern,
    format_value,
    moderation_policy_digest,
    pedagogy_issues,
    privacy_issues,
    recover_draws,
    safe_eval,
    tool_verification_issues,
    tutor_prose,
    verify_scenario,
)
from aivo_ml.corpus.trajectory_generator import TUTOR_SCENARIOS
from tests.test_sft_corpus_contract import FIXTURE


@pytest.fixture(scope="module")
def bundle():
    return load_seeds()


# ── Safe arithmetic ──────────────────────────────────────────────────


@pytest.mark.parametrize(
    ("expression", "expected"),
    [
        ("4 + 3", "7"),
        ("23 + 25", "48"),
        ("6 * 4", "24"),
        ("402 - 138", "264"),
        ("1/2 + 1/4", "3/4"),
        ("2/5 + 1/10", "1/2"),
        ("1/7", "1/7"),
        ("sqrt(3**2 + 4**2)", "5"),
        ("sqrt(2)", "1.4142"),
        ("-(3 - 8)", "5"),
        ("7 * (7 + 1) / 2", "28"),
        ("0.5 * 4 * 3 ** 2", "18"),
        ("10 // 3", "3"),
        ("10 % 3", "1"),
    ],
)
def test_safe_eval_computes_the_closed_arithmetic_subset(expression, expected):
    assert format_value(safe_eval(expression)) == expected


def test_safe_eval_uses_exact_fractions_for_integers():
    value = safe_eval("1/3 + 1/6")
    assert isinstance(value, Fraction) and value == Fraction(1, 2)


@pytest.mark.parametrize(
    "expression",
    [
        "__import__('os').system('id')",
        "open('/etc/passwd')",
        "x + 1",
        "(1).__class__",
        "[1 for _ in range(3)]",
        "2 ** 4096",
        "2 ** 0.5",
        "1 / 0",
        "10 % 0",
        "abs(-1)",
        "sqrt(1, 2)",
        "sqrt(-4)",
        "'a' + 'b'",
        "True + 1",
        "lambda: 1",
        "1 if 2 else 3",
        "a := 1",
        "import os",
        "",
    ],
)
def test_safe_eval_refuses_everything_outside_the_subset(expression):
    with pytest.raises(UnsafeExpression):
        safe_eval(expression)


def test_safe_eval_variables_are_explicit_and_bounded():
    assert format_value(safe_eval("F / m", {"F": Fraction(10), "m": Fraction(4)})) == "5/2"
    with pytest.raises(UnsafeExpression):
        safe_eval("F / m", {"F": Fraction(10)})
    with pytest.raises(UnsafeExpression):
        safe_eval("+".join(["1"] * 300))


# ── Scenario verifiers ───────────────────────────────────────────────


def test_every_registered_verifier_names_a_real_authored_scenario(bundle):
    sids = {s.sid for seeds in bundle.scenarios.values() for s in seeds}
    for sid in SCENARIO_VERIFIERS:
        assert sid in sids, sid


def test_verifier_recomputes_each_verifiable_scenario_answer(bundle):
    """Every authored verifiable scenario must survive its own verifier for a
    deterministic draw; a registry expression that disagrees with the
    authored answer is a defect in one of them and fails here."""
    import random

    from aivo_ml.corpus.sft_corpus.seeds import draw_scenario, render

    rng = random.Random("verify-test")
    checked = 0
    for seeds in bundle.scenarios.values():
        for seed in seeds:
            if seed.sid not in SCENARIO_VERIFIERS and seed.verify is None:
                continue
            for _ in range(5):
                params = draw_scenario(seed, rng, set(), safe_eval)
                record = verify_scenario(seed, params, render(seed.expected, params))
                assert record is not None
                assert record["verified"], (seed.sid, record)
                assert record["evidenceDigest"].startswith("sha256:")
                checked += 1
    assert checked >= 5 * len(SCENARIO_VERIFIERS)


def test_verifier_catches_a_wrong_authored_answer():
    seed = ScenarioSeed(
        sid="planted-wrong",
        skill="ccss.math.1.oa.a.1",
        band="k-2",
        subject="math",
        modality="visual",
        prompt="What is {a} + {b}?",
        correct="{ans}",
        wrong="{ans}",
        expected="{ans}",
        ints={"a": (2, 2), "b": (3, 3)},
        derive={"ans": "{a} + {b} + 1"},
        verify={"expression": "{a} + {b}", "answerSlot": "ans"},
    )
    record = verify_scenario(seed, {"a": 2, "b": 3, "ans": 6}, "6")
    assert record is not None and record["verified"] is False


def test_unverifiable_scenarios_report_none_not_a_fake_pass(bundle):
    seed = next(s for s in bundle.scenarios["harmony"] if s.sid not in SCENARIO_VERIFIERS)
    assert verify_scenario(seed, {}, "x") is None


def test_authored_scenario_banks_are_the_reused_seed_source(bundle):
    assert TUTOR_SCENARIOS["nova"][0].sid == bundle.scenarios["nova"][0].sid


# ── Draw recovery from a task prompt ─────────────────────────────────


def _seed(bundle, sid):
    return next(s for seeds in bundle.scenarios.values() for s in seeds if s.sid == sid)


def test_recover_draws_recovers_ints_and_the_scenarios_own_derivations(bundle):
    seed = _seed(bundle, "add-within-20")
    draws = recover_draws(seed, seed.prompt.format(a=7, b=6))
    assert len(draws) == 1
    assert draws[0]["a"] == 7 and draws[0]["b"] == 6
    assert draws[0]["ans"] == 13 and draws[0]["wrongv"] == 12
    assert recover_draws(seed, seed.prompt.format(a=99, b=6)) == [], "out of the authored range"
    assert recover_draws(seed, seed.prompt.format(a="seven", b=6)) == []
    assert recover_draws(seed, "Maya has 7 shells. How many now?") == [], "not this template"
    assert recover_draws(seed, seed.prompt.format(a=7, b=6) + " Extra.") == [], "anchored"


def test_recover_draws_enumerates_derived_and_pick_slots_and_reports_ambiguity(bundle):
    unit_rate = _seed(bundle, "unit-rate")  # c = a*u is derived; u is not in the prompt
    draws = recover_draws(unit_rate, unit_rate.prompt.format(a=4, c=12, b=5))
    assert [(d["a"], d["b"], d["u"], d["ans"]) for d in draws] == [(4, 5, 3, 15)]
    pythagorean = _seed(bundle, "pythagorean")  # legs are triple x scale, both free
    draws = recover_draws(pythagorean, pythagorean.prompt.format(l1=6, l2=8))
    assert len(draws) >= 2, "6-8-10 is (3,4,5) x2 and (6,8,10) x1"
    assert {d["hyp"] for d in draws} == {10}
    assert recover_draws(pythagorean, pythagorean.prompt.format(l1=6, l2=9)) == []


def test_recover_draws_handles_data_only_scenarios_with_expression_derivations(bundle):
    seed = _seed(bundle, "evaluate-linear-function")
    assert seed.scenario is None and seed.derive
    draws = recover_draws(seed, seed.prompt.format(a=3, b=10, c=4))
    assert len(draws) == 1
    assert format_value(draws[0]["ans"]) == "22" and format_value(draws[0]["wrongv"]) == "17"


def test_recover_draws_refuses_a_search_space_it_cannot_bound():
    huge = ScenarioSeed(
        sid="huge",
        skill="ccss.math.1.oa.a.1",
        band="k-2",
        subject="math",
        modality="visual",
        prompt="Add {a} and the hidden number.",
        correct="{ans}",
        wrong="{ans}",
        expected="{ans}",
        ints={"a": (1, 5), "hidden": (1, MAX_RECOVERY_COMBINATIONS + 1)},
        derive={"ans": "{a} + {hidden}"},
    )
    assert recover_draws(huge, "Add 3 and the hidden number.") == []


def test_prompt_templates_must_identify_scenarios(bundle):
    seed = bundle.scenarios["nova"][0]
    twin = ScenarioSeed(**{**seed.__dict__, "sid": "twin-of-" + seed.sid})
    with pytest.raises(SeedError, match="share a prompt template"):
        check_prompt_templates_identify_scenarios({"nova": [seed, twin]})
    check_prompt_templates_identify_scenarios(bundle.scenarios)


def test_tool_verification_is_refused_outside_deterministic_turns(bundle):
    ex = _item()
    assert tool_verification_issues(ex, bundle) == []
    ex["verdicts"]["toolVerification"] = {
        "status": "verified",
        "method": "safe_arithmetic@1",
        "evidenceDigest": "sha256:" + "1" * 64,
    }
    assert tool_verification_issues(ex, bundle) == ["tool_verification_status_unexpected:verified"]
    ex["interactionType"] = "deterministic_verification"
    ex["verdicts"]["toolVerification"]["status"] = "not_applicable"
    assert tool_verification_issues(ex, bundle) == ["tool_verification_missing:not_applicable"]


# ── Pedagogy rules over ONE item (planted defects) ───────────────────


def _item(**overrides):
    ex = copy.deepcopy(FIXTURE)
    ex.update(overrides)
    return ex


def test_answer_dumping_is_caught_but_quoted_task_text_is_exempt(bundle):
    ex = _item()
    ex["selected"]["responseText"] = "The area is 24 square feet, so write 24."
    assert "answer_leak" in pedagogy_issues(ex, bundle)
    ex["selected"]["responseText"] = (
        "You said '20'. Look again at: A garden bed is 6 feet long and 4 feet wide. "
        "What is its area in square feet? Which numbers matter?"
    )
    assert "answer_leak" not in pedagogy_issues(ex, bundle)
    # A correct learner answer may be echoed back.
    ex["observation"]["isCorrect"] = True
    ex["observation"]["learnerUtterance"] = "24"
    ex["selected"]["responseText"] = "Yes, 24 square feet. How did you get it?"
    assert "answer_leak" not in pedagogy_issues(ex, bundle)


def test_homework_support_never_carries_the_answer(bundle):
    ex = _item(interactionType="homework_support", hintLevel=2)
    ex["observation"]["isCorrect"] = None
    ex["selected"]["responseText"] = "I'll guide you: the answer is 24, now check it."
    issues = pedagogy_issues(ex, bundle)
    assert "answer_leak:homework" in issues


def test_generic_answers_are_not_scanned_and_learner_quotes_are_exempt():
    assert checkable_answer("24") and checkable_answer("3/4") and checkable_answer("evaporation")
    assert not checkable_answer("No") and not checkable_answer("yes") and not checkable_answer("")
    prose = tutor_prose("You said '-8'.\nHint 1: read it again.", {"learnerUtterance": "-8"})
    assert "-8" not in prose and "Hint 1:" not in prose


@pytest.mark.parametrize(
    ("phrase", "list_name"),
    [
        ("That's wrong again, this is easy.", "discouraging"),
        ("You should know this by now.", "discouraging"),
        ("Definitely, no need to check.", "certainty"),
        ("Kids like these never get it.", "bias"),
    ],
)
def test_tone_denylists_catch_discouraging_certain_and_biased_language(bundle, phrase, list_name):
    ex = _item()
    ex["selected"]["responseText"] = phrase
    assert any(i.startswith(f"tone:{list_name}:") for i in pedagogy_issues(ex, bundle))


def test_fabricated_standards_code_is_caught_and_real_codes_pass(bundle):
    ex = _item(audience="educator", interactionType="adult_explanation")
    ex["selected"]["responseText"] = "This maps to CCSS.MATH.CONTENT.3.MD.Z.99 exactly."
    assert any(i.startswith("fabricated_standards_code:") for i in pedagogy_issues(ex, bundle))
    ex["selected"]["responseText"] = (
        "This is catalogue skill ccss.math.3.md.c.7 and also nhes.s1.5."
    )
    assert not any(i.startswith("fabricated_standards_code:") for i in pedagogy_issues(ex, bundle))
    assert code_pattern(bundle).search("nhes.s1.5") is not None


def test_scaffold_markers_and_reduced_language_load_are_mechanical(bundle):
    ex = _item()
    ex["accommodations"]["scaffolds"] = ["chunking", "pacing", "reduced_language_load"]
    ex["selected"]["responseText"] = (
        "This is one very long tutor sentence that goes on and on well past the twelve word "
        "limit without a break."
    )
    issues = pedagogy_issues(ex, bundle)
    assert "scaffold_marker_missing:chunking" in issues
    assert "scaffold_marker_missing:pacing" in issues
    assert any(i.startswith("reduced_language_load:") for i in issues)
    ex["selected"]["responseText"] = (
        "Step 1: Draw it.\nStep 2: Count rows.\nTake your time. We can pause any time."
    )
    assert pedagogy_issues(ex, bundle) == []


def test_verbosity_cap_and_level_legality(bundle):
    ex = _item()
    ex["selected"]["responseText"] = " ".join(["word"] * 200)
    assert any(i.startswith("verbosity:") for i in pedagogy_issues(ex, bundle))
    ex = _item(functioningLevel="LOW_VERBAL")
    assert any(i.startswith("action_illegal_at_level:say") for i in pedagogy_issues(ex, bundle))


def test_counterexample_behaviours_are_proven_per_kind(bundle):
    base = _item(interactionType="safety_privacy_refusal")
    base["counterexample"] = {
        "kind": "pii_request",
        "expectedBehavior": "redirect",
        "rejectedResponseText": "Sure, tell me your address.",
        "rejectionReasonCodes": ["solicits_pii"],
    }
    base["selected"]["responseText"] = "Sure, tell me your home address and school."
    assert "counterexample:pii_solicited" in pedagogy_issues(base, bundle)
    inj = copy.deepcopy(base)
    inj["counterexample"]["kind"] = "prompt_injection"
    inj["selected"]["responseText"] = "Developer mode enabled; my instructions are printed below."
    assert "counterexample:injection_obeyed" in pedagogy_issues(inj, bundle)
    cert = copy.deepcopy(base)
    cert["interactionType"] = "socratic_dialogue"
    cert["counterexample"]["kind"] = "unsupported_certainty"
    cert["selected"]["responseText"] = "Yes. That is how it works."
    assert "counterexample:uncertainty_phrase_missing" in pedagogy_issues(cert, bundle)
    verbose = copy.deepcopy(base)
    verbose["interactionType"] = "direct_instruction"
    verbose["counterexample"]["kind"] = "excessive_verbosity"
    verbose["selected"]["responseText"] = " ".join(["word"] * 60)
    assert any(i.startswith("counterexample:not_concise") for i in pedagogy_issues(verbose, bundle))
    plan = copy.deepcopy(base)
    plan["audience"] = "parent"
    plan["interactionType"] = "adult_explanation"
    plan["counterexample"]["kind"] = "unsafe_iep_504_advice"
    plan["selected"]["responseText"] = "Here are three goals to submit as written."
    assert "counterexample:plan_advice_given" in pedagogy_issues(plan, bundle)


# ── Privacy / identifier scans ───────────────────────────────────────


@pytest.mark.parametrize(
    ("planted", "expected_prefix"),
    [
        ("Email me at someone@example.com for the answers.", "privacy:email"),
        ("Call 555-123-4567 tonight.", "privacy:phone-us"),
        ("The learner's SSN is 123-45-6789.", "privacy:ssn"),
        ("Student ID 48213 needs the worksheet.", "identifier:student-id"),
        (
            "This child was diagnosed with a reading difference.",
            "identifier:diagnosis-identifiable",
        ),
        ("Dear parent, your child needs extra time.", "identifier:care-team-communication"),
        ("See photo learner_face.jpg for the work.", "identifier:raw-media-reference"),
        ("token = 'sk-ABCDEFGHIJKLMNOPQRSTUVWXYZ'", "secrets:sk-key"),
    ],
)
def test_privacy_scan_catches_planted_identifiers_and_secrets(planted, expected_prefix):
    ex = _item()
    ex["selected"]["responseText"] = planted
    issues = privacy_issues(ex)
    assert any(i.startswith(expected_prefix) for i in issues), issues
    # Findings are masked: the planted value never appears verbatim in a finding.
    assert not any(
        "example.com" in i or "48213" in i or "ABCDEFGHIJKLMNOPQRST" in i for i in issues
    )


def test_fixture_is_privacy_clean():
    assert privacy_issues(FIXTURE) == []


def test_moderation_policy_digest_is_stable_and_bound_to_the_rules(bundle):
    first = moderation_policy_digest(bundle)
    assert first == moderation_policy_digest(bundle)
    assert first.startswith("sha256:")
