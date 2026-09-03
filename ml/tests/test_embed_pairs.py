"""CC-31 — the ``aivo-embed`` pair contract and the released-manifest loaders.

Every input is bound to source / version / rights; reference-only content
is permitted for its retrieval purpose only; a wrong family, a corrupted
shard, a forged receipt, a missing approval or an unreviewed crosswalk
loads nothing; a private evaluation item never enters training.
Fixtures are SYNTHETIC (tests/fixtures/embed, tests/fixtures/release).
"""

from __future__ import annotations

import json
import sys
from dataclasses import replace
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent / "fixtures" / "embed"))

from embed_testkit import (
    KEYRING,
    fixture_crosswalks,
    fixture_nodes,
    fixture_pairs,
    release_embed_pairs,
    release_reference_graph,
)
from release_testkit import fixture_request

import aivo_ml.embed.pairs as pairs_module
from aivo_ml.corpus.release_families import (
    FamilyReleaseRefused,
    LocalReleaseObjectStore,
    release_family,
)
from aivo_ml.embed.pairs import (
    CLASSIFICATION_USES,
    FAMILY_USES,
    LEARNER_FACING_RELATIONS,
    PAIR_USES,
    RELATION_KINDS,
    CurriculumNode,
    PairSetRefused,
    ReleaseBinding,
    assert_no_private_evaluation_items,
    build_positive_pairs,
    load_released_pairs,
    load_released_reference_nodes,
    narrow_data_origin,
    node_use_blockers,
    private_evaluation_item_hits,
    use_blockers,
)


@pytest.fixture(scope="module")
def released(tmp_path_factory):
    root = tmp_path_factory.mktemp("embed-release")
    return release_embed_pairs(root)


# ── Positive pairs ──────────────────────────────────────────────────


def test_positive_pairs_come_only_from_reviewed_nodes_and_reviewed_crosswalks():
    pairs, nodes, crosswalks = fixture_pairs()
    _, report = build_positive_pairs(nodes, crosswalks)
    kinds = report.to_dict()["byRelationKind"]
    assert set(kinds) == set(RELATION_KINDS), kinds
    assert all(v > 0 for v in kinds.values())
    refused = "\n".join(report.refused)
    assert "cw-candidate-0:not-reviewed-approved:candidate" in refused
    assert "cw-candidate-1:not-reviewed-approved:candidate" in refused
    assert "cw-rejected:not-reviewed-approved:reviewed_rejected" in refused
    assert "cw-prereq:relation-not-learner-facing:prerequisite" in refused
    for pair in pairs:
        assert not pair.issues(), pair.issues()
        if pair.relation_kind == "crosswalk_relation":
            assert pair.crosswalk_status == "reviewed_approved"
            assert pair.crosswalk_relation in LEARNER_FACING_RELATIONS
            assert pair.authority_id != pair.positive_authority_id
            assert pair.language == "en" and pair.positive_language == "es"


def test_a_draft_explanation_or_an_unreviewed_translation_is_refused():
    nodes = fixture_nodes()
    target = next(n for n in nodes if n.node_id == "auth-A@2024#S.frac-compare")
    draft = replace(
        next(n for n in nodes if n.node_kind == "explanation"),
        node_id="explanation:draft",
        review_status="draft",
    )
    translated = replace(
        target,
        node_id="auth-A@2024#S.frac-compare-translated",
        language="es",
        derived_by_translation=True,
        translation_reviewed=False,
    )
    _, report = build_positive_pairs([*nodes, draft, translated], fixture_crosswalks())
    refused = "\n".join(report.refused)
    assert "node:explanation:draft:not-reviewed:draft" in refused
    assert "translated-derivative-not-reviewed" in refused
    # a reviewed translation is admitted, with its OWN language preserved
    reviewed = replace(translated, translation_reviewed=True)
    pairs, _ = build_positive_pairs([*nodes, reviewed], [])
    mine = [p for p in pairs if p.anchor_node_id == reviewed.node_id]
    assert mine and mine[0].language == "es" and mine[0].authority_id == "auth-A"


