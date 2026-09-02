"""Raw landing zone — versioned, write-once, content-addressed storage (CC-24).

Keys (closed layout; every segment path-safe, no wildcards):

    raw/<source_id>/<version>/<sha256>            the bytes as served
    snapshots/<source_id>/<version>/<snapshot_id>.json   snapshot manifest (CC-25 shape + provenance)
    approvals/<source_id>/<version>/<snapshot_id>/<digest>.json   SIGNED human review of a snapshot
    tombstones/<source_id>/<version>/<digest>.json    SIGNED revocation / deletion marker
    receipts/<run_id>.json                        signed acquisition receipt
    ledgers/<run_id>.exclusions.jsonl             exclusion / failure ledger

Store rules (:class:`RawObjectStore`): a key is written ONCE — an
identical re-put is a no-op (idempotent runs), different bytes under an
existing key are refused (``WriteOnceViolation``), and a ``raw/`` key's
trailing digest must equal the content digest on write AND on read
(``ObjectCorrupt``). An approved snapshot can therefore never be
overwritten: new bytes land under a new digest, a new snapshot id, and
re-enter review (``reviewState: awaiting_review``).

Two implementations:

  * :class:`LocalRawObjectStore` — the filesystem test double. It says so:
    ``describe()`` reports ``authoritative: false, encryptionAtRest: "none"``
    and the downloader refuses to complete a run against it unless the
    caller passes ``fixture_mode`` (recorded on the receipt). A Pod
    filesystem is never authoritative storage.
  * :class:`S3RawObjectStore` — the authoritative object store (boto3,
    lazy). Opening it REQUIRES credentials by name from the environment and
    verifies the bucket posture — versioning ENABLED, Object Lock ENABLED,
    default encryption ``aws:kms`` — before a byte is written; every put is
    a conditional (``If-None-Match: *``) SSE-KMS write with a SHA-256
    checksum the store verifies. Without credentials it is
    ``RealObjectStoreUnavailable`` → BLOCKED_REAL_ENV, never a fallback.

Stdlib-only except the lazily imported boto3.
"""

from __future__ import annotations

import base64
import hashlib
import json
import os
import re
import shutil
import tempfile
from collections.abc import Mapping
from datetime import UTC, datetime
from pathlib import Path
from typing import Any, Protocol

from aivo_ml.acquisition.receipts import (
    canonicalize,
    find_credential_material,
    payload_digest,
    sign_document,
    verify_document_signature,
)
from aivo_ml.acquisition.receipts_corpus import canonical_url_issues
from aivo_ml.corpus.source_cards import SourceCardLedger
from aivo_ml.receipts import SigningKeyring

LANDING_ZONE_VERSION = "1.0.0"
RAW_SNAPSHOT_MANIFEST_VERSION = "1.0.0"
#: CC-25's snapshot manifest version — the landing zone writes exactly that shape.
CC25_SNAPSHOT_MANIFEST_VERSION = "1.0.0"

SNAPSHOT_REVIEW_STATES: tuple[str, ...] = (
    "awaiting_review",
    "approved",
    "superseded",
    "tombstoned",
)
SNAPSHOT_APPROVAL_KINDS: tuple[str, ...] = ("legal_rights", "educational_data")

_SOURCE_ID_RE = re.compile(r"^[a-z0-9][a-z0-9._:-]{2,63}$")
_VERSION_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$")
_SHA256_RE = re.compile(r"^[0-9a-f]{64}$")
_SEGMENT_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._:@+-]{0,199}$")
_KEY_PREFIXES: tuple[str, ...] = (
    "raw/",
    "snapshots/",
    "approvals/",
    "tombstones/",
    "receipts/",
    "ledgers/",
)
_SNAPSHOT_ID_RE = re.compile(r"^raw-[0-9a-f]{32}$")


class WriteOnceViolation(RuntimeError):
    """Different bytes under an existing key — refused, never overwritten."""


