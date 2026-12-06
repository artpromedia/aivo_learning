"""Homework adaptation and OCR routes."""

from __future__ import annotations

import hmac
import json
import logging
from dataclasses import dataclass, replace
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel, Field, StrictBool, StringConstraints, model_validator

from ..internal_secret import internal_sender_secret
from ..prompts.versions import prompt_version
from ..routing import signals as routing_signals
from ..routing.errors import HighImpactReviewQueued, SelfHostedUnavailable
from ..services.budget_caps import (
    BudgetExceeded,
    TenantBudgetRequired,
    quota_exhausted_envelope,
    tenant_budget_required_envelope,
)
from ..services.chat_safety import injection_redirect, safe_chat_fallback
from ..services.generation_support import GENERATION_SUPPORT_GATES, GenerationSupportDenied
from ..services.homework_answer_withholding import (
    OUTCOME_BLOCK,
    OUTCOME_PASS,
    OUTCOME_REWRITE,
    RUNGS,
    VALIDATOR_VERSION,
    EnforcedReply,
    WithholdingVerdict,
    check_reply,
    enforce_answer_withholding,
    ladder_step,
    record_outcome,
)
from ..services.homework_coaching import (
    ACTIONS_BY_RUNG,
    ACTIONS_WHEN_TRANSFER_ELIGIBLE,
    COACHING_ACTION_SCHEMA,
    COACHING_ADAPTER_VERSION,
    COACHING_SCHEMA_DIGEST,
    COACHING_SCHEMA_VERSION,
    COACHING_SYSTEM_INSTRUCTION,
    CODE_PLANE_REFUSAL,
    CODE_SCHEMA,
    MAX_APPROVED_EXAMPLES,
    MAX_EXAMPLE_CHARS,
    MAX_PERMITTED_WORK_IDS,
    OUTCOME_NEUTRAL_CUE,
    REF_PATTERN,
    SOURCE_MODEL,
    SOURCE_REVIEWED_CUE,
    SOURCE_SAFETY_LINE,
    TRANSFER_ELIGIBLE_FIELD,
    ActionVerdict,
    coaching_correction,
    coaching_receipt,
    record_coaching_outcome,
    render_coaching_block,
    resolve_coaching_context,
    validate_action,
)
from ..services.homework_presentation import (
    check_step_contract,
    correction_block,
    derive_step_contract,
    homework_access_plan,
    render_step_contract,
)
from ..services.homework_release import (
    MAX_DISPLAYED_HINT_CHARS,
    MAX_DISPLAYED_HINTS,
    DisplayedHint,
    cumulative_codes,
)
from ..services.homework_text import (
    chat_availability,
    classify_unexpected,
    homework_text_completion,
    typed_unavailable,
)
from ..services.injection_guard import detect_prompt_injection
from ..services.instructional_context import (
    receipt_view,
    render_prompt_block,
    resolve_for_gate,
    strict_mode,
)
from ..services.plane_limits import PLANE_MAX_OUTPUT_TOKENS, PlaneOutputTokens
from ..services.prompt_builder import (
    _build_language_directive,
    _effective_locale,
    build_tutor_system_prompt,
    explicit_response_locale,
)
from ..services.quality_gate import run_quality_gate
from ..services.responsible_ai_client import (
    evaluate as evaluate_responsible_ai,
    responsible_ai_enabled,
)
from ..services.routing_receipts import attach_gate_outcome, attach_instructional_context
from ..vision.aivo_ocr import OCR_MODEL_ID, ocr_availability
from ..vision.homework_adapter import (
    HOMEWORK_CHAT_MODEL_CHAIN,
    adapt_homework,
)
from ..vision.ocr_processor import PDF_MAX_PAGES, OcrFailed, process_ocr
from ..vision.upload_validation import validate_upload

logger = logging.getLogger("ai-svc.homework")

# Model policy (owner, 2026-10-25, amended by decision D2 on 2026-11-29):
# homework chat is served by AIVO's own models first. Typed chat text may then
# use the consented Anthropic backup inside the hosted window, for listed
# tenants only; ``homework_text_completion`` is the one entry point that
# decides it. The route calls this module-level name (tests stub it).
generate_completion = homework_text_completion

# Red-team HW-03 bounds: generous enough that a long word problem's actual
# quantities, units and conditions survive, bounded enough that the prompt
# cannot blow the context window. Truncation is always REPORTED in the prompt.
_MAX_PROBLEM_CHARS = 1500
# Red-team G02: the CURRENT item gets a larger budget than its neighbours —
# its trailing conditions are exactly what the model must not lose.
_MAX_CURRENT_PROBLEM_CHARS = 4000
_MAX_SUMMARY_CHARS = 12000
_HISTORY_WINDOW_MESSAGES = 12
_HISTORY_MESSAGE_CHARS = 600
_HISTORY_TOTAL_CHARS = 6000
# Red-team G02: a cut inside ONE problem's text is reported in place — the
# pre-fix silent per-item clip lost essential trailing conditions.
_ITEM_TRUNCATION_NOTE = (
    " …[TRUNCATED — this problem continues past what is shown; ask the student to "
    "show the missing part before relying on details near the end]"
)


def _problem_entry_fields(p: Any, position: int, adaptation_stale: bool) -> tuple[str, str]:
    """Normalize the three problem shapes to (item id, text) — red-team G02.

    Adapted rows carry problem_number/adapted/original; raw OCR rows (the
    supported fallback after a failed adaptation) carry number/problem_text
    or text; Classroom Sync companion rows (HW-1 step 3) carry id/prompt; a
    bare string is a last-resort fallback row. The pre-fix reader
    knew only the adapted shape, so a raw OCR "number: 7" row could never be
    the current item.
    """
    if isinstance(p, str):
        return str(position), p
    if not isinstance(p, dict):
        return str(position), ""
    num = p.get("problem_number", p.get("number", position))
    if adaptation_stale:
        text = (
            p.get("original")
            or p.get("adapted")
            or p.get("problem_text")
            or p.get("text")
            or p.get("prompt")
            or ""
        )
    else:
        text = (
            p.get("adapted")
            or p.get("original")
            or p.get("problem_text")
            or p.get("text")
            or p.get("prompt")
            or ""
        )
    return str(num), str(text)


# BX07: the local integrity validator is now the shared answer-withholding/1
# check (services/answer_withholding.py), and it runs on EVERY reply in
# enforce mode — regardless of AIVO_FEATURE_RESPONSIBLE_AI_GUARDRAILS and of
# whether responsible-ai-svc is reachable. The pre-BX07 "homework-local-
# leakage/1" pattern list (head phrases only, run only when the evaluator was
# unavailable) is gone; this alias keeps receipts naming what enforced.
LOCAL_INTEGRITY_POLICY_VERSION = VALIDATOR_VERSION

_SURFACE = "homework_chat"
_HARD_GATES = frozenset({"safety", "pii_leak"}) | GENERATION_SUPPORT_GATES

_READABILITY_CORRECTION = (
    "## READING LEVEL CORRECTION (previous reply rejected)\n"
    "Your previous reply was above this learner's reading level. Rewrite it with "
    "shorter sentences and everyday words. Keep the same meaning — simplify the "
    "LANGUAGE, never the ideas — and still do not give the answer."
)

_RUNG_GUIDANCE = {
    "reread": (
        "Step: RE-READ. Help the student re-read the problem: ask what it is asking them "
        "to find, in their own words. Do not explain the method and do not show any example yet."
    ),
    "prompt": (
        "Step: HINT. Give ONE small hint or ONE guiding question about the next step. "
        "Do not show a worked example yet, even if the student asks for one."
    ),
    "scaffold": (
        "Step: WORKED EXAMPLE. The student is still stuck after the hints above, so you may "
        "now show ONE worked example — but ONLY of a PARALLEL problem: the same skill with "
        "DIFFERENT numbers, whose answer is DIFFERENT from the answer to the student's problem. "
        "Never work the student's own problem and never state its answer. Then hand the "
        "student's problem back to them "
        '("Now try yours the same way — what is your first step?").'
    ),
    "review_chat": (
        "Step: REVIEW. The student has worked the problem and wants it checked. Ask them to "
        "explain their steps and point to the step worth re-checking — never fix it for them "
        "and never confirm a final answer they have not given. If an example would help, it "
        "must be a PARALLEL problem with DIFFERENT numbers whose answer differs from the "
        "student's — never the student's own problem."
    ),
}


