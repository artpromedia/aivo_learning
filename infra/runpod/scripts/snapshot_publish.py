#!/usr/bin/env python3
"""Publish an already-acquired base snapshot into the governed snapshot layout.

The acquisition service landed the upstream files under the volume's
Hugging Face cache (``model-cache/models/huggingface/<repo>/<revision>/``),
which is outside the governed object layout and is refused by the weights
cache. This copies ONLY the files listed in the signed ``00-snapshot.json``
manifest into ``snapshots/<candidateId>/<revision>/`` (the ``base-snapshots``
object class), using the TRAINING (read-write) principal:

* the snapshot document's signature and approval ladder are verified first
  (same loader as ``snapshot_inventory.py``); no keyring means no publish;
* every source file is downloaded and its sha256 compared against the signed
  manifest BEFORE it is uploaded — unverified bytes never enter the governed
  prefix;
* an existing destination object of the expected size is left for the
  read-only inventory to hash; one of a different size refuses unless
  ``--replace``;
* acquisition-side extras (``acquisition_manifest.json``, ``sbom.json``) are
  never copied from the source. The serving-side ``acquisition_manifest.json``
  the startup verifier requires is instead REBUILT from the signed snapshot
  document, and is published only when its digest reproduces the signed
  ``fileManifestDigest``. ``sbom.json`` is not published.

Without ``--apply`` nothing is written: the plan is reported from listings.
No Pod, no GPU, no serving authorization. Exit 0 on success, 2 on refusal.
"""

from __future__ import annotations

import argparse
import hashlib
import importlib.util
import json
import os
import re
import sys
import tempfile
from pathlib import Path
from typing import Any

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))

from aivo_runpod.storage import PRINCIPAL_CREDENTIAL_ENV  # noqa: E402

_spec = importlib.util.spec_from_file_location("snapshot_inventory", HERE / "snapshot_inventory.py")
inventory = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(inventory)

PRINCIPAL = "aivo-model-training-rw"
SOURCE_ROOT = "model-cache/models/huggingface/"
SIDECAR = inventory.MANIFEST_FILENAME


class PublishRefused(ValueError):
    pass


def client(host: str):
    match = inventory.HOST_RE.fullmatch(host)
    if not match:
        raise PublishRefused("object-store-host-must-be-runpod-s3api")
    credentials = [os.environ.get(n, "").strip() for n in PRINCIPAL_CREDENTIAL_ENV[PRINCIPAL]]
    if not all(credentials):
        raise PublishRefused("training-object-store-credentials-not-configured")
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
            s3={"addressing_style": "path", "payload_signing_enabled": True},
            connect_timeout=15,
            read_timeout=120,
            retries={"mode": "standard", "total_max_attempts": 5},
            user_agent_extra="aivo-snapshot-publish/1",
        ),
    )


def source_prefix(snapshot: dict[str, Any]) -> str:
    repo = snapshot["modelRef"].removeprefix("hf:")
    revision = snapshot["prefix"].rstrip("/").rsplit("/", 1)[1]
    if not re.fullmatch(r"[A-Za-z0-9._-]+/[A-Za-z0-9._-]+", repo):
        raise PublishRefused("model-ref-not-an-hf-repo")
    return f"{SOURCE_ROOT}{repo}/{revision}/"


def download_verified(s3, bucket: str, key: str, expected: dict[str, Any], dest: Path) -> None:
    digest = inventory.download_sha256(s3, bucket, key, dest)
    if dest.stat().st_size != expected["byteSize"] or digest != expected["sha256"]:
        raise PublishRefused(f"source-does-not-match-signed-manifest:{key.rsplit('/', 1)[1]}")


