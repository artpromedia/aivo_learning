"""Grade anchoring for homework adaptation (adaptive-learning E2E Sprint 2,
extended for four-area Discovery P04).

Legacy path (no instructional context): the adapter anchors to the learner's
baseline-derived delivery_level, falls back to the enrolled grade_band, and
NEVER substitutes a hardcoded grade ("THIRD" was the old silent default) when
the alignment is empty.

P04 path (instructional context present): the SUBJECT-specific delivery band
wins over the aggregate delivery_level (B6), the reading demand is carried, the
class objective is preserved, and the adaptation records content-free provenance.
"""

import json
from pathlib import Path
from unittest.mock import AsyncMock, patch

import pytest
from fastapi import HTTPException

from ai_svc.routes.homework import AdaptRequest, adapt_homework_route
from ai_svc.vision.homework_adapter import _SUPPORT_COMMUNICATION_MODES, adapt_homework

_PROBLEMS = [{"number": 1, "problem_text": "What is 3/4 + 1/8?"}]

_LLM_RESPONSE = {
    "content": (
        '{"problems": [{"number": 1, "original": "What is 3/4 + 1/8?", '
        '"adapted": "adapted", "scaffolding": "", "accommodation_notes": "", '
        '"visual_supports": [], "choices": [], "parent_guide": ""}], '
        '"parent_guide": "", "estimated_minutes": 10}'
    )
}


def _brain_context(alignment: dict | None) -> dict:
    return {
        "tenant_id": "tenant-hw-test",
        "functioning_level_profile": {"level": "STANDARD"},
        "disability_signals": {"communication_mode": "verbal"},
        "curriculum_alignment": alignment,
        "active_accommodations": [],
    }


async def _run_and_capture_prompt(alignment: dict | None, instructional_context: dict | None = None) -> str:
    with patch(
        "ai_svc.vision.homework_adapter.generate_completion",
        new=AsyncMock(return_value=_LLM_RESPONSE),
    ) as mock_gen:
        await adapt_homework(
            _PROBLEMS,
            _brain_context(alignment),
            subject="math",
            instructional_context=instructional_context,
        )
        return mock_gen.call_args.kwargs["user_prompt"]


async def _run_and_capture_result(alignment: dict | None, instructional_context: dict | None = None):
    with patch(
        "ai_svc.vision.homework_adapter.generate_completion",
        new=AsyncMock(return_value=_LLM_RESPONSE),
    ):
        return await adapt_homework(
            _PROBLEMS,
            _brain_context(alignment),
            subject="math",
            instructional_context=instructional_context,
        )


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("support_context", "expected", "discarded"),
    [
        (None, "death and grief", "food and eating"),
        ({"content_exclusions": ["food_and_eating", "UNVALIDATED_TOPIC"]}, "food and eating", "death and grief"),
        ({"content_exclusions": []}, None, "death and grief"),
    ],
)
async def test_homework_adapt_resolves_topic_exclusions_for_the_system_prompt(
    support_context, expected, discarded
):
    brain = _brain_context({"grade_band": "5"})
    brain["support_context"] = {"content_exclusions": ["death_and_grief", "UNVALIDATED_TOPIC"]}
    with patch(
        "ai_svc.vision.homework_adapter.generate_completion",
        new=AsyncMock(return_value=_LLM_RESPONSE),
    ) as mock_gen:
        await adapt_homework_route(AdaptRequest(
            extracted_problems=_PROBLEMS,
            brain_context=brain,
            support_context=support_context,
        ))

    system_prompt = mock_gen.call_args.kwargs["system_prompt"]
    if expected:
        assert "## Learner content exclusions" in system_prompt
        assert expected in system_prompt
    else:
        assert "## Learner content exclusions" not in system_prompt
    assert discarded not in system_prompt
    assert "UNVALIDATED_TOPIC" not in system_prompt


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("source", "adapted"),
    [
        ("What is 3/4 + 1/8?", "At lunch, what is 3/4 + 1/8?"),
        ("At lunch, what is 3/4 + 1/8?", None),
    ],
)
async def test_homework_adapt_refuses_excluded_model_output_and_original_fallback(source, adapted):
    candidate = (
        {"adapted_problems": [{"problem_number": 1, "original": source, "adapted": adapted}]}
        if adapted
        else {}
    )
    with patch(
        "ai_svc.vision.homework_adapter.generate_completion",
        new=AsyncMock(return_value={"content": json.dumps(candidate)}),
    ) as mock_gen, pytest.raises(HTTPException) as refused:
        await adapt_homework_route(
            AdaptRequest(
                extracted_problems=[{"number": 1, "problem_text": source}],
                brain_context=_brain_context({"grade_band": "5"}),
                support_context={"content_exclusions": ["food_and_eating"]},
            )
        )

    assert refused.value.status_code == 503
    assert refused.value.detail["error"]["code"] == "generation_support_denied"
    assert refused.value.detail["error"]["reasonCodes"] == ["content_exclusions"]
    assert "At lunch" not in str(refused.value.detail)
    assert "Governed presentation requirements" in mock_gen.call_args.kwargs["system_prompt"]
    assert mock_gen.await_count == 1


