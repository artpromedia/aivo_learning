"""Secure-intake acquisition tests (Prompt 02). Synthetic fixtures only —
no network, no real model bytes, no real learner content."""

from __future__ import annotations

import hashlib
import json
import os
from pathlib import Path

import pytest

from aivo_ml.acquisition.approvals import (
    APPROVAL_STATES,
    ApprovalRecord,
    ApprovalRefused,
    apply_approval,
)
from aivo_ml.acquisition.cache import thaw_snapshot, verify_cache
from aivo_ml.acquisition.inspection import inspect_snapshot_metadata
from aivo_ml.acquisition.offline_load import verify_offline_load
from aivo_ml.acquisition.policy import (
    TRUST_REMOTE_CODE,
    AcquisitionPolicy,
)
from aivo_ml.acquisition.providers import (
    HuggingFaceProvider,
    LocalDirProvider,
    SpecialFileRefused,
)
from aivo_ml.acquisition.receipts import AcquisitionReceipt, write_receipt
from aivo_ml.acquisition.service import AcquisitionRefused, acquire
from aivo_ml.acquisition.video_layout import video_layout_for_record
from aivo_ml.receipts import keyring_from_env

REVISION = "a" * 40
KEY_ENV = {"AIVO_TRAINING_RECEIPT_KEY_V1": "test-key-for-acquisition"}


def test_build_sha_falls_back_to_the_archive_revision_file_never_a_guess(monkeypatch, tmp_path):
    """A Pod runs from a `git archive` with no .git: the commit comes from the
    REVISION file the upload workflow embeds; a malformed file is 'unknown'."""
    from aivo_ml.acquisition import service

    monkeypatch.setenv("GIT_DIR", str(tmp_path / "not-a-repo"))
    revision = tmp_path / "REVISION"
    monkeypatch.setattr(service, "REVISION_FILE", revision)
    assert service.acquiring_build_sha() == "unknown"
    revision.write_text(REVISION + "\n")
    assert service.acquiring_build_sha() == REVISION
    revision.write_text("main\n")
    assert service.acquiring_build_sha() == "unknown"


@pytest.fixture(autouse=True)
def _signing_key(monkeypatch):
    for name, value in KEY_ENV.items():
        monkeypatch.setenv(name, value)


def make_repo(root: Path, org="Acme", name="Tiny", revision=REVISION, extra=None, omit=()):
    """A minimal, policy-complete synthetic model repo."""
    repo = root / org / name / revision
    repo.mkdir(parents=True)
    import numpy as np
    from safetensors.numpy import save_file

    files = {
        "config.json": json.dumps({"model_type": "tiny", "hidden_size": 4}),
        "tokenizer_config.json": json.dumps({"tokenizer_class": "PreTrainedTokenizerFast"}),
        "tokenizer.json": json.dumps({"version": "1.0"}),
        "generation_config.json": json.dumps({"max_new_tokens": 8}),
        "README.md": "# Tiny synthetic model\n",
        "LICENSE.txt": "Apache License 2.0 (synthetic fixture text)\n",
        "NOTICE.txt": "Synthetic notice.\n",
    }
    if extra:
        files.update(extra)
    for filename, content in files.items():
        if filename in omit:
            continue
        (repo / filename).write_text(content, encoding="utf-8")
    if "model.safetensors" not in omit:
        save_file({"w": np.zeros((2, 2), dtype=np.float32)}, str(repo / "model.safetensors"))
    return repo


def candidate(repo="Acme/Tiny"):
    return {
        "candidateId": "cand-test0001",
        "provider": "huggingface",
        "modelRef": f"hf:{repo}",
    }


def run_acquire(tmp_path, cache_name="cache", **kwargs):
    provider = LocalDirProvider(tmp_path / "repos")
    policy = kwargs.pop("policy", AcquisitionPolicy())
    return acquire(
        candidate(),
        provider,
        policy,
        tmp_path / cache_name,
        revision=kwargs.pop("revision", REVISION),
        **kwargs,
    )


