"""CLI proof: build_sft_corpus.py and the review_queue.py SFT commands (CC-27).

Runs the real scripts as subprocesses against a temporary output directory
and a temporary attestation-signature path, so nothing under the repository
is modified. Signing keys are test-only environment values; every ambient
``AIVO_TRAINING_RECEIPT_KEY_V<N>`` / ``AIVO_EVALUATION_FINGERPRINT_KEY_V<N>``
is scrubbed from the subprocess environment first.
"""

from __future__ import annotations

import json
import os
import subprocess
import sys
from pathlib import Path

import pytest

from aivo_ml.evals.fingerprints import FingerprintIndex, FingerprintKey

ML_DIR = Path(__file__).resolve().parents[1]
BUILD = ML_DIR / "scripts" / "build_sft_corpus.py"
REVIEW = ML_DIR / "scripts" / "review_queue.py"
HELDOUT = ML_DIR / "tests" / "fixtures" / "eval-assets" / "heldout-documents.jsonl"
FINGERPRINT_KEY_ENV = "AIVO_EVALUATION_FINGERPRINT_KEY_V1"
FINGERPRINT_KEY = "test-fingerprint-key-0123456789abcdef0123456789"


def run(*args: str, env: dict[str, str] | None = None) -> subprocess.CompletedProcess[str]:
    merged = {**os.environ, "PYTHONPATH": str(ML_DIR / "src")}
    for name in list(merged):
        if name.startswith(("AIVO_TRAINING_RECEIPT_KEY_V", "AIVO_EVALUATION_FINGERPRINT_KEY_V")):
            merged.pop(name)
    if env:
        merged.update(env)
    return subprocess.run(
        [sys.executable, *args], capture_output=True, text=True, env=merged, cwd=ML_DIR, check=False
    )


@pytest.fixture(scope="module")
def built(tmp_path_factory):
    out = tmp_path_factory.mktemp("sft-out")
    sig = out / "owner-attestation.signatures.jsonl"
    proc = run(str(BUILD), "build", "--out", str(out), "--signatures", str(sig))
    assert proc.returncode == 0, proc.stdout + proc.stderr
    return out, sig, proc.stdout


def test_build_writes_an_honest_pending_manifest(built):
    out, _, stdout = built
    manifest = json.loads((out / "aivo-pedagogy-sft.manifest.json").read_text())
    assert manifest["status"] == "built-pending-review"
    blockers = manifest["releaseBlockers"]
    assert any(b.startswith("rights-basis:awaiting_human_attestation") for b in blockers)
    assert any(b.startswith("unreviewed-items:") for b in blockers)
    assert "contamination-firewall:BLOCKED_REAL_ENV:no-fingerprint-index" in blockers
    contamination = manifest["reports"]["contamination"]
    assert contamination["status"] == "clean" and contamination["ngramStatus"] == "scanned"
    assert contamination["firewallStatus"] == "BLOCKED_REAL_ENV"
    assert "--fingerprint-index" in contamination["operatorCommand"]
    assert contamination["evalItemsSource"]["scope"] == "fixture"
    assert contamination["evalItemsSource"]["count"] == 12
    assert not contamination["evalItemsSource"]["path"].startswith("/")
    assert "firewall=BLOCKED_REAL_ENV" in stdout and "n-gram scanned over fixture" in stdout
    assert manifest["reports"]["toolVerification"]["status"] == "clean"
    assert manifest["reports"]["toolVerification"]["recomputed"] >= 40
    assert manifest["counts"]["approved"] == 0 and manifest["counts"]["verified"] >= 1400
    assert manifest["teacherModelPath"]["status"] == "BLOCKED_REAL_ENV"
    assert manifest["teacherModelPath"]["clientConfigured"] is False
    assert (out / "aivo-pedagogy-sft.verified.jsonl").exists()
    assert not (out / "aivo-pedagogy-sft.release-candidate.jsonl").exists()
    assert (out / "coverage-report.json").exists() and (out / "verification-report.json").exists()
    assert "status=built-pending-review" in stdout


def test_build_refuses_a_missing_eval_items_file(tmp_path):
    out = tmp_path / "no-eval-out"
    proc = run(
        str(BUILD),
        "build",
        "--out",
        str(out),
        "--eval-items",
        str(tmp_path / "missing.jsonl"),
        "--signatures",
        str(out / "sig.jsonl"),
    )
    assert proc.returncode == 1 and "REFUSED" in proc.stdout, proc.stdout + proc.stderr
    assert not (out / "aivo-pedagogy-sft.manifest.json").exists()


def _write_keyed_index(path: Path) -> None:
    rows = [json.loads(line) for line in HELDOUT.read_text().splitlines() if line.strip()]
    key = FingerprintKey(FINGERPRINT_KEY_ENV, FINGERPRINT_KEY.encode("utf-8"))
    index = FingerprintIndex.from_items(
        [(r["id"], r["text"]) for r in rows], source_family="aivo-private-holdouts", key=key
    )
    path.write_text(json.dumps(index.to_dict()) + "\n")


