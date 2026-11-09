"""Content-addressed local staging + immutable mirror for acquired snapshots.

Layout (one immutable revision per directory — a re-acquisition that
produces different bytes is a NEW snapshot under a NEW revision dir,
never an update):

    <cache_root>/models/<provider>/<org>/<name>/<revision>/
        <acquired files...>
        acquisition_manifest.json
        sbom.json

The manifest is the sidecar of record: every acquired file with its
streamed sha256, byte size and upstream LFS/Xet object id where known,
the role digests the snapshot contract names (weights/tokenizer/
processor/config/modelCard/license/notice), the provider, revision,
retrieval time and the digest of the policy that allowed the acquisition.
:func:`verify_cache` recomputes everything from bytes so a cache can be
trusted OFFLINE, long after the network fetch — this is also the
"recompute every hash after copying" step of the acquisition procedure.

:func:`freeze_snapshot` makes the approved mirror READ-ONLY (files 0o444,
directories 0o555): the local tree becomes an immutable cache of the
authoritative object-store copy.

Stdlib-only.
"""

from __future__ import annotations

import fnmatch
import hashlib
import json
import os
import stat as stat_mod
from pathlib import Path
from typing import Any

MANIFEST_FILENAME = "acquisition_manifest.json"
SBOM_FILENAME = "sbom.json"

#: File-role classification used for the contract's role digests.
WEIGHT_FILE_PATTERNS: tuple[str, ...] = ("*.safetensors",)
TOKENIZER_FILE_PATTERNS: tuple[str, ...] = (
    "tokenizer*",
    "vocab*",
    "merges.txt",
    "special_tokens_map.json",
)
PROCESSOR_FILE_PATTERNS: tuple[str, ...] = ("processor_config.json", "preprocessor_config.json")
CONFIG_FILENAME = "config.json"
MODEL_CARD_PATTERNS: tuple[str, ...] = ("README*",)
LICENSE_FILE_PATTERNS: tuple[str, ...] = ("LICENSE*",)
NOTICE_FILE_PATTERNS: tuple[str, ...] = ("NOTICE*",)
AUP_FILE_PATTERNS: tuple[str, ...] = ("*USE_POLICY*", "*ACCEPTABLE_USE*", "*use-policy*")


def canonicalize(payload: Any) -> str:
    return json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False)


def sha256_file(path: Path, chunk_bytes: int = 1 << 20) -> str:
    """Streamed sha256 — weight files never fit in memory by policy."""
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        while chunk := handle.read(chunk_bytes):
            digest.update(chunk)
    return digest.hexdigest()


def snapshot_dir(cache_root: Path, provider: str, org: str, name: str, revision: str) -> Path:
    """models/<provider>/<org>/<name>/<revision>/ — refuses path tricks."""
    for label, part in (
        ("provider", provider),
        ("org", org),
        ("name", name),
        ("revision", revision),
    ):
        if not part or "/" in part or "\\" in part or part in (".", ".."):
            raise ValueError(f"unsafe path component for {label}: {part!r}")
    return Path(cache_root) / "models" / provider / org / name / revision


def _matches(name: str, patterns: tuple[str, ...]) -> bool:
    base = name.rsplit("/", 1)[-1]
    return any(fnmatch.fnmatch(base, pattern) for pattern in patterns)


def _role_digest(entries: list[dict[str, Any]]) -> str | None:
    """sha256 over the ORDERED (by path) per-file digests of one role."""
    if not entries:
        return None
    ordered = [
        {"path": e["path"], "sha256": e["sha256"]} for e in sorted(entries, key=lambda e: e["path"])
    ]
    return "sha256:" + hashlib.sha256(canonicalize(ordered).encode("utf-8")).hexdigest()


def build_manifest(
    files: list[dict[str, Any]],
    provider: str,
    revision: str,
    retrieved_at: str,
    policy_digest: str,
) -> dict[str, Any]:
    """The sidecar manifest (camelCase, content-addressable).

    ``files`` rows are ``{"path", "sha256", "byteSize"[, "lfsOid"]}`` —
    sha256 is the bare hex as streamed during write; lfsOid is the
    upstream LFS/Xet object identity when the provider exposed one.
    """
    rows = sorted(({**f} for f in files), key=lambda f: f["path"])
    weights = [f for f in rows if _matches(f["path"], WEIGHT_FILE_PATTERNS)]
    tokenizer = [f for f in rows if _matches(f["path"], TOKENIZER_FILE_PATTERNS)]
    processor = [f for f in rows if _matches(f["path"], PROCESSOR_FILE_PATTERNS)]
    config = [f for f in rows if f["path"].rsplit("/", 1)[-1] == CONFIG_FILENAME]
    card = [f for f in rows if _matches(f["path"], MODEL_CARD_PATTERNS)]
    license_files = [f for f in rows if _matches(f["path"], LICENSE_FILE_PATTERNS)]
    notice_files = [f for f in rows if _matches(f["path"], NOTICE_FILE_PATTERNS)]
    aup = [f for f in rows if _matches(f["path"], AUP_FILE_PATTERNS)]

    digests: dict[str, Any] = {
        "weightsDigest": _role_digest(weights),
        "tokenizerDigest": _role_digest(tokenizer),
        "processorDigest": _role_digest(processor),
        "configDigest": _role_digest(config),
        "modelCardDigest": _role_digest(card),
        "licenseDigest": _role_digest(license_files),
        "noticeDigest": _role_digest(notice_files),
    }
    aup_digest = _role_digest(aup)
    if aup_digest is not None:
        digests["aupDigest"] = aup_digest

    return {
        "manifestVersion": 2,
        "provider": provider,
        "revision": revision,
        "retrievedAt": retrieved_at,
        "policyDigest": policy_digest,
        "files": rows,
        "digests": digests,
    }


