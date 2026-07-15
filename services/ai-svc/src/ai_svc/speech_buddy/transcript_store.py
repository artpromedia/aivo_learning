"""Durable per-tenant encrypted transcript persistence.

The contract — *write-only, ciphertext-only, tenant-scoped path* — is the
same for every backend:

- ``S3TranscriptStore`` (``s3_transcript_store``) is the object-store
  backend (S3 + customer-managed KMS key) and the ONLY backend permitted
  when ``AIVO_ENV``/``ENV``/``NODE_ENV`` says production or staging.
- ``FileTranscriptStore`` is the development default; it writes to
  ``$SPEECH_BUDDY_TRANSCRIPT_DIR`` (default ``./.data/speech-buddy``)
  under ``<tenant_id>/<session_id>.json``.
- ``InMemoryTranscriptStore`` is for tests.

The store NEVER receives plaintext. Callers must pass the
``EncryptedTranscript`` returned by ``encryption.encrypt_transcript`` —
i.e. AES-256-GCM ciphertext (or HKDF-XOR + HMAC fallback) bound to the
tenant id via the AAD / key derivation.

All backends also expose the DSAR surface used by the internal
governance routes (``routes/speech_buddy_dsar.py``): ``delete``,
``verified_delete``, ``dsar_export`` and ``list_session_ids``.
"""
from __future__ import annotations

import hashlib
import json
import logging
import os
import threading
from pathlib import Path
from typing import Any, Protocol

from .encryption import EncryptedTranscript
from .events import hash_learner_id

logger = logging.getLogger("ai-svc.speech_buddy.transcript_store")

_DEFAULT_DIR = Path(os.environ.get("SPEECH_BUDDY_TRANSCRIPT_DIR", ".data/speech-buddy"))

# Mirrored in s3_transcript_store (kept as literals here so the dev/file path
# never pays the boto3 import).
_BUCKET_ENV = "SPEECH_BUDDY_TRANSCRIPT_BUCKET"
_KMS_KEY_ENV = "SPEECH_BUDDY_TRANSCRIPT_KMS_KEY_ID"

# Environments in which only the S3 + KMS backend may hold learner
# transcripts. Any of AIVO_ENV / ENV / NODE_ENV naming one of these wins —
# a pod with NODE_ENV=production and AIVO_ENV unset must still fail closed.
_PRODUCTION_LIKE = frozenset({"production", "prod", "staging", "stage"})


def _deployment_env() -> str | None:
    """First production-like value among AIVO_ENV / ENV / NODE_ENV, if any."""
    for var in ("AIVO_ENV", "ENV", "NODE_ENV"):
        value = os.environ.get(var, "").strip().lower()
        if value in _PRODUCTION_LIKE:
            return value
    return None


def _require_dev_environment(store_name: str) -> None:
    env = _deployment_env()
    if env is not None:
        raise RuntimeError(
            f"{store_name} is not permitted in {env}: Speech Buddy transcripts must use "
            "S3TranscriptStore (set SPEECH_BUDDY_TRANSCRIPT_BUCKET and "
            "SPEECH_BUDDY_TRANSCRIPT_KMS_KEY_ID). There is no file/in-memory fallback."
        )


class TranscriptStore(Protocol):
    def put(
        self,
        *,
        session_id: str,
        transcript: EncryptedTranscript,
        learner_id: str | None = None,
    ) -> str: ...
    def get(self, *, tenant_id: str, session_id: str) -> EncryptedTranscript | None: ...


