"""RunPod deployment CLI (Prompt 03, WS1). plan / create / inspect /
update / drain / terminate over a typed deployment config.

`plan` is a pure dry run. `create` enforces the cost ceiling and replica
cap before any control-plane call and is idempotent by the config's
idempotency key. Without AIVO_RUNPOD_API_KEY every real operation reports
blocked_real_env (exit 2) with the exact operator command — never a
silent skip, never invented evidence. `--fake` drives the same lifecycle
against the in-memory control plane (CI and rehearsals).

Usage:
  python3 infra/runpod/scripts/deploy.py plan      --config <deployment.json>
  python3 infra/runpod/scripts/deploy.py create    --config <deployment.json> [--fake]
  python3 infra/runpod/scripts/deploy.py inspect   --config <deployment.json> --pod-id <id> [--fake]
  python3 infra/runpod/scripts/deploy.py drain     --config <deployment.json> --pod-id <id> [--fake]
  python3 infra/runpod/scripts/deploy.py terminate --config <deployment.json> --pod-id <id> [--fake]
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from aivo_runpod.client import FakeRunPodClient, RunPodSdkClient
from aivo_runpod.config import DeploymentConfig, SecretRef
from aivo_runpod.lifecycle import DeploymentLifecycle

RECEIPTS_DIR = Path(__file__).resolve().parents[1] / "receipts"


def load_config(path: str) -> DeploymentConfig:
    raw = json.loads(Path(path).read_text(encoding="utf-8"))
    return DeploymentConfig(
        name=raw.get("name") or "",
        workload=raw.get("workload") or "",
        cloud_type=raw.get("cloudType") or "",
        gpu_profile=raw.get("gpuProfile") or "",
        gpu_count=int(raw.get("gpuCount") or 0),
        image_digest=raw.get("imageDigest") or "",
        model_snapshot_digest=raw.get("modelSnapshotDigest") or "",
        adapter_digests=tuple(raw.get("adapterDigests") or ()),
        region=raw.get("region") or "",
        data_center_ids=tuple(raw.get("dataCenterIds") or ()),
        cost_ceiling_usd_per_hour=float(raw.get("costCeilingUsdPerHour") or 0),
        max_replicas=int(raw.get("maxReplicas") or 0),
        replica_index=int(raw.get("replicaIndex") or 0),
        container_disk_gb=int(raw.get("containerDiskGb") or 60),
        volume_gb=int(raw.get("volumeGb") or 200),
        volume_mount_path=raw.get("volumeMountPath") or "/models",
        volume_read_only=bool(raw.get("volumeReadOnly", True)),
        ports=tuple(raw.get("ports") or ()),
        secrets=tuple(
            SecretRef(env_var=s["envVar"], secret_name=s["secretName"])
            for s in raw.get("secretRefs") or ()
        ),
        env=dict(raw.get("env") or {}),
        idempotency_key=raw.get("idempotencyKey") or "",
    )


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("operation", choices=("plan", "create", "inspect", "update", "drain", "terminate"))
    parser.add_argument("--config", required=True)
    parser.add_argument("--pod-id")
    parser.add_argument("--changes", help="JSON object of changes (update only)")
    parser.add_argument("--fake", action="store_true", help="in-memory control plane (CI/rehearsal)")
    args = parser.parse_args(argv)

    config = load_config(args.config)
    client = FakeRunPodClient() if args.fake else RunPodSdkClient()
    lifecycle = DeploymentLifecycle(client, RECEIPTS_DIR)

    if args.operation == "plan":
        result = lifecycle.plan(config)
    elif args.operation == "create":
        result = lifecycle.create(config)
    elif args.operation == "update":
        if not args.pod_id or not args.changes:
            parser.error("update requires --pod-id and --changes")
        result = lifecycle.update(config, args.pod_id, json.loads(args.changes))
    else:
        if not args.pod_id:
            parser.error(f"{args.operation} requires --pod-id")
        result = getattr(lifecycle, args.operation)(config, args.pod_id)

    print(json.dumps(result.to_dict(), indent=2, sort_keys=True))
    return {"ok": 0, "refused": 1, "failed": 1, "blocked_real_env": 2}[result.outcome]


if __name__ == "__main__":
    raise SystemExit(main())
