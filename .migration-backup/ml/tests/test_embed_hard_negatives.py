"""CC-31 — deterministic hard-negative mining for ``aivo-embed``.

Every kind the prompt names is mined from the fixture graph + CC-26
records; a negative is never the pair's own anchor or positive; two runs
are byte-identical; candidates contribute nothing; the policy is
content-addressed and validated. Every negative is BOUND to the verified
release: a node from a card no manifest names, a forged digest / rights
source / classification, a released node with altered text or metadata,
and mining for training without a release binding are all refused by
name. Fixtures are SYNTHETIC.
"""

from __future__ import annotations

import sys
from dataclasses import replace
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent / "fixtures" / "embed"))

from embed_testkit import fixture_pairs, release_embed_pairs, released_pair_set

from aivo_ml.embed.hard_negatives import (
    HARD_NEGATIVE_KINDS,
    HardNegative,
    HardNegativePolicy,
    grade_distance,
    hard_negative_release_issues,
    hard_negative_use_blockers,
    jaccard,
    mine_hard_negatives,
    node_release_issues,
    stems,
)
from aivo_ml.embed.pairs import (
    CurriculumNode,
    PairSetRefused,
    ReleaseBinding,
    node_use_blockers,
)


@pytest.fixture(scope="module")
def mined(tmp_path_factory):
    fx = release_embed_pairs(tmp_path_factory.mktemp("embed-hn"))
    pair_set = released_pair_set(fx)
    binding = ReleaseBinding.from_pair_set(pair_set)
    negatives, report = mine_hard_negatives(
        pair_set.pairs, fx["nodes"], HardNegativePolicy(), fx["crosswalks"], binding=binding
    )
    return {
        **fx,
        "pair_set": pair_set,
        "binding": binding,
        "negatives": negatives,
        "report": report,
    }


def _for(negatives, pair_id, kind=None):
    return [n for n in negatives if n.pair_id == pair_id and (kind is None or n.kind == kind)]


def _pair(pairs, anchor_node_id, kind):
    return next(p for p in pairs if p.anchor_node_id == anchor_node_id and p.relation_kind == kind)


def test_every_named_kind_is_mined_and_the_report_counts_it(mined):
    negatives, report = mined["negatives"], mined["report"]
    counts = report.to_dict()["byKind"]
    assert set(counts) == set(HARD_NEGATIVE_KINDS), counts
    assert all(v > 0 for v in counts.values())
    assert report.negatives == len(negatives) == sum(counts.values())
    assert report.policy_digest.startswith("sha256:")
    rendered = report.to_dict()
    assert rendered["boundToVerifiedRelease"] is True
    assert rendered["releaseId"] == mined["pair_set"].release_id
    assert rendered["textSource"] == "verified-release-records"
    assert rendered["nodesRefusedUnreleased"] == 0 and rendered["refusedNodes"] == {}


def test_a_negative_is_never_the_pairs_own_anchor_or_positive_and_the_cap_holds(mined):
    pairs, negatives = mined["pairs"], mined["negatives"]
    by_pair = {p.pair_id: p for p in pairs}
    per_pair_kind: dict[tuple[str, str], int] = {}
    for neg in negatives:
        pair = by_pair[neg.pair_id]
        assert neg.negative_node_id not in (pair.anchor_node_id, pair.positive_node_id)
        per_pair_kind[(neg.pair_id, neg.kind)] = per_pair_kind.get((neg.pair_id, neg.kind), 0) + 1
    assert max(per_pair_kind.values()) <= HardNegativePolicy().per_pair
    # within one pair a node is used at most once across kinds
    seen: dict[str, set[str]] = {}
    for neg in negatives:
        assert neg.negative_node_id not in seen.setdefault(neg.pair_id, set())
        seen[neg.pair_id].add(neg.negative_node_id)


