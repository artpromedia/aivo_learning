"""CC-29 — the approval ladder with separation of duties: distinct signed
reviewers per rung, no self-approval (tooling, acquiring operator, snapshot
signer), a terminal signed rejection, and the closure of every alternate
path (registry state, ladder recomputation, acquisition refusal). Synthetic
fixtures only; the committed ladders are inspected, never re-signed."""

from __future__ import annotations

import json
import os
import runpy
import shutil
import subprocess
import sys
from pathlib import Path

import numpy as np
import pytest
from safetensors.numpy import save_file

from aivo_ml.acquisition.approvals import (
    APPROVAL_STATES,
    REJECTED_STATE,
    ApprovalRecord,
    ApprovalRefused,
    apply_approval,
    apply_approval_governed,
    identity_digest,
    is_tool_identity,
    ladder_governance_issues,
    verify_ladder,
)
from aivo_ml.acquisition.candidate_registry import (
    benchmark_admission,
    load_registry,
    load_snapshot_document,
    training_admission,
)
from aivo_ml.acquisition.policy import AcquisitionPolicy
from aivo_ml.acquisition.providers import FetchFailed, LocalDirProvider
from aivo_ml.acquisition.service import AcquisitionRefused, acquire
from aivo_ml.receipts import keyring_from_env

ML_ROOT = Path(__file__).resolve().parents[1]
SCRIPT = ML_ROOT / "scripts" / "acquire_base_model.py"
REVISION = "c" * 40
KEY_ENV = {"AIVO_TRAINING_RECEIPT_KEY_V1": "test-key-cc29-ladder"}
KINDS = {
    "security_reviewed": "security",
    "license_reviewed": "legal",
    "benchmark_qualified": "educational",
    "approved_for_adaptation": "release",
}


@pytest.fixture(autouse=True)
def _signing_key(monkeypatch):
    for name, value in KEY_ENV.items():
        monkeypatch.setenv(name, value)


def make_repo(root: Path, org="Acme", name="Tiny", revision=REVISION) -> Path:
    repo = root / org / name / revision
    repo.mkdir(parents=True)
    (repo / "config.json").write_text(json.dumps({"model_type": "llama", "hidden_size": 4}))
    (repo / "tokenizer_config.json").write_text(
        json.dumps({"tokenizer_class": "LlamaTokenizerFast"})
    )
    (repo / "tokenizer.json").write_text(json.dumps({"version": "1.0"}))
    (repo / "README.md").write_text("---\nlicense: apache-2.0\n---\n# tiny\n")
    (repo / "LICENSE").write_text("Apache License 2.0 (synthetic)\n")
    save_file({"w": np.zeros((2, 2), dtype=np.float32)}, str(repo / "model.safetensors"))
    return repo


def registry_record(**overrides):
    record = {
        "specVersion": 2,
        "candidateSlug": "tiny",
        "modelRef": "hf:Acme/Tiny",
        "provider": "huggingface",
        "revision": REVISION,
        "displayName": "Tiny",
        "architectureFamily": "llama",
        "modelType": "dense_causal_lm",
        "trainingStage": "base",
        "evaluationTrack": "base_bakeoff",
        "parameterCountM": None,
        "contextLength": None,
        "tokenizerRef": None,
        "licenseIdentifier": "unverified",
        "approvalState": "metadata_unverified",
        "metadataVerified": False,
        "revisionProvenance": {"resolvedFrom": "https://huggingface.co/api/models/Acme/Tiny"},
        "architectureFamilyProvenance": {
            "declaredModelType": "llama",
            "architectures": ["LlamaForCausalLM"],
        },
    }
    record.update(overrides)
    return record


def acquire_tiny(tmp_path: Path, operator: str | None = None, registry_record_doc=None):
    make_repo(tmp_path / "repos")
    snapshot, _ = acquire(
        {"candidateSlug": "tiny", "provider": "huggingface", "modelRef": "hf:Acme/Tiny"},
        LocalDirProvider(tmp_path / "repos"),
        AcquisitionPolicy(),
        tmp_path / "cache",
        revision=REVISION,
        operator=operator,
        registry_record=registry_record_doc,
    )
    return snapshot


def signed(snapshot, to_state, kind, reviewer, from_state=None):
    record = ApprovalRecord(
        snapshot_id=snapshot["snapshotId"],
        weights_digest=snapshot["weightsDigest"],
        from_state=from_state or snapshot["approvalState"],
        to_state=to_state,
        review_kind=kind,
        reviewer=reviewer,
        decided_at="2026-09-02T00:00:00Z",
        rationale="synthetic decision",
    )
    record.sign(keyring_from_env())
    return record


def climb(snapshot, reviewers, up_to="approved_for_adaptation"):
    doc = snapshot
    for state, reviewer in zip(APPROVAL_STATES[1:], reviewers, strict=False):
        doc = apply_approval_governed(doc, signed(doc, state, KINDS[state], reviewer))
        if state == up_to:
            break
    return doc