def test_language_and_authority_metadata_are_preserved_verbatim():
    pairs, nodes, _ = fixture_pairs()
    by_id = {n.node_id: n for n in nodes}
    for pair in pairs:
        anchor, positive = by_id[pair.anchor_node_id], by_id[pair.positive_node_id]
        assert pair.language == anchor.language
        assert pair.positive_language == positive.language
        assert pair.authority_version_id == anchor.authority_version_id
        assert pair.positive_authority_version_id == positive.authority_version_id
        assert pair.source_card_id == anchor.source_card_id
        assert pair.positive_source_card_id == positive.source_card_id


def test_uses_are_derived_from_classification_family_and_purpose_never_declared():
    pairs, _, _ = fixture_pairs()
    pair = pairs[0]
    assert pair.allowed_uses == PAIR_USES
    assert use_blockers(pair, "train") == []
    reference_positive = replace(pair, positive_classification="REFERENCE_OR_RAG_ONLY")
    assert reference_positive.allowed_uses == ("index", "eval")
    assert any(
        "reference-only-content-refused-for-training" in b
        for b in use_blockers(reference_positive, "train")
    )
    assert use_blockers(reference_positive, "index") == []
    for classification in ("EVALUATION_ONLY", "HOLD_RIGHTS_UNCLEAR", "REJECTED"):
        bad = replace(pair, classification=classification)
        assert bad.allowed_uses == ()
        for use in PAIR_USES:
            assert use_blockers(bad, use), (classification, use)
    wrong_family = replace(pair, family="aivo_educore_sft")
    assert wrong_family.allowed_uses == ()
    assert any("family-not-an-embedding-input" in b for b in use_blockers(wrong_family, "train"))
    reference_release = replace(
        pair, family="curriculum_reference_graph", release_purpose="reference_retrieval"
    )
    assert "train" not in reference_release.allowed_uses
    assert any("lacks-train-purpose" in b for b in use_blockers(reference_release, "train"))
    assert use_blockers(reference_release, "index") == []
    assert use_blockers(pair, "serve") == [f"pair:{pair.pair_id}:unknown-use:serve"]
    assert set(CLASSIFICATION_USES) == {"TRAINING_CANDIDATE", "REFERENCE_OR_RAG_ONLY"}
    assert FAMILY_USES["curriculum_reference_graph"] == ("index", "eval")


# ── Released loaders ────────────────────────────────────────────────


def test_released_pairs_load_only_through_the_verified_release(released):
    manifest = released["release"].release_manifest
    pair_set = load_released_pairs(released["release_dir"], released["store"], "train", KEYRING)
    assert len(pair_set.pairs) == manifest["recordCount"] == len(released["pairs"])
    assert pair_set.release_id == manifest["releaseId"]
    assert pair_set.dataset_manifest_digest == manifest["datasetManifestDigest"]
    assert pair_set.refused == []
    assert pair_set.data_origin == "synthetic"  # invented sentences are declared synthetic
    splits = pair_set.by_split()
    assert set(splits) == {"train", "validation"}
    assert {p.classification for p in pair_set.pairs} == {"TRAINING_CANDIDATE"}
    assert {p.family for p in pair_set.pairs} == {"aivo_embed_pairs"}
    assert {p.release_purpose for p in pair_set.pairs} == {"model_training"}
    ids = {p.pair_id for p in released["pairs"]}
    assert {p.pair_id for p in pair_set.pairs} == ids
    # the released record carries both node surfaces and the positive's skill family
    by_id = {p.pair_id: p for p in released["pairs"]}
    for pair in pair_set.pairs:
        built = by_id[pair.pair_id]
        assert pair.anchor_surface == built.anchor_surface and pair.anchor_surface
        assert pair.positive_surface == built.positive_surface and pair.positive_surface
        assert (
            pair.positive_skill_family == built.positive_skill_family and pair.positive_skill_family
        )
    # the summary carries ids, digests and counts — never pair text
    summary = json.dumps(pair_set.summary())
    assert released["pairs"][0].positive not in summary


