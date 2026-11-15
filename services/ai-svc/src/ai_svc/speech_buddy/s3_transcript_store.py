"""S3 + KMS object-store backend for Speech Buddy transcripts.

Production/staging persistence for the ``TranscriptStore`` contract —
*write-only, ciphertext-only, tenant-scoped path* — plus the DSAR surface
(``dsar_export`` / ``verified_delete``) that data-governance-svc drives
through ai-svc's ``/internal/speech-buddy/transcripts/*`` routes.

Layout and integrity:

- Objects live at ``tenants/<tenant_id>/speech-buddy/transcripts/<session_id>.json``.
  Both ids are validated against a safe charset so a hostile id can never
  splice into another tenant's key space.
- Every ``put`` is encrypted at rest with the customer-managed KMS key
  (``ServerSideEncryption="aws:kms"`` + ``SSEKMSKeyId``) and carries a
  SHA-256 checksum twice: base64 in ``ChecksumSHA256`` so S3 verifies the
  upload, and hex in object metadata so ``get``/``dsar_export`` can verify
  the download end-to-end. A mismatch raises ``TranscriptIntegrityError``.
- The store NEVER receives plaintext — callers pass the
  ``EncryptedTranscript`` produced by ``encryption.encrypt_transcript``
  (AES-256-GCM, tenant-bound AAD). KMS covers at-rest; the application
  layer keeps authenticated encryption.

Config (env):

- ``SPEECH_BUDDY_TRANSCRIPT_BUCKET``       — bucket name (required).
- ``SPEECH_BUDDY_TRANSCRIPT_KMS_KEY_ID``   — customer-managed KMS key id/arn/alias (required).
- ``AWS_ENDPOINT_URL_S3``                  — optional, for S3-compatible stores (MinIO/R2).
- ``AWS_REGION`` / ``AWS_DEFAULT_REGION``  — standard AWS region resolution.
"""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import logging
import os
import re
from datetime import UTC, datetime
from typing import Any

import boto3
from botocore.exceptions import ClientError

from .encryption import EncryptedTranscript
from .events import hash_learner_id

logger = logging.getLogger("ai-svc.speech_buddy.s3_transcript_store")

BUCKET_ENV = "SPEECH_BUDDY_TRANSCRIPT_BUCKET"
KMS_KEY_ENV = "SPEECH_BUDDY_TRANSCRIPT_KMS_KEY_ID"
ENDPOINT_ENV = "AWS_ENDPOINT_URL_S3"

_KEY_PREFIX_FMT = "tenants/{tenant_id}/speech-buddy/transcripts/"

# Tenant/session ids become S3 key segments. Reject anything outside a safe
# charset instead of silently rewriting (key injection — "../", "tenants/x" —
# must fail loudly, not be smuggled into another tenant's prefix).
_SAFE_ID = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$")

_MISSING_KEY_CODES = ("NoSuchKey", "NoSuchVersion", "404", "NotFound")


class TranscriptIntegrityError(RuntimeError):
    """Object bytes do not match the SHA-256 digest recorded at write time."""


def _validate_id(value: str, *, field: str) -> str:
    if not isinstance(value, str) or not _SAFE_ID.match(value):
        raise ValueError(
            f"{field} must match [A-Za-z0-9][A-Za-z0-9_-]{{0,127}} (got {value!r:.140})"
        )
    return value


def _is_missing_key_error(exc: ClientError) -> bool:
    return exc.response.get("Error", {}).get("Code") in _MISSING_KEY_CODES


