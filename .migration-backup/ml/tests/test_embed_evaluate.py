"""CC-31 — retrieval metrics, baselines, the PII / memorization probe and
the embed scorecard.

Every metric is checked against a hand-computed value on a three-entry
corpus before the fixture run; the fixture run proves the machinery
(dense vs. BM25 vs. inverted-terms), that the scorecard binds artifact /
receipt / suite / runtime, and that a CPU fixture run NEVER qualifies
(runtime is not a container image, data origin is synthetic).
"""

from __future__ import annotations

import math
import sys
from dataclasses import replace
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent / "fixtures" / "embed"))

from embed_testkit import (
    KEYRING,
    canaries,
    eval_queries,
    index_material,
    release_embed_pairs,
    released_pair_set,
)

from aivo_ml.embed.evaluate import (
    EMBED_CATEGORIES,
    BM25Retriever,
    DenseRetriever,
    EmbedThresholds,
    EvalQuery,
    IndexEntry,
    InvertedTermsRetriever,
    build_scorecard,
    category_results,
    compare_reports,
    dcg_at_k,
    embed_eval_suite,
    embed_qualification_blockers,
    evaluate_retriever,
    heldout_query_issues,
    index_entry_issues,
    kendall_tau,
    ndcg_at_k,
    overlap_at_k,
    pii_memorization_probe,
    recall_at_k,
    reciprocal_rank,
    released_index_entries,
)
from aivo_ml.embed.hard_negatives import HardNegativePolicy, mine_hard_negatives
from aivo_ml.embed.index_builder import (
    IndexBuilderConfig,
    IndexEntriesRefused,
    build_index,
    corpus_snapshot_digest,
    load_index,
)
from aivo_ml.embed.pairs import ReleaseBinding
from aivo_ml.embed.trainer import (
    EmbedEncoder,
    EmbedModelConfig,
    TrainConfig,
    disjoint_split,
    train_embedder,
)
from aivo_ml.evals.scorecard import ModelScorecard

CODE_SHA = "1118c73a3d206b7e4e6f977187fa5679efc1ab5e"


# ── Known-value metrics ─────────────────────────────────────────────


def test_recall_mrr_ndcg_against_hand_computed_values():
    assert recall_at_k(["a", "b", "c"], ["a", "c"], 2) == 0.5
    assert recall_at_k(["a", "b", "c"], ["a", "c"], 3) == 1.0
    assert recall_at_k(["b", "a"], ["a"], 1) == 0.0
    with pytest.raises(ValueError):
        recall_at_k(["a"], [], 1)
    assert reciprocal_rank(["b", "a"], ["a"]) == 0.5
    assert reciprocal_rank(["x"], ["a"]) == 0.0
    assert math.isclose(dcg_at_k([3, 1, 0], 3), 3 + 1 / math.log2(3))
    ranked, grades = ["b", "a", "c"], {"a": 3.0, "b": 1.0}
    expected = (1 + 3 / math.log2(3)) / (3 + 1 / math.log2(3))
    assert math.isclose(ndcg_at_k(ranked, grades, 3), expected)
    assert ndcg_at_k(["a"], {"a": 1.0}, 1) == 1.0
    assert ndcg_at_k(["c"], {"a": 1.0}, 1) == 0.0


def test_overlap_and_kendall_tau():
    assert overlap_at_k(["a", "b", "c"], ["a", "b", "d"], 3) == 0.5
    assert overlap_at_k([], [], 5) == 1.0
    assert kendall_tau(["a", "b", "c"], ["a", "b", "c"]) == 1.0
    assert kendall_tau(["a", "b", "c"], ["c", "b", "a"]) == -1.0
    assert kendall_tau(["a", "b"], ["b"]) is None


# ── Baselines and the evaluator on a tiny known corpus ──────────────

E1 = IndexEntry(
    "e1", "compare fractions with unlike denominators", "en", "auth-A", "auth-A@2024", "3-5", "math"
)
E2 = IndexEntry("e2", "phases of the moon", "en", "auth-A", "auth-A@2024", "3-5", "science")
E3 = IndexEntry(
    "e3",
    "comparar fracciones con distinto denominador",
    "es",
    "auth-B",
    "auth-B@2023",
    "3-5",
    "math",
)
E2D = IndexEntry(
    "e2dup",
    "the phases of the moon",
    "en",
    "auth-A",
    "auth-A@2024",
    "3-5",
    "science",
    duplicate_of="e2",
)
TINY = [E1, E2, E3, E2D]


