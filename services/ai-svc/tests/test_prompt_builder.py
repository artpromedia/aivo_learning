"""Tests for the AIVO tutor prompt builder.

Run with: pytest services/ai-svc/tests/test_prompt_builder.py -v
"""
import json
from pathlib import Path

import pytest

from ai_svc.prompts.tutor_personas import EARLY_COMMUNICATION_STAGES, TUTOR_PERSONAS
from ai_svc.services.content_exclusions import (
    _CONTENT_TOPIC_LABELS,
    build_content_exclusions_block,
    content_exclusion_instruction,
)
from ai_svc.services.prompt_builder import (
    _build_sensory_instructions,
    _locale_from_language_profile,
    _resolve_locale,
    build_content_generation_prompt,
    build_tutor_system_prompt,
)


# ---------------------------------------------------------------------------
# Functioning-level adaptations are reflected in the prompt
# ---------------------------------------------------------------------------
class TestFunctioningLevelAdaptations:
    def test_standard_uses_socratic_method(self):
        prompt = build_tutor_system_prompt("ADDON_TUTOR_MATH", {}, "STANDARD")
        assert "Socratic" in prompt or "socratic" in prompt.lower()

    def test_standard_session_length_15_to_20(self):
        prompt = build_tutor_system_prompt("ADDON_TUTOR_MATH", {}, "STANDARD")
        assert "15-20" in prompt

    def test_supported_does_not_imply_simpler_language(self):
        prompt = build_tutor_system_prompt("ADDON_TUTOR_MATH", {}, "SUPPORTED")
        assert "Socratic" in prompt
        assert "Simpler language" not in prompt

    def test_speech_optional_does_not_imply_picture_only_choices(self):
        context = {"support_context": {"speech_optional": True}}
        prompt = build_tutor_system_prompt("ADDON_TUTOR_MATH", context, "LOW_VERBAL")
        assert "Accept AAC or typed responses" in prompt
        assert "2-choice" not in prompt

    def test_non_verbal_uses_direct_access_by_default(self):
        context = {"support_context": {"speech_optional": True}}
        prompt = build_tutor_system_prompt("ADDON_TUTOR_MATH", context, "NON_VERBAL")
        assert "Interaction Mode: direct_access" in prompt
        assert "partner_assisted" not in prompt

    def test_early_learning_stage_generates_learner_activity_and_adult_guide(self):
        context = {"support_context": {"early_learning_stage": "intentional"}}
        prompt = build_tutor_system_prompt("ADDON_TUTOR_MATH", context, "PRE_SYMBOLIC")
        assert "learner-facing early-learning activity" in prompt
        assert "short adult facilitation guide" in prompt

    def test_unknown_functioning_level_falls_back_to_standard(self):
        prompt = build_tutor_system_prompt("ADDON_TUTOR_MATH", {}, "UNKNOWN_LEVEL")
        # Should not crash and should default to STANDARD style
        assert "STANDARD" not in prompt or "Socratic" in prompt or "15-20" in prompt


def test_legacy_functioning_level_does_not_change_either_prompt():
    context = {"support_context": {"speech_optional": True}}
    standard_tutor = build_tutor_system_prompt("ADDON_TUTOR_MATH", context, "STANDARD")
    non_verbal_tutor = build_tutor_system_prompt("ADDON_TUTOR_MATH", context, "NON_VERBAL")
    standard_lesson = build_content_generation_prompt(
        "Math", "Comparing numbers", "4", "4", "STANDARD", context
    )
    non_verbal_lesson = build_content_generation_prompt(
        "Math", "Comparing numbers", "4", "4", "NON_VERBAL", context
    )

    assert standard_tutor == non_verbal_tutor
    assert standard_lesson == non_verbal_lesson
    assert "functioning level" not in non_verbal_tutor.lower()
    assert "functioning level" not in non_verbal_lesson[0].lower()
    assert "functioning level" not in non_verbal_lesson[1].lower()


@pytest.fixture
def learner_support_parity():
    parity_path = (
        Path(__file__).resolve().parents[3]
        / "packages/aivo-intelligence-contracts/fixtures/learner-support-parity.json"
    )
    return json.loads(parity_path.read_text())


@pytest.fixture
def support_contexts(learner_support_parity):
    return {
        case["name"]: case["expected"]["supportContext"]
        for case in learner_support_parity["cases"]
    }


def test_early_communication_stages_match_shared_fixture(learner_support_parity):
    assert set(
        learner_support_parity["vocabularies"]["earlyCommunicationStages"]
    ) == EARLY_COMMUNICATION_STAGES


def test_content_exclusions_match_the_shared_topic_codes_and_fit_studio_support(learner_support_parity):
    codes = learner_support_parity["vocabularies"]["contentTopics"]
    assert set(_CONTENT_TOPIC_LABELS) == set(codes)
    instruction = content_exclusion_instruction({"content_exclusions": codes})
    assert len(instruction) <= 260
    assert all(label in instruction for label in _CONTENT_TOPIC_LABELS.values())


@pytest.mark.parametrize("context", [None, [], {}, {"content_exclusions": "violence"}, {"content_exclusions": ["unknown"]}])
def test_unrecognized_exclusion_context_does_not_add_a_prompt_block(context):
    assert build_content_exclusions_block(context) == ""


