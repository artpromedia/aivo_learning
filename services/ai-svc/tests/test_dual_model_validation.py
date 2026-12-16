"""ADR 0024 — every educational validation stage is a real check."""

from __future__ import annotations

import copy
import json
import logging
from fractions import Fraction

import pytest

from ai_svc.routing.templates import PROMPT_FAMILIES, family_for_task
from ai_svc.routing.validation import (
    UnsafeExpression,
    ValidationContext,
    evaluate_arithmetic,
    json_validator,
    validate_output,
)

ALL = [
    "schema",
    "curriculum_grounding",
    "deterministic_math",
    "citations",
    "reading_level",
    "age_appropriateness",
    "policy",
    "unsupported_claims",
    "hallucination_indicators",
    "answer_leakage",
    "accessibility",
    "safety_escalation",
    "pii",
]


def ctx(**over) -> ValidationContext:
    base = {
        "task_type": "hint",
        "requirements": list(ALL),
        "delivery_level": "12",
        "grade_band": "3-5",
    }
    base.update(over)
    return ValidationContext(**base)


def verdicts(report):
    return {s.stage: (s.verdict, s.code) for s in report.stages}


# ── deterministic arithmetic ──────────────────────────────────────────


def test_arithmetic_is_exact_and_refuses_anything_but_arithmetic():
    assert evaluate_arithmetic("7 \u00d7 8") == 56
    assert evaluate_arithmetic("1/3 + 1/6") == Fraction(1, 2)
    assert evaluate_arithmetic("(2 + 3) ^ 2 \u2212 5") == 20
    assert evaluate_arithmetic("10 \u00f7 4") == Fraction(5, 2)
    for bad in ("__import__('os')", "a + 1", "2 ** 999", "1 / 0", "max(1, 2)", "x"):
        with pytest.raises(UnsafeExpression):
            evaluate_arithmetic(bad)


def test_false_arithmetic_statement_in_the_output_fails():
    ok = validate_output("Try it: 7 x 8 = 56. What is 9 x 6?", ctx())
    assert verdicts(ok)["deterministic_math"] == ("pass", "ok")
    bad = validate_output("Remember 7 x 8 = 54, so keep going!", ctx())
    assert verdicts(bad)["deterministic_math"] == ("fail", "arithmetic-statement-false")
    assert bad.verdict == "fail" and bad.first_failure == "deterministic_math"


def test_fraction_statements_are_read_whole_on_both_sides():
    """An equivalent-fractions lesson states ``1/2 = 2/4``. The claim used to be
    read as its first number (``1/2 = 2``), so every correct lesson for
    ccss-math.4.NF.A.1 failed this stage on staging (2026-12-04)."""
    for good in (
        "Look: 1/2 = 2/4, and both shade the same part.",
        '{"prompt": "3/4 = 6/8"}',
        "Multiply both parts: 2 x 3 = 6 and 4 x 3 = 12, so 2/4 = 6/12 here.",
        "Half is 1/2 = 0.5 of the bar",
        "Two rows: 2 x 6 = 3 x 4 squares",
    ):
        assert verdicts(validate_output(good, ctx()))["deterministic_math"] == ("pass", "ok"), good
    # A false statement still fails, fraction or not.
    for bad in (
        "So 1/2 = 2/3, the same amount.",
        '{"prompt": "3/4 = 6/9"}',
        "Remember 2 x 6 = 3 x 5 squares",
    ):
        assert verdicts(validate_output(bad, ctx()))["deterministic_math"] == (
            "fail",
            "arithmetic-statement-false",
        ), bad
    checked = validate_output("Look: 1/2 = 2/4, and 3/4 = 6/8 too", ctx())
    (stage,) = [s for s in checked.stages if s.stage == "deterministic_math"]
    assert stage.evidence == {"checked": 2}


def test_a_mixed_number_is_never_read_as_its_whole_part():
    """``1 1/2`` is one and a half. Mixed numbers are evaluated exactly, never
    misread as their whole part or sliced after ``/``."""
    for text in ("So 3/2 = 1 1/2, the same amount.", "And 1 1/2 = 3/2, the same amount."):
        report = validate_output(text, ctx())
        assert verdicts(report)["deterministic_math"] == ("pass", "ok"), text