# --------------------------------------------------------------------------- #
# Legacy path (no instructional context) — behaviour preserved.
# --------------------------------------------------------------------------- #

@pytest.mark.asyncio
async def test_prefers_baseline_delivery_level():
    prompt = await _run_and_capture_prompt(
        {"grade_band": "5", "delivery_level": "3", "delivery_level_source": "baseline_theta"}
    )
    assert "Delivery Level (adapt the presentation to this): 3" in prompt


@pytest.mark.asyncio
async def test_falls_back_to_enrolled_grade_band():
    prompt = await _run_and_capture_prompt({"grade_band": "5"})
    assert "Delivery Level (adapt the presentation to this): 5" in prompt


@pytest.mark.asyncio
async def test_empty_alignment_never_defaults_to_a_grade():
    prompt = await _run_and_capture_prompt({})
    assert "THIRD" not in prompt
    assert "not specified" in prompt


@pytest.mark.asyncio
async def test_missing_alignment_key_never_defaults_to_a_grade():
    prompt = await _run_and_capture_prompt(None)
    assert "THIRD" not in prompt
    assert "not specified" in prompt


def test_homework_communication_modes_match_shared_contract():
    fixture = Path(__file__).resolve().parents[3] / (
        "packages/aivo-intelligence-contracts/fixtures/learner-support-parity.json"
    )
    vocabularies = json.loads(fixture.read_text(encoding="utf-8"))["vocabularies"]
    assert _SUPPORT_COMMUNICATION_MODES == set(vocabularies["communicationModes"])


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("support_context", "brain_context", "expected"),
    [
        (
            {"communication_modes": ["aac_symbols", "typing", "aac_symbols"]},
            {"access_settings": {"communication_mode": "verbal"}},
            "aac_symbols, typing",
        ),
        (
            None,
            {
                "support_context": {"communication_modes": ["sign"]},
                "disability_signals": {"communication_mode": "verbal"},
            },
            "sign",
        ),
        (
            None,
            {
                "disability_signals": {
                    "communication_mode": "non_verbal",
                    "communication_needs": "aac_device",
                },
            },
            "non_verbal",
        ),
        (
            {"communication_modes": ["Untrusted learner text", "unsupported_code"]},
            {"disability_signals": {"communication_mode": "unrecognized", "communication_needs": "aac_device"}},
            "aac_device",
        ),
        (
            None,
            {
                "access_settings": {"communication_mode": "limited_verbal"},
                "disability_signals": {"communication_mode": "non_verbal"},
            },
            "limited_verbal",
        ),
    ],
)
async def test_homework_adapt_passes_communication_modes_to_the_prompt(
    support_context, brain_context, expected
):
    with patch(
        "ai_svc.vision.homework_adapter.generate_completion",
        new=AsyncMock(return_value=_LLM_RESPONSE),
    ) as mock_gen:
        await adapt_homework_route(
            AdaptRequest(
                extracted_problems=_PROBLEMS,
                tenant_id="tenant-hw-test",
                brain_context=brain_context,
                support_context=support_context,
            )
        )

    prompt = mock_gen.call_args.kwargs["user_prompt"]
    assert f"Communication Mode: {expected}\n" in prompt
    assert "Untrusted learner text" not in prompt
    assert "unsupported_code" not in prompt


# --------------------------------------------------------------------------- #
# P04 path — the subject band wins over the aggregate (B6).
# --------------------------------------------------------------------------- #

_MATH_CONTEXT = {
    "operational": {
        "deliveryBand": "4",  # this subject's own band
        "deliveryBandSource": "subject_placement",
        "readingDemandBand": "3",
        "languageComplexity": "4",
        "policyVersion": "delivery-policy/1",
    },
    "classObjective": {"enrolledGrade": "7", "targetCurriculumGrade": "7", "curriculumFramework": "AIVO"},
    "fingerprint": "sha256:" + "a" * 64,
}


@pytest.mark.asyncio
async def test_subject_band_wins_over_aggregate_delivery_level():
    # Aggregate delivery_level 6, but the subject's band is 4 → 4 is used.
    prompt = await _run_and_capture_prompt(
        {"grade_band": "7", "delivery_level": "6"}, instructional_context=_MATH_CONTEXT
    )
    assert "Delivery Level (adapt the presentation to this): 4" in prompt
    assert "Delivery Level (adapt the presentation to this): 6" not in prompt


@pytest.mark.asyncio
async def test_reading_demand_and_objective_preserved():
    prompt = await _run_and_capture_prompt(
        {"grade_band": "7", "delivery_level": "6"}, instructional_context=_MATH_CONTEXT
    )
    assert "Reading Demand (keep ALL wording at or below this reading level): 3" in prompt
    assert "Grade 7 objective." in prompt  # class objective preserved, never lowered


@pytest.mark.asyncio
async def test_provenance_recorded_in_result():
    result = await _run_and_capture_result(
        {"grade_band": "7", "delivery_level": "6"}, instructional_context=_MATH_CONTEXT
    )
    d = result.to_dict()
    assert d["instructional_context_fingerprint"] == _MATH_CONTEXT["fingerprint"]
    assert d["delivery_band"] == "4"
    assert d["delivery_band_source"] == "subject_placement"
    assert d["reading_demand_band"] == "3"