@pytest.mark.parametrize("functioning_level", ["NON_VERBAL", "PRE_SYMBOLIC"])
def test_grade_level_aac_learner_stays_on_grade_level(support_contexts, functioning_level):
    context = {
        "support_context": support_contexts["maya/math"],
        "access_plan": {
            "readingDemand": "K",
            "choiceCount": 2,
            "responseMode": "partner_assisted",
        },
    }
    tutor_prompt = build_tutor_system_prompt("ADDON_TUTOR_MATH", context, functioning_level)
    lesson_prompt, _ = build_content_generation_prompt(
        "Math", "Comparing numbers", "4", "4", functioning_level, context
    )
    for prompt in (tutor_prompt, lesson_prompt):
        assert "grade-appropriate stems" in prompt
        assert "Accept AAC or typed responses" in prompt
        assert "more than 6 choices" in prompt
        assert "more than 2 choices" not in prompt
        assert "'K' reading band" not in prompt
        assert "partner_assisted" not in prompt
        assert "short adult facilitation guide" not in prompt


def test_partner_assistance_requires_explicit_access(support_contexts):
    context = {"support_context": support_contexts["ben/math"]}
    prompt = build_tutor_system_prompt("ADDON_TUTOR_MATH", context, "NON_VERBAL")
    assert "Interaction Mode: partner_assisted" in prompt
    assert "relays the learner's own selection" in prompt


def test_older_early_learner_gets_direct_activity_and_adult_guide(support_contexts):
    context = {"support_context": support_contexts["tomi/math"]}
    tutor_prompt = build_tutor_system_prompt("ADDON_TUTOR_MATH", context, "STANDARD")
    lesson_prompt, _ = build_content_generation_prompt(
        "Math", "Cause and effect", "9", "9", "STANDARD", context
    )
    for prompt in (tutor_prompt, lesson_prompt):
        assert "learner-facing early-learning activity" in prompt
        assert "age-respectful activity" in prompt
        assert "short adult facilitation guide" in prompt
        assert "without requiring reading" in prompt


@pytest.mark.parametrize("invalid_stage", ["invented-stage", 2, ["intentional"]])
def test_invalid_stage_cannot_replace_grade_level_instruction(support_contexts, invalid_stage):
    context = {"support_context": {
        **support_contexts["maya/math"], "early_learning_stage": invalid_stage,
    }}
    prompt = build_tutor_system_prompt("ADDON_TUTOR_MATH", context, "PRE_SYMBOLIC")
    assert "grade-appropriate stems" in prompt
    assert "learner-facing early-learning activity" not in prompt


# ---------------------------------------------------------------------------
# Tutor persona is included
# ---------------------------------------------------------------------------
class TestPersonaIncluded:
    @pytest.mark.parametrize("sku", list(TUTOR_PERSONAS.keys()))
    def test_persona_system_prompt_appears(self, sku):
        prompt = build_tutor_system_prompt(sku, {}, "STANDARD")
        persona = TUTOR_PERSONAS[sku]
        # At least the tutor name should appear
        assert persona["name"] in prompt

    def test_unknown_sku_falls_back_to_default_persona(self):
        prompt = build_tutor_system_prompt("ADDON_TUTOR_NONEXISTENT", {}, "STANDARD")
        assert "helpful AI tutor" in prompt or "tutor" in prompt.lower()


# ---------------------------------------------------------------------------
# Accommodation injection
# ---------------------------------------------------------------------------
class TestAccommodationInjection:
    def test_text_to_speech_appears_in_prompt(self):
        ctx = {"active_accommodations": ["text_to_speech", "extended_time"]}
        prompt = build_tutor_system_prompt("ADDON_TUTOR_MATH", ctx, "STANDARD")
        assert "text_to_speech" in prompt
        assert "extended_time" in prompt

    def test_no_accommodations_section_when_empty(self):
        ctx = {"active_accommodations": []}
        prompt = build_tutor_system_prompt("ADDON_TUTOR_MATH", ctx, "STANDARD")
        assert "Active Accommodations" not in prompt

    def test_picture_supports_appears(self):
        ctx = {"active_accommodations": ["picture_supports", "reduced_text"]}
        prompt = build_tutor_system_prompt("ADDON_TUTOR_MATH", ctx, "LOW_VERBAL")
        assert "picture_supports" in prompt


# ---------------------------------------------------------------------------
# IEP goal injection
# ---------------------------------------------------------------------------
class TestIepGoalInjection:
    def test_iep_goals_appear_in_prompt(self):
        ctx = {
            "iep_profile": {
                "goals": [
                    "Increase reading fluency to 90 wpm",
                    "Solve 2-step word problems with 80% accuracy",
                ]
            }
        }
        prompt = build_tutor_system_prompt("ADDON_TUTOR_ELA", ctx, "STANDARD")
        assert "IEP Goals" in prompt
        assert "reading fluency" in prompt
        assert "2-step word problems" in prompt

    def test_iep_goals_capped_at_5(self):
        goals = [f"Goal #{i}" for i in range(10)]
        ctx = {"iep_profile": {"goals": goals}}
        prompt = build_tutor_system_prompt("ADDON_TUTOR_ELA", ctx, "STANDARD")
        # Only first 5 should appear
        assert "Goal #0" in prompt
        assert "Goal #4" in prompt
        assert "Goal #5" not in prompt

    def test_no_iep_section_when_no_goals(self):
        ctx = {"iep_profile": {}}
        prompt = build_tutor_system_prompt("ADDON_TUTOR_ELA", ctx, "STANDARD")
        assert "IEP Goals" not in prompt