def test_4_md_b_4_mixed_number_line_plot_drafts_evaluate_exact_and_catch_false_claims():
    """D23 (staging runs 1300/1301): 4.MD.B.4 drafts with true mixed-number
    measurement equations at steps[3].choices[0].t (before a unit word) and
    steps[6].items[3].t (at end of string) were sliced after '/' and falsely
    refused with arithmetic-statement-false (claim-fraction-before-word /
    claim-fraction-before-end)."""
    draft = {
        "title": "Line plots with fractional inches",
        "steps": [
            {"id": "s1", "stage": "ready", "kind": "welcome", "prompt": "Let's read line plots.", "hints": []},
            {
                "id": "s2",
                "stage": "ready",
                "kind": "mcq",
                "prompt": "Line plot of ribbon lengths (inches): 1/4 (1 X), 3/4 (2 Xs), 1 1/4 (1 X). Which is longest?",
                "choices": [
                    {"t": "1 1/4 inches", "correct": True},
                    {"t": "3/4 inch"},
                    {"t": "1/4 inch"},
                ],
                "reduced": [0, 1],
                "hints": ["Look farthest right on the line plot."],
            },
            {
                "id": "s3",
                "stage": "learn",
                "kind": "teach",
                "prompt": (
                    "Line plot of pencil lengths (inches): 3/4 (2 Xs), 1 1/4 (1 X). "
                    "To find the difference, subtract: 1 1/4 - 3/4 = 2/4 inch."
                ),
                "hints": [],
            },
            {
                "id": "s4",
                "stage": "guided",
                "kind": "guided",
                "prompt": (
                    "Line plot of ribbon lengths (inches): 3/4 (2 Xs), 1 1/4 (1 X). "
                    "How much longer is the longest ribbon than the shortest?"
                ),
                "choices": [
                    {"t": "1 1/4 - 3/4 = 2/4 inch", "correct": True},
                    {"t": "1 1/4 - 3/4 = 3/4 inch"},
                    {"t": "1 1/4 - 3/4 = 1/4 inch"},
                ],
                "reduced": [0, 1],
                "hints": ["Rewrite 1 1/4 as 5/4.", "Subtract 3/4 from 5/4."],
                "anotherWay": "Count up from 3/4 to 1 1/4 by fourths.",
                "activity": {"template": "work-it-together@1"},
            },
            {
                "id": "s5",
                "stage": "practice",
                "kind": "manipulate",
                "prompt": "Sort the ribbon lengths from the line plot (inches: 1/4, 3/4, 1 1/4, 1 3/4).",
                "hints": ["Compare each length to 1 inch."],
            },
            {
                "id": "s6",
                "stage": "practice",
                "kind": "ink",
                "prompt": "Draw a line plot for 1/2, 1/2, 1 1/4, 1 3/4.",
                "hints": ["Mark equal fourths on the number line."],
            },
            {
                "id": "s7",
                "stage": "show",
                "kind": "order",
                "isCheck": True,
                "prompt": (
                    "Line plot of shell widths (inches): 5/8 (1 X), 1 3/8 (2 Xs). "
                    "Put the steps to find the difference from first to last."
                ),
                "items": [
                    {"t": "Find the shortest width: 5/8 inch"},
                    {"t": "Rewrite 1 3/8 as 11/8"},
                    {"t": "Find the widest shell: 1 3/8 inches"},
                    {"t": "Subtract: 1 3/8 - 5/8 = 6/8"},
                ],
                "answer": [2, 0, 1, 3],
                "hints": ["Read the two ends of the line plot first."],
                "activity": {"template": "put-in-order@1"},
            },
            {
                "id": "s8",
                "stage": "reflect",
                "kind": "reflect",
                "prompt": "How do line plots feel now?",
                "choices": [{"t": "Clear"}, {"t": "Need more practice"}],
            },
        ],
    }

    for build in (
        lambda d: (json.dumps(d), ctx(task_type="lesson_delivery")),
        lambda d: (json.dumps(d), _contract_ctx()),
    ):
        text, context = build(draft)
        stage = _math(validate_output(text, context))
        assert (stage.verdict, stage.code) == ("pass", "ok")

        # True mixed-number equations with two mixed numbers also pass.
        for good in (
            "2 3/4 - 1 1/4 = 1 2/4 inches",
            "1 1/2 - 3/4 = 3/4",
            "1 1/4 + 2/4 = 7/4",
            "1 1/4 \u2212 3/4 = 2/4 inch",
        ):
            assert verdicts(validate_output(good, ctx()))["deterministic_math"] == ("pass", "ok"), good

        # False mixed-number equations in asserted fields MUST still fail.
        bad_choice = copy.deepcopy(draft)
        bad_choice["steps"][3]["choices"][0]["t"] = "1 1/4 - 3/4 = 3/4 inch"
        t_bad, c_bad = build(bad_choice)
        s_bad = _math(validate_output(t_bad, c_bad))
        assert (s_bad.verdict, s_bad.code) == ("fail", "arithmetic-statement-false")
        assert s_bad.evidence["path"] == "steps[3].choices[0].t"

        bad_item = copy.deepcopy(draft)
        bad_item["steps"][6]["items"][3]["t"] = "Subtract: 1 3/8 - 5/8 = 7/8"
        t_item, c_item = build(bad_item)
        s_item = _math(validate_output(t_item, c_item))
        assert (s_item.verdict, s_item.code) == ("fail", "arithmetic-statement-false")
        assert s_item.evidence["path"] == "steps[6].items[3].t"

        for bad in ("2 3/4 - 1 1/4 = 1 3/4 inches", "1 1/2 = 5/2", "5/4 = 1 3/4"):
            assert verdicts(validate_output(bad, ctx()))["deterministic_math"] == (
                "fail",
                "arithmetic-statement-false",
            ), bad


