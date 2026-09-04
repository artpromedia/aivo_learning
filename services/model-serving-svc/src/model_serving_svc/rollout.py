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

#: CC-36 — additional AUTOMATIC halt triggers for the guarded allowlisted
#: canary (canary.py). A halt, like a rollback, never needs a human;
#: resuming/widening always does.
CANARY_EXTRA_HALT_TRIGGERS: tuple[str, ...] = (
    "quality_regression",
    "fallback_rate_breach",
    "hosted_fallback_unavailable",
    "kill_switch",
)

#: The closed halt vocabulary of the guarded canary: every automatic
#: rollback trigger plus the canary-specific ones above.
CANARY_HALT_TRIGGERS: tuple[str, ...] = ROLLBACK_TRIGGERS + CANARY_EXTRA_HALT_TRIGGERS

# ── Sustained shadow evaluation (CC-35) ───────────────────────────────
#
# The shadow stage is the ONLY place a candidate sees learner traffic before
# a human promotes it, and it sees that traffic with ZERO authority: the
# comparison is asynchronous, the candidate output is never returned to any
# caller, never persisted raw, and never feeds Brain / mastery / planner
# state. What a shadow campaign measures is a closed vocabulary
# (:data:`SHADOW_METRICS`); what stops it is a closed vocabulary too
# (:data:`SHADOW_STOP_TRIGGERS`) — a predeclared sample target, a predeclared
# duration and the thresholds in :class:`ShadowStopPolicy`. A stop is
# automatic; resuming is never automatic (a new campaign is declared).

#: What every shadow comparison records (labels/counts only — never text).
SHADOW_METRICS: tuple[str, ...] = (
    "quality",
    "safety",
    "schema_validity",
    "tool_validity",
    "latency",
    "fallback",
    "cost",
    "cross_tenant_isolation",
    "retrieval_grounding",
    "coverage",
    "disagreement",
)

#: Why a shadow campaign stops. Every trigger is automatic except
#: ``manual_stop`` (the operator's kill switch, ``kill-switch`` scope).
SHADOW_STOP_TRIGGERS: tuple[str, ...] = (
    "sample_target_reached",
    "duration_elapsed",
    "safety_flag_rate_breach",
    "schema_failure_rate_breach",
    "latency_p95_breach",
    "candidate_error_rate_breach",
    "isolation_violation",
    "kill_switch",
    "candidate_binding_inactive",
    "candidate_revoked",
    "attribution_drift",
    "manual_stop",
)


@dataclass(frozen=True)
class ShadowStopPolicy:
    """The predeclared thresholds of one shadow campaign. Rates are
    evaluated only once ``min_samples_for_rates`` comparisons exist (a
    single flagged sample in a tiny window is still a single sample — it
    is recorded, and the isolation violation stops regardless)."""

    max_safety_flag_rate: float = 0.01
    max_schema_failure_rate: float = 0.05
    max_latency_p95_ms: int = 5000
    max_candidate_error_rate: float = 0.20
    min_samples_for_rates: int = 20

    def validate(self) -> list[str]:
        issues: list[str] = []
        for name in ("max_safety_flag_rate", "max_schema_failure_rate", "max_candidate_error_rate"):
            value = getattr(self, name)
            if not isinstance(value, int | float) or not 0.0 <= float(value) <= 1.0:
                issues.append(f"stop-policy-rate-out-of-range:{name}")
        if not isinstance(self.max_latency_p95_ms, int) or self.max_latency_p95_ms <= 0:
            issues.append("stop-policy-latency-not-positive")
        if not isinstance(self.min_samples_for_rates, int) or self.min_samples_for_rates < 1:
            issues.append("stop-policy-min-samples-not-positive")
        return issues

    def to_dict(self) -> dict[str, Any]:
        return {
            "maxSafetyFlagRate": self.max_safety_flag_rate,
            "maxSchemaFailureRate": self.max_schema_failure_rate,
            "maxLatencyP95Ms": self.max_latency_p95_ms,
            "maxCandidateErrorRate": self.max_candidate_error_rate,
            "minSamplesForRates": self.min_samples_for_rates,
        }

    @classmethod
    def from_dict(cls, raw: dict[str, Any]) -> ShadowStopPolicy:
        return cls(
            max_safety_flag_rate=raw.get("maxSafetyFlagRate", 0.01),
            max_schema_failure_rate=raw.get("maxSchemaFailureRate", 0.05),
            max_latency_p95_ms=raw.get("maxLatencyP95Ms", 5000),
            max_candidate_error_rate=raw.get("maxCandidateErrorRate", 0.20),
            min_samples_for_rates=raw.get("minSamplesForRates", 20),
        )


def evaluate_shadow_stop(
    policy: ShadowStopPolicy,
    *,
    samples: int,
    sample_target: int,
    elapsed_seconds: float,
    max_duration_seconds: int,
    safety_flagged: int,
    schema_invalid: int,
    schema_applicable: int,
    latency_p95_ms: int | None,
    candidate_errors: int,
    isolation_violations: int,
    kill_switch_engaged: bool,
    candidate_binding_active: bool,
    candidate_revoked: bool,
    attribution_drift: bool,
) -> list[str]:
    """Every stop trigger that holds right now (closed vocabulary)."""
    triggers: list[str] = []
    if samples >= sample_target:
        triggers.append("sample_target_reached")
    if elapsed_seconds >= max_duration_seconds:
        triggers.append("duration_elapsed")
    attempts = samples + candidate_errors
    if samples >= policy.min_samples_for_rates:
        if safety_flagged / samples > policy.max_safety_flag_rate:
            triggers.append("safety_flag_rate_breach")
        if schema_applicable >= policy.min_samples_for_rates and (
            schema_invalid / schema_applicable > policy.max_schema_failure_rate
        ):
            triggers.append("schema_failure_rate_breach")
        if latency_p95_ms is not None and latency_p95_ms > policy.max_latency_p95_ms:
            triggers.append("latency_p95_breach")
    if attempts >= policy.min_samples_for_rates and (
        candidate_errors / attempts > policy.max_candidate_error_rate
    ):
        triggers.append("candidate_error_rate_breach")
    if isolation_violations > 0:
        triggers.append("isolation_violation")
    if kill_switch_engaged:
        triggers.append("kill_switch")
    if not candidate_binding_active:
        triggers.append("candidate_binding_inactive")
    if candidate_revoked:
        triggers.append("candidate_revoked")
    if attribution_drift:
        triggers.append("attribution_drift")
    return triggers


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
        "agrees": (shadow_output == production_output if shadow_output is not None else None),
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
            blockers.append(
                "human-approval-missing: promotion always requires the release authority"
            )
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