class S3TranscriptStore:
    """Object-store transcript persistence: SSE-KMS at rest, SHA-256 verified.

    Implements the ``TranscriptStore`` contract (``put``/``get``) plus the
    DSAR methods (``delete``/``verified_delete``/``dsar_export``/
    ``list_session_ids``) used by the internal governance routes.
    """

    def __init__(
        self,
        *,
        bucket: str | None = None,
        kms_key_id: str | None = None,
        endpoint_url: str | None = None,
        region_name: str | None = None,
        client: Any = None,
    ) -> None:
        self.bucket = bucket or os.environ.get(BUCKET_ENV, "")
        self.kms_key_id = kms_key_id or os.environ.get(KMS_KEY_ENV, "")
        if not self.bucket:
            raise RuntimeError(f"{BUCKET_ENV} is required for S3TranscriptStore")
        if not self.kms_key_id:
            raise RuntimeError(
                f"{KMS_KEY_ENV} is required for S3TranscriptStore — transcripts must be "
                "encrypted at rest with the customer-managed KMS key"
            )
        if client is not None:
            self._s3 = client
        else:
            kwargs: dict[str, Any] = {}
            endpoint = endpoint_url or os.environ.get(ENDPOINT_ENV)
            if endpoint:
                kwargs["endpoint_url"] = endpoint
            region = (
                region_name
                or os.environ.get("AWS_REGION")
                or os.environ.get("AWS_DEFAULT_REGION")
            )
            if region:
                kwargs["region_name"] = region
            self._s3 = boto3.client("s3", **kwargs)

    # ── keys ─────────────────────────────────────────────────────────────────

    def _prefix(self, tenant_id: str) -> str:
        return _KEY_PREFIX_FMT.format(tenant_id=_validate_id(tenant_id, field="tenant_id"))

    def _key(self, tenant_id: str, session_id: str) -> str:
        return self._prefix(tenant_id) + f"{_validate_id(session_id, field='session_id')}.json"

    @staticmethod
    def _session_id_of(key: str) -> str:
        return key.rsplit("/", 1)[-1].removesuffix(".json")

    # ── TranscriptStore contract ─────────────────────────────────────────────

    def put(
        self,
        *,
        session_id: str,
        transcript: EncryptedTranscript,
        learner_id: str | None = None,
    ) -> str:
        key = self._key(transcript.tenant_id, session_id)
        payload = json.dumps(transcript.to_dict(), separators=(",", ":")).encode("utf-8")
        digest = hashlib.sha256(payload).digest()
        # Hashed learner id (never the raw id — metadata travels as cleartext
        # headers) lets DSAR export/delete scope by learner within a tenant.
        metadata = {"sha256": digest.hex()}
        if learner_id:
            metadata["learner-id-hash"] = hash_learner_id(learner_id)
        self._s3.put_object(
            Bucket=self.bucket,
            Key=key,
            Body=payload,
            ContentType="application/json",
            ServerSideEncryption="aws:kms",
            SSEKMSKeyId=self.kms_key_id,
            ChecksumSHA256=base64.b64encode(digest).decode("ascii"),
            Metadata=metadata,
        )
        logger.info(
            "speech_buddy.transcript_persisted",
            extra={"tenant_id": transcript.tenant_id, "session_id": session_id, "bytes": len(payload)},
        )
        return f"s3://{self.bucket}/{key}"

    def get(self, *, tenant_id: str, session_id: str) -> EncryptedTranscript | None:
        key = self._key(tenant_id, session_id)
        try:
            resp = self._s3.get_object(Bucket=self.bucket, Key=key)
        except ClientError as exc:
            if _is_missing_key_error(exc):
                return None
            raise
        body = resp["Body"].read()
        self._verify_sha256(key, body, (resp.get("Metadata") or {}).get("sha256"))
        data = json.loads(body)
        # Tenant binding: the key tenant must match the ciphertext tenant.
        if data.get("tenant_id") != tenant_id:
            logger.warning("speech_buddy.transcript_tenant_mismatch", extra={"key": key})
            return None
        return EncryptedTranscript(
            tenant_id=data["tenant_id"],
            nonce_b64=data["nonce"],
            ciphertext_b64=data["ciphertext"],
            algorithm=data.get("algorithm", "AES-256-GCM"),
        )

    # ── integrity ────────────────────────────────────────────────────────────

    @staticmethod
    def _verify_sha256(key: str, body: bytes, recorded_hex: str | None) -> str:
        actual = hashlib.sha256(body).hexdigest()
        # Constant-time compare on encoded bytes: hmac.compare_digest on two
        # str values raises TypeError for a non-ASCII value, so a tampered or
        # corrupted metadata entry surfaced as a crash instead of an
        # integrity failure.
        recorded = (
            recorded_hex.encode("utf-8", "surrogatepass") if isinstance(recorded_hex, str) else b""
        )
        if not recorded or not hmac.compare_digest(recorded, actual.encode("ascii")):
            raise TranscriptIntegrityError(
                f"transcript object {key!r} failed SHA-256 verification "
                f"(recorded={recorded_hex!r}, actual={actual!r})"
            )
        return actual

    # ── deletion ─────────────────────────────────────────────────────────────

    def delete(self, *, tenant_id: str, session_id: str) -> None:
        """Versioned delete: a delete marker on versioned buckets, a plain
        delete otherwise. Use :meth:`verified_delete` for DSAR erasure —
        this alone leaves prior versions recoverable."""
        key = self._key(tenant_id, session_id)
        self._s3.delete_object(Bucket=self.bucket, Key=key)
        logger.info("speech_buddy.transcript_deleted", extra={"key": key})

    def _versioning_active(self) -> bool:
        status = self._s3.get_bucket_versioning(Bucket=self.bucket).get("Status")
        # Suspended buckets can still hold old versions — purge those too.
        return status in ("Enabled", "Suspended")

    def _version_refs(self, key: str) -> list[dict[str, str]]:
        refs: list[dict[str, str]] = []
        paginator = self._s3.get_paginator("list_object_versions")
        for page in paginator.paginate(Bucket=self.bucket, Prefix=key):
            for entry in page.get("Versions", []) + page.get("DeleteMarkers", []):
                if entry["Key"] == key:  # Prefix match can over-match longer keys.
                    refs.append({"Key": key, "VersionId": entry["VersionId"]})
        return refs

    def verified_delete(self, *, tenant_id: str, session_id: str) -> dict[str, Any]:
        """Delete a transcript object and verify it is unrecoverable.

        On versioned (or suspended) buckets every version and delete marker
        for the key is enumerated and permanently removed, then
        ``list_object_versions`` is re-checked for the key. Finally the key
        must no longer be retrievable via ``get_object``. Returns
        ``{"key", "sessionId", "existed", "versionsDeleted", "verified"}``.
        """
        key = self._key(tenant_id, session_id)
        existed = self._head_exists(key)
        versions_deleted = 0
        if self._versioning_active():
            refs = self._version_refs(key)
            for start in range(0, len(refs), 1000):  # delete_objects caps at 1000
                self._s3.delete_objects(
                    Bucket=self.bucket,
                    Delete={"Objects": refs[start : start + 1000], "Quiet": True},
                )
            versions_deleted = len(refs)
            verified = not self._version_refs(key)
        else:
            self._s3.delete_object(Bucket=self.bucket, Key=key)
            versions_deleted = 1 if existed else 0
            verified = True
        verified = verified and not self._retrievable(key)
        if not verified:
            logger.error("speech_buddy.transcript_delete_unverified", extra={"key": key})
        return {
            "key": key,
            "sessionId": session_id,
            "existed": existed,
            "versionsDeleted": versions_deleted,
            "verified": verified,
        }

    def _head_exists(self, key: str) -> bool:
        try:
            self._s3.head_object(Bucket=self.bucket, Key=key)
            return True
        except ClientError as exc:
            if _is_missing_key_error(exc):
                return False
            raise

    def _retrievable(self, key: str) -> bool:
        try:
            self._s3.get_object(Bucket=self.bucket, Key=key)
            return True
        except ClientError as exc:
            if _is_missing_key_error(exc):
                return False
            raise

    # ── DSAR export / listing ────────────────────────────────────────────────

    def list_session_ids(
        self,
        *,
        tenant_id: str,
        learner_id: str | None = None,
        session_prefix: str | None = None,
    ) -> list[str]:
        """Session ids stored for a tenant, optionally narrowed to one learner
        (matched via the hashed-learner metadata written by :meth:`put`) or a
        session-id prefix. Objects written without learner metadata are only
        returned for tenant-wide listings — they cannot be attributed."""
        prefix = self._prefix(tenant_id)
        if session_prefix:
            prefix += _validate_id(session_prefix, field="session_prefix")
        learner_hash = hash_learner_id(learner_id) if learner_id else None
        session_ids: list[str] = []
        paginator = self._s3.get_paginator("list_objects_v2")
        for page in paginator.paginate(Bucket=self.bucket, Prefix=prefix):
            for obj in page.get("Contents", []):
                key = obj["Key"]
                if not key.endswith(".json"):
                    continue
                if learner_hash is not None:
                    head = self._s3.head_object(Bucket=self.bucket, Key=key)
                    if (head.get("Metadata") or {}).get("learner-id-hash") != learner_hash:
                        continue
                session_ids.append(self._session_id_of(key))
        return session_ids

    def dsar_export(
        self,
        *,
        tenant_id: str,
        learner_id: str | None = None,
        session_prefix: str | None = None,
    ) -> list[dict[str, Any]]:
        """Fetch every transcript object in scope, integrity-verified.

        Returns ``[{"key", "session_id", "sha256", "transcript"}]`` where
        ``transcript`` is the ciphertext envelope (``EncryptedTranscript``
        dict) — plaintext never leaves the encryption layer. Raises
        ``TranscriptIntegrityError`` if any object fails verification: a
        DSAR export must not silently omit tampered records.
        """
        prefix = self._prefix(tenant_id)
        learner_hash = hash_learner_id(learner_id) if learner_id else None
        items: list[dict[str, Any]] = []
        for session_id in self.list_session_ids(
            tenant_id=tenant_id, learner_id=None, session_prefix=session_prefix
        ):
            key = prefix + f"{session_id}.json"
            resp = self._s3.get_object(Bucket=self.bucket, Key=key)
            metadata = resp.get("Metadata") or {}
            if learner_hash is not None and metadata.get("learner-id-hash") != learner_hash:
                continue
            body = resp["Body"].read()
            sha256 = self._verify_sha256(key, body, metadata.get("sha256"))
            data = json.loads(body)
            if data.get("tenant_id") != tenant_id:
                logger.warning("speech_buddy.transcript_tenant_mismatch", extra={"key": key})
                continue
            items.append(
                {"key": key, "session_id": session_id, "sha256": sha256, "transcript": data}
            )
        return items


def utc_now_iso() -> str:
    """Timestamp helper shared by the DSAR routes (export manifests)."""
    return datetime.now(UTC).isoformat()


__all__ = [
    "BUCKET_ENV",
    "ENDPOINT_ENV",
    "KMS_KEY_ENV",
    "S3TranscriptStore",
    "TranscriptIntegrityError",
    "utc_now_iso",
]
