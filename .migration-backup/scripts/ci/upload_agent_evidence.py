#!/usr/bin/env python3
# =============================================================================
# upload_agent_evidence.py
# -----------------------------------------------------------------------------
# Step 3 of the agent-certification pipeline (docs/quality/agent-certification.md):
#
#   eval run -> evidence JSONL -> [THIS SCRIPT: upload -> manifest -> SEAL] ->
#   verify-agent-scorecard.mjs -> sealed scorecard artifact -> deploy mount
#
# Uploads the raw-evidence JSONL produced by the live eval suite to
# S3-compatible storage with SSE-KMS or SSE-C, writes the evidence manifest
# JSON next to the
# scorecard, and SEALS the scorecard: embeds {bucket, key, sha256(manifest
# file)} as evidenceManifest and flips status unsealed -> certified.
#
# Object key layout (immutable, digest-addressed):
#   agent-eval/{gitSha}/{aiSvcImageDigest}/evidence.jsonl
#
# Fail-closed contract (mirrors scripts/ci/build-release-manifest.mjs):
#   - evidence sha256 must match the scorecard's evidenceSha256
#   - bucket + the configured encryption key are REQUIRED; no plaintext fallback
#   - only an "unsealed" scorecard (produced under
#     AGENT_EVAL_REQUIRE_IMAGE_DIGEST=1) can be sealed; uncertified-local
#     artifacts are refused by seal_scorecard()
#
# Python + boto3 (preinstalled in CI); sealing logic is imported from the
# single source of truth, services/ai-svc/src/ai_svc/certification/scorecard.py.
#
# Usage:
#   python3 scripts/ci/upload_agent_evidence.py \
#     --evidence .sweep/agent-eval-evidence/evidence.jsonl \
#     --scorecard .sweep/agent-eval-evidence/agent-eval-scorecard.json
#   (bucket/encryption settings come from AGENT_EVAL_EVIDENCE_* variables)
# =============================================================================

from __future__ import annotations

import argparse
import datetime as _dt
import json
import os
import pathlib
import re
import sys

_REPO_ROOT = pathlib.Path(__file__).resolve().parents[2]
sys.path.insert(0, str(_REPO_ROOT / "services" / "ai-svc" / "src"))

from ai_svc.certification.scorecard import (  # noqa: E402
    STATUS_UNSEALED,
    ScorecardError,
    dump_scorecard,
    load_scorecard,
    sha256_file,
    sha256_hex,
)

BUCKET_ENV = "AGENT_EVAL_EVIDENCE_BUCKET"
KMS_KEY_ENV = "AGENT_EVAL_EVIDENCE_KMS_KEY_ID"
ENDPOINT_ENV = "AGENT_EVAL_EVIDENCE_ENDPOINT_URL"
ENCRYPTION_MODE_ENV = "AGENT_EVAL_EVIDENCE_ENCRYPTION"
SSE_C_KEY_ENV = "AGENT_EVAL_EVIDENCE_SSE_C_KEY"

SSE_KMS = "sse-kms"
SSE_C = "sse-c"


def die(msg: str) -> None:
    sys.stderr.write(f"ERROR: {msg}\n")
    raise SystemExit(1)


def object_key(scorecard: dict) -> str:
    """Immutable evidence address: bound to the commit AND the exact ai-svc
    image digest the eval certified."""
    git_sha = scorecard.get("gitSha")
    digest = scorecard.get("aiSvcImageDigest")
    if not git_sha or not digest:
        raise ScorecardError(
            "scorecard is missing gitSha/aiSvcImageDigest — cannot address evidence"
        )
    return f"agent-eval/{git_sha}/{digest}/evidence.jsonl"


