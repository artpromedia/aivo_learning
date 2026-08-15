"""Export bundles (Phase 5 — the deployable unit; Phases 9-10 — bundle v2).

A bundle is the COMPLETE, content-addressed serving package: weights,
tokenizer, the signed training receipt, and a manifest (`bundle.json`)
that hashes every file. `load_bundle` verifies every hash fail-closed —
a runtime never serves weights it cannot prove are the ones the receipt
describes.

Bundle v2 (`export_bundle_v2` / `load_bundle_v2`) is the EduCore
production superset: safetensors weights, chat template, tool schemas,
action vocabulary, model card, base-license NOTICE, a complete
`AivoModelLineage` document (validated FAIL-CLOSED with a local twin of
``validateAivoModelLineage`` from educore-production.ts — any issue
refuses the export), the signed receipt, the scorecard reference and
optional quantization report / SBOM. Bundle v1 is untouched for compat.

CPU-proof status (honest): exercised by tests on CPU with toy weights;
no production-scale bundle has been exported. safetensors is imported
lazily so this module stays importable without it.
"""
from __future__ import annotations

import hashlib
import json
import re
import shutil
from collections.abc import Mapping
from dataclasses import dataclass
from pathlib import Path
from typing import Any

BUNDLE_MANIFEST = "bundle.json"
BUNDLE_FILES = ("model.pt", "tokenizer.json", "receipt.json")

#: Bundle v2 format tag, recorded in the manifest.
BUNDLE_V2_FORMAT = "aivo-bundle/2"

#: Every non-weight file a v2 bundle MUST contain.
BUNDLE_V2_REQUIRED_FILES = (
    "tokenizer.json",
    "tokenizer_config.json",
    "config.json",
    "generation_config.json",
    "chat_template.jinja",
    "tool_schemas.json",
    "action_vocabulary.json",
    "model_card.md",
    "NOTICE",
    "lineage.json",
    "receipt.json",
    "scorecard_ref.json",
)

#: Optional v2 files — hashed in the manifest when present.
BUNDLE_V2_OPTIONAL_FILES = ("quantization_report.json", "sbom.json")

#: Accepted weight payloads, safetensors preferred.
BUNDLE_V2_WEIGHT_FILES = ("model.safetensors", "model.pt")

_DIGEST_RE = re.compile(r"^sha256:[0-9a-f]{64}$")
_GIT_SHA_RE = re.compile(r"^[0-9a-f]{40}$")


class BundleIntegrityError(RuntimeError):
    """A bundle's bytes do not match its manifest. Never served."""


def _file_sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1 << 20), b""):
            digest.update(chunk)
    return digest.hexdigest()


@dataclass(frozen=True)
class ExportBundle:
    """A verified-on-load serving bundle."""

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
    def bundle_digest(self) -> str:
        return str(self.manifest["bundleDigest"])

    @property
    def model_config(self) -> dict[str, Any]:
        return dict(self.manifest["modelConfig"])

    def receipt(self) -> dict[str, Any]:
        return json.loads((self.root / "receipt.json").read_text(encoding="utf-8"))