# ── Immutable revision discipline ─────────────────────────────────────


@pytest.mark.parametrize("bad", ["main", "master", "latest", "v1.0.0", "abc123", "A" * 40, ""])
def test_mutable_revisions_are_refused_before_any_byte_moves(tmp_path, bad):
    make_repo(tmp_path / "repos")
    with pytest.raises(AcquisitionRefused) as exc:
        run_acquire(tmp_path, revision=bad or None)
    assert any("revision" in i for i in exc.value.issues)
    # No staged bytes exist for a refused acquisition.
    assert not (tmp_path / "cache" / "models").exists()


def test_full_40_hex_revision_is_accepted(tmp_path):
    make_repo(tmp_path / "repos")
    snapshot, receipt = run_acquire(tmp_path)
    assert snapshot["immutableRevision"] == REVISION
    assert receipt.outcome == "completed"


# ── File-format policy ────────────────────────────────────────────────


@pytest.mark.parametrize(
    "bad_name",
    [
        "pytorch_model.bin",
        "model.pt",
        "model.pth",
        "weights.pkl",
        "w.pickle",
        "model.ckpt",
        "state.joblib",
        "archive.zip",
        "bundle.tar.gz",
        "x.tgz",
        "model.safetensors.zip",
    ],
)
def test_forbidden_formats_taint_the_whole_acquisition(tmp_path, bad_name):
    make_repo(tmp_path / "repos", extra={bad_name: "x"})
    with pytest.raises(AcquisitionRefused) as exc:
        run_acquire(tmp_path)
    assert any("forbidden" in i for i in exc.value.issues)


@pytest.mark.parametrize("script", ["modeling_custom.py", "setup.sh", "lib.so", "helper.dll"])
def test_executable_code_taints_the_acquisition(tmp_path, script):
    make_repo(tmp_path / "repos", extra={script: "echo hi"})
    with pytest.raises(AcquisitionRefused) as exc:
        run_acquire(tmp_path)
    assert any("forbidden-executable" in i for i in exc.value.issues)


def test_not_allowlisted_files_are_skipped_and_recorded_not_fatal(tmp_path):
    make_repo(tmp_path / "repos", extra={"training_args.yaml": "lr: 1"})
    snapshot, receipt = run_acquire(tmp_path)
    assert receipt.outcome == "completed"
    assert any("not-acquired:not-allowlisted:training_args.yaml" in n for n in receipt.issues)
    assert all(row["path"] != "training_args.yaml" for row in snapshot["fileManifest"])


@pytest.mark.parametrize(
    "sidecar",
    ["configuration.json", "all_results.json", "train_results.json", "trainer_state.json"],
)
def test_non_runtime_sidecar_is_excluded_and_recorded(tmp_path, sidecar):
    make_repo(
        tmp_path / "repos",
        extra={sidecar: json.dumps({"framework": "pytorch"})},
    )
    snapshot, receipt = run_acquire(tmp_path)
    assert receipt.outcome == "completed"
    assert any(f"not-acquired:not-allowlisted:{sidecar}" in n for n in receipt.issues)
    assert all(row["path"] != sidecar for row in snapshot["fileManifest"])
    assert any(row["path"] == "config.json" for row in snapshot["fileManifest"])


def test_publisher_standalone_template_is_preserved_in_verified_snapshot(tmp_path):
    template = "{{ messages[0]['content'] }}"
    make_repo(tmp_path / "repos", extra={"chat_template.jinja": template})
    snapshot, _ = run_acquire(tmp_path)
    row = next(r for r in snapshot["fileManifest"] if r["path"] == "chat_template.jinja")
    assert row["sha256"] == hashlib.sha256(template.encode()).hexdigest()


def test_file_count_limit_is_enforced(tmp_path):
    make_repo(tmp_path / "repos")
    policy = AcquisitionPolicy(max_file_count=3)
    with pytest.raises(AcquisitionRefused) as exc:
        run_acquire(tmp_path, policy=policy)
    assert any("file-count-exceeds-limit" in i for i in exc.value.issues)