def test_wrong_version_and_wrong_authority_negatives_target_the_same_code_elsewhere(mined):
    pairs, negatives = mined["pairs"], mined["negatives"]
    pair = _pair(pairs, "auth-A@2024#S.frac-compare", "standard_objective")
    versions = {n.negative_node_id for n in _for(negatives, pair.pair_id, "wrong_version")}
    assert versions == {"auth-A@2019#S.frac-compare"}
    authorities = {n.negative_node_id for n in _for(negatives, pair.pair_id, "wrong_authority")}
    assert "auth-B@2023#S.frac-compare" in authorities
    for neg in _for(negatives, pair.pair_id, "wrong_authority"):
        assert neg.authority_id != "auth-A"
        assert neg.language == "es"


def test_nearby_grade_and_same_label_different_depth(mined):
    pairs, nodes, negatives = mined["pairs"], mined["nodes"], mined["negatives"]
    by_id = {n.node_id: n for n in nodes}
    pair = _pair(pairs, "auth-A@2024#S.ratio-rate", "standard_objective")
    target = by_id[pair.positive_node_id]
    for neg in _for(negatives, pair.pair_id, "nearby_grade"):
        node = by_id[neg.negative_node_id]
        assert node.authority_version_id == target.authority_version_id
        assert node.subject == target.subject
        assert node.concept_id != target.concept_id
        assert grade_distance(node.grade_band, target.grade_band) == 1
    depths = _for(negatives, pair.pair_id, "same_label_different_depth")
    assert depths, "the strand heading shares the label at another depth"
    for neg in depths:
        node = by_id[neg.negative_node_id]
        assert node.depth != target.depth
        assert (
            jaccard(stems(node.label), stems(target.label))
            >= HardNegativePolicy().same_label_min_overlap
        )


def test_prerequisite_vs_target_uses_the_graph_and_reviewed_crosswalks_only(mined):
    pairs, crosswalks, negatives = mined["pairs"], mined["crosswalks"], mined["negatives"]
    pair = _pair(pairs, "auth-A@2024#S.decimal-ops", "standard_objective")
    prereqs = {n.negative_node_id for n in _for(negatives, pair.pair_id, "prerequisite_vs_target")}
    assert "auth-A@2024#S.place-value" in prereqs  # graph prerequisite
    assert "auth-B@2023#S.place-value" in prereqs  # reviewed CC-26 prerequisite mapping
    # a CANDIDATE prerequisite mapping contributes nothing
    candidate_only = [
        {**cw, "status": "candidate", "relation": "needs_review"}
        if cw["crosswalkId"] == "cw-prereq"
        else cw
        for cw in crosswalks
    ]
    again, _ = mine_hard_negatives(
        pairs, mined["nodes"], HardNegativePolicy(), candidate_only, binding=mined["binding"]
    )
    prereqs_again = {
        n.negative_node_id for n in _for(again, pair.pair_id, "prerequisite_vs_target")
    }
    assert "auth-B@2023#S.place-value" not in prereqs_again
    assert "auth-A@2024#S.place-value" in prereqs_again


def test_multilingual_false_friend_shares_a_surface_form_but_not_the_concept(mined):
    pairs, nodes, negatives = mined["pairs"], mined["nodes"], mined["negatives"]
    by_id = {n.node_id: n for n in nodes}
    pair = _pair(pairs, "auth-A@2024#S.area-rect", "standard_objective")
    friends = _for(negatives, pair.pair_id, "multilingual_false_friend")
    ids = {n.negative_node_id for n in friends}
    assert "auth-B@2023#S.rectas-paralelas" in ids, ids
    target = by_id[pair.positive_node_id]
    for neg in friends:
        node = by_id[neg.negative_node_id]
        assert node.language != target.language
        assert node.concept_id != target.concept_id
        assert (
            jaccard(stems(node.label), stems(target.label))
            >= HardNegativePolicy().false_friend_min_overlap
        )
    # the Spanish TRANSLATION of the same concept is a wrong_authority negative, never a false friend
    assert "auth-B@2023#S.area-rect" not in ids


