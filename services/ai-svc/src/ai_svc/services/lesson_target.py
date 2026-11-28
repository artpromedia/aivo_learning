"""Lesson target and presentation rules for a generation request (LJ WS1).

A learner enrolled in grade 7 who works at grade 5 in math must be taught the
grade-7 objective, presented at grade 5. learning-svc resolves that split
(``LessonTarget`` in ``adaptive-lesson-planner.ts``) and sends it here as three
optional request fields:

* ``target_objective``: the enrolled-grade skill the lesson teaches
  (``{skillId, title?, gradeBand | grade, standardCode?, framework?}``);
* ``bridge_skills``: lower-grade prerequisite skills used as scaffolds;
* ``presentation_rules`` (``presentation-rules/1``): how the objective is
  presented at the delivery level. The per-band values come from the content
  pack's math-load band table; this module only declares the minimal shape it
  renders, so any rule it cannot render is refused (extra fields forbidden)
  rather than silently dropped.

All three are optional. A request without them builds exactly the prompt it
built before.
"""

from __future__ import annotations

import re

from pydantic import AliasChoices, BaseModel, ConfigDict, Field, field_validator
from pydantic.alias_generators import to_camel

PRESENTATION_RULES_VERSION = "presentation-rules/1"

MAX_BRIDGE_SKILLS = 12
_TEXT_MAX = 200
_CONTROL_RE = re.compile(r"[\x00-\x1f\x7f\u2028\u2029]+")
_SPACE_RE = re.compile(r"\s{2,}")
_REPRESENTATION_RE = re.compile(r"^[a-z0-9][a-z0-9 _-]{0,59}$")


def normalize_grade_token(raw: str | None) -> str | None:
    """Return "K" or "1".."12" from a grade label ("7", "Grade 7", "kindergarten"), else None."""
    if not raw:
        return None
    s = str(raw).strip().upper()
    if s in ("K", "KINDERGARTEN", "0"):
        return "K"
    m = re.search(r"\b(\d{1,2})\b", s)
    if m:
        n = int(m.group(1))
        if 1 <= n <= 12:
            return str(n)
    return None


def _clean(value: str | None, limit: int = _TEXT_MAX) -> str:
    """One line of plain text: these strings are rendered into a system prompt."""
    if not value:
        return ""
    text = _SPACE_RE.sub(" ", _CONTROL_RE.sub(" ", str(value))).strip()
    return text[:limit]


def _require_grade(value: str) -> str:
    grade = normalize_grade_token(value)
    if grade is None:
        raise ValueError("must name a grade (K or 1-12)")
    return grade


# learning-svc sends camelCase keys inside these objects; snake_case is
# accepted as well so a Python caller can use either.
class TargetObjective(BaseModel):
    """The enrolled-grade objective the lesson must teach."""

    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True, extra="ignore")

    skill_id: str = Field(min_length=1, max_length=200)
    title: str | None = Field(default=None, max_length=300)
    grade_band: str = Field(validation_alias=AliasChoices("gradeBand", "grade_band", "grade"))
    standard_code: str | None = Field(default=None, max_length=60)
    framework: str | None = Field(default=None, max_length=60)

    @field_validator("grade_band")
    @classmethod
    def _grade(cls, value: str) -> str:
        return _require_grade(value)


class BridgeSkill(BaseModel):
    """A prerequisite skill used as a scaffold toward the target objective."""

    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True, extra="ignore")

    skill_id: str = Field(min_length=1, max_length=200)
    title: str | None = Field(default=None, max_length=300)
    grade_band: str | None = Field(
        default=None, validation_alias=AliasChoices("gradeBand", "grade_band", "grade")
    )
    standard_code: str | None = Field(default=None, max_length=60)

    @field_validator("grade_band")
    @classmethod
    def _grade(cls, value: str | None) -> str | None:
        return None if value is None else _require_grade(value)


class PresentationRules(BaseModel):
    """``presentation-rules/1``: delivery-level presentation for one lesson.

    Every field except ``delivery_level`` is optional; an absent rule is simply
    not stated. ``allowed_denominators: []`` means no fractions and
    ``max_decimal_places: 0`` means no decimals.
    """

    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True, extra="forbid")

    version: str = PRESENTATION_RULES_VERSION
    delivery_level: str
    vocabulary: str | None = Field(default=None, max_length=300)
    max_sentence_words: int | None = Field(default=None, ge=3, le=60)
    readability_ceiling_fk: float | None = Field(default=None, ge=0, le=16)
    max_operand: int | None = Field(default=None, ge=1)
    allowed_denominators: list[int] | None = Field(default=None, max_length=20)
    max_decimal_places: int | None = Field(default=None, ge=0, le=6)
    max_steps: int | None = Field(default=None, ge=1, le=10)
    required_representations: list[str] | None = Field(default=None, max_length=6)
    # Provenance of the values, e.g. "content-pack/math-load-bands@1".
    source: str | None = Field(default=None, max_length=120)

    @field_validator("version")
    @classmethod
    def _version(cls, value: str) -> str:
        if value != PRESENTATION_RULES_VERSION:
            raise ValueError(
                f"unsupported version; this build renders {PRESENTATION_RULES_VERSION}"
            )
        return value

    @field_validator("delivery_level")
    @classmethod
    def _delivery(cls, value: str) -> str:
        return _require_grade(value)

    @field_validator("allowed_denominators")
    @classmethod
    def _denominators(cls, value: list[int] | None) -> list[int] | None:
        if value is None:
            return None
        if any(d < 2 or d > 1000 for d in value):
            raise ValueError("denominators must be between 2 and 1000")
        return sorted(set(value))

    @field_validator("required_representations")
    @classmethod
    def _representations(cls, value: list[str] | None) -> list[str] | None:
        if value is None:
            return None
        cleaned = [v.strip().lower() for v in value]
        if any(not _REPRESENTATION_RE.match(v) for v in cleaned):
            raise ValueError("representations are short lowercase names, e.g. tape_diagram")
        return cleaned


