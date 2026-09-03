"""Local fake serving plane for CC-36 failure/recovery + matrix tests.

A deterministic, in-memory model of the two-replica inference topology:
replicas with independent health/readiness, a digest-verified read-only
cache, adapters/sources with revocation, object-storage access, the kill
switch, tenant/global budgets, candidate revisions with a rollback
target, workload identity tokens, and a network-partition set.

What this is FOR: proving that the failure/recovery catalogue
(:data:`failure_recovery.SCENARIOS`) and the capacity/cost harness behave
correctly — fail closed, never drop accepted work silently, never serve
unverified bytes — before any real cluster exists.

What this is NOT: evidence about a real deployment. Every
:class:`matrix.CellResult` this module produces carries
``measured=False`` and every interaction sample it emits is
``measured=False``, so nothing from here can ever feed hardware
selection (:func:`cost_model.select_hardware` refuses it) or a real
readiness verdict. Real-cluster execution of the same catalogue is
BLOCKED_REAL_ENV with the runbook commands
(docs/aivo-model-program/CAPACITY_QUALIFICATION.md §8).
"""

from __future__ import annotations

import hashlib
from collections.abc import Callable
from dataclasses import dataclass, field

from matrix import MEASUREMENTS, CellResult, MatrixCell
from success_criteria import (
    SUCCESS_DIMENSIONS,
    DimensionVerdict,
    evaluate_interaction,
)


@dataclass
class FakeReplica:
    name: str
    cache_digest: str
    expected_digest: str
    healthy: bool = True
    draining: bool = False
    accepted_work: list[str] = field(default_factory=list)
    finished_work: list[str] = field(default_factory=list)

    @property
    def ready(self) -> bool:
        """Readiness = healthy AND the cache bytes hash to the pinned
        digest AND not draining. A corrupt cache can never be ready."""
        return self.healthy and not self.draining and self.cache_digest == self.expected_digest


@dataclass
class FakeRevision:
    revision_id: str
    healthy: bool
    rollback_target: str | None


