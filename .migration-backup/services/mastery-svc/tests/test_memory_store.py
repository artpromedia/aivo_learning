"""Workstream 3 — forgetting-aware memory engine over the real observe
pipeline (memory_store + retention + mastery_store on SQLite).

Pins the packet's acceptance list end to end:
  first-time correct not retained; delayed independent correct → retained +
  grown spacing; supported ≠ independence; barrier leaves ability AND memory
  unchanged; lapse → shorter spacing without touching the mastery construct
  beyond BKT's own update; honest nulls; probe idempotency (one state change
  per probe id); deterministic replay; UTC/clock-boundary discipline;
  cross-tenant isolation.
"""
from datetime import UTC, datetime, timedelta, timezone

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from mastery_svc import config
from mastery_svc.models import tables  # noqa: F401 — register models on Base
from mastery_svc.models.database import Base
from mastery_svc.models.schemas import DelayedProbeRequest, ObserveRequest
from mastery_svc.services import bkt, mastery_store, memory_store, retention

T0 = datetime(2026, 8, 1, 12, 0, 0)


@pytest.fixture()
def db():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False})
    Base.metadata.create_all(engine)
    session = sessionmaker(bind=engine)()
    try:
        yield session
    finally:
        session.close()


def _observe(db, *, at, correct=True, supported=False, barrier=False, event_id, **kw):
    defaults = {
        "learner_id": "lrn-ws3",
        "tenant_id": "ten-A",
        "skill_id": "math.add",
        "subject": "math",
    }
    defaults.update(kw)
    return mastery_store.observe(
        db,
        ObserveRequest(
            correct=correct,
            supported=supported,
            access_barrier=barrier,
            event_id=event_id,
            observed_at=at,
            **defaults,
        ),
    )


def _probe(db, *, at, correct=True, supported=False, probe_id, **kw):
    defaults = {
        "learner_id": "lrn-ws3",
        "tenant_id": "ten-A",
        "skill_id": "math.add",
        "subject": "math",
    }
    defaults.update(kw)
    return memory_store.ingest_probe(
        db,
        DelayedProbeRequest(
            probe_id=probe_id, correct=correct, supported=supported, observed_at=at, **defaults
        ),
    )


def test_first_time_correct_is_scheduled_never_retained(db):
    _observe(db, at=T0, event_id="e1")
    mem = memory_store.get_memory(db, "lrn-ws3", "math.add")
    assert mem.retention_status == "scheduled"
    assert mem.probe_verified_count == 0
    assert mem.review_interval_days == retention.FIRST_REVIEW_DELAY_DAYS
    assert mem.next_review_at == T0 + timedelta(days=3)
    assert mem.policy_version == "mastery-retention-v1"
    assert mem.model_version == "deterministic-curve-v1"
    assert mem.calibration_version is None  # uncalibrated — the honest state
    assert mem.observed_state_version == 1


def test_delayed_independent_probe_verifies_and_grows_spacing(db):
    _observe(db, at=T0, event_id="e1")
    probe_at = T0 + timedelta(days=3)
    mem, dup = _probe(db, at=probe_at, probe_id="p1")
    assert dup is False
    assert mem.retention_status == "retained"
    assert mem.last_delayed_probe_at == probe_at
    assert mem.review_interval_days == pytest.approx(7.5)
    assert mem.next_review_at == probe_at + timedelta(days=7.5)
    assert mem.memory_stability_days >= 3.0
    # The probe is ALSO ordinary BKT evidence — no forked pipeline.
    row = mastery_store.get_skill(db, "lrn-ws3", "math.add")
    assert row.n_obs == 2


def test_supported_probe_success_never_verifies(db):
    _observe(db, at=T0, event_id="e1")
    mem, _ = _probe(db, at=T0 + timedelta(days=3), probe_id="p1", supported=True)
    assert mem.retention_status == "scheduled"  # support ≠ independence
    assert mem.probe_verified_count == 0
    assert mem.last_supported_retrieval_at == T0 + timedelta(days=3)
    assert mem.review_interval_days == pytest.approx(3.0)  # spacing did not grow


def test_barrier_leaves_ability_and_memory_unchanged(db):
    _observe(db, at=T0, event_id="e1")
    row = mastery_store.get_skill(db, "lrn-ws3", "math.add")
    mem = memory_store.get_memory(db, "lrn-ws3", "math.add")
    p_before, version_before = row.p_mastery, mem.observed_state_version
    status_before, review_before = mem.retention_status, mem.next_review_at

    _observe(db, at=T0 + timedelta(days=2), correct=False, barrier=True, event_id="e2")
    row = mastery_store.get_skill(db, "lrn-ws3", "math.add")
    mem = memory_store.get_memory(db, "lrn-ws3", "math.add")
    assert row.p_mastery == p_before  # barrier ≠ ability (ADR 0011)
    assert row.access_barrier_count == 1
    assert mem.observed_state_version == version_before  # no memory transition
    assert mem.retention_status == status_before
    assert mem.next_review_at == review_before  # never counted as a lapse


