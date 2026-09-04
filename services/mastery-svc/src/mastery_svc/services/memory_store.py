"""Persistence for the forgetting-aware memory state (Workstream 3).

Thin layer between the routes/observe pipeline and the PURE scheduler in
``retention.py`` — mirrors how ``mastery_store`` wraps ``bkt``. The memory
row is a 1:1 companion of the mastery row (never a second mastery store):
ability lives on ``learner_skill_mastery``; only the retention constructs
live here.

Idempotency: delayed probes ride the existing house mechanism — the probe id
IS the ``mastery_observations.event_id``, so a replayed probe is detected by
``mastery_store.observe`` and NO memory transition runs (exactly one state
change per probe id, no second ledger).

Tenant scoping: rows are stamped with the sender's tenant at creation, reads
here accept an optional tenant scope and filter on it (a wrong-tenant read
sees nothing), and a probe whose asserted tenant contradicts the stored one
is refused (``TenantScopeViolation``) rather than silently re-homed.
"""
from __future__ import annotations

from datetime import UTC, datetime

from sqlalchemy.orm import Session

from mastery_svc import config
from mastery_svc.codecs import learner_skill_memory_state_wire
from mastery_svc.models.schemas import DelayedProbeRequest, ObserveRequest
from mastery_svc.models.tables import LearnerSkillMastery, LearnerSkillMemory
from mastery_svc.services import bkt, retention


class TenantScopeViolation(Exception):
    """A caller asserted a tenant that contradicts the stored row's tenant."""

    def __init__(self, learner_id: str, skill_id: str):
        self.learner_id = learner_id
        self.skill_id = skill_id
        super().__init__(f"tenant scope violation for {learner_id}/{skill_id}")


def _utcnow() -> datetime:
    return datetime.now(UTC).replace(tzinfo=None)


def as_naive_utc(dt: datetime | None) -> datetime | None:
    """UTC discipline: tz-aware datetimes convert to UTC then drop tzinfo;
    naive datetimes are trusted to already be UTC (the tables' convention)."""
    if dt is None:
        return None
    if dt.tzinfo is not None:
        return dt.astimezone(UTC).replace(tzinfo=None)
    return dt


def get_memory(
    db: Session, learner_id: str, skill_id: str, tenant_id: str | None = None
) -> LearnerSkillMemory | None:
    q = db.query(LearnerSkillMemory).filter(
        LearnerSkillMemory.learner_id == learner_id,
        LearnerSkillMemory.skill_id == skill_id,
    )
    if tenant_id is not None:
        q = q.filter(LearnerSkillMemory.tenant_id == tenant_id)
    return q.first()


def _snapshot_from_row(row: LearnerSkillMemory) -> retention.MemorySnapshot:
    # Python-side column defaults apply at flush; a just-constructed row is
    # still all-None, so the honest zero state is filled in explicitly here.
    return retention.MemorySnapshot(
        retention_status=row.retention_status or "unverified",
        memory_stability_days=row.memory_stability_days,
        review_interval_days=row.review_interval_days,
        next_review_at=row.next_review_at,
        review_priority=row.review_priority,
        last_independent_retrieval_at=row.last_independent_retrieval_at,
        last_supported_retrieval_at=row.last_supported_retrieval_at,
        last_delayed_probe_at=row.last_delayed_probe_at,
        last_exposure_at=row.last_exposure_at,
        probe_verified_count=row.probe_verified_count or 0,
        probe_lapse_count=row.probe_lapse_count or 0,
        verified_since_lapse=row.verified_since_lapse or 0,
        computed_at=row.computed_at,
    )


