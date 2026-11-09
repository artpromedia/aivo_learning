"""The ten versioned prompt families and their typed response contracts.

Each family is a stable, versioned system-prompt block plus a pydantic
response model. The model's JSON Schema is handed to the runtime as the
structured-output schema (``responseSchema`` → vLLM ``response_format``)
and the same model validates the answer in the ``schema`` stage — one
contract, enforced at both ends. Versions live in
``ai_svc.prompts.versions.PROMPT_VERSIONS`` (``dual_model.<family>``) so a
receipt names the exact template text that produced an answer.

No family asks the model for a confidence score, a mastery value or a
learner identity: a model never writes mastery (learning-path output is a
PROPOSAL that ``requires_human_review``), and confidence is derived from
validation, never self-reported.
"""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field

from ..prompts.versions import prompt_version
from .validation import json_validator

# ── response contracts ───────────────────────────────────────────────────


class _Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


class TutorReply(_Strict):
    reply: str = Field(min_length=1, max_length=4000)
    next_step: str | None = Field(default=None, max_length=400)
    check_for_understanding: str | None = Field(default=None, max_length=400)


class LessonSegment(_Strict):
    title: str = Field(min_length=1, max_length=200)
    explanation: str = Field(min_length=1, max_length=6000)
    example: str = Field(min_length=1, max_length=3000)
    practice_prompt: str = Field(min_length=1, max_length=2000)
    standard_codes: list[str] = Field(default_factory=list, max_length=12)


class HintReply(_Strict):
    hint: str = Field(min_length=1, max_length=1500)
    hint_level: int = Field(ge=1, le=3)
    question_back: str | None = Field(default=None, max_length=400)


class MisconceptionDiagnosis(_Strict):
    misconception: str = Field(min_length=1, max_length=400)
    evidence: list[str] = Field(min_length=1, max_length=6)
    remediation_step: str = Field(min_length=1, max_length=1500)


class PracticeItem(_Strict):
    stem: str = Field(min_length=1, max_length=2000)
    answer: str = Field(min_length=1, max_length=400)
    rationale: str = Field(min_length=1, max_length=1500)
    difficulty: int = Field(ge=1, le=5)
    standard_codes: list[str] = Field(default_factory=list, max_length=6)


class PracticeSet(_Strict):
    items: list[PracticeItem] = Field(min_length=1, max_length=20)


class AssessmentOption(_Strict):
    label: str = Field(min_length=1, max_length=4)
    text: str = Field(min_length=1, max_length=600)
    correct: bool


class AssessmentItem(_Strict):
    stem: str = Field(min_length=1, max_length=2000)
    options: list[AssessmentOption] = Field(min_length=2, max_length=6)
    rationale: str = Field(min_length=1, max_length=1500)
    difficulty: int = Field(ge=1, le=5)
    depth_of_knowledge: int = Field(ge=1, le=4)
    standard_codes: list[str] = Field(default_factory=list, max_length=6)


class AssessmentItemSet(_Strict):
    items: list[AssessmentItem] = Field(min_length=1, max_length=40)


class AssessmentIssue(_Strict):
    code: Literal[
        "ambiguous_stem",
        "multiple_correct",
        "no_correct",
        "off_standard",
        "reading_level",
        "bias",
        "answer_cue",
        "factual_error",
        "accessibility",
    ]
    detail: str = Field(min_length=1, max_length=600)


class AssessmentReview(_Strict):
    verdict: Literal["accept", "revise", "reject"]
    issues: list[AssessmentIssue] = Field(default_factory=list, max_length=20)
    suggested_fix: str | None = Field(default=None, max_length=2000)


class ExtractedProblem(_Strict):
    number: int = Field(ge=1)
    text: str = Field(min_length=1, max_length=4000)
    type: Literal["MCQ", "SHORT_ANSWER", "EQUATION", "WORD_PROBLEM"]
    choices: list[str] = Field(default_factory=list, max_length=8)
    equations_latex: list[str] = Field(default_factory=list, max_length=20)
    student_answer: str | None = Field(default=None, max_length=2000)


class VisualHomeworkExtraction(_Strict):
    printed_text: str = Field(default="", max_length=20000)
    handwritten_text: str = Field(default="", max_length=20000)
    math_equations: list[str] = Field(default_factory=list, max_length=100)
    tables: list[dict[str, Any]] = Field(default_factory=list, max_length=20)
    diagrams: list[str] = Field(default_factory=list, max_length=20)
    problems: list[ExtractedProblem] = Field(default_factory=list, max_length=60)


class DocumentSection(_Strict):
    heading: str = Field(min_length=1, max_length=300)
    text: str = Field(min_length=1, max_length=8000)


class DocumentUnderstanding(_Strict):
    summary: str = Field(min_length=1, max_length=3000)
    sections: list[DocumentSection] = Field(default_factory=list, max_length=40)
    questions_found: list[str] = Field(default_factory=list, max_length=60)
    citations: list[str] = Field(default_factory=list, max_length=40)


class PathStep(_Strict):
    skill_id: str = Field(min_length=1, max_length=120)
    rationale: str = Field(min_length=1, max_length=800)


class LearningPathProposal(_Strict):
    proposed_next_skills: list[PathStep] = Field(min_length=1, max_length=8)
    evidence: list[str] = Field(min_length=1, max_length=12)
    #: The model never writes mastery: this is a proposal for the adaptive
    #: engine and, for high-impact changes, a human.
    requires_human_review: Literal[True] = True


# ── families ─────────────────────────────────────────────────────────────

