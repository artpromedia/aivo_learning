"""Adapt homework assignments to learner's Brain profile.

Generates functioning-level-specific adaptations:
- STANDARD: Rephrase for clarity, add step-by-step scaffolding
- SUPPORTED: Simplify language, add visual cues, reduce choices to 3
- LOW_VERBAL: Picture-supported format, 2 choices, audio-first
- NON_VERBAL: Parent adaptation guide with real objects
- PRE_SYMBOLIC: Parent adaptation guide with sensory activities
"""

from __future__ import annotations

import json
import logging
import re
from collections import Counter
from collections.abc import Sequence
from dataclasses import dataclass, field
from fractions import Fraction
from typing import Any

from ..log_redaction import content_digest
from ..routing.errors import SelfHostedUnavailable
from ..services.answer_withholding import (
    check_reply,
    derive_expected_answer,
    enforce_answer_withholding,
)
from ..services.budget_caps import require_tenant_budget
from ..services.content_exclusions import build_content_exclusions_block
from ..services.generation_support import (
    GenerationSupportDenied,
    check_generation_support,
    generation_support_instruction,
)
from ..services.homework_presentation import homework_access_plan
from ..services.llm_gateway import generate_completion_self_hosted
from ..services.self_hosted_route import is_aivo_model

logger = logging.getLogger(__name__)

# ── model policy (owner, 2026-10-25) ─────────────────────────────────────
# Homework is served by AIVO's own models through model-serving-svc. These
# chains are named and all-AIVO, and ``self_hosted_completion`` below never
# cascades to a hosted vendor: when nothing self-hosted serves, the typed
# ``SelfHostedUnavailable`` is the answer. The one exception is decided
# outside this module (owner decision D2, 2026-11-29): typed Homework Helper
# text may use the consented Anthropic backup inside the hosted window, through
# ``services.homework_text.homework_text_completion``. Photos, scans and
# handwriting never do.
HOMEWORK_ADAPTATION_MODEL_CHAIN: tuple[str, ...] = ("aivo-educore", "aivo-tutor", "aivo-reasoner")
HOMEWORK_CHAT_MODEL_CHAIN: tuple[str, ...] = ("aivo-tutor", "aivo-educore", "aivo-reasoner")

# Pinned against the shared Phase 0 parity fixture by the homework adapter tests.
_SUPPORT_COMMUNICATION_MODES = frozenset({
    "speech", "speech_limited", "aac_symbols", "aac_text", "sign", "tactile",
    "typing", "gesture", "pre_intentional",
})
_LEGACY_COMMUNICATION_MODES = _SUPPORT_COMMUNICATION_MODES | {
    "verbal", "mixed", "limited_verbal", "non_verbal", "pre_symbolic",
    "aac_device", "aac", "sign_language", "unknown",
}


async def self_hosted_completion(
    system_prompt: str,
    user_prompt: str,
    *,
    model_chain: Sequence[str],
    hosted_allowed: bool = False,
    temperature: float = 0.7,
    max_tokens: int = 2000,
    tenant_id: str | None = None,
    routing: Any = None,
    prompt_version: str | None = None,
    response_format: dict | None = None,
) -> dict:
    """The strict, owned-only model entry point of homework.

    ``hosted_allowed`` must be False and every chain entry an ``aivo-*``
    model; anything else fails closed with ``SelfHostedUnavailable`` before
    a model is called. Delegates to ``generate_completion_self_hosted`` (the
    routed AIVO pools, then the AIVO-only plane ladder). It never reaches a
    hosted vendor, for any tenant: homework adaptation calls it directly, and
    typed Homework Helper text goes through
    ``services.homework_text.homework_text_completion``, the one explicit
    entry point that may add the consented hosted backup (decision D2).

    ``response_format`` (C2) is a bounded JSON Schema handed to the plane as
    its ``responseSchema``: homework chat sends the coaching action schema,
    so the plane constrains and checks the answer before the route validates
    it again. Callers that send none are unchanged."""
    chain = [str(m) for m in model_chain]
    refused = [m for m in chain if not is_aivo_model(m)]
    if hosted_allowed or refused or not chain:
        raise SelfHostedUnavailable(
            task_type=None,
            attempted=[{"model": m, "outcome": "refused_hosted_entry"} for m in refused]
            or [{"model": "hosted", "outcome": "refused_hosted_entry"}],
        )
    structured: dict[str, Any] = (
        {"response_format": response_format} if response_format is not None else {}
    )
    return await generate_completion_self_hosted(
        system_prompt=system_prompt,
        user_prompt=user_prompt,
        temperature=temperature,
        max_tokens=max_tokens,
        model_chain=chain,
        tenant_id=tenant_id,
        prompt_version=prompt_version,
        routing=routing,
        **structured,
    )


# The module-level name the adapter calls (and tests stub): self-hosted only.
generate_completion = self_hosted_completion

# BX07 contract item 5: a model-proposed key is accepted only when short and
# non-empty; anything else is no key (the validator's pattern layer still runs).
_MAX_EXPECTED_ANSWER_CHARS = 64

