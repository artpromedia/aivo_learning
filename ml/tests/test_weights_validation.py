"""CC-10 — streaming weight-set validation (malicious-weight tests).

Every fixture is tiny and synthetic (written with the ``safetensors``
library or crafted byte-by-byte); nothing here downloads, nothing needs a
GPU. Each test plants ONE defect and asserts the validator names it.
"""

from __future__ import annotations

import json
import os
import struct
from pathlib import Path

import numpy as np
import pytest
from safetensors.numpy import save_file

from aivo_ml.acquisition import AcquisitionPolicy, LocalDirProvider, acquire, apply_approval
from aivo_ml.acquisition.approvals import APPROVAL_STATES, ApprovalRecord
from aivo_ml.acquisition.cache import manifest_digest, read_manifest, thaw_snapshot, verify_cache
from aivo_ml.acquisition.inspection import MAX_JSON_DEPTH, load_json_guarded
from aivo_ml.acquisition.weights_validation import (
    WeightsLimits,
    classify_runtime_file,
    validate_safetensors_file,
    validate_snapshot_files,
    validate_weight_set,
    validate_weights_supply_chain,
    verify_snapshot_approval,
)
from aivo_ml.receipts import keyring_from_env

REVISION = "d" * 40
KEY_ENV = {"AIVO_TRAINING_RECEIPT_KEY_V1": "test-key-cc10-weights"}
REVIEW_KINDS = {
    "security_reviewed": "security",
    "license_reviewed": "legal",
    "benchmark_qualified": "educational",
    "approved_for_adaptation": "release",
}


@pytest.fixture(autouse=True)
def _signing_key(monkeypatch):
    for name, value in KEY_ENV.items():
        monkeypatch.setenv(name, value)


def limits(**overrides) -> WeightsLimits:
    return WeightsLimits.from_policy(AcquisitionPolicy(), **overrides)


def write_repo(root: Path, *, sharded: bool = False, extra: dict[str, bytes] | None = None) -> Path:
    repo = root / "Acme" / "Tiny" / REVISION
    repo.mkdir(parents=True)
    (repo / "config.json").write_text(json.dumps({"model_type": "tiny", "hidden_size": 8}))
    (repo / "generation_config.json").write_text(json.dumps({"max_new_tokens": 8}))
    (repo / "tokenizer_config.json").write_text(
        json.dumps({"tokenizer_class": "PreTrainedTokenizerFast"})
    )
    (repo / "tokenizer.json").write_text(json.dumps({"version": "1.0"}))
    (repo / "README.md").write_text("# synthetic\n")
    (repo / "LICENSE.txt").write_text("synthetic license\n")
    if sharded:
        save_file(
            {"a": np.zeros((2, 2), dtype=np.float32)},
            str(repo / "model-00001-of-00002.safetensors"),
        )
        save_file(
            {"b": np.ones((3,), dtype=np.float16)}, str(repo / "model-00002-of-00002.safetensors")
        )
        (repo / "model.safetensors.index.json").write_text(
            json.dumps(
                {
                    "metadata": {"total_size": 22},
                    "weight_map": {
                        "a": "model-00001-of-00002.safetensors",
                        "b": "model-00002-of-00002.safetensors",
                    },
                }
            )
        )
    else:
        save_file(
            {"w": np.zeros((2, 2), dtype=np.float32), "b": np.ones((3,), dtype=np.float16)},
            str(repo / "model.safetensors"),
        )
    for name, content in (extra or {}).items():
        (repo / name).write_bytes(content)
    return repo


def acquired(tmp_path: Path, **repo_kwargs):
    """A real acquisition through the Prompt-02 path → (snapshot_dir, snapshot_doc)."""
    write_repo(tmp_path / "repos", **repo_kwargs)
    snapshot, _ = acquire(
        {"candidateId": "cand-cc10", "provider": "huggingface", "modelRef": "hf:Acme/Tiny"},
        LocalDirProvider(tmp_path / "repos"),
        AcquisitionPolicy(),
        tmp_path / "cache",
        revision=REVISION,
    )
    snap_dir = tmp_path / "cache/models/huggingface/Acme/Tiny" / REVISION
    return snap_dir, snapshot


def approve(snapshot: dict, up_to: str = "approved_for_adaptation") -> dict:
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
    return doc