def publish(
    s3, bucket: str, snapshot: dict[str, Any], *, apply: bool, replace: bool, workdir: Path
) -> dict[str, Any]:
    src = source_prefix(snapshot)
    dst = snapshot["prefix"]
    sidecar = snapshot.get("sidecarManifest")
    if sidecar is None:
        raise PublishRefused("snapshot-document-cannot-reproduce-sidecar-manifest")
    sources = inventory.list_objects(s3, bucket, src)
    targets = inventory.list_objects(s3, bucket, dst)
    manifest = snapshot["manifest"]
    missing = sorted(rel for rel in manifest if rel not in sources)
    wrong = sorted(
        rel for rel in manifest if rel in sources and sources[rel] != manifest[rel]["byteSize"]
    )
    if missing or wrong:
        raise PublishRefused(
            f"source-incomplete:missing={len(missing)}:size-mismatch={len(wrong)}:"
            + ",".join((missing + wrong)[:5])
        )
    unexpected = sorted(set(targets) - set(manifest) - {SIDECAR})
    if unexpected:
        raise PublishRefused(f"destination-has-unexpected-objects:{len(unexpected)}")
    plan: dict[str, str] = {}
    for rel, entry in manifest.items():
        if rel not in targets:
            plan[rel] = "copy"
        elif targets[rel] == entry["byteSize"]:
            plan[rel] = "present"
        elif replace:
            plan[rel] = "replace"
        else:
            raise PublishRefused(f"destination-differs-refusing-without-replace:{rel}")
    # Same-size is not enough for a small JSON file: compare the exact bytes.
    if SIDECAR not in targets:
        sidecar_action = "copy"
    elif (
        targets[SIDECAR] == len(sidecar)
        and inventory.sha256_object(s3, bucket, dst + SIDECAR)
        == hashlib.sha256(sidecar).hexdigest()
    ):
        sidecar_action = "present"
    elif replace:
        sidecar_action = "replace"
    else:
        raise PublishRefused(f"destination-differs-refusing-without-replace:{SIDECAR}")
    copied = 0
    if apply:
        for rel, action in sorted(plan.items()):
            if action == "present":
                continue
            local = workdir / "object.part"
            try:
                download_verified(s3, bucket, src + rel, manifest[rel], local)
                s3.upload_file(str(local), bucket, dst + rel)
            finally:
                local.unlink(missing_ok=True)
            after = inventory.list_objects(s3, bucket, dst + rel)
            if after.get("") != manifest[rel]["byteSize"]:
                raise PublishRefused(f"post-upload-size-mismatch:{rel}")
            copied += 1
        # The sidecar goes last: a snapshot dir only verifies once every
        # manifested file is in place.
        if sidecar_action != "present":
            local = workdir / "sidecar.part"
            try:
                local.write_bytes(sidecar)
                s3.upload_file(str(local), bucket, dst + SIDECAR)
            finally:
                local.unlink(missing_ok=True)
            if inventory.list_objects(s3, bucket, dst + SIDECAR).get("") != len(sidecar):
                raise PublishRefused(f"post-upload-size-mismatch:{SIDECAR}")
    return {
        "snapshotId": snapshot["snapshotId"],
        "candidateId": snapshot["candidateId"],
        "source": src,
        "destination": dst,
        "manifestFiles": len(manifest),
        "manifestBytes": sum(e["byteSize"] for e in manifest.values()),
        "toCopy": sum(1 for a in plan.values() if a != "present"),
        "alreadyPresent": sum(1 for a in plan.values() if a == "present"),
        "copiedVerified": copied,
        "sidecarManifest": sidecar_action,
        "applied": apply,
    }


def provider_issue(exc: Exception) -> str:
    """Exception class plus a validated provider error code — never a message."""
    response = getattr(exc, "response", None)
    error = response.get("Error") if isinstance(response, dict) else None
    code = error.get("Code") if isinstance(error, dict) else None
    if isinstance(code, str) and re.fullmatch(r"[A-Za-z0-9]{1,64}", code):
        return f"{type(exc).__name__}:{code}"
    return type(exc).__name__


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--snapshot", action="append", required=True, type=Path)
    parser.add_argument("--bucket", required=True)
    parser.add_argument("--endpoint-host", required=True)
    parser.add_argument("--apply", action="store_true")
    parser.add_argument("--replace", action="store_true")
    parser.add_argument("--out", type=Path)
    args = parser.parse_args(argv)
    report: dict[str, Any] = {
        "kind": "aivo.snapshot-publish/1",
        "principal": PRINCIPAL,
        "bucket": args.bucket,
        "applied": args.apply,
        "podStarted": False,
        "servingAuthorized": False,
        "snapshots": [],
    }
    try:
        if not re.fullmatch(r"[a-z0-9]{6,32}", args.bucket):
            raise PublishRefused("bucket-id-invalid")
        keyring = inventory.keyring_from_env()
        if keyring is None:
            raise PublishRefused("keyring-required-to-trust-signed-manifest")
        snapshots = [inventory.load_snapshot(p, keyring) for p in args.snapshot]
        for snapshot in snapshots:
            if not snapshot["approvalVerified"]:
                raise PublishRefused(f"approval-ladder-unverified:{snapshot['snapshotId']}")
        s3 = client(args.endpoint_host)
        with tempfile.TemporaryDirectory(prefix="aivo-snapshot-publish-") as tmp:
            for snapshot in snapshots:
                report["snapshots"].append(
                    publish(
                        s3,
                        args.bucket,
                        snapshot,
                        apply=args.apply,
                        replace=args.replace,
                        workdir=Path(tmp),
                    )
                )
        report["status"], code = ("PUBLISHED" if args.apply else "PLANNED"), 0
    except (PublishRefused, inventory.InventoryRefused) as exc:
        report["status"], report["issue"], code = "REFUSED", str(exc), 2
    except Exception as exc:  # provider/transport failure is never a pass
        report["status"], code = "UNAVAILABLE", 2
        report["issue"] = provider_issue(exc)
    text = json.dumps(report, indent=2, sort_keys=True)
    print(text)
    if args.out:
        args.out.write_text(text + "\n", encoding="utf-8")
    return code


if __name__ == "__main__":
    raise SystemExit(main())
