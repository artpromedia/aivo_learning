"""Content-addressed local cache for acquired base-model snapshots.

Layout (one immutable revision per directory — a re-acquisition that
produces different bytes is a NEW snapshot under a NEW revision dir,
never an update):

    <cache_root>/models/<provider>/<org>/<name>/<revision>/
        <acquired files...>
        acquisition_manifest.json

The manifest is the sidecar of record: every acquired file with its
streamed sha256 and byte size, the role digests the BaseModelSnapshot
contract names (weightsDigest over the ORDERED weight-file digests,
tokenizer/config/modelCard/license digests over file bytes), the
provider, revision, retrieval time and the digest of the policy that
allowed the acquisition. :func:`verify_cache` recomputes everything from
bytes so a cache can be trusted OFFLINE, long after the network fetch.

Stdlib-only. CPU-proof status (honest): fully exercised by tests on
CPU with no network, including tamper detection on a flipped byte.
"""
from __future__ import annotations

import fnmatch
import hashlib
import json
from pathlib import Path
from typing import Any

MANIFEST_FILENAME = "acquisition_manifest.json"

#: File-role classification used for the contract's role digests.
WEIGHT_FILE_PATTERNS: tuple[str, ...] = ("*.safetensors",)
TOKENIZER_FILE_PATTERNS: tuple[str, ...] = ("tokenizer*",)
CONFIG_FILENAME = "config.json"
MODEL_CARD_PATTERNS: tuple[str, ...] = ("README*",)
LICENSE_FILE_PATTERNS: tuple[str, ...] = ("LICENSE*",)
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
    for label, part in (("provider", provider), ("org", org), ("name", name), ("revision", revision)):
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
    ordered = [{"path": e["path"], "sha256": e["sha256"]} for e in sorted(entries, key=lambda e: e["path"])]
    return "sha256:" + hashlib.sha256(canonicalize(ordered).encode("utf-8")).hexdigest()


def build_manifest(
    files: list[dict[str, Any]],
    provider: str,
    revision: str,
    retrieved_at: str,
    policy_digest: str,
) -> dict[str, Any]:
    """The sidecar manifest (camelCase, content-addressable).

    ``files`` rows are ``{"path", "sha256", "byteSize"}`` — sha256 is the
    bare hex as streamed during write.
    """
    rows = sorted(({**f} for f in files), key=lambda f: f["path"])
    weights = [f for f in rows if _matches(f["path"], WEIGHT_FILE_PATTERNS)]
    tokenizer = [f for f in rows if _matches(f["path"], TOKENIZER_FILE_PATTERNS)]
    config = [f for f in rows if f["path"].rsplit("/", 1)[-1] == CONFIG_FILENAME]
    card = [f for f in rows if _matches(f["path"], MODEL_CARD_PATTERNS)]
    license_files = [f for f in rows if _matches(f["path"], LICENSE_FILE_PATTERNS)]
    aup = [f for f in rows if _matches(f["path"], AUP_FILE_PATTERNS)]

    digests: dict[str, Any] = {
        "weightsDigest": _role_digest(weights),
        "tokenizerDigest": _role_digest(tokenizer),
        "configDigest": _role_digest(config),
        "modelCardDigest": _role_digest(card),
        "licenseDigest": _role_digest(license_files),
    }
    aup_digest = _role_digest(aup)
    if aup_digest is not None:
        digests["aupDigest"] = aup_digest

    return {
        "manifestVersion": 1,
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


def verify_cache(directory: Path, max_total_bytes: int | None = None) -> list[str]:
    """Recompute every digest from bytes; issue list (house convention).

    Empty list = every manifested file present, byte-identical to its
    recorded sha256 and size, no unmanifested strays, role digests
    consistent, and (when a quota is given) total bytes within it. This
    is the OFFLINE trust path: a verified cache needs no re-fetch.
    """
    directory = Path(directory)
    issues: list[str] = []
    manifest_path = directory / MANIFEST_FILENAME
    if not manifest_path.is_file():
        return [f"missing-manifest:{MANIFEST_FILENAME}"]
    try:
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    except (json.JSONDecodeError, UnicodeDecodeError) as exc:
        return [f"unreadable-manifest:{exc}"]

    rows = manifest.get("files")
    if not isinstance(rows, list) or not rows:
        return ["manifest-lists-no-files"]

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
        actual_size = path.stat().st_size
        total += actual_size
        if actual_size != row.get("byteSize"):
            issues.append(f"size-mismatch:{rel}:{actual_size}!={row.get('byteSize')}")
        actual = sha256_file(path)
        if actual != row.get("sha256"):
            issues.append(f"sha256-mismatch:{rel}")

    for path in sorted(directory.rglob("*")):
        if path.is_file() and path.name != MANIFEST_FILENAME:
            rel = path.relative_to(directory).as_posix()
            if rel not in seen:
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