def run(snap_dir: Path, snapshot: dict, doc: dict | None, **kwargs):
    return validate_weights_supply_chain(
        snap_dir,
        expected_weights_digest=snapshot["weightsDigest"],
        expected_manifest_digest=snapshot["fileManifestDigest"],
        snapshot_document=doc,
        keyring=keyring_from_env(),
        **kwargs,
    )


def crafted_safetensors(path: Path, header: dict, data: bytes) -> None:
    raw = json.dumps(header).encode("utf-8")
    path.write_bytes(struct.pack("<Q", len(raw)) + raw + data)


# ── Happy paths ───────────────────────────────────────────────────────


def test_clean_approved_snapshot_validates(tmp_path):
    snap_dir, snapshot = acquired(tmp_path)
    report = run(snap_dir, snapshot, approve(snapshot))
    assert report.ok, report.issues
    assert report.approval_state == "approved_for_adaptation"
    assert report.weights_digest == snapshot["weightsDigest"]
    assert report.manifest_digest == snapshot["fileManifestDigest"]
    assert [w.tensor_names for w in report.weights] == [("b", "w")]
    assert report.library_available
    assert report.to_dict()["ok"] is True


def test_sharded_snapshot_with_consistent_index_validates(tmp_path):
    snap_dir, snapshot = acquired(tmp_path, sharded=True)
    report = run(snap_dir, snapshot, approve(snapshot))
    assert report.ok, report.issues
    assert sorted(w.path for w in report.weights) == [
        "model-00001-of-00002.safetensors",
        "model-00002-of-00002.safetensors",
    ]


# ── Tamper: bytes ─────────────────────────────────────────────────────


def test_one_byte_flip_in_weight_data_is_refused(tmp_path):
    snap_dir, snapshot = acquired(tmp_path)
    doc = approve(snapshot)
    thaw_snapshot(snap_dir)
    path = snap_dir / "model.safetensors"
    raw = bytearray(path.read_bytes())
    raw[-1] ^= 0x01
    path.write_bytes(bytes(raw))
    report = run(snap_dir, snapshot, doc)
    assert not report.ok
    assert "sha256-mismatch:model.safetensors" in report.issues


def test_one_byte_flip_in_header_is_refused(tmp_path):
    snap_dir, snapshot = acquired(tmp_path)
    doc = approve(snapshot)
    thaw_snapshot(snap_dir)
    path = snap_dir / "model.safetensors"
    raw = bytearray(path.read_bytes())
    raw[12] ^= 0x01  # inside the JSON header
    path.write_bytes(bytes(raw))
    report = run(snap_dir, snapshot, doc)
    assert not report.ok
    assert any(
        i.startswith("sha256-mismatch") or i.startswith("safetensors-") for i in report.issues
    )


def test_rewritten_manifest_that_reblesses_bytes_is_refused(tmp_path):
    """An attacker who can rewrite acquisition_manifest.json to match new
    bytes still fails the manifest digest pin and the approval binding."""
    snap_dir, snapshot = acquired(tmp_path)
    doc = approve(snapshot)
    thaw_snapshot(snap_dir)
    save_file({"evil": np.ones((2,), dtype=np.float32)}, str(snap_dir / "model.safetensors"))
    manifest = read_manifest(snap_dir)
    import hashlib

    for row in manifest["files"]:
        if row["path"] == "model.safetensors":
            data = (snap_dir / "model.safetensors").read_bytes()
            row["sha256"] = hashlib.sha256(data).hexdigest()
            row["byteSize"] = len(data)
    from aivo_ml.acquisition.cache import build_manifest, write_manifest

    rebuilt = build_manifest(
        manifest["files"],
        manifest["provider"],
        manifest["revision"],
        manifest["retrievedAt"],
        manifest["policyDigest"],
    )
    write_manifest(snap_dir, rebuilt)
    assert verify_cache(snap_dir) == []  # the rewritten manifest is self-consistent…
    report = run(snap_dir, snapshot, doc)  # …but not what was pinned and approved
    assert not report.ok
    assert any(i.startswith("weights-digest-mismatch") for i in report.issues)
    assert any(i.startswith("manifest-digest-mismatch") for i in report.issues)


# ── Extra / unexpected files ──────────────────────────────────────────