# Placeholder strings a model emits instead of JSON null for an open-ended
# problem. Stored as a key they would make the validator false-flag harmless
# hints ("Answers will vary, so tell me yours!"), so they are no key at all.
_PLACEHOLDER_KEYS = frozenset(
    {
        "null",
        "none",
        "nil",
        "undefined",
        "n/a",
        "na",
        "n.a",
        "not applicable",
        "unknown",
        "tbd",
        "varies",
        "it varies",
        "answer varies",
        "answers vary",
        "answers will vary",
        "answer will vary",
        "answers may vary",
        "answer may vary",
        "will vary",
        "may vary",
        "open-ended",
        "open ended",
        "no single answer",
        "no one answer",
        "no answer",
        "no correct answer",
        "no specific answer",
        "any answer",
        "student's answer",
        "students answer",
        "own answer",
        "various",
        "multiple answers",
        "subjective",
    }
)


def _is_placeholder_key(text: str) -> bool:
    norm = re.sub(r"\s+", " ", text.strip().lower()).strip(" .!?()[]\"'`")
    if not norm or not re.search(r"\w", norm):
        return True  # "-", "--", "?", "…"
    return norm in _PLACEHOLDER_KEYS


def _format_key(value: Fraction) -> str:
    if value.denominator == 1:
        return str(value.numerator)
    return f"{value.numerator}/{value.denominator}"


def resolve_expected_answer(original: str, proposed: Any = None) -> str | None:
    """The server-held key for one problem: derived deterministically for a
    one-simple-expression math problem, else the model's proposal when it is
    a non-empty string of at most 64 characters, else None."""
    derived = derive_expected_answer(original)
    if derived is not None:
        return _format_key(derived)
    if proposed is None or isinstance(proposed, (dict, list, bool)):
        return None
    text = str(proposed).strip()
    if not text or len(text) > _MAX_EXPECTED_ANSWER_CHARS or "\n" in text:
        return None
    if _is_placeholder_key(text):
        return None
    return text


def _soft_reading_check(assignment: AdaptedAssignment, reading_demand_band: str) -> None:
    """Four-area Discovery P04: a NON-blocking readability check of the adapted
    problem text against the reading-demand band. Logs when the estimated grade
    exceeds the band ceiling; never rewrites or drops the adaptation (the
    structural quality gate owns hard failures, and the original-problem
    fallbacks are preserved)."""
    try:
        from ..services.quality_gate import flesch_kincaid_grade, readability_ceiling

        ceiling = readability_ceiling(reading_demand_band)
        text = " ".join(p.adapted or p.original or "" for p in assignment.adapted_problems).strip()
        if not text:
            return
        fk = flesch_kincaid_grade(text)
        if fk is not None and fk > ceiling:
            logger.info(
                "homework_adapter: adapted reading load %.1f exceeds demand band ceiling %.1f "
                "(band=%s) — served, flagged for observability",
                fk,
                ceiling,
                reading_demand_band,
            )
    except Exception as exc:  # never let a soft check break the adaptation
        logger.debug("homework_adapter: soft reading check skipped: %s", exc)


# HW-2 / owner decision HW-D5: the Sprint 06 "self-regulation hub" hand-off
# that POSTed {profile: {}} — with no service credential — to homework-svc's
# step engine after every adaptation is DELETED. The step engine was never
# reachable from a client; homework runs on the one tutor-svc path.


@dataclass
class AdaptedProblem:
    problem_number: int
    original: str
    adapted: str
    scaffolding: str = ""
    accommodation_notes: str = ""
    visual_supports: list[str] = field(default_factory=list)
    choices: list[str] = field(default_factory=list)
    parent_guide: str = ""
    # BX07: the server-held answer key. tutor-svc stores it server-side and
    # strips it from EVERY client-facing response and from the homework chat
    # context's adapted_problems — it only ever reaches the validator.
    expected_answer: str | None = None

    def to_dict(self) -> dict[str, Any]:
        return {
            "problem_number": self.problem_number,
            "original": self.original,
            "adapted": self.adapted,
            "scaffolding": self.scaffolding,
            "accommodation_notes": self.accommodation_notes,
            "visual_supports": self.visual_supports,
            "choices": self.choices,
            "parent_guide": self.parent_guide,
            "expected_answer": self.expected_answer,
        }


@dataclass
class AdaptedAssignment:
    original_summary: str
    adapted_problems: list[AdaptedProblem]
    parent_guide: str = ""
    estimated_minutes: int = 15
    functioning_level: str = "STANDARD"
    model: str = ""
    # Four-area Discovery P04: content-free provenance of the instructional
    # context the adaptation was produced under, so a later homework session can
    # tell whether the stored adaptation is still current.
    instructional_context_fingerprint: str | None = None
    delivery_band: str | None = None
    delivery_band_source: str | None = None
    reading_demand_band: str | None = None

    def to_dict(self) -> dict[str, Any]:
        return {
            "original_summary": self.original_summary,
            "adapted_problems": [p.to_dict() for p in self.adapted_problems],
            "parent_guide": self.parent_guide,
            "estimated_minutes": self.estimated_minutes,
            "functioning_level": self.functioning_level,
            "model": self.model,
            "instructional_context_fingerprint": self.instructional_context_fingerprint,
            "delivery_band": self.delivery_band,
            "delivery_band_source": self.delivery_band_source,
            "reading_demand_band": self.reading_demand_band,
        }


