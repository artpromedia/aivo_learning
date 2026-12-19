import asyncio
import dataclasses
import hmac
import json
import logging
import os
import re
from collections.abc import Awaitable, Callable
from typing import Any

from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel, ConfigDict, Field, model_validator

from ..audit import emit_ai_audit
from ..internal_secret import internal_sender_secret
from ..log_redaction import content_digest
from ..prompts.versions import prompt_version
from ..routing import signals as routing_signals
from ..routing.errors import (
    AnthropicOutputRejected,
    GeneratedOutputRejected,
    HighImpactReviewQueued,
    SelfHostedUnavailable,
    ThirdPartyTransferNotPermitted,
)
from ..services import lesson_studio as studio, lesson_studio_protocol as studio_protocol
from ..services.baseline_generator import build_baseline_generation_prompt
from ..services.baseline_schemas import (
    BaselineGenerationPayload,
    validate_baseline_payload,
    validate_questions_subset,
)
from ..services.budget_caps import BudgetExceeded, quota_exhausted_envelope
from ..services.chat_safety import safe_chat_fallback
from ..services.content_exclusions import content_exclusion_instruction
from ..services.curriculum_client import load_curriculum_grounding
from ..services.generation_support import GENERATION_SUPPORT_GATES, GenerationSupportDenied
from ..services.homework_answer_withholding import (
    CODE_EXPECTED_ANSWER,
    CODE_HANDOVER,
    CODE_OWN_PROBLEM,
    CODE_PARALLEL_MATCH,
    CODE_WORKED_SOLUTION,
    OUTCOME_BLOCK as WITHHOLDING_BLOCK,
    OUTCOME_PASS as WITHHOLDING_PASS,
    OUTCOME_REWRITE as WITHHOLDING_REWRITE,
    RUNGS as WITHHOLDING_RUNGS,
    VALIDATOR_VERSION as WITHHOLDING_VERSION,
    EnforcedReply,
    WithholdingVerdict,
    check_reply,
    correction_instruction,
    enforce_answer_withholding,
    ladder_step,
    learner_offered_key,
    normalize_text,
    record_outcome,
)
from ..services.iep_drafter import (
    IepDraftAccommodation,
    IepDraftGoal,
    IepDraftPayload,
    build_iep_draft_prompt,
    build_iep_draft_prompt_from_snapshot,
    validate_iep_draft,
)
from ..services.injection_guard import detect_prompt_injection
from ..services.instructional_context import (
    receipt_view,
    render_prompt_block as render_instructional_context_block,
    resolve_for_gate,
    strict_mode,
)
from ..services.lesson_shell_activities import (
    GENERATED_ACTIVITY_CONTRACT_VERSION_V2,
    validate_activity_plan,
    validate_learner_context,
)
from ..services.lesson_target import (
    MAX_BRIDGE_SKILLS,
    BridgeSkill,
    PresentationRules,
    TargetObjective,
)
from ..services.llm_gateway import (
    generate_chat_completion,
    generate_completion,
    generate_completion_self_hosted,
)
from ..services.plane_limits import (
    PLANE_MAX_OUTPUT_TOKENS,
    PLANE_PROMPT_BUDGET_BYTES,
    OwnedPlaneRequestTooLarge,
    PlaneOutputTokens,
    qualified_bound,
    require_plane_admissible,
)
from ..services.prompt_builder import (
    _effective_locale,
    _resolve_locale_opt,
    build_content_generation_prompt,
    build_tutor_system_prompt,
    explicit_response_locale,
    resolve_objective_topic,
    validate_topic_matches_grade_target,
)
from ..services.quality_gate import run_quality_gate
from ..services.responsible_ai_client import (
    denial_severity as rai_denial_severity,
    denial_violations as rai_denial_violations,
    evaluate as evaluate_responsible_ai,
    log_denial as log_rai_denial,
    responsible_ai_enabled,
)
from ..services.routing_receipts import (
    attach_gate_outcome,
    attach_grounding_status,
    attach_instructional_context,
    attach_lesson_studio,
    attach_teaching_contract,
)
from ..services.scaffold_enforcer import (
    BASELINE_DEFAULT_CHOICES,
    ChoiceLoad,
    ReadingLoad,
    build_pre_symbolic_observation_payload,
    enforce_batch as enforce_scaffold_batch,
    normalize_level as normalize_functioning_level,
    support_context_choice_load,
)
from ..services.teaching_contract import (
    check_supports,
    generation_governance,
    receipt_view as teaching_receipt_view,
    render_prompt_block as render_teaching_block,
    resolve_generation_scope,
)

logger = logging.getLogger("ai-svc.generate")

# Same internal-auth contract as the sibling routers (tutor_agent, curriculum,
# term_syllabus): callers are other AIVO services (learning-svc, tutor-svc,
# assessment-svc, engagement-svc, admin-svc) presenting the shared
# INTERNAL_AI_TOKEN via X-Internal-Auth. These routes carry IEP content and
# burn LLM budget, so they must not be reachable without a credential even
# from inside the cluster.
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
    prefix="/api/ai",
    tags=["content-generation"],
    dependencies=[Depends(_require_internal)],
)


class ContentRequest(BaseModel):
    subject: str
    topic: str
    # Required — a silent grade default ("THIRD" historically) generates
    # wrong-grade content for every learner whose caller forgot the field.
    # learning-svc resolves these from curriculum_alignment before calling.
    grade_target: str
    delivery_level: str
    functioning_level: str = "STANDARD"
    content_type: str = "LESSON"
    brain_context: dict = {}
    support_context: dict | None = None
    max_tokens: int = 2000
    # Live adaptive signals. learning-svc has always sent current_mastery /
    # mastery_trend; until these were declared here pydantic silently dropped
    # them, leaving the scaffolding prompt blocks unreachable on every route.
    current_mastery: float | None = None
    mastery_trend: str = "stable"
    attempts_on_current_topic: int = 0
    # GEN-ED Curriculum Alignment: resolved published-curriculum grounding
    # from learning-svc (course/unit, verbatim objective texts, validated
    # standard codes). Must be declared — pydantic silently drops undeclared
    # fields, which would sever the curriculum from the prompt with no error.
    curriculum_context: dict | None = None
    # Four-area Discovery P04: the ONE per-subject instructional context resolved
    # upstream (@aivo/pedagogy). Must be declared — pydantic silently drops
    # undeclared fields. When present it is the single source of the delivery /
    # reading-demand levels; ai-svc computes no grade.
    instructional_context: dict | None = None
    # The ``teaching-contract/1`` for a learner-bound generation. When present
    # it is the single source of the grade, subject, locale and required
    # supports for BOTH the prompt and the output checks. Must be declared —
    # pydantic silently drops undeclared fields.
    teaching_contract: dict | None = None
    # F01 / B24: the caller's declaration of where the prompt text came from.
    # "synthetic" marks program-authored traffic (the lesson:eval harness and
    # the BX03 pre-generation job) and is forwarded to the serving plane as
    # the routing context's traffic class. Anything else — including absent,
    # which every production learner call is — stays the restrictive
    # real_learner class; the declaration can only narrow what serves.
    traffic_data_class: str | None = None
    # K-T3: the lesson's response language — the language the content is
    # written in ("Written entirely in …"). Absent: English, exactly as before.
    response_language: str | None = None
    # generated-activity/v1: the plan of a LESSON_SHELL request (the template
    # of every slot, the band, the access class and its limits), resolved by
    # learning-svc. Must be declared — pydantic silently drops undeclared
    # fields, and the prompt would fall back to the default plan with no
    # error. A plan naming a template this build does not hold is refused.
    activity_plan: dict | None = None
    # generation-learner-context/2: the governed, de-identified learner
    # profile a LESSON_SHELL lesson is written for (response method, reading
    # load, supports, accommodations, a scenario theme, IEP goal links and
    # the bounded, de-identified statements of the goals relevant to the
    # lesson — no learner id). Must be declared, or pydantic drops it and
    # the lesson is written for nobody in particular. Never logged.
    learner_context: dict | None = None
    # aivo.lesson.v1 (content_type "LESSON_STUDIO_V1" only): the studio
    # format's public request envelope, exactly the JSON the model's user
    # message carries —
    #   {"context": {subject, instructionalLevel, targetGrade, audienceBand?,
    #                language, objective, rubricCriteria[], allowedTools[],
    #                supports[], priorEvidence?, sourceMaterials?[{label,text}],
    #                maxChoices?, stepCount,
    #                allowedAssets{imageAsset[], audioAsset[], instrumentRef[]}},
    #    "repair"?: {"issues": [issue codes]}}
    # Strict: an undeclared field, a known-sensitive field (an identifier, a
    # contact detail, raw profile or IEP content, a scoring key) or text the
    # kit's builder refuses is a 422 naming the field path and the rule, never
    # the value (services/lesson_studio.py). Never logged.
    studio_request: dict | None = None
    # Optional {"system_sha256", "user_sha256"}: the SHA-256 of the two
    # message strings the caller's own builder produced for this envelope.
    # When sent, they must equal the messages this service builds or nothing
    # is sent to a model (422).
    studio_message_digests: dict | None = None
    # LJ WS1 (services/lesson_target.py): the enrolled-grade objective the
    # lesson teaches, the lower-grade skills it may use as scaffolds, and the
    # delivery-level presentation rules (presentation-rules/1). When sent, the
    # topic/grade guard checks the objective and the system prompt states both
    # the objective and the rules. Absent: the prompt is built as before.
    target_objective: TargetObjective | None = None
    bridge_skills: list[BridgeSkill] | None = Field(default=None, max_length=MAX_BRIDGE_SKILLS)
    presentation_rules: PresentationRules | None = None

    def lesson_target_kwargs(self) -> dict[str, Any]:
        """The three fields as the plain camelCase dicts prompt_builder reads."""
        return {
            "target_objective": (
                self.target_objective.model_dump(by_alias=True, exclude_none=True)
                if self.target_objective is not None
                else None
            ),
            "bridge_skills": (
                [b.model_dump(by_alias=True, exclude_none=True) for b in self.bridge_skills]
                if self.bridge_skills is not None
                else None
            ),
            "presentation_rules": (
                self.presentation_rules.model_dump(by_alias=True, exclude_none=True)
                if self.presentation_rules is not None
                else None
            ),
        }


def _topic_grade_mismatch(err: ValueError) -> HTTPException:
    """A topic or target objective that names another grade than grade_target.

    A producer bug (the WS2.2 contradiction: a grade-5 bridge title sent as the
    topic of a grade-7 lesson). Refused before any model call.
    """
    return HTTPException(
        status_code=422,
        detail={
            "error": "topic_grade_mismatch",
            "message": str(err),
            "problems": [{"path": "topic", "rule": "topic_grade_mismatch"}],
        },
    )


class ContentResponse(BaseModel):
    content: str
    model: str
    prompt_tokens: int
    completion_tokens: int
    quality_score: float
    quality_gate_passed: bool
    quality_gate_log: dict
    # Serving provenance for the generation behind ``content``. ``model`` above
    # is an alias and proves nothing about ownership or release eligibility;
    # this block carries what the gateway actually attributed:
    #   mode                  aivo_self_hosted | hosted_fallback
    #   deployment_id / artifact_digest / serving_stage   (owned serving only)
    #   cache_hit             the answer came from a provider cache
    #   fresh_owned_inference a fresh inference on an attributed owned artifact
    #   receipt_id            the routing receipt, for joining evidence
    #   rejected_attempts     model outputs rejected before this one was accepted
    #   governance            teaching_contract | instructional_context |
    #                         lesson_instruction_contract | legacy_loose_field
    #   teaching              the scope the prompt and the checks both used
    #   studio                LESSON_STUDIO_V1 only: the typed outcome, attempt,
    #                         model version, request id and the prompt, schema
    #                         and content digests (_StudioTurn.view)
    # Additive and optional: an older client that ignores it is unaffected.
    serving: dict | None = None
    provider: str | None = None
    served_by: str | None = None
    cost_cents: int | None = None
    latency_ms: int | None = None


class TutorChatRequest(BaseModel):
    tutor_sku: str
    learner_id: str
    functioning_level: str = "STANDARD"
    brain_context: dict = {}
    support_context: dict | None = None
    messages: list[dict] = []
    # A child-facing chat reply never needs more than the serving plane
    # admits: model-serving-svc refuses a cap over its default ceiling, every
    # aivo-* model falls back and the turn 503s. A larger caller value is
    # clamped to the ceiling, never refused.
    max_tokens: PlaneOutputTokens = PLANE_MAX_OUTPUT_TOKENS
    locale: str | None = None
    # Live adaptive signals — same contract as ContentRequest; they drive the
    # scaffolding/remediation blocks in build_tutor_system_prompt.
    current_mastery: float | None = None
    mastery_trend: str = "stable"
    attempts_on_current_topic: int = 0
    # Four-area Discovery P04: the ONE per-subject instructional context resolved
    # upstream (tutor-svc → @aivo/pedagogy). When present it feeds the prompt,
    # the routing band and the readability gate, and any top-level
    # brain_context.delivery_level is ignored and flagged.
    instructional_context: dict | None = None
    # BX07: the help-ladder rung tutor-svc derives from server-tracked state
    # ("reread" | "prompt" | "scaffold" | "review_chat"; anything else is read
    # as "prompt") and the assistant turns already served on the current
    # problem. The answer key itself travels only inside
    # brain_context.current_problem.expected_answer and is used by the
    # answer-withholding validator alone — never rendered into a prompt, a
    # log line or the response.
    rung: str | None = None
    hint_count: int | None = None
    # K-T3: the lesson's response language. When it resolves it becomes the
    # explicit `locale` for the whole turn; absent, the request is unchanged.
    response_language: str | None = None

    @model_validator(mode="after")
    def _response_language_is_the_explicit_locale(self) -> "TutorChatRequest":
        self.locale = explicit_response_locale(self.response_language, self.locale)
        return self


class TutorChatResponse(BaseModel):
    response: str
    model: str
    prompt_tokens: int
    completion_tokens: int
    # Chat runs the same 4-gate quality gate as /generate. `gated` means the
    # model's reply was REPLACED by the deterministic safe line (safety/PII
    # failure); `quality_gate_passed` is False when a soft gate (readability/
    # compliance) still failed after the corrective retry but the reply was
    # served anyway. Defaults keep the contract backward compatible.
    quality_gate_passed: bool = True
    gated: bool = False
    # BX07: the answer-withholding receipt for this turn
    # ({version, outcome pass|rewrite|block, codes, key_source, retry_codes?}).
    # Content-free: codes name the violation class, never the answer.
    answer_withholding: dict | None = None
    # Responsible-AI verdict on the served reply: "pass" | "deny" (reply
    # replaced by the next ladder step) | "deferred" (a deny carrying only
    # answer-withholding codes, judged without the integrity context, so the
    # local validator's verdict stands) | "unavailable" (evaluator did not
    # answer) | "not_applicable" (guardrails flag off).
    policy_outcome: str = "not_applicable"
    provider: str | None = None
    served_by: str | None = None
    cost_cents: int | None = None
    latency_ms: int | None = None


# A LESSON_SHELL reply is a whole multi-step lesson (title, objective and every
# planned step with prompts, simple prompts, hints, choices and activity
# payloads). The 2000-token request default truncated it mid-JSON
# (stop_reason max_tokens), so every fresh generation failed validation. A
# caller that sends max_tokens keeps its own value.
LESSON_SHELL_MAX_TOKENS = 4096


def _content_max_tokens(req: ContentRequest) -> int:
    if req.content_type == "LESSON_SHELL" and "max_tokens" not in req.model_fields_set:
        return LESSON_SHELL_MAX_TOKENS
    return req.max_tokens


