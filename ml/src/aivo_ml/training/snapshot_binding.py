"""Bind the local base snapshot directory to its SIGNED document (C05).

The HF loader used to open whatever directory ``--snapshot`` named; the
signed snapshot document (``ml/approvals/<slug>/00-snapshot.json``) was
verified as metadata only. :func:`verify_snapshot_binding` runs BEFORE any
``from_pretrained`` and refuses unless the directory IS the approved bytes:

  * every file in the document's ``fileManifest`` exists as a regular file
    with the exact sha256 and size (weights through the acquisition
    sidecar + the CC-10 streaming validator, everything else hashed here);
  * every file present is in the manifest — an extra file is refused, and
    an extra EXECUTABLE / model-code / pickle file (``*.py``, ``*.so``,
    ``*.pkl``, ``*.bin``, ``*.pt``, …) gets its own code;
  * ``..`` segments, absolute paths, nested directories and symlinks that
    resolve outside the directory are refused before anything is hashed;
  * the tokenizer and config files (``config.json``,
    ``generation_config.json``, ``tokenizer*.json``, ``tokenizer_config.json``,
    ``chat_template.*``, ``preprocessor_config.json``, …) are verified
    individually and listed on the binding; ``config.json`` must declare
    the architecture family the run was admitted for;
  * the weights + approval chain go through
    :func:`aivo_ml.acquisition.weights_validation.validate_weights_supply_chain`
    (safetensors structure, no custom code, exact role digests, the signed
    four-rung ladder to ``approved_for_adaptation``);
  * the recomputed ``weightsDigest`` / ``tokenizerDigest`` equal the ones
    the run is pinned to.

Stdlib only (the ``safetensors`` library is the validator's optional second
parser, reported when absent).
"""

from __future__ import annotations

import fnmatch
import hashlib
import stat as stat_mod
from collections.abc import Mapping
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from aivo_ml.acquisition.cache import MANIFEST_FILENAME, build_manifest, read_manifest
from aivo_ml.acquisition.inspection import load_json_guarded
from aivo_ml.acquisition.policy import RUNTIME_SIDECAR_FILES, check_listed_path
from aivo_ml.acquisition.weights_validation import (
    classify_runtime_file,
    validate_weights_supply_chain,
)
from aivo_ml.receipts import SigningKeyring

SNAPSHOT_BINDING_KIND = "aivo.snapshot-binding/1"

#: Files verified individually and listed on the binding (the loader reads
#: exactly these besides the weights).
CONFIG_FILE_PATTERNS: tuple[str, ...] = (
    "config.json",
    "generation_config.json",
    "params.json",
    "tokenizer*.json",
    "tokenizer_config.json",
    "tokenizer.model",
    "special_tokens_map.json",
    "vocab.json",
    "vocab.txt",
    "merges.txt",
    "added_tokens.json",
    "chat_template.*",
    "preprocessor_config.json",
    "processor_config.json",
    "video_preprocessor_config.json",
    "tekken.json",
)
#: Suffixes whose presence OUTSIDE the manifest is model code or a pickle —
#: refused with a distinct code from an unexpected data/doc file.
EXECUTABLE_SUFFIXES: tuple[str, ...] = (
    ".py",
    ".pyc",
    ".so",
    ".dylib",
    ".dll",
    ".pkl",
    ".pickle",
    ".bin",
    ".pt",
    ".pth",
    ".ckpt",
    ".joblib",
    ".h5",
    ".sh",
    ".exe",
    ".jar",
    ".zip",
    ".tar",
    ".gz",
)
_MAX_CONFIG_JSON_BYTES = 64 * 1024 * 1024


def is_config_file(name: str) -> bool:
    return any(fnmatch.fnmatch(name, pattern) for pattern in CONFIG_FILE_PATTERNS)


def is_executable_name(name: str) -> bool:
    lowered = name.lower()
    return any(lowered.endswith(suffix) for suffix in EXECUTABLE_SUFFIXES)


def _sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        while chunk := handle.read(1 << 20):
            digest.update(chunk)
    return digest.hexdigest()


@dataclass
class SnapshotBinding:
    """The verified digests, or the reasons the directory is not the
    approved snapshot. ``ok`` only when every check passed."""

    issues: list[str] = field(default_factory=list)
    snapshot_id: str | None = None
    weights_digest: str | None = None
    tokenizer_digest: str | None = None
    file_manifest_digest: str | None = None
    approval_state: str | None = None
    model_type: str | None = None
    files_verified: int = 0
    config_files: dict[str, str] = field(default_factory=dict)
    library_available: bool = True

    @property
    def ok(self) -> bool:
        return not self.issues

    def to_dict(self) -> dict[str, Any]:
        return {
            "kind": SNAPSHOT_BINDING_KIND,
            "ok": self.ok,
            "issues": list(self.issues),
            "snapshotId": self.snapshot_id,
            "weightsDigest": self.weights_digest,
            "tokenizerDigest": self.tokenizer_digest,
            "fileManifestDigest": self.file_manifest_digest,
            "approvalState": self.approval_state,
            "modelType": self.model_type,
            "filesVerified": self.files_verified,
            "configFiles": dict(sorted(self.config_files.items())),
            "libraryAvailable": self.library_available,
        }