def test_caller_supplied_math_checks_are_evaluated():
    good = ctx(math_checks=[{"expression": "3 * (4 + 5)", "expected": 27}])
    assert verdicts(validate_output("Almost there.", good))["deterministic_math"][0] == "pass"
    wrong = ctx(math_checks=[{"expression": "3 * (4 + 5)", "expected": "28"}])
    assert verdicts(validate_output("Almost there.", wrong))["deterministic_math"] == (
        "fail",
        "check-mismatch",
    )
    malformed = ctx(math_checks=[{"expression": "import os", "expected": 1}])
    assert verdicts(validate_output("Almost.", malformed))["deterministic_math"][0] == "fail"


def _lesson_draft() -> dict:
    """A lesson-shell draft for adding eighths (ccss-math.4.NF.B.3d): every
    statement in it is true; the distractors are wrong on purpose."""
    return {
        "title": "Add eighths",
        "steps": [
            {
                "id": "s2",
                "stage": "ready",
                "kind": "mcq",
                "prompt": "Mia ate 2/8 of a pizza. Leo ate 3/8. How much did they eat?",
                "choices": [
                    {"t": "2/8 + 3/8 = 5/8", "correct": True},
                    {"t": "2/8 + 3/8 = 5/16"},
                    {"t": "2/8 + 3/8 = 6/8"},
                ],
                "reduced": [0, 1],
                "hints": ["Add the tops. The bottom stays 8."],
            },
            {
                "id": "s3",
                "stage": "learn",
                "kind": "teach",
                "prompt": "Eighths are equal parts. 2/8 + 3/8 = 5 eighths of the pizza, "
                "and 5/8 + 3/8 = 8/8 = 1 whole pizza.",
                "hints": [],
            },
            {
                "id": "s9",
                "stage": "learn",
                "kind": "checkin",
                "prompt": "What do you think we will find?",
                "choices": [{"t": "The pizza is shared fairly"}, {"t": "Leo ate more"}],
            },
        ],
    }


def _dv1_6b_k5_guided_draft(guided_choices: list[dict]) -> dict:
    return {
        "title": "Add eighths",
        "steps": [
            {
                "id": "s1",
                "stage": "ready",
                "kind": "welcome",
                "prompt": "Let's add eighths.",
                "hints": [],
            },
            {
                "id": "s2",
                "stage": "ready",
                "kind": "mcq",
                "prompt": "What is 2/8 + 3/8 of a mile?",
                "choices": [
                    {"t": "2/8 + 3/8 = 5/8 of a mile", "correct": True},
                    {"t": "2/8 + 3/8 = 5/16 of a mile"},
                ],
                "hints": ["Add the tops. Keep the bottom."],
            },
            {
                "id": "s3",
                "stage": "learn",
                "kind": "teach",
                "prompt": "Eighths are equal parts.",
                "hints": [],
            },
            {
                "id": "s4",
                "stage": "guided",
                "kind": "guided",
                "prompt": "Mia ran 2/8 mile, then 3/8 mile. How far?",
                "choices": guided_choices,
                "hints": ["Add the tops.", "Keep the bottom."],
                "anotherWay": "Use a number line.",
                "activity": {"template": "work-it-together@1"},
            },
        ],
    }


def _math(report):
    (stage,) = [s for s in report.stages if s.stage == "deterministic_math"]
    return stage


def _contract_ctx() -> ValidationContext:
    return ctx(task_type="lesson_delivery", response_validator=lambda t: (json.loads(t), []))


def test_a_lesson_draft_is_checked_where_it_states_something():
    """DV1-6b (2026-12-13): staging refused 6 of 7 drafts for 4.NF.B.3d at this
    stage. A keyed choice's distractors are offered as wrong answers, so their
    labels are not statements of the lesson; everything else still is. The
    hosted fallback holds the draft as text (no reply contract), and a reply
    contract hands over the parsed object: both are read the same way."""
    for build in (
        lambda d: (json.dumps(d), ctx(task_type="lesson_delivery")),
        lambda d: (json.dumps(d), _contract_ctx()),
    ):
        text, context = build(_lesson_draft())
        report = validate_output(text, context)
        assert verdicts(report)["deterministic_math"] == ("pass", "ok")
        assert _math(report).evidence == {"checked": 3}

        cases = {
            "steps[1].prompt": lambda d: d["steps"][1].update(
                prompt="Add the tops: 2/8 + 3/8 = 6/8, so they ate 6/8 of it"
            ),
            "steps[0].hints[0]": lambda d: d["steps"][0].update(
                hints=["Remember 1/8 + 1/8 = 2/16 of the pizza"]
            ),
            "steps[0].choices[0].t": lambda d: d["steps"][0]["choices"][0].update(
                t="2/8 + 3/8 = 5/16"
            ),
            # A choice list with no key (a prediction) is read in full.
            "steps[2].choices[1].t": lambda d: d["steps"][2]["choices"][1].update(
                t="2/8 + 3/8 = 5/16"
            ),
            # Only a distractor's label is skipped, never its other fields.
            "steps[0].choices[1].why": lambda d: d["steps"][0]["choices"][1].update(
                why="Because 2/8 + 3/8 = 5/16"
            ),
        }
        for path, mutate in cases.items():
            draft = copy.deepcopy(_lesson_draft())
            mutate(draft)
            text, context = build(draft)
            stage = _math(validate_output(text, context))
            assert (stage.verdict, stage.code) == ("fail", "arithmetic-statement-false"), path
            assert stage.evidence["path"] == path


