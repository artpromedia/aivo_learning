"""CC-30 — the operator entry point refuses real execution here and says why."""

from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

ML_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ML_ROOT / "scripts"))
REPO_ROOT = ML_ROOT.parent
SFT_CONFIG = ML_ROOT / "configs" / "sft" / "aivo-ali-pedagogy-v0.1.json"
RUN_CONFIG = ML_ROOT / "configs" / "adapter-runs" / "aivo-ali-pedagogy-v0.1.run.json"
CC02 = (
    REPO_ROOT / "docs" / "aivo-model-program" / "evidence" / "cc-02" / "qualification-summary.json"
)


def _cli(*args: str, env: dict[str, str] | None = None) -> tuple[int, dict]:
    proc = subprocess.run(  # our own script, fixed argv
        [sys.executable, str(ML_ROOT / "scripts" / "train_qlora.py"), *args],
        capture_output=True,
        text=True,
        cwd=str(ML_ROOT),
        env=env,
        check=False,
        timeout=300,
    )
    assert proc.stdout, proc.stderr
    return proc.returncode, json.loads(proc.stdout)


def _env(monkeypatch=None) -> dict[str, str]:
    import os

    env = {k: v for k, v in os.environ.items() if not k.startswith("AIVO_TRAINING_RECEIPT_KEY_V")}
    env.pop("AIVO_RUNTIME_IMAGE_DIGEST", None)
    # These tests pin what the CLI reports on a gateless rehearsal host (gpu
    # BLOCKED_REAL_ENV, cudaAvailable False, a real run that can only end
    # blocked). The qualification Pod runs this suite beside a real A100, so
    # the child must not see it — hidden per subprocess, not suite-wide.
    env["CUDA_VISIBLE_DEVICES"] = ""
    return env


def test_run_config_declares_every_pin_with_null_digests_where_unresolved():
    from aivo_ml.training.preflight import PIN_FIELDS, RunPins

    run_config = json.loads(RUN_CONFIG.read_text())
    assert run_config["status"] == "BLOCKED_REAL_ENV"
    assert set(run_config["pins"]) == set(PIN_FIELDS)
    for name, entry in run_config["pins"].items():
        assert {"value", "status", "resolvedBy"} <= set(entry), name
        assert entry["status"] in ("PASS", "HOLD", "BLOCKED_REAL_ENV")
        if entry["value"] is None:
            assert entry["status"] in ("HOLD", "BLOCKED_REAL_ENV"), name
    pins = RunPins.from_dict({k: v["value"] for k, v in run_config["pins"].items()})
    assert pins.shape_issues() == []
    # resolved by the signed CC-28/29/03 artifacts and the 2026-09-11 Pod preflight;
    # only the commit extracted on the Pod remains, read at run time
    unresolved = set(pins.unresolved())
    assert unresolved == {"codeSha"}
    assert run_config["pins"]["codeSha"]["status"] == "BLOCKED_REAL_ENV"
    assert pins.cuda_version == "12.8" and pins.torch_version == "2.8.0+cu128"
    assert not (
        {"baseSnapshotDigest", "datasetReleaseId", "containerDigest", "tokenizerDigest"}
        & unresolved
    )
    assert run_config["adapterPolicy"]["mergeIntoBase"] is False
    assert run_config["adapterPolicy"]["promotionCeiling"] == "offline"
    assert run_config["adapterPolicy"]["perEntityDimensionsAllowed"] is False


