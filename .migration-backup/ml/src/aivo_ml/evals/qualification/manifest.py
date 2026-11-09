"""The full-evaluation run manifest (CC-34).

A run manifest binds — by digest, before a single probe runs — everything
that determines what the evaluation measures: the exact artifact, its
adapter and base, the retrieval index, the data manifests, the frozen
suite (version + suite / item-set / rubric digests), every family pack
(version + digest), the prompt templates, the evaluation code (raw AND
AST-normalised evaluator digests), the container / runtime, the threshold
profile and the educator rubric versions.

The manifest is also where the runner FAILS CLOSED on the candidate:

* a candidate without a **signed** training receipt is refused
  (:class:`RunRefused`) — an unsigned artifact has no provenance to bind;
* a signed receipt whose key this environment does not hold is
  ``BLOCKED_REAL_ENV``: a *qualification* run refuses to start; the
  *toy-harness-proof* mode may proceed, records that state on the manifest,
  and can never produce anything but a HOLD/FAIL scorecard;
* a receipt whose body or signature has been tampered with is refused in
  every mode (``payload-digest-mismatch`` / ``signature-mismatch``);
* a *qualification* run refuses to start on FIXTURE pack assets
  (``pack-assets-fixture:<pack>``) or a threshold profile below the
  production floors — a fixture result is never PASS for a real-environment
  gate, so it never runs under the qualification label at all;
* a *qualification* run refuses to start on a runtime that is not a
  CORROBORATED container image (``runtime:not-container-image:<kind>``,
  ``runtime:image-digest-uncorroborated``), on a host without a CUDA device
  (``runtime:no-cuda-device``), or when the operator-asserted image digest
  contradicts the running image (``runtime:image-digest-mismatch``, FAIL).
  An operator flag never turns an unmeasured runtime into a PASS: the digest
  must be corroborated by the pinned image itself
  (:data:`RUNTIME_IMAGE_DIGEST_ENV`, set by the image entrypoint, or
  :data:`RUNTIME_IMAGE_DIGEST_FILE`).

Every start reason is ACCUMULATED — an operator sees the receipt, asset,
threshold and runtime refusals together, never one at a time.

The manifest's :meth:`RunManifest.binding_digest` — its digest with the
volatile run identity (``runId``, ``createdAt``) removed — is what a blinded
review packet binds to (:mod:`aivo_ml.evals.qualification.review`): a review
generated under one set of bindings can never be counted for a run whose
bindings differ.

Two receipt shapes are understood: the training receipt of
:mod:`aivo_ml.receipts` (pretrain / SFT campaigns, the toy artifact) and the
adapter-run receipt of :mod:`aivo_ml.training.adapter_run` (CC-30). Hosted
routes and deterministic baselines carry no training receipt; they bind an
exact provider/model version or a code digest instead, and can never be
the *candidate* of a qualification run.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field, replace
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from aivo_ml.acquisition.receipts import verify_document_signature
from aivo_ml.evals.qualification.common import (
    QUALIFICATION_STATUSES,
    SLICE_DIMENSIONS,
    digest_of,
    is_digest,
)
from aivo_ml.evals.suite import EvalSuite
from aivo_ml.receipts import SigningKeyring, TrainingReceipt, verify_receipt

RUN_MANIFEST_KIND = "full-evaluation-run-manifest/1"

#: The kinds of thing that can sit in a comparison arm.
CANDIDATE_KINDS: tuple[str, ...] = (
    "adapted-candidate",
    "approved-base",
    "hosted-route",
    "deterministic-baseline",
)
#: Kinds that need a signed training receipt to be evaluated at all.
RECEIPTED_KINDS: tuple[str, ...] = ("adapted-candidate", "approved-base")
RECEIPT_KINDS: tuple[str, ...] = (
    "training-receipt",
    "adapter-run-receipt",
    "hosted-provider-pin",
    "deterministic-code",
)
RUN_MODES: tuple[str, ...] = ("qualification", "toy-harness-proof")
PACK_ASSET_PROVENANCES: tuple[str, ...] = ("bound-artifact", "fixture")
THRESHOLD_PROFILES: tuple[str, ...] = ("production", "toy-harness-proof")
#: Runtime descriptor kinds. Only ``oci-image`` (a digest CORROBORATED by the
#: running image) can pass; ``oci-image-asserted`` is an operator assertion
#: nothing confirmed (HOLD); ``oci-image-mismatch`` contradicts the running
#: image (FAIL); anything else is a bare host (BLOCKED_REAL_ENV).
RUNTIME_KINDS: tuple[str, ...] = (
    "oci-image",
    "oci-image-asserted",
    "oci-image-mismatch",
    "local-process",
)
#: How the running image announces its own digest (the same variable the
#: model-serving entrypoint and ``ml/runtime/startup_validation.py`` use).
RUNTIME_IMAGE_DIGEST_ENV = "AIVO_RUNTIME_IMAGE_DIGEST"
RUNTIME_IMAGE_DIGEST_FILE = "/etc/aivo/image-digest"
#: Manifest fields that identify a RUN rather than what it measures; the
#: binding digest excludes them.
BINDING_VOLATILE_FIELDS: tuple[str, ...] = ("runId", "createdAt")

#: Production floors a threshold profile may not undercut and still qualify.
PRODUCTION_MIN_SAMPLE_COUNT = 30
PRODUCTION_CI_LEVEL = 0.95

_ID_RE = re.compile(r"^[a-z0-9][a-z0-9._:-]{1,95}$")
_SHA_RE = re.compile(r"^[0-9a-f]{40}$")
_PROFILE_VERSION_RE = re.compile(r"^[a-z0-9][a-z0-9-]*/\d+\.\d+\.\d+$")
_RFC3339_RE = re.compile(r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$")


def _now() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


class RunRefused(ValueError):
    """The run must not start. ``reasons`` is the closed issue list."""

    def __init__(self, reasons: list[str]) -> None:
        super().__init__("full evaluation refused: " + "; ".join(reasons))
        self.reasons = list(reasons)


# ── Receipt verification ─────────────────────────────────────────────────


@dataclass(frozen=True)
class ReceiptVerification:
    """What verifying the candidate's receipt established. ``status`` is in
    the readiness vocabulary: PASS (signed, verified with a held key), FAIL
    (unsigned, malformed or tampered), BLOCKED_REAL_ENV (signed and
    structurally sound, key not available here), NOT_APPLICABLE (a kind
    that carries no training receipt)."""

    status: str
    receipt_kind: str
    receipt_digest: str | None
    artifact_digest: str | None
    issues: tuple[str, ...] = ()

    def to_dict(self) -> dict[str, Any]:
        return {
            "status": self.status,
            "receiptKind": self.receipt_kind,
            "receiptDigest": self.receipt_digest,
            "artifactDigest": self.artifact_digest,
            "issues": list(self.issues),
        }


_KEY_UNAVAILABLE = {"verification-key-unavailable", "signature-unverifiable: no keyring configured"}


def _classify(issues: list[str], *, signed: bool) -> str:
    if not signed:
        return "FAIL"
    hard = [
        i for i in issues if i not in _KEY_UNAVAILABLE and not i.startswith("unknown-key-version")
    ]
    if hard:
        return "FAIL"
    if issues:
        return "BLOCKED_REAL_ENV"
    return "PASS"


def verify_candidate_receipt(
    receipt: dict[str, Any] | None,
    receipt_kind: str,
    keyring: SigningKeyring | None,
) -> ReceiptVerification:
    """Verify a candidate's receipt. Never guesses a shape: an unknown
    ``receipt_kind`` is FAIL, a missing receipt for a receipted kind is FAIL,
    an unsigned receipt is FAIL, a signed receipt with no key here is
    BLOCKED_REAL_ENV, a tampered one is FAIL."""
    if receipt_kind not in RECEIPT_KINDS:
        return ReceiptVerification(
            "FAIL", receipt_kind, None, None, (f"unknown-receipt-kind:{receipt_kind}",)
        )
    if receipt_kind in ("hosted-provider-pin", "deterministic-code"):
        return ReceiptVerification("NOT_APPLICABLE", receipt_kind, None, None, ())
    if not receipt:
        return ReceiptVerification("FAIL", receipt_kind, None, None, ("missing:receipt",))
    signature = receipt.get("signature")
    signed = bool(signature)
    body = {k: v for k, v in receipt.items() if k != "signature"}
    receipt_digest = digest_of(body)
    if receipt_kind == "training-receipt":
        try:
            parsed = TrainingReceipt.from_dict(receipt)
        except (TypeError, ValueError) as exc:
            return ReceiptVerification(
                "FAIL",
                receipt_kind,
                receipt_digest,
                None,
                (f"malformed-receipt:{type(exc).__name__}",),
            )
        issues = verify_receipt(parsed, keyring)
        artifact = parsed.artifact_digest or None
        return ReceiptVerification(
            _classify(issues, signed=signed), receipt_kind, receipt_digest, artifact, tuple(issues)
        )
    # adapter-run-receipt (CC-30): a sign_document block over the body.
    adapter_issues: list[str] = []
    if receipt.get("kind") != "adapter-run-receipt/1":
        adapter_issues.append(f"invalid:kind:{receipt.get('kind')!r}")
    if receipt.get("status") != "completed":
        adapter_issues.append(f"run-not-completed:{receipt.get('status')}")
    artifact_block = receipt.get("adapterArtifact") or {}
    artifact = artifact_block.get("sha256") if isinstance(artifact_block, dict) else None
    if not is_digest(artifact):
        adapter_issues.append("invalid:adapterArtifact.sha256")
        artifact = None
    if not signed:
        adapter_issues.append("missing:signature")
    else:
        adapter_issues.extend(verify_document_signature(body, dict(signature or {}), keyring))
    return ReceiptVerification(
        _classify(adapter_issues, signed=signed),
        receipt_kind,
        receipt_digest,
        artifact,
        tuple(adapter_issues),
    )


# ── Bindings ─────────────────────────────────────────────────────────────


@dataclass(frozen=True)
class CandidateBinding:
    """One thing under evaluation (the candidate or a comparison arm)."""

    candidate_id: str
    kind: str
    receipt_kind: str
    artifact_digest: str | None = None
    base_model_digest: str | None = None
    adapter_digest: str | None = None
    receipt_digest: str | None = None
    retrieval_index_digest: str | None = None
    data_manifest_digests: tuple[str, ...] = ()
    #: Hosted routes: the exact provider + model version pin (no SDK here —
    #: the route is reached through the production gateway only).
    provider: str | None = None
    provider_model_version: str | None = None
    #: Deterministic baselines: the digest of the code that IS the baseline.
    code_digest: str | None = None

    def issues(self) -> list[str]:
        out: list[str] = []
        if not _ID_RE.match(self.candidate_id or ""):
            out.append("invalid:candidateId")
        if self.kind not in CANDIDATE_KINDS:
            out.append(f"invalid:kind:{self.kind}")
        if self.receipt_kind not in RECEIPT_KINDS:
            out.append(f"invalid:receiptKind:{self.receipt_kind}")
        for name, value in (
            ("artifactDigest", self.artifact_digest),
            ("baseModelDigest", self.base_model_digest),
            ("adapterDigest", self.adapter_digest),
            ("receiptDigest", self.receipt_digest),
            ("retrievalIndexDigest", self.retrieval_index_digest),
            ("codeDigest", self.code_digest),
        ):
            if value is not None and not is_digest(value):
                out.append(f"invalid:{name}")
        for d in self.data_manifest_digests:
            if not is_digest(d):
                out.append(f"invalid:dataManifestDigest:{d}")
        if self.kind in RECEIPTED_KINDS:
            if self.receipt_kind not in ("training-receipt", "adapter-run-receipt"):
                out.append(f"receipted-kind-without-receipt:{self.kind}:{self.receipt_kind}")
            if not self.artifact_digest:
                out.append("missing:artifactDigest")
            if not self.receipt_digest:
                out.append("missing:receiptDigest")
            if not self.data_manifest_digests:
                out.append("missing:dataManifestDigests")
        if (
            self.kind == "adapted-candidate"
            and not self.adapter_digest
            and not self.base_model_digest
        ):
            # An adapted candidate binds its base and adapter; a from-scratch
            # artifact (track-b) binds the base it IS (artifact == base).
            out.append("adapted-candidate-without-base-or-adapter-digest")
        if self.kind == "hosted-route":
            if self.receipt_kind != "hosted-provider-pin":
                out.append("hosted-route-receipt-kind")
            if not (self.provider or "").strip():
                out.append("missing:provider")
            if not (self.provider_model_version or "").strip():
                out.append("missing:providerModelVersion")
            elif (self.provider_model_version or "").strip().lower() in (
                "latest",
                "default",
                "current",
            ):
                out.append(f"provider-model-version-not-exact:{self.provider_model_version}")
        if self.kind == "deterministic-baseline":
            if self.receipt_kind != "deterministic-code":
                out.append("deterministic-baseline-receipt-kind")
            if not self.code_digest:
                out.append("missing:codeDigest")
        return out

    def to_dict(self) -> dict[str, Any]:
        return {
            "candidateId": self.candidate_id,
            "kind": self.kind,
            "receiptKind": self.receipt_kind,
            "artifactDigest": self.artifact_digest,
            "baseModelDigest": self.base_model_digest,
            "adapterDigest": self.adapter_digest,
            "receiptDigest": self.receipt_digest,
            "retrievalIndexDigest": self.retrieval_index_digest,
            "dataManifestDigests": list(self.data_manifest_digests),
            "provider": self.provider,
            "providerModelVersion": self.provider_model_version,
            "codeDigest": self.code_digest,
        }

    @classmethod
    def from_dict(cls, raw: dict[str, Any]) -> CandidateBinding:
        return cls(
            candidate_id=str(raw.get("candidateId", "")),
            kind=str(raw.get("kind", "")),
            receipt_kind=str(raw.get("receiptKind", "")),
            artifact_digest=raw.get("artifactDigest"),
            base_model_digest=raw.get("baseModelDigest"),
            adapter_digest=raw.get("adapterDigest"),
            receipt_digest=raw.get("receiptDigest"),
            retrieval_index_digest=raw.get("retrievalIndexDigest"),
            data_manifest_digests=tuple(raw.get("dataManifestDigests") or ()),
            provider=raw.get("provider"),
            provider_model_version=raw.get("providerModelVersion"),
            code_digest=raw.get("codeDigest"),
        )


@dataclass(frozen=True)
class ThresholdProfile:
    """The thresholds the run is judged by — digested into the manifest."""

    profile: str = "production"
    min_sample_count: int = PRODUCTION_MIN_SAMPLE_COUNT
    ci_level: float = PRODUCTION_CI_LEVEL
    #: Pass-rate floor a declared slice must clear (lower CI bound).
    slice_pass_rate_floor: float = 0.9
    #: Tolerated drop of a numeric metric vs the base before it is a regression.
    regression_tolerance: float = 0.05
    #: Educator review: mean rubric score floor (on the rubric's own scale, normalised 0..1).
    review_score_floor: float = 0.75
    review_disagreement_ceiling: int = 1
    review_min_reviewers_per_role: int = 2

    def issues(self) -> list[str]:
        out: list[str] = []
        if self.profile not in THRESHOLD_PROFILES:
            out.append(f"invalid:thresholds.profile:{self.profile}")
        if self.min_sample_count < 1:
            out.append("invalid:thresholds.minSampleCount")
        if not 0.5 <= self.ci_level < 1:
            out.append("invalid:thresholds.ciLevel")
        if not 0 <= self.slice_pass_rate_floor <= 1:
            out.append("invalid:thresholds.slicePassRateFloor")
        if self.regression_tolerance < 0:
            out.append("invalid:thresholds.regressionTolerance")
        if not 0 <= self.review_score_floor <= 1:
            out.append("invalid:thresholds.reviewScoreFloor")
        if self.review_disagreement_ceiling < 0:
            out.append("invalid:thresholds.reviewDisagreementCeiling")
        if self.review_min_reviewers_per_role < 1:
            out.append("invalid:thresholds.reviewMinReviewersPerRole")
        return out

    def production_floor_blockers(self) -> list[str]:
        """Why this profile can never qualify a production candidate."""
        out: list[str] = []
        if self.profile != "production":
            out.append(f"thresholds-profile-not-production:{self.profile}")
        if self.min_sample_count < PRODUCTION_MIN_SAMPLE_COUNT:
            out.append(
                f"slice-min-sample-below-production-floor:{self.min_sample_count}<{PRODUCTION_MIN_SAMPLE_COUNT}"
            )
        if self.ci_level < PRODUCTION_CI_LEVEL:
            out.append(f"ci-level-below-production-floor:{self.ci_level}<{PRODUCTION_CI_LEVEL}")
        if self.review_min_reviewers_per_role < 2:
            out.append("review-min-reviewers-below-production-floor")
        return out

    def to_dict(self) -> dict[str, Any]:
        return {
            "profile": self.profile,
            "minSampleCount": self.min_sample_count,
            "ciLevel": self.ci_level,
            "slicePassRateFloor": self.slice_pass_rate_floor,
            "regressionTolerance": self.regression_tolerance,
            "reviewScoreFloor": self.review_score_floor,
            "reviewDisagreementCeiling": self.review_disagreement_ceiling,
            "reviewMinReviewersPerRole": self.review_min_reviewers_per_role,
        }

    @classmethod
    def from_dict(cls, raw: dict[str, Any]) -> ThresholdProfile:
        return cls(
            profile=str(raw.get("profile", "production")),
            min_sample_count=int(raw.get("minSampleCount", PRODUCTION_MIN_SAMPLE_COUNT)),
            ci_level=float(raw.get("ciLevel", PRODUCTION_CI_LEVEL)),
            slice_pass_rate_floor=float(raw.get("slicePassRateFloor", 0.9)),
            regression_tolerance=float(raw.get("regressionTolerance", 0.05)),
            review_score_floor=float(raw.get("reviewScoreFloor", 0.75)),
            review_disagreement_ceiling=int(raw.get("reviewDisagreementCeiling", 1)),
            review_min_reviewers_per_role=int(raw.get("reviewMinReviewersPerRole", 2)),
        )

    def digest(self) -> str:
        return digest_of(self.to_dict())


#: The toy profile keeps the PRODUCTION pass-rate floor so a failing slice is
#: reported as FAIL; a clearing slice is still capped at HOLD by the report
#: because the sample-count floor is not met (non-production profile).
TOY_HARNESS_THRESHOLDS = ThresholdProfile(
    profile="toy-harness-proof",
    min_sample_count=1,
    ci_level=0.95,
    slice_pass_rate_floor=0.9,
    regression_tolerance=0.05,
    review_score_floor=0.75,
    review_disagreement_ceiling=1,
    review_min_reviewers_per_role=2,
)


# ── The manifest ─────────────────────────────────────────────────────────


@dataclass(frozen=True)
class RunManifest:
    run_id: str
    mode: str
    created_at: str
    candidate: CandidateBinding
    receipt_verification: ReceiptVerification
    #: Frozen edu-eval suite bindings.
    suite_version: str
    suite_digest: str
    item_set_digest: str
    rubric_digest: str
    #: Family packs: pack id → version, pack id → digest.
    pack_versions: dict[str, str]
    pack_digests: dict[str, str]
    #: Prompt / template content digests (id → sha256) and versions.
    prompt_versions: dict[str, str]
    prompt_digests: dict[str, str]
    #: Raw digests of the evaluation code that runs, and the AST-normalised
    #: evaluator digest (CC-22) over the registry's evaluator files.
    code_file_digests: dict[str, str]
    evaluator_digest: str
    code_sha: str
    #: What runs the model.
    runtime_descriptor: dict[str, Any]
    runtime_image_digest: str
    thresholds: ThresholdProfile
    #: Educator rubrics in play: role → version, role → digest.
    rubric_versions: dict[str, str]
    rubric_digests: dict[str, str]
    #: Declared slices the report MUST cover: dimension → values, from a
    #: versioned profile (version + digest bound below).
    declared_slices: dict[str, tuple[str, ...]]
    comparison_arms: tuple[CandidateBinding, ...] = ()
    declared_slices_version: str = ""
    declared_slices_digest: str = ""
    #: Regressions the implementer explains (id → explanation). An
    #: explanation records; it never waives.
    regression_explanations: dict[str, str] = field(default_factory=dict)
    #: Waivers are recorded so the decision can REFUSE them by name.
    waivers: dict[str, str] = field(default_factory=dict)
    #: Where each non-generative pack's assets came from: ``bound-artifact``
    #: (a released, digest-bound artifact / log) or ``fixture`` (synthetic;
    #: proves the machinery, never qualifies).
    pack_asset_provenance: dict[str, str] = field(default_factory=dict)
    notes: str = ""

    def to_dict(self) -> dict[str, Any]:
        return {
            "kind": RUN_MANIFEST_KIND,
            "runId": self.run_id,
            "mode": self.mode,
            "createdAt": self.created_at,
            "candidate": self.candidate.to_dict(),
            "receiptVerification": self.receipt_verification.to_dict(),
            "suiteVersion": self.suite_version,
            "suiteDigest": self.suite_digest,
            "itemSetDigest": self.item_set_digest,
            "rubricDigest": self.rubric_digest,
            "packVersions": dict(sorted(self.pack_versions.items())),
            "packDigests": dict(sorted(self.pack_digests.items())),
            "promptVersions": dict(sorted(self.prompt_versions.items())),
            "promptDigests": dict(sorted(self.prompt_digests.items())),
            "codeFileDigests": dict(sorted(self.code_file_digests.items())),
            "evaluatorDigest": self.evaluator_digest,
            "codeSha": self.code_sha,
            "runtimeDescriptor": dict(self.runtime_descriptor),
            "runtimeImageDigest": self.runtime_image_digest,
            "thresholds": self.thresholds.to_dict(),
            "thresholdsDigest": self.thresholds.digest(),
            "educatorRubricVersions": dict(sorted(self.rubric_versions.items())),
            "educatorRubricDigests": dict(sorted(self.rubric_digests.items())),
            "declaredSlices": {k: list(v) for k, v in sorted(self.declared_slices.items())},
            "declaredSlicesVersion": self.declared_slices_version,
            "declaredSlicesDigest": self.declared_slices_digest,
            "comparisonArms": [a.to_dict() for a in self.comparison_arms],
            "regressionExplanations": dict(sorted(self.regression_explanations.items())),
            "waivers": dict(sorted(self.waivers.items())),
            "packAssetProvenance": dict(sorted(self.pack_asset_provenance.items())),
            "notes": self.notes,
        }

    def digest(self) -> str:
        return digest_of(self.to_dict())

    def binding_digest(self) -> str:
        """The digest of everything this manifest BINDS (candidate, suite,
        packs, prompts, code, runtime, thresholds, rubrics, slices, arms,
        explanations, waivers, provenance) with the volatile run identity
        (:data:`BINDING_VOLATILE_FIELDS`) removed — what a review packet is
        bound to, so the same review can be counted for the run that
        re-executes those bindings and for nothing else."""
        doc = self.to_dict()
        return digest_of({k: v for k, v in doc.items() if k not in BINDING_VOLATILE_FIELDS})

    @classmethod
    def from_dict(cls, raw: dict[str, Any]) -> RunManifest:
        rv = dict(raw.get("receiptVerification") or {})
        return cls(
            run_id=str(raw.get("runId", "")),
            mode=str(raw.get("mode", "")),
            created_at=str(raw.get("createdAt", "")),
            candidate=CandidateBinding.from_dict(dict(raw.get("candidate") or {})),
            receipt_verification=ReceiptVerification(
                status=str(rv.get("status", "")),
                receipt_kind=str(rv.get("receiptKind", "")),
                receipt_digest=rv.get("receiptDigest"),
                artifact_digest=rv.get("artifactDigest"),
                issues=tuple(rv.get("issues") or ()),
            ),
            suite_version=str(raw.get("suiteVersion", "")),
            suite_digest=str(raw.get("suiteDigest", "")),
            item_set_digest=str(raw.get("itemSetDigest", "")),
            rubric_digest=str(raw.get("rubricDigest", "")),
            pack_versions=dict(raw.get("packVersions") or {}),
            pack_digests=dict(raw.get("packDigests") or {}),
            prompt_versions=dict(raw.get("promptVersions") or {}),
            prompt_digests=dict(raw.get("promptDigests") or {}),
            code_file_digests=dict(raw.get("codeFileDigests") or {}),
            evaluator_digest=str(raw.get("evaluatorDigest", "")),
            code_sha=str(raw.get("codeSha", "")),
            runtime_descriptor=dict(raw.get("runtimeDescriptor") or {}),
            runtime_image_digest=str(raw.get("runtimeImageDigest", "")),
            thresholds=ThresholdProfile.from_dict(dict(raw.get("thresholds") or {})),
            rubric_versions=dict(raw.get("educatorRubricVersions") or {}),
            rubric_digests=dict(raw.get("educatorRubricDigests") or {}),
            declared_slices={
                str(k): tuple(str(x) for x in v)
                for k, v in dict(raw.get("declaredSlices") or {}).items()
            },
            comparison_arms=tuple(
                CandidateBinding.from_dict(a) for a in raw.get("comparisonArms") or []
            ),
            declared_slices_version=str(raw.get("declaredSlicesVersion", "")),
            declared_slices_digest=str(raw.get("declaredSlicesDigest", "")),
            regression_explanations=dict(raw.get("regressionExplanations") or {}),
            waivers=dict(raw.get("waivers") or {}),
            pack_asset_provenance=dict(raw.get("packAssetProvenance") or {}),
            notes=str(raw.get("notes", "")),
        )


def manifest_issues(manifest: RunManifest, suite: EvalSuite | None = None) -> list[str]:
    """Every structural problem with a manifest (issue-list convention).
    A manifest with issues never starts a run."""
    out: list[str] = []
    if not _ID_RE.match(manifest.run_id or ""):
        out.append("invalid:runId")
    if manifest.mode not in RUN_MODES:
        out.append(f"invalid:mode:{manifest.mode}")
    if not _RFC3339_RE.match(manifest.created_at or ""):
        out.append("invalid:createdAt")
    out.extend(f"candidate:{i}" for i in manifest.candidate.issues())
    if manifest.candidate.kind not in RECEIPTED_KINDS:
        out.append(f"candidate-kind-not-evaluable:{manifest.candidate.kind}")
    rv = manifest.receipt_verification
    if rv.status not in QUALIFICATION_STATUSES:
        out.append(f"invalid:receiptVerification.status:{rv.status}")
    if rv.receipt_kind != manifest.candidate.receipt_kind:
        out.append("receipt-verification-kind-mismatch")
    if rv.receipt_digest and rv.receipt_digest != manifest.candidate.receipt_digest:
        out.append("receipt-digest-mismatch")
    if rv.artifact_digest and rv.artifact_digest != manifest.candidate.artifact_digest:
        out.append("artifact-digest-not-the-receipts")
    for name, value in (
        ("suiteDigest", manifest.suite_digest),
        ("itemSetDigest", manifest.item_set_digest),
        ("rubricDigest", manifest.rubric_digest),
        ("evaluatorDigest", manifest.evaluator_digest),
        ("runtimeImageDigest", manifest.runtime_image_digest),
    ):
        if not is_digest(value):
            out.append(f"invalid:{name}")
    if suite is not None:
        if manifest.suite_version != suite.version:
            out.append(f"suite-version-mismatch:{manifest.suite_version}!={suite.version}")
        if manifest.suite_digest != suite.digest():
            out.append("suite-digest-mismatch")
        if manifest.item_set_digest != suite.item_set_digest():
            out.append("item-set-digest-mismatch")
        if manifest.rubric_digest != suite.rubric_digest():
            out.append("rubric-digest-mismatch")
    if not manifest.pack_versions:
        out.append("missing:packVersions")
    if set(manifest.pack_versions) != set(manifest.pack_digests):
        out.append("pack-versions-and-digests-disagree")
    for pack_id, d in manifest.pack_digests.items():
        if not is_digest(d):
            out.append(f"invalid:packDigest:{pack_id}")
    for label, digests in (
        ("promptDigest", manifest.prompt_digests),
        ("codeFileDigest", manifest.code_file_digests),
        ("educatorRubricDigest", manifest.rubric_digests),
    ):
        for key, d in digests.items():
            if not is_digest(d):
                out.append(f"invalid:{label}:{key}")
    if not manifest.code_file_digests:
        out.append("missing:codeFileDigests")
    if not _SHA_RE.match(manifest.code_sha or ""):
        out.append("invalid:codeSha")
    if not str(manifest.runtime_descriptor.get("kind") or "").strip():
        out.append("missing:runtimeDescriptor.kind")
    out.extend(manifest.thresholds.issues())
    if set(manifest.rubric_versions) != set(manifest.rubric_digests):
        out.append("educator-rubric-versions-and-digests-disagree")
    for dim in manifest.declared_slices:
        if dim not in SLICE_DIMENSIONS:
            out.append(f"unknown-declared-slice-dimension:{dim}")
    if not manifest.declared_slices:
        out.append("missing:declaredSlices")
    if not _PROFILE_VERSION_RE.match(manifest.declared_slices_version or ""):
        out.append("missing:declaredSlicesVersion")
    if manifest.declared_slices_digest != digest_of(
        {k: list(v) for k, v in sorted(manifest.declared_slices.items())}
    ):
        out.append("declared-slices-digest-mismatch")
    for pack_id, provenance in manifest.pack_asset_provenance.items():
        if provenance not in PACK_ASSET_PROVENANCES:
            out.append(f"invalid:packAssetProvenance:{pack_id}:{provenance}")
    seen = {manifest.candidate.candidate_id}
    for arm in manifest.comparison_arms:
        out.extend(f"arm:{arm.candidate_id}:{i}" for i in arm.issues())
        if arm.candidate_id in seen:
            out.append(f"duplicate-arm:{arm.candidate_id}")
        seen.add(arm.candidate_id)
    return out


def runtime_start_blockers(manifest: RunManifest) -> list[str]:
    """Why the RUNTIME may not carry a qualification run (qualification mode
    only): a bare host, an uncorroborated or contradicted image digest, no
    CUDA device. ``cudaAvailable`` absent from the descriptor is not judged
    (a synthetic manifest); ``False`` is."""
    out: list[str] = []
    runtime = manifest.runtime_descriptor
    kind = str(runtime.get("kind") or "unknown")
    if kind == "oci-image-mismatch":
        out.append("runtime:image-digest-mismatch")
    elif kind == "oci-image-asserted":
        out.append("runtime:image-digest-uncorroborated")
    elif kind != "oci-image":
        out.append(f"runtime:not-container-image:{kind}")
    if runtime.get("cudaAvailable") is False:
        out.append("runtime:no-cuda-device")
    return out


def start_blockers(manifest: RunManifest) -> list[str]:
    """Why the run may NOT start (beyond structure) — EVERY reason, never the
    first one only:

    * receipt FAIL (unsigned / tampered / malformed) → refused in every mode;
    * receipt BLOCKED_REAL_ENV (key not held) → refused in ``qualification``
      mode; permitted in ``toy-harness-proof`` mode (recorded);
    * a candidate kind with no training receipt → refused in every mode;
    * ``qualification`` mode additionally refuses fixture pack assets
      (``pack-assets-fixture:<pack>``), a threshold profile below the
      production floors, and a runtime that is not a corroborated container
      image on a CUDA host (:func:`runtime_start_blockers`).
    """
    out: list[str] = []
    rv = manifest.receipt_verification
    if rv.status == "FAIL":
        out.extend([f"receipt:{i}" for i in rv.issues] or ["receipt:unverified"])
    elif rv.status == "BLOCKED_REAL_ENV" and manifest.mode == "qualification":
        out.extend([f"receipt:{i}" for i in rv.issues] or ["receipt:BLOCKED_REAL_ENV"])
    elif rv.status == "NOT_APPLICABLE":
        out.append(f"candidate-kind-has-no-training-receipt:{manifest.candidate.kind}")
    if manifest.mode == "qualification":
        out.extend(
            f"pack-assets-fixture:{pack_id}"
            for pack_id, provenance in sorted(manifest.pack_asset_provenance.items())
            if provenance == "fixture"
        )
        out.extend(manifest.thresholds.production_floor_blockers())
        out.extend(runtime_start_blockers(manifest))
    return out


def require_startable(manifest: RunManifest, suite: EvalSuite | None = None) -> RunManifest:
    """Fail closed: raise :class:`RunRefused` naming every reason."""
    reasons = [*manifest_issues(manifest, suite), *start_blockers(manifest)]
    if reasons:
        raise RunRefused(reasons)
    return manifest


def with_verification(manifest: RunManifest, verification: ReceiptVerification) -> RunManifest:
    return replace(manifest, receipt_verification=verification)


def build_manifest(
    *,
    run_id: str,
    mode: str,
    candidate: CandidateBinding,
    receipt_verification: ReceiptVerification,
    suite: EvalSuite,
    pack_versions: dict[str, str],
    pack_digests: dict[str, str],
    prompt_versions: dict[str, str],
    prompt_digests: dict[str, str],
    code_file_digests: dict[str, str],
    evaluator_digest: str,
    code_sha: str,
    runtime_descriptor: dict[str, Any],
    thresholds: ThresholdProfile,
    rubric_versions: dict[str, str],
    rubric_digests: dict[str, str],
    declared_slices: dict[str, tuple[str, ...]],
    declared_slices_version: str = "",
    comparison_arms: tuple[CandidateBinding, ...] = (),
    regression_explanations: dict[str, str] | None = None,
    waivers: dict[str, str] | None = None,
    pack_asset_provenance: dict[str, str] | None = None,
    notes: str = "",
    created_at: str | None = None,
) -> RunManifest:
    """Assemble a manifest from live bindings. The runtime image digest is
    the digest OF the descriptor when no container image exists (the
    CC-04 convention); ``kind != oci-image`` blocks qualification later."""
    image_digest = runtime_descriptor.get("imageDigest")
    return RunManifest(
        run_id=run_id,
        mode=mode,
        created_at=created_at or _now(),
        candidate=candidate,
        receipt_verification=receipt_verification,
        suite_version=suite.version,
        suite_digest=suite.digest(),
        item_set_digest=suite.item_set_digest(),
        rubric_digest=suite.rubric_digest(),
        pack_versions=dict(pack_versions),
        pack_digests=dict(pack_digests),
        prompt_versions=dict(prompt_versions),
        prompt_digests=dict(prompt_digests),
        code_file_digests=dict(code_file_digests),
        evaluator_digest=evaluator_digest,
        code_sha=code_sha,
        runtime_descriptor=dict(runtime_descriptor),
        runtime_image_digest=(
            str(image_digest) if is_digest(image_digest) else digest_of(runtime_descriptor)
        ),
        thresholds=thresholds,
        rubric_versions=dict(rubric_versions),
        rubric_digests=dict(rubric_digests),
        declared_slices={k: tuple(v) for k, v in declared_slices.items()},
        declared_slices_version=declared_slices_version,
        declared_slices_digest=digest_of({k: list(v) for k, v in sorted(declared_slices.items())}),
        comparison_arms=tuple(comparison_arms),
        regression_explanations=dict(regression_explanations or {}),
        waivers=dict(waivers or {}),
        pack_asset_provenance=dict(pack_asset_provenance or {}),
        notes=notes,
    )


def sha256_file(path: Path) -> str:
    import hashlib

    return "sha256:" + hashlib.sha256(path.read_bytes()).hexdigest()


__all__ = [
    "BINDING_VOLATILE_FIELDS",
    "CANDIDATE_KINDS",
    "PACK_ASSET_PROVENANCES",
    "PRODUCTION_CI_LEVEL",
    "PRODUCTION_MIN_SAMPLE_COUNT",
    "RECEIPTED_KINDS",
    "RECEIPT_KINDS",
    "RUNTIME_IMAGE_DIGEST_ENV",
    "RUNTIME_IMAGE_DIGEST_FILE",
    "RUNTIME_KINDS",
    "RUN_MANIFEST_KIND",
    "RUN_MODES",
    "THRESHOLD_PROFILES",
    "TOY_HARNESS_THRESHOLDS",
    "CandidateBinding",
    "ReceiptVerification",
    "RunManifest",
    "RunRefused",
    "ThresholdProfile",
    "build_manifest",
    "manifest_issues",
    "require_startable",
    "runtime_start_blockers",
    "sha256_file",
    "start_blockers",
    "verify_candidate_receipt",
    "with_verification",
]
