"""Bundle ⇄ authoritative object store ⇄ serving cache (CC-35).

The immutable object store is authoritative; a serving cache is only ever
a verified copy of it. This module speaks the CC-02/03 content-addressed
key layout (``export-bundles/{model_id}/{version}/{sha256}/{filename}``)
through the same ``put/get/exists/identity`` surface the adapter-training
uploader uses, so the local-directory store the tests use and the real
transport are interchangeable — and a real transport without the
principal's credentials is ``BLOCKED_REAL_ENV`` in the record, never a
pass.

Round trip, both directions fail closed:

* :func:`upload_bundle` — every file keyed by ITS OWN sha256 (the store
  refuses a key whose digest does not match the bytes and a write-once
  violation), then a ``bundle.locator.json`` describing exactly which
  objects make the bundle;
* :func:`sync_bundle_to_cache` — fetch every object of the locator into a
  staging directory, run the SAME byte-level verifier as before upload
  with the bundle digest PINNED, and only then move the tree into the
  cache and freeze it read-only. A tampered, incomplete or drifted copy
  is purged — a partial cache entry never exists to be served.
"""

from __future__ import annotations

import contextlib
import json
import shutil
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path
from typing import Any, Protocol

from aivo_ml.acquisition.cache import freeze_snapshot
from aivo_ml.bundle.verify import (
    BUNDLE_MANIFEST,
    BUNDLE_SIGNATURE,
    BundleVerification,
    RevocationList,
    file_sha256_hex,
    verify_bundle_dir,
)
from aivo_ml.receipts import SigningKeyring

LOCATOR_KIND = "bundle-locator/1"
LOCATOR_FILENAME = "bundle.locator.json"
OBJECT_KEY_PREFIX = "export-bundles"


class ArtifactStoreLike(Protocol):
    """The CC-02/03 store surface (``aivo_runpod.storage.ArtifactObjectStore``)."""

    def put(self, key: str, source: Path) -> dict[str, Any]: ...

    def get(self, key: str, dest: Path) -> dict[str, Any]: ...

    def exists(self, key: str) -> bool: ...

    def identity(self) -> str: ...


def _now() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def bundle_object_key(model_id: str, model_version: str, sha256_hex: str, filename: str) -> str:
    return f"{OBJECT_KEY_PREFIX}/{model_id}/{model_version}/{sha256_hex}/{filename}"


@dataclass(frozen=True)
class BundleLocator:
    """Which objects, under which keys, make one bundle."""

    model_id: str
    model_version: str
    bundle_digest: str
    objects: tuple[tuple[str, str], ...]  # (relative path, object key)
    store_identity: str

    def to_dict(self) -> dict[str, Any]:
        return {
            "kind": LOCATOR_KIND,
            "modelId": self.model_id,
            "modelVersion": self.model_version,
            "bundleDigest": self.bundle_digest,
            "storeIdentity": self.store_identity,
            "objects": [{"path": rel, "key": key} for rel, key in self.objects],
        }

    @classmethod
    def from_dict(cls, raw: dict[str, Any]) -> BundleLocator:
        if raw.get("kind") != LOCATOR_KIND:
            raise ValueError(f"not a bundle locator: {raw.get('kind')!r}")
        objects = tuple(
            (str(o["path"]), str(o["key"])) for o in raw.get("objects") or [] if isinstance(o, dict)
        )
        return cls(
            model_id=str(raw.get("modelId") or ""),
            model_version=str(raw.get("modelVersion") or ""),
            bundle_digest=str(raw.get("bundleDigest") or ""),
            objects=objects,
            store_identity=str(raw.get("storeIdentity") or ""),
        )


def bundle_object_keys(bundle_dir: Path) -> list[tuple[str, str, Path]]:
    """``(relative path, object key, file)`` for every file of a bundle —
    the manifest rows plus the two sidecars, each keyed by its own bytes."""
    root = Path(bundle_dir)
    manifest = json.loads((root / BUNDLE_MANIFEST).read_text(encoding="utf-8"))
    model_id = str(manifest["modelId"])
    version = str(manifest["modelVersion"])
    rows: list[tuple[str, str, Path]] = []
    for rel in sorted(manifest.get("files") or {}):
        path = root / rel
        rows.append((rel, bundle_object_key(model_id, version, file_sha256_hex(path), rel), path))
    for sidecar in (BUNDLE_MANIFEST, BUNDLE_SIGNATURE):
        path = root / sidecar
        if path.is_file():
            rows.append(
                (
                    sidecar,
                    bundle_object_key(model_id, version, file_sha256_hex(path), sidecar),
                    path,
                )
            )
    return rows


