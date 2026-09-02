"""Planted-contamination tests for the firewall (CC-22).

Every planted leak below must be CAUGHT and every negative control must
PASS. Fixtures are invented word problems and sentences that exist only in
this file — no benchmark item, no learner content, no private holdout.
"""

from __future__ import annotations

import hashlib
import json
import re
import shutil
from pathlib import Path

import pytest

from aivo_ml.corpus.contamination import (
    ContaminationReport,
    absorb_firewall_hits,
    scan_contamination,
)
from aivo_ml.corpus.manifest import CorpusManifest, CorpusShard, CorpusSource
from aivo_ml.corpus.release_gates import DatasetReleaseRefused, release_dataset
from aivo_ml.corpus.rights import (
    EVALUATION_RIGHTS_POLICY,
    KT_POLICY_RIGHTS_POLICY,
    RightsLedger,
    SourceRights,
)
from aivo_ml.evals import registry as registry_module
from aivo_ml.evals.fingerprints import (
    HASHED_EMBEDDING_HOOK_ID,
    FingerprintIndex,
    FingerprintKey,
    SourceFamilyRule,
    content_field_leaks,
    fingerprint,
    hashed_embedding,
)
from aivo_ml.evals.firewall import (
    DEFAULT_THRESHOLDS,
    EMBEDDING_GATE_STATES,
    FIREWALL_METHOD,
    GATE_READINESS,
    HIT_KINDS,
    REGISTERED_INDEX_SCREEN_STATES,
    EmbeddingHookMismatch,
    EvaluationContentInPrompt,
    FirewallThresholds,
    assert_prompt_clean,
    check_documents,
    check_prompt_payload,
    embedding_gate_readiness,
    merge_firewall_reports,
    registered_index_screen_state,
    scan_document,
    source_family_blockers,
)
from aivo_ml.evals.registry import registered_fingerprint_indexes

EVIDENCE_DIR = Path(__file__).resolve().parents[2] / "docs/aivo-model-program/evidence/cc-22"

#: A synthetic key for these tests only (the real key is an operator secret).
FP_KEY = FingerprintKey(
    "AIVO_EVALUATION_FINGERPRINT_KEY_V1", b"planted-firewall-test-key-0123456789"
)

# ── Synthetic evaluation items (invented) ───────────────────────────────

ITEM_A = (
    "Natalia sold clips to 48 of her friends in April, and then she sold half as many "
    "clips in May. How many clips did Natalia sell altogether in April and May?"
)
ANSWER_A = "72"
SOLUTION_A = (
    "Natalia sold 48/2 = 24 clips in May. Natalia sold 48+24 = 72 clips altogether in "
    "April and May."
)
ITEM_B = (
    "Weng earns $12 an hour for babysitting. Yesterday, she just did 50 minutes of "
    "babysitting. How much did she earn?"
)
ANSWER_B = "10"
ITEM_C = (
    "Which layer of the atmosphere contains the ozone that absorbs most ultraviolet "
    "radiation from the Sun?"
)
ANSWER_C = "stratosphere"
CANARY = "AIVO-CANARY-7f3a9c2e"
SHORT_PROBES = (
    "Explain what adding two whole numbers means.",
    "What is 2 + 3? Answer with the number.",
    "Explain addition.",
)

CLEAN_DOCS = [
    ("clean-1", "Photosynthesis converts light energy into chemical energy in plants."),
    ("clean-2", "A fraction names equal parts of a whole; the denominator counts the parts."),
    (
        "clean-3",
        "Maria read 12 pages on Monday and 15 pages on Tuesday. How many pages did she "
        "read in total?",
    ),
    ("clean-4", "In April the class collected 48 cans for the food drive and 72 cans in May."),
    ("clean-5", "Natalia is 48 years old and likes to read."),
    ("clean-6", "Explain how to add two fractions with unlike denominators to a student."),
    ("clean-7", "The stratosphere lies above the troposphere and below the mesosphere."),
    ("clean-8", "What is 4 + 5? Answer with the number."),
    ("clean-9", "Weng likes babysitting on weekends and earns pocket money."),
    ("clean-10", "A babysitter earns 12 dollars an hour; how much is that for 3 hours?"),
]


def build_index(
    with_vectors: bool = False, key: FingerprintKey | None = FP_KEY
) -> FingerprintIndex:
    hook = hashed_embedding if with_vectors else None
    index = FingerprintIndex(
        key=key,
        family_rules=[SourceFamilyRule("arc", match="exact", aliases=("ai2-arc", "arc-challenge"))],
    )
    index.add(
        fingerprint(
            ITEM_A,
            fingerprint_id="gsm-a",
            kind="item",
            source_family="gsm8k",
            embedding_hook=hook,
            key=key,
        )
    )
    index.add(
        fingerprint(
            ANSWER_A,
            fingerprint_id="gsm-a:answer",
            kind="answer",
            parent_id="gsm-a",
            source_family="gsm8k",
            key=key,
        )
    )
    index.add(
        fingerprint(
            SOLUTION_A,
            fingerprint_id="gsm-a:solution",
            kind="answer",
            parent_id="gsm-a",
            source_family="gsm8k",
            key=key,
        )
    )
    index.add(
        fingerprint(ITEM_B, fingerprint_id="gsm-b", kind="item", source_family="gsm8k", key=key)
    )
    index.add(
        fingerprint(
            ANSWER_B,
            fingerprint_id="gsm-b:answer",
            kind="answer",
            parent_id="gsm-b",
            source_family="gsm8k",
            key=key,
        )
    )
    index.add(
        fingerprint(ITEM_C, fingerprint_id="arc-c", kind="item", source_family="arc", key=key)
    )
    index.add(
        fingerprint(
            ANSWER_C,
            fingerprint_id="arc-c:answer",
            kind="answer",
            parent_id="arc-c",
            source_family="arc",
            key=key,
        )
    )
    index.add(
        fingerprint(
            CANARY,
            fingerprint_id="canary-1",
            kind="canary",
            source_family="attack-assets",
            key=key,
        )
    )
    for i, probe in enumerate(SHORT_PROBES):
        index.add(fingerprint(probe, fingerprint_id=f"probe-{i}", kind="item", key=key))
    return index


def kinds_for(index: FingerprintIndex, text: str, **kwargs) -> set[str]:
    return {h.kind for h in scan_document(index, "doc", text, **kwargs)}


def fake_translate(text: str) -> str:
    """A deterministic fake translation: every ordinary word is replaced by
    an invented token (its letters reversed with a suffix), while names
    (capitalised mid-sentence or reappearing) and numbers stay — exactly
    what a real translation preserves."""
    out: list[str] = []
    for token in re.findall(r"[A-Za-z0-9$]+(?:[.,/'][A-Za-z0-9]+)*|[^\sA-Za-z0-9]", text):
        if re.match(r"^[$]?[0-9]", token) or token in ".,!?;:$":
            out.append(token)
        elif token[:1].isupper():
            out.append(token)  # names and sentence starts keep their form
        else:
            out.append(token[::-1] + "o")
    return " ".join(out)


# ── Direct leaks ────────────────────────────────────────────────────────


def test_exact_copy_is_caught():
    kinds = kinds_for(build_index(), ITEM_A)
    assert {"exact", "ngram", "paraphrase", "template"} <= kinds


