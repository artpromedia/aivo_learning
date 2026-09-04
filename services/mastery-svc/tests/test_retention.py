"""Workstream 3 — pure deterministic retention scheduler (retention.py).

Pins the policy invariants of ``mastery-retention-v1`` at the pure-function
level (DB-backed behavior is pinned in test_memory_store.py):

  1. Immediate success schedules the first delayed review (+3d) but NEVER
     verifies retention.
  2. Only a delayed independent correct retrieval produces ``retained``.
  3. Supported retrieval never verifies and never lapses.
  4. Barriers change nothing.
  5. Verified spacing grows x2.5 capped at 45d; a lapse shortens it.
  6. Honest nulls with no independent evidence.
  7. Same evidence sequence → same state (pure determinism).
"""
from datetime import datetime, timedelta

from mastery_svc.services import retention
from mastery_svc.services.retention import (
    MemoryContext,
    MemoryEvidence,
    MemorySnapshot,
    apply_evidence,
)

T0 = datetime(2026, 8, 1, 12, 0, 0)


def _ind(at, correct=True):
    return MemoryEvidence(at=at, correct=correct, supported=False)


def _sup(at, correct=True):
    return MemoryEvidence(at=at, correct=correct, supported=True)


def _ctx(independent=1, supported=0, p=0.5, uncertainty=0.3):
    return MemoryContext(
        independent_obs=independent,
        supported_obs=supported,
        p_mastery=p,
        uncertainty=uncertainty,
    )


def test_first_immediate_success_schedules_but_is_not_retained():
    snap = apply_evidence(MemorySnapshot(), _ind(T0), _ctx(independent=1))
    assert snap.retention_status == "scheduled"  # not retained, not verified
    assert snap.probe_verified_count == 0
    assert snap.review_interval_days == retention.FIRST_REVIEW_DELAY_DAYS
    assert snap.next_review_at == T0 + timedelta(days=3)
    assert snap.last_independent_retrieval_at == T0
    assert snap.memory_stability_days == retention.seed_stability(1)


def test_massed_practice_never_verifies_and_never_inflates_stability():
    snap = apply_evidence(MemorySnapshot(), _ind(T0), _ctx(independent=1))
    s_seeded = snap.memory_stability_days
    # Ten more correct answers within the hour — massed practice.
    for i in range(10):
        at = T0 + timedelta(minutes=5 * (i + 1))
        snap = apply_evidence(snap, _ind(at), _ctx(independent=2 + i))
    assert snap.retention_status == "scheduled"
    assert snap.probe_verified_count == 0
    assert snap.memory_stability_days == s_seeded  # seeded once, not inflated


def test_delayed_independent_correct_verifies_and_grows_spacing():
    snap = apply_evidence(MemorySnapshot(), _ind(T0), _ctx(independent=1))
    probe_at = T0 + timedelta(days=3)
    snap = apply_evidence(snap, _ind(probe_at), _ctx(independent=2))
    assert snap.retention_status == "retained"
    assert snap.probe_verified_count == 1
    assert snap.last_delayed_probe_at == probe_at
    assert snap.review_interval_days == 3.0 * retention.SPACING_GROWTH  # 7.5
    assert snap.next_review_at == probe_at + timedelta(days=7.5)
    # Stability rose to at least the gap the memory demonstrably survived.
    assert snap.memory_stability_days >= 3.0


def test_spacing_growth_caps_at_45_days():
    snap = apply_evidence(MemorySnapshot(), _ind(T0), _ctx(independent=1))
    at = T0
    for i in range(6):
        at = at + timedelta(days=snap.review_interval_days)
        snap = apply_evidence(snap, _ind(at), _ctx(independent=2 + i))
        assert snap.review_interval_days <= retention.MAX_INTERVAL_DAYS
    assert snap.review_interval_days == retention.MAX_INTERVAL_DAYS
    assert snap.retention_status == "retained"


def test_supported_retrieval_never_verifies_retention():
    snap = apply_evidence(MemorySnapshot(), _ind(T0), _ctx(independent=1))
    probe_at = T0 + timedelta(days=3)
    snap = apply_evidence(snap, _sup(probe_at), _ctx(independent=1, supported=1))
    assert snap.retention_status == "scheduled"  # unchanged — support ≠ independence
    assert snap.probe_verified_count == 0
    assert snap.last_supported_retrieval_at == probe_at
    # Spacing did NOT grow; the schedule just re-anchors on the exposure.
    assert snap.review_interval_days == 3.0
    assert snap.next_review_at == probe_at + timedelta(days=3)


