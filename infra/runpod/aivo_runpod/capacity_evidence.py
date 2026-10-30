"""SG-4 — the warm-capacity launch-evidence gate (fail closed).

A warm-capacity rollout becomes "launch-ready" ONLY from a complete
evidence bundle: every required load scenario measured and PASSED (the
25/50/100/200 ladder, cold, prewarmed, N-1, rolling release), every
measurement bound to the exact source, image, model revision, policy
version, GPU, transport, data center and request mix it was taken on,
a resolved dry-run deployment plan with rollback and verified-shutdown
targets, and a SIGNED serving permission. A missing, failed or skipped
scenario is a named blocker — it can never be averaged away — and
evidence taken on different hardware, precision or topology demands
requalification, never reuse. The signed serving ceilings outrank the
bundle: while a model's ceiling forbids learner traffic, no quantity of
green infrastructure evidence makes it launch-ready, and the blocker
quotes the ceiling's own lift condition. Qualification evidence must be
synthetic: a bundle claiming real or mirrored learner prompts is refused
outright. Stdlib-only.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from aivo_runpod.capacity_policy import (
    PolicyRefused,
    ceiling_blockers,
    payload_digest,
    repo_root,
)

EVIDENCE_KIND = "aivo.warm-capacity-evidence/1"

#: Every scenario a launch decision requires (k6-model-concurrency.js:
#: the preserved ladder plus the SG-4 additions).
REQUIRED_SCENARIOS: tuple[str, ...] = (
    "ladder-25",
    "ladder-50",
    "ladder-100",
    "ladder-200",
    "cold",
    "prewarmed",
    "n_minus_one",
    "rolling_release",
)
OPTIONAL_SCENARIOS: tuple[str, ...] = ("overflow-300",)

#: What every measurement must be bound to. Different values mean a
#: DIFFERENT system: the evidence does not transfer.
BINDING_FIELDS: tuple[str, ...] = (
    "sourceCommit",
    "imageDigest",
    "modelId",
    "modelRevision",
    "policyVersion",
    "gpuType",
    "transportTopology",
    "dataCenter",
    "requestMix",
)

#: The dry-run deployment plan a launch decision requires (SG-4 item 9).
DEPLOY_PLAN_FIELDS: tuple[str, ...] = (
    "releaseTargetResolved",
    "rollbackDeploymentId",
    "ownedResourceIds",
    "maxExposureUsd",
    "alertsConfigured",
    "shutdownVerified",
    "operatorResponsible",
)


def evidence_issues(bundle: Any) -> list[str]:
    """Structural problems with the bundle itself, all reported at once."""
    if not isinstance(bundle, dict) or bundle.get("kind") != EVIDENCE_KIND:
        return ["evidence:kind"]
    issues: list[str] = []
    if bundle.get("trafficDataClass") != "synthetic":
        # Real customer prompts never enter synthetic-only qualification.
        issues.append("evidence:real-or-mirrored-prompts-forbidden-in-qualification")
    binding = bundle.get("binding")
    if not isinstance(binding, dict):
        issues.append("evidence:binding-missing")
    else:
        issues += [
            f"evidence:binding-field-missing:{field}"
            for field in BINDING_FIELDS
            if not binding.get(field)
        ]
    scenarios = bundle.get("scenarios")
    if not isinstance(scenarios, dict):
        issues.append("evidence:scenarios-missing")
        return sorted(issues)
    for name, entry in scenarios.items():
        if name not in REQUIRED_SCENARIOS + OPTIONAL_SCENARIOS:
            issues.append(f"evidence:scenario-unknown:{name}")
            continue
        if not isinstance(entry, dict) or entry.get("passed") not in (True, False, None):
            issues.append(f"evidence:scenario-shape:{name}")
            continue
        if entry.get("passed") is not None and not entry.get("observedAtUtc"):
            issues.append(f"evidence:scenario-unobserved:{name}")
        if entry.get("passed") is True and not isinstance(entry.get("metrics"), dict):
            # A pass with no measurements is an assertion, not evidence.
            issues.append(f"evidence:scenario-without-metrics:{name}")
    return sorted(issues)


def _permission_issues(permission: Any, base: Path) -> list[str]:
    """A signed serving permission is a (path, payloadSha256) pin to a
    signed record whose content still hashes to that digest."""
    if permission is None:
        return ["blocker:signed-serving-permission-missing"]
    if (
        not isinstance(permission, dict)
        or not isinstance(permission.get("path"), str)
        or not isinstance(permission.get("payloadSha256"), str)
    ):
        return ["blocker:signed-serving-permission-fields"]
    record_path = base / permission["path"]
    if not record_path.is_file():
        return [f"blocker:signed-serving-permission-file-missing:{permission['path']}"]
    try:
        record = json.loads(record_path.read_text(encoding="utf-8"))
    except (OSError, ValueError) as exc:
        return [f"blocker:signed-serving-permission-unreadable:{type(exc).__name__}"]
    signature = record.pop("signature", None)
    if not isinstance(signature, dict):
        return ["blocker:signed-serving-permission-unsigned"]
    pinned = permission["payloadSha256"]
    if signature.get("payloadSha256") != pinned or payload_digest(record) != pinned:
        return ["blocker:signed-serving-permission-digest-mismatch"]
    return []


def launch_issues(
    bundle: Any,
    *,
    current_binding: dict[str, Any] | None = None,
    root: Path | None = None,
) -> list[str]:
    """Every reason this bundle does NOT authorize learner exposure. Empty
    means the evidence side is satisfied — the staged rollout order (warm
    without learners → verify → permitted synthetic → limited pilot →
    measured expansion) still applies operationally."""
    issues = evidence_issues(bundle)
    if issues and any(i.startswith("evidence:kind") for i in issues):
        return issues
    base = root if root is not None else repo_root()
    scenarios = bundle.get("scenarios") if isinstance(bundle.get("scenarios"), dict) else {}
    for name in REQUIRED_SCENARIOS:
        entry = scenarios.get(name)
        if entry is None:
            issues.append(f"blocker:evidence-missing:{name}")
        elif not isinstance(entry, dict) or entry.get("passed") is None:
            issues.append(f"blocker:evidence-skipped:{name}")
        elif entry.get("passed") is False:
            issues.append(f"blocker:evidence-failed:{name}")
    binding = bundle.get("binding") if isinstance(bundle.get("binding"), dict) else {}
    if current_binding:
        issues += [
            f"blocker:requalification-required:{field}:"
            f"{binding.get(field)!r}!={current_binding[field]!r}"
            for field in BINDING_FIELDS
            if field in current_binding and binding.get(field) != current_binding[field]
        ]
    plan = bundle.get("deploymentPlan")
    if not isinstance(plan, dict):
        issues.append("blocker:deployment-plan-missing")
    else:
        issues += [
            f"blocker:deployment-plan-field:{field}"
            for field in DEPLOY_PLAN_FIELDS
            if not plan.get(field)
        ]
    issues += _permission_issues(bundle.get("signedServingPermission"), base)
    # The signed ceilings outrank everything above: transport success is not
    # educational qualification, and a green bundle lifts no cap.
    model_id = str(binding.get("modelId") or "")
    issues += ceiling_blockers(model_id, ["real_learner"])
    return sorted(set(issues))


def launch_ready(bundle: Any, **kwargs: Any) -> bool:
    """True ONLY when nothing blocks. Never raises on a malformed bundle —
    malformed is simply not ready."""
    try:
        return not launch_issues(bundle, **kwargs)
    except PolicyRefused:
        return False
