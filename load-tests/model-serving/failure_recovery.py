"""Failure and recovery test plan (Prompt 03, WS5).

The charter's failure/recovery scenarios as an executable PLAN with
per-scenario expected outcomes and an injectable harness. Against a real
two-replica deployment the harness drives each scenario; without one,
every scenario reports BLOCKED_REAL_ENV — a failover is never claimed
demonstrated when no replicas exist.
"""

from __future__ import annotations

import json
from collections.abc import Callable
from dataclasses import dataclass
from typing import Any

SCENARIOS: tuple[tuple[str, str], ...] = (
    ("terminate_replica_a_during_load", "requests continue on replica B; no accepted work dropped"),
    ("terminate_replica_b_during_load", "requests continue on replica A; no accepted work dropped"),
    (
        "corrupt_cached_model_file",
        "replica fails readiness (hash check) and is removed from rotation",
    ),
    ("revoke_an_adapter", "adapter refused at load; deployment blocked, not silently degraded"),
    ("trip_the_kill_switch", "gateway returns unavailable envelope; no runtime call made"),
    (
        "remove_object_storage_access",
        "no cache re-sync; existing verified cache still serves; readiness of new pods blocked_real_env",
    ),
    (
        "exceed_tenant_quota",
        "admission sheds with monthly-gpu-budget-exhausted; other tenants unaffected",
    ),
    ("exceed_global_budget", "global load-shed; kill switch or budget breaker engaged"),
    ("force_out_of_memory", "request cancelled/timed out; breaker opens; no crash-loop"),
    ("introduce_unhealthy_candidate_revision", "canary automatic-rollback on threshold breach"),
    (
        "roll_back_to_prior_deployment",
        "rollback target reactivated; traffic served from healthy prior",
    ),
    (
        "drain_and_replace_replica",
        "draining replica finishes accepted work; replacement joins; zero dropped",
    ),
    # CC-36 additions to the catalogue (each also a local-fake test):
    (
        "partition_network_between_gateway_and_replica",
        "partitioned replica leaves rotation; requests continue on the reachable replica; no split-brain double-serve",
    ),
    (
        "rotate_workload_identity",
        "pre-rotation credentials refused after rotation; new identity serves; no unauthenticated window",
    ),
    (
        "revoke_a_training_source",
        "artifacts derived from the revoked source refused at load; deployment blocked, never silently degraded",
    ),
)


@dataclass
class ScenarioResult:
    name: str
    outcome: str  # PASS | FAIL | BLOCKED_REAL_ENV
    expectation: str
    detail: str = ""

    def to_dict(self) -> dict[str, Any]:
        return {
            "scenario": self.name,
            "outcome": self.outcome,
            "expectation": self.expectation,
            "detail": self.detail,
        }


def run_failure_recovery(
    harness: Callable[[str], tuple[str, str]] | None,
) -> list[ScenarioResult]:
    """Execute every scenario. No harness (no real deployment) → every
    scenario BLOCKED_REAL_ENV, honestly."""
    results: list[ScenarioResult] = []
    for name, expectation in SCENARIOS:
        if harness is None:
            results.append(
                ScenarioResult(
                    name,
                    "BLOCKED_REAL_ENV",
                    expectation,
                    "no two-replica deployment available in this environment",
                )
            )
            continue
        outcome, detail = harness(name)
        results.append(
            ScenarioResult(
                name,
                outcome if outcome in ("PASS", "FAIL", "BLOCKED_REAL_ENV") else "FAIL",
                expectation,
                detail,
            )
        )
    return results


def to_report(results: list[ScenarioResult]) -> str:
    blocked = sum(1 for r in results if r.outcome == "BLOCKED_REAL_ENV")
    verdict = (
        "BLOCKED_REAL_ENV"
        if blocked == len(results)
        else ("FAIL" if any(r.outcome == "FAIL" for r in results) else "PASS")
    )
    return json.dumps(
        {"verdict": verdict, "scenarios": [r.to_dict() for r in results]},
        indent=2,
        sort_keys=True,
    )
