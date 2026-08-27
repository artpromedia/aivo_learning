"""Deterministic forgetting-aware retention scheduler (Workstream 3, GAP row 2).

Pure functions only — no I/O, no wall clock, no randomness. Every transition
is keyed on the EVIDENCE timestamps, so replaying the same evidence sequence
always reproduces the same memory state (the deterministic-replay pin in
``tests/test_memory_store.py``).

This module EXTENDS the BKT floor, it never replaces it: ``p_mastery`` moves
only through ``bkt.bkt_update`` in the observe pipeline; nothing here writes
ability. Memory state (stability, spacing, retention status) is a separate
construct kept in ``learner_skill_memory`` and combined with the mastery row
at read time by the ``LearnerSkillMemoryState`` codec.

Policy ``mastery-retention-v1`` (constants below, versioned — a change to any
value is a new policy version):

  * The FIRST delayed review is scheduled ``FIRST_REVIEW_DELAY_DAYS`` (3 d)
    after the last independent evidence for the skill.
  * An independent scored retrieval counts as DELAYED only when at least
    ``MIN_DELAYED_GAP_DAYS`` passed since the previous exposure (any scored
    observation of the skill; access barriers are NOT exposure).
  * Only a delayed INDEPENDENT correct retrieval verifies retention
    (``retained``, or ``fragile`` for the first success after a lapse).
    Immediate success may raise mastery but never verifies retention.
    Supported retrieval NEVER verifies retention — and a supported failure
    never counts as a lapse either (support level confounds the construct).
  * Verified retention grows the spacing ×``SPACING_GROWTH`` (2.5), capped at
    ``MAX_INTERVAL_DAYS`` (45 d).
  * A delayed independent failure is a LAPSE: spacing shortens
    (×``LAPSE_INTERVAL_FACTOR``, floored at ``MIN_INTERVAL_DAYS``) so support
    returns soon — the learner is never punished: the curriculum target and
    the mastery posterior move only by BKT's own update, never by this policy.
  * Access barriers change NOTHING here — not ability, not status, not the
    schedule (they are counted on the mastery row and surfaced as
    ``barrierCount``; ADR 0011 rule carried forward).
  * Honest nulls: with zero independent observations there is no defensible
    retention estimate — status ``insufficient-evidence``, and stability /
    forgetting rate / pRetention / nextReviewAt / reviewPriority are all None.

Retention curve ``deterministic-curve-v1`` (uncalibrated — that is the honest
state; ``calibrationVersion`` stays None until an external calibration gate
produces evidence): a transparent exponential over memory stability,

    R(t) = exp(-t / S)

where ``S`` = ``memory_stability_days`` and ``t`` = days since the last
successful independent retrieval. Stability is SEEDED from observation counts
(``seed_stability``) and thereafter grows only from measured evidence: a
verified delayed retrieval raises S to at least the gap the memory
demonstrably survived; a lapse halves it. ``forgettingRate`` is the curve's
per-day decay rate, 1/S.
"""
from __future__ import annotations

import math
from dataclasses import dataclass, replace
from datetime import datetime, timedelta

from mastery_svc.codecs import RETENTION_STATUSES

# ── Versions ─────────────────────────────────────────────────────────────────
POLICY_VERSION = "mastery-retention-v1"
MEMORY_MODEL_VERSION = "deterministic-curve-v1"
# Uncalibrated — honesty over optics. Calibration is an external evidence gate
# (temporal holdout + Brier/ECE via services/calibration.py conventions);
# until a scorecard passes, the curve self-describes as uncalibrated.
MEMORY_CALIBRATION_VERSION: str | None = None

# ── Policy constants (mastery-retention-v1) ──────────────────────────────────
FIRST_REVIEW_DELAY_DAYS = 3.0
MIN_DELAYED_GAP_DAYS = 1.0
SPACING_GROWTH = 2.5
MAX_INTERVAL_DAYS = 45.0
LAPSE_INTERVAL_FACTOR = 0.5
MIN_INTERVAL_DAYS = 1.0
# Horizon pRetention reports (days from computedAt).
RETENTION_HORIZON_DAYS = 7
# Stability seeding (uncalibrated, transparent): 1 day base + half a day per
# independent observation, capped until real delayed evidence raises it.
STABILITY_SEED_BASE_DAYS = 1.0
STABILITY_SEED_PER_INDEPENDENT_OBS = 0.5
STABILITY_SEED_CAP_DAYS = 10.0
MIN_STABILITY_DAYS = 0.5

