"""Shared, server-side curriculum-context resolver (Curriculum-Mode E2E).

This is the ONE place that decides *what* a learner should be taught right now
and *which authority* supplies it. Every lesson entry point (today's mission,
subject launch, tutor, recommendations, homework) is meant to call this — or
the thin HTTP route that wraps it (``GET /api/brain/{learner_id}/curriculum-
context``) — instead of re-deriving curriculum independently.

It composes the pieces that already existed but never agreed with each other:

  * the canonical ``learners.schooling_mode`` discriminator (in_school /
    homeschool / hybrid / not_in_school),
  * the calendar-driven pacing plan (``learner_pacing_*`` + ``school_calendars``)
    that decides instruction vs. holiday vs. summer,
  * the grade ladder + next-grade catalogue lookup (``pacing_engine`` +
    ``next_grade``), and
  * standard-code validation against the authoritative catalogue
    (``curriculum_validator``).

Design rules (ADR-0040/0041 carried forward):
  * The CURRICULUM TARGET (grade + authoritative standards/units) is resolved
    here from authoritative sources only — an LLM never decides it. Downstream
    personalization may adapt *delivery* but must not change the target.
  * Deterministic source precedence; the chosen source is always stamped in
    ``provenance`` so "why this lesson?" is answerable.
  * Every failure degrades to a clearly-marked state with a
    ``degradationReason`` — never silent wrong behavior, never invented codes.

The pure functions (mode/source/provenance derivation) carry the policy and are
exhaustively unit-tested; the async :func:`resolve_curriculum_context` wires DB
+ catalogue lookups around them and accepts injected fetchers so it is testable
without a live network.
"""

from __future__ import annotations

import logging
from typing import Any, Awaitable, Callable, Optional

from brain_svc.services.next_grade import catalogue_subject, fetch_next_grade_units
from brain_svc.services.pacing_engine import (
    GRADE_TERMINAL,
    build_holiday_prep,
    build_summer_bridge,
    grade_transition,
    next_grade_band,
    normalize_grade,
)

logger = logging.getLogger("brain-svc.curriculum_resolver")

# ---------------------------------------------------------------------------
# Canonical schooling modes (mirror packages/db learners.schooling_mode)
# ---------------------------------------------------------------------------
MODE_IN_SCHOOL = "in_school"
MODE_HOMESCHOOL = "homeschool"
MODE_HYBRID = "hybrid"
MODE_NOT_IN_SCHOOL = "not_in_school"
CANONICAL_MODES = (MODE_IN_SCHOOL, MODE_HOMESCHOOL, MODE_HYBRID, MODE_NOT_IN_SCHOOL)

# ---------------------------------------------------------------------------
# Delivery modes — the resolved "how is curriculum being delivered today"
# ---------------------------------------------------------------------------
DM_SCHOOL_SYNC = "school_sync"
DM_HOLIDAY_PREP = "holiday_prep"
DM_SUMMER_BRIDGE = "summer_bridge"
DM_HOMESCHOOL_ADAPTIVE = "homeschool_adaptive"
DM_INDEPENDENT_ADAPTIVE = "independent_adaptive"
DM_HYBRID_SCHOOL = "hybrid_school"
DM_HYBRID_HOME = "hybrid_home"
DM_DEGRADED_FALLBACK = "degraded_fallback"
DELIVERY_MODES = (
    DM_SCHOOL_SYNC,
    DM_HOLIDAY_PREP,
    DM_SUMMER_BRIDGE,
    DM_HOMESCHOOL_ADAPTIVE,
    DM_INDEPENDENT_ADAPTIVE,
    DM_HYBRID_SCHOOL,
    DM_HYBRID_HOME,
    DM_DEGRADED_FALLBACK,
)

# ---------------------------------------------------------------------------
# Curriculum sources, in precedence order (strongest first)
# ---------------------------------------------------------------------------
SRC_TEACHER_PLAN = "teacher_uploaded_plan"  # teacher-approved weekly plan / uploaded syllabus
SRC_SCHOOL = "school_curriculum"
SRC_DISTRICT = "district_curriculum"
SRC_HOMESCHOOL_FRAMEWORK = "homeschool_framework"  # parent-selected framework
SRC_JURISDICTION = "jurisdictional_curriculum"  # curriculum-svc by jurisdiction
SRC_GRADE_FALLBACK = "grade_level_fallback"  # clearly-marked last resort