def test_legacy_dry_run_shape_is_unchanged():
    code, receipt = _cli("--config", str(SFT_CONFIG), "--allow-unsigned", env=_env())
    assert code == 1 and receipt["status"] == "dry_run"
    assert "preflight" not in receipt and "planDigest" not in receipt
    # the issue list the local-rehearsal dry run produces for this command: the
    # config now names its architecture family (qwen2, matching the approved
    # snapshot), so the only module note is the unverified-without-a-model one;
    # the Pod driver regenerates its own record with richer inputs
    # (--snapshot-doc, --dataset-receipt) and this legacy shape must not move with it
    assert receipt["issues"] == [
        "dataset-not-released:None: training requires a dataset that passed every release gate",
        "dataset-receipt-unsigned",
        "invalid:baseWeightsDigest",
        "invalid:datasetManifestDigest",
        "target-modules-unverified: no loaded model to inspect — a real run must verify "
        "against named_modules()",
    ]


def test_hyperparameters_pin_is_the_digest_of_the_resolved_config():
    """The pin the release authority is signed over must equal QLoRAConfig.digest()
    of the config resolved from the approved snapshot and released dataset."""
    import argparse

    import train_qlora

    approvals = REPO_ROOT / "ml" / "approvals" / "qwen2.5-7b-instruct"
    release = REPO_ROOT / "ml" / "distill" / "releases" / "aivo-educore-sft-distill-0.2.2"
    args = argparse.Namespace(
        config=str(SFT_CONFIG),
        snapshot="/workspace/snapshots/qwen2.5-7b-instruct/a09a35458c702b33eeacc393d103063234e8bc28",
        snapshot_doc=str(approvals / "00-snapshot.json"),
        dataset_receipt=str(release / "bundle" / "datasetReceipt.json"),
        architecture_family=None,
        dataset_manifest_digest=None,
        output_dir=None,
    )
    config, _ = train_qlora.build_config(args)
    pinned = json.loads(RUN_CONFIG.read_text())["pins"]["hyperparametersDigest"]["value"]
    assert config.architecture_family == "qwen2"
    assert config.digest() == pinned


def test_dry_run_with_the_run_config_writes_an_honest_preflight_report(tmp_path):
    out = tmp_path / "preflight-dry-run.json"
    code, receipt = _cli(
        "--config",
        str(SFT_CONFIG),
        "--run-config",
        str(RUN_CONFIG),
        "--pod-qualification",
        str(CC02),
        "--preflight-out",
        str(out),
        "--allow-unsigned",
        env=_env(),
    )
    assert code == 1 and receipt["status"] == "dry_run"
    report = json.loads(out.read_text())
    assert report["kind"] == "adapter-preflight-report/1"
    assert report["mayExecute"] is False and report["status"] in (
        "BLOCKED_REAL_ENV",
        "HOLD",
        "FAIL",
    )
    statuses = {c["check"]: c["status"] for c in report["checks"]}
    reasons = {c["check"]: c["reasons"] for c in report["checks"]}
    if report["status"] == "FAIL":
        # the contradictions a rehearsal host can produce, and nothing else: the
        # torch/cuda pins name the pinned CUDA image (this host is not the
        # container), and without the approved snapshot / released dataset the
        # config is unresolved so its digest cannot be the frozen hyperparameters pin
        failing = {c for c, s in statuses.items() if s == "FAIL"}
        assert failing <= {"runtime-stack", "hyperparameters"}, failing
        assert any(
            r.startswith(("dependency-version-drift:", "torch-version-drift:"))
            for r in reasons["runtime-stack"]
        )
        if "hyperparameters" in failing:
            assert any(
                r.startswith("hyperparameters-digest-drift:") for r in reasons["hyperparameters"]
            )
    assert statuses["gpu"] == "BLOCKED_REAL_ENV"
    assert statuses["pod-qualification"] == "BLOCKED_REAL_ENV"
    assert statuses["dataset-release"] == "HOLD"
    assert statuses["base-snapshot"] == "HOLD"
    assert statuses["release-authority"] == "HOLD"
    assert report["environment"]["cudaAvailable"] is False
    assert (
        receipt["preflightMayExecute"] is False and receipt["preflightDigest"] == report["digest"]
    )
    assert any(i.startswith("preflight:gpu:no-cuda-device") for i in receipt["issues"])
    assert receipt["signature"] is None  # no key here: an unsigned receipt is not evidence


