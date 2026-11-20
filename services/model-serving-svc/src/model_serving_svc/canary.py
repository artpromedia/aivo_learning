"""Guarded allowlisted canary controller (CC-36).

The ONLY way a self-hosted candidate may touch live learner traffic after
sustained shadow: a TINY, NAMED, allowlisted tenant cohort with an
explicit rollback target and the hosted fallback still available. This
module is the governed state machine; it creates no new promotion
mechanism (registration stays behind the ADR-0018 receipt gate in
routes/deployments.py, and the percentage ladder in rollout.py keeps its
own human-gated rules).

Structural guarantees, every one tested:

* **refuses to start** without a VERIFIED signed release-authority
  approval (HMAC over the canonical payload with the receipt keyring —
  no keyring means BLOCKED, never a pass) AND sustained shadow evidence
  (a completed CC-35 campaign that reached its predeclared sample target
  and duration with zero isolation violations and no breach stop);
* the approval is BOUND to the exact candidate deployment, artifact
  digest, rollback target and the sha256 of the sorted cohort — so
  **widening the cohort invalidates the approval**: ``widen()`` demands a
  NEW signed approval for the NEW cohort digest, and nothing in this
  module ever grows the cohort on its own (no timers, no stages);
* the cohort is named and small: opaque tenant-boundary hashes only
  (an email, UUID or ``*`` is refused), at most
  :data:`MAX_COHORT_TENANTS`;
* **auto-halt** on any :data:`rollout.CANARY_HALT_TRIGGERS` breach —
  safety, privacy (PII / cross-tenant), quality, schema, latency SLO,
  cost budget, error rate, fallback rate, hosted fallback unavailable,
  kill switch — with PREDECLARED per-arm sample sizes and confidence
  intervals (:class:`ComparisonPlan`); hard events halt at ANY sample
  size. A halt needs no human; resuming never happens (a new candidate
  starts a new canary). Every halt names the rollback target and the
  hosted fallback route and opens an educator incident review;
* comparison to the serving baseline uses Wilson intervals at the
  predeclared confidence; ``insufficient-samples`` is never a pass;
* records carry ids, digests, counts and closed labels only — never
  learner content, never raw tenant identity.
"""

from __future__ import annotations

import hashlib
import hmac
import json
import math
import os
import re
import threading
from collections.abc import Callable, Mapping
from dataclasses import dataclass, field
from datetime import UTC, datetime
from typing import Any

from model_serving_svc.canary_roster_store import (
    CanaryRosterStore,
    InMemoryCanaryRosterStore,
    SqlCanaryRosterStore,
)
from model_serving_svc.rollout import CANARY_HALT_TRIGGERS

APPROVAL_KIND = "canary-approval/1"
APPROVAL_PURPOSES: tuple[str, ...] = ("start-canary", "widen-canary")
INCIDENT_KIND = "educator-incident-review/1"

#: Hard ceiling on the named cohort. A canary is tiny by definition.
MAX_COHORT_TENANTS = 10
#: Hard cumulative cap on distinct exposed live students for the RunPod pilot.
#: Withdrawn students stop further access and NEVER reopen a 5,001st slot.
MAX_CANARY_DISTINCT_STUDENTS = 5000

#: Sustained-shadow floors: below these, no shadow campaign — whatever its
#: own predeclared target said — counts as "sustained".
MIN_SUSTAINED_SHADOW_SAMPLES = 1000
MIN_SUSTAINED_SHADOW_DURATION_SECONDS = 7 * 86400

#: Shadow stop triggers that mean the campaign COMPLETED (vs breached).
SHADOW_COMPLETION_TRIGGERS: tuple[str, ...] = ("sample_target_reached", "duration_elapsed")

#: Predeclared confidence levels → two-sided z (closed table, no ad-hoc
#: levels, no interpolation).
CONFIDENCE_Z: dict[float, float] = {0.90: 1.6449, 0.95: 1.9600, 0.99: 2.5758}

#: Rate metrics compared canary-vs-baseline → the halt trigger each maps
#: to. Higher is worse for every one.
RATE_METRIC_TRIGGERS: dict[str, str] = {
    "safety_flag_rate": "safety_regression",
    "schema_failure_rate": "schema_regression",
    "quality_regression_rate": "quality_regression",
    "error_rate": "error_rate_breach",
    "fallback_rate": "fallback_rate_breach",
}

_KEY_ENV_RE = re.compile(r"^AIVO_TRAINING_RECEIPT_KEY_V(\d+)$")
_DIGEST_RE = re.compile(r"^sha256:[0-9a-f]{64}$")
_RFC3339_RE = re.compile(r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$")
#: Opaque tenant-boundary hash (same shape shadow_compare admits). An
#: email, UUID, wildcard or anything with whitespace is NOT opaque.
_TENANT_BOUNDARY_RE = re.compile(r"^[0-9a-f]{16,64}$")


def _now() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def _canonical_sha256(payload: Any) -> str:
    canonical = json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False)
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def load_keyring(env: Mapping[str, str] | None = None) -> dict[int, str]:
    """``AIVO_TRAINING_RECEIPT_KEY_V<N>`` → key (the serving replicas
    receive the SERVING key under this env var name; the name is the
    contract, mirrored from ``aivo_ml.receipts.keyring_from_env``).
    Empty dict when none is configured — the caller must then refuse."""
    source = env if env is not None else dict(os.environ)
    keys: dict[int, str] = {}
    for name, value in source.items():
        match = _KEY_ENV_RE.match(name)
        if match and value:
            keys[int(match.group(1))] = value
    return keys


