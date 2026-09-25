"""Tutor-adaptation profile derivation — the versioned "adaptation-profile-v1"
model behind ``GET /api/brain/{learner_id}/tutor-adaptation/{tutor_slug}``.

PURE functions only (no DB, no I/O): the route layer loads the rows and this
module derives the profile. The derivation MIRRORS the deterministic in-engine
fallback in ``packages/lesson-shell/src/adaptation.ts`` — same accommodation →
flag map, same functioning-level floors, same mastery/theta banding, same
pacing rules and the same learner-safe authored strings — so both pathways
produce the same ``TutorAdaptationProfile`` shape (camelCase JSON, see
``packages/lesson-shell/src/types.ts``).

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

SUPPORTED_LEVELS = {"SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"}
HEAVY_SUPPORT_LEVELS = {"LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"}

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


# The ability ladder the baseline θ sits on (mirror of @aivo/scoring
# BASELINE_CORE_V2_GRADE_LADDER) and the served delivery policy's θ boundaries
# (DELIVERY_THETA_BOUNDARIES). Four-area Discovery P04, N-B: bands are relative
# to the ENROLLED grade, and the ELA θ is read under the canonical subdomain
# keys, not the display family key "ela".
_LADDER_ANCHOR_GRADE = 4
_LADDER_LOGITS_PER_GRADE = 0.55
_DELIVERY_THETA_BOUNDARIES = (0.4, -0.3, -1.0)
_GRADE_BANDS = ("K", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12")

# Baseline θ is stored under the CANONICAL subject key(s); the display family
# key ("ela") is never a persisted θ key, so an ELA learner's θ was never read.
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


def _normalize_grade_band(grade: object) -> str | None:
    """Minimal mirror of @aivo/scoring ``normalizeGradeBand`` (K + 1..12)."""
    if grade is None:
        return None
    text = str(grade).strip().lower()
    if not text:
        return None
    if text in ("k", "0", "kindergarten", "pre-k", "prek"):
        return "K"
    m = re.match(r"^(?:grade|year|gr|g)?\s*(\d{1,2})(?:st|nd|rd|th)?$", text)
    if m:
        n = int(m.group(1))
        if n == 0:
            return "K"
        if 1 <= n <= 12:
            return _GRADE_BANDS[n]
    return None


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


def _band_from_theta(theta: float, enrolled_grade: object = None) -> str:
    enrolled_band = _normalize_grade_band(enrolled_grade)
    if enrolled_band is not None:
        # Enrolled grade known: anchor θ to the learner's own grade on the
        # ability ladder so the band means "below / on / above MY grade",
        # using the served delivery policy's named boundaries.
        relative = theta - (
            _GRADE_BANDS.index(enrolled_band) - _LADDER_ANCHOR_GRADE
        ) * _LADDER_LOGITS_PER_GRADE
        above, on, approaching = _DELIVERY_THETA_BOUNDARIES
        if relative >= above:
            return "above_grade"
        if relative >= on:
            return "on_grade"
        if relative >= approaching:
            return "approaching_grade"
        return "below_grade"
    # No enrolled grade to anchor to: preserve the legacy raw-θ reading.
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


def band_from_mastery(mastery: float | None, theta: object = None, enrolled_grade: object = None) -> str:
    """Mirror of adaptation.ts ``bandFromMastery``: a numeric baseline theta
    overrides the mastery-derived band, banded relative to the enrolled grade
    when it is known (four-area Discovery P04, N-B)."""
    if _is_number(theta):
        return _band_from_theta(float(theta), enrolled_grade)  # type: ignore[arg-type]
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
) -> dict:
    """Derive the camelCase ``TutorAdaptationProfile`` payload.

    ``brain`` is the snake_case brain_states row snapshot (mastery_levels,
    functioning_level_profile, active_accommodations, curriculum_alignment,
    version); ``baseline`` is the optional learner_profiles snapshot
    (subject_thetas, baseline_completed_at, frustration_tolerance).
    """
    resolved_subject = subject or TUTOR_SUBJECTS.get(tutor_slug)
    if not resolved_subject:
        raise ValueError(f"unknown tutor slug: {tutor_slug}")

    brain = brain or {}
    baseline = baseline or {}
    level = str(_as_dict(brain.get("functioning_level_profile")).get("level") or "STANDARD").upper()
    accommodations = normalize_accommodations(_as_list(brain.get("active_accommodations")))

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
    # Functioning-level floor: supported profiles always get the core supports
    # even when accommodations were never itemized.
    if level in SUPPORTED_LEVELS:
        flags["chunking"] = True
        flags["visualsFirst"] = True
        flags["breakReminders"] = True
    if level in HEAVY_SUPPORT_LEVELS:
        flags["readAloudAuto"] = True
        flags["reducedChoices"] = True
        flags["largeText"] = True
        flags["simplifiedCopy"] = True
        flags["confidenceGoal"] = True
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
    band = band_from_mastery(mastery, theta, resolved_grade)

    supports = [chip for key, chip in SUPPORT_CHIPS.items() if flags.get(key)][:5]

    if level in HEAVY_SUPPORT_LEVELS or low_frustration_tolerance:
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
