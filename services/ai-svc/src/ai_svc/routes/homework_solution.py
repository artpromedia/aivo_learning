"""The worked solution of an authorized solution reveal (CR-F).

``POST /api/ai/homework/solution`` is called by tutor-svc only, and only
after tutor-svc has decided from its own records that the learner may see
the solution of ONE confirmed question (their own attempt was submitted and
the hints for it were used). The homework chat route never calls this, and a
chat message can never reach it: the Socratic contract of ``/chat`` is
unchanged.

What this route does, in order:

1. the same gates as the chat route: internal authentication (the router
   dependency), the governed instructional context, the self-hosted model
   policy (no hosted vendor), the tenant budget, the serving ceiling (the
   plane's own), the injection screen on the question text, the quality gate
   (safety, PII, reading level) and the responsible-AI evaluation;
2. ONE structured generation (``homework-solution/1``: steps plus a final
   answer) for the confirmed question text only;
3. a check of how correct the shown answer is:
   - the server holds the answer (a deterministic solver's result, or a key
     of authoritative origin): it is given to the generation as trusted
     input, and the final answer shown is ALWAYS the server's. A solution
     whose own final answer disagrees is regenerated once; if it still
     disagrees, a short method explanation is written for the known answer;
     failing that the answer is shown alone. ``verification`` is
     ``solver_verified`` / ``key_match``;
   - no ground truth: the solution is generated without any answer, then
     compared with an independent one: the answer the adaptation model
     stored for the item when there is one (it is a model's proposal, so it
     is a check and never an input), else a second generation that solves
     the question without seeing the first. Agreement is ``cross_checked``;
     disagreement gets one regeneration and is then shown as ``unverified``;
   - a question with no single right answer: one example approach as an
     outline, ``not_applicable``.

At most ``MAX_GENERATIONS`` model calls are made. An unavailable model is a
retryable 503 and a safety or privacy refusal is a typed 422; neither is
worded as "no solution for this question", and tutor-svc records neither as
a reveal.
"""

from __future__ import annotations

import functools
import logging
from dataclasses import dataclass
from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, model_validator

from ..prompts.versions import prompt_version
from ..routing import signals as routing_signals
from ..routing.errors import HighImpactReviewQueued, SelfHostedUnavailable
from ..services.budget_caps import (
    BudgetExceeded,
    TenantBudgetRequired,
    quota_exhausted_envelope,
    tenant_budget_required_envelope,
)
from ..services.chat_safety import safe_chat_fallback
from ..services.generation_support import GENERATION_SUPPORT_GATES
from ..services.homework_coaching import REF_PATTERN
from ..services.homework_presentation import homework_access_plan
from ..services.homework_solution import (
    AGREE,
    ANSWER_KIND_EXAMPLE,
    BASIS_AGREED,
    BASIS_CHECK_UNAVAILABLE,
    BASIS_DISAGREED,
    BASIS_OPEN_TASK,
    BASIS_STORED_AGREED,
    CHECK_SCHEMA,
    CHECK_STAGE_VALIDATOR,
    CODE_GROUND_TRUTH_MISMATCH,
    CODE_PLANE_REFUSAL,
    CODE_READABILITY,
    CODE_SAFETY_GATE,
    CODE_SCHEMA,
    MAX_CHOICE_CHARS,
    MAX_CHOICES,
    MAX_GENERATIONS,
    MAX_GROUND_TRUTH_CHARS,
    MAX_QUESTION_CHARS,
    METHOD_SCHEMA,
    METHOD_STAGE_VALIDATOR,
    SOLUTION_SCHEMA,
    SOLUTION_SCHEMA_DIGEST,
    SOLUTION_SCHEMA_VERSION,
    SOLUTION_SYSTEM_INSTRUCTION,
    STEPS_ANSWER_ONLY,
    STEPS_METHOD,
    STEPS_OUTLINE,
    STEPS_WORKED,
    VERIFICATION_CROSS_CHECKED,
    VERIFICATION_NOT_APPLICABLE,
    VERIFICATION_UNVERIFIED,
    SolutionCandidate,
    SolutionContext,
    answers_agree,
    read_check_answer,
    render_check_block,
    render_method_block,
    render_question_prompt,
    render_solution_block,
    resolve_solution_context,
    schema_stage_validator,
    solution_correction,
    solution_digest,
    validate_method,
    validate_solution,
)
from ..services.homework_text import homework_text_completion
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
from .homework import (
    _PROFILE_NOTICE,
    ProfileState,
    _effective_functioning_level,
    _failed_gates,
    _require_internal,
    _structured_refusal,
)

