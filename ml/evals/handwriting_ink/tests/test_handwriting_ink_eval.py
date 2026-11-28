"""Tests for the LJ WS7 synthetic handwriting & math-ink eval suite."""

from __future__ import annotations

import json
import sys
from pathlib import Path

EVAL_DIR = Path(__file__).resolve().parents[1]
if str(EVAL_DIR) not in sys.path:
    sys.path.insert(0, str(EVAL_DIR))

import generate_dataset  # noqa: E402
import score_handwriting_ink  # noqa: E402


def test_committed_dataset_matches_generator_and_request_schema() -> None:
    dataset_path = EVAL_DIR / "dataset.json"
    assert dataset_path.exists()
    committed = json.loads(dataset_path.read_text(encoding="utf-8"))
    expected = generate_dataset.build_dataset()
    assert committed == expected
    assert committed["syntheticOnly"] is True
    assert committed["containsRealStudentData"] is False
    assert committed["requestSchema"] == "aivo.handwriting-read/1"
    assert committed["caseCount"] >= 24

    age_bands = {case["ageBand"] for case in committed["cases"]}
    locales = {case["locale"] for case in committed["cases"]}
    item_types = {case["itemType"] for case in committed["cases"]}
    assert age_bands == {"k2", "3-5", "6-8", "9-12"}
    assert locales == {"en", "es"}
    assert {"digit", "arithmetic", "fraction", "algebra", "short_word", "diagram_label"} <= item_types

    for case in committed["cases"]:
        req = case["request"]
        assert req["schema"] == "aivo.handwriting-read/1"
        assert len(req["strokes"]) >= 1
        for stroke in req["strokes"]:
            assert len(stroke["points"]) >= 2
            for pt in stroke["points"]:
                assert isinstance(pt["x"], (int, float))
                assert isinstance(pt["y"], (int, float))
                assert isinstance(pt["t"], int)


def test_scorer_emits_deterministic_scorecard_and_slices() -> None:
    dataset = generate_dataset.build_dataset()
    perfect_preds = {
        case["id"]: {"text": case["expectedText"], "confidence": 0.94}
        for case in dataset["cases"]
    }
    report_a = score_handwriting_ink.score_predictions(
        dataset,
        perfect_preds,
        model_id="owned-handwriting-candidate",
        model_version="1.0.0",
    )
    report_b = score_handwriting_ink.score_predictions(
        dataset,
        perfect_preds,
        model_id="owned-handwriting-candidate",
        model_version="1.0.0",
    )
    assert report_a["scorecardId"] == report_b["scorecardId"]
    assert report_a["scorecardId"].startswith("hw-ink-eval-v1-")
    assert report_a["overall"]["exactMatchRate"] == 1.0
    assert report_a["overall"]["meanCer"] == 0.0
    assert report_a["thresholdsMet"] is True
    assert report_a["qualified"] is True
    assert set(report_a["slices"]["ageBand"].keys()) == {"k2", "3-5", "6-8", "9-12"}
    assert set(report_a["slices"]["locale"].keys()) == {"en", "es"}


def test_scorer_flags_low_accuracy_and_unqualified_dry_runs() -> None:
    dataset = generate_dataset.build_dataset()
    empty_preds = {case["id"]: {"text": "", "confidence": 0.1} for case in dataset["cases"]}
    bad_report = score_handwriting_ink.score_predictions(
        dataset,
        empty_preds,
        model_id="owned-handwriting-candidate",
        model_version="1.0.0",
    )
    assert bad_report["overall"]["exactMatchRate"] == 0.0
    assert bad_report["thresholdsMet"] is False
    assert bad_report["qualified"] is False
    assert bad_report["overall"]["deferralRate"] == 1.0

    # Dry runs with default `unqualified-*` model id never claim qualification.
    perfect_preds = {
        case["id"]: {"text": case["expectedText"], "confidence": 0.95}
        for case in dataset["cases"]
    }
    dry_run = score_handwriting_ink.score_predictions(dataset, perfect_preds)
    assert dry_run["thresholdsMet"] is True
    assert dry_run["qualified"] is False
