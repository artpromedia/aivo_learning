"""Request/response contracts for mastery-svc. Stable across BKT → DKT."""
from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel, Field


class ObserveRequest(BaseModel):
    learner_id: str
    tenant_id: str | None = None
    skill_id: str
    subject: str | None = None
    correct: bool
    difficulty: str | None = None
    latency_ms: int | None = None
    source: str | None = None
    # Phase 4 evidence contract (ADR 0011): supported answers stay distinct
    # from independent ones, and access barriers never lower ability.
    supported: bool = False
    support_level: int | None = None
    prompt_level: int | None = None
    hints_used: int | None = None
    modality: str | None = None
    input_mode: str | None = None
    access_barrier: bool = False
    # Idempotency key: replaying the same event id is a no-op (the model never
    # double-counts a graded answer that was retried by an at-least-once sender).
    event_id: str | None = None
    # Optional TRUSTED evidence timestamp (internal senders only — the route
    # is service-authenticated). When set, the observation and the retention
    # scheduler both anchor on it instead of arrival time, so outbox-delayed
    # delivery and deterministic replays keep the true evidence order.
    # Naive datetimes are UTC by convention; tz-aware ones are normalized.
    observed_at: datetime | None = None


class SkillMastery(BaseModel):
    skill_id: str
    subject: str | None = None
    p: float = Field(description="P(skill mastered), 0..1")
    theta: float = Field(description="logit(p) — feeds deliveryLevelFromTheta")
    trend: str = Field(description="rising | stable | declining")
    n_obs: int
    model_version: str
    # GL-A6-4: staleness anchor — when evidence last arrived (None: never).
    last_evidence_at: datetime | None = None
    # Workstream 3: the LearnerSkillMemoryState wire dict (camelCase, codec-
    # owned) — additive; None when the read flow did not attach memory state.
    memory: dict | None = None


class ObserveResponse(BaseModel):
    applied: bool
    duplicate: bool = False
    mastery: SkillMastery | None = None


class DelayedProbeRequest(BaseModel):
    """Internal delayed-retrieval probe result (Workstream 3).

    The probe id is the idempotency anchor: it becomes the observation's
    ``event_id``, so replaying the same probe changes state exactly once.
    Service-token callers only — learner/tenant identity is asserted by a
    trusted internal sender, and a tenant that contradicts the stored row is
    refused (tenant-scope-violation), never silently re-homed.
    """

    probe_id: str = Field(min_length=1, description="Sender-stable probe id (idempotency key)")
    learner_id: str
    tenant_id: str | None = None
    skill_id: str
    subject: str | None = None
    correct: bool
    # Supported probes are recorded but NEVER verify retention; a barrier
    # during a probe never counts as a lapse (ADR 0011 carried forward).
    supported: bool = False
    access_barrier: bool = False
    difficulty: str | None = None
    latency_ms: int | None = None
    # When the retrieval actually happened (defaults to arrival time).
    observed_at: datetime | None = None


class DelayedProbeResponse(BaseModel):
    applied: bool
    duplicate: bool = False
    # LearnerSkillMemoryState wire dict (camelCase, codec-owned).
    memory: dict | None = None


class NextSkill(BaseModel):
    skill_id: str
    rationale: str


class DifficultyTarget(BaseModel):
    skill_id: str
    delivery_level: str
    theta: float
    target_difficulty: str