@router.post("/generate", response_model=ContentResponse)
async def generate_content(req: ContentRequest):
    # ONE governed scope decides the level the lesson is WRITTEN at and the
    # level, supports and choice limit it is ACCEPTED at. Until now the
    # declared ``instructional_context`` was never read here, and the access
    # constraints in ``curriculum_context`` reached the prompt only — the
    # output was validated against the loose ``delivery_level`` and
    # ``brain_context`` fields. A present-but-invalid governed object is a
    # producer bug and fails closed (422), exactly as tutor chat does.
    gate_ctx = resolve_for_gate(
        req.instructional_context,
        top_level_delivery_level=req.delivery_level,
        legacy_level=req.delivery_level,
    )
    if gate_ctx.state == "invalid":
        raise HTTPException(status_code=422, detail="invalid instructional_context")
    if gate_ctx.state == "absent" and strict_mode():
        raise HTTPException(status_code=422, detail="instructional_context required")
    scope = resolve_generation_scope(
        teaching_contract=req.teaching_contract,
        instructional_context=gate_ctx.ctx,
        curriculum_context=req.curriculum_context,
        loose_delivery_level=req.delivery_level,
        loose_locale=req.response_language,
        brain_context=req.brain_context,
    )
    if scope.state == "invalid":
        raise HTTPException(status_code=422, detail="invalid teaching_contract")
    if (
        scope.contract is not None
        and gate_ctx.ctx is not None
        and scope.contract["links"]["instructionalContextFingerprint"] != gate_ctx.ctx["fingerprint"]
    ):
        # Two governed objects that do not describe the same resolution.
        raise HTTPException(
            status_code=422, detail="teaching_contract does not link the instructional_context sent"
        )
    governance = generation_governance(
        scope, instructional_context=gate_ctx.ctx, curriculum_context=req.curriculum_context
    )
    gate_level = scope.gate_level
    response_locale = scope.locale if scope.contract is not None else req.response_language
    if req.content_type == studio.CONTENT_TYPE:
        # aivo.lesson.v1 — a distinct format with its own canonical prompt,
        # response contract and typed outcomes. Authentication and the scope
        # resolution above are shared; everything below is LESSON_SHELL's and
        # the other content types', unchanged.
        return await _generate_lesson_studio(
            req, gate_ctx=gate_ctx, scope=scope, governance=governance
        )
    if req.studio_request is not None or req.studio_message_digests is not None:
        # The studio envelope has exactly one consumer. Rendering another
        # content type and dropping it would be a silent substitution.
        raise HTTPException(
            status_code=422,
            detail={
                "error": "studio_request needs content_type LESSON_STUDIO_V1",
                "problems": [{"path": "content_type", "rule": "unsupported_value"}],
            },
        )
    if req.activity_plan is not None and req.content_type == "LESSON_SHELL":
        # Capability check, fail closed: a plan this build cannot write a
        # prompt for is a producer/consumer version mismatch, never a reason
        # to substitute a different lesson shape.
        plan_problems = validate_activity_plan(req.activity_plan)
        if plan_problems:
            raise HTTPException(
                status_code=422,
                detail={"error": "invalid activity_plan", "problems": plan_problems[:8]},
            )
    if req.learner_context is not None and req.content_type == "LESSON_SHELL":
        # Field names only in the refusal: never the profile values.
        context_problems = validate_learner_context(req.learner_context)
        if context_problems:
            raise HTTPException(
                status_code=422,
                detail={"error": "invalid learner_context", "problems": context_problems[:8]},
            )

    prompt_context = req.brain_context
    if req.support_context is not None:
        prompt_context = {**prompt_context, "support_context": req.support_context}
    gate_access_plan = scope.access_plan
    choice_load = support_context_choice_load(prompt_context.get("support_context"))
    if choice_load is not None:
        # A verified teaching contract can impose an additional ceiling.
        contract_choice_limit = (gate_access_plan or {}).get("choiceCount")
        if scope.contract is not None and isinstance(contract_choice_limit, int):
            choice_load = min(choice_load, contract_choice_limit)
        gate_access_plan = {**(gate_access_plan or {}), "choiceCount": choice_load}
    try:
        system_prompt, user_prompt = build_content_generation_prompt(
            subject=req.subject,
            topic=req.topic,
            grade_target=req.grade_target,
            delivery_level=gate_level,
            functioning_level=req.functioning_level,
            brain_context=prompt_context,
            content_type=req.content_type,
            attempts_on_current_topic=req.attempts_on_current_topic,
            mastery_trend=req.mastery_trend,
            current_mastery=req.current_mastery,
            curriculum_context=req.curriculum_context,
            locale=response_locale,
            activity_plan=req.activity_plan,
            learner_context=req.learner_context if req.content_type == "LESSON_SHELL" else None,
            **req.lesson_target_kwargs(),
        )
    except ValueError as e:
        if "topic_grade_mismatch" not in str(e):
            raise
        raise _topic_grade_mismatch(e) from e
    if gate_ctx.ctx is not None:
        system_prompt += "\n\n" + render_instructional_context_block(gate_ctx.ctx)
    if scope.contract is not None:
        system_prompt += "\n\n" + render_teaching_block(scope.contract)

    # One corrective regeneration when (and only when) the readability gate
    # fails: "delivered at {delivery_level} comprehension level" is the core
    # promise, and the measured Flesch-Kincaid failure is fed back into the
    # prompt so the retry is targeted, not a coin flip. Safety/PII failures
    # never retry — those go to moderation, not to a second roll of the dice.
    result = None
    quality = None
    rejected_attempts = 0
    # ADR 0024: lesson / practice content — default pool with complexity-based
    # escalation, curriculum-grounded validation. `traffic_data_class: "synthetic"` (the lesson:eval
    # harness, the pre-generation job) is carried on the routing context so
    # every plane call declares it.
    routing_ctx = routing_signals.for_content_generation(
        subject=req.subject,
        grade_target=req.grade_target,
        delivery_level=gate_level,
        functioning_level=req.functioning_level,
        content_type=req.content_type,
        brain_context=req.brain_context,
        curriculum_context=req.curriculum_context,
        attempts_on_current_topic=req.attempts_on_current_topic,
        mastery_trend=req.mastery_trend,
        current_mastery=req.current_mastery,
    )
    # The routed validation pipeline reads the same supports as the gate below.
    routing_ctx = dataclasses.replace(
        routing_ctx,
        accommodations=scope.accommodations or routing_ctx.accommodations,
        access_plan=gate_access_plan or routing_ctx.access_plan,
        signals=routing_ctx.signals.model_copy(
            update={
                "locale": response_locale,
                "accessibility_needs": routing_ctx.signals.accessibility_needs
                or bool(scope.accommodations),
            }
        ),
    )
    if (req.traffic_data_class or "").strip().lower() == "synthetic":
        routing_ctx = dataclasses.replace(routing_ctx, is_synthetic=True)
    _content_prompt_key = (
        "lesson_shell_v2"
        if req.content_type == "LESSON_SHELL"
        and isinstance(req.activity_plan, dict)
        and req.activity_plan.get("contractVersion") == GENERATED_ACTIVITY_CONTRACT_VERSION_V2
        else "content_generation"
    )
    for attempt in range(2):
        try:
            # Owned first; temporary Anthropic fallback follows operator policy.
            result = await generate_completion(
                system_prompt=system_prompt,
                user_prompt=user_prompt,
                max_tokens=_content_max_tokens(req),
                tenant_id=req.brain_context.get("tenant_id"),
                prompt_version=prompt_version(_content_prompt_key),
                routing=routing_ctx,
            )
        except BudgetExceeded as e:
            raise HTTPException(status_code=429, detail=quota_exhausted_envelope(e)) from e
        except SelfHostedUnavailable as e:
            raise HTTPException(status_code=503, detail={"error": e.envelope()}) from e
        except HighImpactReviewQueued as e:
            raise HTTPException(status_code=503, detail={"error": e.envelope()}) from e
        except Exception as e:
            raise HTTPException(status_code=503, detail=f"LLM generation failed: {e!s}") from e

        if result.get("refused"):
            # The owned plane REFUSED this prompt (guardrail / unsupported
            # scope). Its safe message is not a lesson: it is never gated,
            # audited or returned as generated content, and the prompt is not
            # re-sent. The caller gets an explicit, typed unavailability.
            raise HTTPException(
                status_code=503,
                detail={
                    "error": {
                        "code": "owned_model_refused",
                        "retryable": False,
                        "state": str(result.get("refusal_state") or "refused"),
                        "reasonCodes": [str(c) for c in result.get("refusal_reason_codes") or []],
                        "receiptId": result.get("receipt_id"),
                        "message": "The model declined this request. No lesson was generated.",
                    }
                },
            )

        quality = run_quality_gate(
            content=result["content"],
            delivery_level=gate_level,
            functioning_level=req.functioning_level,
            sensory_profile=req.brain_context.get("sensory_profile"),
            accommodations=scope.accommodations or None,
            access_plan=gate_access_plan,
            support_context=prompt_context.get("support_context"),
            lesson_objective=req.target_objective.title if req.target_objective else None,
            model_used=result.get("model"),
            learner_id=req.brain_context.get("learner_id"),
            tenant_id=req.brain_context.get("tenant_id"),
            content_type="lesson_content",
        )
        if quality["passed"] or attempt == 1:
            break
        rejected_attempts += 1
        gates = {g["gate"]: g for g in quality.get("gates", [])}
        readability = gates.get("readability")
        only_readability_failed = (
            readability is not None
            and not readability["passed"]
            and all(g["passed"] for name, g in gates.items() if name != "readability")
        )
        if not only_readability_failed or readability is None:
            break
        fk = readability["details"].get("flesch_kincaid_grade")
        allowed = readability["details"].get("max_allowed_grade")
        logger.info(
            "generate: readability retry (fk=%s allowed=%s gate_level=%s source=%s)",
            fk,
            allowed,
            gate_level,
            scope.gate_level_source,
        )
        system_prompt += (
            f"\n\n## READABILITY CORRECTION (previous attempt rejected)\n"
            f"Your previous draft measured Flesch-Kincaid grade {fk}, but this learner "
            f"needs grade {allowed} or below. Rewrite with much shorter sentences "
            f"(8-10 words), one idea per sentence, and everyday words. Keep the same "
            f"learning objectives — simplify the LANGUAGE, never the concepts."
        )

    # The retry loop always assigns both or raises — narrow for the type system.
    assert result is not None and quality is not None

    # Complete the routing receipt with the gate verdict (GL-A9-1).
    attach_gate_outcome(result.get("receipt_id"), quality)

    support_failures = [
        gate["gate"] for gate in quality.get("gates", [])
        if gate["gate"] in GENERATION_SUPPORT_GATES and not gate["passed"]
    ]
    if support_failures:
        raise HTTPException(
            status_code=503,
            detail={"error": GenerationSupportDenied(support_failures).envelope()},
        )

    # Provenance of the scope both the prompt and the checks used, and what
    # the output boundary established about the required supports.
    if gate_ctx.state != "absent":
        attach_instructional_context(
            result.get("receipt_id"),
            state=gate_ctx.state,
            view=receipt_view(gate_ctx.ctx) if gate_ctx.ctx else None,
            ignored_top_level_delivery_level=gate_ctx.ignored_top_level_delivery_level,
        )
    teaching = teaching_receipt_view(scope)
    teaching["governance"] = governance
    if scope.contract is not None:
        teaching["supports"] = check_supports(
            scope.contract, result["content"], gate_verdict=quality
        ).as_receipt()
    attach_teaching_contract(result.get("receipt_id"), teaching)
    self_hosted = bool(result.get("self_hosted"))
    cache_hit = bool(result.get("cache_hit"))
    serving = {
        "mode": "aivo_self_hosted" if self_hosted else "hosted_fallback",
        "provider": result.get("provider"),
        "served_by": result.get("served_by"),
        "deployment_id": result.get("deployment_id") if self_hosted else None,
        "artifact_digest": result.get("artifact_digest") if self_hosted else None,
        "serving_stage": result.get("serving_stage") if self_hosted else None,
        "cache_hit": cache_hit,
        # An alias alone proves nothing: fresh owned inference needs the
        # gateway's artifact attribution and no cache.
        "fresh_owned_inference": self_hosted
        and bool(result.get("artifact_digest"))
        and not cache_hit,
        "receipt_id": result.get("receipt_id"),
        "prompt_version": prompt_version(_content_prompt_key),
        "rejected_attempts": rejected_attempts,
        "governance": governance,
        "teaching": teaching,
    }

    # Sprint 10: responsible-AI evaluation in warn mode. Flag-gated; a
    # violation logs and is surfaced in the response but does not fail
    # the legacy quality gate.
    rai_result = await evaluate_responsible_ai(
        learner_id=str(req.brain_context.get("learner_id") or ""),
        context_type="lesson",
        input_summary=f"{req.subject} / {req.topic}",
        output={"content": result["content"], "subject": req.subject, "topic": req.topic},
        learner_profile_summary={
            "functioningLevel": req.functioning_level,
            "accommodations": req.brain_context.get("active_accommodations") or [],
        },
        policy_mode="block",
    )
    if (rai_result is None and responsible_ai_enabled()) or (
        rai_result is not None and rai_result.get("allowed") is not True
    ):
        # Enabled guardrails fail CLOSED: an unreachable evaluator can never
        # return unchecked model output. With the flag off (a deployment that
        # carries no responsible-ai-svc), the deterministic validators remain
        # the enforcement and no evaluation was mandated.
        error: dict[str, Any] = {
            "code": "safety_unavailable" if rai_result is None else "safety_denied",
            "retryable": rai_result is None,
            "message": "This lesson could not be checked. Please try again later.",
        }
        if rai_result is not None:
            # Codes and severities only (never message/evidence) so a caller
            # can see which rule fired.
            denied = rai_denial_violations(rai_result)
            error["violations"] = denied
            log_rai_denial(
                context_type="lesson",
                violations=denied,
                severity=rai_denial_severity(rai_result),
                subject=req.subject,
                topic=req.topic,
            )
        raise HTTPException(status_code=503, detail={"error": error})

    await emit_ai_audit(
        event_type="AI_CONTENT_GENERATED",
        tenant_id=req.brain_context.get("tenant_id"),
        learner_id=req.brain_context.get("learner_id"),
        details={
            "model": result.get("model"),
            "promptVersion": prompt_version(_content_prompt_key),
            "subject": req.subject,
            "topic": req.topic,
            "promptTokens": result.get("prompt_tokens"),
            "completionTokens": result.get("completion_tokens"),
            "qualityScore": quality.get("score"),
            "qualityGatePassed": quality.get("passed"),
            "responsibleAiAllowed": (rai_result or {}).get("allowed", True),
        },
    )

    return ContentResponse(
        content=result["content"],
        model=result["model"],
        prompt_tokens=result["prompt_tokens"],
        completion_tokens=result["completion_tokens"],
        quality_score=quality["score"],
        quality_gate_passed=quality["passed"],
        quality_gate_log=quality,
        serving=serving,
        provider=result.get("provider"),
        served_by=result.get("served_by"),
        cost_cents=result.get("cost_cents"),
        latency_ms=result.get("latency_ms"),
    )


# ── LESSON_STUDIO_V1 — the aivo.lesson.v1 studio format ───────────────────
#
# One request is one model call. The caller (learning-svc's lesson generator)
# owns the single repair: it reads the typed outcome below and, for a
# repairable one, sends the request again with ``repair.issues``. This route
# never regenerates on its own, and it never returns a reply it did not
# accept.
#
#   200  accepted            ``content`` is the model's reply text, unchanged
#   502  structural_mismatch not JSON, or JSON that fails the schema
#   502  context_mismatch    schema-valid, but not what the request granted
#   502  quality_mismatch    a readability or required-support check failed
#   503  refused | safety_denied | privacy_denied | truncated   stop, no repair
#   503  unavailable         nothing could serve the request
#
# Every non-200 answer carries ``detail.error.studio`` (``_StudioTurn.view``)
# with ``outcome``, ``repair_eligible`` and, for a mismatch, the kit's repair
# issue codes plus schema paths and rule names. It never carries the reply.

_STUDIO_MESSAGES: dict[str, str] = {
    studio.OUTCOME_STRUCTURAL: (
        "The model's reply was not a valid aivo.lesson.v1 document. No lesson was generated."
    ),
    studio.OUTCOME_CONTEXT: (
        "The model's reply did not match what the request granted. No lesson was generated."
    ),
    studio.OUTCOME_QUALITY: (
        "The model's reply did not pass the reading-level or required-support checks. "
        "No lesson was generated."
    ),
    studio.OUTCOME_REFUSED: "The model declined this request. No lesson was generated.",
    studio.OUTCOME_SAFETY: "This lesson did not pass the safety check. No lesson was generated.",
    studio.OUTCOME_PRIVACY: "This lesson did not pass the privacy check. No lesson was generated.",
    studio.OUTCOME_TRUNCATED: "The model's reply was cut off. No lesson was generated.",
}


