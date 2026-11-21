"""Artifact object store + checkpoint persistence probe (CC-02 §4, CC-03, C03).

Extends the Prompt-03 storage abstractions (``cache_sync`` is the ONE
serving-cache writer; this module is the TRAINING side and the
qualification probe):

  * :class:`ArtifactObjectStore` — put/get/exists over the IMMUTABLE,
    content-addressed key layout in :mod:`config`. ``put`` refuses a key
    outside the layout, a key whose embedded digest does not match the
    bytes, a principal without write access to that object class, and an
    overwrite with different bytes (write-once). A re-put of identical
    bytes is an idempotent no-op;
  * :class:`LocalDirArtifactStore` — a directory standing in for the
    store (tests, offline rehearsal); :class:`S3ArtifactStore` — the real
    transport (lazy boto3), which raises :class:`ObjectStoreUnavailable`
    without the principal's credentials → BLOCKED_REAL_ENV, never a pass;
  * C03 hardening of the S3 transport: ``exists``/``head`` treat ONLY a
    genuine 404 / NoSuchKey / NotFound as absence — a 403 / AccessDenied
    is :class:`StorageRefused`, a timeout or connection failure is
    :class:`ObjectStoreUnavailable`, anything else raises (never
    ``False``, so an error can never trigger an overwrite); ``put`` is
    ATOMIC — a conditional ``IfNoneMatch="*"`` create where the endpoint
    supports it, else a transactional catalog reservation
    (``<key>.reservation.<uuid>.json``, lexicographically first by
    creation time + uuid wins, the loser refuses ``write-conflict``) —
    and every commit is re-read (``head_object``: Content-Length and the
    recorded sha256 metadata must match). Nothing is ever deleted or
    overwritten;
  * :class:`StorageAccessClass` / :func:`store_for` — cache-sync,
    training-write, inference-read and evidence-sign are SEPARATE access
    classes bound to their principal; a mismatched principal is refused
    before a client exists, a read class can never put, and the cache
    synchronizer can only read released model classes;
  * the checkpoint persistence probe: a random NON-SECRET object written
    to the intended checkpoint path, its sha256 + a small manifest
    recorded, re-verified after a Pod restart (instance fingerprint must
    CHANGE) and — ``recreate`` — on a DIFFERENT Pod (instance fingerprint
    AND hashed Pod id must both change), round-tripped through the store
    into a clean directory, and a verifier self-test proving corrupted,
    truncated and wrong-digest objects are refused.

Stdlib-only (boto3 lazily).
"""

from __future__ import annotations

import hashlib
import json
import os
import shutil
import sys
import uuid
from dataclasses import dataclass
from datetime import UTC, datetime
from enum import StrEnum
from pathlib import Path
from typing import Any, Protocol

from aivo_runpod.cache_sync import ObjectStoreUnavailable
from aivo_runpod.config import (
    OBJECT_CLASS_IDS,
    PRINCIPALS,
    object_key_class,
    object_key_digest,
    principal_may,
    validate_object_key,
)
from aivo_runpod.storage_bindings import WEIGHTS_CACHE_OBJECT_CLASSES

_ML_SRC = Path(__file__).resolve().parents[3] / "ml" / "src"
if str(_ML_SRC) not in sys.path:
    sys.path.insert(0, str(_ML_SRC))

from aivo_ml.acquisition.cache import sha256_file  # noqa: E402

PROBE_FILENAME = "aivo-persistence-probe.bin"
PROBE_STATE_FILENAME = "aivo-persistence-probe.state.json"
DEFAULT_PROBE_BYTES = 4 * 1024 * 1024
BOOT_ID_PATH = Path("/proc/sys/kernel/random/boot_id")
#: PID 1's start time distinguishes container instances on ONE host: a
#: host-pinned RunPod stop/start never changes the host boot id, but it
#: always makes a new PID 1 (and a new container hostname).
PID1_STAT_PATH = Path("/proc/1/stat")
HOSTNAME_PATH = Path("/proc/sys/kernel/hostname")
POD_ID_ENV = "RUNPOD_POD_ID"

#: Credential env names per storage principal (values read at CALL time only).
PRINCIPAL_CREDENTIAL_ENV: dict[str, tuple[str, str]] = {
    "aivo-model-training-rw": (
        "AIVO_TRAINING_OBJECT_STORE_ACCESS_KEY",
        "AIVO_TRAINING_OBJECT_STORE_SECRET_KEY",
    ),
    "aivo-model-inference-ro": (
        "AIVO_MODEL_OBJECT_STORE_ACCESS_KEY",
        "AIVO_MODEL_OBJECT_STORE_SECRET_KEY",
    ),
}