def test_data_origin_can_only_narrow(released):
    narrowed = load_released_pairs(
        released["release_dir"],
        released["store"],
        "train",
        KEYRING,
        data_origin_override="synthetic",
    )
    assert narrowed.data_origin == "synthetic"
    assert narrow_data_origin("real", None) == "real"
    assert narrow_data_origin("real", "mixed") == "mixed"
    assert narrow_data_origin("synthetic", "mixed") == "mixed"
    with pytest.raises(PairSetRefused, match="data-origin-cannot-widen"):
        narrow_data_origin("synthetic", "real")
    with pytest.raises(PairSetRefused, match="data-origin-cannot-widen"):
        narrow_data_origin("mixed", "real")
    with pytest.raises(PairSetRefused, match="data-origin-invalid"):
        narrow_data_origin("real", "genuine")


def test_a_wrong_family_is_refused_by_name(tmp_path, released):
    reference = release_reference_graph(tmp_path / "ref")
    with pytest.raises(PairSetRefused, match="family-not-embed-pairs:curriculum_reference_graph"):
        load_released_pairs(reference["release_dir"], reference["store"], "train", KEYRING)
    sft_store = LocalReleaseObjectStore(tmp_path / "sft" / "store")
    sft = release_family(
        fixture_request("aivo_educore_sft"),
        sft_store,
        tmp_path / "sft" / "releases",
        keyring=KEYRING,
    )
    with pytest.raises(PairSetRefused, match="family-not-embed-pairs:aivo_educore_sft"):
        load_released_pairs(sft.out_dir, sft_store, "train", KEYRING, require_approvals=False)
    with pytest.raises(PairSetRefused, match="family-not-reference-graph:aivo_embed_pairs"):
        load_released_reference_nodes(released["release_dir"], released["store"], "index", KEYRING)


def test_reference_only_content_is_refused_for_training_and_permitted_for_retrieval(tmp_path):
    reference = release_reference_graph(tmp_path / "ref")
    with pytest.raises(PairSetRefused, match="reference-only-content-refused-for-training"):
        load_released_reference_nodes(
            reference["release_dir"], reference["store"], "train", KEYRING
        )
    nodes, report = load_released_reference_nodes(
        reference["release_dir"], reference["store"], "index", KEYRING
    )
    assert report["nodes"] == 6 and report["refused"] == []
    classifications = {n.source_card_id: n.classification for n in nodes}
    assert classifications == {
        "fx-rel-standards-a": "REFERENCE_OR_RAG_ONLY",
        "fx-rel-standards-b": "TRAINING_CANDIDATE",
    }
    for node in nodes:
        assert node.family == "curriculum_reference_graph"
        assert node.release_purpose == "reference_retrieval"
        assert "train" not in node.allowed_uses
        assert node_use_blockers(node, "index") == []
        assert node_use_blockers(node, "eval") == []
        assert any(
            "refused-for-training" in b or "not-permitted-for-train" in b
            for b in node_use_blockers(node, "train")
        )
    # even the TRAINING_CANDIDATE card cannot be trained on THROUGH the reference family
    trainable = next(n for n in nodes if n.classification == "TRAINING_CANDIDATE")
    assert "family-curriculum_reference_graph-not-permitted-for-train" in " ".join(
        node_use_blockers(trainable, "train")
    )


def test_a_corrupted_shard_a_forged_receipt_or_a_missing_approval_loads_nothing(tmp_path):
    fx = release_embed_pairs(tmp_path / "a")
    store_root = fx["store_dir"]
    shard = next(p for p in sorted(store_root.rglob("*.jsonl")))
    original = shard.read_bytes()
    shard.write_bytes(original[:-3] + bytes([original[-3] ^ 0x01]) + original[-2:])
    with pytest.raises(PairSetRefused, match="release-not-verified"):
        load_released_pairs(fx["release_dir"], fx["store"], "train", KEYRING)
    shard.write_bytes(original)
    load_released_pairs(fx["release_dir"], fx["store"], "train", KEYRING)

    receipt_path = fx["release_dir"] / "release-receipt.json"
    receipt = json.loads(receipt_path.read_text())
    receipt["signature"]["signature"] = "0" * 64
    receipt_path.write_text(json.dumps(receipt, indent=2, sort_keys=True))
    with pytest.raises(PairSetRefused, match="receipt-signature"):
        load_released_pairs(fx["release_dir"], fx["store"], "train", KEYRING)

    unapproved = release_embed_pairs(tmp_path / "b", approve=False)
    with pytest.raises(PairSetRefused, match="release-not-approved:approval-missing"):
        load_released_pairs(unapproved["release_dir"], unapproved["store"], "train", KEYRING)
    with pytest.raises(PairSetRefused, match="release-not-verified:receipt-unverifiable"):
        load_released_pairs(unapproved["release_dir"], unapproved["store"], "train", None)


