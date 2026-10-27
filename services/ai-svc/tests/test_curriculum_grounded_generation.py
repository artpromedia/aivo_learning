"""GEN-ED Curriculum Alignment (Phase 7) — curriculum-grounded lesson generation.

Two regression modes are pinned here:
1. ContentRequest must DECLARE curriculum_context — pydantic silently drops
   undeclared fields, which would sever the published curriculum from the
   prompt with no error anywhere.
2. build_content_generation_prompt must render the grounding block: objective
   texts verbatim as the lesson's target, only catalogue-validated standard
   codes, and the instruction to never invent standards.
3. The block names its source only as the resolver's sourceStatus states it:
   "published curriculum" for a published version, "standards catalogue" for
   a catalogue-backed target (a jurisdictional source, a BX08 break preview),
   no source otherwise.
"""

import pytest

from ai_svc.routes.generate import ContentRequest, _district_location
from ai_svc.services.prompt_builder import build_content_generation_prompt

BASE_CONTENT_PAYLOAD = {
    "subject": "Math",
    "topic": "Comparing fractions",
    "grade_target": "4",
    "delivery_level": "2",
}

OBJECTIVE_TEXT = "Compare two fractions with different numerators and denominators"

CURRICULUM_CONTEXT = {
    "curriculumSource": "school_curriculum",
    "sourceStatus": "published",
    "activeUnit": "Fractions & Decimals",
    "activeUnitId": "22222222-2222-2222-2222-222222222222",
    "curriculumVersionId": "11111111-1111-1111-1111-111111111111",
    "objectives": [
        {
            "id": "33333333-3333-3333-3333-333333333333",
            "text": OBJECTIVE_TEXT,
            "standardCodes": ["4.NF.A.1", "4.NF.A.2"],
        }
    ],
    "standards": ["4.NF.A.1", "4.NF.A.2"],
    "course": "Grade 4 Mathematics",
    "fallbackUsed": False,
    "degradationReason": None,
}


class TestContentRequestCurriculumContext:
    def test_curriculum_context_is_kept_not_dropped(self):
        req = ContentRequest(**BASE_CONTENT_PAYLOAD, curriculum_context=CURRICULUM_CONTEXT)
        assert req.curriculum_context == CURRICULUM_CONTEXT
        assert req.curriculum_context["objectives"][0]["text"] == OBJECTIVE_TEXT

    def test_default_is_none(self):
        req = ContentRequest(**BASE_CONTENT_PAYLOAD)
        assert req.curriculum_context is None


class TestCurriculumGroundingBlock:
    def _prompts(self, curriculum_context):
        return build_content_generation_prompt(
            subject="Math",
            topic="Comparing fractions",
            grade_target="4",
            delivery_level="2",
            functioning_level="STANDARD",
            brain_context={},
            content_type="LESSON",
            curriculum_context=curriculum_context,
        )

    def test_objective_text_appears_verbatim(self):
        system_prompt, _ = self._prompts(CURRICULUM_CONTEXT)
        assert OBJECTIVE_TEXT in system_prompt

    def test_block_carries_course_unit_and_validated_standards(self):
        system_prompt, _ = self._prompts(CURRICULUM_CONTEXT)
        assert "Curriculum Grounding" in system_prompt
        assert "Grade 4 Mathematics" in system_prompt
        assert "Fractions & Decimals" in system_prompt
        assert "4.NF.A.1" in system_prompt
        assert "school_curriculum" in system_prompt

    def test_model_is_told_to_teach_the_objective_and_never_invent_standards(self):
        system_prompt, _ = self._prompts(CURRICULUM_CONTEXT)
        assert "Teach THE objective" in system_prompt
        assert "NEVER invent" in system_prompt

    def test_absent_context_renders_no_block(self):
        system_prompt, _ = self._prompts(None)
        assert "Curriculum Grounding" not in system_prompt

    def test_empty_context_renders_no_block(self):
        system_prompt, _ = self._prompts({})
        assert "Curriculum Grounding" not in system_prompt

    def test_degraded_grounding_is_flagged(self):
        degraded = {
            **CURRICULUM_CONTEXT,
            "objectives": [],
            "standards": [],
            "fallbackUsed": True,
            "degradationReason": "standards_validation_unavailable",
        }
        system_prompt, _ = self._prompts(degraded)
        assert "Grounding is degraded" in system_prompt
        assert "standards_validation_unavailable" in system_prompt


class TestCurriculumGroundingSourceWording:
    """The model is never told a target is the published curriculum unless
    the resolver's sourceStatus says so."""

    def _system_prompt(self, curriculum_context):
        system_prompt, _ = build_content_generation_prompt(
            subject="Math",
            topic="Comparing fractions",
            grade_target="4",
            delivery_level="2",
            functioning_level="STANDARD",
            brain_context={},
            content_type="LESSON",
            curriculum_context=curriculum_context,
        )
        return system_prompt

    def test_published_status_keeps_the_published_wording(self):
        system_prompt = self._system_prompt(CURRICULUM_CONTEXT)
        assert "## Curriculum Grounding (published curriculum — the lesson's target)" in (
            system_prompt
        )
        assert (
            "- Target objectives (verbatim from the published curriculum — "
            "this lesson exists to teach THESE):"
        ) in system_prompt

    def test_standards_catalogue_is_never_called_the_published_curriculum(self):
        # A jurisdictional source and a BX08 skill-graph break preview both
        # arrive as standards_catalogue (brain-svc curriculum_resolver).
        catalogue = {
            **CURRICULUM_CONTEXT,
            "curriculumSource": "jurisdictional_curriculum",
            "sourceStatus": "standards_catalogue",
            "curriculumVersionId": None,
        }
        system_prompt = self._system_prompt(catalogue)
        assert "published" not in system_prompt.lower()
        assert "## Curriculum Grounding (standards catalogue — the lesson's target)" in (
            system_prompt
        )
        assert "Target objectives (verbatim from the standards catalogue" in system_prompt
        assert OBJECTIVE_TEXT in system_prompt
        assert "4.NF.A.1" in system_prompt

    @pytest.mark.parametrize(
        "status", [None, "", "fallback", "parent_selected", "legacy_active_upload", "Published"]
    )
    def test_other_or_missing_status_names_no_source(self, status):
        ctx = {**CURRICULUM_CONTEXT, "sourceStatus": status}
        system_prompt = self._system_prompt(ctx)
        assert "published curriculum" not in system_prompt
        assert "standards catalogue" not in system_prompt
        assert "## Curriculum Grounding (the lesson's target)" in system_prompt
        assert "- Target objectives (quoted verbatim — this lesson exists to teach THESE):" in (
            system_prompt
        )
        assert OBJECTIVE_TEXT in system_prompt


class TestDistrictLocation:
    """Intl fix: baseline/discovery grounding must pass the learner's
    country/region (already carried by the district context) so non-US
    learners resolve against their own framework, never US/CCSS."""

    def test_extracts_country_and_region(self):
        assert _district_location({"country": "GB", "region": "England"}) == ("GB", "England")

    def test_none_and_blank_are_normalised(self):
        assert _district_location(None) == (None, None)
        assert _district_location({}) == (None, None)
        assert _district_location({"country": "  ", "region": ""}) == (None, None)