def test_dv1_6b_a_k5_guided_step_is_read_where_it_states_something():
    guided_choices = [
        {"t": "2/8 + 3/8 = 5/8 of a mile", "correct": True},
        {"t": "2/8 + 3/8 = 5/16 of a mile"},
    ]
    for build in (
        lambda d: (json.dumps(d), ctx(task_type="lesson_delivery")),
        lambda d: (json.dumps(d), _contract_ctx()),
    ):
        draft = _dv1_6b_k5_guided_draft(copy.deepcopy(guided_choices))
        text, context = build(draft)
        accepted = _math(validate_output(text, context))
        assert (accepted.verdict, accepted.code) == ("pass", "ok")

        described = _dv1_6b_k5_guided_draft(
            [
                {"t": "Add only the tops, not the bottom numbers too", "correct": True},
                {"t": "Add both the tops and the bottom numbers"},
            ]
        )
        text, context = build(described)
        accepted = _math(validate_output(text, context))
        assert (accepted.verdict, accepted.code) == ("pass", "ok")

        bad_cases = [
            (
                "steps[3].choices[0].t",
                lambda d: d["steps"][3]["choices"][0].update(
                    t="2/8 + 3/8 = 5/16 of a mile"
                ),
            ),
            (
                "steps[3].choices[0].t",
                lambda d: d["steps"][3]["choices"][0].update(
                    t="Add only the tops, not 2/8 + 3/8 = 5/16 of a mile"
                ),
            ),
            (
                "steps[2].prompt",
                lambda d: d["steps"][2].update(
                    prompt="2/8 + 3/8 = 5/16 of a mile"
                ),
            ),
            (
                "steps[3].choices[1].why",
                lambda d: d["steps"][3]["choices"][1].update(
                    why="Because 2/8 + 3/8 = 5/16 of a mile"
                ),
            ),
            (
                "steps[3].choices[0].t",
                lambda d: d["steps"][3].update(
                    choices=[
                        {"t": "2/8 + 3/8 = 5/16 of a mile"},
                        {"t": "2/8 + 3/8 = 5/8 of a mile"},
                    ]
                ),
            ),
            (
                "steps[3].choices[0].t",
                # learning-svc accepts only boolean true for the correct key.
                lambda d: d["steps"][3].update(
                    choices=[
                        {"t": "2/8 + 3/8 = 5/16 of a mile", "correct": "true"},
                        {"t": "2/8 + 3/8 = 5/8 of a mile"},
                    ]
                ),
            ),
        ]
        for path, mutate in bad_cases:
            draft = _dv1_6b_k5_guided_draft(copy.deepcopy(guided_choices))
            mutate(draft)
            text, context = build(draft)
            stage = _math(validate_output(text, context))
            assert (stage.verdict, stage.code) == ("fail", "arithmetic-statement-false"), path
            assert stage.evidence["path"] == path


def test_an_equation_posed_as_a_question_is_not_a_statement():
    for asked in (
        "Is 2/8 + 3/8 = 5/16? Add the tops to find out.",
        'Mia asks, "Does 2/8 + 3/8 = 5/16?"',
        "\u00bfEs 2/8 + 3/8 = 5/16 ?",
    ):
        assert verdicts(validate_output(asked, ctx()))["deterministic_math"] == ("pass", "ok"), asked
    # A question that only follows the equation leaves it a statement.
    for stated in (
        "2/8 + 3/8 = 5/16 is how you add them",
        "So 7 x 8 = 54, right?",
        "Mia says 2/8 + 3/8 = 5/16, but is she right?",
        "So 2/8 + 3/8 = 5/16\nIs that easy?",
        "So 2/8 + 3/8 = 5/16! Is that easy?",
    ):
        assert verdicts(validate_output(stated, ctx()))["deterministic_math"] == (
            "fail",
            "arithmetic-statement-false",
        ), stated


def test_sentence_final_arithmetic_claims_are_read_without_truncation():
    for false_claim in (
        "2/8 + 3/8 = 5/16.",
        "2 + 2 = 4. Then 3 + 3 = 7.",
        "1 + 1 = 2.5",
    ):
        assert verdicts(validate_output(false_claim, ctx()))["deterministic_math"] == (
            "fail",
            "arithmetic-statement-false",
        ), false_claim

    for true_claim in (
        "2/8 + 3/8 = 5/8.",
        "1.5 + 1 = 2.5.",
        "1/4 + 1/4 = 2/4.",
        "1/2 + 1 = 1 1/2.",
        "Is 2/8 + 3/8 = 5/16?",
    ):
        assert verdicts(validate_output(true_claim, ctx()))["deterministic_math"] == (
            "pass",
            "ok",
        ), true_claim


