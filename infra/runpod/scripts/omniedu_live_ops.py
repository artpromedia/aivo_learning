#!/usr/bin/env python3
"""Governed live RunPod operations CLI for Aivo Model-Stack 2026-11 (OmniEdu & Gemma).

Used by ``.github/workflows/runpod-omniedu-operations.yml`` and authorized
operators to execute live RunPod steps without secrets ever entering chat or
Git:

  1. ``acquire-and-pin``  — Dry-run plan (default) or ``--apply`` zero-disk
     streaming acquisition of a pinned 40-hex Hugging Face revision, policy
     scan (refusing pickle/code/archive/remote-code files), byte-level SHA-256
     digest capture, and upload into an immutable, variant-scoped RunPod S3
     layout ``snapshots/<slug>/<rev>/<format>/<precision>/<variant-digest>/``
     alongside an immutable ``snapshot-manifest.json`` and verified entrypoint
     ``snapshotObjectKey``.
  2. ``pod-lifecycle``    — Read-only ``plan`` or guarded ``inspect`` /
     ``create`` / ``drain`` / ``terminate`` against manifests under
     ``infra/runpod/model-stack-2026-11/``, delegating directly to the
     canonical budget-checked ``deploy.py`` CLI with persistent outside-repo
     ``--state-dir``, ``--budget-ledger``, and ``--receipts-dir`` (or
     ``--fake`` for in-memory rehearsal). ``create`` fails closed unless
     ``--confirm-paid-compute APPLY-RUNPOD-MODEL-STACK`` is supplied AND all
     snapshot/volume digests are real pinned SHA-256/resource IDs.
  3. ``bakeoff-preflight`` — Read-only check verifying whether a candidate,
     hardware profile, and RunPod manifest are ready for live bakeoff runs,
     with optional verified execution-receipt ingestion (never fabricating runs).
"""

from __future__ import annotations

import argparse
import contextlib
import functools
import hashlib
import io
import json
import os
import re
import sys
import tempfile
import time
from collections.abc import Callable, Iterable
from datetime import UTC, datetime
from pathlib import Path
from typing import Any, TypeVar

REPO_ROOT = Path(__file__).resolve().parents[3]
RUNPOD_ROOT = REPO_ROOT / "infra" / "runpod"
ML_SRC = REPO_ROOT / "ml" / "src"
for p in (str(RUNPOD_ROOT), str(ML_SRC), str(RUNPOD_ROOT / "scripts")):
    if p not in sys.path:
        sys.path.insert(0, p)

from aivo_ml.acquisition.hardware_profiles import get_hardware_profile  # noqa: E402
from aivo_ml.acquisition.inspection import load_json_guarded  # noqa: E402
from aivo_ml.acquisition.model_stack_intake import validate_candidate_record  # noqa: E402
from aivo_ml.acquisition.policy import (  # noqa: E402
    DEFAULT_ALLOWED_FILE_PATTERNS,
    DEFAULT_FORBIDDEN_ARCHIVE_PATTERNS,
    DEFAULT_FORBIDDEN_EXECUTABLE_PATTERNS,
    DEFAULT_FORBIDDEN_WEIGHT_PATTERNS,
    IMMUTABLE_REVISION_RE,
    WEIGHT_INDEX_SUFFIX,
    WEIGHT_SHARD_RE,
    AcquisitionPolicy,
)
from aivo_runpod.client import FakeRunPodClient  # noqa: E402
from aivo_runpod.lifecycle import DeploymentLifecycle  # noqa: E402
from aivo_runpod.storage import S3ArtifactStore, StorageRefused  # noqa: E402
from aivo_runpod.sync import desired_state, load_config_file  # noqa: E402

CANDIDATES_DIR = REPO_ROOT / "ml" / "model-stack-candidates"
MODEL_STACK_RUNPOD_DIR = RUNPOD_ROOT / "model-stack-2026-11"
PAID_COMPUTE_CONFIRMATION = "APPLY-RUNPOD-MODEL-STACK"
SNAPSHOT_MANIFEST_FILENAME = "snapshot-manifest.json"

#: 64 MiB S3 multipart part size (5 MiB..5 GiB allowed; 10,000 parts => up to 640 GiB
#: per file with zero local disk footprint and ~128 MiB peak RAM).
STREAM_PART_BYTES = 64 * 1024 * 1024
_RUNPOD_S3_HOST_RE = re.compile(r"^s3api-([a-z0-9-]+)\.runpod\.io$")
_PRECISION_SEGMENT_RE = re.compile(r"[^a-z0-9._-]+")

_FORBIDDEN_IGNORE_PATTERNS: tuple[str, ...] = (
    *DEFAULT_FORBIDDEN_WEIGHT_PATTERNS,
    *DEFAULT_FORBIDDEN_ARCHIVE_PATTERNS,
    *DEFAULT_FORBIDDEN_EXECUTABLE_PATTERNS,
)
_SAFE_CANDIDATES: tuple[str, ...] = ("omni-edu-9b", "omni-edu-27b", "gemma-4-26b-a4b-it")
_ALLOWED_POD_MANIFESTS: tuple[str, ...] = (
    "aivo-omniedu-9b-tutor-a",
    "aivo-omniedu-9b-tutor-b",
    "aivo-omniedu-27b-reasoner-a",
    "aivo-omniedu-27b-reasoner-b",
    "aivo-omniedu-training-window-a100",
    "aivo-gemma-4-26b-eval-only-a100",
)


def _now_utc() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def _inside_repo(path: Path) -> bool:
    try:
        path.expanduser().resolve().relative_to(REPO_ROOT.resolve())
    except ValueError:
        return False
    return True


def _sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def _canonical_sha256(payload: Any) -> str:
    body = json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False)
    return "sha256:" + hashlib.sha256(body.encode("utf-8")).hexdigest()


def _normalize_precision_segment(precision: str) -> str:
    cleaned = _PRECISION_SEGMENT_RE.sub("_", precision.strip().lower()).strip("._-")
    if not cleaned:
        raise ValueError(f"invalid-precision-segment:{precision!r}")
    return cleaned


def _compute_variant_identity_digest(
    *,
    artifact_format: str,
    precision: str,
    entries: list[dict[str, Any]],
) -> str:
    """Compute a deterministic immutable identity digest for a snapshot variant.

    Keys on ``(artifact_format, precision, sorted file metadata)`` so distinct
    formats (safetensors vs GGUF), precisions (bf16 vs fp8 vs q8_0), or weight
    file sets under the same ``(slug, revision)`` NEVER collide on S3 prefix.
    """
    canonical_entries = sorted(
        (
            {
                "path": str(e["path"]),
                "size": e.get("size") if "size" in e else e.get("bytes"),
                "fingerprint": str(e.get("sha256") or e.get("blobId") or ""),
            }
            for e in entries
        ),
        key=lambda item: item["path"],
    )
    return _canonical_sha256(
        {
            "artifactFormat": artifact_format,
            "precision": _normalize_precision_segment(precision),
            "files": canonical_entries,
        }
    )


def build_snapshot_prefix(
    slug: str,
    revision: str,
    *,
    artifact_format: str,
    precision: str,
    variant_digest: str | None = None,
) -> str:
    """Build a collision-free S3 snapshot prefix scoped by format, precision,
    and (when known) the immutable variant identity digest."""
    prec_seg = _normalize_precision_segment(precision)
    base = f"snapshots/{slug}/{revision}/{artifact_format}/{prec_seg}"
    if variant_digest:
        hex_part = variant_digest.removeprefix("sha256:")[:16]
        return f"{base}/{hex_part}"
    return base


def _policy_for_format(artifact_format: str) -> AcquisitionPolicy:
    if artifact_format == "gguf":
        return AcquisitionPolicy(
            allowed_file_patterns=(*DEFAULT_ALLOWED_FILE_PATTERNS, "*.gguf"),
        )
    return AcquisitionPolicy()


def _is_weight_path(rel: str, artifact_format: str) -> bool:
    return (artifact_format == "safetensors" and rel.endswith(".safetensors")) or (
        artifact_format == "gguf" and rel.endswith(".gguf") and "mmproj" not in rel.lower()
    )


