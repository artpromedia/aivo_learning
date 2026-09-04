"""GL-A8-7 — the corpus gates: licensing, dedup, contamination.

These are the controls that decide what may be trained on at all, so they
are tested for what they REFUSE as much as for what they accept. They have
no third-party dependencies and run without torch installed.
"""
import json

import pytest

from aivo_ml.corpus.contamination import (
    containment,
    ngrams,
    quarantine,
    scan_contamination,
)
from aivo_ml.corpus.dedup import (
    apply_dedup,
    deduplicate,
    estimated_jaccard,
    exact_jaccard,
    lsh_bands,
    minhash_signature,
    normalize_for_shingling,
)
from aivo_ml.corpus.manifest import (
    CorpusManifest,
    CorpusRejected,
    CorpusShard,
    CorpusSource,
    collect_stats,
    iter_documents,
    require_valid,
    shard_from_file,
    verify_shards,
)


def _shard(path="a.jsonl", sha=None, size=10):
    return CorpusShard(path=path, sha256=sha or "a" * 64, bytes_=size)


def _source(**kwargs):
    base: dict = dict(  # noqa: C408
        id="oer-math",
        title="Open math textbook",
        license="CC-BY-4.0",
        provenance="https://example.org/oer-math",
        data_origin="real",
        shards=(_shard(),),
    )
    base.update(kwargs)
    return CorpusSource(**base)


def _manifest(*sources):
    return CorpusManifest(name="c", version="1", sources=sources or (_source(),))


# ── Licensing: the gate that matters most ────────────────────────────


def test_a_source_with_no_license_is_rejected():
    issues = _manifest(_source(license="")).validate()
    assert any("missing-license" in i for i in issues)


def test_an_unapproved_license_is_rejected_rather_than_assumed_permissive():
    # "It was on the public internet" is not a training license.
    issues = _manifest(_source(license="CC-BY-NC-4.0")).validate()
    assert any("license-not-approved-for-training" in i for i in issues)


def test_a_commercial_grant_must_name_its_agreement():
    # "We have a deal" is not auditable without naming the deal.
    issues = _manifest(_source(license="commercial-grant")).validate()
    assert any("commercial-grant-requires-license-ref" in i for i in issues)
    assert (
        _manifest(
            _source(license="commercial-grant", license_ref="MSA-2026-11")
        ).validate()
        == []
    )


def test_provenance_is_required():
    assert any("missing-provenance" in i for i in _manifest(_source(provenance="")).validate())


def test_validation_reports_every_problem_at_once():
    # Issue-list convention: an audit sees the whole picture.
    issues = _manifest(
        _source(id="bad id!", license="", provenance="", data_origin="guess", shards=())
    ).validate()
    assert len(issues) >= 5


def test_require_valid_fails_closed_with_all_reasons():
    with pytest.raises(CorpusRejected) as excinfo:
        require_valid(_manifest(_source(license="")))
    assert any("missing-license" in i for i in excinfo.value.issues)


def test_path_traversal_in_a_shard_path_is_rejected():
    issues = _manifest(_source(shards=(_shard(path="../../etc/passwd"),))).validate()
    assert any("path-must-be-relative-and-contained" in i for i in issues)


# ── Invariant 19: synthetic never justifies production ───────────────


def test_data_origin_is_derived_not_asserted():
    assert _manifest(_source(data_origin="real")).data_origin() == "real"
    assert _manifest(_source(data_origin="synthetic")).data_origin() == "synthetic"
    mixed = _manifest(
        _source(id="a", data_origin="real"),
        _source(id="b", data_origin="synthetic"),
    )
    # Any synthetic content makes a wholly-real claim false.
    assert mixed.data_origin() == "mixed"


def test_an_empty_corpus_does_not_claim_to_be_real():
    assert CorpusManifest(name="c", version="1").data_origin() == "synthetic"


def test_synthetic_corpora_block_production_but_remain_valid():
    manifest = _manifest(_source(data_origin="synthetic"))
    assert manifest.validate() == []  # well-formed
    assert any("data-origin-not-real" in b for b in manifest.production_blockers())