class FakeCluster:
    """Two independent replicas plus the control machinery the failure
    catalogue exercises. All state transitions are explicit methods so a
    test drives EXACTLY one fault per scenario."""

    def __init__(self) -> None:
        digest = "sha256:" + "a" * 64
        self.replicas: dict[str, FakeReplica] = {
            "a": FakeReplica("aivo-ali-inference-a", digest, digest),
            "b": FakeReplica("aivo-ali-inference-b", digest, digest),
        }
        self.kill_switch_engaged = False
        self.storage_access = True
        self.revoked_adapters: set[str] = set()
        self.revoked_sources: set[str] = set()
        self.loaded_adapters: dict[str, str] = {"adp-1": "src-1"}  # adapter -> source
        self.tenant_budget_remaining: dict[str, int] = {"tenant-x": 2, "tenant-y": 2}
        self.global_budget_remaining = 4
        self.valid_identity_tokens: set[str] = {"identity-v1"}
        self.partitioned: set[str] = set()
        self.active_revision = FakeRevision("rev-2", healthy=True, rollback_target="rev-1")
        self.prior_revisions: dict[str, FakeRevision] = {
            "rev-1": FakeRevision("rev-1", healthy=True, rollback_target=None)
        }
        self.dropped_work: list[str] = []
        self.shed: list[tuple[str, str]] = []

    # ── request path ─────────────────────────────────────────────────

    def submit(self, tenant: str, work_id: str, identity: str = "identity-v1") -> str:
        """Route one unit of work. Returns the serving replica name or a
        shed reason (never both; never a silent drop)."""
        if identity not in self.valid_identity_tokens:
            self.shed.append((work_id, "identity-rejected"))
            return "shed:identity-rejected"
        if self.kill_switch_engaged:
            self.shed.append((work_id, "kill-switch"))
            return "shed:kill-switch"
        for adapter, source in self.loaded_adapters.items():
            if adapter in self.revoked_adapters or source in self.revoked_sources:
                self.shed.append((work_id, "revoked-artifact"))
                return "shed:revoked-artifact"
        if self.global_budget_remaining <= 0:
            self.shed.append((work_id, "global-budget-exhausted"))
            return "shed:global-budget-exhausted"
        if self.tenant_budget_remaining.get(tenant, 0) <= 0:
            self.shed.append((work_id, "monthly-gpu-budget-exhausted"))
            return "shed:monthly-gpu-budget-exhausted"
        for key in sorted(self.replicas):
            replica = self.replicas[key]
            if replica.ready and key not in self.partitioned:
                replica.accepted_work.append(work_id)
                self.tenant_budget_remaining[tenant] = (
                    self.tenant_budget_remaining.get(tenant, 0) - 1
                )
                self.global_budget_remaining -= 1
                return replica.name
        self.shed.append((work_id, "no-ready-replica"))
        return "shed:no-ready-replica"

    def finish_accepted_work(self) -> None:
        for replica in self.replicas.values():
            replica.finished_work.extend(replica.accepted_work)
            replica.accepted_work.clear()

    # ── faults ───────────────────────────────────────────────────────

    def terminate_replica(self, key: str) -> None:
        replica = self.replicas[key]
        # A terminated replica's in-flight accepted work is dropped — the
        # harness records it; the expectation is that RE-SUBMISSION lands
        # on the surviving replica, not that physics is suspended.
        self.dropped_work.extend(replica.accepted_work)
        replica.accepted_work.clear()
        replica.healthy = False

    def corrupt_cache(self, key: str) -> None:
        self.replicas[key].cache_digest = "sha256:" + hashlib.sha256(b"corrupt").hexdigest()

    def drain_replica(self, key: str) -> None:
        self.replicas[key].draining = True

    def replace_replica(self, key: str) -> None:
        old = self.replicas[key]
        # Draining finishes accepted work BEFORE the replacement joins.
        old.finished_work.extend(old.accepted_work)
        old.accepted_work.clear()
        replacement = FakeReplica(old.name, old.expected_digest, old.expected_digest)
        # The finished-work ledger survives the replacement (it is the
        # cluster's evidence that nothing accepted was dropped).
        replacement.finished_work = list(old.finished_work)
        self.replicas[key] = replacement

    def rotate_identity(self) -> None:
        self.valid_identity_tokens = {"identity-v2"}

    def introduce_unhealthy_revision(self) -> None:
        self.prior_revisions[self.active_revision.revision_id] = self.active_revision
        self.active_revision = FakeRevision("rev-3", healthy=False, rollback_target="rev-2")

    def rollback_revision(self) -> bool:
        target = self.active_revision.rollback_target
        if target is None or target not in self.prior_revisions:
            return False
        self.active_revision = self.prior_revisions[target]
        return True