def _snapshot_object_key(
    snapshot_prefix: str,
    snapshot_dir: Path | None,
    file_manifest: list[dict[str, Any]],
    artifact_format: str,
    *,
    index_bytes_by_name: dict[str, bytes] | None = None,
) -> str:
    """Return an object key that exists and can identify the snapshot entrypoint."""
    paths = {str(entry["path"]) for entry in file_manifest}

    if artifact_format == "safetensors":
        shards = {
            path: match
            for path in paths
            if "/" not in path
            if (match := WEIGHT_SHARD_RE.fullmatch(path)) is not None
        }
        indexes = sorted(path for path in paths if path.endswith(WEIGHT_INDEX_SUFFIX))
        if shards:
            stems = {match.group(1) for match in shards.values()}
            if len(stems) != 1:
                raise ValueError(f"snapshot-sharded-weight-stems-invalid:{sorted(stems)}")
            expected_index = f"{next(iter(stems))}{WEIGHT_INDEX_SUFFIX}"
            if indexes != [expected_index] or expected_index not in paths:
                raise ValueError(f"snapshot-weight-index-missing-or-ambiguous:{expected_index}")
            max_json_bytes = AcquisitionPolicy().max_json_bytes
            if index_bytes_by_name is not None and expected_index in index_bytes_by_name:
                raw_index = index_bytes_by_name[expected_index]
                if len(raw_index) > max_json_bytes:
                    raise ValueError(
                        f"snapshot-weight-index-invalid:{expected_index}:exceeds-max-json-bytes"
                    )
                try:
                    index_payload: Any = json.loads(raw_index.decode("utf-8"))
                except Exception as exc:
                    raise ValueError(
                        f"snapshot-weight-index-invalid:{expected_index}:{type(exc).__name__}"
                    ) from exc
            elif snapshot_dir is not None:
                index_payload, index_issues = load_json_guarded(
                    snapshot_dir / expected_index, max_json_bytes
                )
                if index_issues:
                    raise ValueError(
                        f"snapshot-weight-index-invalid:{expected_index}:{index_issues[0]}"
                    )
            else:
                raise ValueError(f"snapshot-weight-index-unloaded:{expected_index}")
            weight_map = (
                index_payload.get("weight_map") if isinstance(index_payload, dict) else None
            )
            if not isinstance(weight_map, dict) or not weight_map:
                raise ValueError(f"snapshot-weight-index-invalid:{expected_index}:no-weight-map")
            referenced_shards: set[str] = set()
            for tensor, shard in weight_map.items():
                if (
                    not isinstance(tensor, str)
                    or not isinstance(shard, str)
                    or "/" in shard
                    or shard not in shards
                ):
                    raise ValueError(f"snapshot-weight-index-invalid:{expected_index}:unsafe-shard")
                referenced_shards.add(shard)
            if referenced_shards != set(shards):
                raise ValueError(f"snapshot-weight-index-incomplete:{expected_index}")
            return f"{snapshot_prefix}/{expected_index}"
        if indexes:
            raise ValueError(f"snapshot-weight-index-without-shards:{indexes}")

        weights = sorted(
            path for path in paths if path in ("model.safetensors", "consolidated.safetensors")
        )
        all_weights = sorted(path for path in paths if path.endswith(".safetensors"))
        if len(weights) != 1 or all_weights != weights:
            raise ValueError(
                f"snapshot-single-safetensors-entrypoint-invalid:weights={all_weights}"
            )
        return f"{snapshot_prefix}/{weights[0]}"

    if artifact_format == "gguf":
        weights = sorted(
            path for path in paths if path.endswith(".gguf") and "mmproj" not in path.lower()
        )
        if len(weights) != 1:
            raise ValueError(f"snapshot-gguf-entrypoint-invalid:weights={weights}")
        return f"{snapshot_prefix}/{weights[0]}"

    raise ValueError(f"snapshot-artifact-format-unsupported:{artifact_format}")


def _validate_config_json_bytes(raw: bytes, max_json_bytes: int) -> list[str]:
    if len(raw) > max_json_bytes:
        return [f"config-json-exceeds-max-bytes:{len(raw)}>{max_json_bytes}"]
    try:
        cfg = json.loads(raw.decode("utf-8"))
    except Exception as exc:
        return [f"config-json-unparseable:{type(exc).__name__}"]
    issues: list[str] = []
    if not isinstance(cfg, dict):
        return ["config-json-not-an-object"]
    if "auto_map" in cfg or "custom_pipelines" in cfg:
        issues.append("remote-code-key-forbidden-in-config.json")
    if cfg.get("trust_remote_code") is True:
        issues.append("trust-remote-code-true-forbidden-in-config.json")
    return issues


_CHAT_TEMPLATE_FILES = ("chat_template.jinja", "chat_template.json", "tokenizer_config.json")


def _chat_template_source(metadata: dict[str, bytes], max_bytes: int) -> str | None:
    for name in _CHAT_TEMPLATE_FILES:
        raw = metadata.get(name)
        if raw is None:
            continue
        if len(raw) > max_bytes:
            raise ValueError(f"chat-template-metadata-exceeds-max-bytes:{name}")
        try:
            text = raw.decode("utf-8")
            if name == "chat_template.jinja":
                if not text.strip():
                    raise ValueError(f"chat-template-empty:{name}")
                return name
            payload = json.loads(text)
        except (UnicodeDecodeError, json.JSONDecodeError) as exc:
            raise ValueError(f"chat-template-metadata-unparseable:{name}") from exc
        if not isinstance(payload, dict):
            raise ValueError(f"chat-template-metadata-not-an-object:{name}")
        if payload.get("chat_template"):
            return name
    return None


def _finalize_scan_summary(
    *,
    manifest: list[dict[str, Any]],
    skipped_files: list[str],
    issues: list[str],
    policy: AcquisitionPolicy,
    artifact_format: str,
    chat_template_path: str | None,
) -> dict[str, Any]:
    total_bytes = sum(int(e["bytes"]) for e in manifest)
    if len(manifest) > policy.max_file_count:
        issues.append(f"max-file-count-exceeded:{len(manifest)}>{policy.max_file_count}")
    if total_bytes > policy.max_total_bytes:
        issues.append(f"max-total-bytes-exceeded:{total_bytes}>{policy.max_total_bytes}")

    by_path = {entry["path"]: entry["sha256"] for entry in manifest}
    weight_entries = [e for e in manifest if _is_weight_path(e["path"], artifact_format)]
    if not weight_entries:
        issues.append(f"no-{artifact_format}-weight-files-found")

    weights_digest = (
        _canonical_sha256([{"path": e["path"], "sha256": e["sha256"]} for e in weight_entries])
        if weight_entries
        else None
    )
    tokenizer_entries = [
        e
        for e in manifest
        if e["path"]
        in (
            "tokenizer.json",
            "tokenizer_config.json",
            "tokenizer.model",
            "vocab.json",
            "merges.txt",
        )
    ]
    tokenizer_digest = (
        _canonical_sha256([{"path": e["path"], "sha256": e["sha256"]} for e in tokenizer_entries])
        if tokenizer_entries
        else None
    )
    chat_template_sha = by_path.get(chat_template_path) if chat_template_path else None
    processor_sha = by_path.get("preprocessor_config.json") or by_path.get("processor_config.json")
    license_sha = next(
        (v for k, v in by_path.items() if k.upper().startswith("LICENSE")),
        None,
    )
    notice_sha = next(
        (v for k, v in by_path.items() if k.upper().startswith("NOTICE")),
        None,
    )
    projector_entries = [
        e for e in manifest if e["path"].endswith(".gguf") and "mmproj" in e["path"].lower()
    ]
    projector_digest = f"sha256:{projector_entries[0]['sha256']}" if projector_entries else None

    primary_object: str | None = None
    if "model.safetensors.index.json" in by_path:
        primary_object = "model.safetensors.index.json"
    elif weight_entries:
        primary_object = str(weight_entries[0]["path"])

    return {
        "valid": not issues,
        "issues": issues,
        "policyDigest": policy.digest(),
        "fileCount": len(manifest),
        "skippedFiles": skipped_files,
        "totalBytes": total_bytes,
        "primaryWeightObject": primary_object,
        "weightsDigest": weights_digest,
        "tokenizerDigest": tokenizer_digest,
        "chatTemplateDigest": f"sha256:{chat_template_sha}" if chat_template_sha else None,
        "processorDigest": f"sha256:{processor_sha}" if processor_sha else None,
        "visionProjectorDigest": projector_digest,
        "licenseTextDigest": f"sha256:{license_sha}" if license_sha else None,
        "noticeDigest": f"sha256:{notice_sha}" if notice_sha else None,
        "fileManifest": manifest,
    }