#: Provider answers that mean "the object is absent" — and nothing else does.
_ABSENT_CODES: frozenset[str] = frozenset({"404", "NoSuchKey", "NotFound"})
_REFUSED_CODES: frozenset[str] = frozenset(
    {"403", "AccessDenied", "Forbidden", "InvalidAccessKeyId", "SignatureDoesNotMatch"}
)
_PRECONDITION_CODES: frozenset[str] = frozenset({"412", "PreconditionFailed"})
_TRANSPORT_ERROR_NAMES: frozenset[str] = frozenset(
    {
        "EndpointConnectionError",
        "ConnectTimeoutError",
        "ReadTimeoutError",
        "ConnectionClosedError",
        "NoCredentialsError",
        "PartialCredentialsError",
        "ConnectionError",
        "TimeoutError",
        "timeout",
    }
)


class StorageRefused(ValueError):
    """A write or read that the immutable layout / identity model forbids."""


def _now() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def _error_code(exc: BaseException) -> tuple[str | None, int | None]:
    """(error code, HTTP status) from a botocore-shaped exception, else Nones."""
    response = getattr(exc, "response", None)
    if not isinstance(response, dict):
        return None, None
    code = (response.get("Error") or {}).get("Code")
    status = (response.get("ResponseMetadata") or {}).get("HTTPStatusCode")
    try:
        status_int = int(status) if status is not None else None
    except (TypeError, ValueError):
        status_int = None
    return (str(code) if code else None), status_int


def _is_transport_error(exc: BaseException) -> bool:
    return type(exc).__name__ in _TRANSPORT_ERROR_NAMES or isinstance(
        exc, (TimeoutError, ConnectionError)
    )


# ── access classes ────────────────────────────────────────────────────


class StorageAccessClass(StrEnum):
    """Four SEPARATE ways the store is touched, each bound to one principal."""

    CACHE_SYNC = "cache-sync"
    TRAINING_WRITE = "training-write"
    INFERENCE_READ = "inference-read"
    EVIDENCE_SIGN = "evidence-sign"


ACCESS_CLASS_PRINCIPAL: dict[str, str] = {
    "cache-sync": "aivo-model-inference-ro",
    "training-write": "aivo-model-training-rw",
    "inference-read": "aivo-model-inference-ro",
    "evidence-sign": "aivo-model-training-rw",
}
ACCESS_CLASS_MAY_WRITE: dict[str, bool] = {
    "cache-sync": False,
    "training-write": True,
    "inference-read": False,
    "evidence-sign": True,
}
#: Object classes each access class may touch at all.
ACCESS_CLASS_OBJECT_CLASSES: dict[str, tuple[str, ...]] = {
    "cache-sync": WEIGHTS_CACHE_OBJECT_CLASSES,
    "training-write": tuple(OBJECT_CLASS_IDS),
    "inference-read": (
        "base-snapshots",
        "adapters",
        "pretrain-models",
        "export-bundles",
        "receipts",
        "scorecards",
        "rollback-targets",
    ),
    "evidence-sign": ("receipts", "scorecards", "rollback-targets"),
}


def enforce_access_class(access_class: str | None, key: str, access: str) -> None:
    """Refuse a put through a read class, or any object class outside the
    access class's remit. ``None`` = the legacy principal-only checks."""
    if access_class is None:
        return
    if access_class not in ACCESS_CLASS_PRINCIPAL:
        raise StorageRefused(f"unknown-access-class:{access_class}")
    if access == "write" and not ACCESS_CLASS_MAY_WRITE[access_class]:
        raise StorageRefused(f"access-class-read-only:{access_class}: it never writes the store")
    cls = object_key_class(key)
    class_id = cls.class_id if cls else "?"
    if class_id not in ACCESS_CLASS_OBJECT_CLASSES[access_class]:
        raise StorageRefused(f"access-class-object-class-refused:{access_class}:{class_id}")


def enforce_put(key: str, source: Path, principal: str, access_class: str | None = None) -> str:
    """Every reason a put must be refused, before any byte moves. Returns
    the bare-hex sha256 of ``source``."""
    issues = validate_object_key(key)
    if issues:
        raise StorageRefused("; ".join(issues))
    enforce_access_class(access_class, key, "write")
    if principal not in PRINCIPALS:
        raise StorageRefused(f"unknown-principal:{principal}")
    if not principal_may(principal, key, "write"):
        cls = object_key_class(key)
        raise StorageRefused(f"principal-may-not-write:{principal}:{cls.class_id if cls else '?'}")
    source = Path(source)
    if not source.is_file():
        raise StorageRefused(f"source-missing:{source.name}")
    actual = sha256_file(source)
    embedded = object_key_digest(key)
    if embedded is not None and len(embedded) == 64 and embedded != actual:
        raise StorageRefused(f"key-digest-mismatch:{embedded[:12]}!={actual[:12]}")
    return actual


