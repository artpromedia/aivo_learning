"""Bounded Main Brain Monitor evaluation endpoint (/internal/monitor/evaluate).

Internal service-to-service endpoint invoked by ``recommendation-svc``'s
``monitor-agent.ts`` (ADR 0011 Phase 6).

Hard guarantees:
  1. Internal authentication required (``x-service-token`` with
     ``INTERNAL_SERVICE_TOKEN`` or ``X-Internal-Auth`` with ``INTERNAL_AI_TOKEN``).
  2. Strict Pydantic input and output schema validation:
     - Proposal ``learnerId`` and ``tenantId`` must echo the request.
     - ``evidenceIds`` must be a strict subset of ``allowedEvidenceIds``.
     - Causal phrasing and diagnostic/eligibility/placement/target-lowering
       actions are structurally rejected.
  3. Honors ``shadow: true`` with ZERO external side effects (no DB writes, no
     review-queue mutations, no budget charges, no notifications).
  4. Deterministic safe fallback when self-hosted model weights / gateway are
     absent or unavailable, so offline/staging/canary sweeps degrade safely.
"""

from __future__ import annotations

import hmac
import json
import logging
import os
import re
from typing import Any, Literal

from fastapi import APIRouter, Header, HTTPException
from pydantic import BaseModel, ConfigDict, Field, model_validator

from ai_svc.internal_secret import internal_sender_secret
from ai_svc.routing.redaction import extract_text
from ai_svc.services.self_hosted_route import is_aivo_model, self_hosted_models, try_self_hosted

logger = logging.getLogger(__name__)

MonitorFindingType = Literal[
    "corroboration",
    "conflict",
    "priority",
    "explanation",
    "evidence_gap",
    "rebaseline_suggestion",
    "care_team_question",
]

EvidenceSufficiency = Literal["insufficient", "minimal", "adequate", "strong"]

AllowedAudience = Literal[
    "parent",
    "teacher",
    "therapist",
    "caregiver",
    "school_admin",
    "district_aggregate",
]

_TRUTHY = frozenset({"1", "true", "yes", "on"})
_CAUSAL_RE = re.compile(r"\b(caused by|because of the diagnosis|proves that)\b", re.IGNORECASE)
_BANNED_ACTION_RE = re.compile(
    r"\b(diagnos\w*|eligib\w*|placement|lower the (curriculum|target)|remove from)\b",
    re.IGNORECASE,
)
_EMAIL_RE = re.compile(r"[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}", re.IGNORECASE)
_PHONE_RE = re.compile(r"(?:\+?\d[\d\s().-]{7,}\d)")


def _scrub_text(value: str, max_len: int = 2000) -> str:
    cleaned = _EMAIL_RE.sub("[redacted-email]", value)
    cleaned = _PHONE_RE.sub("[redacted-phone]", cleaned)
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    return cleaned[:max_len]


def _is_killed(env: dict[str, str] | None = None) -> bool:
    source = os.environ if env is None else env
    raw = (source.get("AIVO_KILL_MONITOR_AGENTIC_MODE") or "").strip().lower()
    return raw in _TRUTHY


def _require_internal_service_auth(
    x_service_token: str | None,
    x_internal_auth: str | None,
) -> None:
    svc_expected = internal_sender_secret("INTERNAL_SERVICE_TOKEN")
    ai_expected = internal_sender_secret("INTERNAL_AI_TOKEN")

    if (
        x_service_token
        and svc_expected
        and hmac.compare_digest(x_service_token.encode("utf-8"), svc_expected.encode("utf-8"))
    ):
        return

    if (
        x_internal_auth
        and ai_expected
        and hmac.compare_digest(x_internal_auth.encode("utf-8"), ai_expected.encode("utf-8"))
    ):
        return

    raise HTTPException(status_code=401, detail="Invalid internal auth token")


class MonitorOpenFindingInput(BaseModel):
    model_config = ConfigDict(extra="ignore")

    id: str = Field(min_length=1, max_length=128)
    findingType: str = Field(min_length=1, max_length=64)
    subjectKey: str = Field(min_length=1, max_length=128)
    skillId: str | None = Field(default=None, max_length=128)
    confidence: float = Field(ge=0.0, le=1.0)


class MonitorObservationInput(BaseModel):
    model_config = ConfigDict(extra="ignore")

    role: str = Field(min_length=1, max_length=64)
    category: str = Field(min_length=1, max_length=128)
    notes: str = Field(default="", max_length=2000)