_DAY_SECONDS = 86400.0


@dataclass(frozen=True)
class MemoryEvidence:
    """One scored observation as the scheduler sees it (post-BKT)."""

    at: datetime  # naive UTC — the evidence timestamp, never wall clock
    correct: bool
    supported: bool
    access_barrier: bool = False


@dataclass(frozen=True)
class MemoryContext:
    """Cross-construct inputs read from the mastery row (never written here)."""

    independent_obs: int = 0
    supported_obs: int = 0
    barrier_count: int = 0
    p_mastery: float = 0.0
    uncertainty: float | None = None


@dataclass(frozen=True)
class MemorySnapshot:
    """The pure memory state — mirrors the ``learner_skill_memory`` columns."""

    retention_status: str = "insufficient-evidence"
    memory_stability_days: float | None = None
    review_interval_days: float | None = None
    next_review_at: datetime | None = None
    review_priority: float | None = None
    last_independent_retrieval_at: datetime | None = None
    last_supported_retrieval_at: datetime | None = None
    last_delayed_probe_at: datetime | None = None
    last_exposure_at: datetime | None = None
    probe_verified_count: int = 0
    probe_lapse_count: int = 0
    verified_since_lapse: int = 0
    computed_at: datetime | None = None


def days_between(earlier: datetime | None, later: datetime) -> float | None:
    """Fractional days between two naive-UTC datetimes (None when unanchored).

    Fractional on purpose: spacing has no calendar-midnight cliffs — 23h59m
    is under a day everywhere on Earth because all timestamps are UTC.
    """
    if earlier is None:
        return None
    return (later - earlier).total_seconds() / _DAY_SECONDS


def seed_stability(independent_obs: int) -> float:
    """Uncalibrated deterministic stability seed from observation counts."""
    seeded = STABILITY_SEED_BASE_DAYS + STABILITY_SEED_PER_INDEPENDENT_OBS * max(
        0, independent_obs
    )
    return min(seeded, STABILITY_SEED_CAP_DAYS)


def p_retention(
    stability_days: float | None,
    last_independent_retrieval_at: datetime | None,
    computed_at: datetime | None,
    horizon_days: int = RETENTION_HORIZON_DAYS,
) -> dict | None:
    """R at ``horizon_days`` from ``computed_at`` — or an HONEST None.

    Defensible only when the curve has a stability estimate AND a successful
    independent retrieval to anchor on; otherwise None, never a fabricated
    probability.
    """
    if stability_days is None or stability_days <= 0:
        return None
    if last_independent_retrieval_at is None or computed_at is None:
        return None
    elapsed = days_between(last_independent_retrieval_at, computed_at)
    if elapsed is None or elapsed < 0:
        return None
    probability = math.exp(-(elapsed + horizon_days) / stability_days)
    return {"horizonDays": horizon_days, "probability": round(probability, 4)}


# Status urgency for the review queue — lapses first, verified memories last.
_STATUS_URGENCY = {
    "lapsed": 1.0,
    "fragile": 0.75,
    "scheduled": 0.5,
    "unverified": 0.5,
    "retained": 0.25,
    "insufficient-evidence": 0.0,
}


def review_priority(
    status: str, p_mastery: float, uncertainty: float | None
) -> float:
    """Deterministic priority in [0, 1] (contract: higher reviews sooner)."""
    u = min(1.0, max(0.0, uncertainty)) if uncertainty is not None else 0.0
    p = min(1.0, max(0.0, p_mastery))
    raw = 0.5 * _STATUS_URGENCY.get(status, 0.0) + 0.3 * (1.0 - p) + 0.2 * u
    return round(min(1.0, max(0.0, raw)), 4)


def _grown_interval(base: float | None) -> float:
    return min((base or FIRST_REVIEW_DELAY_DAYS) * SPACING_GROWTH, MAX_INTERVAL_DAYS)


