"""Tutor-adaptation profile derivation — the versioned "adaptation-profile-v1"
model behind ``GET /api/brain/{learner_id}/tutor-adaptation/{tutor_slug}``.

The route layer loads the rows and this module derives the profile through
pure functions. It returns the same camelCase ``TutorAdaptationProfile`` shape
as the TypeScript fallback in ``packages/lesson-shell/src/adaptation.ts``.
CC5 updates the fallback's legacy defaults when it adopts the shared
learner support profile.

HARD RULE (specs/03 §4): no diagnoses, IEP language, internal functioning
levels or percentiles may appear in ANY string produced here. The machine
``accommodations`` token list (server-consumed, mirrors the TS engine) is the
single exception. ``tests/test_adaptation_profile.py`` runs a leak audit over
every derivable output.
"""

import json
import math
import re

MODEL_NAME = "adaptation-profile"
MODEL_VERSION = "1"

# The 14 canonical tutors (identity owned by @aivo/billing-entitlements;
# subjects mirror packages/lesson-shell/src/registry.ts TUTOR_SHELLS).
TUTOR_SUBJECTS: dict[str, str] = {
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

# Accommodation tokens (as stored in brain_states.active_accommodations) → render flags.
ACCOMMODATION_FLAGS: dict[str, str] = {
    "read_aloud": "readAloudAuto",
    "read_aloud_auto": "readAloudAuto",
    "text_to_speech": "readAloudAuto",
    "chunking": "chunking",
    "chunked_instruction": "chunking",
    "smaller_steps": "chunking",
    "reduced_choices": "reducedChoices",
    "fewer_choices": "reducedChoices",
    "large_text": "largeText",
    "large_print": "largeText",
    "visual_supports": "visualsFirst",
    "visuals_first": "visualsFirst",
    "picture_supports": "visualsFirst",
    "simplified_language": "simplifiedCopy",
    "simplified_copy": "simplifiedCopy",
    "break_reminders": "breakReminders",
    "frequent_breaks": "breakReminders",
    "movement_breaks": "breakReminders",
    "confidence_goal": "confidenceGoal",
    "extra_time": "extraWaitTime",
    "extended_time": "extraWaitTime",
    "extra_wait_time": "extraWaitTime",
    "voice_input": "voiceSupport",
    "speech_support": "voiceSupport",
    "reduced_motion": "reducedMotion",
    "calm_motion": "reducedMotion",
    "limit_animations": "reducedMotion",
    "high_contrast": "highContrast",
    "switch_access": "switchScan",
    "switch_scanning": "switchScan",
    "switch_scan": "switchScan",
    # B6.7: the regulation-support widgets. Optional flags: set only when
    # requested, absent otherwise (lesson-shell renderProfileSchema), and the
    # same tokens as the @aivo/pedagogy support catalogue.
    "first_then": "firstThen",
    "firstthen": "firstThen",
    "first_then_board": "firstThen",
    "first_then_strip": "firstThen",
    "firstthen_board": "firstThen",
    "visual_timer": "visualTimer",
    "visualtimer": "visualTimer",
    "time_timer": "visualTimer",
    "a_visual_timer": "visualTimer",
}

# Learner-friendly support-chip names (specs/01 §Made-for-you). Insertion order
# matters: it mirrors the TS SUPPORT_CHIP key order for the 5-chip cap.
SUPPORT_CHIPS: dict[str, str] = {
    "readAloudAuto": "Read aloud",
    "chunking": "Smaller steps",
    "reducedChoices": "Fewer choices",
    "largeText": "Bigger words",
    "visualsFirst": "Picture supports",
    "simplifiedCopy": "Simple words",
    "breakReminders": "Break reminders",
    "extraWaitTime": "No rush",
    "reducedMotion": "Calm screens",
    "highContrast": "High contrast",
    "switchScan": "Switch scanning",
}


def _is_number(value: object) -> bool:
    """True for real numbers only (bools are ints in Python; TS excludes them)."""
    return isinstance(value, int | float) and not isinstance(value, bool)


def _as_dict(value: object) -> dict:
    """Coerce a jsonb column value to a dict (tolerates JSON-string rows)."""
    if isinstance(value, dict):
        return value
    if isinstance(value, str):
        try:
            parsed = json.loads(value)
        except (json.JSONDecodeError, TypeError):
            return {}
        if isinstance(parsed, dict):
            return parsed
    return {}


def _as_list(value: object) -> list:
    """Coerce a jsonb column value to a list (tolerates JSON-string rows)."""
    if isinstance(value, list):
        return value
    if isinstance(value, str):
        try:
            parsed = json.loads(value)
        except (json.JSONDecodeError, TypeError):
            return []
        if isinstance(parsed, list):
            return parsed
    return []


def normalize_accommodations(raw: object) -> list[str]:
    """Mirror of adaptation.ts ``normalizeAccommodations``: strings or
    ``{type}``/``{name}`` objects → lowercase snake_case tokens."""
    if not isinstance(raw, list):
        return []
    out: list[str] = []
    for entry in raw:
        token: str | None = None
        if isinstance(entry, str):
            token = entry
        elif isinstance(entry, dict):
            for key in ("type", "name"):
                value = entry.get(key)
                if isinstance(value, str):
                    token = value
                    break
        if token:
            out.append(re.sub(r"[\s-]+", "_", token.strip().lower()))
    return out


def _evidenced_accommodations(brain: dict) -> list[str]:
    provenance = _as_dict(brain.get("xai_explanation")).get("accommodation_decisions")
    seed_tokens, evidenced_tokens = set(), set()
    for decision in _as_list(provenance):
        if not isinstance(decision, dict):
            continue
        token = normalize_accommodations([decision.get("accommodation")])
        if not token:
            continue
        if decision.get("source") in ("functioning_level_template", "learner_support_profile"):
            seed_tokens.add(token[0])
        else:
            evidenced_tokens.add(token[0])
    ignored = seed_tokens - evidenced_tokens
    return [
        token for token in normalize_accommodations(_as_list(brain.get("active_accommodations")))
        if token not in ignored
    ]


def support_profile_accommodations(profile: object) -> list[str]:
    """Project explicit access and communication support without inferring demand."""
    profile = _as_dict(profile)
    modes = _as_list(_as_dict(profile.get("communication")).get("expressive"))
    inputs = _as_list(_as_dict(profile.get("access")).get("inputs"))
    sensory = _as_dict(profile.get("sensory"))
    regulation = _as_list(_as_dict(profile.get("regulation")).get("supports"))
    accommodations = [
        ("switch_scanning", "switch_1" in inputs or "switch_2" in inputs),
        ("eye_gaze", "eye_gaze" in inputs),
        ("head_pointer", "head_pointer" in inputs),
        ("partner_assisted", "partner_assisted" in inputs),
        ("aac_integration", "aac_symbols" in modes or "aac_text" in modes),
        ("sign_language", "sign" in modes),
        ("reduced_motion", sensory.get("photosensitive") is True or sensory.get("lowStimulation") is True),
        ("movement_breaks", "movement_break" in regulation),
        # B6.7: the two regulation supports the lesson widgets render.
        ("first_then", "first_then" in regulation),
        ("visual_timer", "visual_timer" in regulation),
    ]
    return [name for name, requested in accommodations if requested]


def subject_family_key(subject: str) -> str:
    """Mirror of adaptation.ts ``subjectFamilyKey``."""
    s = subject.lower()
    if "math" in s:
        return "math"
    if "read" in s or "ela" in s or "english" in s:
        return "ela"
    if "science" in s:
        return "science"
    if "history" in s or "social" in s:
        return "social_studies"
    return re.sub(r"[^a-z]+", "_", s)


# Baseline θ is stored under the CANONICAL subject key(s); the display family
# key ("ela") is never a persisted θ key, so an ELA learner's θ was never read
# (four-area Discovery P04, N-B part 1). The enrollment-relative band (part 2)
# is DEFERRED for review — see band_from_mastery in adaptation.ts.
_THETA_KEYS_BY_SUBJECT: dict[str, list[str]] = {
    "reading & ela": ["reading", "writing"],
    "reading & writing": ["reading", "writing"],
    "ela": ["reading", "writing"],
    "english": ["reading", "writing"],
    "english language arts": ["reading", "writing"],
    "math": ["math"],
    "mathematics": ["math"],
    "science": ["science"],
    "history": ["social-studies"],
    "coding": ["coding"],
    "geography": ["geography"],
    "music": ["music"],
}


def subject_theta_keys(subject: str) -> list[str]:
    """Canonical subject key(s) the baseline θ is stored under — mirror of the
    @aivo/scoring ``umbrellaSubjectKeys`` result for the tutor subjects. An ELA
    tutor spans both reading and writing; every other tutor resolves to one key,
    falling back to the family key for an unmapped subject."""
    s = re.sub(r"\s+", " ", subject.strip().lower())
    return _THETA_KEYS_BY_SUBJECT.get(s, [subject_family_key(subject)])


def mastery_for_subject(brain: dict | None, subject: str) -> float | None:
    """Mirror of adaptation.ts ``masteryForSubject``: probe subject, lowercase
    subject and family key; accept bare numbers or ``{mastery}`` objects;
    0-1 values are scaled to the 0-100 range."""
    levels = _as_dict((brain or {}).get("mastery_levels"))
    if not levels:
        return None
    for key in (subject, subject.lower(), subject_family_key(subject)):
        value = levels.get(key)
        if _is_number(value) and value is not None:
            v = float(value)
            return v * 100 if v <= 1 else v
        if isinstance(value, dict) and _is_number(value.get("mastery")):
            m = float(value["mastery"])
            return m * 100 if m <= 1 else m
    return None


def _band_from_theta(theta: float) -> str:
    if theta <= -1:
        return "below_grade"
    if theta < -0.25:
        return "approaching_grade"
    if theta < 1:
        return "on_grade"
    return "above_grade"


def _band_from_mastery_score(mastery: float | None) -> str:
    if mastery is None:
        return "approaching_grade"
    if mastery < 35:
        return "below_grade"
    if mastery < 60:
        return "approaching_grade"
    if mastery < 85:
        return "on_grade"
    return "above_grade"


def band_from_mastery(mastery: float | None, theta: object = None) -> str:
    """Mirror of adaptation.ts ``bandFromMastery``: a numeric baseline theta
    overrides the mastery-derived band, on the absolute ability scale. (The
    enrollment-relative refinement, P04 N-B part 2, is deferred for review.)"""
    if _is_number(theta):
        return _band_from_theta(float(theta))  # type: ignore[arg-type]
    return _band_from_mastery_score(mastery)


def brain_line_for(band: str, flags: dict) -> str:
    """Learner-safe "Made for you" line. Authored copy only — never model
    output. Strings are verbatim from adaptation.ts ``brainLineFor``."""
    if flags.get("chunking") and flags.get("visualsFirst"):
        return "I'll break this into smaller steps with pictures — that's how you learn best."
    if flags.get("visualsFirst"):
        return "We'll use pictures first — they help you see it."
    if flags.get("chunking"):
        return "I'll break this into smaller steps."
    if band == "above_grade":
        return "You've been on a roll, so I picked a challenge for you."
    if band == "below_grade":
        return "We'll start from what you already know and build up."
    return "I picked this because you're ready for the next step."


def resolve_grade_level(brain: dict | None, learner_grade_level: str | None) -> str | None:
    """Grade context: brain curriculum_alignment.grade_band wins, then the
    learners.grade_level column (same resolution lesson-shell.ts applies)."""
    alignment = _as_dict((brain or {}).get("curriculum_alignment"))
    grade_band = alignment.get("grade_band")
    if isinstance(grade_band, str) and grade_band:
        return grade_band
    return learner_grade_level


def derive_adaptation_profile(
    *,
    learner_tenant_id: str,
    tutor_slug: str,
    brain: dict | None,
    baseline: dict | None = None,
    grade_level: str | None = None,
    informant_assessments: list[str] | None = None,
    baseline_assessment_id: str | None = None,
    subject: str | None = None,
    support_profile: dict | None = None,
) -> dict:
    """Derive the camelCase ``TutorAdaptationProfile`` payload.

    ``brain`` is the snake_case brain_states row snapshot (mastery_levels,
    xai_explanation, active_accommodations, curriculum_alignment,
    version); ``baseline`` is the optional learner_profiles snapshot
    (subject_thetas, baseline_completed_at, frustration_tolerance).
    """
    resolved_subject = subject or TUTOR_SUBJECTS.get(tutor_slug)
    if not resolved_subject:
        raise ValueError(f"unknown tutor slug: {tutor_slug}")

    brain = brain or {}
    baseline = baseline or {}
    accommodations = list(dict.fromkeys([
        *_evidenced_accommodations(brain),
        *support_profile_accommodations(support_profile),
    ]))

    flags: dict[str, bool] = {
        "readAloudAuto": False,
        "chunking": False,
        "reducedChoices": False,
        "largeText": False,
        "visualsFirst": False,
        "simplifiedCopy": False,
        "breakReminders": False,
        "confidenceGoal": False,
        "voiceSupport": True,
        "extraWaitTime": False,
        "reducedMotion": False,
        "highContrast": False,
        "switchScan": False,
    }
    for acc in accommodations:
        flag = ACCOMMODATION_FLAGS.get(acc)
        if flag:
            flags[flag] = True
    # Baseline signals refine pacing supports.
    low_frustration_tolerance = baseline.get("frustration_tolerance") == "low"
    if low_frustration_tolerance:
        flags["breakReminders"] = True
        flags["confidenceGoal"] = True

    family_key = subject_family_key(resolved_subject)
    mastery = mastery_for_subject(brain, resolved_subject)
    # Baseline θ is stored under the CANONICAL subject key(s). The old lookup
    # used the display family key ("ela"), which no persisted row uses, so an
    # ELA learner's θ was never read (P04, N-B). For an umbrella tutor take the
    # lowest evidenced subdomain θ, mirroring ela_evidenced_minimum.
    thetas = _as_dict(baseline.get("subject_thetas"))
    theta: float | None = None
    for key in subject_theta_keys(resolved_subject):
        value = thetas.get(key)
        if _is_number(value) and value is not None:
            fv = float(value)
            theta = fv if theta is None else min(theta, fv)
    resolved_grade = resolve_grade_level(brain, grade_level)
    band = band_from_mastery(mastery, theta)

    supports = [chip for key, chip in SUPPORT_CHIPS.items() if flags.get(key)][:5]

    if low_frustration_tolerance:
        pacing = "slow"
    elif band == "above_grade":
        pacing = "fast"
    else:
        pacing = "moderate"

    mastery_by_skill: dict[str, int] = {}
    if mastery is not None:
        # floor(x + 0.5) matches JS Math.round (Python round() half-rounds to even).
        mastery_by_skill[family_key] = math.floor(mastery + 0.5)

    version = brain.get("version")

    return {
        "learnerTenantId": learner_tenant_id,
        "tutorSlug": tutor_slug,
        "subject": resolved_subject,
        "gradeLevel": resolved_grade,
        "targetGradeLevel": resolved_grade,
        "currentAbilityLevel": band,
        "difficultyBand": band,
        "masteryBySkill": mastery_by_skill,
        "confidenceBySkill": {},
        "strengths": [],
        "needs": [],
        "accommodations": accommodations,
        "preferredScaffolds": (
            ["visual_first", "worked_example"] if flags["visualsFirst"] else ["worked_example"]
        ),
        "pacing": pacing,
        "renderProfile": {
            **flags,
            "supports": supports,
            "brainLine": brain_line_for(band, flags),
        },
        "provenance": {
            "model": {"name": MODEL_NAME, "version": MODEL_VERSION},
            "brainStateVersion": version if _is_number(version) and isinstance(version, int) else None,
            "baselineAssessmentId": (
                baseline_assessment_id
                if baseline_assessment_id is not None
                else baseline.get("baseline_assessment_id")
            ),
            "baselineCompletedAt": baseline.get("baseline_completed_at"),
            "informantAssessments": list(informant_assessments or []),
        },
    }
