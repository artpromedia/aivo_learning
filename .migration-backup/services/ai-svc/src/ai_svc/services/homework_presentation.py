"""How homework help is PRESENTED to this learner (HW-3).

The governed access plan (step size, choice count, hint policy, break policy,
response mode, audio support, examples required) reaches homework through the
minimised learner context tutor-svc builds (``brain_context.access_plan``) or
the per-subject instructional context (``access.accessPlan``). Before HW-3 the
homework path read neither: the prompt block was empty and the reply quality
gate got ``None``.

This module turns the plan — or, when there is none, the per-subject delivery
band and functioning level — into a concrete, checkable *step contract*:

  * ``derive_step_contract``  plan / band / level → StepContract
  * ``render_step_contract``  the contract as a prompt block the model follows
  * ``check_step_contract``   a reply → the contract rules it breaks

``check_step_contract`` is deterministic, so behaviour is testable with a
stubbed model: a reply that breaks the contract is regenerated once with a
correction (routes/homework.py). The plan is never re-derived or overridden
here — only read; the band/level fallback applies only when no plan exists.
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Any

#: Response modes where the learner answers by picking, not by composing.
CHOICE_RESPONSE_MODES = frozenset({"aac", "partner_assisted", "switch", "eye_gaze", "touch"})
_CHOICE_LEVELS = frozenset({"LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"})
_SUPPORTED_LEVELS = frozenset({"SUPPORTED", *_CHOICE_LEVELS})

_STEP_LIMITS: dict[str, tuple[int, int]] = {
    # step size → (max sentences per reply, max questions per reply)
    "micro": (3, 1),
    "small": (5, 1),
    "standard": (8, 2),
}

#: Break cadence (minutes) by break policy; ``minimal`` = only on request.
BREAK_CADENCE_MINUTES: dict[str, int | None] = {"frequent": 5, "standard": 10, "minimal": None}


@dataclass(frozen=True)
class StepContract:
    step_size: str
    step_size_source: str  # "access_plan" | "band" | "level" | "default"
    max_sentences: int
    max_questions: int
    choice_based: bool
    choice_count: int | None
    examples_required: int
    hint_policy: str | None
    break_policy: str | None
    response_mode: str | None
    audio_support: bool


def homework_access_plan(
    brain_context: dict[str, Any] | None, instructional_context: dict[str, Any] | None
) -> dict[str, Any] | None:
    """The governed access plan for this turn, or None. The learner context's
    copy wins; the instructional context's is the same plan when both exist."""
    plan = (brain_context or {}).get("access_plan")
    if isinstance(plan, dict) and plan:
        return plan
    access = (instructional_context or {}).get("access")
    if isinstance(access, dict):
        ic_plan = access.get("accessPlan")
        if isinstance(ic_plan, dict) and ic_plan:
            return ic_plan
    return None


def _band_number(band: Any) -> int | None:
    text = str(band or "").strip().upper()
    if text in ("K", "PREK", "PRE-K", "0"):
        return 0
    match = re.match(r"^(?:GRADE\s*)?(\d{1,2})", text)
    return int(match.group(1)) if match else None


def _step_from_band(band: Any) -> str | None:
    n = _band_number(band)
    if n is None:
        return None
    if n <= 2:
        return "micro"
    if n <= 5:
        return "small"
    return "standard"


def derive_step_contract(
    access_plan: dict[str, Any] | None,
    *,
    delivery_band: Any = None,
    functioning_level: str = "STANDARD",
) -> StepContract:
    plan = access_plan or {}
    level = str(functioning_level or "STANDARD").upper()

    step = plan.get("stepSize")
    if step in _STEP_LIMITS:
        step_size, source = str(step), "access_plan"
    else:
        from_band = _step_from_band(delivery_band)
        step_size, source = (from_band, "band") if from_band else ("standard", "default")
        # Higher support needs never get a LARGER step than the level allows.
        if level in _CHOICE_LEVELS and step_size != "micro":
            step_size, source = "micro", "level"
        elif level in _SUPPORTED_LEVELS and step_size == "standard":
            step_size, source = "small", "level"
    max_sentences, max_questions = _STEP_LIMITS[step_size]

    response_mode = plan.get("responseMode")
    response_mode = str(response_mode) if isinstance(response_mode, str) else None
    choice_based = (response_mode in CHOICE_RESPONSE_MODES) or level in _CHOICE_LEVELS
    raw_count = plan.get("choiceCount")
    if isinstance(raw_count, int) and not isinstance(raw_count, bool) and raw_count >= 1:
        choice_count: int | None = raw_count
    else:
        choice_count = 2 if choice_based else None

    examples = plan.get("examplesRequired")
    examples_required = (
        examples if isinstance(examples, int) and not isinstance(examples, bool) else 0
    )
    return StepContract(
        step_size=step_size,
        step_size_source=source,
        max_sentences=max_sentences,
        max_questions=max_questions,
        choice_based=choice_based,
        choice_count=choice_count,
        examples_required=max(0, examples_required),
        hint_policy=plan.get("hintPolicy") if isinstance(plan.get("hintPolicy"), str) else None,
        break_policy=plan.get("breakPolicy") if isinstance(plan.get("breakPolicy"), str) else None,
        response_mode=response_mode,
        audio_support=plan.get("audioSupport") is True,
    )


