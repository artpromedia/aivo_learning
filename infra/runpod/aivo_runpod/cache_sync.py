"""Model-cache synchronizer — the ONLY writer of a serving cache.

Artifact-storage rules made structural (Prompt 03):

  * the AUTHORITATIVE artifacts live in approved object storage
    (versioned, retained, SSE, content-addressed, immutable manifests,
    signed receipts, access-logged, separate training/serving identities)
    — RunPod network storage is a SERVING CACHE only;
  * exactly ONE controlled synchronizer writes a given cache; inference
    replicas mount it read-only and never modify artifacts;
  * every replica revalidates hashes before loading (the Prompt-02
    ``verify_cache`` — one verifier, one truth); corrupt or incomplete
    cache content BLOCKS readiness;
  * no automatic cross-region synchronization is assumed: a sync targets
    ONE named cache volume in ONE region, explicitly;
  * critical artifacts have a tested restore path OUTSIDE RunPod (the
    object store is authoritative; a cache is always reconstructable).

The object-store transport is injectable; CI proves every path with a
local directory standing in for the store. A real sync without
credentials reports BLOCKED_REAL_ENV with the exact operator command.

C03 read-only controls the RUNTIME can enforce (the provider does not
enforce a read-only mount — ``providerEnforced: false`` is recorded in
every rendered spec):

  * :func:`seal_cache_dir` — files 0444, directories 0555, plus a SEALED
    MANIFEST of (relative path, size, sha256) with its own digest;
  * :func:`verify_sealed_cache` — every sealed entry present, byte-
    identical, mode-intact, nothing added, no symlinks: a writer that
    changed a file AFTER verification is caught before load;
  * :func:`serving_uid_cannot_write` — a self-test that, running as the
    non-root serving uid, proves a write into the sealed cache FAILS (as
    root it is ``not_applicable`` and says so — uid 0 ignores mode bits);
  * :func:`sync_snapshot_to_cache` refuses any object prefix outside the
    released model classes (``storage_bindings.cache_prefix_issues``): no
    released-shards / raw-sources / checkpoints ever enter a shared cache.
"""

from __future__ import annotations

import contextlib
import hashlib
import json
import os
import secrets
import shutil
import stat as stat_mod
import sys
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path
from typing import Any, Protocol

from aivo_runpod.storage_bindings import cache_prefix_issues

_ML_SRC = Path(__file__).resolve().parents[3] / "ml" / "src"
if str(_ML_SRC) not in sys.path:
    sys.path.insert(0, str(_ML_SRC))

from aivo_ml.acquisition.cache import sha256_file, verify_cache  # noqa: E402

SEALED_MANIFEST_SUFFIX = ".sealed.json"
SEALED_MANIFEST_KIND = "sealed-cache-manifest/1"
FILE_MODE = 0o444
DIR_MODE = 0o555


def _purge_partial(dest: Path) -> str | None:
    """Remove a partially-materialised cache entry, returning an issue string if
    any of it survives.

    Cache entries are deliberately frozen to 0o444. POSIX still unlinks them
    (removal needs the PARENT directory writable, not the file), but Windows
    refuses — so the previous `rmtree(..., ignore_errors=True)` left the partial
    behind AND said nothing, making "leaves no partial" a best effort rather
    than the guarantee the caller reports. Clear the bit first, and surface a
    failure in the receipt instead of swallowing it.
    """
    if not dest.exists():
        return None
    # The entry root is frozen too, and Windows refuses to remove a read-only
    # DIRECTORY — so clear the whole tree, deepest first, root included.
    # Directories need the EXECUTE bit back as well: without +x, POSIX cannot
    # descend into them and the rmtree below fails.
    for child in [*sorted(dest.rglob("*"), reverse=True), dest]:
        # Best effort per node; the rmtree below is the verdict.
        with contextlib.suppress(OSError):
            child.chmod(0o700 if child.is_dir() else 0o600)
    try:
        shutil.rmtree(dest)
    except OSError as exc:
        return f"cache-cleanup-failed:{type(exc).__name__}:{exc}"
    return None