def _shortened_interval(base: float | None) -> float:
    return max((base or FIRST_REVIEW_DELAY_DAYS) * LAPSE_INTERVAL_FACTOR, MIN_INTERVAL_DAYS)


def apply_evidence(
    prev: MemorySnapshot, evidence: MemoryEvidence, ctx: MemoryContext
) -> MemorySnapshot:
    """One scheduler transition. Pure; same inputs → same output.

    Returns ``prev`` UNCHANGED (identity) for access barriers — a barrier is
    evidence of a barrier, never of forgetting.
    """
    if evidence.access_barrier:
        return prev

    at = evidence.at
    gap = days_between(prev.last_exposure_at, at)
    delayed = gap is not None and gap >= MIN_DELAYED_GAP_DAYS

    status = prev.retention_status
    stability = prev.memory_stability_days
    interval = prev.review_interval_days
    last_independent = prev.last_independent_retrieval_at
    last_supported = prev.last_supported_retrieval_at
    last_probe = prev.last_delayed_probe_at
    verified = prev.probe_verified_count
    lapses = prev.probe_lapse_count
    since_lapse = prev.verified_since_lapse

    if evidence.supported:
        # Supported retrieval: recorded, rescheduled, NEVER a verification and
        # NEVER a lapse (the support level confounds the memory construct).
        if evidence.correct:
            last_supported = at
        if delayed:
            last_probe = at
        # Re-anchor an existing schedule from the fresh exposure; a skill with
        # no independent evidence stays honestly unscheduled.
    elif not delayed:
        # Immediate independent practice: BKT may move mastery; retention
        # stays unverified — massed success is not durability evidence.
        if evidence.correct:
            last_independent = at
        if ctx.independent_obs > 0:
            if interval is None:
                interval = FIRST_REVIEW_DELAY_DAYS
            if status in ("insufficient-evidence", "unverified"):
                status = "scheduled"
            if stability is None:
                # Seed once; afterwards stability moves only on measured
                # delayed evidence (massed practice never inflates it).
                stability = seed_stability(ctx.independent_obs)
    else:
        # DELAYED independent retrieval — the only verification channel.
        last_probe = at
        if evidence.correct:
            last_independent = at
            verified += 1
            since_lapse += 1
            # First success after a lapse is FRAGILE (recovering), the next
            # one is retained again.
            status = "fragile" if lapses > 0 and since_lapse == 1 else "retained"
            interval = _grown_interval(interval)
            # The memory demonstrably survived ``gap`` days.
            stability = max(
                stability or 0.0, seed_stability(ctx.independent_obs), gap or 0.0
            )
        else:
            lapses += 1
            since_lapse = 0
            status = "lapsed"
            interval = _shortened_interval(interval)
            stability = max(
                (stability or seed_stability(ctx.independent_obs)) * LAPSE_INTERVAL_FACTOR,
                MIN_STABILITY_DAYS,
            )

    # Honest nulls: no independent evidence → no defensible schedule/estimate.
    if ctx.independent_obs <= 0:
        status = "insufficient-evidence"
        stability = None
        interval = None

    next_review = at + timedelta(days=interval) if interval is not None else None
    priority = (
        review_priority(status, ctx.p_mastery, ctx.uncertainty)
        if next_review is not None
        else None
    )

    assert status in RETENTION_STATUSES  # closed vocabulary — engine invariant
    return replace(
        prev,
        retention_status=status,
        memory_stability_days=round(stability, 4) if stability is not None else None,
        review_interval_days=round(interval, 4) if interval is not None else None,
        next_review_at=next_review,
        review_priority=priority,
        last_independent_retrieval_at=last_independent,
        last_supported_retrieval_at=last_supported,
        last_delayed_probe_at=last_probe,
        last_exposure_at=at,
        probe_verified_count=verified,
        probe_lapse_count=lapses,
        verified_since_lapse=since_lapse,
        computed_at=at,
    )


def forgetting_rate(stability_days: float | None) -> float | None:
    """Per-day decay rate of the exponential curve (1/S); honest None."""
    if stability_days is None or stability_days <= 0:
        return None
    return round(1.0 / stability_days, 4)