def write_bundle(
    run_dir: str | Path,
    receipt: dict[str, Any],
    output_dir: str | Path,
    model_config: dict[str, Any],
) -> ExportBundle:
    """Assemble a bundle from a completed run directory.

    Refuses a receipt without a signature or without an artifact digest
    that matches the weights being bundled — an export is a serving
    claim, and the claim must already be evidenced.
    """
    source = Path(run_dir)
    target = Path(output_dir)
    if not receipt.get("signature"):
        raise ValueError("refusing to bundle an unsigned receipt")
    if not (source / "model.pt").exists():
        raise ValueError("run directory has no model.pt")
    if not (source / "tokenizer.json").exists():
        raise ValueError("run directory has no tokenizer.json")

    weights_digest = "sha256:" + _file_sha256(source / "model.pt")
    if receipt.get("artifactDigest") != weights_digest:
        raise ValueError(
            f"receipt artifactDigest {receipt.get('artifactDigest')} does not "
            f"match the weights being bundled ({weights_digest})"
        )

    target.mkdir(parents=True, exist_ok=True)
    shutil.copy2(source / "model.pt", target / "model.pt")
    shutil.copy2(source / "tokenizer.json", target / "tokenizer.json")
    (target / "receipt.json").write_text(
        json.dumps(receipt, indent=2, sort_keys=True) + "\n", encoding="utf-8"
    )

    files = {name: _file_sha256(target / name) for name in BUNDLE_FILES}
    body = {
        "modelId": receipt.get("modelId"),
        "modelVersion": receipt.get("modelVersion"),
        "track": receipt.get("track"),
        "artifactDigest": weights_digest,
        "modelConfig": model_config,
        "files": files,
    }
    canonical = json.dumps(body, sort_keys=True, separators=(",", ":"))
    body["bundleDigest"] = "sha256:" + hashlib.sha256(canonical.encode("utf-8")).hexdigest()
    (target / BUNDLE_MANIFEST).write_text(
        json.dumps(body, indent=2, sort_keys=True) + "\n", encoding="utf-8"
    )
    return ExportBundle(root=target, manifest=body)


def load_bundle(bundle_dir: str | Path) -> ExportBundle:
    """Load a bundle, verifying EVERY file hash and the manifest's own
    digest. Any mismatch refuses the whole bundle."""
    root = Path(bundle_dir)
    manifest_path = root / BUNDLE_MANIFEST
    if not manifest_path.exists():
        raise BundleIntegrityError(f"no {BUNDLE_MANIFEST} in {root}")
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))

    claimed = manifest.get("bundleDigest")
    body = {k: v for k, v in manifest.items() if k != "bundleDigest"}
    canonical = json.dumps(body, sort_keys=True, separators=(",", ":"))
    computed = "sha256:" + hashlib.sha256(canonical.encode("utf-8")).hexdigest()
    if claimed != computed:
        raise BundleIntegrityError("bundle manifest digest mismatch")

    for name in BUNDLE_FILES:
        expected = manifest.get("files", {}).get(name)
        target = root / name
        if not target.exists():
            raise BundleIntegrityError(f"bundle file missing: {name}")
        if _file_sha256(target) != expected:
            raise BundleIntegrityError(f"bundle file tampered: {name}")

    weights_digest = "sha256:" + _file_sha256(root / "model.pt")
    if manifest.get("artifactDigest") != weights_digest:
        raise BundleIntegrityError("weights do not match the manifest artifactDigest")
    return ExportBundle(root=root, manifest=manifest)


# ── Bundle v2 (EduCore Production, Phases 9-10) ───────────────────────


class BundleExportRejected(RuntimeError):
    """A v2 export was refused. Carries every issue at once (fail closed)."""

    def __init__(self, issues: list[str]):
        super().__init__("refusing bundle v2 export: " + "; ".join(issues))
        self.issues = issues


#: Lineage fields that must be non-empty strings — twin of the
#: `requiredStrings` table in validateAivoModelLineage.
_LINEAGE_REQUIRED_STRINGS = (
    ("familyMember", "lineage_family_member_missing"),
    ("aivoModelVersion", "lineage_model_version_missing"),
    ("baseCandidateId", "lineage_base_candidate_missing"),
    ("baseModelRef", "lineage_base_ref_missing"),
    ("baseImmutableRevision", "lineage_base_revision_missing"),
    ("trainingCampaignId", "lineage_campaign_missing"),
    ("trainingRecipeVersion", "lineage_recipe_version_missing"),
)