def upload_bundle(store: ArtifactStoreLike, bundle_dir: Path) -> dict[str, Any]:
    """Put every bundle object through the immutable store. Returns the
    record (``status`` PASS / FAIL / BLOCKED_REAL_ENV) with the locator on
    success. The bundle is verified from bytes FIRST — an unverifiable
    bundle is never uploaded (a blocked signature is allowed through with
    the block recorded; a FAIL is not)."""
    root = Path(bundle_dir)
    pre = verify_bundle_dir(root, require_signature=False)
    record: dict[str, Any] = {
        "kind": "bundle-upload-record/1",
        "store": store.identity(),
        "bundleDir": str(root),
        "startedAt": _now(),
        "preUploadVerification": pre.to_dict(),
        "objects": [],
    }
    if pre.issues:
        record.update(status="FAIL", reason="pre-upload-verification-failed", finishedAt=_now())
        return record
    assert pre.manifest is not None
    status = "PASS"
    objects: list[tuple[str, str]] = []
    for rel, key, path in bundle_object_keys(root):
        try:
            result = store.put(key, path)
        except Exception as exc:
            name = type(exc).__name__
            if name == "ObjectStoreUnavailable":
                record["objects"].append(
                    {
                        "path": rel,
                        "key": key,
                        "status": "BLOCKED_REAL_ENV",
                        "reason": str(exc)[:200],
                    }
                )
                if status != "FAIL":
                    status = "BLOCKED_REAL_ENV"
            else:
                record["objects"].append(
                    {
                        "path": rel,
                        "key": key,
                        "status": "FAIL",
                        "reason": f"{name}: {str(exc)[:200]}",
                    }
                )
                status = "FAIL"
            continue
        record["objects"].append(
            {
                "path": rel,
                "key": key,
                "status": "PASS",
                "outcome": result.get("outcome"),
                "sha256": result.get("sha256"),
            }
        )
        objects.append((rel, key))
    record["status"] = status
    record["finishedAt"] = _now()
    if status == "PASS":
        locator = BundleLocator(
            model_id=str(pre.manifest["modelId"]),
            model_version=str(pre.manifest["modelVersion"]),
            bundle_digest=str(pre.bundle_digest),
            objects=tuple(objects),
            store_identity=store.identity(),
        )
        record["locator"] = locator.to_dict()
    elif status == "BLOCKED_REAL_ENV":
        record["operatorCommand"] = (
            "export AIVO_TRAINING_OBJECT_STORE_ACCESS_KEY=… AIVO_TRAINING_OBJECT_STORE_SECRET_KEY=… "
            f"&& python ml/scripts/export_bundle.py sync --bundle {root} --bucket <bucket> "
            "--endpoint-url <url> --cache-dir <cache>"
        )
    return record


def _purge(path: Path) -> None:
    if not path.exists():
        return
    for child in [*sorted(path.rglob("*"), reverse=True), path]:
        with contextlib.suppress(OSError):
            child.chmod(0o700 if child.is_dir() else 0o600)
    shutil.rmtree(path, ignore_errors=True)


def sync_bundle_to_cache(
    store: ArtifactStoreLike,
    locator: BundleLocator,
    cache_dir: Path,
    *,
    keyring: SigningKeyring | None = None,
    revocations: RevocationList | None = None,
    require_signature: bool = True,
) -> dict[str, Any]:
    """Fetch → verify from bytes with the bundle digest PINNED → freeze.

    ``cache_dir`` is the final entry path (absent before the call, or a
    previous entry that is purged first — an entry is never updated in
    place). Any failure leaves it ABSENT and the receipt says why."""
    dest = Path(cache_dir)
    staging = dest.parent / f".{dest.name}.sync-staging"
    receipt: dict[str, Any] = {
        "kind": "bundle-cache-sync-receipt/1",
        "store": store.identity(),
        "cacheDir": str(dest),
        "bundleDigest": locator.bundle_digest,
        "startedAt": _now(),
        "objects": [],
    }
    _purge(staging)
    if dest.exists():
        _purge(dest)
    staging.mkdir(parents=True)
    try:
        for rel, key in locator.objects:
            target = staging / rel
            if not str(target.resolve()).startswith(str(staging.resolve())):
                raise ValueError(f"unsafe-object-path:{rel}")
            result = store.get(key, target)
            receipt["objects"].append({"path": rel, "key": key, "sha256": result.get("sha256")})
    except Exception as exc:
        name = type(exc).__name__
        _purge(staging)
        receipt.update(
            outcome="blocked_real_env" if name == "ObjectStoreUnavailable" else "failed",
            issues=[f"{name}: {str(exc)[:200]}"],
            finishedAt=_now(),
        )
        return receipt
    verification: BundleVerification = verify_bundle_dir(
        staging,
        keyring=keyring,
        expected_bundle_digest=locator.bundle_digest,
        revocations=revocations,
        require_signature=require_signature,
    )
    receipt["postSyncVerification"] = verification.to_dict()
    if verification.issues:
        _purge(staging)
        receipt.update(outcome="failed", issues=list(verification.issues), finishedAt=_now())
        return receipt
    staging.replace(dest)
    freeze_snapshot(dest)
    receipt.update(
        outcome="ok" if not verification.blocked else "blocked_real_env",
        issues=list(verification.blocked),
        finishedAt=_now(),
    )
    return receipt


def verify_cache_entry(
    cache_dir: Path,
    expected_bundle_digest: str,
    *,
    keyring: SigningKeyring | None = None,
    revocations: RevocationList | None = None,
) -> BundleVerification:
    """The replica-side pre-load revalidation (also the restore-path test)."""
    return verify_bundle_dir(
        Path(cache_dir),
        keyring=keyring,
        expected_bundle_digest=expected_bundle_digest,
        revocations=revocations,
    )


def write_locator(path: Path, locator: BundleLocator) -> None:
    Path(path).write_text(
        json.dumps(locator.to_dict(), indent=2, sort_keys=True) + "\n", encoding="utf-8"
    )


def read_locator(path: Path) -> BundleLocator:
    return BundleLocator.from_dict(json.loads(Path(path).read_text(encoding="utf-8")))


__all__ = [
    "LOCATOR_FILENAME",
    "LOCATOR_KIND",
    "OBJECT_KEY_PREFIX",
    "ArtifactStoreLike",
    "BundleLocator",
    "bundle_object_key",
    "bundle_object_keys",
    "read_locator",
    "sync_bundle_to_cache",
    "upload_bundle",
    "verify_cache_entry",
    "write_locator",
]
