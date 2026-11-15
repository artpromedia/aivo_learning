"""Stateless IEP Agent model turn.

POST /api/ai/iep-agent/turn — the ONLY IEP Agent surface this service
exposes. services/iep-svc owns the agent session, the tools, citations, and
every read/write against the IEP record; this route owns exactly one model
call per request: purpose-scoped extracts in, a structured, UNVALIDATED
proposal out. No session id is accepted, nothing is written to a database
here, and no evidence content or answer text is ever logged or persisted —
only ids, counts, model/mode/audience labels, and durations. iep-svc runs
the citation gate and the dispositive-language gate on the result before
anything is rendered or stored; this route enforces neither.
"""
from __future__ import annotations

import asyncio
import hmac
import json
import logging
import os
import time

from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import ValidationError

from ..audit import emit_ai_audit
from ..contracts.iep_agent import ModelTurnRequest, ModelTurnResult, ModelTurnResultCore
from ..internal_secret import internal_sender_secret
from ..prompts.iep_agent_turn import build_iep_agent_turn_prompt, build_repair_addendum
from ..prompts.versions import prompt_version
from ..routing.errors import HighImpactReviewQueued, SelfHostedUnavailable
from ..routing.signals import for_iep_advisory
from ..services.budget_caps import BudgetExceeded, quota_exhausted_envelope
from ..services.llm_gateway import generate_completion
from ..services.plane_limits import (
    PLANE_MAX_OUTPUT_TOKENS,
    PLANE_PROMPT_BUDGET_BYTES,
    OwnedPlaneRequestTooLarge,
    qualified_bound,
    require_plane_admissible,
)
from ..services.responsible_ai_client import evaluate as evaluate_responsible_ai

logger = logging.getLogger("ai-svc.iep_agent")

# Same internal-auth contract as the sibling routers (routes/generate.py's
# /api/ai/iep/draft, routes/tutor_agent.py): the caller is iep-svc,
# presenting the shared INTERNAL_AI_TOKEN via X-Internal-Auth. These turns
# carry IEP evidence and burn LLM budget, so the route must not be
# reachable without a credential even from inside the cluster.
# The public dev default in local development only; production and staging
# refuse to boot without INTERNAL_AI_TOKEN (X9).
_INTERNAL_TOKEN = internal_sender_secret("INTERNAL_AI_TOKEN") or None
if _INTERNAL_TOKEN is None:
    raise RuntimeError(
        "INTERNAL_AI_TOKEN must be set in production (shared with iep-svc)."
    )


async def _require_internal(
    x_internal_auth: str | None = Header(default=None, alias="X-Internal-Auth"),
) -> None:
    if x_internal_auth is None or _INTERNAL_TOKEN is None or not hmac.compare_digest(
        x_internal_auth.encode("utf-8"), _INTERNAL_TOKEN.encode("utf-8")
    ):
        raise HTTPException(status_code=401, detail="Invalid internal auth token")


router = APIRouter(
    prefix="/api/ai/iep-agent",
    tags=["iep-agent"],
    dependencies=[Depends(_require_internal)],
)

# Output cap = what the owned plane admits. This route used to ask for 3,500
# output tokens; model-serving-svc admits at most 1,024 at its default limits
# (production sets no override), so every AIVO model refused the turn and the
# route answered 503 with the plane up. A turn's reply is ONE task-sized
# ModelTurnResult — a section, a goal, a progress summary — and is held to
# the plane's ceiling; raising that ceiling is a gateway qualification
# decision, never something a caller can ask for.
#
# Both bounds follow a QUALIFIED gateway profile and nothing else: the
# defaults are the plane's defaults, and a deployment whose gateway has been
# qualified at higher limits for IEP advisory sets these twins in the same
# reviewed change (plane_limits.qualified_bound). The ceilings are the
# gateway's own hard ceilings (request_controls.LIMIT_CEILINGS).
MAX_OUTPUT_TOKENS_ENV = "AI_IEP_AGENT_MAX_OUTPUT_TOKENS"
PROMPT_BUDGET_BYTES_ENV = "AI_IEP_AGENT_PROMPT_BUDGET_BYTES"


