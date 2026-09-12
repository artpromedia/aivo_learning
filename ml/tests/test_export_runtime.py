"""Export bundles + the minimal runtime (Phase 5).

The chain under test: a completed, SIGNED run becomes a content-addressed
bundle; the bundle refuses tampering on load; the runtime serves it with
full version attribution on every response.
"""

import json
import threading
import urllib.request

import pytest

from aivo_ml.export import BundleIntegrityError, load_bundle, write_bundle
from aivo_ml.receipts import SigningKeyring, TrainingInputs, sign_receipt

torch = pytest.importorskip("torch")

from aivo_ml.runtime import ModelRuntime, build_server  # noqa: E402
from aivo_ml.tokenizer.bpe import train_bpe  # noqa: E402
from aivo_ml.training.config import ModelConfig, TrainingConfig  # noqa: E402
from aivo_ml.training.pretrain import TokenDataset, pretrain  # noqa: E402

KEYRING = SigningKeyring(keys={1: "export-test-key"}, active_version=1)

TEXTS = [
    "Adding two whole numbers means combining their quantities into a total.",
    "Subtraction finds the difference between two whole numbers.",
    "Place value tells us what each digit in a number is worth.",
]


@pytest.fixture(scope="module")
def completed_run(tmp_path_factory):
    """One tiny completed+signed run shared by the bundle tests."""
    run_dir = tmp_path_factory.mktemp("run")
    tokenizer = train_bpe(TEXTS, vocab_size=350)
    config = TrainingConfig(
        run_name="export-test",
        model=ModelConfig(
            vocab_size=tokenizer.vocab_size,
            hidden_size=32,
            num_layers=2,
            num_heads=4,
            max_seq_len=64,
        ),
        batch_size=2,
        seq_len=16,
        max_steps=6,
        checkpoint_every=100,
        log_every=100,
    )
    tokens = []
    for text in TEXTS:
        tokens.extend(tokenizer.encode(text, add_bos=True, add_eos=True))
    inputs = TrainingInputs(
        corpus_manifest_digest="sha256:" + "a" * 64,
        tokenizer_digest=tokenizer.digest(),
        config_digest=config.digest(),
        data_origin="synthetic",
    )
    result = pretrain(
        config,
        TokenDataset(tokens=tokens, seq_len=config.seq_len),
        inputs,
        run_dir,
        model_version="0.0.1-export-test",
    )
    assert result.receipt.run.status == "completed"
    sign_receipt(result.receipt, "export-test", KEYRING)
    tokenizer.save(run_dir / "tokenizer.json")
    return run_dir, result.receipt, config


def test_bundle_round_trips_and_binds_digests(completed_run, tmp_path):
    run_dir, receipt, config = completed_run
    bundle = write_bundle(run_dir, receipt.to_dict(), tmp_path / "bundle", config.model.__dict__)
    assert bundle.model_id == "aivo-educore"
    assert bundle.artifact_digest == receipt.artifact_digest
    loaded = load_bundle(tmp_path / "bundle")
    assert loaded.bundle_digest == bundle.bundle_digest
    assert loaded.receipt()["signature"]["alg"] == "hmac-sha256"


def test_bundle_refuses_unsigned_receipts(completed_run, tmp_path):
    run_dir, receipt, config = completed_run
    unsigned = receipt.to_dict()
    unsigned["signature"] = None
    with pytest.raises(ValueError, match="unsigned"):
        write_bundle(run_dir, unsigned, tmp_path / "b2", config.model.__dict__)


def test_bundle_refuses_a_receipt_for_different_weights(completed_run, tmp_path):
    run_dir, receipt, config = completed_run
    wrong = receipt.to_dict()
    wrong["artifactDigest"] = "sha256:" + "0" * 64
    with pytest.raises(ValueError, match="does not"):
        write_bundle(run_dir, wrong, tmp_path / "b3", config.model.__dict__)


def test_a_tampered_bundle_is_never_served(completed_run, tmp_path):
    run_dir, receipt, config = completed_run
    write_bundle(run_dir, receipt.to_dict(), tmp_path / "b4", config.model.__dict__)
    weights = tmp_path / "b4" / "model.pt"
    weights.write_bytes(weights.read_bytes() + b"\x00")
    with pytest.raises(BundleIntegrityError):
        load_bundle(tmp_path / "b4")


def test_runtime_attributes_every_response(completed_run, tmp_path):
    run_dir, receipt, config = completed_run
    write_bundle(run_dir, receipt.to_dict(), tmp_path / "b5", config.model.__dict__)
    runtime = ModelRuntime.from_bundle_dir(tmp_path / "b5")
    out = runtime.generate("Adding two", max_new_tokens=8)
    assert out["modelId"] == "aivo-educore"
    assert out["modelVersion"] == "0.0.1-export-test"
    assert out["artifactDigest"] == receipt.artifact_digest
    assert out["usage"]["completionTokens"] <= 8
    # Greedy decoding is deterministic.
    assert runtime.generate("Adding two", max_new_tokens=8)["text"] == out["text"]
    with pytest.raises(ValueError):
        runtime.generate("")


def test_runtime_http_contract(completed_run, tmp_path):
    run_dir, receipt, config = completed_run
    write_bundle(run_dir, receipt.to_dict(), tmp_path / "b6", config.model.__dict__)
    runtime = ModelRuntime.from_bundle_dir(tmp_path / "b6")
    server = build_server(runtime)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        host, port = server.server_address
        health = json.loads(urllib.request.urlopen(f"http://{host}:{port}/healthz").read())
        assert health["modelId"] == "aivo-educore"
        request = urllib.request.Request(
            f"http://{host}:{port}/generate",
            data=json.dumps({"prompt": "Place value", "maxNewTokens": 6}).encode(),
            headers={"content-type": "application/json"},
            method="POST",
        )
        out = json.loads(urllib.request.urlopen(request).read())
        assert out["artifactDigest"] == receipt.artifact_digest
        assert out["usage"]["completionTokens"] <= 6
    finally:
        server.shutdown()
        server.server_close()
