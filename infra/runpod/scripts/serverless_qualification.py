#!/usr/bin/env python3
"""Render a held, model-specific serverless plan. No API calls or paid mutations.

Input is the supervisor's aivo.release-target/1 document, not a hand-written
model identity. Exit 3 means a rendered plan still needs operator release
inputs; it is never evidence that an endpoint was deployed or qualified.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path, PurePosixPath
from typing import TYPE_CHECKING, Any

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT / "ml" / "runtime"))

if TYPE_CHECKING:
    from runtime.ingress import ReleaseTargetError, load_release_target
else:
    from ingress import ReleaseTargetError, load_release_target

PROFILES = {
    "aivo-tutor": ROOT / "infra/runpod/serverless/tutor-qualification.json",
    "aivo-reasoner": ROOT / "infra/runpod/serverless/reasoner-qualification.json",
}
GPU_TYPES = {
    "a100-pcie-80gb": "NVIDIA A100 80GB PCIe",
    "a100-sxm-80gb": "NVIDIA A100-SXM4-80GB",
}


def render_plan(release_target: Path, endpoint_id: str | None = None) -> dict[str, Any]:
    target = load_release_target(release_target)
    if target.model_id not in PROFILES:
        raise ReleaseTargetError(["qualification-requires-supported-model-shadow-binding"])
    profile = json.loads(PROFILES[target.model_id].read_text(encoding="utf-8"))
    issues: list[str] = []
    if (target.model_id, target.pool, target.stage) != (
        profile["modelId"],
        profile["pool"],
        "shadow",
    ):
        issues.append("qualification-requires-supported-model-shadow-binding")
    if target.bounds.get("AIVO_POOL") != target.pool:
        issues.append("qualification-runtime-pool-mismatch")
    if target.gpu_profile not in GPU_TYPES:
        issues.append("qualification-requires-approved-a100-80gb-profile")
    if target.ingress_port != profile["port"] or target.tls_ref:
        issues.append("qualification-requires-token-ingress-on-port-9090")
    if not re.fullmatch(r"[A-Z][A-Z0-9_]+", target.auth_ref):
        issues.append("ingress-auth-ref-must-be-a-secret-name")
    if endpoint_id is not None and not re.fullmatch(r"[a-z0-9-]+", endpoint_id):
        issues.append("endpoint-id-invalid")
    snapshot = PurePosixPath(target.snapshot_path)
    if not snapshot.parts or snapshot.is_absolute() or ".." in snapshot.parts:
        issues.append("snapshot-path-must-be-volume-relative")
    volumes = [
        b
        for b in target.storage_bindings
        if b.get("resourceId")
        and b.get("dataCenterId") == target.data_center_id
        and b.get("mountPath") == "/runpod-volume"
        and (b.get("accessMode") == "ro" or b.get("readOnly") is True)
    ]
    if len(volumes) != 1:
        issues.append("one-read-only-volume-binding-in-target-data-center-required")
    if issues:
        raise ReleaseTargetError(issues)
    env = {
        "AIVO_BALANCER_UPSTREAM_MODE": "runpod-serverless",
        "AIVO_BALANCER_EXPECTED_MODEL_ID": target.model_id,
        "AIVO_BALANCER_EXPECTED_MODEL_VERSION": target.model_version,
        "AIVO_BALANCER_EXPECTED_ARTIFACT_DIGEST": target.weights_digest,
        "AIVO_BALANCER_EXPECTED_STAGE": target.stage,
        "AIVO_BALANCER_EXPECTED_POOL": target.pool,
        "AIVO_BALANCER_MAX_CONCURRENCY": "1",
        "AIVO_BALANCER_MAX_QUEUE_DEPTH": "1",
        "AIVO_BALANCER_MAX_QUEUE_WAIT_SECONDS": "1",
        "AIVO_BALANCER_MAX_BODY_BYTES": "1048576",
        "AIVO_BALANCER_TIMEOUT_SECONDS": str(profile["requestTimeoutSeconds"]),
        "AIVO_BALANCER_COLD_START_TIMEOUT_SECONDS": str(profile["coldStartTimeoutSeconds"]),
        "AIVO_BALANCER_PROBE_INTERVAL_SECONDS": "5",
    }
    if target.bundle_digest:
        env["AIVO_BALANCER_EXPECTED_BUNDLE_DIGEST"] = target.bundle_digest
    if endpoint_id:
        env["AIVO_BALANCER_UPSTREAMS"] = f"endpoint=https://{endpoint_id}.api.runpod.ai"
    artifact_dir = PurePosixPath("/runpod-volume/aivo-serverless") / target.model_id.removeprefix(
        "aivo-"
    )
    return {
        "kind": "aivo.serverless-qualification-plan/1",
        "status": "HOLD",
        "applyEnabled": False,
        "profile": profile,
        "deploymentId": target.deployment_id,
        "worker": {
            "image": f"{target.image_repository}@{target.image_digest}",
            "gpuTypeIds": [GPU_TYPES[target.gpu_profile]],
            "dataCenterIds": [target.data_center_id],
            "networkVolumeId": volumes[0]["resourceId"],
            "env": {
                "PORT": "9090",
                "PORT_HEALTH": "9091",
                "HEALTH_CHECK_PATH": "/ping",
                # Startup's container_identity step compares this against the
                # release target's digest; without it the worker never readies.
                "AIVO_RUNTIME_IMAGE_DIGEST": target.image_digest,
            },
            "secretRefs": [target.auth_ref],
            "command": [
                "python3",
                "-m",
                "supervisor",
                "--release-target",
                str(artifact_dir / "release-target.json"),
                "--snapshot-document",
                str(artifact_dir / "snapshot.approved.json"),
                "--snapshot-dir",
                str(PurePosixPath("/runpod-volume") / snapshot),
                "--serverless-health-port",
                "9091",
            ],
        },
        "balancer": {
            "env": env,
            "secretRefs": [
                "AIVO_BALANCER_RUNPOD_API_KEY",
                "AIVO_BALANCER_UPSTREAM_TOKEN_ENDPOINT",
                "AIVO_BALANCER_INBOUND_TOKEN",
                "AIVO_BALANCER_ADMIN_TOKEN",
            ],
            "readinessProbe": {"httpGet": {"path": "/ping", "port": 9090}},
            "livenessProbe": {"httpGet": {"path": "/ping", "port": 9090}},
        },
        "qualificationGatewayEnv": {
            "AIVO_MODEL_RUNTIME_TIMEOUT_SECONDS": str(profile["requestTimeoutSeconds"]),
            "AIVO_GATEWAY_TOTAL_DEADLINE_SECONDS": str(profile["requestTimeoutSeconds"] + 10),
        },
        "requiredBeforeApply": [
            "fresh signed inference and balancer images containing serverless support",
            "signed authorization permitting this model's synthetic shadow evaluation",
            "verified release target, signed snapshot approval and sealed volume contents",
            "serving verification keyring through existing secret references",
            "endpoint-scoped RunPod inference key in balancer secret only",
            "approved aggregate spend cap, deadline and operator-enforced endpoint shutdown",
            "provider readback verifying load-balancing type, min 0, max 1, GPU and volume",
            "canonical gateway/balancer deployment with learner traffic held",
        ],
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--release-target", type=Path, required=True)
    parser.add_argument("--endpoint-id")
    args = parser.parse_args()
    try:
        plan = render_plan(args.release_target, args.endpoint_id)
    except (ReleaseTargetError, OSError, ValueError) as exc:
        issues = exc.issues if isinstance(exc, ReleaseTargetError) else [type(exc).__name__]
        print(json.dumps({"status": "REFUSED", "issues": issues}))
        return 2
    print(json.dumps(plan, indent=2, sort_keys=True))
    return 3


if __name__ == "__main__":
    raise SystemExit(main())