logger = logging.getLogger("ai-svc.homework-solution")

# Model policy (owner, 2026-10-25, amended by decision D2 on 2026-11-29): owned
# models first; typed text may then use the consented hosted backup inside the
# hosted window (services/homework_text.py). Tests stub this module-level name.
generate_completion = functools.partial(homework_text_completion, surface="solution")

#: The solution is a reasoning task: the reasoner is tried first.
HOMEWORK_SOLUTION_MODEL_CHAIN: tuple[str, ...] = ("aivo-reasoner", "aivo-tutor", "aivo-educore")
#: The independent check prefers a DIFFERENT model role. Which model serves
#: either call still depends on what is deployed and on the serving ceiling,
#: so the response reports whether the two differed (``checker_distinct``).
HOMEWORK_SOLUTION_CHECK_MODEL_CHAIN: tuple[str, ...] = (
    "aivo-tutor",
    "aivo-educore",
    "aivo-reasoner",
)

#: The responsible-AI context of a reveal. It is deliberately not "homework":
#: that context runs the answer-withholding validator, which exists to keep
#: an answer out of a reply. Safety, age-appropriateness, profile and
#: injection policies all still run.
RESPONSIBLE_AI_CONTEXT = "homework_solution"

_HARD_GATES = frozenset({"safety", "pii_leak"}) | GENERATION_SUPPORT_GATES

#: The rewrite instruction of a solution above the learner's reading level.
#: It is this route's own: the chat route's ends by telling the model not to
#: give the answer, which is the opposite of what a solution is for.
_READABILITY_CORRECTION = (
    "## READING LEVEL CORRECTION (previous solution rejected)\n"
    "Your previous solution was above this learner's reading level. Rewrite it with "
    "shorter sentences and everyday words. Keep the same method and the same final "
    "answer: simplify the LANGUAGE, never the ideas."
)

#: How the reading-level check of the shown solution ended. `above_level`:
#: one rewrite was asked for and the result was still above the learner's
#: level; it is shown, and recorded as such. Reading level alone never
#: withholds a reveal (safety and privacy gates do).
READABILITY_OK = "pass"
READABILITY_REWRITE = "rewrite"
READABILITY_ABOVE_LEVEL = "above_level"


def _over_level_only(candidate: SolutionCandidate) -> bool:
    """True for a readable, contract-valid candidate whose ONLY fault is its
    reading level."""
    return candidate.steps is not None and set(candidate.codes) == {CODE_READABILITY}


router = APIRouter(
    prefix="/api/ai/homework",
    tags=["homework"],
    dependencies=[Depends(_require_internal)],
)


class SolutionItemIn(BaseModel):
    """The confirmed question the reveal is for, resolved by tutor-svc from
    stored rows (never from a client body)."""

    item_id: str = Field(pattern=REF_PATTERN)
    text: str = Field(min_length=1, max_length=MAX_QUESTION_CHARS)
    choices: list[str] = Field(default_factory=list, max_length=MAX_CHOICES)

    @model_validator(mode="after")
    def _bounded_choices(self) -> SolutionItemIn:
        self.choices = [str(c)[:MAX_CHOICE_CHARS] for c in self.choices]
        return self


class GroundTruthIn(BaseModel):
    """The correct final answer as the server holds it. Sent only on this
    route, only for the item being revealed."""

    source: Literal["server_key", "deterministic_solver"]
    answer: str = Field(min_length=1, max_length=MAX_GROUND_TRUTH_CHARS)
    solver: str | None = Field(default=None, max_length=80)


