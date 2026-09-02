"""Versioned, signed ``aivo-kt`` artifact bundle with lineage (CC-32).

The deployable unit is the selected model's weights (``model.bin``,
``model.json``), its pinned skill vocabulary (``skill-vocabulary.json``,
bound to a skill-graph version) and train-only statistics
(``train-stats.json``), the signed training receipt, the scorecard, the
evaluation report, the selection record, the split report and a
``lineage.json`` naming the training release (id, manifest digest,
receipt digest, data origin, deleted-records / revoked-source flags).
Every file is content-addressed in ``bundle.json``, which is signed with
the shared receipt keyring; loading re-hashes every file, recomputes the
bundle digest, verifies the signature AND the receipt, and cross-checks
that the scorecard, the receipt and the lineage name this very artifact.

Promotion goes only through the EXISTING ladder
(:func:`aivo_ml.promotion.build_candidate_registration`: ``offline`` or
``shadow``; traffic stages are structurally absent). Rollback is a plan
to a prior bundle of the same model whose skill-graph version the owner
can still serve. Deletion / retraining lineage: an artifact trained on a
release that later gained ``containsDeletedRecords`` /
``containsRevokedSource`` / ``containsErasedSubject`` must be retrained
(:func:`retraining_required`) and its shadow estimates withdrawn.
"""

from __future__ import annotations

import hashlib
import json
import shutil
from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from aivo_ml.acquisition.receipts import SigningRequired, sign_document, verify_document_signature
from aivo_ml.corpus.release_families import digest_of
from aivo_ml.kt import KT_MODEL_ID
from aivo_ml.kt.features import FEATURE_SCHEMA_VERSION, feature_vocabulary_digest
from aivo_ml.kt.models import MODEL_FILE, MODEL_META_FILE, STATS_FILE, VOCAB_FILE, load_model
from aivo_ml.kt.train import RECEIPT_FILE, SPLIT_FILE
from aivo_ml.promotion import REGISTRABLE_STAGES, build_candidate_registration
from aivo_ml.receipts import SigningKeyring, TrainingReceipt, verify_receipt

ARTIFACT_KIND = "aivo.kt-artifact/1"
ARTIFACT_VERSION = "1.0.0"
ARTIFACT_SIGNER = "aivo_ml.kt.artifact"
BUNDLE_MANIFEST = "bundle.json"
SCORECARD_FILE = "scorecard.json"
EVALUATION_FILE = "evaluation-report.json"
SELECTION_FILE = "selection.json"
LINEAGE_FILE = "lineage.json"
BUNDLE_FILES: tuple[str, ...] = (
    MODEL_FILE,
    MODEL_META_FILE,
    VOCAB_FILE,
    STATS_FILE,
    RECEIPT_FILE,
    SPLIT_FILE,
    SCORECARD_FILE,
    EVALUATION_FILE,
    SELECTION_FILE,
    LINEAGE_FILE,
)
DEFAULT_GATEWAY_ROUTE = "/v1/aivo-kt/shadow-estimate"

#: Release flags that make a trained artifact's lineage stale.
LINEAGE_FLAGS: tuple[str, ...] = (
    "containsDeletedRecords",
    "containsRevokedSource",
    "containsErasedSubject",
)


class ArtifactIntegrityError(RuntimeError):
    """Bytes, digests, signature or bindings do not verify. Never loaded."""


class ArtifactRefused(ValueError):
    def __init__(self, issues: Sequence[str]):
        super().__init__("artifact refused: " + "; ".join(issues))
        self.issues = list(issues)


def _file_sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1 << 20), b""):
            digest.update(chunk)
    return "sha256:" + digest.hexdigest()


def receipt_digest(receipt: Mapping[str, Any]) -> str:
    return digest_of({k: v for k, v in receipt.items() if k != "signature"})


def _read_json(path: Path) -> dict[str, Any]:
    return json.loads(path.read_text(encoding="utf-8"))