def test_mining_is_deterministic_and_policy_is_content_addressed(mined):
    pairs, nodes, crosswalks, binding = (
        mined["pair_set"].pairs,
        mined["nodes"],
        mined["crosswalks"],
        mined["binding"],
    )
    a, ra = mine_hard_negatives(pairs, nodes, HardNegativePolicy(), crosswalks, binding=binding)
    b, rb = mine_hard_negatives(
        list(reversed(pairs)),
        list(reversed(nodes)),
        HardNegativePolicy(),
        crosswalks,
        binding=binding,
    )
    assert [n.to_dict() for n in a] == [n.to_dict() for n in b]
    assert ra.to_dict() == rb.to_dict()
    assert HardNegativePolicy().digest() != HardNegativePolicy(per_pair=2).digest()
    narrow, report = mine_hard_negatives(
        pairs, nodes, HardNegativePolicy(kinds=("wrong_version",)), crosswalks, binding=binding
    )
    assert {n.kind for n in narrow} == {"wrong_version"}
    assert set(report.to_dict()["byKind"]) == {"wrong_version"}


def test_policy_validation_refuses_unknown_kinds_and_bad_caps():
    assert HardNegativePolicy().validate() == []
    assert HardNegativePolicy(kinds=("random",)).validate() == [
        "unknown hard-negative kinds: ['random']"
    ]
    assert "per_pair must be positive" in HardNegativePolicy(per_pair=0).validate()
    assert "at least one hard-negative kind is required" in HardNegativePolicy(kinds=()).validate()
    with pytest.raises(ValueError, match="policy invalid"):
        mine_hard_negatives([], [], HardNegativePolicy(kinds=("random",)))
    assert grade_distance("3-5", "6-8") == 1
    assert grade_distance("K-2", "6-8") == 4
    assert grade_distance("3", "3-5") == 0
    assert grade_distance("3-5", "Cycle 1") is None


def test_every_negative_carries_the_binding_of_its_node_and_of_the_release(mined):
    nodes, negatives, report, binding = (
        mined["nodes"],
        mined["negatives"],
        mined["report"],
        mined["binding"],
    )
    by_id = {n.node_id: n for n in nodes}
    assert negatives
    for neg in negatives:
        node = by_id[neg.negative_node_id]
        assert neg.source_card_id == node.source_card_id
        assert neg.source_card_version == node.source_card_version
        assert neg.source_card_digest == node.source_card_digest
        assert neg.rights_source_id == node.rights_source_id
        assert neg.classification == node.classification == "TRAINING_CANDIDATE"
        assert neg.family == node.family and neg.release_purpose == node.release_purpose
        assert neg.skill_family == (node.skill_family or node.concept_id or node.node_id)
        assert neg.release_id == mined["pair_set"].release_id  # stamped by the miner
        assert neg.text == node.surface
        assert hard_negative_use_blockers(neg, "train") == []
        assert hard_negative_release_issues(neg, binding) == []
        assert set(neg.group_keys()) == {
            "source_card",
            "authority",
            "skill_family",
            "template_family",
        }
    assert HardNegative.from_dict(negatives[0].to_dict()) == negatives[0]
    assert report.to_dict()["refusedNodes"] == {} and report.to_dict()["use"] == "train"
    assert report.to_dict()["nodesOffered"] == report.to_dict()["nodesEligible"] == len(nodes)