def scan_local_snapshot_dir(
    snapshot_dir: Path,
    *,
    artifact_format: str = "safetensors",
) -> dict[str, Any]:
    """Policy-scan and SHA-256-digest a downloaded snapshot directory fail-closed."""
    if not snapshot_dir.is_dir():
        return {"valid": False, "issues": [f"snapshot-dir-missing:{snapshot_dir}"]}

    policy = _policy_for_format(artifact_format)
    policy.require_valid()

    issues: list[str] = []
    skipped_files: list[str] = []
    manifest: list[dict[str, Any]] = []
    template_metadata: dict[str, bytes] = {}

    for path in sorted(p for p in snapshot_dir.rglob("*") if p.is_file()):
        rel = path.relative_to(snapshot_dir).as_posix()
        file_issues = policy.check_filename(rel)
        tainting = [i for i in file_issues if not i.startswith("file-not-allowlisted:")]
        if tainting:
            issues.append(f"forbidden-file-detected:{rel}:{tainting[0]}")
            continue
        if file_issues:
            # Non-allowlisted benign sidecars (e.g. .gitattributes, configuration.json)
            # are skipped and never uploaded.
            skipped_files.append(rel)
            continue

        size = path.stat().st_size
        digest = _sha256_file(path)
        manifest.append({"path": rel, "bytes": size, "sha256": digest})

        if rel in _CHAT_TEMPLATE_FILES:
            with path.open("rb") as source:
                template_metadata[rel] = source.read(policy.max_json_bytes + 1)
        if rel == "config.json":
            issues.extend(_validate_config_json_bytes(path.read_bytes(), policy.max_json_bytes))

    chat_template_path = None
    try:
        chat_template_path = _chat_template_source(template_metadata, policy.max_json_bytes)
    except ValueError as exc:
        issues.append(str(exc))
    return _finalize_scan_summary(
        manifest=manifest,
        skipped_files=skipped_files,
        issues=issues,
        policy=policy,
        artifact_format=artifact_format,
        chat_template_path=chat_template_path,
    )


def _build_runpod_s3_client(endpoint_host: str, access_key: str, secret_key: str) -> Any:
    match = _RUNPOD_S3_HOST_RE.fullmatch(endpoint_host)
    if not match:
        raise ValueError(f"object-store-host-must-be-runpod-s3api:{endpoint_host!r}")
    import boto3  # type: ignore[import-untyped]
    from botocore.config import Config  # type: ignore[import-untyped]

    return boto3.client(
        "s3",
        endpoint_url=f"https://{endpoint_host}",
        region_name=match.group(1),
        aws_access_key_id=access_key,
        aws_secret_access_key=secret_key,
        config=Config(
            signature_version="s3v4",
            s3={"addressing_style": "path", "payload_signing_enabled": True},
            connect_timeout=15,
            read_timeout=180,
            retries={"mode": "standard", "total_max_attempts": 5},
            user_agent_extra="aivo-omniedu-acquire/1",
        ),
    )


def stream_to_s3_with_sha256(
    chunks: Iterable[bytes],
    s3: Any,
    bucket: str,
    key: str,
    *,
    part_size_bytes: int = STREAM_PART_BYTES,
    expected_bytes: int | None = None,
) -> dict[str, Any]:
    """Stream bytes directly into S3 (PutObject or Multipart) while computing SHA-256.

    Uses zero local disk space and bounded RAM (~2x ``part_size_bytes``). Any error
    after starting a multipart upload aborts it cleanly so no orphan parts remain.
    """
    hasher = hashlib.sha256()
    buf = bytearray()
    total_bytes = 0
    upload_id: str | None = None
    parts: list[dict[str, Any]] = []
    part_number = 1

    try:
        for chunk in chunks:
            if not chunk:
                continue
            hasher.update(chunk)
            total_bytes += len(chunk)
            buf.extend(chunk)
            while len(buf) >= part_size_bytes:
                if upload_id is None:
                    resp = s3.create_multipart_upload(Bucket=bucket, Key=key)
                    upload_id = str(resp["UploadId"])
                part_bytes = bytes(buf[:part_size_bytes])
                del buf[:part_size_bytes]
                up = s3.upload_part(
                    Bucket=bucket,
                    Key=key,
                    UploadId=upload_id,
                    PartNumber=part_number,
                    Body=part_bytes,
                )
                parts.append({"ETag": up["ETag"], "PartNumber": part_number})
                part_number += 1

        if expected_bytes is not None and total_bytes != expected_bytes:
            raise OSError(f"stream-size-mismatch:{key}:got={total_bytes}:expected={expected_bytes}")

        if upload_id is None:
            s3.put_object(Bucket=bucket, Key=key, Body=bytes(buf))
        else:
            if buf:
                up = s3.upload_part(
                    Bucket=bucket,
                    Key=key,
                    UploadId=upload_id,
                    PartNumber=part_number,
                    Body=bytes(buf),
                )
                parts.append({"ETag": up["ETag"], "PartNumber": part_number})
            s3.complete_multipart_upload(
                Bucket=bucket,
                Key=key,
                UploadId=upload_id,
                MultipartUpload={"Parts": parts},
            )
    except BaseException:
        if upload_id is not None:
            with contextlib.suppress(Exception):
                s3.abort_multipart_upload(Bucket=bucket, Key=key, UploadId=upload_id)
        raise

    return {
        "bytes": total_bytes,
        "sha256": hasher.hexdigest(),
        "multipart": upload_id is not None,
        "parts": len(parts) if upload_id is not None else 1,
    }


_TransferResult = TypeVar("_TransferResult")


def _call_with_retries(
    label: str,
    operation: Callable[[], _TransferResult],
    *,
    retries: int,
    base_delay_seconds: float,
) -> _TransferResult:
    attempt = 0
    while True:
        try:
            return operation()
        except Exception as exc:
            if attempt >= retries:
                raise
            attempt += 1
            delay = min(base_delay_seconds * (2 ** (attempt - 1)), 15.0)
            print(
                f"[acquire] retry {attempt}/{retries} for {label} after {type(exc).__name__}: {exc}",
                file=sys.stderr,
                flush=True,
            )
            time.sleep(delay)


def _stream_sha256(chunks: Iterable[bytes]) -> dict[str, Any]:
    hasher = hashlib.sha256()
    total_bytes = 0
    for chunk in chunks:
        if chunk:
            hasher.update(chunk)
            total_bytes += len(chunk)
    return {"bytes": total_bytes, "sha256": hasher.hexdigest()}


def _s3_stream_sha256(s3: Any, bucket: str, key: str) -> dict[str, Any]:
    response = s3.get_object(Bucket=bucket, Key=key)
    body = response["Body"]

    def chunks() -> Iterable[bytes]:
        while chunk := body.read(1024 * 1024):
            yield chunk

    try:
        return _stream_sha256(chunks())
    finally:
        body.close()


def _snapshot_manifest_identity(document: dict[str, Any]) -> dict[str, Any] | None:
    identity_fields = (
        "schema",
        "candidateSlug",
        "sourceRevision",
        "artifactId",
        "artifactFormat",
        "precision",
        "variantIdentityDigest",
        "snapshotPrefix",
        "snapshotObjectKey",
        "weightsDigest",
        "tokenizerDigest",
        "chatTemplateDigest",
        "processorDigest",
        "visionProjectorDigest",
        "licenseTextDigest",
        "noticeDigest",
        "fileCount",
        "totalBytes",
    )
    files = document.get("files")
    if not isinstance(files, list) or not files:
        return None

    normalized_files: list[dict[str, Any]] = []
    seen_paths: set[str] = set()
    for entry in files:
        if not isinstance(entry, dict):
            return None
        path = entry.get("path")
        byte_count = entry.get("bytes")
        digest = entry.get("sha256")
        if (
            not isinstance(path, str)
            or not path
            or path in seen_paths
            or not isinstance(byte_count, int)
            or isinstance(byte_count, bool)
            or byte_count < 0
            or not isinstance(digest, str)
            or not re.fullmatch(r"[0-9a-f]{64}", digest)
        ):
            return None
        seen_paths.add(path)
        normalized_files.append({"path": path, "bytes": byte_count, "sha256": digest})

    return {
        **{field: document.get(field) for field in identity_fields},
        "files": sorted(normalized_files, key=lambda entry: entry["path"]),
    }


