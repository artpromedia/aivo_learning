"""Consumer helpers for SubjectInstructionalContext (four-area Discovery P04):
the readability level, routing band, prompt block, fingerprint check and
content-free receipt view are all DERIVED from the context — ai-svc computes no
grade. Driven by the shared golden corpus so the derivations track the contract.
"""
from __future__ import annotations

import copy
import json
from pathlib import Path
from typing import Any

import pytest

from ai_svc.services.instructional_context import (
    InstructionalContextError,
    gate_delivery_level,
    parse_context,
    receipt_view,
    render_prompt_block,
    routing_grade_band,
    verify_fingerprint,
)

GOLDEN = json.loads(
    (
        Path(__file__).resolve().parents[3]
        / "packages/aivo-intelligence-contracts/schemas/golden/instructional-context.cases.json"
    ).read_text()
)
BY_ID = {c["id"]: c["context"] for c in GOLDEN["cases"]}


def test_parse_context_absent_is_none() -> None:
    assert parse_context(None) is None


def test_parse_context_valid_returns_bytes_exact_dict() -> None:
    ctx = BY_ID["g7-math-band5"]
    parsed = parse_context(ctx)
    assert parsed == ctx  # unchanged, so the fingerprint stays valid
    assert verify_fingerprint(parsed) is True


def test_parse_context_invalid_raises() -> None:
    with pytest.raises(InstructionalContextError):
        parse_context({"contractVersion": "instructional-context/1"})  # incomplete
    tampered = copy.deepcopy(BY_ID["g7-math-band5"])
    tampered["fingerprint"] = "sha256:" + "0" * 64
    with pytest.raises(InstructionalContextError):
        parse_context(tampered)


def test_gate_targets_reading_demand_then_delivery() -> None:
    # Math band 5, reading demand 4 → the gate uses the stricter reading band.
    assert gate_delivery_level(BY_ID["g7-math-band5"]) == "4"
    # No governed profile: no reading demand, deliver at the enrolled grade.
    assert gate_delivery_level(BY_ID["no-governed-profile"]) == "3"


def test_routing_band_is_the_delivery_band() -> None:
    assert routing_grade_band(BY_ID["g7-math-band5"]) == "5"
    assert routing_grade_band(BY_ID["g7-ela-reading-band4"]) == "4"
    assert routing_grade_band(BY_ID["no-governed-profile"]) == "3"


def test_receipt_view_is_content_free_and_closed() -> None:
    view = receipt_view(BY_ID["g7-math-band5"])
    assert set(view) == {
        "contractVersion",
        "fingerprint",
        "governedProfileRevisionId",
        "subjectCanonical",
        "deliveryBand",
        "deliveryBandSource",
        "readingDemandBand",
        "academicState",
    }
    assert view["deliveryBand"] == "5"
    assert view["academicState"] == "provisional"
    # No SEL supports / strengths leak into the receipt.
    assert "supports" not in json.dumps(view)


def test_prompt_block_math_vs_ela_differ_and_never_lower_objective() -> None:
    math = render_prompt_block(BY_ID["g7-math-band5"])
    reading = render_prompt_block(BY_ID["g7-ela-reading-band4"])
    assert math != reading
    for block in (math, reading):
        assert "never lower" in block.lower()
        assert "Grade 7" in block  # class objective carried as-is
    # The measured bands differ (Math 5 vs reading 4).
    assert "instructional Grade 5" in math
    assert "instructional Grade 4" in reading
    # Reading demand appears explicitly.
    assert "reading level" in math.lower()


def test_prompt_block_not_assessed_subject_says_so() -> None:
    block = render_prompt_block(BY_ID["g7-ela-writing-not-assessed"])
    assert "not assessed" in block.lower()


def test_prompt_block_sel_has_supports_no_grade() -> None:
    block = render_prompt_block(BY_ID["g7-sel-supports"])
    assert "SEL:" in block
    assert "Never assign SEL a grade" in block
    assert "Movement break every 15 minutes" in block
    # SEL context carries no academic grade line.
    assert "Measured social level" not in block


def test_prompt_block_speech_not_assessed_no_grade() -> None:
    block = render_prompt_block(BY_ID["g7-speech-not-assessed"])
    assert "not on the Discovery academic scale" in block
