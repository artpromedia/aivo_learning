"""GL-A8-7 — the Track B pipeline, end to end.

Each stage is unit-tested elsewhere. This asserts they COMPOSE: a licensed
manifest flows through dedup and contamination into a tokenizer, then into
a training run, and the artifact that comes out carries a receipt that
binds it back to every one of those inputs.

The corpus here is synthetic and tiny, and the test asserts that this fact
survives the whole pipeline — the resulting model is promotable to offline
and shadow and is REFUSED at staging and above. That is the invariant-19
guarantee working end to end, not a limitation of the test.
"""

import json

import pytest

from aivo_ml.corpus.contamination import quarantine, scan_contamination
from aivo_ml.corpus.dedup import apply_dedup, deduplicate
from aivo_ml.corpus.manifest import (
    CorpusManifest,
    CorpusSource,
    iter_documents,
    require_valid,
    shard_from_file,
)
from aivo_ml.receipts import (
    SigningKeyring,
    TrainingInputs,
    evaluate_promotion,
    sign_receipt,
    verify_receipt,
)
from aivo_ml.tokenizer.bpe import train_bpe

torch = pytest.importorskip("torch")

from aivo_ml.training.config import ModelConfig, TrainingConfig  # noqa: E402
from aivo_ml.training.pretrain import DistributedInfo, TokenDataset, pretrain  # noqa: E402

KEYRING = SigningKeyring(keys={1: "test-key"}, active_version=1)

LESSON_TEXT = [
    "Adding two whole numbers means combining their quantities into a total.",
    "Subtraction finds the difference between two whole numbers.",
    "A fraction represents a part of a whole, written as a numerator over a denominator.",
    "Multiplying a whole number by a fraction scales that number down when the fraction is less than one.",
    "The equals sign means both sides of an equation have the same value.",
    "Place value tells us what each digit in a number is worth.",
]
# A near-duplicate of the first line, and an exact repeat of the second.
NEAR_DUPLICATE = "Adding two whole numbers means combining their quantities into a totals."
EVAL_ITEM = "Place value tells us what each digit in a number is worth."


@pytest.fixture()
def corpus(tmp_path):
    """A licensed, content-addressed corpus on disk."""
    documents = [*LESSON_TEXT, NEAR_DUPLICATE, LESSON_TEXT[1]]
    shard_path = tmp_path / "lessons.jsonl"
    shard_path.write_text(
        "".join(json.dumps({"text": t}) + "\n" for t in documents), encoding="utf-8"
    )
    manifest = CorpusManifest(
        name="aivo-lessons",
        version="0.1.0",
        sources=(
            CorpusSource(
                id="aivo-authored-lessons",
                title="AIVO-authored lesson prose",
                license="CC-BY-4.0",
                provenance="https://example.org/aivo-lessons",
                # Honest: this text was written for the test, not collected.
                data_origin="synthetic",
                shards=(shard_from_file(tmp_path, shard_path),),
            ),
        ),
    )
    return manifest, tmp_path


def test_the_whole_track_b_pipeline_composes(corpus, tmp_path):
    manifest, root = corpus

    # 1. The licence gate runs before anything reads a byte of text.
    require_valid(manifest)

    documents = list(iter_documents(manifest, root))
    assert len(documents) == 8
    indexed = [(f"doc-{i}", text) for i, (_, text) in enumerate(documents)]

    # 2. Dedup finds both the exact repeat and the near-duplicate.
    dedup = deduplicate(indexed, threshold=0.7)
    assert dedup.exact_duplicates == 1
    assert dedup.near_duplicates == 1
    deduped = list(apply_dedup(indexed, dedup))
    assert len(deduped) == 6

    # 3. Contamination: the eval item is verbatim in the corpus, so the
    #    corpus document is quarantined and the eval item survives.
    contamination = scan_contamination(deduped, [("eval-1", EVAL_ITEM)], n=5)
    assert not contamination.is_clean
    clean = list(quarantine(deduped, contamination))
    assert len(clean) == 5
    assert EVAL_ITEM not in [t for _, t in clean]

    # 4. Tokenizer trained on the cleaned corpus.
    tokenizer = train_bpe([t for _, t in clean], vocab_size=400)
    assert tokenizer.vocab_size > 260
    for _, text in clean:
        assert tokenizer.round_trips(text)

    # 5. Training on the tokenized stream.
    tokens: list[int] = []
    for _, text in clean:
        tokens.extend(tokenizer.encode(text, add_bos=True, add_eos=True))
    config = TrainingConfig(
        run_name="e2e",
        model=ModelConfig(
            vocab_size=tokenizer.vocab_size,
            hidden_size=32,
            num_layers=2,
            num_heads=4,
            max_seq_len=64,
        ),
        batch_size=2,
        seq_len=16,
        max_steps=15,
        checkpoint_every=10,
        log_every=5,
    )
    inputs = TrainingInputs(
        corpus_manifest_digest=manifest.digest(),
        tokenizer_digest=tokenizer.digest(),
        config_digest=config.digest(),
        dedup_report_digest=dedup.digest(),
        contamination_report_digest=contamination.digest(),
        data_origin=manifest.data_origin(),
    )
    result = pretrain(
        config,
        TokenDataset(tokens=tokens, seq_len=config.seq_len),
        inputs,
        tmp_path / "run",
        info=DistributedInfo(),
    )

    # 6. The receipt binds the artifact back to every stage above.
    assert result.receipt.run.status == "completed"
    receipt = sign_receipt(result.receipt, "ml-platform", KEYRING)
    assert verify_receipt(receipt, KEYRING) == []
    assert receipt.inputs.corpus_manifest_digest == manifest.digest()
    assert receipt.inputs.tokenizer_digest == tokenizer.digest()
    assert receipt.inputs.dedup_report_digest == dedup.digest()
    assert receipt.inputs.contamination_report_digest == contamination.digest()

    # 7. And the corpus being synthetic follows the artifact all the way to
    #    the promotion gate. This is invariant 19 holding end to end.
    assert receipt.inputs.data_origin == "synthetic"
    assert evaluate_promotion(receipt, "offline", KEYRING).allowed
    assert evaluate_promotion(receipt, "shadow", KEYRING).allowed
    for stage in ("staging", "canary", "production"):
        decision = evaluate_promotion(receipt, stage, KEYRING)
        assert not decision.allowed
        assert "corpus-data-origin-not-real:synthetic" in decision.blockers


def test_an_unlicensed_source_stops_the_pipeline_at_the_first_gate(corpus):
    manifest, _ = corpus
    import dataclasses

    unlicensed = dataclasses.replace(
        manifest,
        sources=(dataclasses.replace(manifest.sources[0], license=""),),
    )
    from aivo_ml.corpus.manifest import CorpusRejected

    # Nothing downstream ever sees this text.
    with pytest.raises(CorpusRejected):
        require_valid(unlicensed)


def test_changing_any_stage_changes_the_receipts_binding(corpus, tmp_path):
    """The receipt is only useful if it actually tracks its inputs."""
    manifest, root = corpus
    documents = [(f"doc-{i}", t) for i, (_, t) in enumerate(iter_documents(manifest, root))]

    baseline = deduplicate(documents, threshold=0.7).digest()
    # A different threshold is a different control, and says so.
    assert deduplicate(documents, threshold=0.95).digest() != baseline

    tokenizer_small = train_bpe([t for _, t in documents], vocab_size=300)
    tokenizer_large = train_bpe([t for _, t in documents], vocab_size=400)
    assert tokenizer_small.digest() != tokenizer_large.digest()
