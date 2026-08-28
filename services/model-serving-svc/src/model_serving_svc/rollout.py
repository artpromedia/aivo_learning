"""Shadow/canary rollout controller (Prompt 03, WS6).

Implements the EXISTING deployment ladder (offline → shadow → staging →
canary → production) for traffic decisions — this module decides WHERE a
request routes and WHEN a canary must roll back; it creates no new
promotion mechanism (registration stays in routes/deployments.py behind
the ADR-0018 receipt gate).

Shadow rules (structural):
  * the existing production response remains authoritative — the shadow
    result is computed alongside and NEVER returned to the learner;
  * candidate failure cannot affect the learner response;
  * comparisons store DIGESTS and classifications, never raw learner
    content;
  * nothing in a shadow result updates learner state.

Canary rules (structural):
  * configurable stages (1 → 5 → 25 → 50 → 100 percent), tenant-sticky
    via deterministic hashing (no per-request flapping);
  * a stage NEVER advances merely because a timer elapsed — advancing
    requires every gate below AND a recorded human release-authority
    approval;
  * automatic ROLLBACK on threshold breach requires no human; promotion
    always does.

Stage-advance gates (every one must hold):
  minimum sample size · approved scorecard · no unresolved P0 incident ·
  no cross-tenant violation · no PII leakage · no safety regression · no
  schema regression · latency within SLO · cost within budget · rollback
  target healthy · human release-authority approval.
"""
from __future__ import annotations

import hashlib
import json
from dataclasses import dataclass, field
from typing import Any

CANARY_STAGES: tuple[int, ...] = (1, 5, 25, 50, 100)

ADVANCE_GATES: tuple[str, ...] = (
    "minimum_sample_size",
    "approved_scorecard",
    "no_unresolved_p0_incident",
    "no_cross_tenant_violation",
    "no_pii_leakage",
    "no_safety_regression",
    "no_schema_regression",
    "latency_within_slo",
    "cost_within_budget",
    "rollback_target_healthy",
    "human_release_authority_approval",
)

#: Breaching any of these triggers AUTOMATIC rollback (no human needed).
ROLLBACK_TRIGGERS: tuple[str, ...] = (
    "cross_tenant_violation",
    "pii_leakage",
    "safety_regression",
    "schema_regression",
    "latency_slo_breach",
    "cost_budget_breach",
    "error_rate_breach",
)


def canary_bucket(tenant_boundary: str, deployment_id: str, salt: str) -> int:
    """Deterministic [0,100) bucket — tenant-sticky, unpredictable without
    the server-side salt (never raw tenant hashing)."""
    digest = hashlib.sha256(
        f"aivo-canary/{salt}/{deployment_id}/{tenant_boundary}".encode()
    ).digest()
    return int.from_bytes(digest[:8], "big") % 100


def routes_to_canary(
    tenant_boundary: str,
    deployment_id: str,
    stage_percent: int,
    salt: str,
) -> bool:
    if stage_percent <= 0:
        return False
    if stage_percent >= 100:
        return True
    return canary_bucket(tenant_boundary, deployment_id, salt) < stage_percent


# ── Shadow comparison (no raw learner content, no learner-state writes) ─


def shadow_comparison_record(
    request_id: str,
    production_output: str,
    shadow_output: str | None,
    shadow_error: str | None,
    classifications: dict[str, Any],
    latency_ms: dict[str, int],
    cost_usd: dict[str, float],
) -> dict[str, Any]:
    """The stored shadow evidence: digests + classifications only.

    The learner sees ONLY the production output (returned elsewhere); a
    shadow failure appears here as evidence and nowhere else. There is no
    field in this record that any learner-state writer consumes.
    """
    return {
        "kind": "shadow-comparison",
        "requestId": request_id,
        "productionDigest": "sha256:" + hashlib.sha256(production_output.encode()).hexdigest(),
        "shadowDigest": (
            "sha256:" + hashlib.sha256(shadow_output.encode()).hexdigest()
            if shadow_output is not None
            else None
        ),
        "shadowAvailable": shadow_output is not None,
        "shadowError": shadow_error,
        "agrees": (
            shadow_output == production_output if shadow_output is not None else None
        ),
        # quality/safety/schema/latency/cost classifications — labels only.
        "classifications": dict(classifications),
        "latencyMs": dict(latency_ms),
        "costUsd": dict(cost_usd),
        "learnerStateWrites": 0,  # structurally: this record feeds no writer
    }