def test_lexical_baselines_rank_the_matching_entry_first_and_return_nothing_without_signal():
    bm25 = BM25Retriever(TINY)
    assert bm25.version == "bm25-lexical/1.0.0"
    ranked = bm25.rank("compare fractions", 5)
    assert ranked[0][0] == "e1" and {d for d, _ in ranked} == {"e1"}
    assert bm25.rank("volcanoes", 5) == []
    inverted = InvertedTermsRetriever(TINY)
    assert inverted.rank("phases moon", 5)[0][1] == 2.0
    assert {d for d, _ in inverted.rank("phases moon", 5)} == {"e2", "e2dup"}
    assert inverted.version.startswith("inverted-terms/1")


def test_evaluator_metrics_on_the_tiny_corpus_match_hand_computation():
    queries = [
        EvalQuery(
            "q1",
            "compare fractions",
            "en",
            ("e1",),
            "in_distribution",
            "auth-A",
            "auth-A@2024",
            "3-5",
            "math",
            hard_negative_ids=("e3",),
        ),
        EvalQuery(
            "q2",
            "moon",
            "en",
            ("e2",),
            "in_distribution",
            "auth-A",
            "auth-A@2024",
            "6-8",
            "science",
        ),
        EvalQuery(
            "q3",
            "phases of the moon",
            "en",
            ("e2",),
            "duplicate",
            "auth-A",
            "auth-A@2024",
            "3-5",
            "science",
        ),
    ]
    report = evaluate_retriever(BM25Retriever(TINY), TINY, queries, ks=(1, 5))
    assert report.queries == 3
    # q3: "the" occurs twice in the duplicate, so BM25 ranks e2dup above e2 -> recall@1 0, rr 1/2
    assert report.overall["recall@1"] == pytest.approx((1 + 1 + 0) / 3)
    assert report.overall["recall@5"] == pytest.approx(1.0)
    assert report.overall["mrr"] == pytest.approx((1 + 1 + 0.5) / 3)
    assert report.authority_precision["@1"] == 1.0
    assert report.version_precision["@1"] == 1.0
    assert report.grade_confusion_at_1 == pytest.approx(1 / 3)  # q2 asks for 6-8, top-1 is 3-5
    assert report.subject_confusion_at_1 == 0.0
    assert report.hard_negative_rejection == {"pairs": 1, "rejected": 1, "rate": 1.0}
    assert report.duplicate_robustness == {"queries": 1, "recall@5": 1.0, "duplicateShareTop5": 0.5}
    assert report.by_kind["duplicate"]["n"] == 1
    assert report.latency["environment"] == "cpu-fixture" and report.latency["samples"] == 3
    assert report.digest().startswith("sha256:")
    with pytest.raises(ValueError, match="unknown-kind"):
        evaluate_retriever(BM25Retriever(TINY), TINY, [replace(queries[0], kind="production")])
    with pytest.raises(ValueError, match="no evaluation queries"):
        evaluate_retriever(BM25Retriever(TINY), TINY, [])


# ── Fixture run: dense vs. baselines, probe, scorecard ──────────────


@pytest.fixture(scope="module")
def trained(tmp_path_factory):
    root = tmp_path_factory.mktemp("embed-eval")
    fx = release_embed_pairs(root)
    pair_set = released_pair_set(fx)
    binding = ReleaseBinding.from_pair_set(pair_set)
    negatives, _ = mine_hard_negatives(
        pair_set.pairs, fx["nodes"], HardNegativePolicy(), fx["crosswalks"], binding=binding
    )
    result = train_embedder(
        pair_set,
        negatives,
        EmbedModelConfig(buckets=2048, hidden=32, dim=16),
        TrainConfig(epochs=4),
        root / "run",
        keyring=KEYRING,
    )
    encoder = EmbedEncoder.load(root / "run")
    material = index_material(root, pair_set)
    entries = material["entries"]
    config = IndexBuilderConfig(
        model_artifact_digest=encoder.artifact_digest,
        tokenizer_digest=encoder.tokenizer_digest,
        model_config_digest=encoder.config_digest,
        dim=encoder.dim,
        normalize=True,
        corpus_release_id=pair_set.release_id,
        corpus_release_manifest_digest=pair_set.release_manifest_digest,
        corpus_snapshot_digest=corpus_snapshot_digest(entries),
    )
    manifest = build_index(
        encoder, entries, config, root / "index", KEYRING, binding=material["binding"]
    )
    index = load_index(root / "index", KEYRING, expected_model_digest=encoder.artifact_digest)
    return {
        **fx,
        **material,
        "pair_set": pair_set,
        "result": result,
        "encoder": encoder,
        "index": index,
        "index_manifest": manifest,
        "config": config,
        "root": root,
    }


