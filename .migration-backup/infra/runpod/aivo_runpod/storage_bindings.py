"""Explicit per-workload storage bindings (C03).

The pack's C03 finding: the real client used an AMBIENT volume id, fell
back to an object-store bucket, then to ``volumeInGb`` — a requested
network volume silently became 300 GB of Pod-local disk. Storage identity
is now DECLARED per deployment and VERIFIED against the provider before
any compute is created:

  * :class:`StorageBinding` — provider resource id, data center, capacity,
    purpose, mount, principal and effective access mode, in a CLOSED
    vocabulary. A ``null`` resource id is an UNPINNED template
    (``storage-binding-resource-not-pinned:<purpose>``): plannable with
    ``--allow-unpinned``, never executable.
  * :func:`validate_storage_bindings` — the pure issue list: purpose /
    kind / access-mode vocabularies, DC must match the Pod's, mount
    uniqueness, the principal must be allowed to hold the access, an
    inference Pod is never ``rw`` on its weights cache, a training Pod
    needs a ``rw`` checkpoint-staging volume and an authoritative
    ``s3-object-store``, the authoritative store is NEVER a RunPod volume,
    and there is no Pod-local disk kind at all.
  * :func:`verify_storage_before_create` — reads every network binding
    back from the provider: missing / wrong DC / undersized / wrong owner
    refuse; a provider record that omits a critical field is ``unknown``,
    never ``verified``. ``lifecycle.create`` runs it BEFORE any POST.
  * the shared weights cache admits only released model classes
    (:data:`WEIGHTS_CACHE_OBJECT_CLASSES`): no ``released-shards`` /
    ``raw-sources`` (training data) ever enters a serving cache.

Authoritative artifact / evidence storage is a SEPARATE binding from the
RunPod weight cache and checkpoint staging: losing a cache volume cannot
destroy a receipt. Stdlib-only; imports ``config`` lazily (config imports
the dataclass from here).
"""

from __future__ import annotations

import hashlib
import json
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import TYPE_CHECKING, Any

if TYPE_CHECKING:
    from aivo_runpod.client import RunPodClient
    from aivo_runpod.config import DeploymentConfig

STORAGE_PURPOSES: tuple[str, ...] = (
    "weights-cache",
    "checkpoint-staging",
    "authoritative-artifacts",
    "evidence",
)
STORAGE_KINDS: tuple[str, ...] = ("runpod-network-volume", "s3-object-store")
STORAGE_ACCESS_MODES: tuple[str, ...] = ("ro", "rw")

#: Which kind each purpose MUST use. The authoritative store and evidence
#: are never a RunPod volume; caches and staging are never an object bucket
#: pretending to be a mount.
PURPOSE_KIND: dict[str, str] = {
    "weights-cache": "runpod-network-volume",
    "checkpoint-staging": "runpod-network-volume",
    "authoritative-artifacts": "s3-object-store",
    "evidence": "s3-object-store",
}

#: (purpose → (kind, access mode, principal)) every workload MUST declare.
REQUIRED_BINDINGS: dict[str, dict[str, tuple[str, str, str]]] = {
    "training": {
        "checkpoint-staging": ("runpod-network-volume", "rw", "aivo-model-training-rw"),
        "authoritative-artifacts": ("s3-object-store", "rw", "aivo-model-training-rw"),
    },
    "inference": {
        "weights-cache": ("runpod-network-volume", "ro", "aivo-model-inference-ro"),
    },
}

#: Purposes a workload may declare at all.
ALLOWED_PURPOSES: dict[str, tuple[str, ...]] = {
    "training": ("checkpoint-staging", "authoritative-artifacts", "evidence"),
    "inference": ("weights-cache", "evidence"),
}

#: The ONE binding that is the Pod's attached network volume, per workload.
POD_VOLUME_PURPOSE: dict[str, str] = {
    "training": "checkpoint-staging",
    "inference": "weights-cache",
}

