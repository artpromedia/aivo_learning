#!/usr/bin/env python3
"""``aivo-kt`` campaign CLI (CC-32). DRY RUN BY DEFAULT; OFFLINE ONLY.

    python ml/scripts/train_kt.py preflight --release DIR --store local:DIR [--target cpu|gpu]
    python ml/scripts/train_kt.py train --release DIR --store local:DIR --out DIR --cutoff YYYY-MM-DD
        [--execute] [--kinds baseline_logistic,attention] [--gap-days 7]
        [--min-learners-per-tenant N] [--data-origin synthetic|mixed] [--epochs N] [--seed N]
        [--window-len N] [--usd-per-hour X] [--device cpu|cuda] [--environment fixture|pod]
    python ml/scripts/train_kt.py evaluate --run DIR --release DIR --store local:DIR --out DIR
        [--attributes FILE.json] [--k-floor N] [--long-min-len N] [--max-ece X]
        [--max-stratum-auc-drop X] [--max-temporal-auc-drop X] [--code-sha SHA]
        [--require-qualified]
    python ml/scripts/train_kt.py package --run DIR --evaluation DIR --out DIR
    python ml/scripts/train_kt.py verify --artifact DIR
    python ml/scripts/train_kt.py binding --artifact DIR --stage offline|shadow
        [--offline-gate-evidence FILE.json]
    python ml/scripts/train_kt.py rollback-plan --current-artifact DIR --previous-artifact DIR
        [--served-skill-graph-version V]
    python ml/scripts/train_kt.py shadow-replay --artifact DIR --release DIR --store local:DIR
        [--limit N] [--out FILE]
    python ml/scripts/train_kt.py lineage-check --artifact DIR --release-status FILE.json

Inputs are ONLY a CC-28 released ``aivo_kt_event_sequences`` manifest
(verified: receipt signature, every shard re-hashed, both approvals)
read from a LOCAL store (``local:<dir>``; the authoritative store is
BLOCKED_REAL_ENV here). Signing keys come from the environment
(``AIVO_TRAINING_RECEIPT_KEY_V<N>``); without one every step that signs
or verifies reports BLOCKED_REAL_ENV (exit 2), never an unsigned output.

Training runs on CPU over whatever the release holds; a CPU fixture run
proves the machinery and is never a PASS for a GPU / production gate —
the receipt, telemetry and scorecard say so. The shadow replay honours
the ``AIVO_KT_SHADOW`` kill switch (off unless explicitly ``on``).

Every output is ids, digests, counts, metrics and issue codes — never a
learner surrogate list, never an event. Exit codes: 0 = done;
1 = refused / HOLD (the output says why); 2 = usage error, missing
input, or BLOCKED_REAL_ENV.
"""

from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

ML_ROOT = Path(__file__).resolve().parents[1]
if str(ML_ROOT / "src") not in sys.path:
    sys.path.insert(0, str(ML_ROOT / "src"))

from aivo_ml.acquisition.receipts import SigningRequired  # noqa: E402
from aivo_ml.corpus.release_families import (  # noqa: E402
    RealObjectStoreUnavailable,
    approvals_issues as release_approvals_issues,
    digest_of,
    load_approvals,
    load_release,
    open_release_store,
    verify_release,
)
from aivo_ml.kt import KT_MODEL_ID  # noqa: E402
from aivo_ml.kt.artifact import (  # noqa: E402
    ArtifactIntegrityError,
    ArtifactRefused,
    build_binding,
    lineage_record,
    load_kt_artifact,
    receipt_digest,
    retraining_required,
    rollback_plan,
    write_kt_artifact,
)
from aivo_ml.kt.dataset import (  # noqa: E402
    KT_FAMILY,
    KT_RELEASE_PURPOSE,
    KtDatasetRefused,
    day_number,
    load_released_kt_sequences,
)
from aivo_ml.kt.evaluate import (  # noqa: E402
    DEFAULT_THRESHOLDS,
    KtThresholds,
    build_scorecard,
    category_results,
    evaluate_model,
    kt_qualification_blockers,
    select_model,
)
from aivo_ml.kt.features import window_for_next  # noqa: E402
from aivo_ml.kt.models import (  # noqa: E402
    MODEL_KINDS,
    BaseModelNotApproved,
    BktComparator,
    KtModelConfig,
    load_model,
)
from aivo_ml.kt.shadow import (  # noqa: E402
    KILL_SWITCH_ENV,
    KtShadowRunner,
    shadow_enabled,
    shadow_replay,
)
from aivo_ml.kt.splits import (  # noqa: E402
    SplitConfig,
    SplitRefused,
    diversity_issues,
    split_sequences,
)
from aivo_ml.kt.train import (  # noqa: E402
    RECEIPT_FILE,
    TELEMETRY_FILE,
    DeviceUnavailable,
    TrainConfig,
    resolve_device,
    train_kt,
)
from aivo_ml.receipts import keyring_from_env  # noqa: E402
from aivo_ml.training.config import APPROVED_BASE_MODELS  # noqa: E402

