"""Versioned, signed ``aivo-embed`` artifact bundle (CC-31).

The deployable unit for the embedding model is MORE than weights: the
model, its tokenizer, the signed training receipt, the scorecard, the
index-builder config and the corpus / index snapshot digests are bundled,
every file content-addressed in ``bundle.json``, and the bundle manifest
is signed with the shared receipt keyring. Loading re-hashes every file,
recomputes the bundle digest, verifies the signature AND the receipt, and
cross-checks that the scorecard and the index config name this very
artifact — a tampered or mis-bound bundle is never loaded.

Model and index are PINNED together: :func:`pinned_version_issues`
refuses an index built by another artifact / tokenizer / config, the
binding payload for the EXISTING promotion ladder carries both digests
(``offline`` or ``shadow`` only — :mod:`aivo_ml.promotion` cannot emit a
traffic stage), and :func:`rollback_plan` produces a rollback only to a
prior artifact whose index is pinned to it.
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

from aivo_ml.acquisition.receipts import (
    SigningRequired,
    sign_document,
    verify_document_signature,
)
from aivo_ml.corpus.release_families import digest_of
from aivo_ml.embed import EMBED_MODEL_ID
from aivo_ml.embed.index_builder import INDEX_MANIFEST_FILE, IndexBuilderConfig, load_index
from aivo_ml.embed.trainer import (
    MODEL_FILE,
    MODEL_META_FILE,
    RECEIPT_FILE,
    TOKENIZER_FILE,
    HashedNgramTokenizer,
)
from aivo_ml.promotion import REGISTRABLE_STAGES, build_candidate_registration
from aivo_ml.receipts import SigningKeyring, TrainingReceipt, verify_receipt

ARTIFACT_KIND = "aivo.embed-artifact/1"
ARTIFACT_VERSION = "1.0.0"
ARTIFACT_SIGNER = "aivo_ml.embed.artifact"
BUNDLE_MANIFEST = "bundle.json"
SCORECARD_FILE = "scorecard.json"
INDEX_CONFIG_FILE = "index-builder-config.json"
SNAPSHOT_FILE = "snapshot-digests.json"
BUNDLE_FILES: tuple[str, ...] = (
    MODEL_FILE,
    MODEL_META_FILE,
    TOKENIZER_FILE,
    RECEIPT_FILE,
    SCORECARD_FILE,
    INDEX_CONFIG_FILE,
    SNAPSHOT_FILE,
)
DEFAULT_GATEWAY_ROUTE = "/v1/aivo-embed/vectors"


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
    """Digest of the signed portion (everything but the signature block)."""
    return digest_of({k: v for k, v in receipt.items() if k != "signature"})


@dataclass(frozen=True)
class EmbedArtifact:
    root: Path
    manifest: dict[str, Any]

    @property
    def model_id(self) -> str:
        return str(self.manifest["modelId"])

    @property
    def model_version(self) -> str:
        return str(self.manifest["modelVersion"])

    @property
    def artifact_digest(self) -> str:
        return str(self.manifest["artifactDigest"])

    @property
    def tokenizer_digest(self) -> str:
        return str(self.manifest["tokenizerDigest"])

    @property
    def model_config_digest(self) -> str:
        return str(self.manifest["modelConfigDigest"])

    @property
    def receipt_digest(self) -> str:
        return str(self.manifest["receiptDigest"])

    @property
    def scorecard_digest(self) -> str:
        return str(self.manifest["scorecardDigest"])

    @property
    def index_builder_config_digest(self) -> str:
        return str(self.manifest["indexBuilderConfigDigest"])

    @property
    def bundle_digest(self) -> str:
        return str(self.manifest["bundleDigest"])

    def receipt(self) -> dict[str, Any]:
        return json.loads((self.root / RECEIPT_FILE).read_text(encoding="utf-8"))

    def scorecard(self) -> dict[str, Any]:
        return json.loads((self.root / SCORECARD_FILE).read_text(encoding="utf-8"))

    def index_builder_config(self) -> IndexBuilderConfig:
        return IndexBuilderConfig.from_dict(
            json.loads((self.root / INDEX_CONFIG_FILE).read_text(encoding="utf-8"))
        )


def _binding_issues(
    receipt: Mapping[str, Any],
    scorecard: Mapping[str, Any],
    index_config: IndexBuilderConfig,
    snapshot_digests: Mapping[str, Any],
    model_meta: Mapping[str, Any],
    weights_digest: str,
    tokenizer_digest: str,
    keyring: SigningKeyring | None,
) -> list[str]:
    issues: list[str] = []
    if not receipt.get("signature"):
        issues.append("receipt-unsigned")
    problems = verify_receipt(TrainingReceipt.from_dict(dict(receipt)), keyring)
    issues.extend(f"receipt:{p}" for p in problems)
    if receipt.get("modelId") != EMBED_MODEL_ID:
        issues.append(f"receipt-model-id-not-aivo-embed:{receipt.get('modelId')}")
    if (receipt.get("run") or {}).get("status") != "completed":
        issues.append("receipt-run-not-completed")
    if receipt.get("artifactDigest") != weights_digest:
        issues.append("receipt-artifact-digest-differs-from-weights")
    if model_meta.get("artifactDigest") != weights_digest:
        issues.append("model-meta-artifact-digest-differs-from-weights")
    if (receipt.get("inputs") or {}).get("tokenizer_digest") != tokenizer_digest:
        issues.append("receipt-tokenizer-digest-differs-from-tokenizer")
    if model_meta.get("tokenizerDigest") != tokenizer_digest:
        issues.append("model-meta-tokenizer-digest-differs-from-tokenizer")
    if scorecard.get("modelId") != EMBED_MODEL_ID:
        issues.append("scorecard-model-id-not-aivo-embed")
    if scorecard.get("artifactDigest") != weights_digest:
        issues.append("scorecard-artifact-digest-differs-from-weights")
    if scorecard.get("receiptDigest") != receipt_digest(receipt):
        issues.append("scorecard-receipt-digest-differs-from-receipt")
    if not scorecard.get("results"):
        issues.append("scorecard-without-results")
    issues.extend(f"index-config:{p}" for p in index_config.validate())
    if index_config.model_artifact_digest != weights_digest:
        issues.append("index-config-model-digest-differs-from-weights")
    if index_config.tokenizer_digest != tokenizer_digest:
        issues.append("index-config-tokenizer-digest-differs-from-tokenizer")
    if index_config.model_config_digest != model_meta.get("configDigest"):
        issues.append("index-config-model-config-digest-differs")
    for key, expected in (
        ("corpusReleaseManifestDigest", index_config.corpus_release_manifest_digest),
        ("corpusSnapshotDigest", index_config.corpus_snapshot_digest),
    ):
        if snapshot_digests.get(key) != expected:
            issues.append(f"snapshot-digests:{key}-differs-from-index-config")
    return issues


def write_embed_artifact(
    run_dir: str | Path,
    receipt: Mapping[str, Any],
    scorecard: Mapping[str, Any],
    index_config: IndexBuilderConfig,
    snapshot_digests: Mapping[str, Any],
    out_dir: str | Path,
    keyring: SigningKeyring | None,
    *,
    signer: str = ARTIFACT_SIGNER,
    written_at: str | None = None,
) -> EmbedArtifact:
    """Assemble and SIGN the bundle. Every binding is checked first; an
    unsigned receipt, a mismatched digest or a scorecard for another
    artifact refuses. No keyring → ``SigningRequired`` (fail closed)."""
    if keyring is None:
        raise SigningRequired(
            "no AIVO_TRAINING_RECEIPT_KEY_V<N> configured; refusing to write an unsigned "
            "aivo-embed bundle"
        )
    source = Path(run_dir)
    for name in (MODEL_FILE, MODEL_META_FILE, TOKENIZER_FILE):
        if not (source / name).exists():
            raise ArtifactRefused([f"run-dir-missing:{name}"])
    weights_digest = _file_sha256(source / MODEL_FILE)
    tokenizer_digest = HashedNgramTokenizer.load(source / TOKENIZER_FILE).digest()
    model_meta = json.loads((source / MODEL_META_FILE).read_text(encoding="utf-8"))
    issues = _binding_issues(
        receipt,
        scorecard,
        index_config,
        snapshot_digests,
        model_meta,
        weights_digest,
        tokenizer_digest,
        keyring,
    )
    if issues:
        raise ArtifactRefused(issues)
    target = Path(out_dir)
    target.mkdir(parents=True, exist_ok=True)
    for name in (MODEL_FILE, MODEL_META_FILE, TOKENIZER_FILE):
        shutil.copy2(source / name, target / name)
    for name, doc in (
        (RECEIPT_FILE, dict(receipt)),
        (SCORECARD_FILE, dict(scorecard)),
        (INDEX_CONFIG_FILE, index_config.to_dict()),
        (SNAPSHOT_FILE, dict(snapshot_digests)),
    ):
        (target / name).write_text(
            json.dumps(doc, indent=2, sort_keys=True) + "\n", encoding="utf-8"
        )
    when = written_at or datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")
    body: dict[str, Any] = {
        "kind": ARTIFACT_KIND,
        "artifactVersion": ARTIFACT_VERSION,
        "modelId": EMBED_MODEL_ID,
        "modelVersion": str(receipt.get("modelVersion")),
        "track": str(receipt.get("track")),
        "artifactDigest": weights_digest,
        "tokenizerDigest": tokenizer_digest,
        "modelConfigDigest": str(model_meta.get("configDigest")),
        "embeddingDim": int(model_meta.get("embeddingDim")),
        "normalized": bool(model_meta.get("normalized")),
        "receiptDigest": receipt_digest(receipt),
        "scorecardDigest": digest_of(dict(scorecard)),
        "indexBuilderConfigDigest": index_config.digest(),
        "snapshotDigests": dict(snapshot_digests),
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
    return EmbedArtifact(root=target, manifest=manifest)


def load_embed_artifact(bundle_dir: str | Path, keyring: SigningKeyring | None) -> EmbedArtifact:
    """Verify EVERY file hash, the bundle digest, the bundle signature,
    the receipt and every cross-binding before returning."""
    root = Path(bundle_dir)
    path = root / BUNDLE_MANIFEST
    if not path.exists():
        raise ArtifactIntegrityError(f"no {BUNDLE_MANIFEST} in bundle")
    manifest = json.loads(path.read_text(encoding="utf-8"))
    if manifest.get("kind") != ARTIFACT_KIND:
        raise ArtifactIntegrityError(f"not an aivo-embed artifact: {manifest.get('kind')!r}")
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
    receipt = json.loads((root / RECEIPT_FILE).read_text(encoding="utf-8"))
    scorecard = json.loads((root / SCORECARD_FILE).read_text(encoding="utf-8"))
    index_config = IndexBuilderConfig.from_dict(
        json.loads((root / INDEX_CONFIG_FILE).read_text(encoding="utf-8"))
    )
    snapshot = json.loads((root / SNAPSHOT_FILE).read_text(encoding="utf-8"))
    model_meta = json.loads((root / MODEL_META_FILE).read_text(encoding="utf-8"))
    tokenizer_digest = HashedNgramTokenizer.load(root / TOKENIZER_FILE).digest()
    issues = _binding_issues(
        receipt,
        scorecard,
        index_config,
        snapshot,
        model_meta,
        weights_digest,
        tokenizer_digest,
        keyring,
    )
    if body.get("receiptDigest") != receipt_digest(receipt):
        issues.append("manifest-receipt-digest-differs")
    if body.get("scorecardDigest") != digest_of(scorecard):
        issues.append("manifest-scorecard-digest-differs")
    if body.get("indexBuilderConfigDigest") != index_config.digest():
        issues.append("manifest-index-config-digest-differs")
    if body.get("tokenizerDigest") != tokenizer_digest:
        issues.append("manifest-tokenizer-digest-differs")
    if issues:
        raise ArtifactIntegrityError("bundle bindings invalid: " + "; ".join(issues))
    return EmbedArtifact(root=root, manifest=manifest)


def pinned_version_issues(artifact: EmbedArtifact, index_manifest: Mapping[str, Any]) -> list[str]:
    """Model and index must be pinned together: same weights, tokenizer,
    model config and index-builder config."""
    issues: list[str] = []
    if index_manifest.get("modelArtifactDigest") != artifact.artifact_digest:
        issues.append("index-model-artifact-digest-differs")
    if index_manifest.get("tokenizerDigest") != artifact.tokenizer_digest:
        issues.append("index-tokenizer-digest-differs")
    if index_manifest.get("modelConfigDigest") != artifact.model_config_digest:
        issues.append("index-model-config-digest-differs")
    if index_manifest.get("configDigest") != artifact.index_builder_config_digest:
        issues.append("index-builder-config-digest-differs")
    if index_manifest.get("corpusSnapshotDigest") != (
        artifact.manifest.get("snapshotDigests") or {}
    ).get("corpusSnapshotDigest"):
        issues.append("index-corpus-snapshot-digest-differs")
    if not index_manifest.get("signature"):
        issues.append("index-unsigned")
    return issues


def build_binding(
    artifact: EmbedArtifact,
    index_manifest: Mapping[str, Any],
    stage: str,
    *,
    activated_at: str,
    gateway_route: str = DEFAULT_GATEWAY_ROUTE,
    offline_gate_evidence: Sequence[Mapping[str, Any]] | None = None,
    rollback_deployment_id: str | None = None,
) -> dict[str, Any]:
    """The registration payload for the EXISTING registry, with the index
    pinned in. ``offline`` / ``shadow`` only — canary and production are
    structurally absent (:data:`aivo_ml.promotion.REGISTRABLE_STAGES`)."""
    issues = pinned_version_issues(artifact, index_manifest)
    if issues:
        raise ArtifactRefused(issues)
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
    payload["modelFamilyMember"] = EMBED_MODEL_ID
    payload["bundleDigest"] = artifact.bundle_digest
    payload["indexManifestDigest"] = str(index_manifest.get("indexDigest"))
    payload["indexBuilderConfigDigest"] = artifact.index_builder_config_digest
    payload["corpusSnapshotDigest"] = str(index_manifest.get("corpusSnapshotDigest"))
    return payload


def rollback_plan(
    current_artifact_dir: str | Path,
    current_index_dir: str | Path,
    previous_artifact_dir: str | Path,
    previous_index_dir: str | Path,
    keyring: SigningKeyring | None,
) -> dict[str, Any]:
    """A rollback ONLY to a prior artifact whose index is pinned to it.
    Both bundles and both indexes are fully verified; the plan names the
    exact digests to switch from and to and the ordered operator steps."""
    current = load_embed_artifact(current_artifact_dir, keyring)
    previous = load_embed_artifact(previous_artifact_dir, keyring)
    current_index = load_index(
        current_index_dir, keyring, expected_model_digest=current.artifact_digest
    )
    previous_index = load_index(
        previous_index_dir, keyring, expected_model_digest=previous.artifact_digest
    )
    issues = [f"current:{i}" for i in pinned_version_issues(current, current_index.manifest)]
    issues.extend(f"previous:{i}" for i in pinned_version_issues(previous, previous_index.manifest))
    if current.artifact_digest == previous.artifact_digest:
        issues.append("previous-is-current")
    if issues:
        raise ArtifactRefused(issues)
    return {
        "kind": "aivo.embed-rollback-plan/1",
        "from": {
            "modelVersion": current.model_version,
            "artifactDigest": current.artifact_digest,
            "bundleDigest": current.bundle_digest,
            "indexDigest": current_index.index_digest,
        },
        "to": {
            "modelVersion": previous.model_version,
            "artifactDigest": previous.artifact_digest,
            "bundleDigest": previous.bundle_digest,
            "indexDigest": previous_index.index_digest,
        },
        "pinned": True,
        "steps": [
            "register the previous artifact+index binding through the existing registry "
            "(stage <= shadow; the deterministic retrieval path keeps serving)",
            f"point the shadow index at {previous_index.index_digest} ({INDEX_MANIFEST_FILE} verified)",
            f"deactivate the current binding for {current.artifact_digest}",
            "re-run the shadow comparison on the rolled-back pair and keep both bundles immutable",
        ],
    }
