#!/usr/bin/env python3
"""Build the two per-model volume artifacts a Serverless worker reads at start:

  <out>/<model>/release-target.json      aivo.release-target/1 (runtime format)
  <out>/<model>/snapshot.approved.json   the committed, signed 00-snapshot.json

Every value is a committed fact (signed snapshot document, pool profile,
qualification profile, supply-chain record) except the shadow-stage
``--deployment-id``, which the staging registry issues. The document is
validated by the runtime's own loader and rendered through the HOLD-only
Serverless planner, so an unrenderable target never reaches the volume.

Writes nothing to any store and never authorizes serving. Exit 2 on refusal.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import shutil
import sys
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT / "ml" / "runtime"))
sys.path.insert(0, str(ROOT / "infra" / "runpod" / "scripts"))

from ingress import ReleaseTargetError, release_target_from_document  # noqa: E402
from pool_profiles import profile_for_model, runtime_bounds_configmap  # noqa: E402
from serverless_qualification import render_plan  # noqa: E402

MODELS = {
    "aivo-tutor": ("qwen3.5-35b-a3b-fp8", "tutor"),
    "aivo-reasoner": ("qwen3.8-27b", "reasoner"),
}
GPU_PROFILE = "a100-pcie-80gb"
DATA_CENTER = "US-KS-2"
VOLUME_ID = "zwm555gmyp"
AUTH_REF = "AIVO_RUNTIME_PROXY_TOKEN"
PORT = 9090


class ArtifactRefused(ValueError):
    pass


def digest_of(path: Path) -> str:
    return "sha256:" + hashlib.sha256(path.read_bytes()).hexdigest()


def build(
    model_id: str,
    deployment_id: str,
    image_digest: str,
    source_sha: str,
    gpu_profile: str = GPU_PROFILE,
) -> dict[str, Any]:
    candidate, short = MODELS[model_id]
    snapshot_path = ROOT / "ml" / "approvals" / candidate / "00-snapshot.json"
    snapshot = json.loads(snapshot_path.read_text(encoding="utf-8"))
    if (
        not re.fullmatch(r"dep_[a-z0-9_-]+_shadow_snap-[0-9a-f]{16}", deployment_id)
        or snapshot["snapshotId"] not in deployment_id
    ):
        raise ArtifactRefused("deployment-id-must-be-this-snapshots-shadow-rung")
    record = json.loads(
        (ROOT / "infra/k8s/model-serving/supply-chain-record.json").read_text(encoding="utf-8")
    )
    if record["image"]["imageDigest"] != image_digest:
        raise ArtifactRefused("image-digest-must-match-committed-supply-chain-record")
    profile = profile_for_model(model_id)
    if gpu_profile not in profile.gpu_profiles:
        raise ArtifactRefused("gpu-profile-not-admitted-by-the-model-pool")
    qualification = json.loads(
        (ROOT / f"infra/runpod/serverless/{short}-qualification.json").read_text(encoding="utf-8")
    )
    if snapshot.get("candidateId") != candidate:
        raise ArtifactRefused("snapshot-candidate-mismatch")
    revision = snapshot["immutableRevision"]
    document = {
        "kind": "aivo.release-target/1",
        "image": {"repository": record["image"]["name"], "digest": image_digest},
        "modelId": model_id,
        "modelVersion": revision,
        "digests": {
            "weights": snapshot["weightsDigest"],
            "tokenizer": snapshot["tokenizerDigest"],
            "manifest": snapshot["fileManifestDigest"],
            "bundle": None,
        },
        "snapshotPath": f"snapshots/{candidate}/{revision}",
        "stage": qualification["stage"],
        "pool": qualification["pool"],
        "gpu": {"profile": gpu_profile, "dataCenterId": DATA_CENTER},
        "storageBindings": [
            {
                "purpose": "weights-cache",
                "kind": "runpod-network-volume",
                "resourceId": VOLUME_ID,
                "dataCenterId": DATA_CENTER,
                "mountPath": "/runpod-volume",
                "accessMode": "ro",
                "readOnly": True,
                "principal": "aivo-model-inference-ro",
            }
        ],
        "endpoint": {"ingressPort": PORT, "authRef": AUTH_REF, "tlsRef": None},
        "bounds": runtime_bounds_configmap(profile),
        "sourceSha": source_sha,
        "deploymentId": deployment_id,
    }
    target = release_target_from_document(document)
    if (target.model_id, target.pool, target.stage) != (model_id, profile.pool, "shadow"):
        raise ArtifactRefused("target-identity-mismatch")
    return {"document": document, "snapshotDocument": snapshot_path}


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--model", choices=sorted(MODELS), required=True)
    parser.add_argument("--deployment-id", required=True)
    parser.add_argument("--image-digest", required=True)
    parser.add_argument("--source-sha", required=True)
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--gpu-profile", default=GPU_PROFILE)
    args = parser.parse_args(argv)
    try:
        if not re.fullmatch(r"sha256:[0-9a-f]{64}", args.image_digest):
            raise ArtifactRefused("image-digest-invalid")
        if not re.fullmatch(r"[0-9a-f]{40}", args.source_sha):
            raise ArtifactRefused("source-sha-invalid")
        built = build(
            args.model, args.deployment_id, args.image_digest, args.source_sha, args.gpu_profile
        )
        out = args.out / args.model.removeprefix("aivo-")
        out.mkdir(parents=True, exist_ok=True)
        target_path = out / "release-target.json"
        target_path.write_text(
            json.dumps(built["document"], indent=2, sort_keys=True) + "\n", encoding="utf-8"
        )
        shutil.copyfile(built["snapshotDocument"], out / "snapshot.approved.json")
        plan = render_plan(target_path)
        if plan["status"] != "HOLD" or plan["applyEnabled"] is not False:
            raise ArtifactRefused("planner-did-not-hold")
        result = {
            "status": "ARTIFACTS_BUILT_NOT_PUBLISHED",
            "model": args.model,
            "volumeDir": f"aivo-serverless/{args.model.removeprefix('aivo-')}",
            "releaseTargetDigest": digest_of(target_path),
            "snapshotDocumentDigest": digest_of(out / "snapshot.approved.json"),
            "workerCommand": plan["worker"]["command"],
            "servingAuthorized": False,
        }
    except (ArtifactRefused, ReleaseTargetError, OSError, KeyError, ValueError) as exc:
        issues = exc.issues if isinstance(exc, ReleaseTargetError) else [str(exc)]
        print(json.dumps({"status": "REFUSED", "issues": issues, "servingAuthorized": False}))
        return 2
    print(json.dumps(result, indent=2, sort_keys=True))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
