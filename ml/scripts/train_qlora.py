"""Governed QLoRA training CLI (Prompt 02, WS5). DRY RUN BY DEFAULT.

A real run requires BOTH ``--execute`` AND ``--release-authority`` AND a
config whose dataset receipt is signed+released AND a base snapshot at
approved_for_adaptation. Anything less plans, validates and receipts
without touching a GPU. On a host without torch/peft/CUDA a real run
reports blocked_real_env — honest, never a silent skip.

Usage:
  python3 scripts/train_qlora.py --config ml/configs/sft/aivo-ali-pedagogy-v0.1.json \
      --snapshot DIR --dataset-receipt FILE [--execute --release-authority]
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

ML_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ML_ROOT / "src"))

from aivo_ml.training.qlora import QLoRAConfig, run_qlora  # noqa: E402


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--config", required=True)
    parser.add_argument("--snapshot", help="approved snapshot directory")
    parser.add_argument("--snapshot-doc", help="snapshot document JSON (for digests/approval state)")
    parser.add_argument("--dataset-receipt", help="signed dataset receipt JSON")
    parser.add_argument("--dataset-manifest-digest")
    parser.add_argument("--architecture-family")
    parser.add_argument("--execute", action="store_true", help="attempt a REAL run (default: dry run)")
    parser.add_argument("--release-authority", action="store_true",
                        help="explicit release-authority acknowledgement for a real run")
    parser.add_argument("--allow-unsigned", action="store_true")
    args = parser.parse_args(argv)

    raw = json.loads(Path(args.config).read_text(encoding="utf-8"))
    snapshot_doc = (
        json.loads(Path(args.snapshot_doc).read_text(encoding="utf-8")) if args.snapshot_doc else {}
    )
    dataset_receipt = (
        json.loads(Path(args.dataset_receipt).read_text(encoding="utf-8"))
        if args.dataset_receipt
        else {}
    )
    config = QLoRAConfig(
        adapter_name=raw["adapterName"],
        architecture_family=args.architecture_family
        or raw.get("architectureFamily")
        or snapshot_doc.get("architectureFamily")
        or "",
        base_snapshot_dir=args.snapshot or raw.get("baseSnapshotDir") or "",
        base_weights_digest=snapshot_doc.get("weightsDigest") or raw.get("baseWeightsDigest") or "",
        base_approval_state=snapshot_doc.get("approvalState")
        or raw.get("baseApprovalState")
        or "metadata_unverified",
        dataset_manifest_digest=args.dataset_manifest_digest
        or dataset_receipt.get("datasetManifestDigest")
        or raw.get("datasetManifestDigest")
        or "",
        dataset_receipt=dataset_receipt,
        seed=int(raw.get("seed", 20260828)),
        lora_r=int(raw["lora"]["r"]),
        lora_alpha=int(raw["lora"]["alpha"]),
        lora_dropout=float(raw["lora"]["dropout"]),
        learning_rate=float(raw["training"]["learningRate"]),
        max_steps=int(raw["training"]["maxSteps"]),
        batch_size=int(raw["training"]["batchSize"]),
        gradient_accumulation=int(raw["training"]["gradientAccumulation"]),
        sequence_length=int(raw["training"]["sequenceLength"]),
        precision=raw["training"]["precision"],
        quantization=raw["training"]["quantization"],
        output_dir=raw.get("outputs", {}).get("outputDir", "artifacts/adapters"),
    )
    receipt = run_qlora(
        config,
        dry_run=not args.execute,
        release_authority=args.release_authority,
        allow_unsigned=args.allow_unsigned,
    )
    print(json.dumps(receipt, indent=2, sort_keys=True))
    return 0 if receipt["status"] in ("dry_run", "completed") and not receipt["issues"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
