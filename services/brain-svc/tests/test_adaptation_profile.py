"""Unit tests for the pure adaptation-profile-v1 derivation (no DB).

These tests pin the Python route's support profile mapping, mastery and theta
banding, pacing, and learner-safe strings.

Run with: pytest services/brain-svc/tests/test_adaptation_profile.py -v
"""

import re

import pytest

from brain_svc.services.adaptation_profile import (
    MODEL_NAME,
    MODEL_VERSION,
    TUTOR_SUBJECTS,
    band_from_mastery,
    derive_adaptation_profile,
    normalize_accommodations,
    subject_family_key,
)

RENDER_FLAG_KEYS = [
    "readAloudAuto",
    "chunking",
    "reducedChoices",
    "largeText",
    "visualsFirst",
    "simplifiedCopy",
    "breakReminders",
    "confidenceGoal",
    "voiceSupport",
    "extraWaitTime",
]


def derive(brain=None, baseline=None, tutor_slug="nova", **kwargs):
    return derive_adaptation_profile(
        learner_tenant_id="tenant-1",
        tutor_slug=tutor_slug,
        brain=brain,
        baseline=baseline,
        **kwargs,
    )


# ── Tutor registry ───────────────────────────────────────────────────────────

def test_tutor_subject_map_has_all_fourteen_tutors():
    assert TUTOR_SUBJECTS == {
        "nova": "Math",
        "sage": "Reading & ELA",
        "spark": "Science",
        "chrono": "History",
        "pixel": "Coding",
        "echo": "Speech",
        "harmony": "Feelings & SEL",
        "atlas": "Geography",
        "cadence": "Music",
        "vigor": "PE & Health",
        "lingua": "Languages",
        "forge": "STEM projects",
        "compass": "Life skills",
        "muse": "Creative arts",
    }


def test_unknown_tutor_slug_raises():
    try:
        derive(tutor_slug="homework")
    except ValueError:
        pass
    else:
        raise AssertionError("expected ValueError for unknown tutor slug")


# ── Defaults ─────────────────────────────────────────────────────────────────

def test_standard_profile_defaults():
    profile = derive(brain={"functioning_level_profile": {"level": "STANDARD"}, "version": 3})
    rp = profile["renderProfile"]
    for key in RENDER_FLAG_KEYS:
        assert rp[key] is (key == "voiceSupport"), key
    assert rp["supports"] == []
    assert rp["brainLine"] == "I picked this because you're ready for the next step."
    assert profile["difficultyBand"] == "approaching_grade"
    assert profile["currentAbilityLevel"] == "approaching_grade"
    assert profile["pacing"] == "moderate"
    assert profile["preferredScaffolds"] == ["worked_example"]
    assert profile["masteryBySkill"] == {}
    assert profile["confidenceBySkill"] == {}


# ── Canonical presentation supports ────────────────────────────────────────────

@pytest.mark.parametrize("level", ["SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC", "supported"])
def test_legacy_label_does_not_set_presentation(level):
    profile = derive(brain={"functioning_level_profile": {"level": level}})
    default = derive(brain={"functioning_level_profile": {"level": "STANDARD"}})
    assert profile["renderProfile"] == default["renderProfile"]
    assert profile["accommodations"] == default["accommodations"]
    assert profile["pacing"] == default["pacing"]
    assert profile["preferredScaffolds"] == default["preferredScaffolds"]


def test_canonical_access_axes_set_only_presentation_supports():
    profile = derive(support_profile={
        "access": {"inputs": ["switch_1", "eye_gaze", "partner_assisted"]},
        "communication": {"expressive": ["sign", "aac_text"]},
        "sensory": {"photosensitive": True},
        "regulation": {"supports": ["movement_break"]},
    })
    assert profile["accommodations"] == [
        "switch_scanning", "eye_gaze", "partner_assisted", "aac_integration", "sign_language",
        "reduced_motion", "movement_breaks",
    ]
    rp = profile["renderProfile"]
    assert rp["switchScan"] and rp["reducedMotion"] and rp["breakReminders"]
    assert not any(rp[key] for key in ("simplifiedCopy", "readAloudAuto", "reducedChoices"))
    assert profile["pacing"] == "moderate"


def test_b6_7_regulation_supports_project_first_then_and_visual_timer():
    profile = derive(support_profile={
        "regulation": {"supports": ["first_then", "visual_timer"]},
    })
    assert profile["accommodations"] == ["first_then", "visual_timer"]
    rp = profile["renderProfile"]
    assert rp.get("firstThen") is True
    assert rp.get("visualTimer") is True
    assert "First-then strip" in rp["supports"]
    assert "Visual timer" in rp["supports"]

    absent = derive(support_profile={"regulation": {"supports": []}})
    assert "first_then" not in absent["accommodations"]
    assert "visual_timer" not in absent["accommodations"]
    assert "firstThen" not in absent["renderProfile"]
    assert "visualTimer" not in absent["renderProfile"]


