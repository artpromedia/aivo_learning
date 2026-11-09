"""SG-2 — the live-capacity reconciler decides once, under a fence, from
fresh telemetry only, never deletes the baseline, never spends past its
bounds, and ships write-disabled by default."""

from __future__ import annotations

import json
import sys
from datetime import UTC, datetime, timedelta
from pathlib import Path

import pytest

REPO_ROOT = Path(__file__).resolve().parents[2]
if str(REPO_ROOT / "infra" / "runpod") not in sys.path:
    sys.path.insert(0, str(REPO_ROOT / "infra" / "runpod"))

from aivo_runpod import serverless_control  # noqa: E402
from aivo_runpod.capacity_policy_reconciler import (  # noqa: E402
    CapacityReconciler,
    ColdStartLedger,
    ReconcilerRefused,
    Tuning,
    cold_start_key,
    prewarm_demand,
)

POLICY_PATH = REPO_ROOT / "infra" / "runpod" / "capacity" / "capacity-policy.v1.json"
T0 = datetime(2026, 10, 30, 14, 0, tzinfo=UTC)
POOL = "default-tutoring"
COLD_KEY = cold_start_key(
    "aivo-tutor", "NVIDIA A100 80GB PCIe", "sha256:" + "a" * 64, "warm-volume", "US-KS-2"
)

FAST = Tuning(
    up_hold_seconds=30.0,
    down_hold_seconds=300.0,
    cooldown_seconds=120.0,
    lease_ttl_seconds=60.0,
)


def committed_policy() -> dict:
    return json.loads(POLICY_PATH.read_text(encoding="utf-8"))


def approved_policy() -> dict:
    doc = committed_policy()
    production = doc["classes"]["production"]
    production["budgets"] = {"approved": True, "monthlyWarmUsd": 2500}
    for pool in production["pools"]:
        pool["dataCenters"] = {"allowed": ["US-KS-2"]}
    return doc


def telemetry(
    *,
    at: datetime,
    ready: int = 2,
    starting: int = 0,
    queue_wait: float = 0.1,
    inflight: float = 2.0,
    domains: int = 2,
    per_worker: float = 10.0,
) -> dict:
    pools = {}
    for pool in (POOL, "advanced-reasoning"):
        pools[pool] = {
            "observedAtUtc": at.isoformat(),
            "readyWorkers": ready if pool == POOL else 2,
            "startingWorkers": starting if pool == POOL else 0,
            "drainingWorkers": 0,
            "inflight": inflight if pool == POOL else 1.0,
            "queueWaitP95Seconds": queue_wait if pool == POOL else 0.1,
            "tokenBacklog": 0,
            "recentFailures": 0,
            "readyFailureDomains": domains if pool == POOL else 2,
            "safeConcurrencyPerWorker": per_worker,
        }
    return {"kind": "aivo.capacity-telemetry/1", "pools": pools}


def pool_decision(decision: dict, pool: str = POOL) -> dict:
    return next(p for p in decision["pools"] if p["pool"] == pool)


@pytest.fixture()
def reconciler(tmp_path):
    return CapacityReconciler(
        tmp_path / "live-capacity", approved_policy(), owner="controller-a", tuning=FAST
    )


def pressure(at: datetime, **extra) -> dict:
    return telemetry(at=at, queue_wait=4.0, inflight=19.0, **extra)


def sustained_scale_up(reconciler: CapacityReconciler, start: datetime = T0) -> dict:
    reconciler.decide(pressure(at=start), start, cold_start_keys={POOL: COLD_KEY})
    later = start + timedelta(seconds=35)
    return reconciler.decide(pressure(at=later), later, cold_start_keys={POOL: COLD_KEY})


# ── Write-disabled by default ─────────────────────────────────────────────


def test_committed_policy_blocks_every_create(tmp_path):
    reconciler = CapacityReconciler(
        tmp_path / "live", committed_policy(), owner="controller-a", tuning=FAST
    )
    decision = sustained_scale_up(reconciler)
    pool = pool_decision(decision)
    assert pool["action"] == "hold"
    assert "blocker:warm-budget-not-approved" in pool["blockers"]
    assert f"blocker:{POOL}:no-approved-data-center" in pool["blockers"]


def test_plan_dry_run_carries_zero_provider_mutations(reconciler):
    decision = sustained_scale_up(reconciler)
    plan = reconciler.plan(decision, T0 + timedelta(seconds=36))
    assert plan["dryRun"] is True
    assert plan["providerMutations"] == []
    assert plan["qualificationScope"] == "untouched"
    assert plan["statusFields"]["providerCapGuaranteed"] is False


