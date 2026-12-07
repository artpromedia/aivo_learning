"""Typed RunPod deployment configuration (Prompt 03 WS1; hardened by CC-03).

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

CC-03 additions (all enforced in :meth:`DeploymentConfig.validate`,
:meth:`DeploymentConfig.validate_for_execute` and
:func:`validate_deployment_set`, never in prose):

  * four SEPARATE workload principals (:data:`PRINCIPALS`): training
    read-write, inference read-only, receipt signing, deployment control.
    A deployment names exactly one principal; it may only reference the
    secret NAMES that principal (or, for training, the receipt-signing
    principal) holds; the deployment-control credential may never ride
    inside a Pod; training and serving may never share a principal or a
    principal-bound secret; the serving principal can never write a model
    or data bucket;
  * an IMMUTABLE, content-addressed, write-once object-key layout
    (:data:`OBJECT_KEY_LAYOUT`) for raw sources, released shards, base
    snapshots, checkpoints, adapters, export bundles, receipts, scorecards
    and rollback targets; mutable names (``latest``, ``current``, ...) and
    keys without a digest are refused (:func:`validate_object_key`);
  * port policies: a public port without authentication, a public runtime
    port on an inference Pod and a public notebook port are refused;
  * spend and idle controls are mandatory for training;
  * EXECUTE mode additionally refuses null / placeholder / tag-only image
    and model digests, images outside the approved registry and snapshots
    outside the approved object-key layout.

C03 addition: explicit per-workload STORAGE BINDINGS
(:class:`aivo_runpod.storage_bindings.StorageBinding`, validated by
:func:`aivo_runpod.storage_bindings.validate_storage_bindings`): a null
resource id is an unpinned-template issue and an execute refusal; a
deployment never renders ``volumeInGb`` or an ambient bucket in place of
the exact network-volume id.

Stdlib-only.
"""

from __future__ import annotations

import hashlib
import json
import re
from dataclasses import dataclass, field
from pathlib import PurePosixPath
from typing import Any

from aivo_runpod.storage_bindings import (
    UNPINNED_ISSUE_PREFIX,
    StorageBinding,
    validate_storage_bindings,
)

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
    "a100-sxm-80gb": {
        "runpodId": "NVIDIA A100-SXM4-80GB",
        "vramBytes": 80 * 1024**3,
        "approved": True,
    },
    "h100-pcie-80gb": {
        "runpodId": "NVIDIA H100 PCIe",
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
        "hypothesis": "one temporary A100 80GB Pod (PCIe or SXM)",
        "profiles": ["a100-pcie-80gb", "a100-sxm-80gb"],
        "replicas": 1,
        "proven": False,
        "provenBy": None,
        "note": "A hypothesis, not a decision. Temporary by design; "
        "terminated after each qualified campaign. SXM added 2026-09-07: "
        "same 80GB VRAM at equal price; PCIe secure stock was persistently "
        "unobtainable.",
    },
}

# ── Secrets: names only, classified by the principal that holds them ──

#: Secret NAMES the deployment may reference. Values never appear here.
#: Versioned signing keys are matched by :data:`_VERSIONED_SECRET_RES` as
#: well, so a rotation to ``_V2`` needs no code change.
KNOWN_SECRET_NAMES: tuple[str, ...] = (
    "AIVO_RUNPOD_API_KEY",
    "AIVO_TRAINING_OBJECT_STORE_ACCESS_KEY",
    "AIVO_TRAINING_OBJECT_STORE_SECRET_KEY",
    "AIVO_MODEL_OBJECT_STORE_ACCESS_KEY",
    "AIVO_MODEL_OBJECT_STORE_SECRET_KEY",
    "AIVO_RUNTIME_PROXY_TOKEN",
    "AIVO_VIDEO_RUNTIME_TOKEN",
    "AIVO_SERVICE_ASSERTION_KEY_V1",
    "AIVO_CACHE_SALT_SECRET",
    "AIVO_TRAINING_RECEIPT_KEY_V1",
    "AIVO_SERVING_RECEIPT_KEY_V1",
    "HF_TOKEN",
    "AIVO_GHCR_READ_TOKEN",
)

_VERSIONED_SECRET_RES: tuple[re.Pattern[str], ...] = (
    re.compile(r"^AIVO_TRAINING_RECEIPT_KEY_V\d+$"),
    re.compile(r"^AIVO_SERVING_RECEIPT_KEY_V\d+$"),
    re.compile(r"^AIVO_SERVICE_ASSERTION_KEY_V\d+$"),
)


def is_known_secret_name(name: str) -> bool:
    return name in KNOWN_SECRET_NAMES or any(r.match(name) for r in _VERSIONED_SECRET_RES)


#: Secret classes. ``principal-bound`` secrets are exclusive to ONE
#: principal and may never be shared across workloads; ``signing`` secrets
#: are symmetric MAC keys — sharing one across workloads lets a serving
#: replica forge a training receipt, so that is refused too.
SECRET_CLASSES: dict[str, str] = {
    "AIVO_RUNPOD_API_KEY": "control-plane",
    "AIVO_TRAINING_OBJECT_STORE_ACCESS_KEY": "object-store",
    "AIVO_TRAINING_OBJECT_STORE_SECRET_KEY": "object-store",
    "AIVO_MODEL_OBJECT_STORE_ACCESS_KEY": "object-store",
    "AIVO_MODEL_OBJECT_STORE_SECRET_KEY": "object-store",
    "AIVO_RUNTIME_PROXY_TOKEN": "serving-runtime",
    "AIVO_VIDEO_RUNTIME_TOKEN": "serving-runtime",
    "AIVO_SERVICE_ASSERTION_KEY_V*": "signing",
    "AIVO_CACHE_SALT_SECRET": "serving-runtime",
    "AIVO_TRAINING_RECEIPT_KEY_V*": "signing",
    "AIVO_SERVING_RECEIPT_KEY_V*": "signing",
    "HF_TOKEN": "acquisition",
    "AIVO_GHCR_READ_TOKEN": "acquisition",
}