def test_current_support_profile_replaces_previous_profile_and_level_defaults():
    result = derive(brain={
        "active_accommodations": ["switch_scanning", "simplified_language", "text_to_speech", "extra_time"],
        "xai_explanation": {"accommodation_decisions": [
            {"accommodation": "switch_scanning", "source": "learner_support_profile"},
            {"accommodation": "simplified_language", "source": "functioning_level_template"},
            {"accommodation": "text_to_speech", "source": "functioning_level_template"},
            {"accommodation": "extra_time", "source": "iep_profile"},
        ]},
    }, support_profile={"access": {"inputs": ["eye_gaze"]}, "communication": {"expressive": ["sign"]}})
    assert result["accommodations"] == ["extra_time", "eye_gaze", "sign_language"]
    assert result["renderProfile"]["extraWaitTime"] is True
    assert result["renderProfile"]["switchScan"] is False
    assert result["renderProfile"]["simplifiedCopy"] is False
    assert result["renderProfile"]["readAloudAuto"] is False


# ── Accommodation token mapping ──────────────────────────────────────────────

def test_accommodation_tokens_map_to_flags():
    brain = {
        "active_accommodations": [
            "read_aloud",
            "Extra Time",             # normalizes to extra_time
            {"type": "large-print"},  # object form + hyphen normalization
            {"name": "picture supports"},
            "fewer_choices",
            "simplified_language",
            "movement_breaks",
            "voice_input",
        ],
    }
    profile = derive(brain=brain)
    rp = profile["renderProfile"]
    assert rp["readAloudAuto"] is True
    assert rp["extraWaitTime"] is True
    assert rp["largeText"] is True
    assert rp["visualsFirst"] is True
    assert rp["reducedChoices"] is True
    assert rp["simplifiedCopy"] is True
    assert rp["breakReminders"] is True
    assert rp["voiceSupport"] is True
    # The machine token list carries the normalized tokens verbatim.
    assert profile["accommodations"] == [
        "read_aloud", "extra_time", "large_print", "picture_supports",
        "fewer_choices", "simplified_language", "movement_breaks", "voice_input",
    ]


def test_normalize_accommodations_handles_junk():
    assert normalize_accommodations(None) == []
    assert normalize_accommodations("not-a-list") == []
    assert normalize_accommodations([{"unknown": 1}, 42, None, "Text To Speech"]) == [
        "text_to_speech",
    ]


def test_unknown_tokens_keep_flags_off_but_stay_in_list():
    profile = derive(brain={"active_accommodations": ["sensory_diet"]})
    assert profile["accommodations"] == ["sensory_diet"]
    rp = profile["renderProfile"]
    for key in RENDER_FLAG_KEYS:
        assert rp[key] is (key == "voiceSupport")


# ── Difficulty banding ───────────────────────────────────────────────────────

def test_mastery_banding():
    assert derive(brain={"mastery_levels": {"math": 0.3}})["difficultyBand"] == "below_grade"
    assert derive(brain={"mastery_levels": {"math": 0.5}})["difficultyBand"] == "approaching_grade"
    assert derive(brain={"mastery_levels": {"math": 0.7}})["difficultyBand"] == "on_grade"
    assert derive(brain={"mastery_levels": {"math": 0.9}})["difficultyBand"] == "above_grade"
    # Values already on the 0-100 scale pass through unscaled.
    assert derive(brain={"mastery_levels": {"math": 70}})["difficultyBand"] == "on_grade"
    # {mastery: n} object form is accepted too.
    assert derive(brain={"mastery_levels": {"math": {"mastery": 0.3}}})["difficultyBand"] == "below_grade"


def test_theta_overrides_mastery_band():
    profile = derive(
        brain={"mastery_levels": {"math": 0.7}},
        baseline={"subject_thetas": {"math": -1.4}},
    )
    assert profile["difficultyBand"] == "below_grade"
    assert profile["currentAbilityLevel"] == "below_grade"
    # And a strong theta lifts the band regardless of a weak mastery value.
    assert derive(
        brain={"mastery_levels": {"math": 0.3}},
        baseline={"subject_thetas": {"math": 1.2}},
    )["difficultyBand"] == "above_grade"


