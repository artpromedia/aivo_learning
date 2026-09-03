"""Export bundles (Phase 5 — the deployable unit).

A bundle is the COMPLETE, content-addressed serving package: weights,
tokenizer, the signed training receipt, and a manifest (`bundle.json`)
that hashes every file. `load_bundle` verifies every hash fail-closed —
a runtime never serves weights it cannot prove are the ones the receipt
describes.

CC-35 extends the format without replacing it. ``write_bundle`` keeps
producing the three-file v1 layout the CPU pipeline proof uses;
``aivo_ml.bundle`` produces the v2 immutable runtime bundle
(``bundleFormat: aivo-runtime-bundle/2`` — adapter or weights, base
snapshot ref, tokenizer/processor, model/runtime config, prompt/schema/tool
versions, licence/attribution, SBOM, vulnerability and provenance records,
signed manifest). ``load_bundle`` now verifies EVERY file a manifest lists
(a strict superset of the v1 check) and, for a v2 manifest, delegates to
the full byte-level verifier so the runtime never serves a v2 bundle that
would not pass startup validation.
"""

from __future__ import annotations

import hashlib
import json
import shutil
from dataclasses import dataclass
from pathlib import Path
from typing import Any

BUNDLE_MANIFEST = "bundle.json"
BUNDLE_FILES = ("model.pt", "tokenizer.json", "receipt.json")
#: CC-35: the immutable runtime bundle format produced by ``aivo_ml.bundle``.
BUNDLE_FORMAT_V2 = "aivo-runtime-bundle/2"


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


def load_bundle(
    bundle_dir: str | Path, *, expected_bundle_digest: str | None = None
) -> ExportBundle:
    """Load a bundle, verifying EVERY file hash and the manifest's own
    digest. Any mismatch refuses the whole bundle.

    A v2 manifest (``bundleFormat: aivo-runtime-bundle/2``) is additionally
    run through :func:`aivo_ml.bundle.verify.verify_bundle_dir` — the same
    verifier the Pod startup gate applies — so a runtime refuses what a
    replica would refuse: tampering, an unlisted file, a revoked or
    mis-bound receipt, a mutable reference, or drift from
    ``expected_bundle_digest`` when the caller pins one. A signature this
    host cannot check does not stop a LOCAL load (the CPU runtime is the
    pipeline proof), but every hard failure does.
    """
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
    if expected_bundle_digest is not None and computed != expected_bundle_digest:
        raise BundleIntegrityError(
            f"bundle digest drift: {computed} != pinned {expected_bundle_digest}"
        )

    files = manifest.get("files")
    if not isinstance(files, dict) or not files:
        raise BundleIntegrityError("bundle manifest lists no files")
    is_v2 = manifest.get("bundleFormat") == BUNDLE_FORMAT_V2
    weights_file = "model.pt"
    if is_v2:
        weights_file = str((manifest.get("weights") or {}).get("receiptBoundFile") or "model.pt")
    required = (weights_file, "tokenizer.json", "receipt.json") if not is_v2 else (weights_file,)
    for name in required:
        if name not in files:
            raise BundleIntegrityError(f"bundle file not listed: {name}")
    # A strict superset of the v1 check: EVERY listed file, not only the
    # three the runtime opens, and nothing may be listed twice under a path
    # trick (the v2 verifier refuses unlisted extras and special files).
    for name, expected in sorted(files.items()):
        if not name or name.startswith("/") or ".." in name.split("/"):
            raise BundleIntegrityError(f"bundle file path unsafe: {name!r}")
        target = root / name
        if target.is_symlink() or not target.is_file():
            raise BundleIntegrityError(f"bundle file missing: {name}")
        if _file_sha256(target) != expected:
            raise BundleIntegrityError(f"bundle file tampered: {name}")

    weights_digest = "sha256:" + _file_sha256(root / weights_file)
    if manifest.get("artifactDigest") != weights_digest:
        raise BundleIntegrityError("weights do not match the manifest artifactDigest")
    if is_v2:
        from aivo_ml.bundle.verify import verify_bundle_dir

        verification = verify_bundle_dir(
            root, expected_bundle_digest=expected_bundle_digest, require_signature=False
        )
        if verification.issues:
            raise BundleIntegrityError(
                "bundle verification failed: " + "; ".join(verification.issues[:6])
            )
    return ExportBundle(root=root, manifest=manifest)
