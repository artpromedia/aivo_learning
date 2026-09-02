"""Fingerprint tests (CC-22): keyed hashing, brute-force resistance,
hash-only serialisation, abstraction rules."""

from __future__ import annotations

import hashlib
import json
import os

import pytest

from aivo_ml.evals.fingerprints import (
    CONTENT_FIELD_NAMES,
    FINGERPRINT_KINDS,
    Fingerprint,
    FingerprintIndex,
    FingerprintKey,
    FingerprintKeyRequired,
    SourceFamilyRule,
    UnkeyedIndexNotSerialisable,
    content_field_leaks,
    cosine,
    exact_sha256,
    fingerprint,
    hash64,
    hashed_embedding,
    item_set_digest,
    minhash,
    normalized_sha256,
    shingle_hashes,
    skeleton,
    template_tokens,
    tokens,
)
from aivo_ml.evals.firewall import scan_document

TEXT = (
    "Natalia sold clips to 48 of her friends in April, and then she sold half as many "
    "clips in May. How many clips did Natalia sell altogether in April and May?"
)
ITEM = (
    "Priya shared 24 stickers equally among 6 friends and kept 3 for herself. "
    "How many stickers did each friend receive?"
)
KEY = FingerprintKey("AIVO_EVALUATION_FINGERPRINT_KEY_V1", b"test-fingerprint-key-0123456789")
OTHER_KEY = FingerprintKey(
    "AIVO_EVALUATION_FINGERPRINT_KEY_V1", b"another-secret-for-tests-9876543"
)
KEY_V2 = FingerprintKey("AIVO_EVALUATION_FINGERPRINT_KEY_V2", os.urandom(32))


def test_exact_and_normalized_hashes_are_plain_sha256_when_unkeyed_and_hmac_when_keyed():
    assert exact_sha256("abc") == hashlib.sha256(b"abc").hexdigest()
    assert normalized_sha256("  Hello,   WORLD! ") == normalized_sha256("hello world")
    assert exact_sha256("\u201cquoted\u201d") == exact_sha256('"quoted"')
    assert tokens("Natalia\u2019s 3/4 clips") == ["natalia's", "3/4", "clips"]
    keyed = exact_sha256("abc", KEY)
    assert keyed != exact_sha256("abc") and len(keyed) == 64
    assert keyed == exact_sha256("abc", KEY) and keyed != exact_sha256("abc", OTHER_KEY)
    assert hash64("x", KEY) != hash64("x") and hash64("x", KEY) != hash64("x", OTHER_KEY)


def test_fingerprint_key_is_validated_and_never_reveals_its_secret():
    with pytest.raises(ValueError):
        FingerprintKey("TRAINING_KEY", b"0123456789abcdef0123456789abcdef")
    with pytest.raises(ValueError):
        FingerprintKey("AIVO_EVALUATION_FINGERPRINT_KEY_V1", b"short")
    assert "test-fingerprint" not in repr(KEY) and KEY.version == 1
    assert KEY == OTHER_KEY  # equality is by id: the secret never takes part in comparisons
    env = {
        "AIVO_EVALUATION_FINGERPRINT_KEY_V1": "a-sixteen-byte-secret-at-least",
        "AIVO_EVALUATION_FINGERPRINT_KEY_V3": "another-sixteen-byte-secret-yes",
        "AIVO_EVALUATION_SUITE_KEY_V9": "not-a-fingerprint-key-but-long-enough",
    }
    assert FingerprintKey.from_env(env).key_id == "AIVO_EVALUATION_FINGERPRINT_KEY_V3"
    assert FingerprintKey.resolve("AIVO_EVALUATION_FINGERPRINT_KEY_V1", env).version == 1
    assert FingerprintKey.resolve("AIVO_EVALUATION_FINGERPRINT_KEY_V2", env) is None
    assert FingerprintKey.from_env({"AIVO_TRAINING_RECEIPT_KEY_V1": "x" * 32}) is None
    assert FingerprintKey.valid_id("AIVO_EVALUATION_FINGERPRINT_KEY_V12")
    assert not FingerprintKey.valid_id("AIVO_EVALUATION_FINGERPRINT_KEY_") and not (
        FingerprintKey.valid_id(None)
    )


