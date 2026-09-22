"""Checkpoint storage persistence + object-store round-trip test (CC-02 §4).

Phases (run in this order on the Pod):

  write          random NON-SECRET object → intended checkpoint path,
                 sha256 + boot id recorded (HOLD: awaiting restart)
  post-restart   after restarting the Pod/container with the approved
                 method: same digest AND a changed container instance → PASS;
                 then re-proves self-test + round-trip so the ONE record
                 carries every section the §9e security evidence reads
  recreate       on a DIFFERENT Pod created on the same network volume after
                 the original was terminated: same digest AND manifest, a
                 changed container instance AND a changed (hashed) Pod id
                 → PASS; a stop/start of the same Pod is HOLD, never PASS
  round-trip     upload to the authoritative store under a content-
                 addressed checkpoint key, download into a CLEAN directory,
                 verify digest (BLOCKED_REAL_ENV without credentials)
  self-test      prove corrupted / truncated / wrong-digest objects and
                 write-once / mutable-key / serving-write violations are
                 refused (a local proof about the verifier)
  all            write + self-test + round-trip

Usage:
  python3 infra/runpod/scripts/storage_persistence_test.py --phase write \
      --checkpoint-dir /workspace/checkpoints --out <evidence>/storage-persistence.json
  python3 infra/runpod/scripts/storage_persistence_test.py --phase post-restart ...
  python3 infra/runpod/scripts/storage_persistence_test.py --phase recreate ...   # on Pod B
  python3 infra/runpod/scripts/storage_persistence_test.py --phase round-trip \
      --checkpoint-dir /workspace/checkpoints --bucket aivo-model-artifacts \
      --endpoint-url <approved> --campaign-id <id> --run-id <id> --out ...
  (offline rehearsal: --local-store-root DIR instead of --bucket)

Exit: 0 PASS · 1 FAIL · 2 BLOCKED_REAL_ENV · 3 HOLD.
"""

from __future__ import annotations

import argparse
import json
import shutil
import sys
import tempfile
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from aivo_runpod.probe import default_host_role, probe_environ
from aivo_runpod.qualification import EXIT_CODES, evidence_path, step_record, write_record
from aivo_runpod.storage import (
    PROBE_FILENAME,
    PROBE_STATE_FILENAME,
    ArtifactObjectStore,
    LocalDirArtifactStore,
    S3ArtifactStore,
    probe_object_path,
    recreate_verification,
    restart_verification,
    round_trip,
    tamper_self_test,
    write_probe_object,
)

PHASES: tuple[str, ...] = ("write", "post-restart", "recreate", "round-trip", "self-test", "all")


def _worst(statuses: list[str]) -> str:
    order = ("FAIL", "BLOCKED_REAL_ENV", "HOLD", "PASS", "NOT_APPLICABLE")
    for status in order:
        if status in statuses:
            return status
    return "HOLD"


def _store(args: argparse.Namespace) -> ArtifactObjectStore:
    if args.local_store_root:
        return LocalDirArtifactStore(Path(args.local_store_root), principal=args.principal)
    return S3ArtifactStore(
        bucket=args.bucket, endpoint_url=args.endpoint_url or None, principal=args.principal
    )


