"""The four SEPARATE readiness results and the operator vocabulary (C12).

* ``sourceComplete`` — the executable configuration is fully resolved and
  every named real input is present (M0/M1);
* ``realTrainingProven`` — a bounded real campaign trained, checkpointed,
  restarted and signed a complete receipt with remote artifact readback (M2/M3);
* ``servingQualified`` — the exact gateway → guardrail → runtime route was
  measured for the candidate and a stage-qualified registry identity was
  read back (M4);
* ``productionAuthorized`` — traffic authority, a registered traffic binding
  with a qualified rollback target (or the recorded fail-closed path), and
  the canary / capacity / two-replica failover / rollback proofs (M5).

Each result carries its evidence references (path or endpoint, document
kind, digest, lane), the age of the newest and oldest evidence, and — when
not PASS — a ``blockedReason`` code and a ``nextAction`` code plus the exact
next command. The codes are CLOSED vocabularies defined here
(:data:`BLOCKED_REASONS`, :data:`NEXT_ACTIONS`); the operator DTOs (C13)
must use the same codes — ``vocabulary()`` is what a drift test compares.

Rehearsal-lane evidence never satisfies a readiness result: it is reported
under ``rehearsal`` and the result stays HOLD with
``evidence-rehearsal-only`` — a fake transport proves adapter behaviour,
not a real GPU or serving qualification.
"""

from __future__ import annotations

from collections.abc import Mapping
from dataclasses import dataclass, field
from datetime import UTC, datetime
from typing import Any

from aivo_ml.orchestration.state import StepRecord, WorkflowState

OUTCOMES: tuple[str, ...] = ("PASS", "FAIL", "HOLD", "BLOCKED_REAL_ENV", "NOT_APPLICABLE")
READINESS_KEYS: tuple[str, ...] = (
    "sourceComplete",
    "realTrainingProven",
    "servingQualified",
    "productionAuthorized",
)
READINESS_MILESTONES: dict[str, str] = {
    "sourceComplete": "M0/M1",
    "realTrainingProven": "M2/M3",
    "servingQualified": "M4",
    "productionAuthorized": "M5",
}

#: Closed blocked-reason codes. A code may carry ONE ``:<detail>`` suffix
#: naming the missing thing (an env var NAME, a file path, a step name).
BLOCKED_REASONS: tuple[str, ...] = (
    "plan-missing",
    "plan-invalid",
    "prerequisite-missing",
    "secret-absent",
    "evidence-missing",
    "evidence-stale",
    "evidence-rehearsal-only",
    "evidence-unsigned",
    "signature-unverifiable",
    "real-environment-unavailable",
    "training-not-executed",
    "training-interrupted",
    "candidate-not-exported",
    "serving-not-qualified",
    "registry-identity-missing",
    "registry-identity-drift",
    "ceiling-holds",
    "authority-missing",
    "rollback-target-missing",
    "canary-halted",
    "human-decision-required",
    "step-failed",
    "step-not-run",
)

#: Closed next-action codes (same suffix rule).
NEXT_ACTIONS: tuple[str, ...] = (
    "none",
    "supply-plan",
    "provide-secret",
    "provide-evidence",
    "run-step",
    "resume-workflow",
    "console-decision",
    "wait-for-producer",
    "incident-review",
)

