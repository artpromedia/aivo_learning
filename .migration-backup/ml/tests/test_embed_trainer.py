"""CC-31 — the contrastive ``aivo-embed`` trainer on tiny CPU fixtures.

What these tests can honestly prove: the tokenizer and encoder are
deterministic, the validation split is disjoint on source / authority /
skill / template, the loop trains and records dimension, normalisation,
batch construction, temperature, hard-negative policy, memory,
throughput and an honest cost line, the receipt is written by the loop
from its own outcome (a planted crash yields ``failed`` and no
signature), reference-only content and an unapproved base are refused,
and two runs with the same seed produce a byte-identical artifact. They
do NOT show that anything trains well at scale.
"""

from __future__ import annotations

import json
import sys
from dataclasses import replace
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent / "fixtures" / "embed"))

from embed_testkit import KEYRING, fixture_pairs, release_embed_pairs, released_pair_set

from aivo_ml.embed.hard_negatives import HardNegativePolicy, mine_hard_negatives
from aivo_ml.embed.pairs import PairSetRefused, ReleaseBinding
from aivo_ml.embed.trainer import (
    MODEL_FILE,
    RECEIPT_FILE,
    SPLIT_FILE,
    TELEMETRY_FILE,
    BaseModelNotApproved,
    EmbedEncoder,
    EmbedModelConfig,
    HashedNgramTokenizer,
    ModelIntegrityError,
    SplitNotDisjoint,
    TrainConfig,
    cost_estimate,
    disjoint_split,
    negative_leakage_issues,
    select_training_negatives,
    train_embedder,
)
from aivo_ml.receipts import verify_receipt

SMALL = EmbedModelConfig(buckets=2048, hidden=32, dim=16)
FAST = TrainConfig(epochs=3, batch_size=8)


@pytest.fixture(scope="module")
def released(tmp_path_factory):
    root = tmp_path_factory.mktemp("embed-train")
    fx = release_embed_pairs(root)
    fx["pair_set"] = released_pair_set(fx)
    fx["binding"] = ReleaseBinding.from_pair_set(fx["pair_set"])
    fx["negatives"], _ = mine_hard_negatives(
        fx["pair_set"].pairs,
        fx["nodes"],
        HardNegativePolicy(),
        fx["crosswalks"],
        binding=fx["binding"],
    )
    return fx


# ── Tokenizer / model config ────────────────────────────────────────


def test_tokenizer_is_deterministic_bounded_and_content_addressed(tmp_path):
    tok = HashedNgramTokenizer(buckets=512)
    a = tok.encode("Compare fractions")
    assert a == tok.encode("  compare   FRACTIONS ")  # case / whitespace folded
    assert all(1 <= i < 512 for i in a)
    assert tok.encode("") == [0] and tok.encode("   ") == [0]
    assert tok.encode("Comparer des fractions") != a
    tok.save(tmp_path / "tok.json")
    assert HashedNgramTokenizer.load(tmp_path / "tok.json") == tok
    assert tok.digest() == HashedNgramTokenizer(buckets=512).digest()
    assert tok.digest() != HashedNgramTokenizer(buckets=1024).digest()
    assert HashedNgramTokenizer(buckets=8).validate() == ["buckets must be at least 16"]


def test_model_config_refuses_an_unapproved_base_and_nonsense_dims():
    assert SMALL.validate() == []
    assert "dim must not exceed hidden" in EmbedModelConfig(hidden=8, dim=16).validate()
    issues = EmbedModelConfig(base_model="some-open-encoder").validate()
    assert issues and issues[0].startswith("base-model-not-approved:some-open-encoder")
    assert SMALL.digest() != replace(SMALL, dim=8).digest()
    assert SMALL.to_dict()["track"] == "track-b"


# ── Split ───────────────────────────────────────────────────────────


