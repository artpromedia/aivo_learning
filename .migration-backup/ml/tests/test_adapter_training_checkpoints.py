"""CC-30 — the ONE hardened checkpoint loader (gap NEW-TORCH-LOAD-PICKLE).

Every ``torch.load`` in the ml package goes through ``aivo_ml.checkpoints``:
digest verified BEFORE deserialization, ``weights_only=True`` always. These
tests plant the actual defect (a ``__reduce__`` callable that executes at
load time), prove the legacy loader WOULD have run it, and prove the shared
loader refuses it even when the attacker also rewrote the digest sidecar.
"""

from __future__ import annotations

import json
import re
from pathlib import Path

import pytest

from aivo_ml.checkpoints import (
    CheckpointDigestMismatch,
    CheckpointDigestUnavailable,
    CheckpointRefused,
    file_sha256,
    load_payload,
    resolve_expected_digest,
    save_payload,
    sidecar_path,
    write_digest_sidecar,
)
from aivo_ml.receipts import TrainingInputs
from aivo_ml.tokenizer.bpe import train_bpe
from aivo_ml.training.config import ModelConfig, TrainingConfig

torch = pytest.importorskip("torch")

from aivo_ml.training.model import build_model  # noqa: E402
from aivo_ml.training.pretrain import load_checkpoint, save_checkpoint  # noqa: E402
from aivo_ml.training.quantize import load_quantized, quantize_dynamic_int8  # noqa: E402
from aivo_ml.training.sft import SftExample, sft  # noqa: E402

ML_ROOT = Path(__file__).resolve().parents[1]
ARTIFACT_DIR = ML_ROOT / "artifacts" / "aivo-educore-v0.1.0"


def _model_config(vocab: int = 64) -> ModelConfig:
    return ModelConfig(vocab_size=vocab, hidden_size=32, num_layers=2, num_heads=4, max_seq_len=64)


def _payload(vocab: int = 64) -> dict:
    torch.manual_seed(1)
    model = build_model(_model_config(vocab))
    return {"config": _model_config(vocab).__dict__, "model": model.state_dict()}


# ── the planted defect ─────────────────────────────────────────────────


def _planted_side_effect(marker: str) -> None:
    """What a tampered checkpoint would run at load time (harmless here:
    it only drops a marker file, but it IS arbitrary code)."""
    Path(marker).write_text("executed\n", encoding="utf-8")


class PlantedPayload:
    def __init__(self, marker: str):
        self.marker = marker

    def __reduce__(self):
        return (_planted_side_effect, (self.marker,))


def test_legacy_loader_would_execute_the_planted_reduce_callable(tmp_path):
    """Control: the defect is real. ``weights_only=False`` runs the callable."""
    marker = tmp_path / "legacy-marker"
    target = tmp_path / "planted.pt"
    torch.save({"model": {}, "planted": PlantedPayload(str(marker))}, target)
    assert not marker.exists()
    torch.load(target, map_location="cpu", weights_only=False)  # the defect under test
    assert marker.exists(), "the legacy loader executed the planted callable"


def test_planted_pickle_payload_is_refused_even_with_a_matching_digest(tmp_path):
    marker = tmp_path / "hardened-marker"
    target = tmp_path / "planted.pt"
    torch.save({"model": {}, "planted": PlantedPayload(str(marker))}, target)
    # The attacker also writes a correct sidecar: the digest check passes,
    # the weights-only unpickler still refuses the callable.
    write_digest_sidecar(target)
    with pytest.raises(CheckpointRefused, match="checkpoint-unsafe-payload"):
        load_payload(target)
    assert not marker.exists(), "the hardened loader must never execute a checkpoint"
    # ...and with the digest handed in explicitly by a "receipt".
    with pytest.raises(CheckpointRefused, match="checkpoint-unsafe-payload"):
        load_payload(target, file_sha256(target))
    assert not marker.exists()


# ── digest verification before deserialization ─────────────────────────


def test_save_payload_writes_a_sidecar_and_round_trips(tmp_path):
    target = tmp_path / "model.pt"
    digest = save_payload(target, _payload())
    assert sidecar_path(target).read_text().strip() == digest == file_sha256(target)
    assert resolve_expected_digest(target) == (digest, "sidecar")
    loaded = load_payload(target)
    assert set(loaded) == {"config", "model"}
    assert loaded["config"]["vocab_size"] == 64
    assert not (tmp_path / "model.pt.tmp").exists()  # atomic write left no temp file


