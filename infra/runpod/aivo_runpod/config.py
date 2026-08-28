"""Typed RunPod deployment configuration (Prompt 03, WS1).

Product decision encoded as a CLOSED vocabulary, not a comment:

  * ``SECURE_CLOUD`` is the only cloud type permitted for learner traffic
    and for the initial 8-9B inference deployment / single-GPU training
    experiments;
  * ``COMMUNITY_CLOUD`` is refused for learner traffic;
  * ``INSTANT_CLUSTER`` is refused for the initial 8-9B inference
    deployment (it may be revisited only when a measured workload needs
    multi-node distributed training or a model that cannot fit on one
    supported GPU);
  * ``RESERVED_CLUSTER`` is refused before measured sustained demand.

GPU selection is a QUALIFIED PROFILE registry, never one hardcoded
permanent answer. The initial production hypothesis (two independent 48GB
inference Pods) and training hypothesis (one temporary A100 PCIe 80GB
Pod) are recorded as HYPOTHESES with ``proven=False``; only measured
cost-per-successful-interaction evidence can change that.

Secrets are referenced by NAME only. A value that looks like a credential
is refused by :meth:`DeploymentConfig.validate`, so a config can never
carry a secret into the repository, a log or an evidence bundle.

Stdlib-only.
"""
from __future__ import annotations

import hashlib
import json
import re
from dataclasses import dataclass, field
from typing import Any

# ── Closed product vocabulary ─────────────────────────────────────────

CLOUD_TYPES: tuple[str, ...] = (
    "SECURE_CLOUD",
    "COMMUNITY_CLOUD",
    "INSTANT_CLUSTER",
    "RESERVED_CLUSTER",
)

#: The only cloud type approved for learner traffic and the initial
#: inference deployment.
APPROVED_CLOUD_TYPE = "SECURE_CLOUD"

WORKLOAD_KINDS: tuple[str, ...] = ("inference", "training")

#: Qualified GPU profiles. `approved` marks an approved RunPod Secure
#: Cloud SKU; `vram_bytes` feeds the capacity probe. No profile is
#: designated the permanent answer.
GPU_PROFILES: dict[str, dict[str, Any]] = {
    "rtx-6000-ada-48gb": {
        "runpodId": "NVIDIA RTX 6000 Ada Generation",
        "vramBytes": 48 * 1024**3,
        "approved": True,
    },
    "l40s-48gb": {
        "runpodId": "NVIDIA L40S",
        "vramBytes": 48 * 1024**3,
        "approved": True,
    },
    "a100-pcie-80gb": {
        "runpodId": "NVIDIA A100 80GB PCIe",
        "vramBytes": 80 * 1024**3,
        "approved": True,
    },
}

#: Recorded hypotheses — explicitly NOT proven decisions.
DEPLOYMENT_HYPOTHESES: dict[str, dict[str, Any]] = {
    "inference": {
        "hypothesis": "two independent 48GB inference Pods",
        "profiles": ["rtx-6000-ada-48gb", "l40s-48gb"],
        "replicas": 2,
        "proven": False,
        "provenBy": None,
        "note": "A hypothesis, not a decision. The production GPU is selected "
        "by measured cost per successful learner interaction.",
    },
    "training": {
        "hypothesis": "one temporary A100 PCIe 80GB Pod",
        "profiles": ["a100-pcie-80gb"],
        "replicas": 1,
        "proven": False,
        "provenBy": None,
        "note": "A hypothesis, not a decision. Temporary by design; "
        "terminated after each qualified campaign.",
    },
}

#: Secret NAMES the deployment may reference. Values never appear here.
KNOWN_SECRET_NAMES: tuple[str, ...] = (
    "AIVO_RUNPOD_API_KEY",
    "AIVO_MODEL_OBJECT_STORE_ACCESS_KEY",
    "AIVO_MODEL_OBJECT_STORE_SECRET_KEY",
    "AIVO_RUNTIME_PROXY_TOKEN",
    "AIVO_SERVICE_ASSERTION_KEY_V1",
    "AIVO_CACHE_SALT_SECRET",
    "AIVO_TRAINING_RECEIPT_KEY_V1",
)

#: Anything matching this in a config VALUE is treated as a leaked secret.
_SECRET_VALUE_RE = re.compile(
    r"(?i)(?:^|[^A-Za-z0-9])(?:rpa_[A-Za-z0-9]{16,}"
    r"|AKIA[0-9A-Z]{16}"
    r"|hf_[A-Za-z0-9]{16,}"
    r"|-----BEGIN[A-Z ]*PRIVATE KEY-----)"
)

_DIGEST_RE = re.compile(r"^sha256:[0-9a-f]{64}$")
_NAME_RE = re.compile(r"^[a-z][a-z0-9-]{2,62}$")


def _canonical(payload: Any) -> str:
    return json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False)


@dataclass(frozen=True)
class SecretRef:
    """A secret referenced by NAME. The value is never stored."""

    env_var: str
    secret_name: str

    def validate(self) -> list[str]:
        issues: list[str] = []
        if not self.env_var.strip():
            issues.append("secret-ref-missing-env-var")
        if self.secret_name not in KNOWN_SECRET_NAMES:
            issues.append(f"unknown-secret-name:{self.secret_name!r}")
        return issues