class ObjectStore(Protocol):
    """Minimal authoritative-store surface the synchronizer needs."""

    def fetch_snapshot(self, snapshot_path: str, dest: Path) -> None: ...

    def identity(self) -> str: ...


@dataclass
class LocalDirObjectStore:
    """A local directory standing in for the approved object store (tests
    and offline verification). Same call surface as the real transport."""

    root: Path
    role: str = "serving-read"

    def fetch_snapshot(self, snapshot_path: str, dest: Path) -> None:
        source = self.root / snapshot_path.lstrip("/")
        if not source.is_dir():
            raise FileNotFoundError(f"object-store path missing: {snapshot_path}")
        shutil.copytree(source, dest, dirs_exist_ok=True)

    def identity(self) -> str:
        return f"local-dir:{self.role}"


class ObjectStoreUnavailable(RuntimeError):
    """No credentials / transport for the real store: BLOCKED_REAL_ENV."""


@dataclass
class S3ObjectStore:
    """The approved object-store transport (lazy boto3; serving identity).

    Requires the SERVING-read credentials
    (AIVO_MODEL_OBJECT_STORE_ACCESS_KEY / _SECRET_KEY) at call time — the
    training identity is a different principal and is never used here.
    """

    bucket: str
    endpoint_url: str

    def fetch_snapshot(self, snapshot_path: str, dest: Path) -> None:
        import os

        access = os.environ.get("AIVO_MODEL_OBJECT_STORE_ACCESS_KEY", "").strip()
        secret = os.environ.get("AIVO_MODEL_OBJECT_STORE_SECRET_KEY", "").strip()
        if not access or not secret:
            raise ObjectStoreUnavailable(
                "object-store serving credentials are not configured "
                "(AIVO_MODEL_OBJECT_STORE_ACCESS_KEY/_SECRET_KEY)"
            )
        try:
            import boto3  # lazy
        except ImportError as exc:
            raise ObjectStoreUnavailable("boto3 is not installed") from exc
        client = boto3.client(
            "s3",
            endpoint_url=self.endpoint_url,
            aws_access_key_id=access,
            aws_secret_access_key=secret,
        )
        paginator = client.get_paginator("list_objects_v2")
        prefix = snapshot_path.strip("/") + "/"
        found = False
        for page in paginator.paginate(Bucket=self.bucket, Prefix=prefix):
            for obj in page.get("Contents", []):
                found = True
                rel = obj["Key"][len(prefix) :]
                target = dest / rel
                target.parent.mkdir(parents=True, exist_ok=True)
                client.download_file(self.bucket, obj["Key"], str(target))
        if not found:
            raise FileNotFoundError(f"object-store prefix empty: {snapshot_path}")

    def identity(self) -> str:
        return f"s3:{self.bucket}"


def _now() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


# ── sealed, read-only cache entries ───────────────────────────────────


def sealed_manifest_path(root: Path) -> Path:
    """The seal lives BESIDE the entry (``<entry>.sealed.json``): inside it,
    ``verify_cache`` would rightly refuse it as an unmanifested stray."""
    root = Path(root)
    return root.parent / (root.name + SEALED_MANIFEST_SUFFIX)


def _sealed_entries(root: Path) -> list[dict[str, Any]]:
    entries: list[dict[str, Any]] = []
    for path in sorted(root.rglob("*")):
        rel = path.relative_to(root).as_posix()
        if path.is_symlink():
            raise ValueError(f"symlink-in-cache:{rel}")
        if path.is_file():
            entries.append({"path": rel, "size": path.stat().st_size, "sha256": sha256_file(path)})
    return entries


def _entries_digest(entries: list[dict[str, Any]]) -> str:
    canonical = json.dumps(entries, sort_keys=True, separators=(",", ":")).encode("utf-8")
    return hashlib.sha256(canonical).hexdigest()


def _chmod_tree(root: Path) -> None:
    for path in sorted(root.rglob("*"), reverse=True):
        if path.is_symlink():
            continue
        if path.is_file():
            os.chmod(path, FILE_MODE)
        elif path.is_dir():
            os.chmod(path, DIR_MODE)  # read-only cache dir (r-x)
    os.chmod(root, DIR_MODE)  # read-only cache dir (r-x)


