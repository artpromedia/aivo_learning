"""Phase 5 toolchain: SFT (masked supervision), DPO (preference), dynamic
int8 quantization, and the tokenizer-manifest binding."""

import json

import pytest

from aivo_ml.corpus.manifest import CorpusManifest, CorpusSource, shard_from_file
from aivo_ml.receipts import TrainingInputs
from aivo_ml.tokenizer.bpe import train_bpe
from aivo_ml.tokenizer.manifest_tokenizer import train_tokenizer_from_manifest

torch = pytest.importorskip("torch")

from aivo_ml.training.config import ModelConfig, TrainingConfig  # noqa: E402
from aivo_ml.training.dpo import PreferencePair, dpo, dpo_loss  # noqa: E402
from aivo_ml.training.quantize import quantize_dynamic_int8  # noqa: E402
from aivo_ml.training.sft import (  # noqa: E402
    IGNORE_INDEX,
    SftExample,
    encode_example,
    load_sft_examples,
    sft,
)

TEXTS = [
    "Adding two whole numbers means combining their quantities into a total.",
    "Subtraction finds the difference between two whole numbers.",
    "Place value tells us what each digit in a number is worth.",
]


def _tokenizer():
    return train_bpe(TEXTS, vocab_size=350)


def _config(vocab_size, steps=8):
    return TrainingConfig(
        run_name="post-training-test",
        model=ModelConfig(
            vocab_size=vocab_size, hidden_size=32, num_layers=2, num_heads=4, max_seq_len=64
        ),
        batch_size=2,
        seq_len=32,
        max_steps=steps,
        checkpoint_every=100,
        log_every=100,
    )


def _inputs(config):
    return TrainingInputs(
        corpus_manifest_digest="sha256:" + "a" * 64,
        tokenizer_digest="sha256:" + "b" * 64,
        config_digest=config.digest(),
        data_origin="synthetic",
    )


# ── SFT ──────────────────────────────────────────────────────────────


def test_sft_masks_the_prompt_and_grades_only_the_response():
    tokenizer = _tokenizer()
    example = SftExample(prompt="What is 2 + 3?", response="2 + 3 = 5.")
    encoded = encode_example(tokenizer, example, seq_len=48)
    assert encoded is not None
    ids, labels = encoded
    prompt_len = len(tokenizer.encode(example.prompt, add_bos=True))
    assert all(v == IGNORE_INDEX for v in labels[:prompt_len])
    assert labels[prompt_len:] == ids[prompt_len:]
    # A response that cannot fit at all is refused, not silently truncated.
    assert encode_example(tokenizer, example, seq_len=prompt_len - 1) is None


def test_sft_completes_and_learns(tmp_path):
    tokenizer = _tokenizer()
    config = _config(tokenizer.vocab_size, steps=12)
    examples = [
        SftExample(prompt="Q: sum of 2 and 3?", response="A: 5"),
        SftExample(prompt="Q: sum of 1 and 1?", response="A: 2"),
    ]
    result = sft(
        config, tokenizer, examples, _inputs(config), tmp_path, model_version="0.0.1-sft-test"
    )
    assert result.receipt.run.status == "completed"
    assert result.receipt.notes == "post-training:sft"
    assert result.artifact_path is not None and result.artifact_path.exists()
    assert result.receipt.artifact_digest.startswith("sha256:")
    assert result.final_loss is not None


def test_sft_records_failure_instead_of_raising(tmp_path):
    tokenizer = _tokenizer()
    config = _config(tokenizer.vocab_size)
    result = sft(config, tokenizer, [], _inputs(config), tmp_path)
    assert result.receipt.run.status == "failed"
    assert "no SFT example" in result.receipt.run.failure_reason


def test_load_sft_examples_refuses_malformed_lines(tmp_path):
    path = tmp_path / "sft.jsonl"
    path.write_text(
        json.dumps({"prompt": "p", "response": "r"}) + "\n" + json.dumps({"prompt": "p"}) + "\n",
        encoding="utf-8",
    )
    with pytest.raises(ValueError, match="line 2"):
        load_sft_examples(path)


# ── DPO ──────────────────────────────────────────────────────────────


