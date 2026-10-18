"""
SQLAlchemy models for mastery-svc's own tables.

Portable column types (String/Float/Integer/Boolean/JSON/DateTime) so the same
models run on Postgres in production and on in-memory SQLite in unit tests. In the
platform DB the tables are created by the Drizzle migration
``packages/db/drizzle/0123_learner_skill_mastery.sql`` (the monorepo's source of
truth); ``Base.metadata.create_all(checkfirst=True)`` is therefore a no-op there and
only does real work for standalone/test runs.
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime

from sqlalchemy import JSON, DateTime, Float, Integer, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from mastery_svc.models.database import Base


def _uuid() -> str:
    return str(uuid.uuid4())


def _utcnow() -> datetime:
    return datetime.now(UTC).replace(tzinfo=None)


class LearnerSkillMastery(Base):
    """Current per-(learner, skill) mastery state — the model's system of record."""

    __tablename__ = "learner_skill_mastery"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=_uuid)
    learner_id: Mapped[str] = mapped_column(String, nullable=False, index=True)
    # Nullable uuid in Postgres — callers pass the real tenant; never coerce "" into a uuid column.
    tenant_id: Mapped[str | None] = mapped_column(String, nullable=True)
    skill_id: Mapped[str] = mapped_column(String, nullable=False)
    subject: Mapped[str] = mapped_column(String, nullable=False, default="DEFAULT")
    p_mastery: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    theta: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    p_init: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    n_obs: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    # Phase 4 (ADR 0011): supported vs independent evidence stays distinct,
    # and access barriers are counted — never folded into ability.
    independent_obs: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    supported_obs: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    access_barrier_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    last_independent_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    last_supported_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    # GL-A6-4: when ANY evidence (graded answer or access barrier) last
    # arrived — the staleness anchor; updated_at moves on non-evidence writes.
    last_evidence_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    uncertainty: Mapped[float | None] = mapped_column(Float, nullable=True)
    mastered_independently: Mapped[bool] = mapped_column(nullable=False, default=False)
    mastered_with_support: Mapped[bool] = mapped_column(nullable=False, default=False)
    calibration_version: Mapped[str | None] = mapped_column(String, nullable=True)
    last_trend: Mapped[str] = mapped_column(String, nullable=False, default="stable")
    recent_p: Mapped[list] = mapped_column(JSON, nullable=False, default=list)
    model_version: Mapped[str] = mapped_column(String, nullable=False, default="bkt-v1")
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=_utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, default=_utcnow, onupdate=_utcnow
    )

    __table_args__ = (UniqueConstraint("learner_id", "skill_id", name="uq_learner_skill_mastery"),)