def test_declared_size_limits_are_enforced(tmp_path):
    make_repo(tmp_path / "repos")
    with pytest.raises(AcquisitionRefused) as exc:
        run_acquire(tmp_path, policy=AcquisitionPolicy(max_file_bytes=10, max_total_bytes=10))
    assert any("exceeds-max-file-bytes" in i for i in exc.value.issues)


# ── Path + special-file safety ────────────────────────────────────────


def test_symlink_in_source_tree_is_refused(tmp_path):
    repo = make_repo(tmp_path / "repos")
    (repo / "evil_link.json").symlink_to(repo / "config.json")
    with pytest.raises(AcquisitionRefused) as exc:
        run_acquire(tmp_path)
    assert any("listing-failed" in i and "symlink" in i for i in exc.value.issues)


def test_reject_special_file_directly(tmp_path):
    target = tmp_path / "real.txt"
    target.write_text("x")
    link = tmp_path / "link.txt"
    link.symlink_to(target)
    from aivo_ml.acquisition.providers import reject_special_file

    with pytest.raises(SpecialFileRefused):
        reject_special_file(link)
    hard = tmp_path / "hard.txt"
    os.link(target, hard)
    with pytest.raises(SpecialFileRefused):
        reject_special_file(hard)


@pytest.mark.parametrize(
    "bad", ["/etc/passwd", "../up.json", "a/../b.json", "a\\b.json", "~/.ssh/id"]
)
def test_unsafe_listed_paths_are_refused(bad):
    issues = AcquisitionPolicy().check_filename(bad)
    assert any("unsafe-path" in i for i in issues)


# ── Mandatory safetensors validation ──────────────────────────────────


def test_corrupt_safetensors_blocks_acquisition(tmp_path):
    repo = make_repo(tmp_path / "repos", omit=("model.safetensors",))
    (repo / "model.safetensors").write_bytes(b"not a safetensors file at all")
    with pytest.raises(AcquisitionRefused) as exc:
        run_acquire(tmp_path)
    assert any("safetensors" in i for i in exc.value.issues)


def test_unavailable_safetensors_validator_is_a_blocker_not_a_warning(tmp_path, monkeypatch):
    make_repo(tmp_path / "repos")
    import aivo_ml.acquisition.service as service_mod

    monkeypatch.setattr(
        service_mod,
        "verify_safetensors_file",
        lambda path: [f"safetensors-validation-unavailable:{path.name}: simulated"],
    )
    with pytest.raises(AcquisitionRefused) as exc:
        run_acquire(tmp_path)
    assert any("safetensors-validation-unavailable" in i for i in exc.value.issues)


# ── Metadata inspection (remote-code refusal) ─────────────────────────


def test_auto_map_in_config_is_refused(tmp_path):
    make_repo(
        tmp_path / "repos",
        extra={"config.json": json.dumps({"model_type": "tiny", "auto_map": {"AutoModel": "x.Y"}})},
    )
    with pytest.raises(AcquisitionRefused) as exc:
        run_acquire(tmp_path)
    assert any("remote-code-required" in i for i in exc.value.issues)


def test_trust_remote_code_requirement_is_refused(tmp_path):
    make_repo(
        tmp_path / "repos",
        extra={
            "tokenizer_config.json": json.dumps(
                {"tokenizer_class": "PreTrainedTokenizerFast", "trust_remote_code": True}
            )
        },
    )
    with pytest.raises(AcquisitionRefused) as exc:
        run_acquire(tmp_path)
    assert any("trust-remote-code-required" in i for i in exc.value.issues)


def test_config_without_model_type_is_refused(tmp_path):
    make_repo(tmp_path / "repos", extra={"config.json": json.dumps({"hidden_size": 4})})
    with pytest.raises(AcquisitionRefused) as exc:
        run_acquire(tmp_path)
    assert any("config-missing-model-type" in i for i in exc.value.issues)