def test_a_revoked_source_is_tombstoned_not_deleted():
    manifest = _manifest(
        _source(id="live", data_origin="real"),
        _source(id="pulled", data_origin="real", revoked_at="2026-01-01T00:00:00Z"),
    )
    # Still in the manifest — a model trained before the revocation WAS
    # exposed to it, and erasing the row would erase that evidence.
    assert len(manifest.sources) == 2
    assert [s.id for s in manifest.live_sources] == ["live"]
    assert any("revoked-sources-present" in b for b in manifest.production_blockers())


# ── Content addressing ───────────────────────────────────────────────


def test_digest_is_stable_and_key_order_independent():
    manifest = _manifest()
    assert manifest.digest() == CorpusManifest.from_dict(
        json.loads(json.dumps(manifest.to_dict()))
    ).digest()


def test_any_change_changes_the_digest():
    before = _manifest().digest()
    assert _manifest(_source(title="Different")).digest() != before
    assert _manifest(_source(shards=(_shard(sha="b" * 64),))).digest() != before


def test_revoking_a_source_still_changes_the_digest():
    # The revocation is part of the corpus's history, so it must be covered.
    assert _manifest(_source(revoked_at="2026-01-01T00:00:00Z")).digest() != _manifest().digest()


def test_shard_hashes_are_computed_from_bytes_not_accepted_from_a_caller(tmp_path):
    # write_bytes, not write_text: text mode newline-translates on Windows, so
    # the on-disk size would not match the literal's length.
    payload = b'{"text":"hello"}\n'
    (tmp_path / "s.jsonl").write_bytes(payload)
    shard = shard_from_file(tmp_path, tmp_path / "s.jsonl")
    assert shard.path == "s.jsonl"
    assert shard.bytes_ == len(payload)

    manifest = _manifest(_source(shards=(shard,)))
    assert verify_shards(manifest, tmp_path) == []

    (tmp_path / "s.jsonl").write_bytes(b'{"text":"tampered"}\n')
    assert any("digest-mismatch" in i for i in verify_shards(manifest, tmp_path))


def test_missing_shard_is_reported_not_skipped(tmp_path):
    assert any("missing-on-disk" in i for i in verify_shards(_manifest(), tmp_path))


# ── Reading documents ────────────────────────────────────────────────


def _corpus_on_disk(tmp_path, docs, revoked=False):
    path = tmp_path / "s.jsonl"
    path.write_text(
        "".join(json.dumps({"text": t}) + "\n" for t in docs), encoding="utf-8"
    )
    shard = shard_from_file(tmp_path, path)
    return _manifest(
        _source(
            shards=(shard,),
            revoked_at="2026-01-01T00:00:00Z" if revoked else None,
        )
    )


def test_revoked_source_text_never_reaches_a_new_training_run(tmp_path):
    manifest = _corpus_on_disk(tmp_path, ["alpha", "beta"], revoked=True)
    assert list(iter_documents(manifest, tmp_path)) == []


def test_stats_are_counted_not_estimated(tmp_path):
    manifest = _corpus_on_disk(tmp_path, ["alpha", "beta", "gamma"])
    stats = collect_stats(manifest, tmp_path)
    assert stats.documents == 3
    assert stats.characters == len("alpha") + len("beta") + len("gamma")
    assert stats.per_source_documents["oer-math"] == 3


# ── Deduplication ────────────────────────────────────────────────────


def test_normalization_folds_case_and_whitespace_only():
    assert normalize_for_shingling("  Hello   World  ") == "hello world"
    # Punctuation is preserved: a false merge loses real signal.
    assert normalize_for_shingling("a, b") != normalize_for_shingling("a b")


def test_minhash_estimates_the_true_jaccard():
    a = "the quick brown fox jumps over the lazy dog near the river bank"
    b = "the quick brown fox jumps over the lazy dog beside the river bank"
    truth = exact_jaccard(a, b)
    estimate = estimated_jaccard(minhash_signature(a, 256), minhash_signature(b, 256))
    assert abs(estimate - truth) < 0.12


