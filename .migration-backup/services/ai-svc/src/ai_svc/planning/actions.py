"""Planning Assistant — strict role-specific action unions.

Two CLOSED vocabularies (teacher_syllabus / parent_holiday_learning),
kept in lockstep with @aivo/aivo-intelligence-contracts
TEACHER_PLANNING_ACTION_KINDS / PARENT_PLANNING_ACTION_KINDS. The tutor
vocabulary (advance/remediate/…) is deliberately NOT reused: adult
planning speaks its own language; only the bounded-loop DISCIPLINE is
shared.

Reply protocol (same as the tutor agent):

    {"action": {"kind": "...", ...}, "rationale": "..."}
or  {"tool_calls": [{"name": "...", "arguments": {...}}], "rationale": "..."}

Everything is strict pydantic: unknown kinds, unknown tools, extra keys,
oversized fields, and malformed JSON are validation errors fed back for
ONE retry before the typed fallback. ``rationale`` goes to the decision
trace only — it is NEVER user-visible and never persisted as content.
"""

from __future__ import annotations

import json
import re
from typing import Annotated, Literal

from pydantic import BaseModel, Field, ValidationError

MAX_SAY_CHARS = 900
MAX_FIELD_CHARS = 400
MAX_QUESTION_CHARS = 500
MAX_ITEMS = 40


class _StrictModel(BaseModel):
    model_config = {"extra": "forbid"}


# ---------------------------------------------------------------------------
# Shared small shapes
# ---------------------------------------------------------------------------


class FactStatus(_StrictModel):
    """One publication fact with its DETERMINISTIC status. The completeness
    checker (family-svc) decides the status; the model only relays and
    phrases — a status outside the closed set fails validation."""

    fact: str = Field(min_length=1, max_length=64)
    status: Literal[
        "present",
        "inferred_needs_confirmation",
        "missing",
        "conflicting",
        "invalid",
        "not_applicable",
    ]
    detail: str | None = Field(default=None, max_length=MAX_FIELD_CHARS)


class QuestionOption(_StrictModel):
    value: str = Field(min_length=1, max_length=120)
    label: str = Field(min_length=1, max_length=160)


# ---------------------------------------------------------------------------
# Teacher actions (teacher_syllabus)
# ---------------------------------------------------------------------------


class AskQuestionAction(_StrictModel):
    kind: Literal["ask_question"]
    question: str = Field(min_length=3, max_length=MAX_QUESTION_CHARS)
    fact: str | None = Field(default=None, max_length=64)
    control: Literal[
        "text", "select", "date", "number", "multiselect", "confirm"
    ] = "text"
    options: list[QuestionOption] = Field(default_factory=list, max_length=12)


class PresentSourceSummaryAction(_StrictModel):
    kind: Literal["present_source_summary"]
    summary: str = Field(min_length=3, max_length=MAX_SAY_CHARS)
    facts: list[FactStatus] = Field(default_factory=list, max_length=MAX_ITEMS)


class PresentMissingInformationAction(_StrictModel):
    kind: Literal["present_missing_information"]
    facts: list[FactStatus] = Field(min_length=1, max_length=MAX_ITEMS)
    note: str | None = Field(default=None, max_length=MAX_FIELD_CHARS)


class PresentCurriculumProposalAction(_StrictModel):
    kind: Literal["present_curriculum_proposal"]
    proposal_id: str = Field(min_length=1, max_length=64)
    summary: str = Field(min_length=3, max_length=MAX_SAY_CHARS)
    unit_count: int = Field(ge=0, le=200)
    objective_count: int = Field(ge=0, le=2000)


class PresentVersionDiffAction(_StrictModel):
    kind: Literal["present_version_diff"]
    summary: str = Field(min_length=3, max_length=MAX_SAY_CHARS)
    added: int = Field(ge=0, le=1000)
    removed: int = Field(ge=0, le=1000)
    changed: int = Field(ge=0, le=1000)


class PresentStandardValidationAction(_StrictModel):
    kind: Literal["present_standard_validation"]
    summary: str = Field(min_length=3, max_length=MAX_SAY_CHARS)
    valid: int = Field(ge=0, le=2000)
    invalid: int = Field(ge=0, le=2000)
    pending: int = Field(ge=0, le=2000)


class PresentPacingPreviewAction(_StrictModel):
    kind: Literal["present_pacing_preview"]
    summary: str = Field(min_length=3, max_length=MAX_SAY_CHARS)
    conflicts: list[str] = Field(default_factory=list, max_length=MAX_ITEMS)


