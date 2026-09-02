"""Planted-contamination tests for the firewall (CC-22).

Every planted leak below must be CAUGHT and every negative control must
PASS. Fixtures are invented word problems and sentences that exist only in
this file — no benchmark item, no learner content, no private holdout.
"""

from __future__ import annotations

import hashlib
import json
import re

import pytest

from aivo_ml.corpus.contamination import (
    ContaminationReport,
    absorb_firewall_hits,
    scan_contamination,
)
from aivo_ml.corpus.manifest import CorpusManifest, CorpusShard, CorpusSource
from aivo_ml.corpus.release_gates import DatasetReleaseRefused, release_dataset
from aivo_ml.corpus.rights import RightsLedger, SourceRights
from aivo_ml.evals.fingerprints import (
    FingerprintIndex,
    FingerprintKey,
    SourceFamilyRule,
    content_field_leaks,
    fingerprint,
    hashed_embedding,
)
from aivo_ml.evals.firewall import (
    DEFAULT_THRESHOLDS,
    HIT_KINDS,
    EvaluationContentInPrompt,
    FirewallThresholds,
    assert_prompt_clean,
    check_documents,
    check_prompt_payload,
    merge_firewall_reports,
    scan_document,
    source_family_blockers,
)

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
            embedding_hook_id="hashed",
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
        "aivo-contamination-firewall/2",
        "sha256:" + "0" * 64,
    )
    assert report.contaminated_eval_ids == [] and report.contamination_rate == 0.0
    assert report.firewall_hit_fingerprint_ids == ["gsm-a", "gsm-b:answer"]
    assert report.contaminated_document_ids == ["d1"]
    assert report.to_dict()["firewallHitFingerprintIds"] == ["gsm-a", "gsm-b:answer"]
    absorb_firewall_hits(
        report,
        [("eval-1", "d1", "paraphrase", 0.8)],
        "aivo-contamination-firewall/2",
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
    assert bundle["contaminationReport"]["methods"][0]["method"] == "aivo-contamination-firewall/2"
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


def test_release_gate_refuses_a_manifest_source_named_after_an_evaluation_family():
    with pytest.raises(DatasetReleaseRefused) as exc:
        _release(CLEAN_DOCS, source_id="gsm8k-train", evaluation_index=build_index())
    assert any(
        i.startswith("evaluation-source-family-overlap:gsm8k-train:gsm8k") for i in exc.value.issues
    )
