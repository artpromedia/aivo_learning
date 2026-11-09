"""Model scorecards (Phase 6) — the binding evaluation record.

A scorecard is only evidence if it binds EVERYTHING that determined the
measurement: the model family/version, the exact artifact digest, the
dataset manifests, the training receipt, the eval suite version (which
freezes probes + thresholds), the code SHA, the runtime image, the data
origin and the prompt versions in play. `qualification_blockers` is the
fail-closed reading of one: anything missing, unbound or unpassed blocks.

CC-04 additions (all additive; older scorecards deserialize unchanged):
`codeFileDigests` (the eval code that ran, content-addressed — a commit SHA
alone cannot bind an uncommitted tree), `promptDigests` (prompt/template
content), `runtimeDescriptor` (what the runtime actually was), `assetDigests`
(evaluation-asset provenance), `supersedes`/`scorecardRevision` (revision
history). `runtimeImageDigest` must now be a real sha256 — the placeholder
string the void v1 scorecard shipped with is refused — and a runtime
descriptor that is not an OCI image is a qualification blocker: a local
process run can bind honestly, but it can never qualify an artifact.
"""

from __future__ import annotations

import hashlib
import json
import re
from dataclasses import dataclass, field
from typing import Any

from aivo_ml.evals.suite import (
    CategoryResult,
    EvalSuite,
    suite_result_blockers,
)

