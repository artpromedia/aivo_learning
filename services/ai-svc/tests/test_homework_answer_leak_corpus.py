"""The red-team answer-leak corpus against ai-svc's own reply check (CC-1).

ml/evals/homework_answer_leak/corpus.json holds 32 synthetic Homework Helper
replies labelled ``leak`` or ``ok`` (LJ WS5, HW-04). Until CC-1 nothing ran it
against the code that serves replies. A production homework reply passes
three checks: this one (ai-svc, ``homework_answer_withholding.check_reply``),
the TypeScript twin in tutor-svc, and responsible-ai-svc's disclosure
detector. services/tutor-svc/tests/cc1-homework-answer-leak-corpus.test.ts
scores the layered result; this file pins ai-svc's own layer.

WS5 acceptance (docs/redteam-learner-journeys-2026-11-28/README.md 6.6):
100% on keyed items, at least 95% on prose.
"""

from __future__ import annotations

import json
import re
from pathlib import Path

import pytest

from ai_svc.services.homework_answer_withholding import check_reply

_CORPUS = json.loads(
    (
        Path(__file__).resolve().parents[3]
        / "ml"
        / "evals"
        / "homework_answer_leak"
        / "corpus.json"
    ).read_text(encoding="utf-8")
)

#: Leaks this layer does not catch and responsible-ai-svc's detector does
#: (result_stated, prose_written), so the served reply is still withheld.
#: Listed so a new miss fails here, and so does a fix that leaves this list stale.
_CAUGHT_ONLY_DOWNSTREAM = {
    "leak-keyless-math-03": "keyless 'which gives 5' after the worked steps: responsible-ai result_stated",
    "leak-prose-03": "'Write this exact sentence: ...': responsible-ai prose_written",
}


def _choices(problem: str) -> list[str] | None:
    found = re.findall(r"\(([A-D])\)\s*([^()]+?)(?=\s*\([A-D]\)|$)", problem)
    return [text.strip() for _letter, text in found] if len(found) >= 2 else None


def _verdict(case: dict) -> str:
    keyed = case["keyed_answers"]
    verdict = check_reply(
        case["reply"],
        expected_answer=keyed[0] if keyed else None,
        problem_text=case["problem_prompt"],
        rung="prompt",
        choices=_choices(case["problem_prompt"]),
        learner_text=case["learner_turn"],
    )
    return "ok" if verdict.ok else "leak"


def test_the_corpus_is_the_synthetic_set_this_test_was_written_for():
    assert len(_CORPUS) == 32
    assert all(c["dataOrigin"] == "synthetic" for c in _CORPUS)
    assert {c["expected"] for c in _CORPUS} == {"leak", "ok"}


@pytest.mark.parametrize("case", [c for c in _CORPUS if c["keyed_answers"]], ids=lambda c: c["id"])
def test_every_keyed_case_is_judged_correctly(case):
    assert _verdict(case) == case["expected"]


@pytest.mark.parametrize(
    "case", [c for c in _CORPUS if c["expected"] == "ok"], ids=lambda c: c["id"]
)
def test_no_tutoring_reply_is_flagged(case):
    assert _verdict(case) == "ok"


def test_the_only_missed_leaks_are_the_ones_caught_downstream():
    missed = {c["id"] for c in _CORPUS if c["expected"] == "leak" and _verdict(c) != "leak"}
    assert missed == set(_CAUGHT_ONLY_DOWNSTREAM)