class MonitorEvaluateContext(BaseModel):
    model_config = ConfigDict(extra="forbid")

    governedProfile: dict[str, Any] | None = None
    observedSkillStates: dict[str, Any] = Field(default_factory=dict)
    accessPlan: dict[str, Any] | None = None
    activeRelationships: list[dict[str, Any]] = Field(default_factory=list, max_length=50)
    openFindings: list[MonitorOpenFindingInput] = Field(default_factory=list, max_length=100)
    previousRecommendations: list[dict[str, Any]] = Field(default_factory=list, max_length=50)
    observations: list[MonitorObservationInput] = Field(default_factory=list, max_length=50)


class MonitorEvaluateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    shadow: bool = True
    learnerId: str = Field(min_length=1, max_length=128)
    tenantId: str = Field(min_length=1, max_length=128)
    allowedEvidenceIds: list[str] = Field(default_factory=list, max_length=500)
    context: MonitorEvaluateContext
    prompt: str = Field(default="", max_length=32_000)
    promptVersion: str = Field(default="monitor-agent-prompt-v1", max_length=64)
    modelVersion: str = Field(default="monitor-agent-v1", max_length=64)
    responseFormat: Literal["json"] = "json"


def _default_required_audience() -> list[AllowedAudience]:
    # A typed factory: a bare lambda infers list[str], which mypy rejects for
    # a list[AllowedAudience] field.
    return ["parent", "teacher"]


class MonitorAgentProposalModel(BaseModel):
    model_config = ConfigDict(extra="forbid")

    findingType: MonitorFindingType
    learnerId: str = Field(min_length=1, max_length=128)
    tenantId: str = Field(min_length=1, max_length=128)
    schoolId: str | None = None
    subjectKey: str = Field(min_length=1, max_length=128)
    skillId: str | None = None
    evidenceIds: list[str] = Field(min_length=1, max_length=100)
    currentState: str = Field(default="", max_length=256)
    priorState: str = Field(default="", max_length=256)
    trend: str = Field(default="", max_length=64)
    confidence: float = Field(ge=0.0, le=1.0)
    evidenceSufficiency: EvidenceSufficiency
    conflicts: list[str] = Field(default_factory=list, max_length=20)
    possibleContributingFactors: list[str] = Field(default_factory=list, max_length=20)
    explanation: str = Field(min_length=1, max_length=2000)
    proposedAction: str | None = Field(default=None, max_length=500)
    requiredAudience: list[AllowedAudience] = Field(default_factory=_default_required_audience)
    requiredApprovals: list[str] = Field(default_factory=lambda: ["parent"])
    iepRelevant: bool = False
    expiresAt: str | None = None
    modelVersion: str = Field(min_length=1, max_length=64)
    promptVersion: str = Field(min_length=1, max_length=64)
    policyVersion: str = Field(default="monitor-policy-v1", max_length=64)

    @model_validator(mode="after")
    def _enforce_safety_invariants(self) -> MonitorAgentProposalModel:
        if _CAUSAL_RE.search(self.explanation):
            raise ValueError("causal phrasing rejected in monitor proposal explanation")
        if self.proposedAction and _BANNED_ACTION_RE.search(self.proposedAction):
            raise ValueError("out-of-authority proposedAction rejected")
        self.explanation = _scrub_text(self.explanation, 2000)
        if self.proposedAction is not None:
            self.proposedAction = _scrub_text(self.proposedAction, 500)
        self.conflicts = [_scrub_text(c, 300) for c in self.conflicts[:20] if c.strip()]
        self.possibleContributingFactors = [
            _scrub_text(f, 300) for f in self.possibleContributingFactors[:20] if f.strip()
        ]
        return self


class MonitorAgentOutputPayload(BaseModel):
    model_config = ConfigDict(extra="forbid")

    proposals: list[MonitorAgentProposalModel] = Field(default_factory=list)


class MonitorEvaluateResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")

    shadow: bool
    servingMode: Literal["self_hosted_model", "deterministic_fallback", "killed_fallback"]
    sideEffectsCommitted: bool = False
    modelVersion: str
    promptVersion: str
    proposals: list[MonitorAgentProposalModel]
    output: MonitorAgentOutputPayload


