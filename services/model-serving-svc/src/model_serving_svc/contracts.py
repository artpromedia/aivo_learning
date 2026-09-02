"""Model-plane contract enforcement (Python twin of
@aivo/aivo-intelligence-contracts src/model-plane.ts).

There is no TS↔Python codegen in this repo; the established pattern (ADR
0042) is twin literal sets plus a parity test — here the parity test reads
the FROZEN JSON Schema artifacts under
packages/aivo-intelligence-contracts/schemas/, so a drift on either side
fails CI.

The registration rules mirror the Zod refinements exactly:
  * artifact digest must be `sha256:<64 hex>`;
  * the scorecard must describe the bound model (same id + version);
  * canary/production require a REAL-data scorecard (invariant 19 —
    synthetic proves engineering behavior only);
  * canary/production require a rollback target — a deployment that cannot
    be rolled back may not carry traffic.
"""

from __future__ import annotations

import re
from typing import Any

AIVO_MODEL_FAMILY = (
    "aivo-educore",
    "aivo-embed",
    "aivo-rerank",
    "aivo-safety",
    "aivo-kt",
    "aivo-policy",
    "aivo-formative",
    "aivo-vision",
    "aivo-asr",
    "aivo-tts",
)

DEPLOYMENT_STAGES = ("offline", "shadow", "staging", "canary", "production")

EVALUATION_DATA_ORIGINS = ("real", "synthetic", "mixed")

# CC-10: the verified-scorecard ledger vocabulary (model_scorecards after
# migration 0249; twin of its verification_state CHECK). A traffic stage is
# justified only by a `verified` real-data scorecard whose pins match the
# binding and its signed receipt — scorecard_authority.py is the ONE
# promotion authority; `unverified_legacy` rows never promote traffic.
SCORECARD_VERIFICATION_STATES = ("verified", "unverified_legacy")

# GL-A8-5: stages are a LADDER, not just a label. A (modelId, modelVersion)
# may only be registered at stage N once it has been registered at the
# immediately preceding stage — a model can never jump straight to
# production. `offline` is the entry point (no predecessor).
_STAGE_PREDECESSOR = {
    DEPLOYMENT_STAGES[i]: DEPLOYMENT_STAGES[i - 1] for i in range(1, len(DEPLOYMENT_STAGES))
}


def required_predecessor_stage(stage: str) -> str | None:
    """The stage that must already exist for `stage` to be registrable.
    None for the entry stage (offline) or an unknown stage."""
    return _STAGE_PREDECESSOR.get(stage)


_DIGEST_RE = re.compile(r"^sha256:[0-9a-f]{64}$")
_RFC3339_RE = re.compile(r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$")

TRAFFIC_STAGES = ("canary", "production")

# P2-GATEWAYROUTE-WEAK: a gateway ROUTE (service:/v1/…), never a runtime
# address. Twin of GATEWAY_ROUTE_PATTERN in model-plane.ts — the parity test
# pins it equal to the frozen JSON Schema `pattern`.
GATEWAY_ROUTE_PATTERN = r"^model-serving-svc:\/v1\/[a-z0-9][a-z0-9._-]*(?:\/[a-z0-9][a-z0-9._-]*)*$"
GATEWAY_ROUTE_MAX_LENGTH = 200
_GATEWAY_ROUTE_RE = re.compile(GATEWAY_ROUTE_PATTERN)


def validate_binding(binding: dict[str, Any]) -> list[str]:
    """Return every violation (issue-list convention — audits see all
    problems at once, not just the first)."""
    issues: list[str] = []

    def req(field: str) -> Any:
        value = binding.get(field)
        if value in (None, ""):
            issues.append(f"missing:{field}")
        return value

    model_id = req("modelId")
    if model_id and model_id not in AIVO_MODEL_FAMILY:
        issues.append(f"unknown-model:{model_id}")
    model_version = req("modelVersion")
    digest = req("artifactDigest")
    if digest and not _DIGEST_RE.match(str(digest)):
        issues.append("artifact-digest-format")
    stage = req("stage")
    if stage and stage not in DEPLOYMENT_STAGES:
        issues.append(f"unknown-stage:{stage}")
    route = req("gatewayRoute")
    if route and (
        len(str(route)) > GATEWAY_ROUTE_MAX_LENGTH or not _GATEWAY_ROUTE_RE.match(str(route))
    ):
        issues.append("gateway-route-shape")
    req("deploymentId")
    activated = binding.get("activatedAt")
    if activated and not _RFC3339_RE.match(str(activated)):
        issues.append("activated-at-format")

    scorecard = binding.get("scorecard")
    if not isinstance(scorecard, dict):
        issues.append("missing:scorecard")
        return issues

    for field in ("scorecardId", "modelId", "modelVersion", "evaluatedAt", "dataOrigin"):
        if scorecard.get(field) in (None, ""):
            issues.append(f"missing:scorecard.{field}")
    if scorecard.get("dataOrigin") not in (None, "", *EVALUATION_DATA_ORIGINS):
        issues.append(f"unknown-data-origin:{scorecard.get('dataOrigin')}")
    manifests = scorecard.get("datasetManifestIds")
    if not isinstance(manifests, list) or len(manifests) == 0:
        issues.append("missing:scorecard.datasetManifestIds")

    # The scorecard must describe the model it justifies.
    if model_id and scorecard.get("modelId") not in (None, "") and scorecard["modelId"] != model_id:
        issues.append("scorecard-model-mismatch")
    if (
        model_version
        and scorecard.get("modelVersion") not in (None, "")
        and scorecard["modelVersion"] != model_version
    ):
        issues.append("scorecard-version-mismatch")

    if stage in TRAFFIC_STAGES:
        # Invariant 19: synthetic data proves engineering behavior only.
        if scorecard.get("dataOrigin") != "real":
            issues.append("traffic-stage-requires-real-scorecard")
        if binding.get("rollbackDeploymentId") in (None, ""):
            issues.append("traffic-stage-requires-rollback-target")

    return issues
