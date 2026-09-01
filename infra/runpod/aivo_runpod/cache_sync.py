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
"""

from __future__ import annotations

import contextlib
import json
import shutil
import sys
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path
from typing import Any, Protocol

_ML_SRC = Path(__file__).resolve().parents[3] / "ml" / "src"
if str(_ML_SRC) not in sys.path:
    sys.path.insert(0, str(_ML_SRC))

from aivo_ml.acquisition.cache import freeze_snapshot, verify_cache  # noqa: E402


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
        freeze_snapshot(dest)
        receipt.update(outcome="ok", weightsDigest=actual, cacheDir=str(dest), finishedAt=_now())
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

    args = parser.parse_args(argv)
    if args.command == "verify":
        result = verify_cache_entry(Path(args.cache_dir), args.expected_digest)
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
