"""C05 — the local snapshot directory bound to its signed document.

A toy snapshot is acquired through the REAL Prompt-02 path (LocalDirProvider
→ ``acquire``: content-addressed mirror, acquisition manifest, signed
snapshot document) and climbed to ``approved_for_adaptation`` by four
distinct reviewers. Every refusal plants ONE defect: a one-byte change in
the tokenizer, the config or the weights; an extra executable / data file;
a symlink that escapes; a traversal path in the manifest; a nested
directory; the document of snapshot A over the bytes of snapshot B; a
digest pin that names other bytes; an unpinned tokenizer; a config whose
``model_type`` is not the admitted family.

``toy_snapshot`` is reused by the envelope / CLI tests.
"""

from __future__ import annotations

import json
import os
from dataclasses import dataclass
from pathlib import Path

import numpy as np
import pytest
from safetensors.numpy import save_file

from aivo_ml.acquisition import AcquisitionPolicy, LocalDirProvider, acquire
from aivo_ml.acquisition.approvals import (
    APPROVAL_STATES,
    REQUIRED_REVIEW_KIND,
    ApprovalRecord,
    apply_approval_governed,
)
from aivo_ml.acquisition.cache import thaw_snapshot
from aivo_ml.receipts import SigningKeyring
from aivo_ml.training.snapshot_binding import (
    SNAPSHOT_BINDING_KIND,
    is_config_file,
    is_executable_name,
    verify_snapshot_binding,
)

KEYRING = SigningKeyring(keys={1: "snapshot-binding-test-key"}, active_version=1)
REVISION = "c" * 40
REVIEWERS = ("alice", "bob", "carol", "dave")


@dataclass
class ToySnapshot:
    directory: Path
    document: dict
    revision: str = REVISION

    @property
    def weights_digest(self) -> str:
        return self.document["weightsDigest"]

    @property
    def tokenizer_digest(self) -> str:
        return self.document["tokenizerDigest"]


def write_toy_repo(root: Path, *, model_type: str = "qwen3_5", seed: int = 0) -> Path:
    repo = root / "Acme" / "Tiny" / REVISION
    repo.mkdir(parents=True)
    (repo / "config.json").write_text(json.dumps({"model_type": model_type, "hidden_size": 8}))
    (repo / "generation_config.json").write_text(json.dumps({"max_new_tokens": 8}))
    (repo / "tokenizer_config.json").write_text(
        json.dumps({"tokenizer_class": "PreTrainedTokenizerFast"})
    )
    (repo / "tokenizer.json").write_text(json.dumps({"version": "1.0", "seed": seed}))
    (repo / "README.md").write_text("# synthetic\n")
    (repo / "LICENSE.txt").write_text("synthetic license\n")
    rng = np.random.default_rng(seed)
    save_file(
        {"w": rng.standard_normal((2, 2)).astype(np.float32)}, str(repo / "model.safetensors")
    )
    return repo


def toy_snapshot(
    root: Path,
    keyring: SigningKeyring = KEYRING,
    *,
    candidate_id: str = "tiny",
    model_ref: str = "hf:Acme/Tiny",
    model_type: str = "qwen3_5",
    seed: int = 0,
    up_to: str = "approved_for_adaptation",
) -> ToySnapshot:
    """A REAL acquisition of a toy repo + a four-reviewer ladder."""
    write_toy_repo(root / "repos", model_type=model_type, seed=seed)
    document, _receipt = acquire(
        {"candidateId": candidate_id, "provider": "huggingface", "modelRef": model_ref},
        LocalDirProvider(root / "repos"),
        AcquisitionPolicy(),
        root / "cache",
        revision=REVISION,
        keyring=keyring,
    )
    reviewers = iter(REVIEWERS)
    for state in APPROVAL_STATES[1:]:
        record = ApprovalRecord(
            snapshot_id=document["snapshotId"],
            weights_digest=document["weightsDigest"],
            from_state=document["approvalState"],
            to_state=state,
            review_kind=REQUIRED_REVIEW_KIND[state],
            reviewer=next(reviewers),
            decided_at="2026-09-02T00:00:00Z",
            rationale="synthetic decision",
        )
        record.sign(keyring)
        document = apply_approval_governed(document, record, keyring)
        if state == up_to:
            break
    directory = root / "cache" / "models" / "huggingface" / "Acme" / "Tiny" / REVISION
    return ToySnapshot(directory=directory, document=document)


def _bind(snapshot: ToySnapshot, **overrides):
    kwargs = {
        "snapshot_dir": snapshot.directory,
        "snapshot_document": snapshot.document,
        "expected_weights_digest": snapshot.weights_digest,
        "expected_tokenizer_digest": snapshot.tokenizer_digest,
        "keyring": KEYRING,
        "architecture_family": "qwen3_5",
    }
    kwargs.update(overrides)
    return verify_snapshot_binding(**kwargs)


def _flip_byte(path: Path, index: int = 0) -> None:
    os.chmod(path, 0o644)
    data = bytearray(path.read_bytes())
    data[index] ^= 0x01
    path.write_bytes(bytes(data))


def test_the_approved_snapshot_binds_cleanly(tmp_path):
    snapshot = toy_snapshot(tmp_path)
    binding = _bind(snapshot)
    assert binding.ok, binding.issues
    assert binding.weights_digest == snapshot.weights_digest
    assert binding.tokenizer_digest == snapshot.tokenizer_digest
    assert binding.approval_state == "approved_for_adaptation"
    assert binding.model_type == "qwen3_5"
    assert binding.file_manifest_digest == snapshot.document["fileManifestDigest"]
    assert set(binding.config_files) == {
        "config.json",
        "generation_config.json",
        "tokenizer.json",
        "tokenizer_config.json",
    }
    assert binding.files_verified == len(snapshot.document["fileManifest"])
    record = binding.to_dict()
    assert record["kind"] == SNAPSHOT_BINDING_KIND and record["ok"] is True
    assert str(tmp_path) not in json.dumps(record)