def _manifest_rows(document: Mapping[str, Any]) -> tuple[dict[str, dict[str, Any]], list[str]]:
    rows: dict[str, dict[str, Any]] = {}
    issues: list[str] = []
    raw = document.get("fileManifest")
    if not isinstance(raw, list) or not raw:
        return rows, ["snapshot-document-file-manifest-missing"]
    for entry in raw:
        if not isinstance(entry, Mapping):
            issues.append("snapshot-manifest-row-shape")
            continue
        path = str(entry.get("path") or "")
        problems = check_listed_path(path)
        if problems or "/" in path:
            issues.append(f"snapshot-manifest-path-unsafe:{path}")
            continue
        sha = entry.get("sha256")
        size = entry.get("byteSize")
        if not isinstance(sha, str) or len(sha) != 64 or not isinstance(size, int):
            issues.append(f"snapshot-manifest-row-invalid:{path}")
            continue
        if path in rows:
            issues.append(f"snapshot-manifest-path-duplicated:{path}")
        rows[path] = {"path": path, "sha256": sha, "byteSize": size}
    return rows, issues


def _directory_entries(directory: Path) -> tuple[dict[str, Path], list[str]]:
    """Every entry of the directory by relative name, refusing traversal,
    nested directories, special files and symlinks that escape."""
    issues: list[str] = []
    entries: dict[str, Path] = {}
    root = directory.resolve()
    for path in sorted(directory.iterdir()):
        name = path.name
        if name in ("..", ".") or "/" in name or "\\" in name or "\x00" in name:
            issues.append(f"snapshot-path-traversal:{name}")
            continue
        st = path.lstat()
        if stat_mod.S_ISLNK(st.st_mode):
            try:
                target = path.resolve(strict=True)
            except OSError:
                issues.append(f"snapshot-symlink-dangling:{name}")
                continue
            if root not in target.parents and target != root:
                issues.append(f"snapshot-symlink-escape:{name}")
            else:
                issues.append(f"snapshot-symlink-refused:{name}")
            continue
        if stat_mod.S_ISDIR(st.st_mode):
            issues.append(f"snapshot-nested-directory:{name}")
            continue
        if not stat_mod.S_ISREG(st.st_mode):
            issues.append(f"snapshot-special-file:{name}")
            continue
        entries[name] = path
    return entries, issues


