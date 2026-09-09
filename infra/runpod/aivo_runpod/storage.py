"""Artifact object store + checkpoint persistence probe (CC-02 §4, CC-03).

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
  * the checkpoint persistence probe: a random NON-SECRET object written
    to the intended checkpoint path, its sha256 recorded, re-verified after
    a Pod restart (boot id must CHANGE), round-tripped through the store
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
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path
from typing import Any, Protocol

from aivo_runpod.cache_sync import ObjectStoreUnavailable
from aivo_runpod.config import (
    PRINCIPALS,
    object_key_class,
    object_key_digest,
    principal_may,
    validate_object_key,
)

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


class StorageRefused(ValueError):
    """A write or read that the immutable layout / identity model forbids."""


def _now() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def enforce_put(key: str, source: Path, principal: str) -> str:
    """Every reason a put must be refused, before any byte moves. Returns
    the bare-hex sha256 of ``source``."""
    issues = validate_object_key(key)
    if issues:
        raise StorageRefused("; ".join(issues))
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


def enforce_get(key: str, principal: str) -> None:
    issues = validate_object_key(key)
    if issues:
        raise StorageRefused("; ".join(issues))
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

    def _target(self, key: str) -> Path:
        return Path(self.root) / key

    def put(self, key: str, source: Path) -> dict[str, Any]:
        digest = enforce_put(key, Path(source), self.principal)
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
        enforce_get(key, self.principal)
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
    """The approved object-store transport for ONE principal (lazy boto3)."""

    bucket: str
    endpoint_url: str | None = None
    principal: str = "aivo-model-training-rw"

    @staticmethod
    def _provider_error(exc: Exception, operation: str, key: str) -> Exception:
        """A provider rejection (revoked/expired key, 403, bad signature) is a
        REFUSAL with a receipt — never a traceback, never a silent skip; an
        unreachable endpoint is BLOCKED_REAL_ENV. Classified by exception
        name so boto3 stays a lazy import."""
        name = type(exc).__name__
        if name in (
            "EndpointConnectionError",
            "ConnectTimeoutError",
            "ReadTimeoutError",
            "ConnectionClosedError",
            "NoCredentialsError",
            "PartialCredentialsError",
        ):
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

    def exists(self, key: str) -> bool:
        client = self._client()
        try:
            client.head_object(Bucket=self.bucket, Key=key)
        except Exception:
            return False
        return True

    def put(self, key: str, source: Path) -> dict[str, Any]:
        digest = enforce_put(key, Path(source), self.principal)
        client = self._client()
        if self.exists(key):
            # Write-once: compare bytes, never overwrite.
            probe = Path(source).with_name(Path(source).name + ".remote")
            client.download_file(self.bucket, key, str(probe))
            same = sha256_file(probe) == digest
            probe.unlink(missing_ok=True)
            if same:
                return {"outcome": "already-present-identical", "key": key, "sha256": digest}
            raise StorageRefused(f"write-once-violation:{key}: object exists with different bytes")
        try:
            client.upload_file(
                str(source), self.bucket, key, ExtraArgs={"Metadata": {"sha256": digest}}
            )
        except (StorageRefused, ObjectStoreUnavailable):
            raise
        except Exception as exc:  # boto3/botocore surface many types
            raise self._provider_error(exc, "put", key) from exc
        return {
            "outcome": "stored",
            "key": key,
            "sha256": digest,
            "byteSize": Path(source).stat().st_size,
        }

    def get(self, key: str, dest: Path) -> dict[str, Any]:
        enforce_get(key, self.principal)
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
        return f"s3:{self.bucket}:{self.principal}"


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


def write_probe_object(directory: Path, size_bytes: int = DEFAULT_PROBE_BYTES) -> dict[str, Any]:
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
        "writtenAt": _now(),
        "bootIdSha256": boot_id_fingerprint(),
        "instanceIdSha256": instance_fingerprint(),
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
    return {
        "kind": "storage-verifier-self-test",
        "scope": "verifier-self-test (local; proves the refusals, not the Pod volume)",
        "at": _now(),
        "checks": results,
        "outcome": "PASS" if all(results.values()) else "FAIL",
    }