#: Object classes that may enter a shared weights cache. Training data
#: (raw sources, released shards), checkpoints and receipts never do.
WEIGHTS_CACHE_OBJECT_CLASSES: tuple[str, ...] = (
    "base-snapshots",
    "adapters",
    "pretrain-models",
    "export-bundles",
)
#: Key prefixes of those classes (``config.OBJECT_KEY_LAYOUT`` templates).
WEIGHTS_CACHE_KEY_PREFIXES: tuple[str, ...] = (
    "snapshots/",
    "adapters/",
    "pretrain-models/",
    "export-bundles/",
)

UNPINNED_ISSUE_PREFIX = "storage-binding-resource-not-pinned"
BINDING_KEYS: frozenset[str] = frozenset(
    {
        "purpose",
        "kind",
        "resourceId",
        "dataCenterId",
        "capacityGb",
        "mountPath",
        "accessMode",
        "principal",
    }
)

VERDICTS: tuple[str, ...] = ("verified", "mismatch", "unknown")


def _now() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def resource_fingerprint(resource_id: str | None) -> str | None:
    """sha256 of a resource id — a provider identifier never lands in a
    committed record, but its fingerprint lets two records be compared."""
    if not resource_id:
        return None
    return hashlib.sha256(resource_id.encode("utf-8")).hexdigest()


@dataclass(frozen=True)
class StorageBinding:
    """One declared storage resource of a deployment."""

    purpose: str
    kind: str
    resource_id: str | None
    data_center_id: str
    capacity_gb: int | None
    mount_path: str | None
    access_mode: str
    principal: str

    @property
    def pinned(self) -> bool:
        return bool((self.resource_id or "").strip())

    @property
    def is_network_volume(self) -> bool:
        return self.kind == "runpod-network-volume"

    def to_dict(self) -> dict[str, Any]:
        return {
            "purpose": self.purpose,
            "kind": self.kind,
            "resourceId": self.resource_id,
            "dataCenterId": self.data_center_id,
            "capacityGb": self.capacity_gb,
            "mountPath": self.mount_path,
            "accessMode": self.access_mode,
            "principal": self.principal,
        }

    def runtime_view(self) -> dict[str, Any]:
        """Names/ids-only projection for the in-Pod controls
        (``AIVO_STORAGE_BINDINGS``): the resource id rides as a fingerprint."""
        return {
            "purpose": self.purpose,
            "kind": self.kind,
            "resourceIdSha256": resource_fingerprint(self.resource_id),
            "dataCenterId": self.data_center_id,
            "mountPath": self.mount_path,
            "accessMode": self.access_mode,
        }

    @classmethod
    def from_dict(cls, raw: dict[str, Any]) -> StorageBinding:
        if not isinstance(raw, dict):
            raise ValueError("storage-binding-not-an-object")
        unknown = sorted(k for k in raw if k not in BINDING_KEYS)
        if unknown:
            raise ValueError(f"unknown-storage-binding-keys:{unknown}")
        capacity = raw.get("capacityGb")
        resource = raw.get("resourceId")
        mount = raw.get("mountPath")
        return cls(
            purpose=str(raw.get("purpose") or ""),
            kind=str(raw.get("kind") or ""),
            resource_id=str(resource) if resource not in (None, "") else None,
            data_center_id=str(raw.get("dataCenterId") or ""),
            capacity_gb=int(capacity) if capacity not in (None, "") else None,
            mount_path=str(mount) if mount not in (None, "") else None,
            access_mode=str(raw.get("accessMode") or ""),
            principal=str(raw.get("principal") or ""),
        )


def pod_volume_binding(
    bindings: tuple[StorageBinding, ...] | list[StorageBinding], workload: str
) -> StorageBinding | None:
    """The binding that is the Pod's attached network volume (weights cache
    for inference, checkpoint staging for training), or None."""
    purpose = POD_VOLUME_PURPOSE.get(workload)
    for binding in bindings:
        if binding.purpose == purpose and binding.is_network_volume:
            return binding
    return None


def bindings_by_purpose(
    bindings: tuple[StorageBinding, ...] | list[StorageBinding],
) -> dict[str, StorageBinding]:
    return {b.purpose: b for b in bindings}