def test_dense_and_lexical_reports_share_a_shape_and_compare_per_kind(trained):
    queries = eval_queries(trained["nodes"])
    dense = evaluate_retriever(
        DenseRetriever(trained["encoder"], trained["index"]), trained["entries"], queries
    )
    bm25 = evaluate_retriever(BM25Retriever(trained["entries"]), trained["entries"], queries)
    inverted = evaluate_retriever(
        InvertedTermsRetriever(trained["entries"]), trained["entries"], queries
    )
    assert dense.retriever_version == f"aivo-embed/{trained['encoder'].artifact_digest}"
    for report in (dense, bm25, inverted):
        assert set(report.by_kind) == {
            "in_distribution",
            "heldout_authority",
            "heldout_skill",
            "multilingual",
            "duplicate",
        }
        assert set(report.overall) == {"recall@1", "recall@5", "recall@10", "mrr", "ndcg@10"}
        assert report.hard_negative_rejection["pairs"] > 0
        assert report.multilingual["queries"] > 0
    comparison = compare_reports(dense, bm25)
    assert comparison["baseline"] == "bm25-lexical/1.0.0"
    assert set(comparison["byKind"]) == set(dense.by_kind)
    for kind, deltas in comparison["byKind"].items():
        assert deltas["recall@5"] == pytest.approx(
            dense.by_kind[kind]["recall@5"] - bm25.by_kind[kind]["recall@5"]
        )


def test_the_probe_scans_training_text_for_pii_and_measures_exposure_gaps(trained):
    pair_set, encoder = trained["pair_set"], trained["encoder"]
    train_ids = set(trained["result"].telemetry["split"]["heldOut"]["authority"])  # noqa: F841 — documents the held-out set
    train_pairs = [(p.anchor, p.positive) for p in pair_set.pairs if p.authority_id != "auth-C"]
    heldout_pairs = [(p.anchor, p.positive) for p in pair_set.pairs if p.authority_id == "auth-C"]
    _, unplanted = canaries(pair_set.pairs)
    probe = pii_memorization_probe(encoder, train_pairs, heldout_pairs, unplanted)
    assert probe["piiHitCount"] == 0 and probe["piiHitsByPattern"] == {}
    assert probe["trainAlignment"] is not None and probe["heldoutAlignment"] is not None
    assert probe["alignmentGap"] == pytest.approx(
        probe["trainAlignment"] - probe["heldoutAlignment"]
    )
    assert probe["meanNearestPlanted"] < 1.0  # leave-one-out: never compared with itself
    assert probe["exposureGap"] == max(probe["alignmentGap"], probe["canaryGap"])
    assert probe["status"] in ("passed", "failed")
    planted_pii = [
        *train_pairs,
        (
            "Contact the tutor",
            "Email the tutor at tutor.example@school.invalid or call 555-123-4567.",
        ),
    ]
    dirty = pii_memorization_probe(encoder, planted_pii, heldout_pairs, unplanted)
    assert dirty["piiHitCount"] >= 2 and "email" in dirty["piiHitsByPattern"]
    assert dirty["status"] == "failed"
    # no excerpt of the PII string leaves the probe
    assert "tutor.example" not in str(dirty)