def secret_class(name: str) -> str:
    """The class of a secret name (versioned keys collapse to ``_V*``)."""
    normalized = re.sub(r"_V\d+$", "_V*", name)
    return SECRET_CLASSES.get(normalized, SECRET_CLASSES.get(name, "unknown"))


# ── Principals: four separate identities, never shared ────────────────

PRINCIPAL_IDS: tuple[str, ...] = (
    "aivo-model-training-rw",
    "aivo-model-inference-ro",
    "aivo-receipt-signing",
    "aivo-deploy-control",
)

OBJECT_ACCESS_LEVELS: tuple[str, ...] = ("rw", "ro", "none")


@dataclass(frozen=True)
class Principal:
    """One workload identity: what it holds and what it may touch."""

    principal_id: str
    purpose: str
    #: Workloads whose Pods may hold this principal's secrets. Empty means
    #: the principal is NEVER granted to a Pod (operator/CI only).
    grantable_to_workloads: tuple[str, ...]
    #: Secret NAMES (or ``_V*`` patterns) this principal holds.
    secret_names: tuple[str, ...]
    #: Object-store access per object class id: rw / ro / none.
    object_access: dict[str, str]
    #: Whether the principal may call the RunPod control plane.
    control_plane: bool = False
    #: Whether the principal signs receipts (holds a MAC key).
    signs_receipts: bool = False

    def holds(self, secret_name: str) -> bool:
        for held in self.secret_names:
            if held.endswith("_V*"):
                if re.match("^" + re.escape(held[:-1]) + r"\d+$", secret_name):
                    return True
            elif held == secret_name:
                return True
        return False

    def to_dict(self) -> dict[str, Any]:
        return {
            "principalId": self.principal_id,
            "purpose": self.purpose,
            "grantableToWorkloads": list(self.grantable_to_workloads),
            "secretNames": list(self.secret_names),
            "objectAccess": dict(sorted(self.object_access.items())),
            "controlPlane": self.control_plane,
            "signsReceipts": self.signs_receipts,
        }


#: Object classes (ids used by both the principals and the key layout).
OBJECT_CLASS_IDS: tuple[str, ...] = (
    "raw-sources",
    "released-shards",
    "base-snapshots",
    "checkpoints",
    "adapters",
    "pretrain-models",
    "export-bundles",
    "receipts",
    "scorecards",
    "rollback-targets",
)

PRINCIPALS: dict[str, Principal] = {
    "aivo-model-training-rw": Principal(
        principal_id="aivo-model-training-rw",
        purpose="Training Pod identity: reads released shards and base snapshots, "
        "writes checkpoints, adapters, export bundles, receipts, scorecards and "
        "rollback-target records (write-once, content-addressed).",
        grantable_to_workloads=("training",),
        secret_names=(
            "AIVO_TRAINING_OBJECT_STORE_ACCESS_KEY",
            "AIVO_TRAINING_OBJECT_STORE_SECRET_KEY",
            "HF_TOKEN",
            # read:packages ONLY — the Pod verifies its own image digest
            # against the registry (CC-02 image step); it can pull nothing new.
            "AIVO_GHCR_READ_TOKEN",
        ),
        object_access={
            "raw-sources": "rw",
            "released-shards": "rw",
            "base-snapshots": "rw",
            "checkpoints": "rw",
            "adapters": "rw",
            "pretrain-models": "rw",
            "export-bundles": "rw",
            "receipts": "rw",
            "scorecards": "rw",
            "rollback-targets": "rw",
        },
    ),
    "aivo-model-inference-ro": Principal(
        principal_id="aivo-model-inference-ro",
        purpose="Serving-side identity (the ONE cache synchronizer and the inference "
        "replicas): READ-ONLY on released model artifacts; can never write a model or "
        "data bucket. Its serving receipt key signs replica-local evidence only.",
        grantable_to_workloads=("inference",),
        secret_names=(
            "AIVO_MODEL_OBJECT_STORE_ACCESS_KEY",
            "AIVO_MODEL_OBJECT_STORE_SECRET_KEY",
            "AIVO_RUNTIME_PROXY_TOKEN",
            "AIVO_VIDEO_RUNTIME_TOKEN",
            "AIVO_SERVICE_ASSERTION_KEY_V*",
            "AIVO_CACHE_SALT_SECRET",
            "AIVO_SERVING_RECEIPT_KEY_V*",
        ),
        object_access={
            "raw-sources": "none",
            "released-shards": "none",
            "base-snapshots": "ro",
            "checkpoints": "none",
            "adapters": "ro",
            "pretrain-models": "ro",
            "export-bundles": "ro",
            "receipts": "ro",
            "scorecards": "ro",
            "rollback-targets": "ro",
        },
        signs_receipts=True,
    ),
    "aivo-receipt-signing": Principal(
        principal_id="aivo-receipt-signing",
        purpose="Holds the training-receipt MAC keyring (AIVO_TRAINING_RECEIPT_KEY_V<N>). "
        "Signs training, dry-run, smoke-campaign, lifecycle and qualification receipts. "
        "Granted to the training workload and the operator host only; never to serving.",
        grantable_to_workloads=("training",),
        secret_names=("AIVO_TRAINING_RECEIPT_KEY_V*",),
        object_access=dict.fromkeys(OBJECT_CLASS_IDS, "none"),
        signs_receipts=True,
    ),
    "aivo-deploy-control": Principal(
        principal_id="aivo-deploy-control",
        purpose="RunPod control-plane identity (AIVO_RUNPOD_API_KEY): plan/create/inspect/"
        "drain/terminate. Operator/CI only — never inside a Pod (a Pod holding it could "
        "create Pods). No object-store access.",
        grantable_to_workloads=(),
        secret_names=("AIVO_RUNPOD_API_KEY",),
        object_access=dict.fromkeys(OBJECT_CLASS_IDS, "none"),
        control_plane=True,
    ),
}