def test_band_from_mastery_thresholds():
    assert band_from_mastery(None) == "approaching_grade"
    assert band_from_mastery(34.9) == "below_grade"
    assert band_from_mastery(35) == "approaching_grade"
    assert band_from_mastery(60) == "on_grade"
    assert band_from_mastery(85) == "above_grade"
    assert band_from_mastery(None, theta=-1) == "below_grade"
    assert band_from_mastery(None, theta=-0.5) == "approaching_grade"
    assert band_from_mastery(None, theta=0) == "on_grade"
    assert band_from_mastery(None, theta=1) == "above_grade"
    # Non-numeric theta (including booleans) falls back to mastery.
    assert band_from_mastery(90, theta="oops") == "above_grade"
    assert band_from_mastery(90, theta=True) == "above_grade"


def test_ela_theta_read_under_canonical_keys():
    # Four-area Discovery P04, N-B (part 1): Sage teaches Reading & ELA; the θ is
    # stored per subdomain. The old lookup used the family key "ela" and never
    # found it, so the coarse mastery number (0.9 -> above_grade) drove the band.
    # The lowest evidenced subdomain (reading, θ=0) is now READ and drives the
    # band on the absolute scale (θ=0 -> on_grade). (The enrollment-relative
    # refinement, part 2, is deferred for review.)
    profile = derive(
        brain={"mastery_levels": {"reading": 0.9}},
        baseline={"subject_thetas": {"reading": 0.0, "writing": 1.65}},
        tutor_slug="sage",
        grade_level="7",
    )
    assert profile["difficultyBand"] == "on_grade"

    # subject_theta_keys resolves the ELA umbrella to both subdomains.
    from brain_svc.services.adaptation_profile import subject_theta_keys

    assert subject_theta_keys("Reading & ELA") == ["reading", "writing"]
    assert subject_theta_keys("Math") == ["math"]


def test_mastery_by_skill_is_rounded_to_family_key():
    profile = derive(brain={"mastery_levels": {"math": 0.305}})
    assert profile["masteryBySkill"] == {"math": 31}  # JS Math.round parity
    sage = derive(brain={"mastery_levels": {"ela": 0.5}}, tutor_slug="sage")
    assert sage["masteryBySkill"] == {"ela": 50}


def test_subject_family_keys():
    assert subject_family_key("Math") == "math"
    assert subject_family_key("Reading & ELA") == "ela"
    assert subject_family_key("Science") == "science"
    assert subject_family_key("History") == "social_studies"
    assert subject_family_key("PE & Health") == "pe_health"
    assert subject_family_key("Feelings & SEL") == "feelings_sel"


# ── Pacing rules ─────────────────────────────────────────────────────────────

def test_pacing_follows_mastery_and_frustration():
    heavy = derive(brain={
        "functioning_level_profile": {"level": "NON_VERBAL"},
        "mastery_levels": {"math": 0.95},
    })
    assert heavy["pacing"] == "fast"
    # Low frustration tolerance → slow + break reminders + confidence goal.
    low_frustration = derive(baseline={"frustration_tolerance": "low"})
    assert low_frustration["pacing"] == "slow"
    assert low_frustration["renderProfile"]["breakReminders"] is True
    assert low_frustration["renderProfile"]["confidenceGoal"] is True
    # Above grade → fast; everything else → moderate.
    assert derive(brain={"mastery_levels": {"math": 0.9}})["pacing"] == "fast"
    assert derive(brain={"mastery_levels": {"math": 0.7}})["pacing"] == "moderate"
    assert derive(baseline={"frustration_tolerance": "moderate"})["pacing"] == "moderate"


# ── Learner-safe strings ─────────────────────────────────────────────────────

def test_support_chip_names_and_five_chip_cap():
    profile = derive(brain={
        "functioning_level_profile": {"level": "LOW_VERBAL"},
        "active_accommodations": ["reduced_choices", "simplified_language", "read_aloud", "chunking",
                                  "large_text", "picture_supports", "break_reminders"],
    })
    assert profile["renderProfile"]["reducedChoices"] is True
    assert profile["renderProfile"]["simplifiedCopy"] is True
    # The cap keeps the first five chips in registry order.
    assert profile["renderProfile"]["supports"] == [
        "Read aloud", "Smaller steps", "Fewer choices", "Bigger words", "Picture supports",
    ]
    supported = derive(brain={"active_accommodations": ["chunking", "picture_supports", "break_reminders"]})
    assert supported["renderProfile"]["supports"] == [
        "Smaller steps", "Picture supports", "Break reminders",
    ]
    no_rush = derive(brain={"active_accommodations": ["extra_time"]})
    assert no_rush["renderProfile"]["supports"] == ["No rush"]


