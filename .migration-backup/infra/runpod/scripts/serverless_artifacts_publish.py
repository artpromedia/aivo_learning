#!/usr/bin/env python3
"""Publish the per-model Serverless volume artifacts to the authoritative store.

Uploads ``<built>/<model>/{release-target.json,snapshot.approved.json}`` to
``aivo-serverless/<model>/`` in the RunPod volume bucket using the TRAINING
(read-write) principal, then downloads each object back and compares sha256
against the local bytes. Refuses to overwrite a differing object unless
``--replace`` is given (so a reviewed target is never silently superseded).

No Pod, no GPU, no serving authorization; exit 2 on refusal or mismatch.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import sys
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from aivo_runpod.storage import PRINCIPAL_CREDENTIAL_ENV

PRINCIPAL = "aivo-model-training-rw"
HOST_RE = re.compile(r"s3api-([a-z0-9-]+)\.runpod\.io")
FILES = ("release-target.json", "snapshot.approved.json")


class PublishRefused(ValueError):
    pass


def sha256_bytes(data: bytes) -> str:
    return "sha256:" + hashlib.sha256(data).hexdigest()


def client(host: str):
    match = HOST_RE.fullmatch(host)
    if not match:
        raise PublishRefused("object-store-host-must-be-runpod-s3api")
    names = PRINCIPAL_CREDENTIAL_ENV[PRINCIPAL]
    credentials = [os.environ.get(name, "").strip() for name in names]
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
            read_timeout=90,
            retries={"mode": "standard", "total_max_attempts": 3},
            user_agent_extra="aivo-serverless-artifacts-publish/1",
        ),
    )


def existing(s3, bucket: str, key: str) -> bytes | None:
    try:
        return s3.get_object(Bucket=bucket, Key=key)["Body"].read()
    except Exception as exc:  # absent is the only tolerated failure
        code = str(getattr(exc, "response", {}).get("Error", {}).get("Code", ""))
        if code in ("404", "NoSuchKey", "NotFound"):
            return None
        raise


def validate(model_dir: Path) -> str:
    """Refuse before any upload: every directory is checked first so a bad
    one can never leave its sibling half-published."""
    short = model_dir.name
    if short not in ("tutor", "reasoner"):
        raise PublishRefused(f"unknown-model-dir:{short}")
    for name in FILES:
        if not (model_dir / name).is_file():
            raise PublishRefused(f"missing-artifact:{short}/{name}")
    target = json.loads((model_dir / "release-target.json").read_text(encoding="utf-8"))
    if target.get("kind") != "aivo.release-target/1" or target.get("stage") != "shadow":
        raise PublishRefused("release-target-must-be-shadow-stage-runtime-document")
    if target.get("modelId") != f"aivo-{short}":
        raise PublishRefused(f"release-target-model-mismatch:{short}")
    return short


def publish(s3, bucket: str, model_dir: Path, replace: bool) -> dict[str, Any]:
    short = validate(model_dir)
    report: dict[str, Any] = {"model": f"aivo-{short}", "objects": []}
    for name in FILES:
        data = (model_dir / name).read_bytes()
        local = sha256_bytes(data)
        key = f"aivo-serverless/{short}/{name}"
        current = existing(s3, bucket, key)
        if current is not None and sha256_bytes(current) == local:
            action = "unchanged"
        elif current is not None and not replace:
            raise PublishRefused(f"object-differs-refusing-without-replace:{key}")
        else:
            s3.put_object(Bucket=bucket, Key=key, Body=data, ContentType="application/json")
            action = "replaced" if current is not None else "created"
        readback = s3.get_object(Bucket=bucket, Key=key)["Body"].read()
        if sha256_bytes(readback) != local:
            raise PublishRefused(f"readback-mismatch:{key}")
        report["objects"].append(
            {"key": key, "sha256": local, "action": action, "bytes": len(data)}
        )
    return report


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--built", type=Path, required=True)
    parser.add_argument("--bucket", required=True)
    parser.add_argument("--endpoint-host", required=True)
    parser.add_argument("--replace", action="store_true")
    parser.add_argument("--out", type=Path)
    args = parser.parse_args(argv)
    result: dict[str, Any] = {
        "kind": "aivo.serverless-artifacts-publish/1",
        "principal": PRINCIPAL,
        "bucket": args.bucket,
        "podStarted": False,
        "servingAuthorized": False,
        "models": [],
    }
    try:
        if not re.fullmatch(r"[a-z0-9]{6,32}", args.bucket):
            raise PublishRefused("bucket-id-invalid")
        dirs = sorted(p for p in args.built.iterdir() if p.is_dir())
        if not dirs:
            raise PublishRefused("no-built-model-directories")
        for model_dir in dirs:
            validate(model_dir)
        s3 = client(args.endpoint_host)
        for model_dir in dirs:
            result["models"].append(publish(s3, args.bucket, model_dir, args.replace))
        result["status"], code = "PUBLISHED_AND_VERIFIED", 0
    except PublishRefused as exc:
        result["status"], result["issue"], code = "REFUSED", str(exc), 2
    except Exception as exc:  # transport failure is never a pass
        result["status"], result["issue"], code = "UNAVAILABLE", type(exc).__name__, 2
    text = json.dumps(result, indent=2, sort_keys=True)
    print(text)
    if args.out:
        args.out.write_text(text + "\n", encoding="utf-8")
    return code


if __name__ == "__main__":
    raise SystemExit(main())