def enforce_get(key: str, principal: str, access_class: str | None = None) -> None:
    issues = validate_object_key(key)
    if issues:
        raise StorageRefused("; ".join(issues))
    enforce_access_class(access_class, key, "read")
    if not principal_may(principal, key, "read"):
        cls = object_key_class(key)
        raise StorageRefused(f"principal-may-not-read:{principal}:{cls.class_id if cls else '?'}")


def _verify_downloaded(key: str, dest: Path) -> str:
    actual = sha256_file(dest)
    embedded = object_key_digest(key)
    if embedded is not None and len(embedded) == 64 and embedded != actual:
        dest.unlink(missing_ok=True)
        raise StorageRefused(f"downloaded-object-digest-mismatch:{embedded[:12]}!={actual[:12]}")
    return actual


class ArtifactObjectStore(Protocol):
    def put(self, key: str, source: Path) -> dict[str, Any]: ...

    def get(self, key: str, dest: Path) -> dict[str, Any]: ...

    def exists(self, key: str) -> bool: ...

    def identity(self) -> str: ...


@dataclass
class LocalDirArtifactStore:
    """A local directory standing in for the authoritative store."""

    root: Path
    principal: str = "aivo-model-training-rw"
    access_class: str | None = None

    def _target(self, key: str) -> Path:
        return Path(self.root) / key

    def put(self, key: str, source: Path) -> dict[str, Any]:
        digest = enforce_put(key, Path(source), self.principal, self.access_class)
        target = self._target(key)
        if target.exists():
            if sha256_file(target) == digest:
                return {"outcome": "already-present-identical", "key": key, "sha256": digest}
            raise StorageRefused(f"write-once-violation:{key}: object exists with different bytes")
        target.parent.mkdir(parents=True, exist_ok=True)
        tmp = target.with_name(target.name + ".part")
        shutil.copyfile(source, tmp)
        os.replace(tmp, target)
        os.chmod(target, 0o444)
        return {
            "outcome": "stored",
            "key": key,
            "sha256": digest,
            "byteSize": target.stat().st_size,
        }

    def get(self, key: str, dest: Path) -> dict[str, Any]:
        enforce_get(key, self.principal, self.access_class)
        source = self._target(key)
        if not source.is_file():
            raise FileNotFoundError(f"object-missing:{key}")
        dest = Path(dest)
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(source, dest)
        digest = _verify_downloaded(key, dest)
        return {"outcome": "fetched", "key": key, "sha256": digest, "byteSize": dest.stat().st_size}

    def exists(self, key: str) -> bool:
        return self._target(key).is_file()

    def identity(self) -> str:
        return f"local-dir:{self.principal}"