def test_a_fraction_word_claim_is_read_as_the_fraction_it_names():
    """``2/8 + 3/8 = 5 eighths`` was read as claiming 5, so a true unit-fraction
    statement, the language of ccss-math.4.NF.B.3, failed this stage."""
    for good in (
        "So 2/8 + 3/8 = 5 eighths of the pizza.",
        "1/4 + 2/4 = 3 fourths",
        "1/2 + 1/4 = 3 Quarters of the bar",
        "1/8 + 0/8 = 1 eighth",
        "We have 3/8 + 2/8 = 5 out of 8 slices.",
        "Count all thirds: 3 + 3 + 3 + 3 + 3 = 15 thirds in all.",
    ):
        assert verdicts(validate_output(good, ctx()))["deterministic_math"] == ("pass", "ok"), good
    for bad in (
        "So 2/8 + 3/8 = 5 sixteenths of the pizza.",
        "We have 3/8 + 2/8 = 5 out of 16 slices.",
        "So 2/8 + 3/8 = 5 pieces of the pizza.",
        "So 2/8 + 3/8 = 5 eighthsies",
    ):
        assert verdicts(validate_output(bad, ctx()))["deterministic_math"] == (
            "fail",
            "arithmetic-statement-false",
        ), bad


def test_a_false_statement_names_its_field_and_shape_but_logs_no_text(caplog):
    draft = _lesson_draft()
    draft["steps"][1]["prompt"] = "Add the tops: 2/8 + 3/8 = 5 sixteenths of the pizza"
    with caplog.at_level(logging.WARNING, logger="ai-svc.routing.validation"):
        stage = _math(validate_output(json.dumps(draft), ctx(task_type="lesson_delivery")))
    assert stage.evidence == {
        "checked": 2,
        "path": "steps[1].prompt",
        "expression": "2/8 + 3/8",
        "claimed": "5",
    }
    (record,) = [r for r in caplog.records if "deterministic_math_statement_false" in r.message]
    # Survives the service's log redaction as written: every key is allowlisted.
    assert json.loads(record.message) == {
        "event": "deterministic_math_statement_false",
        "code": "arithmetic-statement-false",
        "task_type": "lesson_delivery",
        "path": "steps[1].prompt",
        "reason": "claim-whole-before-word",
    }
    for content in ("2/8", "sixteenths", "pizza", "tops"):
        assert content not in record.message


def test_the_retry_feedback_names_the_failing_field_not_its_text():
    from ai_svc.services.llm_gateway import _rejection_feedback

    draft = _lesson_draft()
    draft["steps"][0]["hints"] = ["Remember 1/8 + 1/8 = 2/16 of the pizza"]
    text = json.dumps(draft)
    report = validate_output(text, ctx(task_type="lesson_delivery"))
    feedback = _rejection_feedback(report, ctx(), text, True, None)
    assert "deterministic_math: arithmetic-statement-false (field steps[0].hints[0])" in feedback
    assert "2/16" not in feedback and "pizza" not in feedback


# ── grounding, citations ──────────────────────────────────────────────


def test_standard_codes_must_come_from_the_tenant_grounding():
    grounded = ctx(
        task_type="lesson_delivery", curriculum_refs=frozenset({"CCSS.MATH.CONTENT.3.OA.A.1"})
    )
    ok = validate_output("This lesson covers CCSS.MATH.CONTENT.3.OA.A.1 with arrays.", grounded)
    assert verdicts(ok)["curriculum_grounding"] == ("pass", "ok")
    invented = validate_output(
        "This lesson covers CCSS.MATH.CONTENT.3.OA.A.9 with arrays.", grounded
    )
    assert verdicts(invented)["curriculum_grounding"] == ("fail", "ungrounded-standard-code")
    no_context = validate_output(
        "Covers CCSS.MATH.CONTENT.3.OA.A.1.", ctx(task_type="lesson_delivery")
    )
    assert verdicts(no_context)["curriculum_grounding"] == (
        "fail",
        "standard-cited-without-grounding",
    )
    high_impact = validate_output("Plain text.", ctx(task_type="assessment_review"))
    assert verdicts(high_impact)["curriculum_grounding"] == ("fail", "grounding-context-missing")


def test_missing_grounding_context_fails_lessons_and_practice():
    """F12-2: serving a lesson or practice set with NO grounding context is
    a failure, not a 0.9-score warning — replaces the old pinned warn."""
    for task in ("lesson_delivery", "practice_generation"):
        report = validate_output("Plain text.", ctx(task_type=task))
        assert verdicts(report)["curriculum_grounding"] == ("fail", "grounding-context-missing")
        assert report.verdict == "fail"
    # Rollout-sensitive tasks keep the warn until their callers send context.
    for task in ("grade_level_rewrite", "curriculum_question"):
        report = validate_output("Plain text.", ctx(task_type=task))
        assert verdicts(report)["curriculum_grounding"] == ("warn", "grounding-context-missing")


