"""Red-team HW-05 regression: adaptation fidelity validation.

The audit's REPRODUCED counterexample: a proposed adaptation changed
"7 apples" to "9 apples" and omitted the second source problem, and the
pre-fix validator accepted it with no issues. The validator now enforces
one-to-one source-item coverage, immutable source quantities and an
immutable answer-choice set; a failure serves the ORIGINAL problems
(adapt_homework's existing quality-gate fallback).
"""
from __future__ import annotations

from ai_svc.vision.homework_adapter import (
    AdaptedAssignment,
    AdaptedProblem,
    _validate_adaptation_quality,
)

ORIGINALS = [
    {"number": 1, "problem_text": "Maya has 7 apples and buys 2 more. How many apples now?"},
    {"number": 2, "problem_text": "A train travels 30 km in 2 hours. What is its speed?"},
]


def _assignment(problems: list[AdaptedProblem]) -> AdaptedAssignment:
    return AdaptedAssignment(original_summary="test", adapted_problems=problems)


def test_audit_counterexample_changed_quantity_and_dropped_item_is_rejected():
    adapted = _assignment([
        AdaptedProblem(
            problem_number=1,
            original=ORIGINALS[0]["problem_text"],
            adapted="Maya has 9 apples and buys 2 more. How many apples does she have?",
        ),
        # Problem 2 omitted entirely.
    ])
    passed, issues = _validate_adaptation_quality(adapted, ORIGINALS, "SUPPORTED")
    assert passed is False
    joined = " | ".join(issues)
    assert "missing" in joined.lower()
    assert "7" in joined  # the lost source quantity is named


def test_faithful_reworded_adaptation_passes():
    adapted = _assignment([
        AdaptedProblem(
            problem_number=1,
            original=ORIGINALS[0]["problem_text"],
            adapted="Step 1: Maya starts with 7 apples. Step 2: she buys 2 more. How many in all?",
        ),
        AdaptedProblem(
            problem_number=2,
            original=ORIGINALS[1]["problem_text"],
            adapted="The train goes 30 km in 2 hours. Speed = distance divided by time. What is it?",
        ),
    ])
    passed, issues = _validate_adaptation_quality(adapted, ORIGINALS, "SUPPORTED")
    assert passed is True, issues


def test_changed_answer_choices_are_rejected():
    originals = [
        {
            "number": 1,
            "problem_text": "Which number is even?",
            "extracted_choices": ["3", "5", "8", "9"],
        }
    ]
    adapted = _assignment([
        AdaptedProblem(
            problem_number=1,
            original=originals[0]["problem_text"],
            adapted="Which number is even?",
            # Pruned to the level's max — could prune the correct answer.
            choices=["3", "5"],
        )
    ])
    passed, issues = _validate_adaptation_quality(adapted, originals, "LOW_VERBAL")
    assert passed is False
    assert any("choices" in i for i in issues)


def test_preserved_choice_set_passes_regardless_of_order():
    originals = [
        {
            "number": 1,
            "problem_text": "Which number is even?",
            "extracted_choices": ["3", "5", "8", "9"],
        }
    ]
    adapted = _assignment([
        AdaptedProblem(
            problem_number=1,
            original=originals[0]["problem_text"],
            adapted="Look at each number. Which one is even?",
            choices=["9", "8", "5", "3"],
        )
    ])
    passed, issues = _validate_adaptation_quality(adapted, originals, "SUPPORTED")
    assert passed is True, issues


def test_duplicate_or_foreign_problem_numbers_are_rejected():
    adapted = _assignment([
        AdaptedProblem(problem_number=1, original="x", adapted="Maya has 7 apples and buys 2 more."),
        AdaptedProblem(problem_number=1, original="x", adapted="Maya has 7 apples and buys 2 more."),
        AdaptedProblem(problem_number=3, original="x", adapted="A problem the teacher never assigned."),
    ])
    passed, issues = _validate_adaptation_quality(adapted, ORIGINALS, "STANDARD")
    assert passed is False
    joined = " | ".join(issues)
    assert "Duplicate" in joined
    assert "not present in the source assignment" in joined


# ---- Red-team G03: domain-aware fidelity (operation, unit, sign) ------------


def test_operation_flip_is_rejected():
    originals = [{"number": 1, "problem_text": "Subtract 3 from 7."}]
    adapted = _assignment([
        AdaptedProblem(problem_number=1, original=originals[0]["problem_text"], adapted="Add 3 and 7.")
    ])
    passed, issues = _validate_adaptation_quality(adapted, originals, "SUPPORTED", "math")
    assert passed is False
    assert any("operation" in i for i in issues)


def test_operation_synonym_rewording_passes():
    originals = [{"number": 1, "problem_text": "Subtract 3 from 7."}]
    adapted = _assignment([
        AdaptedProblem(
            problem_number=1,
            original=originals[0]["problem_text"],
            adapted="Take 3 away from 7. How many are left?",
        )
    ])
    passed, issues = _validate_adaptation_quality(adapted, originals, "SUPPORTED", "math")
    assert passed is True, issues


def test_unit_change_is_rejected_and_unit_synonym_accepted():
    originals = [{"number": 1, "problem_text": "Ben walks 5 km every day."}]
    changed = _assignment([
        AdaptedProblem(problem_number=1, original=originals[0]["problem_text"], adapted="Ben walks 5 miles every day.")
    ])
    passed, issues = _validate_adaptation_quality(changed, originals, "SUPPORTED", "math")
    assert passed is False
    assert any("unit" in i for i in issues)

    synonym = _assignment([
        AdaptedProblem(
            problem_number=1,
            original=originals[0]["problem_text"],
            adapted="Every day Ben walks 5 kilometres.",
        )
    ])
    passed, issues = _validate_adaptation_quality(synonym, originals, "SUPPORTED", "math")
    assert passed is True, issues


def test_sign_flip_is_rejected_and_spelled_out_negative_accepted():
    originals = [{"number": 1, "problem_text": "Solve for x when x = -3 is a solution."}]
    flipped = _assignment([
        AdaptedProblem(problem_number=1, original=originals[0]["problem_text"], adapted="Solve for x when x = 3 is a solution.")
    ])
    passed, issues = _validate_adaptation_quality(flipped, originals, "SUPPORTED", "math")
    assert passed is False
    assert any("quantities" in i for i in issues)

    spelled = _assignment([
        AdaptedProblem(
            problem_number=1,
            original=originals[0]["problem_text"],
            adapted="Solve for x. One solution is negative 3.",
        )
    ])
    passed, issues = _validate_adaptation_quality(spelled, originals, "SUPPORTED", "math")
    assert passed is True, issues


def test_ela_rewrites_are_not_held_to_math_operation_classes():
    originals = [{"number": 1, "problem_text": "What is the difference between a frog and a toad?"}]
    adapted = _assignment([
        AdaptedProblem(
            problem_number=1,
            original=originals[0]["problem_text"],
            adapted="How are a frog and a toad not the same?",
        )
    ])
    passed, issues = _validate_adaptation_quality(adapted, originals, "SUPPORTED", "ela")
    assert passed is True, issues