def test_execute_is_refused_here_and_writes_nothing(tmp_path):
    out_dir = tmp_path / "adapters"
    code, receipt = _cli(
        "--config",
        str(SFT_CONFIG),
        "--run-config",
        str(RUN_CONFIG),
        "--pod-qualification",
        str(CC02),
        "--output-dir",
        str(out_dir),
        "--execute",
        "--release-authority",
        "--allow-unsigned",
        env=_env(),
    )
    assert code == 1 and receipt["status"] == "refused"
    assert any(i.startswith("preflight:") for i in receipt["issues"])
    assert receipt["adapterDigest"] is None
    assert not out_dir.exists()
    # and without the run config a real run can only end blocked (no GPU) — never completed
    code, receipt = _cli(
        "--config",
        str(SFT_CONFIG),
        "--execute",
        "--release-authority",
        "--allow-unsigned",
        env=_env(),
    )
    assert receipt["status"] in ("refused", "blocked_real_env") and code in (1, 2)


def test_toy_run_proof_generator_is_committed_and_regenerates_the_evidence(tmp_path):
    """Reviewer P2: the evidence generator must be in the repository so a
    certifier can regenerate ``toy-cpu-run-proof.json``."""
    import os
    import subprocess

    out = tmp_path / "toy-cpu-run-proof.json"
    env = {
        **os.environ,
        "AIVO_TRAINING_RECEIPT_KEY_V1": "a-real-looking-key-that-must-not-sign",
        # a CPU toy-run proof: the generator must not see the Pod's A100
        "CUDA_VISIBLE_DEVICES": "",
    }
    proc = subprocess.run(  # our own script, fixed argv
        [sys.executable, str(ML_ROOT / "scripts" / "cc30_toy_run_proof.py"), "--out", str(out)],
        capture_output=True,
        text=True,
        cwd=str(ML_ROOT),
        env=env,
        check=False,
        timeout=600,
    )
    assert proc.returncode == 0, proc.stderr[-2000:]
    proof = json.loads(out.read_text())
    from cc30_toy_run_proof import TOP_LEVEL_KEYS

    assert set(proof) == set(TOP_LEVEL_KEYS)
    assert proof["status"] == "BLOCKED_REAL_ENV"
    assert proof["completedRun"]["status"] == "completed"
    assert proof["completedRun"]["frozenWeightsUnchanged"] is True
    assert proof["reproducibility"]["compareRunsSameSeed"] == []
    assert proof["interruptionAndResume"]["maxLossDeltaVsUninterrupted"] == 0.0
    assert proof["bf16BaseWithUint8Storage"]["status"] == "completed"
    assert set(proof["bf16BaseWithUint8Storage"]["frozenParameterDtypes"]) == {
        "torch.bfloat16",
        "torch.uint8",
    }
    assert proof["gradientAccumulation"]["optimizerStepsCompleted"] == 4
    assert proof["gradientAccumulation"]["microBatchesConsumed"] == 8
    assert proof["gradientAccumulation"]["compareRunsSameSeed"] == []
    assert set(proof["stopConditions"]) == {
        "contamination_discovered",
        "rights_revoked",
        "spend_ceiling",
        "oom",
        "nan_inf",
        "divergence",
        "quality_collapse",
    }
    assert proof["fullAutomatedSuiteAfterCandidate"]["qualification"] == "HOLD"
    assert proof["immutableUpload"]["realObjectStore"]["status"] == "BLOCKED_REAL_ENV"
    text = out.read_text()
    assert "a-real-looking-key-that-must-not-sign" not in text
    # evidence hygiene: no host path of any kind (nothing in the proof needs redaction)
    import tempfile

    for prefix in (str(tmp_path), tempfile.gettempdir() + "/", str(Path.home()) + "/"):
        assert prefix not in text, prefix