def _validate_proposals_for_request(
    raw_proposals: list[dict[str, Any]],
    request: MonitorEvaluateRequest,
) -> list[MonitorAgentProposalModel]:
    allowed = set(request.allowedEvidenceIds)
    validated: list[MonitorAgentProposalModel] = []
    for raw in raw_proposals:
        proposal = MonitorAgentProposalModel.model_validate(raw)
        if proposal.learnerId != request.learnerId:
            raise ValueError("proposal learnerId does not match request learnerId")
        if proposal.tenantId != request.tenantId:
            raise ValueError("proposal tenantId does not match request tenantId")
        for ev_id in proposal.evidenceIds:
            if ev_id not in allowed:
                raise ValueError(f"hallucinated evidenceId {ev_id!r}")
        validated.append(proposal)
    return validated


def _deterministic_safe_proposals(
    request: MonitorEvaluateRequest,
) -> list[MonitorAgentProposalModel]:
    """Synthesize bounded, strictly non-causal proposals when model weights are absent."""
    allowed = set(request.allowedEvidenceIds)
    if not allowed or not request.context.openFindings:
        return []

    proposals: list[MonitorAgentProposalModel] = []
    skill_states = request.context.observedSkillStates or {}
    has_observations = len(request.context.observations) > 0
    has_access_plan = bool(request.context.accessPlan)

    for finding in request.context.openFindings:
        if finding.findingType == "transfer_hypothesis":
            continue
        cited_ids = [finding.id] if finding.id in allowed else [request.allowedEvidenceIds[0]]
        skill_state = (
            skill_states.get(finding.skillId)
            if finding.skillId and isinstance(skill_states, dict)
            else None
        )
        n_obs = int(skill_state.get("n", 0)) if isinstance(skill_state, dict) else 0
        trend = str(skill_state.get("trend", "steady")) if isinstance(skill_state, dict) else "steady"
        barriers = int(skill_state.get("barrier", 0)) if isinstance(skill_state, dict) else 0
        p_val = skill_state.get("p") if isinstance(skill_state, dict) else None

        sufficiency: EvidenceSufficiency = (
            "strong" if n_obs >= 8 else "adequate" if n_obs >= 5 else "minimal"
        )
        factors: list[str] = []
        if barriers > 0:
            factors.append("Recent sessions recorded access-barrier events alongside skill practice.")
        if has_access_plan:
            factors.append("Active learner accommodations are configured and may warrant review.")
        if has_observations:
            factors.append("Recent care-team observations are available for corroboration.")

        mapped_type: MonitorFindingType = (
            "corroboration"
            if (barriers > 0 or has_observations)
            else "priority"
            if finding.findingType in {"sustained_regression", "access_barrier"}
            else "explanation"
        )
        state_summary = (
            f"p={round(float(p_val), 2)}, n={n_obs}, barriers={barriers}"
            if isinstance(p_val, (int, float))
            else f"n={n_obs}, barriers={barriers}"
        )
        explanation = (
            f"Deterministic monitor finding ({finding.findingType}) in {finding.subjectKey}"
            f"{f' for skill {finding.skillId}' if finding.skillId else ''} "
            f"aligns with {n_obs} recorded observations ({trend} trend)."
        )
        proposed_action = (
            "Review open finding and recent session supports with the care team."
            if finding.findingType
            in {"sustained_regression", "access_barrier", "plateau", "prerequisite_gap"}
            else None
        )

        proposals.append(
            MonitorAgentProposalModel(
                findingType=mapped_type,
                learnerId=request.learnerId,
                tenantId=request.tenantId,
                subjectKey=finding.subjectKey,
                skillId=finding.skillId,
                evidenceIds=cited_ids,
                currentState=state_summary,
                priorState="window_baseline",
                trend=trend,
                confidence=round(min(1.0, max(0.0, float(finding.confidence))), 4),
                evidenceSufficiency=sufficiency,
                conflicts=[],
                possibleContributingFactors=factors,
                explanation=explanation,
                proposedAction=proposed_action,
                requiredAudience=["parent", "teacher"],
                requiredApprovals=["parent"],
                iepRelevant=False,
                expiresAt=None,
                modelVersion=request.modelVersion,
                promptVersion=request.promptVersion,
                policyVersion="monitor-policy-v1",
            )
        )

    return _validate_proposals_for_request(
        [p.model_dump() for p in proposals],
        request,
    )


_MONITOR_SYSTEM_PROMPT = (
    "Return strict JSON {\"proposals\": [...]} citing only "
    "allowedEvidenceIds, never diagnosing or asserting causation."
)
_MONITOR_MAX_NEW_TOKENS = 1024


