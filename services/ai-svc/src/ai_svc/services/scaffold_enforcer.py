"""Baseline presentation limits and the early-learning observation flow."""

from __future__ import annotations

from collections.abc import Iterable
from dataclasses import dataclass
from typing import Any, Literal, get_args

FUNCTIONING_LEVELS = (
    "STANDARD",
    "SUPPORTED",
    "LOW_VERBAL",
    "NON_VERBAL",
    "PRE_SYMBOLIC",
)


ReadingLoad = Literal["none", "symbols", "short", "grade"]
ChoiceLoad = Literal[2, 3, 4, 6]
BASELINE_DEFAULT_CHOICES: ChoiceLoad = 4
# Local character budgets for the upstream reading-load bands.
BASELINE_STEM_LIMITS: dict[ReadingLoad, int | None] = {
    "none": 0,
    "symbols": 60,
    "short": 180,
    "grade": None,
}


def support_context_choice_load(support_context: Any) -> int | None:
    if not isinstance(support_context, dict):
        return None
    value = support_context.get("choice_load")
    return value if isinstance(value, int) and value in get_args(ChoiceLoad) else None


def normalize_level(raw: str | None) -> str:
    if not raw:
        return "STANDARD"
    upper = raw.strip().upper()
    return upper if upper in FUNCTIONING_LEVELS else "STANDARD"


@dataclass
class ScaffoldViolation:
    code: str
    message: str


@dataclass
class ScaffoldEvaluation:
    ok: bool
    violations: list[ScaffoldViolation]


def evaluate_item(
    item: dict[str, Any],
    *,
    reading_load: ReadingLoad = "grade",
    choice_load: ChoiceLoad = BASELINE_DEFAULT_CHOICES,
) -> ScaffoldEvaluation:
    """Check a generated question against resolved presentation limits."""
    violations: list[ScaffoldViolation] = []
    stem = str(item.get("questionText", "") or "").strip()
    max_stem_chars = BASELINE_STEM_LIMITS[reading_load]
    if max_stem_chars is not None and len(stem) > max_stem_chars:
        violations.append(
            ScaffoldViolation(
                code="STEM_TOO_LONG",
                message=f"Stem is {len(stem)} chars; reading load allows max {max_stem_chars}.",
            )
        )

    options = item.get("options")
    if isinstance(options, list) and len(options) > choice_load:
        violations.append(
            ScaffoldViolation(
                code="TOO_MANY_OPTIONS",
                message=f"{len(options)} options provided; choice load allows max {choice_load}.",
            )
        )

    return ScaffoldEvaluation(ok=not violations, violations=violations)


def enforce_batch(
    questions: Iterable[dict[str, Any]],
    *,
    reading_load: ReadingLoad = "grade",
    choice_load: ChoiceLoad = BASELINE_DEFAULT_CHOICES,
) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    """Partition a batch of generated items into (allowed, rejected)
    by presentation limits. Items remain in their original order within each
    bucket. Rejected items are returned with a ``_scaffoldViolations``
    array appended so the route layer can audit them.
    """
    allowed: list[dict[str, Any]] = []
    rejected: list[dict[str, Any]] = []
    for q in questions:
        if not isinstance(q, dict):
            continue
        verdict = evaluate_item(q, reading_load=reading_load, choice_load=choice_load)
        if verdict.ok:
            allowed.append(q)
            continue
        rejected.append({
            **q,
            "_scaffoldViolations": [
                {"code": v.code, "message": v.message} for v in verdict.violations
            ],
        })
    return allowed, rejected


# ---------------------------------------------------------------------------
# PRE_SYMBOLIC observation flow
# ---------------------------------------------------------------------------


# Curated observation prompts the caregiver fills in offline. These are
# NOT multiple-choice — they are short Likert / yes-no items that ask
# the caregiver to describe what the learner can already do. The 7
# domains mirror SUBJECTS so the downstream consumer can render them
# the same way.
_PRE_SYMBOLIC_DOMAINS = (
    ("math", "Number & Quantity"),
    ("ela", "Language & Communication"),
    ("science", "Curiosity & Exploration"),
    ("speech", "Vocalisation & Sound"),
    ("sel", "Social-Emotional Connection"),
    ("life_skills", "Daily Routines"),
    ("executive_function", "Attention & Regulation"),
)


def build_pre_symbolic_observation_payload(
    learner_id: str | None = None,
) -> dict[str, Any]:
    """Return the curated observation checklist used in place of an
    LLM-generated baseline for PRE_SYMBOLIC learners. Same response
    shape as the AI baseline so the parent UI doesn't need a separate
    code path: each prompt looks like a 3-option question with values
    ``yes`` / ``emerging`` / ``not_yet``.
    """

    questions: list[dict[str, Any]] = []
    prompts_by_domain: dict[str, tuple[str, ...]] = {
        "math": (
            "Does the learner notice when an object is removed from a set?",
            "Does the learner reach for 'more' when an item is offered repeatedly?",
            "Does the learner respond differently to one item vs. many?",
        ),
        "ela": (
            "Does the learner orient to a familiar voice within 5 seconds?",
            "Does the learner respond to their name being called?",
            "Does the learner use a consistent sign or gesture for a need?",
        ),
        "science": (
            "Does the learner explore objects with hands, mouth, or eyes?",
            "Does the learner show interest in cause-and-effect (e.g. button → light)?",
            "Does the learner track a moving object across midline?",
        ),
        "speech": (
            "Does the learner produce sounds when alone or with caregiver?",
            "Does the learner imitate sounds the caregiver makes?",
            "Does the learner change vocal tone for different needs?",
        ),
        "sel": (
            "Does the learner accept comfort from a familiar caregiver?",
            "Does the learner make eye contact for 2+ seconds when greeted?",
            "Does the learner show calming signals (relaxed body, soft sounds)?",
        ),
        "life_skills": (
            "Does the learner anticipate steps in a known routine (e.g. mealtime)?",
            "Does the learner accept a new sensory experience for 30+ seconds?",
            "Does the learner indicate hunger / thirst / discomfort consistently?",
        ),
        "executive_function": (
            "Does the learner sustain attention on a preferred object for 30+ seconds?",
            "Does the learner shift attention when a new sound or person enters?",
            "Does the learner resume an activity after a brief interruption?",
        ),
    }

    options = [
        {"value": "yes", "label": "Yes, consistently"},
        {"value": "emerging", "label": "Emerging / sometimes"},
        {"value": "not_yet", "label": "Not yet"},
    ]

    idx = 0
    for key, _label in _PRE_SYMBOLIC_DOMAINS:
        for prompt in prompts_by_domain.get(key, ()):
            idx += 1
            questions.append({
                "id": f"ps-{key}-{idx}",
                "subject": key,
                "questionText": prompt,
                "options": options,
                # Observation prompts have no scored "correct" answer —
                # we pick "emerging" as the neutral anchor so the
                # downstream validator (which still requires correctAnswer
                # ∈ options[].value) doesn't reject the payload.
                "correctAnswer": "emerging",
                "difficulty": "observation",
                "interactionType": "observation_checklist",
                "functioningLevelTag": "PRE_SYMBOLIC",
            })

    return {
        "questions": questions,
        "source": "pre_symbolic_observation",
        "learnerId": learner_id,
    }