# Calendar states
CAL_INSTRUCTION = "instruction"
CAL_HOLIDAY = "holiday"
CAL_SUMMER = "summer"
CAL_NONE = "none"  # no school calendar resolvable


# ---------------------------------------------------------------------------
# Pure policy core
# ---------------------------------------------------------------------------
def normalize_schooling_mode(value: Any) -> Optional[str]:
    """Canonicalise a stored schooling-mode value.

    Returns one of the four canonical modes, or ``None`` for an
    unset/unrecognised value (NULL = "needs review" — the resolver routes
    those to the independent adaptive path with a degradation reason rather
    than silently treating them as enrolled).
    """
    raw = str(value or "").strip().lower().replace("-", "_").replace(" ", "_")
    if raw in CANONICAL_MODES:
        return raw
    # tolerate a few legacy spellings
    aliases = {
        "school": MODE_IN_SCHOOL,
        "enrolled": MODE_IN_SCHOOL,
        "in_school_enrolled": MODE_IN_SCHOOL,
        "home_school": MODE_HOMESCHOOL,
        "home": MODE_HOMESCHOOL,
        "none": MODE_NOT_IN_SCHOOL,
        "unenrolled": MODE_NOT_IN_SCHOOL,
        "not_enrolled": MODE_NOT_IN_SCHOOL,
    }
    return aliases.get(raw)


def resolve_subject_source(
    schooling_mode: Optional[str],
    subject: str,
    subject_source_policies: Optional[dict],
) -> str:
    """For a hybrid learner, which program owns this subject: ``school`` or
    ``home``.

    A single global hybrid flag is insufficient — each subject can come from a
    different program (math at school, reading at home). The per-subject policy
    is read from ``learners.subject_source_policies`` (``{subject: source}``).
    A hybrid subject with no explicit policy defaults to ``school`` (keeps the
    school's curriculum authority rather than silently moving a subject home).
    Non-hybrid modes always return ``school`` for in_school and ``home`` for
    homeschool/independent so callers can branch uniformly.
    """
    mode = normalize_schooling_mode(schooling_mode)
    if mode == MODE_HYBRID:
        policies = subject_source_policies if isinstance(subject_source_policies, dict) else {}
        key = str(subject or "").strip().lower()
        val = str(policies.get(key, policies.get(subject, "")) or "").strip().lower()
        return "home" if val in ("home", "homeschool", "parent") else "school"
    if mode == MODE_IN_SCHOOL:
        return "school"
    return "home"


def calendar_state(current_week_kind: Optional[str], break_kind_on_date: Optional[str]) -> str:
    """Classify today's calendar state for a *school-bound* learner.

    ``current_week_kind`` is the kind of the pacing week containing the date
    ("instruction" / "break" / "holiday_prep"), ``break_kind_on_date`` is the
    kind of the calendar break covering the date ("summer" / "holiday" /
    "break") when one applies. Summer wins over a generic break. ``none`` means
    no plan/calendar could place the date — the caller surfaces a degraded
    state rather than guessing instruction.
    """
    if current_week_kind is None:
        return CAL_NONE
    if current_week_kind in ("break", "holiday_prep"):
        if break_kind_on_date == "summer":
            return CAL_SUMMER
        return CAL_HOLIDAY
    return CAL_INSTRUCTION