#: Lineage fields that must match sha256:<64 hex> — twin of `digestFields`.
_LINEAGE_DIGEST_FIELDS = (
    "baseWeightsDigest",
    "baseTokenizerDigest",
    "baseConfigDigest",
    "baseModelCardDigest",
    "baseLicenseDigest",
    "runtimeImageDigest",
    "artifactDigest",
    "receiptDigest",
    "scorecardDigest",
)


def validate_lineage(lineage: Mapping[str, Any]) -> list[str]:
    """Local twin of ``validateAivoModelLineage`` (educore-production.ts).

    Fail-closed: one issue per absent or malformed field, full digest
    grammar on EVERY digest field. An empty return is the ONLY
    acceptable lineage — unknown lineage cannot pass.
    """
    issues: list[str] = []
    for key, code in _LINEAGE_REQUIRED_STRINGS:
        value = lineage.get(key)
        if not isinstance(value, str) or not value.strip():
            issues.append(f"{code}:{key}")
    for key in _LINEAGE_DIGEST_FIELDS:
        value = lineage.get(key)
        if not isinstance(value, str) or not _DIGEST_RE.match(value):
            issues.append(
                f"lineage_digest_invalid:{key} must match sha256:<64 hex>; "
                "unknown lineage fails closed"
            )
    code_sha = lineage.get("trainingCodeSha")
    if not isinstance(code_sha, str) or not _GIT_SHA_RE.match(code_sha):
        issues.append("lineage_code_sha_invalid:trainingCodeSha")
    manifests = lineage.get("datasetManifestDigests")
    if not isinstance(manifests, list) or not manifests:
        issues.append("lineage_manifests_missing:datasetManifestDigests")
    else:
        for digest in manifests:
            if not isinstance(digest, str) or not _DIGEST_RE.match(digest):
                issues.append(f"lineage_manifest_digest_invalid:{digest!r}")
    return issues


def _write_json(path: Path, payload: Any) -> None:
    path.write_text(json.dumps(payload, indent=2, sort_keys=True) + "\n", encoding="utf-8")


@dataclass(frozen=True)
class ExportBundleV2:
    """A verified-on-load v2 serving bundle."""

    root: Path
    manifest: dict[str, Any]

    @property
    def bundle_digest(self) -> str:
        return str(self.manifest["bundleDigest"])

    @property
    def weights_file(self) -> str:
        return str(self.manifest["weightsFile"])

    def _read_json(self, name: str) -> Any:
        return json.loads((self.root / name).read_text(encoding="utf-8"))

    def lineage(self) -> dict[str, Any]:
        return self._read_json("lineage.json")

    def receipt(self) -> dict[str, Any]:
        return self._read_json("receipt.json")

    def scorecard_ref(self) -> dict[str, Any]:
        return self._read_json("scorecard_ref.json")

    def quantization_report(self) -> dict[str, Any] | None:
        path = self.root / "quantization_report.json"
        return self._read_json("quantization_report.json") if path.exists() else None


def _resolve_weights(model_dir_or_state: Any, target: Path) -> str:
    """Materialize the weight file into `target`, returning its name.

    A mapping of torch tensors becomes `model.safetensors` (safetensors
    preferred — no pickle in a v2 bundle unless the caller hands us a
    pre-existing .pt). A path may name a weight file or a directory
    containing one.
    """
    if isinstance(model_dir_or_state, Mapping):
        from safetensors.torch import save_file  # lazy: heavy optional dep

        tensors = {name: tensor.contiguous() for name, tensor in model_dir_or_state.items()}
        save_file(tensors, str(target / "model.safetensors"))
        return "model.safetensors"
    source = Path(model_dir_or_state)
    if source.is_dir():
        for name in BUNDLE_V2_WEIGHT_FILES:
            if (source / name).exists():
                shutil.copy2(source / name, target / name)
                return name
        raise BundleExportRejected(
            [f"no-weights-found:{source} has none of {list(BUNDLE_V2_WEIGHT_FILES)}"]
        )
    if source.is_file():
        name = "model.safetensors" if source.suffix == ".safetensors" else "model.pt"
        shutil.copy2(source, target / name)
        return name
    raise BundleExportRejected([f"no-weights-found:{source} does not exist"])


