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
from itertools import pairwise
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
    "aivo-image",
    "aivo-video",
    # Subject specialists (ADR 0023): served from scale-to-zero GPU endpoints,
    # same binding/receipt discipline as every other id.
    "aivo-math",
    "aivo-code",
    # Dual-model routing pools (ADR 0024, CC-38): the default tutoring pool and
    # the advanced reasoning / multimodal / assessment / verification pool.
    # Served as `approved_stock` bindings of pinned upstream checkpoints,
    # deployed and scaled independently of each other.
    "aivo-tutor",
    "aivo-reasoner",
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

# F02: the repo's HOLD markers may never register. The all-zero digest is the
# deliberate "no signed build exists yet" pin (twin of PLACEHOLDER_DIGEST in
# infra/runpod/aivo_runpod/config.py and PLACEHOLDER_ARTIFACT_DIGEST in
# model-plane.ts) and a PLACEHOLDER deploymentId is minted only by editing a
# manifest by hand — neither is evidence of anything, so both fail closed here,
# in the Zod/JSON Schema twins and in the PostgreSQL CHECKs (migration 0277),
# all pinned to the same golden corpus.
PLACEHOLDER_ARTIFACT_DIGEST = "sha256:" + "0" * 64
_DEPLOYMENT_ID_PLACEHOLDER_RE = re.compile(r"placeholder", re.IGNORECASE)

TRAFFIC_STAGES = ("canary", "production")

# P2-GATEWAYROUTE-WEAK: a gateway ROUTE (service:/v1/…), never a runtime
# address. Twin of GATEWAY_ROUTE_PATTERN in model-plane.ts — the parity test
# pins it equal to the frozen JSON Schema `pattern`.
GATEWAY_ROUTE_PATTERN = r"^model-serving-svc:\/v1\/[a-z0-9][a-z0-9._-]*(?:\/[a-z0-9][a-z0-9._-]*)*$"
GATEWAY_ROUTE_MAX_LENGTH = 200
_GATEWAY_ROUTE_RE = re.compile(GATEWAY_ROUTE_PATTERN)


def validate_stock_acquisition(record: dict[str, Any]) -> list[str]:
    """Every problem with an approved-stock ACQUISITION RECORD (issue-list
    convention). This is the evidence that an unmodified upstream
    checkpoint completed AIVO's full lifecycle — candidate, metadata
    capture, terms review, security review, acquisition with immutable
    digests, compatibility verification, AIVO evaluation — before it may
    be registered under the truthful `approved_stock` identity
    (Workstream 12A). It plays the receipt's role for a stock worker: no
    acquisition record, no binding.

    Every checkpoint is dated; the two human reviews additionally name a
    reviewer and must have DECIDED `approved` (a pending or rejected
    review blocks exactly like a missing one). Two review lifecycles are
    recognized, and only the orderings common to both are enforced:

      * review-first — upstream terms/security reviewed before any byte
        is fetched (the original Workstream 12A assumption);
      * quarantine-first — the bytes are acquired into an immutable
        quarantine snapshot FIRST and the reviews then bind to the frozen
        artifacts (the AIVO acquisition program: the legal rung reviews
        the frozen LICENSE text, never the upstream page). The reviews
        are also independent rungs with no order between themselves.

    What can never be honest in either lifecycle: metadata captured
    before the candidate, a review before the candidate was captured,
    acquisition before the candidate, or compatibility/evaluation before
    the bytes existed to run.
    """
    issues: list[str] = []

    def req_str(field: str) -> None:
        value = record.get(field)
        if not isinstance(value, str) or not value.strip():
            issues.append(f"missing:{field}")

    def req_ts(field: str) -> str | None:
        value = record.get(field)
        if not isinstance(value, str) or not _RFC3339_RE.match(value):
            issues.append(f"missing-or-invalid-timestamp:{field}")
            return None
        return value

    def req_review(field: str) -> str | None:
        review = record.get(field)
        if not isinstance(review, dict):
            issues.append(f"missing:{field}")
            return None
        if not isinstance(review.get("reviewedBy"), str) or not review["reviewedBy"].strip():
            issues.append(f"missing:{field}.reviewedBy")
        reviewed_at = review.get("reviewedAt")
        if not isinstance(reviewed_at, str) or not _RFC3339_RE.match(reviewed_at):
            issues.append(f"missing-or-invalid-timestamp:{field}.reviewedAt")
            reviewed_at = None
        if review.get("decision") != "approved":
            issues.append(f"{field}-not-approved:{review.get('decision')}")
        return reviewed_at

    # Retains upstream identity and lineage — never described as AIVO-trained.
    req_str("upstreamModelRef")
    req_str("upstreamRevision")
    upstream_digest = record.get("upstreamArtifactDigest")
    if not isinstance(upstream_digest, str) or not _DIGEST_RE.match(upstream_digest):
        issues.append("missing-or-invalid:upstreamArtifactDigest")
    req_str("licenseIdentifier")
    req_str("modelCardRef")

    # Explicit use restrictions (never implicitly "general purpose").
    restrictions = record.get("useRestrictions")
    if (
        not isinstance(restrictions, list)
        or not restrictions
        or not all(isinstance(r, str) and r.strip() for r in restrictions)
    ):
        issues.append("missing:useRestrictions")

    # The lifecycle checkpoints. Reviews may precede acquisition
    # (review-first) or follow it (quarantine-first) and carry no order
    # between themselves; everything else is invariant in both lifecycles.
    candidate_at = req_ts("candidateCapturedAt")
    metadata_at = req_ts("metadataCapturedAt")
    terms_at = req_review("termsReview")
    security_at = req_review("securityReview")
    acquired_at = req_ts("acquiredAt")
    compatibility_at = req_ts("compatibilityVerifiedAt")
    evaluation_at = req_ts("evaluationPassedAt")

    chains = (
        # the artifact chain: capture → metadata → bytes → runs
        (
            ("candidateCapturedAt", candidate_at),
            ("metadataCapturedAt", metadata_at),
            ("acquiredAt", acquired_at),
            ("compatibilityVerifiedAt", compatibility_at),
            ("evaluationPassedAt", evaluation_at),
        ),
        # each review reviews a captured candidate
        (("candidateCapturedAt", candidate_at), ("termsReview.reviewedAt", terms_at)),
        (("candidateCapturedAt", candidate_at), ("securityReview.reviewedAt", security_at)),
    )
    for chain in chains:
        present = [(name, ts) for name, ts in chain if ts is not None]
        for (prev_name, prev_ts), (name, ts) in pairwise(present):
            if ts < prev_ts:
                issues.append(f"lifecycle-out-of-order:{name}-before-{prev_name}")

    return issues