CLI_VERSION = "1.1.0"
PLAN_FILE = "train-plan.json"
DATASET_SUMMARY_FILE = "dataset-summary.json"
SPLIT_REPORT_FILE = "split-report.json"
EVALUATION_FILE = "evaluation-report.json"
SCORECARD_FILE = "scorecard.json"
SELECTION_FILE = "selection.json"
QUALIFICATION_FILE = "qualification.json"


def _now() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def _emit(payload: dict[str, Any], code: int) -> int:
    payload.setdefault("cli", f"train_kt/{CLI_VERSION}")
    payload.setdefault("modelId", KT_MODEL_ID)
    print(json.dumps(payload, indent=2, sort_keys=True))
    return code


def _blocked(reason: str, **extra: Any) -> int:
    return _emit({"status": "BLOCKED_REAL_ENV", "reason": reason, **extra}, 2)


def _refused(issues: list[str], **extra: Any) -> int:
    return _emit({"status": "REFUSED", "issues": issues, **extra}, 1)


def _write(path: Path, payload: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, indent=2, sort_keys=True) + "\n", encoding="utf-8")


def _load_json(path: str | Path) -> Any:
    return json.loads(Path(path).read_text(encoding="utf-8"))


def _code_sha(explicit: str | None) -> str | None:
    if explicit:
        return explicit
    try:
        out = subprocess.run(
            ["git", "rev-parse", "HEAD"],  # noqa: S607
            cwd=ML_ROOT,
            capture_output=True,
            text=True,
            check=False,
            timeout=10,
        )
    except (OSError, subprocess.SubprocessError):
        return None
    sha = out.stdout.strip()
    return sha if out.returncode == 0 and len(sha) == 40 else None


def _split_config(args: argparse.Namespace, plan: dict[str, Any] | None = None) -> SplitConfig:
    if plan is not None:
        cfg = plan["splitConfig"]
        return SplitConfig(
            cutoff_day=int(cfg["cutoffDay"]),
            gap_days=int(cfg["gapDays"]),
            min_learners_per_tenant=int(cfg["minLearnersPerTenant"]),
            min_tenants=int(cfg["minTenants"]),
            max_single_tenant_share=float(cfg["maxSingleTenantShare"]),
        )
    return SplitConfig(
        cutoff_day=day_number(f"{args.cutoff}T00:00:00Z"),
        gap_days=args.gap_days,
        min_learners_per_tenant=args.min_learners_per_tenant,
    )


def _load_dataset(args: argparse.Namespace, keyring: Any, data_origin: str | None) -> Any:
    store = open_release_store(args.store)
    return load_released_kt_sequences(
        args.release, store, keyring, data_origin_override=data_origin
    )


# ── preflight ───────────────────────────────────────────────────────