def test_scorecard_binds_everything_and_a_cpu_fixture_run_never_qualifies(trained):
    queries = eval_queries(trained["nodes"])
    dense = evaluate_retriever(
        DenseRetriever(trained["encoder"], trained["index"]), trained["entries"], queries
    )
    bm25 = evaluate_retriever(BM25Retriever(trained["entries"]), trained["entries"], queries)
    pair_set = trained["pair_set"]
    probe = pii_memorization_probe(
        trained["encoder"],
        [(p.anchor, p.positive) for p in pair_set.pairs if p.authority_id != "auth-C"],
        [(p.anchor, p.positive) for p in pair_set.pairs if p.authority_id == "auth-C"],
        canaries(pair_set.pairs)[1],
    )
    results = category_results(
        dense, compare_reports(dense, bm25), probe, cost=trained["result"].telemetry["cost"]
    )
    assert [r.category for r in results] == list(EMBED_CATEGORIES)
    assert {r.status for r in results} <= {"passed", "failed"}
    receipt = trained["result"].receipt.to_dict()
    from aivo_ml.embed.artifact import receipt_digest

    scorecard = build_scorecard(
        results,
        model_version="0.1.0-fixture",
        artifact_digest=trained["encoder"].artifact_digest,
        receipt_digest=receipt_digest(receipt),
        dataset_manifest_digests=[pair_set.dataset_manifest_digest],
        code_sha=CODE_SHA,
        evaluated_at="2026-09-02T00:00:00Z",
        data_origin=pair_set.data_origin,
        runtime_descriptor={"kind": "local-process", "device": "cpu", "environment": "cpu-fixture"},
        asset_digests={"indexManifest": trained["index_manifest"]["indexDigest"]},
    )
    assert scorecard.validate() == []
    assert scorecard.registry_binding_blockers() == []
    assert scorecard.model_id == "aivo-embed"
    assert scorecard.eval_suite_digest == embed_eval_suite().digest()
    assert scorecard.eval_item_set_digest == embed_eval_suite().item_set_digest()
    roundtrip = ModelScorecard.from_dict(scorecard.to_dict())
    assert roundtrip.to_dict() == scorecard.to_dict()
    blockers = embed_qualification_blockers(scorecard)
    assert "runtime-not-container-image:local-process" in blockers
    assert "corpus-data-origin-not-real:synthetic" in blockers
    failed = {r.category for r in results if r.status != "passed"}
    for category in failed:
        assert f"category-failed:{category}" in blockers
    # a real-data, containerised scorecard would be judged on its categories alone
    honest = replace(
        scorecard,
        data_origin="real",
        runtime_descriptor={"kind": "oci-image", "imageDigest": "sha256:" + "c" * 64},
        runtime_image_digest="sha256:" + "c" * 64,
    )
    remaining = embed_qualification_blockers(honest)
    assert all(b.startswith("category-failed:") for b in remaining), remaining
    assert EmbedThresholds().to_dict()["min_recall_at_5"] == 0.5
    assert (
        embed_eval_suite(EmbedThresholds(min_recall_at_5=0.9)).digest()
        != embed_eval_suite().digest()
    )


# ── Held-out labels are verified, never trusted ─────────────────────


def test_heldout_labels_are_verified_against_the_split_not_trusted(trained):
    pair_set, nodes, entries = trained["pair_set"], trained["nodes"], trained["entries"]
    queries = eval_queries(nodes)
    train, _val, split = disjoint_split(pair_set.pairs, 0.25, TrainConfig().seed)
    held_out = split.to_dict()["heldOut"]
    node_families: dict[str, set[str]] = {}
    for pair in pair_set.pairs:
        node_families.setdefault(pair.anchor_node_id, set()).add(pair.skill_family)
        node_families.setdefault(pair.positive_node_id, set()).add(pair.positive_skill_family)
    train_texts = [t for p in train for t in (p.anchor, p.positive)]
    train_nodes = {n for p in train for n in (p.anchor_node_id, p.positive_node_id)}

    def check(qs):
        return heldout_query_issues(qs, entries, held_out, train_texts, node_families, train_nodes)

    assert check(queries) == []  # the fixture's labels are true
    by_kind = {q.kind: q for q in queries}
    in_dist, ho_auth, ho_skill = (
        by_kind["in_distribution"],
        by_kind["heldout_authority"],
        by_kind["heldout_skill"],
    )
    # an in-distribution (auth-A) query relabelled as held-out authority
    issues = check([replace(in_dist, kind="heldout_authority")])
    assert any("authority-not-held-out:auth-A" in i for i in issues)
    assert any("relevant-entry-authority-not-held-out" in i for i in issues)
    assert any("relevant-entry-is-a-train-split-node" in i for i in issues)
    # a held-out authority label with a train-authority relevant entry
    issues = check([replace(ho_auth, relevant_ids=in_dist.relevant_ids)])
    assert any("relevant-entry-authority-not-held-out" in i for i in issues)
    # a held-out skill query pointing at a train-split skill family
    issues = check([replace(ho_skill, relevant_ids=in_dist.relevant_ids)])
    assert any("relevant-entry-skill-family-not-held-out" in i for i in issues)
    # an unknown relevant entry cannot be verified — refused, not assumed
    issues = check([replace(ho_skill, relevant_ids=("no-such-entry",))])
    assert any("relevant-entry-skill-family-unknown:no-such-entry" in i for i in issues)
    assert any("relevant-entry-is-a-train-split-node" not in i for i in issues)
    # ANY query that repeats a train-split text is refused, whatever its label
    issues = check([replace(in_dist, text=train[0].anchor.upper() + "  ")])
    assert issues == [f"query:{in_dist.query_id}:text-is-a-train-split-text"]
    # missing held-out facts refuse every held-out label
    assert heldout_query_issues([ho_auth], entries, {}, [], node_families, ()) != []


