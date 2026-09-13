"""Governed QLoRA training CLI (Prompt 02, WS5; CC-30). DRY RUN BY DEFAULT.

A real run requires ``--execute`` AND ``--release-authority`` AND a config
whose dataset receipt is signed+released AND a base snapshot at
approved_for_adaptation AND (CC-30) a pinned experiment config whose
PREFLIGHT passes every check: CC-02/03 Pod qualification PASS, CC-04 eval
suite pin, CC-28 signed released SFT release receipt + manifest, CC-29
``approved_for_adaptation`` snapshot admitted for training, every
reproducibility pin agreeing with this host, a signed release-authority
document and a CUDA device. The CC-29 admission is recomputed by
``run_qlora`` itself from ``--registry-record`` and ``--snapshot-doc``
before any training work (a rejected candidate is refused at the entry
point whatever the preflight file says). Anything less plans, validates,
preflights and receipts without touching a GPU; on a host without
torch/peft/CUDA a real run reports blocked_real_env — honest, never a
silent skip.

Usage (one adapter per ADR 0024 pool base; swap ``tutor`` for ``reasoner``):
  python3 scripts/train_qlora.py --config ml/configs/sft/aivo-ali-pedagogy-tutor-v0.1.json \
      --run-config ml/configs/adapter-runs/aivo-ali-pedagogy-tutor-v0.1.run.json \
      --snapshot DIR --snapshot-doc FILE --registry-record FILE \
      --dataset-receipt FILE --release-receipt FILE --release-manifest FILE \
      --pod-qualification FILE --release-authority-doc FILE \
      --train-examples FILE.jsonl --validation-examples FILE.jsonl --heldout FILE \
      --preflight-out FILE [--execute --release-authority] [--resume-from CHECKPOINT]

Exit codes: 0 dry_run/completed without issues · 1 refused/failed/stopped/
cancelled or a dry run with issues · 2 blocked_real_env.
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any

ML_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ML_ROOT / "src"))

from aivo_ml.training.adapter_run import (  # noqa: E402
    AdapterExample,
    ExperimentPlan,
    HeldOutGroups,
    TrainingSignals,
)
from aivo_ml.training.preflight import (  # noqa: E402
    EnvironmentProbe,
    PreflightInputs,
    RunPins,
    default_keyring,
    load_optional_json,
    run_preflight,
)
from aivo_ml.training.qlora import GovernedRunInputs, QLoRAConfig, run_qlora  # noqa: E402
from aivo_ml.training.stop_conditions import StopPolicy  # noqa: E402

EXIT_BY_STATUS = {
    "dry_run": 0,
    "completed": 0,
    "refused": 1,
    "failed": 1,
    "stopped": 1,
    "cancelled": 1,
    "blocked_real_env": 2,
}


def _load_examples(path: str | None) -> list[AdapterExample]:
    if not path:
        return []
    rows: list[AdapterExample] = []
    with Path(path).open(encoding="utf-8") as handle:
        for raw_line in handle:
            line = raw_line.strip()
            if line:
                rows.append(AdapterExample.from_record(json.loads(line)))
    return rows


def _heldout(raw: dict[str, Any] | None) -> HeldOutGroups:
    raw = raw or {}
    return HeldOutGroups(
        source_document_ids=frozenset(raw.get("sourceDocumentIds") or ()),
        template_families=frozenset(raw.get("templateFamilies") or ()),
        skill_families=frozenset(raw.get("skillFamilies") or ()),
    )


def _pins_from_run_config(run_config: dict[str, Any]) -> RunPins:
    """Every pin's ``value`` (null stays null — unresolved is unresolved)."""
    raw = {name: entry.get("value") for name, entry in (run_config.get("pins") or {}).items()}
    return RunPins.from_dict(raw)


def _plan_from_run_config(run_config: dict[str, Any], args: argparse.Namespace) -> ExperimentPlan:
    bounded = dict(run_config.get("boundedExperiment") or {})
    bounded.setdefault("adapterName", run_config.get("adapterName"))
    bounded.setdefault("campaignId", run_config.get("campaignId"))
    if args.run_id:
        bounded["runId"] = args.run_id
    if args.stage:
        bounded["stage"] = args.stage
        if args.stage == "matrix":
            bounded["matrixId"] = (run_config.get("hyperparameterMatrix") or {}).get("matrixId")
    bounded["stopPolicy"] = StopPolicy.from_dict(dict(bounded.get("stopPolicy") or {})).to_dict()
    return ExperimentPlan.from_dict(bounded)


def build_config(args: argparse.Namespace) -> tuple[QLoRAConfig, dict[str, Any]]:
    raw = json.loads(Path(args.config).read_text(encoding="utf-8"))
    snapshot_doc = load_optional_json(args.snapshot_doc) or {}
    dataset_receipt = load_optional_json(args.dataset_receipt) or {}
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
        output_dir=args.output_dir or raw.get("outputs", {}).get("outputDir", "artifacts/adapters"),
    )
    return config, raw