def manifest_digest(manifest: dict[str, Any]) -> str:
    return "sha256:" + hashlib.sha256(canonicalize(manifest).encode("utf-8")).hexdigest()


def write_manifest(directory: Path, manifest: dict[str, Any]) -> Path:
    path = Path(directory) / MANIFEST_FILENAME
    path.write_text(json.dumps(manifest, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    return path


def read_manifest(directory: Path) -> dict[str, Any]:
    return json.loads((Path(directory) / MANIFEST_FILENAME).read_text(encoding="utf-8"))


#: Sidecar files that live in a snapshot dir without being manifest rows.
_SIDECAR_FILENAMES = (MANIFEST_FILENAME, SBOM_FILENAME)


def verify_cache(
    directory: Path,
    max_total_bytes: int | None = None,
    expected_manifest_digest: str | None = None,
) -> list[str]:
    """Recompute every digest from bytes; issue list (house convention).

    Empty list = every manifested file present, byte-identical to its
    recorded sha256 and size, no unmanifested strays, no symlinks or
    special files anywhere (directories included), role digests
    consistent, (when a quota is given) total bytes within it, and (when
    a pin is given) the manifest's own digest equal to it — CC-10: a
    re-written manifest that re-blesses different bytes is refused. This
    is the OFFLINE trust path: a verified cache needs no re-fetch.
    """
    directory = Path(directory)
    issues: list[str] = []
    manifest_path = directory / MANIFEST_FILENAME
    if manifest_path.is_symlink():
        return [f"special-file-in-cache:{MANIFEST_FILENAME}"]
    if not manifest_path.is_file():
        return [f"missing-manifest:{MANIFEST_FILENAME}"]
    try:
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    except (json.JSONDecodeError, UnicodeDecodeError) as exc:
        return [f"unreadable-manifest:{exc}"]
    if not isinstance(manifest, dict):
        return ["unreadable-manifest:not an object"]
    if expected_manifest_digest is not None:
        actual_digest = manifest_digest(manifest)
        if actual_digest != expected_manifest_digest:
            issues.append(f"manifest-digest-mismatch:{actual_digest}!={expected_manifest_digest}")

    rows = manifest.get("files")
    if not isinstance(rows, list) or not rows:
        return [*issues, "manifest-lists-no-files"]

    total = 0
    seen: set[str] = set()
    for row in rows:
        rel = row.get("path", "")
        seen.add(rel)
        if not rel or rel.startswith("/") or ".." in rel.split("/"):
            issues.append(f"unsafe-manifest-path:{rel!r}")
            continue
        path = directory / rel
        if not path.is_file():
            issues.append(f"missing-file:{rel}")
            continue
        st = path.lstat()
        if stat_mod.S_ISLNK(st.st_mode) or not stat_mod.S_ISREG(st.st_mode):
            issues.append(f"special-file-in-cache:{rel}")
            continue
        actual_size = path.stat().st_size
        total += actual_size
        if actual_size != row.get("byteSize"):
            issues.append(f"size-mismatch:{rel}:{actual_size}!={row.get('byteSize')}")
        actual = sha256_file(path)
        if actual != row.get("sha256"):
            issues.append(f"sha256-mismatch:{rel}")

    for path in sorted(directory.rglob("*")):
        rel = path.relative_to(directory).as_posix()
        if path.is_symlink():
            # A symlinked directory would otherwise be walked as if it were
            # part of the mirror; a symlinked file is caught above only when
            # it is manifested. Either way: refused.
            if rel not in seen:
                issues.append(f"special-file-in-cache:{rel}")
            continue
        if path.is_file() and path.name not in _SIDECAR_FILENAMES and rel not in seen:
            issues.append(f"unmanifested-file:{rel}")

    expected = build_manifest(
        files=rows,
        provider=manifest.get("provider", ""),
        revision=manifest.get("revision", ""),
        retrieved_at=manifest.get("retrievedAt", ""),
        policy_digest=manifest.get("policyDigest", ""),
    )
    if expected["digests"] != manifest.get("digests"):
        issues.append("role-digests-inconsistent-with-file-rows")

    if max_total_bytes is not None and total > max_total_bytes:
        issues.append(f"quota-exceeded:{total}>{max_total_bytes}")
    return issues


def freeze_snapshot(directory: Path) -> None:
    """Make the approved mirror read-only: files 0o444, directories 0o555.

    The content-addressed snapshot is immutable from here on; a
    re-acquisition producing different bytes is a NEW revision directory.
    """
    directory = Path(directory)
    for path in sorted(directory.rglob("*"), reverse=True):
        if path.is_file() and not path.is_symlink():
            os.chmod(path, 0o444)
        elif path.is_dir():
            os.chmod(path, 0o555)  # noqa: S103 — read-only mirror dir (r-x)
    os.chmod(directory, 0o555)  # noqa: S103 — read-only mirror dir (r-x)


def thaw_snapshot(directory: Path) -> None:
    """Inverse of freeze — for tests and explicit administrative removal."""
    directory = Path(directory)
    os.chmod(directory, 0o755)  # noqa: S103 — administrative thaw only
    for path in sorted(directory.rglob("*")):
        if path.is_dir():
            os.chmod(path, 0o755)  # noqa: S103 — administrative thaw only
        elif path.is_file() and not path.is_symlink():
            os.chmod(path, 0o644)
