"""GL-A8-7 — the Track B byte-level BPE tokenizer.

The property that matters most for this product is that the tokenizer
cannot fail on a learner's real input. Everything else — vocabulary size,
determinism, persistence — supports that or supports binding the tokenizer
into a training receipt.
"""

import json

import pytest

from aivo_ml.tokenizer.bpe import (
    BYTE_VOCAB_SIZE,
    SPECIAL_TOKENS,
    BpeTokenizer,
    TokenizerError,
    train_bpe,
)

CORPUS = [
    "the cat sat on the mat",
    "the cat ate the fish",
    "a dog sat on a log",
    "the fish swam in the pond",
    "the dog and the cat sat",
] * 6


def _tokenizer(vocab_size=300):
    return train_bpe(CORPUS, vocab_size=vocab_size)


def test_vocab_size_is_the_total_the_embedding_matrix_needs():
    tok = _tokenizer(300)
    assert tok.vocab_size == BYTE_VOCAB_SIZE + len(SPECIAL_TOKENS) + len(tok.merges)
    assert tok.vocab_size <= 300


def test_a_vocab_size_at_or_below_the_floor_is_rejected():
    # Refused rather than silently producing a merge-free tokenizer.
    with pytest.raises(TokenizerError, match="must exceed"):
        train_bpe(CORPUS, vocab_size=BYTE_VOCAB_SIZE)


def test_training_on_an_empty_corpus_is_an_error_not_an_empty_tokenizer():
    with pytest.raises(TokenizerError, match="empty corpus"):
        train_bpe([], vocab_size=300)


def test_the_merge_list_is_never_padded_to_hit_a_requested_size():
    # This corpus cannot support 5000 merges; the tokenizer comes out
    # smaller rather than inventing rules the text does not justify.
    tok = train_bpe(CORPUS, vocab_size=5000)
    assert tok.vocab_size < 5000


def test_training_is_deterministic():
    # Same corpus, same tokenizer — which is what makes the digest a
    # meaningful identity for a receipt to bind.
    assert _tokenizer().digest() == _tokenizer().digest()
    assert _tokenizer().merges == _tokenizer().merges


def test_a_different_corpus_produces_a_different_digest():
    other = train_bpe(["completely different text about geology"] * 30, vocab_size=300)
    assert other.digest() != _tokenizer().digest()


@pytest.mark.parametrize(
    "text",
    [
        "the cat sat on the mat",
        "",
        "   ",
        "Ω ≈ ∫ f(x) dx",  # mathematical notation
        "café naïve résumé",  # diacritics
        "学习是一个过程",  # non-latin script
        "🎉 great job! 🌟",  # emoji
        "Ã©Ã Ã¨",  # mojibake from a bad paste
        "a" * 1000,
        "line one\nline two\ttabbed",
    ],
)
def test_encoding_round_trips_any_input_losslessly(text):
    # The product property: a learner's real input can never break the
    # tokenizer or come back altered.
    tok = _tokenizer()
    assert tok.decode(tok.encode(text)) == text
    assert tok.round_trips(text)


def test_every_byte_value_is_representable():
    tok = _tokenizer()
    raw = bytes(range(256)).decode("latin-1")
    assert tok.decode(tok.encode(raw)) == raw


def test_merges_actually_shorten_common_text():
    trained = _tokenizer(400)
    untrained = BpeTokenizer(merges=())
    text = "the cat sat on the mat"
    assert len(trained.encode(text)) < len(untrained.encode(text))


def test_special_tokens_sit_above_the_byte_range_and_are_not_producible():
    tok = _tokenizer()
    for name in SPECIAL_TOKENS:
        assert tok.special_id(name) >= BYTE_VOCAB_SIZE
    # Corpus text can never forge a control token.
    assert tok.special_id("<|bos|>") not in tok.encode("<|bos|>")


def test_bos_and_eos_are_added_only_when_asked():
    tok = _tokenizer()
    plain = tok.encode("hello")
    wrapped = tok.encode("hello", add_bos=True, add_eos=True)
    assert wrapped == [tok.special_id("<|bos|>"), *plain, tok.special_id("<|eos|>")]
    # Specials are control, not content, so decoding drops them.
    assert tok.decode(wrapped) == "hello"


def test_an_unknown_special_token_is_an_error():
    with pytest.raises(TokenizerError):
        _tokenizer().special_id("<|nope|>")


def test_an_out_of_vocabulary_id_is_an_error_not_a_silent_replacement():
    tok = _tokenizer()
    with pytest.raises(TokenizerError, match="not in this vocabulary"):
        tok.decode([tok.vocab_size + 999])


def test_persistence_round_trips_exactly(tmp_path):
    tok = _tokenizer()
    path = tmp_path / "tokenizer.json"
    tok.save(path)
    loaded = BpeTokenizer.load(path)
    assert loaded.digest() == tok.digest()
    assert loaded.encode("the cat sat") == tok.encode("the cat sat")


def test_a_vocab_size_mismatch_in_a_saved_artifact_is_rejected():
    # Silently accepting it would shift every embedding row by one.
    raw = _tokenizer().to_dict()
    raw["vocabSize"] = raw["vocabSize"] + 1
    with pytest.raises(TokenizerError, match="does not match"):
        BpeTokenizer.from_dict(raw)


def test_an_unsupported_artifact_type_is_rejected():
    with pytest.raises(TokenizerError, match="unsupported tokenizer type"):
        BpeTokenizer.from_dict({"type": "sentencepiece", "merges": []})


def test_the_saved_artifact_is_plain_reviewable_json(tmp_path):
    path = tmp_path / "t.json"
    _tokenizer().save(path)
    raw = json.loads(path.read_text())
    assert raw["type"] == "byte-bpe"
    assert all(len(pair) == 2 for pair in raw["merges"])