# ── Separation of duties ──────────────────────────────────────────────


def test_four_distinct_reviewers_climb_the_ladder(tmp_path):
    snapshot = acquire_tiny(tmp_path)
    doc = climb(snapshot, ["alice", "bob", "carol", "dave"])
    assert doc["approvalState"] == "approved_for_adaptation"
    verdict = verify_ladder(doc, keyring_from_env())
    assert verdict.verified_state == "approved_for_adaptation"
    assert verdict.distinct_reviewers and not verdict.self_approval and not verdict.rejected
    assert verdict.structural_issues == [] and verdict.signature_issues == []
    assert [r["reviewerDigest"] for r in verdict.rungs] == [
        identity_digest(x) for x in ["alice", "bob", "carol", "dave"]
    ]


def test_a_reviewer_may_not_sign_two_rungs_of_one_snapshot(tmp_path):
    snapshot = acquire_tiny(tmp_path)
    doc = apply_approval_governed(
        snapshot, signed(snapshot, "security_reviewed", "security", "alice")
    )
    with pytest.raises(ApprovalRefused, match="reviewer-not-distinct:security->legal"):
        apply_approval_governed(
            doc, signed(doc, "license_reviewed", "legal", "Alice ")
        )  # case/space
    doc = apply_approval_governed(doc, signed(doc, "license_reviewed", "legal", "bob"))
    assert doc["approvalState"] == "license_reviewed"


@pytest.mark.parametrize(
    "reviewer",
    [
        "ml/src/aivo_ml/acquisition/service.py",
        "cli:acquire",
        "bot:orchestrator",
        "agent:claude",
        "svc:model-serving",
    ],
)
def test_tooling_identities_can_never_approve(tmp_path, reviewer):
    snapshot = acquire_tiny(tmp_path)
    assert is_tool_identity(reviewer)
    record = signed(snapshot, "security_reviewed", "security", reviewer)
    assert any(i.startswith("self-approval") for i in record.validate(keyring_from_env()))
    with pytest.raises(ApprovalRefused, match="self-approval"):
        apply_approval_governed(snapshot, record)


def test_the_acquiring_operator_and_the_snapshot_signer_cannot_approve(tmp_path):
    snapshot = acquire_tiny(tmp_path, operator="Alice")
    assert snapshot["acquiredByOperator"] == "Alice"
    with pytest.raises(ApprovalRefused, match="self-approval"):
        apply_approval_governed(
            snapshot, signed(snapshot, "security_reviewed", "security", "alice")
        )
    signer = snapshot["signature"]["signer"]
    issues = ladder_governance_issues(
        snapshot, signed(snapshot, "security_reviewed", "security", signer)
    )
    assert any(i.startswith("self-approval") for i in issues)
    # A named excluded identity (e.g. the person who ran the CLI) is refused too.
    issues = ladder_governance_issues(
        snapshot,
        signed(snapshot, "security_reviewed", "security", "erin"),
        excluded_reviewers=["erin"],
    )
    assert any(i.startswith("self-approval") for i in issues)
    # Someone else is fine.
    doc = apply_approval_governed(
        snapshot, signed(snapshot, "security_reviewed", "security", "bob")
    )
    assert doc["approvalState"] == "security_reviewed"


# ── Rejection is terminal, everywhere ─────────────────────────────────


def test_signed_rejection_is_terminal_and_refused_by_every_path(tmp_path):
    snapshot = acquire_tiny(tmp_path)
    doc = apply_approval_governed(
        snapshot, signed(snapshot, "security_reviewed", "security", "alice")
    )
    doc = apply_approval_governed(doc, signed(doc, REJECTED_STATE, "legal", "bob"))
    assert doc["approvalState"] == REJECTED_STATE
    # Nothing advances from a rejection (mechanically or governed).
    with pytest.raises(ApprovalRefused, match="unknown-from-state:'rejected'"):
        apply_approval(doc, signed(doc, "license_reviewed", "legal", "carol"))
    with pytest.raises(ApprovalRefused):
        apply_approval_governed(doc, signed(doc, "benchmark_qualified", "educational", "carol"))
    verdict = verify_ladder(doc, keyring_from_env())
    assert verdict.rejected and verdict.verified_state == REJECTED_STATE
    # Admission refuses on the ladder alone.
    record = registry_record()
    assert not benchmark_admission(record, doc, keyring_from_env()).admitted
    assert any(
        "candidate-rejected-by-ladder" in i
        for i in training_admission(record, doc, keyring_from_env()).issues
    )
    # A rejected REGISTRY record refuses even a fully approved document.
    approved = climb(acquire_tiny(tmp_path / "second"), ["alice", "bob", "carol", "dave"])
    verdict = training_admission(
        registry_record(approvalState=REJECTED_STATE), approved, keyring_from_env()
    )
    assert verdict.status == "FAIL"
    assert any(i.startswith("candidate-rejected-in-registry") for i in verdict.issues)