def test_validation_split_is_disjoint_on_source_authority_skill_and_template():
    pairs, _, _ = fixture_pairs()
    train, validation, report = disjoint_split(pairs, 0.25, 7)
    assert report.disjoint == {
        "source_card": True,
        "authority": True,
        "skill_family": True,
        "template_family": True,
    }
    assert report.held_out["authority"] == ["auth-C"]
    assert report.held_out["source_card"] == ["fx-rel-standards-b"]
    assert not set(report.held_out["skill_family"]) & {p.skill_family for p in train}
    assert len(train) + len(validation) == len(pairs)
    assert validation and train
    assert {p.authority_id for p in validation} == {"auth-C"}
    assert not set(report.held_out["skill_family"]) & {p.positive_skill_family for p in train}
    # deterministic for a seed, and the smallest component is held out
    assert disjoint_split(pairs, 0.25, 7)[2].to_dict() == report.to_dict()
    # planted: one auth-A pair whose POSITIVE belongs to a held-out (auth-C) skill
    # family — the positive side takes part in the split keys, so the two
    # components fuse and the set is refused instead of reported disjoint
    held_out_family = report.held_out["skill_family"][0]
    victim = next(p for p in pairs if p.authority_id == "auth-A")
    planted = [
        replace(p, positive_skill_family=held_out_family) if p.pair_id == victim.pair_id else p
        for p in pairs
    ]
    with pytest.raises(SplitNotDisjoint, match="impossible"):
        disjoint_split(planted, 0.25, 7)


def test_an_entangled_pair_set_cannot_be_split_and_is_refused():
    pairs, _, _ = fixture_pairs()
    only_a = [
        p for p in pairs if p.authority_id == "auth-A" and p.positive_authority_id == "auth-A"
    ]
    with pytest.raises(SplitNotDisjoint, match="impossible"):
        disjoint_split(only_a, 0.25, 1)
    with pytest.raises(SplitNotDisjoint, match="no pairs"):
        disjoint_split([], 0.25, 1)


# ── Training ────────────────────────────────────────────────────────


def test_training_completes_records_every_tracked_quantity_and_signs_the_receipt(
    tmp_path, released
):
    result = train_embedder(
        released["pair_set"], released["negatives"], SMALL, FAST, tmp_path / "run", keyring=KEYRING
    )
    assert result.status == "completed"
    receipt = result.receipt
    assert verify_receipt(receipt, KEYRING) == []
    assert receipt.model_id == "aivo-embed" and receipt.track == "track-b"
    assert receipt.inputs.base_model is None
    assert receipt.inputs.data_origin == "synthetic"
    assert receipt.inputs.corpus_manifest_digest == released["pair_set"].dataset_manifest_digest
    assert receipt.run.steps_completed == receipt.run.steps_planned > 0
    t = result.telemetry
    assert t["embeddingDim"] == 16 and t["normalized"] is True
    assert t["temperature"] == FAST.temperature
    assert t["batchConstruction"]["batchSize"] == 8
    assert t["batchConstruction"]["inBatchNegatives"] is True
    assert t["batchConstruction"]["hardNegativesUsed"] > 0
    assert t["hardNegativePolicyDigest"] == FAST.hard_negative_policy.digest()
    assert t["peakRssMb"] > 0 and t["throughputPairsPerSecond"] > 0 and t["wallSeconds"] > 0
    assert t["cost"]["usd"] is None and "unavailable" in t["cost"]["basis"]
    assert t["validationLoss"] is not None and len(t["epochLosses"]) == FAST.epochs
    assert t["epochLosses"][-1] < t["epochLosses"][0]  # the loop learns on the fixture
    assert t["environment"].startswith("cpu-fixture")
    assert t["split"]["disjoint"]["authority"] is True
    for name in (
        MODEL_FILE,
        RECEIPT_FILE,
        TELEMETRY_FILE,
        SPLIT_FILE,
        "model.json",
        "tokenizer.json",
    ):
        assert (tmp_path / "run" / name).exists(), name
    split = json.loads((tmp_path / "run" / SPLIT_FILE).read_text())
    assert set(split["train"]).isdisjoint(split["validation"])
    assert receipt.notes.startswith("aivo-embed telemetry sha256:")
    on_disk = json.loads((tmp_path / "run" / RECEIPT_FILE).read_text())
    assert on_disk["signature"]["alg"] == "hmac-sha256"


def test_the_same_seed_reproduces_the_artifact_byte_for_byte(tmp_path, released):
    a = train_embedder(
        released["pair_set"], released["negatives"], SMALL, FAST, tmp_path / "a", keyring=KEYRING
    )
    b = train_embedder(
        released["pair_set"], released["negatives"], SMALL, FAST, tmp_path / "b", keyring=KEYRING
    )
    assert a.receipt.artifact_digest == b.receipt.artifact_digest
    assert (tmp_path / "a" / MODEL_FILE).read_bytes() == (tmp_path / "b" / MODEL_FILE).read_bytes()
    c = train_embedder(
        released["pair_set"],
        released["negatives"],
        SMALL,
        replace(FAST, seed=2),
        tmp_path / "c",
        keyring=KEYRING,
    )
    assert c.receipt.artifact_digest != a.receipt.artifact_digest
    encoder = EmbedEncoder.load(tmp_path / "a")
    assert encoder.artifact_digest == a.receipt.artifact_digest
    vectors = encoder.encode(["Compare fractions with unlike denominators", ""])
    assert len(vectors) == 2 and len(vectors[0]) == 16
    assert abs(sum(v * v for v in vectors[0]) - 1.0) < 1e-4  # L2-normalised
    single = encoder.encode(["Compare fractions with unlike denominators"])[0]
    assert single == pytest.approx(vectors[0], abs=1e-5)  # batch composition only moves float noise