class HomeworkSolutionRequest(BaseModel):
    tutor_sku: str
    learner_id: str
    functioning_level: str = "STANDARD"
    brain_context: dict[str, Any] = Field(default_factory=dict)
    support_context: dict[str, Any] | None = None
    instructional_context: dict | None = None
    profile_state: ProfileState | None = None
    subject: str | None = Field(default=None, max_length=64)
    item: SolutionItemIn
    answer_kind: Literal["single_answer", "example_approach"] = "single_answer"
    ground_truth: GroundTruthIn | None = None
    # An answer the server stored for the item that is not ground truth (the
    # adaptation model's proposal). Compared with the solution afterwards;
    # never rendered into a prompt.
    prior_answer: str | None = Field(default=None, max_length=MAX_GROUND_TRUTH_CHARS)
    max_tokens: PlaneOutputTokens = PLANE_MAX_OUTPUT_TOKENS
    locale: str | None = None
    response_language: str | None = None

    @model_validator(mode="after")
    def _response_language_is_the_explicit_locale(self) -> HomeworkSolutionRequest:
        self.locale = explicit_response_locale(self.response_language, self.locale)
        return self


@dataclass
class _Generation:
    """One model call of a reveal, for the receipts."""

    result: dict[str, Any]
    quality: dict[str, Any] | None
    codes: tuple[str, ...]
    purpose: str  # solution | regeneration | method | check


def _denied(code: str, reason_codes: list[str], locale: str | None) -> HTTPException:
    """A safety or privacy refusal: typed, with the reviewed safe line the
    chat route serves. Codes only; nothing about the question."""
    return HTTPException(
        status_code=422,
        detail={
            "error": {
                "code": "solution_denied",
                "reason": code,
                "reason_codes": reason_codes[:12],
                "retryable": False,
                "message": safe_chat_fallback(locale),
            }
        },
    )


def _unavailable(reason: str) -> HTTPException:
    """Nothing could be generated right now. Retryable: the learner tries
    again shortly and loses nothing."""
    return HTTPException(
        status_code=503,
        detail={"error": {"code": "solution_unavailable", "reason": reason, "retryable": True}},
    )


@router.get("/solution-contract")
async def homework_solution_contract():
    """The published contract of a solution reveal's generation: versions,
    the exact instruction and the exact response schema."""
    return {
        "schema_version": SOLUTION_SCHEMA_VERSION,
        "prompt_version": prompt_version("homework_solution"),
        "schema_digest": SOLUTION_SCHEMA_DIGEST,
        "schema": SOLUTION_SCHEMA,
        "system_instruction": SOLUTION_SYSTEM_INSTRUCTION,
        "verification": [
            "key_match",
            "solver_verified",
            "cross_checked",
            "unverified",
            "not_applicable",
        ],
        "recovery": {
            "max_generations": MAX_GENERATIONS,
            "ground_truth": "one regeneration, then a method explanation, then the answer alone",
            "no_ground_truth": "the stored answer or one independent check, one regeneration, then unverified",
            "unavailable_model": "http_503_solution_unavailable",
            "safety_or_privacy": "http_422_solution_denied",
        },
        "model_chain": list(HOMEWORK_SOLUTION_MODEL_CHAIN),
        "check_model_chain": list(HOMEWORK_SOLUTION_CHECK_MODEL_CHAIN),
    }