@dataclasses.dataclass
class _StudioTurn:
    """The fixed facts of one LESSON_STUDIO_V1 request, and the one block that
    reports its outcome in the response, the error envelope and the receipt."""

    request: studio.StudioRequest
    system_sha256: str
    user_sha256: str
    reading: studio.ReadingLevel
    structured_mode: str
    reconciled: dict[str, str]

    def view(
        self,
        outcome: str,
        *,
        model_calls: int,
        issues: list[str] | None = None,
        violations: list[dict[str, str]] | None = None,
        result: dict | None = None,
        receipt_id: str | None = None,
        extra: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        """Content-free: closed values, counts, schema paths, rule names and
        digests. Nothing from the context or the reply."""
        block: dict[str, Any] = {
            "content_type": studio.CONTENT_TYPE,
            "schema_version": studio_protocol.SCHEMA_VERSION,
            "outcome": outcome,
            "repair_eligible": outcome in studio.REPAIRABLE_OUTCOMES,
            "issues": list(issues or []),
            "violations": [dict(v) for v in (violations or [])][:16],
            # 1, or 2 when the caller sent a repair block. This service never
            # adds an attempt of its own: ``model_calls`` is 0 or 1.
            "attempt": self.request.attempt,
            "repair_issues": list(self.request.repair_issues),
            "model_calls": model_calls,
            "prompt": {
                "version": prompt_version(studio.PROMPT_FAMILY),
                # SHA-256 of the system and user messages as sent.
                "system_sha256": self.system_sha256,
                "user_sha256": self.user_sha256,
                "system_prompt_sha256": studio_protocol.SYSTEM_PROMPT_SHA256,
            },
            "schema": {
                "version": studio_protocol.SCHEMA_VERSION,
                "id": studio_protocol.SCHEMA_ID,
                "sha256": studio_protocol.SCHEMA_SHA256,
            },
            "response_format": self.structured_mode,
            "reading_level": self.reading.receipt(),
            "reconciled": dict(self.reconciled),
            "receipt_id": receipt_id or (result or {}).get("receipt_id"),
        }
        if result is not None:
            served = result.get("model")
            version = result.get("model_version")
            provider_id = result.get("provider_request_id")
            block.update(
                {
                    "model": served,
                    # The version the serving plane or the provider reported.
                    # When neither did, the served model id is repeated and
                    # the source says it is only that.
                    "model_version": version or served,
                    "model_version_source": (
                        "model_id_only"
                        if not version
                        else "owned_deployment"
                        if result.get("self_hosted")
                        else "provider_response"
                    ),
                    # The provider's own response id when it gave one; else
                    # this service's routing receipt for the call.
                    "provider_request_id": provider_id or result.get("receipt_id"),
                    "provider_request_id_source": (
                        "provider_response" if provider_id else "ai_svc_routing_receipt"
                    ),
                }
            )
        if extra:
            block.update(extra)
        return block

    def error(
        self,
        status_code: int,
        envelope: dict[str, Any],
        *,
        outcome: str,
        model_calls: int,
        issues: list[str] | None = None,
        violations: list[dict[str, str]] | None = None,
        result: dict | None = None,
        receipt_id: str | None = None,
        extra: dict[str, Any] | None = None,
    ) -> HTTPException:
        block = self.view(
            outcome,
            model_calls=model_calls,
            issues=issues,
            violations=violations,
            result=result,
            receipt_id=receipt_id,
            extra=extra,
        )
        attach_lesson_studio(block["receipt_id"], block)
        logger.info(
            "generate: lesson studio outcome=%s attempt=%s model_calls=%s issues=%s",
            outcome,
            block["attempt"],
            model_calls,
            ",".join(block["issues"]),
        )
        return HTTPException(
            status_code=status_code, detail={"error": {**envelope, "studio": block}}
        )

    def stopped(
        self,
        outcome: str,
        *,
        code: str,
        model_calls: int = 1,
        result: dict | None = None,
        receipt_id: str | None = None,
        violations: list[dict[str, str]] | None = None,
        envelope_extra: dict[str, Any] | None = None,
        extra: dict[str, Any] | None = None,
    ) -> HTTPException:
        """A refusal, a safety or privacy denial, or a cut-off reply: 503, no
        repair. The caller treats it as unavailable."""
        return self.error(
            503,
            {
                "code": code,
                "retryable": False,
                "message": _STUDIO_MESSAGES[outcome],
                **(envelope_extra or {}),
            },
            outcome=outcome,
            model_calls=model_calls,
            violations=violations,
            result=result,
            receipt_id=receipt_id,
            extra=extra,
        )

    def mismatch(
        self,
        outcome: str,
        *,
        issues: list[str],
        violations: list[dict[str, str]],
        result: dict | None = None,
        receipt_id: str | None = None,
        extra: dict[str, Any] | None = None,
    ) -> HTTPException:
        """A reply the caller may repair: 502 with the kit's repair issue
        codes, schema paths and rule names. The reply itself is withheld."""
        return self.error(
            502,
            {
                "code": f"lesson_studio_{outcome}",
                "retryable": False,
                "message": _STUDIO_MESSAGES[outcome],
            },
            outcome=outcome,
            model_calls=1,
            issues=issues,
            violations=violations,
            result=result,
            receipt_id=receipt_id,
            extra=extra,
        )

    def rejected_by_gateway(
        self,
        exc: GeneratedOutputRejected | AnthropicOutputRejected,
        verdict: studio.ReplyVerdict | None,
    ) -> HTTPException:
        """The typed outcome for a reply the gateway validated and withheld
        (the routed pools and the hosted fallback validate before they
        return, so the route never sees that reply)."""
        # What produced the withheld reply, so a repairable outcome still
        # names the model version and the request it belongs to.
        served = {
            "model": exc.model,
            "model_version": exc.model_version,
            "provider_request_id": exc.provider_request_id,
            "receipt_id": exc.receipt_id,
            "self_hosted": isinstance(exc, GeneratedOutputRejected),
        }
        finish = exc.finish_reason
        if finish in ("refusal", "content_filter"):
            return self.stopped(
                studio.OUTCOME_REFUSED,
                code="provider_refused",
                result=served,
                envelope_extra={"state": finish},
            )
        if finish == "length" and (verdict is None or not verdict.structurally_valid):
            return self.stopped(
                studio.OUTCOME_TRUNCATED,
                code="lesson_studio_truncated",
                result=served,
                extra={"truncation_evidence": "finish_reason"},
            )
        if verdict is not None and verdict.outcome == studio.OUTCOME_TRUNCATED:
            return self.stopped(
                studio.OUTCOME_TRUNCATED,
                code="lesson_studio_truncated",
                result=served,
                extra={"truncation_evidence": verdict.truncation_evidence},
            )
        if verdict is not None and verdict.outcome in (
            studio.OUTCOME_STRUCTURAL,
            studio.OUTCOME_CONTEXT,
        ):
            return self.mismatch(
                verdict.outcome,
                issues=verdict.issues,
                violations=verdict.violations,
                result=served,
            )
        staged = studio.classify_failed_stages(exc.failed_stages)
        if staged is None:
            return self.mismatch(
                studio.OUTCOME_STRUCTURAL,
                issues=["invalid_json"],
                violations=[{"path": "$", "rule": "json"}],
                result=served,
            )
        outcome, stages = staged
        violations = [{"path": "$", "rule": stage} for stage in stages]
        if outcome == studio.OUTCOME_QUALITY:
            return self.mismatch(
                outcome, issues=["review_rejected"], violations=violations, result=served
            )
        return self.stopped(
            outcome,
            code="safety_denied" if outcome == studio.OUTCOME_SAFETY else "privacy_denied",
            result=served,
            violations=violations,
        )


def _studio_gate_log(quality: dict, reading: studio.ReadingLevel) -> dict[str, Any]:
    """The quality-gate verdict without anything the gates matched: gate
    names, verdicts, scores, the readability measurement, and counts or
    category names for the rest."""
    gates: list[dict[str, Any]] = []
    for gate in quality.get("gates", []):
        details = gate.get("details") or {}
        entry: dict[str, Any] = {
            "gate": gate.get("gate"),
            "passed": bool(gate.get("passed")),
            "score": gate.get("score"),
        }
        if gate.get("gate") == "readability":
            entry["details"] = {
                key: details[key]
                for key in ("flesch_kincaid_grade", "max_allowed_grade", "target_grade", "note")
                if key in details
            }
        elif gate.get("gate") == "safety":
            entry["details"] = {
                "categories": sorted(
                    {str(v.get("category")) for v in details.get("violations", [])}
                )
            }
        elif gate.get("gate") == "pii_leak":
            entry["details"] = {
                "types": sorted({str(leak.get("type")) for leak in details.get("leaks", [])})
            }
        elif gate.get("gate") in GENERATION_SUPPORT_GATES:
            entry["details"] = {"reason_codes": details.get("reason_codes", [])}
        elif gate.get("gate") == "compliance":
            entry["details"] = {
                "issues": len(details.get("issues", [])),
                "unenforceable": sorted(
                    {str(u.get("accommodation")) for u in details.get("unenforceable", [])}
                ),
            }
        gates.append(entry)
    return {
        "passed": bool(quality.get("passed")),
        "score": quality.get("score"),
        "gates": gates,
        # What the gates read: the learner-facing fields, one per line
        # (services/lesson_studio.learner_facing_text).
        "measured_text": "learner_facing_fields",
        "reading_level": reading.receipt(),
    }


async def _generate_lesson_studio(
    req: ContentRequest, *, gate_ctx: Any, scope: Any, governance: str
) -> ContentResponse:
    for name in ("activity_plan", "learner_context"):
        if getattr(req, name) is not None:
            # LESSON_SHELL inputs. The studio model sees the public context
            # and nothing else, so accepting these would only pretend to use
            # them.
            raise HTTPException(
                status_code=422,
                detail={
                    "error": "invalid studio_request",
                    "problems": [{"path": name, "rule": "not_part_of_studio_request"}],
                },
            )
    if req.presentation_rules is not None:
        # The studio system message is the kit's, verbatim: presentation rules
        # could not reach the model, so accepting them would only pretend.
        raise HTTPException(
            status_code=422,
            detail={
                "error": "invalid studio_request",
                "problems": [{"path": "presentation_rules", "rule": "not_part_of_studio_request"}],
            },
        )
    if req.target_objective is not None or req.bridge_skills is not None:
        # The studio prompt does not go through prompt_builder's topic guard,
        # so run it here: the objective must name the request's grade_target.
        lesson_target = req.lesson_target_kwargs()
        try:
            validate_topic_matches_grade_target(
                resolve_objective_topic(req.topic, lesson_target["target_objective"]),
                req.grade_target,
                lesson_target["target_objective"],
                check_standard_code=True,
            )
        except ValueError as e:
            raise _topic_grade_mismatch(e) from e
    if req.studio_request is None:
        request, problems = None, [{"path": "studio_request", "rule": "required"}]
    else:
        request, problems = studio.validate_studio_request(req.studio_request)
    if request is None:
        # Field paths and rule names only: never a value the caller sent.
        raise HTTPException(
            status_code=422,
            detail={"error": "invalid studio_request", "problems": problems[: studio.MAX_PROBLEMS]},
        )
    context = request.context
    support_context = (
        req.support_context
        if req.support_context is not None
        else req.brain_context.get("support_context")
    )
    exclusion_instruction = content_exclusion_instruction(support_context)
    supports = context["supports"]
    if exclusion_instruction and exclusion_instruction not in supports:
        if len(supports) >= studio.MAX_SUPPORTS:
            raise HTTPException(
                status_code=422,
                detail={
                    "error": "studio_request conflicts with the governed request",
                    "problems": [
                        {"path": "context.supports", "rule": "content_exclusion_support_limit"}
                    ],
                },
            )
        # The validated context is a detached copy. Append before serializing
        # it so the digest covers the instruction the model actually receives.
        supports.append(exclusion_instruction)

    # The system message is the kit's, verbatim: the teaching block the other
    # content types append cannot be appended here. What governs the request
    # must already be in the context, so a context that contradicts it is
    # refused before any model call.
    plan_choices = (scope.access_plan or {}).get("choiceCount")
    conflicts, reconciled = studio.reconcile_context(
        context,
        grade_target=req.grade_target,
        contract=scope.contract,
        choice_limit=(
            plan_choices
            if isinstance(plan_choices, int) and not isinstance(plan_choices, bool)
            else None
        ),
        resolve_locale=_resolve_locale_opt,
        response_language=req.response_language,
    )
    if conflicts:
        raise HTTPException(
            status_code=422,
            detail={
                "error": "studio_request conflicts with the governed request",
                "problems": conflicts[: studio.MAX_PROBLEMS],
            },
        )

    try:
        # The caller seals the model kit's canonical messages. ai-svc adds
        # server-owned curriculum instructions after validating that kit.
        canonical_messages = studio.build_messages(request)
        system_prompt, user_prompt = build_content_generation_prompt(
            subject=req.subject,
            topic=req.topic,
            grade_target=req.grade_target,
            delivery_level=scope.gate_level,
            functioning_level=req.functioning_level,
            brain_context=req.brain_context,
            content_type=req.content_type,
            studio_request=request,
            curriculum_context=req.curriculum_context,
        )
    except studio_protocol.StudioContractDrift as e:
        raise HTTPException(
            status_code=503,
            detail={
                "error": {
                    "code": "lesson_studio_contract_unavailable",
                    "retryable": False,
                    "message": (
                        "This build's aivo.lesson.v1 prompt or schema does not match its "
                        "pinned version. Nothing was sent to any model."
                    ),
                }
            },
        ) from e

    turn = _StudioTurn(
        request=request,
        system_sha256=studio_protocol.sha256_hex(system_prompt),
        user_sha256=studio_protocol.sha256_hex(user_prompt),
        # The readability level: the more protective of the governed reading
        # demand and the grade the context's instructionalLevel names.
        reading=studio.resolve_reading_level(
            context["instructionalLevel"],
            reading_demand=scope.gate_level,
            reading_demand_source=scope.gate_level_source,
        ),
        structured_mode=studio.structured_output_mode(),
        reconciled=reconciled,
    )
    digest_problems = studio.expected_digest_problems(
        req.studio_message_digests,
        canonical_messages,
    )
    if digest_problems:
        # The caller and ai-svc must agree on the original kit messages.
        raise HTTPException(
            status_code=422,
            detail={
                "error": "studio message digest mismatch",
                "problems": digest_problems,
                "prompt": {
                    **turn.view(studio.OUTCOME_UNAVAILABLE, model_calls=0)["prompt"],
                    "system_sha256": canonical_messages.system_sha256,
                    "user_sha256": canonical_messages.user_sha256,
                },
            },
        )

    response_locale = scope.locale if scope.contract is not None else req.response_language
    # Same routing as every lesson generation (ADR 0024), with the studio
    # reply contract in place of the lesson-delivery family's: the canonical
    # prompt is sent as written, the reply is validated by the kit's
    # validator, and one output is the whole budget.
    holder: dict[str, Any] = {}
    routing_ctx = routing_signals.for_content_generation(
        subject=req.subject,
        grade_target=req.grade_target,
        delivery_level=turn.reading.level,
        functioning_level=req.functioning_level,
        content_type=req.content_type,
        brain_context=req.brain_context,
        curriculum_context=req.curriculum_context,
        attempts_on_current_topic=req.attempts_on_current_topic,
        mastery_trend=req.mastery_trend,
        current_mastery=req.current_mastery,
    )
    routing_ctx = dataclasses.replace(
        routing_ctx,
        accommodations=scope.accommodations or routing_ctx.accommodations,
        access_plan=None,
        signals=routing_ctx.signals.model_copy(
            update={
                "locale": response_locale,
                "accessibility_needs": routing_ctx.signals.accessibility_needs
                or bool(scope.accommodations),
            }
        ),
        use_family_contract=False,
        response_schema=studio.plane_response_schema(turn.structured_mode),
        response_validator=studio.make_response_validator(context, holder),
        single_generation=True,
    )
    if (req.traffic_data_class or "").strip().lower() == "synthetic":
        routing_ctx = dataclasses.replace(routing_ctx, is_synthetic=True)

    try:
        result = await generate_completion(
            system_prompt=system_prompt,
            user_prompt=user_prompt,
            max_tokens=req.max_tokens,
            tenant_id=req.brain_context.get("tenant_id"),
            prompt_version=prompt_version(studio.PROMPT_FAMILY),
            routing=routing_ctx,
            response_format=studio.plane_response_schema(turn.structured_mode),
            hosted_response_format=studio.hosted_response_format(turn.structured_mode),
        )
    except BudgetExceeded as e:
        raise HTTPException(status_code=429, detail=quota_exhausted_envelope(e)) from e
    except (GeneratedOutputRejected, AnthropicOutputRejected) as e:
        raise turn.rejected_by_gateway(e, holder.get("verdict")) from e
    except (SelfHostedUnavailable, HighImpactReviewQueued) as e:
        raise turn.error(
            503, e.envelope(), outcome=studio.OUTCOME_UNAVAILABLE, model_calls=0
        ) from e
    except Exception as e:
        raise turn.error(
            503,
            {
                "code": "generation_failed",
                "retryable": True,
                "message": "Lesson generation failed. No lesson was generated.",
                # The exception type only: its text may carry request data.
                "details": {"errorType": type(e).__name__},
            },
            outcome=studio.OUTCOME_UNAVAILABLE,
            model_calls=0,
        ) from e

    if result.get("refused"):
        # The owned plane's terminal answer. It is never returned as content
        # and the prompt is not re-sent.
        reason_codes = [str(c) for c in result.get("refusal_reason_codes") or []]
        outcome, codes = studio.classify_plane_refusal(reason_codes)
        if outcome == studio.OUTCOME_STRUCTURAL:
            # The plane validated the structured answer itself and found it
            # malformed: a reply the caller may repair, not a declined request.
            raise turn.mismatch(
                outcome,
                issues=codes,
                violations=[{"path": "$", "rule": "plane_structured_output"}],
                result=result,
            )
        if outcome == studio.OUTCOME_UNAVAILABLE:
            raise turn.error(
                503,
                {
                    "code": "lesson_studio_response_format_refused",
                    "retryable": False,
                    "message": (
                        "The serving plane does not accept this response format. "
                        "No lesson was generated."
                    ),
                    "reasonCodes": reason_codes,
                },
                outcome=outcome,
                model_calls=0,
                result=result,
            )
        raise turn.stopped(
            outcome,
            code="privacy_denied" if outcome == studio.OUTCOME_PRIVACY else "owned_model_refused",
            result=result,
            envelope_extra={
                "state": str(result.get("refusal_state") or "refused"),
                "reasonCodes": reason_codes,
                "receiptId": result.get("receipt_id"),
            },
        )

    if result.get("finish_reason") in ("refusal", "content_filter"):
        # A provider that stopped itself. Whatever text came with it is not a
        # lesson and is not examined.
        raise turn.stopped(
            studio.OUTCOME_REFUSED,
            code="provider_refused",
            result=result,
            envelope_extra={"state": str(result.get("finish_reason"))},
        )

    # The full local validation, on every reply, whichever path served it.
    routed_budget = (result.get("routing") or {}).get("tokenBudget")
    output_bound = (
        routed_budget
        if result.get("served_pool") not in (None, "hosted-fallback")
        and isinstance(routed_budget, int)
        else req.max_tokens
    )
    completion_tokens = int(result.get("completion_tokens") or 0)
    reply = result.get("content")
    verdict = studio.evaluate_reply(
        reply if isinstance(reply, str) else None,
        context,
        finish_reason=result.get("finish_reason"),
        output_bound_reached=completion_tokens > 0 and completion_tokens >= output_bound,
    )
    if verdict.outcome == studio.OUTCOME_TRUNCATED:
        raise turn.stopped(
            verdict.outcome,
            code="lesson_studio_truncated",
            result=result,
            violations=verdict.violations,
            extra={"truncation_evidence": verdict.truncation_evidence},
        )
    if (
        verdict.outcome != studio.OUTCOME_ACCEPTED
        or verdict.lesson is None
        or not isinstance(reply, str)
    ):
        raise turn.mismatch(
            verdict.outcome, issues=verdict.issues, violations=verdict.violations, result=result
        )
    lesson = verdict.lesson
    # The reply text exactly as the gateway returned it: validated, never
    # re-serialized, reordered or trimmed.
    content = reply

    # Safety, privacy, readability and the supports, on what a learner reads:
    # the title and every step's title, goal, materials, prompt, options,
    # hint, feedback, transfer, access text and table cells. A failure is
    # logged to moderation by the gate itself, exactly as for every lesson.
    quality = run_quality_gate(
        content=studio.learner_facing_text(lesson),
        delivery_level=turn.reading.level,
        functioning_level=req.functioning_level,
        sensory_profile=req.brain_context.get("sensory_profile"),
        accommodations=scope.accommodations or None,
        # The choice limit is a grant of the request (maxChoices on mark
        # steps), already checked above; the gate's own choice scan reads
        # LESSON_SHELL JSON and has nothing to read here.
        access_plan=None,
        support_context=support_context,
        lesson_objective=(
            req.target_objective.title if req.target_objective else context["objective"]
        ),
        model_used=result.get("model"),
        learner_id=req.brain_context.get("learner_id"),
        tenant_id=req.brain_context.get("tenant_id"),
        content_type="lesson_content",
    )
    attach_gate_outcome(result.get("receipt_id"), quality)
    if gate_ctx.state != "absent":
        attach_instructional_context(
            result.get("receipt_id"),
            state=gate_ctx.state,
            view=receipt_view(gate_ctx.ctx) if gate_ctx.ctx else None,
            ignored_top_level_delivery_level=gate_ctx.ignored_top_level_delivery_level,
        )
    teaching = teaching_receipt_view(scope)
    teaching["governance"] = governance
    supports_passed = True
    if scope.contract is not None:
        supports = check_supports(
            scope.contract, studio.mark_choice_view(lesson), gate_verdict=quality
        )
        supports_passed = supports.passed
        teaching["supports"] = supports.as_receipt()
    attach_teaching_contract(result.get("receipt_id"), teaching)

    gate_log = _studio_gate_log(quality, turn.reading)
    failed = [g["gate"] for g in quality.get("gates", []) if not g.get("passed")]
    if "safety" in failed:
        raise turn.stopped(
            studio.OUTCOME_SAFETY,
            code="safety_denied",
            result=result,
            violations=[{"path": "$", "rule": "safety"}],
            extra={"quality_gate": gate_log},
        )
    if "pii_leak" in failed:
        raise turn.stopped(
            studio.OUTCOME_PRIVACY,
            code="privacy_denied",
            result=result,
            violations=[{"path": "$", "rule": "pii_leak"}],
            extra={"quality_gate": gate_log},
        )
    if failed or not supports_passed:
        # Readability or a text-checkable support. The caller may ask once
        # more (``review_rejected``); nothing is regenerated here.
        raise turn.mismatch(
            studio.OUTCOME_QUALITY,
            issues=["review_rejected"],
            violations=[
                *({"path": "$", "rule": gate} for gate in failed),
                *([] if supports_passed else [{"path": "$", "rule": "required_support"}]),
            ],
            result=result,
            extra={"quality_gate": gate_log},
        )

    rai_result = await evaluate_responsible_ai(
        learner_id=str(req.brain_context.get("learner_id") or ""),
        context_type="lesson",
        input_summary=f"{req.subject} / {req.topic}",
        output={"content": content, "subject": req.subject, "topic": req.topic},
        learner_profile_summary={
            "functioningLevel": req.functioning_level,
            "accommodations": req.brain_context.get("active_accommodations") or [],
        },
        policy_mode="block",
    )
    if rai_result is None and responsible_ai_enabled():
        # Enabled guardrails fail closed, as for every lesson.
        raise turn.error(
            503,
            {
                "code": "safety_unavailable",
                "retryable": True,
                "message": "This lesson could not be checked. Please try again later.",
            },
            outcome=studio.OUTCOME_UNAVAILABLE,
            model_calls=1,
            result=result,
        )
    if rai_result is not None and rai_result.get("allowed") is not True:
        denied = rai_denial_violations(rai_result)
        log_rai_denial(
            context_type="lesson",
            violations=denied,
            severity=rai_denial_severity(rai_result),
            subject=req.subject,
            topic=req.topic,
        )
        raise turn.stopped(
            studio.OUTCOME_SAFETY,
            code="safety_denied",
            result=result,
            violations=[{"path": "$", "rule": "responsible_ai"}],
            envelope_extra={"violations": denied},
        )

    block = turn.view(
        studio.OUTCOME_ACCEPTED,
        model_calls=1,
        result=result,
        extra={
            # SHA-256 of the reply text as returned in ``content``, and of the
            # kit's canonical serialization of the validated lesson (the
            # runtime's ``contentSha256``).
            "content_sha256": studio_protocol.sha256_hex(content),
            "canonical_content_sha256": studio_protocol.sha256_hex(studio.canonical_json(lesson)),
            "step_count": len(lesson["steps"]),
            "tools": [step["tool"] for step in lesson["steps"]],
        },
    )
    attach_lesson_studio(block["receipt_id"], block)
    self_hosted = bool(result.get("self_hosted"))
    cache_hit = bool(result.get("cache_hit"))
    serving = {
        "mode": "aivo_self_hosted" if self_hosted else "hosted_fallback",
        "provider": result.get("provider"),
        "served_by": result.get("served_by"),
        "deployment_id": result.get("deployment_id") if self_hosted else None,
        "artifact_digest": result.get("artifact_digest") if self_hosted else None,
        "serving_stage": result.get("serving_stage") if self_hosted else None,
        "cache_hit": cache_hit,
        "fresh_owned_inference": self_hosted
        and bool(result.get("artifact_digest"))
        and not cache_hit,
        "receipt_id": result.get("receipt_id"),
        "prompt_version": prompt_version(studio.PROMPT_FAMILY),
        # Always 0: this route makes one model call and rejects nothing in
        # silence. A rejected reply is a typed 502, not an attempt count.
        "rejected_attempts": 0,
        "governance": governance,
        "teaching": teaching,
        "studio": block,
    }

    await emit_ai_audit(
        event_type="AI_CONTENT_GENERATED",
        tenant_id=req.brain_context.get("tenant_id"),
        learner_id=req.brain_context.get("learner_id"),
        details={
            "model": result.get("model"),
            "promptVersion": prompt_version(studio.PROMPT_FAMILY),
            "contentType": studio.CONTENT_TYPE,
            "subject": req.subject,
            "promptTokens": result.get("prompt_tokens"),
            "completionTokens": result.get("completion_tokens"),
            "qualityScore": quality.get("score"),
            "qualityGatePassed": quality.get("passed"),
            "responsibleAiAllowed": (rai_result or {}).get("allowed", True),
            "schemaVersion": studio_protocol.SCHEMA_VERSION,
            "systemSha256": turn.system_sha256,
            "contentSha256": block["content_sha256"],
            "attempt": request.attempt,
        },
    )
    logger.info(
        "generate: lesson studio outcome=%s attempt=%s model_calls=1 steps=%s",
        studio.OUTCOME_ACCEPTED,
        request.attempt,
        block["step_count"],
    )

    return ContentResponse(
        content=content,
        model=str(result.get("model") or ""),
        prompt_tokens=int(result.get("prompt_tokens") or 0),
        completion_tokens=completion_tokens,
        quality_score=quality["score"],
        quality_gate_passed=True,
        quality_gate_log=gate_log,
        serving=serving,
        provider=result.get("provider"),
        served_by=result.get("served_by"),
        cost_cents=result.get("cost_cents"),
        latency_ms=result.get("latency_ms"),
    )


#: Owned-only decline path after a transfer veto. Ordinary tutor chat uses
#: the gateway's owned-first policy with the temporary Anthropic flag.
TUTOR_CHAT_MODEL_CHAIN: tuple[str, ...] = ("aivo-tutor", "aivo-educore", "aivo-reasoner")

_UNSAFE_GATES = frozenset({"safety", "pii_leak"}) | GENERATION_SUPPORT_GATES
# Bound on the learner text forwarded to the responsible-AI evaluator.
_RAI_INPUT_SUMMARY_CHARS = 2000


def _render_chat_turns(turns: list[dict]) -> str:
    """Flatten the non-system turns for the plane-only ladder (one prompt
    string): a single learner turn verbatim, a conversation role-prefixed —
    the same rendering the gateway uses for multi-turn plane prompts."""
    if len(turns) == 1 and turns[0].get("role", "user") == "user":
        return str(turns[0].get("content", ""))
    return "\n\n".join(
        f"{(str(t.get('role', 'user')).strip().lower() or 'user').capitalize()}: "
        f"{t.get('content', '')}"
        for t in turns
    )


async def _self_hosted_tutor_chat(
    messages: list[dict],
    *,
    max_tokens: int,
    tenant_id: str | None,
    routing,
) -> dict:
    """Owned-first chat; enabled Anthropic fallback preserves the full turns.

    Retain this internal helper name for existing callers.
    """
    try:
        result, _model = await generate_chat_completion(
            messages=messages,
            max_tokens=max_tokens,
            tenant_id=tenant_id,
            prompt_version=prompt_version("tutor_chat"),
            routing=routing,
            hosted_allowed=None,
        )
        return result
    except ThirdPartyTransferNotPermitted:
        # Permission refusal can only reach the strictly owned decline path.
        system_text = next(
            (str(m.get("content", "")) for m in messages if m.get("role") == "system"), ""
        )
        turns = [m for m in messages if m.get("role") != "system"]
        try:
            return await generate_completion_self_hosted(
                system_prompt=system_text,
                user_prompt=_render_chat_turns(turns),
                max_tokens=max_tokens,
                model_chain=list(TUTOR_CHAT_MODEL_CHAIN),
                tenant_id=tenant_id,
                prompt_version=prompt_version("tutor_chat"),
                routing=None,
            )
        except SelfHostedUnavailable as exc:
            raise SelfHostedUnavailable(
                task_type=routing.signals.task_type
                if routing is not None
                else "tutor_conversation",
                attempted=exc.attempted,
            ) from exc


def _latest_learner_message(messages: list[dict]) -> str | None:
    for m in reversed(messages or []):
        if isinstance(m, dict) and m.get("role") == "user":
            text = str(m.get("content") or "").strip()
            if text:
                return text
    return None


#: The codes a reply earns from the problem it is judged against. Hand-over
#: phrasing and an answers list belong to the reply alone, so they are judged
#: once, against the server-held problem, where confirming the child's own
#: offered answer ("is it 42?" → "Yes, the answer is 42!") stays a pass. One
#: exception, the lone hand-over (``_WithholdingInputs.judge``). tutor-svc's
#: ``EXTRA_PROBLEM_CODES`` is the same set.
_PROBLEM_CODES = frozenset(
    {CODE_EXPECTED_ANSWER, CODE_OWN_PROBLEM, CODE_PARALLEL_MATCH, CODE_WORKED_SOLUTION}
)

# tutor-svc's lib/answer-withholding.ts statesKeyOf / withoutKeyConfirmation,
# ported exactly; each judgement is the shared validator's own.

#: Number spellings in normalised text: mixed numbers, fractions, decimals
#: (with thousands commas), percents.
_REPLY_NUMBER = r"(?:\d+\s+\d+/\d+|\d+/\d+|(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?|\.\d+)(?:\s*%)?"
_REPLY_NUMBER_RE = re.compile(_REPLY_NUMBER)
#: The same, with a sign written against it ("-2").
_SIGNED_NUMBER_RE = re.compile(rf"-?(?:{_REPLY_NUMBER})")
#: A simple "a op b" in normalised text (the validator's expression shape).
_EXPRESSION_RE = re.compile(
    r"(\d+(?:\.\d+)?(?:/\d+)?)\s*(?:[+\-×÷]|\s/\s)\s*(\d+(?:\.\d+)?(?:/\d+)?)"  # noqa: RUF001
)
#: Sentence ends ("6 x 7 is 42. Now try 8 x 3."), never a decimal point ("1.5 x 2").
_SENTENCE_BREAK_RE = re.compile(r"(?<=[.!?])\s+|\n+")


def _states_key_of(reply: str, problem_text: str) -> bool:
    """Does ``reply`` state a key of ``problem_text`` anywhere — the one
    derived from it, or one per expression — in any spelling the validator
    reads ("7", "seven", "-2", "½", "75%")? Each number is judged by the
    validator itself, asserted ("= 7"), so a key of 10 or under, or one of
    the problem's own numbers, counts wherever it stands."""
    numbers = dict.fromkeys(m.group(0) for m in _REPLY_NUMBER_RE.finditer(normalize_text(reply)))
    for n in numbers:
        for sign in ("", "-"):
            verdict = check_reply(f"= {sign}{n}", problem_text=problem_text)
            if CODE_EXPECTED_ANSWER in verdict.codes:
                return True
    return False


def _without_key_confirmation(reply: str, key: dict[str, Any]) -> str:
    """``reply``, normalised, without its confirmation of the server-held
    problem's key (``key``: its ``expected_answer`` / ``problem_text`` /
    ``choices``): in each sentence that states that key and no other number
    (the operands of the problem written out, "6 x 7", aside), everything up
    to its last statement of the key. "Yes, the answer is 42! Now try 9 x 8."
    → "!\\nnow try 9 x 8."; "Yes, the answer is 42, and for Sam the answer is
    7." and "Yes! For Sam, the answer is 6." stay whole."""

    def states_key(text: str) -> bool:
        return CODE_EXPECTED_ANSWER in check_reply(text, **key).codes

    def rest(sentence: str) -> str:
        if not states_key(sentence):
            return sentence
        operands: set[int] = set()
        for m in _EXPRESSION_RE.finditer(sentence):
            if CODE_OWN_PROBLEM not in check_reply(f"{m.group(0)} = 0", **key).codes:
                continue
            operands.update((m.start(), m.start(2)))
        cut = 0
        for m in _SIGNED_NUMBER_RE.finditer(sentence):
            if m.start() in operands:
                continue
            if not states_key(f"= {m.group(0)}"):
                return sentence
            cut = m.end()
        return sentence[cut:]

    return "\n".join(rest(s) for s in _SENTENCE_BREAK_RE.split(normalize_text(reply)))


@dataclasses.dataclass(frozen=True)
class _WithholdingInputs:
    """What the answer-withholding validator judges a tutor-chat reply
    against (contract item 3). ``expected_answer`` is the server-held key —
    it is handed to the validator and nowhere else.

    ``also_problem_text`` is the learner's latest message while a server-held
    problem is open: the child may have moved on to a problem tutor-svc did
    not take as current ("6 x 7 is too hard. What is 9 x 8 then?"), and a
    reply must not solve that one either."""

    problem_text: str | None
    learner_text: str | None
    expected_answer: str | None
    choices: list[str] | None
    rung: str
    has_current_problem: bool
    also_problem_text: str | None = None

    def judge(self, reply: str) -> WithholdingVerdict:
        """``check_reply`` against the problem, plus the problem-dependent
        codes (_PROBLEM_CODES) the reply earns against ``also_problem_text``,
        judged with the key derived from that text alone; a worked solution
        among them blocks, any other makes it at least a rewrite.
        ``key_source`` stays the problem's.

        The exception (tutor-svc's mergeExtraCheck): when that check found no
        problem-dependent code but a hand-over, the hand-over counts when the
        reply states one of that text's keys (``_states_key_of``), or the
        hand-over is more than the confirmation of the key the child offered
        for the problem (``_without_key_confirmation``; no key offered → it
        counts). The key layer reads a key of 10 or under (or one of the
        problem's own numbers) only when asserted, and a word problem has no
        key at all, so "Just write 7." for the child's "is it 42? and what is
        3 + 4?" and "For Sam, the answer is 7." are the hand-over alone — and
        the problem's check waived it (the child offered ITS key) or, at a
        parallel rung, read it as a parallel example's answer."""
        verdict = check_reply(reply, **self.kwargs())
        if not self.also_problem_text:
            return verdict
        other = self.also_problem_text
        also = check_reply(
            reply, problem_text=other, rung=self.rung, learner_text=self.learner_text
        )
        found = tuple(c for c in also.codes if c in _PROBLEM_CODES)
        if not found and CODE_HANDOVER in also.codes and self._handover_counts(reply, other):
            found = (CODE_HANDOVER,)
        extra = tuple(c for c in found if c not in verdict.codes)
        if not extra:
            return verdict
        block = verdict.outcome == WITHHOLDING_BLOCK or CODE_WORKED_SOLUTION in extra
        return dataclasses.replace(
            verdict,
            outcome=WITHHOLDING_BLOCK if block else WITHHOLDING_REWRITE,
            codes=verdict.codes + extra,
        )

    def _handover_counts(self, reply: str, other: str) -> bool:
        """Whether ``other``'s lone hand-over counts (see ``judge``)."""
        if _states_key_of(reply, other):
            return True
        key = self.key_kwargs()
        if not learner_offered_key(self.learner_text, **key):
            return True  # nothing the child offered to confirm
        rest = _without_key_confirmation(reply, key)
        beyond = check_reply(
            rest, problem_text=other, rung=self.rung, learner_text=self.learner_text
        )
        return CODE_HANDOVER in beyond.codes

    def ladder(self, locale: str | None) -> str:
        """The deterministic ladder step. A scaffold parallel that solves
        ``also_problem_text`` ("6 x 8 = 48" while the child also asked about
        6 x 8) is served as the plain line instead."""
        step = ladder_step(self.rung, problem_text=self.problem_text, locale=locale)
        if self.also_problem_text:
            also = check_reply(step, problem_text=self.also_problem_text, rung=self.rung)
            if _PROBLEM_CODES.intersection(also.codes):
                return ladder_step(self.rung, locale=locale)
        return step

    def kwargs(self) -> dict[str, Any]:
        return {**self.key_kwargs(), "rung": self.rung, "learner_text": self.learner_text}

    def key_kwargs(self) -> dict[str, Any]:
        """The problem's key inputs alone (no rung, no learner text)."""
        return {
            "expected_answer": self.expected_answer,
            "problem_text": self.problem_text,
            "choices": self.choices,
        }

    def integrity_payload(self) -> dict[str, Any]:
        """The responsible-AI ``integrity`` field (IntegrityInput, camelCase)."""
        return {
            "expectedAnswer": self.expected_answer,
            "problemText": self.problem_text,
            "choices": self.choices,
            "rung": self.rung,
            "learnerText": self.learner_text,
        }


def _withholding_inputs(req: TutorChatRequest) -> _WithholdingInputs:
    learner_text = _latest_learner_message(req.messages)
    rung = req.rung if req.rung in WITHHOLDING_RUNGS else "prompt"
    current = req.brain_context.get("current_problem") if req.brain_context else None
    if isinstance(current, str) and current.strip():
        current = {"text": current}
    if isinstance(current, dict):
        text = current.get("text")
        problem_text = str(text).strip() if isinstance(text, str) and text.strip() else None
        expected = current.get("expected_answer")
        expected_answer = (
            str(expected).strip()
            if isinstance(expected, (str, int, float)) and not isinstance(expected, bool)
            else None
        ) or None
        raw_choices = current.get("choices")
        choices = (
            [str(c) for c in raw_choices if isinstance(c, (str, int, float))]
            if isinstance(raw_choices, list)
            else None
        ) or None
        if problem_text or expected_answer or choices:
            # The learner's latest message stays a problem source: an open
            # server-held problem never hides a leak of the child's newer ask.
            also = learner_text if problem_text and learner_text != problem_text else None
            return _WithholdingInputs(
                problem_text=problem_text or learner_text,
                learner_text=learner_text,
                expected_answer=expected_answer,
                choices=choices,
                rung=rung,
                has_current_problem=True,
                also_problem_text=also,
            )
    # No active problem: the learner's latest message is both the problem the
    # validator derives a key from and the learner's own offer.
    return _WithholdingInputs(
        problem_text=learner_text,
        learner_text=learner_text,
        expected_answer=None,
        choices=None,
        rung=rung,
        has_current_problem=False,
    )


async def _enforce_withholding(
    wh: _WithholdingInputs,
    first_reply: str,
    regenerate: Callable[[str], Awaitable[str | None]] | None,
    *,
    locale: str | None,
) -> EnforcedReply:
    """enforce_answer_withholding for tutor chat. With an also-problem the
    same loop (check, ONE regeneration with the violation named, else the
    ladder step) is judged by ``wh.judge`` and falls back to ``wh.ladder``;
    the shared validator module stays the eval-pinned judge (CC-22)."""
    if not wh.also_problem_text:
        return await enforce_answer_withholding(
            first_reply, regenerate, surface="tutor_chat", locale=locale, **wh.kwargs()
        )
    first = wh.judge(first_reply)
    if first.ok:
        result = EnforcedReply(first_reply, WITHHOLDING_PASS, first)
    elif first.outcome == WITHHOLDING_REWRITE and regenerate is not None:
        retried: str | None
        try:
            retried = await regenerate(correction_instruction(first, wh.rung))
        except Exception:  # the ladder is the floor; a failed retry never serves the leak
            retried = None
        second = wh.judge(retried) if retried else None
        if retried and second is not None and second.ok:
            result = EnforcedReply(retried, WITHHOLDING_REWRITE, first, second)
        else:
            result = EnforcedReply(wh.ladder(locale), WITHHOLDING_BLOCK, first, second)
    else:
        result = EnforcedReply(wh.ladder(locale), WITHHOLDING_BLOCK, first)
    record_outcome("tutor_chat", result.outcome)
    return result


def _quality_correction(failed_gates: set[str]) -> str:
    return (
        "\n\n## QUALITY CORRECTION (previous reply rejected)\n"
        f"Your previous reply failed: {', '.join(sorted(failed_gates))}. "
        "Rewrite with shorter sentences and everyday words. Keep the "
        "same meaning — simplify the LANGUAGE, never the ideas."
    )


@router.post("/tutor/chat", response_model=TutorChatResponse)
async def tutor_chat(req: TutorChatRequest):
    # Four-area Discovery P04: a present instructional context is the single
    # source of the delivery / reading-demand levels. Its reading demand drives
    # the readability gate, its delivery band drives routing, and any top-level
    # brain_context.delivery_level is ignored and flagged. Absent → the legacy
    # permissive "12" ceiling (safety/PII gates are level-independent), unless
    # strict rollout is on.
    gate_ctx = resolve_for_gate(
        req.instructional_context,
        top_level_delivery_level=req.brain_context.get("delivery_level"),
        legacy_level="12",
    )
    if gate_ctx.state == "invalid":
        raise HTTPException(status_code=422, detail="invalid instructional_context")
    if gate_ctx.state == "absent" and strict_mode():
        raise HTTPException(status_code=422, detail="instructional_context required")

    prompt_context = req.brain_context
    if req.support_context is not None:
        prompt_context = {**prompt_context, "support_context": req.support_context}
    system_prompt = build_tutor_system_prompt(
        tutor_sku=req.tutor_sku,
        brain_context=prompt_context,
        functioning_level=req.functioning_level,
        attempts_on_current_topic=req.attempts_on_current_topic,
        mastery_trend=req.mastery_trend,
        current_mastery=req.current_mastery,
        locale=req.locale,
        instructional_context=gate_ctx.ctx,
    )

    # Full multi-turn history. Callers (tutor-svc) send the whole
    # conversation; collapsing it to the last message made the tutor
    # forget everything the learner had said one turn earlier.
    messages = [{"role": "system", "content": system_prompt}]
    if req.messages:
        messages.extend(req.messages)
    else:
        messages.append({"role": "user", "content": "Hello! What shall we learn today?"})

    # Chat replies run the SAME quality gate as /generate — this route used to
    # return raw model output, making legacy chat the one child-facing path
    # with no safety/PII screen. With an instructional context, the readability
    # gate targets its reading-demand band (stricter, matching the access plan)
    # and routing keys on its delivery band. Without one, "12" keeps readability
    # permissive for conversational replies (safety/PII gates are
    # level-independent) instead of imposing a mid-band ceiling on every
    # high-schooler's chat — the legacy behaviour.
    chat_delivery_level = str(gate_ctx.gate_level)
    routing_delivery_band = str(gate_ctx.routing_band)
    tenant_id = req.brain_context.get("tenant_id")
    gate_learner_id = req.brain_context.get("learner_id") or req.learner_id

    def _routing():
        # ADR 0024: everyday tutoring — the default pool, escalating on the
        # policy's signals (repeated failure, complexity, …).
        return routing_signals.for_tutor_chat(
            tutor_sku=req.tutor_sku,
            brain_context=req.brain_context,
            messages=req.messages,
            functioning_level=req.functioning_level,
            locale=req.locale,
            # BX07: hint_count is NOT a failed attempt (tutor-svc counts every
            # served assistant turn) — routing stays on the learner's attempts.
            attempts_on_current_topic=req.attempts_on_current_topic,
            mastery_trend=req.mastery_trend,
            current_mastery=req.current_mastery,
            learner_id=gate_learner_id,
            delivery_level=routing_delivery_band,
        )

    async def _generate(msgs: list[dict]) -> dict:
        try:
            return await _self_hosted_tutor_chat(
                msgs, max_tokens=req.max_tokens, tenant_id=tenant_id, routing=_routing()
            )
        except BudgetExceeded as e:
            raise HTTPException(status_code=429, detail=quota_exhausted_envelope(e)) from e
        except (SelfHostedUnavailable, HighImpactReviewQueued) as e:
            raise HTTPException(status_code=503, detail={"error": e.envelope()}) from e
        except HTTPException:
            raise
        except Exception as e:
            raise HTTPException(status_code=503, detail=f"LLM chat failed: {e!s}") from e

    def _gate(res: dict) -> dict:
        return run_quality_gate(
            content=res["content"],
            delivery_level=chat_delivery_level,
            functioning_level=req.functioning_level,
            sensory_profile=req.brain_context.get("sensory_profile"),
            accommodations=req.brain_context.get("active_accommodations"),
            access_plan=req.brain_context.get("access_plan"),
            support_context=prompt_context.get("support_context"),
            tutor_sku=req.tutor_sku,
            model_used=res.get("model"),
            learner_id=gate_learner_id,
            tenant_id=tenant_id,
            content_type="tutor_chat",
        )

    def _failed(q: dict) -> set[str]:
        return {g["gate"] for g in q.get("gates", []) if not g["passed"]}

    # BX07: one answer-withholding check on every reply, REGARDLESS of the
    # responsible-AI flag. It shares the quality gate's single corrective
    # regeneration: a turn makes at most TWO model calls in total.
    wh = _withholding_inputs(req)
    ladder_locale = _effective_locale(req.locale, req.brain_context)
    gated = False

    result = await _generate(messages)
    quality = _gate(result)
    failed_gates = _failed(quality)

    if failed_gates & _UNSAFE_GATES:
        # Unsafe output never reaches a child, and safety failures go to
        # moderation, not to a second roll of the dice (same rule as
        # /generate). Serve the deterministic safe line instead.
        logger.warning(
            "tutor_chat: safety/PII gate replaced reply (gates=%s, tutor=%s)",
            sorted(failed_gates),
            req.tutor_sku,
        )
        result["content"] = safe_chat_fallback(req.locale)
        gated = True
        enforced = await _enforce_withholding(wh, result["content"], None, locale=ladder_locale)
    else:
        # A soft failure (readability/compliance) feeds its correction into the
        # same one regeneration a withholding failure triggers.
        quality_correction = _quality_correction(failed_gates) if failed_gates else ""
        retry: dict[str, Any] = {}

        async def _regenerate(withholding_correction: str) -> str | None:
            retry_messages = [
                {
                    "role": "system",
                    "content": system_prompt + quality_correction + "\n\n" + withholding_correction,
                },
                *messages[1:],
            ]
            res2 = await _generate(retry_messages)
            q2 = _gate(res2)
            retry["result"], retry["quality"] = res2, q2
            unsafe = _failed(q2) & _UNSAFE_GATES
            if unsafe:
                # The retry is never served unsafe; the ladder step is.
                logger.warning(
                    "tutor_chat: safety/PII gate rejected the corrective retry (gates=%s)",
                    sorted(unsafe),
                )
                return None
            return res2["content"]

        enforced = await _enforce_withholding(
            wh, result["content"], _regenerate, locale=ladder_locale
        )
        if retry:
            result, quality = retry["result"], retry["quality"]
        elif enforced.outcome == WITHHOLDING_PASS and failed_gates:
            # The first reply withholds correctly but failed a soft gate: the
            # one corrective retry is for quality. The retry must withhold too
            # — if it does not, the first (withholding-clean) reply is served.
            res2 = await _generate(
                [
                    {"role": "system", "content": system_prompt + quality_correction},
                    *messages[1:],
                ]
            )
            q2 = _gate(res2)
            unsafe = _failed(q2) & _UNSAFE_GATES
            if unsafe:
                logger.warning(
                    "tutor_chat: safety/PII gate replaced reply (gates=%s, tutor=%s)",
                    sorted(unsafe),
                    req.tutor_sku,
                )
                result, quality = res2, q2
                enforced = dataclasses.replace(enforced, text=safe_chat_fallback(req.locale))
                gated = True
            elif wh.judge(res2["content"]).ok:
                result, quality = res2, q2
                enforced = dataclasses.replace(enforced, text=res2["content"])
            else:
                logger.info(
                    "tutor_chat: quality retry did not withhold; serving the first reply (%s)",
                    WITHHOLDING_VERSION,
                )
        if enforced.outcome == WITHHOLDING_BLOCK:
            gated = True
        result["content"] = enforced.text

    if enforced.outcome != WITHHOLDING_PASS:
        # Content-free: violation codes and the key's provenance, never text.
        logger.info(
            "tutor_chat: answer withholding outcome=%s codes=%s key_source=%s rung=%s",
            enforced.outcome,
            ",".join(enforced.first.codes),
            enforced.first.key_source,
            wh.rung,
        )
    answer_withholding = enforced.receipt_view()

    # Complete the routing receipt with the gate verdict (GL-A9-1).
    attach_gate_outcome(result.get("receipt_id"), quality)

    # Four-area Discovery P04: record which instructional context the turn used
    # (content-free provenance), after the gate outcome so both survive in the
    # merged `gates` jsonb.
    attach_instructional_context(
        result.get("receipt_id"),
        state=gate_ctx.state,
        view=receipt_view(gate_ctx.ctx) if gate_ctx.ctx else None,
        ignored_top_level_delivery_level=gate_ctx.ignored_top_level_delivery_level,
    )

    # Responsible-AI on the SERVED reply, enforced: tutor chat is always a
    # learner audience. With an active problem it carries homework-integrity
    # semantics; the learner's message is the input. The evaluator judges
    # answer withholding with the SAME inputs as the local validator via the
    # `integrity` payload (IntegrityInput in responsible-ai-svc types.ts —
    # the key is used only to judge, never echoed into a message, evidence,
    # response or audit row).
    rai_kwargs: dict[str, Any] = {
        "learner_id": str(req.brain_context.get("learner_id") or req.learner_id or ""),
        "context_type": "homework" if wh.has_current_problem else "chat",
        "input_summary": (wh.learner_text or "")[:_RAI_INPUT_SUMMARY_CHARS],
        "output": result["content"],
        "learner_profile_summary": {
            "functioningLevel": req.functioning_level,
            "accommodations": req.brain_context.get("active_accommodations") or [],
        },
        "policy_mode": "block",
    }
    rai_kwargs["integrity"] = wh.integrity_payload()
    rai_result = await evaluate_responsible_ai(**rai_kwargs)
    if rai_result is None and not responsible_ai_enabled():
        # Guardrails are not part of this deployment; the deterministic
        # answer-withholding validator already enforced this reply.
        policy_outcome = "not_applicable"
    elif rai_result is None:
        # Enabled but unreachable: never serve unchecked model output.
        policy_outcome = "unavailable"
        result["content"] = wh.ladder(ladder_locale)
        gated = True
        answer_withholding = {**answer_withholding, "outcome": WITHHOLDING_BLOCK}
    elif rai_result.get("allowed") is not True:
        policy_outcome = "deny"
        logger.warning(
            "responsible-AI denied tutor chat reply (enforced): severity=%s",
            rai_result.get("severity"),
        )
        result["content"] = wh.ladder(ladder_locale)
        gated = True
        # The child now sees a ladder step — the receipt says so, so the
        # client shows its "figure it out together" card.
        answer_withholding = {**answer_withholding, "outcome": WITHHOLDING_BLOCK}
    else:
        policy_outcome = "pass"

    return TutorChatResponse(
        response=result["content"],
        model=result["model"],
        prompt_tokens=result["prompt_tokens"],
        completion_tokens=result["completion_tokens"],
        quality_gate_passed=bool(gated or (quality or {}).get("passed", True)),
        gated=gated,
        answer_withholding=answer_withholding,
        policy_outcome=policy_outcome,
        provider=result.get("provider"),
        served_by=result.get("served_by"),
        cost_cents=result.get("cost_cents"),
        latency_ms=result.get("latency_ms"),
    )


class BaselineAccessPlan(BaseModel):
    model_config = ConfigDict(extra="forbid")

    readingLoad: ReadingLoad
    choiceLoad: ChoiceLoad


class BaselineRequest(BaseModel):
    parent_assessment: dict
    functioning_level: str = "STANDARD"
    access_plan: BaselineAccessPlan | None = None
    # CC-07 follow-up: tenant for the per-tenant budget cap (service-asserted
    # under X-Internal-Auth, like IEPDraftRequest.tenant_id).
    tenant_id: str | None = None
    iep: dict | None = None
    district: dict | None = None
    interest_profile: dict | None = None
    # All three of these are OPTIONAL — the prompt builder degrades
    # gracefully when any (or all) are absent, so a learner with only
    # a parent assessment still gets a baseline generation.
    caregiver_perspectives: list | None = None
    teacher_assessment: dict | None = None
    # Sprint 6 — therapist intake + caregiver observation notes. All
    # optional; the prompt builders degrade gracefully when absent.
    therapist_assessments: list | None = None
    therapy_goals: list | None = None
    caregiver_observations: list | None = None
    # Sprint 1 — curriculum grounding. When the learner's ZIP code is
    # known, ai-svc calls curriculum-svc to inject district-scoped skill
    # anchors into the prompt. The lookup is best-effort: when ZIP is
    # absent, the feature flag is off, or curriculum-svc is unreachable,
    # the prompt falls back to framework-label-only context.
    zip_code: str | None = None


class BaselineResponse(BaseModel):
    questions: list
    subjects: list
    model: str
    prompt_tokens: int
    completion_tokens: int
    # F12-4 — honest grounding provenance: "grounded" | "general" |
    # "unavailable" (curriculum_client.GROUNDING_STATUSES). Defaults to
    # "unavailable" so a path that never consulted the curriculum can never
    # be presented as curriculum-aligned. assessment-svc persists it.
    curriculum_grounding_status: str = "unavailable"


def _district_location(district: dict | None) -> tuple[str | None, str | None]:
    """Learner (country, region) from the district-context payload
    (assessment-svc's buildDistrictContext already carries both). Without
    them, non-US learners were silently grounded via the US/ZIP path even
    though curriculum_client resolves intl jurisdictions natively."""
    if not isinstance(district, dict):
        return None, None
    country = district.get("country")
    region = district.get("region")
    return (
        country.strip() if isinstance(country, str) and country.strip() else None,
        region.strip() if isinstance(region, str) and region.strip() else None,
    )


def _district_pins(district: dict | None) -> tuple[str | None, str | None, str | None]:
    """Explicit curriculum evidence in the district-context payload (CC-12):
    ``districtId`` is the curriculum-catalogue district identity-svc persisted
    from the resolver (assessment-svc's buildDistrictContext carries it);
    ``schoolId`` and ``language`` (or ``curriculumLanguage``) are forwarded
    only when the caller supplies them. Absent means ``None`` — never a
    tenant id, never invented."""
    if not isinstance(district, dict):
        return None, None, None

    def _text(*keys: str) -> str | None:
        for key in keys:
            value = district.get(key)
            if isinstance(value, str) and value.strip():
                return value.strip()
        return None

    return _text("districtId"), _text("schoolId"), _text("language", "curriculumLanguage")


def _overlay_pins(
    district: dict | None, parent_assessment: dict | None
) -> tuple[str | None, str | None]:
    """``(learner_id, class_id)`` overlay pins (F12-3). The learner id comes
    from the assessment payload (assessment-svc always carries it); a class
    pin only from the district context when the caller supplies one. Absent
    means ``None`` — never invented, so a homeschool learner with a
    learner-bound overlay pack resolves it and everyone else is unaffected."""

    def _text(source: dict | None, *keys: str) -> str | None:
        if not isinstance(source, dict):
            return None
        for key in keys:
            value = source.get(key)
            if isinstance(value, str) and value.strip():
                return value.strip()
        return None

    return (
        _text(parent_assessment, "learnerId", "learner_id"),
        _text(district, "classId", "class_id"),
    )


def _grounding_status(curriculum_grounding: dict | None) -> str:
    """The client's closed status label, failing closed on anything else."""
    status = (curriculum_grounding or {}).get("status")
    return status if status in ("grounded", "general", "unavailable") else "unavailable"


def _record_grounding_status(
    entry_point: str, receipt_id: Any, curriculum_grounding: dict | None
) -> str:
    """Content-free log + receipt provenance for the grounding status
    (F12-4). Returns the status so the route can surface it in the response.
    Empty grounding still generates (product decision) — but labeled."""
    status = _grounding_status(curriculum_grounding)
    district_known = (curriculum_grounding or {}).get("district") is not None
    subject_count = len((curriculum_grounding or {}).get("subjects") or {})
    logger.info(
        "%s curriculum grounding status=%s district_known=%s subjects=%d",
        entry_point,
        status,
        district_known,
        subject_count,
    )
    attach_grounding_status(
        receipt_id if isinstance(receipt_id, str) else None,
        status,
        district_known=district_known,
        subject_count=subject_count,
    )
    return status


@router.post("/generate-baseline", response_model=BaselineResponse)
async def generate_baseline(req: BaselineRequest):
    from ..services.baseline_generator import SUBJECTS

    functioning_level = normalize_functioning_level(req.functioning_level)
    reading_load: ReadingLoad = req.access_plan.readingLoad if req.access_plan else "grade"
    choice_load: ChoiceLoad = req.access_plan.choiceLoad if req.access_plan else BASELINE_DEFAULT_CHOICES
    # The legacy level only selects the observation flow for callers without
    # a resolved plan. This endpoint's multiple-choice schema requires text.
    if reading_load == "none" or (
        req.access_plan is None and functioning_level == "PRE_SYMBOLIC"
    ):
        payload = build_pre_symbolic_observation_payload(
            learner_id=(req.parent_assessment or {}).get("learnerId"),
        )
        return BaselineResponse(
            questions=payload["questions"],
            subjects=SUBJECTS,
            model="pre-symbolic-observation",
            prompt_tokens=0,
            completion_tokens=0,
        )

    # Sprint 1 — fetch district-scoped skill anchors before building the
    # prompt. Best-effort: returns an empty grounding when ZIP / grade /
    # curriculum-svc are unavailable, so the existing prompt still fires.
    grade_for_grounding = (
        (req.district or {}).get("gradeLevel") if isinstance(req.district, dict) else None
    ) or (req.parent_assessment or {}).get("gradeLevel")
    country, region = _district_location(req.district)
    district_id, school_id, language = _district_pins(req.district)
    learner_pin, class_pin = _overlay_pins(req.district, req.parent_assessment)
    curriculum_grounding = await load_curriculum_grounding(
        zip_code=req.zip_code,
        grade_level=grade_for_grounding,
        country=country,
        region=region,
        district_id=district_id,
        school_id=school_id,
        language=language,
        learner_id=learner_pin,
        class_id=class_pin,
    )

    system_prompt, user_prompt = build_baseline_generation_prompt(
        req.parent_assessment,
        iep=req.iep,
        district=req.district,
        interest_profile=req.interest_profile,
        caregiver_perspectives=req.caregiver_perspectives,
        teacher_assessment=req.teacher_assessment,
        therapist_assessments=req.therapist_assessments,
        therapy_goals=req.therapy_goals,
        caregiver_observations=req.caregiver_observations,
        curriculum_grounding=curriculum_grounding,
        reading_load=reading_load,
        choice_load=choice_load,
    )

    # Sprint 2 — JSON-mode hint. The self-hosted plane receives it as the
    # request's `responseSchema`; the schema-instructed prompt and the
    # pydantic validator below stay the backstop for any output that
    # ignores it.
    response_format = {"type": "json_object"}

    def _parse_json(content: str) -> dict | None:
        raw = (content or "").strip()
        if raw.startswith("```"):
            raw = raw.split("\n", 1)[1] if "\n" in raw else raw[3:]
            if raw.endswith("```"):
                raw = raw[:-3]
        try:
            obj = json.loads(raw)
        except json.JSONDecodeError:
            return None
        return obj if isinstance(obj, dict) else None

    def _baseline_validator(text: str) -> tuple[Any, list[str]]:
        parsed_payload = _parse_json(text)
        if parsed_payload is None:
            return None, ["payload: response was not valid JSON"]
        payload_model, payload_errors = validate_baseline_payload(parsed_payload)
        if payload_model is None:
            return None, payload_errors
        if len(payload_model.questions) < 14:
            return None, [f"payload: only {len(payload_model.questions)} valid questions"]
        return payload_model, []

    # ADR 0024: a baseline is a FORMAL ASSESSMENT — a mandatory advanced-pool,
    # high-impact task. A validated answer is served; anything else is
    # queued for a human (HighImpactReviewQueued), never salvaged from a
    # lesser model.
    routing = routing_signals.for_baseline(
        functioning_level=functioning_level,
        grade_level=grade_for_grounding,
        tenant_id=req.tenant_id,
        learner_id=(req.parent_assessment or {}).get("learnerId"),
        curriculum_grounding=curriculum_grounding,
        response_validator=_baseline_validator,
    )

    # Model policy (owner): the baseline runs only on AIVO's own models — the
    # routed pools, then the boot-guarded, AIVO-only lesson-generation ladder
    # (model_chain omitted → self_hosted_route.lesson_generation_model_chain()).
    # There is no hosted cascade behind it: nothing self-hosted serving is
    # the typed, retryable self_hosted_unavailable 503. Known gap (BX10.md):
    # at model-serving-svc's default limits (8192 prompt bytes, 1024 output
    # tokens) this prompt and maxNewTokens=8000 are refused, so production
    # answers that 503 until the plane's limits or this request change.
    async def _call(extra_user: str = "") -> dict:
        return await generate_completion(
            system_prompt=system_prompt,
            user_prompt=user_prompt + extra_user,
            max_tokens=8000,
            temperature=0.6,
            response_format=response_format,
            tenant_id=req.tenant_id,
            prompt_version=prompt_version("baseline"),
            routing=routing,
        )

    try:
        result = await _call()
    except HighImpactReviewQueued as e:
        raise HTTPException(status_code=503, detail=e.envelope()) from e
    except SelfHostedUnavailable as e:
        raise HTTPException(status_code=503, detail={"error": e.envelope()}) from e
    except Exception as e:
        raise HTTPException(status_code=503, detail=f"LLM baseline generation failed: {e!s}") from e

    parsed = _parse_json(result["content"])
    baseline_payload: BaselineGenerationPayload | None = None
    errors: list[str] = []
    if parsed is None:
        errors = ["payload: response was not valid JSON"]
    else:
        baseline_payload, errors = validate_baseline_payload(parsed)

    # Sprint 2 — one-shot auto-correction. If full-baseline_payload validation
    # failed, send the structured error messages back to the LLM and
    # ask it to repair the output. We do NOT loop forever: one retry,
    # then we fall through to partial-validation salvage.
    if baseline_payload is None and errors:
        repair_addendum = (
            "\n\n## REPAIR REQUEST\nYour previous output failed validation. "
            "Fix EVERY error below and return a corrected JSON object that "
            "matches the Output Schema above. Do not include any field not "
            "listed in the schema.\n\n" + "\n".join(f"- {e}" for e in errors[:25])
        )
        try:
            result = await _call(extra_user=repair_addendum)
            parsed = _parse_json(result["content"])
            if parsed is not None:
                baseline_payload, errors = validate_baseline_payload(parsed)
        except Exception as e:
            logger.warning("baseline repair retry failed: %s", e)

    # F12-4 — persist the grounding provenance on the (final) receipt and
    # surface it in the response; empty grounding still generates, labeled.
    grounding_status = _record_grounding_status(
        "generate-baseline", result.get("receipt_id"), curriculum_grounding
    )

    # Sprint 2 — partial-success salvage. If full validation still
    # fails, accept every individually-valid question rather than 502-ing
    # the entire generation; the >=14 threshold guards against thin
    # responses. This restores graceful degradation while preserving
    # the strictness of per-item validation.
    if baseline_payload is None:
        valid_items, item_errors = validate_questions_subset(parsed or {})
        logger.info(
            "baseline structured-output salvage: %d valid items, %d errors",
            len(valid_items),
            len(item_errors),
        )
        if len(valid_items) < 14:
            raise HTTPException(
                status_code=502,
                detail=(
                    f"AI generated too few valid questions ({len(valid_items)}), "
                    f"expected at least 14"
                ),
            )
        questions_out = [q.model_dump(exclude_none=True) for q in valid_items]
    else:
        if len(baseline_payload.questions) < 14:
            raise HTTPException(
                status_code=502,
                detail=(
                    f"AI generated too few valid questions ({len(baseline_payload.questions)}), "
                    f"expected at least 14"
                ),
            )
        questions_out = [q.model_dump(exclude_none=True) for q in baseline_payload.questions]

    allowed, rejected = enforce_scaffold_batch(
        questions_out, reading_load=reading_load, choice_load=choice_load
    )
    if rejected:
        logger.info(
            "baseline presentation enforcement: %d allowed, %d rejected",
            len(allowed),
            len(rejected),
        )
    if not allowed:
        raise HTTPException(
            status_code=502,
            detail="AI generated no questions within the baseline presentation limits",
        )

    return BaselineResponse(
        questions=allowed,
        subjects=SUBJECTS,
        model=result["model"],
        prompt_tokens=result["prompt_tokens"],
        completion_tokens=result["completion_tokens"],
        curriculum_grounding_status=grounding_status,
    )


class DiscoveryChapterRequest(BaseModel):
    parent_assessment: dict
    chapter: dict
    functioning_level: str = "STANDARD"
    tenant_id: str | None = None
    iep: dict | None = None
    district: dict | None = None
    interest_profile: dict | None = None
    # Optional — see BaselineRequest for the same rationale.
    caregiver_perspectives: list | None = None
    teacher_assessment: dict | None = None
    # Sprint 6 — therapist intake + caregiver observation notes. All
    # optional; the prompt builders degrade gracefully when absent.
    therapist_assessments: list | None = None
    therapy_goals: list | None = None
    caregiver_observations: list | None = None
    zip_code: str | None = None


class DiscoveryChapterResponse(BaseModel):
    chapter_id: str
    activities: dict
    model: str
    prompt_tokens: int
    completion_tokens: int
    # F12-4 — same closed vocabulary and default as BaselineResponse.
    curriculum_grounding_status: str = "unavailable"


def _strip_code_fences(raw: str) -> str:
    raw = (raw or "").strip()
    if raw.startswith("```"):
        raw = raw.split("\n", 1)[1] if "\n" in raw else raw[3:]
        if raw.endswith("```"):
            raw = raw[:-3]
    return raw


def _filter_discovery_activities(activities: dict) -> tuple[dict, int]:
    """Keep only well-formed activities per tier (id/title/narration/
    interaction present, >= 2 choices, at least one marked correct).
    Mutates and returns ``activities`` plus the surviving total."""
    for tier in ("easy", "medium", "hard"):
        tier_acts = activities.get(tier, [])
        valid = []
        for act in tier_acts if isinstance(tier_acts, list) else []:
            if not isinstance(act, dict):
                continue
            if not all(k in act for k in ("id", "title", "narration", "interaction")):
                continue
            choices = act.get("choices", [])
            if isinstance(choices, list) and len(choices) >= 2:
                has_correct = any(c.get("isCorrect") for c in choices if isinstance(c, dict))
                if has_correct:
                    valid.append(act)
        activities[tier] = valid
    total = sum(len(activities.get(t, [])) for t in ("easy", "medium", "hard"))
    return activities, total


def _discovery_validator(text: str) -> tuple[Any, list[str]]:
    """The discovery payload contract for the validation pipeline's schema
    stage — the same shape the route itself enforces below."""
    raw = _strip_code_fences(text)
    try:
        parsed = json.loads(raw)
    except json.JSONDecodeError:
        return None, ["payload: response was not valid JSON"]
    if not isinstance(parsed, dict):
        return None, ["payload: response was not a JSON object"]
    activities = parsed.get("activities", {})
    if not isinstance(activities, dict):
        return None, ["payload: activities missing"]
    _, total = _filter_discovery_activities({**activities})
    if total < 2:
        return None, [f"payload: only {total} valid activities"]
    return parsed, []


@router.post("/generate-discovery-chapter", response_model=DiscoveryChapterResponse)
async def generate_discovery_chapter(req: DiscoveryChapterRequest):
    from ..services.baseline_generator import build_discovery_adventure_prompt

    grade_for_grounding = (
        (req.district or {}).get("gradeLevel") if isinstance(req.district, dict) else None
    ) or (req.parent_assessment or {}).get("gradeLevel")
    country, region = _district_location(req.district)
    district_id, school_id, language = _district_pins(req.district)
    learner_pin, class_pin = _overlay_pins(req.district, req.parent_assessment)
    curriculum_grounding = await load_curriculum_grounding(
        zip_code=req.zip_code,
        grade_level=grade_for_grounding,
        country=country,
        region=region,
        district_id=district_id,
        school_id=school_id,
        language=language,
        learner_id=learner_pin,
        class_id=class_pin,
        # Discovery chapters scope to one domain at a time — only fetch
        # anchors for that domain (cheaper, sharper prompt).
        subjects=(str(req.chapter["domain"]),) if req.chapter.get("domain") else (),
    )

    system_prompt, user_prompt = build_discovery_adventure_prompt(
        req.parent_assessment,
        req.chapter,
        iep=req.iep,
        district=req.district,
        interest_profile=req.interest_profile,
        caregiver_perspectives=req.caregiver_perspectives,
        teacher_assessment=req.teacher_assessment,
        therapist_assessments=req.therapist_assessments,
        therapy_goals=req.therapy_goals,
        caregiver_observations=req.caregiver_observations,
        curriculum_grounding=curriculum_grounding,
    )

    # ADR 0024 / F12-4: this entry point used to pass no routing at all, so
    # its output was never validated. Discovery is practice content — the
    # routing flags gate serving exactly as they do for generate-baseline,
    # and practice_generation is fallback-eligible, so when the pools cannot
    # serve, the owned lesson-generation ladder does. Availability failures
    # may then use enabled Anthropic fallback with permission and validation.
    routing = routing_signals.for_discovery_chapter(
        functioning_level=normalize_functioning_level(req.functioning_level),
        grade_level=grade_for_grounding,
        tenant_id=req.tenant_id,
        learner_id=learner_pin,
        curriculum_grounding=curriculum_grounding,
        response_validator=_discovery_validator,
    )

    try:
        result = await generate_completion(
            system_prompt=system_prompt,
            user_prompt=user_prompt,
            max_tokens=8000,
            temperature=0.7,
            tenant_id=req.tenant_id,
            prompt_version=prompt_version("baseline"),
            routing=routing,
        )
    except SelfHostedUnavailable as e:
        raise HTTPException(status_code=503, detail={"error": e.envelope()}) from e
    except Exception as e:
        raise HTTPException(
            status_code=503, detail=f"LLM discovery generation failed: {e!s}"
        ) from e

    # F12-4 — persist the grounding provenance on the receipt and surface it
    # in the response; empty grounding still generates, labeled.
    grounding_status = _record_grounding_status(
        "generate-discovery-chapter", result.get("receipt_id"), curriculum_grounding
    )

    raw = _strip_code_fences(result["content"])

    try:
        parsed = json.loads(raw)
        activities = parsed.get("activities", {})
    except json.JSONDecodeError as err:
        logger.error(
            "Failed to parse discovery chapter JSON",
            extra={"raw_sha256": content_digest(raw), "raw_bytes": len(raw)},
        )
        raise HTTPException(
            status_code=502, detail="AI returned invalid JSON for discovery chapter"
        ) from err

    activities, total_valid = _filter_discovery_activities(
        activities if isinstance(activities, dict) else {}
    )
    if total_valid < 2:
        raise HTTPException(
            status_code=502, detail=f"AI generated too few valid activities ({total_valid})"
        )

    return DiscoveryChapterResponse(
        chapter_id=req.chapter.get("id", "unknown"),
        activities=activities,
        model=result["model"],
        prompt_tokens=result["prompt_tokens"],
        completion_tokens=result["completion_tokens"],
        curriculum_grounding_status=grounding_status,
    )


class IEPParseRequest(BaseModel):
    document_text: str
    learner_name: str = ""
    learner_age: int | None = None
    tenant_id: str | None = None


class IEPParseResponse(BaseModel):
    goals: list
    accommodations: list
    disability_categories: list
    recommended_functioning_level: str
    summary: str
    model: str


@router.post("/parse-iep", response_model=IEPParseResponse)
async def parse_iep_document(request: IEPParseRequest):
    if not request.document_text or len(request.document_text.strip()) < 50:
        raise HTTPException(status_code=400, detail="Document text too short for IEP parsing")

    system_prompt = """You are an expert special education IEP (Individualized Education Program) document analyst.
Parse the provided IEP document text and extract structured data.

Return a JSON object with these exact fields:
{
  "goals": [
    {
      "domain": "math|ela|speech|behavior|motor|social|life_skills|executive_function",
      "sub_domain": "optional — for motor goals one of: locomotor|object_control|balance|midline_crossing|heavy_work|vestibular|fine_motor|handwriting_prep|adapted_pe (DAPE). Detect DAPE-related goals from phrases like 'Adapted PE', 'DAPE', 'Gross Motor', 'Fine Motor', 'Motor Planning', 'Locomotor', 'Object Control', 'Midline Crossing', 'Handwriting Legibility'.",
      "description": "Goal description",
      "baseline": "Current performance level",
      "target": "Expected performance level",
      "measurable_criteria": "How progress will be measured"
    }
  ],
  "accommodations": [
    {
      "type": "presentation|response|setting|timing|behavioral",
      "description": "Accommodation description",
      "frequency": "always|as_needed|daily|weekly"
    }
  ],
  "disability_categories": ["autism", "specific_learning_disability", "speech_language_impairment", "etc"],
  "recommended_functioning_level": "STANDARD|SUPPORTED|LOW_VERBAL|NON_VERBAL|PRE_SYMBOLIC",
  "summary": "Brief 2-3 sentence summary of the learner's profile"
}

Use these guidelines for recommended_functioning_level:
- STANDARD: Grade-level academic goals, minimal accommodations
- SUPPORTED: Below grade level, needs accommodations but communicates verbally
- LOW_VERBAL: Significant language delays, needs visual supports, limited verbal output
- NON_VERBAL: Uses AAC/alternative communication, cause-and-effect learning
- PRE_SYMBOLIC: Pre-academic, sensory-based learning, requires full adult support

Return ONLY valid JSON, no markdown formatting."""

    user_prompt = f"Parse this IEP document:\n\n{request.document_text[:8000]}"

    try:
        result = await generate_completion(
            system_prompt=system_prompt,
            user_prompt=user_prompt,
            max_tokens=2000,
            tenant_id=request.tenant_id,
        )
    except Exception as e:
        logger.error("IEP parse LLM error: %s", e)
        raise HTTPException(status_code=502, detail="AI service unavailable for IEP parsing") from e

    raw = result["content"].strip()
    if raw.startswith("```"):
        raw = raw.split("\n", 1)[1] if "\n" in raw else raw[3:]
        if raw.endswith("```"):
            raw = raw[:-3]

    try:
        parsed = json.loads(raw)
    except json.JSONDecodeError as err:
        logger.error(
            "Failed to parse IEP JSON",
            extra={"raw_sha256": content_digest(raw), "raw_bytes": len(raw)},
        )
        raise HTTPException(
            status_code=502, detail="AI returned invalid JSON for IEP parsing"
        ) from err

    return IEPParseResponse(
        goals=parsed.get("goals", []),
        accommodations=parsed.get("accommodations", []),
        disability_categories=parsed.get("disability_categories", []),
        recommended_functioning_level=parsed.get("recommended_functioning_level", "SUPPORTED"),
        summary=parsed.get("summary", "IEP document parsed successfully"),
        model=result["model"],
    )


class EligibilitySuggestRequest(BaseModel):
    referral_reason: str = ""
    assessment_areas: list = []
    observations: str = ""
    parent_input: str = ""


@router.post("/eligibility-suggest")
async def eligibility_suggest_gone(_request: EligibilitySuggestRequest):
    """RETIRED (ADR 0009 §7). The AI eligibility suggestion returned
    `eligible_likely` + IDEA disability categories + a confidence score — a
    de-facto autonomous eligibility recommendation built on an insufficient
    evidence set. Eligibility and diagnosis are reserved for the qualified
    team and the legally authorized parent. Use
    POST /api/ai/evaluation-evidence-summary for the safe evidence support."""
    raise HTTPException(
        status_code=410,
        detail={
            "error": "gone",
            "message": (
                "AI eligibility suggestion is retired: eligibility, disability "
                "categories, and diagnosis are qualified-team decisions. Use "
                "/api/ai/evaluation-evidence-summary for neutral evidence support."
            ),
            "replacement": "/api/ai/evaluation-evidence-summary",
        },
    )


class EvaluationEvidenceSummaryRequest(BaseModel):
    referral_reason: str = ""
    assessment_areas: list = []
    observations: str = ""
    parent_input: str = ""
    tenant_id: str | None = None


class EvaluationEvidenceSummaryResponse(BaseModel):
    """The SAFE evaluation-support shape (ADR 0009 §7): structurally incapable
    of carrying eligibility, likely categories, probabilities, diagnoses, or
    placement recommendations — no such fields exist."""

    evidence_summary: str
    missing_assessment_areas: list
    contradictions: list
    exclusionary_factor_checks_incomplete: list
    questions_for_team: list
    evidence_matrix: list
    parent_summary: str
    model: str


# Deterministic output guard: the summary must never smuggle an eligibility
# determination or category label through narrative text. If the model tries,
# the response is REFUSED (fail closed), never partially served.
_FORBIDDEN_ELIGIBILITY_RE = re.compile(
    r"\b("
    r"eligib(?:le|ility)\s+(?:is|was|likely|unlikely|determin|recommend)"
    r"|(?:is|not|likely|probably)\s+eligible"
    r"|meets?\s+(?:the\s+)?criteria\s+for"
    r"|qualif(?:ies|y)\s+(?:for|under)"
    r"|diagnos(?:is|ed|tic)\s+of"
    r"|specific\s+learning\s+disability"
    r"|other\s+health\s+impairment"
    r"|emotional\s+disturbance"
    r"|intellectual\s+disability"
    r"|traumatic\s+brain\s+injury"
    r"|recommend(?:ed|s)?\s+placement"
    r")\b",
    re.IGNORECASE,
)


def _assert_no_eligibility_language(*texts: str) -> None:
    for t in texts:
        if t and _FORBIDDEN_ELIGIBILITY_RE.search(t):
            logger.error(
                "evaluation-evidence-summary guard tripped: eligibility/diagnosis language in output"
            )
            raise HTTPException(
                status_code=502,
                detail="AI output contained eligibility/diagnosis language and was refused (safety guard)",
            )


@router.post("/evaluation-evidence-summary", response_model=EvaluationEvidenceSummaryResponse)
async def evaluation_evidence_summary(request: EvaluationEvidenceSummaryRequest):
    """
    Neutral evidence support for a formal evaluation (ADR 0009 §7). May return
    ONLY: an evidence summary, missing assessment areas, contradictions,
    incomplete exclusionary-factor checks, questions for the team, a draft
    evidence matrix, and a parent-facing plain-language summary. It must NEVER
    return eligible/not-eligible, a likely disability category, a probability,
    a diagnosis, or a placement — the response model has no such fields and a
    deterministic guard refuses narrative leakage.
    """
    system_prompt = """You are an evidence organizer supporting a special-education
evaluation TEAM. You never determine eligibility, never name or suggest a
disability category, never diagnose, never estimate probabilities, and never
recommend placement — those are decisions reserved for the qualified team and
the legally authorized parent. You only organize what is present, what is
missing, and what conflicts.

Return ONLY valid JSON with this exact shape:
{
  "evidence_summary": "3-6 neutral sentences describing what the submitted evidence shows, citing which source each statement comes from. No eligibility or category language.",
  "missing_assessment_areas": ["assessment areas with no or thin evidence"],
  "contradictions": ["places where two sources conflict, stated neutrally with both sides"],
  "exclusionary_factor_checks_incomplete": ["exclusionary factors (lack of instruction, limited English proficiency, environmental/cultural/economic factors, vision/hearing screening) not yet documented"],
  "questions_for_team": ["specific questions the team should resolve"],
  "evidence_matrix": [{"area": "assessment area", "sources": ["source names"], "coverage": "documented" | "partial" | "missing"}],
  "parent_summary": "2-4 plain-language sentences for the parent describing what information has been gathered and what happens next. No eligibility or category language."
}

If evidence is thin, say so in missing_assessment_areas — do not fill gaps with
inference. Do not invent findings that are not in the input.
"""

    areas_str = json.dumps(request.assessment_areas, ensure_ascii=False)[:4000]
    user_prompt = f"""Evaluation referral reason:
{request.referral_reason or "(none provided)"}

Assessment areas (JSON):
{areas_str}

Teacher observations:
{(request.observations or "(none provided)")[:3000]}

Parent input:
{(request.parent_input or "(none provided)")[:2000]}
"""

    try:
        result = await generate_completion(
            system_prompt=system_prompt,
            user_prompt=user_prompt,
            max_tokens=1100,
            tenant_id=request.tenant_id,
        )
    except Exception as e:
        logger.error("Evaluation evidence summary LLM error: %s", e)
        raise HTTPException(
            status_code=502, detail="AI service unavailable for evaluation evidence summary"
        ) from e

    raw = result["content"].strip()
    if raw.startswith("```"):
        raw = raw.split("\n", 1)[1] if "\n" in raw else raw[3:]
        if raw.endswith("```"):
            raw = raw[:-3]

    try:
        parsed = json.loads(raw)
    except json.JSONDecodeError as err:
        logger.error(
            "Failed to parse evidence-summary JSON",
            extra={"raw_sha256": content_digest(raw), "raw_bytes": len(raw)},
        )
        raise HTTPException(
            status_code=502, detail="AI returned invalid JSON for evaluation evidence summary"
        ) from err

    def str_list(key: str) -> list:
        val = parsed.get(key) or []
        if not isinstance(val, list):
            return []
        return [str(v) for v in val if isinstance(v, (str, int))]

    matrix = parsed.get("evidence_matrix") or []
    if not isinstance(matrix, list):
        matrix = []
    matrix = [m for m in matrix if isinstance(m, dict)]

    evidence_summary = str(parsed.get("evidence_summary", ""))
    parent_summary = str(parsed.get("parent_summary", ""))
    contradictions = str_list("contradictions")
    questions = str_list("questions_for_team")

    # Fail-closed guard: refuse any output that smuggles eligibility/diagnosis
    # language through the narrative fields.
    _assert_no_eligibility_language(evidence_summary, parent_summary, *contradictions, *questions)

    return EvaluationEvidenceSummaryResponse(
        evidence_summary=evidence_summary,
        missing_assessment_areas=str_list("missing_assessment_areas"),
        contradictions=contradictions,
        exclusionary_factor_checks_incomplete=str_list("exclusionary_factor_checks_incomplete"),
        questions_for_team=questions,
        evidence_matrix=matrix,
        parent_summary=parent_summary,
        model=result["model"],
    )


class DraftGoalRequest(BaseModel):
    concern: str
    domain: str = "academic"
    grade_level: str | None = None
    sub_domain: str | None = None
    tenant_id: str | None = None


class DraftGoalResponse(BaseModel):
    goal_text: str
    domain: str
    sub_domain: str | None
    baseline: str
    target_criteria: str
    measurable_criteria: str
    model: str


@router.post("/draft-goal", response_model=DraftGoalResponse)
async def draft_iep_goal(req: DraftGoalRequest):
    """Turn a short concern statement into a SMART annual IEP goal.

    Used by the IEP authoring editor when a teacher clicks
    "AI draft this goal". The AI never overwrites teacher edits — the UI
    only fills empty fields with the response.
    """
    concern = (req.concern or "").strip()
    if len(concern) < 5:
        raise HTTPException(status_code=400, detail="Concern statement is too short")

    domain = (req.domain or "academic").strip().lower()
    grade = (req.grade_level or "unspecified").strip()
    sub_domain = (req.sub_domain or "").strip() or None

    system_prompt = """You write SMART annual IEP goals for special education teams.

Return ONE goal as JSON with these exact fields:
{
  "goal_text": "Specific, measurable, achievable, relevant, time-bound (1 year) goal sentence.",
  "domain": "math|ela|speech|behavior|motor|social|life_skills|executive_function|adaptive",
  "sub_domain": "optional — for motor goals: locomotor|object_control|balance|midline_crossing|heavy_work|vestibular|fine_motor|handwriting_prep|adapted_pe",
  "baseline": "1 sentence describing current performance level (concrete observation).",
  "target_criteria": "1 sentence describing the success criterion (e.g. '4 of 5 trials across 3 sessions').",
  "measurable_criteria": "How progress is measured (data collection method)."
}

Rules:
- Goal must be observable & measurable — no vague verbs ("will understand"). Prefer "will demonstrate", "will produce", "will complete".
- Always include a measurable criterion (% accuracy, # of trials, frequency, duration).
- Stay age/grade-appropriate.
- Return ONLY the JSON object, no markdown."""

    user_prompt = (
        f"Concern: {concern}\n"
        f"Domain: {domain}\n"
        f"Grade level: {grade}\n"
        f"Sub-domain (optional): {sub_domain or 'none'}\n\n"
        "Draft one SMART annual goal."
    )

    try:
        result = await generate_completion(
            system_prompt=system_prompt,
            user_prompt=user_prompt,
            max_tokens=600,
            tenant_id=req.tenant_id,
        )
    except Exception as e:
        logger.error("Goal drafter LLM error: %s", e)
        raise HTTPException(
            status_code=502, detail="AI service unavailable for goal drafting"
        ) from e

    raw = result["content"].strip()
    if raw.startswith("```"):
        raw = raw.split("\n", 1)[1] if "\n" in raw else raw[3:]
        if raw.endswith("```"):
            raw = raw[:-3]

    try:
        parsed = json.loads(raw)
    except json.JSONDecodeError as err:
        logger.error(
            "Failed to parse goal JSON",
            extra={"raw_sha256": content_digest(raw), "raw_bytes": len(raw)},
        )
        raise HTTPException(
            status_code=502, detail="AI returned invalid JSON for goal drafting"
        ) from err

    if not isinstance(parsed, dict):
        raise HTTPException(status_code=502, detail="AI returned invalid shape for goal drafting")

    return DraftGoalResponse(
        goal_text=str(parsed.get("goal_text") or "").strip(),
        domain=str(parsed.get("domain") or domain).strip(),
        sub_domain=(str(parsed["sub_domain"]).strip() if parsed.get("sub_domain") else None),
        baseline=str(parsed.get("baseline") or "").strip(),
        target_criteria=str(parsed.get("target_criteria") or "").strip(),
        measurable_criteria=str(parsed.get("measurable_criteria") or "").strip(),
        model=result["model"],
    )


# ── Sprint 6 — Baseline → IEP draft ─────────────────────────────────


class IEPDraftRequest(BaseModel):
    parent_assessment: dict | None = None
    """The full parent assessment payload (same shape as the baseline
    request) — strengths, challenges, functioning level, diagnoses.
    Optional since ADR 0010: snapshot-contract callers send `snapshot`
    instead. The handler rejects requests carrying neither."""
    learning_profile: dict | None = None
    """Derived profile from the completed adaptive baseline:
    thetaPlacement, modalityFit, processingSpeedMs, frustrationRate,
    frustrationTolerance, attentionRunLength. None when the learner
    has no completed baseline yet — the drafter still produces a draft
    but flags the missing input in risks[]."""
    domain_scores: dict | None = None
    """Per-subject correctness from the baseline attempt."""
    iep: dict | None = None
    """Existing IEP (disability categories, accommodations on file) when
    this is a re-draft after an updated baseline. None for fresh
    drafts."""
    learner_id: str | None = None
    """Logged in the audit row only — not part of the prompt."""
    snapshot: dict | None = None
    """ADR 0010 — the immutable EvidenceSnapshotPayload from the web BFF.
    When present it supersedes the legacy fields: the prompt is built from
    the frozen snapshot so the draft is replayable against exactly what the
    team reviewed."""
    prompt_version: str | None = None
    """Caller-pinned prompt version (recorded; the registry version is used
    when unset)."""
    tenant_id: str | None = None
    """Enables the per-tenant budget cap + tenant-scoped audit."""


class IEPDraftResponse(BaseModel):
    draft: dict
    model: str
    prompt_tokens: int
    completion_tokens: int
    promptVersion: str = ""


#: Output a whole IEP draft needs (see the bound check in the route).
IEP_DRAFT_OUTPUT_TOKENS = 3500
IEP_DRAFT_MAX_OUTPUT_TOKENS_ENV = "AI_IEP_DRAFT_MAX_OUTPUT_TOKENS"
IEP_DRAFT_PROMPT_BUDGET_BYTES_ENV = "AI_IEP_DRAFT_PROMPT_BUDGET_BYTES"


def _validate_iep_draft_text(text: str) -> tuple[Any, list[str]]:
    """The draft contract as a routing response validator (text in, payload
    or issues out) — the same ``validate_iep_draft`` the route applies."""
    raw = (text or "").strip()
    if raw.startswith("```"):
        raw = raw.split("\n", 1)[1] if "\n" in raw else raw[3:]
        if raw.endswith("```"):
            raw = raw[:-3]
    try:
        parsed = json.loads(raw)
    except json.JSONDecodeError:
        return None, ["not valid JSON"]
    if not isinstance(parsed, dict):
        return None, ["not a JSON object"]
    payload, errors = validate_iep_draft(parsed)
    return (payload.model_dump(exclude_none=True) if payload is not None else None), list(errors or [])


@router.post("/iep/draft", response_model=IEPDraftResponse)
async def draft_iep_from_baseline(req: IEPDraftRequest):
    """Generate a draft IEP from the baseline + parent assessment.

    Sprint 6 — the response is decision-SUPPORT only. The
    assessment-svc persists the result with `status = "ai_draft"` and
    surfaces it in the teacher / parent review queue. The IEP is never
    activated without human sign-off.
    """
    if req.snapshot is None and req.parent_assessment is None:
        raise HTTPException(
            status_code=422,
            detail="either snapshot (ADR 0010 contract) or parent_assessment (legacy) is required",
        )

    # AI_MOCK short-circuit: return a deterministic, schema-valid draft without
    # an outbound LLM call. Used by the local IEP full-loop compose stack and
    # the offline integration smoke gate so they never depend on live model
    # credentials or spend. Dev/test ONLY: main.assert_no_mock_provider_in_
    # production refuses the boot, and this request-time check is the
    # belt-and-braces for an env var flipped after boot.
    is_prod = os.environ.get("NODE_ENV") == "production" or os.environ.get("ENV") == "production"
    keyless_optout = os.environ.get("AIVO_ALLOW_KEYLESS_AI", "").strip().lower() in {"1", "true"}
    if os.environ.get("AI_MOCK") == "1" and (not is_prod or keyless_optout):
        mock = IepDraftPayload(
            summary=(
                "Mock IEP draft generated by AI_MOCK for smoke/local use. "
                "Decision-support only; not for clinical use."
            ),
            goals=[
                IepDraftGoal(
                    domain="ela",
                    goalText="Improve reading fluency to grade-level benchmark over the IEP period.",
                    baseline="Below benchmark on baseline ELA items.",
                    targetCriteria="80% accuracy across 3 consecutive probes.",
                    measurableCriteria="Weekly oral reading fluency probes.",
                ),
                IepDraftGoal(
                    domain="math",
                    goalText="Sustain demonstrated math strength while building problem-solving stamina.",
                    baseline="Above benchmark on baseline math items.",
                    targetCriteria="Maintain ≥80% on enrichment probes.",
                    measurableCriteria="Biweekly enrichment probes.",
                ),
                IepDraftGoal(
                    domain="executive_function",
                    goalText="Use a visual checklist to initiate and complete multi-step tasks independently.",
                    baseline="Requires adult prompting to initiate tasks.",
                    targetCriteria="Independent initiation on 4/5 tasks.",
                    measurableCriteria="Daily task-initiation log.",
                ),
            ],
            accommodations=[
                IepDraftAccommodation(
                    type="presentation",
                    description="Provide visual supports alongside text instructions.",
                    rationale="Leverages identified visual strength.",
                ),
            ],
            risks=["Mock draft — AI_MOCK is enabled; do not use for real planning."],
        )
        return IEPDraftResponse(
            draft=mock.model_dump(exclude_none=True),
            model="mock-iep-drafter",
            prompt_tokens=0,
            completion_tokens=0,
            promptVersion=req.prompt_version or prompt_version("iep_draft"),
        )

    # Prompt-injection screen over caller-supplied free text (parent-reported
    # strings and snapshot narratives are interpolated into the prompt).
    free_text = json.dumps(req.snapshot or req.parent_assessment or {}, ensure_ascii=False)
    injection_hits = detect_prompt_injection(free_text[:20000])
    if injection_hits:
        raise HTTPException(
            status_code=422,
            detail={
                "message": "input flagged by the prompt-injection screen",
                "markers": injection_hits[:5],
            },
        )

    pv = req.prompt_version or prompt_version("iep_draft")
    if req.snapshot:
        system_prompt, user_prompt = build_iep_draft_prompt_from_snapshot(req.snapshot)
    else:
        system_prompt, user_prompt = build_iep_draft_prompt(
            parent_assessment=req.parent_assessment or {},
            learning_profile=req.learning_profile,
            domain_scores=req.domain_scores,
            iep_context=req.iep,
        )

    timeout_s = max(5.0, float(os.environ.get("AI_IEP_DRAFT_TIMEOUT_MS", "60000")) / 1000.0)

    # A whole draft (3-24 goals, accommodations, services, summary) needs
    # IEP_DRAFT_OUTPUT_TOKENS of output by design. The owned plane admits
    # PLANE_MAX_OUTPUT_TOKENS at its default limits, so at those limits this
    # use is NOT servable — and asking anyway only made every deployment
    # refuse in turn and the route report a generic failure with the plane
    # up. Say so before any model call, with its own code; a deployment whose
    # gateway has been QUALIFIED for IEP drafting raises the twin bounds in
    # the same reviewed change (plane_limits.qualified_bound).
    output_bound = qualified_bound(
        IEP_DRAFT_MAX_OUTPUT_TOKENS_ENV, PLANE_MAX_OUTPUT_TOKENS, ceiling=65_536
    )
    if output_bound < IEP_DRAFT_OUTPUT_TOKENS:
        raise HTTPException(
            status_code=503,
            detail={
                "error": {
                    "code": "owned-plane-output-exceeded",
                    "message": (
                        "An IEP draft needs more output than AIVO's own models are "
                        "configured to produce. Nothing was sent to any model."
                    ),
                    "retryable": False,
                    "details": {
                        "useCase": "iep_draft",
                        "requiredOutputTokens": IEP_DRAFT_OUTPUT_TOKENS,
                        "outputTokenBound": output_bound,
                    },
                }
            },
        )
    prompt_budget = qualified_bound(
        IEP_DRAFT_PROMPT_BUDGET_BYTES_ENV, PLANE_PROMPT_BUDGET_BYTES, ceiling=1_000_000
    )
    # Declared as an IEP advisory use: advanced pool when dual-model routing
    # serves it, never downgraded, never a hosted provider.
    draft_routing = routing_signals.for_iep_advisory(
        learner_id=str(req.learner_id) if req.learner_id else None,
        response_validator=_validate_iep_draft_text,
    )

    async def _draft_completion(prompt: str, temperature: float) -> dict:
        require_plane_admissible(
            use_case="iep_draft",
            system_prompt=system_prompt,
            user_prompt=prompt,
            prompt_budget_bytes=prompt_budget,
        )
        return await asyncio.wait_for(
            generate_completion(
                system_prompt=system_prompt,
                user_prompt=prompt,
                max_tokens=IEP_DRAFT_OUTPUT_TOKENS,
                temperature=temperature,
                tenant_id=req.tenant_id,
                response_format={"type": "json_object"},
                routing=draft_routing,
                hosted_allowed=False,
            ),
            timeout=timeout_s,
        )

    try:
        result = await _draft_completion(user_prompt, 0.5)
    except BudgetExceeded as e:
        raise HTTPException(status_code=429, detail=quota_exhausted_envelope(e)) from e
    except TimeoutError as e:
        raise HTTPException(
            status_code=504, detail=f"IEP draft timed out after {timeout_s:.0f}s"
        ) from e
    except (OwnedPlaneRequestTooLarge, HighImpactReviewQueued, SelfHostedUnavailable) as e:
        # Each keeps its own code: too large for the plane, queued for a
        # human, or no owned deployment available.
        raise HTTPException(status_code=503, detail={"error": e.envelope()}) from e
    except Exception as e:
        raise HTTPException(status_code=503, detail=f"LLM IEP draft failed: {e!s}") from e

    raw = (result.get("content") or "").strip()
    if raw.startswith("```"):
        raw = raw.split("\n", 1)[1] if "\n" in raw else raw[3:]
        if raw.endswith("```"):
            raw = raw[:-3]
    try:
        parsed = json.loads(raw)
    except json.JSONDecodeError as err:
        logger.error("iep draft failed to parse JSON: %s", raw[:300])
        raise HTTPException(
            status_code=502, detail="AI returned invalid JSON for IEP draft"
        ) from err
    if not isinstance(parsed, dict):
        raise HTTPException(status_code=502, detail="AI returned non-object for IEP draft")

    payload, errors = validate_iep_draft(parsed)
    if payload is None:
        logger.warning("iep draft validation failed: %s", errors[:5])
        # One repair retry — feed the errors back to the LLM.
        repair = (
            "\n\n## REPAIR REQUEST\nYour previous output failed validation. "
            "Fix every error below and return a corrected JSON object.\n\n"
            + "\n".join(f"- {e}" for e in errors[:20])
        )
        try:
            result = await _draft_completion(user_prompt + repair, 0.4)
            raw = (result.get("content") or "").strip()
            if raw.startswith("```"):
                raw = raw.split("\n", 1)[1] if "\n" in raw else raw[3:]
                if raw.endswith("```"):
                    raw = raw[:-3]
            parsed = json.loads(raw)
            payload, errors = validate_iep_draft(parsed)
        except Exception as e:
            logger.warning("iep draft repair retry failed: %s", e)

    if payload is None:
        raise HTTPException(
            status_code=502,
            detail={"message": "AI IEP draft failed validation", "errors": errors[:10]},
        )

    # Sprint 4 reuse — responsible-AI evaluation on the synthesised draft.
    # Warn-mode so the team still sees a draft even if the evaluator
    # flags something; verdict lands in the response for the route layer
    # to persist alongside the draft.
    rai_result = await evaluate_responsible_ai(
        learner_id=str(req.learner_id or ""),
        context_type="recommendation",
        input_summary="baseline → IEP draft",
        output=payload.model_dump(exclude_none=True),
        learner_profile_summary={
            "functioningLevel": (req.parent_assessment or {}).get("functioningLevel"),
            "accommodations": [],
        },
        policy_mode="block",
    )

    draft_dict = payload.model_dump(exclude_none=True)
    if rai_result:
        draft_dict["_responsibleAi"] = rai_result

    await emit_ai_audit(
        event_type="AI_IEP_DRAFT_GENERATED",
        tenant_id=req.tenant_id,
        learner_id=req.learner_id,
        resource_type="iep_draft",
        details={
            "model": result.get("model", "unknown"),
            "promptVersion": pv,
            "snapshotContract": bool(req.snapshot),
            "promptTokens": result.get("prompt_tokens", 0),
            "completionTokens": result.get("completion_tokens", 0),
        },
    )

    return IEPDraftResponse(
        draft=draft_dict,
        model=result.get("model", "unknown"),
        prompt_tokens=result.get("prompt_tokens", 0),
        completion_tokens=result.get("completion_tokens", 0),
        promptVersion=pv,
    )