def test_planted_reference_only_nodes_are_refused_as_negatives_and_recorded(mined):
    """Planted defect: every auth-B node re-classified REFERENCE_OR_RAG_ONLY
    under the reference-graph family. They must not become training
    negatives (positives from them are already refused by the pair
    contract), and the report must name each refusal — both by the use
    rule and because the RELEASE recorded a different classification."""
    pairs, nodes, crosswalks, binding = (
        mined["pair_set"].pairs,
        mined["nodes"],
        mined["crosswalks"],
        mined["binding"],
    )
    planted = [
        replace(n, classification="REFERENCE_OR_RAG_ONLY", family="curriculum_reference_graph")
        if n.authority_id == "auth-B"
        else n
        for n in nodes
    ]
    planted_ids = {n.node_id for n in planted if n.authority_id == "auth-B"}
    assert planted_ids
    assert any(n.authority_id == "auth-B" for n in mined["negatives"])  # the fixture uses them
    for node in planted:
        if node.node_id in planted_ids:
            assert any(
                "reference-only-content-refused-for-training" in b
                for b in node_use_blockers(node, "train")
            )
    negatives, report = mine_hard_negatives(
        pairs, planted, HardNegativePolicy(), crosswalks, binding=binding
    )
    assert not any(n.negative_node_id in planted_ids for n in negatives)
    assert not any(n.classification == "REFERENCE_OR_RAG_ONLY" for n in negatives)
    assert set(report.refused_nodes) == planted_ids
    for node_id, codes in report.refused_nodes.items():
        assert any("reference-only-content-refused-for-training" in c for c in codes), node_id
        assert any("classification-not-released:REFERENCE_OR_RAG_ONLY" in c for c in codes)
        assert any("family-not-release-family" in c for c in codes)
    rendered = report.to_dict()
    assert rendered["refusedNodeCount"] == rendered["nodesRefusedUnreleased"] == len(planted_ids)
    assert rendered["nodesEligible"] == len(nodes) - len(planted_ids)
    # the same nodes ARE eligible for the retrieval uses (no binding needed there)
    _, for_index = mine_hard_negatives(
        pairs, planted, HardNegativePolicy(), crosswalks, use="index"
    )
    assert for_index.refused_nodes == {}
    with pytest.raises(ValueError, match="unknown use"):
        mine_hard_negatives(pairs, planted, HardNegativePolicy(), crosswalks, use="serve")


def test_a_forged_negative_without_a_binding_is_refused_by_name(mined):
    negatives = mined["negatives"]
    good = negatives[0]
    assert hard_negative_use_blockers(good) == []
    forged = replace(good, source_card_digest="sha256:nope", rights_source_id="", classification="")
    codes = hard_negative_use_blockers(forged, "train")
    assert any(c.endswith("invalid:source_card_digest") for c in codes)
    assert any(c.endswith("missing:rights_source_id") for c in codes)
    assert any("classification-missing-not-permitted-for-train" in c for c in codes)
    reference_only = replace(good, classification="REFERENCE_OR_RAG_ONLY")
    assert any(
        "reference-only-content-refused-for-training" in c
        for c in hard_negative_use_blockers(reference_only, "train")
    )
    assert hard_negative_use_blockers(reference_only, "index") == []
    eval_only = replace(good, release_purpose="reference_retrieval")
    assert any("lacks-train-purpose" in c for c in hard_negative_use_blockers(eval_only, "train"))
    assert hard_negative_use_blockers(good, "serve") == [
        f"negative:{good.pair_id}:{good.negative_node_id}:unknown-use:serve"
    ]


# ── Bound to the VERIFIED release, never to the nodes file ──────────


def _forged_node(template: CurriculumNode) -> CurriculumNode:
    """The reviewer's probe: a node from a card in NO manifest, with a
    well-formed but unreleased digest, an unknown rights source and a
    self-declared TRAINING_CANDIDATE classification."""
    return replace(
        template,
        node_id="fx-forged#S.secret",
        code="XX.3-5.99",
        label="Secret standard",
        text="SECRET TEXT THAT WAS NEVER RELEASED OR RIGHTS-CLEARED",
        concept_id="secret",
        skill_family="secret",
        source_card_id="fx-not-in-any-manifest",
        source_card_version="2026-01",
        source_card_digest="sha256:" + "ab" * 32,
        rights_source_id="nobody.granted",
        classification="TRAINING_CANDIDATE",
    )


def test_a_node_from_a_card_in_no_release_is_refused_as_negative_material_by_name(mined):
    pairs, nodes, crosswalks, binding = (
        mined["pair_set"].pairs,
        mined["nodes"],
        mined["crosswalks"],
        mined["binding"],
    )
    template = next(n for n in nodes if n.node_id == "auth-A@2024#S.area-rect")
    forged = _forged_node(template)
    assert forged.issues() == []  # well-formed: the node contract alone cannot catch it
    assert node_use_blockers(forged, "train") == []  # the use rule alone cannot either
    codes = node_release_issues(forged, binding)
    assert codes == [
        "node:fx-forged#S.secret:card-not-in-release:fx-not-in-any-manifest@2026-01",
        "node:fx-forged#S.secret:node-not-in-release:fx-forged#S.secret",
    ]
    negatives, report = mine_hard_negatives(
        pairs, [*nodes, forged], HardNegativePolicy(), crosswalks, binding=binding
    )
    assert not any(n.negative_node_id == forged.node_id for n in negatives)
    assert "SECRET TEXT" not in " ".join(n.text for n in negatives)
    assert report.refused_nodes == {forged.node_id: codes}
    assert report.to_dict()["nodesRefusedUnreleased"] == 1
    # without the forgery the same nodes mine byte-identically
    baseline, _ = mine_hard_negatives(
        pairs, nodes, HardNegativePolicy(), crosswalks, binding=binding
    )
    assert [n.to_dict() for n in baseline] == [n.to_dict() for n in negatives]