def seal_cache_dir(path: Path) -> dict[str, Any]:
    """Freeze a cache entry (files 0444, dirs 0555) and record a sealed
    manifest of every file's (relative path, size, sha256) with a digest.
    Returns the manifest; ``manifestDigest`` is what a replica pins."""
    root = Path(path)
    if not root.is_dir():
        raise FileNotFoundError(f"cache-dir-missing:{root.name}")
    entries = _sealed_entries(root)
    manifest = {
        "kind": SEALED_MANIFEST_KIND,
        "sealedAt": _now(),
        "fileMode": oct(FILE_MODE),
        "dirMode": oct(DIR_MODE),
        "entries": entries,
        "manifestDigest": _entries_digest(entries),
    }
    manifest_path = sealed_manifest_path(root)
    manifest_path.write_text(
        json.dumps(manifest, indent=2, sort_keys=True) + "\n", encoding="utf-8"
    )
    os.chmod(manifest_path, FILE_MODE)
    _chmod_tree(root)
    return manifest


def verify_sealed_cache(path: Path, manifest_digest: str) -> dict[str, Any]:
    """Re-derive the sealed state from bytes and modes; ``outcome`` is
    ``ok`` only when the manifest digest matches the pin, every entry is
    byte-identical and still read-only, and nothing was added."""
    root = Path(path)
    issues: list[str] = []
    manifest_path = sealed_manifest_path(root)
    if manifest_path.is_symlink() or not manifest_path.is_file():
        return {
            "outcome": "failed",
            "issues": [f"sealed-manifest-missing:{manifest_path.name}"],
        }
    try:
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    except (json.JSONDecodeError, UnicodeDecodeError, OSError) as exc:
        return {"outcome": "failed", "issues": [f"sealed-manifest-unreadable:{type(exc).__name__}"]}
    if manifest.get("kind") != SEALED_MANIFEST_KIND:
        return {"outcome": "failed", "issues": ["sealed-manifest-kind-mismatch"]}
    recorded = manifest.get("entries") or []
    if _entries_digest(recorded) != manifest.get("manifestDigest"):
        issues.append("sealed-manifest-self-digest-mismatch: manifest rewritten")
    expected = (manifest_digest or "").removeprefix("sha256:")
    if manifest.get("manifestDigest") != expected:
        issues.append("sealed-manifest-digest-mismatch: not the pinned seal")
    try:
        actual = _sealed_entries(root)
    except ValueError as exc:
        return {"outcome": "failed", "issues": [*issues, str(exc)]}
    by_path = {e["path"]: e for e in actual}
    for entry in recorded:
        live = by_path.pop(entry["path"], None)
        if live is None:
            issues.append(f"sealed-file-missing:{entry['path']}")
            continue
        if live["size"] != entry["size"] or live["sha256"] != entry["sha256"]:
            issues.append(f"sealed-file-changed:{entry['path']}")
    for extra in sorted(by_path):
        issues.append(f"sealed-file-added:{extra}")
    for target in [root, *sorted(root.rglob("*"))]:
        if target.is_symlink():
            continue
        mode = stat_mod.S_IMODE(target.stat().st_mode)
        if mode & 0o222:  # any write bit on a file or a directory
            issues.append(f"sealed-mode-drift:{target.relative_to(root).as_posix() or '.'}")
    return {
        "outcome": "ok" if not issues else "failed",
        "issues": issues,
        "manifestDigest": manifest.get("manifestDigest"),
        "entries": len(recorded),
    }