def test_a_planted_crash_yields_a_failed_unsigned_receipt_never_a_completed_one(tmp_path, released):
    result = train_embedder(
        released["pair_set"],
        released["negatives"],
        SMALL,
        FAST,
        tmp_path / "crash",
        keyring=KEYRING,
        fail_at_step=2,
    )
    assert result.status == "failed"
    assert result.receipt.run.failure_reason == "RuntimeError: planted-failure-at-step-2"
    assert result.receipt.signature is None
    assert result.receipt.artifact_digest == ""
    issues = verify_receipt(result.receipt, KEYRING)
    assert "run-not-completed:failed" in issues and "invalid:artifactDigest" in issues
    assert not (tmp_path / "crash" / MODEL_FILE).exists()
    assert (tmp_path / "crash" / RECEIPT_FILE).exists()
    assert result.telemetry["status"] == "failed"


def test_without_a_key_the_receipt_stays_unsigned_and_cannot_pass_verification(tmp_path, released):
    result = train_embedder(
        released["pair_set"], released["negatives"], SMALL, FAST, tmp_path / "nokey", keyring=None
    )
    assert result.status == "completed"
    assert result.receipt.signature is None
    assert "missing:signature" in verify_receipt(result.receipt, KEYRING)


def test_reference_only_content_a_wrong_use_and_an_unapproved_base_refuse_the_run(
    tmp_path, released
):
    pair_set = released["pair_set"]
    tainted = replace(
        pair_set,
        pairs=[
            replace(pair_set.pairs[0], positive_classification="REFERENCE_OR_RAG_ONLY"),
            *pair_set.pairs[1:],
        ],
    )
    with pytest.raises(PairSetRefused, match="reference-only-content-refused-for-training"):
        train_embedder(tainted, [], SMALL, FAST, tmp_path / "t1", keyring=KEYRING)
    eval_only = replace(pair_set, use="eval")
    with pytest.raises(PairSetRefused, match="pair-set-use-is-not-train:eval"):
        train_embedder(eval_only, [], SMALL, FAST, tmp_path / "t2", keyring=KEYRING)
    with pytest.raises(BaseModelNotApproved, match="base-model-not-approved"):
        train_embedder(
            pair_set,
            [],
            replace(SMALL, base_model="open-encoder-x"),
            FAST,
            tmp_path / "t3",
            keyring=KEYRING,
        )
    with pytest.raises(ValueError, match="temperature"):
        train_embedder(
            pair_set, [], SMALL, replace(FAST, temperature=0.0), tmp_path / "t4", keyring=KEYRING
        )
    assert not (tmp_path / "t1").exists() or not (tmp_path / "t1" / MODEL_FILE).exists()


def test_a_tampered_model_file_is_never_loaded(tmp_path, released):
    train_embedder(
        released["pair_set"], released["negatives"], SMALL, FAST, tmp_path / "run", keyring=KEYRING
    )
    blob = tmp_path / "run" / MODEL_FILE
    data = bytearray(blob.read_bytes())
    data[10] ^= 0x40
    blob.write_bytes(bytes(data))
    with pytest.raises(ModelIntegrityError, match="does not match artifactDigest"):
        EmbedEncoder.load(tmp_path / "run")


def test_cost_estimate_is_honest_without_a_rate():
    assert cost_estimate(3600.0, None)["usd"] is None
    assert "BLOCKED_REAL_ENV" in cost_estimate(3600.0, None)["basis"]
    assert cost_estimate(1800.0, 2.0) == {
        "usd": 1.0,
        "basis": "wall-clock 1800.0s x operator-supplied 2.0 USD/h",
        "wallSeconds": 1800.0,
    }


# ── Hard negatives vs. the held-out split (P0 leakage) ──────────────


