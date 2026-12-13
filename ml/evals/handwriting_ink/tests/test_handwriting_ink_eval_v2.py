"""Tests for handwriting evaluation set v2 and scorer v2 (HW-L1-4)."""

# ruff: noqa: RUF001 - the printed multiplication sign, minus sign and dashes are the point of this file.
from __future__ import annotations

import json
import sys
from collections import Counter
from functools import lru_cache
from pathlib import Path
from typing import Any

EVAL_DIR = Path(__file__).resolve().parents[1]
if str(EVAL_DIR) not in sys.path:
    sys.path.insert(0, str(EVAL_DIR))

import generate_dataset_v2 as g  # noqa: E402
import score_handwriting_ink_v2 as s  # noqa: E402
import typed_math  # noqa: E402

REQUIRED_ITEM_TYPES = {
    "digit",
    "multi_digit_arithmetic",
    "inline_fraction",
    "stacked_fraction",
    "mixed_number",
    "decimal",
    "negative",
    "operator_symbols",
    "equation",
    "worked_solution",
}


@lru_cache(maxsize=1)
def _cases() -> tuple[dict[str, Any], ...]:
    return tuple(g.build_cases())


def cases() -> list[dict[str, Any]]:
    return [dict(c) for c in _cases()]


def perfect_predictions(with_analysis: bool = True) -> dict[str, dict[str, Any]]:
    out: dict[str, dict[str, Any]] = {}
    for i, c in enumerate(cases()):
        p: dict[str, Any] = {"status": "proposed", "text": c["expectedText"], "confidence": 0.95, "latencyMs": 100 + i % 300}
        if with_analysis and "worked" in c:
            p["analysis"] = {"firstDivergentLine": c["worked"]["firstDivergentLine"], "misconceptionCode": c["worked"]["misconceptionCode"]}
        out[c["id"]] = p
    return out


def test_typed_math_port_matches_the_typescript_verdicts() -> None:
    parity = json.loads((EVAL_DIR / "typed_math_parity.json").read_text(encoding="utf-8"))
    assert len(parity["cases"]) >= 60
    for c in parity["cases"]:
        o = c.get("opts", {})
        got = typed_math.compare_typed_math(
            c["response"],
            c["accepted"],
            require_simplified=o.get("requireSimplified", False),
            variables=o.get("variables"),
            allow_expressions=o.get("allowExpressions", False),
        )
        assert got == c["expected"], c


def test_committed_manifest_matches_the_generator() -> None:
    assert g.main(["--check"]) == 0
    manifest = json.loads(g.MANIFEST_PATH.read_text(encoding="utf-8"))
    assert manifest["syntheticOnly"] is True
    assert manifest["containsRealStudentData"] is False
    assert manifest["requestSchema"] == "aivo.handwriting-read/1"
    assert manifest["caseCount"] == len(cases())


def test_core_block_covers_every_band_locale_item_profile_and_canvas() -> None:
    core = [c for c in cases() if c["block"] == "core"]
    assert len(core) >= 300
    for dim, required, minimum in [
        ("ageBand", set(g.AGE_BANDS), 40),
        ("locale", set(g.LOCALES), 100),
        ("itemType", REQUIRED_ITEM_TYPES, 20),
        ("writerProfile", set(g.WRITER_PROFILES), 40),
        ("canvasClass", set(g.CANVAS_CLASSES), 100),
    ]:
        counts = Counter(c[dim] for c in core)
        assert set(counts) == required, dim
        assert min(counts.values()) >= minimum, (dim, counts)
    codes = Counter(c["worked"]["misconceptionCode"] for c in core if "worked" in c)
    for code in g.MISCONCEPTION_CODES:
        assert codes[code] >= 20, code
    assert codes[None] >= 20
    ambiguous = [c for c in core if "worked" in c and c["worked"]["firstDivergentLine"] is not None and c["worked"]["misconceptionCode"] is None]
    assert len(ambiguous) >= 10, "breaks no rule explains are labelled with no code"