def build_run_inputs(
    args: argparse.Namespace, config: QLoRAConfig, raw_config: dict[str, Any]
) -> GovernedRunInputs | None:
    """CC-30: plan + preflight + separated example sets from the CLI inputs;
    None when no ``--run-config`` was given (legacy dry-run shape)."""
    if not args.run_config:
        return None
    run_config = json.loads(Path(args.run_config).read_text(encoding="utf-8"))
    plan = _plan_from_run_config(run_config, args)
    pins = _pins_from_run_config(run_config)
    keyring = default_keyring()
    snapshot_document = load_optional_json(args.snapshot_doc)
    registry_record = load_optional_json(args.registry_record)
    inputs = PreflightInputs(
        pins=pins,
        adapter_config=config.to_dict(),
        adapter_config_digest=config.digest(),
        adapter_name=config.adapter_name,
        experiment_plan=plan.to_dict(),
        pod_qualification=load_optional_json(args.pod_qualification),
        release_receipt=load_optional_json(args.release_receipt),
        release_manifest=load_optional_json(args.release_manifest),
        dataset_receipt=config.dataset_receipt or None,
        snapshot_document=snapshot_document,
        registry_record=registry_record,
        release_authority=load_optional_json(args.release_authority_doc),
        keyring=keyring,
        environment=EnvironmentProbe.read(tuple((pins.dependencies or {}).keys())),
        requirements_file=ML_ROOT / "requirements-adaptation.txt",
    )
    report = run_preflight(inputs)
    if args.preflight_out:
        out = Path(args.preflight_out)
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(
            json.dumps(report.to_dict(), indent=2, sort_keys=True) + "\n", encoding="utf-8"
        )
    heldout_raw = load_optional_json(args.heldout) or (
        (run_config.get("validation") or {}).get("heldOutGroups")
    )
    return GovernedRunInputs(
        plan=plan,
        preflight=report,
        train_examples=_load_examples(args.train_examples),
        validation_examples=_load_examples(args.validation_examples),
        heldout=_heldout(heldout_raw),
        signals=TrainingSignals(),
        resume_from=Path(args.resume_from) if args.resume_from else None,
        # CC-29: the same evidence preflight saw, for the entry point's OWN
        # training_admission — the report above is not taken on trust.
        registry_record=registry_record,
        snapshot_document=snapshot_document,
    )


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--config", required=True)
    parser.add_argument(
        "--run-config", help="CC-30 pinned experiment config (ml/configs/adapter-runs)"
    )
    parser.add_argument("--snapshot", help="approved snapshot directory")
    parser.add_argument(
        "--snapshot-doc", help="snapshot document JSON (for digests/approval state)"
    )
    parser.add_argument("--registry-record", help="CC-29 candidate registry record JSON")
    parser.add_argument("--dataset-receipt", help="signed dataset receipt JSON")
    parser.add_argument(
        "--release-receipt", help="CC-28 signed release receipt JSON (aivo_educore_sft)"
    )
    parser.add_argument("--release-manifest", help="CC-28 release manifest JSON")
    parser.add_argument("--pod-qualification", help="CC-02 qualification-summary.json")
    parser.add_argument("--release-authority-doc", help="signed adapter-release-authority/1 JSON")
    parser.add_argument("--train-examples", help="JSONL of adapter examples (train)")
    parser.add_argument("--validation-examples", help="JSONL of adapter examples (validation)")
    parser.add_argument("--heldout", help="held-out groups JSON")
    parser.add_argument("--preflight-out", help="write the preflight report here")
    parser.add_argument("--run-id")
    parser.add_argument("--stage", choices=("bounded", "matrix"))
    parser.add_argument("--output-dir")
    parser.add_argument("--resume-from", help="digest-verified checkpoint file to resume from")
    parser.add_argument("--dataset-manifest-digest")
    parser.add_argument("--architecture-family")
    parser.add_argument(
        "--execute", action="store_true", help="attempt a REAL run (default: dry run)"
    )
    parser.add_argument(
        "--release-authority",
        action="store_true",
        help="explicit release-authority acknowledgement for a real run",
    )
    parser.add_argument("--allow-unsigned", action="store_true")
    args = parser.parse_args(argv)

    config, raw = build_config(args)
    run_inputs = build_run_inputs(args, config, raw)
    signals = run_inputs.signals if run_inputs is not None else None
    if args.execute and signals is not None:
        with signals.installed():
            receipt = run_qlora(
                config,
                dry_run=False,
                release_authority=args.release_authority,
                allow_unsigned=args.allow_unsigned,
                run_inputs=run_inputs,
            )
    else:
        receipt = run_qlora(
            config,
            dry_run=not args.execute,
            release_authority=args.release_authority,
            allow_unsigned=args.allow_unsigned,
            run_inputs=run_inputs,
        )
    print(json.dumps(receipt, indent=2, sort_keys=True))
    status = receipt["status"]
    if status in ("dry_run", "completed") and receipt["issues"]:
        return 1
    return EXIT_BY_STATUS.get(status, 1)


if __name__ == "__main__":
    raise SystemExit(main())