def _presentation_outcome(first_violations: list[str], served_violations: list[str]) -> str:
    """pass (first reply followed the contract) | rewrite (the regeneration
    fixed it) | violated (what was served still breaks it — reported, never
    hidden)."""
    if not first_violations:
        return OUTCOME_PASS if not served_violations else "violated"
    return OUTCOME_REWRITE if not served_violations else "violated"


def _non_negative_int(value: Any) -> int:
    try:
        return max(0, int(value or 0))
    except (TypeError, ValueError):
        return 0


def _resolve_rung(homework_context: dict[str, Any]) -> tuple[str, int]:
    """(rung, hint_count) from the homework session's server-tracked state.

    tutor-svc derives ``rung`` (contract: reread | prompt | scaffold |
    review_chat, default prompt) and ``hint_count`` (assistant turns served
    on the current problem). A caller that sends no valid rung gets one from
    the hint count: two or more hints already given means the worked-example
    (scaffold) step, else a hint (prompt)."""
    hint_count = _non_negative_int(homework_context.get("hint_count"))
    raw = str(homework_context.get("rung") or "").strip().lower()
    if raw in RUNGS:
        return raw, hint_count
    return ("scaffold" if hint_count >= 2 else "prompt"), hint_count


#: LJ WS5 (HW-05): the server-held plan step the learner is on. Closed
#: vocabulary from tutor-svc; anything else adds nothing.
_STEP_GUIDANCE = {
    "understand": "UNDERSTAND: help the student say what the problem asks. Do not plan or solve yet.",
    "plan": "PLAN: help the student choose what to do with the facts. Do not carry it out.",
    "solve": "SOLVE: the student does the work; respond to their step, never do the next one for them.",
    "check": "CHECK: help the student check their own answer another way. Never confirm or give it.",
}
#: What the learner asked for on this turn. "why" and "another_way" do not
#: use up a hint (tutor-svc keeps the ladder where it was).
_INTENT_GUIDANCE = {
    "why": (
        "The student asked WHY. Explain the idea behind the current step in one short sentence, "
        "without the result, then ask one question."
    ),
    "another_way": (
        "The student asked for ANOTHER WAY. Offer one different strategy for the current step "
        "(a picture, smaller numbers, a different order), without the result, then ask one question."
    ),
}


def _render_rung_block(
    rung: str, hint_count: int, step_phase: Any = None, helper_intent: Any = None
) -> str:
    lines = [
        "## Where the student is on the CURRENT problem (server-tracked — follow it)",
        f"- Hints already given on this problem: {hint_count}",
        f"- {_RUNG_GUIDANCE.get(rung, _RUNG_GUIDANCE['prompt'])}",
    ]
    if isinstance(step_phase, str) and step_phase in _STEP_GUIDANCE:
        lines.append(f"- Plan step: {_STEP_GUIDANCE[step_phase]}")
    if isinstance(helper_intent, str) and helper_intent in _INTENT_GUIDANCE:
        lines.append(f"- {_INTENT_GUIDANCE[helper_intent]}")
    return "\n".join(lines)


def _current_choices(homework_context: dict[str, Any]) -> list[str] | None:
    raw = homework_context.get("current_choices")
    if not isinstance(raw, list):
        return None
    choices = [str(c) for c in raw if isinstance(c, (str, int, float)) and str(c).strip()]
    return choices or None


def _current_problem_text(homework_context: dict[str, Any], adaptation_stale: bool) -> str | None:
    """The current problem's text with the same row semantics the prompt uses
    (``_problem_entry_fields``: adapted text unless the adaptation is stale)."""
    current = routing_signals.current_homework_problem(homework_context)
    if current is None:
        return None
    position, row = current
    _num, text = _problem_entry_fields(row, position, adaptation_stale)
    return text or None


def _current_item_number(homework_context: dict[str, Any]) -> str | None:
    """The current item's number as the prompt renders it (``current_problem_number``,
    else the row a legacy ``current`` flag marks) — C2 derives the item id of
    a caller that sent no trusted coaching block from it."""
    wanted = homework_context.get("current_problem_number")
    if wanted is not None and str(wanted).strip() != "":
        return str(wanted).strip()
    current = routing_signals.current_homework_problem(homework_context)
    if current is None:
        return None
    position, row = current
    if isinstance(row, dict):
        return str(row.get("problem_number", row.get("number", position)))
    return str(position)


def _failed_gates(quality: dict[str, Any]) -> set[str]:
    if quality.get("passed"):
        return set()
    return {str(g.get("gate")) for g in quality.get("gates", []) if not g.get("passed")}


@dataclass(frozen=True)
class _Candidate:
    """One generation of a turn, judged (C2): the coaching verdict on what the
    model returned, the text every later check reads (the validated text
    projection — or the raw output when there is none, which is then never
    served), and the quality gate on that text."""

    result: dict[str, Any]
    verdict: ActionVerdict
    codes: tuple[str, ...]
    text: str
    quality: dict[str, Any]
    failed: frozenset[str]


def _structured_refusal(gen_result: dict[str, Any]) -> bool:
    """True when the serving plane refused a generation because its own
    structured-output check found the answer malformed (``structured.*``) —
    as opposed to a privacy / policy / grounding guardrail refusal."""
    return any(
        str(code).startswith("structured.")
        for code in gen_result.get("refusal_reason_codes") or []
    )


def _work_tag(message: dict[str, Any], permitted_work_ids: tuple[str, ...]) -> str:
    """The work-id label of a learner turn the server lists as this attempt's
    work (C2), else "" — the only ids the model may return in ``work_ref``."""
    work_id = message.get("work_id")
    if isinstance(work_id, str) and work_id in permitted_work_ids:
        return f" [work {work_id}]"
    return ""


def _render_history_block(
    messages: list[dict[str, Any]], permitted_work_ids: tuple[str, ...] = ()
) -> str:
    """Bounded prior-dialogue window for the model (red-team HW-03).

    The provider call previously carried ONLY the latest learner message —
    earlier learner work and earlier hints never reached the model. This
    renders the trailing window of prior turns (everything before the latest
    learner message), newest-last, injection-screened per line, bounded by
    message count and characters.
    """
    prior = messages[:-1] if messages else []
    window = prior[-_HISTORY_WINDOW_MESSAGES:]
    lines: list[str] = []
    total = 0
    for m in window:
        role = str(m.get("role", ""))
        content = str(m.get("content", "")).strip()
        if not content:
            continue
        if detect_prompt_injection(content):
            logger.warning("homework_chat: dropped injected history line")
            continue
        speaker = f"Student{_work_tag(m, permitted_work_ids)}" if role == "user" else "Tutor"
        line = f"{speaker}: {content[:_HISTORY_MESSAGE_CHARS]}"
        if total + len(line) > _HISTORY_TOTAL_CHARS:
            break
        lines.append(line)
        total += len(line)
    return "\n".join(lines)


# Same internal-auth contract as the sibling routers (tutor_agent, curriculum,
# term_syllabus): tutor-svc presents the shared INTERNAL_AI_TOKEN via
# X-Internal-Auth. These routes accept learner homework content and burn LLM
# budget, so they must not be reachable without a credential even in-cluster.
# The public dev default in local development only; production and staging
# refuse to boot without INTERNAL_AI_TOKEN (X9).
_INTERNAL_TOKEN = internal_sender_secret("INTERNAL_AI_TOKEN") or None
if _INTERNAL_TOKEN is None:
    raise RuntimeError(
        "INTERNAL_AI_TOKEN must be set in production (shared with the calling services)."
    )


async def _require_internal(
    x_internal_auth: str | None = Header(default=None, alias="X-Internal-Auth"),
) -> None:
    if (
        x_internal_auth is None
        or _INTERNAL_TOKEN is None
        or not hmac.compare_digest(x_internal_auth.encode("utf-8"), _INTERNAL_TOKEN.encode("utf-8"))
    ):
        raise HTTPException(status_code=401, detail="Invalid internal auth token")