def test_acquisition_refuses_a_rejected_candidate_before_any_byte_moves(tmp_path):
    make_repo(tmp_path / "repos")

    class _Tripwire(LocalDirProvider):
        def list_files(self, repo, revision):  # pragma: no cover - must never run
            raise FetchFailed("listing must not be requested for a rejected candidate")

    with pytest.raises(AcquisitionRefused) as exc:
        acquire(
            {"candidateSlug": "tiny", "provider": "huggingface", "modelRef": "hf:Acme/Tiny"},
            _Tripwire(tmp_path / "repos"),
            AcquisitionPolicy(),
            tmp_path / "cache",
            revision=REVISION,
            registry_record=registry_record(approvalState=REJECTED_STATE),
        )
    assert any(i.startswith("candidate-rejected:tiny") for i in exc.value.issues)
    assert not (tmp_path / "cache" / "models").exists()
    # The receipt of the refusal exists; no payload does.
    assert list((tmp_path / "cache" / "receipts").glob("*.json"))


def test_acquisition_refuses_a_revision_that_is_not_the_registry_pin(tmp_path):
    make_repo(tmp_path / "repos")
    with pytest.raises(AcquisitionRefused) as exc:
        acquire(
            {"candidateSlug": "tiny", "provider": "huggingface", "modelRef": "hf:Acme/Tiny"},
            LocalDirProvider(tmp_path / "repos"),
            AcquisitionPolicy(),
            tmp_path / "cache",
            revision=REVISION,
            registry_record=registry_record(revision="d" * 40),
        )
    assert any(i.startswith("revision-not-the-registry-pin") for i in exc.value.issues)


# ── Alternate paths are recomputed, never trusted ─────────────────────


def test_forged_approved_state_without_a_valid_chain_is_refused(tmp_path):
    snapshot = acquire_tiny(tmp_path)
    forged = dict(snapshot)
    forged["approvalState"] = "approved_for_adaptation"
    verdict = verify_ladder(forged, keyring_from_env())
    assert verdict.verified_state == "metadata_unverified"
    assert any(
        i.startswith("declared-state-not-supported-by-chain") for i in verdict.structural_issues
    )
    admission = training_admission(registry_record(), forged, keyring_from_env())
    assert not admission.admitted
    assert "approval-insufficient:metadata_unverified<approved_for_adaptation" in admission.issues


def test_mechanical_apply_approval_with_one_reviewer_is_caught_downstream(tmp_path):
    """The ungoverned ``apply_approval`` still advances (compatibility), but
    every consumer recomputes the ladder and stops at the duplicate."""
    snapshot = acquire_tiny(tmp_path)
    doc = snapshot
    for state in APPROVAL_STATES[1:]:
        doc = apply_approval(doc, signed(doc, state, KINDS[state], "solo"))
    assert doc["approvalState"] == "approved_for_adaptation"
    verdict = verify_ladder(doc, keyring_from_env())
    assert not verdict.distinct_reviewers
    assert verdict.verified_state == "security_reviewed"
    assert any("reviewer-not-distinct:security->legal" in i for i in verdict.structural_issues)
    admission = training_admission(registry_record(), doc, keyring_from_env())
    assert admission.status in ("HOLD", "FAIL") and not admission.admitted
    assert not benchmark_admission(registry_record(), doc, keyring_from_env()).admitted


def test_ladder_stops_at_a_rung_bound_to_other_bytes_or_re_signed(tmp_path):
    snapshot = acquire_tiny(tmp_path)
    doc = climb(snapshot, ["alice", "bob"], up_to="license_reviewed")
    tampered = json.loads(json.dumps(doc))
    tampered["approvals"][1]["rationale"] = "edited after signing"
    verdict = verify_ladder(tampered, keyring_from_env())
    assert verdict.verified_state == "security_reviewed"
    assert any("approval[1]:payload-digest-mismatch" in i for i in verdict.structural_issues)
    rebound = json.loads(json.dumps(doc))
    rebound["approvals"][1]["weightsDigest"] = "sha256:" + "9" * 64
    verdict = verify_ladder(rebound, keyring_from_env())
    assert any("weights-digest-mismatch" in i for i in verdict.structural_issues)


def test_without_a_keyring_the_ladder_is_blocked_not_trusted(tmp_path, monkeypatch):
    snapshot = acquire_tiny(tmp_path)
    doc = climb(snapshot, ["alice", "bob"], up_to="license_reviewed")
    monkeypatch.delenv("AIVO_TRAINING_RECEIPT_KEY_V1")
    verdict = verify_ladder(doc, keyring=None)
    assert verdict.signature_verifiable is False
    assert verdict.verified_state == "metadata_unverified"
    assert verdict.provisional_state == "license_reviewed"
    assert verdict.structural_issues == []
    admission = benchmark_admission(registry_record(), doc, keyring=None)
    assert admission.status == "BLOCKED_REAL_ENV" and not admission.admitted


