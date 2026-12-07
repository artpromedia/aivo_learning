"""Baseline presentation limits follow the resolved access plan."""

from __future__ import annotations

import json
from pathlib import Path
from typing import get_args

import pytest

from ai_svc.services.scaffold_enforcer import (
    BASELINE_STEM_LIMITS,
    ChoiceLoad,
    ReadingLoad,
    build_pre_symbolic_observation_payload,
    enforce_batch,
    evaluate_item,
    normalize_level,
)

_PARITY_FIXTURE = (
    Path(__file__).resolve().parents[3]
    / "packages/aivo-intelligence-contracts/fixtures/learner-support-parity.json"
)


def _item(stem: str, options: int, *, qid: str = "q1") -> dict:
    return {
        "id": qid,
        "subject": "math",
        "questionText": stem,
        "options": [{"value": f"o{i}", "label": f"Option {i}"} for i in range(options)],
        "correctAnswer": "o0",
    }


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ("STANDARD", "STANDARD"),
        ("standard", "STANDARD"),
        (" supported ", "SUPPORTED"),
        ("LOW_VERBAL", "LOW_VERBAL"),
        ("NON_VERBAL", "NON_VERBAL"),
        ("PRE_SYMBOLIC", "PRE_SYMBOLIC"),
        (None, "STANDARD"),
        ("", "STANDARD"),
        ("nonsense", "STANDARD"),
    ],
)
def test_normalizes_legacy_level(raw, expected):
    assert normalize_level(raw) == expected


def test_presentation_vocabulary_matches_shared_fixture():
    vocabularies = json.loads(_PARITY_FIXTURE.read_text())["vocabularies"]
    assert list(get_args(ReadingLoad)) == vocabularies["readingLoads"]
    assert list(get_args(ChoiceLoad)) == vocabularies["choiceLoads"]
    assert set(BASELINE_STEM_LIMITS) == set(vocabularies["readingLoads"])


def test_grade_reading_allows_long_stems_and_text_choices():
    item = _item("Read the passage and compare the two explanations. " * 10, 6)
    assert evaluate_item(item, reading_load="grade", choice_load=6).ok


@pytest.mark.parametrize(("load", "max_chars"), [("none", 0), ("symbols", 60), ("short", 180)])
def test_stem_character_limit_follows_reading_load(load, max_chars):
    assert evaluate_item(_item("A" * max_chars, 2), reading_load=load).ok
    rejected = evaluate_item(_item("A" * (max_chars + 1), 2), reading_load=load)
    assert [violation.code for violation in rejected.violations] == ["STEM_TOO_LONG"]


@pytest.mark.parametrize("choice_load", get_args(ChoiceLoad))
def test_choices_follow_access_plan_without_trimming(choice_load):
    at_limit = _item("Pick a response.", choice_load, qid="at-limit")
    over_limit = _item("Pick a response.", choice_load + 1, qid="over-limit")
    allowed, rejected = enforce_batch([at_limit, over_limit], choice_load=choice_load)

    assert allowed == [at_limit]
    assert [item["id"] for item in rejected] == ["over-limit"]
    assert rejected[0]["options"] == over_limit["options"]
    assert [violation["code"] for violation in rejected[0]["_scaffoldViolations"]] == [
        "TOO_MANY_OPTIONS"
    ]


def test_observation_payload_covers_seven_subjects_without_scored_questions():
    payload = build_pre_symbolic_observation_payload(learner_id="lr-1")
    assert payload["source"] == "pre_symbolic_observation"
    assert payload["learnerId"] == "lr-1"
    assert {q["subject"] for q in payload["questions"]} == {
        "math", "ela", "science", "speech", "sel", "life_skills", "executive_function",
    }
    for question in payload["questions"]:
        assert question["interactionType"] == "observation_checklist"
        assert question["difficulty"] == "observation"
        assert question["functioningLevelTag"] == "PRE_SYMBOLIC"
        assert {option["value"] for option in question["options"]} == {"yes", "emerging", "not_yet"}
