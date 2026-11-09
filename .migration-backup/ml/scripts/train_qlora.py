"""Governed QLoRA training CLI (Prompt 02, WS5; CC-30; C05/C06). DRY RUN BY DEFAULT.

A real run requires ``--execute`` AND ``--release-authority`` AND a config
whose dataset receipt is signed+released AND a base snapshot at
approved_for_adaptation AND (CC-30) a pinned experiment config whose
PREFLIGHT passes every check: CC-02/03 Pod qualification PASS, CC-04 eval
suite pin, CC-28 signed released SFT release receipt + manifest, CC-29
``approved_for_adaptation`` snapshot admitted for training, every
reproducibility pin agreeing with this host, a signed release-authority
document and a CUDA device — AND (C05) the training examples MATERIALIZED
from the signed release (declared shards fetched by their exact storage
keys, hashed before parsing, checked row by row against the split report
and record index, screened for private-origin classes, sealed) with the
local snapshot directory BOUND to its signed document before any HF load,
AND (C06) a closed training recipe whose compatibility for these exact
weights was measured by ``probe_adaptation_compatibility.py`` and an
immutable campaign request (steps, caps, stage, campaign, optimizer,
recipe, inputs, container, Pod profile) whose digest the release authority
is signed over. The CC-29 admission is recomputed by ``run_qlora`` itself.
Anything less plans, validates, preflights and receipts without touching a
GPU; on a host without torch/peft/CUDA a real run reports blocked_real_env
— honest, never a silent skip.

There is NO free JSONL input for a real run. ``--fixture-examples-jsonl``
exists for a DRY RUN only (the receipt marks ``inputsAdmission:
fixture-dry-run-only``) and is refused together with ``--execute``.

Usage (one adapter per ADR 0024 pool base; swap ``tutor`` for ``reasoner``):
  python3 scripts/train_qlora.py --config configs/sft/aivo-ali-pedagogy-tutor-v0.1.json \
      --run-config configs/adapter-runs/aivo-ali-pedagogy-tutor-v0.1.run.json \
      --snapshot DIR --snapshot-doc FILE --registry-record FILE \
      --dataset-receipt FILE --release-receipt FILE --release-manifest FILE \
      --release-id aivo_educore_sft/aivo-educore-sft-distill/0.2.2 \
      --release-dir distill/releases/aivo-educore-sft-distill-0.2.2 \
      --release-source artifact-store --release-store-bucket BUCKET \
      [--release-store-endpoint URL] --materialize-dir DIR [--revocation-list FILE] \
      --pod-qualification FILE --pod-profile FILE --release-authority-doc FILE \
      [--compatibility-receipt FILE] [--bounded-receipt FILE] \
      --campaign-request-out FILE --materialization-out FILE --preflight-out FILE \
      [--execute --release-authority] [--resume-from CHECKPOINT] [--stage bounded|matrix]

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
REPO_ROOT = ML_ROOT.parent
sys.path.insert(0, str(ML_ROOT / "src"))

from aivo_ml.acquisition.receipts import SigningRequired, sign_document  # noqa: E402
from aivo_ml.acquisition.service import acquiring_build_sha  # noqa: E402
from aivo_ml.training.adapter_run import (  # noqa: E402
    AdapterExample,
    ExperimentPlan,
    HeldOutGroups,
    TrainingSignals,
)
from aivo_ml.training.campaign_request import (  # noqa: E402
    ImmutableCampaignRequest,
    build_campaign_request,
)
from aivo_ml.training.materialize import (  # noqa: E402
    MATERIALIZATION_SOURCES,
    ArtifactStoreSource,
    MaterializationRequest,
    MaterializedInputs,
    RepositoryPackageSource,
    materialize,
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
from aivo_ml.training.recipe import (  # noqa: E402
    TrainingRecipe,
    load_recipe,
    load_recipe_by_id,
    sft_config_option_issues,
)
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
TRAINING_PRINCIPAL = "aivo-model-training-rw"
FIXTURE_ADMISSION = "fixture-dry-run-only"


def _load_fixture_examples(path: str | None) -> list[AdapterExample]:
    """DRY RUN ONLY: examples from a fixture JSONL (never admitted to train)."""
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


def config_option_issues(raw: dict[str, Any]) -> list[str]:
    """``config-option-ignored:<key>`` for every ``training`` option the
    loader/recipe does not implement — the CLI refuses before planning."""
    return sft_config_option_issues(dict(raw.get("training") or {}))


def build_config(args: argparse.Namespace) -> tuple[QLoRAConfig, dict[str, Any]]:
    raw = json.loads(Path(args.config).read_text(encoding="utf-8"))
    snapshot_doc = load_optional_json(args.snapshot_doc) or {}
    dataset_receipt = load_optional_json(args.dataset_receipt) or {}
    training = raw["training"]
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
        learning_rate=float(training["learningRate"]),
        max_steps=int(training["maxSteps"]),
        batch_size=int(training["batchSize"]),
        gradient_accumulation=int(training["gradientAccumulation"]),
        sequence_length=int(training["sequenceLength"]),
        precision=training["precision"],
        quantization=training["quantization"],
        # C06: threaded through instead of dropped — the recipe must agree.
        gradient_checkpointing=bool(training.get("gradientCheckpointing", True)),
        output_dir=args.output_dir or raw.get("outputs", {}).get("outputDir", "artifacts/adapters"),
    )
    return config, raw


def _resolve_recipe(
    run_config: dict[str, Any], args: argparse.Namespace
) -> tuple[TrainingRecipe | None, list[str]]:
    """``--recipe-file`` or the run config's ``scope.recipe`` from the
    registry (``ml/configs/recipes``), at exactly the pinned version."""
    if getattr(args, "recipe_file", None):
        try:
            recipe = load_recipe(args.recipe_file)
        except (ValueError, OSError) as exc:
            return None, [f"recipe-unreadable:{str(exc)[:120]}"]
        issues = recipe.validate()
        return (recipe if not issues else None), issues
    pinned = (run_config.get("scope") or {}).get("recipe") or {}
    recipe_id, version = pinned.get("recipeId"), pinned.get("version")
    if not recipe_id or not version:
        return None, ["recipe-not-pinned: run config scope.recipe is missing"]
    return load_recipe_by_id(str(recipe_id), str(version), ML_ROOT / "configs" / "recipes")


def _release_source(args: argparse.Namespace, release_dir: Path) -> tuple[Any, list[str]]:
    source_kind = args.release_source
    if source_kind == "repository-package":
        return RepositoryPackageSource(release_dir), []
    if source_kind != "artifact-store":
        return None, [f"release-source-unknown:{source_kind}"]
    if not args.release_store_bucket:
        return None, ["release-store-bucket-required: --release-source artifact-store"]
    runpod_pkg = REPO_ROOT / "infra" / "runpod"
    if str(runpod_pkg) not in sys.path:
        sys.path.insert(0, str(runpod_pkg))
    try:
        from aivo_runpod.storage import S3ArtifactStore
    except ImportError as exc:
        return None, [f"release-store-transport-unavailable:{exc.name or exc}"]
    store = S3ArtifactStore(
        bucket=args.release_store_bucket,
        endpoint_url=args.release_store_endpoint,
        principal=TRAINING_PRINCIPAL,
    )
    return ArtifactStoreSource(store), []


def _materialize(
    args: argparse.Namespace,
    config: QLoRAConfig,
    pins: RunPins,
    release_receipt: dict[str, Any] | None,
    keyring: Any,
) -> tuple[MaterializedInputs | None, dict[str, Any] | None, list[str]]:
    """(inputs, redacted report, resolution issues). None/None when no
    release was named (a dry run may plan without materializing)."""
    if not args.release_id:
        return None, None, []
    issues: list[str] = []
    if not args.release_dir or not args.materialize_dir:
        return None, None, ["release-dir-and-materialize-dir-required: with --release-id"]
    release_dir = Path(args.release_dir)
    receipt = release_receipt
    if receipt is None and (release_dir / "release-receipt.json").is_file():
        receipt = load_optional_json(release_dir / "release-receipt.json")
    expected_release_manifest = str((receipt or {}).get("releaseManifestDigest") or "")
    expected_dataset_manifest = pins.dataset_manifest_digest or config.dataset_manifest_digest or ""
    source, source_issues = _release_source(args, release_dir)
    if source is None:
        return None, None, [*issues, *source_issues]
    request = MaterializationRequest(
        release_id=args.release_id,
        release_dir=release_dir,
        expected_release_manifest_digest=expected_release_manifest,
        expected_dataset_manifest_digest=str(expected_dataset_manifest),
        source=source,
        dest_dir=Path(args.materialize_dir),
        keyring=keyring,
        revocation_list_path=Path(args.revocation_list) if args.revocation_list else None,
    )
    result = materialize(request)
    report = result.to_dict()
    if args.materialization_out:
        out = Path(args.materialization_out)
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(json.dumps(report, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    if not result.ok:
        issues.append(f"materialization-{result.outcome}")
    return result.inputs, report, issues


def _campaign_request(
    config: QLoRAConfig,
    plan: ExperimentPlan,
    pins: RunPins,
    materialization: MaterializedInputs | None,
    release_receipt: dict[str, Any] | None,
    recipe: TrainingRecipe | None,
    snapshot_document: dict[str, Any] | None,
    pod_qualification: dict[str, Any] | None,
    pod_profile: dict[str, Any] | None,
    env: EnvironmentProbe,
) -> ImmutableCampaignRequest:
    return build_campaign_request(
        plan=plan.to_dict(),
        config_digest=config.digest(),
        base_weights_digest=config.base_weights_digest or None,
        base_tokenizer_digest=pins.tokenizer_digest,
        base_snapshot_id=(snapshot_document or {}).get("snapshotId"),
        dataset_release_id=pins.dataset_release_id,
        dataset_manifest_digest=config.dataset_manifest_digest or None,
        release_manifest_digest=(release_receipt or {}).get("releaseManifestDigest")
        or (materialization.release_manifest_digest if materialization else None),
        materialization_digest=materialization.digest if materialization else None,
        container_digest=pins.container_digest,
        recipe_id=recipe.recipe_id if recipe else None,
        recipe_version=recipe.version if recipe else None,
        pod_qualification=pod_qualification,
        environment_probe=pod_profile,
        source_sha=env.git_sha if env.git_sha != "unknown" else acquiring_build_sha(),
    )


def build_run_inputs(
    args: argparse.Namespace, config: QLoRAConfig, raw_config: dict[str, Any]
) -> GovernedRunInputs | None:
    """CC-30 + C05/C06: plan, preflight, sealed materialization, recipe,
    campaign request and (matrix) bounded lineage from the CLI inputs;
    None when no ``--run-config`` was given (legacy dry-run shape)."""
    if not args.run_config:
        return None
    run_config = json.loads(Path(args.run_config).read_text(encoding="utf-8"))
    plan = _plan_from_run_config(run_config, args)
    pins = _pins_from_run_config(run_config)
    keyring = default_keyring()
    snapshot_document = load_optional_json(args.snapshot_doc)
    registry_record = load_optional_json(args.registry_record)
    release_receipt = load_optional_json(args.release_receipt)
    pod_qualification = load_optional_json(args.pod_qualification)
    pod_profile = load_optional_json(args.pod_profile)
    resolution: list[str] = []

    recipe, recipe_issues = _resolve_recipe(run_config, args)
    resolution.extend(recipe_issues)
    compatibility_receipt = load_optional_json(args.compatibility_receipt)
    if compatibility_receipt is None and recipe is not None and recipe.compatibility_receipt_ref:
        ref = REPO_ROOT / recipe.compatibility_receipt_ref
        compatibility_receipt = load_optional_json(ref) if ref.is_file() else None

    materialization, materialization_report, mat_issues = _materialize(
        args, config, pins, release_receipt, keyring
    )
    resolution.extend(mat_issues)

    environment = EnvironmentProbe.read(tuple((pins.dependencies or {}).keys()))
    request = _campaign_request(
        config,
        plan,
        pins,
        materialization,
        release_receipt,
        recipe,
        snapshot_document,
        pod_qualification,
        pod_profile,
        environment,
    )
    if args.campaign_request_out:
        out = Path(args.campaign_request_out)
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(
            json.dumps(request.to_dict(), indent=2, sort_keys=True) + "\n", encoding="utf-8"
        )

    inputs = PreflightInputs(
        pins=pins,
        adapter_config=config.to_dict(),
        adapter_config_digest=config.digest(),
        adapter_name=config.adapter_name,
        experiment_plan=plan.to_dict(),
        pod_qualification=pod_qualification,
        release_receipt=release_receipt,
        release_manifest=load_optional_json(args.release_manifest),
        dataset_receipt=config.dataset_receipt or None,
        snapshot_document=snapshot_document,
        registry_record=registry_record,
        release_authority=load_optional_json(args.release_authority_doc),
        keyring=keyring,
        environment=environment,
        requirements_file=ML_ROOT / "requirements-adaptation.txt",
        campaign_request=request.to_dict(),
        materialization=(
            materialization.descriptor if materialization is not None else materialization_report
        ),
        recipe=recipe.to_dict() if recipe is not None else None,
        compatibility_receipt=compatibility_receipt,
    )
    report = run_preflight(inputs)
    if args.preflight_out:
        out = Path(args.preflight_out)
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(
            json.dumps(report.to_dict(), indent=2, sort_keys=True) + "\n", encoding="utf-8"
        )

    if materialization is not None:
        train_examples: list[AdapterExample] = list(materialization.train_examples)
        validation_examples: list[AdapterExample] = list(materialization.validation_examples)
        heldout = materialization.heldout
        admission = "materialized"
    elif args.fixture_examples_jsonl:
        train_examples = _load_fixture_examples(args.fixture_examples_jsonl)
        validation_examples = []
        heldout = _heldout((run_config.get("validation") or {}).get("heldOutGroups"))
        admission = FIXTURE_ADMISSION
    else:
        train_examples, validation_examples, heldout = [], [], HeldOutGroups()
        admission = "materialized"

    matrix_grid = None
    if plan.stage == "matrix":
        matrix_grid = (run_config.get("hyperparameterMatrix") or {}).get("grid")
    return GovernedRunInputs(
        plan=plan,
        preflight=report,
        train_examples=train_examples,
        validation_examples=validation_examples,
        heldout=heldout,
        signals=TrainingSignals(),
        resume_from=Path(args.resume_from) if args.resume_from else None,
        # CC-29: the same evidence preflight saw, for the entry point's OWN
        # training_admission — the report above is not taken on trust.
        registry_record=registry_record,
        snapshot_document=snapshot_document,
        materialization=materialization,
        campaign_request=request,
        recipe=recipe,
        compatibility_receipt=compatibility_receipt,
        bounded_receipt=load_optional_json(args.bounded_receipt),
        matrix_grid=matrix_grid,
        inputs_admission=admission,
        resolution_issues=tuple(resolution),
    )


def _refusal_document(
    config: QLoRAConfig, issues: list[str], allow_unsigned: bool
) -> dict[str, Any]:
    """A signed refusal for problems found before any planning (an SFT
    config option nothing implements, a fixture JSONL with --execute)."""
    payload: dict[str, Any] = {
        "kind": "adapter-training-receipt",
        "adapterName": config.adapter_name,
        "status": "refused",
        "configDigest": config.digest(),
        "adapterDigest": None,
        "issues": sorted(issues),
        "metrics": {},
    }
    try:
        payload["signature"] = sign_document(dict(payload), "aivo_ml.training.qlora", None)
    except SigningRequired:
        if not allow_unsigned:
            raise
        payload["signature"] = None
    return payload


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
    parser.add_argument(
        "--release-id", help="C05: the release to materialize, e.g. family/name/ver"
    )
    parser.add_argument(
        "--release-dir", help="C05: the release package dir (receipt, manifest, approvals, splits)"
    )
    parser.add_argument(
        "--release-source",
        choices=MATERIALIZATION_SOURCES,
        help="C05: where the declared objects are fetched from (artifact-store is authoritative;"
        " repository-package is explicit and never claims live seeding)",
    )
    parser.add_argument("--release-store-bucket", help="C05: S3 bucket of the artifact store")
    parser.add_argument("--release-store-endpoint", help="C05: S3 endpoint URL (RunPod S3 API)")
    parser.add_argument("--materialize-dir", help="C05: where the sealed inputs are written")
    parser.add_argument("--revocation-list", help="C05: revocation list JSON (sources/digests)")
    parser.add_argument("--pod-qualification", help="CC-02 qualification-summary.json")
    parser.add_argument(
        "--pod-profile", help="C06: the redacted environment probe (measured GPU/VRAM)"
    )
    parser.add_argument("--release-authority-doc", help="signed adapter-release-authority/1 JSON")
    parser.add_argument(
        "--recipe-file", help="C06: a recipe JSON (default: run config scope.recipe)"
    )
    parser.add_argument(
        "--compatibility-receipt",
        help="C06: signed aivo.adaptation-compatibility-receipt/1 (default: the recipe's receiptRef)",
    )
    parser.add_argument(
        "--bounded-receipt", help="C06: the bounded run's signed completed receipt (--stage matrix)"
    )
    parser.add_argument("--campaign-request-out", help="C06: write the resolved campaign request")
    parser.add_argument(
        "--materialization-out", help="C05: write the redacted materialization report"
    )
    parser.add_argument(
        "--fixture-examples-jsonl",
        help="DRY RUN ONLY: a fixture JSONL of adapter examples (refused with --execute)",
    )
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
    early = config_option_issues(raw)
    if args.fixture_examples_jsonl and args.execute:
        early.append(
            "fixture-examples-refused-for-execute: --fixture-examples-jsonl is dry-run only; a "
            "real run trains on materialized release inputs (--release-id …)"
        )
    if early:
        receipt = _refusal_document(config, early, args.allow_unsigned)
        print(json.dumps(receipt, indent=2, sort_keys=True))
        return EXIT_BY_STATUS["refused"]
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