#: The principal each workload MUST name.
WORKLOAD_PRINCIPAL: dict[str, str] = {
    "training": "aivo-model-training-rw",
    "inference": "aivo-model-inference-ro",
}


def principal_for_secret(secret_name: str) -> str | None:
    for principal in PRINCIPALS.values():
        if principal.holds(secret_name):
            return principal.principal_id
    return None


# ── Immutable object-key layout (content-addressed, write-once) ───────

_HEX64 = r"[0-9a-f]{64}"
_HEX40 = r"[0-9a-f]{40}"
_SEG = r"[A-Za-z0-9][A-Za-z0-9._-]*"
_PATHSEG = r"[A-Za-z0-9._-]+(?:/[A-Za-z0-9._-]+)*"

#: Segments that make a key MUTABLE by convention — refused everywhere.
MUTABLE_KEY_SEGMENTS: frozenset[str] = frozenset(
    {"latest", "current", "main", "head", "master", "newest", "stable", "dev", "tmp"}
)


@dataclass(frozen=True)
class ObjectKeyClass:
    """One immutable object class: where it lives and who may touch it."""

    class_id: str
    prefix: str
    template: str
    pattern: re.Pattern[str]
    #: Which template parameter carries the content digest (64 hex).
    digest_param: str
    writers: tuple[str, ...]
    readers: tuple[str, ...]
    write_once: bool = True

    def render(self, **parts: str) -> str:
        try:
            key = self.template.format(**parts)
        except KeyError as exc:
            raise ValueError(f"object-key-missing-part:{self.class_id}:{exc.args[0]}") from None
        issues = validate_object_key(key, expected_class=self.class_id)
        if issues:
            raise ValueError("; ".join(issues))
        return key

    def to_dict(self) -> dict[str, Any]:
        return {
            "classId": self.class_id,
            "prefix": self.prefix,
            "template": self.template,
            "pattern": self.pattern.pattern,
            "digestParam": self.digest_param,
            "writers": list(self.writers),
            "readers": list(self.readers),
            "writeOnce": self.write_once,
        }


def _cls(
    class_id: str,
    template: str,
    pattern: str,
    digest_param: str,
    writers: tuple[str, ...],
    readers: tuple[str, ...],
) -> ObjectKeyClass:
    return ObjectKeyClass(
        class_id=class_id,
        prefix=template.split("/", 1)[0] + "/",
        template=template,
        pattern=re.compile("^" + pattern + "$"),
        digest_param=digest_param,
        writers=writers,
        readers=readers,
    )


_T = "aivo-model-training-rw"
_I = "aivo-model-inference-ro"

OBJECT_KEY_LAYOUT: dict[str, ObjectKeyClass] = {
    "raw-sources": _cls(
        "raw-sources",
        "raw-sources/{source_id}/{sha256}/{filename}",
        rf"raw-sources/(?P<source_id>{_SEG})/(?P<sha256>{_HEX64})/(?P<filename>{_PATHSEG})",
        "sha256",
        writers=(_T,),
        readers=(_T,),
    ),
    "released-shards": _cls(
        "released-shards",
        # C05: the release families (model_serving_svc.model_program
        # RELEASE_FAMILY_KEY_PREFIXES) write a FAMILY segment first —
        # released-shards/aivo-educore-sft/<dataset>/<manifest>/<sha>/<file> —
        # so the committed 0.2.2 receipt keys resolve; the family-less form
        # stays valid for the qualification probes that pre-date the families.
        "released-shards/{family}/{dataset}/{manifest_sha256}/{sha256}/{filename}",
        rf"released-shards/(?:(?P<family>{_SEG})/)?(?P<dataset>{_SEG})/(?P<manifest_sha256>{_HEX64})/"
        rf"(?P<sha256>{_HEX64})/(?P<filename>{_PATHSEG})",
        "sha256",
        writers=(_T,),
        readers=(_T,),
    ),
    "base-snapshots": _cls(
        "base-snapshots",
        "snapshots/{model_id}/{revision}/{filename}",
        rf"snapshots/(?P<model_id>{_PATHSEG})/(?P<revision>{_HEX40}|{_HEX64})/"
        rf"(?P<filename>{_PATHSEG})",
        "revision",
        writers=(_T,),
        readers=(_T, _I),
    ),
    "checkpoints": _cls(
        "checkpoints",
        "checkpoints/{campaign_id}/{run_id}/step-{step}/{sha256}/{filename}",
        rf"checkpoints/(?P<campaign_id>{_SEG})/(?P<run_id>{_SEG})/step-(?P<step>\d+)/"
        rf"(?P<sha256>{_HEX64})/(?P<filename>{_PATHSEG})",
        "sha256",
        writers=(_T,),
        readers=(_T,),
    ),
    "adapters": _cls(
        "adapters",
        "adapters/{adapter_name}/{sha256}/{filename}",
        rf"adapters/(?P<adapter_name>{_SEG})/(?P<sha256>{_HEX64})/(?P<filename>{_PATHSEG})",
        "sha256",
        writers=(_T,),
        readers=(_T, _I),
    ),
    "pretrain-models": _cls(
        "pretrain-models",
        "pretrain-models/{model_id}/{model_version}/{sha256}/{filename}",
        rf"pretrain-models/(?P<model_id>{_SEG})/(?P<model_version>{_SEG})/(?P<sha256>{_HEX64})/(?P<filename>{_PATHSEG})",
        "sha256",
        writers=(_T,),
        readers=(_T, _I),
    ),
    "export-bundles": _cls(
        "export-bundles",
        "export-bundles/{model_id}/{version}/{sha256}/{filename}",
        rf"export-bundles/(?P<model_id>{_SEG})/(?P<version>{_SEG})/(?P<sha256>{_HEX64})/"
        rf"(?P<filename>{_PATHSEG})",
        "sha256",
        writers=(_T,),
        readers=(_T, _I),
    ),
    "receipts": _cls(
        "receipts",
        "receipts/{kind}/{sha256}.json",
        rf"receipts/(?P<kind>{_SEG})/(?P<sha256>{_HEX64})\.json",
        "sha256",
        writers=(_T,),
        readers=(_T, _I),
    ),
    "scorecards": _cls(
        "scorecards",
        "scorecards/{scorecard_id}/{sha256}.json",
        rf"scorecards/(?P<scorecard_id>{_SEG})/(?P<sha256>{_HEX64})\.json",
        "sha256",
        writers=(_T,),
        readers=(_T, _I),
    ),
    "rollback-targets": _cls(
        "rollback-targets",
        "rollback-targets/{deployment}/{sha256}.json",
        rf"rollback-targets/(?P<deployment>{_SEG})/(?P<sha256>{_HEX64})\.json",
        "sha256",
        writers=(_T,),
        readers=(_T, _I),
    ),
}