@pytest.mark.parametrize(
    ("name", "expected"),
    [
        ("tokenizer.json", "snapshot-file-digest-mismatch:tokenizer.json"),
        ("config.json", "snapshot-file-digest-mismatch:config.json"),
        ("model.safetensors", "weights:sha256-mismatch:model.safetensors"),
    ],
)
def test_one_byte_modifications_are_refused(tmp_path, name, expected):
    snapshot = toy_snapshot(tmp_path)
    thaw_snapshot(snapshot.directory)
    _flip_byte(snapshot.directory / name, index=-1 if name.endswith(".safetensors") else 0)
    binding = _bind(snapshot)
    assert not binding.ok
    assert expected in binding.issues, binding.issues
    assert binding.weights_digest is None  # nothing is vouched for


def test_extra_executable_and_data_files_are_refused_distinctly(tmp_path):
    snapshot = toy_snapshot(tmp_path)
    thaw_snapshot(snapshot.directory)
    (snapshot.directory / "modeling_custom.py").write_text("print('no')\n")
    (snapshot.directory / "pytorch_model.bin").write_bytes(b"\x80\x04")
    (snapshot.directory / "notes.txt").write_text("stray\n")
    issues = _bind(snapshot).issues
    assert "snapshot-extra-executable:modeling_custom.py" in issues
    assert "snapshot-extra-executable:pytorch_model.bin" in issues
    assert "snapshot-extra-file:notes.txt" in issues
    assert is_executable_name("x.PKL") and is_executable_name("lib.so")
    assert not is_executable_name("tokenizer.json") and is_config_file("chat_template.jinja")


def test_symlink_escape_traversal_and_nested_directories_are_refused(tmp_path):
    snapshot = toy_snapshot(tmp_path)
    thaw_snapshot(snapshot.directory)
    outside = tmp_path / "outside.txt"
    outside.write_text("secret\n")
    os.symlink(outside, snapshot.directory / "escape.txt")
    os.symlink("config.json", snapshot.directory / "inside.json")
    (snapshot.directory / "nested").mkdir()
    (snapshot.directory / "nested" / "file").write_text("x")
    issues = _bind(snapshot).issues
    assert "snapshot-symlink-escape:escape.txt" in issues
    assert "snapshot-symlink-refused:inside.json" in issues
    assert "snapshot-nested-directory:nested" in issues
    # a traversal path in the DOCUMENT's manifest is refused before hashing
    document = json.loads(json.dumps(snapshot.document))
    document["fileManifest"].append({"path": "../etc/passwd", "sha256": "0" * 64, "byteSize": 1})
    issues = _bind(snapshot, snapshot_document=document).issues
    assert "snapshot-manifest-path-unsafe:../etc/passwd" in issues


def test_the_document_of_snapshot_a_over_the_bytes_of_snapshot_b_is_refused(tmp_path):
    a = toy_snapshot(tmp_path / "a", seed=1)
    b = toy_snapshot(tmp_path / "b", seed=2)
    binding = verify_snapshot_binding(
        b.directory, a.document, a.weights_digest, a.tokenizer_digest, KEYRING
    )
    assert not binding.ok
    assert "snapshot-file-digest-mismatch:tokenizer.json" in binding.issues
    assert "snapshot-sidecar-rows-differ-from-document" in binding.issues
    assert any(i.startswith("weights:") for i in binding.issues)


def test_pins_that_name_other_bytes_or_no_tokenizer_are_refused(tmp_path):
    snapshot = toy_snapshot(tmp_path)
    other = "sha256:" + "0" * 64
    issues = _bind(snapshot, expected_weights_digest=other).issues
    assert any(i.startswith("weights-digest-mismatch:") for i in issues)
    assert any("approval bound to different bytes" in i for i in issues)
    issues = _bind(snapshot, expected_tokenizer_digest=other).issues
    assert any(i.startswith("tokenizer-digest-mismatch:") for i in issues)
    issues = _bind(snapshot, expected_tokenizer_digest=None).issues
    assert "tokenizer-digest-unpinned" in issues
    issues = _bind(snapshot, architecture_family="qwen3_5_moe").issues
    assert "snapshot-model-type-mismatch:qwen3_5!=qwen3_5_moe" in issues


def test_an_unapproved_or_unsigned_document_never_binds(tmp_path):
    snapshot = toy_snapshot(tmp_path, up_to="license_reviewed")
    issues = _bind(snapshot).issues
    assert any(i.startswith("weights:approval-insufficient:license_reviewed") for i in issues)
    forged = json.loads(json.dumps(snapshot.document))
    forged["approvalState"] = "approved_for_adaptation"
    issues = _bind(snapshot, snapshot_document=forged).issues
    assert any("approval-chain-does-not-reach-state" in i for i in issues)
    assert "snapshot-document-missing" in _bind(snapshot, snapshot_document=None).issues
    assert "snapshot-dir-missing" in _bind(snapshot, snapshot_dir=tmp_path / "nowhere").issues
    stripped = {k: v for k, v in snapshot.document.items() if k != "fileManifest"}
    assert (
        "snapshot-document-file-manifest-missing"
        in _bind(snapshot, snapshot_document=stripped).issues
    )
