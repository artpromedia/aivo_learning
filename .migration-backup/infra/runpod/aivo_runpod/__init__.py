"""Aivo RunPod control-plane integration (Prompt 03; hardened by CC-02/CC-03).

Typed deployment configuration (:mod:`config`), the official-SDK client
boundary with a faithful local fake (:mod:`client`), the fail-closed
lifecycle with signed receipts (:mod:`lifecycle`), the read-only
model-cache synchronizer (:mod:`cache_sync`), idempotent template
``sync``/``verify`` (:mod:`sync`), the immutable artifact store and
checkpoint-persistence probe (:mod:`storage`), the safe on-Pod probe
(:mod:`probe`), Pod-record redaction (:mod:`redact`), image-digest
resolution (:mod:`imagedigest`), the executed Pod-side security checks
(:mod:`podsecurity`), cost/lifecycle evidence derivation
(:mod:`costevidence`) and the qualification decision rule
(:mod:`qualification`).

Product decisions are enforced in the types, not in prose: Secure Cloud
only for learner traffic; independent single-GPU inference Pods (never
one multi-GPU process simulating HA); qualified GPU profiles with the
48GB-pair and A100-training configurations recorded as HYPOTHESES until
cost-per-successful-interaction evidence exists; four separate workload
principals; content-addressed write-once object keys; execute mode that
refuses null, placeholder or mutable digests.

No credential is stored, logged, or written into receipts — keys are read
from the environment at call time and every record is scrubbed.
"""

from __future__ import annotations

from aivo_runpod.client import FakeRunPodClient, RunPodSdkClient, RunPodUnavailable
from aivo_runpod.config import (
    DEPLOYMENT_HYPOTHESES,
    GPU_PROFILES,
    OBJECT_KEY_LAYOUT,
    PRINCIPALS,
    DeploymentConfig,
    PortPolicy,
    SecretRef,
    SpendControls,
    hypothesis_report,
    identity_matrix,
    validate_deployment_set,
    validate_object_key,
)
from aivo_runpod.lifecycle import DeploymentLifecycle, LifecycleResult

__all__ = [
    "DEPLOYMENT_HYPOTHESES",
    "GPU_PROFILES",
    "OBJECT_KEY_LAYOUT",
    "PRINCIPALS",
    "DeploymentConfig",
    "DeploymentLifecycle",
    "FakeRunPodClient",
    "LifecycleResult",
    "PortPolicy",
    "RunPodSdkClient",
    "RunPodUnavailable",
    "SecretRef",
    "SpendControls",
    "hypothesis_report",
    "identity_matrix",
    "validate_deployment_set",
    "validate_object_key",
]
