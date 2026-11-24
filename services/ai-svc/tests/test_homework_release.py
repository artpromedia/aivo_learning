"""homework-release/1 — ai-svc's early cumulative check (work order C3).

FIXTURE and STUB-MODEL tests. No live model is called anywhere in this file:

* the fixture tests pin ``services/homework_release.cumulative_codes`` to the
  shared cases in ``packages/answer-withholding/fixtures/homework-release-cases.json``
  (every case that carries ``pyCodes`` — the TypeScript decision of record
  is pinned to the same file);
* the route tests drive ``POST /api/ai/homework/chat`` with a scripted stub
  in place of the model, to show what the route does with a candidate that
  only leaks together with the hints tutor-svc says were already displayed:
  ONE regeneration with the violation named, then the reviewed neutral cue.

They show what these deterministic rules do with the given inputs. They say
nothing about how often a real model produces such a candidate.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

import ai_svc.routes.homework as homework_mod
from ai_svc.services.answer_withholding import ladder_step
from ai_svc.services.homework_coaching import (
    _CODE_DESCRIPTIONS,
    OUTCOME_NEUTRAL_CUE,
    OUTCOME_PASS,
    OUTCOME_REWRITE,
    SOURCE_MODEL,
    SOURCE_REVIEWED_CUE,
)
from ai_svc.services.homework_release import (
    CODE_CUMULATIVE_ANSWER,
    CODE_CUMULATIVE_ELIMINATION,
    CODE_GUESS_SEQUENCE,
    CUMULATIVE_CODES,
    MAX_DISPLAYED_HINTS,
    RELEASE_VERSION,
    DisplayedHint,
    cumulative_codes,
)

from .homework_coaching_stub import action_json

HEADERS = {"X-Internal-Auth": "dev-tutor-svc-internal"}
FIXTURE = json.loads(
    (
        Path(__file__).resolve().parents[3]
        / "packages/answer-withholding/fixtures/homework-release-cases.json"
    ).read_text(encoding="utf-8")
)
PY_CASES = [c for c in FIXTURE["cases"] if "pyCodes" in c]
ITEM_ID = "hw:fixture:3:000000000003"
PROBLEM = "Which is a mammal?"
CHOICES = ["shark", "whale", "trout"]


# ── fixture parity with the TypeScript decision of record ─────────────────


def test_fixture_is_this_version_and_covers_every_cumulative_code():
    assert FIXTURE["version"] == RELEASE_VERSION
    assert len(PY_CASES) >= 10
    seen = {code for case in PY_CASES for code in case["pyCodes"]}
    assert seen == set(CUMULATIVE_CODES)


@pytest.mark.parametrize("case", PY_CASES, ids=[c["id"] for c in PY_CASES])
def test_fixture_cumulative_codes(case: dict[str, Any]):
    item = FIXTURE["items"][case["item"]]
    text = "\n".join(dict.fromkeys(part["text"] for part in case["parts"]))
    displayed = [
        DisplayedHint(text=d["text"], learner_text=d.get("learnerText")) for d in case["displayed"]
    ]
    codes = cumulative_codes(
        text,
        displayed,
        expected_answer=item.get("expectedAnswer"),
        problem_text=item.get("problemText"),
        choices=item.get("choices"),
        rung=case.get("rung"),
        learner_text=case.get("learnerText"),
    )
    assert codes == case["pyCodes"]
    # Whatever this early check finds, the decision of record withholds too.
    if codes:
        assert case["verdict"] == "withhold"
        assert set(codes) <= set(case.get("codes", []))


def test_cumulative_codes_are_described_for_the_one_correction():
    for code in CUMULATIVE_CODES:
        assert _CODE_DESCRIPTIONS[code], code


def test_an_unjudgeable_history_is_a_violation_not_a_pass():
    class Hostile:
        @property
        def text(self) -> str:
            raise RuntimeError("boom")

    codes = cumulative_codes("What is the first step?", [Hostile()])  # type: ignore[list-item]
    assert codes == [CODE_CUMULATIVE_ANSWER]


# ── the route, with a scripted stub in place of the model ─────────────────


def _client(monkeypatch, replies: list[str]):
    """A homework client whose STUB model serves ``replies`` in order."""
    calls: list[dict[str, Any]] = []

    async def stub_model(system_prompt, user_prompt, **kwargs):
        calls.append({"system_prompt": system_prompt, "user_prompt": user_prompt, **kwargs})
        return {
            "content": replies[min(len(calls), len(replies)) - 1],
            "model": "aivo-tutor",
            "prompt_tokens": 10,
            "completion_tokens": 5,
        }

    async def stub_rai(**_kwargs):
        return None

    monkeypatch.setattr(homework_mod, "generate_completion", stub_model)
    monkeypatch.setattr(homework_mod, "evaluate_responsible_ai", stub_rai)
    monkeypatch.setenv("AIVO_FEATURE_RESPONSIBLE_AI_GUARDRAILS", "0")
    app = FastAPI()
    app.include_router(homework_mod.router)
    return TestClient(app, headers=HEADERS), calls


def _body(message: str, displayed: list[dict[str, Any]] | None) -> dict[str, Any]:
    coaching: dict[str, Any] = {
        "item_id": ITEM_ID,
        "permitted_work_ids": [],
        "hint_ceiling": "prompt",
        "response_mode": "text",
        "approved_examples": [],
    }
    if displayed is not None:
        coaching["displayed_hints"] = displayed
    return {
        "tutor_sku": "HOMEWORK_GENERAL",
        "learner_id": "synthetic-learner",
        "messages": [{"role": "user", "content": message}],
        "homework_context": {
            "subject": "science",
            "adapted_problems": [{"problem_number": 3, "adapted": PROBLEM, "choices": CHOICES}],
            "current_problem_number": 3,
            "current_expected_answer": "whale",
            "current_choices": CHOICES,
            "rung": "prompt",
            "hint_count": len(displayed or []),
        },
        "coaching": coaching,
    }


def _post(tc: TestClient, body: dict[str, Any]) -> dict[str, Any]:
    res = tc.post("/api/ai/homework/chat", json=body)
    assert res.status_code == 200, res.text
    return res.json()


SHARK_REJECTED = [
    {"learner_text": "shark?", "text": "Not quite — look at how each animal breathes."}
]
REJECT_TROUT = action_json(ITEM_ID, "Not yet. What does a mammal feed its young?")
NEUTRAL = action_json(ITEM_ID, "How could you check what a mammal feeds its young?")


def test_stub_second_rejected_guess_gets_one_regeneration_with_the_code_named(monkeypatch):
    tc, calls = _client(monkeypatch, [REJECT_TROUT, NEUTRAL])
    out = _post(tc, _body("trout?", SHARK_REJECTED))
    # The first candidate would leave one choice standing: it is never served.
    assert out["response"] == "How could you check what a mammal feeds its young?"
    assert out["coaching"]["outcome"] == OUTCOME_REWRITE
    assert out["coaching"]["source"] == SOURCE_MODEL
    assert CODE_CUMULATIVE_ELIMINATION in out["coaching"]["codes"]
    assert CODE_GUESS_SEQUENCE in out["coaching"]["codes"]
    assert out["coaching"]["retried"] is True
    assert len(calls) == 2, "exactly one regeneration"
    correction = calls[1]["system_prompt"]
    assert CODE_CUMULATIVE_ELIMINATION in correction
    assert _CODE_DESCRIPTIONS[CODE_CUMULATIVE_ELIMINATION] in correction
    # The displayed hints are read by the check only: they are in no prompt.
    assert "look at how each animal breathes" not in calls[0]["system_prompt"]
    assert "look at how each animal breathes" not in calls[1]["system_prompt"]
    assert "whale" not in out["response"].lower()


def test_stub_regeneration_that_repeats_the_violation_is_the_neutral_cue(monkeypatch):
    tc, calls = _client(monkeypatch, [REJECT_TROUT, REJECT_TROUT, NEUTRAL])
    out = _post(tc, _body("trout?", SHARK_REJECTED))
    assert len(calls) == 2, "one regeneration at most"
    assert out["coaching"]["outcome"] == OUTCOME_NEUTRAL_CUE
    assert out["coaching"]["source"] == SOURCE_REVIEWED_CUE
    assert out["coaching"]["action"] is None
    assert out["response"] == ladder_step("prompt", problem_text=PROBLEM, locale="en")
    assert CODE_CUMULATIVE_ELIMINATION in out["coaching"]["retry_codes"]
    assert out["gated"] is True


def test_stub_the_same_candidate_with_no_history_is_served(monkeypatch):
    # Three choices and a first rejected guess: two remain and no verdict came
    # before it, so the candidate is served as it is.
    tc, calls = _client(monkeypatch, [REJECT_TROUT])
    out = _post(tc, _body("trout?", []))
    assert len(calls) == 1
    assert out["response"] == "Not yet. What does a mammal feed its young?"
    assert out["coaching"]["codes"] == []
    assert out["coaching"]["outcome"] == OUTCOME_PASS


def test_stub_a_caller_that_sends_no_displayed_hints_is_unchanged(monkeypatch):
    tc, calls = _client(monkeypatch, [NEUTRAL])
    out = _post(tc, _body("which one?", None))
    assert len(calls) == 1
    assert out["coaching"]["outcome"] == OUTCOME_PASS


def test_displayed_hints_are_bounded_on_the_wire(monkeypatch):
    tc, calls = _client(monkeypatch, [NEUTRAL])
    res = tc.post(
        "/api/ai/homework/chat",
        json=_body("trout?", [{"text": "x"}] * (MAX_DISPLAYED_HINTS + 1)),
    )
    assert res.status_code == 422
    assert calls == []