def test_admission_requires_the_registry_pin_and_the_same_candidate(tmp_path):
    snapshot = acquire_tiny(tmp_path)
    doc = climb(snapshot, ["alice", "bob"], up_to="license_reviewed")
    ok = benchmark_admission(registry_record(), doc, keyring_from_env())
    assert ok.admitted and ok.status == "PASS"
    wrong_rev = benchmark_admission(registry_record(revision="e" * 40), doc, keyring_from_env())
    assert any(i.startswith("snapshot-revision-not-the-pinned-revision") for i in wrong_rev.issues)
    other = benchmark_admission(registry_record(candidateSlug="other"), doc, keyring_from_env())
    assert any(i.startswith("snapshot-candidate-mismatch") for i in other.issues)
    assert not benchmark_admission(None, doc, keyring_from_env()).admitted
    assert not benchmark_admission(registry_record(), None, keyring_from_env()).admitted


# ── The committed ladders (inspection only) ───────────────────────────


def test_committed_ladders_are_not_admitted_here_and_report_why(monkeypatch):
    """No program key exists in this environment, so every committed ladder
    is BLOCKED_REAL_ENV; and where one identity signed both rungs, the
    distinctness finding is reported structurally (no key needed). With a
    WRONG key (any test key) the signatures fail instead — never verify."""
    monkeypatch.delenv("AIVO_TRAINING_RECEIPT_KEY_V1")
    records, _ = load_registry()
    inspected = 0
    for slug, record in records.items():
        snapshot = load_snapshot_document(slug)
        if snapshot is None:
            continue
        inspected += 1
        verdict = verify_ladder(snapshot, keyring=None)
        assert verdict.signature_verifiable is False
        admission = benchmark_admission(record, snapshot, keyring=None)
        assert not admission.admitted
        reviewers = {
            str(a.get("reviewer", "")).strip().lower() for a in snapshot.get("approvals", [])
        }
        if len(snapshot.get("approvals", [])) > 1 and len(reviewers) == 1:
            assert not verdict.distinct_reviewers
            assert any(
                "reviewer-not-distinct:security->legal" in i for i in verdict.structural_issues
            ), slug
            assert admission.status == "HOLD"
    # Every committed ladder was inspected — the count is the truth on disk
    # (ministral-3-8b-base-2512, qwen3.5-9b-base, the three ADR 0024
    # dual-model snapshots acquired in 33498a69, and the V4-signed omni-edu-9b
    # evaluation-only challenger), named on failure so the next acquisition
    # updates this line instead of guessing.
    committed = sorted(slug for slug in records if load_snapshot_document(slug) is not None)
    assert inspected == len(committed) == 6, committed
    # A wrong key never verifies a committed rung: every signature FAILS.
    monkeypatch.setenv("AIVO_TRAINING_RECEIPT_KEY_V1", "not-the-program-key")
    for slug in records:
        snapshot = load_snapshot_document(slug)
        if snapshot is None:
            continue
        verdict = verify_ladder(snapshot, keyring=None)
        assert verdict.signature_verifiable is True
        assert verdict.verified_state == "metadata_unverified"
        # Every committed signature FAILS under a wrong key. A V1-signed ladder
        # fails on its first rung with signature-mismatch; a V2-signed one
        # (the ADR 0024 acquisitions: V2 root, V2 human rungs where signed)
        # fails as unknown-key-version under a V1-only keyring — either way
        # nothing verifies and the chain provisionally supports nothing beyond
        # the base state.
        assert any(
            "signature-mismatch" in i or "unknown-key-version" in i
            for i in verdict.structural_issues + verdict.signature_issues
        ), slug
        if not snapshot.get("approvals"):
            assert verdict.provisional_state == "metadata_unverified", slug
            assert any(
                i.startswith("snapshot-document-signature:") for i in verdict.structural_issues
            ), slug


# ── CLI refusal paths ─────────────────────────────────────────────────


@pytest.mark.parametrize("versions", [(4,), (3, 4)])
def test_reviewer_cli_cleanup_names_loaded_keys_without_values(
    tmp_path, monkeypatch, capsys, versions
):
    cli = runpy.run_path(str(ML_ROOT / "scripts" / "review_rung.py"))
    rung_dir = tmp_path / "tiny"
    rung_dir.mkdir()
    (rung_dir / "00-snapshot.json").write_text(json.dumps({"approvalState": "metadata_unverified"}))
    (rung_dir / "01-security.json").write_text(
        json.dumps({"reviewKind": "security", "signature": {"test": True}})
    )
    monkeypatch.delenv("AIVO_TRAINING_RECEIPT_KEY_V1")
    monkeypatch.setenv("AIVO_TRAINING_RECEIPT_KEY_V2", "")
    values = [f"synthetic-cleanup-key-v{version}" for version in versions]
    for version, value in zip(versions, values, strict=True):
        monkeypatch.setenv(f"AIVO_TRAINING_RECEIPT_KEY_V{version}", value)
    monkeypatch.setattr(
        subprocess, "run", lambda argv, **kwargs: subprocess.CompletedProcess(argv, 0)
    )

    assert cli["main"](["--slug", "tiny", "--approvals-dir", str(tmp_path)]) == 0
    output = capsys.readouterr().out
    for version in versions:
        assert f"unset AIVO_TRAINING_RECEIPT_KEY_V{version}" in output
        assert f"Remove-Item Env:AIVO_TRAINING_RECEIPT_KEY_V{version}" in output
    assert "AIVO_TRAINING_RECEIPT_KEY_V2" not in output
    assert all(value not in output for value in values)