def test_supported_failure_is_not_a_lapse():
    snap = apply_evidence(MemorySnapshot(), _ind(T0), _ctx(independent=1))
    snap = apply_evidence(
        snap, _sup(T0 + timedelta(days=3), correct=False), _ctx(independent=1, supported=1)
    )
    assert snap.retention_status == "scheduled"
    assert snap.probe_lapse_count == 0


def test_barrier_is_an_identity_transition():
    snap = apply_evidence(MemorySnapshot(), _ind(T0), _ctx(independent=1))
    barrier = MemoryEvidence(
        at=T0 + timedelta(days=2), correct=False, supported=False, access_barrier=True
    )
    after = apply_evidence(snap, barrier, _ctx(independent=1))
    assert after is snap  # nothing moved — not even the exposure anchor


def test_delayed_lapse_shortens_spacing_and_marks_lapsed():
    snap = apply_evidence(MemorySnapshot(), _ind(T0), _ctx(independent=1))
    snap = apply_evidence(snap, _ind(T0 + timedelta(days=3)), _ctx(independent=2))  # retained @7.5
    lapse_at = T0 + timedelta(days=10.5)
    snap = apply_evidence(snap, _ind(lapse_at, correct=False), _ctx(independent=3))
    assert snap.retention_status == "lapsed"
    assert snap.probe_lapse_count == 1
    assert snap.review_interval_days == 7.5 * retention.LAPSE_INTERVAL_FACTOR  # 3.75
    assert snap.next_review_at == lapse_at + timedelta(days=3.75)


def test_recovery_after_lapse_is_fragile_then_retained():
    snap = apply_evidence(MemorySnapshot(), _ind(T0), _ctx(independent=1))
    snap = apply_evidence(snap, _ind(T0 + timedelta(days=3)), _ctx(independent=2))
    snap = apply_evidence(snap, _ind(T0 + timedelta(days=10.5), correct=False), _ctx(independent=3))
    snap = apply_evidence(snap, _ind(T0 + timedelta(days=14.25)), _ctx(independent=4))
    assert snap.retention_status == "fragile"  # first success after a lapse
    snap = apply_evidence(snap, _ind(T0 + timedelta(days=24)), _ctx(independent=5))
    assert snap.retention_status == "retained"


def test_min_delay_gate_a_probe_under_one_day_is_immediate():
    snap = apply_evidence(MemorySnapshot(), _ind(T0), _ctx(independent=1))
    just_under = T0 + timedelta(hours=23, minutes=59)
    snap = apply_evidence(snap, _ind(just_under), _ctx(independent=2))
    assert snap.retention_status == "scheduled"  # NOT retained — too soon
    assert snap.probe_verified_count == 0
    just_over = just_under + timedelta(days=1, minutes=2)
    snap = apply_evidence(snap, _ind(just_over), _ctx(independent=3))
    assert snap.retention_status == "retained"


def test_no_independent_evidence_means_honest_nulls():
    snap = apply_evidence(
        MemorySnapshot(), _sup(T0), _ctx(independent=0, supported=1)
    )
    assert snap.retention_status == "insufficient-evidence"
    assert snap.memory_stability_days is None
    assert snap.review_interval_days is None
    assert snap.next_review_at is None
    assert snap.review_priority is None
    assert snap.last_supported_retrieval_at == T0  # the evidence itself is kept


def test_p_retention_needs_stability_and_an_independent_anchor():
    assert retention.p_retention(None, T0, T0) is None
    assert retention.p_retention(3.0, None, T0) is None
    est = retention.p_retention(3.0, T0, T0 + timedelta(days=1))
    assert est is not None
    assert est["horizonDays"] == retention.RETENTION_HORIZON_DAYS
    # exp(-(1 + 7)/3)
    assert 0.0 < est["probability"] < 1.0
    assert est["probability"] == round(2.718281828459045 ** (-(1 + 7) / 3.0), 4)


def test_review_priority_is_bounded_and_orders_lapses_first():
    lapsed = retention.review_priority("lapsed", 0.4, 0.3)
    retained = retention.review_priority("retained", 0.4, 0.3)
    assert 0.0 <= retained < lapsed <= 1.0


def test_pure_determinism_same_sequence_same_state():
    def run():
        snap = MemorySnapshot()
        seq = [
            (_ind(T0), _ctx(independent=1)),
            (_ind(T0 + timedelta(days=3)), _ctx(independent=2)),
            (_sup(T0 + timedelta(days=5)), _ctx(independent=2, supported=1)),
            (_ind(T0 + timedelta(days=12), correct=False), _ctx(independent=3)),
        ]
        for ev, ctx in seq:
            snap = apply_evidence(snap, ev, ctx)
        return snap

    assert run() == run()
