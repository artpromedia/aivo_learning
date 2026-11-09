"""Resumable operator-only repository upload; never starts a Pod or training."""

from __future__ import annotations

import argparse
import contextlib
import fcntl
import hashlib
import json
import os
import re
import sys
import tarfile
import tempfile
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(REPO_ROOT / "infra" / "runpod"))

from aivo_runpod.storage import PRINCIPAL_CREDENTIAL_ENV  # noqa: E402
from aivo_runpod.sync import load_config_file  # noqa: E402

PART_BYTES = 1024 * 1024
RETRYABLE = {
    "SSLError",
    "EndpointConnectionError",
    "ConnectionClosedError",
    "ConnectTimeoutError",
    "ReadTimeoutError",
}


class UploadRefused(ValueError):
    """A local identity or byte-verification check failed."""


class CredentialsMissing(RuntimeError):
    """The operator has not configured the training storage credentials."""


def sha256_file(path: Path) -> str:
    with path.open("rb") as handle:
        return hashlib.file_digest(handle, "sha256").hexdigest()


def write_state(path: Path, state: dict[str, Any]) -> None:
    with tempfile.NamedTemporaryFile(
        mode="w", encoding="utf-8", dir=path.parent, delete=False
    ) as handle:
        temporary = Path(handle.name)
        json.dump(state, handle, sort_keys=True)
        handle.flush()
        os.fsync(handle.fileno())
    try:
        os.replace(temporary, path)
    finally:
        temporary.unlink(missing_ok=True)


def provider_code(exc: Exception) -> str | None:
    return getattr(exc, "response", {}).get("Error", {}).get("Code")


def verify_remote(client: Any, bucket: str, binding: dict[str, Any]) -> bool:
    try:
        remote = client.head_object(Bucket=bucket, Key=binding["key"])
    except Exception as exc:
        if provider_code(exc) in {"404", "NoSuchKey", "NotFound"}:
            return False
        raise
    if remote["ContentLength"] != binding["byteSize"]:
        raise UploadRefused("existing-object-size-mismatch")
    response = client.get_object(Bucket=bucket, Key=binding["key"])
    digest = hashlib.sha256()
    size = 0
    with contextlib.closing(response["Body"]) as body:
        while chunk := body.read(PART_BYTES):
            digest.update(chunk)
            size += len(chunk)
    if size != binding["byteSize"] or digest.hexdigest() != binding["sha256"]:
        raise UploadRefused("downloaded-object-digest-mismatch")
    return True


def list_parts(client: Any, bucket: str, key: str, upload_id: str) -> dict[int, Any]:
    parts: dict[int, Any] = {}
    marker = 0
    while True:
        response = client.list_parts(
            Bucket=bucket, Key=key, UploadId=upload_id, PartNumberMarker=marker
        )
        for part in response.get("Parts", []):
            parts[part["PartNumber"]] = part
        if not response.get("IsTruncated"):
            return parts
        next_marker = response["NextPartNumberMarker"]
        if next_marker <= marker:
            raise UploadRefused("multipart-pagination-did-not-advance")
        marker = next_marker


def upload_part(client: Any, **kwargs: Any) -> dict[str, Any]:
    for attempt in range(3):
        try:
            return client.upload_part(**kwargs)
        except Exception as exc:
            if type(exc).__name__ not in RETRYABLE or attempt == 2:
                raise
    raise AssertionError("unreachable")