#: The operator-status DTOs (C13, model_serving_svc.operator_status) speak a
#: campaign-centric blocked-reason vocabulary; this map is how the CLI and the
#: console AGREE: every C13 code resolves to exactly one code above (pinned by
#: ml/tests/test_orchestration_workflow.py against the service module).
C13_BLOCKED_REASON_MAP: dict[str, str] = {
    "awaiting-approval": "human-decision-required:campaign-approval",
    "awaiting-queue": "human-decision-required:campaign-queue",
    "awaiting-runner": "step-not-run:runner",
    "heartbeat-stale": "training-interrupted:heartbeat-stale",
    "heartbeat-unknown": "training-interrupted:heartbeat-unknown",
    "interrupted": "training-interrupted",
    "failed": "step-failed:train",
    "attempts-exhausted": "step-failed:attempts-exhausted",
    "evaluation-pending": "human-decision-required:evaluation",
    "evaluation-failed": "candidate-not-exported:evaluation-failed",
    "candidate-not-remote-verified": "candidate-not-exported:not-remote-verified",
    "awaiting-qualification": "serving-not-qualified",
    "no-deployment-binding": "registry-identity-missing",
    "ceiling": "ceiling-holds",
    "base-model-not-approved": "human-decision-required:base-model-approval",
    "manifest-digest-missing": "evidence-missing:manifest-digest",
    "terminal": "step-failed:terminal",
    "not-a-traffic-stage": "registry-identity-drift:not-a-traffic-stage",
    "binding-inactive": "registry-identity-drift:binding-inactive",
    "scorecard-authority-refused": "authority-missing:scorecard",
    "scorecard-ledger-unavailable": "real-environment-unavailable:scorecard-ledger",
    "rollback-target-missing": "rollback-target-missing",
    "registry-database-unconfigured": "real-environment-unavailable:registry-database",
    "schema-pre-progress-columns": "real-environment-unavailable:schema-pre-progress-columns",
}


def from_c13(blocked_reason: str | None) -> str | None:
    """A C13 DTO ``blockedReason`` (``code`` or ``code:detail``) as the
    orchestration code; an unknown code is kept verbatim under
    ``step-failed`` so it is never silently dropped."""
    if not blocked_reason:
        return None
    prefix, _, detail = blocked_reason.partition(":")
    mapped = C13_BLOCKED_REASON_MAP.get(prefix)
    if mapped is None:
        return code("step-failed", blocked_reason)
    if detail and ":" not in mapped:
        return f"{mapped}:{detail}"
    return mapped


#: How old evidence may be before a readiness result stops trusting it.
DEFAULT_MAX_EVIDENCE_AGE_SECONDS: dict[str, int] = {
    "sourceComplete": 14 * 86400,
    "realTrainingProven": 90 * 86400,
    "servingQualified": 30 * 86400,
    "productionAuthorized": 24 * 3600,
}

#: Real-lane evidence kinds each result needs (the step that produces them).
_REQUIRED_EVIDENCE: dict[str, tuple[tuple[str, str], ...]] = {
    "sourceComplete": (
        ("plan", "aivo.plan-validation/1"),
        ("preflight", "aivo.preflight-report/1"),
        ("plan", "aivo.release-target/1"),
    ),
    "realTrainingProven": (
        ("train", "adapter-training-receipt"),
        ("resume", "aivo.checkpoint-readback/1"),
    ),
    "servingQualified": (
        ("evaluate", "aivo.serving-qualification/1"),
        ("register", "aivo.registry-readback/1"),
    ),
    "productionAuthorized": (
        ("promote", "aivo.traffic-authorization/1"),
        ("promote", "aivo.canary-proof/1"),
        ("rollback", "aivo.rollback-proof/1"),
        ("drain", "aivo.failover-proof/1"),
    ),
}

_STEP_FOR_RESULT: dict[str, str] = {
    "sourceComplete": "preflight",
    "realTrainingProven": "train",
    "servingQualified": "evaluate",
    "productionAuthorized": "promote",
}