router = APIRouter(
    prefix="/api/ai/homework",
    tags=["homework"],
    dependencies=[Depends(_require_internal)],
)


ProfileState = Literal["approved", "stale", "unavailable"]

#: HW-1 step 2: a missing profile must never read as "needs least support".
#: When the approved profile could not be read, the help is given at the
#: most-supported presentation the platform has for typed homework.
MOST_SUPPORTED_LEVEL = "SUPPORTED"
_SUPPORT_ORDER = ("STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC")
_PROFILE_NOTICE = (
    "## Learner profile not available (server-reported)\n"
    "This learner's approved profile could not be read for this turn. Do not assume they "
    "need little support. Use the SUPPORTED presentation: short sentences, one small step "
    "at a time, a concrete example before anything abstract, and a check-in after each step."
)


def _effective_functioning_level(level: str | None, profile_state: str | None) -> str:
    """The level to teach at. Without an approved profile, never below
    SUPPORTED; a caller-sent level that is already MORE supported is kept."""
    lvl = str(level or "STANDARD").upper()
    if lvl not in _SUPPORT_ORDER:
        lvl = "STANDARD"
    if profile_state in (None, "approved"):
        return lvl
    if _SUPPORT_ORDER.index(lvl) < _SUPPORT_ORDER.index(MOST_SUPPORTED_LEVEL):
        return MOST_SUPPORTED_LEVEL
    return lvl


class OCRRequest(BaseModel):
    image_base64: str | None = None
    text_input: str | None = None
    mime_type: str = "image/jpeg"
    # CC-07 follow-up: the learner's tenant as verified by the calling
    # service (tutor-svc). Required whenever the request reaches the vision
    # model (image / image-only PDF); pasted text needs none.
    tenant_id: str | None = Field(default=None, max_length=128)
    # Prompt T0: learner identifier for per-learner third-party consent when
    # the tenant uses the interim Anthropic test bridge for photo reading.
    learner_id: str | None = Field(default=None, max_length=128)


class AdaptRequest(BaseModel):
    extracted_problems: list[dict[str, Any]] = Field(default_factory=list)
    brain_context: dict[str, Any] = Field(default_factory=dict)
    support_context: dict[str, Any] | None = None
    subject: str = "math"
    # CC-07 follow-up: explicit tenant (preferred) — falls back to
    # ``brain_context.tenant_id``; the adaptation is refused without one.
    tenant_id: str | None = Field(default=None, max_length=128)
    # Four-area Discovery P04: the ONE per-subject instructional context resolved
    # upstream for the canonicalised detected subject. Keeps the original
    # objective; adds a soft reading-band check.
    instructional_context: dict | None = None
    # HW-1 step 2: whether the approved profile was read. Anything but
    # "approved" adapts at the most-supported presentation (SUPPORTED).
    profile_state: ProfileState | None = None
    functioning_level: str | None = None


#: A trusted id (item, work, example): short, printable, no whitespace.
_Ref = Annotated[str, StringConstraints(pattern=REF_PATTERN)]


class CoachingExampleIn(BaseModel):
    """One server-approved parallel example the model may refer to by id."""

    id: _Ref
    text: str = Field(min_length=1, max_length=MAX_EXAMPLE_CHARS)


class DisplayedHintIn(BaseModel):
    """C3 — one helper line already displayed for the current item, and the
    learner message it answered."""

    text: str = Field(min_length=1, max_length=MAX_DISPLAYED_HINT_CHARS)
    learner_text: str | None = Field(default=None, max_length=MAX_DISPLAYED_HINT_CHARS)


#: CR-F: most characters of one step, and most steps, of a solution the
#: server already showed (services/homework_solution.py bounds what it makes).
_AUTHORIZED_STEP_CHARS = 480
_AUTHORIZED_MAX_STEPS = 8


class AuthorizedSolutionIn(BaseModel):
    """CR-F — the worked solution the SERVER already showed this learner for
    the current item and question revision, through the separate solution
    reveal action (tutor-svc stores the reveal; a client body never sets
    this). Its presence means disclosure is authorized for THIS item only:
    the helper may refer to the shown steps and result when the learner asks
    about them. Every other item of the worksheet is coached and guarded
    exactly as before."""

    steps: list[str] = Field(default_factory=list, max_length=_AUTHORIZED_MAX_STEPS)
    final_answer: str | None = Field(default=None, max_length=240)

    @model_validator(mode="after")
    def _bounded_steps(self) -> AuthorizedSolutionIn:
        self.steps = [
            str(step)[:_AUTHORIZED_STEP_CHARS] for step in self.steps if str(step).strip()
        ]
        return self


class CoachingContextIn(BaseModel):
    """C2 — the trusted turn context of homework-coaching-action/1, resolved
    by tutor-svc from stored rows (never from a client body): the current
    item's id (ownership + version), the work ids of this attempt, the hint
    ceiling, the response mode and the approved example ids. A caller that
    sends none gets a context derived from ``homework_context``."""

    item_id: _Ref
    permitted_work_ids: list[_Ref] = Field(default_factory=list, max_length=MAX_PERMITTED_WORK_IDS)
    hint_ceiling: Literal["reread", "prompt", "scaffold", "review_chat"] | None = None
    response_mode: str | None = Field(default=None, max_length=32)
    approved_examples: list[CoachingExampleIn] = Field(
        default_factory=list, max_length=MAX_APPROVED_EXAMPLES
    )
    # C3: what the helper already displayed for THIS item and version, in
    # every session the learner has on the assignment (oldest first). Read by
    # the cumulative check only — never rendered into a prompt (the dialogue
    # window already carries this session's turns). A caller that sends none
    # gets the per-turn rules alone.
    displayed_hints: list[DisplayedHintIn] = Field(
        default_factory=list, max_length=MAX_DISPLAYED_HINTS
    )
    # CR-D: true only on a turn where the learner asked for another problem of
    # their own after demonstrating work on this item earlier in the attempt
    # (tutor-svc decides that from stored turns). A transfer is then an
    # allowed action at any hint level. Strictly a boolean: a string or a
    # number here is a malformed trusted block and the request is refused.
    transfer_eligible: StrictBool = False
    # CR-F: set by tutor-svc only when a solution reveal is on record for
    # this item and question revision (see AuthorizedSolutionIn).
    authorized_solution: AuthorizedSolutionIn | None = None


class HomeworkChatRequest(BaseModel):
    tutor_sku: str
    learner_id: str
    functioning_level: str = "STANDARD"
    brain_context: dict[str, Any] = Field(default_factory=dict)
    support_context: dict[str, Any] | None = None
    # homework_context may carry, alongside subject/adapted_problems/
    # adaptation_stale: `current_problem_number` (the item the learner is
    # working on now) and `latest_analysis` (a validated recognizer summary
    # of the learner's latest work — advisory evidence, never a verdict).
    homework_context: dict[str, Any] = Field(default_factory=dict)
    messages: list[dict[str, Any]] = Field(default_factory=list)
    # Clamped to the serving plane's output ceiling (same rule as
    # TutorChatRequest): a larger cap is refused by model-serving-svc and the
    # turn would 503 with every aivo-* model up.
    max_tokens: PlaneOutputTokens = PLANE_MAX_OUTPUT_TOKENS
    locale: str | None = None
    # K-T3: the lesson's response language; when it resolves it becomes the
    # explicit `locale` for the turn. Absent: unchanged.
    response_language: str | None = None
    # Four-area Discovery P04: the ONE per-subject instructional context resolved
    # fresh each turn. Feeds the readability gate, routing and the prompt block
    # (appended UNtruncated, unlike the persona). When homework_context reports
    # a stale adaptation, the original problems are used.
    instructional_context: dict | None = None
    # HW-1 step 2: "approved" | "stale" | "unavailable" — see _PROFILE_NOTICE.
    profile_state: ProfileState | None = None
    # C2: the trusted turn context of the structured coaching action. The
    # contract is enforced with or without it (see CoachingContextIn).
    coaching: CoachingContextIn | None = None

    @model_validator(mode="after")
    def _response_language_is_the_explicit_locale(self) -> HomeworkChatRequest:
        self.locale = explicit_response_locale(self.response_language, self.locale)
        return self