def verify_snapshot_binding(
    snapshot_dir: str | Path,
    snapshot_document: Mapping[str, Any] | None,
    expected_weights_digest: str,
    expected_tokenizer_digest: str | None,
    keyring: SigningKeyring | None,
    *,
    architecture_family: str | None = None,
    required_state: str = "approved_for_adaptation",
) -> SnapshotBinding:
    """Every check, every time; the binding names all problems at once."""
    binding = SnapshotBinding()
    directory = Path(snapshot_dir)
    if not directory.is_dir():
        binding.issues.append("snapshot-dir-missing")
        return binding
    if snapshot_document is None or not isinstance(snapshot_document, Mapping):
        binding.issues.append("snapshot-document-missing")
        return binding
    binding.snapshot_id = str(snapshot_document.get("snapshotId") or "") or None

    rows, row_issues = _manifest_rows(snapshot_document)
    binding.issues.extend(row_issues)
    entries, entry_issues = _directory_entries(directory)
    binding.issues.extend(entry_issues)

    # every manifest row present with the exact size; non-weight rows hashed
    # here (weights are hashed by the supply-chain validator below, and the
    # sidecar rows must equal the document rows for that to bind them)
    for name, row in sorted(rows.items()):
        path = entries.get(name)
        if path is None:
            binding.issues.append(f"snapshot-file-missing:{name}")
            continue
        size = path.stat().st_size
        if size != row["byteSize"]:
            binding.issues.append(f"snapshot-file-size-mismatch:{name}:{size}!={row['byteSize']}")
            continue
        role = classify_runtime_file(name)
        if role != "weight":
            if _sha256_file(path) != row["sha256"]:
                binding.issues.append(f"snapshot-file-digest-mismatch:{name}")
                continue
            if is_config_file(name):
                binding.config_files[name] = row["sha256"]
        binding.files_verified += 1

    # every present file in the manifest (sidecars excepted)
    for name in sorted(entries):
        if name in rows or name in RUNTIME_SIDECAR_FILES:
            continue
        if is_executable_name(name):
            binding.issues.append(f"snapshot-extra-executable:{name}")
        else:
            binding.issues.append(f"snapshot-extra-file:{name}")

    # the document's own role digests must be what its rows compute to, and
    # the ones this run is pinned to
    if rows:
        recomputed = build_manifest(
            files=list(rows.values()),
            provider=str(snapshot_document.get("provider") or ""),
            revision=str(snapshot_document.get("immutableRevision") or ""),
            retrieved_at=str(snapshot_document.get("capturedAt") or ""),
            policy_digest=str(snapshot_document.get("policyDigest") or ""),
        )["digests"]
        if recomputed.get("weightsDigest") != snapshot_document.get("weightsDigest"):
            binding.issues.append("snapshot-document-weights-digest-inconsistent-with-rows")
        if recomputed.get("tokenizerDigest") != snapshot_document.get("tokenizerDigest"):
            binding.issues.append("snapshot-document-tokenizer-digest-inconsistent-with-rows")
    if snapshot_document.get("weightsDigest") != expected_weights_digest:
        binding.issues.append(
            f"weights-digest-mismatch:{snapshot_document.get('weightsDigest')}!="
            f"{expected_weights_digest}"
        )
    if expected_tokenizer_digest is None:
        binding.issues.append("tokenizer-digest-unpinned")
    elif snapshot_document.get("tokenizerDigest") != expected_tokenizer_digest:
        binding.issues.append(
            f"tokenizer-digest-mismatch:{snapshot_document.get('tokenizerDigest')}!="
            f"{expected_tokenizer_digest}"
        )

    # the acquisition sidecar's rows must be the document's rows: that is
    # what lets verify_cache's per-file hashing bind the weights to the
    # signed document
    sidecar = directory / MANIFEST_FILENAME
    if sidecar.is_file() and not sidecar.is_symlink():
        try:
            sidecar_rows = {
                str(r.get("path")): {
                    "path": str(r.get("path")),
                    "sha256": r.get("sha256"),
                    "byteSize": r.get("byteSize"),
                }
                for r in read_manifest(directory).get("files", [])
            }
        except (ValueError, OSError):
            sidecar_rows = {}
        if rows and sidecar_rows != rows:
            binding.issues.append("snapshot-sidecar-rows-differ-from-document")
    elif rows:
        # no sidecar: hash the weights here too (the validator refuses the
        # missing manifest anyway, but the bytes are still named honestly)
        for name, row in sorted(rows.items()):
            path = entries.get(name)
            if (
                path is not None
                and classify_runtime_file(name) == "weight"
                and _sha256_file(path) != row["sha256"]
            ):
                binding.issues.append(f"snapshot-file-digest-mismatch:{name}")

    # config.json declares the admitted architecture
    config_path = entries.get("config.json")
    if config_path is None:
        binding.issues.append("snapshot-config-missing")
    else:
        payload, load_issues = load_json_guarded(config_path, _MAX_CONFIG_JSON_BYTES)
        binding.issues.extend(f"snapshot-config:{i}" for i in load_issues)
        if isinstance(payload, dict):
            model_type = payload.get("model_type")
            binding.model_type = str(model_type) if isinstance(model_type, str) else None
            if architecture_family is not None and binding.model_type != architecture_family:
                binding.issues.append(
                    f"snapshot-model-type-mismatch:{binding.model_type}!={architecture_family}"
                )

    # weights structure, exact digests, signed approval chain
    report = validate_weights_supply_chain(
        directory,
        expected_weights_digest=expected_weights_digest,
        expected_manifest_digest=snapshot_document.get("fileManifestDigest"),
        snapshot_document=dict(snapshot_document),
        required_state=required_state,
        keyring=keyring,
    )
    binding.issues.extend(f"weights:{i}" for i in report.issues)
    binding.library_available = report.library_available
    binding.approval_state = report.approval_state
    binding.file_manifest_digest = report.manifest_digest
    if binding.ok:
        binding.weights_digest = expected_weights_digest
        binding.tokenizer_digest = expected_tokenizer_digest
    binding.issues = sorted(dict.fromkeys(binding.issues))
    return binding


__all__ = [
    "CONFIG_FILE_PATTERNS",
    "EXECUTABLE_SUFFIXES",
    "SNAPSHOT_BINDING_KIND",
    "SnapshotBinding",
    "is_config_file",
    "is_executable_name",
    "verify_snapshot_binding",
]