@pytest.mark.parametrize(
    "name",
    [
        "pytorch_model.bin",
        "model.pt",
        "model.pth",
        "model.ckpt",
        "weights.pkl",
        "model.safetensors.zip",
        "modeling_custom.py",
        "libhelper.so",
        "custom_template.jinja",
        "adapter_model.safetensors",
        "notes.md.py",
    ],
)
def test_extra_file_is_refused_even_when_manifested(tmp_path, name):
    """The runtime accepted set is closed: even a file the acquisition
    manifest lists is refused when its name is not in the set."""
    snap_dir, snapshot = acquired(tmp_path)
    doc = approve(snapshot)
    thaw_snapshot(snap_dir)
    (snap_dir / name).write_bytes(b"planted")
    report = run(snap_dir, snapshot, doc)
    assert not report.ok
    assert f"unexpected-file:{name}: not in the accepted runtime file set" in report.issues
    assert f"unmanifested-file:{name}" in report.issues


def test_nested_directory_and_symlink_are_refused(tmp_path):
    snap_dir, snapshot = acquired(tmp_path)
    doc = approve(snapshot)
    thaw_snapshot(snap_dir)
    (snap_dir / "sub").mkdir()
    (snap_dir / "sub" / "config.json").write_text("{}")
    os.symlink(snap_dir / "config.json", snap_dir / "config-link.json")
    report = run(snap_dir, snapshot, doc)
    assert "nested-directory-refused:sub" in report.issues
    assert "symlink-refused:config-link.json" in report.issues


def test_symlinked_manifest_is_refused(tmp_path):
    snap_dir, _ = acquired(tmp_path)
    thaw_snapshot(snap_dir)
    real = snap_dir / "acquisition_manifest.json"
    moved = tmp_path / "elsewhere.json"
    moved.write_bytes(real.read_bytes())
    real.unlink()
    os.symlink(moved, real)
    assert verify_cache(snap_dir) == ["special-file-in-cache:acquisition_manifest.json"]


def test_missing_config_is_refused(tmp_path):
    snap_dir, snapshot = acquired(tmp_path)
    doc = approve(snapshot)
    thaw_snapshot(snap_dir)
    (snap_dir / "config.json").unlink()
    report = run(snap_dir, snapshot, doc)
    assert "config-missing:config.json is required for a stock load" in report.issues


# ── Custom code ───────────────────────────────────────────────────────


@pytest.mark.parametrize(
    ("config", "needle"),
    [
        ({"model_type": "tiny", "trust_remote_code": True}, "trust-remote-code-required"),
        ({"model_type": "tiny", "auto_map": {"AutoModel": "x.Y"}}, "remote-code-required"),
        ({"hidden_size": 8}, "config-missing-model-type"),
    ],
)
def test_custom_code_config_is_refused(tmp_path, config, needle):
    snap_dir, snapshot = acquired(tmp_path)
    doc = approve(snapshot)
    thaw_snapshot(snap_dir)
    (snap_dir / "config.json").write_text(json.dumps(config))
    report = run(snap_dir, snapshot, doc)
    assert any(needle in i for i in report.issues), report.issues


def test_trust_remote_code_string_true_is_refused(tmp_path):
    snap_dir, snapshot = acquired(tmp_path)
    thaw_snapshot(snap_dir)
    (snap_dir / "config.json").write_text(
        json.dumps({"model_type": "tiny", "trust_remote_code": "yes"})
    )
    report = run(snap_dir, snapshot, approve(snapshot))
    assert "config-trust-remote-code-not-false:config.json" in report.issues


# ── Header sanity (crafted bytes) ─────────────────────────────────────


def _good_header() -> dict:
    return {"w": {"dtype": "F32", "shape": [2], "data_offsets": [0, 8]}}


def test_crafted_valid_header_passes_and_hashes_once(tmp_path):
    path = tmp_path / "model.safetensors"
    crafted_safetensors(path, _good_header(), b"\x00" * 8)
    summary, issues = validate_safetensors_file(path, limits())
    assert issues == []
    assert summary is not None and summary.tensor_names == ("w",) and summary.data_bytes == 8
    import hashlib

    assert summary.sha256 == hashlib.sha256(path.read_bytes()).hexdigest()