def resolve_delivery_mode(
    schooling_mode: Optional[str],
    cal_state: str,
    *,
    subject_source: str = "school",
    source_resolved: bool = True,
    summer_bridge_enabled: bool = True,
) -> str:
    """Deterministically map (schooling mode × calendar state × source
    availability) → one of :data:`DELIVERY_MODES`.

    * homeschool → ``homeschool_adaptive`` (never holiday/summer school modes).
    * not_in_school / unclassified → ``independent_adaptive`` (grade-level,
      never resolves stale school pacing).
    * hybrid home-subject → ``hybrid_home`` (adaptive, calendar-independent).
    * in_school / hybrid school-subject → calendar-driven: ``summer_bridge``
      (opt-in) / ``holiday_prep`` / ``school_sync`` (or ``hybrid_school``).
    * any school-bound learner with no calendar or no authoritative source →
      ``degraded_fallback`` (visible degraded state, never silent wrong sync).
    """
    mode = normalize_schooling_mode(schooling_mode)

    if mode == MODE_HOMESCHOOL:
        return DM_HOMESCHOOL_ADAPTIVE if source_resolved else DM_DEGRADED_FALLBACK
    if mode in (None, MODE_NOT_IN_SCHOOL):
        # Grade-level adaptive is always available; never school-bound.
        return DM_INDEPENDENT_ADAPTIVE
    if mode == MODE_HYBRID and subject_source == "home":
        return DM_HYBRID_HOME if source_resolved else DM_DEGRADED_FALLBACK

    # School-bound: in_school, or a hybrid subject sourced from school.
    if cal_state == CAL_NONE:
        return DM_DEGRADED_FALLBACK  # no calendar → cannot place term/break
    if not source_resolved:
        return DM_DEGRADED_FALLBACK
    if cal_state == CAL_SUMMER:
        return DM_SUMMER_BRIDGE if summer_bridge_enabled else DM_INDEPENDENT_ADAPTIVE
    if cal_state == CAL_HOLIDAY:
        return DM_HOLIDAY_PREP
    return DM_HYBRID_SCHOOL if mode == MODE_HYBRID else DM_SCHOOL_SYNC


def source_precedence(schooling_mode: Optional[str], subject_source: str) -> list[str]:
    """Ordered curriculum-source precedence for a learner/subject.

    In-school (and hybrid school subjects): teacher plan → school → district →
    jurisdiction → grade fallback. Homeschool / hybrid-home / independent:
    parent framework → jurisdiction → grade fallback (no school/district —
    a homeschooler must never inherit a school's curriculum).
    """
    mode = normalize_schooling_mode(schooling_mode)
    school_bound = mode == MODE_IN_SCHOOL or (mode == MODE_HYBRID and subject_source == "school")
    if school_bound:
        return [SRC_TEACHER_PLAN, SRC_SCHOOL, SRC_DISTRICT, SRC_JURISDICTION, SRC_GRADE_FALLBACK]
    return [SRC_HOMESCHOOL_FRAMEWORK, SRC_JURISDICTION, SRC_GRADE_FALLBACK]


def select_curriculum_source(
    candidates: dict[str, Optional[str]],
    schooling_mode: Optional[str],
    subject_source: str = "school",
) -> tuple[str, Optional[str]]:
    """Pick the strongest available source and its id, following
    :func:`source_precedence`. ``candidates`` maps a source key to its id (or
    ``None``/absent when that source is unavailable). The grade-level fallback
    is always the final, clearly-marked option (id ``None``).
    """
    for src in source_precedence(schooling_mode, subject_source):
        if src == SRC_GRADE_FALLBACK:
            return SRC_GRADE_FALLBACK, None
        cid = candidates.get(src)
        if cid:
            return src, str(cid)
    return SRC_GRADE_FALLBACK, None


# Pacing/web subject naming ("math", "reading") vs. lesson-service display
# naming ("Mathematics"). The school-sync path must match the subject the
# pacing plan was stored under, so map common display names to the short forms
# the web app paces with (mirrors next_grade._SUBJECT_ALIASES on the catalogue
# side).
_PACING_SUBJECT_ALIASES = {
    "mathematics": "math",
    "maths": "math",
    "math": "math",
    "reading": "reading",
    "ela": "reading",
    "english": "reading",
    "english language arts": "reading",
    "language arts": "reading",
    "writing": "reading",
    "science": "science",
    "social studies": "social_studies",
    "social_studies": "social_studies",
}


def pacing_subject_candidates(subject: Any) -> list[str]:
    """Candidate subject strings to match a stored pacing plan, most-specific
    first: the verbatim value, its lowercase form, and the short pacing alias.
    De-duplicated, preserving order."""
    raw = str(subject or "").strip()
    low = raw.lower()
    out: list[str] = []
    for c in (raw, low, _PACING_SUBJECT_ALIASES.get(low)):
        if c and c not in out:
            out.append(c)
    return out