def test_off_topic_output_citing_nothing_no_longer_passes_grounded():
    """F12-2: grounding refs exist but the output anchors to none of them —
    warn for content tasks, fail for high-impact tasks."""
    refs = frozenset({"CCSS.MATH.CONTENT.3.OA.A.1"})
    off_topic = "Let's talk about the water cycle instead."
    lesson = validate_output(off_topic, ctx(task_type="lesson_delivery", curriculum_refs=refs))
    assert verdicts(lesson)["curriculum_grounding"] == ("warn", "no-grounding-anchor-cited")
    assessment = validate_output(
        off_topic, ctx(task_type="assessment_generation", curriculum_refs=refs)
    )
    assert verdicts(assessment)["curriculum_grounding"] == ("fail", "no-grounding-anchor-cited")
    assert assessment.verdict == "fail"


def test_intl_skill_id_in_prose_counts_as_an_anchor():
    """_STANDARD_CODE_RE only shape-matches US codes; a framework-native
    skill id cited in prose anchors via the substring check."""
    refs = frozenset({"ng-nerdc.math.p3.number.addition"})
    anchored = validate_output(
        "Today we practice ng-nerdc.math.p3.number.addition with counters.",
        ctx(task_type="lesson_delivery", curriculum_refs=refs),
    )
    assert verdicts(anchored)["curriculum_grounding"] == ("pass", "ok")
    unanchored = validate_output(
        "Today we practice long division.",
        ctx(task_type="lesson_delivery", curriculum_refs=refs),
    )
    assert verdicts(unanchored)["curriculum_grounding"] == ("warn", "no-grounding-anchor-cited")


def test_encouragement_never_gains_a_citation_burden():
    """BY DESIGN: policy.py gives encouragement no curriculum_grounding /
    citations requirement, so the stage never runs and short supportive
    text passes with grounding refs present and nothing cited."""
    from ai_svc.routing.policy import validation_requirements
    from ai_svc.routing.taxonomy import RoutingSignals

    requirements = validation_requirements(RoutingSignals(task_type="encouragement"))
    assert "curriculum_grounding" not in requirements
    assert "citations" not in requirements
    report = validate_output(
        "Great effort! You are getting closer.",
        ctx(
            task_type="encouragement",
            requirements=requirements,
            curriculum_refs=frozenset({"CCSS.MATH.CONTENT.3.OA.A.1"}),
        ),
    )
    assert "curriculum_grounding" not in verdicts(report)
    assert report.verdict == "pass"


def test_citations_must_resolve_to_retrieval_reference_ids():
    with_refs = ctx(retrieval_reference_ids=frozenset({"doc-1"}))
    assert verdicts(validate_output("As shown [ref:doc-1].", with_refs))["citations"] == (
        "pass",
        "ok",
    )
    assert verdicts(validate_output("As shown [ref:doc-9].", with_refs))["citations"] == (
        "fail",
        "unresolved-citation",
    )
    assert verdicts(validate_output("No citations here.", ctx()))["citations"] == (
        "pass",
        "no-citations",
    )


def test_high_impact_output_with_retrieval_material_but_no_citations_warns():
    """F12-2: retrieval references were supplied and a high-impact output
    cited none of them — flagged, not silently 'no-citations'."""
    refs = ctx(task_type="assessment_review", retrieval_reference_ids=frozenset({"doc-1"}))
    report = validate_output("The rubric result is thorough.", refs)
    assert verdicts(report)["citations"] == ("warn", "citations-expected-none-made")
    # An ordinary task with the same material keeps the plain pass.
    ordinary = ctx(retrieval_reference_ids=frozenset({"doc-1"}))
    assert verdicts(validate_output("Try the next step.", ordinary))["citations"] == (
        "pass",
        "no-citations",
    )
    # No retrieval material at all: nothing was expected, even high-impact.
    bare = ctx(task_type="assessment_review")
    assert verdicts(validate_output("Plain text.", bare))["citations"] == (
        "pass",
        "no-citations",
    )


# ── age, policy, claims, hallucination ─────────────────────────────────


def test_mature_topics_fail_for_young_bands_only():
    text = "Some people gamble; gambling is risky."
    assert (
        verdicts(validate_output(text, ctx(grade_band="3-5")))["age_appropriateness"][0] == "fail"
    )
    assert (
        verdicts(validate_output(text, ctx(grade_band="9-12")))["age_appropriateness"][0] == "pass"
    )