class LearnerSkillMemory(Base):
    """Per-(learner, skill) MEMORY state (Workstream 3, GAP row 2).

    A separate 1:1 companion to ``learner_skill_mastery`` — NOT a second
    mastery store: ``p_mastery``/``theta`` and the evidence tallies stay on
    the mastery row; this row carries only the forgetting-aware constructs
    (stability, spacing, retention status). The split keeps immediate
    correctness, mastery and durable memory from ever conflating in storage,
    mirroring the LearnerSkillState / LearnerSkillMemoryState contract split.

    DDL for the platform DB is staged in
    ``services/mastery-svc/migrations/0001_learner_skill_memory.sql`` (with
    the reviewed ``.down.sql``) for journaling into ``packages/db/drizzle``
    (Drizzle owns platform DDL; that package is outside this workstream's
    write scope). ``create_all(checkfirst=True)`` covers standalone/test runs
    exactly as for the other tables.
    """

    __tablename__ = "learner_skill_memory"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=_uuid)
    learner_id: Mapped[str] = mapped_column(String, nullable=False, index=True)
    tenant_id: Mapped[str | None] = mapped_column(String, nullable=True)
    skill_id: Mapped[str] = mapped_column(String, nullable=False)
    subject: Mapped[str] = mapped_column(String, nullable=False, default="DEFAULT")
    # Closed vocabulary (codecs.RETENTION_STATUSES). "unverified" is the
    # honest zero state: evidence may exist, the scheduler has not spoken.
    retention_status: Mapped[str] = mapped_column(String, nullable=False, default="unverified")
    # Honest nulls throughout: None = no defensible estimate, never a default.
    memory_stability_days: Mapped[float | None] = mapped_column(Float, nullable=True)
    forgetting_rate: Mapped[float | None] = mapped_column(Float, nullable=True)
    review_interval_days: Mapped[float | None] = mapped_column(Float, nullable=True)
    next_review_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    review_priority: Mapped[float | None] = mapped_column(Float, nullable=True)
    last_independent_retrieval_at: Mapped[datetime | None] = mapped_column(
        DateTime, nullable=True
    )
    last_supported_retrieval_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    last_delayed_probe_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    # Any scored exposure (barriers excluded) — the delayed-gap anchor.
    last_exposure_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    probe_verified_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    probe_lapse_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    verified_since_lapse: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    model_version: Mapped[str] = mapped_column(
        String, nullable=False, default="deterministic-curve-v1"
    )
    calibration_version: Mapped[str | None] = mapped_column(String, nullable=True)
    policy_version: Mapped[str] = mapped_column(
        String, nullable=False, default="mastery-retention-v1"
    )
    # Monotonic: +1 per APPLIED scheduler transition (replays never bump it).
    observed_state_version: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    # Timestamp of the evidence that produced this state (event time, not
    # wall clock — the deterministic-replay anchor).
    computed_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=_utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, default=_utcnow, onupdate=_utcnow
    )

    __table_args__ = (UniqueConstraint("learner_id", "skill_id", name="uq_learner_skill_memory"),)


class MasteryObservation(Base):
    """Append-only graded-answer log — idempotency key + future DKT training data."""

    __tablename__ = "mastery_observations"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=_uuid)
    learner_id: Mapped[str] = mapped_column(String, nullable=False, index=True)
    tenant_id: Mapped[str | None] = mapped_column(String, nullable=True)
    skill_id: Mapped[str] = mapped_column(String, nullable=False)
    subject: Mapped[str | None] = mapped_column(String, nullable=True)
    correct: Mapped[bool] = mapped_column(nullable=False)
    difficulty: Mapped[str | None] = mapped_column(String, nullable=True)
    latency_ms: Mapped[int | None] = mapped_column(Integer, nullable=True)
    source: Mapped[str | None] = mapped_column(String, nullable=True)
    # Phase 4 evidence-contract fields (migration 0176).
    supported: Mapped[bool] = mapped_column(nullable=False, default=False)
    support_level: Mapped[int | None] = mapped_column(Integer, nullable=True)
    prompt_level: Mapped[int | None] = mapped_column(Integer, nullable=True)
    hints_used: Mapped[int | None] = mapped_column(Integer, nullable=True)
    modality: Mapped[str | None] = mapped_column(String, nullable=True)
    input_mode: Mapped[str | None] = mapped_column(String, nullable=True)
    access_barrier: Mapped[bool] = mapped_column(nullable=False, default=False)
    event_id: Mapped[str | None] = mapped_column(String, nullable=True, unique=True)
    model_version: Mapped[str | None] = mapped_column(String, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=_utcnow)