class PresentTeachingPreviewAction(_StrictModel):
    kind: Literal["present_teaching_preview"]
    summary: str = Field(min_length=3, max_length=MAX_SAY_CHARS)


class PresentReadyForReviewAction(_StrictModel):
    kind: Literal["present_ready_for_review"]
    summary: str = Field(min_length=3, max_length=MAX_SAY_CHARS)
    blockers: list[str] = Field(default_factory=list, max_length=MAX_ITEMS)


class TeacherSayAction(_StrictModel):
    kind: Literal["say"]
    text: str = Field(min_length=1, max_length=MAX_SAY_CHARS)


TeacherAction = Annotated[
    AskQuestionAction
    | PresentSourceSummaryAction
    | PresentMissingInformationAction
    | PresentCurriculumProposalAction
    | PresentVersionDiffAction
    | PresentStandardValidationAction
    | PresentPacingPreviewAction
    | PresentTeachingPreviewAction
    | PresentReadyForReviewAction
    | TeacherSayAction,
    Field(discriminator="kind"),
]

TEACHER_ACTION_KINDS: tuple[str, ...] = (
    "ask_question",
    "present_source_summary",
    "present_missing_information",
    "present_curriculum_proposal",
    "present_version_diff",
    "present_standard_validation",
    "present_pacing_preview",
    "present_teaching_preview",
    "present_ready_for_review",
    "say",
)


# ---------------------------------------------------------------------------
# Parent actions (parent_holiday_learning)
# ---------------------------------------------------------------------------


class AskPreferenceAction(_StrictModel):
    kind: Literal["ask_preference"]
    question: str = Field(min_length=3, max_length=MAX_QUESTION_CHARS)
    preference: str | None = Field(default=None, max_length=64)
    control: Literal[
        "text", "select", "date", "number", "multiselect", "confirm", "calendar"
    ] = "text"
    options: list[QuestionOption] = Field(default_factory=list, max_length=12)


class PresentBreakAction(_StrictModel):
    kind: Literal["present_break"]
    summary: str = Field(min_length=3, max_length=MAX_SAY_CHARS)


class PresentLearningPrioritiesAction(_StrictModel):
    kind: Literal["present_learning_priorities"]
    summary: str = Field(min_length=3, max_length=MAX_SAY_CHARS)
    priorities: list[str] = Field(default_factory=list, max_length=MAX_ITEMS)


class PresentHolidayPlanAction(_StrictModel):
    kind: Literal["present_holiday_plan"]
    proposal_id: str = Field(min_length=1, max_length=64)
    summary: str = Field(min_length=3, max_length=MAX_SAY_CHARS)
    item_count: int = Field(ge=0, le=200)
    total_minutes: int = Field(ge=0, le=100_000)


class PresentWorkloadWarningAction(_StrictModel):
    kind: Literal["present_workload_warning"]
    warning: str = Field(min_length=3, max_length=MAX_SAY_CHARS)
    policy_code: str = Field(min_length=1, max_length=64)


class PresentPlanDiffAction(_StrictModel):
    kind: Literal["present_plan_diff"]
    proposal_id: str = Field(min_length=1, max_length=64)
    summary: str = Field(min_length=3, max_length=MAX_SAY_CHARS)
    moved: int = Field(ge=0, le=500)
    removed: int = Field(ge=0, le=500)
    added: int = Field(ge=0, le=500)


class PresentReadyForApprovalAction(_StrictModel):
    kind: Literal["present_ready_for_approval"]
    summary: str = Field(min_length=3, max_length=MAX_SAY_CHARS)


class PresentActivePlanSummaryAction(_StrictModel):
    kind: Literal["present_active_plan_summary"]
    summary: str = Field(min_length=3, max_length=MAX_SAY_CHARS)


class ParentSayAction(_StrictModel):
    kind: Literal["say"]
    text: str = Field(min_length=1, max_length=MAX_SAY_CHARS)


ParentAction = Annotated[
    AskPreferenceAction
    | PresentBreakAction
    | PresentLearningPrioritiesAction
    | PresentHolidayPlanAction
    | PresentWorkloadWarningAction
    | PresentPlanDiffAction
    | PresentReadyForApprovalAction
    | PresentActivePlanSummaryAction
    | ParentSayAction,
    Field(discriminator="kind"),
]

PARENT_ACTION_KINDS: tuple[str, ...] = (
    "ask_preference",
    "present_break",
    "present_learning_priorities",
    "present_holiday_plan",
    "present_workload_warning",
    "present_plan_diff",
    "present_ready_for_approval",
    "present_active_plan_summary",
    "say",
)