def test_lapse_shortens_spacing_without_touching_mastery_beyond_bkt(db):
    _observe(db, at=T0, event_id="e1")
    _probe(db, at=T0 + timedelta(days=3), probe_id="p1")  # retained @ 7.5d
    mem, _ = _probe(db, at=T0 + timedelta(days=10.5), correct=False, probe_id="p2")
    assert mem.retention_status == "lapsed"
    assert mem.review_interval_days == pytest.approx(3.75)  # shorter — support soon
    assert mem.next_review_at == T0 + timedelta(days=10.5) + timedelta(days=3.75)

    # The mastery posterior moved EXACTLY as pure BKT dictates — the lapse
    # policy adds no extra penalty and no floor.
    params = bkt.BktParams.from_dict(config.params_for_subject("math"))
    p = bkt.cold_start_prior(params, 0.0)
    p = bkt.bkt_update(p, True, params)
    p = bkt.bkt_update(p, True, params)
    p = bkt.bkt_update(p, False, params)
    row = mastery_store.get_skill(db, "lrn-ws3", "math.add")
    assert row.p_mastery == pytest.approx(p)


def test_supported_only_history_is_honest_nulls(db):
    _observe(db, at=T0, supported=True, event_id="e1")
    _observe(db, at=T0 + timedelta(days=1), supported=True, event_id="e2")
    mem = memory_store.get_memory(db, "lrn-ws3", "math.add")
    assert mem.retention_status == "insufficient-evidence"
    assert mem.memory_stability_days is None
    assert mem.forgetting_rate is None
    assert mem.next_review_at is None
    assert mem.review_priority is None
    row = mastery_store.get_skill(db, "lrn-ws3", "math.add")
    wire = memory_store.memory_state_wire(mem, row)
    assert wire["retentionStatus"] == "insufficient-evidence"
    assert wire["pRetention"] is None  # never a fabricated probability
    assert wire["memoryStabilityDays"] is None
    assert wire["nextReviewAt"] is None
    assert wire["lastSupportedRetrievalAt"] is not None  # evidence itself kept


def test_probe_ingestion_is_idempotent_per_probe_id(db):
    _observe(db, at=T0, event_id="e1")
    probe = {"at": T0 + timedelta(days=3), "probe_id": "p-dup"}
    mem1, dup1 = _probe(db, **probe)
    version, interval = mem1.observed_state_version, mem1.review_interval_days
    mem2, dup2 = _probe(db, **probe)  # exact replay
    assert dup1 is False and dup2 is True
    assert mem2.observed_state_version == version  # exactly one state change
    assert mem2.review_interval_days == interval
    assert mem2.probe_verified_count == 1
    row = mastery_store.get_skill(db, "lrn-ws3", "math.add")
    assert row.n_obs == 2  # BKT not double-counted either


def test_deterministic_replay_same_evidence_same_state():
    def run():
        engine = create_engine("sqlite://", connect_args={"check_same_thread": False})
        Base.metadata.create_all(engine)
        session = sessionmaker(bind=engine)()
        _observe(session, at=T0, event_id="e1")
        _observe(session, at=T0 + timedelta(hours=1), event_id="e2")
        _probe(session, at=T0 + timedelta(days=3), probe_id="p1")
        _probe(session, at=T0 + timedelta(days=10.5), correct=False, probe_id="p2")
        _observe(session, at=T0 + timedelta(days=11), supported=True, event_id="e3")
        mem = memory_store.get_memory(session, "lrn-ws3", "math.add")
        row = mastery_store.get_skill(session, "lrn-ws3", "math.add")
        wire = memory_store.memory_state_wire(mem, row)
        session.close()
        return wire

    assert run() == run()


def test_utc_discipline_tz_aware_timestamps_normalize(db):
    # The same two instants, sent once as UTC and once as UTC+05:30 — the
    # engine must land on identical naive-UTC state either way.
    ist = timezone(timedelta(hours=5, minutes=30))
    _observe(db, at=T0.replace(tzinfo=UTC), event_id="e1")
    probe_at_ist = (T0 + timedelta(days=3)).replace(tzinfo=UTC).astimezone(ist)
    mem, _ = _probe(db, at=probe_at_ist, probe_id="p1")
    assert mem.retention_status == "retained"
    assert mem.last_delayed_probe_at == T0 + timedelta(days=3)  # naive UTC
    assert mem.next_review_at == T0 + timedelta(days=3) + timedelta(days=7.5)