def object_key_class(key: str) -> ObjectKeyClass | None:
    for cls in OBJECT_KEY_LAYOUT.values():
        if cls.pattern.match(key):
            return cls
    return None


def validate_object_key(key: str, expected_class: str | None = None) -> list[str]:
    """Issue list; empty = an immutable, content-addressed key in the layout."""
    issues: list[str] = []
    if not key or key != key.strip():
        return ["object-key-empty-or-padded"]
    if key.startswith("/") or "\\" in key or any(ch.isspace() for ch in key):
        issues.append("object-key-unsafe-characters")
    segments = key.split("/")
    if any(seg in ("", ".", "..") for seg in segments):
        issues.append("object-key-path-traversal-or-empty-segment")
    lowered = {seg.lower() for seg in segments}
    for mutable in sorted(lowered & MUTABLE_KEY_SEGMENTS):
        issues.append(f"object-key-mutable-segment:{mutable}")
    if issues:
        return issues
    cls = object_key_class(key)
    if cls is None:
        return ["object-key-outside-immutable-layout: no content-addressed class matches"]
    if expected_class is not None and cls.class_id != expected_class:
        issues.append(f"object-key-wrong-class:{cls.class_id}!={expected_class}")
    return issues


def object_key_digest(key: str) -> str | None:
    """The content digest embedded in a valid key (bare hex), else None."""
    cls = object_key_class(key)
    if cls is None:
        return None
    match = cls.pattern.match(key)
    return match.group(cls.digest_param) if match else None


def principal_may(principal_id: str, key: str, access: str) -> bool:
    """Whether a principal may ``read``/``write`` this object key."""
    principal = PRINCIPALS.get(principal_id)
    cls = object_key_class(key)
    if principal is None or cls is None:
        return False
    level = principal.object_access.get(cls.class_id, "none")
    if access == "read":
        return level in ("ro", "rw")
    if access == "write":
        return level == "rw" and principal_id in cls.writers
    return False


def identity_matrix() -> dict[str, Any]:
    """Machine-readable principals x object classes (the cc-03 identity matrix)."""
    matrix: dict[str, dict[str, str]] = {}
    for pid, principal in PRINCIPALS.items():
        matrix[pid] = {
            cls_id: principal.object_access.get(cls_id, "none") for cls_id in OBJECT_CLASS_IDS
        }
    return {
        "principals": {pid: p.to_dict() for pid, p in PRINCIPALS.items()},
        "workloadPrincipal": dict(WORKLOAD_PRINCIPAL),
        "objectClasses": {cid: c.to_dict() for cid, c in OBJECT_KEY_LAYOUT.items()},
        "accessMatrix": matrix,
        "invariants": [
            "training and serving never share a principal",
            "training and serving never share a principal-bound or signing secret",
            "the serving principal has no write access to any object class",
            "the deployment-control principal is never granted to a Pod and has no object access",
            "every object key is content-addressed and write-once; mutable segments are refused",
        ],
    }


# ── Approved registries ───────────────────────────────────────────────

APPROVED_IMAGE_REPOSITORIES: dict[str, str] = {
    "training": "ghcr.io/artpromedia/aivo-ali-training",
    "inference": "ghcr.io/artpromedia/aivo-ali-inference",
}
VIDEO_IMAGE_REPOSITORY = "ghcr.io/artpromedia/aivo-video-worker"
VIDEO_STARTUP_ARGV: tuple[str, ...] = ("python3", "/opt/aivo/ml/runtime/video_startup.py")

#: A digest an operator has not yet replaced. Execute mode refuses it.
PLACEHOLDER_DIGEST = "sha256:" + "0" * 64

# ── Value shapes ──────────────────────────────────────────────────────

#: Anything matching this in a config VALUE is treated as a leaked secret.
_SECRET_VALUE_RE = re.compile(
    r"(?i)(?:^|[^A-Za-z0-9])(?:rpa_[A-Za-z0-9]{16,}"
    r"|AKIA[0-9A-Z]{16}"
    r"|hf_[A-Za-z0-9]{16,}"
    r"|sk-[A-Za-z0-9]{16,}"
    r"|-----BEGIN[A-Z ]*PRIVATE KEY-----)"
)