def serving_uid_cannot_write(path: Path) -> dict[str, Any]:
    """Prove, as the CURRENT uid, that the sealed cache refuses a write.

    Running as root is ``not_applicable`` — uid 0 bypasses mode bits, so
    the proof is only meaningful as the serving uid (10001 in the image).
    Any write that SUCCEEDS is removed again and reported as ``failed``."""
    root = Path(path)
    uid = os.geteuid() if hasattr(os, "geteuid") else None
    if uid == 0:
        return {
            "outcome": "not_applicable",
            "uid": 0,
            "detail": "running as root: POSIX mode bits do not bind uid 0; rerun as the "
            "serving uid (the inference image runs as 10001)",
        }
    attempts: list[dict[str, Any]] = []
    probe = root / f".write-probe-{secrets.token_hex(4)}"
    try:
        with probe.open("wb") as handle:
            handle.write(b"x")
        attempts.append({"attempt": "create-file", "refused": False})
        with contextlib.suppress(OSError):
            os.chmod(root, 0o755)  # noqa: S103 — undo only to remove the stray probe
            probe.unlink()
            os.chmod(root, DIR_MODE)  # re-seal
    except PermissionError:
        attempts.append({"attempt": "create-file", "refused": True})
    except OSError as exc:
        attempts.append({"attempt": "create-file", "refused": True, "error": type(exc).__name__})
    target = next((p for p in sorted(root.rglob("*")) if p.is_file()), None)
    if target is not None:
        try:
            with target.open("ab") as handle:
                handle.write(b"")
            attempts.append({"attempt": "append-existing", "refused": False})
        except PermissionError:
            attempts.append({"attempt": "append-existing", "refused": True})
        except OSError as exc:
            attempts.append(
                {"attempt": "append-existing", "refused": True, "error": type(exc).__name__}
            )
    refused = bool(attempts) and all(a["refused"] for a in attempts)
    return {
        "outcome": "ok" if refused else "failed",
        "uid": uid,
        "attempts": attempts,
        "detail": "every write attempt was refused"
        if refused
        else "a write succeeded: the cache is not read-only to this uid",
    }


def sync_snapshot_to_cache(
    store: ObjectStore,
    snapshot_path: str,
    cache_volume: Path,
    expected_weights_digest: str,
    region: str,
) -> dict[str, Any]:
    """One controlled sync of one snapshot into one region's cache volume.

    Fetch → byte-level re-verification (every hash recomputed) → digest
    pin check → freeze read-only. Any failure leaves the cache entry
    ABSENT (a partial cache blocks readiness by construction) and the
    receipt records the refusal.
    """
    started = _now()
    dest = Path(cache_volume) / snapshot_path.strip("/").replace("/", "_")
    receipt: dict[str, Any] = {
        "kind": "cache-sync-receipt",
        "snapshotPath": snapshot_path,
        "cacheVolume": str(cache_volume),
        "region": region,
        "storeIdentity": store.identity(),
        "startedAt": started,
        "crossRegionSync": False,  # never assumed; one region per sync
    }
    refused = cache_prefix_issues(snapshot_path)
    if refused:
        # Private training data (released shards, raw sources), checkpoints
        # and receipts never enter a shared weights cache — refused before
        # a single byte is fetched.
        receipt.update(outcome="refused", issues=refused, finishedAt=_now())
        return receipt
    try:
        if dest.exists():
            stale = _purge_partial(dest)
            if stale:
                receipt.update(outcome="failed", issues=[stale], finishedAt=_now())
                return receipt
        store.fetch_snapshot(snapshot_path, dest)
        issues = verify_cache(dest)
        if issues:
            issues = [*issues[:10], *filter(None, [_purge_partial(dest)])]
            receipt.update(outcome="failed", issues=issues, finishedAt=_now())
            return receipt
        from aivo_ml.acquisition.cache import read_manifest

        actual = read_manifest(dest).get("digests", {}).get("weightsDigest")
        if actual != expected_weights_digest:
            receipt.update(
                outcome="failed",
                issues=[
                    f"weights-digest-mismatch:{actual}!={expected_weights_digest}",
                    *filter(None, [_purge_partial(dest)]),
                ],
                finishedAt=_now(),
            )
            return receipt
        sealed = seal_cache_dir(dest)  # freeze (0444/0555) + sealed manifest
        receipt.update(
            outcome="ok",
            weightsDigest=actual,
            cacheDir=str(dest),
            sealedManifestDigest=sealed["manifestDigest"],
            sealedEntries=len(sealed["entries"]),
            finishedAt=_now(),
        )
        return receipt
    except ObjectStoreUnavailable as exc:
        receipt.update(
            outcome="blocked_real_env",
            issues=[str(exc)],
            operatorCommand=(
                "export AIVO_MODEL_OBJECT_STORE_ACCESS_KEY=… "
                "AIVO_MODEL_OBJECT_STORE_SECRET_KEY=… && "
                f"python3 infra/runpod/scripts/sync_model_cache.py --snapshot {snapshot_path} "
                f"--cache-volume {cache_volume} --expected-digest {expected_weights_digest} "
                f"--region {region}"
            ),
            finishedAt=_now(),
        )
        return receipt
    except (FileNotFoundError, OSError) as exc:
        issues = [f"{type(exc).__name__}: {exc}", *filter(None, [_purge_partial(dest)])]
        receipt.update(outcome="failed", issues=issues, finishedAt=_now())
        return receipt