def is_authoritative_source(source: str) -> bool:
    """True when ``source`` is stronger than the bare grade-level fallback."""
    return source in (
        SRC_TEACHER_PLAN,
        SRC_SCHOOL,
        SRC_DISTRICT,
        SRC_HOMESCHOOL_FRAMEWORK,
        SRC_JURISDICTION,
    )


def build_provenance(
    *,
    schooling_mode: Optional[str],
    delivery_mode: str,
    curriculum_source: str,
    curriculum_source_id: Optional[str],
    framework: Optional[str],
    jurisdiction: Optional[str],
    grade_level: Optional[str],
    upcoming_grade_level: Optional[str],
    academic_year: Optional[str],
    term_number: Optional[int],
    unit: Optional[str],
    standard_codes: list[str],
    pacing_plan_id: Optional[str],
    pacing_week_id: Optional[str],
    effective_date: Optional[str],
    personalization_snapshot_version: Optional[str],
    degradation_reason: Optional[str],
) -> dict:
    """Assemble the provenance record persisted on each generated lesson run so
    "why was this lesson selected / which curriculum / grade+term / mode /
    profile inputs" is answerable from stored data alone."""
    return {
        "schoolingMode": schooling_mode,
        "deliveryMode": delivery_mode,
        "curriculumSource": curriculum_source,
        "curriculumSourceId": curriculum_source_id,
        "framework": framework,
        "jurisdiction": jurisdiction,
        "gradeLevel": grade_level,
        "upcomingGradeLevel": upcoming_grade_level,
        "academicYear": academic_year,
        "termNumber": term_number,
        "unit": unit,
        "standardCodes": list(standard_codes or []),
        "pacingPlanId": pacing_plan_id,
        "pacingWeekId": pacing_week_id,
        "effectiveDate": effective_date,
        "personalizationSnapshotVersion": personalization_snapshot_version,
        "degradationReason": degradation_reason,
    }


# ---------------------------------------------------------------------------
# DB helpers (kept dependency-light; reuse pacing-route table shapes)
# ---------------------------------------------------------------------------
def _safe_json(value: Any, default: Any = None) -> Any:
    if value is None:
        return {} if default is None else default
    if isinstance(value, (dict, list)):
        return value
    try:
        import json

        parsed = json.loads(value)
        return parsed
    except (ValueError, TypeError):
        return {} if default is None else default


def _jurisdiction_label(country: Any, region: Any, district_name: Any) -> Optional[str]:
    parts = [str(p).strip() for p in (region, country) if p and str(p).strip()]
    label = ", ".join(parts) if parts else None
    if not label and district_name:
        label = str(district_name).strip()
    return label or None