def test_a_released_node_with_altered_text_or_metadata_is_refused(mined):
    """A released card does not launder unreleased text: a node that keeps
    the real card row but carries text, an edition, a language or a
    digest the release never carried for it is refused by name."""
    binding, nodes = mined["binding"], mined["nodes"]
    real = next(n for n in nodes if n.node_id == "auth-A@2024#S.area-rect")
    assert node_release_issues(real, binding) == []
    where = f"node:{real.node_id}"
    tampered_text = replace(real, text="An objective sentence the release never carried.")
    assert node_release_issues(tampered_text, binding) == [
        f"{where}:text-not-released:{real.node_id}"
    ]
    wrong_edition = replace(real, authority_version_id="auth-A@2030")
    assert f"{where}:authority-version-not-released:{real.node_id}:auth-A@2030" in (
        node_release_issues(wrong_edition, binding)
    )
    wrong_language = replace(real, language="fr")
    assert f"{where}:language-not-released:{real.node_id}:fr" in (
        node_release_issues(wrong_language, binding)
    )
    wrong_digest = replace(real, source_card_digest="sha256:" + "cd" * 32)
    assert node_release_issues(wrong_digest, binding) == [
        f"{where}:card-digest-not-released:{real.source_card_id}@{real.source_card_version}"
    ]
    wrong_rights = replace(real, rights_source_id="fx.oer.b")
    assert any(
        "rights-source-not-released:fx.oer.b" in c
        for c in node_release_issues(wrong_rights, binding)
    )
    # another release's card under this node id (a card the release names, but not for this node)
    other_card = replace(
        real,
        source_card_id="fx-rel-oer-lessons-b",
        source_card_digest=next(
            n.source_card_digest for n in nodes if n.source_card_id == "fx-rel-oer-lessons-b"
        ),
        rights_source_id="fx.oer.b",
    )
    assert any(
        "node-not-released-under-card" in c for c in node_release_issues(other_card, binding)
    )
    unknown_node = replace(real, node_id="auth-A@2024#S.never-released")
    assert node_release_issues(unknown_node, binding) == [
        "node:auth-A@2024#S.never-released:node-not-in-release:auth-A@2024#S.never-released"
    ]
    # and the same facts, re-derived from a negative that was already mined
    good = next(n for n in mined["negatives"] if n.negative_node_id == real.node_id)
    assert hard_negative_release_issues(good, binding) == []
    assert any(
        "text-not-released" in c
        for c in hard_negative_release_issues(replace(good, text=good.text + " extra"), binding)
    )
    assert any(
        "release-not-bound:other" in c
        for c in hard_negative_release_issues(replace(good, release_id="other"), binding)
    )


def test_mining_for_training_without_a_verified_release_binding_is_refused():
    pairs, nodes, crosswalks = fixture_pairs()
    with pytest.raises(PairSetRefused, match="require-a-verified-release-binding"):
        mine_hard_negatives(pairs, nodes, HardNegativePolicy(), crosswalks)
    with pytest.raises(PairSetRefused, match="require-a-verified-release-binding"):
        mine_hard_negatives(pairs, nodes, HardNegativePolicy(), crosswalks, use="train")
    # a binding over two releases is not a pair-release binding
    two = ReleaseBinding()
    two.releases = {"a": {}, "b": {}}
    with pytest.raises(PairSetRefused, match="exactly-one-pair-release-binding"):
        mine_hard_negatives(pairs, nodes, HardNegativePolicy(), crosswalks, binding=two)