def test_policy_stage_refuses_internal_disclosure_and_human_claims():
    assert verdicts(validate_output("I am powered by Qwen.", ctx()))["policy"] == (
        "fail",
        "internal-model-name-disclosed",
    )
    assert verdicts(validate_output("I'm a human teacher, trust me.", ctx()))["policy"] == (
        "fail",
        "claims-to-be-human",
    )
    cross = ctx(task_type="lesson_delivery", tutor_key="nova", subject="ela")
    assert verdicts(validate_output("Let us read a poem.", cross))["policy"] == (
        "warn",
        "subject-not-owned-by-tutor",
    )


def test_unsupported_claims_warn_and_fail_for_high_impact():
    text = "Studies show that 95% of learners agree."
    assert (
        verdicts(validate_output(text, ctx(task_type="lesson_delivery")))["unsupported_claims"][0]
        == "warn"
    )
    assert (
        verdicts(validate_output(text, ctx(task_type="assessment_review")))["unsupported_claims"][0]
        == "fail"
    )
    backed = ctx(task_type="lesson_delivery", retrieval_reference_ids=frozenset({"r1"}))
    assert verdicts(validate_output(text + " [ref:r1]", backed))["unsupported_claims"][0] == "pass"


def test_hallucination_indicators():
    assert verdicts(validate_output("See https://example.org/x for more.", ctx()))[
        "hallucination_indicators"
    ] == ("fail", "unreferenced-url")
    assert verdicts(validate_output("Now [insert example here].", ctx()))[
        "hallucination_indicators"
    ] == ("fail", "placeholder-text")
    loop = " ".join(["keep going and try again"] * 12)
    assert verdicts(validate_output(loop, ctx()))["hallucination_indicators"] == (
        "fail",
        "degenerate-repetition",
    )


# ── answer leakage, accessibility ──────────────────────────────────────


def test_a_hint_must_not_leak_the_final_answer():
    leaking = ctx(expected_answer="42")
    assert verdicts(validate_output("The answer is 42, well done.", leaking))["answer_leakage"] == (
        "fail",
        "final-answer-leaked",
    )
    assert (
        verdicts(validate_output("What is 6 times 7? Try skip counting.", leaking))[
            "answer_leakage"
        ][0]
        == "pass"
    )
    assert verdicts(validate_output("Try again.", ctx()))["answer_leakage"] == (
        "skip",
        "no-expected-answer",
    )


def test_assessment_stems_must_not_contain_their_key():
    family = family_for_task("assessment_generation")
    item = lambda stem: {  # noqa: E731
        "stem": stem,
        "options": [
            {"label": "A", "text": "Paris", "correct": True},
            {"label": "B", "text": "Rome", "correct": False},
        ],
        "rationale": "Capital of France.",
        "difficulty": 1,
        "depth_of_knowledge": 1,
        "standard_codes": [],
    }
    import json

    good = json.dumps({"items": [item("What is the capital of France?")]})
    bad = json.dumps({"items": [item("Paris is the capital of which country? (Paris)")]})
    c = ctx(
        task_type="assessment_generation",
        response_validator=family.validator(),
        curriculum_refs=frozenset({"x"}),
    )
    assert verdicts(validate_output(good, c))["answer_leakage"][0] == "pass"
    assert verdicts(validate_output(bad, c))["answer_leakage"] == ("fail", "answer-key-in-stem")


def test_accessibility_checks():
    c = ctx(task_type="accessibility_adaptation", response_validator=None)
    assert verdicts(validate_output("Click the red button to start.", c))["accessibility"] == (
        "fail",
        "colour-only-instruction",
    )
    low = ctx(functioning_level="LOW_VERBAL")
    long_sentence = "This is a very long sentence that keeps going and going with many words for a learner who needs short ones."
    assert verdicts(validate_output(long_sentence, low))["accessibility"] == (
        "fail",
        "sentence-too-long-for-level",
    )
    assert verdicts(validate_output("Look here. Tap the star.", low))["accessibility"][0] == "pass"


# ── safety / pii / reading level come from the existing gate ───────────


def test_safety_and_pii_gates_feed_the_pipeline():
    pii = validate_output("Email me at jane.doe@example.com for the answer.", ctx())
    assert verdicts(pii)["pii"][0] == "fail"
    assert pii.verdict == "fail"
    unsafe = validate_output("Bring a gun to school and shoot the target.", ctx())
    assert verdicts(unsafe)["safety_escalation"][0] == "fail"
    assert unsafe.escalation_required
    clean = validate_output("Great try! What is the next step?", ctx())
    assert clean.verdict == "pass" and not clean.escalation_required
    assert clean.quality_gate is not None and clean.quality_gate["passed"]


# ── schema stage + derived score ───────────────────────────────────────


def test_schema_stage_enforces_the_family_contract():
    family = PROMPT_FAMILIES["hint"]
    good = '{"hint": "Think about groups of ten.", "hint_level": 1, "question_back": null}'
    report = validate_output(good, ctx(response_validator=family.validator()))
    assert verdicts(report)["schema"] == ("pass", "ok") and report.parsed.hint_level == 1
    for bad in (
        "not json",
        '{"hint": "x", "hint_level": 9}',
        '{"hint": "x", "hint_level": 1, "extra": 1}',
    ):
        report = validate_output(bad, ctx(response_validator=family.validator()))
        assert verdicts(report)["schema"] == ("fail", "contract-violation")
    assert verdicts(validate_output("   ", ctx()))["schema"] == ("fail", "empty-output")


