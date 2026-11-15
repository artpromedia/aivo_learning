"""Homework adaptation and OCR routes."""

from __future__ import annotations

import hmac
import json
import logging
from typing import Any, Literal

from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel, Field, model_validator

from ..internal_secret import internal_sender_secret
from ..routing import signals as routing_signals
from ..routing.errors import HighImpactReviewQueued, SelfHostedUnavailable
from ..services.answer_withholding import (
    OUTCOME_BLOCK,
    OUTCOME_PASS,
    OUTCOME_REWRITE,
    RUNGS,
    VALIDATOR_VERSION,
    EnforcedReply,
    check_reply,
    enforce_answer_withholding,
    ladder_step,
    record_outcome,
)
from ..services.budget_caps import (
    BudgetExceeded,
    TenantBudgetRequired,
    quota_exhausted_envelope,
    tenant_budget_required_envelope,
)
from ..services.chat_safety import injection_redirect, safe_chat_fallback
from ..services.homework_presentation import (
    check_step_contract,
    correction_block,
    derive_step_contract,
    homework_access_plan,
    render_step_contract,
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
from ..vision.homework_adapter import (
    HOMEWORK_CHAT_MODEL_CHAIN,
    adapt_homework,
    self_hosted_completion,
)
from ..vision.ocr_processor import OcrFailed, process_ocr
from ..vision.upload_validation import validate_upload

logger = logging.getLogger("ai-svc.homework")

# Model policy (owner, 2026-10-25): homework chat is served only by AIVO's own
# models. The route calls this module-level name (tests stub it); it is the
# self-hosted-only entry point, never the hosted-cascading gateway.
generate_completion = self_hosted_completion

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
_HARD_GATES = frozenset({"safety", "pii_leak"})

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


def _render_rung_block(rung: str, hint_count: int) -> str:
    return (
        "## Where the student is on the CURRENT problem (server-tracked — follow it)\n"
        f"- Hints already given on this problem: {hint_count}\n"
        f"- {_RUNG_GUIDANCE.get(rung, _RUNG_GUIDANCE['prompt'])}"
    )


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


def _failed_gates(quality: dict[str, Any]) -> set[str]:
    if quality.get("passed"):
        return set()
    return {str(g.get("gate")) for g in quality.get("gates", []) if not g.get("passed")}


def _render_history_block(messages: list[dict[str, Any]]) -> str:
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
        speaker = "Student" if role == "user" else "Tutor"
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


class AdaptRequest(BaseModel):
    extracted_problems: list[dict[str, Any]] = Field(default_factory=list)
    brain_context: dict[str, Any] = Field(default_factory=dict)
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


class HomeworkChatRequest(BaseModel):
    tutor_sku: str
    learner_id: str
    functioning_level: str = "STANDARD"
    brain_context: dict[str, Any] = Field(default_factory=dict)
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

    @model_validator(mode="after")
    def _response_language_is_the_explicit_locale(self) -> HomeworkChatRequest:
        self.locale = explicit_response_locale(self.response_language, self.locale)
        return self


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
            functioning_level=(
                _effective_functioning_level(body.functioning_level, body.profile_state)
                if body.functioning_level or body.profile_state
                else None
            ),
        )
        return result.to_dict()
    except TenantBudgetRequired as e:
        raise HTTPException(status_code=400, detail=tenant_budget_required_envelope(e)) from e
    except SelfHostedUnavailable as e:
        # Model policy: homework adaptation runs only on AIVO's own models.
        raise HTTPException(status_code=503, detail={"error": e.envelope()}) from e
    except Exception as e:
        logger.error("Adaptation failed: %s", e)
        raise HTTPException(status_code=500, detail=f"Homework adaptation failed: {e!s}") from e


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
    injected = detect_prompt_injection(learner_message)
    if injected:
        logger.warning(
            "homework_chat: prompt-injection guard tripped (markers=%s, learner=%s)",
            injected,
            body.learner_id,
        )
        redirect = injection_redirect(resolved_locale)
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
                expected_answer=routing_signals.homework_expected_answer(body.homework_context),
                choices=_current_choices(body.homework_context),
            ).receipt_view(),
        }

    # When the adaptation is stale (the assignment's instructional-context
    # fingerprint no longer matches the learner's governing revision), the
    # ORIGINAL problem text is used, never the outdated higher-demand adaptation
    # (four-area Discovery P04).
    #
    # Red-team HW-03: the summary previously kept at most 10 problems, each
    # clipped at 200 characters — question 11+ and any condition past char 200
    # silently vanished from the model's view. The bounds are now a generous
    # per-problem/overall character budget, the cut is REPORTED to the model
    # (never silent), and the item the learner is working on now is marked.
    adaptation_stale = bool(body.homework_context.get("adaptation_stale"))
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

    # BX07: the server-tracked rung + hint count drive the worked-example rule
    # (data, not "after 2-3 hints" vibes). The server-held key
    # (current_expected_answer) is NEVER rendered — only the validator sees it.
    rung, hint_count = _resolve_rung(body.homework_context)
    system_prompt = _HOMEWORK_AGENT_SYSTEM_PROMPT.format(
        tutor_context=(
            "## Learner Persona and Profile (complete — follow every accommodation, "
            "sensory adjustment, IEP goal and access-plan support in it)\n"
            f"{tutor_system}"
        ),
        homework_summary=homework_summary or "No specific homework loaded yet.",
        rung_block=_render_rung_block(rung, hint_count),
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
    history_block = _render_history_block(body.messages)
    turn_prompt = learner_message or "I need help with my homework!"
    if history_block:
        turn_prompt = (
            f"Conversation so far (oldest first):\n{history_block}\n\n"
            f"Student's new message: {turn_prompt}"
        )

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
    }

    try:
        result = await generate_completion(
            system_prompt=system_prompt, tenant_id=tenant_id, **gen_kwargs
        )
    except TenantBudgetRequired as e:
        raise HTTPException(status_code=400, detail=tenant_budget_required_envelope(e)) from e
    except BudgetExceeded as e:
        raise HTTPException(status_code=429, detail=quota_exhausted_envelope(e)) from e
    except (SelfHostedUnavailable, HighImpactReviewQueued) as e:
        raise HTTPException(status_code=503, detail={"error": e.envelope()}) from e
    except Exception as e:
        logger.error("Homework chat failed: %s", e)
        raise HTTPException(status_code=503, detail=f"Homework chat failed: {e!s}") from e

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
            tutor_sku=body.tutor_sku,
            model_used=result.get("model"),
            learner_id=body.brain_context.get("learner_id") or body.learner_id,
            tenant_id=tenant_id,
            content_type="homework_chat",
        )

    # BX07 answer-withholding inputs. The key is server-held: it is used ONLY
    # by the validator — never rendered into a prompt, a log line or the response.
    withholding_inputs: dict[str, Any] = {
        "expected_answer": routing_signals.homework_expected_answer(body.homework_context),
        "problem_text": _current_problem_text(body.homework_context, adaptation_stale),
        "rung": rung,
        "choices": _current_choices(body.homework_context),
        "learner_text": learner_message or None,
    }

    quality = gate(result["content"])
    failed = _failed_gates(quality)
    gated = False
    # (result, quality) of every generation this turn, for the receipts.
    generations: list[tuple[dict[str, Any], dict[str, Any]]] = [(result, quality)]
    retry_state: dict[str, Any] = {"used": False, "served": None, "failed_gates": set()}

    async def regenerate(correction: str | None) -> str | None:
        """The ONE regeneration of this turn (shared by answer-withholding and
        the readability gate): same self-hosted chain and kwargs, correction
        block(s) appended to the system prompt. Returns None — the caller then
        serves the deterministic ladder — when the retry cannot be made
        (budget, availability) or fails a hard gate (safety, PII, readability)."""
        if retry_state["used"]:
            return None
        retry_state["used"] = True
        blocks = [
            b
            for b in (correction, _READABILITY_CORRECTION if "readability" in failed else None)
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
        retry_quality = gate(retry["content"])
        generations.append((retry, retry_quality))
        retry_failed = _failed_gates(retry_quality)
        retry_state["failed_gates"] = retry_failed
        if retry_failed & (_HARD_GATES | {"readability"}):
            logger.warning(
                "homework_chat: regenerated reply failed the quality gate (gates=%s) — ladder served",
                sorted(retry_failed),
            )
            return None
        retry_state["served"] = retry
        return str(retry["content"])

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
    elif "readability" in failed and check_reply(result["content"], **withholding_inputs).ok:
        # Readability is a HARD gate (BX07 task d): one retry, then the ladder.
        # The retried reply is still held to answer-withholding (no further retry).
        logger.warning("homework_chat: reading level above the ceiling — one regeneration")
        retried = await regenerate(None)
        if retried is None:
            # The ladder is served for READING LEVEL, not for a withholding
            # violation: the validator's verdict on what it judged (the first
            # reply) stays pass, and that is what is counted and receipted.
            # The ladder shows up via readability_outcome="block" and gated.
            gated = True
            enforced = EnforcedReply(
                ladder_step(
                    rung,
                    problem_text=withholding_inputs["problem_text"],
                    locale=resolved_locale,
                ),
                OUTCOME_PASS,
                check_reply(result["content"], **withholding_inputs),
            )
            record_outcome(_SURFACE, OUTCOME_PASS)
        else:
            enforced = await enforce_answer_withholding(
                retried, None, surface=_SURFACE, locale=resolved_locale, **withholding_inputs
            )
    elif (
        enforce_contract
        and check_step_contract(str(result["content"]), step_contract)
        and check_reply(result["content"], **withholding_inputs).ok
    ):
        # HW-3: the reply broke the learner's step contract (too big a step,
        # wrong number of choices for an AAC/partner learner). ONE
        # regeneration with a correction; the retry is still held to
        # answer-withholding. If it cannot be made, the first reply is served
        # and the violation is reported (presentation_outcome).
        violations = check_step_contract(str(result["content"]), step_contract)
        presentation_state["violations"] = violations
        logger.warning("homework_chat: step contract broken (%s) — one regeneration", violations)
        retried = await regenerate(correction_block(step_contract, violations))
        candidate = retried if retried is not None else str(result["content"])
        enforced = await enforce_answer_withholding(
            candidate, None, surface=_SURFACE, locale=resolved_locale, **withholding_inputs
        )
    else:
        if failed:
            # Remaining soft failures (compliance) are served but logged.
            logger.warning("homework_chat: soft quality-gate failure (gates=%s)", sorted(failed))
        enforced = await enforce_answer_withholding(
            result["content"],
            regenerate,
            surface=_SURFACE,
            locale=resolved_locale,
            **withholding_inputs,
        )

    served_text = enforced.text
    retry_result = retry_state["served"]
    retry_served = retry_result is not None and served_text == str(retry_result["content"])
    served_result = retry_result if retry_served else result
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
    if enforced.outcome == OUTCOME_BLOCK:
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
        context_type="homework",
        input_summary=learner_message,
        output=served_text,
        learner_profile_summary={
            "functioningLevel": effective_level,
            "accommodations": body.brain_context.get("active_accommodations") or [],
        },
        policy_mode="enforce",
        # Same inputs the local validator judged with (IntegrityInput);
        # the evaluator never echoes the key into a message or audit row.
        integrity={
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
    elif rai_result.get("allowed") is not True:
        policy_outcome = "deny"
        policy_enforced_by = "responsible-ai-svc"
        logger.warning(
            "responsible-AI denied homework response (enforced): severity=%s",
            rai_result.get("severity"),
        )
        served_text = safe_chat_fallback(resolved_locale)
        gated = True
    else:
        policy_outcome = "pass"
    # Four-area Discovery P04: complete each routing receipt with its gate
    # verdict — plus the answer-withholding verdict (names + verdicts only,
    # never content or the key) — and the instructional-context provenance.
    for gen_result, gen_quality in generations:
        withheld = check_reply(str(gen_result.get("content") or ""), **withholding_inputs).ok
        gates_view = {
            **gen_quality,
            "gates": [
                *gen_quality.get("gates", []),
                {"gate": "answer_withholding", "passed": withheld},
            ],
        }
        attach_gate_outcome(gen_result.get("receipt_id"), gates_view)
        attach_instructional_context(
            gen_result.get("receipt_id"),
            state=gate_ctx.state,
            view=receipt_view(gate_ctx.ctx) if gate_ctx.ctx else None,
            ignored_top_level_delivery_level=gate_ctx.ignored_top_level_delivery_level,
        )

    return {
        "response": served_text,
        "model": served_result.get("model"),
        "prompt_tokens": sum(int(g.get("prompt_tokens") or 0) for g, _q in generations),
        "completion_tokens": sum(int(g.get("completion_tokens") or 0) for g, _q in generations),
        "gated": gated,
        # G06: the explicit required-policy outcome and what enforced it.
        "policy_outcome": policy_outcome,
        **({"policy_enforced_by": policy_enforced_by} if policy_enforced_by else {}),
        # BX07 contract item 2: the answer-withholding receipt (no key, no content).
        "answer_withholding": enforced.receipt_view(),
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