def _max_output_tokens() -> int:
    return qualified_bound(MAX_OUTPUT_TOKENS_ENV, PLANE_MAX_OUTPUT_TOKENS, ceiling=65_536)


def _prompt_budget_bytes() -> int:
    return qualified_bound(PROMPT_BUDGET_BYTES_ENV, PLANE_PROMPT_BUDGET_BYTES, ceiling=1_000_000)


# The caller's remaining time budget for this turn, in milliseconds. iep-svc
# aborts its request when its own deadline passes; without this header the
# route would keep generating (and billing) for a caller that already fell
# back. The turn — both attempts — runs inside the smaller of this budget
# (less a margin to answer in) and the route's own ceiling.
DEADLINE_HEADER = "X-Aivo-Deadline-Ms"
_DEADLINE_MARGIN_S = 0.5
_REPAIR_MIN_REMAINING_S = 2.0


def _turn_ceiling_s() -> float:
    """The route's own ceiling for one turn (both attempts), seconds."""
    try:
        return max(1.0, float(os.environ.get("AI_IEP_AGENT_TURN_TIMEOUT_MS", "30000")) / 1000.0)
    except ValueError:
        return 30.0


def _turn_budget_s(deadline_ms: str | None) -> float:
    ceiling = _turn_ceiling_s()
    if not deadline_ms:
        return ceiling
    try:
        caller = float(deadline_ms) / 1000.0 - _DEADLINE_MARGIN_S
    except ValueError:
        return ceiling
    return max(0.0, min(ceiling, caller))


def _unavailable(code: str, message: str, *, retryable: bool, details: dict | None = None) -> dict:
    """A 503 body that says WHY the turn was not served. The caller records
    the code; it never has to guess between an outage, a refusal by policy
    and a request the plane cannot take."""
    return {"error": {"code": code, "message": message, "retryable": retryable, "details": details or {}}}


# Stamped into `deploymentId` when the routing receipt carried none (hosted
# completions with AIVO_DEPLOYMENT_ID unset). Loud on purpose — matches
# prompt_version()'s "unversioned" sentinel rather than a silent empty
# string against a field that requires minLength 1.
_DEPLOYMENT_ID_UNSET = "deployment-id-unset"


def _strip_code_fence(raw: str) -> str:
    raw = raw.strip()
    if raw.startswith("```"):
        raw = raw.split("\n", 1)[1] if "\n" in raw else raw[3:]
        if raw.endswith("```"):
            raw = raw[:-3]
    return raw.strip()


def _validation_issues(exc: ValidationError) -> list[str]:
    return [f"{'.'.join(str(p) for p in err['loc'])}: {err['msg']}" for err in exc.errors()]


def _parse_result(raw_content: str | None) -> tuple[ModelTurnResultCore | None, list[str]]:
    """Parse + pydantic-validate one completion against the model-facing
    subset of the contract (everything except the serving identity fields
    this route stamps itself). Never raises — issues are returned for the
    repair retry / 502 envelope."""
    raw = _strip_code_fence(raw_content or "")
    try:
        parsed = json.loads(raw)
    except json.JSONDecodeError as e:
        return None, [f"response was not valid JSON: {e}"]
    if not isinstance(parsed, dict):
        return None, ["response was valid JSON but not a JSON object"]
    try:
        return ModelTurnResultCore.model_validate(parsed), []
    except ValidationError as e:
        return None, _validation_issues(e)


def _stamp_serving_identity(
    core: ModelTurnResultCore, *, completion: dict, request: ModelTurnRequest
) -> ModelTurnResult:
    """Bind the validated model output to the serving identity the routing
    receipt actually attributed. The model is never trusted to self-report
    its own model / version / deployment — this route always overwrites
    those fields from what the gateway actually served."""
    self_hosted = bool(completion.get("self_hosted"))
    served_model = str(completion.get("model") or request.envelope.model)
    # A self-hosted claim is only as good as the artifact identity behind
    # it — use the gateway's own artifact digest as the "version" when one
    # was attributed; a hosted completion has no separate version concept
    # beyond the fully-qualified model id itself, so reuse it rather than
    # fabricate one.
    model_version = (
        str(completion["artifact_digest"])
        if self_hosted and completion.get("artifact_digest")
        else served_model
    )
    deployment_id = str(
        completion.get("deployment_id")
        or os.environ.get("AIVO_DEPLOYMENT_ID")
        or _DEPLOYMENT_ID_UNSET
    )
    return ModelTurnResult(
        **core.model_dump(),
        model=served_model,
        modelVersion=model_version,
        promptVersion=prompt_version("iep_agent_turn"),
        deploymentId=deployment_id,
        hostingMode="self_hosted" if self_hosted else "hosted",
    )


