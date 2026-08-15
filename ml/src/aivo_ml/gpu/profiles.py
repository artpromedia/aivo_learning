"""GPU execution profiles (EduCore Production, Phase 6).

Python twin of ``GpuExecutionProfile`` and ``GPU_PROFILE_IDS`` in
``@aivo/aivo-intelligence-contracts`` (src/educore-production.ts). One
document per contract profile id, camelCase, content-addressed.

The profile is the reviewed shape of an execution slot — GPU type and
count, precision, sharding mode, checkpointing posture, interconnect.
``custom-reviewed`` is the single escape hatch and it is NOT free-form:
it validates only when it carries a ``reviewRef`` naming the recorded
SRE review; the shipped template deliberately omits one, so it is
unusable until a review is attached (fail closed).

Stdlib-only; issue-list ``validate_profile`` (house convention).

CPU-proof status (honest): fully exercised by tests on CPU, no network.
The ``cpu-proof`` profile exists precisely so the whole execution path
can be proven on a machine with zero GPUs.
"""
from __future__ import annotations

import hashlib
import json
from collections.abc import Mapping
from typing import Any

from aivo_ml.recipes import GPU_PROFILE_IDS, PRECISION_MODES, SHARDING_MODES

#: The seven contract profiles, keyed by GPU_PROFILE_IDS member.
GPU_PROFILES: dict[str, dict[str, Any]] = {
    "cpu-proof": {
        "profileId": "cpu-proof",
        # No gpuType/interconnect: absent for cpu-proof per the contract.
        "gpuCount": 0,
        "precision": "fp32",
        "sharding": "none",
        "activationCheckpointing": False,
        "distributedCheckpointing": False,
    },
    "single-h100-qlora": {
        "profileId": "single-h100-qlora",
        "gpuType": "H100-SXM-80GB",
        "gpuCount": 1,
        "precision": "bf16",
        "sharding": "none",
        "activationCheckpointing": True,
        "distributedCheckpointing": False,
    },
    "single-h200-qlora": {
        "profileId": "single-h200-qlora",
        "gpuType": "H200-141GB",
        "gpuCount": 1,
        "precision": "bf16",
        "sharding": "none",
        "activationCheckpointing": True,
        "distributedCheckpointing": False,
    },
    "single-gpu-eval": {
        "profileId": "single-gpu-eval",
        "gpuType": "H100-SXM-80GB",
        "gpuCount": 1,
        "precision": "bf16",
        "sharding": "none",
        "activationCheckpointing": False,
        "distributedCheckpointing": False,
    },
    "four-h100-sxm-80gb": {
        "profileId": "four-h100-sxm-80gb",
        "gpuType": "H100-SXM-80GB",
        "gpuCount": 4,
        "precision": "bf16",
        "sharding": "fsdp2",
        "activationCheckpointing": True,
        "distributedCheckpointing": True,
        "interconnect": "nvlink",
    },
    "four-h200-141gb": {
        "profileId": "four-h200-141gb",
        "gpuType": "H200-141GB",
        "gpuCount": 4,
        "precision": "bf16",
        "sharding": "fsdp2",
        "activationCheckpointing": True,
        "distributedCheckpointing": True,
        "interconnect": "nvlink",
    },
    # Template only: validates ONLY once a reviewRef names the recorded
    # SRE review. Shipped without one on purpose — fail closed.
    "custom-reviewed": {
        "profileId": "custom-reviewed",
        "gpuCount": 1,
        "precision": "bf16",
        "sharding": "none",
        "activationCheckpointing": False,
        "distributedCheckpointing": False,
    },
}


def validate_profile(profile: Mapping[str, Any]) -> list[str]:
    """Issue-list validation; every problem at once, empty = acceptable."""
    issues: list[str] = []
    profile_id = profile.get("profileId")
    if profile_id not in GPU_PROFILE_IDS:
        issues.append(f"unknown-profile-id:{profile_id!r}")

    count = profile.get("gpuCount")
    if not isinstance(count, int) or count < 0:
        issues.append("gpu-count-must-be-a-non-negative-int")
    else:
        if count == 0 and profile.get("gpuType") is not None:
            issues.append("gpu-type-present-on-zero-gpu-profile")
        if count > 0 and profile_id != "custom-reviewed" and not profile.get("gpuType"):
            issues.append("gpu-type-required-when-gpu-count-positive")

    if profile.get("precision") not in PRECISION_MODES:
        issues.append(f"unknown-precision:{profile.get('precision')!r}")

    sharding = profile.get("sharding")
    if sharding not in SHARDING_MODES:
        issues.append(f"unknown-sharding-mode:{sharding!r}")
    elif sharding == "fsdp2" and isinstance(count, int) and count < 2:
        issues.append("fsdp2-requires-at-least-two-gpus")

    for flag in ("activationCheckpointing", "distributedCheckpointing"):
        if not isinstance(profile.get(flag), bool):
            issues.append(f"{flag}-must-be-a-bool")

    if profile_id == "custom-reviewed" and not str(profile.get("reviewRef") or "").strip():
        issues.append(
            "custom-reviewed-requires-review-ref — a custom profile is usable "
            "only with a recorded SRE review reference"
        )
    return issues


class ProfileRejected(RuntimeError):
    def __init__(self, issues: list[str]):
        super().__init__("invalid GPU profile: " + "; ".join(issues))
        self.issues = issues


def require_valid_profile(profile: Mapping[str, Any]) -> Mapping[str, Any]:
    """Fail-closed gate: no execution slot under an unreviewed shape."""
    issues = validate_profile(profile)
    if issues:
        raise ProfileRejected(issues)
    return profile


def profile_digest(profile: Mapping[str, Any]) -> str:
    """Content address: ``"sha256:" + sha256(canonical sorted JSON)``."""
    canonical = json.dumps(profile, sort_keys=True, separators=(",", ":"))
    return "sha256:" + hashlib.sha256(canonical.encode("utf-8")).hexdigest()