_DIGEST_RE = re.compile(r"^sha256:[0-9a-f]{64}$")
_NAME_RE = re.compile(r"^[a-z][a-z0-9-]{2,62}$")
_SECRET_NAMED_ENV_RE = re.compile(r"(_KEY|_SECRET|_TOKEN|PASSWORD)$")

PORT_AUTH_METHODS: tuple[str, ...] = ("mtls", "ssh-key", "bearer", "none")
PORT_EXPOSURES: tuple[str, ...] = ("private", "public")
#: Notebook/dev ports that must never be public on a training or serving Pod.
NOTEBOOK_PORTS: frozenset[int] = frozenset({8888, 8889, 6006})


def _canonical(payload: Any) -> str:
    return json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False)


def digest_issue(label: str, value: str) -> list[str]:
    """Every way a digest can be unpinned, named precisely."""
    v = (value or "").strip()
    if not v:
        return [f"{label}-null: a resolved sha256 digest is required"]
    if "latest" in v.lower():
        return [f"{label}-tag-latest-refused"]
    if _DIGEST_RE.match(v):
        return []
    if "@sha256:" in v:
        return [f"{label}-not-bare-digest: pass sha256:<64 hex>, not a full reference"]
    if ":" in v and not v.startswith("sha256:"):
        return [f"{label}-tag-only-reference: a tag is mutable; resolve it to a digest"]
    return [f"{label}-not-pinned: a sha256:<64 hex> digest is required (no tags)"]


@dataclass(frozen=True)
class SecretRef:
    """A secret referenced by NAME. The value is never stored."""

    env_var: str
    secret_name: str

    def validate(self) -> list[str]:
        issues: list[str] = []
        if not self.env_var.strip():
            issues.append("secret-ref-missing-env-var")
        if not is_known_secret_name(self.secret_name):
            issues.append(f"unknown-secret-name:{self.secret_name!r}")
        if _SECRET_VALUE_RE.search(self.secret_name) or _SECRET_VALUE_RE.search(self.env_var):
            issues.append("secret-value-in-secret-ref: a SecretRef carries NAMES only")
        return issues


@dataclass(frozen=True)
class PortPolicy:
    """How one exposed port is reached and authenticated."""

    port: int
    auth: str = "none"
    exposure: str = "public"
    protocol: str = "tcp"

    def validate(self, workload: str) -> list[str]:
        issues: list[str] = []
        if not (0 < self.port < 65536):
            issues.append(f"port-out-of-range:{self.port}")
        if self.auth not in PORT_AUTH_METHODS:
            issues.append(f"port-auth-unknown:{self.port}:{self.auth}")
        if self.exposure not in PORT_EXPOSURES:
            issues.append(f"port-exposure-unknown:{self.port}:{self.exposure}")
        if self.exposure == "public" and self.auth == "none":
            issues.append(
                f"public-unauthenticated-port:{self.port}: a public port needs mTLS, "
                "an SSH key or a bearer token"
            )
        if self.exposure == "public" and self.port in NOTEBOOK_PORTS:
            issues.append(f"public-notebook-port-refused:{self.port}")
        if self.exposure == "public" and workload == "inference":
            issues.append(
                f"public-runtime-port-refused:{self.port}: the model runtime is never "
                "exposed to the public internet; the mTLS reverse proxy is the sole ingress"
            )
        return issues

    def to_dict(self) -> dict[str, Any]:
        return {
            "port": self.port,
            "auth": self.auth,
            "exposure": self.exposure,
            "protocol": self.protocol,
        }