@dataclass(frozen=True)
class DeploymentConfig:
    """One RunPod Pod deployment, fully typed and digest-pinned."""

    name: str
    workload: str
    cloud_type: str
    gpu_profile: str
    gpu_count: int
    image_digest: str
    model_snapshot_digest: str
    region: str
    data_center_ids: tuple[str, ...]
    #: Hard ceilings the plan/create path enforces before any spend.
    cost_ceiling_usd_per_hour: float
    max_replicas: int
    replica_index: int = 0
    adapter_digests: tuple[str, ...] = ()
    container_disk_gb: int = 60
    volume_gb: int = 200
    volume_mount_path: str = "/models"
    #: Serving cache is READ-ONLY to inference replicas.
    volume_read_only: bool = True
    ports: tuple[int, ...] = ()
    secrets: tuple[SecretRef, ...] = ()
    env: dict[str, str] = field(default_factory=dict)
    idempotency_key: str = ""

    # ── validation ───────────────────────────────────────────────────

    def validate(self) -> list[str]:
        """Every problem at once; empty = plannable."""
        issues: list[str] = []

        if not _NAME_RE.match(self.name or ""):
            issues.append(f"invalid-name:{self.name!r}")
        if self.workload not in WORKLOAD_KINDS:
            issues.append(f"unknown-workload:{self.workload!r}")

        # Product decision, enforced.
        if self.cloud_type not in CLOUD_TYPES:
            issues.append(f"unknown-cloud-type:{self.cloud_type!r}")
        elif self.cloud_type != APPROVED_CLOUD_TYPE:
            reason = {
                "COMMUNITY_CLOUD": "Community Cloud is never used for learner traffic",
                "INSTANT_CLUSTER": "Instant Clusters are not used for the initial 8-9B "
                "inference deployment; revisit only when a measured workload needs "
                "multi-node training or a model that cannot fit one supported GPU",
                "RESERVED_CLUSTER": "Reserved Clusters are not used before measured "
                "sustained demand",
            }.get(self.cloud_type, "cloud type not approved")
            issues.append(f"cloud-type-not-approved:{self.cloud_type}: {reason}")

        profile = GPU_PROFILES.get(self.gpu_profile)
        if profile is None:
            issues.append(f"unknown-gpu-profile:{self.gpu_profile!r}")
        elif not profile["approved"]:
            issues.append(f"gpu-profile-not-approved:{self.gpu_profile}")
        if self.gpu_count <= 0:
            issues.append("non-positive:gpuCount")
        if self.workload == "inference" and self.gpu_count > 1:
            issues.append(
                "multi-gpu-inference-pod: independent replicas are separate Pods; "
                "one multi-GPU process must not be used to simulate high availability"
            )

        if not _DIGEST_RE.match(self.image_digest or ""):
            issues.append("image-digest-not-pinned: a sha256 digest is required (no tags)")
        if "latest" in (self.image_digest or "").lower():
            issues.append("image-tag-latest-refused")
        if not _DIGEST_RE.match(self.model_snapshot_digest or ""):
            issues.append("model-snapshot-digest-not-pinned")
        for digest in self.adapter_digests:
            if not _DIGEST_RE.match(digest):
                issues.append(f"adapter-digest-invalid:{digest[:16]}…")

        if not self.region.strip():
            issues.append("missing:region")
        if not self.data_center_ids:
            issues.append("missing:dataCenterIds — region/DC constraints are required")
        if self.cost_ceiling_usd_per_hour <= 0:
            issues.append("non-positive:costCeilingUsdPerHour")
        if self.max_replicas <= 0:
            issues.append("non-positive:maxReplicas")
        if not (0 <= self.replica_index < self.max_replicas):
            issues.append(f"replica-index-out-of-range:{self.replica_index}")
        if self.workload == "inference" and not self.volume_read_only:
            issues.append(
                "serving-cache-writable: inference replicas mount the model cache "
                "READ-ONLY; only the controlled synchronizer writes it"
            )
        if not self.idempotency_key.strip():
            issues.append("missing:idempotencyKey")

        for ref in self.secrets:
            issues.extend(ref.validate())

        # No secret VALUES anywhere in the config.
        for key, value in self.env.items():
            if _SECRET_VALUE_RE.search(str(value)):
                issues.append(f"secret-value-in-env:{key}: reference a secret by name")
            if key in KNOWN_SECRET_NAMES and str(value).strip():
                issues.append(
                    f"secret-value-inlined:{key}: use a SecretRef, never an inline value"
                )
        return issues

    # ── content addressing ───────────────────────────────────────────

    def to_dict(self) -> dict[str, Any]:
        return {
            "name": self.name,
            "workload": self.workload,
            "cloudType": self.cloud_type,
            "gpuProfile": self.gpu_profile,
            "gpuCount": self.gpu_count,
            "imageDigest": self.image_digest,
            "modelSnapshotDigest": self.model_snapshot_digest,
            "adapterDigests": list(self.adapter_digests),
            "region": self.region,
            "dataCenterIds": list(self.data_center_ids),
            "costCeilingUsdPerHour": self.cost_ceiling_usd_per_hour,
            "maxReplicas": self.max_replicas,
            "replicaIndex": self.replica_index,
            "containerDiskGb": self.container_disk_gb,
            "volumeGb": self.volume_gb,
            "volumeMountPath": self.volume_mount_path,
            "volumeReadOnly": self.volume_read_only,
            "ports": list(self.ports),
            "secretRefs": [{"envVar": s.env_var, "secretName": s.secret_name} for s in self.secrets],
            "env": dict(sorted(self.env.items())),
            "idempotencyKey": self.idempotency_key,
        }

    def digest(self) -> str:
        return "sha256:" + hashlib.sha256(_canonical(self.to_dict()).encode("utf-8")).hexdigest()


def hypothesis_report() -> dict[str, Any]:
    """The recorded hypotheses, honestly labeled as unproven."""
    return {
        "note": "Hypotheses, not proven decisions. The production GPU is selected "
        "by measured cost per successful learner interaction.",
        "hypotheses": DEPLOYMENT_HYPOTHESES,
        "qualifiedProfiles": sorted(GPU_PROFILES),
    }