def export_bundle_v2(
    model_dir_or_state: Any,
    tokenizer: Any,
    out_dir: str | Path,
    *,
    lineage: dict[str, Any],
    model_card: str,
    tool_schemas: dict[str, Any],
    action_vocabulary: list[Any],
    chat_template: str,
    generation_config: dict[str, Any],
    base_notice: str,
    receipt: dict[str, Any],
    scorecard_ref: dict[str, Any],
    model_config: dict[str, Any] | None = None,
    tokenizer_config: dict[str, Any] | None = None,
    quantization_report: dict[str, Any] | None = None,
    sbom: dict[str, Any] | None = None,
) -> ExportBundleV2:
    """Export a complete v2 bundle, refusing anything partial.

    FAIL-CLOSED preconditions, all reported at once via
    :class:`BundleExportRejected`:

    * the lineage must pass :func:`validate_lineage` with zero issues —
      a bundle with unknown lineage is not deployable;
    * `base_notice` must be non-empty — the base license's attribution
      material (NOTICE) is REQUIRED whenever lineage names a base, and a
      v2 bundle always does;
    * the receipt must be signed (same rule as bundle v1);
    * model card, chat template and action vocabulary must be non-empty.

    `model_config` supplies `config.json` (required unless
    `model_dir_or_state` is a directory already containing one).
    `tokenizer` may be a mapping (written verbatim to tokenizer.json) or
    any object with `to_dict()` (e.g. the BPE tokenizer).
    """
    issues = validate_lineage(lineage)
    if not (base_notice or "").strip():
        issues.append(
            "notice-required:base license attribution material (NOTICE) must be "
            "non-empty when lineage names a base model"
        )
    if not receipt.get("signature"):
        issues.append("receipt-unsigned:refusing to bundle an unsigned receipt")
    if not (model_card or "").strip():
        issues.append("model-card-empty")
    if not (chat_template or "").strip():
        issues.append("chat-template-empty")
    if not isinstance(tool_schemas, Mapping):
        issues.append("tool-schemas-not-a-mapping")
    if not isinstance(action_vocabulary, list) or not action_vocabulary:
        issues.append("action-vocabulary-empty")

    if isinstance(tokenizer, Mapping):
        tokenizer_payload: Any = dict(tokenizer)
    elif hasattr(tokenizer, "to_dict"):
        tokenizer_payload = tokenizer.to_dict()
    else:
        tokenizer_payload = None
        issues.append("tokenizer-unusable:need a mapping or an object with to_dict()")

    config_payload = model_config
    if config_payload is None:
        source = Path(model_dir_or_state) if isinstance(model_dir_or_state, (str, Path)) else None
        if source is not None and source.is_dir() and (source / "config.json").exists():
            config_payload = json.loads((source / "config.json").read_text(encoding="utf-8"))
        else:
            issues.append("model-config-missing:pass model_config or a dir with config.json")

    if issues:
        raise BundleExportRejected(issues)

    target = Path(out_dir)
    target.mkdir(parents=True, exist_ok=True)
    weight_name = _resolve_weights(model_dir_or_state, target)

    _write_json(target / "tokenizer.json", tokenizer_payload)
    _write_json(target / "tokenizer_config.json", tokenizer_config or {})
    _write_json(target / "config.json", config_payload)
    _write_json(target / "generation_config.json", generation_config)
    (target / "chat_template.jinja").write_text(chat_template, encoding="utf-8")
    _write_json(target / "tool_schemas.json", tool_schemas)
    _write_json(target / "action_vocabulary.json", action_vocabulary)
    (target / "model_card.md").write_text(model_card, encoding="utf-8")
    (target / "NOTICE").write_text(base_notice, encoding="utf-8")
    _write_json(target / "lineage.json", lineage)
    _write_json(target / "receipt.json", receipt)
    _write_json(target / "scorecard_ref.json", scorecard_ref)
    if quantization_report is not None:
        _write_json(target / "quantization_report.json", quantization_report)
    if sbom is not None:
        _write_json(target / "sbom.json", sbom)

    names = [weight_name, *BUNDLE_V2_REQUIRED_FILES]
    if quantization_report is not None:
        names.append("quantization_report.json")
    if sbom is not None:
        names.append("sbom.json")
    files = {name: _file_sha256(target / name) for name in names}
    body = {
        "bundleFormat": BUNDLE_V2_FORMAT,
        "familyMember": lineage["familyMember"],
        "aivoModelVersion": lineage["aivoModelVersion"],
        "artifactDigest": lineage["artifactDigest"],
        "weightsFile": weight_name,
        "files": files,
    }
    canonical = json.dumps(body, sort_keys=True, separators=(",", ":"))
    body["bundleDigest"] = "sha256:" + hashlib.sha256(canonical.encode("utf-8")).hexdigest()
    _write_json(target / BUNDLE_MANIFEST, body)
    return ExportBundleV2(root=target, manifest=body)