def cmd_preflight(args: argparse.Namespace) -> int:
    checks: list[dict[str, Any]] = []
    status = "READY"

    def check(name: str, ok: bool, detail: str, verdict_if_bad: str = "HOLD") -> None:
        nonlocal status
        checks.append({"check": name, "status": "PASS" if ok else verdict_if_bad, "detail": detail})
        if not ok and (status == "READY" or verdict_if_bad == "BLOCKED_REAL_ENV"):
            status = verdict_if_bad

    keyring = keyring_from_env()
    check(
        "signing-key",
        keyring is not None,
        "AIVO_TRAINING_RECEIPT_KEY_V<N> present"
        if keyring
        else "no AIVO_TRAINING_RECEIPT_KEY_V<N> in the environment",
        "BLOCKED_REAL_ENV",
    )
    try:
        store = open_release_store(args.store)
    except RealObjectStoreUnavailable as exc:
        check("release-store", False, str(exc), "BLOCKED_REAL_ENV")
        return _emit({"status": status, "checks": checks}, 2)
    check("release-store", True, "local store opened")
    release_dir = Path(args.release)
    if not (release_dir / "release-manifest.json").exists():
        check("release-present", False, "no release-manifest.json in --release", "BLOCKED_REAL_ENV")
        return _emit({"status": status, "checks": checks}, 2)
    manifest, receipt = load_release(release_dir)
    check("release-family", manifest.get("family") == KT_FAMILY, f"family={manifest.get('family')}")
    check(
        "release-purpose",
        manifest.get("releasePurpose") == KT_RELEASE_PURPOSE,
        f"purpose={manifest.get('releasePurpose')}",
    )
    issues = verify_release(store, manifest, receipt, keyring, release_dir)
    check(
        "release-verified",
        not issues,
        "; ".join(issues[:5]) or "receipt signature, shards, indexes and artifacts verified",
    )
    approvals = load_approvals(release_dir)
    a_issues = release_approvals_issues(
        approvals,
        digest_of(manifest),
        str(manifest.get("reportsDigest")),
        str(manifest.get("releaser")),
        keyring,
    )
    check(
        "release-approved",
        not a_issues,
        "; ".join(a_issues[:5]) or "legal_rights + educational_data approvals verified",
    )
    check(
        "release-lineage-clean",
        not manifest.get("containsDeletedRecords") and not manifest.get("containsRevokedSource"),
        "no deleted-records / revoked-source flag on the release",
    )
    if args.base_model:
        check(
            "base-model-approved",
            args.base_model in APPROVED_BASE_MODELS,
            f"{args.base_model} is {'on' if args.base_model in APPROVED_BASE_MODELS else 'NOT on'} "
            f"APPROVED_BASE_MODELS ({sorted(APPROVED_BASE_MODELS) or 'empty'})",
        )
    else:
        check("base-model", True, "no base checkpoint requested (track-b from scratch)")
    try:
        import torch

        gpu = bool(torch.cuda.is_available())
    except Exception:  # torch absent or broken counts as no accelerator
        gpu = False
    check(
        "accelerator",
        gpu or args.target == "cpu",
        "CUDA available"
        if gpu
        else (
            "CPU target: fixture / machinery run only"
            if args.target == "cpu"
            else "no GPU in this environment"
        ),
        "BLOCKED_REAL_ENV",
    )
    comparator = BktComparator.load()
    check(
        "bkt-comparator",
        comparator.module_digest is not None,
        comparator.describe()["note"],
    )
    code = {"READY": 0, "HOLD": 1, "BLOCKED_REAL_ENV": 2}[status]
    return _emit(
        {
            "status": status,
            "checks": checks,
            "releaseId": manifest.get("releaseId"),
            "releaseManifestDigest": digest_of(manifest),
            "recordCount": manifest.get("recordCount"),
            "target": args.target,
            "shadowKillSwitch": "on" if shadow_enabled() else "off",
            "note": "READY means the machinery can run here; a CPU run is never a PASS for a GPU/production gate",
        },
        code,
    )


# ── train ───────────────────────────────────────────────────────────