@dataclass
class S3ArtifactStore:
    """The approved object-store transport for ONE principal (lazy boto3).

    ``conditional_writes`` says whether the endpoint honours
    ``IfNoneMatch="*"`` on ``PutObject`` (AWS S3 does; the RunPod S3 API
    does not — it then uses the catalog-reservation protocol)."""

    bucket: str
    endpoint_url: str | None = None
    principal: str = "aivo-model-training-rw"
    conditional_writes: bool = False
    access_class: str | None = None

    @staticmethod
    def _provider_error(exc: Exception, operation: str, key: str) -> Exception:
        """A provider rejection (revoked/expired key, 403, bad signature) is a
        REFUSAL with a receipt — never a traceback, never a silent skip; an
        unreachable endpoint is BLOCKED_REAL_ENV. Classified by exception
        name so boto3 stays a lazy import."""
        name = type(exc).__name__
        if _is_transport_error(exc):
            return ObjectStoreUnavailable(f"object-store-unreachable:{name}:{operation}:{key}")
        return StorageRefused(f"provider-refused:{operation}:{key}:{name}")

    def _client(self) -> Any:
        names = PRINCIPAL_CREDENTIAL_ENV.get(self.principal)
        if names is None:
            raise ObjectStoreUnavailable(
                f"principal-has-no-object-store-credential:{self.principal}"
            )
        access = os.environ.get(names[0], "").strip()
        secret = os.environ.get(names[1], "").strip()
        if not access or not secret:
            raise ObjectStoreUnavailable(
                f"object-store credentials for {self.principal} are not configured "
                f"({names[0]}/{names[1]})"
            )
        try:
            import boto3  # lazy
        except ImportError as exc:
            raise ObjectStoreUnavailable("boto3 is not installed") from exc
        extra: dict[str, Any] = {}
        if self.endpoint_url:
            # Non-AWS endpoints (RunPod S3 API) need path-style addressing and
            # a SigV4 region derived from the host (s3api-<region>.runpod.io).
            from botocore.config import Config  # lazy

            host = self.endpoint_url.split("://", 1)[-1].split("/", 1)[0]
            first_label = host.split(".", 1)[0]
            region = first_label.removeprefix("s3api-") or "us-east-1"
            extra["config"] = Config(region_name=region, s3={"addressing_style": "path"})
        return boto3.client(
            "s3",
            endpoint_url=self.endpoint_url,
            aws_access_key_id=access,
            aws_secret_access_key=secret,
            **extra,
        )

    # ── reads ────────────────────────────────────────────────────────

    @staticmethod
    def _classify_head_failure(exc: Exception, key: str) -> None:
        """Return only for a GENUINE absence; raise for everything else.

        404 / NoSuchKey / NotFound → absent. 401/403 / AccessDenied → refused
        (a denied HEAD says nothing about the object). A timeout or
        connection failure → unavailable. Any other exception → refused
        with its name — never silently "absent"."""
        code, status = _error_code(exc)
        name = type(exc).__name__
        if code in _ABSENT_CODES or status == 404:
            return
        if code in _REFUSED_CODES or status in (401, 403):
            raise StorageRefused(f"provider-refused:head:{key}:{code or status}")
        if _is_transport_error(exc):
            raise ObjectStoreUnavailable(f"object-store-unreachable:{name}:head:{key}")
        raise StorageRefused(f"provider-error:head:{key}:{name}:{code or status or 'unclassified'}")

    def head(self, key: str, client: Any | None = None) -> dict[str, Any] | None:
        """The committed object's size / etag / metadata, or None ONLY when
        the provider says it does not exist."""
        client = client or self._client()
        try:
            response = client.head_object(Bucket=self.bucket, Key=key)
        except (StorageRefused, ObjectStoreUnavailable):
            raise
        except Exception as exc:
            self._classify_head_failure(exc, key)
            return None
        response = response if isinstance(response, dict) else {}
        return {
            "contentLength": response.get("ContentLength"),
            "etag": response.get("ETag"),
            "metadata": dict(response.get("Metadata") or {}),
        }

    def exists(self, key: str) -> bool:
        return self.head(key) is not None

    def _remote_digest(self, client: Any, key: str, near: Path) -> str:
        probe = Path(near).with_name(Path(near).name + ".remote")
        try:
            client.download_file(self.bucket, key, str(probe))
            return sha256_file(probe)
        except (StorageRefused, ObjectStoreUnavailable):
            raise
        except Exception as exc:
            raise self._provider_error(exc, "compare", key) from exc
        finally:
            probe.unlink(missing_ok=True)

    # ── writes ───────────────────────────────────────────────────────

    def _put_conditional(self, client: Any, key: str, source: Path, digest: str) -> str:
        """S3 conditional create: the provider refuses a second writer with
        412; identical bytes are a no-op, different bytes a refusal."""
        try:
            with source.open("rb") as body:
                client.put_object(
                    Bucket=self.bucket,
                    Key=key,
                    Body=body,
                    IfNoneMatch="*",
                    Metadata={"sha256": digest},
                )
        except (StorageRefused, ObjectStoreUnavailable):
            raise
        except Exception as exc:
            code, status = _error_code(exc)
            if code in _PRECONDITION_CODES or status == 412:
                if self._remote_digest(client, key, source) == digest:
                    return "already-present-identical"
                raise StorageRefused(
                    f"write-once-violation:{key}: object exists with different bytes"
                ) from exc
            raise self._provider_error(exc, "put", key) from exc
        return "stored"

    def _put_with_reservation(self, client: Any, key: str, source: Path, digest: str) -> str:
        """Transactional catalog reservation for endpoints without
        conditional writes (RunPod S3 API): write a tiny reservation
        object, re-list the reservations for this key, proceed only when
        ours is lexicographically first by (creation time, uuid)."""
        existing = self.head(key, client)  # raises on 403 / timeout — never "absent"
        if existing is not None:
            if self._remote_digest(client, key, source) == digest:
                return "already-present-identical"
            raise StorageRefused(f"write-once-violation:{key}: object exists with different bytes")
        token = uuid.uuid4().hex
        reservation_key = f"{key}.reservation.{token}.json"
        body = json.dumps(
            {
                "kind": "object-write-reservation/1",
                "key": key,
                "sha256": digest,
                "principal": self.principal,
                "token": token,
                "createdAt": _now(),
            },
            sort_keys=True,
        ).encode("utf-8")
        try:
            client.put_object(
                Bucket=self.bucket, Key=reservation_key, Body=body, ContentType="application/json"
            )
            listing = client.list_objects_v2(Bucket=self.bucket, Prefix=f"{key}.reservation.")
        except (StorageRefused, ObjectStoreUnavailable):
            raise
        except Exception as exc:
            raise self._provider_error(exc, "reserve", key) from exc
        contenders = sorted(
            (str(o.get("LastModified") or ""), str(o.get("Key") or ""))
            for o in (listing or {}).get("Contents") or []
            if isinstance(o, dict)
        )
        if not contenders or contenders[0][1] != reservation_key:
            raise StorageRefused(
                f"write-conflict:{key}: another writer holds the earlier reservation "
                f"({len(contenders)} contenders); nothing was uploaded"
            )
        if self.head(key, client) is not None:
            if self._remote_digest(client, key, source) == digest:
                return "already-present-identical"
            raise StorageRefused(f"write-conflict:{key}: an object appeared during reservation")
        try:
            client.upload_file(
                str(source), self.bucket, key, ExtraArgs={"Metadata": {"sha256": digest}}
            )
        except (StorageRefused, ObjectStoreUnavailable):
            raise
        except Exception as exc:
            raise self._provider_error(exc, "put", key) from exc
        return "stored"

    def put(self, key: str, source: Path, *, client: Any | None = None) -> dict[str, Any]:
        digest = enforce_put(key, Path(source), self.principal, self.access_class)
        source = Path(source)
        size = source.stat().st_size
        client = client if client is not None else self._client()
        if self.conditional_writes:
            outcome, protocol = (
                self._put_conditional(client, key, source, digest),
                "conditional-put",
            )
        else:
            outcome, protocol = (
                self._put_with_reservation(client, key, source, digest),
                "catalog-reservation",
            )
        if outcome == "already-present-identical":
            return {"outcome": outcome, "key": key, "sha256": digest, "writeProtocol": protocol}
        # Verify the COMMITTED bytes: a HEAD that is refused or times out
        # here is a failure of the put, not a success with a caveat.
        committed = self.head(key, client)
        if committed is None:
            raise StorageRefused(f"committed-object-missing:{key}: upload returned but HEAD is 404")
        issues: list[str] = []
        if committed.get("contentLength") != size:
            issues.append(f"content-length:{committed.get('contentLength')}!={size}")
        if committed.get("metadata", {}).get("sha256") != digest:
            issues.append("sha256-metadata-mismatch")
        if issues:
            raise StorageRefused(f"committed-object-mismatch:{key}:" + ";".join(issues))
        return {
            "outcome": "stored",
            "key": key,
            "sha256": digest,
            "byteSize": size,
            "writeProtocol": protocol,
            "committedVerified": True,
        }

    def get(self, key: str, dest: Path) -> dict[str, Any]:
        enforce_get(key, self.principal, self.access_class)
        client = self._client()
        dest = Path(dest)
        dest.parent.mkdir(parents=True, exist_ok=True)
        try:
            client.download_file(self.bucket, key, str(dest))
        except (StorageRefused, ObjectStoreUnavailable):
            raise
        except Exception as exc:  # boto3/botocore surface many types
            raise self._provider_error(exc, "get", key) from exc
        digest = _verify_downloaded(key, dest)
        return {"outcome": "fetched", "key": key, "sha256": digest, "byteSize": dest.stat().st_size}

    def identity(self) -> str:
        suffix = f":{self.access_class}" if self.access_class else ""
        return f"s3:{self.bucket}:{self.principal}{suffix}"


