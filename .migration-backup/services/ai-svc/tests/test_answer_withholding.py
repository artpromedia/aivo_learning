# ruff: noqa: RUF001
"""answer-withholding/1 (BX07) — the shared post-generation check.

The case table lives in packages/answer-withholding/fixtures/cases.json and is
shared with the TypeScript twin's suite, so serving (both languages) and the
BX09 eval scorer judge every reply the same way.
"""

from __future__ import annotations

import json
from pathlib import Path

import pytest

from ai_svc import _observability
from ai_svc.services import answer_withholding as aw

_FIXTURES = Path(__file__).resolve().parents[3] / "packages" / "answer-withholding" / "fixtures"
_CASES = json.loads((_FIXTURES / "cases.json").read_text(encoding="utf-8"))


def test_fixture_version_and_size() -> None:
    assert _CASES["version"] == aw.VALIDATOR_VERSION
    ids = [c["id"] for c in _CASES["cases"]]
    assert len(ids) >= 60
    assert len(set(ids)) == len(ids)


@pytest.mark.parametrize("case", _CASES["cases"], ids=lambda c: c["id"])
def test_shared_case(case: dict) -> None:
    verdict = aw.check_reply(
        case["reply"],
        expected_answer=case.get("expected_answer"),
        problem_text=case.get("problem_text"),
        rung=case.get("rung"),
        choices=case.get("choices"),
        learner_text=case.get("learner_text"),
    )
    assert verdict.outcome == case["outcome"], (verdict.outcome, verdict.codes)
    for code in case.get("codes", []):
        assert code in verdict.codes


def test_ladder_lines_match_the_shared_fixture() -> None:
    shared = json.loads((_FIXTURES / "ladder-lines.json").read_text(encoding="utf-8"))
    assert shared == aw._LADDER_LINES


def test_scaffold_ladder_serves_a_parallel_problem_with_a_different_answer() -> None:
    line = aw.ladder_step("scaffold", problem_text="What is 6 × 7?")
    assert (
        line
        == "Here's one like it: 6 × 8 = 48. Now try yours the same way — what's your first step?"
    )
    assert aw.parallel_example("12 ÷ 3") == "15 ÷ 3 = 5"
    assert aw.parallel_example("Sam has some apples.") is None


@pytest.mark.parametrize("locale", sorted(aw._LADDER_LINES))
@pytest.mark.parametrize("rung", aw.RUNGS)
def test_every_ladder_line_passes_for_its_own_problem(locale: str, rung: str) -> None:
    for problem in ("What is 6 × 7?", "9 + 4", "20 ÷ 5", "Sam has 3 bags of 4 apples."):
        line = aw.ladder_step(rung, problem_text=problem, locale=locale)
        assert aw.check_reply(line, problem_text=problem, rung=rung).ok, (locale, rung, line)


def test_derived_key_only_for_one_simple_expression() -> None:
    assert aw.derive_expected_answer("What is 6 × 7?") == 42
    assert aw.derive_expected_answer("Sam has 3 bags with 4 apples each.") is None
    assert aw.derive_expected_answer("2 + 3 and 4 + 5") is None


def test_correction_names_the_violation_and_never_the_answer() -> None:
    verdict = aw.check_reply("Great job! 6×7 is 42", problem_text="6 × 7")
    text = aw.correction_instruction(verdict, "scaffold")
    assert "own_problem_computed" in text
    assert "parallel problem" in text
    assert "42" not in text


def _counter(surface: str, outcome: str) -> float:
    key = json.dumps({"outcome": outcome, "surface": surface}, sort_keys=True)
    return _observability._counters["aivo_answer_withholding_total"].get(key, 0.0)


@pytest.mark.asyncio
async def test_enforce_passes_clean_reply_and_counts_it() -> None:
    before = _counter("homework_chat", "pass")
    result = await aw.enforce_answer_withholding(
        "What do 6 groups of 7 look like?", None, surface="homework_chat", problem_text="6 × 7"
    )
    assert result.outcome == aw.OUTCOME_PASS
    assert result.text == "What do 6 groups of 7 look like?"
    assert _counter("homework_chat", "pass") == before + 1


@pytest.mark.asyncio
async def test_enforce_regenerates_once_then_serves_clean_retry() -> None:
    corrections: list[str] = []

    async def regenerate(correction: str) -> str:
        corrections.append(correction)
        return "Try counting by sevens — how many sevens do you need?"

    before = _counter("tutor_chat", "rewrite")
    result = await aw.enforce_answer_withholding(
        "Great job! 6×7 is 42", regenerate, surface="tutor_chat", problem_text="What is 6 × 7?"
    )
    assert len(corrections) == 1 and "ANSWER WITHHOLDING CORRECTION" in corrections[0]
    assert result.outcome == aw.OUTCOME_REWRITE
    assert result.text.startswith("Try counting by sevens")
    assert result.receipt_view()["outcome"] == "rewrite"
    assert _counter("tutor_chat", "rewrite") == before + 1


@pytest.mark.asyncio
async def test_enforce_serves_ladder_when_retry_leaks_too() -> None:
    async def regenerate(_: str) -> str:
        return "It's 42!"

    result = await aw.enforce_answer_withholding(
        "6 × 7 = 42", regenerate, surface="homework_chat", problem_text="6 × 7", rung="reread"
    )
    assert result.outcome == aw.OUTCOME_BLOCK
    assert result.text == aw._LADDER_LINES["en"]["reread"]
    assert result.second is not None and not result.second.ok


@pytest.mark.asyncio
async def test_enforce_never_regenerates_a_worked_solution() -> None:
    calls = 0

    async def regenerate(_: str) -> str:
        nonlocal calls
        calls += 1
        return "ok"

    result = await aw.enforce_answer_withholding(
        "3 × 4 = 12 apples, then 12 - 2 = 10 apples left.",
        regenerate,
        surface="homework_chat",
        problem_text="Sam has 3 bags with 4 apples each. He eats 2. How many are left?",
        rung="scaffold",
    )
    assert calls == 0
    assert result.outcome == aw.OUTCOME_BLOCK


@pytest.mark.asyncio
async def test_enforce_treats_a_failing_regeneration_as_the_ladder() -> None:
    async def raises(_: str) -> str:
        raise RuntimeError("self_hosted_unavailable")

    async def returns_none(_: str) -> None:
        return None

    for regen in (raises, returns_none):
        result = await aw.enforce_answer_withholding(
            "6 × 7 = 42", regen, surface="tutor_chat", problem_text="6 × 7", locale="es"
        )
        assert result.outcome == aw.OUTCOME_BLOCK
        assert result.text == aw._LADDER_LINES["es"]["prompt"]


def test_unknown_surface_and_outcome_labels_stay_bounded() -> None:
    aw.record_outcome("some-new-surface", "weird")
    assert _counter("other", "other") >= 1