def test_header_length_beyond_file_is_refused(tmp_path):
    path = tmp_path / "model.safetensors"
    path.write_bytes(struct.pack("<Q", 1 << 40) + b"{}")
    _, issues = validate_safetensors_file(path, limits())
    assert any(
        i.startswith("safetensors-header-too-large")
        or i.startswith("safetensors-header-exceeds-file")
        for i in issues
    )


def test_header_length_over_limit_is_refused_before_parse(tmp_path):
    path = tmp_path / "model.safetensors"
    raw = json.dumps(_good_header()).encode()
    path.write_bytes(struct.pack("<Q", len(raw)) + raw + b"\x00" * 8)
    _, issues = validate_safetensors_file(path, limits(max_header_bytes=16))
    assert issues == [f"safetensors-header-too-large:model.safetensors:{len(raw)}>16"]


def test_trailing_bytes_after_declared_tensors_are_refused(tmp_path):
    path = tmp_path / "model.safetensors"
    crafted_safetensors(path, _good_header(), b"\x00" * 8 + b"SMUGGLED")
    _, issues = validate_safetensors_file(path, limits())
    assert issues == ["safetensors-trailing-bytes:model.safetensors:8"]


def test_offset_gap_and_overlap_are_refused(tmp_path):
    path = tmp_path / "model.safetensors"
    gap = {
        "a": {"dtype": "F32", "shape": [1], "data_offsets": [0, 4]},
        "b": {"dtype": "F32", "shape": [1], "data_offsets": [8, 12]},
    }
    crafted_safetensors(path, gap, b"\x00" * 12)
    _, issues = validate_safetensors_file(path, limits())
    assert any(i.startswith("safetensors-offset-gap-or-overlap") for i in issues)
    overlap = {
        "a": {"dtype": "F32", "shape": [2], "data_offsets": [0, 8]},
        "b": {"dtype": "F32", "shape": [2], "data_offsets": [4, 12]},
    }
    crafted_safetensors(path, overlap, b"\x00" * 12)
    _, issues = validate_safetensors_file(path, limits())
    assert any(i.startswith("safetensors-offset-gap-or-overlap") for i in issues)


def test_declared_size_not_matching_shape_dtype_is_refused(tmp_path):
    path = tmp_path / "model.safetensors"
    crafted_safetensors(
        path, {"w": {"dtype": "F32", "shape": [2], "data_offsets": [0, 6]}}, b"\x00" * 6
    )
    _, issues = validate_safetensors_file(path, limits())
    assert any(i.startswith("safetensors-size-mismatch") for i in issues)


def test_disallowed_dtype_is_refused(tmp_path):
    path = tmp_path / "model.safetensors"
    crafted_safetensors(
        path, {"w": {"dtype": "OBJECT", "shape": [1], "data_offsets": [0, 8]}}, b"\x00" * 8
    )
    _, issues = validate_safetensors_file(path, limits())
    assert "safetensors-dtype-refused:model.safetensors:w:'OBJECT'" in issues


def test_absurd_shape_is_refused_without_reading_data(tmp_path):
    path = tmp_path / "model.safetensors"
    crafted_safetensors(
        path,
        {"w": {"dtype": "F32", "shape": [1 << 30, 1 << 30, 1 << 30], "data_offsets": [0, 8]}},
        b"\x00" * 8,
    )
    _, issues = validate_safetensors_file(path, limits())
    assert any(i.startswith("safetensors-tensor-too-large") for i in issues)
    crafted_safetensors(
        path, {"w": {"dtype": "F32", "shape": [1] * 9, "data_offsets": [0, 4]}}, b"\x00" * 4
    )
    _, issues = validate_safetensors_file(path, limits())
    assert any(i.startswith("safetensors-bad-shape") for i in issues)


def test_non_object_and_deep_headers_are_refused(tmp_path):
    path = tmp_path / "model.safetensors"
    raw = b"[1,2,3]"
    path.write_bytes(struct.pack("<Q", len(raw)) + raw + b"\x00" * 8)
    _, issues = validate_safetensors_file(path, limits())
    assert issues == ["safetensors-header-not-object:model.safetensors"]
    deep = {"w": {"dtype": "F32", "shape": [1], "data_offsets": [0, 4], "x": {"y": {"z": {}}}}}
    crafted_safetensors(path, deep, b"\x00" * 4)
    _, issues = validate_safetensors_file(path, limits())
    assert issues == ["safetensors-header-too-deep:model.safetensors"]