def test_invalid_json_is_refused(tmp_path):
    make_repo(tmp_path / "repos", extra={"generation_config.json": "{not json"})
    with pytest.raises(AcquisitionRefused) as exc:
        run_acquire(tmp_path)
    assert any("json-invalid" in i for i in exc.value.issues)


def test_unreviewed_tokenizer_class_is_refused(tmp_path):
    make_repo(
        tmp_path / "repos",
        extra={"tokenizer_config.json": json.dumps({"tokenizer_class": "EvilCustomTokenizer"})},
    )
    with pytest.raises(AcquisitionRefused) as exc:
        run_acquire(tmp_path)
    assert any("unreviewed-tokenizer-class" in i for i in exc.value.issues)


def test_trust_remote_code_is_a_constant_not_configuration():
    assert TRUST_REMOTE_CODE is False
    policy_src = Path(__file__).resolve().parents[1] / "src/aivo_ml/acquisition/policy.py"
    text = policy_src.read_text(encoding="utf-8")
    # No environment read anywhere in the policy module: the constant
    # cannot be flipped from an env var.
    assert "os.environ" not in text
    assert "getenv" not in text
    assert "import os" not in text


# ── Happy path: snapshot document, signing, freeze, re-verify ─────────


def test_successful_acquisition_produces_complete_signed_snapshot(tmp_path):
    make_repo(tmp_path / "repos")
    snapshot, receipt = run_acquire(tmp_path)
    for key in (
        "snapshotId",
        "candidateId",
        "provider",
        "modelRef",
        "immutableRevision",
        "upstreamCommit",
        "weightsDigest",
        "tokenizerDigest",
        "processorDigest",
        "configDigest",
        "modelCardDigest",
        "licenseTextDigest",
        "noticeDigest",
        "fileManifestDigest",
        "sbomDigest",
        "policyDigest",
        "capturedAt",
        "capturedByCommit",
        "containerDigest",
        "approvalState",
        "signature",
    ):
        assert key in snapshot, key
    assert snapshot["approvalState"] == "metadata_unverified"
    assert snapshot["weightsDigest"].startswith("sha256:")
    assert snapshot["noticeDigest"].startswith("sha256:")
    assert receipt.outcome == "completed"
    assert receipt.signature is not None
    assert receipt.validate() == []


def test_acquired_mirror_is_read_only_and_reverifies_offline(tmp_path):
    make_repo(tmp_path / "repos")
    run_acquire(tmp_path)
    snap_dir = tmp_path / "cache/models/huggingface/Acme/Tiny" / REVISION
    config = snap_dir / "config.json"
    # Mode bits, not os.access — root bypasses permission checks.
    import stat as stat_mod

    assert stat_mod.S_IMODE(config.stat().st_mode) == 0o444, "mirror files must be read-only"
    assert stat_mod.S_IMODE(snap_dir.stat().st_mode) == 0o555, "mirror dirs must be read-only"
    assert verify_cache(snap_dir) == []


def test_tampered_cache_is_detected(tmp_path):
    make_repo(tmp_path / "repos")
    run_acquire(tmp_path)
    snap_dir = tmp_path / "cache/models/huggingface/Acme/Tiny" / REVISION
    thaw_snapshot(snap_dir)
    (snap_dir / "README.md").write_text("# tampered\n", encoding="utf-8")
    issues = verify_cache(snap_dir)
    assert any("sha256-mismatch" in i or "size-mismatch" in i for i in issues)


def test_refusal_preserves_receipt_but_not_payload_bytes(tmp_path):
    make_repo(tmp_path / "repos", extra={"pytorch_model.bin": "x"})
    with pytest.raises(AcquisitionRefused):
        run_acquire(tmp_path)
    receipts = list((tmp_path / "cache/receipts").glob("*.json"))
    assert receipts, "refusal must persist its receipt"
    doc = json.loads(receipts[0].read_text())
    assert doc["outcome"] == "failed" and doc["issues"]
    assert not (tmp_path / "cache/models").exists(), "no payload bytes after refusal"