# ── One fenced leader, one idempotent decision ───────────────────────────


def test_second_controller_cannot_decide_while_the_lease_is_live(reconciler, tmp_path):
    reconciler.decide(telemetry(at=T0), T0)
    other = CapacityReconciler(
        tmp_path / "live-capacity", approved_policy(), owner="controller-b", tuning=FAST
    )
    with pytest.raises(ReconcilerRefused, match="not-leader"):
        other.decide(telemetry(at=T0), T0 + timedelta(seconds=5))


def test_takeover_after_expiry_fences_the_old_leaders_plan(reconciler, tmp_path):
    decision = sustained_scale_up(reconciler)
    assert pool_decision(decision)["action"] == "scale_up"
    # The old leader dies; a new controller takes over after TTL.
    later = T0 + timedelta(seconds=200)
    other = CapacityReconciler(
        tmp_path / "live-capacity", approved_policy(), owner="controller-b", tuning=FAST
    )
    other.decide(telemetry(at=later), later)
    with pytest.raises(ReconcilerRefused, match="fenced:term-superseded"):
        reconciler.plan(decision, later + timedelta(seconds=1), apply_enabled=True)
    # Dry-run still renders, carrying the fencing verdict for review.
    plan = reconciler.plan(decision, later + timedelta(seconds=1))
    assert plan["dryRun"] is True and plan["fencingIssues"]


def test_restart_does_not_duplicate_the_create(reconciler, tmp_path):
    decision = sustained_scale_up(reconciler)
    pool = pool_decision(decision)
    assert pool["action"] == "scale_up"
    create_key = pool["steps"][0]["idempotencyKey"]
    # Same controller restarts (same owner, same durable state) and replays
    # the same telemetry: the cooldown holds — no second funded create.
    restarted = CapacityReconciler(
        tmp_path / "live-capacity", approved_policy(), owner="controller-a", tuning=FAST
    )
    at = T0 + timedelta(seconds=40)
    again = restarted.decide(pressure(at=at), at, cold_start_keys={POOL: COLD_KEY})
    assert pool_decision(again)["action"] == "hold"
    assert "scale-up-cooldown" in pool_decision(again)["blockers"]
    assert create_key.startswith("capr-") and len(create_key) == 37


# ── Signals, bounds and the baseline floor ───────────────────────────────


def test_stale_telemetry_holds_both_directions(reconciler):
    stale_at = T0 - timedelta(seconds=120)
    decision = reconciler.decide(pressure(at=stale_at), T0)
    pool = pool_decision(decision)
    assert pool["action"] == "hold" and pool["reasons"] == ["stale-telemetry"]
    calm = telemetry(at=stale_at, inflight=0.0, queue_wait=0.0, ready=3)
    decision = reconciler.decide(calm, T0 + timedelta(seconds=1))
    assert pool_decision(decision)["action"] == "hold"


def test_baseline_deficit_escalates_and_is_never_repaired_by_overflow(reconciler):
    decision = reconciler.decide(telemetry(at=T0, ready=1), T0)
    pool = pool_decision(decision)
    assert pool["action"] == "escalate"
    assert pool["reasons"] == ["baseline-below-floor:1<2"]


def test_sustained_calm_never_drains_below_the_floor(reconciler):
    calm = telemetry(at=T0, ready=2, inflight=0.0, queue_wait=0.0)
    reconciler.decide(calm, T0)
    at = T0 + timedelta(seconds=400)
    decision = reconciler.decide(telemetry(at=at, ready=2, inflight=0.0, queue_wait=0.0), at)
    assert pool_decision(decision)["action"] == "hold"  # overflow is 0 already


def test_momentary_pressure_spike_does_not_scale(reconciler):
    decision = reconciler.decide(pressure(at=T0), T0)
    assert pool_decision(decision)["action"] == "hold"  # hysteresis holds


def test_overflow_maximum_is_a_hard_bound(reconciler):
    # ready = floor(2) + overflowMax(2) and still under pressure: capped.
    reconciler.decide(pressure(at=T0, ready=4), T0)
    at = T0 + timedelta(seconds=35)
    decision = reconciler.decide(pressure(at=at, ready=4), at)
    pool = pool_decision(decision)
    assert pool["action"] == "hold"
    assert "overflow-maximum-reached" in pool["reasons"]


