"""Planning Assistant wire contracts (Pydantic side).

Mirrors @aivo/aivo-intelligence-contracts `planning-assistant.ts` — the
vocabulary tests on both sides pin the two against drift. The turn
response is VISIBLE-ONLY by shape: user-facing copy, one structured
action, tool requests, decision codes. There is no field for hidden
chain-of-thought and the loop never emits one.
"""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field

from ai_svc.agent.tiering import TokenEnvelope

PLANNING_SCHEMA_VERSION = 1

PLANNING_WORKFLOWS = ("teacher_syllabus", "parent_holiday_learning")
PlanningWorkflow = Literal["teacher_syllabus", "parent_holiday_learning"]

PLANNING_SESSION_STATUSES = (
    "CREATED",
    "COLLECTING_CONTEXT",
    "PROCESSING_SOURCE",
    "NEEDS_INPUT",
    "TOOL_RUNNING",
    "PROPOSAL_READY",
    "VALIDATING",
    "READY_FOR_REVIEW",
    "READY_FOR_APPROVAL",
    "APPLIED",
    "ACTIVE",
    "PAUSED",
    "COMPLETED",
    "FAILED",
    "EXPIRED",
    "CANCELLED",
)


class PlanningToolSchema(BaseModel):
    """A server-owned tool surfaced to the model. Names are the law: the
    reply parser rejects any tool call outside this list."""

    model_config = {"extra": "forbid"}

    name: str = Field(min_length=1, max_length=64)
    description: str = Field(default="", max_length=600)
    parameters: dict = Field(default_factory=dict)


class PlanningToolResult(BaseModel):
    model_config = {"extra": "forbid"}

    name: str = Field(min_length=1, max_length=64)
    result: dict = Field(default_factory=dict)


class PlanningTurnRequest(BaseModel):
    """One stateless planning turn (family-svc → ai-svc). The caller owns
    session state and executes every tool server-side; this service owns
    only the bounded model turn."""

    model_config = {"extra": "forbid"}

    schema_version: int = Field(default=PLANNING_SCHEMA_VERSION)
    workflow: PlanningWorkflow
    session_id: str = Field(min_length=1, max_length=64)
    tenant_id: str = Field(min_length=1, max_length=64)
    actor_id: str = Field(min_length=1, max_length=64)
    actor_role: str = Field(min_length=1, max_length=32)
    locale: str | None = Field(default=None, max_length=16)
    current_state: str = Field(min_length=1, max_length=32)
    # Minimized, privacy-filtered context — the orchestrator builds it
    # from typed reads (never raw narrative, never document bytes).
    context_summary: str = Field(min_length=1, max_length=24_000)
    user_message: str | None = Field(default=None, max_length=4_000)
    visible_history_digest: str = Field(default="", max_length=4_000)
    allowed_actions: list[str] = Field(default_factory=list, max_length=16)
    allowed_tools: list[PlanningToolSchema] = Field(default_factory=list, max_length=32)
    tool_results: list[PlanningToolResult] = Field(default_factory=list, max_length=8)
    roundtrip: int = Field(default=0, ge=0, le=8)
    token_envelope: TokenEnvelope = Field(default_factory=lambda: TokenEnvelope(limit=16_000))
    model_tier: Literal["plan"] = "plan"


class PlanningToolCall(BaseModel):
    model_config = {"extra": "forbid"}

    name: str = Field(min_length=1, max_length=64)
    arguments: dict = Field(default_factory=dict)


class PlanningTurnUsage(BaseModel):
    prompt_tokens: int = 0
    completion_tokens: int = 0
    model: str = ""


class PlanningServingReceipt(BaseModel):
    """Honest serving receipt — same vocabulary discipline as the tutor
    agent: self-hosted only on the gateway's own attribution."""

    mode: str = "deterministic_fallback"
    model: str = ""
    deployment_id: str | None = None
    artifact_digest: str | None = None
    serving_stage: str | None = None
    prompt_version: str = ""
    receipt_id: str | None = None


class PlanningTurnResponse(BaseModel):
    """Visible-only turn result. ``action`` carries the validated
    structured action (already strict-parsed); ``display_message`` is the
    quality-gated user-facing copy; ``fallback_reason`` is the typed
    failure vocabulary. No private model reasoning exists on this shape."""

    schema_version: int = PLANNING_SCHEMA_VERSION
    kind: Literal["action", "tool_request", "fallback"]
    display_message: str | None = None
    action: dict | None = None
    tool_calls: list[PlanningToolCall] | None = None
    warnings: list[str] = Field(default_factory=list)
    fallback_reason: str | None = None
    usage: PlanningTurnUsage = Field(default_factory=PlanningTurnUsage)
    serving: PlanningServingReceipt = Field(default_factory=PlanningServingReceipt)