_ADAPTATION_RULES: dict[str, str] = {
    "STANDARD": (
        "- Rephrase for maximum clarity\n"
        "- Add step-by-step scaffolding for complex problems\n"
        "- Maintain 4 choices for MCQ\n"
        "- Add worked examples when appropriate\n"
        "- Use age-appropriate vocabulary"
    ),
    "SUPPORTED": (
        "- Simplify language to 2-3 grade levels below\n"
        "- Add visual cue descriptions (e.g., [PICTURE: red apple])\n"
        "- Reduce MCQ choices to 3\n"
        "- Extend time estimate by 1.5x\n"
        "- Break long problems into smaller sub-steps\n"
        "- Use bold for key words"
    ),
    "LOW_VERBAL": (
        "- Use picture-supported format\n"
        "- Max 2 answer choices (large picture cards)\n"
        "- One sentence per line\n"
        "- Include parent mediation notes\n"
        "- 5-minute segments max\n"
        "- Use concrete, familiar vocabulary only"
    ),
    "NON_VERBAL": (
        "- Convert to parent guide format\n"
        "- Map problems to real-world objects\n"
        "- Focus on functional skill equivalents\n"
        "- Include cause-and-effect activities\n"
        "- Provide sensory engagement alternatives\n"
        "- No screen-based work expected"
    ),
    "PRE_SYMBOLIC": (
        "- Full parent guide mode\n"
        "- Map to sensory exploration activities\n"
        "- Focus on engagement and awareness\n"
        "- Provide observation checklist for parent\n"
        "- Include functional play suggestions\n"
        "- No academic expectations — focus on participation"
    ),
}

_LEVEL_MAX_CHOICES = {
    "STANDARD": 4,
    "SUPPORTED": 3,
    "LOW_VERBAL": 2,
    "NON_VERBAL": 0,
    "PRE_SYMBOLIC": 0,
}

_LEVEL_MAX_SENTENCES = {
    "STANDARD": 6,
    "SUPPORTED": 4,
    "LOW_VERBAL": 1,
    "NON_VERBAL": 3,
    "PRE_SYMBOLIC": 2,
}

_ADAPTATION_PROMPT = """Adapt these homework problems for a learner with the following profile.

## Brain Context
- Functioning Level: {functioning_level}
- Communication Mode: {communication_mode}
- Delivery Level (adapt the presentation to this): {grade_level}
- Reading Demand (keep ALL wording at or below this reading level): {reading_demand}
- Active Accommodations: {accommodations}
- Instruction language: {language} — write every adapted problem, scaffold, choice and
  note in this language (keep numbers, symbols and proper names as they are)
- Delivery Level Parameters:
  - Max sentences per block: {max_sentences}
  - Max choices: {max_choices}

{access_plan_block}
## Objective (do NOT change)
{objective} Keep each problem's academic objective and answer intact — adapt only
the presentation (wording, scaffolding, reading load), never the difficulty of
the underlying skill.

## Adaptation Rules for {functioning_level}
{adaptation_rules}

## Problems to Adapt
{problems_text}

## Required Output
Return a JSON object:
{{
  "original_summary": "Brief description of the original assignment",
  "adapted_problems": [
    {{
      "problem_number": 1,
      "original": "original problem text",
      "adapted": "adapted problem text at learner's level",
      "scaffolding": "hints or sentence starters; a worked example ONLY for a parallel problem with different numbers and a different answer — never solve this problem or state its answer",
      "accommodation_notes": "accommodations applied",
      "visual_supports": ["[PICTURE: description]"],
      "choices": ["simplified choices if MCQ"],
      "parent_guide": "guide for parent/caregiver if needed",
      "expected_answer": "the short final answer to the ORIGINAL problem (e.g. \"42\", \"3/4\", \"B\"), or null when there is no single answer. It is kept server-side to check hints and is never shown to the learner — do NOT put it in any other field."
    }}
  ],
  "parent_guide": "overall guide for parent support (required for LOW_VERBAL, NON_VERBAL, PRE_SYMBOLIC)",
  "estimated_minutes": 15
}}

Return ONLY the JSON object."""


def _context_band(brain_context: dict[str, Any]) -> str | None:
    band = brain_context.get("delivery_band")
    if isinstance(band, dict) and band.get("band"):
        return str(band["band"])
    return None


def _homework_communication_modes(
    brain_context: dict[str, Any], support_context: object
) -> str:
    modes = support_context.get("communication_modes") if isinstance(support_context, dict) else None
    if isinstance(modes, list):
        codes = dict.fromkeys(
            mode for mode in modes
            if isinstance(mode, str) and mode in _SUPPORT_COMMUNICATION_MODES
        )
        if codes:
            return ", ".join(codes)

    # Keep the minimised legacy context authoritative over raw brain signals.
    for block, key in (
        ("access_settings", "communication_mode"),
        ("disability_signals", "communication_mode"),
        ("disability_signals", "communication_needs"),
    ):
        context = brain_context.get(block)
        mode = context.get(key) if isinstance(context, dict) else None
        if isinstance(mode, str) and mode in _LEGACY_COMMUNICATION_MODES:
            return mode
    return "verbal"