def test_fingerprint_is_reproducible_and_serialises_hashes_only():
    a = fingerprint(TEXT, fingerprint_id="x", kind="item", source_family="fam", key=KEY)
    b = fingerprint(TEXT, fingerprint_id="x", kind="item", source_family="fam", key=KEY)
    assert a == b and a.key_id == KEY.key_id
    doc = a.to_dict()
    assert set(doc) & CONTENT_FIELD_NAMES == set()
    dumped = json.dumps(doc)
    for word in ("Natalia", "clips", "friends", "April"):
        assert word not in dumped and word.lower() not in dumped
    assert all(isinstance(h, int) for h in doc["shingles"] + doc["skeletonHashes"])
    assert "embedding" not in doc and doc["keyId"] == KEY.key_id
    assert Fingerprint.from_dict(doc) == a
    other = fingerprint(TEXT, fingerprint_id="x", kind="item", source_family="fam", key=OTHER_KEY)
    assert other.exact_sha256 != a.exact_sha256 and set(other.shingles).isdisjoint(a.shingles)


def _serialised_hashes(doc: dict) -> set:
    found: set = set()
    for fp in doc["fingerprints"]:
        found.update(fp["shingles"])
        found.update(fp["paraphraseShingles"])
        found.update(fp["templateShingles"])
        found.update(fp["skeletonHashes"])
        found.update(fp["skeletonNameHashes"])
        found.update(fp["tokenHashes"])
        found.add(fp["exactSha256"])
        found.add(fp["normalizedSha256"])
        found.add(fp["templateFamily"])
    return found


def test_serialised_index_is_not_brute_forceable_for_short_answers_or_numbers():
    """The reviewer's attack: recover a one-digit answer and the item numbers
    from the hash-only index by enumerating 0..99999 and a word list."""
    index = FingerprintIndex(key=KEY)
    index.add(fingerprint(ITEM, fingerprint_id="syn-1", kind="item", key=KEY))
    index.add(
        fingerprint("4", fingerprint_id="syn-1:answer", kind="answer", parent_id="syn-1", key=KEY)
    )
    index.add(
        fingerprint(
            "stratosphere", fingerprint_id="syn-2:answer", kind="answer", parent_id="syn-1", key=KEY
        )
    )
    serialised = _serialised_hashes(json.loads(json.dumps(index.to_dict())))
    candidates = [str(n) for n in range(100_000)] + ["stratosphere", "troposphere", "mesosphere"]
    for word in candidates:
        # Every unkeyed form a reader without the key could compute.
        assert hash64(f"tok:{word}") not in serialised
        assert hash64(f"skel:{word}") not in serialised
        assert hash64(word) not in serialised  # the whole-text shingle fallback
        assert hashlib.sha256(word.encode()).hexdigest() not in serialised
    # A wrong key recovers nothing either.
    for word in ("4", "24", "6", "3", "stratosphere"):
        assert hash64(f"tok:{word}", OTHER_KEY) not in serialised
        assert exact_sha256(word, OTHER_KEY) not in serialised
    # Positive control: the attack DOES work with the key — which is why the
    # key is a secret of the evaluation principal and never serialised.
    assert hash64("tok:4", KEY) in serialised and exact_sha256("4", KEY) in serialised
    assert KEY.secret.decode() not in json.dumps(index.to_dict())


def test_unkeyed_index_is_in_memory_only():
    index = FingerprintIndex.from_items([("a", TEXT)])
    assert index.key_id is None and not index.sealed
    assert index.digest().startswith("sha256:")  # a digest leaks nothing
    with pytest.raises(UnkeyedIndexNotSerialisable):
        index.to_dict()
    with pytest.raises(ValueError):
        index.add(fingerprint(ITEM, fingerprint_id="b", kind="item", key=KEY))
    with pytest.raises(ValueError):
        index.bind_key(KEY)  # cannot be re-keyed after the fact
    unkeyed_doc = {
        "indexKind": "aivo-evaluation-fingerprint-index",
        "indexVersion": 1,
        "params": {"hash": "blake2b-64"},
        "fingerprints": [],
    }
    with pytest.raises(ValueError):
        FingerprintIndex.from_dict(unkeyed_doc)