def load_bundle_v2(bundle_dir: str | Path) -> ExportBundleV2:
    """Load a v2 bundle, verifying EVERY digest fail-closed.

    Refuses: a missing or self-digest-mismatched manifest, any listed
    file that is missing or whose bytes changed, any required file the
    manifest does not list, a lineage that no longer validates, an empty
    NOTICE, or an unsigned receipt. Any mismatch refuses the whole
    bundle — partial trust is no trust.
    """
    root = Path(bundle_dir)
    manifest_path = root / BUNDLE_MANIFEST
    if not manifest_path.exists():
        raise BundleIntegrityError(f"no {BUNDLE_MANIFEST} in {root}")
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    if manifest.get("bundleFormat") != BUNDLE_V2_FORMAT:
        raise BundleIntegrityError(
            f"not a {BUNDLE_V2_FORMAT} bundle: {manifest.get('bundleFormat')!r}"
        )

    claimed = manifest.get("bundleDigest")
    body = {k: v for k, v in manifest.items() if k != "bundleDigest"}
    canonical = json.dumps(body, sort_keys=True, separators=(",", ":"))
    computed = "sha256:" + hashlib.sha256(canonical.encode("utf-8")).hexdigest()
    if claimed != computed:
        raise BundleIntegrityError("bundle manifest digest mismatch")

    files = manifest.get("files", {})
    weight_name = manifest.get("weightsFile")
    for required in (weight_name, *BUNDLE_V2_REQUIRED_FILES):
        if required not in files:
            raise BundleIntegrityError(f"bundle file missing from manifest: {required}")
    for name, expected in files.items():
        target = root / name
        if not target.exists():
            raise BundleIntegrityError(f"bundle file missing: {name}")
        if _file_sha256(target) != expected:
            raise BundleIntegrityError(f"bundle file tampered: {name}")

    lineage = json.loads((root / "lineage.json").read_text(encoding="utf-8"))
    lineage_issues = validate_lineage(lineage)
    if lineage_issues:
        raise BundleIntegrityError("bundle lineage invalid: " + "; ".join(lineage_issues))
    if lineage.get("artifactDigest") != manifest.get("artifactDigest"):
        raise BundleIntegrityError("lineage artifactDigest does not match the manifest")
    if not (root / "NOTICE").read_text(encoding="utf-8").strip():
        raise BundleIntegrityError("bundle NOTICE is empty — attribution is not optional")
    receipt = json.loads((root / "receipt.json").read_text(encoding="utf-8"))
    if not receipt.get("signature"):
        raise BundleIntegrityError("bundle receipt is unsigned")
    return ExportBundleV2(root=root, manifest=manifest)