def cmd_train(args: argparse.Namespace) -> int:
    keyring = keyring_from_env()
    if keyring is None:
        return _blocked(
            "no AIVO_TRAINING_RECEIPT_KEY_V<N>: the release cannot be verified and a receipt cannot be signed"
        )
    kinds = [k.strip() for k in args.kinds.split(",") if k.strip()]
    unknown = [k for k in kinds if k not in MODEL_KINDS]
    if unknown:
        return _refused([f"unknown-model-kind:{k}" for k in unknown])
    # The device is resolved BEFORE anything is loaded: ``--device cuda``
    # without CUDA is BLOCKED_REAL_ENV, never a silent CPU run.
    try:
        device = resolve_device(args.device)
    except DeviceUnavailable as exc:
        return _blocked(str(exc), device=args.device, environment=args.environment)
    try:
        dataset = _load_dataset(args, keyring, args.data_origin)
        split = split_sequences(dataset.sequences, _split_config(args))
    except RealObjectStoreUnavailable as exc:
        return _blocked(str(exc))
    except (KtDatasetRefused, SplitRefused) as exc:
        return _refused(list(exc.issues))
    out = Path(args.out)
    model_config = {
        k: KtModelConfig(kind=k, max_len=args.window_len, seed=args.seed).to_dict() for k in kinds
    }
    train_config = TrainConfig(
        epochs=args.epochs,
        seed=args.seed,
        window_len=args.window_len,
        device=args.device,
        environment=args.environment,
    )
    plan = {
        "kind": "aivo.kt-train-plan/1",
        "modelId": KT_MODEL_ID,
        "kinds": kinds,
        "modelConfigs": model_config,
        "trainConfig": train_config.to_dict(),
        "device": device,
        "splitConfig": split.config.to_dict(),
        "splitDigest": split.report.digest(),
        "datasetDigest": dataset.digest(),
        "releaseId": dataset.release_id,
        "releaseManifestDigest": dataset.release_manifest_digest,
        "dataOrigin": dataset.data_origin,
        "diversityIssues": diversity_issues(split),
        "execute": bool(args.execute),
        "plannedAt": _now(),
    }
    _write(out / PLAN_FILE, plan)
    _write(out / DATASET_SUMMARY_FILE, dataset.summary())
    _write(out / SPLIT_REPORT_FILE, split.report.to_dict())
    if not args.execute:
        return _emit(
            {
                "status": "DRY_RUN",
                "plan": plan,
                "datasetSummary": dataset.summary(),
                "splitReport": split.report.to_dict(),
                "note": "nothing trained; pass --execute to run the CPU loop",
            },
            0,
        )
    runs: dict[str, Any] = {}
    for kind in kinds:
        try:
            result = train_kt(
                dataset,
                split,
                KtModelConfig(kind=kind, max_len=args.window_len, seed=args.seed),
                train_config,
                out / kind,
                keyring=keyring,
                model_version=args.model_version,
                usd_per_hour=args.usd_per_hour,
            )
        except BaseModelNotApproved as exc:
            return _refused([str(exc)])
        except DeviceUnavailable as exc:
            return _blocked(str(exc), device=args.device, environment=args.environment)
        except (KtDatasetRefused, SplitRefused) as exc:
            return _refused(list(exc.issues))
        runs[kind] = {
            "status": result.status,
            "device": result.telemetry["device"],
            "deviceName": result.telemetry["deviceName"],
            "environment": result.telemetry["environment"],
            "artifactDigest": result.receipt.artifact_digest,
            "receiptSigned": result.receipt.signature is not None,
            "stepsCompleted": result.telemetry["stepsCompleted"],
            "finalTrainLoss": result.telemetry["finalTrainLoss"],
            "temperature": result.telemetry["calibration"]["temperature"],
            "wallSeconds": result.telemetry["wallSeconds"],
            "cost": result.telemetry["cost"],
            "failureReason": result.telemetry["failureReason"],
        }
    failed = [k for k, r in runs.items() if r["status"] != "completed"]
    return _emit(
        {
            "status": "FAILED" if failed else "TRAINED",
            "runs": runs,
            "runDir": str(out),
            # Measured, not asserted: every run carries the same resolved device.
            "device": device["used"],
            "environment": next(iter(runs.values()))["environment"],
        },
        1 if failed else 0,
    )


# ── evaluate ────────────────────────────────────────────────────────


