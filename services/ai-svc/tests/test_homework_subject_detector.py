"""Homework subject detection across the sixteen canonical subjects.

Three things are pinned here:

1. The development fixtures (tests/fixtures/subject_detection_dev.json), which
   the cue lists were written against.
2. Abstention: text that does not show a subject is reported unresolved
   (subject OTHER, resolved False), never guessed and never math by default.
3. A regression floor on the Homework Helper held-out case set. Only each
   case's INTENDED SUBJECT (`uploadSubject`) is read; the answer keys are
   never read. The floors are what homework-subject-detector/2 measured on
   the set in one pass after the cue lists were frozen; the set was not used
   to choose a cue or a threshold.
"""

from __future__ import annotations

import asyncio
import json
from collections import Counter
from pathlib import Path

import pytest

from ai_svc.vision.ocr_processor import _process_text_input
from ai_svc.vision.subject_detector import (
    CANONICAL_SUBJECTS,
    DETECTOR_VERSION,
    RESOLVE_THRESHOLD,
    UNRESOLVED,
    classify_subject,
    detect_subject,
)

HERE = Path(__file__).resolve().parent
DEV_FIXTURES = HERE / "fixtures" / "subject_detection_dev.json"
HELD_OUT_CASE_SET = (
    HERE.parents[2] / "ml/evals/model-stack-2026-11/homework-helper-heldout/case-set.json"
)


def _dev_cases() -> list[dict]:
    return json.loads(DEV_FIXTURES.read_text())["cases"]


# ── development fixtures ────────────────────────────────────────────────────


def test_dev_fixtures_cover_every_canonical_subject_and_abstention() -> None:
    expected = Counter(case["expected"] for case in _dev_cases())
    assert set(expected) == {*CANONICAL_SUBJECTS, UNRESOLVED}
    assert all(expected[subject] >= 8 for subject in CANONICAL_SUBJECTS)


def test_dev_fixtures_never_resolve_to_the_wrong_subject() -> None:
    wrong = []
    for case in _dev_cases():
        result = classify_subject(case["text"])
        if result.subject not in (case["expected"], UNRESOLVED):
            wrong.append((case["text"], case["expected"], result.subject))
    assert wrong == []


def test_dev_fixtures_detect_every_subject() -> None:
    hits: Counter[str] = Counter()
    for case in _dev_cases():
        if classify_subject(case["text"]).subject == case["expected"]:
            hits[case["expected"]] += 1
    # 126 of 133 at homework-subject-detector/2; every miss is an abstention.
    assert sum(hits.values()) >= 126
    for subject in CANONICAL_SUBJECTS:
        assert hits[subject] >= 7, subject


# ── abstention ──────────────────────────────────────────────────────────────


@pytest.mark.parametrize(
    "text",
    ["", "   ", "1. Answer question 3.", "1. Explain your answer.", "1. Fill in the blank: ____"],
)
def test_text_without_a_subject_is_unresolved(text: str) -> None:
    result = classify_subject(text)
    assert result.subject == UNRESOLVED
    assert result.resolved is False
    payload = result.to_dict()
    assert payload["subject"] == "OTHER"
    assert payload["resolved"] is False
    assert payload["required_sku"] is None
    assert payload["detector_version"] == DETECTOR_VERSION


def test_a_tie_is_unresolved_and_names_no_candidate() -> None:
    # One science cue and one PE cue of equal weight: no lead, no subject.
    result = classify_subject("1. A ball rolls down a ramp. Which force slows it down?")
    assert result.subject == UNRESOLVED
    assert result.resolved is False
    assert result.candidate is None


def test_a_weak_lead_is_unresolved_but_offers_the_candidate() -> None:
    result = classify_subject("1. Write the number 15 in Spanish.")
    assert result.subject == UNRESOLVED
    assert result.confidence < RESOLVE_THRESHOLD
    assert result.candidate == "WORLD_LANGUAGES"


def test_a_single_weak_math_cue_is_not_math() -> None:
    # The previous detector answered MATH for any one math pattern.
    result = classify_subject("1. How many?")
    assert result.subject == UNRESOLVED


def test_resolved_subjects_carry_their_confidence() -> None:
    result = asyncio.run(detect_subject("1. Which continent is Egypt in?"))
    assert result.subject == "GEOGRAPHY"
    assert result.resolved is True
    assert result.confidence >= RESOLVE_THRESHOLD
    assert result.to_dict()["candidate"] is None


# ── held-out regression floor (intended subjects only) ──────────────────────

# uploadSubject → (detected as intended at least, resolved to another subject at most),
# as measured once on the committed case set (1,166 cases) with the cue lists frozen.
HELD_OUT_FLOORS: dict[str, tuple[int, int]] = {
    "MATH": (48, 5),
    "ELA": (51, 6),
    "WRITING": (39, 0),
    "SCIENCE": (44, 1),
    "HISTORY": (36, 7),
    "GEOGRAPHY": (40, 5),
    "CODING": (36, 0),
    "ENGINEERING": (35, 4),
    "ART": (60, 5),
    "MUSIC": (36, 0),
    "SPEECH": (25, 16),
    "WORLD_LANGUAGES": (60, 0),
    "SEL": (40, 5),
    "PHYSICAL_EDUCATION": (35, 4),
    "LIFE_SKILLS": (15, 0),
    "EXECUTIVE_FUNCTION": (36, 0),
}


def _worksheet_text(case: dict) -> str:
    """The one-question worksheet the harness uploads (harness.ts `worksheetText`)."""
    lines: list[str] = []
    for number, item in enumerate((case.get("item"), case.get("secondItem")), start=1):
        if not item:
            continue
        lines.append(f"{number}. {item['problem']}")
        for index, choice in enumerate(item.get("choices") or []):
            lines.append(f"{'ABCDEFGH'[index]}) {choice}")
    return "\n".join(lines)


@pytest.mark.skipif(not HELD_OUT_CASE_SET.exists(), reason="held-out case set not in this checkout")
def test_held_out_intended_subjects_regression_floor() -> None:
    cases = json.loads(HELD_OUT_CASE_SET.read_text())["cases"]
    assert set(HELD_OUT_FLOORS) == set(CANONICAL_SUBJECTS)

    async def detect_all() -> list[tuple[str, str]]:
        out = []
        for case in cases:
            # The same deterministic post-processing an upload takes (typed source).
            doc = await _process_text_input(_worksheet_text(case), source="typed")
            assert doc.detected_subject is not None
            out.append((case["uploadSubject"], doc.detected_subject.subject))
        return out

    detected = asyncio.run(detect_all())
    as_intended: Counter[str] = Counter()
    wrong: Counter[str] = Counter()
    for intended, subject in detected:
        if subject == intended:
            as_intended[intended] += 1
        elif subject != UNRESOLVED:
            wrong[intended] += 1

    for subject, (floor, ceiling) in HELD_OUT_FLOORS.items():
        assert as_intended[subject] >= floor, f"{subject}: {as_intended[subject]} < {floor}"
        assert wrong[subject] <= ceiling, f"{subject}: {wrong[subject]} misrouted > {ceiling}"
    # 636 of 1,166 detected as intended, 58 resolved to another subject, the rest unresolved.
    assert sum(as_intended.values()) >= 636
    assert sum(wrong.values()) <= 58