# ---------------------------------------------------------------------------
# Sensory profile injection
# ---------------------------------------------------------------------------
class TestSensoryProfileInjection:
    def test_visual_hyper_includes_muted_colors(self):
        ctx = {"sensory_profile": {"visual": "hyper"}}
        prompt = build_tutor_system_prompt("ADDON_TUTOR_MATH", ctx, "STANDARD")
        assert "muted colors" in prompt
        assert "minimal animations" in prompt

    def test_visual_hypo_increases_stimulation(self):
        ctx = {"sensory_profile": {"visual": "hypo"}}
        prompt = build_tutor_system_prompt("ADDON_TUTOR_MATH", ctx, "STANDARD")
        assert "bright colors" in prompt or "bold text" in prompt

    def test_auditory_hyper_minimizes_audio(self):
        ctx = {"sensory_profile": {"auditory": "hyper"}}
        prompt = build_tutor_system_prompt("ADDON_TUTOR_MATH", ctx, "STANDARD")
        assert "soft tones" in prompt or "text alternatives" in prompt

    def test_tactile_hyper_minimizes_haptic(self):
        ctx = {"sensory_profile": {"tactile": "hyper"}}
        prompt = build_tutor_system_prompt("ADDON_TUTOR_MATH", ctx, "STANDARD")
        assert "haptic" in prompt.lower() or "touch" in prompt.lower()

    def test_typical_sensory_no_adjustments_section(self):
        ctx = {"sensory_profile": {"visual": "typical", "auditory": "typical", "tactile": "typical"}}
        prompt = build_tutor_system_prompt("ADDON_TUTOR_MATH", ctx, "STANDARD")
        assert "Sensory Adjustments" not in prompt


# ---------------------------------------------------------------------------
# Curriculum alignment injection
# ---------------------------------------------------------------------------
class TestCurriculumAlignment:
    def test_ccss_framework_referenced(self):
        ctx = {"curriculum_alignment": {"framework": "CCSS"}}
        prompt = build_tutor_system_prompt("ADDON_TUTOR_MATH", ctx, "STANDARD")
        assert "CCSS" in prompt

    def test_ngss_framework_referenced(self):
        ctx = {"curriculum_alignment": {"framework": "NGSS"}}
        prompt = build_tutor_system_prompt("ADDON_TUTOR_SCIENCE", ctx, "STANDARD")
        assert "NGSS" in prompt

    def test_no_framework_no_section(self):
        ctx = {"curriculum_alignment": {}}
        prompt = build_tutor_system_prompt("ADDON_TUTOR_MATH", ctx, "STANDARD")
        assert "Curriculum Alignment" not in prompt


# ---------------------------------------------------------------------------
# Agentic domain guidance contract
# ---------------------------------------------------------------------------
class TestAgenticDomainGuidance:
    def test_domain_scope_and_review_boundary_appear(self):
        ctx = {
            "tutor_domain": {
                "subjects": ["math"],
                "gradeBands": ["PRE_K", "K", "1", "12"],
                "skillGraphRefs": ["prek-math-foundations", "ccss-math-k"],
                "coverageMatrix": {"PRE_K": "scaffold", "K": "authored"},
            }
        }
        prompt = build_tutor_system_prompt("ADDON_TUTOR_MATH", ctx, "STANDARD")
        assert "Agentic Domain Guidance Contract" in prompt
        assert "PRE_K" in prompt
        assert "prek-math-foundations" in prompt
        assert "must not be represented as formal mastery evidence" in prompt


# ---------------------------------------------------------------------------
# Mastery injection
# ---------------------------------------------------------------------------
class TestMasteryInjection:
    def test_subject_mastery_appears(self):
        # Subject for ADDON_TUTOR_MATH is "Mathematics", filter is substring match
        ctx = {"mastery_levels": {"mathematics_algebra": 0.7, "mathematics_geometry": 0.5}}
        prompt = build_tutor_system_prompt("ADDON_TUTOR_MATH", ctx, "STANDARD")
        assert "Current Mastery" in prompt
        assert "mathematics_algebra" in prompt or "0.7" in prompt

    def test_unrelated_mastery_filtered_out(self):
        ctx = {"mastery_levels": {"history_world_war": 0.9}}
        prompt = build_tutor_system_prompt("ADDON_TUTOR_MATH", ctx, "STANDARD")
        # Math tutor should not display unrelated mastery
        assert "Current Mastery" not in prompt


