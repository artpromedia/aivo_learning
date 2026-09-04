"""CC-36 — the failure/recovery catalogue, each scenario proven against
the local fake cluster. Real-cluster execution stays BLOCKED_REAL_ENV
(CAPACITY_QUALIFICATION.md §8 has the operator commands)."""

from __future__ import annotations

import json

import failure_recovery
import pytest
from fake_cluster import FakeCluster, drive_scenario, failure_harness

SCENARIO_NAMES = [name for name, _ in failure_recovery.SCENARIOS]


def test_catalogue_covers_the_cc36_required_scenarios():
    required = {
        "terminate_replica_a_during_load",
        "terminate_replica_b_during_load",
        "corrupt_cached_model_file",
        "revoke_an_adapter",
        "revoke_a_training_source",
        "trip_the_kill_switch",
        "remove_object_storage_access",
        "exceed_tenant_quota",
        "exceed_global_budget",
        "force_out_of_memory",
        "introduce_unhealthy_candidate_revision",
        "roll_back_to_prior_deployment",
        "drain_and_replace_replica",
        "partition_network_between_gateway_and_replica",
        "rotate_workload_identity",
    }
    assert required <= set(SCENARIO_NAMES)


@pytest.mark.parametrize("name", SCENARIO_NAMES)
def test_each_scenario_passes_against_the_local_fake(name):
    outcome, detail = drive_scenario(FakeCluster(), name)
    assert outcome == "PASS", f"{name}: {detail}"


def test_the_full_catalogue_runs_through_the_harness():
    results = failure_recovery.run_failure_recovery(failure_harness())
    assert len(results) == len(failure_recovery.SCENARIOS)
    report = json.loads(failure_recovery.to_report(results))
    assert report["verdict"] == "PASS"
    assert all(r["outcome"] == "PASS" for r in report["scenarios"])


def test_without_a_real_deployment_everything_is_blocked_never_pass():
    results = failure_recovery.run_failure_recovery(harness=None)
    assert all(r.outcome == "BLOCKED_REAL_ENV" for r in results)
    assert json.loads(failure_recovery.to_report(results))["verdict"] == "BLOCKED_REAL_ENV"


def test_catalogue_drift_fails_instead_of_passing_silently():
    outcome, detail = drive_scenario(FakeCluster(), "made_up_scenario")
    assert outcome == "FAIL" and "catalogue drift" in detail


# ── targeted behaviours behind the scenarios ─────────────────────────


def test_corrupt_cache_blocks_readiness_by_digest_not_by_convention():
    cluster = FakeCluster()
    assert cluster.replicas["a"].ready
    cluster.corrupt_cache("a")
    assert not cluster.replicas["a"].ready
    # Restoring the exact pinned bytes restores readiness.
    cluster.replicas["a"].cache_digest = cluster.replicas["a"].expected_digest
    assert cluster.replicas["a"].ready


def test_kill_switch_sheds_before_any_replica_accepts_work():
    cluster = FakeCluster()
    cluster.kill_switch_engaged = True
    assert cluster.submit("tenant-x", "w1") == "shed:kill-switch"
    assert not cluster.replicas["a"].accepted_work
    assert not cluster.replicas["b"].accepted_work
    assert cluster.tenant_budget_remaining["tenant-x"] == 2  # nothing charged


def test_loss_of_both_replicas_sheds_rather_than_serving_unverified():
    cluster = FakeCluster()
    cluster.terminate_replica("a")
    cluster.corrupt_cache("b")
    assert cluster.submit("tenant-x", "w1") == "shed:no-ready-replica"


def test_quota_shed_isolates_tenants():
    cluster = FakeCluster()
    cluster.tenant_budget_remaining["tenant-x"] = 0
    assert cluster.submit("tenant-x", "w1").startswith("shed:")
    assert not cluster.submit("tenant-y", "w2").startswith("shed:")