@dataclass(frozen=True)
class SpendControls:
    """Hard spend and idle ceilings. Mandatory for training."""

    max_run_hours: float = 0.0
    idle_shutdown_minutes: int = 0
    hard_stop_at_ceiling: bool = True
    max_total_spend_usd: float = 0.0

    def validate(self, workload: str, cost_ceiling_usd_per_hour: float) -> list[str]:
        issues: list[str] = []
        if workload != "training":
            return issues
        if self.max_run_hours <= 0:
            issues.append("spend-control-missing:maxRunHours")
        if self.idle_shutdown_minutes <= 0:
            issues.append("spend-control-missing:idleShutdownMinutes")
        if not self.hard_stop_at_ceiling:
            issues.append("spend-control-hard-stop-disabled")
        if self.max_total_spend_usd <= 0:
            issues.append("spend-control-missing:maxTotalSpendUsd")
        elif (
            self.max_run_hours > 0
            and cost_ceiling_usd_per_hour > 0
            and self.max_total_spend_usd < self.max_run_hours * cost_ceiling_usd_per_hour
        ):
            issues.append(
                "spend-control-inconsistent: maxTotalSpendUsd is below "
                "maxRunHours x costCeilingUsdPerHour"
            )
        return issues

    def to_dict(self) -> dict[str, Any]:
        return {
            "maxRunHours": self.max_run_hours,
            "idleShutdownMinutes": self.idle_shutdown_minutes,
            "hardStopAtCeiling": self.hard_stop_at_ceiling,
            "maxTotalSpendUsd": self.max_total_spend_usd,
        }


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
    # ── CC-03 ────────────────────────────────────────────────────────
    #: The ONE principal whose secrets this Pod may hold.
    principal: str = ""
    #: Approved registry repository; empty resolves from the workload.
    image_repository: str = ""
    #: Object-store key of the model snapshot (base-snapshots class).
    snapshot_object_key: str = ""
    port_policies: tuple[PortPolicy, ...] = ()
    spend_controls: SpendControls = field(default_factory=SpendControls)
    #: Interruptible/spot capacity is refused (checkpoint recovery untested).
    interruptible: bool = False
    #: Persistent, portable storage kind for checkpoints/artifacts.
    volume_kind: str = "network-volume"
    # ── C03 ──────────────────────────────────────────────────────────
    #: Explicit storage identity: the Pod's network volume (weights cache /
    #: checkpoint staging) and the SEPARATE authoritative object store.
    storage_bindings: tuple[StorageBinding, ...] = ()
    runtime_kind: str = "text"

    # ── derived ──────────────────────────────────────────────────────

    def resolved_image_repository(self) -> str:
        return self.image_repository or self.expected_image_repository()

    def expected_image_repository(self) -> str:
        if self.runtime_kind == "video":
            return VIDEO_IMAGE_REPOSITORY
        return APPROVED_IMAGE_REPOSITORIES.get(self.workload, "")

    def image_reference(self) -> str:
        return f"{self.resolved_image_repository()}@{self.image_digest}"

    # ── validation ───────────────────────────────────────────────────

    def validate(self) -> list[str]:
        """Every problem at once; empty = plannable."""
        issues: list[str] = []

        if not _NAME_RE.match(self.name or ""):
            issues.append(f"invalid-name:{self.name!r}")
        if self.workload not in WORKLOAD_KINDS:
            issues.append(f"unknown-workload:{self.workload!r}")
        if self.runtime_kind not in ("text", "video"):
            issues.append(f"unknown-runtime-kind:{self.runtime_kind!r}")
        if self.runtime_kind == "video":
            issues.extend(self._validate_video())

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

        issues.extend(self._validate_identity())
        issues.extend(self._validate_ports())
        issues.extend(
            self.spend_controls.validate(
                "training" if self.runtime_kind == "video" else self.workload,
                self.cost_ceiling_usd_per_hour,
            )
        )
        if self.interruptible:
            issues.append(
                "interruptible-capacity-refused: spot/interruptible Pods need tested "
                "checkpoint recovery and an approved exception; on-demand Secure Cloud only"
            )
        if self.workload == "training" and self.volume_kind != "network-volume":
            issues.append(
                f"nonportable-checkpoint-storage:{self.volume_kind}: a training Pod needs a "
                "persistent network volume (or object-store replication) for checkpoints"
            )
        if (
            self.image_repository
            and self.image_repository
            not in (*APPROVED_IMAGE_REPOSITORIES.values(), VIDEO_IMAGE_REPOSITORY)
        ):
            issues.append(f"image-repository-not-approved:{self.image_repository}")
        if self.snapshot_object_key:
            issues.extend(
                f"snapshot-object-key:{i}"
                for i in validate_object_key(self.snapshot_object_key, "base-snapshots")
            )
        if self.workload in WORKLOAD_KINDS:
            issues.extend(
                validate_storage_bindings(
                    self.storage_bindings,
                    self.workload,
                    self.data_center_ids,
                    self.volume_mount_path,
                    self.principal,
                    volume_gb=self.volume_gb,
                    env=self.env,
                )
            )

        # No secret VALUES anywhere in the config.
        for key, value in self.env.items():
            if _SECRET_VALUE_RE.search(str(value)):
                issues.append(f"secret-value-in-env:{key}: reference a secret by name")
            if (is_known_secret_name(key) or _SECRET_NAMED_ENV_RE.search(key)) and str(
                value
            ).strip():
                issues.append(f"secret-value-inlined:{key}: use a SecretRef, never an inline value")
        return issues

    def _validate_video(self) -> list[str]:
        issues: list[str] = []
        if self.workload != "inference":
            issues.append("video-runtime-requires-inference-workload")
        profile = GPU_PROFILES.get(self.gpu_profile, {})
        if profile.get("vramBytes", 0) < 80 * 1024**3:
            issues.append("video-runtime-requires-80gb-profile")
        if "US-TX-4" in self.data_center_ids:
            issues.append("video-data-center-excluded:US-TX-4")
        if self.env.get("AIVO_VIDEO_VARIANT") not in ("i2v-a14b", "t2v-a14b"):
            issues.append("video-variant-not-qualified")
        if not self.env.get("AIVO_VIDEO_MODEL_VERSION", "").strip():
            issues.append("video-model-version-required")
        for key in ("HF_HUB_OFFLINE", "TRANSFORMERS_OFFLINE", "AIVO_RUNTIME_EGRESS_DISABLED"):
            if self.env.get(key) != "1":
                issues.append(f"video-offline-control-required:{key}")
        if not any(ref.env_var == "AIVO_VIDEO_RUNTIME_TOKEN" for ref in self.secrets):
            issues.append("video-runtime-token-reference-required")
        if not any(
            re.fullmatch(r"AIVO_TRAINING_RECEIPT_KEY_V\d+", ref.env_var)
            and re.fullmatch(r"AIVO_SERVING_RECEIPT_KEY_V\d+", ref.secret_name)
            for ref in self.secrets
        ):
            issues.append("video-serving-verification-key-reference-required")
        mount = PurePosixPath(self.volume_mount_path)
        for prefix in ("AIVO_VIDEO_SNAPSHOT", "AIVO_VIDEO_LORA_HIGH", "AIVO_VIDEO_LORA_LOW"):
            for suffix in ("_DIR", "_DOCUMENT"):
                value = self.env.get(prefix + suffix, "")
                path = PurePosixPath(value)
                if (
                    not mount.is_absolute()
                    or not path.is_absolute()
                    or ".." in path.parts
                    or path == mount
                    or not path.is_relative_to(mount)
                ):
                    issues.append(f"video-snapshot-path-outside-mount:{prefix + suffix}")
        pins = (
            self.env.get("AIVO_VIDEO_ARTIFACT_DIGEST", ""),
            self.env.get("AIVO_VIDEO_LORA_HIGH_DIGEST", ""),
            self.env.get("AIVO_VIDEO_LORA_LOW_DIGEST", ""),
        )
        if pins[0] != self.model_snapshot_digest:
            issues.append("video-base-digest-mismatch")
        if tuple(pins[1:]) != self.adapter_digests or len(self.adapter_digests) != 2:
            issues.append("video-adapter-digests-mismatch")
        for digest in pins:
            if digest_issue("video-artifact-digest", digest):
                issues.append("video-artifact-digest-not-pinned")
        return issues

    def _validate_identity(self) -> list[str]:
        issues: list[str] = []
        principal = PRINCIPALS.get(self.principal)
        expected = WORKLOAD_PRINCIPAL.get(self.workload)
        if principal is None:
            issues.append(f"principal-missing-or-unknown:{self.principal!r}: expected {expected}")
        else:
            if self.workload not in principal.grantable_to_workloads:
                issues.append(
                    f"principal-workload-mismatch:{self.principal}: not grantable to "
                    f"{self.workload} (expected {expected})"
                )
            if self.workload == "inference" and any(
                level == "rw" for level in principal.object_access.values()
            ):
                issues.append(
                    "serving-principal-has-write-access: a serving deployment can never "
                    "hold a principal with write access to model/data buckets"
                )
        allowed_extra = ("aivo-receipt-signing",) if self.workload == "training" else ()
        for ref in self.secrets:
            issues.extend(ref.validate())
            owner = principal_for_secret(ref.secret_name)
            if owner is None:
                continue
            if PRINCIPALS[owner].control_plane:
                issues.append(
                    f"control-plane-secret-in-pod:{ref.secret_name}: the deployment-control "
                    "credential never rides inside a Pod"
                )
            elif owner != self.principal and owner not in allowed_extra:
                issues.append(
                    f"secret-not-held-by-principal:{ref.secret_name}: held by {owner}, "
                    f"deployment principal is {self.principal or 'unset'}"
                )
        return issues

    def _validate_ports(self) -> list[str]:
        issues: list[str] = []
        covered = {p.port for p in self.port_policies}
        for port in self.ports:
            if port not in covered:
                issues.append(
                    f"port-without-policy:{port}: every exposed port needs a PortPolicy "
                    "(auth + exposure)"
                )
        for policy in self.port_policies:
            issues.extend(policy.validate(self.workload))
        return issues

    def validate_for_execute(self) -> list[str]:
        """Everything ``validate`` refuses PLUS what only a real run may not lack."""
        issues = list(self.validate())
        if (self.image_digest or "").strip() == PLACEHOLDER_DIGEST:
            issues.append(
                "execute-refused:image-digest-placeholder: the all-zero digest is a "
                "placeholder, not a resolved registry digest"
            )
        if (self.model_snapshot_digest or "").strip() == PLACEHOLDER_DIGEST:
            issues.append("execute-refused:model-snapshot-digest-placeholder")
        for label, value in (
            ("image-digest", self.image_digest),
            ("model-snapshot-digest", self.model_snapshot_digest),
        ):
            for issue in digest_issue(label, value):
                tagged = f"execute-refused:{issue}"
                if tagged not in issues:
                    issues.append(tagged)
        if not self.snapshot_object_key.strip():
            issues.append(
                "execute-refused:snapshot-object-key-missing: the snapshot must come from "
                "the approved object store (base-snapshots layout)"
            )
        if self.resolved_image_repository() not in (
            *APPROVED_IMAGE_REPOSITORIES.values(),
            VIDEO_IMAGE_REPOSITORY,
        ):
            issues.append(
                f"execute-refused:image-repository-not-approved:{self.resolved_image_repository()}"
            )
        expected_repo = self.expected_image_repository()
        if expected_repo and self.resolved_image_repository() != expected_repo:
            issues.append(
                f"execute-refused:image-repository-workload-mismatch:"
                f"{self.resolved_image_repository()}!={expected_repo}"
            )
        # An unpinned storage resource is plannable (template) but never
        # executable: the exact provider id is sent, or nothing is created.
        for binding in self.storage_bindings:
            if not binding.pinned:
                issues.append(
                    f"execute-refused:{UNPINNED_ISSUE_PREFIX}:{binding.purpose}: the provider "
                    "resource id must be resolved from a real volume/bucket before a create"
                )
        return issues

    # ── content addressing ───────────────────────────────────────────

    def to_dict(self) -> dict[str, Any]:
        return {
            **({"runtimeKind": self.runtime_kind} if self.runtime_kind != "text" else {}),
            "name": self.name,
            "workload": self.workload,
            "cloudType": self.cloud_type,
            "gpuProfile": self.gpu_profile,
            "gpuCount": self.gpu_count,
            "imageDigest": self.image_digest,
            "imageRepository": self.resolved_image_repository(),
            "modelSnapshotDigest": self.model_snapshot_digest,
            "snapshotObjectKey": self.snapshot_object_key,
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
            "volumeKind": self.volume_kind,
            "interruptible": self.interruptible,
            "ports": list(self.ports),
            "portPolicies": [p.to_dict() for p in self.port_policies],
            "spendControls": self.spend_controls.to_dict(),
            "principal": self.principal,
            "secretRefs": [
                {"envVar": s.env_var, "secretName": s.secret_name} for s in self.secrets
            ],
            "env": dict(sorted(self.env.items())),
            "idempotencyKey": self.idempotency_key,
            "storageBindings": [b.to_dict() for b in self.storage_bindings],
        }

    def digest(self) -> str:
        return "sha256:" + hashlib.sha256(_canonical(self.to_dict()).encode("utf-8")).hexdigest()


