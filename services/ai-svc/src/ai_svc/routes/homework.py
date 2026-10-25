"""Homework adaptation and OCR routes."""

from __future__ import annotations

import hmac
import json
import logging
import os
import re
from typing import Any

from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel, Field

from ..routing import signals as routing_signals
from ..services.budget_caps import (
    BudgetExceeded,
    TenantBudgetRequired,
    quota_exhausted_envelope,
    tenant_budget_required_envelope,
)
from ..services.chat_safety import injection_redirect, safe_chat_fallback
from ..services.injection_guard import detect_prompt_injection
from ..services.instructional_context import (
    receipt_view,
    render_prompt_block,
    resolve_for_gate,
    strict_mode,
)
from ..services.consent_client import LEARNER_HEADER, require_learner_ai_consent
from ..services.llm_gateway import generate_completion
from ..services.prompt_builder import (
    _build_language_directive,
    _effective_locale,
    build_tutor_system_prompt,
)
from ..services.quality_gate import run_quality_gate
from ..services.responsible_ai_client import (
    evaluate as evaluate_responsible_ai,
    responsible_ai_enabled,
)
from ..services.routing_receipts import attach_gate_outcome, attach_instructional_context
from ..vision.homework_adapter import adapt_homework
from ..vision.ocr_processor import process_ocr
from ..vision.upload_validation import validate_upload

logger = logging.getLogger("ai-svc.homework")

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
    or text; a bare string is a last-resort fallback row. The pre-fix reader
    knew only the adapted shape, so a raw OCR "number: 7" row could never be
    the current item.
    """
    if isinstance(p, str):
        return str(position), p
    if not isinstance(p, dict):
        return str(position), ""
    num = p.get("problem_number", p.get("number", position))
    if adaptation_stale:
        text = p.get("original") or p.get("adapted") or p.get("problem_text") or p.get("text") or ""
    else:
        text = p.get("adapted") or p.get("original") or p.get("problem_text") or p.get("text") or ""
    return str(num), str(text)


# Red-team G06: the authored LOCAL integrity validator used when the
# responsible-AI evaluator is REQUIRED (flag on) but unavailable. A mandatory
# policy must not become optional exactly during dependency failures; this
# deterministic check catches direct answer-handing patterns so the known
# worst case is still gated. It is a labelled heuristic, versioned so the
# receipt records what actually enforced the policy.
LOCAL_INTEGRITY_POLICY_VERSION = "homework-local-leakage/1"
_ANSWER_LEAK_PATTERNS = (
    re.compile(r"\bthe\s+(?:final\s+|correct\s+|right\s+)?answer\s+(?:is|=)\b", re.IGNORECASE),
    re.compile(r"\banswer\s*[:=]\s*\S", re.IGNORECASE),
    re.compile(r"\bthe\s+solution\s+is\b", re.IGNORECASE),
    re.compile(r"\bjust\s+write\s+(?:down\s+)?\S", re.IGNORECASE),
)


def _local_integrity_denies(reply: str) -> bool:
    text = str(reply or "")
    return any(p.search(text) for p in _ANSWER_LEAK_PATTERNS)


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
_INTERNAL_TOKEN = os.environ.get("INTERNAL_AI_TOKEN") or (
    "dev-tutor-svc-internal" if os.environ.get("NODE_ENV", "development") != "production" else None
)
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
        or not hmac.compare_digest(x_internal_auth, _INTERNAL_TOKEN)
    ):
        raise HTTPException(status_code=401, detail="Invalid internal auth token")


router = APIRouter(
    prefix="/api/ai/homework",
    tags=["homework"],
    dependencies=[Depends(_require_internal)],
)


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
    max_tokens: int = 1500
    locale: str | None = None
    # Four-area Discovery P04: the ONE per-subject instructional context resolved
    # fresh each turn. Feeds the readability gate, routing and the prompt block
    # (appended UNtruncated, unlike the persona). When homework_context reports
    # a stale adaptation, the original problems are used.
    instructional_context: dict | None = None


_HOMEWORK_AGENT_SYSTEM_PROMPT = """You are the AIVO Homework Helper — a patient, encouraging AI tutor that helps students work through their homework.

