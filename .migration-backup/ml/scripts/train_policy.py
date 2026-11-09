#!/usr/bin/env python3
"""``aivo-policy`` shadow-ranker CLI (CC-33). DRY RUN BY DEFAULT; OFFLINE ONLY.

    python ml/scripts/train_policy.py reward-config-template --out FILE
    python ml/scripts/train_policy.py preflight --release DIR --store local:DIR
        [--reward-config FILE] [--target cpu|gpu]
    python ml/scripts/train_policy.py train --release DIR --store local:DIR --out DIR
        --reward-config FILE [--execute] [--data-origin synthetic|mixed] [--epochs N]
    (preflight also takes --data-origin; a non-real log is HOLD there, never PASS)
        [--seed N] [--hidden N] [--gap-days D] [--eval-fraction F] [--tenant-disjoint]
    python ml/scripts/train_policy.py evaluate --run DIR --release DIR --store local:DIR --out DIR
        [--k-floor N] [--max-ece X] [--min-ess N] [--clip X] [--bootstrap N]
        [--code-sha SHA] [--require-qualified]
    python ml/scripts/train_policy.py package --run DIR --evaluation DIR --out DIR
        --planner-version V [--planner-version V ...] [--max-age-days N]
    python ml/scripts/train_policy.py verify --artifact DIR
    python ml/scripts/train_policy.py binding --artifact DIR --stage offline|shadow
        [--offline-gate-evidence FILE.json] [--out FILE]
    python ml/scripts/train_policy.py rollback-plan --current-artifact DIR
        --previous-artifact DIR [--out FILE]
    python ml/scripts/train_policy.py shadow-replay --artifact DIR --release DIR
        --store local:DIR [--limit N] [--out FILE]

Inputs are ONLY a CC-28 released ``aivo_policy_logged_decisions`` manifest
(verified: receipt signature, every shard re-hashed, both approvals, the
record index) read from a LOCAL store (``local:<dir>``; the authoritative
store is BLOCKED_REAL_ENV here) and an APPROVED reward config. Signing keys
come from the environment (``AIVO_TRAINING_RECEIPT_KEY_V<N>``); without one
every step that signs or verifies reports BLOCKED_REAL_ENV (exit 2), never an
unsigned output.

An execute run needs a reward config whose approval is ``APPROVED`` by
learning science; a ``SYNTHETIC_TEST`` config is admitted only with
``--data-origin synthetic`` (a fixture run), and ``PENDING_HUMAN_REVIEW`` is
always HOLD. A log with no exploration (every propensity 1.0) trains nothing
that could carry an off-policy claim: preflight says HOLD and the
evaluator marks IPS / SNIPS / DR NOT_APPLICABLE. A CPU fixture run proves
the machinery and is never a PASS for a GPU / production gate — the
receipt, telemetry and scorecard say so. The shadow replay honours the
``AIVO_POLICY_RANKER=off`` kill switch and never executes a choice.

Every output is ids, digests, counts, metrics and issue codes — never a
learner surrogate list, never a candidate row. Exit codes: 0 = done;
1 = refused / HOLD (the output says why); 2 = usage error, missing input,
or BLOCKED_REAL_ENV.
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
from aivo_ml.evals.scorecard import ModelScorecard  # noqa: E402
from aivo_ml.policy.artifact import (  # noqa: E402
    EVALUATION_FILE,
    KILL_SWITCH_ENV,
    SCORECARD_FILE,
    ArtifactIntegrityError,
    ArtifactRefused,
    build_binding,
    load_policy_artifact,
    receipt_digest,
    replay_summary,
    rollback_plan,
    shadow_enabled,
    shadow_replay,
    write_policy_artifact,
)
from aivo_ml.policy.dataset import (  # noqa: E402
    POLICY_RELEASE_FAMILY,
    POLICY_RELEASE_PURPOSE,
    PolicyDatasetRejected,
    PolicyLog,
    load_released_policy_log,
)
from aivo_ml.policy.evaluate import (  # noqa: E402
    DEFAULT_THRESHOLDS,
    PolicyThresholds,
    build_scorecard,
    category_results,
    evaluate_models,
    policy_qualification_blockers,
)
from aivo_ml.policy.ope import OPEConfig  # noqa: E402
from aivo_ml.policy.trainer import (  # noqa: E402
    POLICY_MODEL_ID,
    RECEIPT_FILE,
    SPLIT_FILE,
    PolicyTrainingConfig,
    RewardConfig,
    TrainingRefused,
    compose_events,
    load_run,
    reward_config_template,
    split_log,
    train_policy,
)
from aivo_ml.receipts import keyring_from_env  # noqa: E402

CLI_VERSION = "1.0.0"
PLAN_FILE = "train-plan.json"
DATASET_SUMMARY_FILE = "dataset-summary.json"
SPLIT_REPORT_FILE = "split-report.json"
QUALIFICATION_FILE = "qualification.json"


def _now() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def _emit(payload: dict[str, Any], code: int) -> int:
    payload.setdefault("cli", f"train_policy/{CLI_VERSION}")
    payload.setdefault("modelId", POLICY_MODEL_ID)
    print(json.dumps(payload, indent=2, sort_keys=True))
    return code


def _blocked(reason: str, **extra: Any) -> int:
    return _emit({"status": "BLOCKED_REAL_ENV", "reason": reason, **extra}, 2)


def _refused(issues: list[str], **extra: Any) -> int:
    return _emit({"status": "REFUSED", "issues": issues, **extra}, 1)


def _hold(reason: str, **extra: Any) -> int:
    return _emit({"status": "HOLD", "reason": reason, **extra}, 1)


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


def _load_log(args: argparse.Namespace, keyring: Any, data_origin: str | None) -> PolicyLog:
    store = open_release_store(args.store)
    return load_released_policy_log(args.release, store, keyring, data_origin_override=data_origin)


def _reward_config(path: str) -> RewardConfig:
    return RewardConfig.from_dict(_load_json(path))


def _training_config(args: argparse.Namespace) -> PolicyTrainingConfig:
    return PolicyTrainingConfig(
        seed=args.seed,
        epochs=args.epochs,
        hidden=args.hidden,
        eval_fraction=args.eval_fraction,
        gap_seconds=float(args.gap_days) * 86400.0,
        tenant_disjoint=bool(args.tenant_disjoint),
    )


def _execute_posture(reward: RewardConfig, data_origin: str) -> str | None:
    """None when an execute run is admissible; the HOLD reason otherwise."""
    status = reward.approval.status
    if status == "APPROVED":
        return None
    if status == "SYNTHETIC_TEST" and data_origin == "synthetic":
        return None
    if status == "SYNTHETIC_TEST":
        return (
            "reward-config-synthetic-test-on-non-synthetic-data: a SYNTHETIC_TEST reward "
            f"config may only drive a fixture run (--data-origin synthetic); log is {data_origin}"
        )
    return (
        f"reward-config-not-approved:{status}: learning science must set approval.status "
        "to APPROVED (approver, approvedAt, reference) before an execute run"
    )


# ── reward-config-template ───────────────────────────────────────────


def cmd_reward_config_template(args: argparse.Namespace) -> int:
    template = reward_config_template()
    _write(Path(args.out), template.to_dict())
    return _emit(
        {
            "status": "TEMPLATE_WRITTEN",
            "path": str(args.out),
            "approval": template.approval.status,
            "digest": template.digest(),
            "note": "PENDING_HUMAN_REVIEW: never used for an execute run until learning science "
            "sets approval.status=APPROVED with approver, approvedAt and reference",
        },
        0,
    )


# ── preflight ───────────────────────────────────────────────────────


def cmd_preflight(args: argparse.Namespace) -> int:
    checks: list[dict[str, Any]] = []
    status = "PASS"

    def check(name: str, ok: bool, detail: str, verdict_if_bad: str = "HOLD") -> None:
        nonlocal status
        checks.append({"check": name, "status": "PASS" if ok else verdict_if_bad, "detail": detail})
        if not ok and (status == "PASS" or verdict_if_bad == "BLOCKED_REAL_ENV"):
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
    check(
        "release-family",
        manifest.get("family") == POLICY_RELEASE_FAMILY,
        f"family={manifest.get('family')}",
    )
    check(
        "release-purpose",
        manifest.get("releasePurpose") == POLICY_RELEASE_PURPOSE,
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
    exploration: dict[str, Any] = {}
    if keyring is not None and not issues and not a_issues:
        try:
            log = _load_log(args, keyring, args.data_origin)
            admissible = log.ope_admissible_events
            share_one = (
                sum(1 for e in admissible if e.propensity >= 1.0) / len(admissible)
                if admissible
                else None
            )
            exploration = {
                "events": len(log.events),
                "opeAdmissible": len(admissible),
                "sharePropensityOne": share_one,
                "dataOrigin": log.data_origin,
            }
            check("contract-rows", True, f"{len(log.events)} rows satisfy the §4 contract")
            # A synthetic / mixed log can only ever prove the machinery: the
            # overall verdict is HOLD, never PASS, whatever else passes
            # (review round 3 P1 — a fixture is never a PASS for a real gate).
            check(
                "data-origin-real",
                log.data_origin == "real",
                "log data origin is real"
                if log.data_origin == "real"
                else f"log data origin is {log.data_origin}: a fixture / machinery run — the "
                "overall preflight verdict is HOLD; never a PASS for a real-environment gate",
            )
            check(
                "exploration-present",
                share_one is not None and share_one < 1.0,
                "behaviour propensities below 1.0 exist: IPS/SNIPS/DR admissible"
                if share_one is not None and share_one < 1.0
                else "no exploration (every propensity 1.0 or no admissible rows): IPS/SNIPS/DR "
                "NOT_APPLICABLE; only direct-method and planner-agreement metrics may be reported",
            )
        except PolicyDatasetRejected as exc:
            check("contract-rows", False, "; ".join(exc.issues[:5]))
    if args.reward_config:
        try:
            reward = _reward_config(args.reward_config)
            problems = reward.validate()
            check(
                "reward-config-valid",
                not problems,
                "; ".join(problems[:5]) or f"{reward.version} ({reward.digest()[:19]})",
            )
            approval = reward.approval
            check(
                "reward-config-approved",
                approval.status == "APPROVED",
                f"approval={approval.status}"
                + (
                    f" by {approval.approver} ({approval.reference})"
                    if approval.status == "APPROVED"
                    else " (execute run is HOLD)"
                ),
            )
        except (TrainingRefused, OSError, ValueError) as exc:
            check("reward-config-valid", False, str(exc)[:200])
    else:
        check("reward-config", False, "no --reward-config given: an execute run is HOLD")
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
    code = {"PASS": 0, "HOLD": 1, "BLOCKED_REAL_ENV": 2}[status]
    return _emit(
        {
            "status": status,
            "checks": checks,
            "releaseId": manifest.get("releaseId"),
            "releaseManifestDigest": digest_of(manifest),
            "recordCount": manifest.get("recordCount"),
            "exploration": exploration,
            "dataOrigin": exploration.get("dataOrigin"),
            "target": args.target,
            "killSwitch": "on" if shadow_enabled() else f"off ({KILL_SWITCH_ENV}=off)",
            "note": "PASS here means every preflight check passed in THIS environment on a "
            "REAL-origin log; a synthetic or mixed log is HOLD (data-origin-real) and a CPU run "
            "is never a PASS for a GPU/production gate; the deterministic planner stays the only "
            "decision-maker",
        },
        code,
    )


# ── train ───────────────────────────────────────────────────────────


def cmd_train(args: argparse.Namespace) -> int:
    keyring = keyring_from_env()
    if keyring is None:
        return _blocked(
            "no AIVO_TRAINING_RECEIPT_KEY_V<N>: the release cannot be verified and a receipt "
            "cannot be signed"
        )
    try:
        reward = _reward_config(args.reward_config)
    except (OSError, ValueError, TrainingRefused) as exc:
        return _emit({"status": "ERROR", "reason": f"reward config unreadable: {exc}"[:300]}, 2)
    config = _training_config(args)
    problems = [*config.validate(), *reward.validate()]
    if problems:
        return _refused(problems)
    try:
        log = _load_log(args, keyring, args.data_origin)
        train, eval_events, split = split_log(log, config)
    except RealObjectStoreUnavailable as exc:
        return _blocked(str(exc))
    except (PolicyDatasetRejected, TrainingRefused) as exc:
        return _refused(list(exc.issues))
    out = Path(args.out)
    admissible = log.ope_admissible_events
    share_one = sum(1 for e in admissible if e.propensity >= 1.0) / len(admissible)
    hold = _execute_posture(reward, log.data_origin)
    plan = {
        "kind": "aivo.policy-train-plan/1",
        "modelId": POLICY_MODEL_ID,
        "trainingConfig": config.to_dict(),
        "rewardConfigDigest": reward.digest(),
        "rewardConfigVersion": reward.version,
        "rewardConfigApproval": reward.approval.status,
        "contract": log.contract.to_dict(),
        "splitDigest": digest_of(split.to_dict()),
        "datasetDigest": log.digest(),
        "releaseId": log.release_id,
        "releaseManifestDigest": log.release_manifest_digest,
        "datasetManifestDigest": log.dataset_manifest_digest,
        "dataOrigin": log.data_origin,
        "sharePropensityOne": share_one,
        "opeAdmissible": len(admissible),
        "executePosture": hold or "admissible",
        "execute": bool(args.execute),
        "plannedAt": _now(),
    }
    _write(out / PLAN_FILE, plan)
    _write(out / DATASET_SUMMARY_FILE, log.to_dict())
    _write(out / SPLIT_REPORT_FILE, split.to_dict())
    if not args.execute:
        return _emit(
            {
                "status": "DRY_RUN",
                "plan": plan,
                "datasetSummary": log.to_dict(),
                "splitReport": split.to_dict(),
                "trainEvents": len(train),
                "evalEvents": len(eval_events),
                "note": "nothing trained; pass --execute to run the CPU loop"
                + (f"; execute would be HOLD: {hold}" if hold else ""),
            },
            0,
        )
    if hold:
        return _hold(hold, plan=plan)
    try:
        result = train_policy(
            log,
            reward,
            config,
            out / "run",
            keyring=keyring,
            code_sha=_code_sha(args.code_sha),
        )
    except TrainingRefused as exc:
        return _refused(list(exc.issues))
    status = result.receipt.run.status
    return _emit(
        {
            "status": "TRAINED" if status == "completed" else "FAILED",
            "runStatus": status,
            "receiptSigned": result.receipt.signature is not None,
            "modelsDigest": result.receipt.artifact_digest,
            "modelVersion": result.receipt.model_version,
            "epochsCompleted": result.telemetry["epochsCompleted"],
            "mlpFinalLoss": (result.telemetry["mlpLossTrace"] or [None])[-1],
            "wallSeconds": result.telemetry["wallSeconds"],
            "cost": result.telemetry["cost"],
            "failureReason": result.telemetry["failureReason"],
            "split": result.split.to_dict(),
            "runDir": str(out / "run"),
            "environment": "cpu-fixture (never a PASS for a GPU/production gate)",
        },
        0 if status == "completed" else 1,
    )


# ── evaluate ────────────────────────────────────────────────────────


def cmd_evaluate(args: argparse.Namespace) -> int:
    keyring = keyring_from_env()
    if keyring is None:
        return _blocked("no AIVO_TRAINING_RECEIPT_KEY_V<N>: the release cannot be verified")
    run_root = Path(args.run)
    plan_path = run_root / PLAN_FILE
    if not plan_path.exists():
        return _emit({"status": "ERROR", "reason": f"no {PLAN_FILE} in --run"}, 2)
    plan = _load_json(plan_path)
    run_dir = run_root / "run"
    if not (run_dir / RECEIPT_FILE).exists():
        return _refused(["run-missing: the plan was a dry run or the loop never wrote a receipt"])
    try:
        model_set, receipt, split, reward_doc = load_run(run_dir)
    except TrainingRefused as exc:
        return _refused(list(exc.issues))
    if receipt.run.status != "completed":
        return _refused([f"run-not-completed:{receipt.run.status}"])
    reward = RewardConfig.from_dict(reward_doc)
    config = PolicyTrainingConfig.from_dict(plan["trainingConfig"])
    try:
        log = _load_log(args, keyring, plan.get("dataOrigin"))
        _train, eval_events, recomputed = split_log(log, config)
    except RealObjectStoreUnavailable as exc:
        return _blocked(str(exc))
    except (PolicyDatasetRejected, TrainingRefused) as exc:
        return _refused(list(exc.issues))
    if digest_of(recomputed.to_dict()) != plan.get("splitDigest") or recomputed != split:
        return _refused(["split-not-reproduced: the release or the split config changed"])
    if log.digest() != model_set.dataset_digest:
        return _refused(["dataset-digest-mismatch: the models were trained on another log"])
    thresholds = PolicyThresholds(
        k_floor=args.k_floor,
        max_ece=args.max_ece,
        min_action_coverage=args.min_action_coverage,
        max_disagreement=args.max_disagreement,
    )
    ope_config = OPEConfig(
        clip=args.clip, min_ess=args.min_ess, bootstrap_samples=args.bootstrap, seed=args.seed
    )
    code_sha = _code_sha(args.code_sha)
    if code_sha is None:
        return _emit({"status": "ERROR", "reason": "code sha unavailable; pass --code-sha"}, 2)
    split_doc = _load_json(run_dir / SPLIT_FILE)
    evaluation = evaluate_models(
        model_set,
        compose_events(eval_events, reward),
        split=split,
        leakage_probe=split_doc.get("futureFeatureProbe") or {},
        reward_config_approval=reward.approval.status,
        thresholds=thresholds,
        ope_config=ope_config,
    )
    results = category_results(evaluation, thresholds)
    scorecard = build_scorecard(
        results,
        model_version=model_set.model_version,
        artifact_digest=model_set.digest(),
        receipt_digest=receipt_digest(receipt.to_dict()),
        dataset_manifest_digests=[log.dataset_manifest_digest, log.release_manifest_digest],
        code_sha=code_sha,
        evaluated_at=_now(),
        data_origin=log.data_origin,
        runtime_descriptor={
            "kind": "local-process",
            "python": sys.version.split()[0],
            "device": "cpu",
            "note": "no container image in this environment (BLOCKED_REAL_ENV)",
        },
        thresholds=thresholds,
        notes=f"aivo-policy shadow-only ranker; release={log.release_id}; environment cpu-fixture",
    )
    blockers = policy_qualification_blockers(scorecard, thresholds)
    out = Path(args.out)
    _write(out / EVALUATION_FILE, {**evaluation.to_dict(), "datasetReleaseId": log.release_id})
    _write(out / SCORECARD_FILE, scorecard.to_dict())
    _write(
        out / QUALIFICATION_FILE,
        {"status": "PASS" if not blockers else "HOLD", "blockers": blockers},
    )
    proposed = evaluation.models[evaluation.proposed]
    summary = {
        "status": "PASS" if not blockers else "HOLD",
        "proposed": evaluation.proposed,
        "categories": {r.category: r.status for r in results},
        "opeStatus": proposed.ope.status,
        "opeReasons": proposed.ope.reasons,
        "support": proposed.ope.support.to_dict(),
        "estimates": {k: v.to_dict() for k, v in proposed.ope.estimates.items()},
        "calibrationEce": proposed.calibration["ece"],
        "coverage": proposed.coverage,
        "plannerAgreement": proposed.agreement,
        "constraintViolations": proposed.compliance["violations"],
        "slices": {
            "published": proposed.slices["publishedSlices"],
            "suppressed": proposed.slices["suppressedSlices"],
            "worstDelta": proposed.slices["worstDelta"],
        },
        "comparison": evaluation.comparison,
        "thresholds": thresholds.to_dict(),
        "opeConfig": ope_config.to_dict(),
        "blockers": blockers,
        "scorecardDigest": scorecard.digest(),
        "evaluationDir": str(out),
    }
    if args.require_qualified and blockers:
        return _emit(summary, 1)
    return _emit(summary, 0)


# ── package / verify / binding / rollback / shadow-replay ───────────


def cmd_package(args: argparse.Namespace) -> int:
    keyring = keyring_from_env()
    if keyring is None:
        return _blocked("no AIVO_TRAINING_RECEIPT_KEY_V<N>: refusing to write an unsigned bundle")
    run_root = Path(args.run)
    evaluation = Path(args.evaluation)
    if not (run_root / "run" / RECEIPT_FILE).exists():
        return _emit({"status": "ERROR", "reason": "no run/receipt.json in --run"}, 2)
    if not (evaluation / SCORECARD_FILE).exists():
        return _emit({"status": "ERROR", "reason": f"no {SCORECARD_FILE} in --evaluation"}, 2)
    plan = _load_json(run_root / PLAN_FILE) if (run_root / PLAN_FILE).exists() else {}
    try:
        artifact = write_policy_artifact(
            run_root / "run",
            evaluation,
            args.out,
            keyring=keyring,
            planner_versions=args.planner_version,
            max_age_days=args.max_age_days,
            dataset_release_id=str(plan.get("releaseId") or ""),
        )
    except SigningRequired as exc:
        return _blocked(str(exc))
    except ArtifactRefused as exc:
        return _refused(list(exc.issues))
    return _emit(
        {
            "status": "PACKAGED",
            "modelVersion": artifact.model_version,
            "artifactDigest": artifact.artifact_digest,
            "modelsDigest": artifact.models_digest,
            "shadowExportSha256": artifact.manifest["shadowExportSha256"],
            "featureSchemaVersion": artifact.feature_schema_version,
            "plannerVersions": artifact.manifest["plannerVersions"],
            "qualification": artifact.qualification,
            "stageCeiling": artifact.manifest["stageCeiling"],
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
        artifact = load_policy_artifact(args.artifact, keyring)
    except ArtifactIntegrityError as exc:
        return _emit({"status": "INTEGRITY_FAILURE", "reason": str(exc)}, 1)
    scorecard = ModelScorecard.from_dict(artifact.read(SCORECARD_FILE))
    return _emit(
        {
            "status": "VERIFIED",
            "modelVersion": artifact.model_version,
            "artifactDigest": artifact.artifact_digest,
            "modelsDigest": artifact.models_digest,
            "shadowExportSha256": artifact.manifest["shadowExportSha256"],
            "featureSchemaVersion": artifact.feature_schema_version,
            "qualification": artifact.qualification,
            "dataOrigin": scorecard.data_origin,
            "stageCeiling": artifact.manifest["stageCeiling"],
        },
        0,
    )


def cmd_binding(args: argparse.Namespace) -> int:
    keyring = keyring_from_env()
    if keyring is None:
        return _blocked("no AIVO_TRAINING_RECEIPT_KEY_V<N>: the bundle cannot be verified")
    try:
        artifact = load_policy_artifact(args.artifact, keyring)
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
            "policyShadow": payload["policyShadow"],
            "registration": "POST /internal/deployments on model-serving-svc (BLOCKED_REAL_ENV here)",
        },
        0,
    )


def cmd_rollback_plan(args: argparse.Namespace) -> int:
    keyring = keyring_from_env()
    if keyring is None:
        return _blocked("no AIVO_TRAINING_RECEIPT_KEY_V<N>: the bundles cannot be verified")
    try:
        current = load_policy_artifact(args.current_artifact, keyring)
        previous = load_policy_artifact(args.previous_artifact, keyring)
        plan = rollback_plan(current, previous)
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
        artifact = load_policy_artifact(args.artifact, keyring)
        log = _load_log(args, keyring, None)
    except ArtifactIntegrityError as exc:
        return _emit({"status": "INTEGRITY_FAILURE", "reason": str(exc)}, 1)
    except RealObjectStoreUnavailable as exc:
        return _blocked(str(exc))
    except PolicyDatasetRejected as exc:
        return _refused(list(exc.issues))
    events = log.events[: args.limit]
    records, replay_digest = shadow_replay(artifact, events, now=_now())
    if args.out:
        _write(Path(args.out), [r.to_dict() for r in records])
    summary = replay_summary(records)
    return _emit(
        {
            "status": "REPLAYED",
            "killSwitch": "on" if shadow_enabled() else f"off ({KILL_SWITCH_ENV}=off)",
            "decisions": len(events),
            "replayDigest": replay_digest,
            **summary,
            "artifactDigest": artifact.artifact_digest,
            "shadowExportSha256": artifact.manifest["shadowExportSha256"],
            "note": "counterfactual comparison only; no learner delivery was or can be changed",
        },
        0,
    )


# ── parser ──────────────────────────────────────────────────────────


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="train_policy", description=__doc__.split("\n\n")[0])
    sub = parser.add_subparsers(dest="command", required=True)

    tpl = sub.add_parser("reward-config-template")
    tpl.add_argument("--out", required=True)
    tpl.set_defaults(func=cmd_reward_config_template)

    pre = sub.add_parser("preflight")
    pre.add_argument("--release", required=True)
    pre.add_argument("--store", required=True)
    pre.add_argument("--reward-config")
    pre.add_argument("--data-origin", choices=("synthetic", "mixed"))
    pre.add_argument("--target", choices=("cpu", "gpu"), default="cpu")
    pre.set_defaults(func=cmd_preflight)

    tr = sub.add_parser("train")
    tr.add_argument("--release", required=True)
    tr.add_argument("--store", required=True)
    tr.add_argument("--out", required=True)
    tr.add_argument("--reward-config", required=True)
    tr.add_argument("--execute", action="store_true")
    tr.add_argument("--data-origin", choices=("synthetic", "mixed"))
    tr.add_argument("--epochs", type=int, default=40)
    tr.add_argument("--seed", type=int, default=7)
    tr.add_argument("--hidden", type=int, default=8)
    tr.add_argument("--gap-days", type=float, default=7.0)
    tr.add_argument("--eval-fraction", type=float, default=0.2)
    tr.add_argument("--tenant-disjoint", action="store_true")
    tr.add_argument("--code-sha")
    tr.set_defaults(func=cmd_train)

    ev = sub.add_parser("evaluate")
    ev.add_argument("--run", required=True)
    ev.add_argument("--release", required=True)
    ev.add_argument("--store", required=True)
    ev.add_argument("--out", required=True)
    ev.add_argument("--k-floor", type=int, default=DEFAULT_THRESHOLDS.k_floor)
    ev.add_argument("--max-ece", type=float, default=DEFAULT_THRESHOLDS.max_ece)
    ev.add_argument(
        "--min-action-coverage", type=float, default=DEFAULT_THRESHOLDS.min_action_coverage
    )
    ev.add_argument("--max-disagreement", type=float, default=DEFAULT_THRESHOLDS.max_disagreement)
    ev.add_argument("--min-ess", type=float, default=OPEConfig().min_ess)
    ev.add_argument("--clip", type=float, default=OPEConfig().clip)
    ev.add_argument("--bootstrap", type=int, default=OPEConfig().bootstrap_samples)
    ev.add_argument("--seed", type=int, default=OPEConfig().seed)
    ev.add_argument("--code-sha")
    ev.add_argument("--require-qualified", action="store_true")
    ev.set_defaults(func=cmd_evaluate)

    pk = sub.add_parser("package")
    pk.add_argument("--run", required=True)
    pk.add_argument("--evaluation", required=True)
    pk.add_argument("--out", required=True)
    pk.add_argument("--planner-version", action="append", required=True)
    pk.add_argument("--max-age-days", type=int, default=90)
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
    rb.add_argument("--out")
    rb.set_defaults(func=cmd_rollback_plan)

    sr = sub.add_parser("shadow-replay")
    sr.add_argument("--artifact", required=True)
    sr.add_argument("--release", required=True)
    sr.add_argument("--store", required=True)
    sr.add_argument("--limit", type=int, default=100)
    sr.add_argument("--out")
    sr.set_defaults(func=cmd_shadow_replay)
    return parser


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    if os.environ.get("AIVO_POLICY_CLI_TRACE"):
        return int(args.func(args))
    try:
        return int(args.func(args))
    except SigningRequired as exc:
        return _blocked(str(exc))


if __name__ == "__main__":
    sys.exit(main())