def test_hard_negatives_from_held_out_groups_never_reach_the_loss(tmp_path, released):
    """Planted: the raw mining output DOES attach held-out (auth-C) nodes to
    train-split pairs as wrong-authority / false-friend negatives — the
    trainer must drop every one of them before the loss, and say so."""
    pair_set, negatives = released["pair_set"], released["negatives"]
    train, _val, split = disjoint_split(pair_set.pairs, FAST.validation_fraction, FAST.seed)
    assert split.held_out["authority"] == ["auth-C"]
    raw_leaks = negative_leakage_issues(
        [n for n in negatives if n.pair_id in {p.pair_id for p in train}], split
    )
    assert raw_leaks, "the fixture must plant held-out negatives for this test to bite"
    assert any(":held-out-authority:auth-C" in i for i in raw_leaks)

    selection = select_training_negatives(negatives, train, split)
    assert negative_leakage_issues(selection.used, split) == []
    assert selection.dropped_held_out
    assert selection.dropped_held_out_by_field["authority"] > 0
    assert selection.dropped_held_out_by_field["source_card"] > 0
    held_out_nodes = {n.negative_node_id for n in selection.dropped_held_out}
    assert all(n.authority_id == "auth-C" for n in selection.dropped_held_out)
    assert not held_out_nodes & {n.negative_node_id for n in selection.used}
    assert selection.dropped_not_in_train_split == sum(
        1 for n in negatives if n.pair_id not in {p.pair_id for p in train}
    )

    result = train_embedder(pair_set, negatives, SMALL, FAST, tmp_path / "run", keyring=KEYRING)
    assert result.status == "completed"
    assert negative_leakage_issues(result.negatives.used, result.split_report) == []
    used_texts = {n.text for n in result.negatives.used}
    held_out_texts = {
        n.text
        for n in negatives
        if n.authority_id == "auth-C" or n.source_card_id == "fx-rel-standards-b"
    }
    assert not used_texts & held_out_texts
    bc = result.telemetry["batchConstruction"]
    assert (
        bc["hardNegativesDroppedHeldOut"]["authority"]
        == selection.dropped_held_out_by_field["authority"]
    )
    assert bc["hardNegativesDroppedHeldOutDistinct"] == len(selection.dropped_held_out) > 0
    # the template-family check is edition-aware (``<kind>@<edition>``), so it
    # counts the held-out edition's nodes instead of being vacuous
    assert (
        bc["hardNegativesDroppedHeldOut"]["template_family"]
        == (bc["hardNegativesDroppedHeldOut"]["authority"])
        > 0
    )
    assert result.telemetry["split"]["hardNegativesDisjoint"] is True
    assert result.telemetry["split"]["disjoint"]["authority"] is True
    assert bc["hardNegativesReleaseBound"] is True
    assert bc["hardNegativeTextSource"].startswith("verified-release-records")


def test_every_mined_kind_reaches_the_loss_and_telemetry_records_what_trained(tmp_path, released):
    pair_set, negatives = released["pair_set"], released["negatives"]
    result = train_embedder(pair_set, negatives, SMALL, FAST, tmp_path / "run", keyring=KEYRING)
    used = result.negatives.used
    bc = result.telemetry["batchConstruction"]
    # every kind mined for a train pair (that survived the held-out filter) is used for it
    mined_by_pair: dict[str, set[str]] = {}
    for neg in negatives:
        mined_by_pair.setdefault(neg.pair_id, set()).add(neg.kind)
    used_by_pair: dict[str, set[str]] = {}
    for neg in used:
        used_by_pair.setdefault(neg.pair_id, set()).add(neg.kind)
    train_ids = set(json.loads((tmp_path / "run" / SPLIT_FILE).read_text())["train"])
    surviving = select_training_negatives(
        negatives, [p for p in pair_set.pairs if p.pair_id in train_ids], result.split_report
    ).used
    surviving_by_pair: dict[str, set[str]] = {}
    for neg in surviving:
        surviving_by_pair.setdefault(neg.pair_id, set()).add(neg.kind)
    assert used_by_pair == surviving_by_pair
    assert set(used_by_pair) <= train_ids
    # the recorded policy is what trained
    assert set(bc["hardNegativeKindsUsed"]) == {n.kind for n in used}
    assert set(bc["hardNegativeKindsUsed"]) == set(
        FAST.hard_negative_policy.kinds
    )  # all six on the fixture
    assert bc["hardNegativesUsedByKind"] == result.negatives.used_by_kind()
    assert (
        sum(bc["hardNegativesUsedByKind"].values()) == bc["hardNegativesUsedDistinct"] == len(used)
    )
    assert all(v > 0 for v in bc["hardNegativesUsedByKind"].values())
    assert bc["hardNegativesUsed"] == FAST.epochs * len(used)  # occurrences = epochs x distinct
    assert bc["hardNegativesPerPairPerKind"] == FAST.hard_negative_policy.per_pair
    per_pair_kind: dict[tuple[str, str], int] = {}
    for neg in used:
        per_pair_kind[(neg.pair_id, neg.kind)] = per_pair_kind.get((neg.pair_id, neg.kind), 0) + 1
    assert max(per_pair_kind.values()) <= FAST.hard_negative_policy.per_pair
    assert bc["hardNegativesOffered"] == len(negatives)
    assert (
        bc["hardNegativesOffered"]
        == bc["hardNegativesUsedDistinct"]
        + bc["hardNegativesDroppedHeldOutDistinct"]
        + bc["hardNegativesDroppedNotInTrainSplit"]
    )