def validate_deployment_set(configs: list[DeploymentConfig]) -> list[str]:
    """Cross-deployment invariants: training and serving never share an
    identity, a principal-bound secret, or a signing key."""
    issues: list[str] = []
    by_workload: dict[str, list[DeploymentConfig]] = {"training": [], "inference": []}
    for config in configs:
        by_workload.setdefault(config.workload, []).append(config)
    training, inference = by_workload["training"], by_workload["inference"]
    train_principals = {c.principal for c in training if c.principal}
    for shared in sorted(train_principals & {c.principal for c in inference if c.principal}):
        issues.append(f"shared-principal-across-workloads:{shared}")
    train_secrets = {s.secret_name for c in training for s in c.secrets}
    serve_secrets = {s.secret_name for c in inference for s in c.secrets}
    for name in sorted(train_secrets & serve_secrets):
        cls = secret_class(name)
        if cls == "signing":
            issues.append(
                f"shared-signing-key-across-workloads:{name}: a serving replica holding the "
                "training MAC key could forge a training receipt"
            )
        else:
            issues.append(f"shared-secret-across-workloads:{name}:{cls}")
    names = [c.name for c in configs]
    for dup in sorted({n for n in names if names.count(n) > 1}):
        issues.append(f"duplicate-deployment-name:{dup}")
    keys = [c.idempotency_key for c in configs]
    for dup in sorted({k for k in keys if k and keys.count(k) > 1}):
        issues.append(f"duplicate-idempotency-key:{dup}")
    # A network volume shared across deployments is a trust boundary: a
    # writable one shared at all, or any one shared across workloads, is
    # refused (independent replica failure domains; no implicit cross-
    # workload write path). Two read-only caches of one workload may share.
    volumes: dict[str, list[tuple[str, str, str]]] = {}
    for config in configs:
        for binding in config.storage_bindings:
            if binding.is_network_volume and binding.pinned:
                volumes.setdefault(binding.resource_id or "", []).append(
                    (config.name, config.workload, binding.access_mode)
                )
    for holders in (volumes[k] for k in sorted(volumes)):
        if len(holders) < 2:
            continue
        holder_names = ",".join(sorted(h[0] for h in holders))
        if any(h[2] == "rw" for h in holders):
            issues.append(f"shared-rw-network-volume:{holder_names}")
        elif len({h[1] for h in holders}) > 1:
            issues.append(f"shared-network-volume-across-workloads:{holder_names}")
    return issues