async def adapt_homework(
    extracted_problems: list[dict[str, Any]],
    brain_context: dict[str, Any],
    subject: str = "math",
    tenant_id: str | None = None,
    instructional_context: dict[str, Any] | None = None,
    functioning_level: str | None = None,
    support_context: dict[str, Any] | None = None,
) -> AdaptedAssignment:
    # CC-07 follow-up: the adaptation is a hosted call and must be charged to
    # the learner's tenant — the explicit ``tenant_id`` the route resolved, or
    # the tenant carried in the brain context. Raises TenantBudgetRequired
    # (typed, BEFORE the fallback-wrapping try below) when neither is present.
    tenant = require_tenant_budget(
        tenant_id or str(brain_context.get("tenant_id") or ""), purpose="homework.adapt"
    )
    # HW-1 step 2: an explicit level from the caller (tutor-svc, which knows
    # whether the approved profile was read) wins; the brain row is the
    # legacy source. A missing profile is SUPPORTED upstream, never STANDARD.
    functioning_level = functioning_level or (
        (brain_context.get("functioning_level_profile") or {}).get("level", "STANDARD")
    )
    support = support_context if support_context is not None else brain_context.get("support_context")
    communication_mode = _homework_communication_modes(brain_context, support)
    # Four-area Discovery P04: prefer the SUBJECT-specific instructional context
    # (delivery band + reading demand) over the aggregate delivery_level, which
    # was the enrolled/aggregate θ band and never subject-specific (B6). The
    # class objective is preserved — only the presentation adapts.
    alignment = brain_context.get("curriculum_alignment") or {}
    ic_fingerprint = ic_delivery_source = reading_demand_band = None
    objective = "Teach at the enrolled grade objective."
    if instructional_context:
        op = instructional_context.get("operational", {})
        obj = instructional_context.get("classObjective", {})
        grade_level = (
            op.get("deliveryBand")
            or alignment.get("delivery_level")
            or alignment.get("grade_band")
            or _context_band(brain_context)
        )
        reading_demand_band = op.get("readingDemandBand")
        ic_fingerprint = instructional_context.get("fingerprint")
        ic_delivery_source = op.get("deliveryBandSource")
        target = obj.get("targetCurriculumGrade")
        if target:
            objective = f"Grade {target} objective."
    else:
        # Legacy path: prefer the baseline-derived delivery_level, then the
        # enrolled grade_band. NEVER a hardcoded grade.
        grade_level = (
            alignment.get("delivery_level")
            or alignment.get("grade_band")
            # HW-3: the minimised learner context's labelled band (per-subject,
            # or the aggregate as a labelled fallback).
            or _context_band(brain_context)
        )
    if not grade_level:
        logger.warning(
            "homework_adapter: no delivery_level/grade_band in curriculum_alignment; "
            "adapting without a grade anchor"
        )
        grade_level = "not specified — infer an appropriate level from the problems themselves"
    reading_demand = reading_demand_band or "match the delivery level above"
    accommodations = brain_context.get("active_accommodations", [])

    # HW-3: the governed access plan and the instruction language reach the
    # adaptation, not only the chat. The plan's choiceCount caps choices.
    from ..services.prompt_builder import (
        LANGUAGE_NAMES,
        _build_access_plan_block,
        _effective_locale,
    )

    access_plan = homework_access_plan(brain_context, instructional_context)
    access_plan_block = _build_access_plan_block(access_plan) + "\n" if access_plan else ""
    language = LANGUAGE_NAMES.get(_effective_locale(None, brain_context), "English")

    max_choices = _LEVEL_MAX_CHOICES.get(functioning_level, 4)
    plan_choices = (access_plan or {}).get("choiceCount")
    if isinstance(plan_choices, int) and not isinstance(plan_choices, bool) and plan_choices >= 1:
        max_choices = min(max_choices, plan_choices)
    max_sentences = _LEVEL_MAX_SENTENCES.get(functioning_level, 6)
    rules = _ADAPTATION_RULES.get(functioning_level, _ADAPTATION_RULES["STANDARD"])

    problems_text = ""
    for p in extracted_problems:
        problems_text += (
            f"\nProblem {p.get('number', '?')}: {p.get('problem_text', p.get('text', ''))}\n"
        )
        if p.get("extracted_choices") or p.get("choices"):
            choices = p.get("extracted_choices") or p.get("choices", [])
            problems_text += f"Choices: {', '.join(choices)}\n"
        if p.get("detected_equations_latex") or p.get("equations_latex"):
            eqs = p.get("detected_equations_latex") or p.get("equations_latex", [])
            problems_text += f"Equations: {', '.join(eqs)}\n"

    prompt = _ADAPTATION_PROMPT.format(
        functioning_level=functioning_level,
        communication_mode=communication_mode,
        grade_level=grade_level,
        reading_demand=reading_demand,
        objective=objective,
        accommodations=", ".join(accommodations)
        if isinstance(accommodations, list)
        else str(accommodations),
        max_sentences=max_sentences,
        max_choices=max_choices,
        language=language,
        access_plan_block=access_plan_block,
        adaptation_rules=rules,
        problems_text=problems_text,
    )

    def _with_provenance(assignment: AdaptedAssignment) -> AdaptedAssignment:
        if isinstance(support, dict):
            visible = assignment.to_dict()
            for problem in visible["adapted_problems"]:
                problem.pop("expected_answer")
            failed = [
                gate["gate"]
                for gate in check_generation_support(json.dumps(visible, ensure_ascii=False), support)
                if not gate["passed"]
            ]
            if failed:
                raise GenerationSupportDenied(failed)
        assignment.instructional_context_fingerprint = ic_fingerprint
        assignment.delivery_band = grade_level if instructional_context else None
        assignment.delivery_band_source = ic_delivery_source
        assignment.reading_demand_band = reading_demand_band
        return assignment

    system_prompt = "You are an expert special education teacher who adapts homework for learners with diverse needs."
    exclusions = build_content_exclusions_block(support)
    if exclusions:
        system_prompt += "\n\n" + exclusions
    generation_support = generation_support_instruction(support)
    if generation_support:
        system_prompt += "\n\nGoverned presentation requirements:\n" + generation_support

    try:
        result = await generate_completion(
            system_prompt=system_prompt,
            user_prompt=prompt,
            max_tokens=3000,
            temperature=0.4,
            tenant_id=tenant,
            model_chain=HOMEWORK_ADAPTATION_MODEL_CHAIN,
            hosted_allowed=False,
        )

        adapted = _parse_adaptation_response(result["content"])
        adapted.functioning_level = functioning_level
        adapted.model = result.get("model", "")

        passed, issues = _validate_adaptation_quality(
            adapted, extracted_problems, functioning_level, subject
        )
        if not passed:
            logger.warning(
                "Adaptation quality gate failed",
                extra={"issues_sha256": content_digest(issues), "issue_count": len(issues)},
            )
            return _with_provenance(
                AdaptedAssignment(
                    original_summary="Quality gate failed — using original problems",
                    adapted_problems=[
                        _fallback_problem_from_source(p, i)
                        for i, p in enumerate(extracted_problems)
                    ],
                    functioning_level=functioning_level,
                    model=adapted.model,
                )
            )
        if issues:
            logger.info(
                "Adaptation quality warnings",
                extra={"issues_sha256": content_digest(issues), "issue_count": len(issues)},
            )

        _backfill_source_fidelity_fields(adapted, extracted_problems)

        # BX07: server-held keys, then answer-withholding on what the child
        # will read (scaffolding / worked example, adapted text).
        await _apply_answer_withholding(
            adapted, extracted_problems, locale=_adapter_locale(brain_context)
        )

        # Four-area Discovery P04: a SOFT reading-demand check — the adaptation
        # is served regardless (the structural gate above owns hard failures),
        # but an over-band reading load is logged for observability so a
        # persistently high-demand adaptation is visible.
        if reading_demand_band:
            _soft_reading_check(adapted, reading_demand_band)

        return _with_provenance(adapted)

    except GenerationSupportDenied:
        # The selected fallback has been checked too, so a refusal cannot
        # trigger another path that serves the excluded content.
        raise
    except SelfHostedUnavailable:
        # Model policy: fail closed with the typed result — no hosted retry,
        # no silent "adaptation failed" that hides the availability state.
        raise
    except Exception as e:
        logger.error("Homework adaptation failed: %s", e)
        return _with_provenance(
            AdaptedAssignment(
                original_summary="Adaptation failed",
                adapted_problems=[
                    _fallback_problem_from_source(p, i)
                    for i, p in enumerate(extracted_problems)
                ],
                functioning_level=functioning_level,
            )
        )