@dataclass(frozen=True)
class KtArtifact:
    root: Path
    manifest: dict[str, Any]

    @property
    def model_id(self) -> str:
        return str(self.manifest["modelId"])

    @property
    def model_version(self) -> str:
        return str(self.manifest["modelVersion"])

    @property
    def model_kind(self) -> str:
        return str(self.manifest["modelKind"])

    @property
    def artifact_digest(self) -> str:
        return str(self.manifest["artifactDigest"])

    @property
    def bundle_digest(self) -> str:
        return str(self.manifest["bundleDigest"])

    @property
    def skill_graph_version(self) -> str:
        return str(self.manifest["skillGraphVersion"])

    @property
    def skill_vocabulary_digest(self) -> str:
        return str(self.manifest["skillVocabularyDigest"])

    @property
    def receipt_digest(self) -> str:
        return str(self.manifest["receiptDigest"])

    @property
    def scorecard_digest(self) -> str:
        return str(self.manifest["scorecardDigest"])

    @property
    def training_release_id(self) -> str:
        return str(self.manifest["lineage"]["trainingReleaseId"])

    @property
    def training_release_manifest_digest(self) -> str:
        return str(self.manifest["lineage"]["trainingReleaseManifestDigest"])

    def receipt(self) -> dict[str, Any]:
        return _read_json(self.root / RECEIPT_FILE)

    def scorecard(self) -> dict[str, Any]:
        return _read_json(self.root / SCORECARD_FILE)

    def selection(self) -> dict[str, Any]:
        return _read_json(self.root / SELECTION_FILE)

    def lineage(self) -> dict[str, Any]:
        return _read_json(self.root / LINEAGE_FILE)

    def load_model(self) -> Any:
        return load_model(self.root)


def lineage_record(
    *,
    training_release_id: str,
    training_release_manifest_digest: str,
    training_release_receipt_digest: str,
    dataset_digest: str,
    data_origin: str,
    split_digest: str,
    contains_deleted_records: bool = False,
    contains_revoked_source: bool = False,
    contains_erased_subject: bool = False,
    supersedes_artifact_digest: str | None = None,
) -> dict[str, Any]:
    return {
        "kind": "aivo.kt-lineage/1",
        "modelId": KT_MODEL_ID,
        "trainingReleaseId": training_release_id,
        "trainingReleaseManifestDigest": training_release_manifest_digest,
        "trainingReleaseReceiptDigest": training_release_receipt_digest,
        "datasetDigest": dataset_digest,
        "dataOrigin": data_origin,
        "splitDigest": split_digest,
        "containsDeletedRecords": contains_deleted_records,
        "containsRevokedSource": contains_revoked_source,
        "containsErasedSubject": contains_erased_subject,
        "supersedesArtifactDigest": supersedes_artifact_digest,
    }


def _binding_issues(
    receipt: Mapping[str, Any],
    scorecard: Mapping[str, Any],
    lineage: Mapping[str, Any],
    selection: Mapping[str, Any],
    model_meta: Mapping[str, Any],
    weights_digest: str,
    keyring: SigningKeyring | None,
) -> list[str]:
    issues: list[str] = []
    if not receipt.get("signature"):
        issues.append("receipt-unsigned")
    problems = verify_receipt(TrainingReceipt.from_dict(dict(receipt)), keyring)
    issues.extend(f"receipt:{p}" for p in problems)
    if receipt.get("modelId") != KT_MODEL_ID:
        issues.append(f"receipt-model-id-not-aivo-kt:{receipt.get('modelId')}")
    if (receipt.get("run") or {}).get("status") != "completed":
        issues.append("receipt-run-not-completed")
    if receipt.get("artifactDigest") != weights_digest:
        issues.append("receipt-artifact-digest-differs-from-weights")
    if (receipt.get("inputs") or {}).get("tokenizer_digest") != feature_vocabulary_digest():
        issues.append("receipt-feature-vocabulary-digest-differs")
    if model_meta.get("artifactDigest") != weights_digest:
        issues.append("model-meta-artifact-digest-differs-from-weights")
    if model_meta.get("modelId") != KT_MODEL_ID:
        issues.append("model-meta-model-id-not-aivo-kt")
    if model_meta.get("featureSchemaVersion") != FEATURE_SCHEMA_VERSION:
        issues.append("model-meta-feature-schema-version-differs")
    if scorecard.get("modelId") != KT_MODEL_ID:
        issues.append("scorecard-model-id-not-aivo-kt")
    if scorecard.get("artifactDigest") != weights_digest:
        issues.append("scorecard-artifact-digest-differs-from-weights")
    if scorecard.get("receiptDigest") != receipt_digest(receipt):
        issues.append("scorecard-receipt-digest-differs-from-receipt")
    if not scorecard.get("results"):
        issues.append("scorecard-without-results")
    if lineage.get("kind") != "aivo.kt-lineage/1" or lineage.get("modelId") != KT_MODEL_ID:
        issues.append("lineage-kind-or-model-id-invalid")
    for key in (
        "trainingReleaseId",
        "trainingReleaseManifestDigest",
        "trainingReleaseReceiptDigest",
    ):
        if not str(lineage.get(key) or "").strip():
            issues.append(f"lineage-missing:{key}")
    if lineage.get("dataOrigin") != (receipt.get("inputs") or {}).get("data_origin"):
        issues.append("lineage-data-origin-differs-from-receipt")
    if lineage.get("dataOrigin") != scorecard.get("dataOrigin"):
        issues.append("lineage-data-origin-differs-from-scorecard")
    if selection.get("selected") != model_meta.get("modelKind"):
        issues.append(
            f"selection-does-not-name-this-model:{selection.get('selected')}!={model_meta.get('modelKind')}"
        )
    return issues