def _write_snapshot(row: LearnerSkillMemory, snap: retention.MemorySnapshot) -> None:
    row.retention_status = snap.retention_status
    row.memory_stability_days = snap.memory_stability_days
    row.forgetting_rate = retention.forgetting_rate(snap.memory_stability_days)
    row.review_interval_days = snap.review_interval_days
    row.next_review_at = snap.next_review_at
    row.review_priority = snap.review_priority
    row.last_independent_retrieval_at = snap.last_independent_retrieval_at
    row.last_supported_retrieval_at = snap.last_supported_retrieval_at
    row.last_delayed_probe_at = snap.last_delayed_probe_at
    row.last_exposure_at = snap.last_exposure_at
    row.probe_verified_count = snap.probe_verified_count
    row.probe_lapse_count = snap.probe_lapse_count
    row.verified_since_lapse = snap.verified_since_lapse
    row.computed_at = snap.computed_at
    row.model_version = retention.MEMORY_MODEL_VERSION
    row.calibration_version = retention.MEMORY_CALIBRATION_VERSION
    row.policy_version = retention.POLICY_VERSION
    row.observed_state_version = (row.observed_state_version or 0) + 1


def apply_observation(
    db: Session,
    mastery_row: LearnerSkillMastery,
    req: ObserveRequest,
    *,
    supported: bool,
    now: datetime,
) -> LearnerSkillMemory | None:
    """Run one scheduler transition for a NON-duplicate observation.

    Called from ``mastery_store.observe`` inside the same transaction, AFTER
    the BKT update, so the scheduler reads post-update tallies. Barriers are
    a no-op by policy (and never mint a memory row); the memory row is
    otherwise created lazily on first scored evidence.
    """
    if req.access_barrier:
        # Barrier ≠ forgetting: memory state (and its version) do not move.
        return get_memory(db, req.learner_id, req.skill_id)

    row = get_memory(db, req.learner_id, req.skill_id)
    if row is None:
        row = LearnerSkillMemory(
            learner_id=req.learner_id,
            tenant_id=mastery_row.tenant_id or req.tenant_id,
            skill_id=req.skill_id,
            subject=mastery_row.subject or req.subject or "DEFAULT",
        )
        db.add(row)

    ctx = retention.MemoryContext(
        independent_obs=mastery_row.independent_obs or 0,
        supported_obs=mastery_row.supported_obs or 0,
        barrier_count=mastery_row.access_barrier_count or 0,
        p_mastery=mastery_row.p_mastery,
        uncertainty=mastery_row.uncertainty,
    )
    evidence = retention.MemoryEvidence(
        at=now, correct=bool(req.correct), supported=supported, access_barrier=False
    )
    _write_snapshot(row, retention.apply_evidence(_snapshot_from_row(row), evidence, ctx))
    return row


def ingest_probe(
    db: Session, probe: DelayedProbeRequest
) -> tuple[LearnerSkillMemory | None, bool]:
    """Ingest one delayed-probe result. Returns (memory_row, duplicate).

    Flows through the SAME observe pipeline as every other graded answer
    (extend, never fork): BKT applies its own update, the observation lands
    in ``mastery_observations`` with ``event_id = probe_id`` (the idempotency
    anchor), and the scheduler transition runs exactly once per probe id.
    """
    existing = (
        db.query(LearnerSkillMastery)
        .filter(
            LearnerSkillMastery.learner_id == probe.learner_id,
            LearnerSkillMastery.skill_id == probe.skill_id,
        )
        .first()
    )
    if (
        existing is not None
        and existing.tenant_id is not None
        and probe.tenant_id is not None
        and existing.tenant_id != probe.tenant_id
    ):
        raise TenantScopeViolation(probe.learner_id, probe.skill_id)

    # Lazy import: mastery_store imports this module at top level.
    from mastery_svc.services import mastery_store

    _, duplicate = mastery_store.observe(
        db,
        ObserveRequest(
            learner_id=probe.learner_id,
            tenant_id=probe.tenant_id,
            skill_id=probe.skill_id,
            subject=probe.subject,
            correct=probe.correct,
            difficulty=probe.difficulty,
            latency_ms=probe.latency_ms,
            source="delayed_probe",
            supported=probe.supported,
            access_barrier=probe.access_barrier,
            event_id=probe.probe_id,
            observed_at=probe.observed_at,
        ),
    )
    return get_memory(db, probe.learner_id, probe.skill_id), duplicate