def test_create_budget_per_hour_is_bounded(tmp_path):
    reconciler = CapacityReconciler(
        tmp_path / "live-capacity",
        approved_policy(),
        owner="controller-a",
        tuning=Tuning(up_hold_seconds=30.0, cooldown_seconds=1.0, max_creates_per_hour=2),
    )
    at = T0
    creates = 0
    exhausted = False
    for _step in range(8):
        decision = reconciler.decide(pressure(at=at), at, cold_start_keys={POOL: COLD_KEY})
        pool = pool_decision(decision)
        if pool["action"] == "scale_up":
            creates += 1
        elif "create-budget-exhausted-this-hour" in pool.get("blockers", ()):
            exhausted = True
            break
        at += timedelta(seconds=35)
    assert creates == 2 and exhausted


def test_supply_failure_backoff_suppresses_acquisition_storms(reconciler):
    first = reconciler.record_supply_failure(POOL, T0)
    second = reconciler.record_supply_failure(POOL, T0)
    third = reconciler.record_supply_failure(POOL, T0)
    assert first < second < third  # exponential, capped
    decision = sustained_scale_up(reconciler)
    pool = pool_decision(decision)
    assert pool["action"] == "hold"
    assert any(b.startswith("supply-backoff-until:") for b in pool["blockers"])
    reconciler.record_supply_recovered(POOL)
    at = T0 + timedelta(seconds=70)
    decision = reconciler.decide(pressure(at=at), at, cold_start_keys={POOL: COLD_KEY})
    assert pool_decision(decision)["action"] == "scale_up"


# ── Prewarming: measured lead times, school-local windows ────────────────


def window(**overrides) -> dict:
    base = {
        "tenant": "district-7",
        "pool": POOL,
        "timezone": "America/Chicago",
        "days": [0, 1, 2, 3, 4],
        "start": "07:30",
        "end": "15:30",
        "extraWorkers": 1,
    }
    base.update(overrides)
    return base


def test_prewarm_requires_a_measured_cold_start_path(reconciler):
    calm = telemetry(at=T0, inflight=0.0, queue_wait=0.0)
    decision = reconciler.decide(
        calm, T0, prewarm_windows=[window()], cold_start_keys={POOL: COLD_KEY}
    )
    pool = pool_decision(decision)
    assert f"prewarm-blocked:cold-start-unmeasured:{COLD_KEY}" in pool["blockers"]
    decision = reconciler.decide(calm, T0 + timedelta(seconds=1), prewarm_windows=[window()])
    assert "prewarm-blocked:no-cold-start-path-declared" in pool_decision(decision)["blockers"]


def test_prewarm_precedes_the_window_without_touching_the_baseline(reconciler):
    for seconds in (60, 70, 80, 90, 100):
        reconciler.cold_starts.record(COLD_KEY, seconds, T0)
    # 2026-11-02 is a Monday; 13:29 UTC = 07:29 America/Chicago (CST after
    # the Nov 1 DST fall-back). The measured lead (p95 100 s x 1.5 = 150 s)
    # reaches into the 07:30 window, so capacity starts BEFORE the bell.
    before_bell = datetime(2026, 11, 2, 13, 29, tzinfo=UTC)
    calm = telemetry(at=before_bell, inflight=0.0, queue_wait=0.0)
    decision = reconciler.decide(
        calm, before_bell, prewarm_windows=[window()], cold_start_keys={POOL: COLD_KEY}
    )
    pool = pool_decision(decision)
    assert pool["action"] == "scale_up" and "prewarm-window" in pool["reasons"]
    assert pool["baselineFloor"] == 2  # the baseline is not what scaled
    assert pool["prewarmLeadSeconds"] == 150.0
    # Same wall-clock in July (CDT): 13:29 UTC is 08:29 local — inside the
    # window already; zoneinfo carries each school's own DST rules.
    july = datetime(2026, 7, 6, 13, 29, tzinfo=UTC)
    assert prewarm_demand([window()], POOL, july, 150.0) == 1
    # And in January (CST) 12:29 UTC is 06:29 local — window closed.
    january = datetime(2026, 1, 5, 12, 29, tzinfo=UTC)
    assert prewarm_demand([window()], POOL, january, 60.0) == 0