def test_dpo_loss_prefers_the_chosen_response():
    chosen = torch.tensor([0.0])
    rejected = torch.tensor([0.0])
    loss_neutral, margin_neutral = dpo_loss(chosen, rejected, chosen, rejected, beta=0.1)
    loss_better, margin_better = dpo_loss(
        torch.tensor([1.0]), torch.tensor([-1.0]), chosen, rejected, beta=0.1
    )
    assert margin_neutral == 0.0
    assert margin_better > 0
    assert float(loss_better) < float(loss_neutral)


def test_dpo_completes_and_moves_the_margin(tmp_path):
    tokenizer = _tokenizer()
    config = _config(tokenizer.vocab_size, steps=15)
    pairs = [
        PreferencePair(
            prompt="Explain addition.",
            chosen="Adding numbers combines their quantities into a total.",
            rejected="Whatever. Numbers are fake.",
        )
    ]
    result = dpo(
        config, tokenizer, pairs, _inputs(config), tmp_path, model_version="0.0.1-dpo-test"
    )
    assert result.receipt.run.status == "completed"
    assert result.receipt.notes == "post-training:dpo"
    assert result.final_margin is not None and result.final_margin > 0
    assert result.artifact_path is not None and result.artifact_path.exists()


def test_dpo_records_failure_for_empty_pairs(tmp_path):
    tokenizer = _tokenizer()
    config = _config(tokenizer.vocab_size)
    result = dpo(config, tokenizer, [], _inputs(config), tmp_path)
    assert result.receipt.run.status == "failed"


# ── Quantization ─────────────────────────────────────────────────────


def test_quantization_reports_measured_size_and_loss(tmp_path):
    tokenizer = _tokenizer()
    config = _config(tokenizer.vocab_size)
    from aivo_ml.training.model import build_model

    model = build_model(config.model)
    artifact = tmp_path / "model.pt"
    # CC-30 (NEW-TORCH-LOAD-PICKLE): artifacts are written through the shared
    # saver so the digest-verified, weights-only loader can read them back; a
    # bare torch.save with no digest source is refused by quantize.
    from aivo_ml.checkpoints import save_payload

    save_payload(artifact, {"config": config.model.__dict__, "model": model.state_dict()})

    tokens = tokenizer.encode(" ".join(TEXTS))
    batch = [tokens[: config.seq_len + 1]]
    report = quantize_dynamic_int8(
        artifact, config.model, tmp_path / "model-int8.pt", eval_batches=[batch]
    )
    assert report.quantized_artifact_digest.startswith("sha256:")
    assert report.quantized_artifact_digest != report.source_artifact_digest
    assert report.quantized_bytes < report.source_bytes  # int8 linears shrink
    assert report.eval_loss_before is not None and report.eval_loss_after is not None
    assert report.digest().startswith("sha256:")
    # The quantized artifact round-trips through the safe loader.
    from aivo_ml.training.quantize import load_quantized

    reloaded = load_quantized(tmp_path / "model-int8.pt", config.model)
    out = reloaded(torch.tensor([batch[0][:8]], dtype=torch.long))
    assert out["logits"].shape[-1] == config.model.vocab_size
    # Without an eval stream the report says so instead of claiming parity.
    bare = quantize_dynamic_int8(artifact, config.model, tmp_path / "bare-int8.pt")
    assert bare.eval_loss_delta is None


# ── Tokenizer-manifest binding ───────────────────────────────────────


def test_tokenizer_provenance_binds_to_the_manifest(tmp_path):
    shard_path = tmp_path / "texts.jsonl"
    shard_path.write_text("".join(json.dumps({"text": t}) + "\n" for t in TEXTS), encoding="utf-8")
    manifest = CorpusManifest(
        name="tok-src",
        version="1",
        sources=(
            CorpusSource(
                id="tok-source",
                title="Tokenizer corpus",
                license="CC-BY-4.0",
                provenance="https://example.org",
                data_origin="synthetic",
                shards=(shard_from_file(tmp_path, shard_path),),
            ),
        ),
    )
    tokenizer, provenance = train_tokenizer_from_manifest(manifest, tmp_path, vocab_size=350)
    assert provenance.corpus_manifest_digest == manifest.digest()
    assert provenance.tokenizer_digest == tokenizer.digest()
    assert provenance.documents_seen == len(TEXTS)

    import dataclasses

    unlicensed = dataclasses.replace(
        manifest, sources=(dataclasses.replace(manifest.sources[0], license=""),)
    )
    from aivo_ml.corpus.manifest import CorpusRejected

    with pytest.raises(CorpusRejected):
        train_tokenizer_from_manifest(unlicensed, tmp_path, vocab_size=350)