def test_unsigned_acquisition_fails_closed_without_optin(tmp_path, monkeypatch):
    monkeypatch.delenv("AIVO_TRAINING_RECEIPT_KEY_V1", raising=False)
    make_repo(tmp_path / "repos")
    with pytest.raises(AcquisitionRefused) as exc:
        run_acquire(tmp_path)
    assert any("signing-unavailable" in i for i in exc.value.issues)
    # Explicit opt-in is recorded and allowed (dev/test posture).
    make_repo(tmp_path / "repos2" / "x", org="Acme", name="Tiny")  # unused path guard
    _snapshot, receipt = run_acquire(tmp_path, cache_name="cache2", allow_unsigned=True)
    assert receipt.unsigned_allowed is True
    assert receipt.signature is None


# ── Receipts: credential hygiene ──────────────────────────────────────


def test_receipt_with_credential_material_refuses_to_write(tmp_path):
    receipt = AcquisitionReceipt(
        receipt_id="acq-x",
        candidate_id="cand-x",
        provider="huggingface",
        repo="a/b",
        revision=REVISION,
        outcome="failed",
        issues=["fetch-failed: hf_ABCDEFGHIJKLMNOPQRSTUVWX leaked"],
        policy_digest="sha256:" + "0" * 64,
        started_at="2026-08-28T00:00:00Z",
        finished_at="2026-08-28T00:00:01Z",
    )
    with pytest.raises(ValueError, match="credential material"):
        write_receipt(tmp_path / "r.json", receipt)


def test_hf_provider_refuses_non_https_endpoint():
    with pytest.raises(ValueError, match="non-https"):
        HuggingFaceProvider(endpoint="http://huggingface.co")


# ── Approval ladder ───────────────────────────────────────────────────


def _signed_record(snapshot, from_state, to_state, kind, reviewer="dr.reviewer"):
    record = ApprovalRecord(
        snapshot_id=snapshot["snapshotId"],
        weights_digest=snapshot["weightsDigest"],
        from_state=from_state,
        to_state=to_state,
        review_kind=kind,
        reviewer=reviewer,
        decided_at="2026-08-28T12:00:00Z",
        rationale="synthetic test decision",
    )
    record.sign(keyring_from_env())
    return record


def test_acquisition_never_assigns_approved_for_adaptation(tmp_path):
    make_repo(tmp_path / "repos")
    snapshot, _ = run_acquire(tmp_path)
    assert snapshot["approvalState"] == "metadata_unverified"
    service_src = (
        Path(__file__).resolve().parents[1] / "src/aivo_ml/acquisition/service.py"
    ).read_text(encoding="utf-8")
    # The ONLY approvalState value service.py can assign is the bottom rung.
    assert '"approvalState": "metadata_unverified"' in service_src
    assert '"approvalState": "approved_for_adaptation"' not in service_src
    assert 'approvalState"] = ' not in service_src


def test_approval_ladder_advances_one_signed_rung_at_a_time(tmp_path):
    make_repo(tmp_path / "repos")
    snapshot, _ = run_acquire(tmp_path)
    kinds = {
        "security_reviewed": "security",
        "license_reviewed": "legal",
        "benchmark_qualified": "educational",
        "approved_for_adaptation": "release",
    }
    current = snapshot
    for state in APPROVAL_STATES[1:]:
        record = _signed_record(current, current["approvalState"], state, kinds[state])
        current = apply_approval(current, record)
        assert current["approvalState"] == state
    assert len(current["approvals"]) == 4


