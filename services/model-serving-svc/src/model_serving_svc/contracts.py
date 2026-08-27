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

Binding identity kinds (Workstream 12A — the approved-stock lifecycle).
The frozen `ModelDeploymentBinding` schema above predates this and knows
only one identity: an AIVO derivative, proved by a signed TrainingReceipt
(ADR 0018, `routes/deployments.py`). That assumption does not fit an
UNMODIFIED upstream checkpoint that never went through an AIVO training
campaign — serving one truthfully needs a second identity kind rather than
a fabricated receipt. `identityKind` is therefore an ADDITIVE, optional
binding field (default `aivo_derivative` — every existing binding and test
is this kind, byte-for-byte unchanged):

  * `aivo_derivative` — the existing path, untouched: a signed training
    receipt is required and verified exactly as before.
  * `approved_stock` — an unmodified upstream checkpoint that passed the
    full acquisition lifecycle (`validate_stock_acquisition` below) and
    explicitly may NOT carry a training receipt (that would misrepresent
    it as AIVO-trained). Its acquisition record plays the receipt's role:
    no evidence, no binding.

Neither kind changes the shared stage ladder, the traffic-stage real-data
scorecard requirement, or the rollback-target requirement — an approved
stock worker earns canary/production the same way a derivative does.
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

#: Workstream 12A. `aivo_derivative` is the pre-existing, sole identity
#: kind and stays the default — an omitted `identityKind` is byte-for-byte
#: today's behavior.
BINDING_IDENTITY_KINDS = ("aivo_derivative", "approved_stock")
DEFAULT_BINDING_IDENTITY_KIND = "aivo_derivative"

#: Workstream 12B semantic aliases (aivo-general/-math/-code) resolve to a
#: family member ONLY when its serving binding is certified for the
#: matching task class — "may not receive traffic outside its certified
#: task classes." `general` covers the unrestricted charter; `math`/`code`
#: are the currently-named restricted aliases. Additive to any kind.
CERTIFIED_TASK_CLASSES = ("general", "math", "code")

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
_RFC3339_RE = re.compile(
    r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$"
)

TRAFFIC_STAGES = ("canary", "production")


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
    req("gatewayRoute")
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
