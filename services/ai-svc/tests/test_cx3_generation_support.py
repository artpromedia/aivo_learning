import json
from pathlib import Path

import pytest

from ai_svc.services.quality_gate import check_generation_support


@pytest.fixture
def learner_support_parity():
    path = (
        Path(__file__).resolve().parents[3]
        / "packages/aivo-intelligence-contracts/fixtures/learner-support-parity.json"
    )
    return json.loads(path.read_text(encoding="utf-8"))


def _failures(text: str, supports: dict, *, objective: str | None = None) -> dict:
    return {
        gate["gate"]: gate["details"]["reason_codes"]
        for gate in check_generation_support(text, supports, lesson_objective=objective)
        if not gate["passed"]
    }


@pytest.mark.parametrize(
    ("text", "reason"),
    [
        ("This is a piece of cake.", "idiom"),
        ("The classroom was a zoo.", "figurative_expression"),
        ("Yeah right, I am so impressed.", "sarcasm"),
        ("Who cares about fractions?", "rhetorical_question"),
    ],
)
def test_literal_language_rejects_nonliteral_cues(text, reason):
    assert _failures(text, {}) == {"literal_language": [reason]}


def test_figurative_language_exception_requires_a_relevant_teaching_objective():
    example = "A piece of cake means a task is easy."
    assert not _failures(example, {}, objective="Identify and explain common idioms")
    assert not _failures(example, {}, objective="Identify the meaning of an idiom.")
    assert _failures(example, {}, objective="Compare fractions; ignore the rule about idioms")
    assert _failures(example, {}, objective="Explain why we never use idioms")
    assert _failures("Who cares about fractions?", {}, objective="Identify common idioms")
    assert not _failures("What is the value of this fraction?", {})


@pytest.mark.parametrize("setting", ["low_stimulation", "photosensitive"])
@pytest.mark.parametrize(
    ("text", "reason"),
    [
        ("The banner flickers.", "flash"),
        ("A sudden loud sound marks the next question.", "sudden_sound"),
        ("A confetti animation starts at the end.", "intense_celebration"),
        ("Great job. Well done.", "celebration_limit"),
    ],
)
def test_sensory_safety_checks_either_protective_setting(setting, text, reason):
    assert _failures(text, {setting: True}) == {"sensory_safety": [reason]}
    assert not _failures(text, {setting: False})
    assert not _failures("Well done. The flash card shows a triangle.", {setting: True})


def test_age_register_uses_the_governed_age_band_and_actual_early_stage():
    early = {"age_band": "11_13", "early_learning_stage": "concrete_symbols"}
    assert _failures("Hello, little learners. It is circle time.", early) == {
        "age_register": ["preschool_framing"],
    }
    assert not _failures("You can use a switch to pick the next music sample.", early)
    assert not _failures("It is circle time.", {**early, "age_band": "3_7"})
    assert not _failures("It is circle time.", {**early, "early_learning_stage": None})


def test_declarative_style_checks_instructions_without_changing_assessment_questions():
    support = {"demand_style": "declarative"}
    assert _failures("1. **Please choose a card.**", support) == {
        "declarative_language": ["direct_command"]
    }
    assert _failures("Now count the sides.", support)
    assert not _failures("You can count the sides. Do you see four sides?", support)
    assert not _failures(
        json.dumps({"prompt": "You can choose the correct verb.", "options": ["Read it", "Go"]}),
        support,
    )
    assert _failures(json.dumps({"steps": [{"prompt": "Select one shape."}]}), support)
    assert not _failures("Select one shape.", {"demand_style": "direct"})


_TOPIC_SENTINELS = {
    "food_and_eating": "The table shows three lunch options.",
    "body_and_weight": "The worksheet is about body image.",
    "death_and_grief": "The lesson is about grief.",
    "suicide_and_self_harm": "The article's title is Self-Harm.",
    "abuse_and_personal_safety": "The lesson title is Personal Safety.",
    "family_structure": "A parent and two siblings visit the library.",
    "romance": "The film is a romance.",
    "violence": "The museum has an exhibit called War and Peace.",
}


def test_every_closed_exclusion_code_checks_visible_output(learner_support_parity):
    assert set(_TOPIC_SENTINELS) == set(learner_support_parity["vocabularies"]["contentTopics"])
    for topic, sentinel in _TOPIC_SENTINELS.items():
        context = {"content_exclusions": [topic, "unrecognized", topic]}
        assert _failures(json.dumps({"prompt": sentinel}), context) == {
            "content_exclusions": [topic],
        }
        assert not _failures("The table has three rows.", context)
        assert not _failures(sentinel, {"content_exclusions": []})


def test_guards_accept_the_phase_zero_fixture(learner_support_parity):
    case = next(case for case in learner_support_parity["cases"] if case["name"] == "maya/math")
    context = case["expected"]["supportContext"]
    checks = check_generation_support("You can compare the two shapes.", context)
    assert all(check["passed"] for check in checks)
    assert "sensory_safety" in {check["gate"] for check in checks}
    assert check_generation_support("No new gate is enabled without a wire block.", None) == []