# Red-team HW-05 + G03: quantities are matched as SIGNED number tokens
# (integers, decimals, simple fractions, a unary minus directly attached to
# the digits). "x = -3" → "x = 3" now fails — the pre-fix unsigned match let
# the sign silently flip.
_NUMBER_RE = re.compile(r"(?<![\w.])-?\d+(?:[.,/]\d+)*")

# G03: number+unit pairs. Changing "5 km" to "5 miles" preserves the digits
# but not the quantity; the pair (number, unit family) must survive. Synonyms
# map into one family so legitimate equivalent notation stays acceptable.
_UNIT_FAMILIES: dict[str, str] = {}
for family, words in {
    "km": ["km", "kilometer", "kilometers", "kilometre", "kilometres"],
    "m": ["m", "meter", "meters", "metre", "metres"],
    "cm": ["cm", "centimeter", "centimeters", "centimetre", "centimetres"],
    "mm": ["mm", "millimeter", "millimeters", "millimetre", "millimetres"],
    "mi": ["mi", "mile", "miles"],
    "ft": ["ft", "foot", "feet"],
    "yd": ["yd", "yard", "yards"],
    "kg": ["kg", "kilogram", "kilograms"],
    "g": ["g", "gram", "grams"],
    "mg": ["mg", "milligram", "milligrams"],
    "lb": ["lb", "lbs", "pound", "pounds"],
    "oz": ["oz", "ounce", "ounces"],
    "l": ["l", "liter", "liters", "litre", "litres"],
    "ml": ["ml", "milliliter", "milliliters", "millilitre", "millilitres"],
    "hr": ["hr", "hrs", "hour", "hours"],
    "min": ["min", "mins", "minute", "minutes"],
    "sec": ["sec", "secs", "second", "seconds"],
}.items():
    for w in words:
        _UNIT_FAMILIES[w] = family
_UNIT_PAIR_RE = re.compile(
    r"(-?\d+(?:[.,/]\d+)*)\s*(" + "|".join(sorted(_UNIT_FAMILIES, key=len, reverse=True)) + r")\b",
    re.IGNORECASE,
)