def cmd_evaluate(args: argparse.Namespace) -> int:
    keyring = keyring_from_env()
    if keyring is None:
        return _blocked("no AIVO_TRAINING_RECEIPT_KEY_V<N>: the release cannot be verified")
    run_dir = Path(args.run)
    if not (run_dir / PLAN_FILE).exists():
        return _emit({"status": "ERROR", "reason": f"no {PLAN_FILE} in --run"}, 2)
    plan = _load_json(run_dir / PLAN_FILE)
    try:
        dataset = _load_dataset(args, keyring, plan.get("dataOrigin"))
        split = split_sequences(dataset.sequences, _split_config(args, plan))
    except RealObjectStoreUnavailable as exc:
        return _blocked(str(exc))
    except (KtDatasetRefused, SplitRefused) as exc:
        return _refused(list(exc.issues))
    if split.report.digest() != plan.get("splitDigest"):
        return _refused(["split-not-reproduced:the release or the split config changed"])
    thresholds = KtThresholds(
        k_floor=args.k_floor,
        long_sequence_min_len=args.long_min_len,
        max_ece=args.max_ece,
        max_stratum_auc_drop=args.max_stratum_auc_drop,
        max_temporal_auc_drop=args.max_temporal_auc_drop,
    )
    attributes = _load_json(args.attributes) if args.attributes else None
    out = Path(args.out)
    code_sha = _code_sha(args.code_sha)
    if code_sha is None:
        return _emit({"status": "ERROR", "reason": "code sha unavailable; pass --code-sha"}, 2)
    window_len = int(plan["trainConfig"]["window_len"])
    train_windows = split.train_windows(window_len)
    eval_windows = split.eval_windows(window_len)
    comparator = BktComparator.load()
    reports = {}
    summaries: dict[str, Any] = {}
    for kind in plan["kinds"]:
        kind_dir = run_dir / kind
        if not (kind_dir / RECEIPT_FILE).exists():
            return _refused([f"run-missing:{kind}"])
        receipt = _load_json(kind_dir / RECEIPT_FILE)
        if (receipt.get("run") or {}).get("status") != "completed":
            return _refused([f"run-not-completed:{kind}"])
        if not (kind_dir / TELEMETRY_FILE).exists():
            return _refused([f"telemetry-missing:{kind}"])
        telemetry = _load_json(kind_dir / TELEMETRY_FILE)
        model = load_model(kind_dir)
        report = evaluate_model(
            model,
            train_windows,
            eval_windows,
            thresholds=thresholds,
            bkt=comparator,
            proxy_attributes=attributes,
            split_facts={"cutoffDay": split.config.cutoff_day, "gapDays": split.config.gap_days},
        )
        reports[kind] = report
        results = category_results(report, thresholds)
        scorecard = build_scorecard(
            results,
            model_version=str(receipt["modelVersion"]),
            artifact_digest=str(receipt["artifactDigest"]),
            receipt_digest=receipt_digest(receipt),
            dataset_manifest_digests=[
                dataset.dataset_manifest_digest,
                dataset.release_manifest_digest,
            ],
            code_sha=code_sha,
            evaluated_at=_now(),
            data_origin=dataset.data_origin,
            runtime_descriptor={
                "kind": "local-process",
                "python": sys.version.split()[0],
                # The device the run MEASURED (its telemetry), never a literal.
                "device": telemetry.get("device"),
                "deviceName": telemetry.get("deviceName"),
                "environment": telemetry.get("environment"),
                "note": "no container image digest known to this CLI (BLOCKED_REAL_ENV)",
            },
            thresholds=thresholds,
            notes=f"aivo-kt {kind}; environment {telemetry.get('environment')}",
        )
        blockers = kt_qualification_blockers(scorecard, thresholds)
        _write(out / kind / EVALUATION_FILE, report.to_dict())
        _write(out / kind / SCORECARD_FILE, scorecard.to_dict())
        _write(
            out / kind / QUALIFICATION_FILE,
            {"status": "PASS" if not blockers else "HOLD", "blockers": blockers},
        )
        summaries[kind] = {
            "overall": {k: v for k, v in report.overall.items() if k != "calibrationCurve"},
            "categories": {r.category: r.status for r in results},
            "qualification": "PASS" if not blockers else "HOLD",
            "blockers": blockers,
            "scorecardDigest": scorecard.digest(),
        }
    selection = select_model(reports, thresholds)
    _write(out / SELECTION_FILE, selection.to_dict())
    payload = {
        "status": selection.status,
        "selection": selection.to_dict(),
        "models": summaries,
        "comparators": {
            k: {kk: vv for kk, vv in v.items() if kk in ("auc", "logLoss", "ece", "source")}
            for k, v in next(iter(reports.values())).comparators.items()
        }
        if reports
        else {},
        "thresholds": thresholds.to_dict(),
        "evaluationDir": str(out),
    }
    if args.require_qualified:
        selected = selection.selected
        if selected is None or summaries[selected]["qualification"] != "PASS":
            payload["status"] = "HOLD"
            return _emit(payload, 1)
    return _emit(payload, 0 if selection.status == "PASS" else 1)


# ── package / verify / binding / rollback / lineage ─────────────────