def store_for(
    access_class: str,
    principal: str,
    *,
    bucket: str | None = None,
    endpoint_url: str | None = None,
    local_root: Path | None = None,
    conditional_writes: bool = False,
) -> LocalDirArtifactStore | S3ArtifactStore:
    """A store bound to ONE access class. The principal must be the class's
    own; anything else is refused before a client is even built."""
    if access_class not in ACCESS_CLASS_PRINCIPAL:
        raise StorageRefused(f"unknown-access-class:{access_class}")
    expected = ACCESS_CLASS_PRINCIPAL[access_class]
    if principal != expected:
        raise StorageRefused(
            f"access-class-principal-mismatch:{access_class}:{principal}!={expected}"
        )
    if local_root is not None:
        return LocalDirArtifactStore(
            Path(local_root), principal=principal, access_class=access_class
        )
    if not bucket:
        raise StorageRefused(f"bucket-required:{access_class}")
    return S3ArtifactStore(
        bucket=bucket,
        endpoint_url=endpoint_url,
        principal=principal,
        conditional_writes=conditional_writes,
        access_class=access_class,
    )


# ── Checkpoint persistence probe ──────────────────────────────────────


def read_boot_id() -> str | None:
    try:
        return BOOT_ID_PATH.read_text(encoding="utf-8").strip() or None
    except OSError:
        return None


def boot_id_fingerprint() -> str | None:
    """sha256 of the boot id: a restart is detectable, the raw host
    identifier never lands in evidence."""
    raw = read_boot_id()
    return hashlib.sha256(raw.encode("utf-8")).hexdigest() if raw else None