def render_step_contract(contract: StepContract, *, break_due: bool = False) -> str:
    lines = [
        "## How to present THIS reply (server-derived step contract — follow it exactly)",
        f"- Step size: {contract.step_size}. Write at most {contract.max_sentences} short "
        f"sentences and ask at most {contract.max_questions} question(s).",
    ]
    if contract.choice_based and contract.choice_count:
        lines.append(
            f"- The student answers by choosing. End the reply with EXACTLY "
            f"{contract.choice_count} short numbered choices, one per line "
            f'("1) ...", "2) ..."). Never more, never fewer. Never mark which choice is right.'
        )
    elif contract.choice_count:
        lines.append(f"- If you offer choices, offer at most {contract.choice_count}.")
    if contract.response_mode in ("aac", "partner_assisted", "switch", "eye_gaze"):
        lines.append(
            f"- The student responds via {contract.response_mode}: keep each choice to a few "
            "words, and never treat the way they respond as a sign of what they understand."
        )
    if contract.examples_required:
        lines.append(
            f"- This learner needs {contract.examples_required} worked example(s) of a "
            "PARALLEL problem (different numbers, different answer) before trying their own."
        )
    if contract.audio_support:
        lines.append("- The reply may be read aloud: write it so it works when heard.")
    if break_due:
        lines.append(
            "- It is time for a short break: in ONE gentle sentence, offer the student a "
            "short break before the next step. Do not make it sound like a reward or a punishment."
        )
    return "\n".join(lines)


_SENTENCE_SPLIT = re.compile(r"(?<=[.!?])\s+|\n+")
_CHOICE_LINE = re.compile(r"^\s*(?:\(?[1-9][.)]|\(?[A-Ha-h][.)]|[-•*])\s+\S")


def _prose_lines(reply: str) -> tuple[list[str], list[str]]:
    lines = [ln for ln in reply.splitlines() if ln.strip()]
    choices = [ln for ln in lines if _CHOICE_LINE.match(ln)]
    prose = [ln for ln in lines if not _CHOICE_LINE.match(ln)]
    return prose, choices


def check_step_contract(reply: str, contract: StepContract) -> list[str]:
    """The contract rules a reply breaks (empty = it follows the contract)."""
    violations: list[str] = []
    prose, choices = _prose_lines(reply)
    sentences = [s for s in _SENTENCE_SPLIT.split(" ".join(prose)) if s.strip()]
    if len(sentences) > contract.max_sentences:
        violations.append(f"too_many_sentences:{len(sentences)}>{contract.max_sentences}")
    questions = " ".join(prose).count("?")
    if questions > contract.max_questions:
        violations.append(f"too_many_questions:{questions}>{contract.max_questions}")
    if contract.choice_based and contract.choice_count:
        if len(choices) != contract.choice_count:
            violations.append(f"choice_count:{len(choices)}!={contract.choice_count}")
    elif contract.choice_count and len(choices) > contract.choice_count:
        violations.append(f"choice_count:{len(choices)}>{contract.choice_count}")
    return violations


def correction_block(contract: StepContract, violations: list[str]) -> str:
    rules = [f"at most {contract.max_sentences} short sentences"]
    rules.append(f"at most {contract.max_questions} question(s)")
    if contract.choice_based and contract.choice_count:
        rules.append(f'end with EXACTLY {contract.choice_count} numbered choices ("1) ...")')
    return (
        "## PRESENTATION CORRECTION (previous reply rejected)\n"
        f"Your previous reply did not follow this learner's step contract ({', '.join(violations)}). "
        f"Rewrite it with {', '.join(rules)}. Keep the same help, and still do not give the answer."
    )