def _unsigned_rung(tmp_path: Path) -> Path:
    rung_dir = tmp_path / "tiny"
    rung_dir.mkdir()
    (rung_dir / "00-snapshot.json").write_text(json.dumps({"approvalState": "license_reviewed"}))
    (rung_dir / "03-educational.json").write_text(
        json.dumps(
            {
                "reviewKind": "educational",
                "fromState": "license_reviewed",
                "toState": "benchmark_qualified",
                "rationale": "DRAFT - pending",
                "signature": None,
            }
        )
    )
    return rung_dir


def test_reviewer_cli_resolves_a_windows_editor_shim(tmp_path, monkeypatch):
    cli = runpy.run_path(str(ML_ROOT / "scripts" / "review_rung.py"))
    _unsigned_rung(tmp_path)
    shim = r"C:\Tools\VS Code\bin\code.cmd"
    monkeypatch.setattr(shutil, "which", lambda name: shim if name == "code" else None)
    launched: list[list[str]] = []
    monkeypatch.setattr(
        subprocess,
        "run",
        lambda argv, **kwargs: launched.append(argv) or subprocess.CompletedProcess(argv, 0),
    )

    rc = cli["main"](
        [
            "--slug",
            "tiny",
            "--approvals-dir",
            str(tmp_path),
            "--reviewer",
            "educator@example.com",
            "--editor",
            "code --wait",
        ]
    )

    assert launched[0][:2] == [shim, "--wait"]
    assert rc == 1  # the untouched draft still carries placeholder text


def test_reviewer_cli_refuses_an_editor_missing_from_path(tmp_path, monkeypatch, capsys):
    cli = runpy.run_path(str(ML_ROOT / "scripts" / "review_rung.py"))
    _unsigned_rung(tmp_path)
    monkeypatch.setattr(shutil, "which", lambda name: None)
    monkeypatch.setattr(
        subprocess, "run", lambda *a, **k: pytest.fail("no process may launch without an editor")
    )

    rc = cli["main"](
        [
            "--slug",
            "tiny",
            "--approvals-dir",
            str(tmp_path),
            "--reviewer",
            "educator@example.com",
            "--editor",
            "missing-editor --wait",
        ]
    )

    assert rc == 1
    assert "editor 'missing-editor' was not found on PATH" in capsys.readouterr().err


def _write_latest_educational_rung(approvals_dir: Path, tmp_path: Path) -> tuple[Path, Path]:
    snapshot = climb(
        acquire_tiny(tmp_path),
        ["security@example.org", "legal@example.org", "educator@example.org"],
        up_to="benchmark_qualified",
    )
    rung_dir = approvals_dir / "tiny"
    rung_dir.mkdir(parents=True)
    snapshot_path = rung_dir / "00-snapshot.json"
    record_path = rung_dir / "03-educational.json"
    snapshot_path.write_text(json.dumps(snapshot, indent=2), encoding="utf-8")
    record_path.write_text(json.dumps(snapshot["approvals"][-1], indent=2), encoding="utf-8")
    return snapshot_path, record_path


def test_reviewer_cli_resigns_only_after_archiving_and_verifies_updated_attestation(
    tmp_path, monkeypatch
):
    cli = runpy.run_path(str(ML_ROOT / "scripts" / "review_rung.py"))
    approvals_dir = tmp_path / "approvals"
    snapshot_path, record_path = _write_latest_educational_rung(approvals_dir, tmp_path / "source")
    archive_dir = tmp_path / "archive"
    original_snapshot = json.loads(snapshot_path.read_text(encoding="utf-8"))
    original_record = json.loads(record_path.read_text(encoding="utf-8"))

    def edit_attestation(path, _editor):
        record = json.loads(path.read_text(encoding="utf-8"))
        record["rationale"] = "Updated educational attestation based on reviewed results."
        path.write_text(json.dumps(record, indent=2), encoding="utf-8")
        return True

    real_run = subprocess.run

    def run_with_sign_confirmation(argv, **kwargs):
        if Path(argv[1]).name == "sign_approval.py":
            argv = [*argv, "--yes"]
        return real_run(argv, **kwargs)

    monkeypatch.setitem(cli["open_in_editor"].__globals__, "open_in_editor", edit_attestation)
    monkeypatch.setattr(subprocess, "run", run_with_sign_confirmation)

    rc = cli["main"](
        [
            "--slug",
            "tiny",
            "--approvals-dir",
            str(approvals_dir),
            "--resign-last",
            "--reviewer",
            "educator@example.org",
            "--archive-dir",
            str(archive_dir),
        ]
    )

    assert rc == 0
    updated_record = json.loads(record_path.read_text(encoding="utf-8"))
    updated_snapshot = json.loads(snapshot_path.read_text(encoding="utf-8"))
    verdict = verify_ladder(updated_snapshot)
    assert (
        updated_record["rationale"] == "Updated educational attestation based on reviewed results."
    )
    assert updated_record["signature"] != original_record["signature"]
    assert updated_snapshot["approvalState"] == "benchmark_qualified"
    assert updated_snapshot["approvals"][-1] == updated_record
    assert verdict.verified_state == "benchmark_qualified"
    assert not verdict.structural_issues and not verdict.signature_issues
    archived = list(archive_dir.glob("*.superseded.json"))
    assert len(archived) == 2
    assert any(json.loads(path.read_text(encoding="utf-8")) == original_record for path in archived)
    assert any(
        json.loads(path.read_text(encoding="utf-8")) == original_snapshot for path in archived
    )