class FileTranscriptStore:
    """Atomic file-based store. One file per session, per tenant directory.

    Development only — construction refuses production/staging environments.
    """

    def __init__(self, root: Path | None = None) -> None:
        _require_dev_environment("FileTranscriptStore")
        self.root = Path(root or _DEFAULT_DIR)
        self._lock = threading.Lock()

    def _path(self, tenant_id: str, session_id: str) -> Path:
        # Tenant id used as directory; sanitised to a-z0-9_-.
        safe_tenant = "".join(c if c.isalnum() or c in "-_" else "_" for c in tenant_id)[:128]
        safe_session = "".join(c if c.isalnum() or c in "-_" else "_" for c in session_id)[:128]
        return self.root / safe_tenant / f"{safe_session}.json"

    def put(
        self,
        *,
        session_id: str,
        transcript: EncryptedTranscript,
        learner_id: str | None = None,
    ) -> str:
        path = self._path(transcript.tenant_id, session_id)
        envelope = transcript.to_dict()
        if learner_id:
            # Hashed (never raw) so DSAR export/delete can scope by learner.
            envelope["learner_id_hash"] = hash_learner_id(learner_id)
        with self._lock:
            path.parent.mkdir(parents=True, exist_ok=True)
            tmp = path.with_suffix(".json.tmp")
            tmp.write_text(json.dumps(envelope, separators=(",", ":")))
            tmp.replace(path)
        logger.info(
            "speech_buddy.transcript_persisted",
            extra={"tenant_id": transcript.tenant_id, "session_id": session_id, "bytes": path.stat().st_size},
        )
        return str(path)

    def get(self, *, tenant_id: str, session_id: str) -> EncryptedTranscript | None:
        path = self._path(tenant_id, session_id)
        if not path.exists():
            return None
        data = json.loads(path.read_text())
        # Tenant binding: the path tenant must match the ciphertext tenant.
        if data.get("tenant_id") != tenant_id:
            logger.warning("speech_buddy.transcript_tenant_mismatch", extra={"path": str(path)})
            return None
        return EncryptedTranscript(
            tenant_id=data["tenant_id"],
            nonce_b64=data["nonce"],
            ciphertext_b64=data["ciphertext"],
            algorithm=data.get("algorithm", "AES-256-GCM"),
        )

    # ── DSAR surface (dev parity with S3TranscriptStore) ─────────────────────

    def delete(self, *, tenant_id: str, session_id: str) -> None:
        self._path(tenant_id, session_id).unlink(missing_ok=True)

    def verified_delete(self, *, tenant_id: str, session_id: str) -> dict[str, Any]:
        path = self._path(tenant_id, session_id)
        existed = path.exists()
        path.unlink(missing_ok=True)
        return {
            "key": str(path),
            "sessionId": session_id,
            "existed": existed,
            "versionsDeleted": 1 if existed else 0,
            "verified": not path.exists(),
        }

    def list_session_ids(
        self,
        *,
        tenant_id: str,
        learner_id: str | None = None,
        session_prefix: str | None = None,
    ) -> list[str]:
        return [item["session_id"] for item in self.dsar_export(
            tenant_id=tenant_id, learner_id=learner_id, session_prefix=session_prefix
        )]

    def dsar_export(
        self,
        *,
        tenant_id: str,
        learner_id: str | None = None,
        session_prefix: str | None = None,
    ) -> list[dict[str, Any]]:
        tenant_dir = self._path(tenant_id, "x").parent
        learner_hash = hash_learner_id(learner_id) if learner_id else None
        items: list[dict[str, Any]] = []
        if not tenant_dir.is_dir():
            return items
        for path in sorted(tenant_dir.glob("*.json")):
            session_id = path.stem
            if session_prefix and not session_id.startswith(session_prefix):
                continue
            raw = path.read_bytes()
            data = json.loads(raw)
            if data.get("tenant_id") != tenant_id:
                continue
            if learner_hash is not None and data.get("learner_id_hash") != learner_hash:
                continue
            items.append(
                {
                    "key": str(path),
                    "session_id": session_id,
                    "sha256": hashlib.sha256(raw).hexdigest(),
                    "transcript": {k: v for k, v in data.items() if k != "learner_id_hash"},
                }
            )
        return items