def write_kt_artifact(
    run_dir: str | Path,
    receipt: Mapping[str, Any],
    scorecard: Mapping[str, Any],
    evaluation: Mapping[str, Any],
    selection: Mapping[str, Any],
    lineage: Mapping[str, Any],
    out_dir: str | Path,
    keyring: SigningKeyring | None,
    *,
    signer: str = ARTIFACT_SIGNER,
    written_at: str | None = None,
) -> KtArtifact:
    """Assemble and SIGN the bundle. Every binding is checked first; an
    unsigned receipt, a mismatched digest, a scorecard for another
    artifact or a selection naming another model refuses. No keyring →
    ``SigningRequired`` (fail closed)."""
    if keyring is None:
        raise SigningRequired(
            "no AIVO_TRAINING_RECEIPT_KEY_V<N> configured; refusing to write an unsigned aivo-kt bundle"
        )
    source = Path(run_dir)
    for name in (MODEL_FILE, MODEL_META_FILE, VOCAB_FILE, STATS_FILE, SPLIT_FILE):
        if not (source / name).exists():
            raise ArtifactRefused([f"run-dir-missing:{name}"])
    weights_digest = _file_sha256(source / MODEL_FILE)
    model_meta = _read_json(source / MODEL_META_FILE)
    issues = _binding_issues(
        receipt, scorecard, lineage, selection, model_meta, weights_digest, keyring
    )
    if issues:
        raise ArtifactRefused(issues)
    target = Path(out_dir)
    target.mkdir(parents=True, exist_ok=True)
    for name in (MODEL_FILE, MODEL_META_FILE, VOCAB_FILE, STATS_FILE, SPLIT_FILE):
        shutil.copy2(source / name, target / name)
    for name, doc in (
        (RECEIPT_FILE, dict(receipt)),
        (SCORECARD_FILE, dict(scorecard)),
        (EVALUATION_FILE, dict(evaluation)),
        (SELECTION_FILE, dict(selection)),
        (LINEAGE_FILE, dict(lineage)),
    ):
        (target / name).write_text(
            json.dumps(doc, indent=2, sort_keys=True) + "\n", encoding="utf-8"
        )
    when = written_at or datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")
    body: dict[str, Any] = {
        "kind": ARTIFACT_KIND,
        "artifactVersion": ARTIFACT_VERSION,
        "modelId": KT_MODEL_ID,
        "modelVersion": str(receipt.get("modelVersion")),
        "modelKind": str(model_meta.get("modelKind")),
        "track": str(receipt.get("track")),
        "artifactDigest": weights_digest,
        "modelConfigDigest": str(model_meta.get("configDigest")),
        "featureSchemaVersion": FEATURE_SCHEMA_VERSION,
        "featureVocabularyDigest": feature_vocabulary_digest(),
        "skillGraphVersion": str(model_meta.get("skillGraphVersion")),
        "skillVocabularyDigest": str(model_meta.get("skillVocabularyDigest")),
        "trainStatsDigest": str(model_meta.get("trainStatsDigest")),
        "receiptDigest": receipt_digest(receipt),
        "scorecardDigest": digest_of(dict(scorecard)),
        "evaluationDigest": digest_of(dict(evaluation)),
        "selectionDigest": digest_of(dict(selection)),
        "lineage": dict(lineage),
        "dataOrigin": str((receipt.get("inputs") or {}).get("data_origin")),
        "files": {name: _file_sha256(target / name) for name in BUNDLE_FILES},
        "writtenAt": when,
    }
    body["bundleDigest"] = digest_of(body)
    signature = sign_document(body, signer, keyring, when)
    manifest = {**body, "signature": signature}
    (target / BUNDLE_MANIFEST).write_text(
        json.dumps(manifest, indent=2, sort_keys=True) + "\n", encoding="utf-8"
    )
    return KtArtifact(root=target, manifest=manifest)