def validate_binding(binding: dict[str, Any]) -> list[str]:
    """Return every violation (issue-list convention — audits see all
    problems at once, not just the first)."""
    issues: list[str] = []

    def req(field: str) -> Any:
        value = binding.get(field)
        if value in (None, ""):
            issues.append(f"missing:{field}")
        return value

    identity_kind = binding.get("identityKind", DEFAULT_BINDING_IDENTITY_KIND)
    if identity_kind not in BINDING_IDENTITY_KINDS:
        issues.append(f"unknown-identity-kind:{identity_kind}")

    model_id = req("modelId")
    if model_id and model_id not in AIVO_MODEL_FAMILY:
        issues.append(f"unknown-model:{model_id}")
    model_version = req("modelVersion")
    digest = req("artifactDigest")
    if digest and not _DIGEST_RE.match(str(digest)):
        issues.append("artifact-digest-format")
    elif digest and str(digest) == PLACEHOLDER_ARTIFACT_DIGEST:
        # Valid hex, but the repo's HOLD marker — never a registrable artifact.
        issues.append("artifact-digest-placeholder")
    stage = req("stage")
    if stage and stage not in DEPLOYMENT_STAGES:
        issues.append(f"unknown-stage:{stage}")
    route = req("gatewayRoute")
    if route and (
        len(str(route)) > GATEWAY_ROUTE_MAX_LENGTH or not _GATEWAY_ROUTE_RE.match(str(route))
    ):
        issues.append("gateway-route-shape")
    deployment_id = req("deploymentId")
    if deployment_id and _DEPLOYMENT_ID_PLACEHOLDER_RE.search(str(deployment_id)):
        # Only a real ADR 0018 traffic-stage binding mints deploymentIds; a
        # hand-edited PLACEHOLDER id must never enter the registry.
        issues.append("deployment-id-placeholder")
    activated = binding.get("activatedAt")
    if activated and not _RFC3339_RE.match(str(activated)):
        issues.append("activated-at-format")

    # Workstream 12A/12B: identity-kind-specific evidence. Checked here (not
    # only at the route) so a pure validate_binding(dict) call — the same
    # convention every other rule in this function follows — sees the full
    # issue list without touching the database.
    task_classes = binding.get("certifiedTaskClasses")
    if identity_kind == "approved_stock":
        # "may not receive traffic outside its certified task classes" —
        # unlike a derivative (unrestricted/general by default), a stock
        # worker must NAME what it is certified for.
        if not isinstance(task_classes, list) or not task_classes:
            issues.append("missing:certifiedTaskClasses")
        acquisition = binding.get("stockAcquisition")
        if not isinstance(acquisition, dict):
            issues.append("missing:stockAcquisition")
        else:
            issues.extend(
                f"stockAcquisition.{issue}" for issue in validate_stock_acquisition(acquisition)
            )
    elif task_classes is not None:
        # Optional even for a derivative — declaring it lets the semantic-
        # alias resolver route restricted traffic honestly either way.
        if not isinstance(task_classes, list) or not task_classes:
            issues.append("certifiedTaskClasses-invalid-format")
    if isinstance(task_classes, list):
        issues.extend(
            f"unknown-task-class:{tc}" for tc in task_classes if tc not in CERTIFIED_TASK_CLASSES
        )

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