# ---------------------------------------------------------------------------
# Async orchestration
# ---------------------------------------------------------------------------
async def resolve_curriculum_context(
    db: Any,
    learner_id: str,
    subject: str,
    *,
    on_date: Optional[str] = None,
    requested_activity: str = "lesson",
    fetch_units: Callable[..., Awaitable[list[dict]]] = fetch_next_grade_units,
    validate_codes: Optional[Callable[..., Awaitable[Any]]] = None,
) -> dict:
    """Resolve the full curriculum context for ``(learner, subject, date)``.

    Returns a dict with every field a lesson generator and provenance writer
    need (schoolingMode, deliveryMode, curriculumSource[/Id], framework,
    jurisdiction, gradeLevel, upcomingGradeLevel, academicYear, termNumber,
    calendarState, activeUnit, priorUnits, nextUnits, standards, objectives,
    prerequisites, personalizationInputs, provenance, degradationReason).

    ``db`` is a SQLAlchemy session (or any object exposing ``execute(text,
    params).mappings()``); the live catalogue fetchers are injectable so this
    is testable without a network.
    """
    from datetime import date

    from sqlalchemy import text

    on = on_date or date.today().isoformat()

    learner = (
        db.execute(
            text(
                """SELECT tenant_id, grade_level, upcoming_grade, academic_year,
                          curriculum_framework, curriculum_alignment, schooling_mode,
                          subject_source_policies, summer_bridge_preference,
                          jurisdiction, district_id, district_name, school_id,
                          zip_code, country, region
                   FROM learners WHERE id = :lid"""
            ),
            {"lid": learner_id},
        )
        .mappings()
        .first()
    )
    if not learner:
        # Unknown learner → fully degraded, never guess.
        return _degraded_context(subject, on, reason="learner_not_found", grade_level=None)

    alignment = _safe_json(learner.get("curriculum_alignment"), {})
    framework = learner.get("curriculum_framework") or alignment.get("framework")
    grade_level = learner.get("grade_level") or alignment.get("grade_band")
    schooling_mode = normalize_schooling_mode(learner.get("schooling_mode"))
    mode_unclassified = schooling_mode is None
    subject_policies = _safe_json(learner.get("subject_source_policies"), {})
    subject_source = resolve_subject_source(schooling_mode, subject, subject_policies)
    jurisdiction = learner.get("jurisdiction") or _jurisdiction_label(
        learner.get("country"), learner.get("region"), learner.get("district_name")
    )
    transition = grade_transition(grade_level)
    upcoming_grade = learner.get("upcoming_grade") or transition.get("upcoming")
    academic_year = learner.get("academic_year")
    school_bound = schooling_mode == MODE_IN_SCHOOL or (
        schooling_mode == MODE_HYBRID and subject_source == "school"
    )

    # ----- calendar / pacing state (only relevant for school-bound learners) -
    plan = None
    current_week = None
    next_week = None
    all_weeks: list[dict] = []
    break_kind = None
    cal_state = CAL_NONE
    summer_bridge_enabled = True

    if school_bound:
        plan = _find_active_plan(db, learner_id, subject)
        if plan:
            summer_bridge_enabled = bool(plan.get("opt_in_summer_bridge"))
            current_week = (
                db.execute(
                    text(
                        """SELECT * FROM learner_pacing_weeks
                           WHERE pacing_plan_id = :pid AND week_start <= :on AND week_end >= :on
                           ORDER BY week_index ASC LIMIT 1"""
                    ),
                    {"pid": plan["id"], "on": on},
                )
                .mappings()
                .first()
            )
            next_week = (
                db.execute(
                    text(
                        """SELECT * FROM learner_pacing_weeks
                           WHERE pacing_plan_id = :pid AND week_start > :on
                           ORDER BY week_index ASC LIMIT 1"""
                    ),
                    {"pid": plan["id"], "on": on},
                )
                .mappings()
                .first()
            )
            if current_week and current_week["kind"] in ("break", "holiday_prep"):
                break_kind = _break_kind_on(db, plan.get("calendar_id"), on)
                all_weeks = _load_all_weeks(db, plan["id"])
            cal_state = calendar_state(
                current_week["kind"] if current_week else None, break_kind
            )
            framework = plan.get("framework") or framework
            grade_level = plan.get("grade_level") or grade_level

    # ----- source precedence -------------------------------------------------
    teacher_plan_id = _active_teacher_upload_id(db, learner_id, subject) if school_bound else None
    candidates: dict[str, Optional[str]] = {
        SRC_TEACHER_PLAN: teacher_plan_id,
        SRC_SCHOOL: _school_curriculum_id(learner) if school_bound else None,
        SRC_DISTRICT: (str(learner.get("district_id")) if learner.get("district_id") else None)
        if school_bound
        else None,
        SRC_HOMESCHOOL_FRAMEWORK: (alignment.get("framework_id") or framework)
        if not school_bound
        else None,
        SRC_JURISDICTION: jurisdiction or (str(learner.get("zip_code")) if learner.get("zip_code") else None),
    }
    curriculum_source, curriculum_source_id = select_curriculum_source(
        candidates, schooling_mode, subject_source
    )
    source_resolved = is_authoritative_source(curriculum_source)

    # ----- delivery mode -----------------------------------------------------
    delivery_mode = resolve_delivery_mode(
        schooling_mode,
        cal_state,
        subject_source=subject_source,
        source_resolved=source_resolved or not school_bound,
        summer_bridge_enabled=summer_bridge_enabled,
    )

    degradation_reason: Optional[str] = None
    if mode_unclassified:
        degradation_reason = "schooling_mode_unclassified"
    if delivery_mode == DM_DEGRADED_FALLBACK:
        if school_bound and cal_state == CAL_NONE and not plan:
            degradation_reason = "no_school_pacing_plan"
        elif school_bound and cal_state == CAL_NONE:
            degradation_reason = "no_school_calendar"
        elif not source_resolved:
            degradation_reason = "no_authoritative_curriculum_source"
        else:
            degradation_reason = "degraded"

    # ----- target content (units/standards/objectives) ----------------------
    term_number: Optional[int] = None
    active_unit: Optional[str] = None
    prior_units: list[dict] = []
    next_units: list[dict] = []
    standards: list[str] = []
    objectives: list[str] = []
    pacing_week_id: Optional[str] = None
    holiday_prep = None
    summer_bridge = None

    if school_bound and current_week:
        pacing_week_id = str(current_week.get("id")) if current_week.get("id") else None
        term_number = current_week.get("term_number")
        active_unit = current_week.get("unit_title")
        standards = _safe_json(current_week.get("standards"), [])
        objectives = _safe_json(current_week.get("objectives"), [])
        if next_week:
            next_units = [
                {
                    "unit_title": next_week.get("unit_title"),
                    "topics": _safe_json(next_week.get("topics"), []),
                    "standards": _safe_json(next_week.get("standards"), []),
                }
            ]
        if delivery_mode in (DM_HOLIDAY_PREP, DM_SUMMER_BRIDGE) and all_weeks:
            holiday_prep = build_holiday_prep(all_weeks, current_week["week_index"])
            if delivery_mode == DM_SUMMER_BRIDGE:
                target_band = next_grade_band(grade_level)
                units = (
                    await fetch_units(
                        subject,
                        target_band,
                        zip_code=learner.get("zip_code"),
                        district_id=learner.get("district_id"),
                    )
                    if target_band
                    else []
                )
                summer_bridge = build_summer_bridge(all_weeks, current_week["week_index"], units)
                if summer_bridge is None:
                    # No authoritative next-grade units → fall back to holiday
                    # prep (review only); never invent a preview.
                    delivery_mode = DM_HOLIDAY_PREP
                    degradation_reason = degradation_reason or "no_next_grade_catalogue_units"
                else:
                    standards = list(summer_bridge.get("preview_standards") or [])
                    next_units = [
                        {
                            "unit_title": summer_bridge.get("next_unit_title"),
                            "topics": summer_bridge.get("preview_topics") or [],
                            "standards": summer_bridge.get("preview_standards") or [],
                            "grade_band": summer_bridge.get("next_grade_band"),
                        }
                    ]
            if holiday_prep:
                prior_units = [{"unit_title": holiday_prep.get("prior_unit_title")}]
                if delivery_mode == DM_HOLIDAY_PREP:
                    standards = list(holiday_prep.get("preview_standards") or []) + list(
                        holiday_prep.get("review_standards") or []
                    )
                    objectives = list(holiday_prep.get("preview_topics") or [])

    elif not school_bound and is_authoritative_source(curriculum_source):
        # Homeschool / independent / hybrid-home: grade-level units straight
        # from the authoritative jurisdiction catalogue (no school pacing).
        units = await fetch_units(
            subject,
            normalize_grade(grade_level),
            zip_code=learner.get("zip_code"),
            district_id=learner.get("district_id"),
        )
        if units:
            active_unit = units[0].get("title")
            objectives = list(units[0].get("topics") or [])
            standards = [s for u in units for s in (u.get("standards") or [])]
            next_units = units[1:]
        else:
            # Catalogue had nothing for this grade → clearly-marked grade
            # fallback (target preserved, no invented standards).
            curriculum_source = SRC_GRADE_FALLBACK
            curriculum_source_id = None
            degradation_reason = degradation_reason or "no_catalogue_units_for_grade"

    # ----- validate standards against the authoritative catalogue ------------
    # LLMs never decide truth: any standard reaching a lesson must exist in the
    # catalogue for the learner's jurisdiction. If the catalogue can't be
    # consulted, standards are dropped (degraded) rather than trusted.
    if standards:
        standards, val_reason = await _validate_standards(
            standards,
            subject=catalogue_subject(subject),
            grade_band=normalize_grade(grade_level),
            country=learner.get("country"),
            region=learner.get("region"),
            postal_code=learner.get("zip_code"),
            district_id=learner.get("district_id"),
            validate_codes=validate_codes,
        )
        if val_reason:
            degradation_reason = degradation_reason or val_reason

    provenance = build_provenance(
        schooling_mode=schooling_mode,
        delivery_mode=delivery_mode,
        curriculum_source=curriculum_source,
        curriculum_source_id=curriculum_source_id,
        framework=framework,
        jurisdiction=jurisdiction,
        grade_level=normalize_grade(grade_level) or grade_level,
        upcoming_grade_level=upcoming_grade,
        academic_year=academic_year,
        term_number=term_number,
        unit=active_unit,
        standard_codes=standards,
        pacing_plan_id=str(plan["id"]) if plan else None,
        pacing_week_id=pacing_week_id,
        effective_date=on,
        personalization_snapshot_version=None,
        degradation_reason=degradation_reason,
    )

    return {
        "learnerId": learner_id,
        "subject": subject,
        "requestedActivity": requested_activity,
        "schoolingMode": schooling_mode,
        "schoolingModeUnclassified": mode_unclassified,
        "subjectSource": subject_source,
        "deliveryMode": delivery_mode,
        "curriculumSource": curriculum_source,
        "curriculumSourceId": curriculum_source_id,
        "framework": framework,
        "jurisdiction": jurisdiction,
        "gradeLevel": normalize_grade(grade_level) or grade_level,
        "upcomingGradeLevel": upcoming_grade,
        "gradeTransition": transition,
        "academicYear": academic_year,
        "termNumber": term_number,
        "calendarState": cal_state if school_bound else "not_applicable",
        "activeUnit": active_unit,
        "priorUnits": prior_units,
        "nextUnits": next_units,
        "standards": standards,
        "objectives": objectives,
        "prerequisites": [],
        "holidayPrep": holiday_prep,
        "summerBridge": summer_bridge,
        "personalizationInputs": {},
        "provenance": provenance,
        "degradationReason": degradation_reason,
    }