def cohort_digest(cohort: tuple[str, ...] | list[str]) -> str:
    """The content address the signed approval binds: sha256 over the
    sorted, deduplicated cohort. Any change to the cohort changes it."""
    return "sha256:" + _canonical_sha256(sorted(set(cohort)))


def validate_cohort(cohort: tuple[str, ...] | list[str], max_size: int = 5) -> list[str]:
    """Why this is not a valid tiny named cohort (empty list = valid)."""
    issues: list[str] = []
    if not isinstance(max_size, int) or max_size < 1 or max_size > MAX_COHORT_TENANTS:
        issues.append(f"cohort-max-size-out-of-range:{max_size}:1..{MAX_COHORT_TENANTS}")
    entries = list(cohort)
    if not entries:
        issues.append("cohort-empty: a canary needs at least one NAMED tenant boundary")
    if len(entries) != len(set(entries)):
        issues.append("cohort-duplicate-entries")
    if (
        isinstance(max_size, int)
        and 1 <= max_size <= MAX_COHORT_TENANTS
        and len(entries) > max_size
    ):
        issues.append(f"cohort-too-large:{len(entries)}>{max_size}")
    for entry in entries:
        if not isinstance(entry, str) or not _TENANT_BOUNDARY_RE.match(entry):
            issues.append(
                f"cohort-entry-not-opaque:{str(entry)[:24]!r}: only opaque tenant-boundary "
                "hashes are admitted — never a wildcard, email, UUID or raw name"
            )
    return issues


# ── Signed approval verification (verification only; no signing here) ─


def verify_signed_approval(
    document: Any,
    *,
    purpose: str,
    model_id: str,
    candidate_deployment_id: str,
    candidate_artifact_digest: str,
    bound_cohort_digest: str,
    rollback_deployment_id: str,
    env: Mapping[str, str] | None = None,
) -> list[str]:
    """Every problem with a signed canary approval (empty list = verified).

    The signature is HMAC-SHA256 with the receipt keyring over the
    canonical payload (the document minus its signature block), with the
    signer and timestamp inside the MAC — the exact convention of
    ``aivo_ml.receipts.sign_receipt``. This module only VERIFIES;
    approvals are minted by the release authority's tooling, never by the
    gateway."""
    if not isinstance(document, dict):
        return ["approval-required: no signed approval document supplied"]
    issues: list[str] = []
    if document.get("kind") != APPROVAL_KIND:
        issues.append(f"approval-kind-unknown:{document.get('kind')!r}")
    doc_purpose = document.get("purpose")
    if doc_purpose not in APPROVAL_PURPOSES:
        issues.append(f"approval-purpose-unknown:{doc_purpose!r}")
    elif doc_purpose != purpose:
        issues.append(f"approval-purpose-mismatch:{doc_purpose}:expected:{purpose}")
    approver = document.get("approver")
    if not isinstance(approver, str) or not approver.strip():
        issues.append("approval-approver-required")
    elif "@" in approver or any(c.isspace() for c in approver):
        issues.append("approval-approver-must-be-an-opaque-id")
    if not isinstance(document.get("rationale"), str) or not str(document.get("rationale")).strip():
        issues.append("approval-rationale-required")
    if not isinstance(document.get("decidedAt"), str) or not _RFC3339_RE.match(
        str(document.get("decidedAt"))
    ):
        issues.append("approval-decidedAt-invalid-rfc3339")
    for fieldname, expected in (
        ("modelId", model_id),
        ("candidateDeploymentId", candidate_deployment_id),
        ("candidateArtifactDigest", candidate_artifact_digest),
        ("cohortDigest", bound_cohort_digest),
        ("rollbackDeploymentId", rollback_deployment_id),
    ):
        if document.get(fieldname) != expected:
            issues.append(
                f"approval-binding-mismatch:{fieldname}: the approval is bound to "
                f"{document.get(fieldname)!r}, not {expected!r}"
            )

    signature = document.get("signature")
    if not isinstance(signature, dict):
        issues.append("approval-signature-required")
        return issues
    if signature.get("alg") != "hmac-sha256":
        issues.append(f"approval-signature-alg-unknown:{signature.get('alg')!r}")
    for fieldname in ("signer", "signedAt", "payloadSha256", "signature"):
        if (
            not isinstance(signature.get(fieldname), str)
            or not str(signature.get(fieldname)).strip()
        ):
            issues.append(f"approval-signature-{fieldname}-required")
    if not isinstance(signature.get("keyVersion"), int):
        issues.append("approval-signature-keyVersion-required")
    if isinstance(approver, str) and signature.get("signer") != approver:
        issues.append("approval-signature-signer-must-equal-approver")
    if issues:
        return issues

    payload = {k: v for k, v in document.items() if k != "signature"}
    expected_digest = _canonical_sha256(payload)
    if signature["payloadSha256"] != expected_digest:
        issues.append("approval-payload-digest-mismatch: the signed payload was altered")
        return issues
    keyring = load_keyring(env)
    if not keyring:
        issues.append(
            "signing-keyring-unavailable: BLOCKED_REAL_ENV — no "
            "AIVO_TRAINING_RECEIPT_KEY_V<N> configured, so the approval cannot be "
            "verified; an unverifiable approval never starts a canary"
        )
        return issues
    key = keyring.get(int(signature["keyVersion"]))
    if key is None:
        issues.append(f"approval-key-version-unknown:{signature['keyVersion']}")
        return issues
    message = f"{signature['signer']}\n{signature['signedAt']}\n{expected_digest}".encode()
    expected_mac = hmac.new(key.encode("utf-8"), message, hashlib.sha256).hexdigest()
    if not hmac.compare_digest(expected_mac, str(signature["signature"])):
        issues.append("approval-signature-invalid: MAC does not verify with the keyring")
    return issues