def cmd_package(args: argparse.Namespace) -> int:
    keyring = keyring_from_env()
    if keyring is None:
        return _blocked("no AIVO_TRAINING_RECEIPT_KEY_V<N>: refusing to write an unsigned bundle")
    run_dir = Path(args.run)
    evaluation = Path(args.evaluation)
    if not (evaluation / SELECTION_FILE).exists():
        return _emit({"status": "ERROR", "reason": f"no {SELECTION_FILE} in --evaluation"}, 2)
    selection = _load_json(evaluation / SELECTION_FILE)
    kind = selection.get("selected")
    if not kind:
        return _refused(["no-model-selected:" + "; ".join(selection.get("reasons", []))])
    plan = _load_json(run_dir / PLAN_FILE)
    telemetry = _load_json(run_dir / kind / TELEMETRY_FILE)
    receipt = _load_json(run_dir / kind / RECEIPT_FILE)
    lineage = lineage_record(
        training_release_id=str(plan["releaseId"]),
        training_release_manifest_digest=str(plan["releaseManifestDigest"]),
        training_release_receipt_digest=str(
            args.release_receipt_digest or telemetry.get("datasetDigest")
        ),
        dataset_digest=str(plan["datasetDigest"]),
        data_origin=str(plan["dataOrigin"]),
        split_digest=str(plan["splitDigest"]),
        contains_erased_subject=bool(args.erased_subject),
        supersedes_artifact_digest=args.supersedes,
    )
    try:
        artifact = write_kt_artifact(
            run_dir / kind,
            receipt,
            _load_json(evaluation / kind / SCORECARD_FILE),
            _load_json(evaluation / kind / EVALUATION_FILE),
            selection,
            lineage,
            args.out,
            keyring,
        )
    except SigningRequired as exc:
        return _blocked(str(exc))
    except ArtifactRefused as exc:
        return _refused(list(exc.issues))
    return _emit(
        {
            "status": "PACKAGED",
            "modelKind": artifact.model_kind,
            "modelVersion": artifact.model_version,
            "artifactDigest": artifact.artifact_digest,
            "bundleDigest": artifact.bundle_digest,
            "skillGraphVersion": artifact.skill_graph_version,
            "trainingReleaseId": artifact.training_release_id,
            "bundleDir": str(artifact.root),
        },
        0,
    )


def cmd_verify(args: argparse.Namespace) -> int:
    keyring = keyring_from_env()
    if keyring is None:
        return _blocked(
            "no AIVO_TRAINING_RECEIPT_KEY_V<N>: the bundle signature cannot be verified"
        )
    try:
        artifact = load_kt_artifact(args.artifact, keyring)
    except ArtifactIntegrityError as exc:
        return _emit({"status": "INTEGRITY_FAILURE", "reason": str(exc)}, 1)
    return _emit(
        {
            "status": "VERIFIED",
            "modelKind": artifact.model_kind,
            "modelVersion": artifact.model_version,
            "artifactDigest": artifact.artifact_digest,
            "bundleDigest": artifact.bundle_digest,
            "skillGraphVersion": artifact.skill_graph_version,
            "trainingReleaseId": artifact.training_release_id,
            "dataOrigin": artifact.manifest.get("dataOrigin"),
        },
        0,
    )


def cmd_binding(args: argparse.Namespace) -> int:
    keyring = keyring_from_env()
    if keyring is None:
        return _blocked("no AIVO_TRAINING_RECEIPT_KEY_V<N>: the bundle cannot be verified")
    try:
        artifact = load_kt_artifact(args.artifact, keyring)
        evidence = _load_json(args.offline_gate_evidence) if args.offline_gate_evidence else None
        payload = build_binding(
            artifact, args.stage, activated_at=_now(), offline_gate_evidence=evidence
        )
    except ArtifactIntegrityError as exc:
        return _emit({"status": "INTEGRITY_FAILURE", "reason": str(exc)}, 1)
    except (ArtifactRefused, Exception) as exc:  # PromotionRefused carries issues too
        issues = getattr(exc, "issues", None) or [str(exc)]
        return _refused([str(i) for i in issues])
    if args.out:
        _write(Path(args.out), payload)
    return _emit(
        {
            "status": "BINDING_BUILT",
            "stage": payload["stage"],
            "modelVersion": payload["modelVersion"],
            "artifactDigest": payload["artifactDigest"],
            "bundleDigest": payload["bundleDigest"],
            "servedBy": payload["servedBy"],
            "registration": "POST /internal/deployments on model-serving-svc (BLOCKED_REAL_ENV here)",
        },
        0,
    )