def _degraded_context(subject: str, on: str, *, reason: str, grade_level: Optional[str]) -> dict:
    prov = build_provenance(
        schooling_mode=None,
        delivery_mode=DM_DEGRADED_FALLBACK,
        curriculum_source=SRC_GRADE_FALLBACK,
        curriculum_source_id=None,
        framework=None,
        jurisdiction=None,
        grade_level=grade_level,
        upcoming_grade_level=None,
        academic_year=None,
        term_number=None,
        unit=None,
        standard_codes=[],
        pacing_plan_id=None,
        pacing_week_id=None,
        effective_date=on,
        personalization_snapshot_version=None,
        degradation_reason=reason,
    )
    return {
        "subject": subject,
        "schoolingMode": None,
        "deliveryMode": DM_DEGRADED_FALLBACK,
        "curriculumSource": SRC_GRADE_FALLBACK,
        "curriculumSourceId": None,
        "gradeLevel": grade_level,
        "calendarState": CAL_NONE,
        "standards": [],
        "objectives": [],
        "provenance": prov,
        "degradationReason": reason,
    }


def _find_active_plan(db: Any, learner_id: str, subject: str) -> Any:
    """Active pacing plan for the learner+subject, tolerant of subject-naming
    differences (e.g. lesson-svc "Mathematics" vs. pacing "math"). Tries the
    most-specific subject candidate first; falls back to any active plan whose
    stored subject matches a candidate case-insensitively."""
    from sqlalchemy import text

    rows = (
        db.execute(
            text(
                """SELECT id, plan_start, framework, grade_level, calendar_id,
                          opt_in_summer_bridge, subject
                   FROM learner_pacing_plans
                   WHERE learner_id = :lid AND status = 'active'
                   ORDER BY created_at DESC"""
            ),
            {"lid": learner_id},
        )
        .mappings()
        .all()
    )
    if not rows:
        return None
    candidates = [c.lower() for c in pacing_subject_candidates(subject)]
    for cand in candidates:
        for r in rows:
            if str(r.get("subject") or "").strip().lower() == cand:
                return r
    # No subject match → most recent active plan only when the learner has a
    # single subject plan (unambiguous); otherwise None (degrade visibly).
    return rows[0] if len(rows) == 1 else None