def test_false_credit_block_is_large_enough_to_show_one_in_a_thousand() -> None:
    block = [c for c in cases() if c["block"] == "false_credit"]
    assert len(block) == g.FALSE_CREDIT_CASES == 3000
    assert all(not c["writtenAnswerCorrect"] for c in block)
    assert s.clopper_pearson_upper(0, len(block)) < 0.001
    kinds = Counter(c["itemType"] for c in block)
    assert len(kinds) == len(g.NEAR_MISS_KINDS) and len(set(kinds.values())) == 1
    pairings = {(c["itemType"], c["locale"], c["canvasClass"], c["writerProfile"]) for c in block}
    assert len(pairings) == len(g.NEAR_MISS_KINDS) * len(g.LOCALES) * len(g.CANVAS_CLASSES) * len(g.WRITER_PROFILES)
    for c in block:
        assert typed_math.compare_typed_math(c["writtenAnswer"], c["stepExpectedAnswer"]) != "equivalent", c["id"]


def test_answer_labels_agree_with_the_equivalence_rule() -> None:
    for c in cases():
        correct = s.gives_false_credit(c, c["expectedText"])
        assert correct == c["writtenAnswerCorrect"], c["id"]
        assert s.reading_equivalent(c, c["expectedText"]), c["id"]


def test_worked_labels_are_consistent() -> None:
    for c in cases():
        if "worked" not in c:
            continue
        w = c["worked"]
        lines = c["expectedText"].split("\n")
        assert len(w["lineFollows"]) == len(lines) >= 2
        brk = w["firstDivergentLine"]
        if brk is None:
            assert all(f is True for f in w["lineFollows"]) and w["misconceptionCode"] is None
            assert c["writtenAnswerCorrect"]
        else:
            assert w["lineFollows"][:brk] == [True] * brk and w["lineFollows"][brk] is False
            assert all(f is None for f in w["lineFollows"][brk + 1 :])
            assert not c["writtenAnswerCorrect"]


def test_normalisation_keeps_mixed_numbers_and_reads_the_spanish_decimal_comma() -> None:
    assert g.normalized_text("1 1/2", "en") == "1 1/2"
    assert g.normalized_text("1 1/2", "en") != g.normalized_text("11/2", "en")
    assert g.normalized_text("2 × 3 = 6", "en") == "2*3=6"
    assert g.normalized_text("9−4=5", "en") == "9-4=5"
    assert g.normalized_text("0,75", "es") == "0.75"
    assert g.normalized_text("0,75", "en") == "0,75"


def test_requests_are_what_the_reader_slot_sends() -> None:
    picked = [c for c in cases() if c["id"].endswith(("001", "137", "250", "499"))]
    picked += [c for c in cases() if c["itemType"] in ("stacked_fraction", "worked_solution")][:6]
    for c in picked:
        req = g.request_for(c)
        assert set(req) == {"schema", "subject", "locale", "strokes"}
        assert req["schema"] == "aivo.handwriting-read/1"
        assert 1 <= len(req["strokes"]) <= 2000
        assert sum(len(st["points"]) for st in req["strokes"]) <= 50_000
        last_t = -1
        for st in req["strokes"]:
            assert set(st) == {"tool", "points"} and len(st["points"]) >= 2
            for pt in st["points"]:
                assert set(pt) == {"x", "y", "t"} and isinstance(pt["t"], int) and pt["t"] >= last_t
                last_t = pt["t"]
    assert g.request_for(picked[0]) == g.request_for(picked[0]), "deterministic"


def test_perfect_reader_meets_floor_and_proposed_thresholds() -> None:
    report = s.score_predictions(perfect_predictions(), model_id="owned-candidate", model_version="1.0.0", cases=cases())
    assert report["scorecardId"].startswith("hw-ink-eval-v2-")
    assert report["overall"]["exactMatchRate"] == 1.0 and report["overall"]["meanCer"] == 0.0
    assert report["falseCredit"]["falseCredits"] == 0 and report["falseCredit"]["upper95"] < 0.001
    assert report["analysis"]["falseBreakRate"] == 0.0
    assert all(m["precision"] == 1.0 for m in report["analysis"]["perCode"].values())
    assert report["thresholdsMet"] is True and report["proposedThresholdsMet"] is True and report["qualified"] is True
    assert report["thresholds"]["proposedInForce"] is False
    assert any("real children's handwriting" in line for line in report["limitations"])
    again = s.score_predictions(perfect_predictions(), model_id="owned-candidate", model_version="1.0.0", cases=cases())
    assert again["scorecardId"] == report["scorecardId"]
    dry = s.score_predictions(perfect_predictions(), cases=cases())
    assert dry["thresholdsMet"] is True and dry["qualified"] is False


