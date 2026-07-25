"""Regression-signal payload mapping (ADR 0011 Phase 5 fix).

The historic emitter read ``delta``/``previous``/``current`` — keys the
regression evaluator never produced — so every emitted signal was value
0.0 with a "None -> None" summary, and the structured fields
(skillId/nObs/trend/confidence) were dropped entirely. These tests pin the
corrected mapping the recommendation generator consumes.
"""

from brain_svc.routes.brain import build_regression_signals


def _model_regression() -> dict:
    return {
        "skillId": "math.fractions.equivalent",
        "domain": "math",
        "drop": 0.22,
        "previousMastery": 0.81,
        "currentMastery": 0.59,
        "confidence": 0.74,
        "nObs": 7,
        "trend": "declining",
        "correlatedFactors": [],
        "hypothesis": "…",
        "analysisId": "an-1",
    }


def test_maps_drop_into_signal_value_negative():
    [signal] = build_regression_signals([_model_regression()])
    assert signal["source"] == "regression_check"
    assert signal["metric"] == "mastery_signal"
    # Negative — a regression proposes a downward review, and 0.22 clears
    # the generator's 0.15 magnitude bar (the old mapping sent 0.0, which
    # never matched anything).
    assert signal["value"] == -0.22


def test_metadata_carries_every_structured_field():
    [signal] = build_regression_signals([_model_regression()])
    meta = signal["metadata"]
    assert meta["subjectKey"] == "math"
    assert meta["skillId"] == "math.fractions.equivalent"
    assert meta["drop"] == 0.22
    assert meta["previousMastery"] == 0.81
    assert meta["currentMastery"] == 0.59
    assert meta["nObs"] == 7
    assert meta["trend"] == "declining"
    assert meta["confidence"] == 0.74
    assert meta["analysisId"] == "an-1"


def test_summary_renders_real_values_not_none():
    [signal] = build_regression_signals([_model_regression()])
    assert "None" not in signal["summary"]
    assert "0.81" in signal["summary"]
    assert "0.59" in signal["summary"]


def test_legacy_snapshot_shape_still_maps():
    # The legacy snapshot path has no skillId/nObs — mapping degrades
    # gracefully without inventing values.
    legacy = {
        "domain": "reading",
        "drop": 0.18,
        "previousMastery": 0.7,
        "currentMastery": 0.52,
        "correlatedFactors": [],
        "hypothesis": "…",
        "analysisId": "an-2",
    }
    [signal] = build_regression_signals([legacy])
    assert signal["value"] == -0.18
    assert signal["metadata"]["subjectKey"] == "reading"
    assert signal["metadata"]["skillId"] is None
    assert signal["metadata"]["nObs"] is None
    assert signal["metadata"]["trend"] == "declining"
