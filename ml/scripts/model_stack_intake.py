#!/usr/bin/env python3
"""CLI for Aivo Model-Stack 2026-11 candidate intake & multi-vendor hardware verification.

Subcommands:
  validate-all      Validate all manifests under ml/model-stack-candidates/
  validate          Validate one candidate manifest (--require-pinned, --for-training)
  validate-video    Validate the aivo-video clip model candidates under ml/model-stack-candidates/video/
  verify-receipt    Check that a hardware/eval receipt matches target vendor/runtime/profile
  list-profiles     Print all registered NVIDIA RunPod & AMD ROCm/HIP hardware profiles
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from aivo_ml.acquisition.hardware_profiles import (
    MODEL_STACK_HARDWARE_PROFILES,
    verify_receipt_matches_target_profile,
)
from aivo_ml.acquisition.model_stack_intake import (
    validate_candidate_directory,
    validate_candidate_record,
)
from aivo_ml.acquisition.video_candidate_intake import validate_video_candidate_directory

DEFAULT_CANDIDATES_DIR = Path(__file__).resolve().parents[1] / "model-stack-candidates"


def build_parser() -> argparse.ArgumentParser:
    ap = argparse.ArgumentParser(description=__doc__)
    sub = ap.add_subparsers(dest="cmd", required=True)

    p_all = sub.add_parser("validate-all")
    p_all.add_argument("--dir", default=str(DEFAULT_CANDIDATES_DIR))
    p_all.add_argument("--require-pinned", action="store_true")

    p_one = sub.add_parser("validate")
    p_one.add_argument("--candidate", required=True)
    p_one.add_argument("--require-pinned", action="store_true")
    p_one.add_argument("--for-training", action="store_true")

    p_rec = sub.add_parser("verify-receipt")
    p_rec.add_argument("--receipt", required=True)
    p_rec.add_argument("--target-profile", required=True)
    p_rec.add_argument("--target-precision", required=True)
    p_rec.add_argument("--target-format", default="safetensors")
    p_rec.add_argument("--rpc-enabled", action="store_true")
    p_rec.add_argument("--environment", default="production")
    p_rec.add_argument("--traffic-data-class", default="real_learner")

    p_vid = sub.add_parser("validate-video")
    p_vid.add_argument("--dir", default=str(DEFAULT_CANDIDATES_DIR / "video"))
    p_vid.add_argument("--require-pinned", action="store_true")

    sub.add_parser("list-profiles")
    return ap


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    if args.cmd == "list-profiles":
        payload = {
            pid: prof.to_dict() for pid, prof in sorted(MODEL_STACK_HARDWARE_PROFILES.items())
        }
        print(json.dumps(payload, indent=2))
        return 0

    if args.cmd == "validate-video":
        report = validate_video_candidate_directory(
            Path(args.dir), require_pinned_for_execution=args.require_pinned
        )
        print(json.dumps(report, indent=2))
        return 0 if report["valid"] else 2

    if args.cmd == "validate-all":
        report = validate_candidate_directory(
            Path(args.dir), require_pinned_for_execution=args.require_pinned
        )
        print(json.dumps(report, indent=2))
        return 0 if report["valid"] else 2

    if args.cmd == "validate":
        doc = json.loads(Path(args.candidate).read_text(encoding="utf-8"))
        issues = validate_candidate_record(
            doc,
            require_pinned_for_execution=args.require_pinned,
            for_training=args.for_training,
        )
        print(json.dumps({"valid": not issues, "issues": issues}, indent=2))
        return 0 if not issues else 2

    if args.cmd == "verify-receipt":
        receipt = json.loads(Path(args.receipt).read_text(encoding="utf-8"))
        issues = verify_receipt_matches_target_profile(
            receipt,
            target_profile_id=args.target_profile,
            target_precision=args.target_precision,
            target_artifact_format=args.target_format,
            rpc_enabled=args.rpc_enabled,
            environment=args.environment,
            traffic_data_class=args.traffic_data_class,
        )
        print(json.dumps({"valid": not issues, "issues": issues}, indent=2))
        return 0 if not issues else 2

    return 2


if __name__ == "__main__":
    raise SystemExit(main())