def validate_object_storage_policy(policy: dict[str, Any]) -> list[str]:
    """Check a declared object-storage policy document against PRINCIPALS.

    Used by tests against ``infra/k8s/model-serving/object-storage-policy.json``
    so the declared policy can never drift from the enforced identity model.
    """
    issues: list[str] = []
    store = policy.get("authoritativeStore") or {}
    identities = (store.get("separateIdentities") or {}).get("principals") or {}
    for pid, principal in PRINCIPALS.items():
        declared = identities.get(pid)
        if declared is None:
            issues.append(f"policy-missing-principal:{pid}")
            continue
        declared_secrets = set(declared.get("secretNames") or [])
        expected_secrets = set(principal.secret_names)
        if declared_secrets != expected_secrets:
            issues.append(
                f"policy-secret-names-drift:{pid}:{sorted(declared_secrets ^ expected_secrets)}"
            )
        perms = set(declared.get("permissions") or [])
        writes = {p for p in perms if p.lower().startswith(("s3:put", "s3:delete"))}
        may_write = any(level == "rw" for level in principal.object_access.values())
        if writes and not may_write:
            issues.append(f"policy-write-permission-on-read-only-principal:{pid}:{sorted(writes)}")
        if may_write and not writes:
            issues.append(f"policy-missing-write-permission:{pid}")
        declared_access = declared.get("objectAccess") or {}
        for cls_id in OBJECT_CLASS_IDS:
            if declared_access.get(cls_id) != principal.object_access.get(cls_id, "none"):
                issues.append(f"policy-object-access-drift:{pid}:{cls_id}")
    all_secret_sets = [set(v.get("secretNames") or []) for v in identities.values()]
    seen: dict[str, int] = {}
    for names in all_secret_sets:
        for name in names:
            seen[name] = seen.get(name, 0) + 1
    for name, count in sorted(seen.items()):
        if count > 1:
            issues.append(f"policy-secret-shared-across-principals:{name}")
    layout = store.get("objectKeyLayout") or {}
    for cls_id, cls in OBJECT_KEY_LAYOUT.items():
        declared_cls = layout.get(cls_id)
        if declared_cls is None:
            issues.append(f"policy-missing-object-class:{cls_id}")
            continue
        if declared_cls.get("template") != cls.template:
            issues.append(f"policy-object-template-drift:{cls_id}")
        if declared_cls.get("writeOnce") is not True:
            issues.append(f"policy-object-class-not-write-once:{cls_id}")
        if set(declared_cls.get("writers") or []) != set(cls.writers):
            issues.append(f"policy-object-writers-drift:{cls_id}")
        if set(declared_cls.get("readers") or []) != set(cls.readers):
            issues.append(f"policy-object-readers-drift:{cls_id}")
    return issues


def hypothesis_report() -> dict[str, Any]:
    """The recorded hypotheses, honestly labeled as unproven."""
    return {
        "note": "Hypotheses, not proven decisions. The production GPU is selected "
        "by measured cost per successful learner interaction.",
        "hypotheses": DEPLOYMENT_HYPOTHESES,
        "qualifiedProfiles": sorted(GPU_PROFILES),
    }