def test_a_reference_only_or_unbound_negative_refuses_the_run(tmp_path, released):
    pair_set, negatives = released["pair_set"], released["negatives"]
    reference_only = [replace(negatives[0], classification="REFERENCE_OR_RAG_ONLY"), *negatives[1:]]
    with pytest.raises(PairSetRefused, match="reference-only-content-refused-for-training"):
        train_embedder(pair_set, reference_only, SMALL, FAST, tmp_path / "r1", keyring=KEYRING)
    unbound = [replace(negatives[0], source_card_digest="", rights_source_id=""), *negatives[1:]]
    with pytest.raises(PairSetRefused, match="invalid:source_card_digest"):
        train_embedder(pair_set, unbound, SMALL, FAST, tmp_path / "r2", keyring=KEYRING)
    wrong_family = [replace(negatives[0], family="curriculum_reference_graph"), *negatives[1:]]
    with pytest.raises(PairSetRefused, match="family-curriculum_reference_graph-not-permitted"):
        train_embedder(pair_set, wrong_family, SMALL, FAST, tmp_path / "r3", keyring=KEYRING)
    for d in ("r1", "r2", "r3"):
        assert not (tmp_path / d / MODEL_FILE).exists()


def test_the_released_split_is_recorded_as_superseded_not_silently_dropped(tmp_path, released):
    pair_set = released["pair_set"]
    assert set(pair_set.by_split()) == {"train", "validation"}
    result = train_embedder(
        pair_set, released["negatives"], SMALL, FAST, tmp_path / "run", keyring=KEYRING
    )
    released_split = result.telemetry["split"]["releasedSplit"]
    assert released_split["scheme"] == "cc-28-record-index"
    assert released_split["supersededBy"] == "group-disjoint/1"
    assert released_split["counts"] == {k: len(v) for k, v in pair_set.by_split().items()}
    train_ids = set(json.loads((tmp_path / "run" / SPLIT_FILE).read_text())["train"])
    expected = sum(1 for p in pair_set.pairs if p.pair_id in train_ids and p.split == "validation")
    assert released_split["releasedValidationRowsInTraining"] == expected
    assert (
        f"released split superseded by group-disjoint/1 ({expected} released-validation rows"
        in (result.receipt.notes)
    )


# ── Bound to the VERIFIED release; no private item through any door ──