def review_due(
    db: Session,
    learner_id: str,
    tenant_id: str,
    subject: str | None = None,
    now: datetime | None = None,
    limit: int = 20,
) -> list[LearnerSkillMemory]:
    """Skills whose scheduled review is due — tenant-scoped, most urgent first.

    Ordered by reviewPriority (desc) then nextReviewAt (asc); ``now`` is the
    only wall-clock input and exists purely for the due comparison.
    """
    cutoff = as_naive_utc(now) or _utcnow()
    q = db.query(LearnerSkillMemory).filter(
        LearnerSkillMemory.learner_id == learner_id,
        LearnerSkillMemory.tenant_id == tenant_id,
        LearnerSkillMemory.next_review_at.isnot(None),
        LearnerSkillMemory.next_review_at <= cutoff,
    )
    if subject:
        q = q.filter(LearnerSkillMemory.subject == subject)
    return (
        q.order_by(
            LearnerSkillMemory.review_priority.desc(),
            LearnerSkillMemory.next_review_at.asc(),
        )
        .limit(limit)
        .all()
    )


def memory_state_wire(
    memory_row: LearnerSkillMemory | None, mastery_row: LearnerSkillMastery
) -> dict | None:
    """Combine the mastery + memory rows into a LearnerSkillMemoryState dict.

    With no memory row yet (pre-engine mastery rows), emits the HONEST
    synthetic state: ``unverified`` when independent evidence exists,
    ``insufficient-evidence`` otherwise — estimates all null, never invented.
    """
    params = bkt.BktParams.from_dict(config.params_for_subject(mastery_row.subject))
    p_correct_next = bkt.predicted_p_correct(mastery_row.p_mastery, params)

    if memory_row is None:
        status = "unverified" if (mastery_row.independent_obs or 0) > 0 else "insufficient-evidence"
        return learner_skill_memory_state_wire(
            tenant_id=mastery_row.tenant_id,
            learner_id=mastery_row.learner_id,
            skill_id=mastery_row.skill_id,
            subject=mastery_row.subject,
            p_mastery=mastery_row.p_mastery,
            p_correct_next=p_correct_next,
            p_retention=None,
            uncertainty=mastery_row.uncertainty,
            memory_stability_days=None,
            forgetting_rate=None,
            retention_status=status,
            last_independent_retrieval_at=mastery_row.last_independent_at,
            last_supported_retrieval_at=mastery_row.last_supported_at,
            independent_obs=mastery_row.independent_obs or 0,
            supported_obs=mastery_row.supported_obs or 0,
            barrier_count=mastery_row.access_barrier_count or 0,
            model_version=retention.MEMORY_MODEL_VERSION,
            calibration_version=retention.MEMORY_CALIBRATION_VERSION,
            policy_version=retention.POLICY_VERSION,
            observed_state_version=0,
            computed_at=mastery_row.last_evidence_at or mastery_row.updated_at,
        )

    return learner_skill_memory_state_wire(
        tenant_id=memory_row.tenant_id or mastery_row.tenant_id,
        learner_id=memory_row.learner_id,
        skill_id=memory_row.skill_id,
        subject=memory_row.subject,
        p_mastery=mastery_row.p_mastery,
        p_correct_next=p_correct_next,
        p_retention=retention.p_retention(
            memory_row.memory_stability_days,
            memory_row.last_independent_retrieval_at,
            memory_row.computed_at,
        ),
        uncertainty=mastery_row.uncertainty,
        memory_stability_days=memory_row.memory_stability_days,
        forgetting_rate=memory_row.forgetting_rate,
        retention_status=memory_row.retention_status,
        last_independent_retrieval_at=memory_row.last_independent_retrieval_at,
        last_supported_retrieval_at=memory_row.last_supported_retrieval_at,
        last_delayed_probe_at=memory_row.last_delayed_probe_at,
        next_review_at=memory_row.next_review_at,
        review_priority=memory_row.review_priority,
        independent_obs=mastery_row.independent_obs or 0,
        supported_obs=mastery_row.supported_obs or 0,
        barrier_count=mastery_row.access_barrier_count or 0,
        model_version=memory_row.model_version,
        calibration_version=memory_row.calibration_version,
        policy_version=memory_row.policy_version,
        observed_state_version=memory_row.observed_state_version or 0,
        computed_at=memory_row.computed_at or memory_row.updated_at,
    )