def cmd_rollback_plan(args: argparse.Namespace) -> int:
    keyring = keyring_from_env()
    if keyring is None:
        return _blocked("no AIVO_TRAINING_RECEIPT_KEY_V<N>: the bundles cannot be verified")
    try:
        current = load_kt_artifact(args.current_artifact, keyring)
        previous = load_kt_artifact(args.previous_artifact, keyring)
        plan = rollback_plan(
            current, previous, served_skill_graph_version=args.served_skill_graph_version
        )
    except ArtifactIntegrityError as exc:
        return _emit({"status": "INTEGRITY_FAILURE", "reason": str(exc)}, 1)
    except ArtifactRefused as exc:
        return _refused(list(exc.issues))
    if args.out:
        _write(Path(args.out), plan)
    return _emit({"status": "ROLLBACK_PLAN", "plan": plan}, 0)


def cmd_shadow_replay(args: argparse.Namespace) -> int:
    keyring = keyring_from_env()
    if keyring is None:
        return _blocked(
            "no AIVO_TRAINING_RECEIPT_KEY_V<N>: the bundle and the release cannot be verified"
        )
    try:
        artifact = load_kt_artifact(args.artifact, keyring)
        dataset = _load_dataset(args, keyring, None)
    except ArtifactIntegrityError as exc:
        return _emit({"status": "INTEGRITY_FAILURE", "reason": str(exc)}, 1)
    except RealObjectStoreUnavailable as exc:
        return _blocked(str(exc))
    except KtDatasetRefused as exc:
        return _refused(list(exc.issues))
    windows = []
    for seq in dataset.sequences[: args.limit]:
        last = seq.events[-1]
        windows.append(window_for_next(seq, last.skill_id))
    runner = KtShadowRunner(artifact, stage=args.stage)
    records, replay_digest = shadow_replay(runner, windows, now=_now())
    by_outcome: dict[str, int] = {}
    by_code: dict[str, int] = {}
    for record in records:
        by_outcome[record.outcome] = by_outcome.get(record.outcome, 0) + 1
        for code in record.reason_codes:
            by_code[code] = by_code.get(code, 0) + 1
    if args.out:
        _write(Path(args.out), [r.to_dict() for r in records])
    return _emit(
        {
            "status": "REPLAYED",
            "killSwitch": "on" if runner.enabled else f"off ({KILL_SWITCH_ENV} not 'on')",
            "windows": len(windows),
            "replayDigest": replay_digest,
            "byOutcome": dict(sorted(by_outcome.items())),
            "byReasonCode": dict(sorted(by_code.items())),
            "artifactDigest": artifact.artifact_digest,
            "skillGraphVersion": artifact.skill_graph_version,
            "servedBy": "deterministic",
        },
        0,
    )


def cmd_lineage_check(args: argparse.Namespace) -> int:
    keyring = keyring_from_env()
    if keyring is None:
        return _blocked("no AIVO_TRAINING_RECEIPT_KEY_V<N>: the bundle cannot be verified")
    try:
        artifact = load_kt_artifact(args.artifact, keyring)
    except ArtifactIntegrityError as exc:
        return _emit({"status": "INTEGRITY_FAILURE", "reason": str(exc)}, 1)
    status = _load_json(args.release_status)
    issues = retraining_required(artifact, status)
    return _emit(
        {
            "status": "RETRAIN_REQUIRED" if issues else "LINEAGE_INTACT",
            "issues": issues,
            "trainingReleaseId": artifact.training_release_id,
            "artifactDigest": artifact.artifact_digest,
            "action": (
                "withdraw the artifact's shadow estimates (mastery-svc kt_shadow.withdraw_estimates) "
                "and retrain on the rebuilt release"
                if issues
                else "none"
            ),
        },
        1 if issues else 0,
    )