def test_a_forged_negative_from_an_unreleased_card_refuses_the_run(tmp_path, released):
    """The reviewer's probe: a negative for a real pair whose node comes
    from a card in NO manifest (well-formed digest, unknown rights source,
    self-declared TRAINING_CANDIDATE). The use rule alone passes it; the
    release binding refuses the run by name and writes no weights."""
    pair_set, negatives = released["pair_set"], released["negatives"]
    good = negatives[0]
    forged = replace(
        good,
        negative_node_id="fx-forged#S.secret",
        text="SECRET TEXT THAT WAS NEVER RELEASED OR RIGHTS-CLEARED",
        source_card_id="fx-not-in-any-manifest",
        source_card_digest="sha256:" + "ab" * 32,
        rights_source_id="nobody.granted",
        classification="TRAINING_CANDIDATE",
    )
    from aivo_ml.embed.hard_negatives import hard_negative_use_blockers

    assert hard_negative_use_blockers(forged, "train") == []  # the old check alone: silent
    with pytest.raises(PairSetRefused) as excinfo:
        train_embedder(
            pair_set, [forged, *negatives[1:]], SMALL, FAST, tmp_path / "f1", keyring=KEYRING
        )
    assert excinfo.value.issues == [
        f"negative:{good.pair_id}:fx-forged#S.secret:card-not-in-release:fx-not-in-any-manifest@2026-01",
        f"negative:{good.pair_id}:fx-forged#S.secret:node-not-in-release:fx-forged#S.secret",
    ]
    assert not (tmp_path / "f1").exists()
    # a RELEASED card does not launder unreleased text
    laundered = replace(good, text="A sentence the release never carried for this node.")
    with pytest.raises(PairSetRefused, match="text-not-released"):
        train_embedder(
            pair_set, [laundered, *negatives[1:]], SMALL, FAST, tmp_path / "f2", keyring=KEYRING
        )
    # a released node id under a card the release names — but not for that node
    other_card = next(n for n in negatives if n.source_card_id != good.source_card_id)
    swapped = replace(
        good,
        source_card_id=other_card.source_card_id,
        source_card_digest=other_card.source_card_digest,
        rights_source_id=other_card.rights_source_id,
    )
    with pytest.raises(PairSetRefused, match="node-not-released-under-card"):
        train_embedder(
            pair_set, [swapped, *negatives[1:]], SMALL, FAST, tmp_path / "f3", keyring=KEYRING
        )
    # a negative stamped with another release id
    with pytest.raises(PairSetRefused, match="release-not-bound:other-release"):
        train_embedder(
            pair_set,
            [replace(good, release_id="other-release"), *negatives[1:]],
            SMALL,
            FAST,
            tmp_path / "f4",
            keyring=KEYRING,
        )
    # a pair set that carries no source rows cannot bind anything
    with pytest.raises(PairSetRefused, match="release-has-no-source-refs"):
        train_embedder(
            replace(pair_set, source_refs=[]),
            negatives,
            SMALL,
            FAST,
            tmp_path / "f5",
            keyring=KEYRING,
        )
    for d in ("f1", "f2", "f3", "f4", "f5"):
        assert not (tmp_path / d / MODEL_FILE).exists()


def test_a_private_evaluation_item_equal_to_a_hard_negative_refuses_the_run(tmp_path, released):
    """The reviewer's second probe: an evaluation item whose surface is a
    node used ONLY as a hard negative. The pair-side check cannot see it;
    the trainer checks every text the loss sees and refuses by name."""
    pair_set, negatives = released["pair_set"], released["negatives"]
    train, _val, split = disjoint_split(pair_set.pairs, FAST.validation_fraction, FAST.seed)
    used = select_training_negatives(negatives, train, split).used
    pair_texts = {t for p in pair_set.pairs for t in (p.anchor, p.positive)}
    only_negative = next(n for n in used if n.text not in pair_texts)
    from aivo_ml.embed.pairs import assert_no_private_evaluation_items

    assert assert_no_private_evaluation_items(pair_set.pairs, [only_negative.text]) == []  # blind
    with pytest.raises(PairSetRefused) as excinfo:
        train_embedder(
            pair_set,
            negatives,
            SMALL,
            FAST,
            tmp_path / "leak",
            keyring=KEYRING,
            evaluation_texts=["  " + only_negative.text.upper() + " "],
        )
    # the same released node is a negative of several pairs: every one is named
    expected = f"private-evaluation-item-in-hard-negative:{only_negative.pair_id}:{only_negative.negative_node_id}"
    assert expected in excinfo.value.issues
    assert all(
        i.startswith("private-evaluation-item-in-hard-negative:")
        and i.endswith(f":{only_negative.negative_node_id}")
        for i in excinfo.value.issues
    )
    assert len(excinfo.value.issues) == len(
        {n.pair_id for n in used if n.negative_node_id == only_negative.negative_node_id}
    )
    assert not (tmp_path / "leak").exists()
    with pytest.raises(PairSetRefused, match="private-evaluation-item-in-training-pair:"):
        train_embedder(
            pair_set,
            negatives,
            SMALL,
            FAST,
            tmp_path / "leak2",
            keyring=KEYRING,
            evaluation_texts=[pair_set.pairs[0].positive],
        )
    clean = train_embedder(
        pair_set,
        negatives,
        SMALL,
        FAST,
        tmp_path / "clean",
        keyring=KEYRING,
        evaluation_texts=["Which planet is closest to the sun and how long is its year?"],
    )
    assert clean.status == "completed"
    assert clean.telemetry["privateEvaluationItems"] == {
        "itemsChecked": 1,
        "trainingTextsChecked": 2 * len(pair_set.pairs) + len(clean.negatives.used),
        "scope": "anchors + positives + hard negatives the loss sees (folded exact overlap)",
        "hits": 0,
    }