# ---------------------------------------------------------------------------
# Content generation prompt builder
# ---------------------------------------------------------------------------
class TestContentGenerationPrompt:
    def test_lesson_includes_json_template(self):
        _sys_p, user_p = build_content_generation_prompt(
            subject="Math",
            topic="Fractions",
            grade_target="3rd",
            delivery_level="THIRD",
            functioning_level="STANDARD",
            brain_context={},
            content_type="LESSON",
        )
        assert "objective" in user_p
        assert "vocabulary" in user_p

    def test_practice_includes_problems_template(self):
        _sys_p, user_p = build_content_generation_prompt(
            subject="Math", topic="Addition", grade_target="K",
            delivery_level="KINDERGARTEN", functioning_level="STANDARD",
            brain_context={}, content_type="PRACTICE",
        )
        assert "problems" in user_p
        assert "difficulty" in user_p

    def test_safety_clause_always_present(self):
        sys_p, _ = build_content_generation_prompt(
            subject="Science", topic="Stars", grade_target="2nd",
            delivery_level="SECOND", functioning_level="STANDARD",
            brain_context={}, content_type="LESSON",
        )
        assert "safe" in sys_p.lower()
        assert "violent" in sys_p.lower() or "inappropriate" in sys_p.lower()

    def test_accommodations_appear_in_user_prompt(self):
        _, user_p = build_content_generation_prompt(
            subject="Math", topic="Numbers", grade_target="K",
            delivery_level="KINDERGARTEN", functioning_level="STANDARD",
            brain_context={"active_accommodations": ["text_to_speech"]},
            content_type="LESSON",
        )
        assert "text_to_speech" in user_p

    def test_no_scaffolding_by_default(self):
        sys_p, _ = build_content_generation_prompt(
            subject="Math", topic="Fractions", grade_target="4",
            delivery_level="2", functioning_level="STANDARD",
            brain_context={}, content_type="LESSON",
        )
        assert "Scaffolding Mode" not in sys_p
        assert "Mastery Trend" not in sys_p

    def test_repeated_attempts_add_scaffolding_to_system_prompt(self):
        sys_p, _ = build_content_generation_prompt(
            subject="Math", topic="Fractions", grade_target="4",
            delivery_level="2", functioning_level="STANDARD",
            brain_context={}, content_type="LESSON",
            attempts_on_current_topic=5,
        )
        assert "Scaffolding Mode (Heavy)" in sys_p

    def test_declining_trend_adds_consolidation_guidance(self):
        sys_p, _ = build_content_generation_prompt(
            subject="Reading", topic="Main idea", grade_target="4",
            delivery_level="2", functioning_level="STANDARD",
            brain_context={}, content_type="LESSON",
            mastery_trend="declining",
        )
        assert "Mastery Trend: Declining" in sys_p

    def test_stable_low_mastery_switches_teaching_approach(self):
        sys_p, _ = build_content_generation_prompt(
            subject="Reading", topic="Main idea", grade_target="4",
            delivery_level="2", functioning_level="STANDARD",
            brain_context={}, content_type="LESSON",
            mastery_trend="stable", current_mastery=0.2,
        )
        assert "Stable at Low Level" in sys_p


# ---------------------------------------------------------------------------
# Sensory instructions builder (unit)
# ---------------------------------------------------------------------------
class TestSensoryInstructions:
    def test_empty_profile_returns_empty_string(self):
        assert _build_sensory_instructions({}) == ""

    def test_typical_returns_empty_string(self):
        assert _build_sensory_instructions(
            {"visual": "typical", "auditory": "typical", "tactile": "typical"}
        ) == ""


# ---------------------------------------------------------------------------
# Scaffolding & remediation modifiers (Sprint 4.4)
# ---------------------------------------------------------------------------
class TestScaffoldingAndRemediation:
    def test_first_attempt_has_no_scaffolding(self):
        prompt = build_tutor_system_prompt(
            "ADDON_TUTOR_MATH", {}, "STANDARD",
            attempts_on_current_topic=1, mastery_trend="stable",
        )
        assert "Scaffolding Mode" not in prompt

    def test_two_attempts_still_no_scaffolding(self):
        prompt = build_tutor_system_prompt(
            "ADDON_TUTOR_MATH", {}, "STANDARD",
            attempts_on_current_topic=2, mastery_trend="stable",
        )
        assert "Scaffolding Mode" not in prompt

    def test_three_attempts_triggers_light_scaffolding(self):
        prompt = build_tutor_system_prompt(
            "ADDON_TUTOR_MATH", {}, "STANDARD",
            attempts_on_current_topic=3, mastery_trend="stable",
        )
        assert "Scaffolding Mode (Light)" in prompt
        assert "smaller steps" in prompt
        assert "concrete examples before" in prompt

    def test_four_attempts_still_light_scaffolding(self):
        prompt = build_tutor_system_prompt(
            "ADDON_TUTOR_MATH", {}, "STANDARD",
            attempts_on_current_topic=4, mastery_trend="improving",
        )
        assert "Scaffolding Mode (Light)" in prompt
        assert "Heavy" not in prompt

    def test_five_attempts_triggers_heavy_scaffolding(self):
        prompt = build_tutor_system_prompt(
            "ADDON_TUTOR_MATH", {}, "STANDARD",
            attempts_on_current_topic=5, mastery_trend="stable",
        )
        assert "Scaffolding Mode (Heavy)" in prompt
        assert "prerequisite skills" in prompt
        assert "manipulatives" in prompt or "visual models" in prompt

    def test_seven_attempts_still_heavy(self):
        prompt = build_tutor_system_prompt(
            "ADDON_TUTOR_MATH", {}, "STANDARD",
            attempts_on_current_topic=7, mastery_trend="improving",
        )
        assert "Scaffolding Mode (Heavy)" in prompt

    def test_declining_trend_includes_regression_language(self):
        prompt = build_tutor_system_prompt(
            "ADDON_TUTOR_MATH", {}, "STANDARD",
            attempts_on_current_topic=1, mastery_trend="declining",
        )
        assert "Mastery Trend: Declining" in prompt
        assert "fatigue" in prompt or "prerequisite knowledge" in prompt

    def test_improving_trend_has_no_modifier(self):
        prompt = build_tutor_system_prompt(
            "ADDON_TUTOR_MATH", {}, "STANDARD",
            attempts_on_current_topic=1, mastery_trend="improving",
        )
        assert "Mastery Trend" not in prompt

    def test_stable_at_low_mastery_suggests_new_approach(self):
        prompt = build_tutor_system_prompt(
            "ADDON_TUTOR_MATH", {}, "STANDARD",
            attempts_on_current_topic=2, mastery_trend="stable",
            current_mastery=0.25,
        )
        assert "Stable at Low Level" in prompt
        assert "different modality" in prompt or "different teaching" in prompt.lower()

    def test_stable_at_healthy_mastery_no_modifier(self):
        prompt = build_tutor_system_prompt(
            "ADDON_TUTOR_MATH", {}, "STANDARD",
            attempts_on_current_topic=2, mastery_trend="stable",
            current_mastery=0.75,
        )
        assert "Stable at Low Level" not in prompt

    def test_heavy_scaffolding_combines_with_declining_trend(self):
        prompt = build_tutor_system_prompt(
            "ADDON_TUTOR_MATH", {}, "STANDARD",
            attempts_on_current_topic=6, mastery_trend="declining",
        )
        assert "Scaffolding Mode (Heavy)" in prompt
        assert "Mastery Trend: Declining" in prompt

    def test_default_args_produce_no_scaffolding_section(self):
        # Backwards-compatibility: existing callers that don't pass the new
        # kwargs must not see scaffolding sections appear.
        prompt = build_tutor_system_prompt("ADDON_TUTOR_MATH", {}, "STANDARD")
        assert "Scaffolding Mode" not in prompt
        assert "Mastery Trend" not in prompt