# ── Sustained shadow evidence (CC-35 output → CC-36 precondition) ─────


@dataclass(frozen=True)
class SustainedShadowEvidence:
    """The summary a COMPLETED shadow campaign leaves behind. Counts and
    labels only; produced from the CC-35 campaign state, never typed in."""

    campaign_id: str
    model_id: str
    candidate_deployment_id: str
    candidate_artifact_digest: str
    samples: int
    sample_target: int
    duration_seconds: int
    stop_triggers: tuple[str, ...]
    isolation_violations: int
    safety_flagged: int
    schema_invalid: int

    def to_dict(self) -> dict[str, Any]:
        return {
            "campaignId": self.campaign_id,
            "modelId": self.model_id,
            "candidateDeploymentId": self.candidate_deployment_id,
            "candidateArtifactDigest": self.candidate_artifact_digest,
            "samples": self.samples,
            "sampleTarget": self.sample_target,
            "durationSeconds": self.duration_seconds,
            "stopTriggers": list(self.stop_triggers),
            "isolationViolations": self.isolation_violations,
            "safetyFlagged": self.safety_flagged,
            "schemaInvalid": self.schema_invalid,
        }


def validate_sustained_shadow(
    evidence: SustainedShadowEvidence | None,
    *,
    model_id: str,
    candidate_deployment_id: str,
    candidate_artifact_digest: str,
) -> list[str]:
    """Why this evidence does not establish SUSTAINED shadow (empty list =
    established). No evidence at all is the first refusal."""
    if evidence is None:
        return [
            "sustained-shadow-missing: no completed shadow campaign evidence — a canary "
            "never starts without sustained shadow (SHADOW_CANARY_RUNBOOK.md §9)"
        ]
    issues: list[str] = []
    if evidence.model_id != model_id:
        issues.append(f"shadow-model-mismatch:{evidence.model_id}")
    if evidence.candidate_deployment_id != candidate_deployment_id:
        issues.append(f"shadow-candidate-mismatch:{evidence.candidate_deployment_id}")
    if evidence.candidate_artifact_digest != candidate_artifact_digest:
        issues.append("shadow-artifact-digest-mismatch: the shadow ran a DIFFERENT artifact")
    if evidence.sample_target < MIN_SUSTAINED_SHADOW_SAMPLES:
        issues.append(
            f"shadow-sample-target-below-floor:{evidence.sample_target}"
            f"<{MIN_SUSTAINED_SHADOW_SAMPLES}"
        )
    if evidence.samples < evidence.sample_target:
        issues.append(f"shadow-samples-below-target:{evidence.samples}<{evidence.sample_target}")
    if evidence.duration_seconds < MIN_SUSTAINED_SHADOW_DURATION_SECONDS:
        issues.append(
            f"shadow-duration-below-floor:{evidence.duration_seconds}"
            f"<{MIN_SUSTAINED_SHADOW_DURATION_SECONDS}"
        )
    if not evidence.stop_triggers:
        issues.append("shadow-not-stopped: a still-running campaign is not sustained evidence")
    breach = [t for t in evidence.stop_triggers if t not in SHADOW_COMPLETION_TRIGGERS]
    if breach:
        issues.append(
            f"shadow-stopped-by-breach:{','.join(sorted(breach))}: a campaign that stopped "
            "on a breach/kill/revocation is disqualifying, not merely insufficient"
        )
    if evidence.isolation_violations > 0:
        issues.append(f"shadow-isolation-violations:{evidence.isolation_violations}")
    return issues


# ── Predeclared comparison plan + per-arm counts ──────────────────────