def runtime_bindings_env(bindings: tuple[StorageBinding, ...] | list[StorageBinding]) -> str:
    """The ``AIVO_STORAGE_BINDINGS`` value: names/ids only, canonical JSON."""
    return json.dumps([b.runtime_view() for b in bindings], sort_keys=True, separators=(",", ":"))


def unpinned_issues(issues: list[str]) -> list[str]:
    return [i for i in issues if i.startswith(UNPINNED_ISSUE_PREFIX)]


# ── pure validation ───────────────────────────────────────────────────


def validate_storage_bindings(
    bindings: tuple[StorageBinding, ...] | list[StorageBinding],
    workload: str,
    data_center_ids: tuple[str, ...] | list[str],
    volume_mount_path: str,
    principal: str,
    volume_gb: int | None = None,
    env: dict[str, str] | None = None,
) -> list[str]:
    """Issue list (``kebab-case:detail``); empty = a complete, coherent
    declaration. An unpinned resource id is its own, separately
    recognisable issue so the CI template gate can allow it alone."""
    from aivo_runpod.config import PRINCIPALS  # lazy: config imports this module

    issues: list[str] = []
    seen_purposes: dict[str, int] = {}
    seen_mounts: dict[str, str] = {}
    network_volumes: list[StorageBinding] = []
    dcs = set(data_center_ids)

    for binding in bindings:
        p = binding.purpose
        if p not in STORAGE_PURPOSES:
            issues.append(f"storage-binding-purpose-unknown:{p!r}")
            continue
        seen_purposes[p] = seen_purposes.get(p, 0) + 1
        if binding.kind not in STORAGE_KINDS:
            issues.append(
                f"storage-binding-kind-unknown:{p}:{binding.kind!r}: no pod-local disk kind exists"
            )
        elif PURPOSE_KIND[p] != binding.kind:
            issues.append(
                f"storage-binding-kind-mismatch:{p}:{binding.kind}!={PURPOSE_KIND[p]}: "
                "the authoritative store is never a RunPod volume and a cache is never a bucket"
            )
        if binding.access_mode not in STORAGE_ACCESS_MODES:
            issues.append(f"storage-binding-access-mode-unknown:{p}:{binding.access_mode!r}")
        if workload in ALLOWED_PURPOSES and p not in ALLOWED_PURPOSES[workload]:
            issues.append(f"storage-binding-purpose-not-allowed:{workload}:{p}")
        if not binding.data_center_id:
            issues.append(f"storage-binding-dc-missing:{p}")
        elif dcs and binding.data_center_id not in dcs:
            issues.append(
                f"storage-binding-dc-mismatch:{p}:{binding.data_center_id}: "
                f"the Pod is constrained to {sorted(dcs)}"
            )
        if not binding.pinned:
            issues.append(f"{UNPINNED_ISSUE_PREFIX}:{p}")
        holder = PRINCIPALS.get(binding.principal)
        if holder is None:
            issues.append(f"storage-binding-principal-unknown:{p}:{binding.principal!r}")
        else:
            if binding.principal != principal:
                issues.append(
                    f"storage-binding-principal-mismatch:{p}:{binding.principal}!={principal}"
                )
            may_write = any(level == "rw" for level in holder.object_access.values())
            if binding.access_mode == "rw" and not may_write:
                issues.append(f"storage-binding-principal-cannot-write:{p}:{binding.principal}")
        if p == "weights-cache" and binding.access_mode == "rw":
            issues.append(
                "storage-binding-weights-cache-writable: inference mounts its cache READ-ONLY; "
                "only the controlled synchronizer writes it"
            )
        required = REQUIRED_BINDINGS.get(workload, {}).get(p)
        if required is not None and binding.access_mode != required[1]:
            issues.append(
                f"storage-binding-access-mode-mismatch:{p}:{binding.access_mode}!={required[1]}"
            )
        if binding.is_network_volume:
            network_volumes.append(binding)
            if binding.capacity_gb is None or binding.capacity_gb <= 0:
                issues.append(f"storage-binding-capacity-missing:{p}")
            elif volume_gb and binding.capacity_gb < volume_gb:
                issues.append(
                    f"storage-binding-capacity-below-volume-gb:{p}:{binding.capacity_gb}<{volume_gb}"
                )
            if not binding.mount_path or not binding.mount_path.startswith("/"):
                issues.append(f"storage-binding-mount-missing:{p}")
            else:
                other = seen_mounts.get(binding.mount_path)
                if other is not None:
                    issues.append(
                        f"storage-binding-mount-duplicate:{binding.mount_path}:{other},{p}"
                    )
                seen_mounts[binding.mount_path] = p
        elif binding.mount_path:
            issues.append(
                f"storage-binding-object-store-has-mount:{p}: an object store is reached by "
                "principal + endpoint, never mounted as a disk"
            )

    for purpose, count in sorted(seen_purposes.items()):
        if count > 1:
            issues.append(f"storage-binding-purpose-duplicate:{purpose}")
    if len(network_volumes) > 1:
        issues.append(
            "storage-binding-multiple-network-volumes: a Pod attaches exactly one network volume"
        )
    for purpose, (kind, mode, holder_id) in sorted(REQUIRED_BINDINGS.get(workload, {}).items()):
        if purpose not in seen_purposes:
            issues.append(
                f"storage-binding-missing:{purpose}: {workload} needs a {mode} {kind} "
                f"held by {holder_id}"
            )
    pod_volume = pod_volume_binding(list(bindings), workload)
    if pod_volume is not None and pod_volume.mount_path != volume_mount_path:
        issues.append(
            f"storage-binding-mount-path-mismatch:{pod_volume.purpose}:"
            f"{pod_volume.mount_path}!={volume_mount_path}"
        )
    bucket_env = (env or {}).get("AIVO_OBJECT_STORE_BUCKET", "").strip()
    authoritative = bindings_by_purpose(list(bindings)).get("authoritative-artifacts")
    if (
        bucket_env
        and authoritative is not None
        and authoritative.pinned
        and (authoritative.resource_id != bucket_env)
    ):
        issues.append(
            "storage-binding-bucket-env-mismatch:authoritative-artifacts: AIVO_OBJECT_STORE_BUCKET "
            "names a different bucket than the binding"
        )
    return issues


