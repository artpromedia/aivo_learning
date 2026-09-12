"""Candidate registration into the EXISTING promotion ladder (WS7).

This module creates NO new promotion mechanism. It builds the
registration payload for the existing model-serving registry
(``POST /internal/deployments`` — contract-validated, ADR-0018
receipt-gated, ladder-enforced, rollback-aware) and enforces ONE
additional structural rule for the secure-intake pipeline:

    The output of this pipeline may be registered as ``offline`` only —
    or ``shadow`` once every offline gate has passed. It can NEVER
    produce a canary or production binding. There is no parameter,
    field or code path here that emits a traffic stage.

The registry re-validates everything on its side (single writer, single
gate); this module fails closed FIRST so an unregistrable payload is
never even sent.
"""

from __future__ import annotations

import re
from typing import Any

#: The ONLY stages this pipeline can emit. A closed tuple by design —
#: canary/production are structurally absent, not merely discouraged.
REGISTRABLE_STAGES: tuple[str, ...] = ("offline", "shadow")

_DIGEST_RE = re.compile(r"^sha256:[0-9a-f]{64}$")


class PromotionRefused(ValueError):
    """Fail-closed refusal; carries the full issue list."""

    def __init__(self, issues: list[str]):
        super().__init__("registration refused: " + "; ".join(issues))
        self.issues = issues


def build_candidate_registration(
    model_id: str,
    model_version: str,
    artifact_digest: str,
    stage: str,
    scorecard: dict[str, Any],
    training_receipt: dict[str, Any],
    gateway_route: str,
    activated_at: str,
    offline_gate_evidence: list[dict[str, Any]] | None = None,
    rollback_deployment_id: str | None = None,
) -> dict[str, Any]:
    """The registration payload for the EXISTING registry, or refusal.

    * ``offline`` needs no gate evidence (it carries no traffic and is the
      entry rung of the existing ladder).
    * ``shadow`` requires non-empty offline-gate evidence rows, every one
      of them ``status == "PASS"`` — a shadow registration without passed
      offline gates is refused here before the registry ever sees it.
    * any other stage — canary, production, or anything unrecognized — is
      refused unconditionally: this pipeline cannot create traffic
      bindings.
    """
    issues: list[str] = []
    if stage not in REGISTRABLE_STAGES:
        issues.append(
            f"stage-not-registrable-from-this-pipeline:{stage!r}: the secure-intake "
            "pipeline may register 'offline' (or 'shadow' after all offline gates "
            "pass); canary/production bindings are never created here"
        )
        raise PromotionRefused(issues)

    if not _DIGEST_RE.match(artifact_digest or ""):
        issues.append("invalid:artifactDigest")
    if not isinstance(scorecard, dict) or not scorecard:
        issues.append("missing:scorecard")
    if not isinstance(training_receipt, dict) or not training_receipt:
        issues.append("missing:trainingReceipt — the registry's ADR-0018 gate requires it")

    if stage == "shadow":
        rows = offline_gate_evidence or []
        if not rows:
            issues.append(
                "shadow-requires-offline-gate-evidence: no offline gate results were provided"
            )
        failed = [r for r in rows if r.get("status") != "PASS"]
        for row in failed:
            issues.append(
                f"offline-gate-not-passed:{row.get('gate', '?')}:{row.get('status', 'missing')}"
            )
    if issues:
        raise PromotionRefused(issues)

    payload: dict[str, Any] = {
        "deploymentId": f"dep-{model_id}-{model_version}-{stage}",
        "modelId": model_id,
        "modelVersion": model_version,
        "artifactDigest": artifact_digest,
        "stage": stage,
        "scorecard": dict(scorecard),
        "gatewayRoute": gateway_route,
        "activatedAt": activated_at,
        "receipt": dict(training_receipt),
    }
    if rollback_deployment_id:
        payload["rollbackDeploymentId"] = rollback_deployment_id
    if stage == "shadow":
        payload["offlineGateEvidence"] = list(offline_gate_evidence or [])
    return payload