def _read_s3_snapshot_manifest(
    s3: Any, store: S3ArtifactStore, bucket: str, key: str, max_bytes: int
) -> tuple[bytes, dict[str, Any]] | None:
    head = store.head(key, s3)
    if head is None:
        return None
    size = head.get("contentLength")
    if not isinstance(size, int) or size < 0 or size > max_bytes:
        raise ValueError(f"snapshot-manifest-size-invalid:{key}:{size!r}")

    response = s3.get_object(Bucket=bucket, Key=key)
    body = response["Body"]
    content = bytearray()
    try:
        while chunk := body.read(1024 * 1024):
            content.extend(chunk)
            if len(content) > max_bytes:
                raise ValueError(f"snapshot-manifest-size-exceeded:{key}")
    finally:
        body.close()
    raw = bytes(content)
    if len(raw) != size:
        raise OSError(f"snapshot-manifest-read-size-mismatch:{key}:{len(raw)}!={size}")
    try:
        document = json.loads(raw)
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise ValueError(f"snapshot-manifest-invalid-json:{key}:{type(exc).__name__}") from exc
    if not isinstance(document, dict):
        raise ValueError(f"snapshot-manifest-invalid-document:{key}")
    return raw, document


def _refused_snapshot_manifest(issue: str, policy: AcquisitionPolicy) -> dict[str, Any]:
    return {
        "valid": False,
        "outcomeOverride": "REFUSED_SNAPSHOT_MANIFEST_CONFLICT",
        "issues": [issue],
        "policyDigest": policy.digest(),
        "fileCount": 0,
        "skippedFiles": [],
        "totalBytes": 0,
        "uploadedObjects": 0,
        "reusedObjects": 0,
        "fileManifest": [],
    }


def _publish_snapshot_manifest(
    store: S3ArtifactStore, s3: Any, key: str, manifest_bytes: bytes
) -> None:
    with tempfile.TemporaryDirectory(prefix="aivo-snapshot-manifest-") as temp_dir:
        source = Path(temp_dir) / SNAPSHOT_MANIFEST_FILENAME
        source.write_bytes(manifest_bytes)
        store.put(key, source, client=s3)