def test_build_with_a_fingerprint_index_needs_its_key_and_then_reports_the_firewall_as_scanned(
    tmp_path,
):
    """A serialised CC-22 index is keyed: without AIVO_EVALUATION_FINGERPRINT_KEY_V<N>
    the build refuses (never scans half-keyed); with it the manifest records the
    firewall pass as scanned and the corresponding blocker is gone. The index
    here is built from the FIXTURE held-out documents — this proves the
    operator path, not the real private evaluations."""
    index_path = tmp_path / "fingerprints.json"
    _write_keyed_index(index_path)
    out = tmp_path / "fw-out"
    sealed = run(
        str(BUILD),
        "build",
        "--out",
        str(out),
        "--fingerprint-index",
        str(index_path),
        "--signatures",
        str(out / "sig.jsonl"),
    )
    assert sealed.returncode == 1 and "REFUSED" in sealed.stdout, sealed.stdout + sealed.stderr
    assert "BLOCKED_REAL_ENV" in sealed.stdout
    assert not (out / "aivo-pedagogy-sft.manifest.json").exists()
    keyed = run(
        str(BUILD),
        "build",
        "--out",
        str(out),
        "--fingerprint-index",
        str(index_path),
        "--signatures",
        str(out / "sig.jsonl"),
        env={FINGERPRINT_KEY_ENV: FINGERPRINT_KEY},
    )
    assert keyed.returncode == 0, keyed.stdout + keyed.stderr
    manifest = json.loads((out / "aivo-pedagogy-sft.manifest.json").read_text())
    contamination = manifest["reports"]["contamination"]
    assert contamination["firewallStatus"] == "scanned" and contamination["status"] == "clean"
    assert contamination["operatorCommand"] is None
    assert "12 fingerprint(s)" in contamination["firewallDetail"]
    assert not any(b.startswith("contamination-") for b in manifest["releaseBlockers"])
    assert "firewall=scanned" in keyed.stdout
    assert manifest["status"] == "built-pending-review", "still no attestation / review"


def test_build_records_the_teacher_selector_refusal_instead_of_crashing(tmp_path):
    """AIVO_SFT_TEACHER_CLIENT set with no governed client injected: the build
    completes (exit 0) and the manifest records the exact blockers."""
    out = tmp_path / "teacher-out"
    proc = run(
        str(BUILD),
        "build",
        "--out",
        str(out),
        "--signatures",
        str(out / "sig.jsonl"),
        env={"AIVO_SFT_TEACHER_CLIENT": "vendor-x"},
    )
    assert proc.returncode == 0, proc.stdout + proc.stderr
    manifest = json.loads((out / "aivo-pedagogy-sft.manifest.json").read_text())
    teacher = manifest["teacherModelPath"]
    assert teacher["status"] == "BLOCKED_REAL_ENV" and teacher["clientConfigured"] is False
    assert any(
        "client-selector-set-but-no-client-injected:vendor-x" in b for b in teacher["blockers"]
    )
    assert manifest["status"] == "built-pending-review"


def test_build_refuses_when_a_release_candidate_is_required(built):
    out, sig, _ = built
    proc = run(
        str(BUILD),
        "build",
        "--out",
        str(out),
        "--signatures",
        str(sig),
        "--require-release-candidate",
    )
    assert proc.returncode == 1
    assert "REFUSING" in proc.stdout


def test_attest_refuses_without_a_signing_key_and_records_with_one(built):
    out, sig, _ = built
    proc = run(
        str(BUILD),
        "attest",
        "--attested-by",
        "rights-owner: test",
        "--statement",
        "test",
        "--signatures",
        str(sig),
    )
    assert proc.returncode == 1 and "REFUSED" in proc.stdout
    assert not sig.exists()
    proc = run(
        str(BUILD),
        "attest",
        "--attested-by",
        "rights-owner: test",
        "--statement",
        "test",
        "--signatures",
        str(sig),
        env={"AIVO_TRAINING_RECEIPT_KEY_V1": "test-cli-key"},
    )
    assert proc.returncode == 0 and "status now attested" in proc.stdout
    status = run(
        str(BUILD),
        "status",
        "--out",
        str(out),
        "--signatures",
        str(sig),
        env={"AIVO_TRAINING_RECEIPT_KEY_V1": "test-cli-key"},
    )
    assert "rights basis: attested" in status.stdout
    # A different key cannot verify the row: the basis is awaiting again.
    other = run(
        str(BUILD),
        "status",
        "--out",
        str(out),
        "--signatures",
        str(sig),
        env={"AIVO_TRAINING_RECEIPT_KEY_V1": "another-key"},
    )
    assert "rights basis: awaiting_human_attestation" in other.stdout


