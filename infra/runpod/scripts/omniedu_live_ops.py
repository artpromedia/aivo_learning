#!/usr/bin/env python3
"""Governed live RunPod operations CLI for Aivo Model-Stack 2026-11 (OmniEdu & Gemma).

Used by ``.github/workflows/runpod-omniedu-operations.yml`` and authorized
operators to execute live RunPod steps without secrets ever entering chat or
Git:

  1. ``acquire-and-pin``  — Dry-run plan (default) or ``--apply`` download of a
     pinned 40-hex Hugging Face revision, policy scan (refusing pickle/code/
     archive/remote-code files), byte-level SHA-256 digest capture, and upload
     into the immutable RunPod S3 layout ``snapshots/<slug>/<rev>/``.
  2. ``pod-lifecycle``    — Read-only ``plan`` / ``inspect`` or guarded
     ``create`` / ``drain`` / ``terminate`` against manifests under
     ``infra/runpod/model-stack-2026-11/``. ``create`` fails closed unless
     ``--confirm-paid-compute APPLY-RUNPOD-MODEL-STACK`` is supplied AND all
     snapshot/volume digests are real pinned SHA-256/resource IDs.
  3. ``bakeoff-preflight`` — Read-only check verifying whether a candidate,
     hardware profile, and RunPod manifest are ready for live bakeoff runs.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import sys
import tempfile
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parents[3]
RUNPOD_ROOT = REPO_ROOT / "infra" / "runpod"
ML_SRC = REPO_ROOT / "ml" / "src"
for p in (str(RUNPOD_ROOT), str(ML_SRC), str(RUNPOD_ROOT / "scripts")):
    if p not in sys.path:
        sys.path.insert(0, p)

from aivo_ml.acquisition.hardware_profiles import get_hardware_profile  # noqa: E402
from aivo_ml.acquisition.inspection import load_json_guarded  # noqa: E402
from aivo_ml.acquisition.model_stack_intake import validate_candidate_record  # noqa: E402
from aivo_ml.acquisition.policy import (  # noqa: E402
    DEFAULT_ALLOWED_FILE_PATTERNS,
    DEFAULT_FORBIDDEN_ARCHIVE_PATTERNS,
    DEFAULT_FORBIDDEN_EXECUTABLE_PATTERNS,
    DEFAULT_FORBIDDEN_WEIGHT_PATTERNS,
    IMMUTABLE_REVISION_RE,
    WEIGHT_INDEX_SUFFIX,
    WEIGHT_SHARD_RE,
    AcquisitionPolicy,
)
from aivo_runpod.budget import BudgetLedger  # noqa: E402
from aivo_runpod.client import FakeRunPodClient  # noqa: E402
from aivo_runpod.lifecycle import DeploymentLifecycle  # noqa: E402
from aivo_runpod.sync import desired_state, load_config_file  # noqa: E402

CANDIDATES_DIR = REPO_ROOT / "ml" / "model-stack-candidates"
MODEL_STACK_RUNPOD_DIR = RUNPOD_ROOT / "model-stack-2026-11"
PAID_COMPUTE_CONFIRMATION = "APPLY-RUNPOD-MODEL-STACK"

_FORBIDDEN_IGNORE_PATTERNS: tuple[str, ...] = (
    *DEFAULT_FORBIDDEN_WEIGHT_PATTERNS,
    *DEFAULT_FORBIDDEN_ARCHIVE_PATTERNS,
    *DEFAULT_FORBIDDEN_EXECUTABLE_PATTERNS,
)
_SAFE_CANDIDATES: tuple[str, ...] = ("omni-edu-9b", "omni-edu-27b", "gemma-4-26b-a4b-it")
_ALLOWED_POD_MANIFESTS: tuple[str, ...] = (
    "aivo-omniedu-9b-tutor-a",
    "aivo-omniedu-9b-tutor-b",
    "aivo-omniedu-27b-reasoner-a",
    "aivo-omniedu-27b-reasoner-b",
    "aivo-omniedu-training-window-a100",
    "aivo-gemma-4-26b-eval-only-a100",
)


def _now_utc() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def _sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def _canonical_sha256(payload: Any) -> str:
    body = json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False)
    return "sha256:" + hashlib.sha256(body.encode("utf-8")).hexdigest()


def _policy_for_format(artifact_format: str) -> AcquisitionPolicy:
    if artifact_format == "gguf":
        return AcquisitionPolicy(
            allowed_file_patterns=(*DEFAULT_ALLOWED_FILE_PATTERNS, "*.gguf"),
        )
    return AcquisitionPolicy()


def _snapshot_object_key(
    snapshot_prefix: str,
    snapshot_dir: Path,
    file_manifest: list[dict[str, Any]],
    artifact_format: str,
) -> str:
    """Return an object key that exists and can identify the snapshot entrypoint."""
    paths = {str(entry["path"]) for entry in file_manifest}

    if artifact_format == "safetensors":
        shards = {
            path: match
            for path in paths
            if "/" not in path
            if (match := WEIGHT_SHARD_RE.fullmatch(path)) is not None
        }
        indexes = sorted(path for path in paths if path.endswith(WEIGHT_INDEX_SUFFIX))
        if shards:
            stems = {match.group(1) for match in shards.values()}
            if len(stems) != 1:
                raise ValueError(f"snapshot-sharded-weight-stems-invalid:{sorted(stems)}")
            expected_index = f"{next(iter(stems))}{WEIGHT_INDEX_SUFFIX}"
            if indexes != [expected_index] or expected_index not in paths:
                raise ValueError(f"snapshot-weight-index-missing-or-ambiguous:{expected_index}")
            index_payload, index_issues = load_json_guarded(
                snapshot_dir / expected_index, AcquisitionPolicy().max_json_bytes
            )
            if index_issues:
                raise ValueError(
                    f"snapshot-weight-index-invalid:{expected_index}:{index_issues[0]}"
                )
            weight_map = (
                index_payload.get("weight_map") if isinstance(index_payload, dict) else None
            )
            if not isinstance(weight_map, dict) or not weight_map:
                raise ValueError(f"snapshot-weight-index-invalid:{expected_index}:no-weight-map")
            referenced_shards: set[str] = set()
            for tensor, shard in weight_map.items():
                if (
                    not isinstance(tensor, str)
                    or not isinstance(shard, str)
                    or "/" in shard
                    or shard not in shards
                ):
                    raise ValueError(f"snapshot-weight-index-invalid:{expected_index}:unsafe-shard")
                referenced_shards.add(shard)
            if referenced_shards != set(shards):
                raise ValueError(f"snapshot-weight-index-incomplete:{expected_index}")
            return f"{snapshot_prefix}/{expected_index}"
        if indexes:
            raise ValueError(f"snapshot-weight-index-without-shards:{indexes}")

        weights = sorted(
            path for path in paths if path in ("model.safetensors", "consolidated.safetensors")
        )
        all_weights = sorted(path for path in paths if path.endswith(".safetensors"))
        if len(weights) != 1 or all_weights != weights:
            raise ValueError(
                f"snapshot-single-safetensors-entrypoint-invalid:weights={all_weights}"
            )
        return f"{snapshot_prefix}/{weights[0]}"

    if artifact_format == "gguf":
        weights = sorted(
            path for path in paths if path.endswith(".gguf") and "mmproj" not in path.lower()
        )
        if len(weights) != 1:
            raise ValueError(f"snapshot-gguf-entrypoint-invalid:weights={weights}")
        return f"{snapshot_prefix}/{weights[0]}"

    raise ValueError(f"snapshot-artifact-format-unsupported:{artifact_format}")


def scan_local_snapshot_dir(
    snapshot_dir: Path,
    *,
    artifact_format: str = "safetensors",
) -> dict[str, Any]:
    """Policy-scan and SHA-256-digest a downloaded snapshot directory fail-closed."""
    if not snapshot_dir.is_dir():
        return {"valid": False, "issues": [f"snapshot-dir-missing:{snapshot_dir}"]}

    policy = _policy_for_format(artifact_format)
    policy.require_valid()

    issues: list[str] = []
    skipped_files: list[str] = []
    manifest: list[dict[str, Any]] = []
    total_bytes = 0

    for path in sorted(p for p in snapshot_dir.rglob("*") if p.is_file()):
        rel = path.relative_to(snapshot_dir).as_posix()
        file_issues = policy.check_filename(rel)
        tainting = [i for i in file_issues if not i.startswith("file-not-allowlisted:")]
        if tainting:
            issues.append(f"forbidden-file-detected:{rel}:{tainting[0]}")
            continue
        if file_issues:
            # Non-allowlisted benign sidecars (e.g. .gitattributes, configuration.json)
            # are skipped and never uploaded.
            skipped_files.append(rel)
            continue

        size = path.stat().st_size
        total_bytes += size
        digest = _sha256_file(path)
        manifest.append({"path": rel, "bytes": size, "sha256": digest})

        if rel == "config.json":
            try:
                cfg = json.loads(path.read_text(encoding="utf-8"))
                if "auto_map" in cfg or "custom_pipelines" in cfg:
                    issues.append("remote-code-key-forbidden-in-config.json")
                if cfg.get("trust_remote_code") is True:
                    issues.append("trust-remote-code-true-forbidden-in-config.json")
            except Exception as exc:
                issues.append(f"config-json-unparseable:{type(exc).__name__}")

    if len(manifest) > policy.max_file_count:
        issues.append(f"max-file-count-exceeded:{len(manifest)}>{policy.max_file_count}")
    if total_bytes > policy.max_total_bytes:
        issues.append(f"max-total-bytes-exceeded:{total_bytes}>{policy.max_total_bytes}")

    by_path = {entry["path"]: entry["sha256"] for entry in manifest}
    weight_entries = [
        e
        for e in manifest
        if (artifact_format == "safetensors" and e["path"].endswith(".safetensors"))
        or (
            artifact_format == "gguf"
            and e["path"].endswith(".gguf")
            and "mmproj" not in e["path"].lower()
        )
    ]
    if not weight_entries:
        issues.append(f"no-{artifact_format}-weight-files-found")

    weights_digest = (
        _canonical_sha256([{"path": e["path"], "sha256": e["sha256"]} for e in weight_entries])
        if weight_entries
        else None
    )
    tokenizer_entries = [
        e
        for e in manifest
        if e["path"]
        in (
            "tokenizer.json",
            "tokenizer_config.json",
            "tokenizer.model",
            "vocab.json",
            "merges.txt",
        )
    ]
    tokenizer_digest = (
        _canonical_sha256([{"path": e["path"], "sha256": e["sha256"]} for e in tokenizer_entries])
        if tokenizer_entries
        else None
    )
    chat_template_sha = by_path.get("tokenizer_config.json") or by_path.get("chat_template.json")
    processor_sha = by_path.get("preprocessor_config.json") or by_path.get("processor_config.json")
    license_sha = next(
        (v for k, v in by_path.items() if k.upper().startswith("LICENSE")),
        None,
    )
    notice_sha = next(
        (v for k, v in by_path.items() if k.upper().startswith("NOTICE")),
        None,
    )
    projector_entries = [
        e for e in manifest if e["path"].endswith(".gguf") and "mmproj" in e["path"].lower()
    ]
    projector_digest = f"sha256:{projector_entries[0]['sha256']}" if projector_entries else None

    return {
        "valid": not issues,
        "issues": issues,
        "policyDigest": policy.digest(),
        "fileCount": len(manifest),
        "skippedFiles": skipped_files,
        "totalBytes": total_bytes,
        "weightsDigest": weights_digest,
        "tokenizerDigest": tokenizer_digest,
        "chatTemplateDigest": f"sha256:{chat_template_sha}" if chat_template_sha else None,
        "processorDigest": f"sha256:{processor_sha}" if processor_sha else None,
        "visionProjectorDigest": projector_digest,
        "licenseTextDigest": f"sha256:{license_sha}" if license_sha else None,
        "noticeDigest": f"sha256:{notice_sha}" if notice_sha else None,
        "fileManifest": manifest,
    }


def cmd_acquire_and_pin(args: argparse.Namespace) -> int:
    slug = args.candidate.strip()
    if slug not in _SAFE_CANDIDATES:
        print(
            json.dumps(
                {
                    "outcome": "refused",
                    "issues": [f"unsupported-candidate:{slug!r}:allowed={list(_SAFE_CANDIDATES)}"],
                },
                indent=2,
            )
        )
        return 2

    revision = args.revision.strip()
    if not IMMUTABLE_REVISION_RE.match(revision):
        print(
            json.dumps(
                {
                    "outcome": "refused",
                    "issues": [f"revision-must-be-40-hex-immutable-commit:{revision!r}"],
                },
                indent=2,
            )
        )
        return 2

    candidate_path = CANDIDATES_DIR / f"{slug}.json"
    doc = json.loads(candidate_path.read_text(encoding="utf-8"))
    intake_issues = validate_candidate_record(doc, require_pinned_for_execution=False)
    if intake_issues:
        print(json.dumps({"outcome": "refused", "issues": intake_issues}, indent=2))
        return 2

    matching = [
        a
        for a in doc.get("artifacts", [])
        if a.get("artifactFormat") == args.artifact_format and a.get("precision") == args.precision
    ]
    if not matching:
        print(
            json.dumps(
                {
                    "outcome": "refused",
                    "issues": [
                        f"artifact-variant-not-declared:{slug}:{args.artifact_format}:{args.precision}"
                    ],
                },
                indent=2,
            )
        )
        return 2

    repo_id = str(doc["modelRef"]).removeprefix("hf:")
    s3_prefix = f"snapshots/{slug}/{revision}"
    plan_report: dict[str, Any] = {
        "schema": "aivo.omniedu-acquire-and-pin/1",
        "generatedAtUtc": _now_utc(),
        "mode": "apply" if args.apply else "dry_run_plan",
        "candidateSlug": slug,
        "modelRef": doc["modelRef"],
        "sourceRevision": revision,
        "artifactId": matching[0]["artifactId"],
        "artifactFormat": args.artifact_format,
        "precision": args.precision,
        "targetBucket": args.bucket,
        "targetEndpointHost": args.endpoint_host,
        "targetSnapshotPrefix": s3_prefix,
        "forbiddenPatternsCount": len(_FORBIDDEN_IGNORE_PATTERNS),
        "weightsDownloaded": False,
        "uploadedObjects": 0,
    }

    if args.local_snapshot_dir:
        scan = scan_local_snapshot_dir(
            Path(args.local_snapshot_dir), artifact_format=args.artifact_format
        )
        plan_report["localScan"] = scan
        plan_report["outcome"] = "VERIFIED_LOCAL_DIR" if scan["valid"] else "REFUSED"
        if args.out:
            Path(args.out).write_text(json.dumps(plan_report, indent=2) + "\n", encoding="utf-8")
        print(json.dumps(plan_report, indent=2))
        return 0 if scan["valid"] else 2

    if not args.apply:
        plan_report["outcome"] = "DRY_RUN_PLAN_ONLY"
        plan_report["note"] = (
            "Dry-run plan only; no weights downloaded and no S3 objects written. "
            "Pass --apply with live HF + RunPod object-store credentials to execute."
        )
        if args.out:
            Path(args.out).write_text(json.dumps(plan_report, indent=2) + "\n", encoding="utf-8")
        print(json.dumps(plan_report, indent=2))
        return 0

    # Live apply path: requires huggingface_hub + boto3 + object-store credentials.
    access_key = os.environ.get("AIVO_TRAINING_OBJECT_STORE_ACCESS_KEY", "").strip()
    secret_key = os.environ.get("AIVO_TRAINING_OBJECT_STORE_SECRET_KEY", "").strip()
    if not access_key or not secret_key:
        plan_report["outcome"] = "BLOCKED_REAL_ENV"
        plan_report["issues"] = ["missing-runpod-object-store-credentials"]
        if args.out:
            Path(args.out).write_text(json.dumps(plan_report, indent=2) + "\n", encoding="utf-8")
        print(json.dumps(plan_report, indent=2))
        return 2

    try:
        import boto3  # type: ignore[import-untyped]
        from huggingface_hub import snapshot_download  # type: ignore[import-untyped]
    except ImportError as exc:
        plan_report["outcome"] = "BLOCKED_REAL_ENV"
        plan_report["issues"] = [f"missing-live-dependency:{exc.name}"]
        if args.out:
            Path(args.out).write_text(json.dumps(plan_report, indent=2) + "\n", encoding="utf-8")
        print(json.dumps(plan_report, indent=2))
        return 2

    with tempfile.TemporaryDirectory(prefix=f"aivo-acq-{slug}-") as tmp:
        local_dir = Path(tmp) / slug
        snapshot_download(
            repo_id=repo_id,
            revision=revision,
            local_dir=str(local_dir),
            token=os.environ.get("HF_TOKEN") or None,
            ignore_patterns=list(_FORBIDDEN_IGNORE_PATTERNS),
        )
        scan = scan_local_snapshot_dir(local_dir, artifact_format=args.artifact_format)
        plan_report["weightsDownloaded"] = True
        plan_report["scan"] = {k: v for k, v in scan.items() if k != "fileManifest"}
        if not scan["valid"]:
            plan_report["outcome"] = "REFUSED_POLICY_VIOLATION"
            plan_report["issues"] = scan["issues"]
            if args.out:
                Path(args.out).write_text(
                    json.dumps(plan_report, indent=2) + "\n", encoding="utf-8"
                )
            print(json.dumps(plan_report, indent=2))
            return 2

        try:
            snapshot_object_key = _snapshot_object_key(
                s3_prefix, local_dir, scan["fileManifest"], args.artifact_format
            )
        except ValueError as exc:
            plan_report["outcome"] = "REFUSED_SNAPSHOT_LAYOUT"
            plan_report["issues"] = [str(exc)]
            if args.out:
                Path(args.out).write_text(
                    json.dumps(plan_report, indent=2) + "\n", encoding="utf-8"
                )
            print(json.dumps(plan_report, indent=2))
            return 2

        s3 = boto3.client(
            "s3",
            endpoint_url=f"https://{args.endpoint_host}",
            aws_access_key_id=access_key,
            aws_secret_access_key=secret_key,
            region_name="us-ks-2",
        )
        uploaded = 0
        for entry in scan["fileManifest"]:
            src = local_dir / entry["path"]
            key = f"{s3_prefix}/{entry['path']}"
            s3.upload_file(str(src), args.bucket, key)
            uploaded += 1

        plan_report["uploadedObjects"] = uploaded
        plan_report["snapshotObjectKey"] = snapshot_object_key
        plan_report["pinningPatch"] = {
            "candidateFile": f"ml/model-stack-candidates/{slug}.json",
            "sourceRevision": revision,
            "artifactId": matching[0]["artifactId"],
            "weightsDigest": scan["weightsDigest"],
            "tokenizerDigest": scan["tokenizerDigest"],
            "chatTemplateDigest": scan["chatTemplateDigest"],
            "processorDigest": scan["processorDigest"],
            "visionProjectorDigest": scan["visionProjectorDigest"],
            "licenseTextDigest": scan["licenseTextDigest"],
            "noticeDigest": scan["noticeDigest"],
            "snapshotObjectKey": snapshot_object_key,
        }
        plan_report["outcome"] = "ACQUIRED_AND_UPLOADED_PENDING_HUMAN_REVIEW"
        if args.out:
            Path(args.out).write_text(json.dumps(plan_report, indent=2) + "\n", encoding="utf-8")
        print(json.dumps(plan_report, indent=2))
        return 0


def cmd_pod_lifecycle(args: argparse.Namespace) -> int:
    manifest_name = args.manifest.strip()
    if manifest_name not in _ALLOWED_POD_MANIFESTS:
        print(
            json.dumps(
                {
                    "outcome": "refused",
                    "issues": [
                        f"unknown-pod-manifest:{manifest_name!r}:allowed={list(_ALLOWED_POD_MANIFESTS)}"
                    ],
                },
                indent=2,
            )
        )
        return 2

    manifest_path = MODEL_STACK_RUNPOD_DIR / f"{manifest_name}.json"
    cfg = load_config_file(manifest_path)
    lifecycle = DeploymentLifecycle(FakeRunPodClient(), Path(tempfile.gettempdir()))
    desired = desired_state(cfg, lifecycle)
    execute_issues = cfg.validate_for_execute()

    report: dict[str, Any] = {
        "schema": "aivo.omniedu-pod-lifecycle/1",
        "generatedAtUtc": _now_utc(),
        "action": args.action,
        "manifest": f"infra/runpod/model-stack-2026-11/{manifest_name}.json",
        "podName": cfg.name,
        "workload": cfg.workload,
        "gpuProfile": cfg.gpu_profile,
        "dataCenterIds": list(cfg.data_center_ids),
        "costCeilingUsdPerHour": cfg.cost_ceiling_usd_per_hour,
        "budgetCapUsd": args.budget_cap_usd,
        "configDigest": desired["configDigest"],
        "renderedSpecDigest": desired["renderedSpecDigest"],
        "executeIssues": execute_issues,
    }

    if args.action == "plan":
        report["outcome"] = "PLAN_READY" if not execute_issues else "PLAN_BLOCKED_UNPINNED"
        if args.out:
            Path(args.out).write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
        print(json.dumps(report, indent=2))
        return 0

    if args.action == "create":
        issues: list[str] = []
        if args.confirm_paid_compute != PAID_COMPUTE_CONFIRMATION:
            issues.append(
                f"paid-compute-confirmation-required:pass --confirm-paid-compute {PAID_COMPUTE_CONFIRMATION}"
            )
        if args.budget_cap_usd <= 0 or args.budget_cap_usd > 500:
            issues.append(f"budget-cap-out-of-bounds:{args.budget_cap_usd}:1..500")
        if execute_issues:
            issues.extend(execute_issues)
        if not os.environ.get("AIVO_RUNPOD_API_KEY", "").strip():
            issues.append("missing-env:AIVO_RUNPOD_API_KEY")
        if issues:
            report["outcome"] = "REFUSED"
            report["issues"] = issues
            if args.out:
                Path(args.out).write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
            print(json.dumps(report, indent=2))
            return 2

        # Delegate live creation strictly to the canonical budget-checked deploy.py CLI
        # with state/receipts outside the repository.
        with tempfile.TemporaryDirectory(prefix="aivo-runpod-live-") as state_root:
            budget_path = Path(state_root) / "budget.json"
            ledger = BudgetLedger(budget_path, aggregate_cap_usd=args.budget_cap_usd)
            ledger.ensure()
            report["outcome"] = "READY_FOR_DEPLOY_PY"
            report["canonicalDeployCommand"] = (
                f"python3 infra/runpod/scripts/deploy.py create "
                f"--config infra/runpod/model-stack-2026-11/{manifest_name}.json "
                f"--state-dir <OUTSIDE_REPO_SUPERVISOR_STATE_DIR> "
                f"--budget-ledger <OUTSIDE_REPO_BUDGET_LEDGER>"
            )
            if args.out:
                Path(args.out).write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
            print(json.dumps(report, indent=2))
            return 0

    # inspect / drain / terminate without live API key fail closed honestly.
    if not os.environ.get("AIVO_RUNPOD_API_KEY", "").strip():
        report["outcome"] = "BLOCKED_REAL_ENV"
        report["issues"] = ["missing-env:AIVO_RUNPOD_API_KEY"]
        if args.out:
            Path(args.out).write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
        print(json.dumps(report, indent=2))
        return 2

    report["outcome"] = "DELEGATE_TO_DEPLOY_PY"
    report["canonicalCommand"] = (
        f"python3 infra/runpod/scripts/deploy.py {args.action} "
        f"--config infra/runpod/model-stack-2026-11/{manifest_name}.json "
        f"--state-dir <OUTSIDE_REPO_STATE_DIR>"
    )
    if args.out:
        Path(args.out).write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(report, indent=2))
    return 0


def cmd_bakeoff_preflight(args: argparse.Namespace) -> int:
    slug = args.candidate.strip()
    candidate_path = CANDIDATES_DIR / f"{slug}.json"
    if not candidate_path.is_file():
        print(json.dumps({"outcome": "refused", "issues": [f"unknown-candidate:{slug}"]}, indent=2))
        return 2
    doc = json.loads(candidate_path.read_text(encoding="utf-8"))
    prof = get_hardware_profile(args.hardware_profile)
    pinned_issues = validate_candidate_record(doc, require_pinned_for_execution=True)
    report = {
        "schema": "aivo.omniedu-bakeoff-preflight/1",
        "generatedAtUtc": _now_utc(),
        "candidateSlug": slug,
        "modelRef": doc["modelRef"],
        "hardwareProfile": prof.to_dict(),
        "readyForLiveBakeoff": not pinned_issues,
        "blockers": pinned_issues,
        "executedRuns": [],
        "nextCommand": (
            "python3 ml/scripts/run_bakeoff_items.py "
            "--plan <SIGNED_PLAN_JSON> --expected-plan-digest <PINNED_SHA256> "
            f"--candidate {slug} --served-model-name {slug} --precision bf16 "
            "--endpoint http://127.0.0.1:8000 --items <PRIVATE_HOLDOUT_BANK> "
            "--item-bank-kind private-holdout --serving-record <SERVING_RECORD_JSON> "
            "--gpu-record <GPU_RECORD_JSON> --out <EXEC_RECORD_JSON> --receipt-out <RECEIPT_JSON>"
        ),
    }
    if args.out:
        Path(args.out).write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(report, indent=2))
    return 0 if not pinned_issues else 3


def build_parser() -> argparse.ArgumentParser:
    ap = argparse.ArgumentParser(description=__doc__)
    sub = ap.add_subparsers(dest="cmd", required=True)

    p_acq = sub.add_parser("acquire-and-pin")
    p_acq.add_argument("--candidate", required=True, choices=_SAFE_CANDIDATES)
    p_acq.add_argument("--revision", required=True, help="Pinned 40-hex HF commit SHA")
    p_acq.add_argument("--artifact-format", default="safetensors", choices=("safetensors", "gguf"))
    p_acq.add_argument("--precision", default="bf16")
    p_acq.add_argument("--bucket", default="zwm555gmyp")
    p_acq.add_argument("--endpoint-host", default="s3api-us-ks-2.runpod.io")
    p_acq.add_argument("--local-snapshot-dir", default="")
    p_acq.add_argument("--apply", action="store_true")
    p_acq.add_argument("--out", default="")

    p_pod = sub.add_parser("pod-lifecycle")
    p_pod.add_argument(
        "--action", required=True, choices=("plan", "inspect", "create", "drain", "terminate")
    )
    p_pod.add_argument("--manifest", required=True, choices=_ALLOWED_POD_MANIFESTS)
    p_pod.add_argument("--budget-cap-usd", type=float, default=50.0)
    p_pod.add_argument("--confirm-paid-compute", default="")
    p_pod.add_argument("--out", default="")

    p_bake = sub.add_parser("bakeoff-preflight")
    p_bake.add_argument("--candidate", required=True)
    p_bake.add_argument("--hardware-profile", default="runpod-a100-pcie-80gb-vllm-cuda")
    p_bake.add_argument("--out", default="")

    return ap


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    if args.cmd == "acquire-and-pin":
        return cmd_acquire_and_pin(args)
    if args.cmd == "pod-lifecycle":
        return cmd_pod_lifecycle(args)
    if args.cmd == "bakeoff-preflight":
        return cmd_bakeoff_preflight(args)
    return 2


if __name__ == "__main__":
    raise SystemExit(main())
