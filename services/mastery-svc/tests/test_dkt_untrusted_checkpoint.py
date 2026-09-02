"""NEW-TORCH-LOAD-PICKLE (CC-30 follow-up): the DKT checkpoint is deserialized
weights-only, so a tampered file cannot run code at load time."""

from __future__ import annotations

import os

import pytest

torch = pytest.importorskip("torch")

from mastery_svc.services import dkt  # noqa: E402


class _Payload:
    """A pickle whose reconstruction has a side effect (writes a marker file)."""

    def __init__(self, marker: str) -> None:
        self.marker = marker

    def __reduce__(self):  # pickle protocol
        return (_touch, (self.marker,))


def _touch(path: str) -> str:
    with open(path, "w", encoding="utf-8") as fh:
        fh.write("executed")
    return path


def _trained_checkpoint(tmp_path) -> str:
    sequences, _ = dkt.synthetic_sequences(num_learners=40, seed=7)
    vocab = dkt.build_vocab(sequences)
    model, _ = dkt.train(sequences, vocab, epochs=1, seed=7)
    path = str(tmp_path / "dkt.pt")
    dkt.save_checkpoint(model, vocab, path, version="dkt-test")
    return path


def test_a_checkpoint_carrying_a_reduce_payload_is_refused_without_executing_it(tmp_path):
    marker = str(tmp_path / "executed.marker")
    path = _trained_checkpoint(tmp_path)
    ckpt = torch.load(path, map_location="cpu", weights_only=True)
    ckpt["planted"] = _Payload(marker)
    tampered = str(tmp_path / "tampered.pt")
    torch.save(ckpt, tampered)

    svc = dkt.DktService()
    assert svc.load(tampered) is False
    assert svc.is_loaded() is False
    assert not os.path.exists(marker), "the planted payload ran at load time"


def test_a_non_dict_checkpoint_is_refused(tmp_path):
    path = str(tmp_path / "list.pt")
    torch.save([1, 2, 3], path)
    svc = dkt.DktService()
    assert svc.load(path) is False
    assert svc.is_loaded() is False


def test_a_clean_checkpoint_still_loads_weights_only(tmp_path):
    path = _trained_checkpoint(tmp_path)
    svc = dkt.DktService()
    assert svc.load(path) is True
    assert svc.version == "dkt-test"
    assert svc.artifact_digest and svc.artifact_digest.startswith("sha256:")