def test_overlapping_tenants_sum_and_one_tenant_never_double_counts():
    now = datetime(2026, 11, 2, 14, 30, tzinfo=UTC)  # 08:30 Chicago, Monday
    two_tenants = [window(), window(tenant="district-9", extraWorkers=2)]
    assert prewarm_demand(two_tenants, POOL, now, 60.0) == 3
    one_tenant_twice = [window(), window(start="08:00", end="12:00", extraWorkers=2)]
    assert prewarm_demand(one_tenant_twice, POOL, now, 60.0) == 2
    assert prewarm_demand([window(pool="advanced-reasoning")], POOL, now, 60.0) == 0
    with pytest.raises(ReconcilerRefused, match="window-timezone-unknown"):
        prewarm_demand([window(timezone="Mars/Olympus")], POOL, now, 60.0)


def test_cold_start_paths_never_share_measurements(tmp_path):
    ledger = ColdStartLedger(tmp_path / "cold.json")
    other_key = cold_start_key(
        "aivo-tutor", "NVIDIA A100-SXM4-80GB", "sha256:" + "a" * 64, "cold", "US-MO-1"
    )
    ledger.record(COLD_KEY, 60.0, T0)
    ledger.record(COLD_KEY, 120.0, T0)
    assert ledger.percentiles(COLD_KEY) == {"p50": 60.0, "p95": 120.0, "samples": 2.0}
    assert ledger.percentiles(other_key) is None
    assert ledger.prewarm_lead_seconds(other_key, 1.5) is None


# ── Scale-down: drain first, verified, never under degraded redundancy ───


def test_scale_down_drains_before_removal_in_order(reconciler):
    calm = telemetry(at=T0, ready=3, inflight=0.0, queue_wait=0.0)
    reconciler.decide(calm, T0)
    at = T0 + timedelta(seconds=400)
    decision = reconciler.decide(telemetry(at=at, ready=3, inflight=0.0, queue_wait=0.0), at)
    pool = pool_decision(decision)
    assert pool["action"] == "scale_down"
    assert [s["step"] for s in pool["steps"]] == [
        "standby_upstream",
        "drain_overflow_worker",
        "settle_accounting",
    ]


def test_degraded_redundancy_blocks_scale_down(reconciler):
    calm = telemetry(at=T0, ready=3, inflight=0.0, queue_wait=0.0, domains=1)
    reconciler.decide(calm, T0)
    at = T0 + timedelta(seconds=400)
    decision = reconciler.decide(
        telemetry(at=at, ready=3, inflight=0.0, queue_wait=0.0, domains=1), at
    )
    pool = pool_decision(decision)
    assert pool["action"] == "hold"
    assert any(b.startswith("degraded-redundancy:1<2") for b in pool["blockers"])


# ── Accounting ────────────────────────────────────────────────────────────


def test_unknown_worker_cost_holds_creates_and_cost_never_shrinks(reconciler):
    reconciler.record_worker_cost(POOL, "worker-1", "observed", 5.0, T0)
    reconciler.record_worker_cost(POOL, "worker-1", "reconciled", 3.0, T0)
    reconciler.record_worker_cost(POOL, "worker-2", "unknown", None, T0)
    state = json.loads((reconciler.state_path).read_text())
    worker = state["pools"][POOL]["workers"]["worker-1"]
    assert worker["usd"] == 5.0  # a lower late figure never lowers the record
    decision = sustained_scale_up(reconciler)
    pool = pool_decision(decision)
    assert pool["action"] == "hold" and "hold:unknown-worker-cost" in pool["blockers"]
    status = reconciler.status(T0)
    assert status["unknownCostWorkers"] == ["worker-2"]


# ── The evaluation controller keeps its own limited authority ────────────


def test_qualification_scope_is_structurally_separate(tmp_path):
    with pytest.raises(ReconcilerRefused, match="state-dir-overlaps-qualification-scope"):
        CapacityReconciler(
            tmp_path / "qualification-state", approved_policy(), owner="controller-a"
        )
    # And the $100 / four-hour envelope still refuses anything larger —
    # the reconciler gained no authority over it.
    with pytest.raises(serverless_control.ControlRefused, match="100usd-four-hour"):
        serverless_control.validate_plan(
            {
                "kind": serverless_control.KIND,
                "campaignId": "c-1",
                "budgetUsd": 500.0,
                "maxRunSeconds": 3600.0,
                "shutdownGraceSeconds": 600.0,
                "incrementalStorageReserveUsd": 0.0,
                "endpoints": [],
            }
        )