# G03: operation classes. "Subtract 3 from 7" → "Add 3 and 7" keeps both
# digits but flips the task; every operation class the SOURCE expresses must
# still be expressed by the served text. The lexicon is deliberately
# generous with synonyms so faithful rewording passes; this check runs for
# math/science subjects only — ELA rewrites legitimately drop these words.
_OPERATION_LEXICON: dict[str, tuple[str, ...]] = {
    "add": (
        "add", "adds", "added", "adding", "plus", "sum", "total", "altogether",
        "in all", "combined", "combine", "join", "joins", "gains", "gained",
    ),
    "subtract": (
        "subtract", "subtracts", "subtracted", "subtracting", "minus",
        "difference", "take away", "takes away", "took away", "taken away",
        "fewer", "left over", "left", "remain", "remains", "remaining",
        "lost", "loses", "gave away", "gives away",
    ),
    "multiply": (
        "multiply", "multiplies", "multiplied", "multiplying", "times",
        "product", "twice", "double", "doubled", "triple", "tripled",
    ),
    "divide": (
        "divide", "divides", "divided", "dividing", "quotient",
        "split equally", "share equally", "shared equally", "shares equally",
        "equal groups", "each group", "per",
    ),
}  # fmt: skip
_MATHLIKE_SUBJECTS = ("math", "science")


def _number_multiset(text: str) -> Counter[str]:
    return Counter(_NUMBER_RE.findall(str(text or "")))


def _unit_pair_multiset(text: str) -> Counter[tuple[str, str]]:
    return Counter(
        (num, _UNIT_FAMILIES[unit.lower()]) for num, unit in _UNIT_PAIR_RE.findall(str(text or ""))
    )


def _operation_classes(text: str) -> set[str]:
    lowered = f" {str(text or '').lower()} "
    found: set[str] = set()
    for cls, words in _OPERATION_LEXICON.items():
        for w in words:
            if re.search(rf"(?<![a-z]){re.escape(w)}(?![a-z])", lowered):
                found.add(cls)
                break
    return found


def _negative_token_survives(token: str, served: str) -> bool:
    """A kept "-3" may legitimately be spelled out ("negative 3" / "minus 3")."""
    magnitude = token.lstrip("-")
    return bool(
        re.search(rf"(?:negative|minus)\s+{re.escape(magnitude)}(?![\d])", served, re.IGNORECASE)
    )


def _normalized_choice(choice: Any) -> str:
    return " ".join(str(choice).strip().lower().split())


def _source_text_of(problem: dict[str, Any]) -> str:
    return str(problem.get("problem_text", problem.get("text", "")) or "")


def _source_choices_of(problem: dict[str, Any]) -> list[str]:
    raw = problem.get("extracted_choices") or problem.get("choices") or []
    return [str(c) for c in raw if str(c).strip()]


def _source_visual_supports_of(problem: dict[str, Any]) -> list[str]:
    supports: list[str] = []
    seen: set[str] = set()

    def _add(item: str) -> None:
        cleaned = item.strip()
        key = cleaned.lower()
        if cleaned and key not in seen:
            seen.add(key)
            supports.append(cleaned)

    raw_supports = problem.get("visual_supports") or []
    if isinstance(raw_supports, list):
        for entry in raw_supports:
            _add(str(entry))

    diagram = str(problem.get("diagram_description") or "").strip()
    if diagram:
        _add(diagram if diagram.lower().startswith("diagram:") else f"Diagram: {diagram}")

    equations = problem.get("detected_equations_latex") or problem.get("equations_latex") or []
    if isinstance(equations, list):
        for eq in equations:
            eq_str = str(eq).strip()
            if eq_str:
                _add(eq_str if eq_str.lower().startswith("equation:") else f"Equation: {eq_str}")

    return supports


def _source_accommodation_notes_of(problem: dict[str, Any]) -> str:
    return str(problem.get("accommodation_notes") or "").strip()


def _fallback_problem_from_source(problem: dict[str, Any], index: int) -> AdaptedProblem:
    source_text = _source_text_of(problem)
    return AdaptedProblem(
        problem_number=problem.get("number", index + 1),
        original=source_text,
        adapted=source_text,
        choices=_source_choices_of(problem),
        visual_supports=_source_visual_supports_of(problem),
        accommodation_notes=_source_accommodation_notes_of(problem),
        expected_answer=resolve_expected_answer(source_text, problem.get("expected_answer")),
    )


def _backfill_source_fidelity_fields(
    adapted: AdaptedAssignment, original_problems: list[dict[str, Any]]
) -> None:
    source_by_number = {
        str(src.get("number", i + 1)): src for i, src in enumerate(original_problems)
    }
    for problem in adapted.adapted_problems:
        source = source_by_number.get(str(problem.problem_number))
        if source is None:
            continue
        if not str(problem.original or "").strip():
            problem.original = _source_text_of(source)
        existing_lower = {str(v).strip().lower() for v in (problem.visual_supports or [])}
        for support in _source_visual_supports_of(source):
            if support.lower() not in existing_lower:
                problem.visual_supports.append(support)
                existing_lower.add(support.lower())
        if not str(problem.accommodation_notes or "").strip():
            source_notes = _source_accommodation_notes_of(source)
            if source_notes:
                problem.accommodation_notes = source_notes


_NEGATION_PATTERNS: tuple[re.Pattern[str], ...] = (
    re.compile(r"(?<![a-z])(?:not|cannot|never|false|incorrect|untrue|wrong)(?![a-z])", re.IGNORECASE),
    re.compile(r"(?<![a-z])none\s+of(?![a-z])", re.IGNORECASE),
    re.compile(r"\b[a-z]+n['\u2019]t\b", re.IGNORECASE),
)
_EXCEPTION_PATTERN = re.compile(
    r"(?<![a-z])(?:except|excluding|other\s+than)(?![a-z])", re.IGNORECASE
)
_SUPERLATIVE_MIN_PATTERN = re.compile(
    r"(?<![a-z])(?:least|smallest|minimum|fewest|lowest)(?![a-z])", re.IGNORECASE
)