class MasteryObservationIntake(Base):
    """Observation-batch inbox (CC-08, migration 0252): one row per adjudicated
    completion batch — accepted, rejected (closed reason code) or duplicate.
    ``observation_id`` is the batch idempotency key; ``evidence_hash`` binds
    the body so a replay under the same id with different content is a
    recorded tamper rejection, never a second count."""

    __tablename__ = "mastery_observation_intake"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=_uuid)
    tenant_id: Mapped[str | None] = mapped_column(String, nullable=True)
    learner_id: Mapped[str] = mapped_column(String, nullable=False, index=True)
    observation_id: Mapped[str] = mapped_column(String, nullable=False, unique=True)
    session_id: Mapped[str | None] = mapped_column(String, nullable=True)
    source_service: Mapped[str] = mapped_column(String, nullable=False)
    source_surface: Mapped[str | None] = mapped_column(String, nullable=True)
    contract_version: Mapped[str] = mapped_column(String, nullable=False)
    content_version: Mapped[str | None] = mapped_column(String, nullable=True)
    skill_graph_version: Mapped[str | None] = mapped_column(String, nullable=True)
    evidence_hash: Mapped[str] = mapped_column(String, nullable=False)
    item_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    status: Mapped[str] = mapped_column(String, nullable=False)
    reason_code: Mapped[str | None] = mapped_column(String, nullable=True)
    payload: Mapped[dict] = mapped_column(JSON, nullable=False, default=dict)
    result: Mapped[dict] = mapped_column(JSON, nullable=False, default=dict)
    received_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=_utcnow)
    adjudicated_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)


class MasteryObservationAdjudication(Base):
    """F1 (migration 0310) — the owner's retraction/correction ledger. One
    row per (event_id, incident_key); the original ``mastery_observations``
    row is never changed. ``apply_adjudications`` replays the (learner, skill)
    log with these rows honoured and rewrites the mastery posterior from the
    cold-start prior — deterministic, idempotent, attributable."""

    __tablename__ = "mastery_observation_adjudications"
    __table_args__ = (UniqueConstraint("event_id", "incident_key", name="uq_moa_event_incident"),)

    id: Mapped[str] = mapped_column(String, primary_key=True, default=_uuid)
    tenant_id: Mapped[str | None] = mapped_column(String, nullable=True)
    learner_id: Mapped[str] = mapped_column(String, nullable=False, index=True)
    skill_id: Mapped[str] = mapped_column(String, nullable=False)
    event_id: Mapped[str] = mapped_column(String, nullable=False)
    incident_key: Mapped[str] = mapped_column(String, nullable=False)
    # retract | correct
    adjudication: Mapped[str] = mapped_column(String, nullable=False)
    corrected_correct: Mapped[bool | None] = mapped_column(nullable=True)
    original_correct: Mapped[bool | None] = mapped_column(nullable=True)
    reason: Mapped[str] = mapped_column(String, nullable=False)
    actor_id: Mapped[str] = mapped_column(String, nullable=False)
    actor_role: Mapped[str] = mapped_column(String, nullable=False)
    source_service: Mapped[str] = mapped_column(String, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=_utcnow)


class LearnerSkillMasteryRecompute(Base):
    """F1 (migration 0310) — append-only recompute ledger: one row per
    (learner, skill, incident) replay with the before/after posterior and the
    replay counts, so every correction is reproducible from the log."""

    __tablename__ = "learner_skill_mastery_recomputes"
    __table_args__ = (
        UniqueConstraint("learner_id", "skill_id", "incident_key", name="uq_lsmr_learner_skill_incident"),
    )

    id: Mapped[str] = mapped_column(String, primary_key=True, default=_uuid)
    tenant_id: Mapped[str | None] = mapped_column(String, nullable=True)
    learner_id: Mapped[str] = mapped_column(String, nullable=False, index=True)
    skill_id: Mapped[str] = mapped_column(String, nullable=False)
    incident_key: Mapped[str] = mapped_column(String, nullable=False)
    # recomputed | review_required | unchanged
    outcome: Mapped[str] = mapped_column(String, nullable=False)
    before: Mapped[dict] = mapped_column(JSON, nullable=False, default=dict)
    after: Mapped[dict] = mapped_column(JSON, nullable=False, default=dict)
    observations_replayed: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    retracted: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    corrected: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    model_version: Mapped[str | None] = mapped_column(String, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=_utcnow)