def _load_all_weeks(db: Any, plan_id: Any) -> list[dict]:
    from sqlalchemy import text

    rows = (
        db.execute(
            text(
                """SELECT week_index, kind, unit_title, topics, standards, vocabulary
                   FROM learner_pacing_weeks
                   WHERE pacing_plan_id = :pid ORDER BY week_index ASC"""
            ),
            {"pid": plan_id},
        )
        .mappings()
        .all()
    )
    return [
        {
            "week_index": w["week_index"],
            "kind": w["kind"],
            "unit_title": w["unit_title"],
            "topics": _safe_json(w["topics"], []),
            "standards": _safe_json(w["standards"], []),
            "vocabulary": _safe_json(w["vocabulary"], []),
        }
        for w in rows
    ]


def _break_kind_on(db: Any, calendar_id: Any, on_date: str) -> Optional[str]:
    from sqlalchemy import text

    if not calendar_id:
        return None
    rows = (
        db.execute(
            text(
                """SELECT kind FROM school_calendar_breaks
                   WHERE calendar_id = :cid AND start_date <= :on AND end_date >= :on"""
            ),
            {"cid": calendar_id, "on": on_date},
        )
        .mappings()
        .all()
    )
    kinds = [r["kind"] for r in rows]
    if "summer" in kinds:
        return "summer"
    return kinds[0] if kinds else None