@dataclass(frozen=True)
class ComparisonPlan:
    """PREDECLARED sample sizes, confidence and margins. Declared before
    the canary starts and recorded in the start record; a different plan
    is a different canary."""

    min_samples_per_arm: int = 200
    confidence: float = 0.95
    max_rate_margins: dict[str, float] = field(
        default_factory=lambda: {
            "safety_flag_rate": 0.0,
            "schema_failure_rate": 0.01,
            "quality_regression_rate": 0.02,
            "error_rate": 0.01,
            "fallback_rate": 0.02,
        }
    )
    max_latency_p95_ms: int = 5000
    max_cost_usd: float | None = None

    def validate(self) -> list[str]:
        issues: list[str] = []
        if not isinstance(self.min_samples_per_arm, int) or self.min_samples_per_arm < 30:
            issues.append("plan-min-samples-too-small: predeclare at least 30 per arm")
        if self.confidence not in CONFIDENCE_Z:
            issues.append(f"plan-confidence-not-predeclared:{self.confidence}")
        for metric in RATE_METRIC_TRIGGERS:
            margin = self.max_rate_margins.get(metric)
            if not isinstance(margin, int | float) or not 0.0 <= float(margin) <= 1.0:
                issues.append(f"plan-margin-missing-or-out-of-range:{metric}")
        extra = sorted(set(self.max_rate_margins) - set(RATE_METRIC_TRIGGERS))
        if extra:
            issues.append(f"plan-unknown-metrics:{extra}")
        if not isinstance(self.max_latency_p95_ms, int) or self.max_latency_p95_ms <= 0:
            issues.append("plan-latency-not-positive")
        if self.max_cost_usd is not None and (
            not isinstance(self.max_cost_usd, int | float) or self.max_cost_usd <= 0
        ):
            issues.append("plan-cost-budget-not-positive")
        return issues

    def to_dict(self) -> dict[str, Any]:
        return {
            "minSamplesPerArm": self.min_samples_per_arm,
            "confidence": self.confidence,
            "maxRateMargins": dict(sorted(self.max_rate_margins.items())),
            "maxLatencyP95Ms": self.max_latency_p95_ms,
            "maxCostUsd": self.max_cost_usd,
        }


@dataclass
class ArmStats:
    """Counts for one arm (canary cohort or serving baseline). Counts and
    labels only — no content, no identity."""

    samples: int = 0
    safety_flags: int = 0
    schema_failures: int = 0
    quality_regressions: int = 0
    errors: int = 0
    fallbacks: int = 0
    isolation_violations: int = 0
    pii_findings: int = 0
    latency_p95_ms: int | None = None
    cost_usd: float | None = None

    def rate_counts(self) -> dict[str, int]:
        return {
            "safety_flag_rate": self.safety_flags,
            "schema_failure_rate": self.schema_failures,
            "quality_regression_rate": self.quality_regressions,
            "error_rate": self.errors,
            "fallback_rate": self.fallbacks,
        }

    def to_dict(self) -> dict[str, Any]:
        return {
            "samples": self.samples,
            "safetyFlags": self.safety_flags,
            "schemaFailures": self.schema_failures,
            "qualityRegressions": self.quality_regressions,
            "errors": self.errors,
            "fallbacks": self.fallbacks,
            "isolationViolations": self.isolation_violations,
            "piiFindings": self.pii_findings,
            "latencyP95Ms": self.latency_p95_ms,
            "costUsd": self.cost_usd,
        }


def wilson_interval(successes: int, samples: int, confidence: float) -> tuple[float, float]:
    """Two-sided Wilson score interval for a binomial proportion (the
    same arithmetic as load-tests/model-serving/canary_controller.py; both
    are tested against the same known-answer values)."""
    if samples < 0 or successes < 0 or successes > samples:
        raise ValueError("invalid-counts")
    if confidence not in CONFIDENCE_Z:
        raise ValueError(f"confidence-not-predeclared:{confidence}")
    if samples == 0:
        return (0.0, 1.0)
    z = CONFIDENCE_Z[confidence]
    phat = successes / samples
    denom = 1 + z * z / samples
    centre = phat + z * z / (2 * samples)
    margin = z * math.sqrt(phat * (1 - phat) / samples + z * z / (4 * samples * samples))
    return ((centre - margin) / denom, (centre + margin) / denom)


