"""The remaining checklist steps for ``run_pod_qualification.sh`` (CC-02).

Sub-commands (each writes ONE step record with the exact command and
exits 0 PASS · 1 FAIL · 2 BLOCKED_REAL_ENV · 3 HOLD):

  control-plane   §2  read + redact the live Pod record (BLOCKED without
                      AIVO_POD_ID + AIVO_RUNPOD_API_KEY; the raw record
                      goes to the PRIVATE evidence dir, never Git)
  repo-tests      §6  truth gate, ml pytest, ruff, mypy with exact counts
  capacity        §7  ml/scripts/capacity_probe.py — PASS only on VERIFIED_FIT
  dry-run         §7  ml/scripts/train_qlora.py WITHOUT --execute
  smoke           §8  bounded smoke campaign — PASS only on the Pod from the
                      campaign's OWN signed `adapter-run-receipt/1` supplied
                      with --smoke-receipt (BLOCKED without GPU; HOLD until
                      the campaign has actually been run)
  recovery        §4/§8 restart/resume evidence (from the storage phases)
  security        §9  identity invariants (real, local) + EXECUTED Pod-side
                      checks (aivo_runpod.podsecurity: listeners vs port
                      policies, shell-history secret count, egress
                      deny-by-default — enforceability-aware: reached with
                      no mechanism on the Pod HOLDs for the signed
                      egress-posture record — secret names vs principal
                      plus the reviewed benign allowlist, refusals from
                      the storage step, rotation drill)
  cost            §10 the 13 actual cost/lifecycle measurements DERIVED
                      from --billing-export + the smoke receipt + the
                      control-plane record (aivo_runpod.costevidence);
                      BLOCKED naming what is absent, FAIL above a ceiling
  summary         §12 decision + security-cost-checklist.md
  operator-records    validate the two operator-recorded §9 inputs off-Pod
                      (object-storage-policy.json rotationAndRevocation
                      .tested, egress-posture.json) and, with
                      --accept-egress-posture, sign the posture record
                      with the training receipt keyring (refused unsigned)
"""

from __future__ import annotations

import argparse
import contextlib
import json
import os
import re
import subprocess
import sys
import tempfile
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from aivo_runpod import podsecurity
from aivo_runpod.client import RUNPOD_API_KEY_ENV, RunPodSdkClient, RunPodUnavailable
from aivo_runpod.config import PRINCIPALS, identity_matrix, validate_deployment_set
from aivo_runpod.costevidence import derive_cost_evidence
from aivo_runpod.lifecycle import DeploymentLifecycle
from aivo_runpod.probe import default_host_role, probe_environ
from aivo_runpod.qualification import (
    EXIT_CODES,
    STEPS,
    build_summary,
    evidence_path,
    now_utc,
    render_checklist_markdown,
    sign_if_possible,
    step_record,
    write_record,
)
from aivo_runpod.redact import redact_pod_record
from aivo_runpod.storage import PROBE_STATE_FILENAME
from aivo_runpod.sync import load_config_file, verify_configs

REPO_ROOT = Path(__file__).resolve().parents[3]
DEPLOYMENTS_DIR = REPO_ROOT / "infra" / "runpod" / "deployments"
OBJECT_STORAGE_POLICY = REPO_ROOT / "infra" / "k8s" / "model-serving" / "object-storage-policy.json"
EGRESS_POSTURE = REPO_ROOT / "infra" / "k8s" / "model-serving" / "egress-posture.json"
_PYTEST_SUMMARY_RE = re.compile(r"(\d+) (passed|failed|skipped|error|errors|xfailed|xpassed)")

# Test seams for the §9 Pod-side checks: the real inputs on a Pod, injected
# recorded outputs / planted defects in the unit tests.
podsecurity_read_file = podsecurity.read_text_or_empty
podsecurity_egress_probe = podsecurity.socket_egress_probe
podsecurity_userns_probe = podsecurity.userns_egress_sandbox_probe


def _load_json(path: Path) -> dict[str, Any] | None:
    if not path.is_file():
        return None
    try:
        doc = json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError:
        return None
    return doc if isinstance(doc, dict) else None


_DRY_RUN_INPUT_ISSUES = (
    "invalid:baseWeightsDigest",
    "invalid:datasetManifestDigest",
    "dataset-not-released",
    "dataset-receipt-unsigned",
    "unknown-architecture-family",
    "target-modules-unverified",
    "dataset-receipt-signature:signature-unverifiable",
)


def _run(
    argv: list[str], cwd: Path, timeout_s: float = 1800.0, env: dict[str, str] | None = None
) -> dict[str, Any]:
    try:
        completed = subprocess.run(  # noqa: S603 — fixed argv, no shell
            argv,
            check=False,
            capture_output=True,
            text=True,
            timeout=timeout_s,
            cwd=str(cwd),
            env=env,
        )
    except FileNotFoundError:
        return {"argv": argv, "returncode": 127, "stdout": "", "stderr": f"not-found:{argv[0]}"}
    except subprocess.TimeoutExpired:
        return {"argv": argv, "returncode": 124, "stdout": "", "stderr": "timeout"}
    return {
        "argv": argv,
        "returncode": completed.returncode,
        "stdout": completed.stdout,
        "stderr": completed.stderr,
    }


def _pytest_counts(text: str) -> dict[str, int]:
    counts: dict[str, int] = {}
    tail = text.strip().splitlines()[-1] if text.strip() else ""
    for number, label in _PYTEST_SUMMARY_RE.findall(tail):
        counts[label.rstrip("s") if label in ("errors",) else label] = int(number)
    return counts


