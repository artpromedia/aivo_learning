"""WS2.2 — Tests ensuring prompt_builder keeps topic aligned to enrolled grade_target
and lists lower-grade bridge skills strictly as on-ramps.
"""
import pytest

from ai_svc.services.prompt_builder import (
    build_content_generation_prompt,
    validate_topic_matches_grade_target,
)


def test_topic_grade_mismatch_raises_when_topic_and_grade_target_disagree():
    with pytest.raises(ValueError, match="topic_grade_mismatch"):
        build_content_generation_prompt(
            subject="math",
            topic="Grade 4 Equivalent Fractions (4.NF.1)",
            grade_target="7",
            delivery_level="4",
            functioning_level="STANDARD",
            brain_context={},
            content_type="LESSON_SHELL",
        )


def test_target_objective_grade_mismatch_raises():
    with pytest.raises(ValueError, match="topic_grade_mismatch"):
        validate_topic_matches_grade_target(
            topic="Unit rates and ratios",
            grade_target="7",
            target_objective={"title": "Equivalent fractions", "gradeBand": "4"},
        )


def test_enrolled_grade_topic_with_lower_grade_bridge_on_ramps_succeeds():
    system_prompt, user_prompt = build_content_generation_prompt(
        subject="math",
        topic="ignored fallback topic",
        grade_target="7",
        delivery_level="4",
        functioning_level="STANDARD",
        brain_context={"active_accommodations": ["read_aloud", "extended_time"]},
        content_type="LESSON_SHELL",
        target_objective={
            "skillId": "math-g7-rp-1",
            "title": "Compute unit rates associated with ratios of fractions",
            "gradeBand": "7",
            "standardCode": "7.RP.A.1",
        },
        bridge_skills=[
            {
                "skillId": "math-g4-nf-1",
                "title": "Recognize and generate equivalent fractions",
                "gradeBand": "4",
                "standardCode": "4.NF.A.1",
            },
            {
                "skillId": "math-g6-rp-1",
                "title": "Understand ratio concepts and ratio language",
                "gradeBand": "6",
                "standardCode": "6.RP.A.1",
            },
        ],
    )

    assert "Aligned to 7 grade objectives" in system_prompt
    assert "Delivered at 4 comprehension level" in system_prompt
    assert "Compute unit rates associated with ratios of fractions (7.RP.A.1)" in user_prompt
    assert "Prerequisite bridge on-ramps" in user_prompt
    assert "Recognize and generate equivalent fractions (4.NF.A.1) [grade 4]" in user_prompt
    assert "NEVER replace the grade-target objective with a lower-grade skill" in user_prompt