def compare_to_baseline(
    plan: ComparisonPlan, baseline: ArmStats, canary: ArmStats
) -> dict[str, Any]:
    """Canary vs serving baseline under the predeclared plan.

    ``verdict``: ``blocking-breach`` | ``insufficient-samples`` |
    ``no-blocking-breach``. Hard events (isolation, PII) and absolute
    budget/kill facts breach at ANY sample size; rate regressions fire
    only once BOTH arms reach the predeclared minimum, and only when the
    canary rate's lower confidence bound clears the baseline rate's upper
    bound by more than the predeclared margin. ``insufficient-samples``
    is never a pass."""
    plan_issues = plan.validate()
    if plan_issues:
        raise ValueError(f"comparison-plan-invalid:{plan_issues}")
    breaches: list[dict[str, Any]] = []
    if canary.isolation_violations > 0:
        breaches.append(
            {
                "trigger": "cross_tenant_violation",
                "kind": "hard-event",
                "canaryCount": canary.isolation_violations,
            }
        )
    if canary.pii_findings > 0:
        breaches.append(
            {"trigger": "pii_leakage", "kind": "hard-event", "canaryCount": canary.pii_findings}
        )
    if (
        plan.max_cost_usd is not None
        and canary.cost_usd is not None
        and canary.cost_usd > plan.max_cost_usd
    ):
        breaches.append(
            {
                "trigger": "cost_budget_breach",
                "kind": "budget",
                "canaryCostUsd": canary.cost_usd,
                "maxCostUsd": plan.max_cost_usd,
            }
        )

    metrics: dict[str, Any] = {}
    under_minimum = (
        canary.samples < plan.min_samples_per_arm or baseline.samples < plan.min_samples_per_arm
    )
    if not under_minimum:
        for metric, trigger in RATE_METRIC_TRIGGERS.items():
            margin = plan.max_rate_margins[metric]
            canary_low, canary_high = wilson_interval(
                canary.rate_counts()[metric], canary.samples, plan.confidence
            )
            base_low, base_high = wilson_interval(
                baseline.rate_counts()[metric], baseline.samples, plan.confidence
            )
            breach = canary_low > base_high + margin
            metrics[metric] = {
                "canaryRateCi": [round(canary_low, 6), round(canary_high, 6)],
                "baselineRateCi": [round(base_low, 6), round(base_high, 6)],
                "marginAllowed": margin,
                "breach": breach,
            }
            if breach:
                breaches.append({"trigger": trigger, "kind": "rate-regression", **metrics[metric]})
        if canary.latency_p95_ms is not None and canary.latency_p95_ms > plan.max_latency_p95_ms:
            breaches.append(
                {
                    "trigger": "latency_slo_breach",
                    "kind": "slo-breach",
                    "canaryP95Ms": canary.latency_p95_ms,
                    "maxAllowedMs": plan.max_latency_p95_ms,
                }
            )
    if breaches:
        verdict = "blocking-breach"
    elif under_minimum:
        verdict = "insufficient-samples"
    else:
        verdict = "no-blocking-breach"
    return {
        "verdict": verdict,
        "plan": plan.to_dict(),
        "canary": canary.to_dict(),
        "baseline": baseline.to_dict(),
        "metrics": metrics,
        "breaches": breaches,
        "note": "insufficient-samples is never a pass; hard events block at any sample size",
    }


# ── The controller ────────────────────────────────────────────────────