def test_reviewer_cli_requires_archive_before_resigning(tmp_path, monkeypatch):
    cli = runpy.run_path(str(ML_ROOT / "scripts" / "review_rung.py"))
    approvals_dir = tmp_path / "approvals"
    snapshot_path, record_path = _write_latest_educational_rung(approvals_dir, tmp_path / "source")
    original_snapshot = snapshot_path.read_text(encoding="utf-8")
    original_record = record_path.read_text(encoding="utf-8")
    monkeypatch.setitem(
        cli["open_in_editor"].__globals__,
        "open_in_editor",
        lambda *_: pytest.fail("the editor must not open without an archive destination"),
    )

    rc = cli["main"](
        [
            "--slug",
            "tiny",
            "--approvals-dir",
            str(approvals_dir),
            "--resign-last",
            "--reviewer",
            "educator@example.org",
        ]
    )

    assert rc == 1
    assert snapshot_path.read_text(encoding="utf-8") == original_snapshot
    assert record_path.read_text(encoding="utf-8") == original_record


def test_reviewer_cli_resign_refuses_reviewer_identity_change(tmp_path, monkeypatch):
    cli = runpy.run_path(str(ML_ROOT / "scripts" / "review_rung.py"))
    approvals_dir = tmp_path / "approvals"
    snapshot_path, record_path = _write_latest_educational_rung(approvals_dir, tmp_path / "source")
    archive_dir = tmp_path / "archive"
    original_snapshot = snapshot_path.read_text(encoding="utf-8")
    original_record = record_path.read_text(encoding="utf-8")

    def change_identity(path, _editor):
        record = json.loads(path.read_text(encoding="utf-8"))
        record["reviewer"] = "someone-else@example.org"
        path.write_text(json.dumps(record, indent=2), encoding="utf-8")
        return True

    monkeypatch.setitem(cli["open_in_editor"].__globals__, "open_in_editor", change_identity)
    monkeypatch.setattr(
        subprocess, "run", lambda *a, **k: pytest.fail("the changed identity must not be signed")
    )

    rc = cli["main"](
        [
            "--slug",
            "tiny",
            "--approvals-dir",
            str(approvals_dir),
            "--resign-last",
            "--reviewer",
            "educator@example.org",
            "--archive-dir",
            str(archive_dir),
        ]
    )

    assert rc == 1
    assert snapshot_path.read_text(encoding="utf-8") == original_snapshot
    assert record_path.read_text(encoding="utf-8") == original_record
    assert list(archive_dir.iterdir()) == []


def _cli(*args, key=True):
    env = dict(os.environ)
    env.pop("AIVO_TRAINING_RECEIPT_KEY_V1", None)
    if key:
        env.update(KEY_ENV)
    return subprocess.run(
        [sys.executable, str(SCRIPT), *args],
        capture_output=True,
        text=True,
        env=env,
        timeout=120,
        check=False,
    )


def test_cli_approve_refuses_a_non_distinct_reviewer(tmp_path):
    snapshot = acquire_tiny(tmp_path)
    doc = apply_approval_governed(
        snapshot, signed(snapshot, "security_reviewed", "security", "alice")
    )
    snap_path = tmp_path / "snapshot.json"
    snap_path.write_text(json.dumps(doc))
    rec_path = tmp_path / "legal.json"
    rec_path.write_text(json.dumps(signed(doc, "license_reviewed", "legal", "alice").to_dict()))
    proc = _cli(
        "approve",
        "--snapshot",
        str(snap_path),
        "--record",
        str(rec_path),
        "--out",
        str(tmp_path / "out.json"),
    )
    assert proc.returncode == 1, proc.stdout
    assert "reviewer-not-distinct" in proc.stdout
    assert not (tmp_path / "out.json").exists()
    rec_path.write_text(json.dumps(signed(doc, "license_reviewed", "legal", "bob").to_dict()))
    proc = _cli(
        "approve",
        "--snapshot",
        str(snap_path),
        "--record",
        str(rec_path),
        "--out",
        str(tmp_path / "out.json"),
    )
    assert proc.returncode == 0, proc.stdout
    assert json.loads((tmp_path / "out.json").read_text())["approvalState"] == "license_reviewed"