def read_pid1_start() -> str | None:
    """PID 1's starttime (field 22 of /proc/1/stat, after the comm field)."""
    try:
        stat = PID1_STAT_PATH.read_text(encoding="utf-8")
        fields = stat.rsplit(")", 1)[1].split()
        return fields[19] if len(fields) > 19 else None
    except (OSError, IndexError):
        return None


def read_container_hostname() -> str | None:
    try:
        return HOSTNAME_PATH.read_text(encoding="utf-8").strip() or None
    except OSError:
        return None


def instance_fingerprint() -> str | None:
    """sha256 over (boot id, PID-1 start, hostname): changes on a HOST
    reboot AND on a container stop/start that keeps the host (RunPod
    stopped Pods are host-pinned, so the boot id alone is blind to a real
    Pod restart). Raw identifiers never land in evidence."""
    boot = read_boot_id()
    if not boot:
        return None
    parts = (boot, read_pid1_start() or "", read_container_hostname() or "")
    return hashlib.sha256("\x00".join(parts).encode("utf-8")).hexdigest()


def pod_identity_fingerprint(environ: dict[str, str] | None = None) -> str | None:
    """sha256 of ``RUNPOD_POD_ID``: a DIFFERENT Pod is detectable across a
    terminate-and-recreate, the raw id never lands in evidence."""
    env = os.environ if environ is None else environ
    raw = (env.get(POD_ID_ENV) or "").strip()
    return hashlib.sha256(raw.encode("utf-8")).hexdigest() if raw else None


def probe_manifest(sha256: str, byte_size: int) -> dict[str, Any]:
    """The tiny manifest written beside the probe; its digest is what a
    later Pod re-verifies (checkpoint + manifest must both survive)."""
    files = [{"path": PROBE_FILENAME, "sha256": sha256, "byteSize": byte_size}]
    canonical = json.dumps(files, sort_keys=True, separators=(",", ":")).encode("utf-8")
    return {"files": files, "manifestDigest": hashlib.sha256(canonical).hexdigest()}