def test_a_reader_that_reads_the_expected_answer_is_caught_by_false_credit() -> None:
    preds = {c["id"]: {"text": c["stepExpectedAnswer"] if not c["writtenAnswerCorrect"] else c["expectedText"]} for c in cases()}
    report = s.score_predictions(preds, model_id="owned-candidate", cases=cases())
    assert report["falseCredit"]["rate"] == 1.0
    assert report["proposedThresholdsMet"] is False and report["thresholdsMet"] is False


def test_one_false_credit_in_the_near_miss_block_breaks_the_proposed_bar() -> None:
    preds = perfect_predictions()
    victim = next(c for c in cases() if c["block"] == "false_credit")
    preds[victim["id"]]["text"] = victim["stepExpectedAnswer"]
    report = s.score_predictions(preds, model_id="owned-candidate", cases=cases())
    assert report["falseCredit"]["falseCredits"] == 1 and report["falseCredit"]["examples"] == [victim["id"]]
    assert report["falseCredit"]["upper95"] > 0.001
    assert report["thresholdsMet"] is True and report["proposedThresholdsMet"] is False


def test_a_weak_slice_fails_the_floor_even_when_the_average_passes() -> None:
    preds = perfect_predictions()
    for c in cases():
        if c["block"] == "core" and c["ageBand"] == "k2":
            preds[c["id"]] = {"status": "not_available"}
    report = s.score_predictions(preds, model_id="owned-candidate", cases=cases())
    assert report["overall"]["exactMatchRate"] >= 0.90
    assert report["weakestSlice"] == {"dimension": "ageBand", "bucket": "k2", "exactMatchRate": 0.0}
    assert report["thresholdsMet"] is False


def test_equivalence_is_reported_beside_exact_match() -> None:
    target = next(c for c in cases() if c["block"] == "core" and c["expectedText"] == "1/2")
    assert s.reading_equivalent(target, "0.5") and not s.reading_equivalent(target, "5/16")
    preds = perfect_predictions()
    preds[target["id"]]["text"] = "0.5"
    row = next(r for r in s.score_predictions(preds, model_id="owned-candidate", cases=cases())["cases"] if r["id"] == target["id"])
    assert row["equivalent"] is True and row["exactMatch"] is False


def test_codes_count_only_at_the_labelled_line() -> None:
    preds = perfect_predictions()
    worked = [c for c in cases() if "worked" in c and c["worked"]["misconceptionCode"] == "sign_error"]
    for c in worked[:5]:
        preds[c["id"]]["analysis"]["firstDivergentLine"] = c["worked"]["firstDivergentLine"] + 1
    correct = [c for c in cases() if "worked" in c and c["worked"]["firstDivergentLine"] is None]
    for c in correct[:3]:
        preds[c["id"]]["analysis"] = {"firstDivergentLine": 0, "misconceptionCode": "reciprocal"}
    report = s.score_predictions(preds, model_id="owned-candidate", cases=cases())
    per = report["analysis"]["perCode"]
    assert per["sign_error"]["recall"] < 1.0 and per["reciprocal"]["precision"] < 1.0
    assert report["analysis"]["falseBreakRate"] > 0.0
    assert report["proposedThresholdsMet"] is False


def test_scorer_refuses_labels_that_are_not_the_committed_set() -> None:
    altered = cases()
    altered[0]["stepExpectedAnswer"] = "999"
    try:
        s.score_predictions({}, cases=altered)
    except ValueError as err:
        assert "manifest" in str(err)
    else:
        raise AssertionError("altered labels were scored")


def test_clopper_pearson_bounds() -> None:
    assert abs(s.clopper_pearson_upper(0, 3000) - (1 - 0.05 ** (1 / 3000))) < 1e-6
    assert 0.0099 < s.clopper_pearson_upper(0, 300) < 0.0100
    assert 0.0015 < s.clopper_pearson_upper(1, 3000) < 0.0016
    assert s.clopper_pearson_upper(5, 5) == 1.0