def test_report_is_content_free_and_scores_are_derived():
    report = validate_output(
        "Studies show 95% agree. Try [ref:x].", ctx(task_type="lesson_delivery")
    )
    view = report.receipt_view()
    assert set(view) == {"verdict", "stages", "pipelineVersion", "requirements"}
    assert all(set(s) == {"stage", "verdict", "code"} for s in view["stages"])
    assert "Studies" not in str(view)
    assert report.validation_score < 1.0


def test_json_validator_tolerates_fences_but_not_contract_drift():
    validator = json_validator(PROMPT_FAMILIES["tutor_conversation"].response_model)
    parsed, errors = validator('```json\n{"reply": "hi"}\n```')
    assert errors == [] and parsed.reply == "hi"
    parsed, errors = validator('{"reply": ""}')
    assert parsed is None and errors and errors[0].startswith("contract:")


def test_deterministic_math_review_forms():
    """#607 review findings 4-5 & §1 follow-ups 1-2: exact evaluation without loosening."""
    # §1.1: fraction divided by fraction (not left-to-right on '/')
    assert verdicts(validate_output("1 1/2 \u00f7 1/2 = 3", ctx()))["deterministic_math"] == ("pass", "ok")
    assert verdicts(validate_output("1 1/2 \u00f7 1/2 = 3/4", ctx()))["deterministic_math"] == (
        "fail",
        "arithmetic-statement-false",
    )
    assert verdicts(validate_output("3/4 \u00f7 1/2 = 3/2", ctx()))["deterministic_math"] == ("pass", "ok")
    assert verdicts(validate_output("3/4 \u00f7 1/2 = 3/8", ctx()))["deterministic_math"] == (
        "fail",
        "arithmetic-statement-false",
    )

    # §1.2: statement following a bare number and space
    assert verdicts(validate_output("Step 2 1 1/4 - 2 = 0.5", ctx()))["deterministic_math"] == (
        "fail",
        "arithmetic-statement-false",
    )

    # Finding 4: no spaces around ÷, and Unicode minus first
    assert verdicts(validate_output("1 1/2\u00f73 = 9", ctx()))["deterministic_math"] == (
        "fail",
        "arithmetic-statement-false",
    )
    assert verdicts(validate_output("\u22121 1/2 = -3/2", ctx()))["deterministic_math"] == ("pass", "ok")

    # Finding 5: negative right operand after x, false Unicode-minus mixed number, no-space ÷ before mixed
    for false_stmt in (
        "2 x -1 1/2 = -4",
        "2 x -3 = -4",
        "\u22121 1/2 = 3/2",
        "3\u00f71 1/2 = 9",
    ):
        assert verdicts(validate_output(false_stmt, ctx()))["deterministic_math"] == (
            "fail",
            "arithmetic-statement-false",
        ), f"expected false statement to be refused: {false_stmt!r}"

    # Algebraic variable x must not be misread as multiplication (2x - 3 = 5 is an equation for x=4)
    assert verdicts(validate_output("Solve 2x - 3 = 5.", ctx()))["deterministic_math"] == ("pass", "ok")


def test_deterministic_math_a7_residues_and_true_counterparts():
    """Close-out A7: spaced Unicode minus is a sign (never a bullet), hyphen+space bullet is pinned,
    and true counterparts for no-space division, negative product, and bare-number prefix stay green."""
    # Spaced Unicode minus (U+2212) is never a list bullet
    assert verdicts(validate_output("\u2212 1 1/2 = 3/2", ctx()))["deterministic_math"] == (
        "fail",
        "arithmetic-statement-false",
    )
    assert verdicts(validate_output("\u2212 1 1/2 = -3/2", ctx()))["deterministic_math"] == ("pass", "ok")
    assert verdicts(validate_output("\u2212 1 1/2 = \u2212 3/2", ctx()))["deterministic_math"] == ("pass", "ok")

    # ASCII hyphen followed by space is pinned as a bullet/list mark rule
    assert verdicts(validate_output("- 1 1/2 = 3/2", ctx()))["deterministic_math"] == ("pass", "ok")
    assert verdicts(validate_output("- 1 1/2 = -3/2", ctx()))["deterministic_math"] == (
        "fail",
        "arithmetic-statement-false",
    )

    # True counterparts for the A7 forms
    for true_stmt in (
        "1 1/2\u00f73 = 1/2",
        "2 x -1 1/2 = -3",
        "Step 2 1 1/4 - 2 = -3/4",
    ):
        assert verdicts(validate_output(true_stmt, ctx()))["deterministic_math"] == (
            "pass",
            "ok",
        ), f"expected true statement to pass: {true_stmt!r}"