class TestDapeBlock:
    """Vigor's DAPE Track section is only rendered when brain_context contains
    an active dape_profile. The persona narrative covers fitness as the
    default branch when DAPE is inactive."""

    def test_no_dape_block_when_profile_absent(self):
        prompt = build_tutor_system_prompt('ADDON_TUTOR_PE_HEALTH', {}, 'STANDARD')
        assert '## DAPE Track Active' not in prompt

    def test_no_dape_block_when_profile_inactive(self):
        ctx = {'dape_profile': {'active': False, 'categories': [], 'totalMotorGoals': 0}}
        prompt = build_tutor_system_prompt('ADDON_TUTOR_PE_HEALTH', ctx, 'STANDARD')
        assert '## DAPE Track Active' not in prompt

    def test_dape_block_renders_when_active(self):
        ctx = {
            'dape_profile': {
                'active': True,
                'source': 'service+goal',
                'totalMotorGoals': 3,
                'categories': [
                    {'id': 'locomotor', 'label': 'Locomotor skills',
                     'goalCount': 2, 'sampleGoal': 'Skip across the gym'},
                    {'id': 'midline_crossing', 'label': 'Midline crossing',
                     'goalCount': 1, 'sampleGoal': 'Cross-crawl 20 times'},
                ],
            }
        }
        prompt = build_tutor_system_prompt('ADDON_TUTOR_PE_HEALTH', ctx, 'STANDARD')
        assert '## DAPE Track Active' in prompt
        assert 'both an active DAPE service line and motor IEP goals' in prompt
        assert 'Motor goals on file: 3' in prompt
        assert 'Locomotor skills (2 goals)' in prompt
        assert 'Skip across the gym' in prompt
        assert 'Midline crossing (1 goal)' in prompt
        # Reminds Vigor to keep tracking motor progress separately so the
        # parent / therapist Motor Progress report stays accurate.
        assert 'regulation break' in prompt.lower()

    def test_dape_block_truncates_long_sample_goals(self):
        long_goal = 'A' * 200
        ctx = {
            'dape_profile': {
                'active': True,
                'source': 'goal',
                'totalMotorGoals': 1,
                'categories': [
                    {'id': 'locomotor', 'label': 'Locomotor skills',
                     'goalCount': 1, 'sampleGoal': long_goal},
                ],
            }
        }
        prompt = build_tutor_system_prompt('ADDON_TUTOR_PE_HEALTH', ctx, 'STANDARD')
        assert long_goal not in prompt
        assert 'A' * 120 + '…' in prompt

    def test_dape_block_caps_at_four_categories(self):
        cats = [
            {'id': i, 'label': f'Cat {i}', 'goalCount': 5 - n}
            for n, i in enumerate(['locomotor', 'object_control', 'balance',
                                   'midline_crossing', 'fine_motor'])
        ]
        ctx = {'dape_profile': {'active': True, 'source': 'goal',
                                'totalMotorGoals': 5, 'categories': cats}}
        prompt = build_tutor_system_prompt('ADDON_TUTOR_PE_HEALTH', ctx, 'STANDARD')
        assert 'Cat locomotor' in prompt
        assert 'Cat midline_crossing' in prompt
        # Fifth category (fine_motor) must not appear.
        assert 'Cat fine_motor' not in prompt

    def test_dape_block_handles_unknown_source(self):
        ctx = {'dape_profile': {'active': True, 'source': 'mystery',
                                'totalMotorGoals': 1,
                                'categories': [{'id': 'balance', 'label': 'Balance',
                                                'goalCount': 1}]}}
        prompt = build_tutor_system_prompt('ADDON_TUTOR_PE_HEALTH', ctx, 'STANDARD')
        assert '## DAPE Track Active' in prompt
        assert 'active DAPE indicators on the IEP' in prompt