def test_a_byte_flip_is_refused_before_torch_load_is_ever_called(tmp_path, monkeypatch):
    target = tmp_path / "model.pt"
    save_payload(target, _payload())
    data = bytearray(target.read_bytes())
    data[len(data) // 2] ^= 0xFF
    target.write_bytes(bytes(data))

    def never(*_args, **_kwargs):
        raise AssertionError("torch.load must not run on unverified bytes")

    monkeypatch.setattr("aivo_ml.checkpoints._weights_only_load", never)
    with pytest.raises(CheckpointDigestMismatch, match="checkpoint-digest-mismatch"):
        load_payload(target)


def test_an_explicit_digest_overrides_the_sidecar_and_a_wrong_one_refuses(tmp_path, monkeypatch):
    target = tmp_path / "model.pt"
    digest = save_payload(target, _payload())
    assert resolve_expected_digest(target, digest) == (digest, "explicit")
    assert resolve_expected_digest(target, digest.split(":")[1]) == (digest, "explicit")
    monkeypatch.setattr(
        "aivo_ml.checkpoints._weights_only_load",
        lambda *_a, **_k: (_ for _ in ()).throw(AssertionError("must not deserialize")),
    )
    with pytest.raises(CheckpointDigestMismatch):
        load_payload(target, "sha256:" + "0" * 64)
    with pytest.raises(CheckpointDigestUnavailable, match="expected-digest-malformed"):
        load_payload(target, "not-a-digest")


def test_bytes_with_no_digest_source_are_refused_not_trusted(tmp_path):
    target = tmp_path / "loose.pt"
    torch.save(_payload(), target)  # a raw save: no sidecar, no receipt
    with pytest.raises(CheckpointDigestUnavailable, match="checkpoint-digest-unavailable"):
        load_payload(target)
    with pytest.raises(CheckpointRefused, match="checkpoint-missing"):
        load_payload(tmp_path / "absent.pt", "sha256:" + "0" * 64)


def test_a_sibling_signed_receipt_resolves_model_pt_and_a_wrong_one_refuses(tmp_path):
    target = tmp_path / "model.pt"
    torch.save(_payload(), target)
    (tmp_path / "receipt.json").write_text(json.dumps({"artifactDigest": file_sha256(target)}))
    assert resolve_expected_digest(target)[1] == "receipt"
    assert "model" in load_payload(target)
    (tmp_path / "receipt.json").write_text(json.dumps({"artifactDigest": "sha256:" + "1" * 64}))
    with pytest.raises(CheckpointDigestMismatch):
        load_payload(target)
    (tmp_path / "receipt.json").write_text(json.dumps({"status": "completed"}))
    with pytest.raises(CheckpointDigestUnavailable, match="sibling-receipt-has-no-artifactDigest"):
        load_payload(target)
    # Only `model.pt` may lean on a sibling receipt.
    other = tmp_path / "checkpoint.pt"
    torch.save(_payload(), other)
    with pytest.raises(CheckpointDigestUnavailable):
        load_payload(other)


def test_a_non_mapping_payload_is_refused(tmp_path):
    target = tmp_path / "tensor.pt"
    torch.save(torch.zeros(3), target)
    write_digest_sidecar(target)
    with pytest.raises(CheckpointRefused, match="checkpoint-not-a-mapping"):
        load_payload(target)
    with pytest.raises(CheckpointRefused, match="payload-not-a-mapping"):
        save_payload(tmp_path / "x.pt", torch.zeros(1))  # type: ignore[arg-type]


# ── every existing round-trip still works, and every tamper is refused ──


def _training_config(**overrides) -> TrainingConfig:
    base = dict(  # noqa: C408
        run_name="loader-test",
        model=_model_config(),
        batch_size=2,
        seq_len=16,
        max_steps=4,
        checkpoint_every=2,
        log_every=100,
    )
    base.update(overrides)
    return TrainingConfig(**base)


def test_pretrain_checkpoint_round_trip_and_tamper(tmp_path):
    config = _training_config()
    model = build_model(config.model)
    optimizer = torch.optim.AdamW(model.parameters(), lr=1e-3)
    target = save_checkpoint(tmp_path / "checkpoint.pt", model, optimizer, 7, 21, config)
    assert sidecar_path(target).is_file()
    restored = load_checkpoint(target, build_model(config.model), optimizer, config)
    assert (restored.step, restored.data_index) == (7, 21)
    # explicit receipt digest wins over the sidecar
    load_checkpoint(target, build_model(config.model), optimizer, config, file_sha256(target))
    with pytest.raises(CheckpointDigestMismatch):
        load_checkpoint(target, build_model(config.model), optimizer, config, "sha256:" + "2" * 64)
    target.write_bytes(target.read_bytes() + b"\x00")
    with pytest.raises(CheckpointDigestMismatch):
        load_checkpoint(target, build_model(config.model), optimizer, config)


def test_sft_refuses_a_tampered_init_artifact_and_records_it(tmp_path):
    tokenizer = train_bpe(
        ["adding two numbers gives a sum " * 4, "place value tells digits " * 4], 300
    )
    config = _training_config(model=_model_config(tokenizer.vocab_size), max_steps=2)
    init = tmp_path / "init.pt"
    save_payload(
        init, {"config": config.model.__dict__, "model": build_model(config.model).state_dict()}
    )
    init.write_bytes(init.read_bytes() + b"\x00")
    inputs = TrainingInputs(
        corpus_manifest_digest="sha256:" + "a" * 64,
        tokenizer_digest="sha256:" + "b" * 64,
        config_digest=config.digest(),
    )
    result = sft(
        config,
        tokenizer,
        [SftExample("adding two", "numbers gives a sum")],
        inputs,
        tmp_path / "sft",
        init_from=init,
    )
    assert result.receipt.run.status == "failed"
    assert "checkpoint-digest-mismatch" in (result.receipt.run.failure_reason or "")


def test_quantize_source_and_quantized_artifact_go_through_the_loader(tmp_path):
    config = _training_config()
    artifact = tmp_path / "model.pt"
    save_payload(
        artifact, {"config": config.model.__dict__, "model": build_model(config.model).state_dict()}
    )
    with pytest.raises(CheckpointDigestMismatch):
        quantize_dynamic_int8(
            artifact, config.model, tmp_path / "q.pt", expected_digest="sha256:" + "3" * 64
        )
    report = quantize_dynamic_int8(
        artifact, config.model, tmp_path / "q.pt", expected_digest=file_sha256(artifact)
    )
    assert sidecar_path(tmp_path / "q.pt").is_file()
    load_quantized(tmp_path / "q.pt", config.model, report.quantized_artifact_digest)
    (tmp_path / "q.pt").write_bytes((tmp_path / "q.pt").read_bytes() + b"\x00")
    with pytest.raises(CheckpointDigestMismatch):
        load_quantized(tmp_path / "q.pt", config.model)


def test_committed_toy_artifacts_load_through_the_hardened_loader():
    """The committed CPU artifacts carry a sibling signed receipt; they need
    no re-export (their payloads are tensors and primitives only)."""
    for stage in ("pretrain", "sft"):
        receipt = json.loads((ARTIFACT_DIR / stage / "receipt.json").read_text())
        payload = load_payload(ARTIFACT_DIR / stage / "model.pt", receipt["artifactDigest"])
        assert set(payload) == {"config", "model"}


def test_no_torch_load_survives_outside_the_shared_loader():
    """A regression pin on the gap itself: no ``weights_only=False`` anywhere
    in ml, and every ``torch.load(`` outside ``checkpoints.py`` is gone."""
    offenders_false: list[str] = []
    offenders_load: list[str] = []
    for root in (ML_ROOT / "src", ML_ROOT / "scripts", ML_ROOT / "runtime"):
        if not root.exists():
            continue
        for file in root.rglob("*.py"):
            text = file.read_text(encoding="utf-8")
            if "weights_only=False" in text:
                offenders_false.append(str(file.relative_to(ML_ROOT)))
            if file.name != "checkpoints.py" and re.search(r"\btorch\.load\(", text):
                offenders_load.append(str(file.relative_to(ML_ROOT)))
    assert offenders_false == [], offenders_false
    assert offenders_load == [], offenders_load