def load_kt_artifact(bundle_dir: str | Path, keyring: SigningKeyring | None) -> KtArtifact:
    """Verify EVERY file hash, the bundle digest, the bundle signature, the
    receipt and every cross-binding before returning."""
    root = Path(bundle_dir)
    path = root / BUNDLE_MANIFEST
    if not path.exists():
        raise ArtifactIntegrityError(f"no {BUNDLE_MANIFEST} in bundle")
    manifest = _read_json(path)
    if manifest.get("kind") != ARTIFACT_KIND:
        raise ArtifactIntegrityError(f"not an aivo-kt artifact: {manifest.get('kind')!r}")
    signature = manifest.get("signature")
    if not signature:
        raise ArtifactIntegrityError("bundle manifest unsigned")
    if keyring is None:
        raise ArtifactIntegrityError("bundle signature unverifiable: no keyring (BLOCKED_REAL_ENV)")
    body = {k: v for k, v in manifest.items() if k != "signature"}
    problems = verify_document_signature(body, dict(signature), keyring)
    if problems:
        raise ArtifactIntegrityError("bundle signature invalid: " + "; ".join(problems))
    if digest_of({k: v for k, v in body.items() if k != "bundleDigest"}) != body.get(
        "bundleDigest"
    ):
        raise ArtifactIntegrityError("bundle manifest digest mismatch")
    for name in BUNDLE_FILES:
        target = root / name
        if not target.exists():
            raise ArtifactIntegrityError(f"bundle file missing: {name}")
        if _file_sha256(target) != (body.get("files") or {}).get(name):
            raise ArtifactIntegrityError(f"bundle file tampered: {name}")
    weights_digest = _file_sha256(root / MODEL_FILE)
    if body.get("artifactDigest") != weights_digest:
        raise ArtifactIntegrityError("weights do not match the manifest artifactDigest")
    receipt = _read_json(root / RECEIPT_FILE)
    scorecard = _read_json(root / SCORECARD_FILE)
    selection = _read_json(root / SELECTION_FILE)
    lineage = _read_json(root / LINEAGE_FILE)
    model_meta = _read_json(root / MODEL_META_FILE)
    issues = _binding_issues(
        receipt, scorecard, lineage, selection, model_meta, weights_digest, keyring
    )
    if body.get("receiptDigest") != receipt_digest(receipt):
        issues.append("manifest-receipt-digest-differs")
    if body.get("scorecardDigest") != digest_of(scorecard):
        issues.append("manifest-scorecard-digest-differs")
    if body.get("selectionDigest") != digest_of(selection):
        issues.append("manifest-selection-digest-differs")
    if body.get("lineage") != lineage:
        issues.append("manifest-lineage-differs")
    if body.get("skillVocabularyDigest") != model_meta.get("skillVocabularyDigest"):
        issues.append("manifest-skill-vocabulary-digest-differs")
    if body.get("featureVocabularyDigest") != feature_vocabulary_digest():
        issues.append("manifest-feature-vocabulary-digest-differs")
    if issues:
        raise ArtifactIntegrityError("bundle bindings invalid: " + "; ".join(issues))
    # The weights themselves are re-verified (digest, shapes) by load_model.
    load_model(root)
    return KtArtifact(root=root, manifest=manifest)