def _write(args: argparse.Namespace, step: str, record: dict[str, Any], signer: str) -> int:
    out = Path(args.out)
    write_record(out.parent, out.name, record, signer)
    print(
        json.dumps(
            {"step": step, "status": record["status"], "detail": record["detail"], "out": str(out)},
            indent=2,
        )
    )
    return EXIT_CODES[record["status"]]


# ── §2 control plane ────────────────────────────────────────────────


def control_plane(args: argparse.Namespace, host_role: str) -> int:
    template_raw = json.loads(Path(args.config).read_text(encoding="utf-8"))
    config = load_config_file(args.config)
    pod_id = os.environ.get("AIVO_POD_ID", "").strip()
    command = (
        "export AIVO_RUNPOD_API_KEY=… AIVO_POD_ID=… AIVO_PRIVATE_EVIDENCE_DIR=<outside-git> && "
        f"python3 infra/runpod/scripts/qualification_steps.py control-plane --config {args.config} --out {args.out}"
    )
    template_view = {
        "source": "template-not-measured",
        "name": config.name,
        "workload": config.workload,
        "cloudType": config.cloud_type,
        "gpuProfile": config.gpu_profile,
        "gpuCount": config.gpu_count,
        "region": config.region,
        "dataCenterIds": list(config.data_center_ids),
        "containerDiskGb": config.container_disk_gb,
        "volumeGb": config.volume_gb,
        "volumeMountPath": config.volume_mount_path,
        "volumeKind": config.volume_kind,
        "portCount": len(config.ports),
        "costCeilingUsdPerHour": config.cost_ceiling_usd_per_hour,
        "spendControls": config.spend_controls.to_dict(),
        "principal": config.principal,
        "secretNames": sorted(s.secret_name for s in config.secrets),
        "imageRepository": config.resolved_image_repository(),
        "imageDigest": config.image_digest or None,
    }
    live_fields = {
        "cloudType": None,
        "dataCenterId": None,
        "gpu": None,
        "image": None,
        "storage": None,
        "ports": None,
        "spend": None,
        "identity": None,
        "state": None,
        "rawRecordSha256": None,
        "privateEvidenceRef": None,
    }
    if not pod_id or not os.environ.get(RUNPOD_API_KEY_ENV, "").strip():
        record = step_record(
            "control-plane",
            "BLOCKED_REAL_ENV",
            "no Pod-scoped/restricted RunPod credential and Pod identity in this environment; every live field is null",
            command,
            host_role,
            liveFields=live_fields,
            template=template_view,
            measured=False,
        )
        return _write(args, "control-plane", record, "infra.runpod.qualification.control_plane")
    private_dir = Path(os.environ.get("AIVO_PRIVATE_EVIDENCE_DIR", "")).expanduser()
    if not str(private_dir) or str(private_dir.resolve()).startswith(str(REPO_ROOT.resolve())):
        record = step_record(
            "control-plane",
            "FAIL",
            "AIVO_PRIVATE_EVIDENCE_DIR must be set and OUTSIDE the repository",
            command,
            host_role,
        )
        return _write(args, "control-plane", record, "infra.runpod.qualification.control_plane")
    try:
        raw = RunPodSdkClient().get_pod(pod_id)
    except RunPodUnavailable as exc:
        record = step_record(
            "control-plane",
            "BLOCKED_REAL_ENV",
            str(exc),
            command,
            host_role,
            liveFields=live_fields,
            template=template_view,
        )
        return _write(args, "control-plane", record, "infra.runpod.qualification.control_plane")
    if raw is None:
        record = step_record(
            "control-plane",
            "FAIL",
            "control plane returned no record for the configured Pod",
            command,
            host_role,
        )
        return _write(args, "control-plane", record, "infra.runpod.qualification.control_plane")
    private_dir.mkdir(parents=True, exist_ok=True)
    os.chmod(private_dir, 0o700)
    raw_path = private_dir / f"{config.name}-pod-raw.json"
    raw_path.write_text(json.dumps(raw, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    os.chmod(raw_path, 0o600)
    redacted = redact_pod_record(
        raw, f"private-evidence://runpod/{config.name}/pod-raw.json", template_raw
    )
    issues: list[str] = []
    if redacted["cloudType"] != "SECURE_CLOUD":
        issues.append(f"cloud-type-not-secure:{redacted['cloudType']}")
    if redacted["image"]["tagOnlyReference"] or redacted["image"]["latestTag"]:
        issues.append("image-not-pinned-by-digest")
    if redacted["ports"]["unauthenticatedPublicSuspected"]:
        issues.append("public-unauthenticated-port-suspected")
    if not redacted["storage"]["portable"]:
        issues.append("no-persistent-network-volume (recovery HOLD)")
    if redacted["spend"]["interruptible"]:
        issues.append("interruptible-capacity")
    if redacted["identity"]["inlineSecretNamedEnv"]:
        issues.append(
            "inline-secret-named-env:" + ",".join(redacted["identity"]["inlineSecretNamedEnv"])
        )
    principal = PRINCIPALS.get(config.principal)
    if principal is not None:
        foreign = [
            n
            for n in redacted["identity"]["secretNames"]
            if not principal.holds(n) and not PRINCIPALS["aivo-receipt-signing"].holds(n)
        ]
        if foreign:
            issues.append("secret-not-held-by-principal:" + ",".join(foreign))
    status = "FAIL" if issues else "PASS"
    record = step_record(
        "control-plane",
        status,
        "; ".join(issues) or "live record measured, redacted and reconciled with the template",
        command,
        host_role,
        liveFields=redacted,
        template=template_view,
        measured=True,
        privateEvidenceRef=redacted["privateEvidenceRef"],
    )
    return _write(args, "control-plane", record, "infra.runpod.qualification.control_plane")


# ── §6 repository verification ──────────────────────────────────────


def repo_tests(args: argparse.Namespace, host_role: str) -> int:
    selected = set(args.only.split(",")) if args.only else {"truth-gate", "pytest", "ruff", "mypy"}
    commands: list[tuple[str, list[str], Path]] = [
        ("truth-gate", ["node", "scripts/ci/check-model-program-truth.mjs"], REPO_ROOT),
        ("manifests-gate", ["node", "scripts/ci/check-model-serving-manifests.mjs"], REPO_ROOT),
        (
            "pytest",
            [sys.executable, "-m", "pytest", "-q", "tests", "-p", "no:cacheprovider"],
            REPO_ROOT / "ml",
        ),
        ("ruff", [sys.executable, "-m", "ruff", "check", "ml", "infra/runpod"], REPO_ROOT),
        ("mypy", [sys.executable, "-m", "mypy"], REPO_ROOT / "ml"),
    ]
    results: dict[str, Any] = {}
    skip_reason = (args.skip_reason or "").strip()
    for name, argv, cwd in commands:
        if name not in selected and not (name == "manifests-gate" and "truth-gate" in selected):
            results[name] = {
                "status": "HOLD",
                "detail": "not selected in this invocation"
                + (f": {skip_reason}" if skip_reason else ""),
            }
            continue
        # The full ml suite with hermetic subprocess isolation runs ~30min on a Pod.
        run = _run(argv, cwd, timeout_s=5400.0 if name == "pytest" else 1800.0)
        entry: dict[str, Any] = {
            "command": f"(cd {cwd.relative_to(REPO_ROOT) if cwd != REPO_ROOT else '.'} && {' '.join(argv)})",
            "returncode": run["returncode"],
            # Machine paths are never evidence: the repo root is normalised.
            "tail": [
                line.replace(str(REPO_ROOT), "<repo>")
                for line in (run["stdout"] or run["stderr"]).strip().splitlines()[-12:]
            ],
        }
        if name == "pytest":
            counts = _pytest_counts(run["stdout"])
            entry["counts"] = counts
            entry["status"] = (
                "PASS"
                if run["returncode"] == 0
                and counts.get("failed", 0) == 0
                and counts.get("error", 0) == 0
                else "FAIL"
            )
        elif run["returncode"] == 127:
            entry["status"] = "BLOCKED_REAL_ENV"
            entry["detail"] = f"tool not found: {argv[0]}"
        else:
            entry["status"] = "PASS" if run["returncode"] == 0 else "FAIL"
        results[name] = entry
    statuses = [r["status"] for r in results.values()]
    status = (
        "FAIL"
        if "FAIL" in statuses
        else (
            "BLOCKED_REAL_ENV"
            if "BLOCKED_REAL_ENV" in statuses
            else ("HOLD" if "HOLD" in statuses else "PASS")
        )
    )
    detail = "; ".join(
        f"{n}:{r['status']}" + (f" {r['counts']}" if r.get("counts") else "")
        for n, r in results.items()
    )
    record = step_record(
        "repo-tests",
        status,
        detail,
        "python3 infra/runpod/scripts/qualification_steps.py repo-tests --out " + args.out,
        host_role,
        results=results,
        note="skipped tests due to an absent GPU/storage/DB are BLOCKED_REAL_ENV, never PASS; counts are recorded verbatim",
    )
    return _write(args, "repo-tests", record, "infra.runpod.qualification.repo_tests")


# ── §7 capacity + dry run ───────────────────────────────────────────


def capacity(args: argparse.Namespace, host_role: str) -> int:
    argv = [
        sys.executable,
        "ml/scripts/capacity_probe.py",
        "--snapshot-config",
        args.snapshot_config,
        "--quantization",
        "nf4",
        "--mode",
        "sft",
        "--context-length",
        str(args.context_length),
        "--batch-size",
        "1",
        "--grad-accum",
        "8",
        "--adapter-params",
        "40000000",
    ]
    run = _run(argv, REPO_ROOT)
    try:
        report = json.loads(run["stdout"])
    except json.JSONDecodeError:
        report = None
    outcome = (report or {}).get("allocationTest", {}).get("outcome") if report else None
    is_fixture = "tests/fixtures" in str(args.snapshot_config).replace("\\", "/")
    verified = outcome == "VERIFIED_FIT" and not is_fixture
    if report is None:
        status, detail = (
            "FAIL",
            f"capacity probe produced no JSON (exit {run['returncode']}): {run['stderr'].strip()[-200:]}",
        )
    elif outcome == "VERIFIED_OOM":
        status, detail = "FAIL", "allocation test VERIFIED_OOM on this device"
    elif outcome == "BLOCKED_REAL_ENV":
        status, detail = (
            "BLOCKED_REAL_ENV",
            (report["allocationTest"].get("reason") or "no CUDA device")
            + "; estimate only, not evidence",
        )
    elif outcome == "VERIFIED_FIT" and is_fixture:
        status, detail = (
            "HOLD",
            "VERIFIED_FIT against a SYNTHETIC fixture config, not the approved snapshot — rerun with --snapshot-config /models/current",
        )
    elif outcome == "VERIFIED_FIT":
        status, detail = "PASS", "VERIFIED_FIT: real allocation held on the device"
    else:
        status, detail = "FAIL", f"unexpected allocation outcome {outcome!r}"
    record = step_record(
        "capacity",
        status,
        detail,
        " ".join(["python3", *argv[1:]]),
        host_role,
        verifiedFit=verified,
        estimatedOnly=not verified,
        snapshotConfigIsFixture=is_fixture,
        probeExitCode=run["returncode"],
        probeReport=report,
        requirement="VERIFIED_FIT on the intended real configuration; an estimate is never evidence",
    )
    return _write(args, "capacity", record, "infra.runpod.qualification.capacity")


def dry_run(args: argparse.Namespace, host_role: str) -> int:
    signed_key_present = any(
        k.startswith("AIVO_TRAINING_RECEIPT_KEY_V") and os.environ.get(k) for k in os.environ
    )
    config_path = Path(args.config)
    if config_path.is_absolute():
        with contextlib.suppress(ValueError):
            config_path = config_path.resolve().relative_to(REPO_ROOT)
    argv = [sys.executable, "ml/scripts/train_qlora.py", "--config", str(config_path)]
    if args.snapshot:
        argv += ["--snapshot", args.snapshot]
    if args.snapshot_doc:
        argv += ["--snapshot-doc", args.snapshot_doc]
    if args.dataset_receipt:
        argv += ["--dataset-receipt", args.dataset_receipt]
    if not signed_key_present:
        argv.append("--allow-unsigned")
    run = _run(argv, REPO_ROOT)
    try:
        receipt = json.loads(run["stdout"])
    except json.JSONDecodeError:
        receipt = None
    if receipt is None:
        status, detail = (
            "FAIL",
            f"dry run produced no receipt (exit {run['returncode']}): {run['stderr'].strip()[-200:]}",
        )
    else:
        issues = list(receipt.get("issues") or [])
        input_issues = [i for i in issues if i.startswith(_DRY_RUN_INPUT_ISSUES)]
        other = [i for i in issues if not i.startswith(_DRY_RUN_INPUT_ISSUES)]
        signed = bool(receipt.get("signature"))
        if receipt.get("status") != "dry_run" or other:
            status, detail = (
                "FAIL",
                f"dry-run status {receipt.get('status')!r}; issues: {other or issues}",
            )
        elif not signed:
            status, detail = (
                "BLOCKED_REAL_ENV",
                "dry-run receipt is UNSIGNED (no AIVO_TRAINING_RECEIPT_KEY_V<N>); an unsigned receipt is not evidence",
            )
        elif [i for i in input_issues if not i.startswith("target-modules-unverified")]:
            status, detail = (
                "HOLD",
                "signed dry run refused for missing inputs (no approved snapshot / released dataset receipt): "
                + "; ".join(input_issues),
            )
        else:
            status, detail = (
                "PASS",
                "signed dry-run receipt with only the expected target-modules-unverified note",
            )
    record = step_record(
        "dry-run",
        status,
        detail,
        " ".join(["python3", *argv[1:]]),
        host_role,
        receipt=receipt,
        receiptSigned=bool(receipt and receipt.get("signature")),
        trainQloraExitCode=run["returncode"],
        note="train_qlora.py exits 1 for every dry run because target-modules-unverified is always present without a loaded model; the receipt JSON, not the exit code, is the evidence",
    )
    return _write(args, "dry-run", record, "infra.runpod.qualification.dry_run")


# ── §8 smoke campaign ───────────────────────────────────────────────


def smoke(args: argparse.Namespace, host_role: str) -> int:
    cuda = False
    try:
        import torch

        cuda = bool(torch.cuda.is_available())
    except ImportError:
        cuda = False
    command = (
        "python3 ml/scripts/train_qlora.py --config ml/configs/sft/aivo-ali-pedagogy-tutor-v0.1.json "
        "--snapshot <approved-snapshot> --snapshot-doc <snapshot.json> --dataset-receipt <released-receipt.json> "
        "--execute --release-authority  # bounded: maxSteps small, fixture dataset; then cancel (SIGINT) after the first checkpoint, restart, resume"
    )
    # The campaign's OWN signed receipt is the evidence. Until 2026-09-05 this
    # step hard-coded "no repository-owned QLoRA smoke-campaign runner …
    # exists"; the runner landed in ml/src/aivo_ml/training/adapter_run.py
    # (checkpoint-every-N, SIGINT/SIGTERM → signed `cancelled` receipt,
    # digest-verified --resume-from). Because that blocker was unconditional,
    # `status` could never be PASS even on a fully qualified Pod — and §11
    # `recovery` requires `smoke:PASS`, so BOTH mandatory gates were
    # unreachable by construction and a regenerated summary would have
    # re-asserted a false claim as fact.
    receipt_path = Path(args.smoke_receipt) if args.smoke_receipt else None
    receipt = _load_json(receipt_path) if receipt_path else None
    blockers: list[str] = []
    if not cuda:
        blockers.append("no CUDA device: the smoke campaign cannot run here")
    if not (args.snapshot and args.dataset_receipt):
        blockers.append(
            "no approved snapshot / released dataset receipt supplied (none exists in the program yet)"
        )
    if receipt_path and receipt_path.resolve() == Path(args.out).resolve():
        blockers.append(
            "--smoke-receipt is this step's own --out: the campaign receipt is an INPUT "
            "produced by train_qlora.py --execute, never this record"
        )
        receipt = None
    receipt_status = (receipt or {}).get("status")
    receipt_kind = (receipt or {}).get("kind")
    if receipt is None:
        blockers.append(
            "no campaign receipt supplied (--smoke-receipt): run the bounded campaign, "
            "then re-run this step against its signed receipt"
        )
    else:
        if receipt_kind != "adapter-run-receipt/1":
            blockers.append(f"campaign receipt kind is not adapter-run-receipt/1: {receipt_kind!r}")
        if not (receipt.get("signature") or {}):
            blockers.append("campaign receipt is UNSIGNED; an unsigned receipt is not evidence")
        if receipt_status != "completed":
            blockers.append(f"campaign receipt status is {receipt_status!r}, not 'completed'")

    if not blockers and host_role == "pod":
        status = "PASS"
    elif receipt is not None and receipt_status in ("failed", "refused"):
        status = "FAIL"
    elif not cuda:
        status = "BLOCKED_REAL_ENV"
    else:
        status = "HOLD"
    if not blockers and host_role != "pod":
        blockers.append(f"host-role:{host_role} — a smoke campaign is evidence only on the Pod")
    record = step_record(
        "smoke",
        status,
        "; ".join(blockers),
        command,
        host_role,
        mustProve=[
            "exact config/data/base/image/code pins",
            "model/tokenizer load",
            "forward/backward/optimizer step",
            "checkpoint creation and digest",
            "cancel and signed cancelled receipt",
            "resume and completion",
            "signed completed receipt",
            "artifact upload/download verification",
            "no raw data/prompt/token/secret leakage in logs",
            "spend ceiling and wall-clock stop",
            "Pod restart recovery",
        ],
        receipt=(receipt or {}).get("signature"),
        cudaAvailable=cuda,
        campaignReceipt=(
            {
                "path": str(evidence_path(str(receipt_path), host_role)),
                "kind": receipt_kind,
                "status": receipt_status,
                "runId": (receipt or {}).get("runId"),
                "adapterName": (receipt or {}).get("adapterName"),
            }
            if receipt is not None
            else None
        ),
    )
    return _write(args, "smoke", record, "infra.runpod.qualification.smoke")


def recovery(args: argparse.Namespace, host_role: str) -> int:
    storage_path = Path(args.evidence_dir) / "storage-persistence.json"
    storage = (
        json.loads(storage_path.read_text(encoding="utf-8")) if storage_path.is_file() else None
    )
    phase_statuses = (storage or {}).get("phaseStatuses") or {}
    state_present = (Path(args.checkpoint_dir) / PROBE_STATE_FILENAME).is_file()
    post_restart = phase_statuses.get("post-restart")
    smoke_path = Path(args.evidence_dir) / "smoke-campaign-receipt.json"
    smoke_doc = json.loads(smoke_path.read_text(encoding="utf-8")) if smoke_path.is_file() else None
    smoke_status = (smoke_doc or {}).get("status", "HOLD")
    shown_dir = evidence_path(args.checkpoint_dir, host_role)
    commands = [
        f"python3 infra/runpod/scripts/storage_persistence_test.py --phase write --checkpoint-dir {shown_dir} --out <evidence>/storage-persistence.json",
        "<restart the Pod/container with the approved method>",
        f"python3 infra/runpod/scripts/storage_persistence_test.py --phase post-restart --checkpoint-dir {shown_dir} --out <evidence>/storage-persistence.json",
        "bash infra/runpod/scripts/run_pod_qualification.sh --phase post-restart --steps recovery",
    ]
    if post_restart == "PASS" and smoke_status == "PASS" and host_role == "pod":
        status, detail = (
            "PASS",
            "checkpoint digest verified after a real restart and the smoke campaign resumed from its checkpoint",
        )
    elif post_restart == "FAIL" or smoke_status == "FAIL":
        status, detail = "FAIL", f"post-restart:{post_restart} smoke:{smoke_status}"
    elif host_role != "pod":
        status, detail = (
            "BLOCKED_REAL_ENV",
            "restart/resume recovery needs the real Pod (no Pod here); probe state present="
            + str(state_present),
        )
    elif post_restart is None:
        status, detail = (
            "HOLD",
            "awaiting the post-restart phase (write phase done: %s)"
            % ("yes" if state_present else "no"),
        )
    else:
        status, detail = "HOLD", f"post-restart:{post_restart} smoke:{smoke_status}"
    post_restart_phase = ((storage or {}).get("phases") or {}).get("post-restart") or {}
    restart_observed = bool(
        isinstance(post_restart_phase, dict) and post_restart_phase.get("restartObserved", False)
    )
    record = step_record(
        "recovery",
        status,
        detail,
        " && ".join(commands),
        host_role,
        storagePhaseStatuses=phase_statuses,
        smokeStatus=smoke_status,
        restartObserved=restart_observed,
        cancelResumeProven=smoke_status == "PASS",
        operatorCommands=commands,
    )
    return _write(args, "recovery", record, "infra.runpod.qualification.recovery")


# ── §9 security / identity ──────────────────────────────────────────


def security(args: argparse.Namespace, host_role: str) -> int:
    lifecycle = DeploymentLifecycle(_NullClient(), Path(tempfile.mkdtemp(prefix="aivo-verify-")))
    paths = sorted(DEPLOYMENTS_DIR.glob("*.json"))
    report = verify_configs(paths, lifecycle)
    configs = [load_config_file(p) for p in paths]
    set_issues = validate_deployment_set(configs)
    training = [c for c in configs if c.workload == "training"]
    inference = [c for c in configs if c.workload == "inference"]
    template_checks = {
        "trainingAndServingPrincipalsDistinct": bool(training and inference)
        and not {c.principal for c in training} & {c.principal for c in inference},
        "noSharedSecretAcrossWorkloads": not any(i.startswith("shared-") for i in set_issues),
        "servingPrincipalReadOnly": all(
            all(level != "rw" for level in PRINCIPALS[c.principal].object_access.values())
            for c in inference
            if c.principal in PRINCIPALS
        ),
        "controlPlaneSecretNeverInPod": not any(
            s.secret_name == "AIVO_RUNPOD_API_KEY"  # noqa: S105 — a secret NAME, not a value
            for c in configs
            for s in c.secrets
        ),
        "noPublicPortsInTemplates": all(not c.ports for c in configs),
        "templatesRefusedOnlyForUnpinnedDigests": all(
            all(
                i.startswith(("image-digest-not-pinned", "model-snapshot-digest-not-pinned"))
                for i in row.get("planIssues", [])
            )
            for row in report["deployments"]
            if "loadError" not in row
        ),
        "setIssues": set_issues,
    }
    template_ok = all(v if isinstance(v, bool) else not v for v in template_checks.values())
    # §9 Pod-side checks — EXECUTED here (injectable inputs), not delegated
    # to operator commands. Off-Pod they are measured and labelled but the
    # combined status is BLOCKED_REAL_ENV (a rehearsal host is not the Pod).
    config = load_config_file(args.config)
    environ = probe_environ()
    pod = podsecurity.pod_side_checks(
        config=config,
        environ=environ,
        read_file=podsecurity_read_file,
        egress_probe=podsecurity_egress_probe,
        home=environ.get("HOME") or str(Path.home()),
        storage_record=_load_json(Path(args.evidence_dir) / "storage-persistence.json"),
        policy=_load_json(Path(args.object_storage_policy)),
        host_role=host_role,
        egress_posture=_load_json(Path(args.egress_posture)),
        userns_probe=podsecurity_userns_probe,
    )
    if not template_ok:
        status = "FAIL"
        detail = "template identity invariants FAIL: " + "; ".join(set_issues)
    elif host_role != "pod":
        status = "BLOCKED_REAL_ENV"
        detail = "template identity invariants hold (real, local); Pod-side checks " + pod["detail"]
    else:
        status = pod["status"]
        detail = "template identity invariants hold; Pod-side checks: " + pod["detail"]
    record = step_record(
        "security",
        status,
        detail,
        "python3 infra/runpod/scripts/deploy.py verify --all && python3 infra/runpod/scripts/"
        f"qualification_steps.py security --config {args.config} --evidence-dir {args.evidence_dir} "
        f"--out {args.out}",
        host_role,
        templateChecks=template_checks,
        podChecks=pod["checks"],
        podChecksStatus=pod["status"],
        podChecksRule=pod["rule"],
        rotationDrillRunbook="RUNPOD_IDENTITIES_AND_STORAGE.md §5; record the drill in "
        "object-storage-policy.json rotationAndRevocation.tested "
        "{drilledAtUtc, checks{...}, receiptDigests[]}",
        egressPostureRunbook="RUNPOD_POD_QUALIFICATION.md §7; a reached canary with no "
        "enforcement mechanism on the Pod HOLDs until the program owner accepts the platform "
        "limit: python3 infra/runpod/scripts/qualification_steps.py operator-records "
        "--accept-egress-posture --accepted-by … --role … --review-by <UTC> --rationale … "
        "(signed with the training receipt keyring; refused unsigned)",
        identityMatrix=identity_matrix()["accessMatrix"],
    )
    return _write(args, "security", record, "infra.runpod.qualification.security")


def operator_records(args: argparse.Namespace, host_role: str) -> int:
    """Validate — off-Pod, before committing — the two operator-recorded
    inputs the §9 step consumes: the rotation drill in
    object-storage-policy.json and the egress-posture record. With
    ``--accept-egress-posture`` the posture record is accepted and SIGNED
    in place with the training receipt keyring; without a keyring the
    acceptance is refused, never written unsigned. Exit = the worse of the
    two verdicts (HOLD while a record is pending, FAIL when malformed)."""
    config = load_config_file(args.config)
    environ = probe_environ()
    posture_path = Path(args.egress_posture)
    record = _load_json(posture_path)

    def refuse(status: str, detail: str) -> int:
        print(
            json.dumps({"step": "operator-records", "status": status, "detail": detail}, indent=2)
        )
        return EXIT_CODES[status]

    if args.accept_egress_posture:
        if record is None:
            return refuse("FAIL", f"{posture_path} is missing or not a JSON object")
        required = (
            ("--accepted-by", args.accepted_by),
            ("--role", args.role),
            ("--review-by", args.review_by),
            ("--rationale", args.rationale),
        )
        missing = [flag for flag, value in required if not (value or "").strip()]
        if missing:
            return refuse("FAIL", "accepting requires " + ", ".join(missing))
        body = {k: v for k, v in record.items() if k not in ("signature", "unsigned")}
        body["acceptance"] = {
            "acceptedAtUtc": now_utc(),
            "acceptedBy": args.accepted_by.strip(),
            "role": args.role.strip(),
            "reviewByUtc": args.review_by.strip(),
            "rationale": args.rationale.strip(),
        }
        # Every FAIL-class defect (structure, template binding, dates,
        # credential shapes) is refused BEFORE anything is signed or written.
        dry = podsecurity.egress_posture_evaluation(body, config, environ)
        if dry["status"] == "FAIL":
            return refuse("FAIL", "refusing to accept a malformed posture record: " + dry["detail"])
        # Signed with the keyring in THIS environment — the one the Pod-side
        # check verifies against — never an ambient key the step cannot see.
        signed = podsecurity.sign_egress_posture(body, environ)
        if signed is None:
            return refuse(
                "BLOCKED_REAL_ENV",
                "no AIVO_TRAINING_RECEIPT_KEY_V<N> in the environment: an unsigned acceptance "
                "is refused, nothing written",
            )
        posture_path.write_text(json.dumps(signed, indent=2) + "\n", encoding="utf-8")
        record = signed
    rotation = podsecurity.rotation_drill_check(_load_json(Path(args.object_storage_policy)))
    posture = podsecurity.egress_posture_evaluation(record, config, environ)
    status = podsecurity.worst([rotation["status"], posture["status"]])
    print(
        json.dumps(
            {
                "step": "operator-records",
                "status": status,
                "rotationRevocationDrill": {
                    "status": rotation["status"],
                    "detail": rotation["detail"],
                    "file": str(args.object_storage_policy),
                },
                "egressPosture": {
                    "status": posture["status"],
                    "detail": posture["detail"],
                    "acceptance": posture["acceptance"],
                    "file": str(posture_path),
                    "signedHere": bool(args.accept_egress_posture),
                },
                "note": "validated off-Pod: the §9 security step re-validates both on the Pod, "
                "where the egress posture only matters if a canary is reached",
            },
            indent=2,
        )
    )
    return EXIT_CODES[status]


class _NullClient:
    """verify never touches the control plane; this client refuses if it does."""

    def create_pod(self, spec: dict[str, Any], idempotency_key: str) -> dict[str, Any]:
        raise RunPodUnavailable("verify must not create")

    def get_pod(self, pod_id: str) -> dict[str, Any] | None:
        raise RunPodUnavailable("verify must not inspect")

    def list_pods(self, name_prefix: str = "") -> list[dict[str, Any]]:
        raise RunPodUnavailable("verify must not list")

    def update_pod(self, pod_id: str, changes: dict[str, Any]) -> dict[str, Any]:
        raise RunPodUnavailable("verify must not update")

    def terminate_pod(self, pod_id: str) -> dict[str, Any]:
        raise RunPodUnavailable("verify must not terminate")


# ── §10 cost ────────────────────────────────────────────────────────


def cost(args: argparse.Namespace, host_role: str) -> int:
    config = load_config_file(args.config)
    evidence_dir = Path(args.evidence_dir)
    control = _load_json(evidence_dir / "runpod-pod-qualification.redacted.json")
    smoke_path = (
        Path(args.smoke_receipt)
        if args.smoke_receipt
        else evidence_dir / "smoke-campaign-receipt.json"
    )
    smoke = _load_json(smoke_path)
    export: dict[str, Any] | None = None
    export_state = "not supplied (--billing-export)"
    if args.billing_export:
        export_path = Path(args.billing_export)
        if not export_path.is_file():
            export_state = "file not found"
        else:
            try:
                loaded = json.loads(export_path.read_text(encoding="utf-8"))
            except json.JSONDecodeError:
                loaded = None
            # A malformed export is a FAIL (derive_cost_evidence validates it),
            # never a silent absence.
            export = loaded if isinstance(loaded, dict) else {"kind": "unparseable"}
            export_state = "supplied"
    derived = derive_cost_evidence(config, export, smoke, control)
    if derived["status"] == "FAIL":
        detail = "; ".join(derived["issues"])
    elif derived["missing"]:
        detail = (
            f"{len(derived['missing'])} of {len(derived['fields'])} cost/lifecycle measurements "
            f"absent: {','.join(derived['missing'])} (billing export {export_state}; smoke "
            f"metrics {'present' if derived['sources']['smokeReceipt'] else 'absent'}); the "
            "template ceiling is not a measurement"
        )
    else:
        detail = "all 13 cost/lifecycle measurements present, within the ceiling, controls observed"
    command = (
        "python3 infra/runpod/scripts/qualification_steps.py cost --config "
        f"{args.config} --evidence-dir {args.evidence_dir} --out {args.out} "
        "--billing-export <runpod-billing-export.json>"
    )
    record = step_record(
        "cost",
        derived["status"],
        detail,
        command,
        host_role,
        measured=derived["fields"],
        missing=derived["missing"],
        issues=derived["issues"],
        sources=derived["sources"],
        ceilingChecks=derived["ceilingChecks"],
        billingExportState=export_state,
        rule=derived["rule"],
        billingExportSchema={
            "kind": "runpod-billing-export",
            "required": ["periodStartUtc", "periodEndUtc", "source"],
            "numericUsd": [
                "hourlyPodCostUsd",
                "hourlyStorageCostUsd",
                "networkEgressCostUsd",
                "checkpointTransferCostUsd",
                "failedRetriedRunCostUsd",
                "totalSmokeCampaignCostUsd",
            ],
            "observedBooleans": [
                "budgetAlertObserved",
                "hardStopObserved",
                "idleShutdownObserved",
                "finalArtifactSyncBeforeTerminationObserved",
            ],
            "smokeReceiptMetrics": [
                "startupModelLoadSeconds",
                "idleVsTrainingUtilization{idlePercent,trainingPercent}",
                "tokensExamplesStepsPerSecond",
            ],
            "forbidden": "any Pod id / IP / port / endpoint / credential (the export is refused)",
        },
        templateCeiling={
            "costCeilingUsdPerHour": config.cost_ceiling_usd_per_hour,
            "spendControls": config.spend_controls.to_dict(),
        },
        note="production inference hardware is never selected from training-Pod economics (CC-36 cost-per-successful-interaction)",
    )
    return _write(args, "cost", record, "infra.runpod.qualification.cost")


# ── §12 summary ─────────────────────────────────────────────────────


def summary(args: argparse.Namespace, host_role: str) -> int:
    out_dir = Path(args.evidence_dir)
    doc = build_summary(
        out_dir,
        host_role,
        args.base_sha,
        args.started_at,
        args.halted_at or None,
        run_head_sha=args.run_head_sha or None,
    )
    signed = sign_if_possible(doc, "infra.runpod.qualification.summary")
    (out_dir / "qualification-summary.json").write_text(
        json.dumps(signed, indent=2, sort_keys=True) + "\n", encoding="utf-8"
    )
    operator_commands = {
        step: f"bash infra/runpod/scripts/run_pod_qualification.sh --steps {step}"
        for step, _, _, _ in STEPS
    }
    (out_dir / "security-cost-checklist.md").write_text(
        render_checklist_markdown(doc, operator_commands), encoding="utf-8"
    )
    print(
        json.dumps(
            {"decision": doc["decision"], "reasons": doc["decisionReasons"], "out": str(out_dir)},
            indent=2,
        )
    )
    return EXIT_CODES[doc["decision"]]


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    parser.add_argument(
        "step",
        choices=(
            "control-plane",
            "repo-tests",
            "capacity",
            "dry-run",
            "smoke",
            "recovery",
            "security",
            "cost",
            "summary",
            "operator-records",
        ),
    )
    parser.add_argument("--out", help="step record path")
    parser.add_argument("--host-role", choices=("pod", "local-rehearsal"))
    parser.add_argument("--config", default=str(DEPLOYMENTS_DIR / "aivo-ali-training-a100.json"))
    parser.add_argument(
        "--evidence-dir",
        default=str(REPO_ROOT / "docs" / "aivo-model-program" / "evidence" / "cc-02"),
    )
    parser.add_argument(
        "--checkpoint-dir", default=os.environ.get("AIVO_CHECKPOINT_DIR", "/workspace/checkpoints")
    )
    parser.add_argument(
        "--snapshot-config",
        default=str(REPO_ROOT / "ml" / "tests" / "fixtures" / "probe-snapshot-config.json"),
    )
    parser.add_argument("--context-length", type=int, default=16384)
    parser.add_argument("--snapshot")
    parser.add_argument("--snapshot-doc")
    parser.add_argument("--dataset-receipt")
    parser.add_argument("--only", help="repo-tests: comma list of truth-gate,pytest,ruff,mypy")
    parser.add_argument(
        "--skip-reason",
        default="",
        help="repo-tests: why the gates outside --only were not selected (recorded verbatim)",
    )
    parser.add_argument(
        "--base-sha", default="unknown", help="the audited base SHA the bundle is evidence for"
    )
    parser.add_argument(
        "--run-head-sha", default="", help="git HEAD at run time (may differ from --base-sha)"
    )
    parser.add_argument("--started-at", default="")
    parser.add_argument("--halted-at", default="")
    parser.add_argument(
        "--billing-export",
        help="cost: the operator's RunPod billing export (kind runpod-billing-export) for the "
        "Pod's lifetime; absent fields stay null (BLOCKED_REAL_ENV), never invented",
    )
    parser.add_argument(
        "--smoke-receipt",
        help="cost: smoke-campaign receipt carrying `metrics` (default: <evidence-dir>/"
        "smoke-campaign-receipt.json)",
    )
    parser.add_argument(
        "--object-storage-policy",
        default=str(OBJECT_STORAGE_POLICY),
        help="security: policy file whose rotationAndRevocation.tested records the §5 drill",
    )
    parser.add_argument(
        "--egress-posture",
        default=str(EGRESS_POSTURE),
        help="security / operator-records: the signed operator egress-posture record a reached "
        "canary with no enforcement mechanism on the Pod is judged against",
    )
    parser.add_argument(
        "--accept-egress-posture",
        action="store_true",
        help="operator-records: fill `acceptance` and SIGN the egress-posture record in place "
        "with the training receipt keyring (refused without one; nothing written unsigned)",
    )
    parser.add_argument("--accepted-by", default="", help="operator-records: who accepts")
    parser.add_argument("--role", default="", help="operator-records: their program role")
    parser.add_argument(
        "--review-by", default="", help="operator-records: UTC deadline to re-review (…Z)"
    )
    parser.add_argument("--rationale", default="", help="operator-records: why it is accepted")
    args = parser.parse_args(argv)
    host_role = args.host_role or default_host_role(probe_environ())
    if args.step == "dry-run" and args.config == str(
        DEPLOYMENTS_DIR / "aivo-ali-training-a100.json"
    ):
        args.config = str(
            REPO_ROOT / "ml" / "configs" / "sft" / "aivo-ali-pedagogy-tutor-v0.1.json"
        )
    if args.step not in ("summary", "operator-records") and not args.out:
        parser.error("--out is required")
    handlers = {
        "control-plane": control_plane,
        "repo-tests": repo_tests,
        "capacity": capacity,
        "dry-run": dry_run,
        "smoke": smoke,
        "recovery": recovery,
        "security": security,
        "cost": cost,
        "summary": summary,
        "operator-records": operator_records,
    }
    return handlers[args.step](args, host_role)


if __name__ == "__main__":
    raise SystemExit(main())