def test_a_record_whose_card_is_reference_only_is_refused_for_training_at_load(tmp_path):
    fx = release_embed_pairs(tmp_path / "c")
    manifest_path = fx["release_dir"] / "release-manifest.json"
    manifest = json.loads(manifest_path.read_text())
    # A releaser cannot silently reclassify: the manifest is bound to the
    # receipt, so a changed classification refuses verification first...
    for ref in manifest["sourceRefs"]:
        if ref["sourceCardId"] == "fx-rel-standards-b":
            ref["classification"] = "REFERENCE_OR_RAG_ONLY"
    manifest_path.write_text(json.dumps(manifest, indent=2, sort_keys=True))
    with pytest.raises(PairSetRefused, match="release-manifest-digest-mismatch"):
        load_released_pairs(fx["release_dir"], fx["store"], "train", KEYRING)


def test_private_evaluation_items_never_enter_training(tmp_path):
    pairs, _, _ = fixture_pairs()
    leaked = assert_no_private_evaluation_items(pairs, ["  " + pairs[3].positive.upper() + " "])
    assert leaked == [pairs[3].pair_id]
    assert (
        assert_no_private_evaluation_items(pairs, ["Nothing in the training set says this."]) == []
    )
    # and CC-28's own release gate refuses a release whose evaluation item
    # IS a training record (train/eval leakage), so it cannot even exist
    from embed_testkit import embed_release_request, fixture_ledger

    ledger = fixture_ledger()
    request = embed_release_request(pairs, ledger, eval_items=[("fx-eval-leak", pairs[0].positive)])
    store = LocalReleaseObjectStore(tmp_path / "store")
    with pytest.raises(FamilyReleaseRefused) as excinfo:
        release_family(request, store, tmp_path / "releases", keyring=KEYRING)
    assert any("leak" in i or "contamination" in i for i in excinfo.value.issues), (
        excinfo.value.issues
    )


def test_node_contract_refuses_missing_language_authority_or_rights():
    node = fixture_nodes()[0]
    assert node.issues() == []
    assert "language-missing-or-invalid" in " ".join(replace(node, language="").issues())
    assert "missing:authority_version_id" in " ".join(
        replace(node, authority_version_id="").issues()
    )
    assert "invalid:source_card_digest" in " ".join(
        replace(node, source_card_digest="sha256:nope").issues()
    )
    assert "classification-unknown" in " ".join(replace(node, classification="TRUST_ME").issues())
    assert "unknown-node-kind" in " ".join(replace(node, node_kind="lesson").issues())
    roundtrip = CurriculumNode.from_dict(node.to_dict())
    assert roundtrip == node


# ── Fail closed on what the release does not say ────────────────────


def test_a_positive_card_absent_from_the_release_is_refused_never_inherited(tmp_path):
    """Planted: a released record whose positive names a card the manifest's
    ``sourceRefs`` do not carry. It must NOT inherit the anchor's
    classification; it is refused by name, the rest of the release loads."""
    from embed_testkit import embed_release_request, fixture_ledger, records_for_pairs

    pairs, _, _ = fixture_pairs()
    ledger = fixture_ledger()
    records = records_for_pairs(pairs)
    victim = records[0]
    victim["content"]["positiveSourceCardId"] = "fx-card-nobody-released"
    request = embed_release_request(pairs, ledger, records=records)
    store = LocalReleaseObjectStore(tmp_path / "store")
    release = release_family(request, store, tmp_path / "releases", keyring=KEYRING)
    from embed_testkit import approve_release

    approve_release(release.out_dir, release.release_manifest)
    pair_set = load_released_pairs(release.out_dir, store, "train", KEYRING)
    assert len(pair_set.pairs) == len(pairs) - 1
    assert victim["recordId"] not in {p.pair_id for p in pair_set.pairs}
    assert (
        f"pair:{victim['recordId']}:positive-card-not-in-release:fx-card-nobody-released@2026-01"
        in pair_set.refused
    )
    assert any(
        i.startswith(f"pair:{victim['recordId']}:classification-unknown:positive_classification")
        for i in pair_set.refused
    )