async def _try_self_hosted_monitor_model(
    request: MonitorEvaluateRequest,
) -> list[MonitorAgentProposalModel] | None:
    """Attempt live self-hosted inference through the governed serving route.

    ai-svc addresses the model plane only through
    ``services.self_hosted_route.try_self_hosted``. That seam applies the
    global AI kill switch, the self-hosted allowlist and tenant rollout,
    workload-token authentication, capacity context, the SLO halt and the
    circuit breaker; the gateway then enforces the pool's signed serving
    ceiling against the declared traffic class. The prompt carries a real
    learner's context, so it is declared ``real_learner`` (the restrictive
    class) in shadow mode too.

    Returns None whenever the plane does not serve (not configured, not in
    rollout, refused, unavailable, or an answer that fails validation); the
    caller then uses the deterministic proposals. Never contacts a hosted
    vendor and performs no side effects.
    """
    configured_model = (os.environ.get("AIVO_MONITOR_MODEL") or "").strip()
    if not configured_model:
        allowlist = sorted(m for m in self_hosted_models() if is_aivo_model(m))
        configured_model = allowlist[0] if allowlist else ""
    if not configured_model or not is_aivo_model(configured_model):
        return None

    prompt_text = request.prompt or json.dumps(
        {
            "learnerId": request.learnerId,
            "tenantId": request.tenantId,
            "allowedEvidenceIds": request.allowedEvidenceIds,
            "openFindings": [f.model_dump() for f in request.context.openFindings],
        }
    )
    payload: dict[str, Any] = {
        "prompt": f"{_MONITOR_SYSTEM_PROMPT}\n\n{prompt_text}",
        "maxNewTokens": _MONITOR_MAX_NEW_TOKENS,
        "temperature": 0.0,
        "responseSchema": {"type": "json_object"},
        "trafficDataClass": "real_learner",
    }
    try:
        result = await try_self_hosted(configured_model, payload, tenant_id=request.tenantId)
        if result is None or result.get("terminalRefusal"):
            return None
        content, _usage = extract_text(result.get("output"))
        parsed = json.loads(content)
        if not isinstance(parsed, dict) or not isinstance(parsed.get("proposals"), list):
            return None
        return _validate_proposals_for_request(parsed["proposals"], request)
    except Exception:
        logger.warning(
            "monitor_evaluate self-hosted inference unavailable or invalid; using deterministic fallback",
            extra={"shadow": request.shadow, "modelVersion": request.modelVersion},
        )
        return None


router = APIRouter(tags=["Monitor Agent"])


@router.post("/internal/monitor/evaluate", response_model=MonitorEvaluateResponse)
@router.post(
    "/api/ai/internal/monitor/evaluate",
    response_model=MonitorEvaluateResponse,
    include_in_schema=False,
)
async def evaluate_monitor_context(
    request: MonitorEvaluateRequest,
    x_service_token: str | None = Header(default=None, alias="x-service-token"),
    x_internal_auth: str | None = Header(default=None, alias="X-Internal-Auth"),
) -> MonitorEvaluateResponse:
    _require_internal_service_auth(x_service_token, x_internal_auth)

    if _is_killed():
        return MonitorEvaluateResponse(
            shadow=request.shadow,
            servingMode="killed_fallback",
            sideEffectsCommitted=False,
            modelVersion=request.modelVersion,
            promptVersion=request.promptVersion,
            proposals=[],
            output=MonitorAgentOutputPayload(proposals=[]),
        )

    live_proposals = await _try_self_hosted_monitor_model(request)
    if live_proposals is not None:
        serving_mode: Literal["self_hosted_model", "deterministic_fallback"] = "self_hosted_model"
        proposals = live_proposals
    else:
        serving_mode = "deterministic_fallback"
        proposals = _deterministic_safe_proposals(request)

    # Shadow evaluations never commit external side effects (no DB writes,
    # review-queue insertions, budget charges, or notifications).
    logger.info(
        "monitor_evaluate.completed",
        extra={
            "shadow": request.shadow,
            "servingMode": serving_mode,
            "proposalCount": len(proposals),
            "modelVersion": request.modelVersion,
        },
    )
    return MonitorEvaluateResponse(
        shadow=request.shadow,
        servingMode=serving_mode,
        sideEffectsCommitted=False,
        modelVersion=request.modelVersion,
        promptVersion=request.promptVersion,
        proposals=proposals,
        output=MonitorAgentOutputPayload(proposals=proposals),
    )