def test_signatures_are_deterministic_across_calls():
    # A dedup report is only bindable into a receipt if it is reproducible.
    assert minhash_signature("some text", 64) == minhash_signature("some text", 64)


def test_lsh_bands_partition_the_signature_near_the_threshold():
    for threshold in (0.5, 0.7, 0.8, 0.9):
        bands, rows = lsh_bands(128, threshold)
        assert bands * rows == 128
        inflection = (1.0 / bands) ** (1.0 / rows)
        assert abs(inflection - threshold) < 0.1


def test_exact_duplicates_are_found_and_first_seen_wins():
    report = deduplicate([("a", "same text"), ("b", "SAME   text"), ("c", "different")])
    assert report.kept_ids == ["a", "c"]
    assert report.duplicate_ids == ["b"]
    assert report.exact_duplicates == 1
    assert report.pairs[0].kept_id == "a"


def test_near_duplicates_are_found():
    base = "Photosynthesis is the process by which green plants convert light into chemical energy stored as sugar."
    reworded = "Photosynthesis is the process by which green plants convert light into chemical energy stored as sugars."
    report = deduplicate([("a", base), ("b", reworded)], threshold=0.7)
    assert report.duplicate_ids == ["b"]
    assert report.near_duplicates == 1
    assert report.pairs[0].similarity >= 0.7


def test_distinct_documents_are_not_merged():
    report = deduplicate(
        [
            ("a", "The mitochondrion is the powerhouse of the cell."),
            ("b", "Ancient Rome expanded across the Mediterranean basin."),
        ]
    )
    assert report.duplicate_ids == []


def test_dedup_reports_but_does_not_delete():
    docs = [("a", "same"), ("b", "same")]
    report = deduplicate(docs)
    # The report names duplicates; the caller decides.
    assert report.duplicate_rate == 0.5
    assert [d for d, _ in apply_dedup(docs, report)] == ["a"]


def test_dedup_report_digest_is_stable():
    docs = [("a", "one"), ("b", "one"), ("c", "two")]
    assert deduplicate(docs).digest() == deduplicate(docs).digest()


# ── Contamination ────────────────────────────────────────────────────


def test_containment_is_asymmetric_by_design():
    item = "the capital of france is paris"
    document = "Some preamble. " + item + ". Much more unrelated text follows here."
    # The short eval item is fully contained in the long document...
    assert containment(item, document, n=3) == 1.0
    # ...but the document is not contained in the item. Jaccard would
    # score both low and miss the contamination entirely.
    assert containment(document, item, n=3) < 0.5


def test_short_eval_items_are_still_checkable():
    assert ngrams("two words", n=13) == {"two words"}


def test_contamination_is_detected_and_the_corpus_is_what_gets_quarantined():
    eval_items = [("e1", "the mitochondrion is the powerhouse of the cell")]
    docs = [
        ("clean", "Rome expanded across the Mediterranean over several centuries."),
        ("leaked", "Study guide: the mitochondrion is the powerhouse of the cell."),
    ]
    report = scan_contamination(docs, eval_items, n=5)
    assert not report.is_clean
    assert report.contaminated_document_ids == ["leaked"]
    assert report.contaminated_eval_ids == ["e1"]
    assert report.contamination_rate == 1.0
    # The corpus loses the document; the eval item survives.
    assert [d for d, _ in quarantine(docs, report)] == ["clean"]


def test_a_clean_corpus_reports_clean():
    report = scan_contamination(
        [("d", "Photosynthesis converts light energy into chemical energy.")],
        [("e", "The capital of France is Paris.")],
        n=5,
    )
    assert report.is_clean
    assert report.contamination_rate == 0.0


def test_contamination_report_digest_is_stable():
    docs = [("d", "the mitochondrion is the powerhouse of the cell")]
    evals = [("e", "the mitochondrion is the powerhouse of the cell")]
    assert (
        scan_contamination(docs, evals, n=5).digest()
        == scan_contamination(docs, evals, n=5).digest()
    )