def test_approval_skip_and_wrong_kind_and_unsigned_are_refused(tmp_path):
    make_repo(tmp_path / "repos")
    snapshot, _ = run_acquire(tmp_path)
    # Skip two rungs.
    skip = _signed_record(snapshot, "metadata_unverified", "license_reviewed", "legal")
    with pytest.raises(ApprovalRefused, match="state-skip"):
        apply_approval(snapshot, skip)
    # Wrong review kind for the rung.
    wrong = _signed_record(snapshot, "metadata_unverified", "security_reviewed", "legal")
    with pytest.raises(ApprovalRefused, match="wrong-review-kind"):
        apply_approval(snapshot, wrong)
    # Unsigned record.
    unsigned = ApprovalRecord(
        snapshot_id=snapshot["snapshotId"],
        weights_digest=snapshot["weightsDigest"],
        from_state="metadata_unverified",
        to_state="security_reviewed",
        review_kind="security",
        reviewer="dr.reviewer",
        decided_at="2026-08-28T12:00:00Z",
        rationale="x",
    )
    with pytest.raises(ApprovalRefused, match="unsigned-approval"):
        apply_approval(snapshot, unsigned)
    # Bound to different bytes.
    other = _signed_record(
        {**snapshot, "weightsDigest": "sha256:" + "9" * 64},
        "metadata_unverified",
        "security_reviewed",
        "security",
    )
    with pytest.raises(ApprovalRefused, match="weights-digest-mismatch"):
        apply_approval(snapshot, other)


def test_approved_base_models_registry_matches_signed_ladder():
    """The registry holds EXACTLY the bases whose CC-29 ladder completed —
    qwen2.5-7b-instruct (release rung commit dac936e3) and the two ADR 0024
    pool bases qwen3.8-27b / qwen3.5-35b-a3b-fp8 (release rungs signed
    2026-09-14, same commit as their entries per the config.py rule). Any
    new entry must arrive with its own signed ladder AND this test."""
    from aivo_ml.training.config import APPROVED_BASE_MODELS

    assert APPROVED_BASE_MODELS == {
        "hf:Qwen/Qwen2.5-7B-Instruct": "Apache-2.0",
        "hf:Qwen/Qwen3.8-27B": "Apache-2.0",
        "hf:Qwen/Qwen3.5-35B-A3B-FP8": "Apache-2.0",
    }


# ── Offline load ──────────────────────────────────────────────────────


def test_offline_load_reports_blocked_real_env_without_transformers(tmp_path):
    make_repo(tmp_path / "repos")
    run_acquire(tmp_path)
    snap_dir = tmp_path / "cache/models/huggingface/Acme/Tiny" / REVISION
    result = verify_offline_load(snap_dir)
    try:
        import transformers  # noqa: F401

        has_transformers = True
    except ImportError:
        has_transformers = False
    if has_transformers:
        assert result.outcome in ("PASS", "FAIL")
    else:
        assert result.outcome == "BLOCKED_REAL_ENV"
        assert "transformers" in (result.error or "")


# ── Metadata inspection unit coverage ─────────────────────────────────


def test_inspect_snapshot_metadata_size_ceiling(tmp_path):
    directory = tmp_path / "snap"
    directory.mkdir()
    (directory / "config.json").write_text(json.dumps({"model_type": "t", "pad": "x" * 100}))
    issues = inspect_snapshot_metadata(directory, max_json_bytes=10)
    assert any("json-too-large" in i for i in issues)


def test_committed_candidate_records_pass_the_identity_gate(tmp_path):
    """A record in ml/acquisition-candidates/ must actually be acquirable.

    The portfolio records identify a candidate by `candidateSlug` while the
    receipt emits `candidateId`. When acquire() read only `candidateId`, every
    committed record failed the identity gate with `missing:candidateId` — the
    acquisition path had never been run against the real records, only against
    fixtures that happened to use the receipt's spelling.
    """
    root = Path(__file__).resolve().parents[2] / "ml" / "acquisition-candidates"
    records = sorted(root.glob("*.json"))
    assert records, "no candidate records committed"
    for spec in records:
        candidate = json.loads(spec.read_text(encoding="utf-8"))
        assert candidate.get("candidateSlug"), spec.name
        # The identity the acquisition service resolves, by its own rule.
        resolved = str(candidate.get("candidateId") or candidate.get("candidateSlug") or "")
        assert resolved.strip(), f"{spec.name}: acquire() would refuse this record"
        if video_layout_for_record(candidate) is not None and candidate["revision"] is None:
            # Video intents acquire only after a separate operator recheck
            # resolves and records the immutable revision.
            assert candidate.get("upstreamRecheck") is None, spec.name
        else:
            assert AcquisitionPolicy().check_revision(candidate["revision"]) == [], spec.name