def test_bulk_approval_is_not_an_affordance_but_bulk_rejection_is(built):
    out, _, _ = built
    env = {"AIVO_TRAINING_RECEIPT_KEY_V1": "test-cli-key"}
    scratch = out / "scratch-ledger.jsonl"
    bulk = run(
        str(REVIEW),
        "sft-approve",
        "--out",
        str(out),
        "--ledger",
        str(scratch),
        "--all-pending",
        "--role",
        "educator",
        "--reviewer",
        "bulk-1",
        env=env,
    )
    assert bulk.returncode == 2 and "unrecognized arguments: --all-pending" in bulk.stderr
    assert not scratch.exists()
    listing = run(str(REVIEW), "sft-list", "--out", str(out), "--samples", "3")
    ids = [line.split()[0] for line in listing.stdout.splitlines() if line.startswith("  sft.")]
    assert len(ids) == 3
    id_args = [arg for ex_id in ids for arg in ("--example-id", ex_id)]
    over = run(
        str(REVIEW),
        "sft-approve",
        "--out",
        str(out),
        "--ledger",
        str(scratch),
        *id_args,
        "--max-batch",
        "2",
        "--role",
        "educator",
        "--reviewer",
        "r-9",
        env=env,
    )
    assert over.returncode == 1 and "REFUSED" in over.stdout and "max-batch" in over.stdout
    assert not scratch.exists()
    no_ids = run(
        str(REVIEW),
        "sft-approve",
        "--out",
        str(out),
        "--role",
        "educator",
        "--reviewer",
        "r-9",
        env=env,
    )
    assert no_ids.returncode == 1 and "REFUSED" in no_ids.stdout
    rejected = run(
        str(REVIEW),
        "sft-reject",
        "--out",
        str(out),
        "--ledger",
        str(scratch),
        "--all-pending",
        "--role",
        "child_safety_reviewer",
        "--reviewer",
        "r-8",
        "--notes",
        "batch hold",
        env=env,
    )
    assert rejected.returncode == 0, rejected.stdout + rejected.stderr
    rows = [json.loads(line) for line in scratch.read_text().splitlines() if line.strip()]
    assert len(rows) >= 1000 and all(r["decision"] == "rejected" for r in rows)


def test_review_queue_sft_commands_bind_signed_decisions_into_the_next_build(built):
    out, sig, _ = built
    listing = run(str(REVIEW), "sft-list", "--out", str(out), "--samples", "2")
    assert listing.returncode == 0 and "review states {'pending':" in listing.stdout
    first_id = next(
        line.split()[0] for line in listing.stdout.splitlines() if line.startswith("  sft.")
    )

    unsigned = run(
        str(REVIEW),
        "sft-approve",
        "--out",
        str(out),
        "--example-id",
        first_id,
        "--role",
        "educator",
        "--reviewer",
        "r-1",
    )
    assert unsigned.returncode == 1 and "REFUSED" in unsigned.stdout

    dev = run(
        str(REVIEW),
        "sft-approve",
        "--out",
        str(out),
        "--example-id",
        first_id,
        "--role",
        "educator",
        "--reviewer",
        "r-1",
        "--allow-unsigned-dev",
    )
    assert dev.returncode == 0
    rebuilt = run(str(BUILD), "build", "--out", str(out), "--signatures", str(sig))
    assert rebuilt.returncode == 0
    manifest = json.loads((out / "aivo-pedagogy-sft.manifest.json").read_text())
    assert manifest["counts"]["approved"] == 0, "unsigned rows are ignored by the build"
    assert manifest["reviewLedger"]["ignoredRows"] >= 1

    env = {"AIVO_TRAINING_RECEIPT_KEY_V1": "test-cli-key"}
    signed = run(
        str(REVIEW),
        "sft-approve",
        "--out",
        str(out),
        "--example-id",
        first_id,
        "--role",
        "curriculum_sme",
        "--reviewer",
        "r-2",
        "--notes",
        "checked",
        env=env,
    )
    assert signed.returncode == 0
    bad_role = run(
        str(REVIEW),
        "sft-reject",
        "--out",
        str(out),
        "--example-id",
        first_id,
        "--role",
        "automation",
        "--reviewer",
        "r-2",
        env=env,
    )
    assert bad_role.returncode == 1 and "reviewer-role-not-accepted" in bad_role.stdout
    rebuilt = run(str(BUILD), "build", "--out", str(out), "--signatures", str(sig), env=env)
    assert rebuilt.returncode == 0
    manifest = json.loads((out / "aivo-pedagogy-sft.manifest.json").read_text())
    assert manifest["counts"]["approved"] == 1
    assert manifest["counts"]["releaseCandidates"] == 1
    assert manifest["status"] == "built-pending-review"
    assert any(b.startswith("unreviewed-items:") for b in manifest["releaseBlockers"])
    candidate = (out / "aivo-pedagogy-sft.release-candidate.jsonl").read_text().splitlines()
    assert len(candidate) == 1
    item = json.loads(candidate[0])
    assert item["exampleId"] == first_id and item["reviewer"]["state"] == "approved"
    assert item["reviewer"]["role"] == "curriculum_sme" and item["reviewer"]["notes"] == "checked"