class InMemoryTranscriptStore:
    """For tests. Construction refuses production/staging environments."""

    def __init__(self) -> None:
        _require_dev_environment("InMemoryTranscriptStore")
        self._items: dict[tuple[str, str], EncryptedTranscript] = {}
        self._learner_hashes: dict[tuple[str, str], str | None] = {}

    def put(
        self,
        *,
        session_id: str,
        transcript: EncryptedTranscript,
        learner_id: str | None = None,
    ) -> str:
        self._items[(transcript.tenant_id, session_id)] = transcript
        self._learner_hashes[(transcript.tenant_id, session_id)] = (
            hash_learner_id(learner_id) if learner_id else None
        )
        return f"memory://{transcript.tenant_id}/{session_id}"

    def get(self, *, tenant_id: str, session_id: str) -> EncryptedTranscript | None:
        return self._items.get((tenant_id, session_id))

    # ── DSAR surface (test parity with S3TranscriptStore) ────────────────────

    def delete(self, *, tenant_id: str, session_id: str) -> None:
        self._items.pop((tenant_id, session_id), None)
        self._learner_hashes.pop((tenant_id, session_id), None)

    def verified_delete(self, *, tenant_id: str, session_id: str) -> dict[str, Any]:
        existed = (tenant_id, session_id) in self._items
        self.delete(tenant_id=tenant_id, session_id=session_id)
        return {
            "key": f"memory://{tenant_id}/{session_id}",
            "sessionId": session_id,
            "existed": existed,
            "versionsDeleted": 1 if existed else 0,
            "verified": (tenant_id, session_id) not in self._items,
        }

    def list_session_ids(
        self,
        *,
        tenant_id: str,
        learner_id: str | None = None,
        session_prefix: str | None = None,
    ) -> list[str]:
        return [item["session_id"] for item in self.dsar_export(
            tenant_id=tenant_id, learner_id=learner_id, session_prefix=session_prefix
        )]

    def dsar_export(
        self,
        *,
        tenant_id: str,
        learner_id: str | None = None,
        session_prefix: str | None = None,
    ) -> list[dict[str, Any]]:
        learner_hash = hash_learner_id(learner_id) if learner_id else None
        items: list[dict[str, Any]] = []
        for (item_tenant, session_id), transcript in sorted(self._items.items()):
            if item_tenant != tenant_id:
                continue
            if session_prefix and not session_id.startswith(session_prefix):
                continue
            if learner_hash is not None and (
                self._learner_hashes.get((item_tenant, session_id)) != learner_hash
            ):
                continue
            payload = json.dumps(transcript.to_dict(), separators=(",", ":")).encode("utf-8")
            items.append(
                {
                    "key": f"memory://{tenant_id}/{session_id}",
                    "session_id": session_id,
                    "sha256": hashlib.sha256(payload).hexdigest(),
                    "transcript": transcript.to_dict(),
                }
            )
        return items


_default_store: TranscriptStore | None = None


def _select_store_for_env() -> TranscriptStore:
    """Boot-time backend selection.

    Production/staging: S3TranscriptStore or refuse to boot — a set
    ``SPEECH_BUDDY_TRANSCRIPT_DIR`` is NOT a fallback there (losing learner
    transcripts on pod restart, or holding them un-KMS'd on a node disk, is
    a compliance incident, not a degraded mode). Development opts into S3 by
    setting the bucket, else uses the file store.
    """
    env = _deployment_env()
    if env is not None:
        if not os.environ.get(_BUCKET_ENV) or not os.environ.get(_KMS_KEY_ENV):
            raise RuntimeError(
                f"Speech Buddy transcripts in {env} require the S3 + KMS object store: set "
                f"{_BUCKET_ENV} and {_KMS_KEY_ENV}. FileTranscriptStore/InMemoryTranscriptStore "
                f"are not permitted in {env}, and SPEECH_BUDDY_TRANSCRIPT_DIR is ignored."
            )
        from .s3_transcript_store import (
            S3TranscriptStore,
        )

        return S3TranscriptStore()
    if os.environ.get(_BUCKET_ENV):
        from .s3_transcript_store import S3TranscriptStore

        return S3TranscriptStore()
    return FileTranscriptStore()


def get_default_store() -> TranscriptStore:
    global _default_store  # noqa: PLW0603 - deliberate process-wide singleton (module cache)
    if _default_store is None:
        _default_store = _select_store_for_env()
    return _default_store


def set_default_store(store: TranscriptStore) -> None:
    global _default_store  # noqa: PLW0603 - deliberate process-wide singleton (module cache)
    _default_store = store


def __getattr__(name: str) -> Any:  # PEP 562 — lazy re-export, boto3 only when used
    if name in ("S3TranscriptStore", "TranscriptIntegrityError"):
        from . import (
            s3_transcript_store,
        )

        return getattr(s3_transcript_store, name)
    raise AttributeError(f"module {__name__!r} has no attribute {name!r}")


__all__ = [
    "FileTranscriptStore",
    "InMemoryTranscriptStore",
    "S3TranscriptStore",  # noqa: F822 — provided lazily via __getattr__ (PEP 562)
    "TranscriptIntegrityError",  # noqa: F822 — provided lazily via __getattr__ (PEP 562)
    "TranscriptStore",
    "get_default_store",
    "set_default_store",
]