def _parse(value: Any) -> datetime | None:
    if not isinstance(value, str) or not value:
        return None
    try:
        return datetime.strptime(value, "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=UTC)
    except ValueError:
        return None


def code(prefix: str, detail: str | None = None) -> str:
    """``prefix`` or ``prefix:detail`` — prefix must be in the vocabulary."""
    if prefix not in BLOCKED_REASONS and prefix not in NEXT_ACTIONS:
        raise ValueError(f"vocabulary-unknown:{prefix}")
    return f"{prefix}:{detail}" if detail else prefix


def split_code(value: str | None) -> tuple[str | None, str | None]:
    if not value:
        return None, None
    prefix, _, detail = value.partition(":")
    return prefix, (detail or None)


def vocabulary() -> dict[str, Any]:
    """What the C13 DTO drift check compares against."""
    return {
        "kind": "aivo.operator-vocabulary/1",
        "outcomes": list(OUTCOMES),
        "readinessKeys": list(READINESS_KEYS),
        "blockedReasons": list(BLOCKED_REASONS),
        "nextActions": list(NEXT_ACTIONS),
        "source": "ml/src/aivo_ml/orchestration/readiness.py",
    }


@dataclass
class EvidenceRef:
    ref: str
    kind: str
    digest: str | None = None
    observed_at: str | None = None
    lane: str = "real"
    producer: str | None = None
    step: str | None = None
    outcome: str | None = None

    def age_seconds(self, now: datetime) -> int | None:
        moment = _parse(self.observed_at)
        if moment is None:
            return None
        return max(0, int((now - moment).total_seconds()))

    def to_dict(self, now: datetime | None = None) -> dict[str, Any]:
        doc: dict[str, Any] = {
            "ref": self.ref,
            "kind": self.kind,
            "digest": self.digest,
            "observedAt": self.observed_at,
            "lane": self.lane,
            "producer": self.producer,
            "step": self.step,
            "outcome": self.outcome,
        }
        if now is not None:
            doc["ageSeconds"] = self.age_seconds(now)
        return doc

    @classmethod
    def from_dict(cls, raw: Mapping[str, Any]) -> EvidenceRef:
        return cls(
            ref=str(raw.get("ref") or ""),
            kind=str(raw.get("kind") or ""),
            digest=raw.get("digest"),
            observed_at=raw.get("observedAt"),
            lane=str(raw.get("lane") or "real"),
            producer=raw.get("producer"),
            step=raw.get("step"),
            outcome=raw.get("outcome"),
        )


@dataclass
class ReadinessResult:
    key: str
    status: str
    evidence: list[EvidenceRef] = field(default_factory=list)
    newest_age_seconds: int | None = None
    oldest_age_seconds: int | None = None
    blocked_reason: str | None = None
    next_action: str | None = None
    next_command: str | None = None
    detail: str = ""

    def to_dict(self, now: datetime) -> dict[str, Any]:
        reason_prefix, reason_detail = split_code(self.blocked_reason)
        action_prefix, action_detail = split_code(self.next_action)
        return {
            "key": self.key,
            "milestone": READINESS_MILESTONES[self.key],
            "status": self.status,
            "evidence": [e.to_dict(now) for e in self.evidence],
            "evidenceAge": {
                "newestSeconds": self.newest_age_seconds,
                "oldestSeconds": self.oldest_age_seconds,
                "maxAllowedSeconds": DEFAULT_MAX_EVIDENCE_AGE_SECONDS[self.key],
            },
            "blockedReason": self.blocked_reason,
            "blockedReasonCode": reason_prefix,
            "blockedReasonDetail": reason_detail,
            "nextAction": self.next_action,
            "nextActionCode": action_prefix,
            "nextActionDetail": action_detail,
            "nextCommand": self.next_command,
            "detail": self.detail,
        }


def evidence_from_step(record: StepRecord) -> list[EvidenceRef]:
    refs: list[EvidenceRef] = []
    for raw in record.evidence:
        ref = EvidenceRef.from_dict(raw)
        ref.step = ref.step or record.step
        ref.lane = ref.lane or record.lane
        ref.outcome = ref.outcome or record.outcome
        refs.append(ref)
    return refs


def _ages(refs: list[EvidenceRef], now: datetime) -> tuple[int | None, int | None]:
    ages = [a for a in (r.age_seconds(now) for r in refs) if a is not None]
    if not ages:
        return None, None
    return min(ages), max(ages)


def _result_from_steps(
    key: str,
    state: WorkflowState,
    now: datetime,
    max_age: int,
    run_command: str,
) -> ReadinessResult:
    required = _REQUIRED_EVIDENCE[key]
    gate_step = _STEP_FOR_RESULT[key]
    result = ReadinessResult(key=key, status="HOLD")
    collected: list[EvidenceRef] = []
    for step_name, _kind in required:
        record = state.steps.get(step_name)
        if record is not None:
            collected.extend(evidence_from_step(record))
    # de-duplicate by (ref, kind)
    seen: set[tuple[str, str]] = set()
    evidence: list[EvidenceRef] = []
    for ref in collected:
        marker = (ref.ref, ref.kind)
        if marker not in seen:
            seen.add(marker)
            evidence.append(ref)
    result.evidence = evidence
    result.newest_age_seconds, result.oldest_age_seconds = _ages(evidence, now)

    gate = state.steps.get(gate_step)
    if state.lane == "rehearsal":
        result.status = "HOLD"
        result.blocked_reason = code("evidence-rehearsal-only")
        result.next_action = code("run-step", gate_step)
        result.next_command = run_command
        result.detail = (
            "rehearsal-lane artifacts exercise the driver only; nothing here is a real "
            "qualification receipt"
        )
        return result
    if gate is None:
        result.status = "HOLD"
        result.blocked_reason = code("step-not-run", gate_step)
        result.next_action = code("run-step", gate_step)
        result.next_command = run_command
        result.detail = f"step {gate_step} has not run for this workflow"
        return result
    if gate.outcome == "FAIL":
        result.status = "FAIL"
        result.blocked_reason = code("step-failed", gate_step)
        result.next_action = code("incident-review", gate_step)
        result.next_command = gate.next_command or run_command
        result.detail = "; ".join(gate.issues) or gate.detail
        return result
    if gate.outcome == "BLOCKED_REAL_ENV":
        result.status = "BLOCKED_REAL_ENV"
        first = gate.issues[0] if gate.issues else "real-environment-unavailable"
        prefix = first.split(":", 1)[0]
        if prefix in ("secret-absent", "prerequisite-missing", "evidence-missing"):
            result.blocked_reason = first
        else:
            result.blocked_reason = code("real-environment-unavailable", gate_step)
        result.next_action = (
            code("provide-secret") if prefix == "secret-absent" else code("provide-evidence")
        )
        result.next_command = gate.next_command or run_command
        result.detail = gate.detail
        return result
    if gate.outcome == "HOLD":
        result.status = "HOLD"
        first = gate.issues[0] if gate.issues else ""
        prefix = first.split(":", 1)[0]
        result.blocked_reason = (
            first if prefix in BLOCKED_REASONS else code("human-decision-required", gate_step)
        )
        result.next_action = (
            code("console-decision", gate_step)
            if prefix in ("human-decision-required", "authority-missing", "ceiling-holds")
            else code("wait-for-producer", gate_step)
        )
        result.next_command = gate.next_command or run_command
        result.detail = gate.detail
        return result
    if gate.outcome == "NOT_APPLICABLE":
        result.status = "NOT_APPLICABLE"
        result.detail = gate.detail
        return result

    # PASS on the gate step: every required evidence kind must be present,
    # from the real lane, signed where a signature is expected, and fresh.
    missing = [kind for _step, kind in required if not any(e.kind == kind for e in evidence)]
    if missing:
        result.status = "HOLD"
        result.blocked_reason = code("evidence-missing", missing[0])
        result.next_action = code("provide-evidence", missing[0])
        result.next_command = run_command
        result.detail = f"missing evidence kinds: {', '.join(missing)}"
        return result
    unsigned = [e for e in evidence if e.outcome == "unsigned"]
    if unsigned:
        result.status = "HOLD"
        result.blocked_reason = code("evidence-unsigned", unsigned[0].kind)
        result.next_action = code("provide-secret", "AIVO_TRAINING_RECEIPT_KEY_V<active>")
        result.next_command = run_command
        return result
    if result.oldest_age_seconds is not None and result.oldest_age_seconds > max_age:
        stale = max(evidence, key=lambda e: e.age_seconds(now) or 0)
        result.status = "HOLD"
        result.blocked_reason = code("evidence-stale", stale.kind)
        result.next_action = code("run-step", gate_step)
        result.next_command = run_command
        result.detail = f"{stale.kind} is {result.oldest_age_seconds}s old (max {max_age}s)"
        return result
    unknown_age = [e for e in evidence if e.age_seconds(now) is None]
    if unknown_age:
        result.status = "HOLD"
        result.blocked_reason = code("evidence-stale", unknown_age[0].kind)
        result.next_action = code("run-step", gate_step)
        result.next_command = run_command
        result.detail = f"{unknown_age[0].kind} carries no observation instant"
        return result
    result.status = "PASS"
    result.next_action = code("none")
    return result


def compute_readiness(
    state: WorkflowState,
    *,
    now: datetime | None = None,
    max_ages: Mapping[str, int] | None = None,
    run_commands: Mapping[str, str] | None = None,
) -> dict[str, ReadinessResult]:
    """The four results, always all four, in the fixed order."""
    moment = now or datetime.now(UTC)
    ages = {**DEFAULT_MAX_EVIDENCE_AGE_SECONDS, **(max_ages or {})}
    commands = dict(run_commands or {})
    out: dict[str, ReadinessResult] = {}
    for key in READINESS_KEYS:
        step = _STEP_FOR_RESULT[key]
        default_cmd = (
            f"python ml/scripts/model_program_ops.py {step} --plan <plan.json> --state-dir <dir>"
        )
        out[key] = _result_from_steps(
            key, state, moment, ages[key], commands.get(step, default_cmd)
        )
    # the ladder is monotone along two tracks that share their root: nothing
    # later can be PASS while what it rests on is not. realTrainingProven
    # (M2/M3) is a PARALLEL track: an approved stock candidate reaches serving
    # qualification without a derivative campaign, and M2 is reachable
    # without M5.
    for earlier_key, later_key in (
        ("sourceComplete", "realTrainingProven"),
        ("sourceComplete", "servingQualified"),
        ("servingQualified", "productionAuthorized"),
    ):
        earlier, later = out[earlier_key], out[later_key]
        if later.status == "PASS" and earlier.status != "PASS":
            later.status = "HOLD"
            later.blocked_reason = code("evidence-missing", earlier.key)
            later.next_action = earlier.next_action or code(
                "run-step", _STEP_FOR_RESULT[earlier.key]
            )
            later.next_command = earlier.next_command
            later.detail = f"{earlier.key} is {earlier.status}; the ladder is monotone"
    return out


def overall_next_action(results: Mapping[str, ReadinessResult]) -> dict[str, Any]:
    """The ONE thing to do next: the first non-PASS result in ladder order."""
    for key in READINESS_KEYS:
        result = results[key]
        if result.status != "PASS":
            return {
                "readiness": key,
                "status": result.status,
                "blockedReason": result.blocked_reason,
                "nextAction": result.next_action,
                "nextCommand": result.next_command,
                "detail": result.detail,
            }
    return {
        "readiness": None,
        "status": "PASS",
        "blockedReason": None,
        "nextAction": code("none"),
        "nextCommand": None,
        "detail": "every readiness result is PASS",
    }


def traffic_refusals(
    results: Mapping[str, ReadinessResult], *, rollback_recorded: bool
) -> list[str]:
    """Why a TRAFFIC step (canary/production) may not open: stale or absent
    serving qualification, a registry identity that was not read back, or
    no rollback target and no recorded fail-closed path (requirement 7)."""
    issues: list[str] = []
    serving = results["servingQualified"]
    if serving.status != "PASS":
        issues.append(serving.blocked_reason or code("serving-not-qualified"))
    source = results["sourceComplete"]
    if source.status != "PASS":
        issues.append(source.blocked_reason or code("prerequisite-missing", "sourceComplete"))
    if not rollback_recorded:
        issues.append(code("rollback-target-missing"))
    return issues


__all__ = [
    "BLOCKED_REASONS",
    "C13_BLOCKED_REASON_MAP",
    "DEFAULT_MAX_EVIDENCE_AGE_SECONDS",
    "NEXT_ACTIONS",
    "OUTCOMES",
    "READINESS_KEYS",
    "READINESS_MILESTONES",
    "EvidenceRef",
    "ReadinessResult",
    "code",
    "compute_readiness",
    "evidence_from_step",
    "from_c13",
    "overall_next_action",
    "split_code",
    "traffic_refusals",
    "vocabulary",
]