# ---------------------------------------------------------------------------
# Response-language directive: the prompt must instruct the tutor to
# respond in the learner's selected UI locale.
# ---------------------------------------------------------------------------
class TestLanguageDirective:
    def test_default_locale_renders_english_directive(self):
        prompt = build_tutor_system_prompt("ADDON_TUTOR_MATH", {}, "STANDARD")
        assert "## Response Language" in prompt
        assert "English" in prompt

    def test_explicit_english_locale_matches_default(self):
        prompt = build_tutor_system_prompt(
            "ADDON_TUTOR_MATH", {}, "STANDARD", locale="en"
        )
        assert "## Response Language" in prompt
        assert "Respond entirely in English" in prompt

    def test_spanish_locale_renders_spanish_directive(self):
        prompt = build_tutor_system_prompt(
            "ADDON_TUTOR_MATH", {}, "STANDARD", locale="es"
        )
        assert "Spanish" in prompt
        assert "Respond entirely in Spanish" in prompt
        # Non-English locales should also encourage subject-vocabulary glossing
        assert "Translate or gloss subject-specific vocabulary" in prompt

    def test_french_locale_renders_french_directive(self):
        prompt = build_tutor_system_prompt(
            "ADDON_TUTOR_MATH", {}, "STANDARD", locale="fr"
        )
        assert "Respond entirely in French" in prompt

    def test_full_bcp47_tag_is_normalised_to_base(self):
        prompt = build_tutor_system_prompt(
            "ADDON_TUTOR_MATH", {}, "STANDARD", locale="es-MX"
        )
        assert "Respond entirely in Spanish" in prompt

    def test_unknown_locale_falls_back_to_english(self):
        prompt = build_tutor_system_prompt(
            "ADDON_TUTOR_MATH", {}, "STANDARD", locale="xx"
        )
        assert "Respond entirely in English" in prompt

    def test_none_locale_falls_back_to_english(self):
        prompt = build_tutor_system_prompt(
            "ADDON_TUTOR_MATH", {}, "STANDARD", locale=None
        )
        assert "Respond entirely in English" in prompt

    def test_empty_string_locale_falls_back_to_english(self):
        prompt = build_tutor_system_prompt(
            "ADDON_TUTOR_MATH", {}, "STANDARD", locale=""
        )
        assert "Respond entirely in English" in prompt

    def test_directive_appears_after_persona_block(self):
        # Putting the language directive last maximises adherence — we
        # explicitly want the directive at the end of the prompt.
        prompt = build_tutor_system_prompt(
            "ADDON_TUTOR_MATH", {}, "STANDARD", locale="ja"
        )
        idx_persona = prompt.find("Subject Strategy")
        idx_lang = prompt.find("Response Language")
        assert idx_persona >= 0 and idx_lang > idx_persona

    def test_locale_works_for_every_supported_language(self):
        # All UI-supported locales must round-trip a coherent directive.
        cases = {
            "en": "English",
            "es": "Spanish",
            "fr": "French",
            "de": "German",
            "pt": "Portuguese",
            "zh": "Chinese (Simplified)",
            "ja": "Japanese",
            "ko": "Korean",
            "ar": "Arabic",
            "hi": "Hindi",
        }
        for code, name in cases.items():
            prompt = build_tutor_system_prompt(
                "ADDON_TUTOR_MATH", {}, "STANDARD", locale=code
            )
            assert f"Respond entirely in {name}" in prompt, f"locale={code}"


class TestLinguaLanguageProfile:
    """Lingua expects a `language_profile` to drive bilingual scaffolding.
    When the caller hasn't supplied one but a non-English locale is set,
    the prompt builder should surface the locale as the learner's
    dominant_language so the persona's protocol can engage."""

    def test_lingua_synthesises_dominant_language_from_locale(self):
        prompt = build_tutor_system_prompt(
            "ADDON_TUTOR_LANGUAGES", {}, "STANDARD", locale="es"
        )
        assert "## Language Profile" in prompt
        assert "Dominant language: Spanish" in prompt

    def test_lingua_respects_explicit_language_profile(self):
        ctx = {
            "language_profile": {
                "dominant_language": "Spanish",
                "target_language": "French",
            }
        }
        prompt = build_tutor_system_prompt(
            "ADDON_TUTOR_LANGUAGES", ctx, "STANDARD", locale="es"
        )
        assert "Dominant language: Spanish" in prompt
        assert "Target language: French" in prompt

    def test_other_tutors_dont_synthesise_language_profile(self):
        # Only Lingua needs a synthetic language_profile; other tutors
        # carry the language directive without an extra block.
        prompt = build_tutor_system_prompt(
            "ADDON_TUTOR_MATH", {}, "STANDARD", locale="es"
        )
        assert "## Language Profile" not in prompt


class TestResolveLocale:
    """`_resolve_locale` accepts a BCP-47 code OR an English language name so
    a learner's stored instruction language (often a free-text name) maps to
    the right base code."""

    def test_resolves_base_code(self):
        assert _resolve_locale("es") == "es"

    def test_resolves_full_bcp47_tag(self):
        assert _resolve_locale("es-MX") == "es"
        assert _resolve_locale("fr_CA") == "fr"

    def test_resolves_english_language_name(self):
        assert _resolve_locale("Spanish") == "es"
        assert _resolve_locale("french") == "fr"
        assert _resolve_locale("  PORTUGUESE  ") == "pt"

    def test_resolves_name_aliases(self):
        assert _resolve_locale("Mandarin") == "zh"
        assert _resolve_locale("Chinese") == "zh"
        assert _resolve_locale("Brazilian Portuguese") == "pt"
        assert _resolve_locale("Castilian") == "es"

    def test_resolves_canonical_chinese_name(self):
        assert _resolve_locale("Chinese (Simplified)") == "zh"

    def test_unknown_and_empty_fall_back_to_default(self):
        assert _resolve_locale("Klingon") == "en"
        assert _resolve_locale("") == "en"
        assert _resolve_locale(None) == "en"


class TestLocaleFromLanguageProfile:
    """`_locale_from_language_profile` pulls the learner's stored instruction
    language out of brain_context.language_profile with a clear precedence."""

    def test_prefers_preferred_instruction_language(self):
        ctx = {
            "language_profile": {
                "preferred_instruction_language": "Spanish",
                "primary_language": "English",
                "dominant_language": "French",
            }
        }
        assert _locale_from_language_profile(ctx) == "Spanish"

    def test_falls_back_to_primary_then_dominant(self):
        assert (
            _locale_from_language_profile(
                {"language_profile": {"primary_language": "French"}}
            )
            == "French"
        )
        assert (
            _locale_from_language_profile(
                {"language_profile": {"dominant_language": "German"}}
            )
            == "German"
        )

    def test_returns_none_when_absent_or_malformed(self):
        assert _locale_from_language_profile({}) is None
        assert _locale_from_language_profile({"language_profile": {}}) is None
        assert _locale_from_language_profile({"language_profile": "es"}) is None