def build_binding(
    artifact: KtArtifact,
    stage: str,
    *,
    activated_at: str,
    gateway_route: str = DEFAULT_GATEWAY_ROUTE,
    offline_gate_evidence: Sequence[Mapping[str, Any]] | None = None,
    rollback_deployment_id: str | None = None,
) -> dict[str, Any]:
    """The registration payload for the EXISTING registry (``offline`` /
    ``shadow`` only — canary and production are structurally absent)."""
    if stage not in REGISTRABLE_STAGES:
        raise ArtifactRefused([f"stage-not-registrable:{stage}"])
    payload = build_candidate_registration(
        model_id=artifact.model_id,
        model_version=artifact.model_version,
        artifact_digest=artifact.artifact_digest,
        stage=stage,
        scorecard=artifact.scorecard(),
        training_receipt=artifact.receipt(),
        gateway_route=gateway_route,
        activated_at=activated_at,
        offline_gate_evidence=[dict(r) for r in offline_gate_evidence]
        if offline_gate_evidence
        else None,
        rollback_deployment_id=rollback_deployment_id,
    )
    payload["modelFamilyMember"] = KT_MODEL_ID
    payload["modelKind"] = artifact.model_kind
    payload["bundleDigest"] = artifact.bundle_digest
    payload["skillGraphVersion"] = artifact.skill_graph_version
    payload["skillVocabularyDigest"] = artifact.skill_vocabulary_digest
    payload["featureSchemaVersion"] = FEATURE_SCHEMA_VERSION
    payload["trainingReleaseId"] = artifact.training_release_id
    payload["trainingReleaseManifestDigest"] = artifact.training_release_manifest_digest
    payload["servedBy"] = "deterministic"
    return payload


def rollback_plan(
    current: KtArtifact, previous: KtArtifact, *, served_skill_graph_version: str | None = None
) -> dict[str, Any]:
    """Roll back ONLY to a prior verified bundle of the same model whose
    skill-graph version the owner can still serve (a stale version is
    refused, exactly as the shadow refuses it at estimate time)."""
    issues: list[str] = []
    if previous.model_id != KT_MODEL_ID or current.model_id != KT_MODEL_ID:
        issues.append("model-id-not-aivo-kt")
    if previous.bundle_digest == current.bundle_digest:
        issues.append("previous-is-current")
    if previous.model_version == current.model_version:
        issues.append("previous-version-equals-current")
    if (
        served_skill_graph_version is not None
        and previous.skill_graph_version != served_skill_graph_version
    ):
        issues.append(
            f"previous-skill-graph-version-stale:{previous.skill_graph_version}!={served_skill_graph_version}"
        )
    if issues:
        raise ArtifactRefused(issues)
    return {
        "kind": "aivo.kt-rollback-plan/1",
        "modelId": KT_MODEL_ID,
        "from": {
            "modelVersion": current.model_version,
            "artifactDigest": current.artifact_digest,
            "bundleDigest": current.bundle_digest,
            "skillGraphVersion": current.skill_graph_version,
        },
        "to": {
            "modelVersion": previous.model_version,
            "artifactDigest": previous.artifact_digest,
            "bundleDigest": previous.bundle_digest,
            "skillGraphVersion": previous.skill_graph_version,
        },
        "steps": [
            "withdraw every shadow estimate attributed to the current artifact digest "
            "(mastery-svc: kt_shadow.withdraw_estimates)",
            "re-register the previous bundle at <= shadow through the existing ladder "
            "(build_binding; no traffic stage exists for aivo-kt)",
            "replay a shadow window sample and confirm estimate reproducibility "
            "(train_kt.py shadow-replay)",
        ],
        "servedBy": "deterministic",
    }


def retraining_required(artifact: KtArtifact, release_status: Mapping[str, Any]) -> list[str]:
    """Deletion / retraining lineage: the reasons this artifact must be
    retrained given the CURRENT status of its training release (empty =
    lineage intact)."""
    issues: list[str] = []
    if release_status.get("releaseId") not in (None, artifact.training_release_id):
        issues.append(f"release-status-for-another-release:{release_status.get('releaseId')}")
    digest = release_status.get("releaseManifestDigest")
    if digest is not None and digest != artifact.training_release_manifest_digest:
        issues.append("training-release-manifest-digest-differs (release rebuilt)")
    for flag in LINEAGE_FLAGS:
        if bool(release_status.get(flag)):
            issues.append(f"training-release-flag:{flag}")
    status = str(release_status.get("status") or "")
    if status in ("revoked", "deleted"):
        issues.append(f"training-release-status:{status}")
    return issues