def acquire_and_stream_to_s3(
    *,
    listed_files: list[dict[str, Any]],
    open_stream: Callable[[str], Iterable[bytes]],
    s3: Any,
    bucket: str,
    s3_prefix: str,
    artifact_format: str = "safetensors",
    precision: str = "bf16",
    candidate_slug: str | None = None,
    source_revision: str | None = None,
    artifact_id: str | None = None,
    expected_manifest_key: str | None = None,
    expected_manifest_digest: str | None = None,
    part_size_bytes: int = STREAM_PART_BYTES,
    max_retries: int | None = None,
    scope_prefix_by_variant_digest: bool = False,
) -> dict[str, Any]:
    """Fail-closed pre-download policy gate + zero-disk streaming upload to S3.

    1. Checks EVERY listed repo file against :class:`AcquisitionPolicy` BEFORE a byte
       moves (any pickle/archive/executable/traversal taints and refuses the repo).
    2. Downloads and validates ``config.json`` and any shard index in memory BEFORE
       uploading any weights (refuses ``auto_map``, ``custom_pipelines``,
       ``trust_remote_code: true``, and incomplete or ambiguous shard layouts).
    3. Optionally scopes ``s3_prefix`` with an immutable variant identity digest so
       distinct format/precision/file-set variants under the same ``(slug, revision)``
       NEVER overwrite or alias each other.
    4. Streams metadata files first, then weight shards one-by-one into S3 while
       computing byte-level SHA-256 digests and verifying post-upload ``head_object``
       byte sizes, then writes & verifies an immutable ``snapshot-manifest.json``.
    """
    policy = _policy_for_format(artifact_format)
    policy.require_valid()
    retries = policy.max_retries if max_retries is None else max_retries

    issues: list[str] = []
    skipped_files: list[str] = []
    allowed: list[dict[str, Any]] = []
    declared_total = 0

    for item in sorted(listed_files, key=lambda x: str(x["path"])):
        rel = str(item["path"])
        size = item.get("size")
        file_issues = policy.check_filename(rel)
        tainting = [i for i in file_issues if not i.startswith("file-not-allowlisted:")]
        if tainting:
            issues.append(f"forbidden-file-detected:{rel}:{tainting[0]}")
            continue
        if file_issues:
            skipped_files.append(rel)
            continue
        if isinstance(size, int):
            if size > policy.max_file_bytes:
                issues.append(f"max-file-bytes-exceeded:{rel}:{size}>{policy.max_file_bytes}")
                continue
            declared_total += size
        allowed.append(
            {
                "path": rel,
                "size": size if isinstance(size, int) else None,
                "blobId": item.get("blobId"),
                "sha256": item.get("sha256"),
            }
        )

    if len(allowed) > policy.max_file_count:
        issues.append(f"max-file-count-exceeded:{len(allowed)}>{policy.max_file_count}")
    if declared_total > policy.max_total_bytes:
        issues.append(f"max-total-bytes-exceeded:{declared_total}>{policy.max_total_bytes}")
    if not any(_is_weight_path(a["path"], artifact_format) for a in allowed):
        issues.append(f"no-{artifact_format}-weight-files-found")

    if issues:
        return {
            "valid": False,
            "issues": issues,
            "policyDigest": policy.digest(),
            "fileCount": 0,
            "skippedFiles": skipped_files,
            "totalBytes": 0,
            "uploadedObjects": 0,
            "fileManifest": [],
        }

    def _prefetch(rel_name: str) -> bytes:
        def _read() -> bytes:
            content = bytearray()
            for chunk in open_stream(rel_name):
                if len(content) + len(chunk) > policy.max_json_bytes:
                    raise ValueError(f"metadata-exceeds-max-bytes:{rel_name}")
                content.extend(chunk)
            return bytes(content)

        return _call_with_retries(
            rel_name,
            _read,
            retries=retries,
            base_delay_seconds=policy.retry_base_delay_seconds,
        )

    # Gate config.json and snapshot entrypoint/index layout BEFORE uploading any file to S3.
    buffered_small: dict[str, bytes] = {}
    if any(a["path"] == "config.json" for a in allowed):
        cfg_raw = _prefetch("config.json")
        cfg_issues = _validate_config_json_bytes(cfg_raw, policy.max_json_bytes)
        if cfg_issues:
            return {
                "valid": False,
                "issues": cfg_issues,
                "policyDigest": policy.digest(),
                "fileCount": 0,
                "skippedFiles": skipped_files,
                "totalBytes": 0,
                "uploadedObjects": 0,
                "fileManifest": [],
            }
        buffered_small["config.json"] = cfg_raw

    for item in allowed:
        rel_name = str(item["path"])
        if rel_name.endswith(WEIGHT_INDEX_SUFFIX) or rel_name in _CHAT_TEMPLATE_FILES:
            buffered_small[rel_name] = _prefetch(rel_name)

    try:
        chat_template_path = _chat_template_source(buffered_small, policy.max_json_bytes)
    except ValueError as exc:
        return {
            "valid": False,
            "issues": [str(exc)],
            "policyDigest": policy.digest(),
            "fileCount": 0,
            "skippedFiles": skipped_files,
            "totalBytes": 0,
            "uploadedObjects": 0,
            "fileManifest": [],
        }

    variant_digest = _compute_variant_identity_digest(
        artifact_format=artifact_format,
        precision=precision,
        entries=allowed,
    )
    effective_prefix = s3_prefix
    if scope_prefix_by_variant_digest:
        hex_part = variant_digest.removeprefix("sha256:")[:16]
        if not effective_prefix.endswith(f"/{hex_part}"):
            effective_prefix = f"{effective_prefix.rstrip('/')}/{hex_part}"

    try:
        snapshot_object_key = _snapshot_object_key(
            effective_prefix,
            None,
            allowed,
            artifact_format,
            index_bytes_by_name=buffered_small,
        )
    except ValueError as exc:
        return {
            "valid": False,
            "outcomeOverride": "REFUSED_SNAPSHOT_LAYOUT",
            "issues": [str(exc)],
            "policyDigest": policy.digest(),
            "fileCount": 0,
            "skippedFiles": skipped_files,
            "totalBytes": 0,
            "uploadedObjects": 0,
            "fileManifest": [],
        }

    # Upload small/metadata files first, large weights last.
    ordered = sorted(
        allowed,
        key=lambda a: (1 if _is_weight_path(a["path"], artifact_format) else 0, a["path"]),
    )
    manifest_key = f"{effective_prefix}/{SNAPSHOT_MANIFEST_FILENAME}"
    store = S3ArtifactStore(bucket=bucket, principal="aivo-model-training-rw")
    existing_manifest = _read_s3_snapshot_manifest(
        s3, store, bucket, manifest_key, policy.max_json_bytes
    )
    expected_pin_applies = expected_manifest_key == manifest_key and bool(expected_manifest_digest)
    if expected_pin_applies:
        if existing_manifest is None:
            return _refused_snapshot_manifest(
                f"pinned-snapshot-manifest-missing:{manifest_key}", policy
            )
        existing_bytes, _ = existing_manifest
        existing_digest = "sha256:" + hashlib.sha256(existing_bytes).hexdigest()
        if existing_digest != expected_manifest_digest:
            return _refused_snapshot_manifest(
                f"pinned-snapshot-manifest-digest-mismatch:{manifest_key}", policy
            )

    existing_file_by_path: dict[str, dict[str, Any]] = {}
    if existing_manifest is not None:
        _, existing_doc = existing_manifest
        existing_identity = _snapshot_manifest_identity(existing_doc)
        if existing_identity is None:
            return _refused_snapshot_manifest(
                f"existing-snapshot-manifest-invalid-file-identities:{manifest_key}", policy
            )
        expected_header = {
            "schema": "aivo.omniedu-snapshot-manifest/1",
            "candidateSlug": candidate_slug,
            "sourceRevision": source_revision,
            "artifactId": artifact_id,
            "artifactFormat": artifact_format,
            "precision": _normalize_precision_segment(precision),
            "variantIdentityDigest": variant_digest,
            "snapshotPrefix": effective_prefix,
            "snapshotObjectKey": snapshot_object_key,
        }
        if any(existing_doc.get(key) != value for key, value in expected_header.items()):
            return _refused_snapshot_manifest(
                f"existing-snapshot-manifest-identity-conflict:{manifest_key}", policy
            )
        existing_file_by_path = {str(entry["path"]): entry for entry in existing_doc["files"]}
        if set(existing_file_by_path) != {str(entry["path"]) for entry in ordered}:
            return _refused_snapshot_manifest(
                f"existing-snapshot-manifest-file-set-conflict:{manifest_key}", policy
            )
        for entry in ordered:
            previous = existing_file_by_path[str(entry["path"])]
            listed_size = entry["size"]
            listed_sha256 = entry["sha256"]
            if (listed_size is not None and previous["bytes"] != listed_size) or (
                listed_sha256 and previous["sha256"] != listed_sha256
            ):
                return _refused_snapshot_manifest(
                    f"existing-snapshot-manifest-listed-file-conflict:{entry['path']}", policy
                )

    def _upload(entry: dict[str, Any]) -> dict[str, Any]:
        rel = entry["path"]
        # Reopen on each attempt; never reuse a partially consumed stream.
        source_chunks: Iterable[bytes] = (
            (buffered_small[rel],) if rel in buffered_small else open_stream(rel)
        )
        return stream_to_s3_with_sha256(
            source_chunks,
            s3,
            bucket,
            f"{effective_prefix}/{rel}",
            part_size_bytes=part_size_bytes,
            expected_bytes=entry["size"],
        )

    manifest: list[dict[str, Any]] = []
    uploaded = 0
    reused = 0
    for idx, entry in enumerate(ordered, start=1):
        rel = entry["path"]
        expected = entry["size"]
        key = f"{effective_prefix}/{rel}"
        if existing_manifest is not None:
            previous = existing_file_by_path[rel]
            head = store.head(key, s3)
            if head is None or head.get("contentLength") != previous["bytes"]:
                return _refused_snapshot_manifest(
                    f"existing-snapshot-object-size-conflict:{rel}", policy
                )
            remote = _s3_stream_sha256(s3, bucket, key)
            if remote != {"bytes": previous["bytes"], "sha256": previous["sha256"]}:
                return _refused_snapshot_manifest(
                    f"existing-snapshot-object-digest-conflict:{rel}", policy
                )

            def _hash_source(path: str = rel) -> dict[str, Any]:
                source_chunks: Iterable[bytes] = (
                    (buffered_small[path],) if path in buffered_small else open_stream(path)
                )
                return _stream_sha256(source_chunks)

            source = _call_with_retries(
                rel,
                _hash_source,
                retries=retries,
                base_delay_seconds=policy.retry_base_delay_seconds,
            )
            if source != {"bytes": previous["bytes"], "sha256": previous["sha256"]}:
                return _refused_snapshot_manifest(
                    f"reacquired-source-file-identity-conflict:{rel}", policy
                )
            manifest.append(previous)
            reused += 1
            print(
                f"[acquire] ({idx}/{len(ordered)}) reverified existing {rel}: "
                f"{previous['bytes']} bytes sha256={previous['sha256'][:16]}...",
                file=sys.stderr,
                flush=True,
            )
            continue

        print(
            f"[acquire] ({idx}/{len(ordered)}) streaming {rel} "
            f"(expected={expected if expected is not None else 'unknown'} bytes) -> s3://{bucket}/{key}",
            file=sys.stderr,
            flush=True,
        )
        result: dict[str, Any] = _call_with_retries(
            rel,
            functools.partial(_upload, entry),
            retries=retries,
            base_delay_seconds=policy.retry_base_delay_seconds,
        )

        head = s3.head_object(Bucket=bucket, Key=key)
        remote_len = int(head.get("ContentLength", -1))
        if remote_len != result["bytes"]:
            raise OSError(
                f"post-upload-head-size-mismatch:{key}:remote={remote_len}:local={result['bytes']}"
            )
        uploaded += 1
        manifest.append(
            {
                "path": rel,
                "bytes": result["bytes"],
                "sha256": result["sha256"],
                "multipart": result["multipart"],
                "parts": result["parts"],
            }
        )
        print(
            f"[acquire] ({idx}/{len(ordered)}) verified {rel}: "
            f"{result['bytes']} bytes sha256={result['sha256'][:16]}... parts={result['parts']}",
            file=sys.stderr,
            flush=True,
        )

    manifest.sort(key=lambda e: e["path"])
    summary = _finalize_scan_summary(
        manifest=manifest,
        skipped_files=skipped_files,
        issues=[],
        policy=policy,
        artifact_format=artifact_format,
        chat_template_path=chat_template_path,
    )

    # Verify the reported snapshotObjectKey itself exists in S3 after upload.
    entry_head = store.head(snapshot_object_key, s3)
    if entry_head is None or not isinstance(entry_head.get("contentLength"), int):
        raise OSError(f"snapshot-object-key-unverified:{snapshot_object_key}")

    manifest_doc = {
        "schema": "aivo.omniedu-snapshot-manifest/1",
        "generatedAtUtc": _now_utc(),
        "candidateSlug": candidate_slug,
        "sourceRevision": source_revision,
        "artifactId": artifact_id,
        "artifactFormat": artifact_format,
        "precision": _normalize_precision_segment(precision),
        "variantIdentityDigest": variant_digest,
        "snapshotPrefix": effective_prefix,
        "snapshotObjectKey": snapshot_object_key,
        "weightsDigest": summary["weightsDigest"],
        "tokenizerDigest": summary["tokenizerDigest"],
        "chatTemplateDigest": summary["chatTemplateDigest"],
        "processorDigest": summary["processorDigest"],
        "visionProjectorDigest": summary["visionProjectorDigest"],
        "licenseTextDigest": summary["licenseTextDigest"],
        "noticeDigest": summary["noticeDigest"],
        "fileCount": summary["fileCount"],
        "totalBytes": summary["totalBytes"],
        "files": manifest,
    }
    if existing_manifest is not None:
        existing_bytes, existing_doc = existing_manifest
        if _snapshot_manifest_identity(existing_doc) != _snapshot_manifest_identity(manifest_doc):
            return _refused_snapshot_manifest(
                f"reacquired-snapshot-manifest-identity-conflict:{manifest_key}", policy
            )
        manifest_bytes = existing_bytes
        manifest_digest = hashlib.sha256(manifest_bytes).hexdigest()
        reused += 1
    else:
        manifest_bytes = (json.dumps(manifest_doc, indent=2, sort_keys=True) + "\n").encode("utf-8")
        try:
            _publish_snapshot_manifest(store, s3, manifest_key, manifest_bytes)
        except StorageRefused as exc:
            raced_manifest = _read_s3_snapshot_manifest(
                s3, store, bucket, manifest_key, policy.max_json_bytes
            )
            if raced_manifest is None or (
                _snapshot_manifest_identity(raced_manifest[1])
                != _snapshot_manifest_identity(manifest_doc)
            ):
                return _refused_snapshot_manifest(f"snapshot-manifest-write-refused:{exc}", policy)
            manifest_bytes = raced_manifest[0]
            manifest_digest = hashlib.sha256(manifest_bytes).hexdigest()
            reused += 1
        else:
            manifest_digest = hashlib.sha256(manifest_bytes).hexdigest()
            uploaded += 1

    summary["uploadedObjects"] = uploaded
    summary["reusedObjects"] = reused
    summary["snapshotPrefix"] = effective_prefix
    summary["snapshotObjectKey"] = snapshot_object_key
    summary["snapshotManifestKey"] = manifest_key
    summary["snapshotManifestDigest"] = f"sha256:{manifest_digest}"
    summary["variantIdentityDigest"] = variant_digest
    return summary