def write_probe_object(
    directory: Path,
    size_bytes: int = DEFAULT_PROBE_BYTES,
    environ: dict[str, str] | None = None,
) -> dict[str, Any]:
    """A random, NON-SECRET object at the intended checkpoint path.

    Written atomically (tmp + rename) so a half-written probe can never be
    mistaken for a persisted one; fsynced so the restart test measures the
    volume, not the page cache."""
    directory = Path(directory)
    directory.mkdir(parents=True, exist_ok=True)
    target = directory / PROBE_FILENAME
    tmp = directory / (PROBE_FILENAME + ".part")
    digest = hashlib.sha256()
    remaining = size_bytes
    with tmp.open("wb") as handle:
        while remaining > 0:
            chunk = os.urandom(min(1 << 20, remaining))
            handle.write(chunk)
            digest.update(chunk)
            remaining -= len(chunk)
        handle.flush()
        os.fsync(handle.fileno())
    os.replace(tmp, target)
    # The object is named RELATIVE to the checkpoint directory: a machine
    # path is never evidence, and the state file lives beside the object.
    record = {
        "kind": "checkpoint-persistence-probe",
        "object": PROBE_FILENAME,
        "sha256": digest.hexdigest(),
        "byteSize": size_bytes,
        "manifest": probe_manifest(digest.hexdigest(), size_bytes),
        "writtenAt": _now(),
        "bootIdSha256": boot_id_fingerprint(),
        "instanceIdSha256": instance_fingerprint(),
        "podIdSha256": pod_identity_fingerprint(environ),
        "secret": False,
        "note": "random os.urandom bytes; carries no data, no secret",
    }
    state = directory / PROBE_STATE_FILENAME
    state.write_text(json.dumps(record, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    return record


def probe_object_path(directory: Path, state: dict[str, Any]) -> Path:
    """Where the probe object lives: beside its state file, by object name."""
    return Path(directory) / str(state.get("object") or PROBE_FILENAME)


def verify_probe_object(
    path: Path, expected_sha256: str, expected_size: int | None = None
) -> list[str]:
    """Issue list; empty = the bytes on disk are exactly the bytes written."""
    issues: list[str] = []
    path = Path(path)
    expected = (expected_sha256 or "").removeprefix("sha256:")
    if len(expected) != 64 or any(c not in "0123456789abcdef" for c in expected):
        return ["wrong-digest-format: expected 64 hex characters"]
    if not path.is_file():
        return [f"missing-file:{path.name}"]
    size = path.stat().st_size
    if expected_size is not None and size != expected_size:
        issues.append(f"size-mismatch:{size}!={expected_size} (truncated or grown)")
    if sha256_file(path) != expected:
        issues.append("sha256-mismatch: object corrupted or not the object written")
    return issues


def verify_probe_manifest(state: dict[str, Any]) -> list[str]:
    """The manifest recorded at write time must still describe the object
    and carry its own digest (a rewritten manifest is refused)."""
    manifest = state.get("manifest")
    if not isinstance(manifest, dict):
        return ["manifest-missing: state predates the manifest (re-run --phase write)"]
    expected = probe_manifest(str(state.get("sha256") or ""), int(state.get("byteSize") or 0))
    issues: list[str] = []
    if manifest.get("files") != expected["files"]:
        issues.append("manifest-files-mismatch")
    if manifest.get("manifestDigest") != expected["manifestDigest"]:
        issues.append("manifest-digest-mismatch")
    return issues


def restart_verification(directory: Path) -> dict[str, Any]:
    """Phase 2 of the persistence test: same digest AFTER a real restart."""
    directory = Path(directory)
    state_path = directory / PROBE_STATE_FILENAME
    if not state_path.is_file():
        return {
            "outcome": "FAIL",
            "issues": ["probe-state-missing: run the write phase first"],
        }
    state = json.loads(state_path.read_text(encoding="utf-8"))
    issues = verify_probe_object(
        probe_object_path(directory, state), state["sha256"], state.get("byteSize")
    )
    boot_before, boot_after = state.get("bootIdSha256"), boot_id_fingerprint()
    boot_changed = bool(boot_before and boot_after and boot_before != boot_after)
    inst_before, inst_after = state.get("instanceIdSha256"), instance_fingerprint()
    instance_changed = bool(inst_before and inst_after and inst_before != inst_after)
    restart_observed = boot_changed or instance_changed
    record: dict[str, Any] = {
        "kind": "checkpoint-persistence-restart-verification",
        "verifiedAt": _now(),
        "sha256": state["sha256"],
        "byteSize": state.get("byteSize"),
        "issues": issues,
        "restartObserved": restart_observed,
        "bootIdChanged": boot_changed,
        "instanceChanged": instance_changed,
    }
    if issues:
        record["outcome"] = "FAIL"
    elif not restart_observed:
        record["outcome"] = "HOLD"
        record["detail"] = (
            "digest verified but no restart observed (state predates instance "
            "fingerprinting: re-run the write phase, restart, then --phase post-restart)"
            if not inst_before
            else "digest verified but no restart observed (boot id and container instance "
            "unchanged): restart the Pod/container with the approved method, then re-run "
            "--phase post-restart"
        )
    else:
        record["outcome"] = "PASS"
    return record


def recreate_verification(directory: Path, environ: dict[str, str] | None = None) -> dict[str, Any]:
    """Phase ``recreate``: the checkpoint AND its manifest written on Pod A
    are re-verified on a DIFFERENT Pod — the container instance fingerprint
    AND the hashed Pod id must both have changed. A stop/start of the same
    Pod (same id) is HOLD, never PASS."""
    directory = Path(directory)
    state_path = directory / PROBE_STATE_FILENAME
    if not state_path.is_file():
        return {
            "kind": "checkpoint-persistence-recreate-verification",
            "outcome": "FAIL",
            "issues": ["probe-state-missing: run the write phase on the original Pod first"],
        }
    state = json.loads(state_path.read_text(encoding="utf-8"))
    issues = verify_probe_object(
        probe_object_path(directory, state), state["sha256"], state.get("byteSize")
    )
    issues += verify_probe_manifest(state)
    inst_before, inst_after = state.get("instanceIdSha256"), instance_fingerprint()
    instance_changed = bool(inst_before and inst_after and inst_before != inst_after)
    pod_before, pod_after = state.get("podIdSha256"), pod_identity_fingerprint(environ)
    pod_changed = bool(pod_before and pod_after and pod_before != pod_after)
    record: dict[str, Any] = {
        "kind": "checkpoint-persistence-recreate-verification",
        "verifiedAt": _now(),
        "sha256": state["sha256"],
        "byteSize": state.get("byteSize"),
        "manifestDigest": (state.get("manifest") or {}).get("manifestDigest"),
        "issues": issues,
        "instanceChanged": instance_changed,
        "podChanged": pod_changed,
        "podIdObservedOnBothSides": bool(pod_before and pod_after),
    }
    if issues:
        record["outcome"] = "FAIL"
    elif not (pod_before and pod_after):
        record["outcome"] = "HOLD"
        record["detail"] = (
            "digest and manifest verified, but RUNPOD_POD_ID was not observed on both Pods; "
            "run the write phase on Pod A and --phase recreate on Pod B with the Pod identity "
            "present"
        )
    elif not pod_changed:
        record["outcome"] = "HOLD"
        record["detail"] = (
            "digest and manifest verified on the SAME Pod id: a stop/start is not a "
            "terminate-and-recreate; terminate Pod A, create Pod B on the same volume, re-run"
        )
    elif not instance_changed:
        record["outcome"] = "HOLD"
        record["detail"] = "Pod id changed but the container instance fingerprint did not"
    else:
        record["outcome"] = "PASS"
    return record


def round_trip(
    store: ArtifactObjectStore, key: str, source: Path, clean_dir: Path
) -> dict[str, Any]:
    """Upload → download into a CLEAN directory → digest verified."""
    started = _now()
    record: dict[str, Any] = {
        "kind": "object-store-round-trip",
        "key": key,
        "storeIdentity": store.identity(),
        "startedAt": started,
    }
    try:
        put = store.put(key, Path(source))
        clean_dir = Path(clean_dir)
        if clean_dir.exists() and any(clean_dir.iterdir()):
            raise StorageRefused("download-dir-not-clean")
        dest = clean_dir / Path(key).name
        got = store.get(key, dest)
        expected = sha256_file(Path(source))
        issues = verify_probe_object(dest, expected, Path(source).stat().st_size)
        record.update(
            put=put,
            get=got,
            issues=issues,
            outcome="PASS" if not issues and got["sha256"] == expected else "FAIL",
            finishedAt=_now(),
        )
    except ObjectStoreUnavailable as exc:
        record.update(outcome="BLOCKED_REAL_ENV", issues=[str(exc)], finishedAt=_now())
    except (StorageRefused, FileNotFoundError, OSError) as exc:
        record.update(outcome="FAIL", issues=[f"{type(exc).__name__}: {exc}"], finishedAt=_now())
    return record


def tamper_self_test(work_dir: Path) -> dict[str, Any]:
    """Prove the verifier refuses corrupted, truncated and wrong-digest
    objects, and the store refuses an overwrite. A LOCAL proof about the
    verifier — scope-labelled, never Pod evidence."""
    work_dir = Path(work_dir)
    probe = write_probe_object(work_dir / "probe", size_bytes=64 * 1024)
    original = probe_object_path(work_dir / "probe", probe)
    data = original.read_bytes()

    corrupted = work_dir / "corrupted.bin"
    flipped = bytearray(data)
    flipped[len(flipped) // 2] ^= 0xFF
    corrupted.write_bytes(bytes(flipped))

    truncated = work_dir / "truncated.bin"
    truncated.write_bytes(data[:-1])

    results = {
        "corruptedRefused": bool(
            verify_probe_object(corrupted, probe["sha256"], probe["byteSize"])
        ),
        "truncatedRefused": bool(
            verify_probe_object(truncated, probe["sha256"], probe["byteSize"])
        ),
        "wrongDigestRefused": bool(
            verify_probe_object(original, "sha256:" + "f" * 64, probe["byteSize"])
        ),
        "malformedDigestRefused": bool(verify_probe_object(original, "latest", probe["byteSize"])),
        "intactAccepted": not verify_probe_object(original, probe["sha256"], probe["byteSize"]),
        "manifestAccepted": not verify_probe_manifest(probe),
        "rewrittenManifestRefused": bool(
            verify_probe_manifest({**probe, "manifest": {**probe["manifest"], "files": []}})
        ),
    }
    store = LocalDirArtifactStore(work_dir / "store")
    key = f"checkpoints/self-test/run-0/step-0/{probe['sha256']}/{PROBE_FILENAME}"
    store.put(key, original)
    second = store.put(key, original)
    results["identicalRePutIsNoOp"] = second["outcome"] == "already-present-identical"
    try:
        store.put(key, corrupted)
        results["overwriteRefused"] = False
    except StorageRefused as exc:
        results["overwriteRefused"] = "key-digest-mismatch" in str(exc) or "write-once" in str(exc)
    mutable_key = f"checkpoints/self-test/run-0/step-0/{probe['sha256']}/latest"
    try:
        store.put(mutable_key, original)
        results["mutableKeyRefused"] = False
    except StorageRefused:
        results["mutableKeyRefused"] = True
    ro = LocalDirArtifactStore(work_dir / "store", principal="aivo-model-inference-ro")
    try:
        ro.put(
            f"adapters/aivo-ali-pedagogy-v0.1/{probe['sha256']}/adapter_model.safetensors",
            original,
        )
        results["servingWriteRefused"] = False
    except StorageRefused:
        results["servingWriteRefused"] = True
    try:
        store_for("cache-sync", "aivo-model-training-rw", local_root=work_dir / "store")
        results["accessClassPrincipalRefused"] = False
    except StorageRefused:
        results["accessClassPrincipalRefused"] = True
    return {
        "kind": "storage-verifier-self-test",
        "scope": "verifier-self-test (local; proves the refusals, not the Pod volume)",
        "at": _now(),
        "checks": results,
        "outcome": "PASS" if all(results.values()) else "FAIL",
    }