def build_manifest(
    *,
    bucket: str,
    key: str,
    evidence_sha256: str,
    size_bytes: int,
    encryption: dict,
    uploaded_at: str | None = None,
) -> dict:
    manifest = {
        "bucket": bucket,
        "key": key,
        "sha256": evidence_sha256,
        "sizeBytes": size_bytes,
        "uploadedAt": uploaded_at
        or _dt.datetime.now(tz=_dt.UTC).isoformat().replace("+00:00", "Z"),
    }
    manifest.update(encryption)
    return manifest


def sse_c_key_bytes(value: str | bytes | None) -> bytes:
    if isinstance(value, bytes):
        key = value
    elif isinstance(value, str) and re.fullmatch(r"[0-9a-fA-F]{64}", value):
        key = bytes.fromhex(value)
    else:
        raise ScorecardError(
            f"{SSE_C_KEY_ENV} must be exactly 64 hexadecimal characters (32 bytes)"
        )
    if len(key) != 32:
        raise ScorecardError(f"{SSE_C_KEY_ENV} must decode to exactly 32 bytes")
    return key


def upload_and_seal(
    *,
    evidence_path: pathlib.Path,
    scorecard_path: pathlib.Path,
    manifest_path: pathlib.Path,
    bucket: str,
    kms_key_id: str | None = None,
    encryption_mode: str = SSE_KMS,
    sse_c_key: str | bytes | None = None,
    endpoint_url: str | None = None,
    region: str | None = None,
    s3_client=None,
) -> dict:
    """The full step: upload evidence -> write manifest -> seal scorecard.

    ``s3_client`` is injectable for tests (moto). Returns the sealed scorecard.
    """
    if not evidence_path.is_file():
        die(f"evidence file not found: {evidence_path}")
    scorecard = load_scorecard(scorecard_path)

    if scorecard.get("status") != STATUS_UNSEALED:
        die(
            f"scorecard status is {scorecard.get('status')!r} — only an 'unsealed' "
            "scorecard (produced with AGENT_EVAL_REQUIRE_IMAGE_DIGEST=1) can be "
            "sealed; local uncertified scorecards are never certified"
        )

    evidence_sha = sha256_file(evidence_path)
    if evidence_sha != scorecard.get("evidenceSha256"):
        die(
            "evidence file hash does not match the scorecard's evidenceSha256 "
            f"({evidence_sha} != {scorecard.get('evidenceSha256')}) — refusing to "
            "upload mismatched evidence"
        )
    size_bytes = evidence_path.stat().st_size
    if size_bytes == 0:
        die("evidence file is empty — a certification run must record round-trips")

    key = object_key(scorecard)

    if encryption_mode == SSE_KMS:
        if not kms_key_id:
            raise ScorecardError(f"{KMS_KEY_ENV} is required for {SSE_KMS}")
        encryption_args = {
            "ServerSideEncryption": "aws:kms",
            "SSEKMSKeyId": kms_key_id,
        }
        encryption_manifest = {
            "encryptionMode": SSE_KMS,
            "encryptionAlgorithm": "aws:kms",
            "kmsKeyId": kms_key_id,
        }
    elif encryption_mode == SSE_C:
        customer_key = sse_c_key_bytes(sse_c_key)
        encryption_args = {
            "SSECustomerAlgorithm": "AES256",
            "SSECustomerKey": customer_key,
        }
        encryption_manifest = {
            "encryptionMode": SSE_C,
            "encryptionAlgorithm": "AES256",
            "sseCustomerKeySha256": sha256_hex(customer_key),
        }
    else:
        raise ScorecardError(
            f"unsupported evidence encryption mode {encryption_mode!r}; "
            f"expected {SSE_KMS!r} or {SSE_C!r}"
        )

    if s3_client is None:
        import boto3  # deferred so --help works without boto3

        s3_client = boto3.client("s3", endpoint_url=endpoint_url or None, region_name=region)

    with evidence_path.open("rb") as f:
        s3_client.put_object(
            Bucket=bucket,
            Key=key,
            Body=f,
            ContentType="application/x-ndjson",
            Metadata={
                "git-sha": str(scorecard.get("gitSha")),
                "ai-svc-image-digest": str(scorecard.get("aiSvcImageDigest")),
                "evidence-sha256": evidence_sha,
            },
            **encryption_args,
        )

    manifest = build_manifest(
        bucket=bucket,
        key=key,
        evidence_sha256=evidence_sha,
        size_bytes=size_bytes,
        encryption=encryption_manifest,
    )
    manifest_bytes = (json.dumps(manifest, indent=2, sort_keys=True) + "\n").encode("utf-8")
    manifest_path.parent.mkdir(parents=True, exist_ok=True)
    manifest_path.write_bytes(manifest_bytes)
    manifest_sha = sha256_hex(manifest_bytes)

    # Seal AFTER upload+manifest, through the single source of truth.
    from ai_svc.certification.scorecard import seal_scorecard

    sealed = seal_scorecard(scorecard, manifest=manifest, manifest_sha256=manifest_sha)
    dump_scorecard(sealed, scorecard_path)

    sys.stdout.write(
        "Evidence uploaded and scorecard sealed:\n"
        f"  s3://{bucket}/{key}\n"
        f"  evidence sha256={evidence_sha} sizeBytes={size_bytes}\n"
        f"  manifest={manifest_path} (sha256={manifest_sha})\n"
        f"  scorecard={scorecard_path} (status=certified)\n"
    )
    return sealed


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--evidence", required=True, help="evidence JSONL from the eval run")
    parser.add_argument("--scorecard", required=True, help="unsealed scorecard JSON to seal")
    parser.add_argument(
        "--manifest-out",
        default=None,
        help="manifest output path (default: agent-eval-evidence-manifest.json next to the scorecard)",
    )
    parser.add_argument("--bucket", default=os.environ.get(BUCKET_ENV))
    parser.add_argument("--kms-key-id", default=os.environ.get(KMS_KEY_ENV))
    parser.add_argument(
        "--encryption-mode",
        choices=(SSE_KMS, SSE_C),
        default=os.environ.get(ENCRYPTION_MODE_ENV, SSE_KMS),
    )
    parser.add_argument(
        "--sse-c-key-hex",
        default=os.environ.get(SSE_C_KEY_ENV),
        help=f"32-byte SSE-C key as 64 hex characters (prefer {SSE_C_KEY_ENV})",
    )
    parser.add_argument(
        "--endpoint-url",
        default=os.environ.get(ENDPOINT_ENV),
        help="S3-compatible endpoint override (e.g. MinIO); default AWS",
    )
    parser.add_argument("--region", default=os.environ.get("AWS_REGION"))
    args = parser.parse_args(argv)

    if not args.bucket:
        die(f"missing --bucket (or {BUCKET_ENV}) — evidence upload is mandatory for sealing")
    if args.encryption_mode == SSE_KMS and not args.kms_key_id:
        die(f"missing --kms-key-id (or {KMS_KEY_ENV}) for {SSE_KMS}")
    if args.encryption_mode == SSE_C and not args.sse_c_key_hex:
        die(f"missing --sse-c-key-hex (or {SSE_C_KEY_ENV}) for {SSE_C}")

    scorecard_path = pathlib.Path(args.scorecard)
    manifest_path = (
        pathlib.Path(args.manifest_out)
        if args.manifest_out
        else scorecard_path.parent / "agent-eval-evidence-manifest.json"
    )
    try:
        upload_and_seal(
            evidence_path=pathlib.Path(args.evidence),
            scorecard_path=scorecard_path,
            manifest_path=manifest_path,
            bucket=args.bucket,
            kms_key_id=args.kms_key_id,
            encryption_mode=args.encryption_mode,
            sse_c_key=args.sse_c_key_hex,
            endpoint_url=args.endpoint_url,
            region=args.region,
        )
    except ScorecardError as exc:
        die(str(exc))


if __name__ == "__main__":
    main()
