"""CC-35 — ``ml/scripts/export_bundle.py`` end to end on a toy artifact:
build → verify → sync (local fake store) → restore → registration payload
(offline PASS; shadow refused for an engineering proof) → register
(BLOCKED_REAL_ENV without a workload identity). Exit codes are the
readiness vocabulary: 0 PASS, 1 FAIL, 2 BLOCKED_REAL_ENV.
"""

from __future__ import annotations

import json
import os
import subprocess
import sys
from pathlib import Path

import pytest

torch = pytest.importorskip("torch")

sys.path.insert(0, str(Path(__file__).resolve().parent / "fixtures"))

from bundle_testkit import VERSIONS, attribution_dir, make_completed_run  # noqa: E402

ML_ROOT = Path(__file__).resolve().parents[1]
SCRIPT = ML_ROOT / "scripts" / "export_bundle.py"
KEY_ENV = {"AIVO_TRAINING_RECEIPT_KEY_V1": "cc35-bundle-test-key"}


@pytest.fixture(scope="module")
def completed_run(tmp_path_factory):
    run_dir = tmp_path_factory.mktemp("run")
    receipt, config = make_completed_run(run_dir)
    return run_dir, receipt, config


def _run(*args: str, env: dict[str, str] | None = None) -> tuple[int, dict]:
    merged = {k: v for k, v in os.environ.items() if not k.startswith("AIVO_TRAINING_RECEIPT_KEY")}
    merged.update(env or {})
    proc = subprocess.run(
        [sys.executable, str(SCRIPT), *args],
        capture_output=True,
        text=True,
        timeout=600,
        env=merged,
        cwd=str(ML_ROOT),
        check=False,
    )
    assert proc.stdout.strip(), proc.stderr
    return proc.returncode, json.loads(proc.stdout)


@pytest.fixture()
def built(completed_run, tmp_path):
    run_dir, _, _ = completed_run
    versions = tmp_path / "versions.json"
    versions.write_text(json.dumps(VERSIONS))
    code, doc = _run(
        "build",
        "--run-dir",
        str(run_dir),
        "--out",
        str(tmp_path / "bundle"),
        "--mode",
        "engineering-proof",
        "--versions",
        str(versions),
        "--attribution-dir",
        str(attribution_dir(tmp_path)),
        "--report",
        str(tmp_path / "build.json"),
        env=KEY_ENV,
    )
    assert code == 0, doc
    assert doc["outcome"] == "completed" and doc["registrableStages"] == ["offline"]
    return tmp_path / "bundle", doc