def cache_prefix_issues(snapshot_path: str) -> list[str]:
    """Why an object prefix may NOT be synchronised into a shared weights
    cache: only released model classes are admitted; mutable segments,
    traversal and training-data classes are refused."""
    from aivo_runpod.config import MUTABLE_KEY_SEGMENTS, OBJECT_KEY_LAYOUT

    prefix = (snapshot_path or "").strip().strip("/")
    if not prefix:
        return ["cache-refuses-empty-prefix"]
    segments = prefix.split("/")
    if any(seg in ("", ".", "..") for seg in segments) or "\\" in prefix:
        return ["cache-refuses-unsafe-prefix"]
    issues: list[str] = []
    for mutable in sorted({s.lower() for s in segments} & MUTABLE_KEY_SEGMENTS):
        issues.append(f"cache-refuses-mutable-segment:{mutable}")
    head = segments[0] + "/"
    if head not in WEIGHTS_CACHE_KEY_PREFIXES:
        forbidden = next(
            (cid for cid, cls in OBJECT_KEY_LAYOUT.items() if cls.prefix == head), None
        )
        if forbidden is not None:
            issues.append(
                f"cache-refuses-object-class:{forbidden}: only "
                f"{','.join(WEIGHTS_CACHE_OBJECT_CLASSES)} may enter a shared weights cache"
            )
        else:
            issues.append(f"cache-refuses-prefix-outside-layout:{segments[0]}")
    return issues


# ── provider verification (before any POST) ───────────────────────────


@dataclass
class StorageVerification:
    """Per-binding verdicts; ``verified`` is True only when EVERY network
    binding is ``verified`` (object-store bindings are verified by their
    principal at first HEAD/PUT, not by the RunPod control plane)."""

    bindings: list[dict[str, Any]]
    issues: list[str]
    observed_at: str

    @property
    def verified(self) -> bool:
        return all(
            b["verdict"] == "verified"
            for b in self.bindings
            if b["kind"] == "runpod-network-volume"
        )

    def summary(self) -> dict[str, str]:
        return {b["purpose"]: b["verdict"] for b in self.bindings}

    def to_dict(self) -> dict[str, Any]:
        return {
            "kind": "storage-verification",
            "observedAt": self.observed_at,
            "verified": self.verified,
            "issues": list(self.issues),
            "bindings": [dict(b) for b in self.bindings],
        }