def cmd_acquire_and_pin(args: argparse.Namespace) -> int:
    slug = args.candidate.strip()
    if slug not in _SAFE_CANDIDATES:
        print(
            json.dumps(
                {
                    "outcome": "refused",
                    "issues": [f"unsupported-candidate:{slug!r}:allowed={list(_SAFE_CANDIDATES)}"],
                },
                indent=2,
            )
        )
        return 2

    revision = args.revision.strip()
    if not IMMUTABLE_REVISION_RE.match(revision):
        print(
            json.dumps(
                {
                    "outcome": "refused",
                    "issues": [f"revision-must-be-40-hex-immutable-commit:{revision!r}"],
                },
                indent=2,
            )
        )
        return 2

    candidate_path = CANDIDATES_DIR / f"{slug}.json"
    doc = json.loads(candidate_path.read_text(encoding="utf-8"))
    intake_issues = validate_candidate_record(doc, require_pinned_for_execution=False)
    if intake_issues:
        print(json.dumps({"outcome": "refused", "issues": intake_issues}, indent=2))
        return 2

    matching = [
        a
        for a in doc.get("artifacts", [])
        if a.get("artifactFormat") == args.artifact_format and a.get("precision") == args.precision
    ]
    if not matching:
        print(
            json.dumps(
                {
                    "outcome": "refused",
                    "issues": [
                        f"artifact-variant-not-declared:{slug}:{args.artifact_format}:{args.precision}"
                    ],
                },
                indent=2,
            )
        )
        return 2

    repo_id = str(doc["modelRef"]).removeprefix("hf:")
    s3_prefix = build_snapshot_prefix(
        slug,
        revision,
        artifact_format=args.artifact_format,
        precision=args.precision,
    )
    plan_report: dict[str, Any] = {
        "schema": "aivo.omniedu-acquire-and-pin/1",
        "generatedAtUtc": _now_utc(),
        "mode": "apply" if args.apply else "dry_run_plan",
        "transferStrategy": "zero_disk_streaming_multipart",
        "candidateSlug": slug,
        "modelRef": doc["modelRef"],
        "sourceRevision": revision,
        "artifactId": matching[0]["artifactId"],
        "artifactFormat": args.artifact_format,
        "precision": args.precision,
        "targetBucket": args.bucket,
        "targetEndpointHost": args.endpoint_host,
        "targetSnapshotPrefix": s3_prefix,
        "forbiddenPatternsCount": len(_FORBIDDEN_IGNORE_PATTERNS),
        "weightsDownloaded": False,
        "uploadedObjects": 0,
    }

    if args.local_snapshot_dir:
        local_dir = Path(args.local_snapshot_dir)
        scan = scan_local_snapshot_dir(local_dir, artifact_format=args.artifact_format)
        if scan.get("valid"):
            variant_digest = _compute_variant_identity_digest(
                artifact_format=args.artifact_format,
                precision=args.precision,
                entries=scan["fileManifest"],
            )
            scoped_prefix = build_snapshot_prefix(
                slug,
                revision,
                artifact_format=args.artifact_format,
                precision=args.precision,
                variant_digest=variant_digest,
            )
            plan_report["targetSnapshotPrefix"] = scoped_prefix
            plan_report["variantIdentityDigest"] = variant_digest
            try:
                plan_report["snapshotObjectKey"] = _snapshot_object_key(
                    scoped_prefix, local_dir, scan["fileManifest"], args.artifact_format
                )
            except ValueError as exc:
                scan["valid"] = False
                scan["issues"].append(str(exc))
        plan_report["localScan"] = scan
        plan_report["outcome"] = "VERIFIED_LOCAL_DIR" if scan["valid"] else "REFUSED"
        if args.out:
            Path(args.out).write_text(json.dumps(plan_report, indent=2) + "\n", encoding="utf-8")
        print(json.dumps(plan_report, indent=2))
        return 0 if scan["valid"] else 2

    if not args.apply:
        plan_report["outcome"] = "DRY_RUN_PLAN_ONLY"
        plan_report["note"] = (
            "Dry-run plan only; no weights downloaded and no S3 objects written. "
            "Pass --apply with live HF + RunPod object-store credentials to execute."
        )
        if args.out:
            Path(args.out).write_text(json.dumps(plan_report, indent=2) + "\n", encoding="utf-8")
        print(json.dumps(plan_report, indent=2))
        return 0

    # Live apply path: requires huggingface_hub + boto3 + requests + object-store credentials.
    access_key = os.environ.get("AIVO_TRAINING_OBJECT_STORE_ACCESS_KEY", "").strip()
    secret_key = os.environ.get("AIVO_TRAINING_OBJECT_STORE_SECRET_KEY", "").strip()
    if not access_key or not secret_key:
        plan_report["outcome"] = "BLOCKED_REAL_ENV"
        plan_report["issues"] = ["missing-runpod-object-store-credentials"]
        if args.out:
            Path(args.out).write_text(json.dumps(plan_report, indent=2) + "\n", encoding="utf-8")
        print(json.dumps(plan_report, indent=2))
        return 2

    try:
        import requests  # type: ignore[import-untyped]
        from huggingface_hub import HfApi, hf_hub_url  # type: ignore[import-untyped]
        from huggingface_hub.hf_api import RepoFile  # type: ignore[import-untyped]
        from huggingface_hub.utils import build_hf_headers  # type: ignore[import-untyped]

        s3 = _build_runpod_s3_client(args.endpoint_host, access_key, secret_key)
    except ImportError as exc:
        plan_report["outcome"] = "BLOCKED_REAL_ENV"
        plan_report["issues"] = [f"missing-live-dependency:{exc.name}"]
        if args.out:
            Path(args.out).write_text(json.dumps(plan_report, indent=2) + "\n", encoding="utf-8")
        print(json.dumps(plan_report, indent=2))
        return 2
    except ValueError as exc:
        plan_report["outcome"] = "REFUSED"
        plan_report["issues"] = [str(exc)]
        if args.out:
            Path(args.out).write_text(json.dumps(plan_report, indent=2) + "\n", encoding="utf-8")
        print(json.dumps(plan_report, indent=2))
        return 2

    hf_token = os.environ.get("HF_TOKEN", "").strip() or None
    api = HfApi(token=hf_token)
    listed_files: list[dict[str, Any]] = []
    for node in api.list_repo_tree(repo_id=repo_id, revision=revision, recursive=True):
        if isinstance(node, RepoFile):
            lfs_info = getattr(node, "lfs", None)
            lfs_sha = (
                lfs_info.get("sha256")
                if isinstance(lfs_info, dict)
                else getattr(lfs_info, "sha256", None)
            )
            listed_files.append(
                {
                    "path": node.path,
                    "size": node.size,
                    "sha256": lfs_sha,
                    "blobId": getattr(node, "blob_id", None),
                }
            )

    headers = build_hf_headers(token=hf_token)
    headers["Accept-Encoding"] = "identity"

    def _open_hf_stream(rel_path: str) -> Iterable[bytes]:
        url = hf_hub_url(repo_id=repo_id, filename=rel_path, revision=revision)
        with requests.get(
            url, headers=headers, stream=True, allow_redirects=True, timeout=(30, 300)
        ) as resp:
            resp.raise_for_status()
            yield from resp.iter_content(chunk_size=4 * 1024 * 1024)

    scan = acquire_and_stream_to_s3(
        listed_files=listed_files,
        open_stream=_open_hf_stream,
        s3=s3,
        bucket=args.bucket,
        s3_prefix=s3_prefix,
        artifact_format=args.artifact_format,
        precision=args.precision,
        candidate_slug=slug,
        source_revision=revision,
        artifact_id=matching[0]["artifactId"],
        expected_manifest_key=matching[0].get("snapshotManifestKey"),
        expected_manifest_digest=matching[0].get("snapshotManifestDigest"),
        scope_prefix_by_variant_digest=True,
    )
    plan_report["weightsDownloaded"] = bool(
        scan.get("uploadedObjects", 0) > 0 or scan.get("reusedObjects", 0) > 1
    )
    plan_report["scan"] = {k: v for k, v in scan.items() if k != "fileManifest"}
    plan_report["fileManifest"] = scan.get("fileManifest", [])
    if not scan["valid"]:
        plan_report["outcome"] = str(scan.get("outcomeOverride") or "REFUSED_POLICY_VIOLATION")
        plan_report["issues"] = scan["issues"]
        if args.out:
            Path(args.out).write_text(json.dumps(plan_report, indent=2) + "\n", encoding="utf-8")
        print(json.dumps(plan_report, indent=2))
        return 2

    snapshot_object_key = str(scan["snapshotObjectKey"])
    plan_report["targetSnapshotPrefix"] = str(scan["snapshotPrefix"])
    plan_report["variantIdentityDigest"] = scan["variantIdentityDigest"]
    plan_report["uploadedObjects"] = int(scan["uploadedObjects"])
    plan_report["snapshotObjectKey"] = snapshot_object_key
    plan_report["snapshotManifestKey"] = str(scan["snapshotManifestKey"])
    plan_report["snapshotManifestDigest"] = str(scan["snapshotManifestDigest"])
    plan_report["pinningPatch"] = {
        "candidateFile": f"ml/model-stack-candidates/{slug}.json",
        "sourceRevision": revision,
        "artifactId": matching[0]["artifactId"],
        "weightsDigest": scan["weightsDigest"],
        "tokenizerDigest": scan["tokenizerDigest"],
        "chatTemplateDigest": scan["chatTemplateDigest"],
        "processorDigest": scan["processorDigest"],
        "visionProjectorDigest": scan["visionProjectorDigest"],
        "licenseTextDigest": scan["licenseTextDigest"],
        "noticeDigest": scan["noticeDigest"],
        "snapshotObjectKey": snapshot_object_key,
        "snapshotManifestKey": str(scan["snapshotManifestKey"]),
        "variantIdentityDigest": scan["variantIdentityDigest"],
    }
    plan_report["outcome"] = "ACQUIRED_AND_UPLOADED_PENDING_HUMAN_REVIEW"
    if args.out:
        Path(args.out).write_text(json.dumps(plan_report, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(plan_report, indent=2))
    return 0


def _invoke_deploy_cli(deploy_argv: list[str]) -> tuple[int, dict[str, Any]]:
    """Invoke ``infra/runpod/scripts/deploy.py`` in-process and capture JSON output."""
    import deploy as deploy_cli

    buf = io.StringIO()
    with contextlib.redirect_stdout(buf):
        rc = deploy_cli.main(deploy_argv)
    raw = buf.getvalue().strip()
    try:
        parsed = json.loads(raw) if raw else {}
    except json.JSONDecodeError:
        parsed = {"rawOutput": raw}
    return int(rc), parsed


def cmd_pod_lifecycle(args: argparse.Namespace) -> int:
    manifest_name = args.manifest.strip()
    if manifest_name not in _ALLOWED_POD_MANIFESTS:
        print(
            json.dumps(
                {
                    "outcome": "refused",
                    "issues": [
                        f"unknown-pod-manifest:{manifest_name!r}:allowed={list(_ALLOWED_POD_MANIFESTS)}"
                    ],
                },
                indent=2,
            )
        )
        return 2

    is_fake = bool(getattr(args, "fake", False))
    manifest_override = str(getattr(args, "manifest_path", "") or "").strip()
    if manifest_override:
        if not is_fake:
            print(
                json.dumps(
                    {
                        "outcome": "REFUSED",
                        "issues": ["manifest-path-override-requires-fake-rehearsal"],
                    },
                    indent=2,
                )
            )
            return 2
        manifest_path = Path(manifest_override)
    else:
        manifest_path = MODEL_STACK_RUNPOD_DIR / f"{manifest_name}.json"

    cfg = load_config_file(manifest_path)
    lifecycle = DeploymentLifecycle(FakeRunPodClient(), Path(tempfile.gettempdir()))
    desired = desired_state(cfg, lifecycle)
    execute_issues = cfg.validate_for_execute()

    report: dict[str, Any] = {
        "schema": "aivo.omniedu-pod-lifecycle/1",
        "generatedAtUtc": _now_utc(),
        "action": args.action,
        "lane": "rehearsal" if is_fake else "real",
        "manifest": f"infra/runpod/model-stack-2026-11/{manifest_name}.json",
        "podName": cfg.name,
        "workload": cfg.workload,
        "gpuProfile": cfg.gpu_profile,
        "dataCenterIds": list(cfg.data_center_ids),
        "costCeilingUsdPerHour": cfg.cost_ceiling_usd_per_hour,
        "budgetCapUsd": args.budget_cap_usd,
        "configDigest": desired["configDigest"],
        "renderedSpecDigest": desired["renderedSpecDigest"],
        "executeIssues": execute_issues,
    }

    if args.action == "plan":
        report["outcome"] = "PLAN_READY" if not execute_issues else "PLAN_BLOCKED_UNPINNED"
        if args.out:
            Path(args.out).write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
        print(json.dumps(report, indent=2))
        return 0

    state_dir_raw = str(getattr(args, "state_dir", "") or "").strip()
    budget_ledger_raw = str(getattr(args, "budget_ledger", "") or "").strip()
    receipts_dir_raw = str(getattr(args, "receipts_dir", "") or "").strip()
    pod_id = str(getattr(args, "pod_id", "") or "").strip()
    balancer_urls = str(getattr(args, "balancer_urls", "") or "").strip()

    if args.action == "create":
        issues: list[str] = []
        if args.confirm_paid_compute != PAID_COMPUTE_CONFIRMATION:
            issues.append(
                f"paid-compute-confirmation-required:pass --confirm-paid-compute {PAID_COMPUTE_CONFIRMATION}"
            )
        if args.budget_cap_usd <= 0 or args.budget_cap_usd > 500:
            issues.append(f"budget-cap-out-of-bounds:{args.budget_cap_usd}:1..500")
        if execute_issues:
            issues.extend(execute_issues)
        if not is_fake and not os.environ.get("AIVO_RUNPOD_API_KEY", "").strip():
            issues.append("missing-env:AIVO_RUNPOD_API_KEY")
        if not state_dir_raw:
            issues.append(
                "persistent-state-dir-required:pass --state-dir <OUTSIDE_REPO_SUPERVISOR_STATE_DIR>"
            )
        elif _inside_repo(Path(state_dir_raw)):
            issues.append("state-dir-inside-repository")
        if not budget_ledger_raw:
            issues.append(
                "persistent-budget-ledger-required:pass --budget-ledger <OUTSIDE_REPO_BUDGET_LEDGER>"
            )
        elif _inside_repo(Path(budget_ledger_raw)):
            issues.append("budget-ledger-inside-repository")
        if receipts_dir_raw and _inside_repo(Path(receipts_dir_raw)):
            issues.append("receipts-dir-inside-repository")
        elif (
            not is_fake
            and not receipts_dir_raw
            and not os.environ.get("AIVO_PRIVATE_EVIDENCE_DIR", "").strip()
        ):
            issues.append(
                "receipts-dir-required:set --receipts-dir or AIVO_PRIVATE_EVIDENCE_DIR outside repo"
            )

        if issues:
            report["outcome"] = "REFUSED"
            report["issues"] = issues
            if args.out:
                Path(args.out).write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
            print(json.dumps(report, indent=2))
            return 2

        deploy_argv = [
            "create",
            "--config",
            str(manifest_path),
            "--state-dir",
            state_dir_raw,
            "--budget-ledger",
            budget_ledger_raw,
            "--aggregate-cap-usd",
            str(args.budget_cap_usd),
        ]
        if receipts_dir_raw:
            deploy_argv += ["--receipts-dir", receipts_dir_raw]
        if is_fake:
            deploy_argv.append("--fake")

        rc, deploy_result = _invoke_deploy_cli(deploy_argv)
        report["stateDir"] = state_dir_raw
        report["budgetLedger"] = budget_ledger_raw
        report["deployExitCode"] = rc
        report["deployResult"] = deploy_result
        report["outcome"] = (
            "EXECUTED_REHEARSAL"
            if (rc == 0 and is_fake)
            else ("EXECUTED" if rc == 0 else "DEPLOY_FAILED")
        )
        if args.out:
            Path(args.out).write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
        print(json.dumps(report, indent=2))
        return rc

    # inspect / drain / terminate: execute via deploy.py with real guards (never a placeholder).
    if not is_fake and not os.environ.get("AIVO_RUNPOD_API_KEY", "").strip():
        report["outcome"] = "BLOCKED_REAL_ENV"
        report["issues"] = ["missing-env:AIVO_RUNPOD_API_KEY"]
        if args.out:
            Path(args.out).write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
        print(json.dumps(report, indent=2))
        return 2

    issues = []
    if not pod_id:
        issues.append(f"pod-id-required:pass --pod-id <POD_ID> for {args.action}")
    if args.action in ("drain", "terminate"):
        if not state_dir_raw:
            issues.append(f"persistent-state-dir-required:pass --state-dir for {args.action}")
        elif _inside_repo(Path(state_dir_raw)):
            issues.append("state-dir-inside-repository")
    if receipts_dir_raw and _inside_repo(Path(receipts_dir_raw)):
        issues.append("receipts-dir-inside-repository")
    elif (
        not is_fake
        and not receipts_dir_raw
        and not os.environ.get("AIVO_PRIVATE_EVIDENCE_DIR", "").strip()
    ):
        issues.append(
            "receipts-dir-required:set --receipts-dir or AIVO_PRIVATE_EVIDENCE_DIR outside repo"
        )
    if issues:
        report["outcome"] = "REFUSED"
        report["issues"] = issues
        if args.out:
            Path(args.out).write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
        print(json.dumps(report, indent=2))
        return 2

    deploy_argv = [
        args.action,
        "--config",
        str(manifest_path),
        "--pod-id",
        pod_id,
    ]
    if state_dir_raw:
        deploy_argv += ["--state-dir", state_dir_raw]
    if receipts_dir_raw:
        deploy_argv += ["--receipts-dir", receipts_dir_raw]
    if args.action == "drain" and balancer_urls:
        deploy_argv += ["--balancer-urls", balancer_urls]
    if is_fake:
        deploy_argv.append("--fake")

    rc, deploy_result = _invoke_deploy_cli(deploy_argv)
    report["deployExitCode"] = rc
    report["deployResult"] = deploy_result
    report["outcome"] = (
        "EXECUTED_REHEARSAL"
        if (rc == 0 and is_fake)
        else ("EXECUTED" if rc == 0 else "DEPLOY_FAILED")
    )
    if args.out:
        Path(args.out).write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(report, indent=2))
    return rc