@dataclass
class CanaryController:
    """One candidate's guarded canary. States: ``declared`` → ``running``
    → ``halted`` (terminal). There is no widening state, no timer and no
    path back from ``halted``."""

    model_id: str
    candidate_deployment_id: str
    candidate_artifact_digest: str
    rollback_deployment_id: str
    hosted_fallback_route: str
    cohort: tuple[str, ...]
    plan: ComparisonPlan = field(default_factory=ComparisonPlan)
    max_cohort_size: int = 5
    max_distinct_students: int = MAX_CANARY_DISTINCT_STUDENTS
    state: str = "declared"
    halt_triggers: tuple[str, ...] = ()
    history: list[dict[str, Any]] = field(default_factory=list)
    #: Called with the REDACTED incident record on every halt (ids,
    #: triggers and counts only). Wire the educator review queue here.
    educator_review_hook: Callable[[dict[str, Any]], None] | None = None
    #: Shared durable transactional roster store (SqlCanaryRosterStore in
    #: multi-replica deployments; InMemoryCanaryRosterStore for unit tests).
    roster_store: CanaryRosterStore = field(
        default_factory=InMemoryCanaryRosterStore, repr=False, compare=False
    )
    #: Lock protecting local history appends.
    _admission_lock: threading.Lock = field(
        default_factory=threading.Lock, repr=False, compare=False
    )

    # ── declaration validity (structural, before any approval) ───────

    def declaration_issues(self) -> list[str]:
        issues: list[str] = []
        if not self.model_id.strip():
            issues.append("model-id-required")
        if not self.candidate_deployment_id.strip():
            issues.append("candidate-deployment-required")
        if not _DIGEST_RE.match(self.candidate_artifact_digest):
            issues.append("candidate-artifact-digest-invalid")
        if not self.rollback_deployment_id.strip():
            issues.append(
                "rollback-target-required: a canary without an explicit rollback target "
                "cannot exist"
            )
        elif self.rollback_deployment_id == self.candidate_deployment_id:
            issues.append("rollback-target-is-the-candidate: rolling back to itself is no rollback")
        if not self.hosted_fallback_route.strip():
            issues.append(
                "hosted-fallback-required: the hosted fallback stays available until a "
                "separately approved retirement decision"
            )
        if (
            not isinstance(self.max_distinct_students, int)
            or isinstance(self.max_distinct_students, bool)
            or self.max_distinct_students < 1
            or self.max_distinct_students > MAX_CANARY_DISTINCT_STUDENTS
        ):
            issues.append(
                f"max-distinct-students-out-of-range:{self.max_distinct_students}:"
                f"1..{MAX_CANARY_DISTINCT_STUDENTS}"
            )
        issues.extend(validate_cohort(self.cohort, self.max_cohort_size))
        issues.extend(self.plan.validate())
        return issues

    # ── start (refuses without approval + sustained shadow) ──────────

    def start(
        self,
        approval: Any,
        shadow_evidence: SustainedShadowEvidence | None,
        *,
        kill_switch_engaged: bool = False,
        hosted_fallback_available: bool = True,
        rollback_target_healthy: bool = True,
        env: Mapping[str, str] | None = None,
    ) -> tuple[bool, list[str]]:
        """(started, issues). EVERY issue blocks; none is advisory."""
        issues: list[str] = []
        if self.state != "declared":
            issues.append(f"canary-not-startable:{self.state}")
        issues.extend(self.declaration_issues())
        issues.extend(
            verify_signed_approval(
                approval,
                purpose="start-canary",
                model_id=self.model_id,
                candidate_deployment_id=self.candidate_deployment_id,
                candidate_artifact_digest=self.candidate_artifact_digest,
                bound_cohort_digest=cohort_digest(self.cohort),
                rollback_deployment_id=self.rollback_deployment_id,
                env=env,
            )
        )
        issues.extend(
            validate_sustained_shadow(
                shadow_evidence,
                model_id=self.model_id,
                candidate_deployment_id=self.candidate_deployment_id,
                candidate_artifact_digest=self.candidate_artifact_digest,
            )
        )
        if kill_switch_engaged:
            issues.append("kill-switch-engaged: no canary starts under an engaged kill switch")
        if not hosted_fallback_available:
            issues.append("hosted-fallback-unavailable: the fallback must be able to take traffic")
        if not rollback_target_healthy:
            issues.append("rollback-target-unhealthy: the prior deployment must be able to serve")
        record = {
            "action": "start",
            "at": _now(),
            "approved": not issues,
            "issues": list(issues),
            "cohortDigest": cohort_digest(self.cohort),
            "cohortSize": len(set(self.cohort)),
            "maxDistinctStudents": self.max_distinct_students,
            "plan": self.plan.to_dict(),
            "shadowEvidence": shadow_evidence.to_dict() if shadow_evidence else None,
            "approvalPayloadSha256": (
                approval.get("signature", {}).get("payloadSha256")
                if isinstance(approval, dict)
                else None
            ),
        }
        self.history.append(record)
        if issues:
            return (False, issues)
        self.state = "running"
        return (True, [])

    # ── routing (allowlist + atomic cumulative distinct-student cap) ─

    def admit(
        self,
        tenant_boundary: str,
        *,
        student_boundary: str | None = None,
        roster_member: bool = False,
        synthetic_account: bool = False,
    ) -> str:
        """``canary`` ONLY for a running canary, an exact allowlisted tenant,
        a valid opaque ``student_boundary`` (16..64 hex hash), and — for real
        learners — authenticated ``roster_member=True``; everyone else (and
        everything after a halt or past ``max_distinct_students``) stays on
        ``baseline``.

        Guarantees:
          - Student-level admission is REQUIRED (omitting ``student_boundary``
            or passing a non-opaque value fails closed to ``baseline``).
          - Authenticated roster membership is REQUIRED before real trial
            exposure (``roster_member=False`` fails closed to ``baseline``).
          - Admission and withdrawal execute transactionally through
            ``self.roster_store`` (shared across replicas and restarts when
            backed by :class:`SqlCanaryRosterStore`).
          - Cumulative exposed live students (active + withdrawn) never exceed
            ``max_distinct_students`` (default 5,000); a withdrawal stops
            further access without reopening a slot.
          - Synthetic preflight accounts (``synthetic_account=True``) are
            tracked separately and NEVER count toward the live cohort cap.
          - Admission NEVER depends on grade, Discovery result, response
            method, or academic level.
        """
        if self.state != "running" or tenant_boundary not in self.cohort:
            return "baseline"
        if not isinstance(student_boundary, str) or not _TENANT_BOUNDARY_RE.match(
            student_boundary
        ):
            return "baseline"
        if not synthetic_account and roster_member is not True:
            return "baseline"
        return self.roster_store.admit_student(
            model_id=self.model_id,
            candidate_deployment_id=self.candidate_deployment_id,
            candidate_artifact_digest=self.candidate_artifact_digest,
            tenant_boundary=tenant_boundary,
            student_boundary=student_boundary,
            max_distinct_students=self.max_distinct_students,
            synthetic_account=synthetic_account,
        )

    def withdraw_student(self, student_boundary: str) -> bool:
        """Withdraw an exposed student from the live pilot cohort.

        Withdrawal stops all further canary access for that student across all
        replicas and restarts and NEVER reopens their slot past the cap.
        """
        if not isinstance(student_boundary, str) or not _TENANT_BOUNDARY_RE.match(
            student_boundary
        ):
            return False
        changed = self.roster_store.withdraw_student(
            model_id=self.model_id,
            candidate_deployment_id=self.candidate_deployment_id,
            student_boundary=student_boundary,
        )
        if not changed:
            return False
        snap = self.roster_store.snapshot(
            model_id=self.model_id,
            candidate_deployment_id=self.candidate_deployment_id,
        )
        with self._admission_lock:
            self.history.append(
                {
                    "action": "withdraw-student",
                    "at": _now(),
                    "activeStudentCount": len(snap.active),
                    "withdrawnStudentCount": len(snap.withdrawn),
                    "cumulativeExposedStudents": snap.cumulative_live_count,
                }
            )
        return True

    def _roster_digest(self) -> str:
        return self.roster_store.snapshot(
            model_id=self.model_id,
            candidate_deployment_id=self.candidate_deployment_id,
        ).digest

    def export_roster_checkpoint(self) -> dict[str, Any]:
        """Export opaque-hash cumulative roster state for restart persistence / audit."""
        snap = self.roster_store.snapshot(
            model_id=self.model_id,
            candidate_deployment_id=self.candidate_deployment_id,
        )
        return {
            "kind": "canary-roster-checkpoint/1",
            "modelId": self.model_id,
            "candidateDeploymentId": self.candidate_deployment_id,
            "candidateArtifactDigest": self.candidate_artifact_digest,
            "maxDistinctStudents": self.max_distinct_students,
            "activeStudentHashes": sorted(snap.active),
            "withdrawnStudentHashes": sorted(snap.withdrawn),
            "syntheticPreflightHashes": sorted(snap.synthetic),
            "rosterDigest": snap.digest,
        }

    def restore_roster_checkpoint(self, checkpoint: Mapping[str, Any]) -> list[str]:
        """Restore cumulative roster state into the store; fails closed on binding/digest drift."""
        issues: list[str] = []
        if checkpoint.get("kind") != "canary-roster-checkpoint/1":
            issues.append(f"roster-checkpoint-kind-invalid:{checkpoint.get('kind')!r}")
        if checkpoint.get("modelId") != self.model_id:
            issues.append("roster-checkpoint-model-mismatch")
        if checkpoint.get("candidateDeploymentId") != self.candidate_deployment_id:
            issues.append("roster-checkpoint-deployment-mismatch")
        if checkpoint.get("candidateArtifactDigest") != self.candidate_artifact_digest:
            issues.append("roster-checkpoint-artifact-digest-mismatch")

        active = checkpoint.get("activeStudentHashes")
        withdrawn = checkpoint.get("withdrawnStudentHashes")
        synthetic = checkpoint.get("syntheticPreflightHashes", [])
        if (
            not isinstance(active, list)
            or not isinstance(withdrawn, list)
            or not isinstance(synthetic, list)
        ):
            issues.append("roster-checkpoint-lists-invalid")
            return issues

        for entry in (*active, *withdrawn, *synthetic):
            if not isinstance(entry, str) or not _TENANT_BOUNDARY_RE.match(entry):
                issues.append("roster-checkpoint-entry-not-opaque")
                break
        active_set = set(active)
        withdrawn_set = set(withdrawn)
        if active_set & withdrawn_set:
            issues.append("roster-checkpoint-student-both-active-and-withdrawn")
        if len(active_set | withdrawn_set) > self.max_distinct_students:
            issues.append("roster-checkpoint-exceeds-max-distinct-students")

        expected_digest = "sha256:" + _canonical_sha256(
            {"active": sorted(active_set), "withdrawn": sorted(withdrawn_set)}
        )
        if checkpoint.get("rosterDigest") != expected_digest:
            issues.append("roster-checkpoint-digest-mismatch")

        if issues:
            return issues
        tenant = self.cohort[0] if self.cohort else "0" * 32
        self.roster_store.replace_roster(
            model_id=self.model_id,
            candidate_deployment_id=self.candidate_deployment_id,
            candidate_artifact_digest=self.candidate_artifact_digest,
            tenant_boundary=tenant,
            active=active_set,
            withdrawn=withdrawn_set,
            synthetic=set(synthetic),
        )
        return []

    # ── widening (a NEW signed approval, never automatic) ────────────

    def widen(
        self,
        new_cohort: tuple[str, ...] | list[str],
        approval: Any,
        *,
        env: Mapping[str, str] | None = None,
    ) -> tuple[bool, list[str]]:
        """Replace the cohort — ONLY under a new signed approval bound to
        the NEW cohort digest. The start approval cannot widen (its
        cohortDigest no longer matches); a halted canary cannot widen."""
        issues: list[str] = []
        if self.state != "running":
            issues.append(f"canary-not-running:{self.state}: a halted canary is over")
        new_tuple = tuple(new_cohort)
        issues.extend(validate_cohort(new_tuple, self.max_cohort_size))
        if cohort_digest(new_tuple) == cohort_digest(self.cohort):
            issues.append("cohort-unchanged: nothing to widen")
        issues.extend(
            verify_signed_approval(
                approval,
                purpose="widen-canary",
                model_id=self.model_id,
                candidate_deployment_id=self.candidate_deployment_id,
                candidate_artifact_digest=self.candidate_artifact_digest,
                bound_cohort_digest=cohort_digest(new_tuple),
                rollback_deployment_id=self.rollback_deployment_id,
                env=env,
            )
        )
        record = {
            "action": "widen",
            "at": _now(),
            "approved": not issues,
            "issues": list(issues),
            "fromCohortDigest": cohort_digest(self.cohort),
            "toCohortDigest": cohort_digest(tuple(new_cohort)),
            "toCohortSize": len(set(new_cohort)),
        }
        self.history.append(record)
        if issues:
            return (False, issues)
        self.cohort = new_tuple
        return (True, [])

    # ── auto-halt (no human; educator incident review opens) ─────────

    def evaluate_auto_halt(
        self,
        baseline: ArmStats,
        canary: ArmStats,
        *,
        hosted_fallback_available: bool = True,
        kill_switch_engaged: bool = False,
    ) -> dict[str, Any] | None:
        """Halt on any blocking breach. Returns the halt record, or None
        when nothing fired (or the canary is already halted — a halt is
        terminal and idempotent)."""
        if self.state != "running":
            return None
        comparison = compare_to_baseline(self.plan, baseline, canary)
        triggers = [str(b["trigger"]) for b in comparison["breaches"]]
        if kill_switch_engaged:
            triggers.append("kill_switch")
        if not hosted_fallback_available:
            triggers.append("hosted_fallback_unavailable")
        fired = sorted({t for t in triggers if t in CANARY_HALT_TRIGGERS})
        unknown = sorted(set(triggers) - set(CANARY_HALT_TRIGGERS))
        if unknown:
            # A breach outside the closed vocabulary still halts — fail
            # closed — and is recorded as what it is.
            fired = sorted(set(fired) | set(unknown))
        if not fired:
            return None
        self.state = "halted"
        self.halt_triggers = tuple(fired)
        incident = {
            "kind": INCIDENT_KIND,
            "openedAt": _now(),
            "modelId": self.model_id,
            "candidateDeploymentId": self.candidate_deployment_id,
            "candidateArtifactDigest": self.candidate_artifact_digest,
            "triggers": list(fired),
            "cohortDigest": cohort_digest(self.cohort),
            "cohortSize": len(set(self.cohort)),
            "requiresEducatorReview": True,
        }
        record = {
            "action": "auto-halt",
            "at": _now(),
            "triggers": list(fired),
            "rollbackDeploymentId": self.rollback_deployment_id,
            "hostedFallbackRoute": self.hosted_fallback_route,
            "comparison": comparison,
            "educatorIncidentReview": incident,
        }
        self.history.append(record)
        if self.educator_review_hook is not None:
            self.educator_review_hook(dict(incident))
        return record

    # ── serialization ────────────────────────────────────────────────

    def to_dict(self) -> dict[str, Any]:
        snap = self.roster_store.snapshot(
            model_id=self.model_id,
            candidate_deployment_id=self.candidate_deployment_id,
        )
        cumulative = snap.cumulative_live_count
        return {
            "modelId": self.model_id,
            "candidateDeploymentId": self.candidate_deployment_id,
            "candidateArtifactDigest": self.candidate_artifact_digest,
            "rollbackDeploymentId": self.rollback_deployment_id,
            "hostedFallbackRoute": self.hosted_fallback_route,
            "cohortDigest": cohort_digest(self.cohort),
            "cohortSize": len(set(self.cohort)),
            "maxDistinctStudents": self.max_distinct_students,
            "rosterStoreDurableShared": self.roster_store.is_durable_shared,
            "activeStudentCount": len(snap.active),
            "withdrawnStudentCount": len(snap.withdrawn),
            "cumulativeExposedStudents": cumulative,
            "distinctStudentCapReached": cumulative >= self.max_distinct_students,
            "syntheticPreflightCount": len(snap.synthetic),
            "rosterDigest": snap.digest,
            "plan": self.plan.to_dict(),
            "maxCohortSize": self.max_cohort_size,
            "state": self.state,
            "haltTriggers": list(self.halt_triggers),
            "history": list(self.history),
        }

    def digest(self) -> str:
        return "sha256:" + _canonical_sha256(self.to_dict())


# ── Active canary controller registry (for routes/invoke.py) ──────────

_ACTIVE_CANARIES_LOCK = threading.Lock()
_ACTIVE_CANARIES: dict[str, CanaryController] = {}


def default_roster_store() -> CanaryRosterStore:
    """Resolve the shared registry DB roster store when DATABASE_URL is configured."""
    from model_serving_svc import db

    engine = db.get_engine()
    if engine is not None:
        return SqlCanaryRosterStore(engine)
    return InMemoryCanaryRosterStore()


def register_active_canary(controller: CanaryController) -> None:
    """Register the active governed CanaryController for a model's serving route."""
    with _ACTIVE_CANARIES_LOCK:
        _ACTIVE_CANARIES[controller.model_id] = controller


def unregister_active_canary(model_id: str) -> None:
    with _ACTIVE_CANARIES_LOCK:
        _ACTIVE_CANARIES.pop(model_id, None)


def active_canary_for(model_id: str) -> CanaryController | None:
    with _ACTIVE_CANARIES_LOCK:
        return _ACTIVE_CANARIES.get(model_id)


def clear_active_canaries() -> None:
    with _ACTIVE_CANARIES_LOCK:
        _ACTIVE_CANARIES.clear()