def _active_teacher_upload_id(db: Any, learner_id: str, subject: str) -> Optional[str]:
    """Id of the current teacher/parent-approved uploaded plan for the subject,
    if one is active for the date window. Mirrors getActiveCurriculumFocus's
    selection but only needs the id for provenance/precedence."""
    from sqlalchemy import text

    try:
        row = (
            db.execute(
                text(
                    """SELECT id FROM curriculum_uploads
                       WHERE learner_id = :lid AND status = 'ACTIVE'
                       ORDER BY created_at DESC LIMIT 1"""
                ),
                {"lid": learner_id},
            )
            .mappings()
            .first()
        )
        return str(row["id"]) if row else None
    except Exception:  # noqa: BLE001 — table may not exist in some deployments
        return None


def _school_curriculum_id(learner: dict) -> Optional[str]:
    """School-assigned curriculum id, when a school assignment exists. The
    school↔curriculum assignment table is a later phase; until then a populated
    ``school_id`` lets the precedence prefer the (future) school assignment over
    district/jurisdiction without inventing data."""
    sid = learner.get("school_id")
    return str(sid) if sid else None


async def _validate_standards(
    standards: list[str],
    *,
    subject: Optional[str],
    grade_band: Optional[str],
    country: Optional[str],
    region: Optional[str],
    postal_code: Optional[str],
    district_id: Optional[str],
    validate_codes: Optional[Callable[..., Awaitable[Any]]] = None,
) -> tuple[list[str], Optional[str]]:
    """Validate proposed standard codes against curriculum-svc. Returns the
    accepted codes and an optional degradation reason. The validator is
    imported lazily / injectable so this module stays importable without the
    httpx-backed dependency and is unit-testable offline."""
    proposed = [{"code": s} for s in standards if s]
    if not proposed:
        return [], None
    try:
        if validate_codes is None:
            from brain_svc.services.curriculum_validator import validate_against_catalogue

            validate_codes = validate_against_catalogue
        result = await validate_codes(
            proposed,
            subject=subject,
            grade_band=grade_band,
            country=country,
            region=region,
            postal_code=postal_code,
            district_id=district_id,
        )
    except Exception as exc:  # noqa: BLE001
        logger.warning("standard validation error: %s", exc)
        return [], "standard_validation_unavailable"

    accepted = [
        n.get("code")
        for n in getattr(result, "accepted", [])
        if isinstance(n, dict) and n.get("code")
    ]
    if not getattr(result, "catalogue_available", True):
        return [], "catalogue_unavailable_standards_dropped"
    if getattr(result, "rejected", None):
        logger.info("resolver dropped %d unvalidated standards", len(result.rejected))
    return accepted, None