@router.post("/solution")
async def homework_solution(body: HomeworkSolutionRequest):
    effective_level = _effective_functioning_level(body.functioning_level, body.profile_state)
    gate_ctx = resolve_for_gate(
        body.instructional_context,
        top_level_delivery_level=body.brain_context.get("delivery_level"),
        legacy_level="12",
    )
    if gate_ctx.state == "invalid":
        raise HTTPException(status_code=422, detail="invalid instructional_context")
    if gate_ctx.state == "absent" and strict_mode():
        raise HTTPException(status_code=422, detail="instructional_context required")

    resolved_locale = _effective_locale(body.locale, body.brain_context)
    ctx: SolutionContext = resolve_solution_context(
        item_id=body.item.item_id,
        question=body.item.text,
        choices=body.item.choices,
        answer_kind=body.answer_kind,
        ground_truth=body.ground_truth.model_dump() if body.ground_truth is not None else None,
        prior_answer=body.prior_answer,
    )

    # The question is learner- or worksheet-supplied text that lands in a
    # prompt. A question that reads as an instruction to the model is not
    # solved: the existing moderation answer (no model call).
    injected = detect_prompt_injection(ctx.question) or [
        marker for choice in ctx.choices for marker in detect_prompt_injection(choice)
    ]
    if injected:
        logger.warning(
            "homework_solution: prompt-injection guard tripped on the question (markers=%s)",
            injected,
        )
        raise _denied("question_flagged", ["prompt_injection"], resolved_locale)

    access_plan = homework_access_plan(body.brain_context, gate_ctx.ctx)
    prompt_brain = dict(body.brain_context)
    if body.support_context is not None:
        prompt_brain["support_context"] = body.support_context
    if access_plan:
        prompt_brain["access_plan"] = access_plan
    tutor_system = build_tutor_system_prompt(
        tutor_sku=body.tutor_sku,
        brain_context=prompt_brain,
        functioning_level=effective_level,
        locale=body.locale,
        surface="homework",
    )
    profile_block = (
        "## Learner Persona and Profile (complete — follow every accommodation, sensory "
        f"adjustment and access-plan support in it)\n{tutor_system}"
    )
    if body.profile_state in ("stale", "unavailable"):
        profile_block += "\n" + _PROFILE_NOTICE
    if gate_ctx.ctx:
        profile_block += "\n" + render_prompt_block(gate_ctx.ctx)
    language = _build_language_directive(resolved_locale)

    def system_for(block: str) -> str:
        # The contract block comes after the profile so it is the rule the
        # model reads last before the response language.
        return f"{profile_block}\n\n{block}\n{language}"

    tenant_id = body.brain_context.get("tenant_id")
    learner_ref = body.brain_context.get("learner_id") or body.learner_id
    user_prompt = render_question_prompt(ctx)
    version = prompt_version("homework_solution")

    def kwargs_for(
        schema: dict[str, Any], validator: Any, chain: tuple[str, ...]
    ) -> dict[str, Any]:
        return {
            "user_prompt": user_prompt,
            "max_tokens": body.max_tokens,
            "temperature": 0.2,
            "routing": routing_signals.for_homework_solution(
                tutor_sku=body.tutor_sku,
                brain_context=body.brain_context,
                functioning_level=effective_level,
                locale=body.locale,
                learner_id=learner_ref,
                delivery_level=str(gate_ctx.routing_band),
                response_schema=schema,
                response_validator=validator,
            ),
            "model_chain": chain,
            "hosted_allowed": False,
            "response_format": schema,
            "prompt_version": version,
        }

    generations: list[_Generation] = []

    async def call(system_prompt: str, purpose: str, **kwargs: Any) -> dict[str, Any] | None:
        """One model call inside the budget. None when the budget is spent or
        the call could not be made (the caller falls back)."""
        if len(generations) >= MAX_GENERATIONS:
            return None
        try:
            result = await generate_completion(
                system_prompt=system_prompt, tenant_id=tenant_id, **kwargs
            )
        except TenantBudgetRequired as e:
            raise HTTPException(status_code=400, detail=tenant_budget_required_envelope(e)) from e
        except BudgetExceeded as e:
            if not generations:
                raise HTTPException(status_code=429, detail=quota_exhausted_envelope(e)) from e
            logger.warning("homework_solution: budget exhausted on a follow-up call (%s)", purpose)
            return None
        except (SelfHostedUnavailable, HighImpactReviewQueued) as e:
            if not generations:
                raise HTTPException(status_code=503, detail={"error": e.envelope()}) from e
            logger.warning("homework_solution: model unavailable on a follow-up call (%s)", purpose)
            return None
        except Exception as e:
            if not generations:
                logger.error("homework_solution: generation failed (%s)", type(e).__name__)
                raise _unavailable("generation_failed") from e
            logger.warning(
                "homework_solution: follow-up call failed (%s, %s)", purpose, type(e).__name__
            )
            return None
        generations.append(_Generation(result, None, (), purpose))
        return result

    def gate(content: str, model_used: Any) -> dict[str, Any]:
        return run_quality_gate(
            content=content,
            delivery_level=str(gate_ctx.gate_level),
            functioning_level=effective_level,
            sensory_profile=body.brain_context.get("sensory_profile"),
            accommodations=body.brain_context.get("active_accommodations"),
            access_plan=access_plan,
            support_context=prompt_brain.get("support_context"),
            tutor_sku=body.tutor_sku,
            model_used=model_used,
            learner_id=learner_ref,
            tenant_id=tenant_id,
            content_type="homework_solution",
        )

    def judge(result: dict[str, Any], *, method: bool = False) -> tuple[SolutionCandidate, bool]:
        """(candidate with every code, hard-gate failure). A plane guardrail
        refusal is authoritative and raises the typed denial."""
        if result.get("refused") and not _structured_refusal(result):
            generations[-1].codes = (CODE_PLANE_REFUSAL,)
            raise _denied(
                CODE_PLANE_REFUSAL,
                [str(c) for c in result.get("refusal_reason_codes") or []],
                resolved_locale,
            )
        candidate = (
            validate_method(result.get("content"), ctx)
            if method
            else validate_solution(result.get("content"), ctx)
        )
        codes = list(candidate.codes)
        if result.get("refused"):
            codes = [CODE_SCHEMA]
        hard = False
        if candidate.steps is not None:
            quality = gate(candidate.text(), result.get("model"))
            generations[-1].quality = quality
            failed = _failed_gates(quality)
            if failed & _HARD_GATES:
                hard = True
                codes.append(CODE_SAFETY_GATE)
            elif "readability" in failed:
                codes.append(CODE_READABILITY)
            elif failed:
                logger.warning(
                    "homework_solution: soft quality-gate failure (gates=%s)", sorted(failed)
                )
        judged = SolutionCandidate(
            candidate.steps, candidate.final_answer, tuple(dict.fromkeys(codes))
        )
        generations[-1].codes = judged.codes
        return judged, hard

    def correction_for(codes: tuple[str, ...]) -> str:
        blocks = [solution_correction(codes, ctx)]
        if CODE_READABILITY in codes:
            blocks.append(_READABILITY_CORRECTION)
        return "\n\n".join(blocks)

    solution_kwargs = kwargs_for(
        SOLUTION_SCHEMA, schema_stage_validator(), HOMEWORK_SOLUTION_MODEL_CHAIN
    )
    solution_system = system_for(render_solution_block(ctx))

    async def attempt(
        correction: str | None, purpose: str
    ) -> tuple[SolutionCandidate, bool] | None:
        system = solution_system if correction is None else f"{solution_system}\n\n{correction}"
        result = await call(system, purpose, **solution_kwargs)
        return None if result is None else judge(result)

    first = await attempt(None, "solution")
    if first is None:  # unreachable: the first call raises instead of returning None
        raise _unavailable("generation_failed")
    candidate, hard_failed = first
    truth = ctx.ground_truth
    shown_steps: list[dict[str, Any]] = []
    shown_final: str | None = None
    steps_basis = STEPS_WORKED
    served: dict[str, Any] = generations[0].result
    checker_model: str | None = None
    # The final answer of the generation whose steps are shown beside a
    # server-held answer. For tutor-svc's own check only; never for a client.
    model_final: str | None = None
    # True when what is shown is still above the learner's reading level
    # after the one rewrite.
    shown_over_level = False

    def agrees_with_truth(c: SolutionCandidate) -> bool:
        if truth is None:
            return False
        return answers_agree(c.final_answer, truth.answer, ctx.choices) == AGREE or (
            answers_agree(c.final_answer, ctx.display_answer(), ctx.choices) == AGREE
        )

    if truth is not None:
        # The server holds the answer. What is shown as the final answer is
        # ALWAYS the server's; the model's steps are shown only when their
        # own final answer is that answer.
        verification, basis = truth.verification, truth.basis
        shown_final = ctx.display_answer()
        good = candidate.ok and agrees_with_truth(candidate)
        # A solution that arrives at the known answer and is only above the
        # learner's reading level is kept: it is shown if the rewrite is no
        # better.
        over_level: tuple[SolutionCandidate, dict[str, Any]] | None = (
            (candidate, served)
            if _over_level_only(candidate) and agrees_with_truth(candidate)
            else None
        )
        if not good and not hard_failed:
            codes = candidate.codes or (CODE_GROUND_TRUTH_MISMATCH,)
            if candidate.ok:
                generations[-1].codes = codes
            logger.warning("homework_solution: one regeneration (codes=%s)", ",".join(codes))
            second = await attempt(correction_for(codes), "regeneration")
            if second is not None:
                candidate, hard_failed = second
                served = generations[-1].result
                good = candidate.ok and agrees_with_truth(candidate)
                if candidate.ok and not good:
                    generations[-1].codes = (CODE_GROUND_TRUTH_MISMATCH,)
                if _over_level_only(candidate) and agrees_with_truth(candidate):
                    over_level = (candidate, served)
        if not good and over_level is not None:
            candidate, served = over_level
            good = shown_over_level = True
        if good:
            shown_steps = [s.view() for s in candidate.steps or ()]
            model_final = candidate.final_answer
        else:
            # Still not a solution that arrives at the known answer. A short
            # method explanation is written for it; failing that, the answer
            # is shown alone. A safety or PII gate failure is never re-rolled.
            steps_basis = STEPS_ANSWER_ONLY
            if not hard_failed:
                result = await call(
                    system_for(render_method_block(ctx)),
                    "method",
                    **kwargs_for(
                        METHOD_SCHEMA, METHOD_STAGE_VALIDATOR, HOMEWORK_SOLUTION_MODEL_CHAIN
                    ),
                )
                if result is not None:
                    method, method_hard = judge(result, method=True)
                    if (method.ok or _over_level_only(method)) and not method_hard:
                        shown_over_level = not method.ok
                        shown_steps = [s.view() for s in method.steps or ()]
                        steps_basis = STEPS_METHOD
                        served = result
            logger.warning("homework_solution: served %s for a known answer", steps_basis)
    else:
        # Kept in case the rewrite is no better: a valid solution that is only
        # above the learner's reading level.
        over_level = (candidate, served) if _over_level_only(candidate) else None
        if not candidate.ok and not hard_failed:
            logger.warning(
                "homework_solution: one regeneration (codes=%s)", ",".join(candidate.codes)
            )
            second = await attempt(correction_for(candidate.codes), "regeneration")
            if second is not None:
                candidate, hard_failed = second
                served = generations[-1].result
                if _over_level_only(candidate):
                    over_level = (candidate, served)
        if not candidate.ok and over_level is not None:
            # Reading level alone never withholds a reveal: the solution is
            # shown and recorded as above level. (It passed the safety and
            # privacy gates itself.)
            candidate, served = over_level
            hard_failed = False
            shown_over_level = True
        if hard_failed:
            raise _denied(CODE_SAFETY_GATE, [CODE_SAFETY_GATE], resolved_locale)
        if not candidate.ok and not shown_over_level:
            # Nothing valid to show and no known answer to fall back on.
            raise _unavailable("no_valid_solution")
        if ctx.answer_kind == ANSWER_KIND_EXAMPLE:
            verification, basis, steps_basis = (
                VERIFICATION_NOT_APPLICABLE,
                BASIS_OPEN_TASK,
                STEPS_OUTLINE,
            )
        else:
            # No ground truth. The solution was generated without any answer;
            # it is now compared with an independent one.
            verification, basis = VERIFICATION_UNVERIFIED, BASIS_CHECK_UNAVAILABLE
            prior = ctx.prior_answer

            def agrees_with_prior(c: SolutionCandidate) -> bool:
                return prior is not None and (
                    answers_agree(c.final_answer, prior, ctx.choices) == AGREE
                )

            if agrees_with_prior(candidate):
                # The answer stored when the worksheet was adapted agrees.
                verification, basis = VERIFICATION_CROSS_CHECKED, BASIS_STORED_AGREED
            else:
                if prior is not None:
                    basis = BASIS_DISAGREED
                # A second generation solves the question without seeing the first.
                check = await call(
                    system_for(render_check_block(ctx)),
                    "check",
                    **kwargs_for(
                        CHECK_SCHEMA, CHECK_STAGE_VALIDATOR, HOMEWORK_SOLUTION_CHECK_MODEL_CHAIN
                    ),
                )
                check_answer = None
                if check is not None and not check.get("refused"):
                    check_answer = read_check_answer(check.get("content"), ctx)
                    checker_model = check.get("model")

                def agrees_with_check(c: SolutionCandidate) -> bool:
                    return check_answer is not None and (
                        answers_agree(c.final_answer, check_answer, ctx.choices) == AGREE
                    )

                if agrees_with_check(candidate):
                    verification, basis = VERIFICATION_CROSS_CHECKED, BASIS_AGREED
                elif check_answer is not None or prior is not None:
                    basis = BASIS_DISAGREED
                    # One regeneration of the solution (it is told nothing
                    # about either check), compared with the same checks.
                    again = await attempt(None, "regeneration")
                    if again is not None and again[0].ok and not again[1]:
                        candidate = again[0]
                        served = generations[-1].result
                        shown_over_level = False
                        if agrees_with_check(candidate):
                            verification, basis = VERIFICATION_CROSS_CHECKED, BASIS_AGREED
                        elif agrees_with_prior(candidate):
                            verification, basis = VERIFICATION_CROSS_CHECKED, BASIS_STORED_AGREED
        shown_steps = [s.view() for s in candidate.steps or ()]
        shown_final = candidate.final_answer

    shown_text = "\n".join(
        [line for s in shown_steps for line in (s["say"], s.get("work") or "") if line]
        + ([shown_final] if shown_final else [])
    )

    # Responsible-AI evaluation of exactly what would be shown. Explicit
    # outcomes, as on the chat route: a denial is enforced, and "enabled but
    # unreachable" is never an implicit pass.
    policy_outcome = "not_applicable"
    rai_result = await evaluate_responsible_ai(
        learner_id=str(learner_ref or ""),
        context_type=RESPONSIBLE_AI_CONTEXT,
        input_summary="",
        output=shown_text,
        learner_profile_summary={
            "functioningLevel": effective_level,
            "accommodations": body.brain_context.get("active_accommodations") or [],
        },
        policy_mode="enforce",
    )
    if rai_result is None and responsible_ai_enabled():
        raise _unavailable("responsible_ai_unavailable")
    if rai_result is not None:
        if rai_result.get("allowed") is not True:
            logger.warning(
                "responsible-AI denied a homework solution (enforced): severity=%s",
                rai_result.get("severity"),
            )
            raise _denied("responsible_ai_denied", ["responsible_ai_denied"], resolved_locale)
        policy_outcome = "pass"

    for generation in generations:
        gates_view = {
            **(generation.quality or {"passed": False, "gates": []}),
            "gates": [
                *((generation.quality or {}).get("gates", [])),
                {"gate": "solution_contract", "passed": not generation.codes},
            ],
        }
        attach_gate_outcome(generation.result.get("receipt_id"), gates_view)
        attach_instructional_context(
            generation.result.get("receipt_id"),
            state=gate_ctx.state,
            view=receipt_view(gate_ctx.ctx) if gate_ctx.ctx else None,
            ignored_top_level_delivery_level=gate_ctx.ignored_top_level_delivery_level,
        )

    if shown_over_level:
        readability_outcome = READABILITY_ABOVE_LEVEL
        logger.warning("homework_solution: shown above the learner's reading level")
    elif any(CODE_READABILITY in g.codes for g in generations):
        readability_outcome = READABILITY_REWRITE
    else:
        readability_outcome = READABILITY_OK

    solver_model = served.get("model")
    return {
        "schema_version": SOLUTION_SCHEMA_VERSION,
        "prompt_version": version,
        "item_id": ctx.item_id,
        "answer_kind": ctx.answer_kind,
        "steps": shown_steps,
        "final_answer": shown_final,
        "model_final_answer": model_final,
        "verification": verification,
        "basis": basis,
        "steps_basis": steps_basis,
        "solution_digest": solution_digest(shown_steps, shown_final),
        "model": solver_model,
        "checker_model": checker_model,
        # True only when an independent check ran AND a different model served it.
        "checker_distinct": bool(checker_model and solver_model and checker_model != solver_model),
        "generations": len(generations),
        "prompt_tokens": sum(int(g.result.get("prompt_tokens") or 0) for g in generations),
        "completion_tokens": sum(int(g.result.get("completion_tokens") or 0) for g in generations),
        "policy_outcome": policy_outcome,
        # The reading-level check of what is shown (see READABILITY_*).
        "readability_outcome": readability_outcome,
        # Codes only (never content): what each generation was found to break.
        "receipt": [{"purpose": g.purpose, "codes": list(g.codes)} for g in generations],
        "profile_state": body.profile_state,
    }