def test_cli_acquire_refuses_a_rejected_registry_record(tmp_path):
    make_repo(tmp_path / "repos")
    registry = tmp_path / "registry"
    registry.mkdir()
    (registry / "tiny.json").write_text(json.dumps(registry_record(approvalState=REJECTED_STATE)))
    candidate = tmp_path / "cand.json"
    candidate.write_text(
        json.dumps({"candidateSlug": "tiny", "provider": "huggingface", "modelRef": "hf:Acme/Tiny"})
    )
    proc = _cli(
        "acquire",
        "--candidate",
        str(candidate),
        "--revision",
        REVISION,
        "--cache-root",
        str(tmp_path / "cache"),
        "--provider",
        "localdir",
        "--local-root",
        str(tmp_path / "repos"),
        "--registry-dir",
        str(registry),
    )
    assert proc.returncode == 1, proc.stdout
    assert "candidate-rejected:tiny" in proc.stdout
    assert not (tmp_path / "cache" / "models").exists()


def test_cli_verify_ladder_reports_admissions(tmp_path):
    snapshot = acquire_tiny(tmp_path)
    doc = climb(snapshot, ["alice", "bob"], up_to="license_reviewed")
    snap_path = tmp_path / "snapshot.json"
    snap_path.write_text(json.dumps(doc))
    rec_path = tmp_path / "record.json"
    rec_path.write_text(json.dumps(registry_record()))
    proc = _cli(
        "verify-ladder",
        "--snapshot",
        str(snap_path),
        "--registry-record",
        str(rec_path),
        "--out",
        str(tmp_path / "ladder.json"),
    )
    assert proc.returncode == 0, proc.stdout
    report = json.loads((tmp_path / "ladder.json").read_text())
    assert report["ladder"]["verifiedState"] == "license_reviewed"
    assert report["bakeoffAdmission"]["admitted"] is True
    assert report["trainingAdmission"]["admitted"] is False
    assert (
        "approval-insufficient:license_reviewed<approved_for_adaptation"
        in report["trainingAdmission"]["issues"]
    )
    proc = _cli("verify-ladder", "--snapshot", str(snap_path), key=False)
    assert proc.returncode == 1
    assert "BLOCKED_REAL_ENV" in proc.stdout


# ── CC-29 review fix: the shipped CLI resolves the registry by slug AND
# modelRef AND repository; unregistered candidates and prior signed
# rejections refuse before any listing ────────────────────────────────


def _acquire_cli(tmp_path, candidate: dict, registry: Path, approvals: Path | None = None):
    cand = tmp_path / f"cand-{len(list(tmp_path.glob('cand-*')))}.json"
    cand.write_text(json.dumps(candidate))
    argv = [
        "acquire",
        "--candidate",
        str(cand),
        "--revision",
        REVISION,
        "--cache-root",
        str(tmp_path / "cache"),
        "--provider",
        "localdir",
        "--local-root",
        str(tmp_path / "repos"),
        "--registry-dir",
        str(registry),
    ]
    if approvals is not None:
        argv += ["--approvals-dir", str(approvals)]
    return _cli(*argv)


def test_cli_acquire_refuses_a_rejected_candidate_reached_through_any_identity(tmp_path):
    """Planted defect: a rejected record re-submitted under a NOVEL slug, a
    re-cased repository name, or a slug-less register-intent document
    still resolves to its rejection — the earlier slug-keyed lookup let
    every one of these through."""
    make_repo(tmp_path / "repos")
    registry = tmp_path / "registry"
    registry.mkdir()
    (registry / "tiny.json").write_text(json.dumps(registry_record(approvalState=REJECTED_STATE)))
    for candidate, how in (
        (
            {"candidateSlug": "tiny-again", "provider": "huggingface", "modelRef": "hf:Acme/Tiny"},
            "modelRef",
        ),
        (
            {"candidateSlug": "fresh", "provider": "huggingface", "modelRef": "hf:acme/TINY"},
            "repository",
        ),
        (
            {
                "candidateId": "cand-0123456789abcdef",
                "provider": "huggingface",
                "modelRef": "hf:Acme/Tiny",
            },
            "modelRef",
        ),
        ({"candidateSlug": "tiny", "provider": "huggingface", "modelRef": "hf:Acme/Tiny"}, "slug"),
    ):
        proc = _acquire_cli(tmp_path, candidate, registry)
        assert proc.returncode == 1, (candidate, proc.stdout, proc.stderr)
        issues = json.loads(proc.stdout)["issues"]
        assert any(i.startswith(f"candidate-rejected:tiny:matched-by-{how}") for i in issues), (
            how,
            issues,
        )
        assert not (tmp_path / "cache" / "models").exists()
    # The refusals left receipts and no payload bytes.
    assert len(list((tmp_path / "cache" / "receipts").glob("*.json"))) == 4


