"""Image supply-chain step (CC-02 §5 / CC-03): resolve the training image
to an immutable registry digest and check the static supply-chain posture.

  * registry resolution via crane / skopeo / docker buildx imagetools —
    PASS only for a DIGEST-PINNED reference the registry confirms; a bare
    repository or tag resolves to HOLD (mutable; re-run pinned); a
    ``:latest`` reference is FAIL; BLOCKED_REAL_ENV with the exact
    commands when no tool can reach the registry;
  * cross-check against the control-plane record
    (``runpod-pod-qualification.redacted.json`` beside ``--out`` unless
    ``--pod-record`` says otherwise): the digest the reference names must
    be the digest the Pod is RUNNING; without a measured Pod record the
    gate is BLOCKED_REAL_ENV, never PASS;
  * static posture of ``docker/Dockerfile.ali-training`` (digest-pinned
    base, non-root 10001, no ssh, offline HF, trust_remote_code off, no
    mutable-branch installs) — measured locally, real, but not a registry
    proof;
  * cross-check against ``infra/k8s/model-serving/supply-chain-record.json``:
    null digests there are BLOCKED_REAL_ENV, never a pass; SBOM / scan /
    provenance digests must be present for PASS.

Usage:
  python3 infra/runpod/scripts/resolve_image_digest.py --ref ghcr.io/artpromedia/aivo-ali-training@sha256:… \
      --out <evidence>/image-supply-chain.json [--pod-record <evidence>/runpod-pod-qualification.redacted.json] \
      [--dockerfile docker/Dockerfile.ali-training] \
      [--supply-chain-record infra/k8s/model-serving/supply-chain-record.json] [--host-role pod]

Exit: 0 PASS · 1 FAIL · 2 BLOCKED_REAL_ENV · 3 HOLD.
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from aivo_runpod.imagedigest import (
    dockerfile_posture,
    is_digest_pinned,
    pod_record_cross_check,
    posture_status,
    resolve_image_digest,
)
from aivo_runpod.probe import default_host_role, probe_environ, subprocess_runner
from aivo_runpod.qualification import EXIT_CODES, step_record, write_record

REPO_ROOT = Path(__file__).resolve().parents[3]
POD_RECORD_FILENAME = "runpod-pod-qualification.redacted.json"
_STATUS_ORDER = ("FAIL", "BLOCKED_REAL_ENV", "HOLD", "PASS")


def supply_chain_check(record: dict[str, Any]) -> dict[str, Any]:
    image = record.get("trainingImage") or {}
    att = image.get("attestations") or {}
    fields = {
        "imageDigest": image.get("imageDigest"),
        "baseImageDigest": (image.get("baseImage") or {}).get("digest"),
        "sbomDigest": (att.get("sbom") or {}).get("digest"),
        "vulnerabilityScanDigest": (att.get("vulnerabilityScan") or {}).get("digest"),
        "provenanceDigest": (att.get("provenance") or {}).get("digest"),
        "signatureIdentity": (att.get("signature") or {}).get("identity"),
    }
    placeholder = "sha256:" + "0" * 64
    missing = [k for k, v in fields.items() if not v or v == placeholder]
    return {
        "fields": fields,
        "missing": missing,
        "status": "BLOCKED_REAL_ENV" if missing else "PASS",
    }


def worst_status(statuses: list[str]) -> str:
    for status in _STATUS_ORDER:
        if status in statuses:
            return status
    return "HOLD"


def load_pod_record(path: Path) -> dict[str, Any] | None:
    if not path.is_file():
        return None
    try:
        doc = json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError:
        return None
    return doc if isinstance(doc, dict) else None


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    parser.add_argument("--ref", required=True)
    parser.add_argument("--out", required=True)
    parser.add_argument(
        "--pod-record",
        help="control-plane step record to cross-check the running image digest against "
        f"(default: {POD_RECORD_FILENAME} beside --out)",
    )
    parser.add_argument(
        "--dockerfile", default=str(REPO_ROOT / "docker" / "Dockerfile.ali-training")
    )
    parser.add_argument(
        "--supply-chain-record",
        default=str(REPO_ROOT / "infra" / "k8s" / "model-serving" / "supply-chain-record.json"),
    )
    parser.add_argument("--host-role", choices=("pod", "local-rehearsal"))
    args = parser.parse_args(argv)

    host_role = args.host_role or default_host_role(probe_environ())
    out_path = Path(args.out)
    pod_record_path = (
        Path(args.pod_record) if args.pod_record else out_path.parent / POD_RECORD_FILENAME
    )
    resolution = resolve_image_digest(args.ref, subprocess_runner)
    cross = pod_record_cross_check(resolution, load_pod_record(pod_record_path))
    dockerfile_text = Path(args.dockerfile).read_text(encoding="utf-8")
    posture_issues = dockerfile_posture(dockerfile_text)
    record_doc = json.loads(Path(args.supply_chain_record).read_text(encoding="utf-8"))
    chain = supply_chain_check(record_doc)

    posture = posture_status(posture_issues)
    status = worst_status([resolution["status"], cross["status"], posture, chain["status"]])
    detail_parts = [
        f"registry:{resolution['status']}"
        + (f" ({resolution['reasons'][0]})" if resolution["reasons"] else ""),
        f"pod-record:{cross['status']} ({cross['detail']})",
        f"dockerfile-posture:{posture}"
        + (f" {','.join(posture_issues)}" if posture_issues else ""),
        f"supply-chain-record:{chain['status']}"
        + (f" missing {','.join(chain['missing'])}" if chain["missing"] else ""),
    ]
    command = (
        f"python3 infra/runpod/scripts/resolve_image_digest.py --ref {args.ref} --out {args.out}"
    )
    record = step_record(
        "image",
        status,
        "; ".join(detail_parts),
        command,
        host_role,
        referencePinned=is_digest_pinned(args.ref),
        resolution=resolution,
        podRecordCrossCheck=cross,
        dockerfile=str(Path(args.dockerfile).relative_to(REPO_ROOT))
        if str(args.dockerfile).startswith(str(REPO_ROOT))
        else args.dockerfile,
        dockerfilePostureIssues=posture_issues,
        dockerfilePostureStatus=posture,
        supplyChainRecord=chain,
        operatorCommands=resolution["operatorCommands"]
        + (record_doc.get("verificationCommands") or []),
        gateRule="PASS needs: digest-pinned reference == registry digest == the Pod's running "
        "image digest (control-plane record, measured), Dockerfile posture clean (a placeholder "
        "base digest is HOLD, any other posture issue FAIL), supply-chain-record digests non-null",
    )
    write_record(out_path.parent, out_path.name, record, "infra.runpod.resolve_image_digest")
    print(
        json.dumps(
            {"status": record["status"], "detail": record["detail"], "out": args.out}, indent=2
        )
    )
    return EXIT_CODES[record["status"]]


if __name__ == "__main__":
    raise SystemExit(main())