def _polarity_classes(text: str) -> set[str]:
    sample = str(text or "")
    classes: set[str] = set()
    if any(p.search(sample) for p in _NEGATION_PATTERNS):
        classes.add("negation")
    if _EXCEPTION_PATTERN.search(sample):
        classes.add("exception")
    if _SUPERLATIVE_MIN_PATTERN.search(sample):
        classes.add("minimum_qualifier")
    return classes


def _validate_adaptation_quality(
    adapted: AdaptedAssignment,
    original_problems: list[dict[str, Any]],
    functioning_level: str,
    subject: str = "math",
) -> tuple[bool, list[str]]:
    """Fidelity gate for a proposed adaptation (red-team HW-05 + G03 + BH03).

    HARD failures (the originals are served instead — the safe
    source-preserving fallback):
      - missing/extra/duplicate/reordered items — exact 1-to-1 source sequence is required
      - a source quantity (SIGNED number token) missing from the served text
        ("x = -3" → "x = 3" fails; "negative 3" spelled out is accepted)
      - a dropped negation/exception/minimum qualifier ("NOT", "EXCEPT", "FALSE", "LEAST")
      - a changed number+unit pair for math/science ("5 km" → "5 miles" fails;
        "5 kilometres" is the same family and passes)
      - a dropped operation class for math/science ("Subtract 3 from 7" →
        "Add 3 and 7" fails; "take 3 away from 7" is subtract-class and passes)
      - a changed/dropped answer choice — without an answer key, pruning
        choices can prune the correct answer, so the choice SET is immutable
      - empty adapted text

    These are deterministic structural checks, not proof of full semantic
    equivalence — equivalence beyond them needs qualified review (G03).
    Presentation-level concerns (length, parent guide) stay soft issues: the
    adaptation is served and the issue is logged.
    """
    issues: list[str] = []
    hard: list[str] = []
    max_sentences = _LEVEL_MAX_SENTENCES.get(functioning_level, 6)
    subject_key = str(subject or "").strip().lower()

    if len(adapted.adapted_problems) == 0 and len(original_problems) > 0:
        return False, ["No adapted problems generated"]

    # Exact 1-to-1 source-item coverage and sequence order, keyed by problem number.
    expected_order = [str(src.get("number", i + 1)) for i, src in enumerate(original_problems)]
    source_by_number: dict[str, dict[str, Any]] = {
        str(src.get("number", i + 1)): src for i, src in enumerate(original_problems)
    }
    adapted_numbers = [str(p.problem_number) for p in adapted.adapted_problems]
    missing_items = [n for n in expected_order if n not in adapted_numbers]
    if missing_items:
        hard.append(f"Source problems missing from adaptation: {', '.join(missing_items)}")
    if len(adapted_numbers) != len(set(adapted_numbers)):
        hard.append("Duplicate problem numbers in adaptation")
    if not missing_items and adapted_numbers != expected_order:
        hard.append(
            f"Problem sequence order changed: expected {expected_order}, got {adapted_numbers}"
        )

    for p in adapted.adapted_problems:
        source = source_by_number.get(str(p.problem_number))
        if source is None:
            hard.append(f"Problem {p.problem_number}: not present in the source assignment")
            continue

        served = p.adapted or p.original
        if not served:
            hard.append(f"Problem {p.problem_number}: empty adapted text")
            continue

        # Immutable quantities: every SIGNED number token in the source must
        # survive into the served text (scaffolding may ADD numbers; it may
        # never lose or change a source quantity or its sign).
        source_text = _source_text_of(source)
        served_with_choices = f"{served} {' '.join(str(c) for c in p.choices)}"
        source_numbers = _number_multiset(source_text)
        served_numbers = _number_multiset(served_with_choices)
        lost = source_numbers - served_numbers
        if lost:
            truly_lost = sorted(
                tok
                for tok in lost
                if not (tok.startswith("-") and _negative_token_survives(tok, served_with_choices))
            )
            if truly_lost:
                hard.append(
                    f"Problem {p.problem_number}: source quantities changed or missing: "
                    f"{', '.join(truly_lost)}"
                )

        # BH03: Negation / exception / minimum-qualifier preservation across ALL domains.
        source_polarity = _polarity_classes(source_text)
        served_polarity = _polarity_classes(served)
        lost_polarity = set()
        for cls in source_polarity:
            if cls == "exception":
                if "exception" not in served_polarity and "negation" not in served_polarity:
                    lost_polarity.add(cls)
            elif cls not in served_polarity:
                lost_polarity.add(cls)
        if lost_polarity:
            hard.append(
                f"Problem {p.problem_number}: source polarity/qualifier dropped: "
                + ", ".join(sorted(lost_polarity))
            )

        # G03 (math/science): a number's UNIT and the task's OPERATION are part
        # of the quantity/relationship, not presentation.
        if subject_key in _MATHLIKE_SUBJECTS:
            lost_units = _unit_pair_multiset(source_text) - _unit_pair_multiset(served_with_choices)
            if lost_units:
                hard.append(
                    f"Problem {p.problem_number}: source unit quantities changed or missing: "
                    + ", ".join(f"{n} {u}" for n, u in sorted(lost_units))
                )
            missing_ops = _operation_classes(source_text) - _operation_classes(served_with_choices)
            if missing_ops:
                hard.append(
                    f"Problem {p.problem_number}: source operation(s) no longer expressed: "
                    + ", ".join(sorted(missing_ops))
                )

        # Immutable choice set (order-insensitive). The previous behaviour
        # silently truncated choices to the functioning level's maximum, which
        # could drop the correct answer; a choice-count accommodation needs an
        # answer key and explicit modified-practice labelling, not truncation.
        source_choices = _source_choices_of(source)
        if source_choices:
            src_set = {_normalized_choice(c) for c in source_choices}
            adp_set = {_normalized_choice(c) for c in p.choices}
            if src_set != adp_set:
                hard.append(
                    f"Problem {p.problem_number}: answer choices changed "
                    f"(source {len(src_set)}, adapted {len(adp_set)})"
                )

        if max_sentences > 0:
            sentences = [s.strip() for s in p.adapted.split(".") if s.strip()]
            if len(sentences) > max_sentences * 2:
                issues.append(
                    f"Problem {p.problem_number}: adapted text too long ({len(sentences)} sentences)"
                )

    if functioning_level in ("NON_VERBAL", "PRE_SYMBOLIC") and not adapted.parent_guide:
        issues.append("Missing parent guide for NON_VERBAL/PRE_SYMBOLIC level")
        adapted.parent_guide = "Please work with your child using real objects and sensory activities related to each problem."

    return len(hard) == 0, hard + issues