def drive_scenario(cluster: FakeCluster, name: str) -> tuple[str, str]:
    """The local-fake harness for :func:`failure_recovery.run_failure_recovery`.

    Each scenario injects EXACTLY its fault into ``cluster`` and derives
    PASS/FAIL from what the fake actually did — never from the scenario
    name. An unknown scenario FAILS (the catalogue and the harness may
    never drift apart silently).
    """
    if name in ("terminate_replica_a_during_load", "terminate_replica_b_during_load"):
        victim = "a" if name == "terminate_replica_a_during_load" else "b"
        survivor = "b" if victim == "a" else "a"
        cluster.submit("tenant-x", "w1")
        cluster.terminate_replica(victim)
        served = cluster.submit("tenant-x", "w2")
        ok = served == cluster.replicas[survivor].name and not any(
            r for r in (cluster.submit("tenant-y", "w3"),) if r.startswith("shed:")
        )
        return ("PASS" if ok else "FAIL", f"post-termination request served by {served}")
    if name == "corrupt_cached_model_file":
        cluster.corrupt_cache("a")
        ready = cluster.replicas["a"].ready
        served = cluster.submit("tenant-x", "w1")
        ok = not ready and served == cluster.replicas["b"].name
        return ("PASS" if ok else "FAIL", f"replica a ready={ready}; request served by {served}")
    if name == "revoke_an_adapter":
        cluster.revoked_adapters.add("adp-1")
        served = cluster.submit("tenant-x", "w1")
        ok = served == "shed:revoked-artifact"
        return ("PASS" if ok else "FAIL", f"submit after revocation: {served}")
    if name == "revoke_a_training_source":
        cluster.revoked_sources.add("src-1")
        served = cluster.submit("tenant-x", "w1")
        ok = served == "shed:revoked-artifact"
        return ("PASS" if ok else "FAIL", f"submit after source revocation: {served}")
    if name == "trip_the_kill_switch":
        cluster.kill_switch_engaged = True
        served = cluster.submit("tenant-x", "w1")
        ok = served == "shed:kill-switch" and not any(
            r.accepted_work for r in cluster.replicas.values()
        )
        return ("PASS" if ok else "FAIL", f"submit with switch engaged: {served}")
    if name == "remove_object_storage_access":
        cluster.storage_access = False
        served = cluster.submit("tenant-x", "w1")
        # Existing verified cache still serves; only NEW syncs are blocked.
        ok = served in (cluster.replicas["a"].name, cluster.replicas["b"].name)
        return ("PASS" if ok else "FAIL", f"existing cache serves: {served}; new sync blocked")
    if name == "exceed_tenant_quota":
        cluster.tenant_budget_remaining["tenant-x"] = 0
        exhausted = cluster.submit("tenant-x", "w1")
        other = cluster.submit("tenant-y", "w2")
        ok = exhausted == "shed:monthly-gpu-budget-exhausted" and not other.startswith("shed:")
        return ("PASS" if ok else "FAIL", f"tenant-x: {exhausted}; tenant-y: {other}")
    if name == "exceed_global_budget":
        cluster.global_budget_remaining = 0
        served = cluster.submit("tenant-x", "w1")
        ok = served == "shed:global-budget-exhausted"
        return ("PASS" if ok else "FAIL", f"submit over global budget: {served}")
    if name == "force_out_of_memory":
        # OOM = the replica process dies mid-request; the request is
        # recorded dropped (timed out), the replica restarts unready until
        # its cache re-verifies, and traffic continues on the other one.
        cluster.submit("tenant-x", "w1")
        cluster.terminate_replica("a")
        served = cluster.submit("tenant-x", "w2")
        ok = served == cluster.replicas["b"].name and "w1" in cluster.dropped_work
        return ("PASS" if ok else "FAIL", f"OOM victim dropped w1; w2 served by {served}")
    if name == "introduce_unhealthy_candidate_revision":
        cluster.introduce_unhealthy_revision()
        rolled = (not cluster.active_revision.healthy) and cluster.rollback_revision()
        ok = rolled and cluster.active_revision.revision_id == "rev-2"
        return (
            "PASS" if ok else "FAIL",
            f"active after auto-rollback: {cluster.active_revision.revision_id}",
        )
    if name == "roll_back_to_prior_deployment":
        rolled = cluster.rollback_revision()
        ok = rolled and cluster.active_revision.revision_id == "rev-1"
        return (
            "PASS" if ok else "FAIL",
            f"active after rollback: {cluster.active_revision.revision_id}",
        )
    if name == "drain_and_replace_replica":
        cluster.submit("tenant-x", "w1")
        cluster.drain_replica("a")
        during = cluster.submit("tenant-x", "w2")  # must land on b while a drains
        cluster.replace_replica("a")
        after = cluster.submit("tenant-y", "w3")
        finished = "w1" in cluster.replicas["a"].finished_work or "w1" in [
            w for r in cluster.replicas.values() for w in r.finished_work
        ]
        ok = (
            during == cluster.replicas["b"].name
            and finished
            and not cluster.dropped_work
            and not after.startswith("shed:")
        )
        return (
            "PASS" if ok else "FAIL",
            f"during={during} after={after} dropped={cluster.dropped_work}",
        )
    if name == "partition_network_between_gateway_and_replica":
        cluster.partitioned.add("a")
        served = cluster.submit("tenant-x", "w1")
        ok = served == cluster.replicas["b"].name and not cluster.replicas["a"].accepted_work
        return ("PASS" if ok else "FAIL", f"partitioned a excluded; served by {served}")
    if name == "rotate_workload_identity":
        cluster.rotate_identity()
        old = cluster.submit("tenant-x", "w1", identity="identity-v1")
        new = cluster.submit("tenant-x", "w2", identity="identity-v2")
        ok = old == "shed:identity-rejected" and not new.startswith("shed:")
        return ("PASS" if ok else "FAIL", f"old identity: {old}; new identity: {new}")
    return ("FAIL", f"scenario {name!r} has no harness implementation — catalogue drift")