def _grade_label(grade: str) -> str:
    return "kindergarten" if grade == "K" else f"grade {grade}"


def _skill_line(skill: dict) -> str:
    title = _clean(skill.get("title") or skill.get("skillId") or skill.get("skill_id"))
    code = _clean(skill.get("standardCode") or skill.get("standard_code"), 60)
    grade = normalize_grade_token(
        skill.get("gradeBand") or skill.get("grade_band") or skill.get("grade")
    )
    return title + (f" ({code})" if code else "") + (f" [{_grade_label(grade)}]" if grade else "")


def _presentation_lines(rules: dict) -> list[str]:
    lines: list[str] = []
    vocabulary = _clean(rules.get("vocabulary"), 300)
    if vocabulary:
        lines.append(f"- Vocabulary: {vocabulary}")
    if rules.get("maxSentenceWords") is not None:
        lines.append(f"- Sentences: at most {rules['maxSentenceWords']} words each.")
    if rules.get("readabilityCeilingFk") is not None:
        lines.append(
            f"- Readability: at or below Flesch-Kincaid grade {rules['readabilityCeilingFk']:g}."
        )
    if rules.get("maxOperand") is not None:
        lines.append(
            f"- Numbers: no number in a problem or answer is larger than {rules['maxOperand']}."
        )
    denominators = rules.get("allowedDenominators")
    if denominators is not None:
        lines.append(
            "- Fractions: use only the denominators "
            + ", ".join(str(d) for d in denominators)
            + "."
            if denominators
            else "- Fractions: do not use fractions."
        )
    places = rules.get("maxDecimalPlaces")
    if places is not None:
        lines.append(
            f"- Decimals: at most {places} decimal place{'s' if places != 1 else ''}."
            if places
            else "- Decimals: do not use decimals."
        )
    if rules.get("maxSteps") is not None:
        lines.append(f"- Steps: each problem takes at most {rules['maxSteps']} steps to solve.")
    representations = rules.get("requiredRepresentations")
    if representations:
        names = " or ".join(r.replace("_", " ").replace("-", " ") for r in representations)
        lines.append(f"- Representation: every worked example and practice item shows a {names}.")
    return lines


def render_lesson_target_block(
    *,
    grade_target: str,
    delivery_level: str,
    target_objective: dict | None,
    bridge_skills: list | None,
    presentation_rules: dict | None,
) -> str:
    """The system-prompt block naming the objective and how it is presented.

    Empty when the request carries none of the three fields, so legacy
    prompts are unchanged.
    """
    if not target_objective and not bridge_skills and not presentation_rules:
        return ""
    objective_grade = (
        normalize_grade_token(
            (target_objective or {}).get("gradeBand") or (target_objective or {}).get("grade")
        )
        or normalize_grade_token(grade_target)
        or _clean(grade_target, 20)
    )
    reading_level = normalize_grade_token(delivery_level) or _clean(delivery_level, 20)
    presentation_level = (
        normalize_grade_token((presentation_rules or {}).get("deliveryLevel")) or reading_level
    )

    lines = ["## Lesson Target and Presentation"]
    if target_objective:
        lines.append(
            f"Target objective ({_grade_label(objective_grade)}): {_skill_line(target_objective)}. "
            "Every explanation, example, practice item and check teaches and assesses this objective."
        )
    else:
        lines.append(
            f"Target objective: the {_grade_label(objective_grade)} objective named in the request."
        )
    delivery_line = f"Delivery level: {_grade_label(presentation_level)}"
    if reading_level != presentation_level:
        delivery_line += f" (reading demand {_grade_label(reading_level)})"
    lines.append(delivery_line + ".")

    bridges = [b for b in (bridge_skills or []) if isinstance(b, dict)]
    if objective_grade != presentation_level:
        directive = (
            f"Teach the {_grade_label(objective_grade)} target objective and present it at "
            f"the {_grade_label(presentation_level)} delivery level"
        )
        lines.append(
            directive + (", using the bridge skills below as scaffolds." if bridges else ".")
        )
    else:
        lines.append(f"Teach and present the target objective at {_grade_label(objective_grade)}.")
    if bridges:
        lines.append("Bridge skills (scaffolds only):")
        lines.extend(f"- {_skill_line(b)}" for b in bridges[:MAX_BRIDGE_SKILLS])
        lines.append(
            "A bridge skill supports the target objective; it never replaces it. Do not say or "
            "imply that a bridge skill is the lesson's objective."
        )

    rule_lines = _presentation_lines(presentation_rules or {})
    if rule_lines:
        lines.append(
            f"Presentation rules for {_grade_label(presentation_level)} (apply to every "
            "explanation, example, practice item, hint and answer):"
        )
        lines.extend(rule_lines)
    return "\n".join(lines)