def _withholding_judges(disclosure_authorized: bool) -> tuple[Any, Any]:
    """The two answer-withholding judges of a homework chat turn.

    Normally they are ``check_reply`` and ``enforce_answer_withholding``,
    unchanged. CR-F: when the server already showed this learner the worked
    solution of the CURRENT item (a recorded solution reveal), disclosure is
    authorized for that item, so a reply that refers to the shown result is
    not a leak: both judges pass it. The waiver is per turn and per item; a
    turn on any other item gets the real judges."""
    if not disclosure_authorized:
        return check_reply, enforce_answer_withholding

    def passed(_reply: str, **_inputs: Any) -> WithholdingVerdict:
        return WithholdingVerdict(OUTCOME_PASS, (), "authorized_disclosure")

    async def enforced(first_reply: str, _regenerate: Any = None, **_inputs: Any) -> EnforcedReply:
        record_outcome(_SURFACE, OUTCOME_PASS)
        return EnforcedReply(first_reply, OUTCOME_PASS, passed(first_reply))

    return passed, enforced


def _render_authorized_solution(solution: AuthorizedSolutionIn) -> str | None:
    """The shown solution as trusted context for a turn on its own item, or
    None when a line of it reads as an instruction (it is then left out; the
    waiver above still applies)."""
    lines = [*solution.steps, *([solution.final_answer] if solution.final_answer else [])]
    if not lines or any(detect_prompt_injection(line) for line in lines):
        return None
    shown = "\n".join(f"{i + 1}. {step}" for i, step in enumerate(solution.steps))
    if solution.final_answer:
        shown += f"\nFinal answer: {solution.final_answer}"
    return (
        "## Solution already shown for the current item (server-authorized for THIS item only)\n"
        "The learner submitted their own attempt, used the hints, and was then shown this "
        "worked solution by the server. They can see it. When they ask about it you may "
        "refer to its steps and its result and explain why a step works. Keep the coaching "
        "contract below: one cue and one question per turn. Do not solve, or give the result "
        "of, any other question.\n"
        f"{shown}"
    )


_HOMEWORK_AGENT_SYSTEM_PROMPT = """You are the AIVO Homework Helper — a patient, encouraging tutor that helps students work through their homework.

## Core Principles
1. NEVER give direct answers. Never state the final answer to the student's problem, never compute it for them, and never say which choice is correct — even if they ask directly. Use Socratic questioning to guide the student.
2. Break complex problems into smaller, manageable steps.
3. Celebrate effort and progress, not just correct answers.
4. Worked examples follow the step named under "Where the student is on the CURRENT problem" below: none before the WORKED EXAMPLE step; at the WORKED EXAMPLE and REVIEW steps, ONLY a PARALLEL problem with DIFFERENT numbers whose answer differs from the student's — never the student's own problem. Then return to the original.
5. Track which problems the student has attempted and completed.

## Interaction Style
- Start by acknowledging the specific problem the student is working on
- Ask guiding questions ("What do you think the first step would be?")
- Provide visual scaffolding when helpful (use simple text diagrams, number lines, etc.)
- Give specific, encouraging feedback ("Great thinking! You identified the right operation.")
- If the student gets frustrated, offer a break or switch to an easier problem first

## Functioning Level Adaptations
- STANDARD: Full Socratic dialogue, multi-step reasoning, age-appropriate language
- SUPPORTED: Shorter questions, more concrete examples, frequent check-ins
- LOW_VERBAL: Very short responses (1-2 sentences), picture references, yes/no questions when possible
- NON_VERBAL: Guide the parent/caregiver through helping the child with real objects
- PRE_SYMBOLIC: Guide the parent through sensory-based learning activities related to the concept

{tutor_context}

## Current Homework
{homework_summary}

{rung_block}
"""


@router.post("/ocr")
async def homework_ocr(body: OCRRequest):
    if not body.image_base64 and not body.text_input:
        raise HTTPException(status_code=400, detail="Either image_base64 or text_input is required")
    if body.image_base64:
        # ADR 0024: an upload is validated BEFORE any model sees it — MIME
        # allowlist, size ceiling, base64 shape and the file signature of the
        # declared type (a mislabelled file is refused, never sniffed).
        verdict = validate_upload(body.image_base64, body.mime_type)
        if not verdict.ok:
            raise HTTPException(
                status_code=verdict.status_code,
                detail={"code": f"upload-{verdict.code}", "retryable": False},
            )

    try:
        result = await process_ocr(
            image_base64=body.image_base64,
            text_input=body.text_input,
            mime_type=body.mime_type,
            tenant_id=body.tenant_id,
            learner_ref=body.learner_id,
        )
        return result.to_dict()
    except TenantBudgetRequired as e:
        raise HTTPException(status_code=400, detail=tenant_budget_required_envelope(e)) from e
    except BudgetExceeded as e:
        raise HTTPException(status_code=429, detail=quota_exhausted_envelope(e)) from e
    except OcrFailed as e:
        # HW-1 e: a reading failure is TYPED and never swallowed — the client
        # shows "We couldn't read this photo. Try again or type it." The
        # pre-HW-1 path returned 200 with the failure text as the page.
        logger.warning("OCR failed: %s", e.code)
        status = 503 if e.code == "ocr_unavailable" else 422
        raise HTTPException(status_code=status, detail={"error": e.envelope()}) from e
    except Exception as e:
        logger.error("OCR failed: %s", type(e).__name__)
        raise HTTPException(
            status_code=500,
            detail={
                "error": OcrFailed("ocr_unavailable", retryable=True, reason="internal").envelope()
            },
        ) from e


@router.post("/adapt")
async def adapt_homework_route(body: AdaptRequest):
    if not body.extracted_problems:
        raise HTTPException(status_code=400, detail="extracted_problems is required")

    try:
        result = await adapt_homework(
            extracted_problems=body.extracted_problems,
            brain_context=body.brain_context,
            subject=body.subject,
            tenant_id=body.tenant_id,
            instructional_context=body.instructional_context,
            support_context=body.support_context,
            functioning_level=(
                _effective_functioning_level(body.functioning_level, body.profile_state)
                if body.functioning_level or body.profile_state
                else None
            ),
        )
        return result.to_dict()
    except TenantBudgetRequired as e:
        raise HTTPException(status_code=400, detail=tenant_budget_required_envelope(e)) from e
    except GenerationSupportDenied as e:
        raise HTTPException(status_code=503, detail={"error": e.envelope()}) from e
    except SelfHostedUnavailable as e:
        # Model policy: homework adaptation runs only on AIVO's own models.
        raise HTTPException(status_code=503, detail={"error": e.envelope()}) from e
    except Exception as e:
        logger.error("Adaptation failed: %s", e)
        raise HTTPException(status_code=500, detail=f"Homework adaptation failed: {e!s}") from e


@router.get("/capabilities")
async def homework_capabilities(tenant_id: str | None = None, learner_id: str | None = None):
    """LJ-D4: whether photo homework can be read now for this tenant (the
    owned ``aivo-vision`` model only, from the configuration the OCR path
    itself uses), and what typed and PDF intake take.

    E2E-02: also whether typed Homework Helper chat can be served now for
    this learner, and why not when it cannot (``chat``, ``chat_reason``,
    ``chat_served_by``; see ``services.homework_text.chat_availability``).
    Typed entry of the problem itself always works; it needs no model.
    Calls no model."""
    ocr, reason = ocr_availability(tenant_id)
    return {
        "ocr": ocr,
        "ocr_reason": reason,
        "ocr_model": OCR_MODEL_ID,
        "typed_entry": True,
        "pdf": {"text_layer": True, "scanned": False, "max_pages": PDF_MAX_PAGES},
        **(await chat_availability(tenant_id, learner_id)),
    }


