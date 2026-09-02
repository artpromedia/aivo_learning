"""CC-10 — the Pod startup gate refuses tampered / unapproved / extra weights.

Runs the real ``ml/runtime/startup_validation.py`` against a real
Prompt-02 acquisition (tiny synthetic safetensors). No GPU, no network,
no credentials: the probes that need a live runtime are injected as
passing fakes so that the ONLY reason readiness is withheld is the
planted weight defect (plus, honestly, offline_load when transformers is
not installed here — asserted explicitly, never assumed).
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np
import pytest
from safetensors.numpy import save_file

REPO_ROOT = Path(__file__).resolve().parents[2]
if str(REPO_ROOT / "ml" / "runtime") not in sys.path:
    sys.path.insert(0, str(REPO_ROOT / "ml" / "runtime"))

import startup_validation  # noqa: E402

from aivo_ml.acquisition import (  # noqa: E402
    AcquisitionPolicy,
    LocalDirProvider,
    acquire,
    apply_approval,
)
from aivo_ml.acquisition.approvals import APPROVAL_STATES, ApprovalRecord  # noqa: E402
from aivo_ml.acquisition.cache import thaw_snapshot  # noqa: E402
from aivo_ml.receipts import keyring_from_env  # noqa: E402

DIGEST_B = "sha256:" + "b" * 64
KEY_ENV = {"AIVO_TRAINING_RECEIPT_KEY_V1": "test-key-cc10-startup"}
REVIEW_KINDS = {
    "security_reviewed": "security",
    "license_reviewed": "legal",
    "benchmark_qualified": "educational",
    "approved_for_adaptation": "release",
}
WEIGHT_STEPS = ("model_snapshot_hashes", "safetensors")
INJECTED = {
    "smoke_runner": lambda name: ("pass", f"{name} ok"),
    "egress_probe": lambda: ("pass", "hosted providers unreachable"),
    "public_access_probe": lambda: ("pass", "public port refused"),
    "receipt_signer": lambda payload: {**payload, "signature": {"alg": "test"}},
}


@pytest.fixture(autouse=True)
def _signing_key(monkeypatch):
    for name, value in KEY_ENV.items():
        monkeypatch.setenv(name, value)


def _snapshot(tmp_path: Path):
    rev = "e" * 40
    repo = tmp_path / "repos" / "Acme" / "Tiny" / rev
    repo.mkdir(parents=True)
    (repo / "config.json").write_text(json.dumps({"model_type": "tiny", "hidden_size": 8}))
    (repo / "tokenizer_config.json").write_text(
        json.dumps({"tokenizer_class": "PreTrainedTokenizerFast"})
    )
    (repo / "tokenizer.json").write_text(json.dumps({"version": "1.0"}))
    (repo / "README.md").write_text("# synthetic\n")
    (repo / "LICENSE.txt").write_text("synthetic license\n")
    save_file({"w": np.zeros((2, 2), dtype=np.float32)}, str(repo / "model.safetensors"))
    snapshot, _ = acquire(
        {"candidateId": "cand-cc10", "provider": "huggingface", "modelRef": "hf:Acme/Tiny"},
        LocalDirProvider(tmp_path / "repos"),
        AcquisitionPolicy(),
        tmp_path / "cache",
        revision=rev,
    )
    return tmp_path / "cache/models/huggingface/Acme/Tiny" / rev, snapshot


def _approved_document(
    tmp_path: Path, snapshot: dict, up_to: str = "approved_for_adaptation"
) -> Path:
    doc = snapshot
    for state in APPROVAL_STATES[1:]:
        record = ApprovalRecord(
            snapshot_id=doc["snapshotId"],
            weights_digest=doc["weightsDigest"],
            from_state=doc["approvalState"],
            to_state=state,
            review_kind=REVIEW_KINDS[state],
            reviewer="dr.reviewer",
            decided_at="2026-08-28T12:00:00Z",
            rationale="synthetic test decision",
        )
        record.sign(keyring_from_env())
        doc = apply_approval(doc, record)
        if state == up_to:
            break
    path = tmp_path / "approval" / "snapshot.approved.json"
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(doc, indent=2, sort_keys=True))
    return path


def _inputs(snap_dir: Path, snapshot: dict, doc_path: Path | None, **overrides):
    kwargs = {
        "deployment_id": "dep-cc10",
        "replica_name": "aivo-ali-inference-a",
        "snapshot_dir": str(snap_dir),
        "expected_weights_digest": snapshot["weightsDigest"],
        "expected_image_digest": DIGEST_B,
        "served_model_name": "aivo-educore",
        "expected_manifest_digest": snapshot["fileManifestDigest"],
        "snapshot_document_path": str(doc_path) if doc_path else "",
    }
    kwargs.update(overrides)
    return startup_validation.StartupInputs(**kwargs)


def _run(snap_dir, snapshot, doc_path, **overrides):
    return startup_validation.validate_startup(
        _inputs(snap_dir, snapshot, doc_path, **overrides),
        env={"AIVO_RUNTIME_IMAGE_DIGEST": DIGEST_B, **KEY_ENV},
        **INJECTED,
    )


def _weight_blockers(report) -> list[str]:
    return [b for b in report.blockers() if b.split(":", 1)[0] in WEIGHT_STEPS]


def _step(report, name):
    return next(s for s in report.steps if s.name == name)


# ── Baseline: the clean, approved snapshot passes BOTH weight steps ───


def test_clean_approved_snapshot_passes_the_weight_steps(tmp_path):
    snap_dir, snapshot = _snapshot(tmp_path)
    report = _run(snap_dir, snapshot, _approved_document(tmp_path, snapshot))
    assert _step(report, "model_snapshot_hashes").result == "pass"
    safetensors_step = _step(report, "safetensors")
    assert safetensors_step.result == "pass", safetensors_step.detail
    assert "approval=approved_for_adaptation" in safetensors_step.detail
    assert _weight_blockers(report) == []
    assert report.receipt is not None
    assert report.receipt["manifestDigest"] == snapshot["fileManifestDigest"]
    assert report.receipt["approvalState"] == "approved_for_adaptation"
    assert len(report.steps) == len(startup_validation.STEP_NAMES)
    # Honest about the environment: without transformers the offline load
    # is blocked_real_env and readiness stays withheld for THAT reason only.
    offline = _step(report, "offline_load")
    if offline.result == "pass":
        assert report.ready
    else:
        assert not report.ready
        assert all(b.startswith(("offline_load", "tokenizer_processor")) for b in report.blockers())


# ── Tamper: a single flipped byte withholds readiness ─────────────────


def test_one_byte_flip_withholds_readiness(tmp_path):
    snap_dir, snapshot = _snapshot(tmp_path)
    doc_path = _approved_document(tmp_path, snapshot)
    thaw_snapshot(snap_dir)
    path = snap_dir / "model.safetensors"
    raw = bytearray(path.read_bytes())
    raw[-1] ^= 0x01
    path.write_bytes(bytes(raw))
    report = _run(snap_dir, snapshot, doc_path)
    assert not report.ready
    blockers = _weight_blockers(report)
    assert any(
        b.startswith("model_snapshot_hashes:fail:") and "sha256-mismatch" in b for b in blockers
    )
    assert any(b.startswith("safetensors:fail:") and "sha256-mismatch" in b for b in blockers)
    assert report.receipt is not None and report.receipt["steps"]


# ── Unapproved: bytes are pristine, approval is not ───────────────────


@pytest.mark.parametrize("up_to", ["security_reviewed", "benchmark_qualified"])
def test_partially_approved_snapshot_withholds_readiness(tmp_path, up_to):
    snap_dir, snapshot = _snapshot(tmp_path)
    report = _run(snap_dir, snapshot, _approved_document(tmp_path, snapshot, up_to=up_to))
    assert not report.ready
    assert _step(report, "model_snapshot_hashes").result == "pass"  # bytes are fine…
    step = _step(report, "safetensors")  # …approval is not
    assert step.result == "fail"
    assert f"approval-insufficient:{up_to}<approved_for_adaptation" in step.detail


def test_missing_approval_document_is_a_fail_not_a_blocked_step(tmp_path):
    snap_dir, snapshot = _snapshot(tmp_path)
    report = _run(snap_dir, snapshot, None)
    step = _step(report, "safetensors")
    assert step.result == "fail"
    assert "approval-missing" in step.detail
    assert not report.ready


def test_unreadable_approval_document_fails_closed(tmp_path):
    snap_dir, snapshot = _snapshot(tmp_path)
    bogus = tmp_path / "bogus.json"
    bogus.write_text("{not json")
    step = _step(_run(snap_dir, snapshot, bogus), "safetensors")
    assert step.result == "fail"
    assert "snapshot-document:json-invalid" in step.detail


def test_approval_for_other_bytes_withholds_readiness(tmp_path):
    snap_dir, snapshot = _snapshot(tmp_path)
    other = _approved_document(tmp_path, {**snapshot, "weightsDigest": "sha256:" + "9" * 64})
    step = _step(_run(snap_dir, snapshot, other), "safetensors")
    assert step.result == "fail"
    assert "approval bound to different bytes" in step.detail


def test_forged_approval_state_without_signed_chain_withholds_readiness(tmp_path):
    snap_dir, snapshot = _snapshot(tmp_path)
    forged = tmp_path / "forged.json"
    forged.write_text(json.dumps({**snapshot, "approvalState": "approved_for_adaptation"}))
    step = _step(_run(snap_dir, snapshot, forged), "safetensors")
    assert step.result == "fail"
    assert "approval-chain-does-not-reach-state" in step.detail


def test_approval_signed_with_unknown_key_withholds_readiness(tmp_path):
    snap_dir, snapshot = _snapshot(tmp_path)
    doc_path = _approved_document(tmp_path, snapshot)
    report = startup_validation.validate_startup(
        _inputs(snap_dir, snapshot, doc_path),
        env={
            "AIVO_RUNTIME_IMAGE_DIGEST": DIGEST_B,
            "AIVO_TRAINING_RECEIPT_KEY_V1": "rotated-elsewhere",
        },
        **INJECTED,
    )
    step = _step(report, "safetensors")
    assert step.result == "fail"
    assert "signature-mismatch" in step.detail or "unknown-key-version" in step.detail


# ── Extra files: the accepted set is closed ───────────────────────────


@pytest.mark.parametrize(
    "name", ["pytorch_model.bin", "modeling_custom.py", "extra.safetensors", "model.pt"]
)
def test_planted_extra_file_withholds_readiness(tmp_path, name):
    snap_dir, snapshot = _snapshot(tmp_path)
    doc_path = _approved_document(tmp_path, snapshot)
    thaw_snapshot(snap_dir)
    (snap_dir / name).write_bytes(b"planted")
    report = _run(snap_dir, snapshot, doc_path)
    assert not report.ready
    blockers = _weight_blockers(report)
    assert any(f"unmanifested-file:{name}" in b for b in blockers)
    assert any(
        f"unexpected-file:{name}" in b or f"unmanifested-file:{name}" in b
        for b in blockers
        if b.startswith("safetensors:")
    )


def test_manifest_digest_pin_mismatch_withholds_readiness(tmp_path):
    snap_dir, snapshot = _snapshot(tmp_path)
    doc_path = _approved_document(tmp_path, snapshot)
    report = _run(snap_dir, snapshot, doc_path, expected_manifest_digest="sha256:" + "0" * 64)
    assert not report.ready
    hashes = _step(report, "model_snapshot_hashes")
    assert hashes.result == "fail" and "manifest-digest-mismatch" in hashes.detail


def test_custom_code_in_config_withholds_readiness(tmp_path):
    snap_dir, snapshot = _snapshot(tmp_path)
    doc_path = _approved_document(tmp_path, snapshot)
    thaw_snapshot(snap_dir)
    (snap_dir / "config.json").write_text(
        json.dumps({"model_type": "tiny", "trust_remote_code": True})
    )
    step = _step(_run(snap_dir, snapshot, doc_path), "safetensors")
    assert step.result == "fail"
    assert "trust-remote-code-required" in step.detail or "sha256-mismatch" in step.detail


# ── CLI: non-zero exit blocks readiness ───────────────────────────────


def test_cli_exits_nonzero_on_tamper_and_accepts_new_flags(tmp_path, capsys, monkeypatch):
    snap_dir, snapshot = _snapshot(tmp_path)
    doc_path = _approved_document(tmp_path, snapshot)
    monkeypatch.setenv("AIVO_RUNTIME_IMAGE_DIGEST", DIGEST_B)
    thaw_snapshot(snap_dir)
    (snap_dir / "extra.bin").write_bytes(b"planted")
    rc = startup_validation.main(
        [
            "--deployment-id",
            "dep-cc10",
            "--replica",
            "a",
            "--snapshot-dir",
            str(snap_dir),
            "--weights-digest",
            snapshot["weightsDigest"],
            "--image-digest",
            DIGEST_B,
            "--served-model-name",
            "m",
            "--manifest-digest",
            snapshot["fileManifestDigest"],
            "--snapshot-document",
            str(doc_path),
            "--required-approval-state",
            "approved_for_adaptation",
        ]
    )
    assert rc == 1
    out = json.loads(capsys.readouterr().out)
    assert out["ready"] is False
    assert any("extra.bin" in b for b in out["blockers"])
    assert out["receipt"]["requiredApprovalState"] == "approved_for_adaptation"