def test_metadata_must_be_a_string_map(tmp_path):
    path = tmp_path / "model.safetensors"
    header = {"__metadata__": {"format": 1}, **_good_header()}
    crafted_safetensors(path, header, b"\x00" * 8)
    _, issues = validate_safetensors_file(path, limits())
    assert "safetensors-metadata-not-string-map:model.safetensors" in issues


def test_empty_tensor_set_is_refused(tmp_path):
    path = tmp_path / "model.safetensors"
    crafted_safetensors(path, {"__metadata__": {"format": "pt"}}, b"")
    _, issues = validate_safetensors_file(path, limits())
    assert any(i.startswith("safetensors-empty") for i in issues)


def test_truncated_and_special_files_are_refused(tmp_path):
    path = tmp_path / "model.safetensors"
    path.write_bytes(b"\x08\x00")
    _, issues = validate_safetensors_file(path, limits())
    assert issues == ["safetensors-truncated:model.safetensors:2"]
    link = tmp_path / "link.safetensors"
    os.symlink(path, link)
    _, issues = validate_safetensors_file(link, limits())
    assert issues == ["weight-special-file:link.safetensors"]


# ── Limits ────────────────────────────────────────────────────────────


def test_per_file_and_aggregate_size_limits(tmp_path):
    snap_dir, snapshot = acquired(tmp_path)
    doc = approve(snapshot)
    size = (snap_dir / "model.safetensors").stat().st_size
    report = run(snap_dir, snapshot, doc, limits=limits(max_file_bytes=size - 1))
    assert f"file-too-large:model.safetensors:{size}>{size - 1}" in report.issues
    total = sum(p.stat().st_size for p in snap_dir.iterdir() if p.is_file())
    report = run(snap_dir, snapshot, doc, limits=limits(max_total_bytes=total - 1))
    assert f"total-too-large:{total}>{total - 1}" in report.issues


def test_shard_tensor_and_file_count_limits(tmp_path):
    snap_dir, snapshot = acquired(tmp_path, sharded=True)
    doc = approve(snapshot)
    report = run(snap_dir, snapshot, doc, limits=limits(max_shards=1))
    assert "too-many-shards:2>1" in report.issues
    report = run(snap_dir, snapshot, doc, limits=limits(max_tensors_total=1))
    assert "too-many-tensors-total:2>1" in report.issues
    report = run(snap_dir, snapshot, doc, limits=limits(max_file_count=3))
    assert any(i.startswith("too-many-files:") for i in report.issues)
    single_dir, _ = acquired(tmp_path / "s", sharded=False)
    _, issues = validate_safetensors_file(
        single_dir / "model.safetensors", limits(max_tensors_per_file=1)
    )
    assert issues == ["safetensors-too-many-tensors:model.safetensors:2>1"]


def test_invalid_limits_fail_closed(tmp_path):
    snap_dir, snapshot = acquired(tmp_path)
    report = run(snap_dir, snapshot, approve(snapshot), limits=limits(max_shards=0))
    assert report.issues == ["non-positive-limit:max_shards"]


# ── Shard / index consistency ─────────────────────────────────────────


def test_missing_shard_referenced_by_index_is_refused(tmp_path):
    snap_dir, snapshot = acquired(tmp_path, sharded=True)
    doc = approve(snapshot)
    thaw_snapshot(snap_dir)
    (snap_dir / "model-00002-of-00002.safetensors").unlink()
    report = run(snap_dir, snapshot, doc)
    assert "missing-file:model-00002-of-00002.safetensors" in report.issues
    assert any("shard-numbering-inconsistent" in i for i in report.issues)


def test_index_tensor_mismatch_is_refused(tmp_path):
    snap_dir, _ = acquired(tmp_path, sharded=True)
    thaw_snapshot(snap_dir)
    index = json.loads((snap_dir / "model.safetensors.index.json").read_text())
    index["weight_map"]["ghost"] = "model-00001-of-00002.safetensors"
    del index["weight_map"]["b"]
    (snap_dir / "model.safetensors.index.json").write_text(json.dumps(index))
    roles, _ = validate_snapshot_files(snap_dir, limits())
    _, issues = validate_weight_set(snap_dir, roles, limits())
    assert "index-tensor-missing:ghost" in issues
    assert "tensor-not-in-index:b" in issues