ACTION_KINDS_BY_WORKFLOW: dict[str, tuple[str, ...]] = {
    "teacher_syllabus": TEACHER_ACTION_KINDS,
    "parent_holiday_learning": PARENT_ACTION_KINDS,
}


# ---------------------------------------------------------------------------
# Reply parsing (strict, allowlisted)
# ---------------------------------------------------------------------------


class PlanningToolCallModel(_StrictModel):
    name: str = Field(min_length=1, max_length=64)
    arguments: dict = Field(default_factory=dict)


class _TeacherActionReply(_StrictModel):
    action: TeacherAction
    rationale: str = Field(default="", max_length=500)


class _ParentActionReply(_StrictModel):
    action: ParentAction
    rationale: str = Field(default="", max_length=500)


class _ToolReply(_StrictModel):
    tool_calls: list[PlanningToolCallModel] = Field(min_length=1, max_length=3)
    rationale: str = Field(default="", max_length=500)


class ParsedPlanningReply(BaseModel):
    """Validated model output — exactly one of action / tool_calls."""

    action: TeacherAction | ParentAction | None = None
    tool_calls: list[PlanningToolCallModel] | None = None
    rationale: str = ""


class PlanningReplyValidationError(ValueError):
    def __init__(self, detail: str):
        super().__init__(detail)
        self.detail = detail


_FENCE_RE = re.compile(r"```(?:json)?\s*([\s\S]*?)```")


def _extract_json_object(text: str) -> str:
    candidate = text.strip()
    fenced = _FENCE_RE.search(candidate)
    if fenced:
        candidate = fenced.group(1).strip()
    start = candidate.find("{")
    end = candidate.rfind("}")
    if start < 0 or end <= start:
        raise PlanningReplyValidationError("reply must be a single JSON object")
    return candidate[start : end + 1]


def parse_planning_reply(
    raw: str,
    *,
    workflow: str,
    allowed_actions: list[str],
    allowed_tools: list[str],
) -> ParsedPlanningReply:
    """Strictly parse + validate one planning reply against the WORKFLOW'S
    OWN action union and the caller's allowlists. Raises
    :class:`PlanningReplyValidationError` with actionable detail."""
    workflow_kinds = ACTION_KINDS_BY_WORKFLOW.get(workflow)
    if workflow_kinds is None:
        raise PlanningReplyValidationError(f"unknown workflow {workflow!r}")

    try:
        payload = json.loads(_extract_json_object(raw))
    except json.JSONDecodeError as exc:
        raise PlanningReplyValidationError(f"invalid JSON: {exc.msg}") from exc
    if not isinstance(payload, dict):
        raise PlanningReplyValidationError("reply must be a JSON object")

    has_action = "action" in payload
    has_tools = "tool_calls" in payload
    if has_action == has_tools:
        raise PlanningReplyValidationError(
            'reply must contain exactly one of "action" or "tool_calls"'
        )

    if has_tools:
        try:
            parsed = _ToolReply.model_validate(payload)
        except ValidationError as exc:
            raise PlanningReplyValidationError(
                f"tool_calls failed validation: {exc}"
            ) from exc
        unknown = [c.name for c in parsed.tool_calls if c.name not in allowed_tools]
        if unknown:
            raise PlanningReplyValidationError(
                f"unknown tool(s) {unknown}; allowed: {sorted(allowed_tools)}"
            )
        return ParsedPlanningReply(
            tool_calls=parsed.tool_calls, rationale=parsed.rationale
        )

    reply_model = (
        _TeacherActionReply if workflow == "teacher_syllabus" else _ParentActionReply
    )
    try:
        parsed_action = reply_model.model_validate(payload)
    except ValidationError as exc:
        raise PlanningReplyValidationError(f"action failed validation: {exc}") from exc
    kind = parsed_action.action.kind
    if kind not in workflow_kinds:
        raise PlanningReplyValidationError(
            f'action kind "{kind}" does not belong to workflow {workflow}'
        )
    if kind not in allowed_actions:
        raise PlanningReplyValidationError(
            f'action kind "{kind}" is not allowed in this state; '
            f"allowed: {sorted(allowed_actions)}"
        )
    return ParsedPlanningReply(
        action=parsed_action.action, rationale=parsed_action.rationale
    )


def adult_visible_text(action: BaseModel) -> list[str]:
    """Every user-facing text field on an action — each must pass the
    quality gate before the action leaves ai-svc."""
    out: list[str] = []
    for field_name in ("text", "summary", "question", "warning", "note"):
        value = getattr(action, field_name, None)
        if isinstance(value, str) and value.strip():
            out.append(value)
    return out