def _load_verified_bakeoff_receipts(
    receipt_paths: list[str], candidate_slug: str
) -> tuple[list[dict[str, Any]], list[str]]:
    runs: list[dict[str, Any]] = []
    issues: list[str] = []
    for raw_path in receipt_paths:
        p = Path(raw_path)
        if not p.is_file():
            issues.append(f"bakeoff-receipt-missing:{raw_path}")
            continue
        try:
            doc = json.loads(p.read_text(encoding="utf-8"))
        except Exception as exc:
            issues.append(f"bakeoff-receipt-unparseable:{raw_path}:{type(exc).__name__}")
            continue
        if not isinstance(doc, dict):
            issues.append(f"bakeoff-receipt-not-object:{raw_path}")
            continue
        rec_candidate = str(doc.get("candidate") or doc.get("candidateSlug") or "").strip()
        if rec_candidate and rec_candidate != candidate_slug:
            issues.append(
                f"bakeoff-receipt-candidate-mismatch:{raw_path}:got={rec_candidate!r}:expected={candidate_slug!r}"
            )
            continue
        digest = str(doc.get("receiptDigest") or doc.get("executionDigest") or "").strip()
        if not digest.startswith("sha256:"):
            issues.append(f"bakeoff-receipt-missing-sha256-digest:{raw_path}")
            continue
        runs.append(
            {
                "receiptPath": str(p),
                "candidateSlug": rec_candidate or candidate_slug,
                "receiptDigest": digest,
                "status": str(doc.get("status") or doc.get("outcome") or "recorded"),
                "recordedAtUtc": doc.get("generatedAtUtc") or doc.get("recordedAtUtc"),
            }
        )
    return runs, issues