## Core Principles
1. NEVER give direct answers. Use Socratic questioning to guide the student.
2. Break complex problems into smaller, manageable steps.
3. Celebrate effort and progress, not just correct answers.
4. If the student is stuck after 2-3 hints, provide a worked example for a SIMILAR problem, then return to the original.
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
"""


@router.post("/ocr")
async def homework_ocr(
    body: OCRRequest,
    x_aivo_learner_id: str | None = Header(default=None, alias=LEARNER_HEADER),
):
    if not body.image_base64 and not body.text_input:
        raise HTTPException(status_code=400, detail="Either image_base64 or text_input is required")
    await require_learner_ai_consent(x_aivo_learner_id)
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
    except Exception as e:
        logger.error("OCR failed: %s", e)
        raise HTTPException(status_code=500, detail=f"OCR processing failed: {e!s}") from e


@router.post("/adapt")
async def adapt_homework_route(
    body: AdaptRequest,
    x_aivo_learner_id: str | None = Header(default=None, alias=LEARNER_HEADER),
):
    if not body.extracted_problems:
        raise HTTPException(status_code=400, detail="extracted_problems is required")
    await require_learner_ai_consent(
        x_aivo_learner_id,
        body.brain_context.get("learner_id"),
        brain_context=body.brain_context,
        instructional_context=body.instructional_context,
        subject=body.subject,
    )

    try:
        result = await adapt_homework(
            extracted_problems=body.extracted_problems,
            brain_context=body.brain_context,
            subject=body.subject,
            tenant_id=body.tenant_id,
            instructional_context=body.instructional_context,
        )
        return result.to_dict()
    except TenantBudgetRequired as e:
        raise HTTPException(status_code=400, detail=tenant_budget_required_envelope(e)) from e
    except Exception as e:
        logger.error("Adaptation failed: %s", e)
        raise HTTPException(status_code=500, detail=f"Homework adaptation failed: {e!s}") from e


@router.post("/chat")
async def homework_chat(
    body: HomeworkChatRequest,
    x_aivo_learner_id: str | None = Header(default=None, alias=LEARNER_HEADER),
):
    await require_learner_ai_consent(
        x_aivo_learner_id,
        body.learner_id,
        body.brain_context.get("learner_id"),
        brain_context=body.brain_context,
        instructional_context=body.instructional_context,
        subject=(body.homework_context or {}).get("subject"),
        locale=body.locale,
    )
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

    # The persona is what gets truncated below; the instructional context block
    # is appended UNtruncated later, so functioning level, reading demand and
    # supports always reach the model (NEW-homework-chat-truncation).
    tutor_system = build_tutor_system_prompt(
        tutor_sku=body.tutor_sku,
        brain_context=body.brain_context,
        functioning_level=body.functioning_level,
        locale=body.locale,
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
        return {
            "response": injection_redirect(resolved_locale),
            "model": "deterministic",
            "prompt_tokens": 0,
            "completion_tokens": 0,
            "gated": True,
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
            homework_summary = (
                "Problems being worked on (the student's CURRENT problem is listed first when known):\n"
            )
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
                        room = _MAX_SUMMARY_CHARS - len(homework_summary) - len(_ITEM_TRUNCATION_NOTE) - 100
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

    system_prompt = _HOMEWORK_AGENT_SYSTEM_PROMPT.format(
        tutor_context=f"You are acting as the homework helper with the persona context:\n{tutor_system[:500]}",
        homework_summary=homework_summary or "No specific homework loaded yet.",
    )

    # Append the instructional context UNtruncated (the persona above is what the
    # 500-char cap trims): reading demand, measured level or 'not assessed', and
    # Speech/SEL supports always reach the model.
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

    try:
        result = await generate_completion(
            system_prompt=system_prompt,
            user_prompt=turn_prompt,
            max_tokens=body.max_tokens,
            temperature=0.7,
            tenant_id=body.brain_context.get("tenant_id"),
            # ADR 0024: a homework reply is a HINT task (never the final answer).
            routing=routing_signals.for_homework_chat(
                tutor_sku=body.tutor_sku,
                brain_context=body.brain_context,
                homework_context=body.homework_context,
                messages=body.messages,
                functioning_level=body.functioning_level,
                locale=body.locale,
                learner_id=body.brain_context.get("learner_id") or body.learner_id,
                delivery_level=str(gate_ctx.routing_band),
            ),
        )

        # Homework replies are child-facing: run the same quality gate as
        # /generate and /tutor/chat. Safety/PII failures REPLACE the reply
        # with the deterministic safe line; soft failures (readability/
        # compliance) are served but logged for moderation. The readability
        # ceiling is the context's reading demand (never a silent "12").
        gated = False
        quality = run_quality_gate(
            content=result["content"],
            delivery_level=str(gate_ctx.gate_level),
            functioning_level=body.functioning_level,
            sensory_profile=body.brain_context.get("sensory_profile"),
            accommodations=body.brain_context.get("active_accommodations"),
            access_plan=body.brain_context.get("access_plan"),
            tutor_sku=body.tutor_sku,
            model_used=result.get("model"),
            learner_id=body.brain_context.get("learner_id") or body.learner_id,
            tenant_id=body.brain_context.get("tenant_id"),
            content_type="homework_chat",
        )
        if not quality["passed"]:
            failed_gates = {g["gate"] for g in quality.get("gates", []) if not g["passed"]}
            if failed_gates & {"safety", "pii_leak"}:
                logger.warning(
                    "homework_chat: safety/PII gate replaced reply (gates=%s)",
                    sorted(failed_gates),
                )
                result["content"] = safe_chat_fallback(resolved_locale)
                gated = True
            else:
                logger.warning(
                    "homework_chat: soft quality-gate failure served (gates=%s)",
                    sorted(failed_gates),
                )

        # Sprint 10 + red-team HW-06/G06: responsible-AI evaluation for
        # homework output with EXPLICIT policy outcomes — pass, deny,
        # unavailable, not_applicable. A denial is ENFORCED before display;
        # an UNAVAILABLE required evaluator (flag on, call failed) is never
        # an implicit pass: the versioned local integrity validator enforces
        # the known answer-handing patterns instead. Flag off means the
        # policy is not mandated in this deployment (not_applicable) and is
        # reported as such, never as a pass.
        policy_outcome = "not_applicable"
        policy_enforced_by: str | None = None
        if responsible_ai_enabled():
            rai_result = await evaluate_responsible_ai(
                learner_id=str(body.brain_context.get("learner_id") or ""),
                context_type="homework",
                input_summary=learner_message,
                output=result["content"],
                learner_profile_summary={
                    "functioningLevel": body.functioning_level,
                    "accommodations": body.brain_context.get("active_accommodations") or [],
                },
                policy_mode="enforce",
            )
            if rai_result is None:
                policy_outcome = "unavailable"
                if _local_integrity_denies(result["content"]):
                    logger.warning(
                        "homework_chat: evaluator unavailable — local integrity validator "
                        "denied the reply (%s)",
                        LOCAL_INTEGRITY_POLICY_VERSION,
                    )
                    result["content"] = safe_chat_fallback(resolved_locale)
                    gated = True
                    policy_enforced_by = LOCAL_INTEGRITY_POLICY_VERSION
            elif not rai_result.get("allowed", True):
                policy_outcome = "deny"
                policy_enforced_by = "responsible-ai-svc"
                logger.warning(
                    "responsible-AI denied homework response (enforced): severity=%s",
                    rai_result.get("severity"),
                )
                result["content"] = safe_chat_fallback(resolved_locale)
                gated = True
            else:
                policy_outcome = "pass"

        # Four-area Discovery P04: complete the routing receipt with the gate
        # verdict (homework chat previously attached none) and the content-free
        # instructional-context provenance.
        attach_gate_outcome(result.get("receipt_id"), quality)
        attach_instructional_context(
            result.get("receipt_id"),
            state=gate_ctx.state,
            view=receipt_view(gate_ctx.ctx) if gate_ctx.ctx else None,
            ignored_top_level_delivery_level=gate_ctx.ignored_top_level_delivery_level,
        )

        return {
            "response": result["content"],
            "model": result["model"],
            "prompt_tokens": result["prompt_tokens"],
            "completion_tokens": result["completion_tokens"],
            "gated": gated,
            # G06: the explicit required-policy outcome and what enforced it.
            "policy_outcome": policy_outcome,
            **({"policy_enforced_by": policy_enforced_by} if policy_enforced_by else {}),
        }
    except Exception as e:
        logger.error("Homework chat failed: %s", e)
        raise HTTPException(status_code=503, detail=f"Homework chat failed: {e!s}") from e
