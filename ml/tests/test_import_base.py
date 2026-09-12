"""ADR 0023 — importing an open-weights snapshot into the receipt system.

The claim under test: an imported model gets a signed, self-verified
receipt bound to the exact snapshot bytes — and everything short of that
(an empty directory, a weightless partial download, a missing signing
key) is refused rather than papered over.
"""

import json

import pytest

from aivo_ml.import_base import (
    ImportRefused,
    build_import_receipt,
    main,
    snapshot_digest,
)
from aivo_ml.receipts import SigningUnavailable, TrainingReceipt, verify_receipt

REVISION = "e" * 40


@pytest.fixture()
def keyed_env(monkeypatch):
    monkeypatch.setenv("AIVO_TRAINING_RECEIPT_KEY_V1", "import-test-key")


def _snapshot(tmp_path, name="snap"):
    snap = tmp_path / name
    snap.mkdir()
    (snap / "config.json").write_text('{"architectures": ["Qwen2ForCausalLM"]}')
    (snap / "model.safetensors").write_bytes(b"\x00weights\x00" * 100)
    (snap / "tokenizer.json").write_text("{}")
    # Download metadata must not enter the content address.
    hidden = snap / ".cache" / "huggingface"
    hidden.mkdir(parents=True)
    (hidden / "download.lock").write_text("junk")
    return snap


def _build(snap, **overrides):
    kwargs = dict(  # noqa: C408
        snapshot=snap,
        model_id="aivo-math",
        model_version="2.5.0+qwen-math-7b-instruct",
        upstream="Qwen/Qwen2.5-Math-7B-Instruct",
        revision=REVISION,
        license_id="Apache-2.0",
        license_ref=None,
        signer="ml-platform",
    )
    kwargs.update(overrides)
    return build_import_receipt(**kwargs)


def test_digest_is_deterministic_and_content_bound(tmp_path):
    snap = _snapshot(tmp_path)
    digest_a, files = snapshot_digest(snap)
    digest_b, _ = snapshot_digest(snap)
    assert digest_a == digest_b
    assert digest_a.startswith("sha256:")
    assert files == 3  # hidden download metadata is not model content

    (snap / "model.safetensors").write_bytes(b"\x00different\x00")
    changed, _ = snapshot_digest(snap)
    assert changed != digest_a


def test_hidden_metadata_does_not_move_the_digest(tmp_path):
    snap = _snapshot(tmp_path)
    before, _ = snapshot_digest(snap)
    (snap / ".cache" / "huggingface" / "extra.lock").write_text("more junk")
    after, _ = snapshot_digest(snap)
    assert after == before


def test_an_empty_or_weightless_snapshot_is_refused(tmp_path):
    empty = tmp_path / "empty"
    empty.mkdir()
    with pytest.raises(ImportRefused, match="nothing to receipt"):
        snapshot_digest(empty)

    partial = tmp_path / "partial"
    partial.mkdir()
    (partial / "config.json").write_text("{}")  # download died before weights
    with pytest.raises(ImportRefused, match="partial download"):
        snapshot_digest(partial)


def test_a_built_receipt_is_signed_and_verifies(tmp_path, keyed_env):
    receipt = _build(_snapshot(tmp_path))
    assert receipt.track == "imported"
    assert verify_receipt(receipt) == []
    digest, files = snapshot_digest(_snapshot(tmp_path, "same-again"))
    assert receipt.artifact_digest == digest
    assert receipt.run.steps_completed == files


def test_no_signing_key_refuses_the_import(tmp_path, monkeypatch):
    monkeypatch.delenv("AIVO_TRAINING_RECEIPT_KEY_V1", raising=False)
    with pytest.raises(SigningUnavailable):
        _build(_snapshot(tmp_path))


def test_an_off_allowlist_license_is_refused_by_the_self_check(tmp_path, keyed_env):
    with pytest.raises(ImportRefused, match="does not verify"):
        _build(_snapshot(tmp_path), license_id="some-community-license")


def test_cli_writes_a_receipt_the_gate_accepts(tmp_path, keyed_env):
    snap = _snapshot(tmp_path)
    out = tmp_path / "receipt.json"
    code = main(
        [
            "--snapshot",
            str(snap),
            "--model-id",
            "aivo-math",
            "--model-version",
            "2.5.0+qwen-math-7b-instruct",
            "--upstream",
            "Qwen/Qwen2.5-Math-7B-Instruct",
            "--revision",
            REVISION,
            "--license",
            "Apache-2.0",
            "--signer",
            "ml-platform",
            "--out",
            str(out),
        ]
    )
    assert code == 0
    loaded = TrainingReceipt.from_dict(json.loads(out.read_text()))
    assert verify_receipt(loaded) == []