def test_cli_acquire_refuses_an_unregistered_candidate(tmp_path):
    make_repo(tmp_path / "repos")
    registry = tmp_path / "registry"
    registry.mkdir()
    (registry / "other.json").write_text(
        json.dumps(registry_record(candidateSlug="other", modelRef="hf:Acme/Other"))
    )
    proc = _acquire_cli(
        tmp_path,
        {"candidateSlug": "tiny", "provider": "huggingface", "modelRef": "hf:Acme/Tiny"},
        registry,
    )
    assert proc.returncode == 1, proc.stdout + proc.stderr
    issues = json.loads(proc.stdout)["issues"]
    assert any(i.startswith("candidate-not-in-registry:tiny") for i in issues), issues
    assert not (tmp_path / "cache" / "models").exists()
    # An empty registry refuses too (nothing is registered, nothing is acquired).
    empty = tmp_path / "empty-registry"
    empty.mkdir()
    proc = _acquire_cli(
        tmp_path,
        {"candidateSlug": "tiny", "provider": "huggingface", "modelRef": "hf:Acme/Tiny"},
        empty,
    )
    assert proc.returncode == 1 and "candidate-not-in-registry" in proc.stdout


def _remove_immutable_tree(root: Path) -> None:
    """Delete a raw-zone cache that the acquisition service left immutable.

    The landing zone chmods every snapshot file 0o444 and directory 0o555; as
    root ``shutil.rmtree`` ignores that, as an unprivileged CI user it raises
    PermissionError on the first file. Restore owner write bits first."""
    for dirpath, _dirnames, filenames in os.walk(root):
        os.chmod(dirpath, 0o755)
        for name in filenames:
            os.chmod(os.path.join(dirpath, name), 0o644)
    shutil.rmtree(root)


def test_cli_acquire_refuses_a_prior_signed_rejection_in_the_approvals_tree(tmp_path):
    """The registry record still says metadata_unverified, but
    ml/approvals/<slug>/00-snapshot.json carries a signed rejection rung:
    the ladder is recomputed and the re-acquisition is refused."""
    snapshot = acquire_tiny(tmp_path)
    rejected = apply_approval_governed(
        snapshot, signed(snapshot, REJECTED_STATE, "security", "alice")
    )
    assert verify_ladder(rejected, keyring_from_env()).rejected
    approvals = tmp_path / "approvals"
    (approvals / "tiny").mkdir(parents=True)
    (approvals / "tiny" / "00-snapshot.json").write_text(json.dumps(rejected))
    registry = tmp_path / "registry"
    registry.mkdir()
    (registry / "tiny.json").write_text(json.dumps(registry_record()))
    _remove_immutable_tree(tmp_path / "cache")
    proc = _acquire_cli(
        tmp_path,
        {"candidateSlug": "tiny", "provider": "huggingface", "modelRef": "hf:Acme/Tiny"},
        registry,
        approvals,
    )
    assert proc.returncode == 1, proc.stdout + proc.stderr
    issues = json.loads(proc.stdout)["issues"]
    assert any(i.startswith("candidate-rejected-by-ladder:tiny") for i in issues), issues
    assert not (tmp_path / "cache" / "models").exists()
    # Without the rejection the same registry record acquires (the CLI path works).
    (approvals / "tiny" / "00-snapshot.json").unlink()
    proc = _acquire_cli(
        tmp_path,
        {"candidateSlug": "tiny", "provider": "huggingface", "modelRef": "hf:Acme/Tiny"},
        registry,
        approvals,
    )
    assert proc.returncode == 0, proc.stdout + proc.stderr
    assert json.loads(proc.stdout)["outcome"] == "completed"


def test_resolve_registry_record_flags_ambiguity_and_relative_registry_dir(tmp_path):
    from aivo_ml.acquisition.candidate_registry import (
        resolve_registry_record,
        validate_registry,
    )

    registry = tmp_path / "registry"
    registry.mkdir()
    (registry / "tiny.json").write_text(json.dumps(registry_record()))
    (registry / "other.json").write_text(
        json.dumps(registry_record(candidateSlug="other", modelRef="hf:Acme/Other"))
    )
    record, issues = resolve_registry_record(
        {"candidateSlug": "tiny", "modelRef": "hf:Acme/Other"}, registry
    )
    assert record is not None and record["candidateSlug"] == "tiny"
    assert any(i.startswith("modelRef-differs-from-registry-record") for i in issues)
    assert any(i.startswith("candidate-identity-ambiguous:other,tiny") for i in issues)
    record, issues = resolve_registry_record({"candidateSlug": "tiny"}, registry)
    assert record is not None and issues == []
    # Evidence never carries a host path for the committed registry.
    assert validate_registry()["registryDir"] == "ml/acquisition-candidates"
    assert validate_registry(registry)["registryDir"] == str(registry)