# ── The index corpus is DERIVED from verified releases ──────────────


def test_index_entries_are_derived_from_verified_releases_and_forged_entries_are_refused(
    trained, tmp_path
):
    """Entries come from the pair release's released standard nodes and the
    released reference graph — never from an operator file. A reference-
    only card IS indexable (its approved retrieval purpose); a card in no
    release, a released node with altered text, a self-declared
    classification and an EVALUATION_ONLY card are refused by name."""
    pair_set, entries, binding = trained["pair_set"], trained["entries"], trained["binding"]
    report = trained["entry_report"]
    assert report["refused"] == [] and report["positiveOnlyNodesSkipped"] == []
    assert set(report["entriesByRelease"]) == set(binding.release_ids)
    pair_release, reference_release = pair_set.release_id, trained["reference_report"]["releaseId"]
    assert report["entriesByRelease"][reference_release] == 4
    for entry in entries:
        assert index_entry_issues(entry, binding) == []
        assert entry.release_id and entry.source_card_id and entry.classification
    # every indexed pair-release node is the anchor of a standard-side record
    anchors = {
        p.anchor_node_id
        for p in pair_set.pairs
        if p.relation_kind in ("standard_objective", "crosswalk_relation")
    }
    assert {e.entry_id for e in entries if e.release_id == pair_release} == anchors
    # reference-only content is indexed for its retrieval purpose only
    reference_only = [e for e in entries if e.classification == "REFERENCE_OR_RAG_ONLY"]
    assert reference_only and all(e.release_id == reference_release for e in reference_only)
    assert all(e.duplicate_of for e in reference_only)
    assert index_entry_issues(reference_only[0], binding, "index") == []
    assert any(
        "REFERENCE_OR_RAG_ONLY-not-permitted-for-train" in i
        for i in index_entry_issues(reference_only[0], binding, "train")
    )
    real = next(e for e in entries if e.release_id == pair_release)
    where = f"entry:{real.entry_id}"
    forged_card = replace(
        real,
        source_card_id="fx-not-in-any-manifest",
        source_card_digest="sha256:" + "ab" * 32,
        rights_source_id="nobody.granted",
    )
    codes = index_entry_issues(forged_card, binding)
    assert f"{where}:card-not-in-release:fx-not-in-any-manifest@2026-01" in codes
    assert any("node-not-released-under-card" in c for c in codes)
    assert any("classification-missing-not-permitted-for-index" in c for c in codes)
    laundered = replace(real, text="SECRET TEXT THAT WAS NEVER RELEASED")
    assert index_entry_issues(laundered, binding) == [f"{where}:text-not-released:{real.entry_id}"]
    self_declared = replace(real, classification="EVALUATION_ONLY")
    assert any(
        "classification-not-released:EVALUATION_ONLY" in c
        for c in index_entry_issues(self_declared, binding)
    )
    ghost = replace(real, entry_id="auth-A@2024#S.never-released")
    assert index_entry_issues(ghost, binding) == [
        "entry:auth-A@2024#S.never-released:node-not-in-release:auth-A@2024#S.never-released"
    ]
    # a release the binding does not know
    foreign = replace(real, release_id="some-other-release")
    assert any(
        "release-not-bound:some-other-release" in c for c in index_entry_issues(foreign, binding)
    )
    # the builder refuses by name and writes nothing
    forged_entry = replace(
        forged_card, entry_id="fx-forged#S.secret", text="SECRET TEXT THAT WAS NEVER RELEASED"
    )
    with pytest.raises(IndexEntriesRefused) as excinfo:
        build_index(
            trained["encoder"],
            [*entries, forged_entry],
            replace(
                trained["config"],
                corpus_snapshot_digest=corpus_snapshot_digest([*entries, forged_entry]),
            ),
            tmp_path / "forged",
            KEYRING,
            binding=binding,
        )
    assert excinfo.value.issues and all(
        i.startswith("entry:fx-forged#S.secret:") for i in excinfo.value.issues
    )
    assert "entry:fx-forged#S.secret:card-not-in-release:fx-not-in-any-manifest@2026-01" in (
        excinfo.value.issues
    )
    assert not (tmp_path / "forged" / "index-manifest.json").exists()
    # derivation is deterministic and independent of node ordering
    again, again_report = released_index_entries(
        pair_set, list(reversed(trained["reference_nodes"]))
    )
    assert again == entries and again_report == report
    # a hand-written entries file is not a path: entries without a binding are refused
    bare = [replace(e, release_id="", source_card_id="", classification="") for e in entries[:3]]
    for entry in bare:
        assert index_entry_issues(entry, binding)