def upload_archive(
    client: Any,
    archive: Path,
    bucket: str,
    endpoint: str,
    state_path: Path,
    *,
    part_size: int = PART_BYTES,
    abort: bool = False,
) -> dict[str, Any]:
    state_path = state_path.expanduser().resolve()
    if state_path.is_relative_to(REPO_ROOT):
        raise UploadRefused("state-must-be-outside-repository")
    with tarfile.open(archive, "r:gz") as content:
        revision = content.pax_headers.get("comment", "")
        try:
            member = content.extractfile("REVISION")
        except KeyError:
            member = None
        embedded = member.read().decode("utf-8").strip() if member else None
    if not re.fullmatch(r"[0-9a-f]{40}", revision):
        raise UploadRefused("archive-must-be-produced-by-git-archive")
    if embedded is not None and embedded != revision:
        raise UploadRefused("archive-revision-file-disagrees-with-commit")
    digest = sha256_file(archive)
    size = archive.stat().st_size
    if part_size <= 0 or (size + part_size - 1) // part_size > 10000:
        raise UploadRefused("invalid-multipart-size")
    binding: dict[str, Any] = {
        "kind": "runpod-repository-upload-state/1",
        "bucket": bucket,
        "endpoint": endpoint,
        "key": f"ops/repository/{digest}.tar.gz",
        "revision": revision,
        "sha256": digest,
        "byteSize": size,
        "partSize": part_size,
    }
    state_path.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    descriptor = os.open(str(state_path) + ".lock", os.O_CREAT | os.O_RDWR, 0o600)
    with os.fdopen(descriptor, "w") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        state = json.loads(state_path.read_text()) if state_path.exists() else None
        if state is not None and (
            not isinstance(state, dict)
            or any(state.get(name) != value for name, value in binding.items())
            or not isinstance(state.get("uploadId"), str)
            or not state["uploadId"]
            or not isinstance(state.get("parts"), dict)
        ):
            raise UploadRefused("resume-state-does-not-match-archive-or-destination")
        if abort:
            if state is None:
                raise UploadRefused("no-upload-state-to-abort")
            try:
                client.abort_multipart_upload(
                    Bucket=bucket, Key=binding["key"], UploadId=state["uploadId"]
                )
            except Exception as exc:
                if provider_code(exc) != "NoSuchUpload":
                    raise
            state_path.unlink()
            return {"outcome": "aborted", "revision": revision}
        already_present = verify_remote(client, bucket, binding)
        if not already_present:
            if state is None:
                created = client.create_multipart_upload(Bucket=bucket, Key=binding["key"])
                state = {**binding, "uploadId": created["UploadId"], "parts": {}}
                write_state(state_path, state)
            remote_parts = list_parts(client, bucket, binding["key"], state["uploadId"])
            completed = []
            streamed_digest = hashlib.sha256()
            with archive.open("rb") as handle:
                part_number = 0
                while chunk := handle.read(part_size):
                    part_number += 1
                    streamed_digest.update(chunk)
                    part_digest = hashlib.sha256(chunk).hexdigest()
                    saved = state["parts"].get(str(part_number), {})
                    remote_part = remote_parts.get(part_number, {})
                    if not (
                        saved.get("sha256") == part_digest
                        and saved.get("etag") == remote_part.get("ETag")
                        and remote_part.get("Size") == len(chunk)
                    ):
                        response = upload_part(
                            client,
                            Bucket=bucket,
                            Key=binding["key"],
                            UploadId=state["uploadId"],
                            PartNumber=part_number,
                            Body=chunk,
                        )
                        saved = {"sha256": part_digest, "etag": response["ETag"]}
                        state["parts"][str(part_number)] = saved
                        write_state(state_path, state)
                    completed.append({"PartNumber": part_number, "ETag": saved["etag"]})
            if streamed_digest.hexdigest() != digest:
                raise UploadRefused("archive-changed-during-upload")
            client.complete_multipart_upload(
                Bucket=bucket,
                Key=binding["key"],
                UploadId=state["uploadId"],
                MultipartUpload={"Parts": completed},
            )
            if not verify_remote(client, bucket, binding):
                raise UploadRefused("completed-object-not-visible")
        state_path.unlink(missing_ok=True)
    return {
        "kind": "runpod-repository-transfer/1",
        "outcome": "already-present-identical" if already_present else "uploaded",
        "revision": revision,
        "objectKey": binding["key"],
        "archiveSha256": "sha256:" + digest,
        "byteSize": size,
        "verifiedFromDownloadedBytes": True,
    }


def configured_client(config_path: Path) -> tuple[Any, str, str]:
    config = load_config_file(config_path)
    if config.workload != "training" or config.principal != "aivo-model-training-rw":
        raise UploadRefused("repository-upload-requires-training-config")
    host = config.env.get("AIVO_OBJECT_STORE_ENDPOINT_HOST", "")
    match = re.fullmatch(r"s3api-([a-z0-9-]+)\.runpod\.io", host)
    bucket = config.env.get("AIVO_OBJECT_STORE_BUCKET", "")
    if not match or not bucket:
        raise UploadRefused("training-config-must-pin-runpod-object-store")
    names = PRINCIPAL_CREDENTIAL_ENV[config.principal]
    credentials = [os.environ.get(name, "").strip() for name in names]
    if not all(credentials):
        raise CredentialsMissing("training-object-store-credentials-not-configured")
    import boto3
    from botocore.config import Config

    endpoint = "https://" + host
    client = boto3.client(
        "s3",
        endpoint_url=endpoint,
        region_name=match.group(1),
        aws_access_key_id=credentials[0],
        aws_secret_access_key=credentials[1],
        config=Config(
            signature_version="s3v4",
            s3={"addressing_style": "path", "payload_signing_enabled": True},
            connect_timeout=15,
            read_timeout=90,
            retries={"mode": "standard", "total_max_attempts": 3},
            request_checksum_calculation="when_required",
            response_checksum_validation="when_required",
        ),
    )
    return client, bucket, endpoint


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--archive", type=Path, required=True)
    parser.add_argument("--state", type=Path, required=True)
    parser.add_argument(
        "--config",
        type=Path,
        default=REPO_ROOT / "infra/runpod/deployments/aivo-ali-training-a100.json",
    )
    parser.add_argument("--abort", action="store_true")
    args = parser.parse_args(argv)
    try:
        if "xtrace" in os.environ.get("SHELLOPTS", "") or os.environ.get("BASH_XTRACEFD"):
            raise UploadRefused("shell-tracing-is-forbidden")
        if os.environ.get("RUNPOD_POD_ID"):
            raise UploadRefused("operator-only-command")
        client, bucket, endpoint = configured_client(args.config)
        result = upload_archive(
            client, args.archive, bucket, endpoint, args.state, abort=args.abort
        )
    except CredentialsMissing:
        print(json.dumps({"outcome": "blocked_real_env", "reason": "missing-storage-credentials"}))
        return 2
    except Exception as exc:
        reason = str(exc) if isinstance(exc, UploadRefused) else type(exc).__name__
        print(
            json.dumps(
                {
                    "outcome": "failed",
                    "reason": reason,
                    "resumeStateRetained": args.state.expanduser().is_file(),
                }
            )
        )
        return 1
    print(json.dumps(result, indent=2, sort_keys=True))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