def test_build_verify_sync_restore_and_registration_flow(built, tmp_path):
    root, build_doc = built
    digest = build_doc["bundleDigest"]
    assert build_doc["signingKeyHeld"] is True
    assert (tmp_path / "build.json").is_file()

    code, verify_doc = _run(
        "verify", "--bundle", str(root), "--expected-digest", digest, env=KEY_ENV
    )
    assert code == 2, verify_doc  # BLOCKED_REAL_ENV: only the vulnerability scan is missing here
    assert verify_doc["status"] == "BLOCKED_REAL_ENV" and verify_doc["issues"] == []
    assert "grype" in verify_doc["operatorCommand"]

    code, drift = _run(
        "verify", "--bundle", str(root), "--expected-digest", "sha256:" + "0" * 64, env=KEY_ENV
    )
    assert code == 1 and any(i.startswith("bundle-digest-drift") for i in drift["issues"])

    code, sync_doc = _run(
        "sync",
        "--bundle",
        str(root),
        "--cache-dir",
        str(tmp_path / "cache" / "entry"),
        "--local-store-root",
        str(tmp_path / "store"),
        "--locator-out",
        str(tmp_path / "bundle.locator.json"),
        env=KEY_ENV,
    )
    assert code == 2, sync_doc
    assert sync_doc["upload"]["status"] == "PASS"
    assert sync_doc["cacheSync"]["outcome"] == "blocked_real_env"
    assert sync_doc["cacheSync"]["postSyncVerification"]["issues"] == []
    assert sync_doc["cacheSync"]["postSyncVerification"]["bundleDigest"] == digest
    assert (tmp_path / "bundle.locator.json").is_file()

    # Restore the SAME bundle into a fresh entry from the store (prior-bundle path).
    code, restore_doc = _run(
        "restore",
        "--locator",
        str(tmp_path / "bundle.locator.json"),
        "--cache-dir",
        str(tmp_path / "cache" / "restored"),
        "--local-store-root",
        str(tmp_path / "store"),
        env=KEY_ENV,
    )
    assert code == 2 and restore_doc["cacheSync"]["outcome"] == "blocked_real_env"
    assert (tmp_path / "cache" / "restored" / "bundle.json").is_file()

    # Registration payload: offline is registrable; shadow is not (engineering proof).
    post_sync = tmp_path / "post-sync.json"
    post_sync.write_text(json.dumps(sync_doc["cacheSync"]["postSyncVerification"]))
    code, reg = _run(
        "registration",
        "--bundle",
        str(root),
        "--stage",
        "offline",
        "--gateway-route",
        "model-serving-svc:/v1/aivo-educore/invoke",
        "--activated-at",
        "2026-09-02T00:00:00Z",
        "--post-sync-verification",
        str(post_sync),
        "--out",
        str(tmp_path / "payload.json"),
        env=KEY_ENV,
    )
    assert code == 0, reg
    payload = reg["payload"]
    assert payload["stage"] == "offline" and payload["bundleDigest"] == digest
    assert payload["receipt"]["signature"]["alg"] == "hmac-sha256"
    assert payload["scorecard"]["dataOrigin"] == "synthetic"
    assert "canary" not in json.dumps(payload) and "production" not in json.dumps(payload)
    gates = {row["gate"]: row["status"] for row in reg["offlineGateEvidence"]}
    assert gates["bundle-verification-pre-upload"] == "BLOCKED_REAL_ENV"
    assert gates["bundle-verification-post-sync"] == "BLOCKED_REAL_ENV"
    assert gates["bundle-signature"] == "PASS"
    assert gates["vulnerability-scan"] == "BLOCKED_REAL_ENV"

    code, shadow = _run(
        "registration",
        "--bundle",
        str(root),
        "--stage",
        "shadow",
        "--gateway-route",
        "model-serving-svc:/v1/aivo-educore/invoke",
        env=KEY_ENV,
    )
    assert code == 1
    assert any(i.startswith("stage-not-registrable-for-bundle:shadow") for i in shadow["issues"])

    # register: no workload identity here → BLOCKED_REAL_ENV with the operator command.
    code, register = _run(
        "register",
        "--payload",
        str(tmp_path / "payload.json"),
        "--gateway-url",
        "https://model-serving.example.invalid/api/model-serving",
        env={k: v for k, v in os.environ.items() if k != "INTERNAL_SERVICE_TOKEN"},
    )
    assert code == 2 and register["outcome"] == "BLOCKED_REAL_ENV"
    assert "--token-file" in register["operatorCommand"]


def test_build_without_the_key_is_completed_but_unsigned_and_verify_fails_closed(
    completed_run, tmp_path
):
    run_dir, _, _ = completed_run
    code, doc = _run(
        "build",
        "--run-dir",
        str(run_dir),
        "--out",
        str(tmp_path / "b"),
        "--mode",
        "engineering-proof",
    )
    assert code == 0 and doc["signingKeyHeld"] is False
    assert "receipt:verification-key-unavailable" in doc["proofLimitations"]
    assert "AIVO_TRAINING_RECEIPT_KEY" in doc["operatorCommand"]
    code, verify_doc = _run("verify", "--bundle", str(tmp_path / "b"))
    assert code == 1 and any(i.startswith("bundle-unsigned") for i in verify_doc["issues"])


def test_qualification_build_on_a_toy_artifact_is_refused_with_every_reason(
    completed_run, tmp_path
):
    run_dir, _, _ = completed_run
    code, doc = _run(
        "build",
        "--run-dir",
        str(run_dir),
        "--out",
        str(tmp_path / "q"),
        "--mode",
        "qualification",
        env=KEY_ENV,
    )
    assert code == 1 and doc["outcome"] == "refused"
    assert any(i.startswith("scorecard-required") for i in doc["issues"])
    assert not (tmp_path / "q").exists()
    assert doc["exportReceipt"]["outcome"] == "refused"


def test_sync_against_the_real_store_without_credentials_is_blocked(built, tmp_path):
    root, _ = built
    env = dict(KEY_ENV)
    code, doc = _run(
        "sync",
        "--bundle",
        str(root),
        "--cache-dir",
        str(tmp_path / "c"),
        "--bucket",
        "aivo-model-artifacts",
        env=env,
    )
    assert code == 2 and doc["outcome"] == "BLOCKED_REAL_ENV"
    assert "AIVO_TRAINING_OBJECT_STORE_ACCESS_KEY" in doc["operatorCommand"]
    assert not (tmp_path / "c").exists()
