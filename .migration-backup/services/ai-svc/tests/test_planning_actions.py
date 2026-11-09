"""Planning Assistant — strict action-union parsing (WS2).

The contract under test: unknown actions, unknown tools, extra fields,
oversized text, malformed JSON, and CROSS-WORKFLOW kinds all fail
validation with actionable detail; nothing unvalidated escapes.
"""

from __future__ import annotations

import random
import string

import pytest

from ai_svc.planning.actions import (
    ACTION_KINDS_BY_WORKFLOW,
    PARENT_ACTION_KINDS,
    TEACHER_ACTION_KINDS,
    PlanningReplyValidationError,
    adult_visible_text,
    parse_planning_reply,
)

TEACHER = {
    "workflow": "teacher_syllabus",
    "allowed_actions": list(TEACHER_ACTION_KINDS),
    "allowed_tools": ["get_curriculum_version"],
}
PARENT = {
    "workflow": "parent_holiday_learning",
    "allowed_actions": list(PARENT_ACTION_KINDS),
    "allowed_tools": ["preview_holiday_plan"],
}


def test_vocabularies_are_closed_and_role_separated():
    assert len(TEACHER_ACTION_KINDS) == 10
    assert len(PARENT_ACTION_KINDS) == 9
    # Learner tutor vocabulary never leaks into adult planning.
    for k in ("advance", "remediate", "switch_modality", "insert_scaffold"):
        assert k not in TEACHER_ACTION_KINDS
        assert k not in PARENT_ACTION_KINDS
    assert set(ACTION_KINDS_BY_WORKFLOW) == {
        "teacher_syllabus",
        "parent_holiday_learning",
    }


def test_teacher_action_parses_and_strips_fences():
    reply = (
        '```json\n{"action": {"kind": "ask_question", "question": '
        '"Which grade is this course for?", "fact": "grade_range", '
        '"control": "select", "options": [{"value": "6", "label": "Grade 6"}]}, '
        '"rationale": "grade missing"}\n```'
    )
    parsed = parse_planning_reply(reply, **TEACHER)
    assert parsed.action is not None and parsed.action.kind == "ask_question"
    assert parsed.rationale == "grade missing"


def test_parent_action_parses():
    reply = (
        '{"action": {"kind": "present_workload_warning", "warning": '
        '"90 minutes a day is above the cap for this age — the planner kept 45.", '
        '"policy_code": "daily_minutes_cap"}}'
    )
    parsed = parse_planning_reply(reply, **PARENT)
    assert parsed.action is not None and parsed.action.kind == "present_workload_warning"


def test_cross_workflow_kind_is_rejected():
    # A parent-workflow reply may never carry a teacher action and vice versa.
    with pytest.raises(PlanningReplyValidationError):
        parse_planning_reply(
            '{"action": {"kind": "present_curriculum_proposal", "proposal_id": "p1", '
            '"summary": "draft", "unit_count": 3, "objective_count": 9}}',
            **PARENT,
        )
    with pytest.raises(PlanningReplyValidationError):
        parse_planning_reply(
            '{"action": {"kind": "present_holiday_plan", "proposal_id": "p1", '
            '"summary": "plan", "item_count": 5, "total_minutes": 120}}',
            **TEACHER,
        )


def test_tutor_kinds_are_rejected_in_both_workflows():
    for args in (TEACHER, PARENT):
        with pytest.raises(PlanningReplyValidationError):
            parse_planning_reply(
                '{"action": {"kind": "remediate", "focus": "fractions"}}', **args
            )


def test_unknown_tool_extra_field_and_ambiguity_fail():
    with pytest.raises(PlanningReplyValidationError, match="unknown tool"):
        parse_planning_reply(
            '{"tool_calls": [{"name": "publish_curriculum", "arguments": {}}]}',
            **TEACHER,
        )
    with pytest.raises(PlanningReplyValidationError, match="failed validation"):
        parse_planning_reply(
            '{"action": {"kind": "say", "text": "hello", "surprise": true}}',
            **TEACHER,
        )
    with pytest.raises(PlanningReplyValidationError, match="exactly one"):
        parse_planning_reply(
            '{"action": {"kind": "say", "text": "hi"}, "tool_calls": []}', **TEACHER
        )


def test_oversized_fields_and_malformed_json_fail():
    with pytest.raises(PlanningReplyValidationError, match="failed validation"):
        parse_planning_reply(
            '{"action": {"kind": "say", "text": "' + "x" * 2000 + '"}}', **TEACHER
        )
    with pytest.raises(PlanningReplyValidationError, match=r"invalid JSON|single JSON"):
        parse_planning_reply("the plan looks good to me!", **TEACHER)


def test_state_scoped_allowlist_narrower_than_workflow():
    with pytest.raises(PlanningReplyValidationError, match="not allowed in this state"):
        parse_planning_reply(
            '{"action": {"kind": "present_ready_for_review", "summary": "done"}}',
            workflow="teacher_syllabus",
            allowed_actions=["ask_question", "say"],
            allowed_tools=[],
        )


def test_fact_status_vocabulary_is_closed():
    with pytest.raises(PlanningReplyValidationError):
        parse_planning_reply(
            '{"action": {"kind": "present_missing_information", "facts": '
            '[{"fact": "grade_range", "status": "probably_fine"}]}}',
            **TEACHER,
        )


def test_garbage_never_escapes():
    rng = random.Random(7)
    for _ in range(25):
        garbage = "".join(
            rng.choice(string.printable) for _ in range(rng.randint(1, 300))
        )
        try:
            parsed = parse_planning_reply(garbage, **TEACHER)
        except PlanningReplyValidationError:
            continue
        # The only legal escapes are fully validated shapes.
        assert parsed.action is not None or parsed.tool_calls is not None


def test_adult_visible_text_collects_every_user_facing_field():
    parsed = parse_planning_reply(
        '{"action": {"kind": "present_missing_information", "facts": '
        '[{"fact": "grade_range", "status": "missing"}], "note": "Two facts left."}}',
        **TEACHER,
    )
    assert adult_visible_text(parsed.action) == ["Two facts left."]