def test_clock_boundary_delay_gate_uses_real_elapsed_time_not_calendar_days(db):
    # 23h59m later — crosses a calendar midnight, still NOT a delayed
    # retrieval (UTC elapsed time is what counts).
    late_evening = datetime(2026, 8, 1, 23, 30, 0)
    _observe(db, at=late_evening, event_id="e1")
    mem, _ = _probe(db, at=late_evening + timedelta(hours=23, minutes=59), probe_id="p1")
    assert mem.retention_status == "scheduled"
    assert mem.probe_verified_count == 0
    # 24h01m after THAT exposure → delayed, verifies.
    mem, _ = _probe(
        db,
        at=late_evening + timedelta(hours=23, minutes=59) + timedelta(hours=24, minutes=1),
        probe_id="p2",
    )
    assert mem.retention_status == "retained"


def test_cross_tenant_isolation_reads_and_probes(db):
    _observe(db, at=T0, event_id="e1")  # tenant ten-A
    _probe(db, at=T0 + timedelta(days=3), probe_id="p1")
    assert (
        memory_store.get_memory(db, "lrn-ws3", "math.add", tenant_id="ten-A") is not None
    )
    # Wrong tenant sees NOTHING.
    assert memory_store.get_memory(db, "lrn-ws3", "math.add", tenant_id="ten-B") is None
    assert (
        memory_store.review_due(
            db, "lrn-ws3", "ten-B", now=T0 + timedelta(days=60)
        )
        == []
    )
    assert (
        len(memory_store.review_due(db, "lrn-ws3", "ten-A", now=T0 + timedelta(days=60)))
        == 1
    )
    # A probe asserting the wrong tenant is refused, not re-homed.
    with pytest.raises(memory_store.TenantScopeViolation):
        _probe(db, at=T0 + timedelta(days=20), probe_id="p-evil", tenant_id="ten-B")


def test_review_due_orders_by_priority_then_due_date(db):
    # Two skills: one lapsed (urgent), one merely scheduled.
    _observe(db, at=T0, event_id="a1", skill_id="math.add")
    _probe(db, at=T0 + timedelta(days=3), probe_id="a2", skill_id="math.add")
    _probe(db, at=T0 + timedelta(days=10.5), correct=False, probe_id="a3", skill_id="math.add")
    _observe(db, at=T0 + timedelta(days=10), event_id="b1", skill_id="math.sub")
    due = memory_store.review_due(db, "lrn-ws3", "ten-A", now=T0 + timedelta(days=60))
    assert [m.skill_id for m in due] == ["math.add", "math.sub"]  # lapsed first
    # Not-yet-due skills stay out of the queue.
    assert memory_store.review_due(db, "lrn-ws3", "ten-A", now=T0 + timedelta(hours=1)) == []


def test_wire_state_carries_versions_and_separates_pcorrectnext(db):
    _observe(db, at=T0, event_id="e1")
    mem = memory_store.get_memory(db, "lrn-ws3", "math.add")
    row = mastery_store.get_skill(db, "lrn-ws3", "math.add")
    wire = memory_store.memory_state_wire(mem, row)
    assert wire["policyVersion"] == "mastery-retention-v1"
    assert wire["modelVersion"] == "deterministic-curve-v1"
    assert wire["calibrationVersion"] is None
    assert wire["tenantId"] == "ten-A"
    assert wire["observedStateVersion"] == 1
    # pCorrectNext is the slip/guess-weighted next-answer prediction — a
    # DIFFERENT number from pMastery, never written into it.
    params = bkt.BktParams.from_dict(config.params_for_subject("math"))
    assert wire["pCorrectNext"] == pytest.approx(
        bkt.predicted_p_correct(row.p_mastery, params), abs=1e-4
    )
    assert wire["pCorrectNext"] != wire["pMastery"]
    assert wire["pMastery"] == pytest.approx(row.p_mastery, abs=1e-4)
    # Retention estimate exists (seeded curve) and self-describes its horizon.
    assert wire["pRetention"]["horizonDays"] == retention.RETENTION_HORIZON_DAYS
    assert 0.0 < wire["pRetention"]["probability"] < 1.0


def test_legacy_mastery_row_without_memory_gets_honest_synthetic_state(db):
    # A pre-engine mastery row: observe ran before the memory engine existed.
    _observe(db, at=T0, event_id="e1")
    mem = memory_store.get_memory(db, "lrn-ws3", "math.add")
    db.delete(mem)
    db.commit()
    row = mastery_store.get_skill(db, "lrn-ws3", "math.add")
    wire = memory_store.memory_state_wire(None, row)
    assert wire["retentionStatus"] == "unverified"  # evidence exists, engine silent
    assert wire["pRetention"] is None
    assert wire["memoryStabilityDays"] is None
    assert wire["nextReviewAt"] is None
    assert wire["observedStateVersion"] == 0
