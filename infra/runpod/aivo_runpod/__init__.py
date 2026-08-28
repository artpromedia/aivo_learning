"""Aivo RunPod control-plane integration (Prompt 03).

Typed deployment configuration (:mod:`config`), the official-SDK client
boundary with a faithful local fake (:mod:`client`), the fail-closed
lifecycle with signed receipts (:mod:`lifecycle`), and the read-only
model-cache synchronizer (:mod:`cache_sync`).

Product decisions are enforced in the types, not in prose: Secure Cloud
only for learner traffic; independent single-GPU inference Pods (never
one multi-GPU process simulating HA); qualified GPU profiles with the
48GB-pair and A100-training configurations recorded as HYPOTHESES until
cost-per-successful-interaction evidence exists.

No credential is stored, logged, or written into receipts — keys are read
from the environment at call time and every record is scrubbed.
"""
from __future__ import annotations

from aivo_runpod.client import FakeRunPodClient, RunPodSdkClient, RunPodUnavailable
from aivo_runpod.config import (
    DEPLOYMENT_HYPOTHESES,
    GPU_PROFILES,
    DeploymentConfig,
    SecretRef,
    hypothesis_report,
)
from aivo_runpod.lifecycle import DeploymentLifecycle, LifecycleResult

__all__ = [
    "DEPLOYMENT_HYPOTHESES",
    "GPU_PROFILES",
    "DeploymentConfig",
    "DeploymentLifecycle",
    "FakeRunPodClient",
    "LifecycleResult",
    "RunPodSdkClient",
    "RunPodUnavailable",
    "SecretRef",
    "hypothesis_report",
]