def _invalid_output_envelope(issues: list[str]) -> dict:
    """502-shaped ApiErrorEnvelope for an unrecoverable turn.

    `iep-agent-invalid-output` is a route-specific code — it is deliberately
    NOT added to error_envelopes.API_ERROR_CODES, which is the frozen,
    parity-tested vocabulary for @aivo/aivo-intelligence-contracts'
    ApiErrorEnvelope. This dict matches that contract's WIRE SHAPE
    (`{"error": {code, message, retryable, details}}`) so it still passes
    through install_error_envelope_handlers unchanged (a dict `detail` is
    forwarded as-is), without extending a vocabulary this route does not
    own. iep-svc treats this response as: fall back to deterministic mode.
    """
    return {
        "error": {
            "code": "iep-agent-invalid-output",
            "message": "the model turn did not produce a valid ModelTurnResult after one repair attempt",
            "retryable": False,
            "details": {"errors": issues[:20]},
        }
    }


@router.post("/turn", response_model=ModelTurnResult)
async def iep_agent_turn(
    request: ModelTurnRequest,
    deadline_ms: str | None = Header(default=None, alias=DEADLINE_HEADER),
) -> ModelTurnResult:
    started = time.perf_counter()
    tenant_id = request.envelope.tenantId
    system_prompt, user_prompt = build_iep_agent_turn_prompt(request)
    budget_s = _turn_budget_s(deadline_ms)

    def _remaining() -> float:
        return budget_s - (time.perf_counter() - started)

    # Deliberate routing: this is an IEP advisory turn, declared as such —
    # advanced pool when dual-model routing serves it, never a hosted
    # fallback, never a downgrade (routing/signals.py#for_iep_advisory).
    routing = for_iep_advisory(
        learner_id=request.envelope.learnerId,
        response_validator=_parse_result,
    )

    async def _call(prompt: str) -> dict:
        remaining = _remaining()
        if remaining <= 0:
            raise TimeoutError
        # Refuse before any model call what the owned plane cannot admit.
        require_plane_admissible(
            use_case="iep_agent_turn",
            system_prompt=system_prompt,
            user_prompt=prompt,
            prompt_budget_bytes=_prompt_budget_bytes(),
        )
        # wait_for cancels the in-flight completion when the budget runs out:
        # no work continues for a caller that has already fallen back.
        return await asyncio.wait_for(
            generate_completion(
                system_prompt=system_prompt,
                user_prompt=prompt,
                max_tokens=_max_output_tokens(),
                temperature=0.3,
                tenant_id=tenant_id,
                response_format={"type": "json_object"},
                prompt_version=prompt_version("iep_agent_turn"),
                routing=routing,
                # Protected IEP content never leaves for a third-party
                # provider, whatever the operator's fallback flag says.
                hosted_allowed=False,
            ),
            timeout=remaining,
        )

    def _translate(e: Exception, *, stage: str) -> HTTPException:
        """One place that turns a failed model call into the HTTP answer —
        each cause keeps its own code; nothing is flattened into "failed"."""
        if isinstance(e, BudgetExceeded):
            return HTTPException(status_code=429, detail=quota_exhausted_envelope(e))
        if isinstance(e, OwnedPlaneRequestTooLarge):
            logger.warning(
                "iep_agent_turn: not admissible by the owned plane mode=%s audience=%s stage=%s prompt_bytes=%d",
                request.mode, request.audience, stage, e.prompt_bytes,
            )
            return HTTPException(status_code=503, detail={"error": e.envelope()})
        if isinstance(e, HighImpactReviewQueued):
            return HTTPException(status_code=503, detail={"error": e.envelope()})
        if isinstance(e, SelfHostedUnavailable):
            return HTTPException(status_code=503, detail={"error": e.envelope()})
        if isinstance(e, TimeoutError):
            return HTTPException(
                status_code=504,
                detail=_unavailable(
                    "deadline-exceeded",
                    "The IEP Agent model turn did not finish inside the caller's time budget.",
                    retryable=True,
                    details={"stage": stage, "budgetMs": round(budget_s * 1000)},
                ),
            )
        logger.warning(
            "iep_agent_turn: model call failed mode=%s audience=%s stage=%s reason=%s",
            request.mode, request.audience, stage, type(e).__name__,
        )
        return HTTPException(
            status_code=503,
            detail=_unavailable(
                "dependency-unavailable",
                f"IEP Agent model turn failed: {type(e).__name__}",
                retryable=True,
                details={"stage": stage},
            ),
        )

    try:
        completion = await _call(user_prompt)
    except Exception as e:
        raise _translate(e, stage="first_attempt") from e

    core, issues = _parse_result(completion.get("content"))
    repaired = False

    # ONE repair retry, feeding the validation issues back — never more, and
    # only when there is time left for it to finish.
    if core is None and _remaining() >= _REPAIR_MIN_REMAINING_S:
        repaired = True
        logger.info(
            "iep_agent_turn: invalid output on first attempt, repairing "
            "mode=%s audience=%s issue_count=%d",
            request.mode, request.audience, len(issues),
        )
        try:
            completion = await _call(user_prompt + build_repair_addendum(issues))
        except Exception as e:
            raise _translate(e, stage="repair") from e
        core, issues = _parse_result(completion.get("content"))

    if core is None:
        logger.warning(
            "iep_agent_turn: invalid output mode=%s audience=%s repaired=%s issue_count=%d",
            request.mode, request.audience, repaired, len(issues),
        )
        raise HTTPException(status_code=502, detail=_invalid_output_envelope(issues))

    result = _stamp_serving_identity(core, completion=completion, request=request)

    # Warn-mode responsible-AI screen on the model's OWN output — mirrors
    # /api/ai/iep/draft's post-generation evaluate() call. Fire-and-forget,
    # flag-gated, never blocks the response; a flag only logs.
    rai_result = await evaluate_responsible_ai(
        learner_id=request.envelope.learnerId,
        context_type="iep_agent_turn",
        input_summary=f"mode={request.mode} audience={request.audience}",
        output=result.model_dump(),
        policy_mode="warn",
    )
    if rai_result and not rai_result.get("allowed", True):
        logger.warning(
            "iep_agent_turn: responsible-AI flagged output mode=%s severity=%s",
            request.mode, rai_result.get("severity"),
        )

    duration_ms = round((time.perf_counter() - started) * 1000, 1)
    # Structured log: ids/counts/labels/durations ONLY. Never
    # request.input, never evidence[].content, never answer[].text — the
    # underlying routing receipt already carries the prompt/response as
    # sha256 hashes, never raw text (see services/routing_receipts.py).
    logger.info(
        json.dumps(
            {
                "event": "iep_agent_turn",
                "mode": request.mode,
                "audience": request.audience,
                "action": result.action,
                "model": result.model,
                "hostingMode": result.hostingMode,
                "evidenceCount": len(request.evidence),
                "factCount": len(request.facts),
                "answerSegmentCount": len(result.answer),
                "citedRefCount": sum(len(s.cites) for s in result.answer),
                "refused": result.refusal is not None,
                "proposed": result.proposal is not None,
                "repaired": repaired,
                "durationMs": duration_ms,
            }
        )
    )

    await emit_ai_audit(
        event_type="AI_IEP_AGENT_TURN",
        tenant_id=tenant_id,
        learner_id=request.envelope.learnerId,
        resource_type="iep_agent_turn",
        details={
            "mode": request.mode,
            "audience": request.audience,
            "action": result.action,
            "model": result.model,
            "promptVersion": result.promptVersion,
            "hostingMode": result.hostingMode,
            "evidenceCount": len(request.evidence),
            "factCount": len(request.facts),
            "promptTokens": completion.get("prompt_tokens", 0),
            "completionTokens": completion.get("completion_tokens", 0),
            "refused": result.refusal is not None,
            "durationMs": duration_ms,
        },
    )

    return result