# ── Canary state machine ──────────────────────────────────────────────


@dataclass
class GateEvidence:
    """One gate's evidence row."""

    gate: str
    passed: bool
    detail: str = ""

    def to_dict(self) -> dict[str, Any]:
        return {"gate": self.gate, "passed": self.passed, "detail": self.detail}


@dataclass
class CanaryState:
    """One candidate's canary rollout."""

    deployment_id: str
    rollback_deployment_id: str
    stage_percent: int = 0
    stages: tuple[int, ...] = CANARY_STAGES
    rolled_back: bool = False
    rollback_reason: str | None = None
    history: list[dict[str, Any]] = field(default_factory=list)

    def next_stage(self) -> int | None:
        for stage in self.stages:
            if stage > self.stage_percent:
                return stage
        return None

    # ── advancing (human-gated, never timer-driven) ──────────────────

    def evaluate_advance(
        self,
        evidence: list[GateEvidence],
        human_approval: dict[str, Any] | None,
    ) -> tuple[bool, list[str]]:
        """(may_advance, blockers). Every gate must hold; the human
        release-authority approval is itself a gate and must be a dated,
        attributed record — a timer is never a reason."""
        blockers: list[str] = []
        provided = {e.gate: e for e in evidence}
        for gate in ADVANCE_GATES:
            if gate == "human_release_authority_approval":
                continue
            row = provided.get(gate)
            if row is None:
                blockers.append(f"gate-missing:{gate}")
            elif not row.passed:
                blockers.append(f"gate-failed:{gate}:{row.detail}")
        if not human_approval:
            blockers.append("human-approval-missing: promotion always requires the release authority")
        else:
            for fieldname in ("approver", "decidedAt", "rationale"):
                if not str(human_approval.get(fieldname, "")).strip():
                    blockers.append(f"human-approval-incomplete:{fieldname}")
        if self.rolled_back:
            blockers.append("canary-rolled-back: restart the rollout with a new candidate")
        return (not blockers, blockers)

    def advance(
        self,
        evidence: list[GateEvidence],
        human_approval: dict[str, Any] | None,
    ) -> dict[str, Any]:
        ok, blockers = self.evaluate_advance(evidence, human_approval)
        target = self.next_stage()
        record: dict[str, Any] = {
            "action": "advance",
            "from": self.stage_percent,
            "to": target if ok else self.stage_percent,
            "approved": ok,
            "blockers": blockers,
            "evidence": [e.to_dict() for e in evidence],
            "humanApproval": human_approval,
        }
        if ok and target is not None:
            self.stage_percent = target
        elif ok and target is None:
            record["blockers"] = ["already-at-100-percent"]
            record["approved"] = False
        self.history.append(record)
        return record

    # ── automatic rollback (threshold breach; no human required) ─────

    def check_and_rollback(self, breaches: dict[str, Any]) -> dict[str, Any] | None:
        """Roll back automatically on any trigger breach. Returns the
        rollback record, or None when no trigger fired."""
        fired = [t for t in ROLLBACK_TRIGGERS if breaches.get(t)]
        if not fired or self.rolled_back:
            return None
        self.rolled_back = True
        self.rollback_reason = ",".join(fired)
        self.stage_percent = 0
        record = {
            "action": "automatic-rollback",
            "triggers": fired,
            "rollbackDeploymentId": self.rollback_deployment_id,
            "detail": {t: breaches.get(t) for t in fired},
        }
        self.history.append(record)
        return record

    def to_dict(self) -> dict[str, Any]:
        return {
            "deploymentId": self.deployment_id,
            "rollbackDeploymentId": self.rollback_deployment_id,
            "stagePercent": self.stage_percent,
            "stages": list(self.stages),
            "rolledBack": self.rolled_back,
            "rollbackReason": self.rollback_reason,
            "history": list(self.history),
        }

    def digest(self) -> str:
        canonical = json.dumps(self.to_dict(), sort_keys=True, separators=(",", ":"))
        return "sha256:" + hashlib.sha256(canonical.encode()).hexdigest()