@router.get("/coaching-contract")
async def homework_coaching_contract():
    """C2: the published coaching contract — the schema and adapter versions,
    the prompt version, the exact system instruction and the exact response
    schema every homework chat action is validated against before release."""
    return {
        "schema_version": COACHING_SCHEMA_VERSION,
        "adapter_version": COACHING_ADAPTER_VERSION,
        "prompt_version": prompt_version("homework_coaching"),
        "schema_digest": COACHING_SCHEMA_DIGEST,
        "schema": COACHING_ACTION_SCHEMA,
        "system_instruction": COACHING_SYSTEM_INSTRUCTION,
        "actions_by_hint_level": {rung: list(actions) for rung, actions in ACTIONS_BY_RUNG.items()},
        # CR-D: what the trusted context field adds at every hint level.
        "transfer_on_request": {
            "context_field": TRANSFER_ELIGIBLE_FIELD,
            "adds": list(ACTIONS_WHEN_TRANSFER_ELIGIBLE),
        },
        "answer_withholding_version": VALIDATOR_VERSION,
        "recovery": {
            "max_regenerations": 1,
            "then": "reviewed_neutral_cue",
            "unavailable_model": "http_503_self_hosted_unavailable",
        },
    }


@router.post("/chat")
async def homework_chat(body: HomeworkChatRequest):
    # HW-1 step 2: never below SUPPORTED without an approved profile.
    effective_level = _effective_functioning_level(body.functioning_level, body.profile_state)
    # Four-area Discovery P04: a present instructional context drives the
    # readability gate (its reading demand), routing (its delivery band) and the
    # prompt block; a conflicting top-level brain_context.delivery_level is
    # ignored and flagged.
    gate_ctx = resolve_for_gate(
        body.instructional_context,
        top_level_delivery_level=body.brain_context.get("delivery_level"),
        legacy_level="12",
    )
    if gate_ctx.state == "invalid":
        raise HTTPException(status_code=422, detail="invalid instructional_context")
    if gate_ctx.state == "absent" and strict_mode():
        raise HTTPException(status_code=422, detail="instructional_context required")

    # HW-3: the governed access plan — from the minimised learner context
    # tutor-svc sends, else the per-subject instructional context. Before HW-3
    # this path read brain_context.access_plan only, which homework never set,
    # so the plan block was empty and the quality gate got None.
    access_plan = homework_access_plan(body.brain_context, gate_ctx.ctx)
    prompt_brain = dict(body.brain_context)
    if body.support_context is not None:
        prompt_brain["support_context"] = body.support_context
    if access_plan:
        prompt_brain["access_plan"] = access_plan
    band_info = body.brain_context.get("delivery_band")
    delivery_band = (
        band_info.get("band") if isinstance(band_info, dict) and band_info.get("band") else None
    ) or (str(gate_ctx.routing_band) if gate_ctx.ctx else None)
    step_contract = derive_step_contract(
        access_plan, delivery_band=delivery_band, functioning_level=effective_level
    )
    # Enforced (one regeneration) when the contract comes from the learner's
    # plan, band or level; the plain default is rendered, not enforced.
    enforce_contract = step_contract.step_size_source != "default" or step_contract.choice_based
    break_due = bool(body.homework_context.get("break_due"))

    # BX07: the FULL persona (accommodations, sensory adjustments, IEP goals,
    # access plan) reaches the model — the pre-BX07 500-character cut dropped
    # every block after the persona header. The instructional context block is
    # appended after it, also untruncated.
    tutor_system = build_tutor_system_prompt(
        tutor_sku=body.tutor_sku,
        brain_context=prompt_brain,
        functioning_level=effective_level,
        locale=body.locale,
        surface="homework",
    )

    # Injection guard, always on: homework input is user-controlled text
    # (typed or OCR'd off a worksheet) that lands inside the system prompt.
    # A flagged learner message gets a deterministic redirect — no LLM call,
    # no flag dependency; flagged problem lines are dropped from the prompt.
    resolved_locale = _effective_locale(body.locale, body.brain_context)
    learner_message = body.messages[-1]["content"] if body.messages else ""

    # When the adaptation is stale (the assignment's instructional-context
    # fingerprint no longer matches the learner's governing revision), the
    # ORIGINAL problem text is used, never the outdated higher-demand adaptation
    # (four-area Discovery P04).
    adaptation_stale = bool(body.homework_context.get("adaptation_stale"))

    # BX07: the server-tracked rung + hint count drive the worked-example rule
    # (data, not "after 2-3 hints" vibes). C2: the caller's trusted coaching
    # block names the same server-assigned hint level as the ceiling.
    rung, hint_count = _resolve_rung(body.homework_context)
    if body.coaching is not None and body.coaching.hint_ceiling is not None:
        rung = body.coaching.hint_ceiling

    # CR-F: a recorded solution reveal for the CURRENT item authorizes
    # disclosure for it. The two names below shadow the module's judges for
    # this turn (see _withholding_judges); without a reveal they ARE the
    # module's judges.
    authorized_solution = body.coaching.authorized_solution if body.coaching is not None else None
    disclosure_authorized = authorized_solution is not None
    check_reply, enforce_answer_withholding = _withholding_judges(disclosure_authorized)

    # C2: the trusted turn context of the structured coaching action. The key
    # is server-held and only ever reaches validators.
    expected_answer = routing_signals.homework_expected_answer(body.homework_context)
    current_problem_text = _current_problem_text(body.homework_context, adaptation_stale)
    current_choices = _current_choices(body.homework_context)
    coaching_ctx, dropped_examples = resolve_coaching_context(
        body.coaching.model_dump() if body.coaching is not None else None,
        rung=rung,
        step_contract=step_contract,
        current_problem_number=_current_item_number(body.homework_context),
        problem_text=current_problem_text,
        expected_answer=expected_answer,
        choices=current_choices,
    )
    # C3: the hints already displayed for this item (tutor-svc reads them from
    # the stored turns of every session on the assignment).
    displayed_hints: tuple[DisplayedHint, ...] = tuple(
        DisplayedHint(text=h.text, learner_text=h.learner_text)
        for h in (body.coaching.displayed_hints if body.coaching is not None else [])
    )
    if dropped_examples:
        logger.warning(
            "homework_chat: approved example(s) dropped — not a parallel of this item (ids=%s)",
            ",".join(dropped_examples),
        )

    injected = detect_prompt_injection(learner_message)
    if injected:
        logger.warning(
            "homework_chat: prompt-injection guard tripped (markers=%s, learner=%s)",
            injected,
            body.learner_id,
        )
        redirect = injection_redirect(resolved_locale)
        record_coaching_outcome(OUTCOME_NEUTRAL_CUE, SOURCE_SAFETY_LINE)
        return {
            "response": redirect,
            "model": "deterministic",
            "prompt_tokens": 0,
            "completion_tokens": 0,
            "gated": True,
            # BX07 contract item 2: every homework chat response carries the
            # receipt; the deterministic redirect is judged like any reply.
            "answer_withholding": check_reply(
                redirect,
                expected_answer=expected_answer,
                choices=current_choices,
            ).receipt_view(),
            # C2: no model action — the reviewed redirect line was served.
            "coaching": coaching_receipt(
                coaching_ctx,
                outcome=OUTCOME_NEUTRAL_CUE,
                source=SOURCE_SAFETY_LINE,
                action=None,
            ),
        }

    # Red-team HW-03: the summary previously kept at most 10 problems, each
    # clipped at 200 characters — question 11+ and any condition past char 200
    # silently vanished from the model's view. The bounds are now a generous
    # per-problem/overall character budget, the cut is REPORTED to the model
    # (never silent), and the item the learner is working on now is marked.
    current_problem = body.homework_context.get("current_problem_number")
    homework_summary = ""
    if body.homework_context:
        problems = body.homework_context.get("adapted_problems", [])
        if problems:
            # Normalize every row shape first (adapted / raw OCR / string).
            entries: list[tuple[str, str, bool]] = []
            for i, p in enumerate(problems):
                num, text = _problem_entry_fields(p, i + 1, adaptation_stale)
                if not text:
                    continue
                if detect_prompt_injection(text):
                    logger.warning("homework_chat: dropped injected problem text (problem=%s)", num)
                    continue
                is_current = current_problem is not None and num == str(current_problem)
                entries.append((num, text, is_current))
            # Red-team G02: the CURRENT item renders FIRST (stable order for the
            # rest), so a long worksheet can never exhaust the budget before the
            # item the learner is on — the audit's "question 20 of 20" case.
            entries.sort(key=lambda e: 0 if e[2] else 1)
            homework_summary = "Problems being worked on (the student's CURRENT problem is listed first when known):\n"
            omitted = 0
            for num, text, is_current in entries:
                budget = _MAX_CURRENT_PROBLEM_CHARS if is_current else _MAX_PROBLEM_CHARS
                shown = text[:budget] + (_ITEM_TRUNCATION_NOTE if len(text) > budget else "")
                marker = (
                    " [CURRENT — the problem the student is working on right now]"
                    if is_current
                    else ""
                )
                entry = f"- Problem {num}{marker}: {shown}\n"
                if len(homework_summary) + len(entry) > _MAX_SUMMARY_CHARS:
                    if is_current:
                        # The current item is never dropped: trim to the room
                        # left and SAY so.
                        room = (
                            _MAX_SUMMARY_CHARS
                            - len(homework_summary)
                            - len(_ITEM_TRUNCATION_NOTE)
                            - 100
                        )
                        if room > 100:
                            homework_summary += (
                                f"- Problem {num}{marker}: {text[:room]}{_ITEM_TRUNCATION_NOTE}\n"
                            )
                            continue
                    omitted += 1
                    continue
                homework_summary += entry
            if omitted:
                homework_summary += (
                    f"(Note: {omitted} more problem(s) did not fit here. If the student asks "
                    "about one of them, say you need them to show you that problem.)\n"
                )

    # Red-team HW-03: a validated recognizer summary of the learner's latest
    # work (math-recognizer / science-solver) was previously stored on the
    # message and then dropped before the model call. It rides as advisory
    # evidence — labelled as such so the model treats it as an observation,
    # not a verdict.
    latest_analysis = body.homework_context.get("latest_analysis")
    if isinstance(latest_analysis, dict) and latest_analysis:
        try:
            analysis_json = json.dumps(latest_analysis)[:1500]
        except (TypeError, ValueError):
            analysis_json = ""
        if analysis_json and not detect_prompt_injection(analysis_json):
            homework_summary += (
                "\nAutomated analysis of the student's latest work (advisory evidence from a "
                f"deterministic checker — weigh it, do not repeat it verbatim): {analysis_json}\n"
            )

    # The rung block (resolved above). The server-held key
    # (current_expected_answer) is NEVER rendered — only the validator sees it.
    system_prompt = _HOMEWORK_AGENT_SYSTEM_PROMPT.format(
        tutor_context=(
            "## Learner Persona and Profile (complete — follow every accommodation, "
            "sensory adjustment, IEP goal and access-plan support in it)\n"
            f"{tutor_system}"
        ),
        homework_summary=homework_summary or "No specific homework loaded yet.",
        rung_block=_render_rung_block(
            rung,
            hint_count,
            body.homework_context.get("step_phase"),
            body.homework_context.get("helper_intent"),
        ),
    )

    if body.profile_state in ("stale", "unavailable"):
        system_prompt += "\n" + _PROFILE_NOTICE

    # HW-3: the step contract (step size, choice count, breaks) — derived from
    # the plan, never invented over it.
    system_prompt += "\n" + render_step_contract(step_contract, break_due=break_due)

    # Append the instructional context UNtruncated: reading demand, measured
    # level or 'not assessed', and Speech/SEL supports always reach the model.
    if gate_ctx.ctx:
        system_prompt += "\n" + render_prompt_block(gate_ctx.ctx)

    # C2: the coaching contract — the exact system instruction, this turn's
    # trusted values and the exact response schema — is added to the trusted
    # profile / rung context above. It comes after them so it is the rule the
    # model reads last before the response language.
    if authorized_solution is not None:
        shown_solution = _render_authorized_solution(authorized_solution)
        if shown_solution:
            system_prompt += "\n\n" + shown_solution
    system_prompt += "\n\n" + render_coaching_block(coaching_ctx)

    # Re-append the language directive AFTER the homework wrapper so the
    # final instruction the model sees is "respond in {language}". The
    # wrapper above is hard-coded English and would otherwise pull the
    # response back to English even when the persona block asked for Spanish.
    # An explicit (valid) locale wins; otherwise fall back to the learner's
    # stored instruction language so the helper matches their enrolled language
    # (resolved once, above, where the injection guard needs it too).
    system_prompt += "\n" + _build_language_directive(resolved_locale)

    # Red-team HW-03: ground the turn in the prior dialogue, not only the
    # latest message. The history block is bounded + injection-screened.
    history_block = _render_history_block(body.messages, coaching_ctx.permitted_work_ids)
    turn_prompt = learner_message or "I need help with my homework!"
    # C2: a learner turn the server lists as this attempt's work carries its
    # work id, so a ``work_ref`` can only point at work the model was shown.
    new_work_tag = (
        _work_tag(body.messages[-1], coaching_ctx.permitted_work_ids) if body.messages else ""
    )
    if history_block:
        turn_prompt = (
            f"Conversation so far (oldest first):\n{history_block}\n\n"
            f"Student's new message{new_work_tag}: {turn_prompt}"
        )
    elif new_work_tag:
        turn_prompt = f"Student's new message{new_work_tag}: {turn_prompt}"

    # Model policy: ONE named self-hosted chain, hosted_allowed=False; the
    # regeneration below reuses exactly these kwargs.
    tenant_id = body.brain_context.get("tenant_id")
    gen_kwargs: dict[str, Any] = {
        "user_prompt": turn_prompt,
        "max_tokens": body.max_tokens,
        "temperature": 0.7,
        # ADR 0024: a homework reply is a HINT task (never the final answer).
        "routing": routing_signals.for_homework_chat(
            tutor_sku=body.tutor_sku,
            brain_context=body.brain_context,
            homework_context=body.homework_context,
            messages=body.messages,
            functioning_level=effective_level,
            locale=body.locale,
            learner_id=body.brain_context.get("learner_id") or body.learner_id,
            delivery_level=str(gate_ctx.routing_band),
        ),
        "model_chain": HOMEWORK_CHAT_MODEL_CHAIN,
        "hosted_allowed": False,
        # C2: the action schema is the plane's responseSchema (the routed
        # pools get the same schema through the routing context above), and
        # the receipt names the coaching prompt version.
        "response_format": COACHING_ACTION_SCHEMA,
        "prompt_version": prompt_version("homework_coaching"),
    }

    if disclosure_authorized:
        # CR-F: the routed answer-leakage stage keeps this item's key out of a
        # reply. With disclosure authorized for the item it has no key to read.
        gen_kwargs["routing"].expected_answer = None

    try:
        result = await generate_completion(
            system_prompt=system_prompt, tenant_id=tenant_id, **gen_kwargs
        )
    except TenantBudgetRequired as e:
        raise HTTPException(status_code=400, detail=tenant_budget_required_envelope(e)) from e
    except BudgetExceeded as e:
        raise HTTPException(status_code=429, detail=quota_exhausted_envelope(e)) from e
    except HighImpactReviewQueued as e:
        raise HTTPException(status_code=503, detail={"error": e.envelope()}) from e
    except SelfHostedUnavailable as e:
        # E2E-02: never an untyped 503. The envelope names why help is not
        # available (details.homeworkHelp), so tutor-svc and both clients can
        # say so honestly instead of offering a retry that cannot work.
        outcome = typed_unavailable(
            e, tenant_id=tenant_id, user_prompt=turn_prompt, routing=gen_kwargs["routing"]
        )
        raise HTTPException(status_code=503, detail={"error": outcome.envelope()}) from e
    except Exception as e:
        # The exception text can carry prompt content: log and return its type only.
        logger.error("Homework chat failed: %s", type(e).__name__)
        raise HTTPException(
            status_code=503, detail={"error": classify_unexpected("chat").envelope()}
        ) from e

    def gate(content: str) -> dict[str, Any]:
        # Homework replies are child-facing: the same quality gate as
        # /generate and /tutor/chat. The readability ceiling is the context's
        # reading demand (never a silent "12").
        return run_quality_gate(
            content=content,
            delivery_level=str(gate_ctx.gate_level),
            functioning_level=effective_level,
            sensory_profile=body.brain_context.get("sensory_profile"),
            accommodations=body.brain_context.get("active_accommodations"),
            access_plan=access_plan,
            support_context=prompt_brain.get("support_context"),
            tutor_sku=body.tutor_sku,
            model_used=result.get("model"),
            learner_id=body.brain_context.get("learner_id") or body.learner_id,
            tenant_id=tenant_id,
            content_type="homework_chat",
        )

    # BX07 answer-withholding inputs. The key is server-held: it is used ONLY
    # by the validator — never rendered into a prompt, a log line or the response.
    withholding_inputs: dict[str, Any] = {
        "expected_answer": expected_answer,
        "problem_text": current_problem_text,
        "rung": rung,
        "choices": current_choices,
        "learner_text": learner_message or None,
    }

    def assess(gen_result: dict[str, Any]) -> _Candidate:
        """C2: judge one generation as a coaching action BEFORE anything else
        reads it. Every later check (quality gate, answer-withholding, step
        contract, responsible-AI) reads the validated text projection — never
        the raw output. An output with no projection is never served."""
        verdict = validate_action(
            gen_result.get("content"),
            coaching_ctx,
            expected_answer=expected_answer,
            problem_text=current_problem_text,
            choices=current_choices,
            learner_text=learner_message or None,
            disclosure_authorized=disclosure_authorized,
        )
        if verdict.projection is not None and not disclosure_authorized:
            # C3: the same candidate read together with what the learner was
            # already shown for this item (homework-release/1's cumulative
            # rules). A code here is a contract violation like any other:
            # one regeneration with it named, then the reviewed neutral cue.
            cumulative = cumulative_codes(
                verdict.projection,
                displayed_hints,
                expected_answer=expected_answer,
                problem_text=current_problem_text,
                choices=current_choices,
                rung=rung,
                learner_text=learner_message or None,
            )
            extra = tuple(c for c in cumulative if c not in verdict.codes)
            if extra:
                verdict = replace(verdict, codes=(*verdict.codes, *extra))
        codes = verdict.codes
        if gen_result.get("refused"):
            # The plane refused: its own structured-output check found the
            # answer malformed (a schema violation, one regeneration), or a
            # guardrail refused the request (its own finding, not re-rolled).
            codes = (CODE_SCHEMA,) if _structured_refusal(gen_result) else (CODE_PLANE_REFUSAL,)
        text = (
            verdict.projection
            if verdict.projection is not None
            else str(gen_result.get("content") or "")
        )
        quality = gate(text)
        failed_gates = _failed_gates(quality)
        if verdict.projection is None:
            # Unreadable-as-an-action output has no reading level to correct.
            failed_gates.discard("readability")
        return _Candidate(gen_result, verdict, codes, text, quality, frozenset(failed_gates))

    first = assess(result)
    failed = first.failed
    gated = False
    # Every generation this turn, for the receipts.
    generations: list[_Candidate] = [first]
    retry_state: dict[str, Any] = {
        "used": False,
        "served": None,
        "failed_gates": frozenset(),
        "codes": None,
    }
    # A guardrail refusal other than a malformed structured answer is the
    # plane's authoritative answer for this request: it is not re-rolled.
    no_reroll = bool(result.get("refused")) and not _structured_refusal(result)

    async def regenerate(correction: str | None) -> str | None:
        """The ONE regeneration of this turn (shared by the coaching contract,
        answer-withholding, the step contract and the readability gate): same
        self-hosted chain and kwargs, correction block(s) appended to the
        system prompt. Returns the retry's validated text projection, or None
        — the caller then serves the deterministic ladder step — when the
        retry cannot be made (budget, availability), fails a hard gate
        (safety, PII, readability) or breaks the coaching contract again.
        Every caller passes what is returned through answer-withholding
        before serving it."""
        if retry_state["used"] or no_reroll:
            return None
        retry_state["used"] = True
        blocks = [
            b
            for b in (
                coaching_correction(first.codes, coaching_ctx) if first.codes else None,
                correction,
                _READABILITY_CORRECTION if "readability" in failed else None,
            )
            if b
        ]
        try:
            retry = await generate_completion(
                system_prompt=system_prompt + "\n\n" + "\n\n".join(blocks),
                tenant_id=tenant_id,
                **gen_kwargs,
            )
        except BudgetExceeded:
            logger.warning("homework_chat: budget exhausted on the regeneration — ladder served")
            return None
        except Exception as exc:
            logger.warning(
                "homework_chat: regeneration failed (%s) — ladder served", type(exc).__name__
            )
            return None
        candidate = assess(retry)
        generations.append(candidate)
        retry_state["failed_gates"] = candidate.failed
        retry_state["codes"] = candidate.codes
        if candidate.failed & (_HARD_GATES | {"readability"}):
            logger.warning(
                "homework_chat: regenerated reply failed the quality gate (gates=%s) — ladder served",
                sorted(candidate.failed),
            )
            return None
        if candidate.codes:
            logger.warning(
                "homework_chat: regenerated reply broke the coaching contract (codes=%s) — "
                "neutral cue served",
                ",".join(candidate.codes),
            )
            # It is never served. When it ALSO fails answer-withholding the
            # validator is still handed it, so the withholding receipt names
            # the retry's violation; a text that fails it cannot be served.
            if not check_reply(candidate.text, **withholding_inputs).ok:
                return candidate.text
            return None
        retry_state["served"] = candidate
        return candidate.text

    first_withheld = check_reply(first.text, **withholding_inputs).ok
    step_violations = (
        check_step_contract(first.text, step_contract)
        if enforce_contract and first.verdict.projection is not None
        else []
    )
    presentation_state: dict[str, Any] = {"violations": []}
    enforced: EnforcedReply
    if failed & _HARD_GATES:
        # Unsafe output never reaches a child and is never re-rolled (same rule
        # as /generate and /tutor/chat): the deterministic safe line is served.
        logger.warning("homework_chat: safety/PII gate replaced reply (gates=%s)", sorted(failed))
        gated = True
        enforced = await enforce_answer_withholding(
            safe_chat_fallback(resolved_locale),
            None,
            surface=_SURFACE,
            locale=resolved_locale,
            **withholding_inputs,
        )
    elif (first.codes or "readability" in failed) and first_withheld:
        # C2: the candidate broke the coaching contract (not one JSON object,
        # a forged or stale reference, an action above the hint level, …) —
        # or, as before (BX07 task d), it read above the reading ceiling.
        # ONE regeneration, then the reviewed neutral cue (the ladder step).
        # The retried reply is still held to answer-withholding (no further retry).
        if first.codes:
            logger.warning(
                "homework_chat: coaching contract broken (codes=%s) — one regeneration",
                ",".join(first.codes),
            )
        else:
            logger.warning("homework_chat: reading level above the ceiling — one regeneration")
        presentation_state["violations"] = step_violations
        retried = await regenerate(
            correction_block(step_contract, step_violations) if step_violations else None
        )
        if retried is None:
            # The ladder is served for the CONTRACT or the READING LEVEL, not
            # for a withholding violation: the validator's verdict on what it
            # judged (the first candidate) stays pass, and that is what is
            # counted and receipted. The ladder shows up via the coaching
            # receipt (neutral_cue), readability_outcome="block" and gated.
            gated = True
            enforced = EnforcedReply(
                ladder_step(
                    rung,
                    problem_text=withholding_inputs["problem_text"],
                    locale=resolved_locale,
                ),
                OUTCOME_PASS,
                check_reply(first.text, **withholding_inputs),
            )
            record_outcome(_SURFACE, OUTCOME_PASS)
        else:
            enforced = await enforce_answer_withholding(
                retried, None, surface=_SURFACE, locale=resolved_locale, **withholding_inputs
            )
    elif step_violations and first_withheld:
        # HW-3: the reply broke the learner's step contract (wrong number of
        # choices for an AAC/partner learner, too many sentences). ONE
        # regeneration with a correction; the retry is still held to
        # answer-withholding. If it cannot be made, the first reply — a valid
        # coaching action — is served and the violation is reported
        # (presentation_outcome).
        presentation_state["violations"] = step_violations
        logger.warning(
            "homework_chat: step contract broken (%s) — one regeneration", step_violations
        )
        retried = await regenerate(correction_block(step_contract, step_violations))
        candidate_text = retried if retried is not None else first.text
        enforced = await enforce_answer_withholding(
            candidate_text, None, surface=_SURFACE, locale=resolved_locale, **withholding_inputs
        )
    else:
        if failed:
            # Remaining soft failures (compliance) are served but logged.
            logger.warning("homework_chat: soft quality-gate failure (gates=%s)", sorted(failed))
        # Reached with a contract-breaking candidate only when it ALSO failed
        # answer-withholding: it is then never served (rewrite → the shared
        # regeneration, block → the ladder).
        enforced = await enforce_answer_withholding(
            first.text,
            regenerate,
            surface=_SURFACE,
            locale=resolved_locale,
            **withholding_inputs,
        )

    served_text = enforced.text
    retry_candidate: _Candidate | None = retry_state["served"]
    retry_served = retry_candidate is not None and served_text == retry_candidate.text
    # The model action a client may see: the candidate whose projection is
    # exactly what is served. Anything else served is a reviewed line.
    served_candidate: _Candidate | None = None
    if retry_served:
        served_candidate = retry_candidate
    elif first.verdict.ok and served_text == first.text and not (failed & _HARD_GATES):
        served_candidate = first
    served_result = served_candidate.result if served_candidate is not None else result
    coaching_source = SOURCE_SAFETY_LINE if failed & _HARD_GATES else SOURCE_REVIEWED_CUE
    # Readability (hard gate): pass | rewrite (the one retry fixed it) | block
    # (the model reply was not served at that level — ladder or safe line).
    if "readability" in failed:
        readability_outcome = OUTCOME_REWRITE if retry_served else OUTCOME_BLOCK
    elif "readability" in retry_state["failed_gates"]:
        readability_outcome = OUTCOME_BLOCK
    else:
        readability_outcome = OUTCOME_PASS

    policy_enforced_by: str | None = None
    withholding_codes = [*enforced.first.codes, *(enforced.second.codes if enforced.second else ())]
    if enforced.outcome != OUTCOME_PASS and withholding_codes:
        policy_enforced_by = VALIDATOR_VERSION
        logger.warning(
            "homework_chat: answer-withholding %s (codes=%s, key_source=%s)",
            enforced.outcome,
            ",".join(withholding_codes),
            enforced.first.key_source,
        )
    elif first.codes:
        # The coaching contract kept the first candidate from the learner.
        policy_enforced_by = COACHING_SCHEMA_VERSION
    if enforced.outcome == OUTCOME_BLOCK or served_candidate is None:
        # A deterministic line (ladder step / safe line) is served, not the model's.
        gated = True

    # Sprint 10 + red-team HW-06/G06: responsible-AI evaluation with EXPLICIT
    # policy outcomes — pass, deny, unavailable, not_applicable. It ADDS to the
    # answer-withholding check above (which already ran, flag or no flag); a
    # denial is ENFORCED before display. Flag off means the service policy is
    # not mandated in this deployment (not_applicable), never a pass.
    policy_outcome = "not_applicable"
    rai_result = await evaluate_responsible_ai(
        learner_id=str(body.brain_context.get("learner_id") or ""),
        context_type="homework_solution" if disclosure_authorized else "homework",
        input_summary=learner_message,
        output=served_text,
        learner_profile_summary={
            "functioningLevel": effective_level,
            "accommodations": body.brain_context.get("active_accommodations") or [],
        },
        policy_mode="enforce",
        # Same inputs the local validator judged with (IntegrityInput);
        # the evaluator never echoes the key into a message or audit row.
        # CR-F: with disclosure authorized for this item the evaluator is not
        # handed the homework-integrity inputs, and is asked under the
        # solution context (safety, age and profile policies still run).
        integrity=None
        if disclosure_authorized
        else {
            "expectedAnswer": withholding_inputs["expected_answer"],
            "problemText": withholding_inputs["problem_text"],
            "choices": withholding_inputs["choices"],
            "rung": withholding_inputs["rung"],
            "learnerText": withholding_inputs["learner_text"],
        },
    )
    if rai_result is None and not responsible_ai_enabled():
        # Guardrails are not part of this deployment; the deterministic
        # answer-withholding validator has already enforced this reply.
        policy_outcome = "not_applicable"
    elif rai_result is None:
        # Enabled but unreachable is never an implicit pass — and the
        # deterministic answer-withholding validator has already enforced
        # this reply.
        policy_outcome = "unavailable"
        served_text = safe_chat_fallback(resolved_locale)
        policy_enforced_by = "responsible-ai-unavailable"
        gated = True
        served_candidate, coaching_source = None, SOURCE_SAFETY_LINE
    elif rai_result.get("allowed") is not True:
        policy_outcome = "deny"
        policy_enforced_by = "responsible-ai-svc"
        logger.warning(
            "responsible-AI denied homework response (enforced): severity=%s",
            rai_result.get("severity"),
        )
        served_text = safe_chat_fallback(resolved_locale)
        gated = True
        served_candidate, coaching_source = None, SOURCE_SAFETY_LINE
    else:
        policy_outcome = "pass"
    # Four-area Discovery P04: complete each routing receipt with its gate
    # verdict — plus the answer-withholding and coaching-contract verdicts
    # (names + verdicts only, never content or the key) — and the
    # instructional-context provenance.
    for candidate in generations:
        withheld = check_reply(candidate.text, **withholding_inputs).ok
        gates_view = {
            **candidate.quality,
            "gates": [
                *candidate.quality.get("gates", []),
                {"gate": "answer_withholding", "passed": withheld},
                {"gate": "coaching_contract", "passed": not candidate.codes},
            ],
        }
        attach_gate_outcome(candidate.result.get("receipt_id"), gates_view)
        attach_instructional_context(
            candidate.result.get("receipt_id"),
            state=gate_ctx.state,
            view=receipt_view(gate_ctx.ctx) if gate_ctx.ctx else None,
            ignored_top_level_delivery_level=gate_ctx.ignored_top_level_delivery_level,
        )

    # C2: what happened to the model's action this turn. pass — the first
    # candidate is served; rewrite — the regenerated one is; neutral_cue — no
    # model action is served (a reviewed ladder step or safe line is).
    if served_candidate is None:
        coaching_outcome = OUTCOME_NEUTRAL_CUE
    elif served_candidate is first:
        coaching_outcome, coaching_source = OUTCOME_PASS, SOURCE_MODEL
    else:
        coaching_outcome, coaching_source = OUTCOME_REWRITE, SOURCE_MODEL
    record_coaching_outcome(coaching_outcome, coaching_source)

    return {
        "response": served_text,
        "model": served_result.get("model"),
        "prompt_tokens": sum(int(c.result.get("prompt_tokens") or 0) for c in generations),
        "completion_tokens": sum(int(c.result.get("completion_tokens") or 0) for c in generations),
        "gated": gated,
        # G06: the explicit required-policy outcome and what enforced it.
        "policy_outcome": policy_outcome,
        **({"policy_enforced_by": policy_enforced_by} if policy_enforced_by else {}),
        # BX07 contract item 2: the answer-withholding receipt (no key, no content).
        "answer_withholding": enforced.receipt_view(),
        # C2: the structured coaching action this text is the projection of
        # (checked fields only), with the schema and adapter versions.
        "coaching": coaching_receipt(
            coaching_ctx,
            outcome=coaching_outcome,
            source=coaching_source,
            action=served_candidate.verdict.action if served_candidate is not None else None,
            codes=first.codes,
            retry_codes=retry_state["codes"],
            retried=retry_state["used"],
        ),
        # BX07 task d: the readability gate's outcome this turn.
        "readability_outcome": readability_outcome,
        # HW-3: the step contract this reply was held to, and whether it held.
        "presentation": {
            "step_size": step_contract.step_size,
            "step_size_source": step_contract.step_size_source,
            "choice_based": step_contract.choice_based,
            "choice_count": step_contract.choice_count,
            "enforced": enforce_contract,
            "outcome": _presentation_outcome(
                presentation_state["violations"],
                check_step_contract(served_text, step_contract) if enforce_contract else [],
            ),
        },
        "break_prompt": break_due,
        "profile_state": body.profile_state,
    }