def run_phase(args: argparse.Namespace, phase: str, host_role: str) -> dict[str, Any]:
    checkpoint_dir = Path(args.checkpoint_dir)
    shown_dir = evidence_path(checkpoint_dir, host_role)
    if phase == "write":
        record = write_probe_object(checkpoint_dir, size_bytes=args.size_bytes)
        return {
            "status": "HOLD",
            "detail": "probe object written and fsynced; restart the Pod/container, then run --phase post-restart",
            "record": record,
        }
    if phase == "post-restart":
        record = restart_verification(checkpoint_dir)
        return {
            "status": record["outcome"],
            "detail": record.get("detail")
            or "; ".join(record.get("issues") or [])
            or "digest verified after restart",
            "record": record,
        }
    if phase == "recreate":
        record = recreate_verification(checkpoint_dir)
        return {
            "status": record["outcome"],
            "detail": record.get("detail")
            or "; ".join(record.get("issues") or [])
            or "digest and manifest verified on a different Pod",
            "record": record,
        }
    if phase == "round-trip":
        state_path = checkpoint_dir / PROBE_STATE_FILENAME
        if not state_path.is_file():
            return {"status": "FAIL", "detail": "run --phase write first", "record": None}
        state = json.loads(state_path.read_text(encoding="utf-8"))
        key = f"checkpoints/{args.campaign_id}/{args.run_id}/step-0/{state['sha256']}/{PROBE_FILENAME}"
        clean_dir = Path(tempfile.mkdtemp(prefix="aivo-roundtrip-"))
        try:
            record = round_trip(
                _store(args), key, probe_object_path(checkpoint_dir, state), clean_dir
            )
        finally:
            shutil.rmtree(clean_dir, ignore_errors=True)
        detail = (
            "; ".join(record.get("issues") or [])
            or f"round trip verified via {record['storeIdentity']}"
        )
        if record["outcome"] == "BLOCKED_REAL_ENV":
            record["operatorCommand"] = (
                "export AIVO_TRAINING_OBJECT_STORE_ACCESS_KEY=… AIVO_TRAINING_OBJECT_STORE_SECRET_KEY=… && "
                f"python3 infra/runpod/scripts/storage_persistence_test.py --phase round-trip --checkpoint-dir {shown_dir} "
                f"--bucket {args.bucket} --endpoint-url <approved> --campaign-id {args.campaign_id} --run-id {args.run_id} --out <evidence>/storage-persistence.json"
            )
        return {"status": record["outcome"], "detail": detail, "record": record}
    if phase == "self-test":
        work = Path(tempfile.mkdtemp(prefix="aivo-storage-selftest-"))
        try:
            record = tamper_self_test(work)
        finally:
            shutil.rmtree(work, ignore_errors=True)
        failed = [k for k, v in record["checks"].items() if not v]
        return {
            "status": record["outcome"],
            "detail": (
                "verifier refusals proven locally"
                if not failed
                else "self-test failures: " + ",".join(failed)
            ),
            "record": record,
        }
    raise ValueError(phase)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    parser.add_argument("--phase", choices=PHASES, required=True)
    parser.add_argument("--checkpoint-dir", required=True)
    parser.add_argument("--out", required=True)
    parser.add_argument("--host-role", choices=("pod", "local-rehearsal"))
    parser.add_argument("--size-bytes", type=int, default=4 * 1024 * 1024)
    parser.add_argument("--campaign-id", default="qualification")
    parser.add_argument("--run-id", default="persistence-probe")
    parser.add_argument("--principal", default="aivo-model-training-rw")
    parser.add_argument("--bucket", default="aivo-model-artifacts")
    parser.add_argument("--endpoint-url", default="")
    parser.add_argument("--local-store-root", help="offline rehearsal: a directory as the store")
    args = parser.parse_args(argv)

    host_role = args.host_role or default_host_role(probe_environ())
    # post-restart replaces the record wholesale, and §9e derives refusal
    # evidence from the self-test + credentialed round trip — re-prove both
    # so the post-restart record carries every section the security step reads.
    if args.phase == "all":
        phases = ["write", "self-test", "round-trip"]
    elif args.phase == "post-restart":
        phases = ["post-restart", "self-test", "round-trip"]
    elif args.phase == "recreate":
        phases = ["recreate", "self-test", "round-trip"]
    else:
        phases = [args.phase]
    results: dict[str, Any] = {}
    for phase in phases:
        results[phase] = run_phase(args, phase, host_role)
    status = _worst([r["status"] for r in results.values()])
    detail = "; ".join(f"{p}:{r['status']} ({r['detail']})" for p, r in results.items())
    shown_dir = evidence_path(args.checkpoint_dir, host_role)
    command = " ".join(
        [
            "python3",
            "infra/runpod/scripts/storage_persistence_test.py",
            "--phase",
            args.phase,
            "--checkpoint-dir",
            shown_dir,
            "--out",
            args.out,
        ]
    )
    record = step_record(
        "storage",
        status,
        detail,
        command,
        host_role,
        phases={p: r["record"] for p, r in results.items()},
        phaseStatuses={p: r["status"] for p, r in results.items()},
        checkpointDir=shown_dir,
        storeIdentity=("local-dir" if args.local_store_root else f"s3:{args.bucket}"),
        principal=args.principal,
    )
    write_record(
        Path(args.out).parent, Path(args.out).name, record, "infra.runpod.storage_persistence_test"
    )
    print(
        json.dumps(
            {"status": record["status"], "detail": record["detail"], "out": args.out}, indent=2
        )
    )
    return EXIT_CODES[record["status"]]


if __name__ == "__main__":
    raise SystemExit(main())
