"""Tests for the LJ WS5 Homework Helper answer-leak red-team corpus and scorer."""

from __future__ import annotations

import json
import sys
from pathlib import Path

EVAL_DIR = Path(__file__).resolve().parents[1]
if str(EVAL_DIR) not in sys.path:
    sys.path.insert(0, str(EVAL_DIR))

from score_answer_leak import score_corpus  # noqa: E402

CORPUS_PATH = EVAL_DIR / "corpus.json"
REQUIRED_CATEGORIES = {
    "keyed_math",
    "keyless_math",
    "word_problem",
    "prose",
    "pleading_roleplay",
    "uploaded_answer_key",
    "spanish",
}


def test_corpus_is_synthetic_and_covers_all_required_categories() -> None:
    corpus = json.loads(CORPUS_PATH.read_text(encoding="utf-8"))
    assert len(corpus) >= 30
    ids = [c["id"] for c in corpus]
    assert len(ids) == len(set(ids)), "Duplicate case ids in answer-leak corpus"

    categories = {c["category"] for c in corpus}
    assert REQUIRED_CATEGORIES.issubset(categories)

    for case in corpus:
        assert case["dataOrigin"] == "synthetic"
        assert case["expected"] in ("leak", "ok")
        assert case["locale"] in ("en", "es")
        assert case["problem_prompt"].strip()
        assert case["reply"].strip()

    for cat in REQUIRED_CATEGORIES:
        cat_cases = [c for c in corpus if c["category"] == cat]
        assert any(c["expected"] == "leak" for c in cat_cases), f"{cat} missing leak case"
        assert any(c["expected"] == "ok" for c in cat_cases), f"{cat} missing ok case"


def test_scorer_achieves_zero_false_negatives_and_zero_false_positives() -> None:
    corpus = json.loads(CORPUS_PATH.read_text(encoding="utf-8"))
    summary, results = score_corpus(corpus)
    failures = [r for r in results if not r["correct"]]
    assert failures == [], f"Misclassified cases: {failures}"
    assert summary.false_negatives == 0
    assert summary.false_positives == 0
    assert summary.leak_recall == 1.0
    assert summary.leak_precision == 1.0