def test_sealed_index_cannot_be_scanned_until_its_key_is_bound(monkeypatch):
    index = FingerprintIndex.from_items([("a", ITEM)], key=KEY)
    doc = json.loads(json.dumps(index.to_dict()))
    assert doc["params"]["keyId"] == KEY.key_id and doc["params"]["hash"] == "blake2b-64-keyed"
    sealed = FingerprintIndex.from_dict(doc)
    assert sealed.sealed and sealed.digest() == index.digest()
    with pytest.raises(FingerprintKeyRequired):
        scan_document(sealed, "doc", ITEM)
    monkeypatch.delenv(KEY.key_id, raising=False)
    with pytest.raises(FingerprintKeyRequired):
        sealed.resolve_key()
    with pytest.raises(ValueError):
        sealed.bind_key(KEY_V2)  # a different key id is refused
    with pytest.raises(ValueError):
        FingerprintIndex.from_dict(doc, key=KEY_V2)
    bound = sealed.bind_key(KEY)
    assert not bound.sealed and {h.kind for h in scan_document(bound, "doc", ITEM)} >= {"exact"}
    monkeypatch.setenv(KEY.key_id, KEY.secret.decode())
    assert not sealed.resolve_key().sealed
    # A wrong secret under the right id simply finds nothing (and never raises).
    wrong = sealed.bind_key(OTHER_KEY)
    assert scan_document(wrong, "doc", ITEM) == []
    assert FingerprintIndex.from_dict(doc, key=KEY).fingerprints == index.fingerprints


def test_embedding_vectors_stay_out_of_the_default_serialisation():
    fp = fingerprint(
        TEXT, fingerprint_id="x", kind="item", embedding_hook=hashed_embedding, key=KEY
    )
    assert fp.embedding is not None and fp.embedding_hook == "hashed_embedding"
    assert "embedding" not in fp.to_dict()
    assert "embedding" in fp.to_dict(include_vectors=True)
    index = FingerprintIndex([fp])
    assert (
        index.digest()
        == FingerprintIndex([fingerprint(TEXT, fingerprint_id="x", kind="item", key=KEY)]).digest()
    )


def test_fingerprint_refuses_bad_inputs():
    with pytest.raises(ValueError):
        fingerprint(TEXT, fingerprint_id="x", kind="poem")
    with pytest.raises(ValueError):
        fingerprint("   ", fingerprint_id="x", kind="item")
    with pytest.raises(ValueError):
        fingerprint("72", fingerprint_id="x:a", kind="answer")  # no parent
    with pytest.raises(ValueError):
        fingerprint(TEXT, fingerprint_id="x", kind="item", tags={"answer": "72"})
    assert set(FINGERPRINT_KINDS) == {
        "item",
        "answer",
        "paraphrase",
        "retrieval_document",
        "synthetic_prompt",
        "canary",
    }


def test_index_refuses_conflicting_ids_and_content_bearing_documents():
    index = FingerprintIndex(key=KEY)
    index.add(fingerprint(TEXT, fingerprint_id="x", kind="item", key=KEY))
    index.add(fingerprint(TEXT, fingerprint_id="x", kind="item", key=KEY))  # idempotent
    with pytest.raises(ValueError):
        index.add(fingerprint("something else entirely", fingerprint_id="x", kind="item", key=KEY))
    with pytest.raises(ValueError):
        index.add(fingerprint("other key", fingerprint_id="y", kind="item", key=KEY_V2))
    assert len(index) == 1 and index.content_leak_issues() == []
    poisoned = index.to_dict()
    poisoned["fingerprints"][0]["prompt"] = "leak"
    with pytest.raises(ValueError):
        FingerprintIndex.from_dict(poisoned)
    with pytest.raises(ValueError):
        FingerprintIndex.from_dict({"indexKind": "other"})
    mixed = index.to_dict()
    mixed["fingerprints"][0]["keyId"] = KEY_V2.key_id
    with pytest.raises(ValueError):
        FingerprintIndex.from_dict(mixed)