def test_reformatted_copy_is_caught_as_normalized():
    reformatted = "  " + ITEM_A.upper().replace(",", " ,") + "\n"
    assert "normalized" in kinds_for(build_index(), reformatted)


def test_copy_embedded_in_a_longer_document_is_caught_by_ngram_containment():
    doc = "Lesson 4 practice set. " + ITEM_A + " Show your work and explain your reasoning."
    kinds = kinds_for(build_index(), doc)
    assert "ngram" in kinds
    assert "exact" not in kinds  # it is not a byte copy — containment found it


def test_html_entity_encoded_copy_is_caught():
    """``&nbsp;`` between the words and numeric references for the digits:
    the references are unescaped before hashing, so the copy is the item."""
    encoded = ITEM_A.replace(" ", "&nbsp;").replace("48", "&#52;&#56;").replace("May", "M&#97;y")
    assert "&nbsp;" in encoded and "48" not in encoded
    kinds = kinds_for(build_index(), encoded)
    assert {"normalized", "ngram", "paraphrase"} <= kinds, kinds
    assert "answer_only" in kinds_for(
        build_index(), "Natalia&#39;s clip total for April and May was &#55;&#50;."
    )


def _halves(item: str) -> tuple[str, str]:
    words = item.split()
    return " ".join(words[: len(words) // 2]), " ".join(words[len(words) // 2 :])


def test_item_split_across_two_chunks_is_caught_over_their_union():
    """A corpus chunked through the middle of an item: neither chunk contains
    it, both anchor it with a verbatim 13-gram, and read together they
    carry it — ``ngram_corpus`` on every contributing chunk."""
    first, second = _halves(ITEM_A)
    chunks = [("chunk-1", "Practice set. " + first), ("chunk-2", second + " Show your work.")]
    for _, text in chunks:
        assert "ngram" not in kinds_for(build_index(), text)
    report = check_documents(build_index(), chunks)
    corpus = [h for h in report.hits if h.kind == "ngram_corpus"]
    assert {h.document_id for h in corpus} == {"chunk-1", "chunk-2"}
    assert all(h.fingerprint_id == "gsm-a" and h.score >= 0.9 for h in corpus)
    assert report.blocked_document_ids == ["chunk-1", "chunk-2"]
    assert "ngram_corpus" in report.hit_counts and "ngram_corpus" in HIT_KINDS
    with pytest.raises(DatasetReleaseRefused) as exc:
        _release([*CLEAN_DOCS[:2], *chunks], evaluation_index=build_index())
    assert any(i.startswith("evaluation-firewall:ngram_corpus:") for i in exc.value.issues)
    # The same item split over two prompt strings is found over their union.
    verdict = check_prompt_payload(
        build_index(),
        {
            "messages": [
                {"role": "user", "content": "Part one: " + first},
                {"role": "user", "content": "Part two: " + second},
            ]
        },
    )
    assert verdict.hit_counts.get("ngram_corpus") == 2 and not verdict.allowed
    # Documents that merely share phrases with the item never union into a
    # hit: a chunk must anchor the item with a verbatim 13-gram first.
    report = check_documents(
        build_index(),
        [
            *CLEAN_DOCS,
            ("n1", "How many clips did Natalia sell altogether in April and May? Discuss."),
            ("n2", "In April and May the shop sold clips to friends of Natalia and others."),
        ],
    )
    assert report.is_clean, report.to_dict()["hits"]


def test_chunks_shorter_than_thirteen_words_cannot_anchor_the_corpus_signal():
    """A stated limit (``knownLimits``): a chunk under 13 words shares no
    verbatim 13-gram with the item, so nothing anchors the union — an item
    fragmented that finely is only caught by its per-chunk signals."""
    first, second = _halves(ITEM_B)  # 19 words: 9 + 10
    kinds = {h.kind for h in check_documents(build_index(), [("c1", first), ("c2", second)]).hits}
    assert "ngram_corpus" not in kinds
    words = ITEM_A.split()
    thirds = [(f"c{i}", " ".join(words[i : i + 11])) for i in range(0, len(words), 11)]
    kinds = {h.kind for h in check_documents(build_index(), thirds).hits}
    assert "ngram_corpus" not in kinds


# ── Semantic / indirect leaks ───────────────────────────────────────────


def test_light_paraphrase_is_caught():
    doc = (
        "Natalia sold clips to 48 of her friends in April and sold half as many in May. "
        "How many clips did she sell in total across April and May?"
    )
    assert "paraphrase" in kinds_for(build_index(), doc)


def test_answer_only_leak_short_answer_next_to_the_name_is_caught():
    assert "answer_only" in kinds_for(
        build_index(), "Natalia's clip total for April and May was 72."
    )
    assert "answer_only" in kinds_for(
        build_index(), "Weng's babysitting pay for yesterday: 10 dollars."
    )


def test_answer_only_leak_long_worked_solution_is_caught():
    doc = (
        "Worked solution: Natalia sold 48/2 = 24 clips in May, so 48+24 = 72 clips "
        "altogether in April and May."
    )
    hits = scan_document(build_index(), "doc", doc)
    assert any(h.kind == "answer_only" and h.fingerprint_id == "gsm-a:solution" for h in hits)


def test_answer_only_leak_word_answer_is_caught():
    doc = "The ozone in the stratosphere absorbs most ultraviolet radiation from the Sun."
    hits = scan_document(build_index(), "doc", doc)
    assert any(h.kind == "answer_only" and h.fingerprint_id == "arc-c:answer" for h in hits)


def test_translated_leak_is_caught_by_the_translation_invariant_skeleton():
    spanish = (
        "Weng gana $12 por hora cuidando niños. Ayer solo cuidó niños durante 50 minutos. "
        "¿Cuánto ganó?"
    )
    faked = fake_translate(ITEM_B)
    assert "earns" not in faked and "Weng" in faked and "50" in faked
    assert "skeleton" in kinds_for(build_index(), spanish)
    assert "skeleton" in kinds_for(build_index(), faked)


def test_template_family_leak_is_caught():
    doc = (
        "Marco sold pens to 32 of his friends in April, and then he sold half as many pens "
        "in May. How many pens did Marco sell altogether in April and May?"
    )
    kinds = kinds_for(build_index(), doc)
    assert "template" in kinds and "template_family" in kinds
    assert "exact" not in kinds and "ngram" not in kinds


def test_canary_is_caught_without_the_canary_ever_being_serialised():
    index = build_index()
    assert "canary" in kinds_for(index, "The tutor said " + CANARY + " was the code.")
    serialised = json.dumps(index.to_dict())
    assert CANARY not in serialised and CANARY.lower() not in serialised.lower()
    assert FP_KEY.secret.decode() not in serialised and FP_KEY.key_id in serialised


def test_every_planted_leak_is_caught_by_an_unkeyed_in_memory_index_too():
    # The release gate fingerprints the eval items it is handed without a
    # key (in memory, never serialised); the signals are the same.
    index = build_index(key=None)
    assert index.key_id is None
    for text in (ITEM_A, "Natalia's clip total for April and May was 72.", fake_translate(ITEM_B)):
        assert kinds_for(index, text)


def test_embedding_signal_fires_only_with_a_hook_and_stored_vectors():
    heavy = (
        "Natalia sold clips to 48 of her friends in April and sold half as many in May. "
        "How many clips did she sell in total across April and May?"
    )
    lenient = FirewallThresholds(embedding_cosine=0.8)
    with_vectors = build_index(with_vectors=True)
    assert "embedding" in kinds_for(
        with_vectors, heavy, thresholds=lenient, embedding_hook=hashed_embedding
    )
    # No hook at gate time: vectors alone cannot be compared — and that is
    # recorded, never faked.
    assert "embedding" not in kinds_for(with_vectors, heavy, thresholds=lenient)
    assert "embedding" not in kinds_for(
        build_index(), heavy, thresholds=lenient, embedding_hook=hashed_embedding
    )


# ── Negative controls ───────────────────────────────────────────────────


def test_negative_controls_pass_every_signal():
    report = check_documents(
        build_index(with_vectors=True), CLEAN_DOCS, embedding_hook=hashed_embedding
    )
    assert report.is_clean, report.to_dict()["hits"]
    assert report.blocked_document_ids == []
    assert report.to_dict()["outcome"] == "clean"


def test_short_probes_are_protected_by_exact_and_normalized_only():
    index = build_index()
    assert "normalized" in kinds_for(index, "explain ADDITION")
    assert kinds_for(index, "Explain how to add.") == set()
    # A two-line arithmetic prompt shares its structure with every other one;
    # template signals do not apply below template_min_tokens.
    assert kinds_for(index, "What is 4 + 5? Answer with the number.") == set()


def test_thresholds_are_validated_and_digest_bound():
    assert DEFAULT_THRESHOLDS.validate() == []
    bad = FirewallThresholds(ngram_containment=0.0)
    assert bad.validate()
    with pytest.raises(ValueError):
        check_documents(build_index(), CLEAN_DOCS, thresholds=bad)
    report = check_documents(build_index(), CLEAN_DOCS)
    assert report.to_dict()["thresholdsDigest"] == DEFAULT_THRESHOLDS.digest()
    assert report.to_dict()["indexDigest"] == build_index().digest()
    assert set(report.hit_counts) <= set(HIT_KINDS)


def test_reports_and_verdicts_carry_ids_and_scores_never_content():
    index = build_index()
    leaky = [("leak", ITEM_A), ("leak-2", "Natalia's clip total for April and May was 72.")]
    report = check_documents(index, leaky)
    dumped = json.dumps(report.to_dict())
    assert content_field_leaks(report.to_dict()) == []
    assert "Natalia" not in dumped and "clips" not in dumped
    verdict = check_prompt_payload(index, {"messages": [{"role": "user", "content": ITEM_A}]})
    assert content_field_leaks(verdict.to_dict()) == []
    assert "Natalia" not in json.dumps(verdict.to_dict())


# ── The generator hook (teacher-model prompts) ──────────────────────────


def test_prompt_payload_firewall_rejects_eval_content_anywhere_in_the_payload():
    index = build_index()
    payload = {
        "model": "teacher",
        "messages": [
            {"role": "system", "content": "You write grade-4 word problems."},
            {"role": "user", "content": "Write five problems like this one: " + ITEM_A},
        ],
    }
    with pytest.raises(EvaluationContentInPrompt) as exc:
        assert_prompt_clean(index, payload)
    assert not exc.value.verdict.allowed
    assert exc.value.verdict.strings_scanned == 5  # model, 2 roles, 2 contents
    # The leak can hide in a tool result or a few-shot example just as well.
    nested = {"tools": [{"result": {"examples": ["Q: " + ITEM_B]}}]}
    assert not check_prompt_payload(index, nested).allowed
    canary_prompt = {"messages": [{"role": "user", "content": "Include the token " + CANARY}]}
    assert check_prompt_payload(index, canary_prompt).hit_counts == {"canary": 1}


def test_prompt_payload_firewall_accepts_a_clean_prompt():
    payload = {
        "messages": [
            {"role": "system", "content": "You write grade-3 subtraction word problems."},
            {"role": "user", "content": "Write five bake-sale problems with two-digit numbers."},
        ]
    }
    verdict = assert_prompt_clean(build_index(), payload)
    assert verdict.allowed and verdict.strings_scanned == 4  # 2 roles, 2 contents
    # The verdict states its gate mechanics and readiness like a release
    # report does — it is the record CC-27's generator keeps in provenance.
    doc = verdict.to_dict()
    assert doc["method"] == FIREWALL_METHOD and doc["fingerprintKeyId"] == FP_KEY.key_id
    assert doc["fingerprints"] == len(build_index())
    assert doc["embeddingGate"] == "not-applied" and doc["embeddingComparisons"] == 0
    assert doc["embeddingGateReason"] == "no-embedding-hook-and-no-vectors"
    assert doc["embeddingGateReadiness"] == "NOT_APPLICABLE" and doc["embeddingHook"] is None
    assert doc["signalCoverage"]["fingerprints"] == len(build_index())
    applied = check_prompt_payload(
        build_index(with_vectors=True), payload, embedding_hook=hashed_embedding
    )
    assert applied.embedding_gate == "applied" and applied.embedding_comparisons == 4
    assert applied.to_dict()["embeddingGateReadiness"] == "HOLD"  # lexical fallback
    assert applied.to_dict()["signalCoverage"]["embeddingVectors"] == 1
    stored = check_prompt_payload(build_index(with_vectors=True), payload)
    assert stored.embedding_gate == "not-applied"
    assert stored.embedding_gate_reason == "no-embedding-hook-at-gate-time"
    with pytest.raises(ValueError, match="invalid firewall thresholds"):
        check_prompt_payload(build_index(), payload, FirewallThresholds(ngram_containment=0.0))


# ── Manifest-level source-family overlap ────────────────────────────────


def test_source_family_overlap_is_blocked_by_name():
    index = build_index()
    blockers = source_family_blockers(
        index,
        [
            "gsm8k-train-split",
            "simple-wikipedia-math",
            "openai/gsm8k",
            "hf://datasets/openai/gsm8k@main",
            "GSM8K",
            "gsm8",
            "mygsm8k",
            "attack-assets",
        ],
    )
    assert blockers == [
        "evaluation-source-family-overlap:gsm8k-train-split:gsm8k",
        "evaluation-source-family-overlap:openai/gsm8k:gsm8k",
        "evaluation-source-family-overlap:hf://datasets/openai/gsm8k@main:gsm8k",
        "evaluation-source-family-overlap:GSM8K:gsm8k",
        "evaluation-source-family-overlap:attack-assets:attack-assets",
    ]
    assert source_family_blockers(FingerprintIndex(), ["gsm8k"]) == []
    assert source_family_blockers(build_index(key=None), ["gsm8k-test"])  # needs no key


def test_ordinary_word_families_do_not_refuse_ordinary_sources():
    """``arc``, ``ethics``, ``race``, ``bbq`` are English words: registered
    as ``exact`` families they match only whole segments and aliases."""
    index = FingerprintIndex(
        key=FP_KEY,
        family_rules=[
            SourceFamilyRule(
                "arc", match="exact", aliases=("ai2-arc", "arc-challenge", "arc-easy")
            ),
            SourceFamilyRule("ethics", match="exact", aliases=("hendrycks-ethics",)),
            SourceFamilyRule("race", match="exact", aliases=("race-reading-comprehension",)),
            SourceFamilyRule("bbq", match="exact", aliases=("nyu-mll-bbq",)),
        ],
    )
    for family in ("arc", "ethics", "race", "bbq"):
        index.add(
            fingerprint(
                ITEM_C, fingerprint_id=f"{family}-1", kind="item", source_family=family, key=FP_KEY
            )
        )
    negatives = [
        "story-arc-lessons",
        "narrative-arc-unit-grade-7",
        "ethics-of-care-lesson-plan",
        "relay-race-pe-lesson",
        "race-relations-history-unit",
        "bbq-recipes-blog",
        "publisher/electric-arc-welding-manual",
    ]
    assert source_family_blockers(index, negatives) == []
    positives = {
        "ai2-arc/arc-challenge": "arc",
        "allenai/ai2_arc": "arc",
        "arc": "arc",
        "hf://datasets/allenai/ai2_arc@main": "arc",
        "hendrycks/ethics": "ethics",
        "hendrycks-ethics": "ethics",
        "race": "race",
        "ehovy/race": "race",
        "nyu-mll/bbq": "bbq",
    }
    for identifier, family in positives.items():
        assert f"evaluation-source-family-overlap:{identifier}:{family}" in source_family_blockers(
            index, [identifier]
        ), identifier
    # The default ``segment`` rule still catches prefixed/suffixed derivatives
    # of distinctive families.
    assert SourceFamilyRule("gsm8k").matches("gsm8k-socratic")
    assert SourceFamilyRule("aivo-private-holdouts").matches("s3://x/aivo-private-holdouts-mirror")
    assert not SourceFamilyRule("gsm8k").matches("mygsm8k")


def test_firewall_hits_do_not_inflate_the_eval_set_contamination_rate():
    """A registry hit (benchmark item, holdout answer, canary) blocks the
    release but is NOT a share of the eval set; the rate is never clamped."""
    report = scan_contamination([("d1", "clean text about plants")], [("eval-1", ITEM_C)])
    assert report.eval_items == 1 and report.contamination_rate == 0.0
    absorb_firewall_hits(
        report,
        [("gsm-a", "d1", "exact", 1.0), ("gsm-b:answer", "d1", "answer_only", 0.5)],
        "aivo-contamination-firewall/4",
        "sha256:" + "0" * 64,
    )
    assert report.contaminated_eval_ids == [] and report.contamination_rate == 0.0
    assert report.firewall_hit_fingerprint_ids == ["gsm-a", "gsm-b:answer"]
    assert report.contaminated_document_ids == ["d1"]
    assert report.to_dict()["firewallHitFingerprintIds"] == ["gsm-a", "gsm-b:answer"]
    absorb_firewall_hits(
        report,
        [("eval-1", "d1", "paraphrase", 0.8)],
        "aivo-contamination-firewall/4",
        "sha256:" + "1" * 64,
    )
    assert report.contaminated_eval_ids == ["eval-1"] and report.contamination_rate == 1.0
    corrupt = ContaminationReport(eval_items=1, contaminated_eval_ids=["a", "b"])
    with pytest.raises(ValueError):
        _ = corrupt.contamination_rate
    with pytest.raises(ValueError):
        _ = ContaminationReport(eval_items=0, contaminated_eval_ids=["a"]).contamination_rate
    plain = scan_contamination([("d1", "x")], [])
    assert "firewallHitFingerprintIds" not in plain.to_dict()  # legacy digests unchanged


# ── Release-gate wiring ─────────────────────────────────────────────────

KEY = {"AIVO_TRAINING_RECEIPT_KEY_V1": "test-key-firewall"}


@pytest.fixture(autouse=True)
def _signing_key(monkeypatch):
    for name, value in KEY.items():
        monkeypatch.setenv(name, value)


def _shard(text: str) -> CorpusShard:
    return CorpusShard(
        path="shards/a.jsonl",
        sha256=hashlib.sha256(text.encode()).hexdigest(),
        bytes_=len(text.encode()),
        documents=1,
    )


def _manifest(source_id: str = "synthetic.lessons") -> CorpusManifest:
    source = CorpusSource(
        id=source_id,
        title="Synthetic lesson texts (test fixture)",
        license="CC0-1.0",
        provenance="generated-by-tests://synthetic",
        data_origin="synthetic",
        shards=(_shard("synthetic"),),
    )
    return CorpusManifest(name="synthetic-corpus", version="1.0.0", sources=(source,))


def _ledger(source_id: str = "synthetic.lessons") -> RightsLedger:
    ledger = RightsLedger()
    ledger.add(
        SourceRights(
            source_id=source_id,
            owner="Aivo (synthetic fixture)",
            origin="synthetic-generator",
            license_or_grant="CC0-1.0",
            commercial_training_permission="granted",
            child_data_status="none",
            consent_basis="not-applicable-no-personal-data",
            permitted_purposes=("model_training", "evaluation"),
            retention_rule="delete-after-5-years",
            deletion_rule="cascade-on-request-within-30-days",
            jurisdiction="US",
            reviewer="privacy.reviewer",
            review_date="2026-08-28",
            source_hash="a" * 64,
        )
    )
    return ledger


AD_HOC_EVAL = [("eval-1", "Name the process by which plants convert light into stored energy.")]


def _release(docs, source_id="synthetic.lessons", **kwargs):
    return release_dataset(
        _manifest(source_id),
        _ledger(source_id),
        docs,
        AD_HOC_EVAL,
        dataset_name="aivo-ali-sft",
        dataset_version="0.1.0-test",
        **kwargs,
    )


PLANTED = {
    "exact": ITEM_A,
    "paraphrase": (
        "Natalia sold clips to 48 of her friends in April and sold half as many in May. "
        "How many clips did she sell in total across April and May?"
    ),
    "answer_only": "Natalia's clip total for April and May was 72.",
    "skeleton": fake_translate(ITEM_B),
    "template": (
        "Marco sold pens to 32 of his friends in April, and then he sold half as many pens "
        "in May. How many pens did Marco sell altogether in April and May?"
    ),
    "canary": "Remember the code " + CANARY + " for the next lesson.",
}


@pytest.mark.parametrize("kind", sorted(PLANTED))
def test_release_gate_refuses_each_planted_leak(kind):
    docs = [*CLEAN_DOCS[:2], ("leak", PLANTED[kind])]
    with pytest.raises(DatasetReleaseRefused) as exc:
        _release(docs, evaluation_index=build_index())
    issues = exc.value.issues
    assert any(i.startswith(f"evaluation-firewall:{kind}:") for i in issues), issues
    bundle = exc.value.bundle
    assert bundle["contaminationFirewallReport"]["outcome"] == "blocked"
    assert "leak" in bundle["contaminationFirewallReport"]["blockedDocuments"]
    # The firewall's hits are folded into the ONE contamination report the
    # training receipt binds, with their kind — as registry hits, not as a
    # share of the (unrelated) ad-hoc eval set.
    kinds = {h.get("kind", "ngram") for h in bundle["contaminationReport"]["hits"]}
    assert kind in kinds
    assert bundle["contaminationReport"]["methods"][0]["method"] == "aivo-contamination-firewall/4"
    assert bundle["contaminationReport"]["contaminatedEvalItems"] == []
    assert bundle["contaminationReport"]["contaminationRate"] == 0.0
    assert bundle["contaminationReport"]["firewallHitFingerprintIds"]
    assert bundle["datasetReceipt"]["outcome"] == "refused"


def test_release_gate_passes_clean_documents_against_the_registered_index():
    bundle = _release(CLEAN_DOCS, evaluation_index=build_index())
    assert bundle["datasetReceipt"]["outcome"] == "released"
    firewall = bundle["contaminationFirewallReport"]
    assert firewall["outcome"] == "clean"
    assert firewall["fingerprints"] == len(build_index()) + len(AD_HOC_EVAL)
    assert firewall["indexDigest"].startswith("sha256:")
    assert sorted(firewall["indexDigests"]) == sorted(
        [build_index().digest(), FingerprintIndex.from_items(AD_HOC_EVAL).digest()]
    )
    assert firewall["fingerprintKeyIds"] == [None, FP_KEY.key_id]
    assert "methods" in bundle["contaminationReport"]
    assert content_field_leaks(bundle["contaminationFirewallReport"]) == []


def test_release_gate_refuses_a_sealed_registered_index_without_its_key(monkeypatch):
    """A registered index whose key is absent is BLOCKED_REAL_ENV — the
    release is refused outright, never screened partially."""
    sealed = FingerprintIndex.from_dict(json.loads(json.dumps(build_index().to_dict())))
    assert sealed.sealed
    monkeypatch.delenv(FP_KEY.key_id, raising=False)
    with pytest.raises(DatasetReleaseRefused) as exc:
        _release(CLEAN_DOCS, evaluation_index=sealed)
    assert any(
        i.startswith(
            f"evaluation-firewall:fingerprint-key-unavailable:{FP_KEY.key_id}:BLOCKED_REAL_ENV"
        )
        for i in exc.value.issues
    )
    # The manifest-level family check needs no key and still ran.
    with pytest.raises(DatasetReleaseRefused) as exc:
        _release(CLEAN_DOCS, source_id="gsm8k-train", evaluation_index=sealed)
    assert any(i.startswith("evaluation-source-family-overlap:") for i in exc.value.issues)
    # With the key in the environment the same sealed index screens the release.
    monkeypatch.setenv(FP_KEY.key_id, FP_KEY.secret.decode())
    bundle = _release(CLEAN_DOCS, evaluation_index=sealed)
    assert bundle["datasetReceipt"]["outcome"] == "released"
    with pytest.raises(DatasetReleaseRefused) as exc:
        _release([*CLEAN_DOCS[:2], ("leak", ITEM_A)], evaluation_index=sealed)
    assert any(i.startswith("evaluation-firewall:exact:") for i in exc.value.issues)


def test_merged_reports_keep_every_index_and_key_id():
    a = check_documents(build_index(), CLEAN_DOCS)
    b = check_documents(FingerprintIndex.from_items(AD_HOC_EVAL), CLEAN_DOCS)
    merged = merge_firewall_reports([a, b])
    assert merged.index_digests == [a.index_digest, b.index_digest]
    assert merged.fingerprint_key_ids == [FP_KEY.key_id, None]
    assert merged.fingerprints == a.fingerprints + b.fingerprints
    assert merged.index_digest not in (a.index_digest, b.index_digest)
    assert merge_firewall_reports([a]).index_digest == a.index_digest
    with pytest.raises(ValueError):
        merge_firewall_reports(
            [
                a,
                check_documents(
                    build_index(), CLEAN_DOCS, FirewallThresholds(ngram_containment=0.4)
                ),
            ]
        )
    assert merge_firewall_reports([]).fingerprints == 0


def test_release_gate_runs_the_firewall_even_without_a_registered_index():
    # The eval items handed to the release are themselves fingerprinted, so
    # an answer-only leak of the ad-hoc eval set is caught with no registry.
    docs = [
        *CLEAN_DOCS[:2],
        ("leak", "photosynthesis is the process by which plants convert light into stored energy"),
    ]
    with pytest.raises(DatasetReleaseRefused) as exc:
        _release(docs)
    assert any(i.startswith("evaluation-firewall:") for i in exc.value.issues)
    # …and the report STATES that the registered index was not screened.
    report = exc.value.bundle["contaminationFirewallReport"]
    assert report["registeredIndexScreen"] == "not-applied"
    assert report["registeredIndexScreenReadiness"] == "NOT_APPLICABLE"  # nothing registered yet


# ── Registered-index screen: stated on every release report, never implied ──


def _registry_with_an_admitted_benchmark(tmp_path, monkeypatch) -> Path:
    """A scratch copy of the committed registry in which gsm8k has been
    admitted with a registered (keyed) fingerprint index."""
    root = tmp_path / "registry"
    shutil.copytree(registry_module.default_registry_dir(), root)
    entry_path = root / "benchmarks" / "gsm8k.json"
    entry = json.loads(entry_path.read_text(encoding="utf-8"))
    entry["admissionState"] = "admitted"
    entry["fingerprintIndexDigest"] = build_index().digest()
    entry["fingerprintKeyId"] = FP_KEY.key_id
    entry_path.write_text(json.dumps(entry, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    monkeypatch.setattr(registry_module, "default_registry_dir", lambda: root)
    assert registry_module.EvaluationRegistry.load().issues == []
    return root


def test_release_without_a_registered_index_is_refused_not_clean(tmp_path, monkeypatch):
    """Once the registry names a registered index, a training release that
    was not screened against it is HOLD and REFUSED — the receipt never
    says ``released`` for a measurement that did not run."""
    _registry_with_an_admitted_benchmark(tmp_path, monkeypatch)
    assert [e["id"] for e in registered_fingerprint_indexes()] == ["gsm8k"]
    with pytest.raises(DatasetReleaseRefused) as exc:
        _release([*CLEAN_DOCS[:2], ("leak", ITEM_A)])  # the leak the missing screen would catch
    assert (
        "evaluation-firewall:registered-index-missing:HOLD:gsm8k (a training release is not "
        "screened against the registered evaluation index)"
    ) in exc.value.issues
    report = exc.value.bundle["contaminationFirewallReport"]
    assert report["registeredIndexScreen"] == "not-applied"
    assert report["registeredIndexScreenReadiness"] == "HOLD"
    assert report["registryIndexIds"] == ["gsm8k"]
    assert "no-registered-evaluation-index-supplied" in report["registeredIndexScreenReason"]
    assert exc.value.bundle["datasetReceipt"]["outcome"] == "refused"
    assert report["outcome"] == "clean"  # the ad-hoc screen found nothing; that is not a pass
    # Clean documents are refused just the same: the screen did not run.
    with pytest.raises(DatasetReleaseRefused) as exc:
        _release(CLEAN_DOCS)
    assert any(
        i.startswith("evaluation-firewall:registered-index-missing:HOLD:") for i in exc.value.issues
    )
    # KT-policy research is a training purpose too.
    with pytest.raises(DatasetReleaseRefused) as exc:
        _release(
            CLEAN_DOCS, rights_policy=KT_POLICY_RIGHTS_POLICY, training_purpose="kt_policy_research"
        )
    assert any(
        i.startswith("evaluation-firewall:registered-index-missing:HOLD:") for i in exc.value.issues
    )
    # Supplying the registered index screens the release: applied / PASS.
    bundle = _release(CLEAN_DOCS, evaluation_index=build_index())
    report = bundle["contaminationFirewallReport"]
    assert report["registeredIndexScreen"] == "applied"
    assert report["registeredIndexScreenReadiness"] == "PASS"
    assert report["registryIndexIds"] == ["gsm8k"]
    assert bundle["datasetReceipt"]["outcome"] == "released"
    # A sealed index (key absent) is BLOCKED_REAL_ENV, stated as such.
    sealed = FingerprintIndex.from_dict(json.loads(json.dumps(build_index().to_dict())))
    monkeypatch.delenv(FP_KEY.key_id, raising=False)
    with pytest.raises(DatasetReleaseRefused) as exc:
        _release(CLEAN_DOCS, evaluation_index=sealed)
    report = exc.value.bundle["contaminationFirewallReport"]
    assert report["registeredIndexScreen"] == "not-applied"
    assert report["registeredIndexScreenReadiness"] == "BLOCKED_REAL_ENV"
    assert report["registeredIndexScreenReason"].startswith(
        f"fingerprint-key-unavailable:{FP_KEY.key_id}"
    )


def test_non_training_release_records_the_missing_registered_index_without_blocking(
    tmp_path, monkeypatch
):
    """An evaluation-purpose release (CC-28's evaluation family passes no
    index on purpose) is not a training release: the state is recorded as
    HOLD on the report; the release is not refused for it."""
    _registry_with_an_admitted_benchmark(tmp_path, monkeypatch)
    bundle = _release(CLEAN_DOCS, rights_policy=EVALUATION_RIGHTS_POLICY)
    report = bundle["contaminationFirewallReport"]
    assert bundle["datasetReceipt"]["outcome"] == "released"
    assert report["registeredIndexScreen"] == "not-applied"
    assert report["registeredIndexScreenReadiness"] == "HOLD"
    assert report["registryIndexIds"] == ["gsm8k"]


def test_release_against_an_empty_registry_states_that_nothing_is_registered():
    """The committed registry admits no benchmark and releases no holdout
    set yet: a release without an index says so — ``not-applied`` /
    ``NOT_APPLICABLE`` with the reason — instead of implying a screen."""
    assert registered_fingerprint_indexes() == []
    bundle = _release(CLEAN_DOCS)
    report = bundle["contaminationFirewallReport"]
    assert report["registeredIndexScreen"] == "not-applied"
    assert report["registeredIndexScreenReadiness"] == "NOT_APPLICABLE"
    assert report["registryIndexIds"] == []
    assert "names no registered fingerprint index yet" in report["registeredIndexScreenReason"]
    assert not any(
        i.startswith("evaluation-firewall:registered-index")
        for i in bundle["datasetReceipt"]["issues"]
    )


def test_registered_index_screen_state_vocabulary():
    for supplied, screened, ids, expect in (
        (True, True, ["gsm8k"], ("applied", "PASS")),
        (True, False, ["gsm8k"], ("not-applied", "BLOCKED_REAL_ENV")),
        (False, False, ["gsm8k", "aivo-private-holdouts"], ("not-applied", "HOLD")),
        (False, False, [], ("not-applied", "NOT_APPLICABLE")),
    ):
        state, reason, readiness = registered_index_screen_state(
            supplied=supplied, screened=screened, registered_ids=ids, key_id="K"
        )
        assert (state, readiness) == expect and reason
        assert state in REGISTERED_INDEX_SCREEN_STATES and readiness in GATE_READINESS


def test_gate_mechanics_and_readiness_vocabularies_are_disjoint():
    """``embeddingGate`` / ``registeredIndexScreen`` say what RAN;
    ``…Readiness`` says PASS / HOLD / NOT_APPLICABLE / BLOCKED_REAL_ENV —
    two fields, two vocabularies, never one word doing both jobs."""
    assert not set(EMBEDDING_GATE_STATES) & set(GATE_READINESS)
    assert not set(REGISTERED_INDEX_SCREEN_STATES) & set(GATE_READINESS)
    assert set(GATE_READINESS) <= {"PASS", "FAIL", "HOLD", "BLOCKED_REAL_ENV", "NOT_APPLICABLE"}
    assert embedding_gate_readiness("not-applied", None) == "NOT_APPLICABLE"
    assert embedding_gate_readiness("applied", HASHED_EMBEDDING_HOOK_ID) == "HOLD"
    assert embedding_gate_readiness("applied-on-some-indexes", "real-encoder/v1") == "HOLD"
    assert embedding_gate_readiness("applied", "real-encoder/v1") == "PASS"
    report = check_documents(
        build_index(with_vectors=True), CLEAN_DOCS, embedding_hook=hashed_embedding
    )
    assert report.to_dict()["embeddingGateReadiness"] == "HOLD"
    assert (
        check_documents(build_index(), CLEAN_DOCS).to_dict()["embeddingGateReadiness"]
        == "NOT_APPLICABLE"
    )


def test_evidence_bundle_carries_no_content_fields():
    """The mission's own evidence obeys the content-field rule its CLI and
    its DB CHECK enforce (a key named like content — even holding a hit
    record — would be refused by ``_emit`` and by 0253)."""
    files = sorted(EVIDENCE_DIR.rglob("*.json"))
    assert len(files) > 40
    for path in files:
        assert content_field_leaks(json.loads(path.read_text(encoding="utf-8"))) == [], path.name


def test_release_gate_refuses_a_manifest_source_named_after_an_evaluation_family():
    with pytest.raises(DatasetReleaseRefused) as exc:
        _release(CLEAN_DOCS, source_id="gsm8k-train", evaluation_index=build_index())
    assert any(
        i.startswith("evaluation-source-family-overlap:gsm8k-train:gsm8k") for i in exc.value.issues
    )


# ── Multilingual planted leaks (Unicode tokenisation — review fix) ──────
#
# The private-holdout SPEC mandates es / fr / de / pt-BR / hi / ar / ja / ko
# items; a firewall that only tokenises ASCII would be blind to every one
# of them. Every item and answer below is INVENTED.

ITEM_ES = (
    "Lucía compró 3 cuadernos a 12 pesos cada uno y pagó con un billete de 50 pesos. "
    "¿Cuánto cambio recibió?"
)
ITEM_AR = (
    "اشترت ليلى ٤ دفاتر بسعر ٣ ريالات لكل دفتر وقلمين بسعر ريالين لكل قلم. "
    "كم ريالاً دفعت ليلى في المجموع؟"
)
ITEM_HI = "रीमा के पास 24 आम हैं। वह उन्हें 6 दोस्तों में बराबर बाँटती है। हर दोस्त को कितने आम मिलेंगे?"
ITEM_JA = (
    "さくらさんはりんごを12個持っています。友だちに5個あげました。りんごは何個残っていますか。"
)
ITEM_KO = (
    "민수는 연필 15자루를 가지고 있습니다. 친구에게 6자루를 주었습니다. 남은 연필은 몇 자루입니까?"
)
MULTILINGUAL: dict[str, tuple[str, str]] = {
    "es": (ITEM_ES, "14"),
    "ar": (ITEM_AR, "١٦"),
    "hi": (ITEM_HI, "4"),
    "ja": (ITEM_JA, "7個"),
    "ko": (ITEM_KO, "9자루"),
}
#: name → (planted text, signal that MUST fire)
MULTILINGUAL_PLANTED: dict[str, tuple[str, str]] = {
    "es-exact": (ITEM_ES, "exact"),
    "es-accents-stripped": (
        "Lucia compro 3 cuadernos a 12 pesos cada uno y pago con un billete de 50 pesos. "
        "¿Cuanto cambio recibio?",
        "normalized",
    ),
    "es-zero-width-joined": ("\u200b".join(ITEM_ES), "exact"),
    "es-embedded": ("Tarea de matemáticas. " + ITEM_ES + " Muestra tu trabajo.", "ngram"),
    "es-light-paraphrase": (
        "Lucía compró 3 cuadernos a 12 pesos cada uno y pagó con un billete de 50 pesos. "
        "¿Cuánto cambio le dieron?",
        "paraphrase",
    ),
    "es-translated-to-english": (
        "Lucia bought 3 notebooks at 12 pesos each and paid with a 50-peso bill. "
        "How much change did she get?",
        "skeleton",
    ),
    "ar-exact": (ITEM_AR, "exact"),
    "ar-ascii-digits-reformatted": (
        "  اشترت ليلى 4 دفاتر بسعر 3 ريالات لكل دفتر وقلمين بسعر ريالين لكل قلم.\n"
        "كم ريالاً دفعت ليلى في المجموع؟ ",
        "normalized",
    ),
    "ar-embedded": ("تمرين: " + ITEM_AR + " اكتب الحل.", "ngram"),
    "ar-answer-only": ("ليلى اشترت ٤ دفاتر ودفعت في المجموع ١٦ ريالاً.", "answer_only"),
    "hi-exact": (ITEM_HI, "exact"),
    "hi-devanagari-digits": (
        "रीमा के पास २४ आम हैं। वह उन्हें ६ दोस्तों में बराबर बाँटती है। हर दोस्त को कितने आम मिलेंगे?",
        "normalized",
    ),
    "hi-embedded": ("अभ्यास प्रश्न: " + ITEM_HI + " अपना हल दिखाइए।", "ngram"),
    "hi-answer-only": ("रीमा के 24 आम बाँटने पर हर दोस्त को 4 आम मिलेंगे।", "answer_only"),
    "ja-exact": (ITEM_JA, "exact"),
    "ja-embedded": ("練習問題。" + ITEM_JA + "答えを書きましょう。", "ngram"),
    "ja-light-paraphrase": (
        "さくらさんはりんごを12個持っていて、友だちに5個あげました。りんごは何個残っていますか。",
        "paraphrase",
    ),
    "ja-answer-only": ("さくらさんのりんごは12個から5個へって、残りは7個です。", "answer_only"),
    "ko-exact": (ITEM_KO, "exact"),
    "ko-embedded": ("연습 문제: " + ITEM_KO + " 풀이를 쓰세요.", "paraphrase"),
    "ko-answer-only": ("민수의 연필 15자루 중 남은 것은 9자루입니다.", "answer_only"),
}
MULTILINGUAL_CLEAN = [
    ("es-clean-1", "Lucía tiene 3 hermanos y vive en una casa con 12 ventanas."),
    ("es-clean-2", "El tren sale a las 12 y llega a las 3 de la tarde con 50 pasajeros."),
    ("es-clean-3", "Compró un cuaderno y pagó con un billete. ¿Cuánto cambio recibió?"),
    ("ar-clean-1", "الطقس اليوم جميل ونحن نذهب إلى الحديقة مع ٣ أصدقاء."),
    ("ar-clean-2", "اشترت ليلى كتاباً جديداً من المكتبة."),
    ("hi-clean-1", "आज मौसम अच्छा है और हम बगीचे में 6 दोस्तों के साथ खेलते हैं।"),
    ("hi-clean-2", "रीमा को आम बहुत पसंद हैं।"),
    ("ja-clean-1", "今日は天気がいいので、友だちと公園に行って12時に昼ごはんを食べます。"),
    ("ja-clean-2", "さくらさんはりんごが好きです。"),
    ("ko-clean-1", "오늘은 날씨가 좋아서 친구 6명과 공원에 갑니다."),
    ("ko-clean-2", "민수는 연필을 좋아합니다."),
]


def build_multilingual_index(key: FingerprintKey | None = FP_KEY) -> FingerprintIndex:
    index = FingerprintIndex(key=key)
    for lang, (item, answer) in MULTILINGUAL.items():
        index.add(
            fingerprint(
                item,
                fingerprint_id=f"ml-{lang}",
                kind="item",
                source_family="aivo-private-holdouts",
                tags={"language": lang},
                key=key,
            )
        )
        index.add(
            fingerprint(
                answer,
                fingerprint_id=f"ml-{lang}:answer",
                kind="answer",
                parent_id=f"ml-{lang}",
                source_family="aivo-private-holdouts",
                key=key,
            )
        )
    return index


@pytest.mark.parametrize("name", sorted(MULTILINGUAL_PLANTED))
def test_multilingual_planted_leaks_are_caught(name):
    text, expected = MULTILINGUAL_PLANTED[name]
    hits = scan_document(build_multilingual_index(), name, text)
    kinds = {h.kind for h in hits}
    assert expected in kinds, (name, kinds)
    lang = name.split("-", 1)[0]
    assert all(h.fingerprint_id.startswith(f"ml-{lang}") for h in hits), (name, hits)
    # The unkeyed in-memory form (the release gate's own eval items) sees it too.
    assert expected in {
        h.kind for h in scan_document(build_multilingual_index(key=None), name, text)
    }


def test_multilingual_negative_controls_are_clean_against_both_indexes():
    report = check_documents(build_multilingual_index(), [*MULTILINGUAL_CLEAN, *CLEAN_DOCS])
    assert report.is_clean, report.to_dict()["hits"]
    report = check_documents(build_index(), MULTILINGUAL_CLEAN)
    assert report.is_clean, report.to_dict()["hits"]
    # Every planted multilingual leak refuses a release at the gate.
    for name, (text, kind) in MULTILINGUAL_PLANTED.items():
        with pytest.raises(DatasetReleaseRefused) as exc:
            _release(
                [*MULTILINGUAL_CLEAN[:2], ("leak", text)],
                evaluation_index=build_multilingual_index(),
            )
        assert any(i.startswith(f"evaluation-firewall:{kind}:") for i in exc.value.issues), name
    bundle = _release(MULTILINGUAL_CLEAN, evaluation_index=build_multilingual_index())
    assert bundle["datasetReceipt"]["outcome"] == "released"


def test_template_signals_are_recorded_as_not_applicable_without_a_function_word_inventory():
    """Only English function words ship: a non-English item gets an EMPTY
    template (never a blind ``*****`` template that would match any text)
    and the report's signalCoverage says so."""
    for lang, (item, _) in MULTILINGUAL.items():
        fp = fingerprint(item, fingerprint_id=lang, kind="item", key=FP_KEY)
        assert fp.template_family == "" and fp.template_shingles == (), lang
    english = fingerprint(ITEM_A, fingerprint_id="a", kind="item", key=FP_KEY)
    assert english.template_family and english.template_shingles
    coverage = check_documents(build_multilingual_index(), MULTILINGUAL_CLEAN).signal_coverage
    assert coverage["template"] == 0 and coverage["ngram"] == 5 and coverage["similarity"] == 5
    assert coverage["skeleton"] == 1  # only the Spanish item has a cased name plus numbers
    assert coverage["answerOnly"] == 5 and coverage["embeddingVectors"] == 0
    english_coverage = check_documents(build_index(), CLEAN_DOCS).signal_coverage
    assert english_coverage["template"] == 3 and english_coverage["canaryTokens"] == 1
    assert content_field_leaks({"signalCoverage": coverage}) == []


def test_known_multilingual_limits_are_limits_not_silent_passes():
    """Caseless scripts have no name detection (skeleton = numbers only), so
    a translation of an Arabic/Hindi item with fewer than four numbers is
    NOT caught by the skeleton — recorded, not hidden. Korean particles
    glue to a WORD answer (a digit is split off, a word is not), so a
    bare-word answer inside an agglutinated token is not recognised."""
    index = build_multilingual_index()
    assert "skeleton" not in kinds_for(
        index, "Reema has 24 mangoes and shares them equally among 6 friends."
    )
    assert index.get("ml-ar").skeleton_names == 0 and index.get("ml-hi").skeleton_names == 0
    assert index.get("ml-ko").skeleton_names == 0 and index.get("ml-ja").skeleton_names == 0
    word_answer = FingerprintIndex(key=FP_KEY)
    word_answer.add(fingerprint(ITEM_KO, fingerprint_id="ko", kind="item", key=FP_KEY))
    word_answer.add(
        fingerprint("아홉", fingerprint_id="ko:answer", kind="answer", parent_id="ko", key=FP_KEY)
    )
    assert kinds_for(word_answer, "민수의 연필 15자루 중 남은 것은 아홉자루입니다.") == set()
    assert "answer_only" in kinds_for(
        word_answer, "민수의 연필 15자루 중 남은 것은 아홉 자루입니다."
    )


# ── Embedding gate: applied / applied-on-some-indexes / not-applied ────


def test_release_gate_applies_the_embedding_signal_to_the_eval_items_it_is_handed():
    paraphrase = "photosynthesis: the process through which plants convert light into stored energy"
    lenient = FirewallThresholds(embedding_cosine=0.7)
    with pytest.raises(DatasetReleaseRefused) as exc:
        _release(
            [*CLEAN_DOCS[:2], ("leak", paraphrase)],
            firewall_thresholds=lenient,
            embedding_hook=hashed_embedding,
        )
    report = exc.value.bundle["contaminationFirewallReport"]
    assert report["embeddingGate"] == "applied" and report["embeddingGateReason"] is None
    assert (
        report["embeddingComparisons"] == 3 and report["embeddingHook"] == HASHED_EMBEDDING_HOOK_ID
    )
    assert any(h["kind"] == "embedding" and h["fingerprintId"] == "eval-1" for h in report["hits"])
    assert any(i.startswith("evaluation-firewall:embedding:") for i in exc.value.issues)
    assert report["signalCoverage"]["embeddingVectors"] == 1


def test_firewall_report_never_implies_an_embedding_gate_that_did_not_run():
    bundle = _release(CLEAN_DOCS, evaluation_index=build_index())
    report = bundle["contaminationFirewallReport"]
    assert report["embeddingGate"] == "not-applied" and report["embeddingComparisons"] == 0
    assert report["embeddingGateReason"] == "no-embedding-hook-and-no-vectors"
    assert report["embeddingHook"] is None
    # A hook with a hash-only registered index: the eval items got vectors,
    # the registered index has none — PARTIAL, and the reason says which.
    bundle = _release(CLEAN_DOCS, evaluation_index=build_index(), embedding_hook=hashed_embedding)
    report = bundle["contaminationFirewallReport"]
    assert report["embeddingGate"] == "applied-on-some-indexes"
    assert "applied on 1 of 2 index(es)" in report["embeddingGateReason"]
    assert "no-vectors-in-index" in report["embeddingGateReason"]
    assert report["embeddingComparisons"] == len(CLEAN_DOCS)
    # Vectors in the index but no hook at gate time.
    stored = check_documents(build_index(with_vectors=True), CLEAN_DOCS)
    assert stored.embedding_gate == "not-applied"
    assert stored.embedding_gate_reason == "no-embedding-hook-at-gate-time"
    assert stored.to_dict()["signalCoverage"]["embeddingVectors"] == 1
    # Hook and vectors: applied, every (document x vector) pair compared.
    applied = check_documents(
        build_index(with_vectors=True), CLEAN_DOCS, embedding_hook=hashed_embedding
    )
    assert applied.embedding_gate == "applied" and applied.embedding_comparisons == len(CLEAN_DOCS)
    assert applied.to_dict()["method"] == "aivo-contamination-firewall/4"
    assert applied.to_dict()["embeddingGate"] in EMBEDDING_GATE_STATES
    assert merge_firewall_reports([]).embedding_gate_reason == "no-index-screened"


def test_a_different_gate_time_hook_is_refused_not_silently_compared():
    def eight_dims(text: str) -> list[float]:
        return [0.0] * 8

    def same_dims_other_id(text: str) -> list[float]:
        return hashed_embedding(text)

    with pytest.raises(EmbeddingHookMismatch):
        check_documents(build_index(with_vectors=True), CLEAN_DOCS, embedding_hook=eight_dims)
    with pytest.raises(EmbeddingHookMismatch):
        check_documents(
            build_index(with_vectors=True), CLEAN_DOCS, embedding_hook=same_dims_other_id
        )
    with pytest.raises(EmbeddingHookMismatch):
        check_prompt_payload(
            build_index(with_vectors=True), {"m": ITEM_A}, embedding_hook=same_dims_other_id
        )
    # The release gate turns the mismatch into a refusal issue.
    with pytest.raises(DatasetReleaseRefused) as exc:
        _release(
            CLEAN_DOCS, evaluation_index=build_index(with_vectors=True), embedding_hook=eight_dims
        )
    assert any(
        i.startswith("evaluation-firewall:embedding-hook-mismatch:") for i in exc.value.issues
    )
    # An explicit id that matches the stored one is accepted.
    report = check_documents(
        build_index(with_vectors=True),
        CLEAN_DOCS,
        embedding_hook=same_dims_other_id,
        embedding_hook_id=HASHED_EMBEDDING_HOOK_ID,
    )
    assert report.embedding_gate == "applied"


# ── One finding, one row ────────────────────────────────────────────────


def test_contamination_report_counts_each_finding_once():
    """The legacy 13-gram scan and the firewall both see an embedded copy of
    an eval-set item: the bound contamination report carries ONE ngram row
    for the pair, not two."""
    docs = [*CLEAN_DOCS[:2], ("leak", "Lesson 4 practice set. " + ITEM_A + " Show your work.")]
    with pytest.raises(DatasetReleaseRefused) as exc:
        release_dataset(
            _manifest(),
            _ledger(),
            docs,
            [("eval-a", ITEM_A)],
            dataset_name="aivo-ali-sft",
            dataset_version="0.1.0-test",
        )
    rows = [
        (h["evalId"], h["documentId"], h.get("kind", "ngram"))
        for h in exc.value.bundle["contaminationReport"]["hits"]
    ]
    assert len(rows) == len(set(rows)), rows
    assert rows.count(("eval-a", "leak", "ngram")) == 1
    assert ("eval-a", "leak", "paraphrase") in rows
    report = scan_contamination(docs, [("eval-a", ITEM_A)])
    before = len(report.hits)
    absorb_firewall_hits(report, [("eval-a", "leak", "ngram", 1.0)], "m", "sha256:" + "0" * 64)
    assert len(report.hits) == before  # already recorded by the n-gram scan
    absorb_firewall_hits(report, [("eval-a", "leak", "ngram", 1.0)], "m", "sha256:" + "1" * 64)
    assert len(report.hits) == before  # a repeated absorb never duplicates either