def verify_network_volume(
    binding: StorageBinding,
    record: dict[str, Any] | None,
    expected_owner: str | None = None,
) -> tuple[str, list[str]]:
    """(verdict, issues) for one network binding against a provider record.

    ``verified`` needs the id, DC and size all present and matching; a
    record that omits any of them is ``unknown``."""
    p = binding.purpose
    rid = binding.resource_id or ""
    if record is None:
        return "mismatch", [f"storage-volume-missing:{p}:{rid}"]
    issues: list[str] = []
    unknown: list[str] = []
    seen_id = record.get("id")
    if seen_id is None:
        unknown.append("id")
    elif str(seen_id) != rid:
        issues.append(f"storage-volume-id-mismatch:{p}")
    dc = record.get("dataCenterId")
    if dc is None:
        unknown.append("dataCenterId")
    elif str(dc) != binding.data_center_id:
        issues.append(f"storage-volume-wrong-dc:{p}:{dc}!={binding.data_center_id}")
    size = record.get("sizeGb")
    if size is None:
        unknown.append("sizeGb")
    else:
        try:
            size_gb = float(size)
        except (TypeError, ValueError):
            size_gb = None
        if size_gb is None:
            unknown.append("sizeGb")
        elif binding.capacity_gb is not None and size_gb < binding.capacity_gb:
            issues.append(f"storage-volume-undersized:{p}:{size}<{binding.capacity_gb}")
    owner = record.get("ownerId", record.get("owner"))
    if owner is not None and expected_owner and str(owner) != expected_owner:
        issues.append(f"storage-volume-wrong-owner:{p}")
    if issues:
        return "mismatch", issues
    if unknown:
        return "unknown", [f"storage-volume-field-omitted:{p}:{','.join(unknown)}"]
    return "verified", []


def verify_storage_before_create(
    client: RunPodClient,
    config: DeploymentConfig,
    expected_owner: str | None = None,
) -> StorageVerification:
    """Read every network binding back from the provider. Never creates
    anything; raises :class:`RunPodUnavailable` upward when the control
    plane cannot answer (the caller reports BLOCKED_REAL_ENV)."""
    rows: list[dict[str, Any]] = []
    issues: list[str] = []
    for binding in config.storage_bindings:
        row: dict[str, Any] = {
            "purpose": binding.purpose,
            "kind": binding.kind,
            "resourceIdSha256": resource_fingerprint(binding.resource_id),
            "dataCenterId": binding.data_center_id,
            "capacityGb": binding.capacity_gb,
            "accessMode": binding.access_mode,
            "verdict": "unknown",
            "issues": [],
        }
        if not binding.is_network_volume:
            row["providerVerifiable"] = False
            row["note"] = (
                "object-store binding: verified by its principal at first HEAD/PUT "
                "(storage.S3ArtifactStore), not by the RunPod control plane"
            )
            rows.append(row)
            continue
        row["providerVerifiable"] = True
        if not binding.pinned:
            row["verdict"] = "mismatch"
            row["issues"] = [f"{UNPINNED_ISSUE_PREFIX}:{binding.purpose}"]
            issues.extend(row["issues"])
            rows.append(row)
            continue
        record = client.get_network_volume(binding.resource_id or "")
        verdict, binding_issues = verify_network_volume(binding, record, expected_owner)
        row["verdict"] = verdict
        row["issues"] = binding_issues
        if record is not None:
            row["observed"] = {
                "dataCenterId": record.get("dataCenterId"),
                "sizeGb": record.get("sizeGb"),
                "ownerReported": record.get("ownerId", record.get("owner")) is not None,
            }
        issues.extend(binding_issues)
        rows.append(row)
    return StorageVerification(bindings=rows, issues=issues, observed_at=_now())