class ObjectCorrupt(RuntimeError):
    """Bytes read from the store do not hash to their key."""


class RealObjectStoreUnavailable(RuntimeError):
    """The authoritative store needs credentials / posture this environment lacks."""


class BucketPostureRefused(RuntimeError):
    """The bucket is not versioned + locked + KMS-encrypted."""


def sha256_hex(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def sha256_file(path: Path, chunk: int = 1 << 20) -> str:
    digest = hashlib.sha256()
    with Path(path).open("rb") as handle:
        while block := handle.read(chunk):
            digest.update(block)
    return digest.hexdigest()


def _now() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


# ── Keys ─────────────────────────────────────────────────────────────


def validate_key(key: str) -> list[str]:
    issues: list[str] = []
    if not any(key.startswith(p) for p in _KEY_PREFIXES):
        issues.append(f"key:outside-landing-zone-layout:{key[:80]!r}")
    parts = key.split("/")
    if len(parts) < 2 or any(not _SEGMENT_RE.match(p) or p in (".", "..") for p in parts):
        issues.append(f"key:unsafe-segment:{key[:80]!r}")
    if key.startswith("raw/"):
        if len(parts) != 4:
            issues.append("key:raw-layout:raw/<source_id>/<version>/<sha256>")
        else:
            if not _SOURCE_ID_RE.match(parts[1]):
                issues.append(f"key:raw:source-id-invalid:{parts[1]!r}")
            if not _VERSION_RE.match(parts[2]):
                issues.append(f"key:raw:version-invalid:{parts[2]!r}")
            if not _SHA256_RE.match(parts[3]):
                issues.append("key:raw:digest-invalid")
    return issues


def key_content_digest(key: str) -> str | None:
    if key.startswith("raw/"):
        parts = key.split("/")
        if len(parts) == 4 and _SHA256_RE.match(parts[3]):
            return parts[3]
    return None


def raw_object_key(source_id: str, version: str, sha256: str) -> str:
    key = f"raw/{source_id}/{version}/{sha256.lower()}"
    issues = validate_key(key)
    if issues:
        raise ValueError("; ".join(issues))
    return key


def snapshot_key(source_id: str, version: str, snapshot_id: str) -> str:
    key = f"snapshots/{source_id}/{version}/{snapshot_id}.json"
    issues = validate_key(key)
    if issues or not _SNAPSHOT_ID_RE.match(snapshot_id):
        raise ValueError("; ".join(issues) or f"snapshot id invalid: {snapshot_id!r}")
    return key


def _digest_key(prefix: str, doc: Mapping[str, Any]) -> str:
    return prefix + payload_digest(doc)[7:39] + ".json"


# ── Store protocol ───────────────────────────────────────────────────


class RawObjectStore(Protocol):
    def put(self, key: str, data: bytes) -> str: ...

    def put_file(self, key: str, path: Path) -> str: ...

    def get(self, key: str) -> bytes: ...

    def exists(self, key: str) -> bool: ...

    def list_keys(self, prefix: str) -> list[str]: ...

    def describe(self) -> dict[str, Any]: ...


def _check_put(key: str, digest: str) -> None:
    issues = validate_key(key)
    if issues:
        raise ValueError("; ".join(issues))
    expected = key_content_digest(key)
    if expected is not None and expected != digest:
        raise ValueError(f"key digest {expected[:16]}… != content digest {digest[:16]}…")


class LocalRawObjectStore:
    """Filesystem twin of the authoritative store's rules. NOT authoritative,
    NOT encrypted — and it says so in ``describe()``."""

    def __init__(self, root: str | Path) -> None:
        self.root = Path(root)
        self.root.mkdir(parents=True, exist_ok=True)
        self.audit: list[dict[str, str]] = []

    def describe(self) -> dict[str, Any]:
        return {
            "kind": "local",
            "authoritative": False,
            "encryptionAtRest": "none",
            "writeOnce": True,
            "versioned": False,
            "objectLock": False,
            "landingZoneVersion": LANDING_ZONE_VERSION,
        }

    def _path(self, key: str) -> Path:
        return self.root / Path(*key.split("/"))

    def _stage(self, target: Path) -> Path:
        """A UNIQUE staging file next to the target: concurrent puts of the
        same key (two workers landing identical bytes) never share a temp
        file — each one commits or discards its own."""
        target.parent.mkdir(parents=True, exist_ok=True)
        fd, name = tempfile.mkstemp(prefix=f".{target.name}.", suffix=".tmp", dir=target.parent)
        os.close(fd)
        return Path(name)

    def _commit(self, key: str, tmp: Path, digest: str) -> str:
        path = self._path(key)
        try:
            if path.exists():
                existing = sha256_file(path)
                if existing == digest:
                    self.audit.append({"op": "put-idempotent", "key": key})
                    return digest
                raise WriteOnceViolation(
                    f"write-once violation: {key!r} exists with different bytes"
                )
            tmp.replace(path)
        finally:
            tmp.unlink(missing_ok=True)
        os.chmod(path, 0o444)
        self.audit.append({"op": "put", "key": key})
        return digest

    def put(self, key: str, data: bytes) -> str:
        digest = sha256_hex(data)
        _check_put(key, digest)
        tmp = self._stage(self._path(key))
        try:
            tmp.write_bytes(data)
        except BaseException:
            tmp.unlink(missing_ok=True)
            raise
        return self._commit(key, tmp, digest)

    def put_file(self, key: str, path: Path) -> str:
        source = Path(path)
        digest = sha256_file(source)
        _check_put(key, digest)
        tmp = self._stage(self._path(key))
        try:
            shutil.copyfile(source, tmp)
            if sha256_file(tmp) != digest:
                raise ObjectCorrupt(f"{key}:digest-changed-during-copy")
        except BaseException:
            tmp.unlink(missing_ok=True)
            raise
        return self._commit(key, tmp, digest)

    def get(self, key: str) -> bytes:
        issues = validate_key(key)
        if issues:
            raise ValueError("; ".join(issues))
        path = self._path(key)
        if not path.is_file():
            raise FileNotFoundError(key)
        data = path.read_bytes()
        expected = key_content_digest(key)
        if expected is not None and sha256_hex(data) != expected:
            raise ObjectCorrupt(f"{key}:digest-mismatch-on-read")
        self.audit.append({"op": "get", "key": key})
        return data

    def exists(self, key: str) -> bool:
        return self._path(key).is_file()

    def list_keys(self, prefix: str) -> list[str]:
        base = self._path(prefix.rstrip("/")) if prefix else self.root
        if not base.exists():
            return []
        return sorted(
            p.relative_to(self.root).as_posix()
            for p in base.rglob("*")
            if p.is_file() and not p.name.endswith(".tmp")
        )


RAW_ZONE_CREDENTIAL_ENV: tuple[str, ...] = (
    "AIVO_RAW_ZONE_BUCKET",
    "AIVO_RAW_ZONE_KMS_KEY_ID",
    "AIVO_RAW_ZONE_ACCESS_KEY",
    "AIVO_RAW_ZONE_SECRET_KEY",
)
RAW_ZONE_OPTIONAL_ENV: tuple[str, ...] = ("AIVO_RAW_ZONE_ENDPOINT", "AIVO_RAW_ZONE_REGION")


class S3RawObjectStore:
    """The authoritative store. Constructed only from a client + posture check."""

    def __init__(self, client: Any, bucket: str, kms_key_id: str) -> None:
        if not bucket or not kms_key_id:
            raise RealObjectStoreUnavailable("bucket and KMS key id are required")
        self._client = client
        self._bucket = bucket
        self._kms_key_id = kms_key_id
        self.audit: list[dict[str, str]] = []
        self.verify_bucket_posture()

    @classmethod
    def open_from_env(cls, env: Mapping[str, str] | None = None) -> S3RawObjectStore:
        source = env if env is not None else os.environ
        missing = [name for name in RAW_ZONE_CREDENTIAL_ENV if not source.get(name)]
        if missing:
            raise RealObjectStoreUnavailable(
                "authoritative raw landing zone is BLOCKED_REAL_ENV here: missing "
                + ", ".join(missing)
                + " (run from the operator workstation that holds them)"
            )
        try:
            import boto3  # lazy: the gate stays importable without it
        except ImportError:
            raise RealObjectStoreUnavailable("boto3 is not installed in this environment") from None
        kwargs: dict[str, Any] = {
            "aws_access_key_id": source["AIVO_RAW_ZONE_ACCESS_KEY"],
            "aws_secret_access_key": source["AIVO_RAW_ZONE_SECRET_KEY"],
        }
        if source.get("AIVO_RAW_ZONE_ENDPOINT"):
            kwargs["endpoint_url"] = source["AIVO_RAW_ZONE_ENDPOINT"]
        if source.get("AIVO_RAW_ZONE_REGION"):
            kwargs["region_name"] = source["AIVO_RAW_ZONE_REGION"]
        client = boto3.client("s3", **kwargs)
        return cls(client, source["AIVO_RAW_ZONE_BUCKET"], source["AIVO_RAW_ZONE_KMS_KEY_ID"])

    def verify_bucket_posture(self) -> None:
        """Versioning ENABLED, Object Lock ENABLED, default SSE-KMS — else refused."""
        problems: list[str] = []
        try:
            versioning = self._client.get_bucket_versioning(Bucket=self._bucket)
            if versioning.get("Status") != "Enabled":
                problems.append("versioning-not-enabled")
        except Exception as exc:
            problems.append(f"versioning-unreadable:{type(exc).__name__}")
        try:
            lock = self._client.get_object_lock_configuration(Bucket=self._bucket)
            if (lock.get("ObjectLockConfiguration") or {}).get("ObjectLockEnabled") != "Enabled":
                problems.append("object-lock-not-enabled")
        except Exception as exc:
            problems.append(f"object-lock-unreadable:{type(exc).__name__}")
        try:
            enc = self._client.get_bucket_encryption(Bucket=self._bucket)
            rules = (enc.get("ServerSideEncryptionConfiguration") or {}).get("Rules") or []
            algos = {
                (r.get("ApplyServerSideEncryptionByDefault") or {}).get("SSEAlgorithm")
                for r in rules
            }
            if "aws:kms" not in algos:
                problems.append("default-encryption-not-sse-kms")
        except Exception as exc:
            problems.append(f"encryption-unreadable:{type(exc).__name__}")
        if problems:
            raise BucketPostureRefused(
                "raw landing zone bucket posture refused: " + ", ".join(problems)
            )

    def describe(self) -> dict[str, Any]:
        return {
            "kind": "s3",
            "authoritative": True,
            "encryptionAtRest": "sse-kms",
            "writeOnce": True,
            "versioned": True,
            "objectLock": True,
            "landingZoneVersion": LANDING_ZONE_VERSION,
        }

    def _put_body(self, key: str, digest: str, body: Any) -> str:
        """Conditional SSE-KMS write of ``body`` (bytes or an open binary
        file, which botocore streams — a landed object is never read into
        memory whole) with the SHA-256 the service verifies."""
        _check_put(key, digest)
        checksum = base64.b64encode(bytes.fromhex(digest)).decode("ascii")
        try:
            self._client.put_object(
                Bucket=self._bucket,
                Key=key,
                Body=body,
                IfNoneMatch="*",
                ServerSideEncryption="aws:kms",
                SSEKMSKeyId=self._kms_key_id,
                ChecksumSHA256=checksum,
            )
        except Exception as exc:
            code = (
                str(getattr(exc, "response", {}).get("Error", {}).get("Code", ""))
                or type(exc).__name__
            )
            if code not in ("PreconditionFailed", "412"):
                raise
            if self._remote_digest(key) == digest:
                self.audit.append({"op": "put-idempotent", "key": key})
                return digest
            raise WriteOnceViolation(
                f"write-once violation: {key!r} exists with different bytes"
            ) from None
        self.audit.append({"op": "put", "key": key})
        return digest

    def _remote_digest(self, key: str) -> str:
        """SHA-256 of the stored object, streamed in chunks."""
        response = self._client.get_object(Bucket=self._bucket, Key=key)
        digest = hashlib.sha256()
        body = response["Body"]
        while chunk := body.read(1 << 20):
            digest.update(chunk)
        self.audit.append({"op": "get", "key": key})
        return digest.hexdigest()

    def put(self, key: str, data: bytes) -> str:
        return self._put_body(key, sha256_hex(data), data)

    def put_file(self, key: str, path: Path) -> str:
        source = Path(path)
        digest = sha256_file(source)
        with source.open("rb") as handle:
            return self._put_body(key, digest, handle)

    def get(self, key: str) -> bytes:
        issues = validate_key(key)
        if issues:
            raise ValueError("; ".join(issues))
        response = self._client.get_object(Bucket=self._bucket, Key=key)
        data = response["Body"].read()
        expected = key_content_digest(key)
        if expected is not None and sha256_hex(data) != expected:
            raise ObjectCorrupt(f"{key}:digest-mismatch-on-read")
        self.audit.append({"op": "get", "key": key})
        return data

    def exists(self, key: str) -> bool:
        try:
            self._client.head_object(Bucket=self._bucket, Key=key)
        except Exception:
            return False
        return True

    def list_keys(self, prefix: str) -> list[str]:
        keys: list[str] = []
        token: str | None = None
        while True:
            kwargs: dict[str, Any] = {"Bucket": self._bucket, "Prefix": prefix}
            if token:
                kwargs["ContinuationToken"] = token
            page = self._client.list_objects_v2(**kwargs)
            keys.extend(str(item["Key"]) for item in page.get("Contents") or [])
            if not page.get("IsTruncated"):
                break
            token = page.get("NextContinuationToken")
        return sorted(keys)


def open_raw_store(spec: str, env: Mapping[str, str] | None = None) -> RawObjectStore:
    """``local:<dir>`` → the test double; ``s3`` → the authoritative store
    from named environment credentials; anything else is refused."""
    if spec.startswith("local:"):
        return LocalRawObjectStore(spec[len("local:") :])
    if spec == "s3":
        return S3RawObjectStore.open_from_env(env)
    raise RealObjectStoreUnavailable(
        f"unknown landing-zone spec {spec!r}: use 'local:<dir>' (test double) or 's3' "
        f"(authoritative; needs {', '.join(RAW_ZONE_CREDENTIAL_ENV)})"
    )


# ── Snapshots, approvals, tombstones ────────────────────────────────


def snapshot_identity(
    source_id: str,
    version: str,
    object_digests: list[str],
    terms_sha256: str,
    robots_sha256: str | None,
) -> str:
    """Content identity of a snapshot: bytes + terms. Plan / run / time are
    deliberately excluded so an identical re-acquisition is the SAME
    snapshot (idempotent), and any change of bytes or terms is a NEW one."""
    payload = {
        "sourceCardId": source_id,
        "sourceCardVersion": version,
        "objects": sorted(object_digests),
        "termsSnapshotSha256": terms_sha256,
        "robotsSnapshotSha256": robots_sha256,
    }
    return "raw-" + hashlib.sha256(canonicalize(payload).encode("utf-8")).hexdigest()[:32]


class LandingZone:
    """Governed operations over a :class:`RawObjectStore`."""

    def __init__(self, store: RawObjectStore) -> None:
        self.store = store

    # -- raw objects ----------------------------------------------------

    def put_raw_file(self, source_id: str, version: str, path: Path, sha256: str) -> str:
        key = raw_object_key(source_id, version, sha256)
        self.store.put_file(key, Path(path))
        return key

    def raw_exists(self, source_id: str, version: str, sha256: str) -> bool:
        return self.store.exists(raw_object_key(source_id, version, sha256))

    # -- snapshots ------------------------------------------------------

    def write_snapshot(self, manifest: Mapping[str, Any]) -> str:
        issues = validate_snapshot_manifest(manifest)
        if issues:
            raise ValueError("snapshot manifest invalid: " + "; ".join(issues))
        key = snapshot_key(
            str(manifest["sourceCardId"]),
            str(manifest["sourceCardVersion"]),
            str(manifest["snapshotId"]),
        )
        data = (json.dumps(manifest, indent=2, sort_keys=True) + "\n").encode("utf-8")
        if self.store.exists(key):
            existing = json.loads(self.store.get(key).decode("utf-8"))
            if _snapshot_identity_fields(existing) != _snapshot_identity_fields(dict(manifest)):
                raise WriteOnceViolation(
                    f"snapshot {manifest['snapshotId']} exists with different content"
                )
            return key  # same bytes+terms identity: idempotent
        self.store.put(key, data)
        return key

    def read_snapshot(self, source_id: str, version: str, snapshot_id: str) -> dict[str, Any]:
        raw = json.loads(
            self.store.get(snapshot_key(source_id, version, snapshot_id)).decode("utf-8")
        )
        return dict(raw)

    def list_snapshot_ids(self, source_id: str, version: str) -> list[str]:
        prefix = f"snapshots/{source_id}/{version}/"
        return sorted(
            k[len(prefix) : -5] for k in self.store.list_keys(prefix) if k.endswith(".json")
        )

    # -- approvals (human, signed; the downloader never writes these) -----

    def approvals(
        self, source_id: str, version: str, snapshot_id: str, keyring: SigningKeyring | None = None
    ) -> list[dict[str, Any]]:
        """Approval documents whose signatures VERIFY. Unverifiable = absent."""
        prefix = f"approvals/{source_id}/{version}/{snapshot_id}/"
        out: list[dict[str, Any]] = []
        for key in self.store.list_keys(prefix):
            doc = json.loads(self.store.get(key).decode("utf-8"))
            sig = doc.get("signature")
            if not isinstance(sig, Mapping):
                continue
            payload = {k: v for k, v in doc.items() if k != "signature"}
            if verify_document_signature(payload, dict(sig), keyring):
                continue
            out.append(doc)
        return out

    def approved_snapshot_ids(
        self, source_id: str, version: str, keyring: SigningKeyring | None = None
    ) -> list[str]:
        """Snapshot ids carrying BOTH approval kinds from distinct approvers."""
        approved: list[str] = []
        for snapshot_id in self.list_snapshot_ids(source_id, version):
            docs = self.approvals(source_id, version, snapshot_id, keyring)
            kinds: dict[str, set[str]] = {}
            for doc in docs:
                kinds.setdefault(str(doc.get("kind")), set()).add(str(doc.get("approver")))
            if (
                all(kinds.get(k) for k in SNAPSHOT_APPROVAL_KINDS)
                and len(set.union(*(kinds[k] for k in SNAPSHOT_APPROVAL_KINDS))) >= 2
            ):
                approved.append(snapshot_id)
        return approved

    def record_approval(
        self,
        source_id: str,
        version: str,
        snapshot_id: str,
        kind: str,
        approver: str,
        rationale: str,
        now_iso: str,
        keyring: SigningKeyring | None = None,
    ) -> str:
        if kind not in SNAPSHOT_APPROVAL_KINDS:
            raise ValueError(f"unknown approval kind {kind!r}")
        if "@" in approver or not approver.strip():
            raise ValueError("approver must be an opaque id")
        if self.tombstones(source_id, version):
            raise ValueError(
                f"{source_id}@{version} is tombstoned; nothing under it can be approved"
            )
        manifest = self.read_snapshot(source_id, version, snapshot_id)
        payload = {
            "kind": kind,
            "sourceCardId": source_id,
            "sourceCardVersion": version,
            "snapshotId": snapshot_id,
            "snapshotDigest": payload_digest(
                {k: v for k, v in manifest.items() if k != "signature"}
            ),
            "approver": approver,
            "rationale": rationale,
            "approvedAtUtc": now_iso,
        }
        doc = {**payload, "signature": sign_document(payload, approver, keyring, now_iso)}
        key = _digest_key(f"approvals/{source_id}/{version}/{snapshot_id}/", payload)
        self.store.put(key, (json.dumps(doc, indent=2, sort_keys=True) + "\n").encode("utf-8"))
        return key

    # -- tombstones / revocation propagation --------------------------

    def tombstones(self, source_id: str, version: str) -> list[dict[str, Any]]:
        prefix = f"tombstones/{source_id}/{version}/"
        return [json.loads(self.store.get(k).decode("utf-8")) for k in self.store.list_keys(prefix)]

    def tombstone(
        self,
        source_id: str,
        version: str,
        reason: str,
        actor: str,
        now_iso: str,
        keyring: SigningKeyring | None = None,
    ) -> str:
        """Append a SIGNED tombstone. Bytes are never deleted by the tool —
        a tombstone makes them unreadable to every governed consumer and is
        the evidence that they existed; physical deletion is an operator
        action against the versioned store."""
        payload = {
            "kind": "tombstone",
            "sourceCardId": source_id,
            "sourceCardVersion": version,
            "reason": reason,
            "actor": actor,
            "tombstonedAtUtc": now_iso,
            "snapshotIds": self.list_snapshot_ids(source_id, version),
        }
        doc = {**payload, "signature": sign_document(payload, actor, keyring, now_iso)}
        key = _digest_key(f"tombstones/{source_id}/{version}/", payload)
        if not self.store.exists(key):
            self.store.put(key, (json.dumps(doc, indent=2, sort_keys=True) + "\n").encode("utf-8"))
        return key

    def propagate_revocations(
        self,
        ledger: SourceCardLedger,
        actor: str,
        now_iso: str,
        keyring: SigningKeyring | None = None,
    ) -> list[str]:
        """Revocation hook: every REVOKED card revision (directly or via an
        ancestor) that has snapshots in the zone gets a tombstone. Idempotent."""
        written: list[str] = []
        for (sid, ver, _digest), row in sorted(ledger.revisions.items()):
            registry = row["registry"]
            if registry.get("state") != "revoked":
                continue
            if not self.list_snapshot_ids(sid, ver) or self.tombstones(sid, ver):
                continue
            via = registry.get("revokedViaAncestor")
            reason = "source-card-revoked" + (f":via:{via}" if via else "")
            written.append(self.tombstone(sid, ver, reason, actor, now_iso, keyring))
        return written

    # -- receipts / ledgers -------------------------------------------

    def write_receipt(self, run_id: str, doc: Mapping[str, Any]) -> str:
        leaks = find_credential_material(dict(doc))
        if leaks:
            raise ValueError(
                "refusing to store a receipt with credential material: " + "; ".join(leaks)
            )
        # One key per ATTEMPT of a run: a resumed run never overwrites the
        # receipt of the attempt it resumes — every attempt stays as evidence.
        key = f"receipts/{run_id}/{payload_digest(dict(doc))[7:39]}.json"
        self.store.put(key, (json.dumps(doc, indent=2, sort_keys=True) + "\n").encode("utf-8"))
        return key

    def write_ledger(self, run_id: str, lines: list[str]) -> str:
        data = ("\n".join(lines) + ("\n" if lines else "")).encode("utf-8")
        key = f"ledgers/{run_id}/{sha256_hex(data)[:32]}.exclusions.jsonl"
        self.store.put(key, data)
        return key


# ── Snapshot manifest shape ──────────────────────────────────────────

_SNAPSHOT_REQUIRED: tuple[str, ...] = (
    "snapshotManifestVersion",
    "rawZoneManifestVersion",
    "snapshotId",
    "sourceCardId",
    "sourceCardVersion",
    "sourceCardDigest",
    "termsSnapshotSha256",
    "purpose",
    "reviewState",
    "divergence",
    "objects",
    "acquisitionPlanDigest",
    "createdAtUtc",
    "connector",
)


def _snapshot_identity_fields(doc: Mapping[str, Any]) -> dict[str, Any]:
    return {
        "snapshotId": doc.get("snapshotId"),
        "sourceCardId": doc.get("sourceCardId"),
        "sourceCardVersion": doc.get("sourceCardVersion"),
        "termsSnapshotSha256": doc.get("termsSnapshotSha256"),
        "objects": sorted(str(o.get("sha256")) for o in doc.get("objects") or []),
    }


def snapshot_identity_fields(doc: Mapping[str, Any]) -> dict[str, Any]:
    """The fields that make two manifests the SAME snapshot (the write-once
    rule of :meth:`LandingZone.write_snapshot`, shared with ``register-run``)."""
    return _snapshot_identity_fields(doc)


def validate_snapshot_manifest(doc: Mapping[str, Any]) -> list[str]:
    issues: list[str] = []
    for name in _SNAPSHOT_REQUIRED:
        if name not in doc:
            issues.append(f"snapshot.{name}:required")
    if issues:
        return issues
    if doc["snapshotManifestVersion"] != CC25_SNAPSHOT_MANIFEST_VERSION:
        issues.append("snapshot.snapshotManifestVersion:unsupported")
    if not _SNAPSHOT_ID_RE.match(str(doc["snapshotId"])):
        issues.append("snapshot.snapshotId:invalid")
    if doc["reviewState"] not in SNAPSHOT_REVIEW_STATES:
        issues.append(f"snapshot.reviewState:unknown:{doc['reviewState']!r}")
    if not _SHA256_RE.match(str(doc["termsSnapshotSha256"])):
        issues.append("snapshot.termsSnapshotSha256:invalid")
    objects = doc["objects"]
    if not isinstance(objects, list) or not objects:
        issues.append("snapshot.objects:empty")
        return issues
    seen: set[str] = set()
    for i, obj in enumerate(objects):
        where = f"snapshot.objects[{i}]"
        key = str(obj.get("objectKey", ""))
        expected_key = (
            raw_object_key(
                str(doc["sourceCardId"]),
                str(doc["sourceCardVersion"]),
                str(obj.get("sha256", "0" * 64)),
            )
            if _SHA256_RE.match(str(obj.get("sha256", "")))
            else None
        )
        if expected_key is None or key != expected_key:
            issues.append(f"{where}.objectKey:not-content-addressed-under-this-source")
        if obj.get("path") != key:
            issues.append(f"{where}.path:must-equal-objectKey")
        if key in seen:
            issues.append(f"{where}.objectKey:duplicate")
        seen.add(key)
        for name in (
            "mediaType",
            "sourceCardId",
            "sourceCardVersion",
            "authorityId",
            "authorityVersion",
        ):
            if not str(obj.get(name) or "").strip():
                issues.append(f"{where}.{name}:required")
        if (
            obj.get("sourceCardId") != doc["sourceCardId"]
            or obj.get("sourceCardVersion") != doc["sourceCardVersion"]
        ):
            issues.append(f"{where}:card-binding-mismatch")
        issues.extend(canonical_url_issues(obj.get("finalUrl"), f"{where}.finalUrl"))
    expected_id = snapshot_identity(
        str(doc["sourceCardId"]),
        str(doc["sourceCardVersion"]),
        [str(o.get("sha256")) for o in objects],
        str(doc["termsSnapshotSha256"]),
        doc.get("robotsSnapshotSha256"),
    )
    if expected_id != doc["snapshotId"]:
        issues.append("snapshot.snapshotId:not-derived-from-content")
    return issues