def test_index_pointing_outside_the_snapshot_is_refused(tmp_path):
    snap_dir, _ = acquired(tmp_path, sharded=True)
    thaw_snapshot(snap_dir)
    index = json.loads((snap_dir / "model.safetensors.index.json").read_text())
    index["weight_map"]["a"] = "../../etc/model-00001-of-00002.safetensors"
    (snap_dir / "model.safetensors.index.json").write_text(json.dumps(index))
    roles, _ = validate_snapshot_files(snap_dir, limits())
    _, issues = validate_weight_set(snap_dir, roles, limits())
    assert any(i.startswith("weight-index-unsafe-shard") for i in issues)


def test_shards_without_index_and_index_without_shards_are_refused(tmp_path):
    snap_dir, _ = acquired(tmp_path, sharded=True)
    thaw_snapshot(snap_dir)
    (snap_dir / "model.safetensors.index.json").unlink()
    roles, _ = validate_snapshot_files(snap_dir, limits())
    _, issues = validate_weight_set(snap_dir, roles, limits())
    assert "weight-index-missing:model.safetensors.index.json" in issues
    single_dir, _ = acquired(tmp_path / "s")
    thaw_snapshot(single_dir)
    (single_dir / "model.safetensors.index.json").write_text(json.dumps({"weight_map": {}}))
    roles, _ = validate_snapshot_files(single_dir, limits())
    _, issues = validate_weight_set(single_dir, roles, limits())
    assert "weight-index-without-shards:['model.safetensors.index.json']" in issues


def test_duplicate_tensor_across_shards_is_refused(tmp_path):
    snap_dir, _ = acquired(tmp_path, sharded=True)
    thaw_snapshot(snap_dir)
    save_file(
        {"a": np.ones((3,), dtype=np.float16)}, str(snap_dir / "model-00002-of-00002.safetensors")
    )
    roles, _ = validate_snapshot_files(snap_dir, limits())
    _, issues = validate_weight_set(snap_dir, roles, limits())
    assert any(i.startswith("duplicate-tensor-across-shards:a") for i in issues)


# ── Approval ──────────────────────────────────────────────────────────


def test_missing_snapshot_document_is_refused(tmp_path):
    snap_dir, snapshot = acquired(tmp_path)
    report = run(snap_dir, snapshot, None)
    assert not report.ok
    assert any(i.startswith("approval-missing") for i in report.issues)


@pytest.mark.parametrize(
    "up_to", ["metadata_unverified", "security_reviewed", "benchmark_qualified"]
)
def test_insufficient_approval_state_is_refused(tmp_path, up_to):
    snap_dir, snapshot = acquired(tmp_path)
    doc = approve(snapshot, up_to=up_to) if up_to != "metadata_unverified" else snapshot
    report = run(snap_dir, snapshot, doc)
    assert not report.ok
    assert f"approval-insufficient:{up_to}<approved_for_adaptation" in report.issues


def test_required_state_is_configurable_but_closed(tmp_path):
    snap_dir, snapshot = acquired(tmp_path)
    doc = approve(snapshot, up_to="security_reviewed")
    assert run(snap_dir, snapshot, doc, required_state="security_reviewed").ok
    report = run(snap_dir, snapshot, doc, required_state="totally_fine")
    assert "unknown-required-state:'totally_fine'" in report.issues


def test_forged_state_without_chain_is_refused(tmp_path):
    snap_dir, snapshot = acquired(tmp_path)
    forged = {**snapshot, "approvalState": "approved_for_adaptation"}
    report = run(snap_dir, snapshot, forged)
    assert (
        "approval-chain-does-not-reach-state:'metadata_unverified'!='approved_for_adaptation'"
        in report.issues
    )


def test_unsigned_and_tampered_approval_records_are_refused(tmp_path):
    snap_dir, snapshot = acquired(tmp_path)
    doc = approve(snapshot)
    stripped = {**doc, "approvals": [{**a, "signature": None} for a in doc["approvals"]]}
    report = run(snap_dir, snapshot, stripped)
    assert any("unsigned-approval" in i for i in report.issues)
    retitled = {**doc, "approvals": [{**a, "reviewer": "mallory"} for a in doc["approvals"]]}
    report = run(snap_dir, snapshot, retitled)
    assert any("signature-mismatch" in i or "payload-digest-mismatch" in i for i in report.issues)