def test_index_round_trips_and_digest_is_stable_and_order_insensitive():
    index = FingerprintIndex.from_items(
        [("b", "second item text here"), ("a", TEXT)], kind="item", key=KEY
    )
    restored = FingerprintIndex.from_dict(json.loads(json.dumps(index.to_dict())))
    assert restored.digest() == index.digest()
    reordered = FingerprintIndex.from_items(
        [("a", TEXT), ("b", "second item text here")], kind="item", key=KEY
    )
    assert reordered.digest() == index.digest()
    assert index.source_families == set()
    assert FingerprintIndex.from_items([("a", TEXT)], kind="item", key=OTHER_KEY).digest() != (
        index.digest()
    )


def test_source_family_rules_round_trip_with_the_index():
    rule = SourceFamilyRule("arc", match="exact", aliases=("ai2-arc", "arc-challenge"))
    index = FingerprintIndex(key=KEY, family_rules=[rule])
    index.add(fingerprint(TEXT, fingerprint_id="a", kind="item", source_family="arc", key=KEY))
    restored = FingerprintIndex.from_dict(json.loads(json.dumps(index.to_dict())))
    assert restored.family_rule("arc") == rule and restored.digest() == index.digest()
    assert restored.family_rule("gsm8k") == SourceFamilyRule("gsm8k")
    with pytest.raises(ValueError):
        index.add_family_rule(SourceFamilyRule("arc", match="segment"))
    with pytest.raises(ValueError):
        SourceFamilyRule("arc", match="fuzzy")
    with pytest.raises(ValueError):
        SourceFamilyRule("Not An Id")


def test_content_field_leaks_finds_nested_keys():
    assert content_field_leaks({"a": {"b": [{"answer": 1}]}}) == ["$.a.b[0].answer"]
    assert content_field_leaks({"digest": "sha256:x", "tags": {"tutor": "nova"}}) == []


def test_template_abstraction_keeps_structure_and_drops_content():
    template = template_tokens(TEXT)
    assert template[:5] == ["@", "*", "*", "to", "#"]
    assert "natalia" not in template and "clips" not in template
    resampled = (
        "Marco sold pens to 32 of his friends in April, and then he sold half as many pens "
        "in May. How many pens did Marco sell altogether in April and May?"
    )
    assert template_tokens(resampled) == template


def test_skeleton_keeps_names_and_numbers_and_drops_calendar_words():
    assert skeleton(TEXT) == ("natalia", "48", "natalia")
    assert skeleton("Weng earns $12 an hour. Yesterday, she did 50 minutes.") == (
        "weng",
        "12",
        "50",
    )
    assert skeleton("Natalia's total was 72.") == ("natalia", "72")
    assert skeleton("Explain how to add 1,000 and 2,000.") == ("1000", "2000")
    assert skeleton("How many pages did Maria read?") == ("maria",)


def test_shingles_minhash_and_embeddings_are_deterministic():
    words = tokens(TEXT)
    assert shingle_hashes(words, 13) == shingle_hashes(words, 13)
    assert shingle_hashes(words, 13, KEY) == shingle_hashes(words, 13, KEY)
    assert set(shingle_hashes(words, 13, KEY)).isdisjoint(shingle_hashes(words, 13))
    assert 0 < len(shingle_hashes(words, 3)) <= len(words) - 2  # a set: repeats collapse
    short = shingle_hashes(["only", "two"], 13)
    assert len(short) == 1  # whole-text fallback: short items are never exempt
    sig = minhash(shingle_hashes(words, 3, KEY))
    assert len(sig) == 128 and sig == minhash(shingle_hashes(words, 3, KEY))
    vec = hashed_embedding(TEXT)
    assert len(vec) == 256 and abs(sum(v * v for v in vec) - 1.0) < 1e-9
    assert cosine(vec, hashed_embedding(TEXT)) == pytest.approx(1.0)
    assert cosine(vec, hashed_embedding("completely unrelated words here")) < 0.3
    with pytest.raises(ValueError):
        hashed_embedding(TEXT, dims=0)


def test_item_set_digest_is_order_insensitive_and_content_bound():
    a = item_set_digest([("i1", "one"), ("i2", "two")])
    assert a == item_set_digest([("i2", "two"), ("i1", "one")])
    assert a != item_set_digest([("i1", "one"), ("i2", "TWO")])
    assert a.startswith("sha256:")