# ── parser ──────────────────────────────────────────────────────────


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="train_kt", description=__doc__.split("\n\n")[0])
    sub = parser.add_subparsers(dest="command", required=True)

    pre = sub.add_parser("preflight")
    pre.add_argument("--release", required=True)
    pre.add_argument("--store", required=True)
    pre.add_argument("--target", choices=("cpu", "gpu"), default="cpu")
    pre.add_argument("--base-model")
    pre.set_defaults(func=cmd_preflight)

    tr = sub.add_parser("train")
    tr.add_argument("--release", required=True)
    tr.add_argument("--store", required=True)
    tr.add_argument("--out", required=True)
    tr.add_argument("--cutoff", required=True, help="YYYY-MM-DD cutoff day (UTC)")
    tr.add_argument("--gap-days", type=int, default=7)
    tr.add_argument("--min-learners-per-tenant", type=int, default=50)
    tr.add_argument("--kinds", default="baseline_logistic,attention")
    tr.add_argument("--execute", action="store_true")
    tr.add_argument("--data-origin", choices=("synthetic", "mixed"))
    tr.add_argument("--epochs", type=int, default=8)
    tr.add_argument("--seed", type=int, default=20260901)
    tr.add_argument("--window-len", type=int, default=64)
    tr.add_argument("--model-version", default="0.1.0-fixture")
    tr.add_argument("--usd-per-hour", type=float)
    tr.add_argument("--device", choices=("cpu", "cuda"), default="cpu")
    tr.add_argument("--environment", choices=("fixture", "pod"), default="fixture")
    tr.set_defaults(func=cmd_train)

    ev = sub.add_parser("evaluate")
    ev.add_argument("--run", required=True)
    ev.add_argument("--release", required=True)
    ev.add_argument("--store", required=True)
    ev.add_argument("--out", required=True)
    ev.add_argument("--attributes", help="auditor-only attribute labels (JSON)")
    ev.add_argument("--k-floor", type=int, default=DEFAULT_THRESHOLDS.k_floor)
    ev.add_argument("--long-min-len", type=int, default=DEFAULT_THRESHOLDS.long_sequence_min_len)
    ev.add_argument("--max-ece", type=float, default=DEFAULT_THRESHOLDS.max_ece)
    ev.add_argument(
        "--max-stratum-auc-drop", type=float, default=DEFAULT_THRESHOLDS.max_stratum_auc_drop
    )
    ev.add_argument(
        "--max-temporal-auc-drop", type=float, default=DEFAULT_THRESHOLDS.max_temporal_auc_drop
    )
    ev.add_argument("--code-sha")
    ev.add_argument("--require-qualified", action="store_true")
    ev.set_defaults(func=cmd_evaluate)

    pk = sub.add_parser("package")
    pk.add_argument("--run", required=True)
    pk.add_argument("--evaluation", required=True)
    pk.add_argument("--out", required=True)
    pk.add_argument("--release-receipt-digest")
    pk.add_argument("--supersedes")
    pk.add_argument("--erased-subject", action="store_true")
    pk.set_defaults(func=cmd_package)

    ve = sub.add_parser("verify")
    ve.add_argument("--artifact", required=True)
    ve.set_defaults(func=cmd_verify)

    bd = sub.add_parser("binding")
    bd.add_argument("--artifact", required=True)
    bd.add_argument("--stage", required=True)
    bd.add_argument("--offline-gate-evidence")
    bd.add_argument("--out")
    bd.set_defaults(func=cmd_binding)

    rb = sub.add_parser("rollback-plan")
    rb.add_argument("--current-artifact", required=True)
    rb.add_argument("--previous-artifact", required=True)
    rb.add_argument("--served-skill-graph-version")
    rb.add_argument("--out")
    rb.set_defaults(func=cmd_rollback_plan)

    sr = sub.add_parser("shadow-replay")
    sr.add_argument("--artifact", required=True)
    sr.add_argument("--release", required=True)
    sr.add_argument("--store", required=True)
    sr.add_argument("--stage", choices=("offline", "shadow"), default="offline")
    sr.add_argument("--limit", type=int, default=50)
    sr.add_argument("--out")
    sr.set_defaults(func=cmd_shadow_replay)

    lc = sub.add_parser("lineage-check")
    lc.add_argument("--artifact", required=True)
    lc.add_argument("--release-status", required=True)
    lc.set_defaults(func=cmd_lineage_check)
    return parser


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    if os.environ.get("AIVO_KT_CLI_TRACE"):
        return int(args.func(args))
    try:
        return int(args.func(args))
    except SigningRequired as exc:
        return _blocked(str(exc))


if __name__ == "__main__":
    sys.exit(main())