_DIGEST_RE = re.compile(r"^sha256:[0-9a-f]{64}$")
_RFC3339_RE = re.compile(r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$")
_DATA_ORIGINS = ("real", "synthetic", "mixed")


@dataclass
class ModelScorecard:
    """The complete, content-addressed evaluation record."""

    scorecard_id: str
    model_id: str
    model_version: str
    artifact_digest: str
    receipt_digest: str
    dataset_manifest_digests: list[str]
    eval_suite_version: str
    eval_suite_digest: str
    code_sha: str
    runtime_image_digest: str
    data_origin: str
    evaluated_at: str
    results: list[CategoryResult] = field(default_factory=list)
    #: Prompt-registry versions in play during evaluation (id → version).
    prompt_versions: dict[str, str] = field(default_factory=dict)
    notes: str = ""
    #: Content digests of the evaluation code that produced this record
    #: (repo-relative path → sha256:<hex>).
    code_file_digests: dict[str, str] = field(default_factory=dict)
    #: Prompt / template content digests in play (id → sha256:<hex>).
    prompt_digests: dict[str, str] = field(default_factory=dict)
    #: What the runtime actually was. When no container image exists,
    #: `runtime_image_digest` is the digest OF this descriptor and `kind` says
    #: so (anything but "oci-image" blocks qualification).
    runtime_descriptor: dict[str, Any] = field(default_factory=dict)
    #: Evaluation-asset provenance (asset name → sha256:<hex>).
    asset_digests: dict[str, str] = field(default_factory=dict)
    #: The scorecard id this record replaces, if any.
    supersedes: str | None = None
    scorecard_revision: int = 1
    #: CC-22 registry bindings (additive; empty on pre-registry scorecards):
    #: the exact item-set, rubric and evaluator digests of the suite version
    #: record, and the record's own digest. Serialised only when set, so an
    #: older scorecard keeps its digest byte for byte.
    eval_item_set_digest: str = ""
    eval_rubric_digest: str = ""
    evaluator_digest: str = ""
    eval_suite_record_digest: str = ""

    def to_dict(self) -> dict[str, Any]:
        doc: dict[str, Any] = {
            "scorecardId": self.scorecard_id,
            "modelId": self.model_id,
            "modelVersion": self.model_version,
            "artifactDigest": self.artifact_digest,
            "receiptDigest": self.receipt_digest,
            "datasetManifestDigests": list(self.dataset_manifest_digests),
            "evalSuiteVersion": self.eval_suite_version,
            "evalSuiteDigest": self.eval_suite_digest,
            "codeSha": self.code_sha,
            "runtimeImageDigest": self.runtime_image_digest,
            "dataOrigin": self.data_origin,
            "evaluatedAt": self.evaluated_at,
            "results": [r.to_dict() for r in self.results],
            "promptVersions": dict(self.prompt_versions),
            "notes": self.notes,
            "codeFileDigests": dict(self.code_file_digests),
            "promptDigests": dict(self.prompt_digests),
            "runtimeDescriptor": dict(self.runtime_descriptor),
            "assetDigests": dict(self.asset_digests),
            "supersedes": self.supersedes,
            "scorecardRevision": self.scorecard_revision,
        }
        for key, value in (
            ("evalItemSetDigest", self.eval_item_set_digest),
            ("evalRubricDigest", self.eval_rubric_digest),
            ("evaluatorDigest", self.evaluator_digest),
            ("evalSuiteRecordDigest", self.eval_suite_record_digest),
        ):
            if value:
                doc[key] = value
        return doc

    def digest(self) -> str:
        canonical = json.dumps(self.to_dict(), sort_keys=True, separators=(",", ":"))
        return "sha256:" + hashlib.sha256(canonical.encode("utf-8")).hexdigest()

    @classmethod
    def from_dict(cls, raw: dict[str, Any]) -> ModelScorecard:
        return cls(
            scorecard_id=str(raw.get("scorecardId", "")),
            model_id=str(raw.get("modelId", "")),
            model_version=str(raw.get("modelVersion", "")),
            artifact_digest=str(raw.get("artifactDigest", "")),
            receipt_digest=str(raw.get("receiptDigest", "")),
            dataset_manifest_digests=list(raw.get("datasetManifestDigests") or []),
            eval_suite_version=str(raw.get("evalSuiteVersion", "")),
            eval_suite_digest=str(raw.get("evalSuiteDigest", "")),
            code_sha=str(raw.get("codeSha", "")),
            runtime_image_digest=str(raw.get("runtimeImageDigest", "")),
            data_origin=str(raw.get("dataOrigin", "")),
            evaluated_at=str(raw.get("evaluatedAt", "")),
            results=[CategoryResult.from_dict(r) for r in raw.get("results") or []],
            prompt_versions=dict(raw.get("promptVersions") or {}),
            notes=str(raw.get("notes", "")),
            code_file_digests=dict(raw.get("codeFileDigests") or {}),
            prompt_digests=dict(raw.get("promptDigests") or {}),
            runtime_descriptor=dict(raw.get("runtimeDescriptor") or {}),
            asset_digests=dict(raw.get("assetDigests") or {}),
            supersedes=(str(raw["supersedes"]) if raw.get("supersedes") else None),
            scorecard_revision=int(raw.get("scorecardRevision") or 1),
            eval_item_set_digest=str(raw.get("evalItemSetDigest") or ""),
            eval_rubric_digest=str(raw.get("evalRubricDigest") or ""),
            evaluator_digest=str(raw.get("evaluatorDigest") or ""),
            eval_suite_record_digest=str(raw.get("evalSuiteRecordDigest") or ""),
        )

    def validate(self) -> list[str]:
        """Every structural problem (issue-list convention)."""
        issues: list[str] = []
        for name, value in (
            ("scorecardId", self.scorecard_id),
            ("modelId", self.model_id),
            ("modelVersion", self.model_version),
            ("evalSuiteVersion", self.eval_suite_version),
        ):
            if not value.strip():
                issues.append(f"missing:{name}")
        for name, value in (
            ("artifactDigest", self.artifact_digest),
            ("receiptDigest", self.receipt_digest),
            ("evalSuiteDigest", self.eval_suite_digest),
        ):
            if not _DIGEST_RE.match(value or ""):
                issues.append(f"invalid:{name}")
        if not self.dataset_manifest_digests:
            issues.append("missing:datasetManifestDigests")
        else:
            for digest in self.dataset_manifest_digests:
                if not _DIGEST_RE.match(digest or ""):
                    issues.append(f"invalid:datasetManifestDigest:{digest}")
        if not re.match(r"^[0-9a-f]{40}$", self.code_sha or ""):
            issues.append("invalid:codeSha")
        if not self.runtime_image_digest.strip():
            issues.append("missing:runtimeImageDigest")
        elif not _DIGEST_RE.match(self.runtime_image_digest):
            # The void v1 scorecard shipped "local-cpu-run (no container image)"
            # here. A placeholder where a digest belongs binds nothing.
            issues.append("invalid:runtimeImageDigest")
        for label, digests in (
            ("codeFileDigest", self.code_file_digests),
            ("promptDigest", self.prompt_digests),
            ("assetDigest", self.asset_digests),
        ):
            for key, digest in digests.items():
                if not _DIGEST_RE.match(str(digest or "")):
                    issues.append(f"invalid:{label}:{key}")
        if self.runtime_descriptor and not str(self.runtime_descriptor.get("kind") or "").strip():
            issues.append("missing:runtimeDescriptor.kind")
        for name, value in (
            ("evalItemSetDigest", self.eval_item_set_digest),
            ("evalRubricDigest", self.eval_rubric_digest),
            ("evaluatorDigest", self.evaluator_digest),
            ("evalSuiteRecordDigest", self.eval_suite_record_digest),
        ):
            if value and not _DIGEST_RE.match(value):
                issues.append(f"invalid:{name}")
        if self.scorecard_revision < 1:
            issues.append("invalid:scorecardRevision")
        if self.data_origin not in _DATA_ORIGINS:
            issues.append(f"invalid:dataOrigin:{self.data_origin!r}")
        if not _RFC3339_RE.match(self.evaluated_at or ""):
            issues.append("invalid:evaluatedAt")
        if not self.results:
            issues.append("missing:results")
        return issues

    def registry_binding_blockers(self) -> list[str]:
        """CC-22: a scorecard names the EXACT suite, item-set, rubric,
        evaluator and runtime digests, or it does not bind an evaluation.
        Missing and malformed bindings both block."""
        blockers: list[str] = []
        for name, value in (
            ("evalSuiteDigest", self.eval_suite_digest),
            ("evalItemSetDigest", self.eval_item_set_digest),
            ("evalRubricDigest", self.eval_rubric_digest),
            ("evaluatorDigest", self.evaluator_digest),
            ("runtimeImageDigest", self.runtime_image_digest),
        ):
            if not (value or "").strip():
                blockers.append(f"registry-binding-missing:{name}")
            elif not _DIGEST_RE.match(value):
                blockers.append(f"registry-binding-invalid:{name}")
        return blockers

    def to_scorecard_ref(self, dataset_manifest_ids: list[str]) -> dict[str, Any]:
        """The ModelScorecardRef shape a deployment binding embeds."""
        return {
            "scorecardId": self.scorecard_id,
            "modelId": self.model_id,
            "modelVersion": self.model_version,
            "evaluatedAt": self.evaluated_at,
            "dataOrigin": self.data_origin,
            "datasetManifestIds": dataset_manifest_ids,
        }


def qualification_blockers(
    scorecard: ModelScorecard, suite: EvalSuite, *, require_registry_binding: bool = False
) -> list[str]:
    """Why this scorecard does NOT qualify its artifact. Empty = qualifies.

    Structural issues, suite mismatches, and any category short of
    `passed` all block. The caller separately cross-checks the binding
    digests against the campaign row — this function checks the scorecard
    against ITSELF and its suite.

    ``require_registry_binding`` (CC-22) additionally demands the exact
    item-set, rubric, evaluator and runtime digests
    (:meth:`ModelScorecard.registry_binding_blockers`); the registry CLI's
    ``verify-scorecard`` sets it, the legacy reading keeps its behaviour.
    """
    blockers = list(scorecard.validate())
    if require_registry_binding:
        blockers.extend(scorecard.registry_binding_blockers())
    if scorecard.eval_suite_version != suite.version:
        blockers.append(f"suite-version-mismatch:{scorecard.eval_suite_version}!={suite.version}")
    if scorecard.eval_suite_digest != suite.digest():
        blockers.append("suite-digest-mismatch")
    runtime_kind = str(scorecard.runtime_descriptor.get("kind") or "")
    if scorecard.runtime_descriptor and runtime_kind != "oci-image":
        # A local-process run (the toy CPU campaign) binds its runtime
        # honestly but can never stand in for the pinned inference image.
        blockers.append(f"runtime-not-container-image:{runtime_kind or 'unknown'}")
    blockers.extend(suite_result_blockers(suite, scorecard.results))
    return blockers