def test_approval_bound_to_other_bytes_is_refused(tmp_path):
    snap_dir, snapshot = acquired(tmp_path)
    other = approve({**snapshot, "weightsDigest": "sha256:" + "9" * 64})
    report = run(snap_dir, snapshot, other)
    assert (
        "snapshot-document-weights-digest-mismatch: approval bound to different bytes"
        in report.issues
    )
    assert any(
        i.endswith("weights-digest-mismatch: approval bound to different bytes")
        and i.startswith("approval[")
        for i in report.issues
    )


def test_snapshot_document_signature_is_verified(tmp_path):
    snap_dir, snapshot = acquired(tmp_path)
    doc = approve(snapshot)
    unsigned = {k: v for k, v in doc.items() if k != "signature"}
    assert "snapshot-document-unsigned" in run(snap_dir, snapshot, unsigned).issues
    edited = {**doc, "candidateId": "cand-someone-else"}
    assert any(
        i.startswith("snapshot-document-signature:") for i in run(snap_dir, snapshot, edited).issues
    )


def test_chain_break_is_refused(tmp_path):
    _, snapshot = acquired(tmp_path)
    doc = approve(snapshot)
    broken = {**doc, "approvals": [doc["approvals"][0], *doc["approvals"][2:]]}
    _, issues = verify_snapshot_approval(
        broken,
        weights_digest=snapshot["weightsDigest"],
        manifest_digest_value=snapshot["fileManifestDigest"],
        keyring=keyring_from_env(),
    )
    assert any(i.startswith("approval[1]:chain-break") for i in issues)


def test_approval_without_keyring_is_unverifiable_and_refused(tmp_path, monkeypatch):
    snap_dir, snapshot = acquired(tmp_path)
    doc = approve(snapshot)
    monkeypatch.delenv("AIVO_TRAINING_RECEIPT_KEY_V1")
    report = validate_weights_supply_chain(
        snap_dir,
        expected_weights_digest=snapshot["weightsDigest"],
        snapshot_document=doc,
    )
    assert not report.ok
    assert any("signature-unverifiable" in i for i in report.issues)


# ── Classification + JSON guards ──────────────────────────────────────


@pytest.mark.parametrize(
    ("name", "role"),
    [
        ("model.safetensors", "weight"),
        ("consolidated.safetensors", "weight"),
        ("model-00003-of-00010.safetensors", "weight"),
        ("model.safetensors.index.json", "weight-index"),
        ("config.json", "config"),
        ("generation_config.json", "config"),
        ("tokenizer.json", "tokenizer"),
        ("tokenizer.model", "tokenizer"),
        ("README.md", "doc"),
        ("LICENSE", "doc"),
        ("acquisition_manifest.json", "sidecar"),
        ("pytorch_model.bin", "unexpected"),
        ("model.pt", "unexpected"),
        ("model-1-of-2.safetensors", "unexpected"),
        ("adapter_model.safetensors", "unexpected"),
        ("sub/config.json", "unexpected"),
        ("README.md.py", "unexpected"),
        ("chat_template.jinja", "tokenizer"),
    ],
)
def test_classify_runtime_file(name, role):
    assert classify_runtime_file(name) == role


def test_json_depth_ceiling_and_symlink_refusal(tmp_path):
    deep = "[" * (MAX_JSON_DEPTH + 5) + "]" * (MAX_JSON_DEPTH + 5)
    path = tmp_path / "config.json"
    path.write_text(deep)
    payload, issues = load_json_guarded(path, 1 << 20)
    assert payload is None and issues == [f"json-too-deep:config.json: nesting>{MAX_JSON_DEPTH}"]
    link = tmp_path / "link.json"
    os.symlink(path, link)
    assert load_json_guarded(link, 1 << 20)[1] == ["json-symlink-refused:link.json"]


def test_manifest_digest_pin_in_verify_cache(tmp_path):
    snap_dir, snapshot = acquired(tmp_path)
    assert verify_cache(snap_dir, expected_manifest_digest=snapshot["fileManifestDigest"]) == []
    issues = verify_cache(snap_dir, expected_manifest_digest="sha256:" + "0" * 64)
    assert len(issues) == 1 and issues[0].startswith("manifest-digest-mismatch:")
    assert manifest_digest(read_manifest(snap_dir)) == snapshot["fileManifestDigest"]