def verify_cache_entry(cache_dir: Path, expected_weights_digest: str) -> dict[str, Any]:
    """The replica-side pre-load revalidation (also the restore-path test):
    recompute every hash from bytes and check the digest pin."""
    issues = verify_cache(Path(cache_dir))
    result: dict[str, Any] = {"cacheDir": str(cache_dir), "issues": issues}
    if issues:
        result["outcome"] = "failed"
        return result
    from aivo_ml.acquisition.cache import read_manifest

    actual = read_manifest(Path(cache_dir)).get("digests", {}).get("weightsDigest")
    if actual != expected_weights_digest:
        result["outcome"] = "failed"
        result["issues"] = [f"weights-digest-mismatch:{actual}!={expected_weights_digest}"]
    else:
        result["outcome"] = "ok"
        result["weightsDigest"] = actual
    return result


def main(argv: list[str] | None = None) -> int:
    import argparse

    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="command", required=True)

    p = sub.add_parser("sync")
    p.add_argument("--snapshot", required=True)
    p.add_argument("--cache-volume", required=True)
    p.add_argument("--expected-digest", required=True)
    p.add_argument("--region", required=True)
    p.add_argument("--bucket", default="aivo-model-artifacts")
    p.add_argument("--endpoint-url", default="")
    p.add_argument("--local-store-root", help="test/offline: local dir as the store")

    p = sub.add_parser("verify")
    p.add_argument("--cache-dir", required=True)
    p.add_argument("--expected-digest", required=True)
    p.add_argument("--sealed-manifest-digest", help="also verify the sealed manifest + modes")

    p = sub.add_parser("write-self-test", help="prove this uid cannot write the sealed cache")
    p.add_argument("--cache-dir", required=True)

    args = parser.parse_args(argv)
    if args.command == "write-self-test":
        result = serving_uid_cannot_write(Path(args.cache_dir))
        print(json.dumps(result, indent=2, sort_keys=True))
        return 0 if result["outcome"] in ("ok", "not_applicable") else 1
    if args.command == "verify":
        result = verify_cache_entry(Path(args.cache_dir), args.expected_digest)
        if args.sealed_manifest_digest:
            sealed = verify_sealed_cache(Path(args.cache_dir), args.sealed_manifest_digest)
            result["sealed"] = sealed
            if sealed["outcome"] != "ok":
                result["outcome"] = "failed"
                result["issues"] = [*result.get("issues", []), *sealed["issues"]]
        print(json.dumps(result, indent=2, sort_keys=True))
        return 0 if result["outcome"] == "ok" else 1

    store: ObjectStore
    if args.local_store_root:
        store = LocalDirObjectStore(Path(args.local_store_root))
    else:
        store = S3ObjectStore(bucket=args.bucket, endpoint_url=args.endpoint_url or None)  # type: ignore[arg-type]
    receipt = sync_snapshot_to_cache(
        store, args.snapshot, Path(args.cache_volume), args.expected_digest, args.region
    )
    print(json.dumps(receipt, indent=2, sort_keys=True))
    return 0 if receipt["outcome"] == "ok" else 1


if __name__ == "__main__":
    raise SystemExit(main())