# ── License-by-declaration + redundant consolidated weights ───────────
# (mistralai's 2512 repos: no LICENSE file; Apache-2.0 declared in README
# front matter; consolidated.safetensors shipped beside the HF shards.)


def _mistral_shaped_repo(
    tmp_path, front_matter="---\nlicense: apache-2.0\n---\n", consolidated=True
):
    import numpy as np
    from safetensors.numpy import save_file

    repo = make_repo(
        tmp_path / "repos",
        omit=("LICENSE.txt", "NOTICE.txt"),
        extra={"README.md": front_matter + "# Synthetic Mistral-shaped model\n"},
    )
    if consolidated:
        save_file({"w": np.ones((2, 2), dtype=np.float32)}, str(repo / "consolidated.safetensors"))
    return repo


def test_missing_license_file_is_satisfied_by_frozen_front_matter_declaration(tmp_path):
    _mistral_shaped_repo(tmp_path)
    snapshot, _receipt = run_acquire(tmp_path, allow_unsigned=True)
    decl = snapshot["licenseDeclaration"]
    assert decl["identifier"] == "apache-2.0"
    assert decl["source"] == "README.md:front-matter"
    assert snapshot["licenseTextDigest"] is None
    # The decision rests on frozen snapshot content, and says so.
    assert "FROZEN model card" in decl["note"]


def test_no_license_file_and_no_declaration_still_refuses(tmp_path):
    _mistral_shaped_repo(tmp_path, front_matter="")
    with pytest.raises(AcquisitionRefused) as exc:
        run_acquire(tmp_path, allow_unsigned=True)
    assert any("license-unresolvable" in i for i in exc.value.issues)


@pytest.mark.parametrize("declared", ["llama3.1", "gemma", "other", "cc-by-nc-4.0"])
def test_non_allowlisted_declaration_refuses(tmp_path, declared):
    _mistral_shaped_repo(tmp_path, front_matter=f"---\nlicense: {declared}\n---\n")
    with pytest.raises(AcquisitionRefused) as exc:
        run_acquire(tmp_path, allow_unsigned=True)
    assert any("license-declaration-not-allowlisted" in i for i in exc.value.issues)


def test_a_license_file_still_wins_over_any_declaration(tmp_path):
    make_repo(tmp_path / "repos", extra={"README.md": "---\nlicense: other\n---\n# m\n"})
    snapshot, _ = run_acquire(tmp_path, allow_unsigned=True)
    # LICENSE.txt exists, so the file path is taken and no declaration is used.
    assert snapshot["licenseTextDigest"] is not None
    assert snapshot["licenseDeclaration"] is None


def test_consolidated_weights_are_skipped_when_shards_exist(tmp_path):
    _mistral_shaped_repo(tmp_path, consolidated=True)
    snapshot, receipt = run_acquire(tmp_path, allow_unsigned=True)
    paths = [f["path"] for f in snapshot["fileManifest"]]
    assert "model.safetensors" in paths
    assert "consolidated.safetensors" not in paths
    # The skip is RECORDED, not silent — the receipt names the file.
    assert "not-acquired:redundant-consolidated:consolidated.safetensors" in receipt.issues


def test_consolidated_only_weights_are_still_acquired(tmp_path):
    import numpy as np
    from safetensors.numpy import save_file

    repo = make_repo(tmp_path / "repos", omit=("model.safetensors",))
    save_file({"w": np.ones((2, 2), dtype=np.float32)}, str(repo / "consolidated.safetensors"))
    snapshot, _ = run_acquire(tmp_path, allow_unsigned=True)
    assert "consolidated.safetensors" in [f["path"] for f in snapshot["fileManifest"]]