def cmd_bakeoff_preflight(args: argparse.Namespace) -> int:
    slug = args.candidate.strip()
    candidate_path = CANDIDATES_DIR / f"{slug}.json"
    if not candidate_path.is_file():
        print(json.dumps({"outcome": "refused", "issues": [f"unknown-candidate:{slug}"]}, indent=2))
        return 2
    doc = json.loads(candidate_path.read_text(encoding="utf-8"))
    prof = get_hardware_profile(args.hardware_profile)
    pinned_issues = validate_candidate_record(doc, require_pinned_for_execution=True)
    receipt_paths = list(getattr(args, "receipt", None) or [])
    executed_runs, receipt_issues = _load_verified_bakeoff_receipts(receipt_paths, slug)
    blockers = [*pinned_issues, *receipt_issues]
    report = {
        "schema": "aivo.omniedu-bakeoff-preflight/1",
        "generatedAtUtc": _now_utc(),
        "candidateSlug": slug,
        "modelRef": doc["modelRef"],
        "hardwareProfile": prof.to_dict(),
        "readyForLiveBakeoff": not blockers,
        "blockers": blockers,
        "executedRuns": executed_runs,
        "nextCommand": (
            "python3 ml/scripts/run_bakeoff_items.py "
            "--plan <SIGNED_PLAN_JSON> --expected-plan-digest <PINNED_SHA256> "
            f"--candidate {slug} --served-model-name {slug} --precision bf16 "
            "--endpoint http://127.0.0.1:8000 --items <PRIVATE_HOLDOUT_BANK> "
            "--item-bank-kind private-holdout --serving-record <SERVING_RECORD_JSON> "
            "--gpu-record <GPU_RECORD_JSON> --out <EXEC_RECORD_JSON> --receipt-out <RECEIPT_JSON>"
        ),
    }
    if args.out:
        Path(args.out).write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(report, indent=2))
    return 0 if not blockers else 3


def build_parser() -> argparse.ArgumentParser:
    ap = argparse.ArgumentParser(description=__doc__)
    sub = ap.add_subparsers(dest="cmd", required=True)

    p_acq = sub.add_parser("acquire-and-pin")
    p_acq.add_argument("--candidate", required=True, choices=_SAFE_CANDIDATES)
    p_acq.add_argument("--revision", required=True, help="Pinned 40-hex HF commit SHA")
    p_acq.add_argument("--artifact-format", default="safetensors", choices=("safetensors", "gguf"))
    p_acq.add_argument("--precision", default="bf16")
    p_acq.add_argument("--bucket", default="zwm555gmyp")
    p_acq.add_argument("--endpoint-host", default="s3api-us-ks-2.runpod.io")
    p_acq.add_argument("--local-snapshot-dir", default="")
    p_acq.add_argument("--apply", action="store_true")
    p_acq.add_argument("--out", default="")

    p_pod = sub.add_parser("pod-lifecycle")
    p_pod.add_argument(
        "--action", required=True, choices=("plan", "inspect", "create", "drain", "terminate")
    )
    p_pod.add_argument("--manifest", required=True, choices=_ALLOWED_POD_MANIFESTS)
    p_pod.add_argument("--budget-cap-usd", type=float, default=50.0)
    p_pod.add_argument("--confirm-paid-compute", default="")
    p_pod.add_argument("--state-dir", default="")
    p_pod.add_argument("--budget-ledger", default="")
    p_pod.add_argument("--receipts-dir", default="")
    p_pod.add_argument("--pod-id", default="")
    p_pod.add_argument("--balancer-urls", default="")
    p_pod.add_argument("--fake", action="store_true")
    p_pod.add_argument("--manifest-path", default="", help="Rehearsal-only (--fake) manifest path")
    p_pod.add_argument("--out", default="")

    p_bake = sub.add_parser("bakeoff-preflight")
    p_bake.add_argument("--candidate", required=True)
    p_bake.add_argument("--hardware-profile", default="runpod-a100-pcie-80gb-vllm-cuda")
    p_bake.add_argument(
        "--receipt",
        action="append",
        default=[],
        help="Optional verified bakeoff execution receipt JSON path(s) to ingest",
    )
    p_bake.add_argument("--out", default="")

    return ap


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    if args.cmd == "acquire-and-pin":
        return cmd_acquire_and_pin(args)
    if args.cmd == "pod-lifecycle":
        return cmd_pod_lifecycle(args)
    if args.cmd == "bakeoff-preflight":
        return cmd_bakeoff_preflight(args)
    return 2


if __name__ == "__main__":
    raise SystemExit(main())