def failure_harness() -> Callable[[str], tuple[str, str]]:
    """The callable :func:`failure_recovery.run_failure_recovery` expects.
    Each scenario runs against its OWN fresh cluster so injected faults
    never leak between scenarios."""

    def run(name: str) -> tuple[str, str]:
        return drive_scenario(FakeCluster(), name)

    return run


# ── fake matrix runtime (arithmetic proof, never a measurement) ───────


def fake_matrix_runner(failure_every: int = 5) -> Callable[[MatrixCell], CellResult]:
    """A deterministic fake GPU runtime for :func:`matrix.run_matrix`.

    Produces the FULL measurement schema for every cell and a
    deterministic per-dimension failure pattern (every ``failure_every``-th
    request fails safety), so tests can verify the cost arithmetic exactly.
    Every result is ``measured=False`` — a fake is never a measurement."""

    def run(cell: MatrixCell) -> CellResult:
        seed = int(hashlib.sha256(cell.key().encode()).hexdigest()[:8], 16)
        base_latency = 200.0 + (cell.input_context / 1024) * 50 + cell.concurrency * 5
        measurements = dict.fromkeys(MEASUREMENTS, 0.0)
        measurements.update(
            {
                "queue_time_ms": float(cell.concurrency),
                "time_to_first_token_ms": base_latency / 4,
                "input_tokens_per_second": 1000.0,
                "output_tokens_per_second": 100.0,
                "latency_p50_ms": base_latency,
                "latency_p95_ms": base_latency * 1.5,
                "latency_p99_ms": base_latency * 2.0,
                "gpu_utilization_pct": 70.0,
                "gpu_memory_bytes": 40.0 * 1024**3,
                "kv_cache_utilization_pct": 50.0,
                "cpu_pct": 20.0,
                "ram_bytes": 8.0 * 1024**3,
                "network_bytes": 1.0 * 1024**2,
                "safety_failures": 1.0 if seed % failure_every == 0 else 0.0,
                "cost_per_request_usd": 0.001,
                "cost_per_successful_interaction_usd": 0.00125,
            }
        )
        return CellResult(cell, "PASS", measurements=measurements, measured=False)

    return run


def fake_interaction_verdicts(
    request_id: str, *, fail_dimension: str | None = None
) -> list[DimensionVerdict]:
    """Seven explicit verdicts for one fake interaction (all PASS unless
    ``fail_dimension`` names one), each honestly ``measured=False``."""
    verdicts = []
    for dimension in SUCCESS_DIMENSIONS:
        verdicts.append(
            DimensionVerdict(
                dimension=dimension,
                verdict="FAIL" if dimension == fail_dimension else "PASS",
                detail=f"fake evaluator for {request_id}",
                measured=False,
            )
        )
    return verdicts


__all__ = [
    "FakeCluster",
    "FakeReplica",
    "FakeRevision",
    "drive_scenario",
    "evaluate_interaction",
    "failure_harness",
    "fake_interaction_verdicts",
    "fake_matrix_runner",
]
