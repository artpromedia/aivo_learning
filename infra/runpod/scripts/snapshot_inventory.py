#!/usr/bin/env python3
"""Read-only inventory of signed base snapshots in the authoritative object store.

Compares every object under ``snapshots/<candidateId>/<revision>/`` (the
governed base-snapshots layout every deployment template pins) against the
committed, signed ``00-snapshot.json`` file manifest: presence, byte size and
(for files up to ``--hash-limit-bytes``, or all files with ``--hash-all``) the
sha256 of downloaded bytes. Uses the inference read-only principal only. The
``acquisition_manifest.json`` sidecar that the serving startup verifier
requires must also be present, byte-identical to the one rebuilt from the
signed document (``snapshot_publish.py`` publishes it).

The snapshot document's own signature and its approval ladder are verified
against the keyring (``AIVO_TRAINING_RECEIPT_KEY_V<N>``) BEFORE its manifest
is trusted; an unsigned, tampered or unverifiable document never reports
``VERIFIED`` — without a keyring the strongest outcome is the size/hash
inventory with ``approvalVerified=false``.

Exit 0: every snapshot VERIFIED (signed ladder verified, sizes and every hash match).
Exit 3: present but not fully verified (size-only shards, or ladder unverifiable).
Exit 2: refused, missing objects, mismatches, rejected signatures, or credentials absent.

Never writes to the store, never prints credentials, never starts a Pod.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import sys
import tempfile
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
sys.path.insert(0, str(ROOT / "ml" / "src"))

from aivo_ml.acquisition.approvals import verify_ladder  # noqa: E402
from aivo_ml.acquisition.cache import (  # noqa: E402
    MANIFEST_FILENAME,
    build_manifest,
    manifest_digest,
)
from aivo_ml.receipts import SigningKeyring, keyring_from_env  # noqa: E402
from aivo_runpod.storage import PRINCIPAL_CREDENTIAL_ENV  # noqa: E402

PRINCIPAL = "aivo-model-inference-ro"
DEFAULT_HASH_LIMIT = 8 * 1024 * 1024
HOST_RE = re.compile(r"s3api-([a-z0-9-]+)\.runpod\.io")
CANDIDATE_RE = r"[a-z0-9][a-z0-9._-]*"


class InventoryRefused(ValueError):
    pass


def load_snapshot(path: Path, keyring: SigningKeyring | None = None) -> dict[str, Any]:
    document = json.loads(path.read_text(encoding="utf-8"))
    ladder = verify_ladder(document, keyring)
    if ladder.rejected or ladder.structural_issues:
        raise InventoryRefused(
            f"snapshot-document-rejected:{path.name}:" + ";".join(ladder.issues[:5])
        )
    model_ref = document.get("modelRef", "")
    revision = document.get("immutableRevision", "")
    candidate = document.get("candidateId", "")
    manifest = document.get("fileManifest")
    if (
        not isinstance(model_ref, str)
        or not model_ref.startswith("hf:")
        or not re.fullmatch(r"[0-9a-f]{40}", str(revision))
        or not re.fullmatch(CANDIDATE_RE, str(candidate))
        or not isinstance(manifest, list)
        or not manifest
    ):
        raise InventoryRefused(f"snapshot-document-invalid:{path.name}")
    for entry in manifest:
        if (
            not isinstance(entry, dict)
            or not isinstance(entry.get("path"), str)
            or type(entry.get("byteSize")) is not int
            or not re.fullmatch(r"[0-9a-f]{64}", str(entry.get("sha256")))
        ):
            raise InventoryRefused(f"snapshot-manifest-entry-invalid:{path.name}")
    sidecar = reproduce_sidecar_manifest(document)
    if document.get("fileManifestDigest") is not None and sidecar is None:
        raise InventoryRefused(f"snapshot-sidecar-manifest-unreproducible:{path.name}")
    resolved = path.resolve()
    return {
        "document": str(resolved.relative_to(ROOT) if resolved.is_relative_to(ROOT) else resolved),
        "snapshotId": document.get("snapshotId"),
        "modelRef": model_ref,
        "candidateId": candidate,
        "prefix": f"snapshots/{candidate}/{revision}/",
        "weightsDigest": document.get("weightsDigest"),
        "approvalVerified": ladder.signature_verifiable and not ladder.signature_issues,
        "approvalState": ladder.verified_state if ladder.signature_verifiable else None,
        "approvalIssues": ladder.signature_issues[:10],
        "manifest": {e["path"]: e for e in manifest},
        "sidecarManifest": sidecar,
    }


def reproduce_sidecar_manifest(document: dict[str, Any]) -> bytes | None:
    """The serving-side ``acquisition_manifest.json`` rebuilt from the signed
    snapshot document — or ``None`` when the document cannot reproduce its own
    signed ``fileManifestDigest``. The startup verifier refuses a snapshot dir
    without this sidecar, and pins its digest, so only these bytes qualify."""
    fields = ("provider", "immutableRevision", "capturedAt", "policyDigest", "fileManifestDigest")
    if not all(isinstance(document.get(f), str) and document[f] for f in fields):
        return None
    manifest = build_manifest(
        files=document["fileManifest"],
        provider=document["provider"],
        revision=document["immutableRevision"],
        retrieved_at=document["capturedAt"],
        policy_digest=document["policyDigest"],
    )
    if manifest_digest(manifest) != document["fileManifestDigest"]:
        return None
    return (json.dumps(manifest, indent=2, sort_keys=True) + "\n").encode("utf-8")


def client(host: str):
    match = HOST_RE.fullmatch(host)
    if not match:
        raise InventoryRefused("object-store-host-must-be-runpod-s3api")
    names = PRINCIPAL_CREDENTIAL_ENV[PRINCIPAL]
    credentials = [os.environ.get(name, "").strip() for name in names]
    if not all(credentials):
        raise InventoryRefused("inference-object-store-credentials-not-configured")
    import boto3
    from botocore.config import Config

    return boto3.client(
        "s3",
        endpoint_url="https://" + host,
        region_name=match.group(1),
        aws_access_key_id=credentials[0],
        aws_secret_access_key=credentials[1],
        config=Config(
            signature_version="s3v4",
            s3={"addressing_style": "path"},
            connect_timeout=15,
            read_timeout=120,
            retries={"mode": "standard", "total_max_attempts": 3},
            user_agent_extra="aivo-snapshot-inventory/1",
        ),
    )


def list_objects(s3, bucket: str, prefix: str) -> dict[str, int]:
    found: dict[str, int] = {}
    token = None
    while True:
        kwargs = {"Bucket": bucket, "Prefix": prefix, "MaxKeys": 1000}
        if token:
            kwargs["ContinuationToken"] = token
        page = s3.list_objects_v2(**kwargs)
        for obj in page.get("Contents", []):
            found[obj["Key"][len(prefix) :]] = int(obj["Size"])
        if not page.get("IsTruncated"):
            return found
        token = page.get("NextContinuationToken")


def download_sha256(s3, bucket: str, key: str, destination: Path) -> str:
    # Managed downloads retry interrupted ranged reads; get_object body reads do not.
    s3.download_file(bucket, key, str(destination))
    with destination.open("rb") as handle:
        return hashlib.file_digest(handle, "sha256").hexdigest()


def sha256_object(s3, bucket: str, key: str) -> str:
    with tempfile.TemporaryDirectory(prefix="aivo-snapshot-inventory-") as directory:
        return download_sha256(s3, bucket, key, Path(directory) / "object.part")


def inventory(
    s3, bucket: str, snapshot: dict[str, Any], hash_limit: int, hash_all: bool
) -> dict[str, Any]:
    objects = list_objects(s3, bucket, snapshot["prefix"])
    manifest = snapshot["manifest"]
    issues: list[str] = []
    hashed = size_only = 0
    total = 0
    for rel, expected in manifest.items():
        total += expected["byteSize"]
        if rel not in objects:
            issues.append(f"missing:{rel}")
            continue
        if objects[rel] != expected["byteSize"]:
            issues.append(f"size-mismatch:{rel}:{objects[rel]}!={expected['byteSize']}")
            continue
        if hash_all or expected["byteSize"] <= hash_limit:
            actual = sha256_object(s3, bucket, snapshot["prefix"] + rel)
            if actual != expected["sha256"]:
                issues.append(f"sha256-mismatch:{rel}")
            else:
                hashed += 1
        else:
            size_only += 1
    sidecar = snapshot.get("sidecarManifest")
    if sidecar is not None:
        if MANIFEST_FILENAME not in objects:
            issues.append(f"missing-sidecar:{MANIFEST_FILENAME}")
        elif (
            objects[MANIFEST_FILENAME] != len(sidecar)
            or sha256_object(s3, bucket, snapshot["prefix"] + MANIFEST_FILENAME)
            != hashlib.sha256(sidecar).hexdigest()
        ):
            issues.append(f"sidecar-mismatch:{MANIFEST_FILENAME}")
    expected = set(manifest) | ({MANIFEST_FILENAME} if sidecar is not None else set())
    extra = sorted(set(objects) - expected)
    sealed = [e for e in extra if e.endswith(".sealed.json")]
    unexpected = [e for e in extra if e not in sealed]
    if unexpected:
        issues.append(f"unexpected-objects:{len(unexpected)}")
    if issues:
        status = "MISMATCH"
    elif size_only or not snapshot["approvalVerified"]:
        status = "PRESENT_NOT_FULLY_VERIFIED"
    else:
        status = "VERIFIED_FROM_DOWNLOADED_BYTES"
    return {
        "snapshotId": snapshot["snapshotId"],
        "modelRef": snapshot["modelRef"],
        "document": snapshot["document"],
        "prefix": snapshot["prefix"],
        "weightsDigest": snapshot["weightsDigest"],
        "approvalVerified": snapshot["approvalVerified"],
        "approvalState": snapshot["approvalState"],
        "approvalIssues": snapshot["approvalIssues"],
        "status": status,
        "manifestFiles": len(manifest),
        "manifestBytes": total,
        "objectsListed": len(objects),
        "hashVerified": hashed,
        "sizeMatchedOnly": size_only,
        "sealedManifests": sealed,
        "unexpectedObjects": unexpected[:20],
        "issues": issues[:50],
    }


def provider_error_label(exc: Exception) -> str:
    response = getattr(exc, "response", None)
    if isinstance(response, dict):
        error = response.get("Error")
        if isinstance(error, dict):
            code = error.get("Code")
            if isinstance(code, str) and re.fullmatch(r"[A-Za-z0-9._-]{1,64}", code):
                return f"{type(exc).__name__}:{code}"
    return type(exc).__name__


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--snapshot", action="append", required=True, type=Path)
    parser.add_argument("--bucket", required=True)
    parser.add_argument("--endpoint-host", required=True)
    parser.add_argument("--hash-limit-bytes", type=int, default=DEFAULT_HASH_LIMIT)
    parser.add_argument("--hash-all", action="store_true")
    parser.add_argument("--out", type=Path)
    args = parser.parse_args(argv)
    report: dict[str, Any] = {
        "kind": "aivo.snapshot-inventory/1",
        "principal": PRINCIPAL,
        "bucket": args.bucket,
        "readOnly": True,
        "podStarted": False,
        "servingAuthorized": False,
        "snapshots": [],
    }
    try:
        if not re.fullmatch(r"[a-z0-9]{6,32}", args.bucket):
            raise InventoryRefused("bucket-id-invalid")
        keyring = keyring_from_env()
        report["keyringConfigured"] = keyring is not None
        snapshots = [load_snapshot(p, keyring) for p in args.snapshot]
        s3 = client(args.endpoint_host)
        for snapshot in snapshots:
            report["snapshots"].append(
                inventory(s3, args.bucket, snapshot, args.hash_limit_bytes, args.hash_all)
            )
        statuses = {s["status"] for s in report["snapshots"]}
        if "MISMATCH" in statuses:
            report["status"], code = "MISMATCH", 2
        elif "PRESENT_NOT_FULLY_VERIFIED" in statuses:
            report["status"], code = "PRESENT_NOT_FULLY_VERIFIED", 3
        else:
            report["status"], code = "VERIFIED", 0
    except InventoryRefused as exc:
        report["status"], report["issue"], code = "REFUSED", str(exc), 2
    except Exception as exc:  # provider/transport failure is never a pass
        report["status"], report["issue"], code = "UNAVAILABLE", provider_error_label(exc), 2
    text = json.dumps(report, indent=2, sort_keys=True)
    print(text)
    if args.out:
        args.out.write_text(text + "\n", encoding="utf-8")
    return code


if __name__ == "__main__":
    raise SystemExit(main())