class TestLanguageProfileDrivesDirective:
    """The real gap this work closes: when no explicit locale is passed, the
    tutor prompt must honour the learner's STORED instruction language so
    lessons are delivered in their enrolled language — not English."""

    def test_stored_spanish_profile_drives_spanish_directive(self):
        ctx = {"language_profile": {"preferred_instruction_language": "Spanish"}}
        prompt = build_tutor_system_prompt("ADDON_TUTOR_MATH", ctx, "STANDARD")
        assert "Respond entirely in Spanish" in prompt

    def test_stored_primary_language_code_drives_directive(self):
        ctx = {"language_profile": {"primary_language": "fr"}}
        prompt = build_tutor_system_prompt("ADDON_TUTOR_MATH", ctx, "STANDARD")
        assert "Respond entirely in French" in prompt

    def test_explicit_locale_overrides_stored_profile(self):
        # A UI locale override must still win over the stored profile.
        ctx = {"language_profile": {"preferred_instruction_language": "Spanish"}}
        prompt = build_tutor_system_prompt(
            "ADDON_TUTOR_MATH", ctx, "STANDARD", locale="de"
        )
        assert "Respond entirely in German" in prompt
        assert "Respond entirely in Spanish" not in prompt

    def test_no_locale_and_no_profile_stays_english(self):
        prompt = build_tutor_system_prompt("ADDON_TUTOR_MATH", {}, "STANDARD")
        assert "Respond entirely in English" in prompt

    def test_invalid_explicit_locale_falls_back_to_stored_profile(self):
        # A non-empty but unrecognised UI locale (typo) must NOT silently
        # revert a learner to English when they have a stored language.
        ctx = {"language_profile": {"preferred_instruction_language": "Spanish"}}
        prompt = build_tutor_system_prompt(
            "ADDON_TUTOR_MATH", ctx, "STANDARD", locale="sp"
        )
        assert "Respond entirely in Spanish" in prompt

    def test_invalid_explicit_locale_and_no_profile_stays_english(self):
        prompt = build_tutor_system_prompt(
            "ADDON_TUTOR_MATH", {}, "STANDARD", locale="sp"
        )
        assert "Respond entirely in English" in prompt



# ---------------------------------------------------------------------------
# LESSON_SHELL script generation (Phase 2, G1)
# ---------------------------------------------------------------------------
class TestLessonShellPrompt:
    def test_contract_pins_shape_and_leveling(self):
        sys_p, user_p = build_content_generation_prompt(
            subject="Mathematics", topic="Comparing fractions (skill 4.NF.2)",
            grade_target="4", delivery_level="2", functioning_level="STANDARD",
            brain_context={}, content_type="LESSON_SHELL",
        )
        # Two-axis leveling in the system prompt (the promise itself).
        assert "Aligned to 4 grade objectives" in sys_p
        assert "Delivered at 2 comprehension level" in sys_p
        # The shell contract: shape, hard rules, tier tagging.
        assert '"steps"' in user_p
        assert '"welcome"' in user_p
        assert '"difficultyTier": "challenge"' in user_p
        assert "Simplify the LANGUAGE, never the concepts" in user_p
        assert "PURE JSON" in user_p

    def test_lesson_shell_still_carries_grade_lines(self):
        _, user_p = build_content_generation_prompt(
            subject="Mathematics", topic="Fractions", grade_target="4",
            delivery_level="2", functioning_level="STANDARD",
            brain_context={}, content_type="LESSON_SHELL",
        )
        assert "Grade target: 4" in user_p
        assert "Delivery level: 2" in user_p


# ---------------------------------------------------------------------------
# ACCESS PLAN presentation contract (resolved upstream by learning-svc and
# passed as brain_context.access_plan — ai-svc renders it, never derives it)
# ---------------------------------------------------------------------------
FULL_ACCESS_PLAN = {
    "languageComplexity": "grade-2",
    "readingDemand": "grade-1",
    "visualSupport": "high",
    "audioSupport": True,
    "responseMode": "aac",
    "choiceCount": 2,
    "stepSize": "micro",
    "examplesRequired": 2,
    "hintPolicy": "immediate",
    "promptHierarchy": ["natural_cue", "gesture", "model", "full_physical"],
    "breakPolicy": "frequent",
    "estimatedSessionLengthMinutes": 10,
    "scaffoldLevel": "high",
}

ACCESS_PLAN_HEADER = "## Access Plan (required presentation contract)"


def _assert_full_access_plan_block(text: str) -> None:
    assert ACCESS_PLAN_HEADER in text
    assert "'grade-2' band" in text                                # languageComplexity
    assert "'grade-1' reading band" in text                        # readingDemand
    assert "Visual support: 'high'" in text                        # visualSupport
    assert "Read-aloud: AVAILABLE" in text                         # audioSupport
    assert "Response mode: aac." in text                           # responseMode
    assert "never present more than 2 choices" in text             # choiceCount
    assert "Step size: 'micro'" in text                            # stepSize
    assert "show 2 worked example(s)" in text                      # examplesRequired
    assert "Hint policy: 'immediate'" in text                      # hintPolicy
    assert "natural_cue -> gesture -> model -> full_physical" in text  # promptHierarchy
    assert "Break policy: 'frequent'" in text                      # breakPolicy
    assert "about 10 minutes" in text                              # estimatedSessionLengthMinutes
    assert "Scaffold level: 'high'" in text                        # scaffoldLevel
    # The contract statement — requirements, not suggestions.
    assert "These are requirements, not suggestions." in text
    assert (
        "The curriculum objective stays at the grade target; "
        "ONLY the presentation follows this plan." in text
    )