def test_a_record_missing_from_the_record_index_refuses_the_release(released, monkeypatch):
    """Planted: the verified record index knows every record but one. The
    record is not defaulted to ``train``; the release is refused."""
    real = pairs_module._read_index

    def one_short(store, family_id, manifest, kind):
        doc, digest = real(store, family_id, manifest, kind)
        doc = json.loads(json.dumps(doc))
        first = sorted(doc["records"])[0]
        doc["records"].pop(first)
        return doc, digest

    monkeypatch.setattr(pairs_module, "_read_index", one_short)
    with pytest.raises(PairSetRefused, match="record-index-missing-record:"):
        load_released_pairs(released["release_dir"], released["store"], "train", KEYRING)


def test_the_release_binding_states_only_what_the_verified_release_says(released):
    pair_set = load_released_pairs(released["release_dir"], released["store"], "train", KEYRING)
    binding = ReleaseBinding.from_pair_set(pair_set)
    manifest = released["release"].release_manifest
    assert binding.release_ids == [manifest["releaseId"]]
    assert set(binding.cards) == {
        (r["sourceCardId"], r["sourceCardVersion"]) for r in manifest["sourceRefs"]
    }
    assert binding.inconsistent_nodes == {}
    assert set(binding.nodes) == {
        n for p in pair_set.pairs for n in (p.anchor_node_id, p.positive_node_id)
    }
    row = manifest["sourceRefs"][0]
    key = (row["sourceCardId"], row["sourceCardVersion"])
    ok = {
        "source_card_id": key[0],
        "source_card_version": key[1],
        "source_card_digest": row["cardDigest"],
        "rights_source_id": row["rightsSourceId"],
        "classification": row["classification"],
    }
    assert binding.card_issues("x", **ok) == []
    assert binding.card_issues("x", **{**ok, "source_card_id": "fx-nope"}) == [
        "x:card-not-in-release:fx-nope@2026-01"
    ]
    assert binding.card_issues("x", **{**ok, "source_card_digest": "sha256:" + "0" * 64}) == [
        f"x:card-digest-not-released:{key[0]}@{key[1]}"
    ]
    assert binding.card_issues("x", **{**ok, "rights_source_id": "nobody"}) == [
        f"x:rights-source-not-released:nobody!={row['rightsSourceId']}"
    ]
    assert binding.card_issues("x", **{**ok, "classification": "REFERENCE_OR_RAG_ONLY"}) == [
        f"x:classification-not-released:REFERENCE_OR_RAG_ONLY!={row['classification']}"
    ]
    pair = pair_set.pairs[0]
    facts = {
        "authority_id": pair.authority_id,
        "authority_version_id": pair.authority_version_id,
        "language": pair.language,
        "source_card_id": pair.source_card_id,
        "source_card_version": pair.source_card_version,
    }
    assert binding.node_issues("x", pair.anchor_node_id, pair.anchor, **facts) == []
    assert binding.node_issues("x", pair.anchor_node_id, pair.anchor_surface.upper(), **facts) == []
    assert binding.node_issues("x", pair.anchor_node_id, "never released", **facts) == [
        f"x:text-not-released:{pair.anchor_node_id}"
    ]
    assert binding.node_issues("x", "ghost", pair.anchor, **facts) == [
        "x:node-not-in-release:ghost"
    ]
    assert binding.release_issues("x", pair.release_id, pair.family, pair.release_purpose) == []
    assert binding.release_issues("x", pair.release_id, "aivo_educore_sft", "") == [
        "x:family-not-release-family:aivo_educore_sft!=aivo_embed_pairs"
    ]
    assert binding.summary()["cards"] == len(manifest["sourceRefs"])
    # generic private-item helper: labels, folded exact match, deduplicated
    assert private_evaluation_item_hits(
        [("a", "Hello  World"), ("b", "other")], ["hello world"]
    ) == ["a"]
    assert private_evaluation_item_hits([("a", "x")], []) == []