def test_brain_lines_verbatim():
    chunk_and_visual = derive(brain={"active_accommodations": ["chunking", "picture_supports"]})
    assert chunk_and_visual["renderProfile"]["brainLine"] == (
        "I'll break this into smaller steps with pictures — that's how you learn best."
    )
    visuals_only = derive(brain={"active_accommodations": ["visuals_first"]})
    assert visuals_only["renderProfile"]["brainLine"] == (
        "We'll use pictures first — they help you see it."
    )
    chunk_only = derive(brain={"active_accommodations": ["chunking"]})
    assert chunk_only["renderProfile"]["brainLine"] == "I'll break this into smaller steps."
    above = derive(brain={"mastery_levels": {"math": 0.9}})
    assert above["renderProfile"]["brainLine"] == (
        "You've been on a roll, so I picked a challenge for you."
    )
    below = derive(brain={"mastery_levels": {"math": 0.2}})
    assert below["renderProfile"]["brainLine"] == (
        "We'll start from what you already know and build up."
    )


# ── Leak audit (specs/03 §4) ─────────────────────────────────────────────────

LEAK = re.compile(
    r"iep|diagnos|disabilit|deficit|percentile|functioning|low.verbal|non.verbal|pre.symbolic",
    re.IGNORECASE,
)


def _collect_strings(value, path=""):
    """Every string in the payload with its path — EXCEPT the machine
    `accommodations` token list, which is server-consumed by contract."""
    if path == "accommodations":
        return
    if isinstance(value, str):
        yield path, value
    elif isinstance(value, dict):
        for key, child in value.items():
            yield from _collect_strings(child, f"{path}.{key}" if path else key)
    elif isinstance(value, list):
        for i, child in enumerate(value):
            yield from _collect_strings(child, f"{path}[{i}]")


def test_leak_audit_over_all_derivable_outputs():
    levels = ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"]
    accommodation_sets = [
        [],
        ["read_aloud", "chunking", "visual_supports", "extra_time"],
        [{"type": "simplified_language"}, {"name": "movement breaks"}],
    ]
    for tutor_slug in TUTOR_SUBJECTS:
        for level in levels:
            for accommodations in accommodation_sets:
                profile = derive(
                    brain={
                        "functioning_level_profile": {"level": level},
                        "active_accommodations": accommodations,
                        "mastery_levels": {"math": 0.4, "ela": 0.9},
                        "version": 2,
                    },
                    baseline={"frustration_tolerance": "low", "subject_thetas": {"math": -1.4}},
                    tutor_slug=tutor_slug,
                    grade_level="3",
                    informant_assessments=["parent", "teacher", "therapist"],
                )
                for path, value in _collect_strings(profile):
                    assert not LEAK.search(value), f"{tutor_slug}/{level}: leak at {path}: {value!r}"


# ── Provenance ───────────────────────────────────────────────────────────────

def test_provenance_carries_brain_version_and_model_identity():
    profile = derive(
        brain={"version": 7},
        baseline={"baseline_completed_at": "2026-06-01T00:00:00+00:00"},
        informant_assessments=["parent", "teacher"],
    )
    assert MODEL_NAME == "adaptation-profile"
    assert MODEL_VERSION == "1"
    assert profile["provenance"] == {
        "model": {"name": "adaptation-profile", "version": "1"},
        "brainStateVersion": 7,
        "baselineAssessmentId": None,
        "baselineCompletedAt": "2026-06-01T00:00:00+00:00",
        "informantAssessments": ["parent", "teacher"],
    }


def test_provenance_defaults_when_context_is_thin():
    profile = derive(brain={"version": "not-an-int"})
    assert profile["provenance"]["brainStateVersion"] is None
    assert profile["provenance"]["baselineAssessmentId"] is None
    assert profile["provenance"]["baselineCompletedAt"] is None
    assert profile["provenance"]["informantAssessments"] == []


# ── Grade + tenant scoping ───────────────────────────────────────────────────

def test_grade_level_prefers_curriculum_alignment_grade_band():
    profile = derive(
        brain={"curriculum_alignment": {"grade_band": "3-5"}},
        grade_level="4",
    )
    assert profile["gradeLevel"] == "3-5"
    assert profile["targetGradeLevel"] == "3-5"
    fallback = derive(brain={}, grade_level="4")
    assert fallback["gradeLevel"] == "4"
    assert fallback["targetGradeLevel"] == "4"


def test_tenant_and_tutor_identity_pass_through():
    profile = derive(tutor_slug="sage")
    assert profile["learnerTenantId"] == "tenant-1"
    assert profile["tutorSlug"] == "sage"
    assert profile["subject"] == "Reading & ELA"
