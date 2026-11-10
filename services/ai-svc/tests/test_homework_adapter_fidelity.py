"""Regression tests for BH03 homework adaptation source fidelity."""

# ruff: noqa: E402 - the optional-module stub must precede the imports it gates
from __future__ import annotations

import sys
import types

for _optional_mod in ("litellm",):
    if _optional_mod not in sys.modules:
        try:
            __import__(_optional_mod)
        except ModuleNotFoundError:
            sys.modules[_optional_mod] = types.ModuleType(_optional_mod)

import pytest

from ai_svc.vision import homework_adapter
from ai_svc.vision.homework_adapter import (
    AdaptedAssignment,
    AdaptedProblem,
    _validate_adaptation_quality,
    adapt_homework,
)


def test_validate_rejects_reordered_problem_sequence() -> None:
    originals = [
        {"number": 1, "problem_text": "Compute 12 + 5."},
        {"number": 2, "problem_text": "Compute 18 - 4."},
    ]
    adapted = AdaptedAssignment(
        original_summary="Two math problems",
        adapted_problems=[
            AdaptedProblem(problem_number=2, original="Compute 18 - 4.", adapted="Find 18 - 4."),
            AdaptedProblem(problem_number=1, original="Compute 12 + 5.", adapted="Find 12 + 5."),
        ],
    )

    passed, issues = _validate_adaptation_quality(adapted, originals, "STANDARD", "math")
    assert passed is False
    assert any("sequence order changed" in issue for issue in issues)


@pytest.mark.parametrize(
    ("source_text", "rewritten_text", "expected_token"),
    [
        (
            "Which of the following is NOT a renewable energy source?",
            "Which of the following is a renewable energy source?",
            "negation",
        ),
        (
            "All of the following planets have moons EXCEPT:",
            "All of the following planets have moons:",
            "exception",
        ),
        (
            "Which container holds the LEAST water?",
            "Which container holds water?",
            "minimum_qualifier",
        ),
        (
            "Which statement about cells is FALSE?",
            "Which statement about cells is true?",
            "negation",
        ),
    ],
)
def test_validate_rejects_dropped_polarity_or_qualifier(
    source_text: str, rewritten_text: str, expected_token: str
) -> None:
    originals = [
        {
            "number": 1,
            "problem_text": source_text,
            "extracted_choices": ["A) Coal", "B) Wind", "C) Solar", "D) Hydro"],
        }
    ]
    adapted = AdaptedAssignment(
        original_summary="Science MCQ",
        adapted_problems=[
            AdaptedProblem(
                problem_number=1,
                original=source_text,
                adapted=rewritten_text,
                choices=["A) Coal", "B) Wind", "C) Solar", "D) Hydro"],
            )
        ],
    )

    passed, issues = _validate_adaptation_quality(adapted, originals, "SIMPLIFIED", "science")
    assert passed is False
    assert any(expected_token in issue for issue in issues)


def test_validate_allows_equivalent_negation_phrasing() -> None:
    source_text = "All of the following animals are mammals EXCEPT:"
    originals = [
        {
            "number": 1,
            "problem_text": source_text,
            "choices": ["A) Whale", "B) Frog", "C) Bat", "D) Seal"],
        }
    ]
    adapted = AdaptedAssignment(
        original_summary="Science MCQ",
        adapted_problems=[
            AdaptedProblem(
                problem_number=1,
                original=source_text,
                adapted="Which of these animals is NOT a mammal?",
                choices=["A) Whale", "B) Frog", "C) Bat", "D) Seal"],
            )
        ],
    )

    passed, issues = _validate_adaptation_quality(adapted, originals, "SIMPLIFIED", "science")
    assert passed is True, issues


@pytest.mark.asyncio
async def test_fallback_preserves_choices_diagrams_equations_and_notes(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    async def _bad_completion(**_: object) -> dict[str, str]:
        # Drops NOT so quality gate triggers fallback, testing fallback fidelity.
        return {
            "content": (
                '{"original_summary":"Quiz","adapted_problems":[{"problem_number":1,'
                '"original":"Which graph is NOT linear?","adapted":"Which graph is linear?",'
                '"choices":["A","B","C","D"]}]}'
            ),
            "model": "self-hosted-test",
        }

    monkeypatch.setattr(homework_adapter, "generate_completion", _bad_completion)

    source_problems = [
        {
            "number": 1,
            "problem_text": "Which graph is NOT linear?",
            "extracted_choices": ["A) y = 2x + 1", "B) y = x^2", "C) y = -3x", "D) y = 5"],
            "diagram_description": "Four coordinate planes labeled A through D",
            "detected_equations_latex": ["y = 2x + 1", "y = x^2"],
            "accommodation_notes": "Read each equation aloud.",
        }
    ]

    result = await adapt_homework(
        extracted_problems=source_problems,
        brain_context={"functioningLevel": "SIMPLIFIED"},
        subject="math",
        tenant_id="tenant-test-1",
    )

    assert len(result.adapted_problems) == 1
    problem = result.adapted_problems[0]
    assert problem.adapted == "Which graph is NOT linear?"
    assert problem.choices == ["A) y = 2x + 1", "B) y = x^2", "C) y = -3x", "D) y = 5"]
    assert "Diagram: Four coordinate planes labeled A through D" in problem.visual_supports
    assert "Equation: y = 2x + 1" in problem.visual_supports
    assert "Equation: y = x^2" in problem.visual_supports
    assert problem.accommodation_notes == "Read each equation aloud."


@pytest.mark.asyncio
async def test_exception_fallback_also_preserves_choices_and_visuals(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    async def _raising_completion(**_: object) -> dict[str, str]:
        raise RuntimeError("transient parser error")

    monkeypatch.setattr(homework_adapter, "generate_completion", _raising_completion)

    source_problems = [
        {
            "number": 1,
            "problem_text": "Calculate 3/4 + 1/4.",
            "choices": ["1/2", "1", "3/8", "2"],
            "visual_supports": ["Fraction strip divided into fourths"],
        }
    ]

    result = await adapt_homework(
        extracted_problems=source_problems,
        brain_context={"functioningLevel": "STANDARD"},
        subject="math",
        tenant_id="tenant-test-1",
    )

    problem = result.adapted_problems[0]
    assert problem.choices == ["1/2", "1", "3/8", "2"]
    assert "Fraction strip divided into fourths" in problem.visual_supports