class TestAccessPlanBlockTutorPrompt:
    def test_full_block_rendered_in_tutor_system_prompt(self):
        ctx = {"access_plan": dict(FULL_ACCESS_PLAN)}
        prompt = build_tutor_system_prompt("ADDON_TUTOR_MATH", ctx, "STANDARD")
        _assert_full_access_plan_block(prompt)

    @pytest.mark.parametrize("mode", ["aac", "switch", "eye_gaze", "partner_assisted"])
    def test_assisted_response_modes_never_infer_comprehension(self, mode):
        ctx = {"access_plan": {**FULL_ACCESS_PLAN, "responseMode": mode}}
        prompt = build_tutor_system_prompt("ADDON_TUTOR_MATH", ctx, "STANDARD")
        assert f"Response mode: {mode}." in prompt
        assert f"Accept and respect responses via {mode}" in prompt
        assert (
            "NEVER treat the response mode as a signal of comprehension"
            in prompt
        )

    @pytest.mark.parametrize("mode", ["typing", "speech", "touch"])
    def test_direct_response_modes_have_no_assisted_line(self, mode):
        ctx = {"access_plan": {**FULL_ACCESS_PLAN, "responseMode": mode}}
        prompt = build_tutor_system_prompt("ADDON_TUTOR_MATH", ctx, "STANDARD")
        assert f"Response mode: {mode}." in prompt
        assert "NEVER treat the response mode" not in prompt

    def test_read_aloud_unavailable_phrasing(self):
        ctx = {"access_plan": {**FULL_ACCESS_PLAN, "audioSupport": False}}
        prompt = build_tutor_system_prompt("ADDON_TUTOR_MATH", ctx, "STANDARD")
        assert "Read-aloud: NOT available" in prompt
        assert "Read-aloud: AVAILABLE" not in prompt

    def test_no_block_when_access_plan_absent(self):
        prompt = build_tutor_system_prompt("ADDON_TUTOR_MATH", {}, "STANDARD")
        assert ACCESS_PLAN_HEADER not in prompt

    def test_no_block_when_access_plan_empty_or_non_dict(self):
        for bad in ({}, "high", 3, ["reduced_text"], None):
            prompt = build_tutor_system_prompt(
                "ADDON_TUTOR_MATH", {"access_plan": bad}, "STANDARD"
            )
            assert ACCESS_PLAN_HEADER not in prompt, f"access_plan={bad!r}"


class TestAccessPlanBlockContentPrompt:
    def test_full_block_rendered_in_content_system_prompt(self):
        sys_p, _ = build_content_generation_prompt(
            subject="Math", topic="Comparing numbers", grade_target="4",
            delivery_level="2", functioning_level="SUPPORTED",
            brain_context={"access_plan": dict(FULL_ACCESS_PLAN)},
            content_type="LESSON",
        )
        _assert_full_access_plan_block(sys_p)

    def test_aac_line_present_in_content_prompt(self):
        sys_p, _ = build_content_generation_prompt(
            subject="Math", topic="Counting", grade_target="1",
            delivery_level="K", functioning_level="NON_VERBAL",
            brain_context={"access_plan": dict(FULL_ACCESS_PLAN)},
            content_type="LESSON",
        )
        assert "Accept and respect responses via aac" in sys_p
        assert "NEVER treat the response mode as a signal of comprehension" in sys_p

    def test_no_block_without_access_plan(self):
        sys_p, user_p = build_content_generation_prompt(
            subject="Math", topic="Counting", grade_target="1",
            delivery_level="K", functioning_level="STANDARD",
            brain_context={}, content_type="LESSON",
        )
        assert ACCESS_PLAN_HEADER not in sys_p
        assert ACCESS_PLAN_HEADER not in user_p


class TestLessonShellAccessPlanHardRules:
    def test_shell_contract_pins_choice_count_and_hint_policy(self):
        _, user_p = build_content_generation_prompt(
            subject="Mathematics", topic="Comparing fractions", grade_target="4",
            delivery_level="2", functioning_level="SUPPORTED",
            brain_context={"access_plan": dict(FULL_ACCESS_PLAN)},
            content_type="LESSON_SHELL",
        )
        assert "Access-plan hard rules" in user_p
        assert "at most 2 choices" in user_p
        assert "'immediate' policy" in user_p

    def test_shell_hard_rules_absent_without_plan(self):
        _, user_p = build_content_generation_prompt(
            subject="Mathematics", topic="Comparing fractions", grade_target="4",
            delivery_level="2", functioning_level="STANDARD",
            brain_context={}, content_type="LESSON_SHELL",
        )
        assert "Access-plan hard rules" not in user_p

    def test_shell_hard_rules_skip_missing_fields(self):
        # A plan without choiceCount/hintPolicy adds no hard-rules section —
        # never fabricate a constraint the plan doesn't carry.
        _, user_p = build_content_generation_prompt(
            subject="Mathematics", topic="Comparing fractions", grade_target="4",
            delivery_level="2", functioning_level="STANDARD",
            brain_context={"access_plan": {"visualSupport": "light"}},
            content_type="LESSON_SHELL",
        )
        assert "Access-plan hard rules" not in user_p