_JSON_RULE = (
    "Answer with ONE JSON object that matches the schema exactly — no prose before or after, "
    "no markdown fences, no extra keys. Never mention which AI model you are or how you were "
    "built. Never claim to be a human."
)


@dataclass(frozen=True)
class PromptFamily:
    family: str
    task_types: tuple[str, ...]
    response_model: type[BaseModel]
    instructions: str

    @property
    def version(self) -> str:
        return prompt_version(f"dual_model.{self.family}")

    def response_schema(self) -> dict[str, Any]:
        return self.response_model.model_json_schema()

    def validator(self) -> Callable[[str], tuple[Any, list[str]]]:
        return json_validator(self.response_model)

    def system_block(self) -> str:
        return (
            f"## Response contract ({self.family} {self.version})\n"
            f"{self.instructions}\n{_JSON_RULE}"
        )

    def learner_text(self, parsed: Any) -> str | None:
        """The learner-visible prose of a validated reply for the families
        that speak to a learner in prose; ``None`` for structured families
        (their consumers read the typed object)."""
        if isinstance(parsed, TutorReply):
            parts = [parsed.reply]
            if parsed.check_for_understanding:
                parts.append(parsed.check_for_understanding)
            return "\n\n".join(parts)
        if isinstance(parsed, HintReply):
            parts = [parsed.hint]
            if parsed.question_back:
                parts.append(parsed.question_back)
            return "\n\n".join(parts)
        if isinstance(parsed, LessonSegment):
            return (
                f"# {parsed.title}\n\n{parsed.explanation}\n\n"
                f"## Example\n{parsed.example}\n\n## Try it\n{parsed.practice_prompt}"
            )
        if isinstance(parsed, MisconceptionDiagnosis):
            return parsed.remediation_step
        return None


PROMPT_FAMILIES: dict[str, PromptFamily] = {
    f.family: f
    for f in (
        PromptFamily(
            "tutor_conversation",
            (
                "tutor_conversation",
                "encouragement",
                "summarization",
                "translation",
                "curriculum_question",
                "grade_level_rewrite",
                "accessibility_adaptation",
            ),
            TutorReply,
            "Reply as the tutor persona in `reply`. Optionally name the learner's `next_step` and one "
            "`check_for_understanding` question. Guide with questions; do not give a final answer to "
            "graded work.",
        ),
        PromptFamily(
            "lesson_delivery",
            ("lesson_delivery",),
            LessonSegment,
            "Teach ONE segment: `title`, an `explanation` at the learner's level, a worked `example`, a "
            "`practice_prompt`. List in `standard_codes` ONLY codes given in the curriculum grounding.",
        ),
        PromptFamily(
            "hint",
            ("hint",),
            HintReply,
            "Give exactly one `hint` at `hint_level` 1 (nudge), 2 (strategy) or 3 (worked step on a "
            "SIMILAR problem). Never state the final answer. Optionally ask a `question_back`.",
        ),
        PromptFamily(
            "misconception_diagnosis",
            ("misconception_diagnosis",),
            MisconceptionDiagnosis,
            "Name the most likely `misconception`, cite the learner's own work as `evidence`, and give "
            "one `remediation_step`.",
        ),
        PromptFamily(
            "practice_generation",
            ("practice_generation",),
            PracticeSet,
            "Produce practice `items` (stem, answer, rationale, difficulty 1-5, standard_codes from the "
            "grounding only). The stem must not contain its answer.",
        ),
        PromptFamily(
            "assessment_item_generation",
            ("assessment_generation",),
            AssessmentItemSet,
            "Produce assessment `items`: a clear `stem`, 2-6 `options` with exactly one `correct`, a "
            "`rationale`, `difficulty` 1-5, `depth_of_knowledge` 1-4, `standard_codes` from the "
            "grounding only. No option may cue the answer by length or wording.",
        ),
        PromptFamily(
            "assessment_review",
            ("assessment_review", "verification"),
            AssessmentReview,
            "Review the item(s) for correctness, a single correct option, standard alignment, reading "
            "level, bias, answer cues and accessibility. Answer `verdict` accept/revise/reject with "
            "coded `issues` and a `suggested_fix`.",
        ),
        PromptFamily(
            "visual_homework",
            ("visual_homework",),
            VisualHomeworkExtraction,
            "Extract ALL content from the homework image(s): printed and handwritten text, equations "
            "as LaTeX, tables, diagram descriptions and each problem with its type, choices and any "
            "visible student answer. Mark unreadable parts [illegible]; never invent content.",
        ),
        PromptFamily(
            "document_understanding",
            ("document_understanding",),
            DocumentUnderstanding,
            "Summarise the document, list its `sections`, the `questions_found`, and cite only the "
            "provided reference ids in `citations`. Never invent a source.",
        ),
        PromptFamily(
            "learning_path_proposal",
            ("learning_path_decision", "iep_adaptation", "complex_stem", "multi_step_reasoning"),
            LearningPathProposal,
            "Propose the next skills (`proposed_next_skills` with `skill_id` from the grounding and a "
            "`rationale`) with the `evidence` you relied on. This is a PROPOSAL: it never changes "
            "mastery by itself and always `requires_human_review` for high-impact changes.",
        ),
    )
}

#: Task type → family (every routed task type has exactly one family).
FAMILY_BY_TASK: dict[str, PromptFamily] = {
    task: family for family in PROMPT_FAMILIES.values() for task in family.task_types
}


def family_for_task(task_type: str) -> PromptFamily:
    return FAMILY_BY_TASK[task_type]