def _parse_adaptation_response(text: str) -> AdaptedAssignment:
    try:
        clean = text.strip()
        if clean.startswith("```"):
            lines = clean.split("\n")
            clean = "\n".join(lines[1:-1]) if len(lines) > 2 else clean
        if clean.endswith("```"):
            clean = clean[:-3]
        data = json.loads(clean)
    except json.JSONDecodeError:
        logger.warning("Failed to parse adaptation JSON")
        return AdaptedAssignment(original_summary="Parse failed", adapted_problems=[])

    problems: list[AdaptedProblem] = []
    for p in data.get("adapted_problems", []):
        problems.append(
            AdaptedProblem(
                problem_number=p.get("problem_number", len(problems) + 1),
                original=p.get("original", ""),
                adapted=p.get("adapted", ""),
                scaffolding=p.get("scaffolding", ""),
                accommodation_notes=p.get("accommodation_notes", ""),
                visual_supports=p.get("visual_supports", []),
                choices=p.get("choices", []),
                parent_guide=p.get("parent_guide", ""),
                # A model PROPOSAL only — resolve_expected_answer validates it
                # (and prefers the deterministic derivation) before it is kept.
                expected_answer=p.get("expected_answer"),
            )
        )

    return AdaptedAssignment(
        original_summary=data.get("original_summary", ""),
        adapted_problems=problems,
        parent_guide=data.get("parent_guide", ""),
        estimated_minutes=data.get("estimated_minutes", 15),
    )


def _adapter_locale(brain_context: dict[str, Any]) -> str | None:
    """The learner's stored instruction language (same resolution as chat)."""
    try:
        from ..services.prompt_builder import _effective_locale

        return _effective_locale(None, brain_context or {})
    except Exception:
        return None


async def _apply_answer_withholding(
    adapted: AdaptedAssignment,
    original_problems: list[dict[str, Any]],
    *,
    locale: str | None = None,
) -> None:
    """BX07 contract item 5 + task (f), applied in place after the fidelity gate.

    For every adapted problem:
      * ``expected_answer`` is resolved server-side — derived deterministically
        from the SOURCE text for one-simple-expression math, else the model's
        proposal validated (non-empty, <= 64 chars), else None;
      * the scaffolding / worked-example text is checked with the
        answer-withholding validator at the ``scaffold`` rung (a parallel
        worked example is allowed; the child's own answer is not). A leak is
        replaced with the deterministic scaffold ladder step and the outcome
        recorded on ``aivo_answer_withholding_total{surface="homework_adapter"}``;
      * the adapted problem text itself must not carry its own answer — a
        leaking adaptation falls back to the source wording.
    """
    source_by_number: dict[str, dict[str, Any]] = {}
    for i, src in enumerate(original_problems):
        source_by_number[str(src.get("number", i + 1))] = src
    for p in adapted.adapted_problems:
        source = source_by_number.get(str(p.problem_number))
        original = _source_text_of(source) if source is not None else str(p.original or "")
        key = resolve_expected_answer(original, p.expected_answer)
        p.expected_answer = key
        choices = [str(c) for c in (p.choices or [])] or None

        if p.scaffolding and str(p.scaffolding).strip():
            enforced = await enforce_answer_withholding(
                str(p.scaffolding),
                None,
                surface="homework_adapter",
                expected_answer=key,
                problem_text=original,
                rung="scaffold",
                choices=choices,
                locale=locale,
            )
            if enforced.outcome != "pass":
                logger.warning(
                    "homework_adapter: scaffolding replaced by the ladder step (codes=%s)",
                    ",".join(enforced.first.codes),
                )
                p.scaffolding = enforced.text

        served = str(p.adapted or "")
        if served and served != original:
            verdict = check_reply(
                served,
                expected_answer=key,
                problem_text=original,
                rung="prompt",
                choices=choices,
            )
            if not verdict.ok:
                logger.warning(
                    "homework_adapter: adapted text carried its answer; source wording served "
                    "(codes=%s)",
                    ",".join(verdict.codes),
                )
                p.adapted = original
