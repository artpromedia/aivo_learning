"""Capacity-probe CLI (Prompt 02, WS4).

Estimates training memory for a snapshot + training configuration and,
when a real CUDA device is present, verifies the estimate with an actual
allocation test. Without a GPU the allocation outcome is BLOCKED_REAL_ENV
— printed, never hidden, and the exit code is non-zero so automation can
never mistake an unverified estimate for evidence.

Usage:
  python3 scripts/capacity_probe.py --snapshot-config DIR_OR_CONFIG_JSON \
      [--precision bf16] [--quantization nf4] [--context-length 4096] \
      [--sequence-length 2048] [--batch-size 1] [--grad-accum 8] \
      [--mode sft|dpo] [--vision] [--adapter-params N] [--no-alloc-test]
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

ML_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ML_ROOT / "src"))

from aivo_ml.capacity_probe import (  # noqa: E402
    load_config_json,
    probe,
    spec_from_snapshot_config,
)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--snapshot-config",
        required=True,
        help="snapshot dir containing config.json, or the config.json path",
    )
    parser.add_argument("--precision", default="bf16")
    parser.add_argument("--quantization", default=None)
    parser.add_argument("--context-length", type=int, default=4096)
    parser.add_argument("--sequence-length", type=int, default=2048)
    parser.add_argument("--batch-size", type=int, default=1)
    parser.add_argument("--grad-accum", type=int, default=8)
    parser.add_argument("--mode", choices=("sft", "dpo"), default="sft")
    parser.add_argument("--vision", action="store_true")
    parser.add_argument("--adapter-params", type=int, default=0)
    parser.add_argument("--no-alloc-test", action="store_true")
    args = parser.parse_args(argv)

    config_path = Path(args.snapshot_config)
    if config_path.is_dir():
        config_path = config_path / "config.json"
    config = load_config_json(config_path)
    spec = spec_from_snapshot_config(
        config,
        precision=args.precision,
        quantization=args.quantization,
        context_length=args.context_length,
        sequence_length=args.sequence_length,
        batch_size=args.batch_size,
        gradient_accumulation=args.grad_accum,
        vision_enabled=args.vision,
        mode=args.mode,
        adapter_parameter_count=args.adapter_params,
    )
    report = probe(spec, run_allocation=not args.no_alloc_test)
    print(json.dumps(report, indent=2, sort_keys=True))
    outcome = report["allocationTest"]["outcome"]
    return 0 if outcome in ("VERIFIED_FIT", "SKIPPED_BY_CALLER") else 1


if __name__ == "__main__":
    raise SystemExit(main())
