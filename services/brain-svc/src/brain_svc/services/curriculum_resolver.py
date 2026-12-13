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

import asyncio
import hashlib
import json
import logging
import os
import re
import time
from collections.abc import Awaitable, Callable
from datetime import date, datetime, timedelta
from typing import Any, Literal, TypedDict
from zoneinfo import ZoneInfo

from sqlalchemy import text

from brain_svc._observability import inc_counter, record_histogram
from brain_svc.services.calendar_resolution import (
    break_covering,
    first_school_day_after,
    is_term_school_day,
    resolve_effective_calendar,
    resolve_effective_calendar_row,
)
from brain_svc.services.next_grade import (
    ZIP_STATUS_RESOLVED,
    catalogue_district_id,
    catalogue_subject,
    ccss_short_code,
    crosswalk_code,
    fetch_next_grade_units,
    fetch_zip_jurisdiction,
    is_state_skill,
    learner_catalogue_location,
    normalize_us_zip,
)
from brain_svc.services.pacing_engine import (
    BREAK_WEEK_KINDS,
    WEEK_KIND_INSTRUCTION,
    WEEK_KIND_SUMMER,
    build_holiday_prep,
    build_summer_bridge,
    grade_transition,
    next_delivery_band,
    normalize_grade,
)

logger = logging.getLogger("brain-svc.curriculum_resolver")

# Version stamp persisted in provenance so every stored decision names the
# exact resolver composition that produced it.
RESOLVER_VERSION = "curriculum-resolver/2"

# ---------------------------------------------------------------------------
# Resolution states + typed store failures (syllabus-sync hardening, WS2)
# ---------------------------------------------------------------------------
RES_RESOLVED = "resolved"
RES_DEGRADED = "degraded"
RES_UNAVAILABLE = "unavailable"
RESOLUTION_STATES = (RES_RESOLVED, RES_DEGRADED, RES_UNAVAILABLE)

CurriculumHonestyState = Literal["aligned", "label_only", "stand_in", "fallback", "unavailable"]


class StandardsStandIn(TypedDict):
    framework: str
    reason: str


class CurriculumSourceHonesty(TypedDict):
    state: CurriculumHonestyState
    fallbackUsed: bool
    standardsStandIn: StandardsStandIn | None
    unverifiedStandards: list[str]


# Degradation reasons that a client may retry (infrastructure/freshness);
# everything else is a data/state fact retrying will not change.
RETRYABLE_DEGRADATION_REASONS = frozenset(
    {
        "resolver_unavailable",
        "resolver_error",
        "standard_validation_unavailable",
        "catalogue_unavailable_standards_dropped",
    }
)


def is_retryable_reason(reason: str | None) -> bool:
    return reason in RETRYABLE_DEGRADATION_REASONS


class ResolverStoreError(Exception):
    """A resolver data-store read failed. This is an infrastructure error —
    it must surface as a typed, retryable `unavailable` state, NEVER as a
    silent "no curriculum" / grade-level fallback (invariant 15)."""

    def __init__(self, op: str, cause: Exception | None = None):
        super().__init__(f"resolver store read failed: {op}")
        self.op = op
        self.cause = cause


def _store_failure(op: str, exc: Exception) -> ResolverStoreError:
    """Log + count a store failure and build the typed error. One seam so
    every failure is observable the same way (structured log + metric)."""
    logger.error(
        "curriculum_resolver_store_error",
        extra={"op": op, "error": str(exc)[:500]},
    )
    inc_counter("brain_curriculum_resolver_failures_total", {"op": op})
    return ResolverStoreError(op, exc)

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

# ---------------------------------------------------------------------------
# BX10 phase 2 — internal source TIERS (contract B.2). The wire
# ``curriculumSource`` vocabulary above is closed (CURRICULUM_TARGET_SOURCES);
# the finer tier rides beside it as ``curriculumSourceTier`` /
# ``provenance.sourceTier``. Both ``zip_jurisdiction`` and
# ``jurisdiction_label`` serialize as ``jurisdictional_curriculum``.
#
# PRODUCT POLICY (D-30, 2026-10-25): every learner — homeschoolers included —
# is taught to the standards of the state their ZIP resolves to. The
# ``zip_jurisdiction`` tier sits below teacher / school / district
# assignments and above the bare jurisdiction label and the grade fallback;
# for home modes it sits ABOVE the parent-selected framework label (there is
# no family framework override). The framework label still applies when the
# ZIP cannot decide (no ZIP, a ZIP spanning districts, an unmapped ZIP).
# ---------------------------------------------------------------------------
TIER_TEACHER_PLAN = "teacher_plan"
TIER_SCHOOL = "school"
TIER_DISTRICT = "district"
TIER_ZIP_JURISDICTION = "zip_jurisdiction"
TIER_JURISDICTION_LABEL = "jurisdiction_label"
TIER_HOMESCHOOL_FRAMEWORK = "homeschool_framework"
TIER_GRADE_FALLBACK = "grade_fallback"
SOURCE_TIERS = (
    TIER_TEACHER_PLAN,
    TIER_SCHOOL,
    TIER_DISTRICT,
    TIER_ZIP_JURISDICTION,
    TIER_JURISDICTION_LABEL,
    TIER_HOMESCHOOL_FRAMEWORK,
    TIER_GRADE_FALLBACK,
)
_TIER_TO_SOURCE = {
    TIER_TEACHER_PLAN: SRC_TEACHER_PLAN,
    TIER_SCHOOL: SRC_SCHOOL,
    TIER_DISTRICT: SRC_DISTRICT,
    TIER_ZIP_JURISDICTION: SRC_JURISDICTION,
    TIER_JURISDICTION_LABEL: SRC_JURISDICTION,
    TIER_HOMESCHOOL_FRAMEWORK: SRC_HOMESCHOOL_FRAMEWORK,
    TIER_GRADE_FALLBACK: SRC_GRADE_FALLBACK,
}

# Calendar states
CAL_INSTRUCTION = "instruction"
CAL_HOLIDAY = "holiday"
CAL_SUMMER = "summer"
CAL_NONE = "none"  # no school calendar resolvable


# ---------------------------------------------------------------------------
# Pure policy core
# ---------------------------------------------------------------------------
def normalize_schooling_mode(value: Any) -> str | None:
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
    schooling_mode: str | None,
    subject: str,
    subject_source_policies: dict | None,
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


def calendar_state(current_week_kind: str | None, break_kind_on_date: str | None) -> str:
    """Classify today's calendar state for a *school-bound* learner.

    ``current_week_kind`` is the kind of the pacing week containing the date
    ("instruction" / "break" / "holiday_prep"), ``break_kind_on_date`` is the
    kind of the calendar break covering the date ("summer" / "holiday" /
    "break") when one applies. Summer wins over a generic break. ``none`` means
    no plan/calendar could place the date — the caller surfaces a degraded
    state rather than guessing instruction.

    BX08: break detection is DAY-level and calendar-driven — a break covering
    the date (``break_kind_on_date``, from the learner's effective calendar)
    places it even when no pacing week covers it (the trailing summer) or the
    pacing week predates the break (a family learning period added later).
    A ``summer`` pacing week is summer regardless of the day's break kind —
    but :func:`_pacing_state` never asks for an in-term school day the
    effective calendar places (a partial break week's school days are
    instruction), so the week kind only decides days no calendar can place.
    """
    week_is_break = current_week_kind in BREAK_WEEK_KINDS
    if week_is_break or break_kind_on_date:
        if current_week_kind == WEEK_KIND_SUMMER or break_kind_on_date == "summer":
            return CAL_SUMMER
        return CAL_HOLIDAY
    if current_week_kind is None:
        return CAL_NONE
    return CAL_INSTRUCTION


def resolve_delivery_mode(
    schooling_mode: str | None,
    cal_state: str,
    *,
    subject_source: str = "school",
    source_resolved: bool = True,
    summer_bridge_enabled: bool = True,
) -> str:
    """Deterministically map (schooling mode x calendar state x source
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
    return _school_bound_delivery_mode(mode, cal_state, source_resolved, summer_bridge_enabled)


def _school_bound_delivery_mode(
    mode: str, cal_state: str, source_resolved: bool, summer_bridge_enabled: bool
) -> str:
    """Calendar-driven leg of :func:`resolve_delivery_mode` for school-bound
    learners (in_school, or a hybrid subject sourced from school)."""
    if cal_state == CAL_NONE:
        return DM_DEGRADED_FALLBACK  # no calendar → cannot place term/break
    if not source_resolved:
        return DM_DEGRADED_FALLBACK
    if cal_state == CAL_SUMMER:
        return DM_SUMMER_BRIDGE if summer_bridge_enabled else DM_INDEPENDENT_ADAPTIVE
    if cal_state == CAL_HOLIDAY:
        return DM_HOLIDAY_PREP
    return DM_HYBRID_SCHOOL if mode == MODE_HYBRID else DM_SCHOOL_SYNC


def source_precedence(schooling_mode: str | None, subject_source: str) -> list[str]:
    """Ordered curriculum-source precedence for a learner/subject.

    In-school (and hybrid school subjects): teacher plan → school → district →
    jurisdiction → grade fallback. Homeschool / hybrid-home / independent:
    published plan → parent framework → jurisdiction → grade fallback (no
    school/district — a homeschooler must never inherit a school's
    curriculum). F12-5: the home-mode plan tier is the SAME
    ``teacher_uploaded_plan`` tier, fed only by LEARNER-scope published
    assignments (an accepted teacher's or the parent_homeschool authority's
    published upload) — a published plan outranks the bare framework label
    in every entry point, not just school mode.
    """
    mode = normalize_schooling_mode(schooling_mode)
    school_bound = mode == MODE_IN_SCHOOL or (mode == MODE_HYBRID and subject_source == "school")
    if school_bound:
        return [SRC_TEACHER_PLAN, SRC_SCHOOL, SRC_DISTRICT, SRC_JURISDICTION, SRC_GRADE_FALLBACK]
    return [SRC_TEACHER_PLAN, SRC_HOMESCHOOL_FRAMEWORK, SRC_JURISDICTION, SRC_GRADE_FALLBACK]


def select_curriculum_source(
    candidates: dict[str, str | None],
    schooling_mode: str | None,
    subject_source: str = "school",
) -> tuple[str, str | None]:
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


def source_tier_precedence(schooling_mode: str | None, subject_source: str) -> list[str]:
    """Ordered source TIERS (BX10 phase 2, contract B.2), strongest first.

    School-bound (in_school, hybrid school subject): teacher plan → school →
    district → zip_jurisdiction → jurisdiction label → grade fallback.
    Home modes (homeschool, not_in_school, hybrid home subject): teacher plan
    (LEARNER scope only) → zip_jurisdiction → homeschool framework →
    jurisdiction label → grade fallback (D-30: the state's standards from
    the ZIP outrank a parent-selected framework label). :func:`source_precedence`
    is the same chain at the wire-source granularity without the ZIP tier."""
    mode = normalize_schooling_mode(schooling_mode)
    school_bound = mode == MODE_IN_SCHOOL or (mode == MODE_HYBRID and subject_source == "school")
    if school_bound:
        return [
            TIER_TEACHER_PLAN,
            TIER_SCHOOL,
            TIER_DISTRICT,
            TIER_ZIP_JURISDICTION,
            TIER_JURISDICTION_LABEL,
            TIER_GRADE_FALLBACK,
        ]
    return [
        TIER_TEACHER_PLAN,
        TIER_ZIP_JURISDICTION,
        TIER_HOMESCHOOL_FRAMEWORK,
        TIER_JURISDICTION_LABEL,
        TIER_GRADE_FALLBACK,
    ]


def select_curriculum_source_tier(
    candidates: dict[str, str | None],
    schooling_mode: str | None,
    subject_source: str = "school",
) -> tuple[str, str | None]:
    """Pick the strongest available TIER and its id (``candidates`` maps a
    tier key to its id, absent/None = unavailable). Grade fallback is the
    final, clearly-marked option (id None)."""
    for tier in source_tier_precedence(schooling_mode, subject_source):
        if tier == TIER_GRADE_FALLBACK:
            return TIER_GRADE_FALLBACK, None
        cid = candidates.get(tier)
        if cid:
            return tier, str(cid)
    return TIER_GRADE_FALLBACK, None


def source_for_tier(tier: str) -> str:
    """The closed wire ``curriculumSource`` a tier serializes as."""
    return _TIER_TO_SOURCE.get(tier, SRC_GRADE_FALLBACK)


# Assignment/version statuses that may drive lessons (GEN-ED alignment).
# Everything else — drafts, review states, superseded, archived, revoked —
# never reaches a learner (invariant: parsed ≠ published).
_RESOLVABLE_ASSIGNMENT_STATUSES = ("active", "scheduled")
_RESOLVABLE_VERSION_STATUSES = ("PUBLISHED", "SCHEDULED")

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
    # Sage's umbrella tutor domain — learning-svc sessions send this label.
    "reading & writing": "reading",
    "reading and writing": "reading",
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


def canonical_subject(subject: Any) -> str:
    """Canonical short subject key ("Mathematics"/"math" → "math") so
    assignments, pacing plans, and lesson requests match across the
    display-name seam. Unknown subjects normalise to lowercase verbatim."""
    low = str(subject or "").strip().lower()
    return _PACING_SUBJECT_ALIASES.get(low, low)


def _date_str(value: Any) -> str | None:
    """ISO-8601 date string for a DB date/datetime/str value (lexicographic
    compare then works for date math without importing tz policy here)."""
    if value is None:
        return None
    s = str(value).strip()
    return s[:10] if s else None


def select_active_assignment(
    rows: list[dict] | None,
    subject: Any,
    on_date: str,
    *,
    scope_types: set[str] | None = None,
    allowed_teacher_ids: set[str] | None = None,
) -> dict | None:
    """Pick the assignment row that may drive lessons for (subject, date).

    THE truth condition behind every "connected" claim: a row must be an
    ``active``/``scheduled`` assignment of a PUBLISHED/SCHEDULED version,
    match the canonical subject, and cover ``on_date`` in its effective
    window (``effective_to`` NULL = open-ended; a SCHEDULED row activates
    exactly at ``effective_from`` — academic-year rollover needs no writes).

    ``allowed_teacher_ids`` guards the teacher tier: a classroom-teacher
    authored row resolves ONLY while that teacher's relationship is ACCEPTED
    — revocation stops resolution immediately, without touching history.

    Ties break on precedence (desc), then latest effective_from. Pure and
    exhaustively unit-tested; the orchestration only supplies rows.
    """
    want = canonical_subject(subject)
    on = _date_str(on_date) or ""
    best: dict | None = None
    for r in rows or []:
        if scope_types and str(r.get("scope_type") or "") not in scope_types:
            continue
        if canonical_subject(r.get("subject")) != want:
            continue
        if str(r.get("assignment_status") or "") not in _RESOLVABLE_ASSIGNMENT_STATUSES:
            continue
        if str(r.get("version_status") or "") not in _RESOLVABLE_VERSION_STATUSES:
            continue
        eff_from = _date_str(r.get("effective_from"))
        eff_to = _date_str(r.get("effective_to"))
        if eff_from and on < eff_from:
            continue
        if eff_to and on > eff_to:
            continue
        # The version's own effective window applies TOO: an assignment may
        # not serve a version outside the dates the version was published
        # for (WS2 rule 4 — both windows must cover the effective date).
        v_from = _date_str(r.get("version_effective_from"))
        v_to = _date_str(r.get("version_effective_to"))
        if v_from and on < v_from:
            continue
        if v_to and on > v_to:
            continue
        if allowed_teacher_ids is not None and str(r.get("authority_type") or "") == "classroom_teacher":
            teacher = str(r.get("authority_ref") or r.get("assigned_by") or "")
            if teacher not in allowed_teacher_ids:
                continue
        if best is None:
            best = r
            continue
        if int(r.get("precedence") or 0) != int(best.get("precedence") or 0):
            if int(r.get("precedence") or 0) > int(best.get("precedence") or 0):
                best = r
            continue
        if (_date_str(r.get("effective_from")) or "") > (_date_str(best.get("effective_from")) or ""):
            best = r
    return best


# ---------------------------------------------------------------------------
# Source-eligibility + tenant-isolation policy (pure, exhaustively tested)
# ---------------------------------------------------------------------------

# Authority types whose curriculum claims rest on an institutional identity —
# these require a dated human `verified` decision on the source row before
# they may teach. Classroom-teacher and parent-homeschool sources anchor
# trust in the accepted relationship + human-published version instead, but
# revocation/dispute always wins.
_VERIFICATION_REQUIRED_AUTHORITIES = frozenset(
    {"district", "school", "jurisdiction", "platform"}
)

# Grade ladder used for coarse applicability checks ("6" inside "6-8").
_GRADE_ORDER = ["PK", "K", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"]


def source_eligibility(row: dict) -> str | None:
    """Why (if at all) this assignment row's SOURCE may not teach.

    Returns a rejection reason or None (eligible):
      - revoked / disputed sources NEVER teach, regardless of authority;
      - district/school/jurisdiction/platform authorities require the
        `verified` state — unknown status is NOT trusted (invariant:
        "do not treat unknown status as trusted");
      - classroom_teacher / parent_homeschool authorities are anchored by
        the accepted relationship + human-published version (checked
        elsewhere), so unverified is acceptable there.
    """
    vs = str(row.get("verification_status") or "").strip().lower()
    if vs == "revoked":
        return "source_revoked"
    if vs == "disputed":
        return "source_disputed"
    at = str(row.get("authority_type") or "").strip().lower()
    if at in _VERIFICATION_REQUIRED_AUTHORITIES and vs != "verified":
        return "source_unverified"
    return None


def assignment_tenant_ok(row: dict, learner_tenant_id: str | None) -> bool:
    """Tenant-isolation rule for one assignment row: the assignment, its
    version, and its source must each belong to the learner's tenant, or be
    tenant-NULL platform/jurisdiction rows (the documented global-source
    exception). A colliding scope id in another tenant never resolves."""
    lt = str(learner_tenant_id or "")
    at = str(row.get("authority_type") or "").strip().lower()
    global_ok = at in ("platform", "jurisdiction")
    for key in ("tenant_id", "version_tenant_id", "source_tenant_id"):
        val = row.get(key)
        if val is None or str(val) == "":
            if not global_ok and key == "tenant_id":
                # An institutionally-scoped assignment with no tenant is a
                # data problem — never trusted across the isolation boundary.
                return False
            continue
        if lt and str(val) != lt:
            return False
        if not lt:
            # Learner with no tenant cannot match a tenant-scoped row.
            return False
    return True


def grade_applicable(assignment_grade: Any, learner_grade: Any) -> bool:
    """Coarse grade-applicability: an assignment pinned to a grade (or a
    band "6-8") applies only to learners of a matching normalized grade.
    Unset on either side = applicable (never drop on missing data)."""
    ag = str(assignment_grade or "").strip()
    lg = normalize_grade(learner_grade)
    if not ag or not lg:
        return True
    ag_norm = normalize_grade(ag)
    if ag_norm and ag_norm == lg:
        return True
    if "-" in ag:
        lo, _, hi = ag.partition("-")
        lo_n = normalize_grade(lo)
        hi_n = normalize_grade(hi)
        if lo_n in _GRADE_ORDER and hi_n in _GRADE_ORDER and lg in _GRADE_ORDER:
            return _GRADE_ORDER.index(lo_n) <= _GRADE_ORDER.index(lg) <= _GRADE_ORDER.index(hi_n)
    return False


def filter_eligible_assignment_rows(
    rows: list[dict],
    *,
    learner_id: str,
    tenant_id: str | None,
    classroom_ids: list[str],
    school_id: str | None,
    district_id: str | None,
    affiliation_confirmed: bool,
    learner_grade: Any = None,
) -> tuple[list[dict], list[tuple[dict, str]]]:
    """Apply tenant isolation, scope membership, affiliation, source
    eligibility, and grade applicability to candidate assignment rows.

    Returns (eligible_rows, rejections) where each rejection is
    (row, reason). Pure so the policy is exhaustively unit-testable; the
    orchestrator emits metrics/logs from the rejection list.
    """
    eligible: list[dict] = []
    rejections: list[tuple[dict, str]] = []
    classroom_set = {str(c) for c in classroom_ids}
    for r in rows:
        st = str(r.get("scope_type") or "")
        sid = str(r.get("scope_id") or "")
        if st == "LEARNER" and sid != str(learner_id):
            rejections.append((r, "scope_mismatch"))
            continue
        if st == "CLASSROOM" and sid not in classroom_set:
            rejections.append((r, "scope_mismatch"))
            continue
        if st == "SCHOOL" and sid != str(school_id or ""):
            rejections.append((r, "scope_mismatch"))
            continue
        if st == "DISTRICT" and sid != str(district_id or ""):
            rejections.append((r, "scope_mismatch"))
            continue
        if st in ("SCHOOL", "DISTRICT") and not affiliation_confirmed:
            # School affiliation is not curriculum connection — and an
            # UNCONFIRMED affiliation is not even affiliation (invariant 3).
            rejections.append((r, "affiliation_unconfirmed"))
            continue
        if not assignment_tenant_ok(r, tenant_id):
            rejections.append((r, "tenant_isolation_rejected"))
            continue
        src_reason = source_eligibility(r)
        if src_reason:
            rejections.append((r, src_reason))
            continue
        if not grade_applicable(r.get("grade_level"), learner_grade):
            rejections.append((r, "grade_not_applicable"))
            continue
        eligible.append(r)
    return eligible, rejections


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
    schooling_mode: str | None,
    delivery_mode: str,
    curriculum_source: str,
    curriculum_source_id: str | None,
    framework: str | None,
    jurisdiction: str | None,
    grade_level: str | None,
    upcoming_grade_level: str | None,
    academic_year: str | None,
    term_number: int | None,
    unit: str | None,
    standard_codes: list[str],
    pacing_plan_id: str | None,
    pacing_week_id: str | None,
    effective_date: str | None,
    personalization_snapshot_version: str | None,
    degradation_reason: str | None,
    curriculum_version_id: str | None = None,
    assignment_id: str | None = None,
    unit_id: str | None = None,
    objective_ids: list[str] | None = None,
    unit_selection: str | None = None,
    break_target: dict | None = None,
    source_tier: str | None = None,
    zip_jurisdiction: dict | None = None,
    plan_grade_level: str | None = None,
) -> dict:
    """Assemble the provenance record persisted on each generated lesson run so
    "why was this lesson selected / which curriculum / grade+term / mode /
    profile inputs" is answerable from stored data alone. Version/unit/
    objective ids pin the exact PUBLISHED curriculum consumed — they stay on
    the historical run even after the version is superseded."""
    return {
        "schoolingMode": schooling_mode,
        "deliveryMode": delivery_mode,
        "curriculumSource": curriculum_source,
        "curriculumSourceId": curriculum_source_id,
        "curriculumVersionId": curriculum_version_id,
        "assignmentId": assignment_id,
        "unitId": unit_id,
        # BX06: HOW the active unit was chosen — 'syllabus_pacing' (the
        # unit's dated window covers the date), 'pacing_week_title',
        # 'syllabus_pacing_gap' / 'syllabus_pacing_not_started' (dated
        # syllabus, date between/before windows), or 'first_unit_fallback'
        # (no dates at all — the last resort, never silent). None when no
        # published version was consulted.
        "unitSelection": unit_selection,
        "objectiveIds": list(objective_ids or []),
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
        # BX08: the break preview's band decision — BOTH the child's delivery
        # level and the enrolled grade are recorded (item 2).
        "breakTarget": (
            {k: break_target.get(k) for k in _BREAK_TARGET_PROVENANCE_KEYS}
            if break_target
            else None
        ),
        # BX10 phase 2: the internal tier behind curriculumSource.
        "sourceTier": source_tier,
        "zipJurisdiction": (
            {k: zip_jurisdiction.get(k) for k in _ZIP_PROVENANCE_KEYS}
            if zip_jurisdiction
            else None
        ),
        # The pacing plan's stored grade is a label only: the enrolled grade
        # (learner row) drives transitions, previews and validation.
        "planGradeLevel": plan_grade_level,
    }


_BREAK_TARGET_PROVENANCE_KEYS = (
    "mode",
    "previewBand",
    "deliveryLevel",
    "enrolledGrade",
    "capped",
    "basis",
    "nextTermSource",
    "breakId",
    "firstSchoolDay",
)
_ZIP_PROVENANCE_KEYS = ("status", "state", "leaid", "framework", "provenance", "contentSource")


# ---------------------------------------------------------------------------
# DB helpers (kept dependency-light; reuse pacing-route table shapes)
# ---------------------------------------------------------------------------
def _safe_json(value: Any, default: Any = None) -> Any:
    if value is None:
        return {} if default is None else default
    if isinstance(value, (dict, list)):
        return value
    try:
        parsed = json.loads(value)
        return parsed
    except (ValueError, TypeError):
        return {} if default is None else default


def _jurisdiction_label(country: Any, region: Any, district_name: Any) -> str | None:
    parts = [str(p).strip() for p in (region, country) if p and str(p).strip()]
    label = ", ".join(parts) if parts else None
    if not label and district_name:
        label = str(district_name).strip()
    return label or None


def summer_bridge_opted_in(plan: Any, alignment: Any) -> bool:
    """THE summer-bridge opt-in rule (contract B.1, one rule for resolver and
    recommend): the active plan's ``opt_in_summer_bridge`` is True OR the
    learner default ``curriculum_alignment.summer_bridge_opt_in`` is True.
    Next-grade work is never inferred. (``learners.summer_bridge_preference``
    is not read — it has no writer.)"""
    plan_opt = bool(plan) and plan.get("opt_in_summer_bridge") is True
    align_opt = isinstance(alignment, dict) and alignment.get("summer_bridge_opt_in") is True
    return plan_opt or align_opt


def _break_from_week(week: Any) -> dict | None:
    """A break descriptor synthesized from a break pacing week (legacy plans
    whose calendar is not the learner's effective calendar)."""
    if not week:
        return None
    return {
        "id": None,
        "calendar_id": None,
        "kind": None,
        "name": week.get("unit_title"),
        "start_date": _date_str(week.get("week_start")),
        "end_date": _date_str(week.get("week_end")),
    }


def _pacing_state(
    db: Any,
    learner_id: str,
    subject: str,
    on: str,
    school_bound: bool,
    *,
    eff: dict | None = None,
    alignment: Any = None,
) -> dict:
    """Calendar / pacing state for ``on`` (only meaningful for school-bound
    learners): the active plan, the week containing the date, the next week,
    the break covering the date, and the derived calendar state.

    BX08: a break covering the date in the learner's EFFECTIVE calendar
    (union of governing calendars) places the date in holiday/summer even
    with no pacing plan or no week covering it."""
    state: dict = {
        "plan": None,
        "current_week": None,
        "next_week": None,
        "all_weeks": [],
        "cal_state": CAL_NONE,
        "summer_bridge_enabled": True,
        "break": None,
    }
    if not school_bound:
        return state
    cover = break_covering(eff, on)
    plan = _find_active_plan(db, learner_id, subject)
    state["summer_bridge_enabled"] = summer_bridge_opted_in(plan, alignment)
    if not plan:
        if cover:
            state["break"] = dict(cover)
            state["cal_state"] = calendar_state(None, str(cover.get("kind") or "break"))
        return state
    state["plan"] = plan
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
    state["current_week"] = current_week
    state["next_week"] = (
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
    week_kind = current_week["kind"] if current_week else None
    if week_kind in BREAK_WEEK_KINDS and cover is None and is_term_school_day(eff, on):
        # Day-level break detection: a pacing week that only PARTLY overlaps
        # a break (summer starting on a Wednesday) is laid as a break/summer
        # row, but the effective calendar says THIS day is an in-term school
        # day no break covers — it is taught, never steered to a preview.
        # The week kind decides only when no calendar can place the day.
        return _school_day_in_break_week(db, state, plan, current_week)
    break_kind: str | None = None
    if cover:
        break_kind = str(cover.get("kind") or "break")
        state["break"] = dict(cover)
    elif week_kind in BREAK_WEEK_KINDS:
        # Legacy: the plan's own calendar (pre-BX08 rows, fakes).
        break_kind = _break_kind_on(db, plan.get("calendar_id"), on)
        state["break"] = _break_from_week(current_week)
        if state["break"] is not None:
            state["break"]["kind"] = break_kind or (
                "summer" if week_kind == WEEK_KIND_SUMMER else "break"
            )
    if week_kind in BREAK_WEEK_KINDS or cover:
        state["all_weeks"] = _load_all_weeks(db, plan["id"])
    state["cal_state"] = calendar_state(week_kind, break_kind)
    return state


def _school_day_in_break_week(db: Any, state: dict, plan: Any, break_week: Any) -> dict:
    """An in-term school day inside a partial break/summer pacing week: the
    class is still on the unit it was on before the week (the nearest
    EARLIER instruction week; the next one when none precedes it), and the
    calendar state is instruction. ``next_week`` is the instruction week
    after that unit's week."""
    rows = (
        db.execute(
            text(
                """SELECT * FROM learner_pacing_weeks
                   WHERE pacing_plan_id = :pid AND kind = 'instruction'
                   ORDER BY week_index ASC"""
            ),
            {"pid": plan["id"]},
        )
        .mappings()
        .all()
    )
    instruction = sorted(
        (w for w in rows if w.get("kind") == WEEK_KIND_INSTRUCTION),
        key=lambda w: int(w.get("week_index") or 0),
    )
    at = int(break_week.get("week_index") or 0)
    before = [w for w in instruction if int(w.get("week_index") or 0) < at]
    after = [w for w in instruction if int(w.get("week_index") or 0) > at]
    unit_week = before[-1] if before else (after[0] if after else None)
    following = (
        [w for w in instruction if int(w.get("week_index") or 0) > int(unit_week.get("week_index") or 0)]
        if unit_week is not None
        else []
    )
    state["current_week"] = unit_week
    state["next_week"] = following[0] if following else None
    state["all_weeks"] = []
    state["break"] = None
    state["cal_state"] = CAL_INSTRUCTION
    return state


def _degradation_for(
    *,
    mode_unclassified: bool,
    delivery_mode: str,
    school_bound: bool,
    cal_state: str,
    plan: Any,
    source_resolved: bool,
) -> str | None:
    """Why (if at all) this resolution is degraded — always a specific,
    surfaceable reason, never a silent wrong state."""
    reason: str | None = None
    if mode_unclassified:
        reason = "schooling_mode_unclassified"
    if delivery_mode == DM_DEGRADED_FALLBACK:
        if school_bound and cal_state == CAL_NONE and not plan:
            reason = "no_school_pacing_plan"
        elif school_bound and cal_state == CAL_NONE:
            reason = "no_school_calendar"
        elif not source_resolved:
            reason = "no_authoritative_curriculum_source"
        else:
            reason = "degraded"
    return reason


def _base_content(
    delivery_mode: str,
    degradation_reason: str | None,
    curriculum_source: str,
    curriculum_source_id: str | None,
) -> dict:
    """Empty target-content bundle; the content resolvers fill (and may
    adjust delivery mode / source / degradation reason in) this dict."""
    return {
        "term_number": None,
        "active_unit": None,
        "prior_units": [],
        "next_units": [],
        "standards": [],
        "objectives": [],
        "pacing_week_id": None,
        "holiday_prep": None,
        "summer_bridge": None,
        "delivery_mode": delivery_mode,
        "degradation_reason": degradation_reason,
        "curriculum_source": curriculum_source,
        "curriculum_source_id": curriculum_source_id,
    }


async def _preview_units(
    content: dict,
    *,
    learner: Any,
    subject: str,
    preview_band: str | None,
    fetch_units: Callable[..., Awaitable[list[dict]]],
) -> list[dict]:
    """Catalogue units at the preview band, fetched at most once per
    resolution (cached on the content bundle for the break target)."""
    cached = content.get("_preview_units")
    if isinstance(cached, tuple) and cached[0] == preview_band:
        return list(cached[1])
    units = (
        await fetch_units(
            subject,
            preview_band,
            zip_code=learner.get("zip_code"),
            district_id=learner.get("district_id"),
            **learner_catalogue_location(learner),
        )
        if preview_band
        else []
    )
    units = [u for u in (units or []) if isinstance(u, dict)]
    content["_preview_units"] = (preview_band, units)
    return units


async def _apply_summer_bridge(
    content: dict,
    *,
    learner: Any,
    subject: str,
    weeks: list[dict],
    break_week_index: Any,
    preview_band: str | None,
    fetch_units: Callable[..., Awaitable[list[dict]]],
) -> None:
    """Summer bridge from authoritative catalogue units at the preview band;
    no units → holiday prep (review only) with a typed reason, never an
    invented preview."""
    units = await _preview_units(
        content, learner=learner, subject=subject, preview_band=preview_band,
        fetch_units=fetch_units,
    )
    _remember_keys(content, units)
    summer_bridge = build_summer_bridge(weeks, break_week_index, units)
    if summer_bridge is not None:
        summer_bridge["next_grade_band"] = preview_band
    content["summer_bridge"] = summer_bridge
    if summer_bridge is None:
        content["delivery_mode"] = DM_HOLIDAY_PREP
        content["degradation_reason"] = (
            content["degradation_reason"] or "no_next_grade_catalogue_units"
        )
        return
    content["standards"] = list(summer_bridge.get("preview_standards") or [])
    content["next_units"] = [
        {
            "unit_title": summer_bridge.get("next_unit_title"),
            "topics": summer_bridge.get("preview_topics") or [],
            "standards": summer_bridge.get("preview_standards") or [],
            "grade_band": summer_bridge.get("next_grade_band"),
        }
    ]


async def _break_day_content(
    *,
    learner: Any,
    subject: str,
    content: dict,
    preview_band: str | None,
    fetch_units: Callable[..., Awaitable[list[dict]]],
) -> dict:
    """BX08: a break/summer day with NO pacing week covering it (no plan, or
    the trailing summer of an older plan). The calendar placed the date; the
    break target supplies the preview. Summer bridge still needs catalogue
    units at the preview band (else holiday prep, typed reason)."""
    if content["delivery_mode"] == DM_SUMMER_BRIDGE:
        await _apply_summer_bridge(
            content,
            learner=learner,
            subject=subject,
            weeks=[],
            break_week_index=None,
            preview_band=preview_band,
            fetch_units=fetch_units,
        )
    return content


async def _week_content(
    *,
    learner: Any,
    subject: str,
    grade_level: Any,
    content: dict,
    current_week: Any,
    next_week: Any,
    all_weeks: list[dict],
    fetch_units: Callable[..., Awaitable[list[dict]]],
    preview_band: str | None = None,
) -> dict:
    """Target content for a school-bound learner inside an active pacing week.
    Summer-bridge weeks preview authoritative catalogue units at the CHILD's
    preview band (BX08: ``next_delivery_band`` — one step ahead of the
    subject's delivery level, capped at enrolled + 1); when none exist the
    mode falls back to holiday prep (review only) — never an invented
    preview."""
    content["pacing_week_id"] = str(current_week.get("id")) if current_week.get("id") else None
    content["term_number"] = current_week.get("term_number")
    content["active_unit"] = current_week.get("unit_title")
    content["standards"] = _safe_json(current_week.get("standards"), [])
    content["objectives"] = _safe_json(current_week.get("objectives"), [])
    if next_week:
        content["next_units"] = [
            {
                "unit_title": next_week.get("unit_title"),
                "topics": _safe_json(next_week.get("topics"), []),
                "standards": _safe_json(next_week.get("standards"), []),
            }
        ]
    if content["delivery_mode"] in (DM_HOLIDAY_PREP, DM_SUMMER_BRIDGE) and all_weeks:
        holiday_prep = build_holiday_prep(all_weeks, current_week["week_index"])
        content["holiday_prep"] = holiday_prep
        if content["delivery_mode"] == DM_SUMMER_BRIDGE:
            await _apply_summer_bridge(
                content,
                learner=learner,
                subject=subject,
                weeks=all_weeks,
                break_week_index=current_week["week_index"],
                preview_band=preview_band,
                fetch_units=fetch_units,
            )
        if holiday_prep:
            content["prior_units"] = [{"unit_title": holiday_prep.get("prior_unit_title")}]
            if content["delivery_mode"] == DM_HOLIDAY_PREP:
                content["standards"] = list(holiday_prep.get("preview_standards") or []) + list(
                    holiday_prep.get("review_standards") or []
                )
                content["objectives"] = list(holiday_prep.get("preview_topics") or [])
    return content


async def _catalogue_content(
    *,
    learner: Any,
    subject: str,
    grade_level: Any,
    content: dict,
    fetch_units: Callable[..., Awaitable[list[dict]]],
) -> dict:
    """Homeschool / independent / hybrid-home: grade-level units straight
    from the authoritative jurisdiction catalogue (no school pacing)."""
    units = await fetch_units(
        subject,
        normalize_grade(grade_level),
        zip_code=learner.get("zip_code"),
        district_id=learner.get("district_id"),
        **learner_catalogue_location(learner),
    )
    if units:
        _remember_keys(content, units)
        content["active_unit"] = units[0].get("title")
        content["objectives"] = list(units[0].get("topics") or [])
        content["standards"] = [s for u in units for s in (u.get("standards") or [])]
        content["next_units"] = units[1:]
    else:
        # Catalogue had nothing for this grade → clearly-marked grade
        # fallback (target preserved, no invented standards).
        content["curriculum_source"] = SRC_GRADE_FALLBACK
        content["curriculum_source_id"] = None
        content["degradation_reason"] = (
            content["degradation_reason"] or "no_catalogue_units_for_grade"
        )
    return content


DEFAULT_CALENDAR_TZ = "America/Chicago"


def _calendar_timezone(db: Any, learner_id: str) -> str | None:
    """IANA timezone of the calendar governing this learner, if any. All
    school-date decisions use the academic-calendar timezone (invariant 14).
    Since 0241 the calendar resolves through the scope hierarchy (LEARNER >
    CLASSROOM > SCHOOL > DISTRICT) — a learner inheriting only a district
    calendar gets the district's timezone. A read failure or absent
    calendar returns None (server-date fallback, surfaced via the returned
    `timezone` field)."""
    try:
        row = resolve_effective_calendar_row(db, learner_id)
    except Exception as exc:
        logger.warning(
            "curriculum_resolver_calendar_tz_read_failed", extra={"error": str(exc)[:300]}
        )
        return None
    tz = str(row["timezone"]).strip() if row and row.get("timezone") else None
    return tz or None


def _today_in_timezone(tz_name: str | None) -> str:
    """Today's date in the academic calendar's timezone (never naive server
    date when a calendar timezone is known). An unknown/invalid zone falls
    back to the server date — surfaced by the caller's `timezone` field."""
    if tz_name:
        try:
            return datetime.now(ZoneInfo(tz_name)).date().isoformat()
        except (KeyError, ValueError):
            logger.warning("curriculum_resolver_invalid_timezone", extra={"timezone": tz_name})
    return date.today().isoformat()


def resolution_hash(payload: dict) -> str:
    """Stable sha256 over the canonical decision identity so the exact
    resolution can be reconciled later (mirrors the field order of the TS
    contract's `canonicalTargetIdentity`)."""
    prov = payload.get("provenance") or {}
    parts = [
        "1",  # schema version of the identity encoding
        str(payload.get("tenantId") or ""),
        str(payload.get("learnerId") or ""),
        str(payload.get("subject") or ""),
        str(prov.get("effectiveDate") or ""),
        str(payload.get("timezone") or ""),
        str(payload.get("resolutionState") or ""),
        str(payload.get("deliveryMode") or ""),
        str(payload.get("schoolingMode") or ""),
        str(payload.get("curriculumSource") or ""),
        str(payload.get("curriculumSourceId") or ""),
        str(payload.get("sourceStatus") or ""),
        str(payload.get("curriculumVersionId") or ""),
        str(prov.get("assignmentId") or ""),
        str(prov.get("unitId") or ""),
        ",".join(sorted(str(o) for o in (prov.get("objectiveIds") or []))),
        str(prov.get("pacingPlanId") or ""),
        str(prov.get("pacingWeekId") or ""),
        str(payload.get("degradationReason") or ""),
    ]
    digest = hashlib.sha256("|".join(parts).encode("utf-8")).hexdigest()
    return f"sha256:{digest}"


def classify_resolution_state(
    *, degradation_reason: str | None, fallback_used: bool, store_error: bool = False
) -> str:
    """resolved / degraded / unavailable — the typed tri-state every consumer
    branches on. Store errors are `unavailable` (retryable); any degradation
    reason or fallback source is `degraded`; else `resolved`."""
    if store_error:
        return RES_UNAVAILABLE
    if degradation_reason or fallback_used:
        return RES_DEGRADED
    return RES_RESOLVED


def _finalize_context(ctx: dict) -> dict:
    """Stamp resolutionState / retryable / resolverVersion / resolutionHash
    onto a context (and mirror them into provenance) — ONE seam so every
    return path is equally reconcilable."""
    state = ctx.get("resolutionState") or classify_resolution_state(
        degradation_reason=ctx.get("degradationReason"),
        fallback_used=bool(ctx.get("fallbackUsed")),
    )
    ctx["resolutionState"] = state
    ctx["retryable"] = is_retryable_reason(ctx.get("degradationReason"))
    ctx["resolverVersion"] = RESOLVER_VERSION
    ctx["resolutionHash"] = resolution_hash(ctx)
    prov = ctx.get("provenance")
    if isinstance(prov, dict):
        prov["resolverVersion"] = RESOLVER_VERSION
        prov["resolutionHash"] = ctx["resolutionHash"]
        prov["resolutionState"] = state
    inc_counter(
        "brain_curriculum_resolutions_total",
        {
            "source": str(ctx.get("curriculumSource") or "none"),
            "delivery_mode": str(ctx.get("deliveryMode") or "none"),
            "state": state,
        },
    )
    if ctx.get("degradationReason"):
        inc_counter(
            "brain_curriculum_degradations_total",
            {"reason": str(ctx.get("degradationReason"))},
        )
    return ctx


def _unavailable_context(
    learner_id: str,
    subject: str,
    on: str,
    *,
    failed_op: str,
    tenant_id: str | None = None,
    timezone: str | None = None,
    grade_level: str | None = None,
) -> dict:
    """Typed UNAVAILABLE state for a store failure: retryable, observable,
    and impossible to mistake for an honest "no curriculum" answer. The
    caller must not convert this into grade-level fallback content."""
    ctx = _degraded_context(subject, on, reason="resolver_error", grade_level=grade_level)
    ctx["curriculumSource"] = None
    ctx["curriculumSourceId"] = None
    ctx["sourceStatus"] = None
    ctx["fallbackUsed"] = False
    ctx["honesty"] = {
        "state": "unavailable",
        "fallbackUsed": False,
        "standardsStandIn": None,
        "unverifiedStandards": [],
    }
    ctx["provenance"]["curriculumSource"] = None
    ctx["provenance"]["curriculumSourceId"] = None
    ctx["provenance"]["sourceTier"] = None
    ctx["learnerId"] = learner_id
    ctx["tenantId"] = tenant_id
    ctx["timezone"] = timezone
    ctx["resolutionState"] = RES_UNAVAILABLE
    ctx["failedOperation"] = failed_op
    ctx["provenance"]["failedOperation"] = failed_op
    return _finalize_context(ctx)


# ---------------------------------------------------------------------------
# BX08 — effective calendar, break target (contract B.1)
# ---------------------------------------------------------------------------
NEXT_TERM_TEACHER_SYLLABUS = "teacher_syllabus"
NEXT_TERM_SKILL_GRAPH = "skill_graph"

#: How many of the next unit's first required objectives a break previews.
BREAK_PREVIEW_OBJECTIVES = 2

_BREAK_MODES = (DM_HOLIDAY_PREP, DM_SUMMER_BRIDGE)


def _effective_calendar(db: Any, learner_id: str) -> dict | None:
    """The learner's effective calendar (term calendar + union breaks), or
    None. A read failure degrades to None (server-date / no-calendar
    behavior, surfaced via ``timezone``/``calendar``) exactly like the
    pre-BX08 timezone read."""
    try:
        return resolve_effective_calendar(db, learner_id)
    except Exception as exc:
        logger.warning(
            "curriculum_resolver_calendar_read_failed", extra={"error": str(exc)[:300]}
        )
        return None


def _calendar_block(eff: dict | None) -> dict | None:
    if not eff:
        return None
    return {
        "calendarId": eff.get("calendarId"),
        "scopeType": (eff.get("scope") or {}).get("type"),
        "timezone": eff.get("timezone"),
        "breakCalendarIds": list(eff.get("breakCalendarIds") or []),
    }


def _next_day(day: str | None) -> str | None:
    if not day:
        return None
    try:
        return (date.fromisoformat(day[:10]) + timedelta(days=1)).isoformat()
    except ValueError:
        return None


def _break_descriptor_kind(raw: Any) -> str:
    kind = str(raw or "break").strip().lower()
    return kind if kind in ("holiday", "break", "summer") else "break"


def skill_graph_preview_objectives(
    units: list[dict], *, limit: int = BREAK_PREVIEW_OBJECTIVES
) -> list[dict]:
    """Pure: the skill-graph next-term preview — units[0]'s first ``limit``
    topics paired index-wise with its standards (contract B.1 rule 2). No
    ids, no skill refs: these are catalogue topics, not teacher objectives."""
    if not units:
        return []
    u0 = units[0]
    topics = [str(t).strip() for t in (u0.get("topics") or []) if str(t).strip()]
    standards = [str(c).strip() for c in (u0.get("standards") or []) if str(c).strip()]
    out: list[dict] = []
    for i, topic in enumerate(topics[:limit]):
        codes = [standards[i]] if i < len(standards) else []
        out.append(
            {
                "id": None,
                "text": topic,
                "standardCodes": codes,
                "focusStandardCodes": [ccss_short_code(c) for c in codes],
                "skillRefs": [],
                "mappingStatus": None,
            }
        )
    return out


def syllabus_preview_objectives(
    details: list[dict], *, limit: int = BREAK_PREVIEW_OBJECTIVES
) -> list[dict]:
    """Pure: the teacher-syllabus next-term preview — the first ``limit``
    REQUIRED objectives (BX06 objectiveDetails; mapping steering already
    applied, so a non-steering mapping carries no skillRefs)."""
    required = [d for d in details if str(d.get("requirement") or "required") == "required"]
    out: list[dict] = []
    for d in required[:limit]:
        codes = [str(c) for c in (d.get("standardCodes") or []) if c]
        out.append(
            {
                "id": d.get("id"),
                "text": d.get("text"),
                "standardCodes": codes,
                "focusStandardCodes": [ccss_short_code(c) for c in codes],
                "skillRefs": list(d.get("skillRefs") or []),
                "mappingStatus": d.get("mappingStatus"),
            }
        )
    return out


def build_break_target(
    *,
    mode: str,
    subject: str,
    brk: dict | None,
    first_school_day: str | None,
    eff: dict | None,
    preview: dict,
    next_term_source: str,
    objectives: list[dict],
    standards: list[str],
    syllabus: dict | None,
    holiday_prep: dict | None,
    summer_bridge: dict | None,
    summer_bridge_opt_in: bool,
) -> dict:
    """Pure assembly of ``breakTarget`` (contract B.1)."""
    brk = brk or {}
    skill_refs: list[str] = []
    for o in objectives:
        for ref in o.get("skillRefs") or []:
            if ref not in skill_refs:
                skill_refs.append(ref)
    review_src = holiday_prep or summer_bridge or {}
    syllabus = syllabus or {}
    return {
        "mode": mode,
        "subject": canonical_subject(subject),
        "breakId": brk.get("id"),
        "breakName": brk.get("name"),
        "breakKind": _break_descriptor_kind(brk.get("kind")),
        "breakStart": _date_str(brk.get("start_date")),
        "breakEnd": _date_str(brk.get("end_date")),
        "firstSchoolDay": first_school_day,
        "calendarId": (eff or {}).get("calendarId"),
        "timezone": (eff or {}).get("timezone") or DEFAULT_CALENDAR_TZ,
        "previewBand": preview.get("previewBand"),
        "deliveryLevel": preview.get("deliveryLevel"),
        "enrolledGrade": preview.get("enrolledGrade"),
        "capped": bool(preview.get("capped")),
        "basis": preview.get("basis"),
        "nextTermSource": next_term_source,
        "curriculumVersionId": syllabus.get("versionId"),
        "assignmentId": syllabus.get("assignmentId"),
        "unitId": syllabus.get("unitId"),
        "unitTitle": syllabus.get("unitTitle"),
        "objectives": objectives,
        "standards": list(standards),
        "focusStandardCodes": [ccss_short_code(c) for c in standards],
        "skillRefs": skill_refs,
        "reviewTopics": list(review_src.get("review_topics") or []),
        "reviewStandards": list(review_src.get("review_standards") or []),
        "summerBridgeOptIn": bool(summer_bridge_opt_in),
    }


def next_instruction_unit_title(
    current_week: Any, next_week: Any, all_weeks: list[dict] | None
) -> str | None:
    """Pure: the unit title of the first INSTRUCTION pacing week after the
    break week the date sits in (or after ``next_week``'s slot when no week
    covers the date), or None when the plan cannot say."""
    if current_week is not None and current_week.get("week_index") is not None:
        after = int(current_week["week_index"])
    elif next_week is not None and next_week.get("week_index") is not None:
        after = int(next_week["week_index"]) - 1
    else:
        return None
    candidates = list(all_weeks or [])
    if next_week is not None:
        candidates.append(dict(next_week))
    for w in sorted(
        (w for w in candidates if w.get("week_index") is not None),
        key=lambda w: int(w["week_index"]),
    ):
        if (
            int(w["week_index"]) > after
            and w.get("kind") == WEEK_KIND_INSTRUCTION
            and str(w.get("unit_title") or "").strip()
        ):
            return str(w["unit_title"])
    return None


def _next_term_syllabus(
    db: Any,
    *,
    learner: Any,
    learner_id: str,
    subject: str,
    eval_day: str,
    candidate_rows: list[dict],
    classroom_ids: list[str],
    accepted_teachers: set[str],
    learner_grade: Any,
    is_summer: bool = False,
    pacing_unit_title: str | None = None,
    break_start: str | None = None,
) -> dict | None:
    """The teacher's published syllabus governing the first school day
    (contract B.1 rule 1): the same tier/eligibility pick as normal
    resolution, evaluated at ``eval_day`` (a SCHEDULED next-year version
    counts), its unit active on that day, and that unit's objectives. None
    when no published assignment governs the day or its unit has no
    objectives. Store failures raise :class:`ResolverStoreError`.

    The preview must be what comes NEXT, never a unit already taught:
    * a mid-year break matches the next instruction pacing week's unit
      (``pacing_unit_title``) when the syllabus windows do not cover the
      first school day, and REJECTS ``first_unit_fallback`` (an undated
      syllabus's unit 1 was taught in the fall) — the caller then previews
      the skill graph at the preview band;
    * any break rejects a ``syllabus_pacing_gap`` pick whose window ended
      before the break began (the unit the class already finished);
    * summer keeps ``first_unit_fallback``: the version governing the next
      school year's first day is next year's syllabus, whose unit 1 IS
      what comes next."""
    rows, _rejections = filter_eligible_assignment_rows(
        candidate_rows,
        learner_id=learner_id,
        tenant_id=str(learner.get("tenant_id")) if learner.get("tenant_id") else None,
        classroom_ids=classroom_ids,
        school_id=str(learner.get("school_id")) if learner.get("school_id") else None,
        district_id=str(learner.get("district_id")) if learner.get("district_id") else None,
        affiliation_confirmed=str(learner.get("affiliation_status") or "") == "confirmed",
        learner_grade=learner_grade,
    )
    pick = (
        select_active_assignment(
            rows, subject, eval_day, scope_types={"LEARNER", "CLASSROOM"},
            allowed_teacher_ids=accepted_teachers,
        )
        or select_active_assignment(rows, subject, eval_day, scope_types={"SCHOOL"})
        or select_active_assignment(rows, subject, eval_day, scope_types={"DISTRICT"})
    )
    if not pick or not pick.get("version_id"):
        return None
    units = _version_units(db, str(pick["version_id"]))
    unit, selection = pick_active_unit_with_reason(
        units, eval_day, None if is_summer else pacing_unit_title
    )
    if not unit or not unit.get("id"):
        return None
    if selection == UNIT_PICK_FIRST_UNIT_FALLBACK and not is_summer:
        return None
    if selection == UNIT_PICK_SYLLABUS_GAP:
        unit_end = _date_str(unit.get("pacing_end"))
        if unit_end and break_start and unit_end < break_start:
            return None
    obj_rows = _unit_objectives(db, str(unit["id"]))
    details = build_objective_details(
        obj_rows,
        proposed_mappings_steer=(
            _proposed_mappings_steer(db, learner.get("tenant_id"))
            if any(objective_mapping_status(o) == MAPPING_PROPOSED for o in obj_rows)
            else False
        ),
    )
    objectives = syllabus_preview_objectives(details)
    if not objectives:
        return None
    by_id = {d["id"]: d for d in details}
    return {
        "assignment": pick,
        "assignmentId": str(pick["assignment_id"]),
        "versionId": str(pick["version_id"]),
        "unitId": str(unit["id"]),
        "unitTitle": unit.get("title"),
        "termNumber": unit.get("term_number"),
        "unitSelection": selection,
        "objectives": objectives,
        "objectiveDetails": [by_id[o["id"]] for o in objectives if o.get("id") in by_id],
        "unverifiedStandards": _unit_unverified_standards(obj_rows),
    }


# ---------------------------------------------------------------------------
# BX10 phase 2 — the zip_jurisdiction tier (contract B.2) + jurisdiction_public
# district curricula (contract F)
# ---------------------------------------------------------------------------
_LEAID_LEN = 7
JURISDICTION_PUBLIC_KEY = "jurisdictionPublic"


def is_leaid(value: Any) -> bool:
    s = str(value or "").strip()
    return len(s) == _LEAID_LEN and s.isdigit()


def zip_lookup_district_id(learner: Any) -> str | None:
    """The district id the ZIP tier sends: the learner's LEAID when it is one
    (preferred — the canonical id since BX10 phase 1); a non-LEAID id only
    when there is no ZIP to resolve instead."""
    country = learner_catalogue_location(learner).get("country")
    did = catalogue_district_id(learner.get("district_id"), country)
    if country and country.upper() != "US":
        return did
    if is_leaid(did):
        return str(did).strip()
    if did and not normalize_us_zip(learner.get("zip_code")):
        return str(did)
    return None


def _state_framework_id(skills: list[dict], prov: dict) -> str | None:
    """A state pack's framework id: the shared skill-id namespace of its
    state standards (``us-zz-fixture.math.1.1`` → ``us-zz-fixture``)."""
    for s in skills:
        if is_state_skill(s):
            sid = str(s.get("id") or "")
            if "." in sid:
                return sid.split(".", 1)[0]
    return prov.get("stateFrameworkId") or prov.get("framework")


def build_state_order(
    skills: list[dict], *, state_code: str | None, framework: str | None, subject: str,
    grade_band: str | None,
) -> dict | None:
    """Pure: the state's standards for the child's ENROLLED grade in the
    state's published order (contract B.2 ``stateOrder``)."""
    rows: list[dict[str, Any]] = []
    for s in skills:
        if not is_state_skill(s):
            continue
        band = normalize_grade(s.get("gradeBand"))
        if grade_band and band and band != grade_band:
            continue
        raw_order: Any = s.get("stateOrder")
        try:
            order = int(raw_order)
        except (TypeError, ValueError):
            continue
        crosswalk = [str(c) for c in (s.get("crosswalk") or []) if c]
        rows.append(
            {
                "code": str(s.get("stateCode")),
                "order": order,
                "skillId": s.get("id"),
                "label": s.get("label"),
                "crosswalk": crosswalk,
                "crosswalkCodes": [c for c in (crosswalk_code(x) for x in crosswalk) if c],
            }
        )
    if not rows:
        return None
    rows.sort(key=lambda r: r["order"])
    return {
        "stateCode": state_code,
        "framework": framework,
        "subject": canonical_subject(subject),
        "gradeBand": grade_band,
        "standards": rows,
    }


def build_zip_jurisdiction_block(
    zj: dict,
    *,
    zip_code: Any,
    subject: str,
    enrolled_grade: str | None,
    district_public: dict | None = None,
    content_supplied: bool = True,
    international: bool = False,
) -> dict:
    """Pure: the top-level ``zipJurisdiction`` block (contract B.2) from a
    :func:`fetch_zip_jurisdiction` result. ``adultNotice`` is curriculum-svc's
    adult-facing provenance notice — ADULT surfaces only.

    ``content_supplied`` is False when the served content came from
    somewhere else (a pacing week, a break-mode preview at the preview band):
    ``contentSource`` is then null — provenance never claims a source the
    server did not use. ``districtPublicCurriculum`` still names the
    refinement that applies to the learner."""
    status = str(zj.get("status") or "unavailable")
    raw_district = zj.get("district")
    district: dict = raw_district if isinstance(raw_district, dict) else {}
    raw_prov = zj.get("standardsProvenance")
    prov: dict = raw_prov if not international and isinstance(raw_prov, dict) else {}
    skills = [s for s in (zj.get("skills") or []) if isinstance(s, dict)]
    provenance = prov.get("provenance")
    state_code = prov.get("stateCode") or district.get("state")
    framework = (
        _state_framework_id(skills, prov)
        if provenance == "state_standards"
        else (prov.get("framework") or zj.get("authorityFramework"))
    )
    resolved = status == ZIP_STATUS_RESOLVED
    if not content_supplied:
        content_source = None
    elif district_public:
        content_source = "district_public_curriculum"
    elif resolved and zj.get("units") and not international:
        content_source = "state_standards" if provenance == "state_standards" else "ccss_catalogue"
    else:
        # The legacy contentSource vocabulary only identifies US sources.
        content_source = None
    return {
        "tier": TIER_ZIP_JURISDICTION,
        "status": status,
        "zip": normalize_us_zip(zip_code) if not international else None,
        "leaid": district.get("leaid") if resolved and not international else None,
        "districtName": district.get("name") if resolved else None,
        "state": state_code if resolved else None,
        "framework": framework if resolved else None,
        "provenance": provenance if resolved else None,
        "stateStandardsIngested": bool(prov.get("stateStandardsIngested")) if resolved else False,
        "adultNotice": prov.get("adultNotice") if resolved else None,
        "contentSource": content_source,
        "districtPublicCurriculum": district_public,
        "candidates": (
            list(zj.get("candidates") or []) if status == "selection_required" else []
        ),
        "stateOrder": (
            build_state_order(
                skills, state_code=state_code, framework=framework, subject=subject,
                grade_band=enrolled_grade,
            )
            if resolved and provenance == "state_standards"
            else None
        ),
    }


def jurisdiction_public_enabled(row: dict) -> bool:
    """The version's ``provenance.jurisdictionPublic[<assignmentId>].enabled``
    is strictly true (contract F; absent = off). Re-verified in Python so a
    row that did not come from the flag-gated query never qualifies."""
    prov = _safe_json(row.get("version_provenance"), {})
    entries = prov.get(JURISDICTION_PUBLIC_KEY) if isinstance(prov, dict) else None
    if not isinstance(entries, dict):
        return False
    entry = entries.get(str(row.get("assignment_id") or ""))
    return isinstance(entry, dict) and entry.get("enabled") is True


def select_jurisdiction_public_assignment(
    rows: list[dict], *, subject: Any, on: str, leaid: str, learner_grade: Any
) -> dict | None:
    """Pure: the district's published, verified, jurisdiction_public
    assignment for (subject, date). DELIBERATE tenant-isolation exception —
    the district opted this published order into public use — so only the
    scope/flag/source/grade/window conditions apply, never tenant match.

    Defence in depth (contract F): an LEAID names ONE real district, and
    identity-svc lets only one tenant hold it public. If the public rows for
    the LEAID still come from more than one tenant (assignment, version or
    source), nothing is picked — the reader never chooses between two
    owners; the ZIP tier then serves the state / catalogue order."""
    claims = [
        r
        for r in rows
        if str(r.get("scope_type") or "") == "DISTRICT"
        and str(r.get("scope_id") or "") == leaid
        and jurisdiction_public_enabled(r)
    ]
    owners = {
        str(r.get(key))
        for r in claims
        for key in ("tenant_id", "version_tenant_id", "source_tenant_id")
        if r.get(key) not in (None, "")
    }
    if len(owners) > 1:
        # Ids only — no names, titles or curriculum content in the log.
        logger.warning(
            "curriculum_resolver_jurisdiction_public_multiple_tenants",
            extra={
                "leaid": leaid,
                "tenantIds": sorted(owners),
                "assignmentIds": sorted(str(r.get("assignment_id") or "") for r in claims),
            },
        )
        inc_counter("brain_curriculum_jurisdiction_public_conflicts_total")
        return None
    eligible = []
    for r in claims:
        if source_eligibility(r) is not None or str(r.get("authority_type") or "") != "district":
            continue
        if not grade_applicable(r.get("grade_level"), learner_grade):
            continue
        eligible.append(r)
    return select_active_assignment(eligible, subject, on, scope_types={"DISTRICT"})


def _jurisdiction_public_rows(db: Any, leaid: str) -> list[dict]:
    """Candidate jurisdiction_public district assignments for a LEAID. A read
    failure is a quiet "none" (an optional refinement of the state order,
    never a reason to fail the resolution)."""
    try:
        rows = (
            db.execute(
                text(
                    """SELECT a.id AS assignment_id, a.scope_type, a.scope_id, a.subject,
                              a.grade_level, a.effective_from, a.effective_to, a.precedence,
                              a.status AS assignment_status, a.assigned_by, a.tenant_id,
                              v.id AS version_id, v.status AS version_status,
                              v.title AS version_title, v.course_code, v.course_name,
                              v.effective_from AS version_effective_from,
                              v.effective_to AS version_effective_to,
                              v.provenance AS version_provenance,
                              v.tenant_id AS version_tenant_id,
                              s.tenant_id AS source_tenant_id,
                              s.authority_type, s.authority_name, s.verification_status
                       FROM curriculum_assignments a
                       JOIN curriculum_versions v ON v.id = a.curriculum_version_id
                       LEFT JOIN curriculum_sources s ON s.id = v.source_id
                       WHERE a.scope_type = 'DISTRICT' AND a.scope_id = :leaid
                         AND a.status IN ('active', 'scheduled')
                         AND (v.provenance -> 'jurisdictionPublic' -> (a.id::text)
                              ->> 'enabled') = 'true'"""
                ),
                {"leaid": leaid},
            )
            .mappings()
            .all()
        )
    except Exception as exc:
        logger.warning(
            "curriculum_resolver_jurisdiction_public_read_failed", extra={"error": str(exc)[:300]}
        )
        inc_counter("brain_curriculum_jurisdiction_public_read_failures_total")
        return []
    return [dict(r) for r in rows]


def catalogue_validation_keys(units: list[dict] | None) -> dict[str, str]:
    """Pure: standard code → the catalogue skill id behind it, from units the
    catalogue served (``skillIds`` parallel to ``standards``). The catalogue
    validator matches SKILL IDS; a code served by the catalogue is validated
    through its id and kept under its code."""
    keys: dict[str, str] = {}
    for u in units or []:
        codes = list(u.get("standards") or [])
        sids = list(u.get("skillIds") or [])
        for code, sid in zip(codes, sids, strict=False):
            if code and sid and code not in keys:
                keys[str(code)] = str(sid)
    return keys


def _remember_keys(content: dict, units: list[dict] | None) -> None:
    keys = content.setdefault("_validation_keys", {})
    for code, sid in catalogue_validation_keys(units).items():
        keys.setdefault(code, sid)


async def _validate_keyed(
    codes: list[str], keys: dict[str, str] | None, **kw: Any
) -> tuple[list[str], str | None]:
    """:func:`_validate_standards` over ``codes``, validating each
    catalogue-served code through its skill id (``keys``) and returning the
    accepted CODES in their original order."""
    keys = keys or {}
    proposed = [keys.get(c, c) for c in codes]
    accepted, reason = await _validate_standards(proposed, **kw)
    ok = set(accepted)
    return [c for c, k in zip(codes, proposed, strict=True) if k in ok], reason


def _uniq_codes(codes: Any) -> list[str]:
    out: list[str] = []
    for c in codes:
        code = str(c or "").strip()
        if code and code not in out:
            out.append(code)
    return out


def _unit_unverified_standards(objective_rows: list[dict]) -> list[str]:
    return _uniq_codes(
        code
        for row in objective_rows
        for code in (row.get("unverified_standard_codes") or [])
    )


def _zip_catalogue_content(zj: dict, content: dict) -> dict:
    """Grade-level units from the ZIP tier's lookup (enrolled grade), exactly
    like :func:`_catalogue_content`; empty → the clearly-marked grade
    fallback with ``no_catalogue_units_for_grade``."""
    units = [u for u in (zj.get("units") or []) if isinstance(u, dict)]
    if units:
        _remember_keys(content, units)
        content["active_unit"] = units[0].get("title")
        content["objectives"] = list(units[0].get("topics") or [])
        content["standards"] = [s for u in units for s in (u.get("standards") or [])]
        content["next_units"] = units[1:]
    else:
        content["curriculum_source"] = SRC_GRADE_FALLBACK
        content["curriculum_source_id"] = None
        content["degradation_reason"] = (
            content["degradation_reason"] or "no_catalogue_units_for_grade"
        )
    return content


# ---------------------------------------------------------------------------
# Async orchestration
# ---------------------------------------------------------------------------
LESSON_CATALOGUE_BUDGET_SECONDS = 2.5


async def resolve_curriculum_context(
    db: Any,
    learner_id: str,
    subject: str,
    *,
    on_date: str | None = None,
    requested_activity: str = "lesson",
    fetch_units: Callable[..., Awaitable[list[dict]]] = fetch_next_grade_units,
    validate_codes: Callable[..., Awaitable[Any]] | None = None,
    fetch_jurisdiction: Callable[..., Awaitable[dict]] = fetch_zip_jurisdiction,
) -> dict:
    """Resolve the full curriculum context for ``(learner, subject, date)``.

    Returns a dict with every field a lesson generator and provenance writer
    need (schoolingMode, deliveryMode, curriculumSource[/Id], framework,
    jurisdiction, gradeLevel, upcomingGradeLevel, academicYear, termNumber,
    calendarState, activeUnit, priorUnits, nextUnits, standards, objectives,
    prerequisites, personalizationInputs, provenance, degradationReason).
    The additive honesty model distinguishes governing standards, labels,
    stand-ins, and fallback, and carries unverified codes for adult review.

    ``db`` is a SQLAlchemy session (or any object exposing ``execute(text,
    params).mappings()``); the live catalogue fetchers are injectable so this
    is testable without a network.

    BX08 adds ``breakTarget`` (holiday_prep / summer_bridge preview at the
    child's level, even with no holiday plan or pacing week) and
    ``calendar``; BX10 phase 2 adds ``zipJurisdiction`` and
    ``curriculumSourceTier`` (contract B). ``fetch_jurisdiction`` is the ZIP
    tier's curriculum-svc lookup, injectable like ``fetch_units``.
    """
    started = time.monotonic()
    catalogue_deadline = (
        started + LESSON_CATALOGUE_BUDGET_SECONDS
        if requested_activity == "lesson"
        else None
    )
    on = on_date or date.today().isoformat()

    original_fetch_units = fetch_units
    original_fetch_jurisdiction = fetch_jurisdiction
    original_validate_codes = validate_codes

    async def run_catalogue_call(callback: Callable[..., Awaitable[Any]], *args, **kwargs):
        if catalogue_deadline is None:
            return await callback(*args, **kwargs)
        remaining = catalogue_deadline - time.monotonic()
        if remaining <= 0:
            raise asyncio.TimeoutError
        return await asyncio.wait_for(callback(*args, **kwargs), timeout=remaining)

    async def budgeted_fetch_units(*args, **kwargs):
        try:
            return await run_catalogue_call(original_fetch_units, *args, **kwargs)
        except asyncio.TimeoutError as exc:
            raise ResolverStoreError("catalogue_budget_exceeded", exc) from exc

    async def budgeted_fetch_jurisdiction(*args, **kwargs):
        try:
            return await run_catalogue_call(original_fetch_jurisdiction, *args, **kwargs)
        except asyncio.TimeoutError:
            return _empty_jurisdiction(ZIP_STATUS_UNAVAILABLE)

    async def budgeted_validate_codes(*args, **kwargs):
        validator = original_validate_codes
        if validator is None:
            from brain_svc.services.curriculum_validator import validate_against_catalogue

            validator = validate_against_catalogue
        return await run_catalogue_call(validator, *args, **kwargs)

    if catalogue_deadline is not None:
        fetch_units = budgeted_fetch_units
        fetch_jurisdiction = budgeted_fetch_jurisdiction
        validate_codes = budgeted_validate_codes

    try:
        learner = (
            db.execute(
                text(
                    """SELECT tenant_id, grade_level, upcoming_grade, academic_year,
                              curriculum_framework, curriculum_alignment, schooling_mode,
                              subject_source_policies, summer_bridge_preference,
                              jurisdiction, district_id, district_name, school_id,
                              zip_code, country, region,
                              affiliation_status, parent_confirmed_at,
                              (SELECT lp.preferred_instruction_language
                               FROM language_profiles lp WHERE lp.learner_id = learners.id
                               ORDER BY lp.created_at DESC, lp.id DESC LIMIT 1) AS instruction_language
                       FROM learners WHERE id = :lid"""
                ),
                {"lid": learner_id},
            )
            .mappings()
            .first()
        )
    except Exception as exc:
        _store_failure("learners", exc)
        return _unavailable_context(learner_id, subject, on, failed_op="learners")
    if not learner:
        # Unknown learner → fully degraded, never guess.
        ctx = _degraded_context(subject, on, reason="learner_not_found", grade_level=None)
        ctx["learnerId"] = learner_id
        return _finalize_context(ctx)

    # All school-date decisions use the academic-calendar timezone
    # (invariant 14). When the caller did not pin a date, "today" is the
    # calendar's today — never the server's.
    eff = _effective_calendar(db, learner_id)
    calendar_tz = (str(eff.get("timezone") or "").strip() or None) if eff else None
    if on_date is None:
        on = _today_in_timezone(calendar_tz or DEFAULT_CALENDAR_TZ)

    alignment = _safe_json(learner.get("curriculum_alignment"), {})
    if not isinstance(alignment, dict):
        alignment = {}
    framework = learner.get("curriculum_framework") or alignment.get("framework")
    # BX08 item 2: the ENROLLED grade is the learner row's grade (fallback
    # the alignment band) — never the pacing plan's stored grade, which is
    # kept only as a label (provenance.planGradeLevel).
    grade_level = learner.get("grade_level") or alignment.get("grade_band")
    enrolled_grade = normalize_grade(grade_level)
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
    tenant_id = str(learner.get("tenant_id")) if learner.get("tenant_id") else None

    def _unavailable(op: str) -> dict:
        return _unavailable_context(
            learner_id,
            subject,
            on,
            failed_op=op,
            tenant_id=tenant_id,
            timezone=calendar_tz,
            grade_level=enrolled_grade or grade_level,
        )

    # ----- calendar / pacing state (only relevant for school-bound learners) -
    pacing = _pacing_state(
        db, learner_id, subject, on, school_bound, eff=eff, alignment=alignment
    )
    plan = pacing["plan"]
    current_week = pacing["current_week"]
    next_week = pacing["next_week"]
    all_weeks = pacing["all_weeks"]
    cal_state = pacing["cal_state"]
    summer_bridge_enabled = pacing["summer_bridge_enabled"]
    plan_grade = str(plan.get("grade_level")) if plan and plan.get("grade_level") else None
    if plan:
        framework = plan.get("framework") or framework

    # ----- source precedence (assignment-backed tiers 1-3) -------------------
    # A school/district/teacher tier is available ONLY through an active
    # published `curriculum_assignments` row covering (scope, subject, date) —
    # never through mere school_id/district_id presence (invariant 1). The
    # legacy weekly-focus upload remains a subject+date-filtered compatibility
    # fallback for the teacher tier while assignments roll out.
    # F12-5: assignment rows are fetched for EVERY mode — a homeschool /
    # hybrid-home / independent learner's published uploaded plan (LEARNER
    # scope, parent_homeschool or accepted-teacher authority) resolves the
    # same plan tier as school mode instead of being silently ignored.
    teacher_pick: dict | None = None
    school_pick: dict | None = None
    district_pick: dict | None = None
    legacy_teacher_upload_id: str | None = None
    try:
        classroom_ids = _learner_classroom_ids(db, learner_id)
        candidate_rows = _assignment_rows(db, learner_id, learner, classroom_ids)
        accepted_teachers = _accepted_teacher_ids(db, learner_id)
    except ResolverStoreError as store_err:
        # Infrastructure failure on the authoritative tiers: a typed,
        # retryable UNAVAILABLE state — never a silent fallback lesson.
        return _unavailable(store_err.op)
    assignment_rows, tier_rejections = filter_eligible_assignment_rows(
        candidate_rows,
        learner_id=learner_id,
        tenant_id=tenant_id,
        classroom_ids=classroom_ids,
        school_id=str(learner.get("school_id")) if learner.get("school_id") else None,
        district_id=str(learner.get("district_id")) if learner.get("district_id") else None,
        affiliation_confirmed=str(learner.get("affiliation_status") or "") == "confirmed",
        learner_grade=grade_level,
    )
    for rejected_row, rejection_reason in tier_rejections:
        inc_counter(
            "brain_curriculum_source_rejections_total", {"reason": rejection_reason}
        )
        logger.info(
            "curriculum_resolver_source_rejected",
            extra={
                "learnerId": learner_id,
                "assignmentId": str(rejected_row.get("assignment_id") or ""),
                "scopeType": str(rejected_row.get("scope_type") or ""),
                "reason": rejection_reason,
            },
        )
    if school_bound:
        teacher_pick = select_active_assignment(
            assignment_rows,
            subject,
            on,
            scope_types={"LEARNER", "CLASSROOM"},
            allowed_teacher_ids=accepted_teachers,
        )
        school_pick = select_active_assignment(
            assignment_rows, subject, on, scope_types={"SCHOOL"}
        )
        district_pick = select_active_assignment(
            assignment_rows, subject, on, scope_types={"DISTRICT"}
        )
        if not teacher_pick:
            legacy_teacher_upload_id = _active_teacher_upload_id(db, learner_id, subject, on)
            if legacy_teacher_upload_id:
                inc_counter("brain_curriculum_legacy_upload_fallback_total")
    else:
        # Home-mode plan tier: LEARNER scope ONLY — a homeschooler never
        # inherits SCHOOL/DISTRICT/CLASSROOM rows (source_precedence pins
        # this), and classroom_teacher rows still require an ACCEPTED
        # relationship. The legacy curriculum_uploads fallback stays
        # school-bound-only by design.
        teacher_pick = select_active_assignment(
            assignment_rows,
            subject,
            on,
            scope_types={"LEARNER"},
            allowed_teacher_ids=accepted_teachers,
        )

    tier_candidates: dict[str, str | None] = {
        TIER_TEACHER_PLAN: (
            str(teacher_pick["assignment_id"]) if teacher_pick else legacy_teacher_upload_id
        ),
        TIER_SCHOOL: str(school_pick["assignment_id"]) if school_pick else None,
        TIER_DISTRICT: str(district_pick["assignment_id"]) if district_pick else None,
        TIER_HOMESCHOOL_FRAMEWORK: (alignment.get("framework_id") or framework)
        if not school_bound
        else None,
        TIER_JURISDICTION_LABEL: jurisdiction
        or (str(learner.get("zip_code")) if learner.get("zip_code") else None),
    }

    # ----- BX10 phase 2: the zip_jurisdiction tier ---------------------------
    # Consulted only when no teacher/school/district pick won (no extra
    # network call for learners with a published curriculum).
    strong_pick = bool(tier_candidates[TIER_TEACHER_PLAN]) or (
        school_bound and bool(tier_candidates[TIER_SCHOOL] or tier_candidates[TIER_DISTRICT])
    )
    lookup_location = learner_catalogue_location(learner)
    lookup_country = lookup_location.get("country")
    international = bool(lookup_country and lookup_country.upper() != "US")
    postal_code = str(learner.get("zip_code") or "").strip() or None
    us_zip = normalize_us_zip(postal_code) if not international else None
    lookup_district = zip_lookup_district_id(learner)
    zj: dict | None = None
    if not strong_pick:
        zj = await fetch_jurisdiction(
            subject,
            enrolled_grade,
            zip_code=postal_code if international else us_zip,
            district_id=lookup_district,
            **lookup_location,
        )
        if not isinstance(zj, dict):
            zj = {"status": "unavailable"}
        # Country and region refine the lookup. A new region-only district
        # match does not take over a school learner's curriculum selection.
        if zj.get("status") == ZIP_STATUS_RESOLVED and (
            not school_bound or us_zip or lookup_district
        ):
            raw_zd = zj.get("district")
            zd: dict = raw_zd if isinstance(raw_zd, dict) else {}
            tier_candidates[TIER_ZIP_JURISDICTION] = (
                (zd.get("leaid") if not international else None)
                or us_zip
                or zd.get("id")
                or "zip_jurisdiction"
            )

    source_tier, curriculum_source_id = select_curriculum_source_tier(
        tier_candidates, schooling_mode, subject_source
    )
    curriculum_source = source_for_tier(source_tier)
    source_resolved = is_authoritative_source(curriculum_source)
    picked_assignment: dict | None = None
    if source_tier == TIER_TEACHER_PLAN and teacher_pick:
        picked_assignment = teacher_pick
    elif source_tier == TIER_SCHOOL:
        picked_assignment = school_pick
    elif source_tier == TIER_DISTRICT:
        picked_assignment = district_pick

    # Contract F: a jurisdiction_public district curriculum refines the
    # state order for learners whose ZIP tier won — never homeschool /
    # hybrid-home subjects (D-30: they follow the state's standards).
    district_public: dict | None = None
    public_pick: dict | None = None
    public_mode_ok = schooling_mode in (MODE_IN_SCHOOL, MODE_NOT_IN_SCHOOL) or (
        schooling_mode == MODE_HYBRID and subject_source == "school"
    )
    if source_tier == TIER_ZIP_JURISDICTION and zj and public_mode_ok and not international:
        leaid = (
            str(learner.get("district_id")).strip()
            if is_leaid(learner.get("district_id"))
            else ((zj.get("district") or {}).get("leaid") or None)
        )
        if leaid and is_leaid(leaid):
            public_pick = select_jurisdiction_public_assignment(
                _jurisdiction_public_rows(db, leaid),
                subject=subject,
                on=on,
                leaid=leaid,
                learner_grade=grade_level,
            )
        if public_pick:
            picked_assignment = public_pick
            district_public = {
                "assignmentId": str(public_pick["assignment_id"]),
                "versionId": str(public_pick["version_id"]),
                "districtLeaid": leaid,
            }

    # ----- delivery mode -----------------------------------------------------
    delivery_mode = resolve_delivery_mode(
        schooling_mode,
        cal_state,
        subject_source=subject_source,
        source_resolved=source_resolved or not school_bound,
        summer_bridge_enabled=summer_bridge_enabled,
    )

    degradation_reason = _degradation_for(
        mode_unclassified=mode_unclassified,
        delivery_mode=delivery_mode,
        school_bound=school_bound,
        cal_state=cal_state,
        plan=plan,
        source_resolved=source_resolved,
    )

    # ----- target content (units/standards/objectives) ----------------------
    preview = next_delivery_band(alignment.get("delivery_levels"), subject, grade_level)
    content = _base_content(delivery_mode, degradation_reason, curriculum_source, curriculum_source_id)
    # Whether the ZIP tier's own catalogue / jurisdiction_public version
    # actually supplied the served content (zipJurisdiction.contentSource
    # names a source only then — never a pacing week's or a break preview's).
    zip_content_supplied = False
    try:
        if school_bound and current_week:
            content = await _week_content(
                learner=learner,
                subject=subject,
                grade_level=grade_level,
                content=content,
                current_week=current_week,
                next_week=next_week,
                all_weeks=all_weeks,
                fetch_units=fetch_units,
                preview_band=preview["previewBand"],
            )
        elif school_bound and delivery_mode in _BREAK_MODES:
            content = await _break_day_content(
                learner=learner,
                subject=subject,
                content=content,
                preview_band=preview["previewBand"],
                fetch_units=fetch_units,
            )
        elif source_tier == TIER_ZIP_JURISDICTION and zj and not public_pick:
            content = _zip_catalogue_content(zj, content)
            zip_content_supplied = bool(zj.get("units"))
        elif not school_bound and is_authoritative_source(curriculum_source) and not picked_assignment:
            # F12-5: a published home-mode plan is NOT backfilled from the
            # jurisdiction catalogue — the version's own units/objectives are the
            # target (filled below), and an empty catalogue must never demote a
            # published plan to grade fallback.
            content = await _catalogue_content(
                learner=learner,
                subject=subject,
                grade_level=grade_level,
                content=content,
                fetch_units=fetch_units,
            )
    except ResolverStoreError as store_err:
        return _unavailable(store_err.op)
    break_mode = school_bound and content["delivery_mode"] in _BREAK_MODES

    # ----- published-version grounding (assignment-backed sources) -----------
    # When the winning source is a published assignment, the version's own
    # units/objectives/validated standards are the target — with stable IDs so
    # assessment/lesson/tutor runs can persist exactly which objective they
    # served. Pacing weeks still decide WHERE in the sequence the class is.
    # BX08: in break modes the CURRENT unit never overwrites the break
    # preview (no first_unit_fallback onto unit 1 during summer) — the break
    # target below supplies content, unit and objective ids.
    active_unit_id: str | None = None
    unit_selection: str | None = None
    objective_details: list[dict] = []
    unverified_standards: list[str] = []
    # The version's own objective codes: publish-validated (validation_status
    # = valid, family-svc's POST …/validate-standards against curriculum-svc
    # with the version's jurisdiction) and stored in the teacher's notation.
    publish_validated: set[str] = set()
    version_id: str | None = str(picked_assignment["version_id"]) if picked_assignment else None
    if picked_assignment and version_id and not break_mode:
        try:
            v_units = _version_units(db, version_id)
        except ResolverStoreError as store_err:
            return _unavailable(store_err.op)
        active_unit, unit_selection = pick_active_unit_with_reason(
            v_units, on, content.get("active_unit")
        )
        if active_unit:
            if public_pick is not None and picked_assignment is public_pick:
                zip_content_supplied = True
            active_unit_id = str(active_unit.get("id")) if active_unit.get("id") else None
            content["active_unit"] = active_unit.get("title") or content.get("active_unit")
            if active_unit.get("term_number") is not None:
                content["term_number"] = content["term_number"] or active_unit.get("term_number")
            if active_unit_id:
                try:
                    unit_objective_rows = _unit_objectives(db, active_unit_id)
                except ResolverStoreError as store_err:
                    return _unavailable(store_err.op)
                unverified_standards = _unit_unverified_standards(unit_objective_rows)
                objective_details = build_objective_details(
                    unit_objective_rows,
                    proposed_mappings_steer=(
                        _proposed_mappings_steer(db, learner.get("tenant_id"))
                        if any(
                            objective_mapping_status(o) == MAPPING_PROPOSED
                            for o in unit_objective_rows
                        )
                        else False
                    ),
                )
            if objective_details:
                content["objectives"] = [o["text"] for o in objective_details if o.get("text")]
                obj_standards = [c for o in objective_details for c in o["standardCodes"]]
                if obj_standards:
                    content["standards"] = obj_standards
                    publish_validated = set(obj_standards)
                elif unverified_standards:
                    # A pacing week can still contain the codes from before
                    # publication. The version's unverified codes are for
                    # adult review and cannot re-enter through that fallback.
                    blocked = {ccss_short_code(code).casefold() for code in unverified_standards}
                    content["standards"] = [
                        code
                        for code in content["standards"]
                        if ccss_short_code(code).casefold() not in blocked
                    ]

    # ----- BX08: the break target (holiday_prep / summer_bridge) -------------
    break_target: dict | None = None
    syllabus: dict | None = None
    if break_mode:
        brk = pacing.get("break") or _break_from_week(current_week)
        break_end = _date_str((brk or {}).get("end_date"))
        first_school_day = first_school_day_after(eff, break_end) if break_end else None
        eval_day = first_school_day or _next_day(break_end) or on
        is_summer = cal_state == CAL_SUMMER
        try:
            syllabus = _next_term_syllabus(
                db,
                learner=learner,
                learner_id=learner_id,
                subject=subject,
                eval_day=eval_day,
                candidate_rows=candidate_rows,
                classroom_ids=classroom_ids,
                accepted_teachers=accepted_teachers,
                # After summer the child is a grade up: next year's syllabus
                # applies to the upcoming grade, not the closing one.
                learner_grade=(upcoming_grade if is_summer and upcoming_grade else grade_level),
                is_summer=is_summer,
                pacing_unit_title=(
                    None
                    if is_summer
                    else next_instruction_unit_title(current_week, next_week, all_weeks)
                ),
                break_start=_date_str((brk or {}).get("start_date")),
            )
        except ResolverStoreError as store_err:
            return _unavailable(store_err.op)
        bt_standards: list[str] = []
        if syllabus:
            next_term_source = NEXT_TERM_TEACHER_SYLLABUS
            bt_objectives = syllabus["objectives"]
            # Publish-validated (validation_status = valid) — not re-validated.
            bt_standards = _uniq_codes(c for o in bt_objectives for c in o["standardCodes"])
        else:
            next_term_source = NEXT_TERM_SKILL_GRAPH
            try:
                units = await _preview_units(
                    content, learner=learner, subject=subject,
                    preview_band=preview["previewBand"], fetch_units=fetch_units,
                )
            except ResolverStoreError as store_err:
                return _unavailable(store_err.op)
            bt_objectives = skill_graph_preview_objectives(units)
            proposed = _uniq_codes(c for o in bt_objectives for c in o["standardCodes"])
            if proposed:
                # Validated against the PREVIEW band — never the current grade.
                accepted, val_reason = await _validate_keyed(
                    proposed,
                    catalogue_validation_keys(units),
                    subject=catalogue_subject(subject),
                    grade_band=preview["previewBand"],
                    country=lookup_country,
                    region=lookup_location.get("region"),
                    postal_code=postal_code,
                    district_id=learner.get("district_id"),
                    language=lookup_location.get("language"),
                    validate_codes=validate_codes,
                )
                if val_reason:
                    content["degradation_reason"] = content["degradation_reason"] or val_reason
                keep = set(accepted)
                for o in bt_objectives:
                    o["standardCodes"] = [c for c in o["standardCodes"] if c in keep]
                    o["focusStandardCodes"] = [ccss_short_code(c) for c in o["standardCodes"]]
                bt_standards = [c for c in proposed if c in keep]
        break_target = build_break_target(
            mode=content["delivery_mode"],
            subject=subject,
            brk=brk,
            first_school_day=first_school_day,
            eff=eff,
            preview=preview,
            next_term_source=next_term_source,
            objectives=bt_objectives,
            standards=bt_standards,
            syllabus=syllabus,
            holiday_prep=content.get("holiday_prep"),
            summer_bridge=content.get("summer_bridge"),
            summer_bridge_opt_in=summer_bridge_enabled,
        )
        content["objectives"] = [o["text"] for o in bt_objectives if o.get("text")]
        content["standards"] = list(bt_standards)
        content["active_unit"] = syllabus.get("unitTitle") if syllabus else None
        if syllabus:
            active_unit_id = syllabus["unitId"]
            unit_selection = syllabus["unitSelection"]
            objective_details = list(syllabus["objectiveDetails"])
            unverified_standards = syllabus["unverifiedStandards"]
            version_id = syllabus["versionId"]
        else:
            active_unit_id = None
            unit_selection = None
            objective_details = []
            version_id = None
    content.pop("_preview_units", None)
    validation_keys = content.pop("_validation_keys", None) or {}

    delivery_mode = content["delivery_mode"]
    degradation_reason = content["degradation_reason"]
    curriculum_source = content["curriculum_source"]
    curriculum_source_id = content["curriculum_source_id"]
    if curriculum_source == SRC_GRADE_FALLBACK:
        source_tier = TIER_GRADE_FALLBACK
    standards = content["standards"]

    # ----- validate standards against the authoritative catalogue ------------
    # LLMs never decide truth: any standard reaching a lesson must exist in the
    # catalogue for the learner's jurisdiction. If the catalogue can't be
    # consulted, standards are dropped (degraded) rather than trusted. Break
    # modes validated their preview codes above (at the preview band) or
    # carry publish-validated syllabus codes. A published version's objective
    # codes are publish-validated too and are NOT re-validated (contract
    # §B.1, the same rule as the break syllabus): they are stored in the
    # teacher's notation ("4.NBT.B.5") while the lookup answers catalogue
    # skill ids, so a re-check would drop every one of them silently.
    to_check = [c for c in standards or [] if c not in publish_validated]
    if to_check and not break_mode:
        checked, val_reason = await _validate_keyed(
            to_check,
            validation_keys,
            subject=catalogue_subject(subject),
            grade_band=enrolled_grade,
            country=lookup_country,
            region=lookup_location.get("region"),
            postal_code=postal_code,
            district_id=lookup_district if source_tier == TIER_ZIP_JURISDICTION else learner.get("district_id"),
            language=lookup_location.get("language"),
            validate_codes=validate_codes,
        )
        keep = publish_validated | set(checked)
        standards = [c for c in standards if c in keep]
        if val_reason:
            degradation_reason = degradation_reason or val_reason

    # Narrowed alias: non-None exactly when an assignment-backed source won
    # (or a jurisdiction_public district version supplies the ZIP tier), so
    # index/get uses below typecheck without repeating the compound guard.
    current_assignment: dict | None
    if public_pick is not None and source_tier == TIER_ZIP_JURISDICTION:
        current_assignment = public_pick
    elif curriculum_source in (SRC_TEACHER_PLAN, SRC_SCHOOL, SRC_DISTRICT):
        current_assignment = picked_assignment
    else:
        current_assignment = None
    # Break modes: the PREVIEW's assignment when the teacher's syllabus
    # supplies the next term; else the current source (version/unit/objective
    # ids stay null — the skill-graph preview is not a published unit).
    active_assignment = (
        syllabus["assignment"] if (break_mode and syllabus) else current_assignment
    )
    picked_is_active = active_assignment is not None
    label_only = source_tier == TIER_JURISDICTION_LABEL and not picked_is_active
    if label_only:
        degradation_reason = degradation_reason or "no_authoritative_curriculum_source"

    zip_block: dict | None = (
        build_zip_jurisdiction_block(
            zj,
            zip_code=learner.get("zip_code"),
            subject=subject,
            enrolled_grade=enrolled_grade,
            district_public=district_public,
            content_supplied=zip_content_supplied,
            international=international,
        )
        if zj is not None
        else None
    )
    if zip_block is not None and source_tier != TIER_ZIP_JURISDICTION:
        # Consulted but did not supply the content (split / unmapped ZIP, or
        # a lower tier won): it informs, it does not claim the content.
        zip_block["contentSource"] = None
    standards_stand_in: StandardsStandIn | None = None
    if zip_block is not None and zip_block["contentSource"] == "ccss_catalogue":
        catalogue_provenance = zip_block["provenance"]
        if isinstance(catalogue_provenance, str) and catalogue_provenance.startswith(
            "ccss_proxy_for_"
        ):
            proxy_framework = zip_block["framework"]
            notice = zip_block["adultNotice"]
            standards_stand_in = {
                "framework": (
                    proxy_framework
                    if isinstance(proxy_framework, str) and proxy_framework
                    else "us-ccss"
                ),
                "reason": (
                    notice
                    if isinstance(notice, str) and notice
                    else "The catalogue supplies Common Core as a stand-in."
                ),
            }
    if label_only:
        honesty_state: CurriculumHonestyState = "label_only"
    elif curriculum_source == SRC_GRADE_FALLBACK:
        honesty_state = "fallback"
    elif standards_stand_in:
        honesty_state = "stand_in"
    else:
        honesty_state = "aligned"
    honesty: CurriculumSourceHonesty = {
        "state": honesty_state,
        "fallbackUsed": curriculum_source == SRC_GRADE_FALLBACK or label_only,
        "standardsStandIn": standards_stand_in,
        "unverifiedStandards": unverified_standards,
    }
    provenance = build_provenance(
        schooling_mode=schooling_mode,
        delivery_mode=delivery_mode,
        curriculum_source=curriculum_source,
        curriculum_source_id=curriculum_source_id,
        framework=framework,
        jurisdiction=jurisdiction,
        grade_level=enrolled_grade or grade_level,
        upcoming_grade_level=upcoming_grade,
        academic_year=academic_year,
        term_number=content["term_number"],
        unit=content["active_unit"],
        standard_codes=standards,
        pacing_plan_id=str(plan["id"]) if plan else None,
        pacing_week_id=content["pacing_week_id"],
        effective_date=on,
        personalization_snapshot_version=None,
        degradation_reason=degradation_reason,
        curriculum_version_id=version_id if picked_is_active else None,
        assignment_id=(
            str(active_assignment["assignment_id"]) if active_assignment is not None else None
        ),
        unit_id=active_unit_id if picked_is_active else None,
        objective_ids=[o["id"] for o in objective_details] if picked_is_active else [],
        unit_selection=unit_selection if picked_is_active else None,
        break_target=break_target,
        source_tier=source_tier,
        zip_jurisdiction=zip_block,
        plan_grade_level=plan_grade,
    )

    # How the winning source is backed — the parent hub's honesty states hang
    # off this: only "published" may render a connected claim, and only with
    # its exact version + assignment pins (the target schema's published-pins
    # rule). BX08: a skill-graph break preview keeps the current assignment
    # but pins no version (it is catalogue content at the preview band, not a
    # published unit), so it is "standards_catalogue" — the value
    # learning-svc's buildResolvedTarget already maps that case to. The
    # family-svc hub keeps the connected label through the break from
    # breakTarget + provenance.assignmentId, not from this status.
    if picked_is_active and version_id is not None:
        source_status = "published"
    elif picked_is_active:
        source_status = "standards_catalogue"
    elif curriculum_source == SRC_TEACHER_PLAN:
        source_status = "legacy_active_upload"
    elif curriculum_source == SRC_JURISDICTION:
        source_status = "standards_catalogue"
    elif curriculum_source == SRC_HOMESCHOOL_FRAMEWORK:
        source_status = "parent_selected"
    else:
        source_status = "fallback"

    result = {
        "learnerId": learner_id,
        "tenantId": tenant_id,
        "timezone": calendar_tz,
        "subject": subject,
        "requestedActivity": requested_activity,
        "schoolingMode": schooling_mode,
        "schoolingModeUnclassified": mode_unclassified,
        "subjectSource": subject_source,
        "deliveryMode": delivery_mode,
        "curriculumSource": curriculum_source,
        "curriculumSourceTier": source_tier,
        "curriculumSourceId": curriculum_source_id,
        "curriculumVersionId": version_id if picked_is_active else None,
        "sourceStatus": source_status,
        "sourceAuthority": (
            str(active_assignment.get("authority_name") or "") or None
            if active_assignment is not None
            else None
        ),
        "affiliation": {
            "districtId": str(learner.get("district_id")) if learner.get("district_id") else None,
            "districtName": learner.get("district_name"),
            "schoolId": str(learner.get("school_id")) if learner.get("school_id") else None,
            "confirmed": str(learner.get("affiliation_status") or "") == "confirmed",
        },
        "course": (
            {
                "id": version_id,
                "code": active_assignment.get("course_code"),
                "name": active_assignment.get("course_name") or active_assignment.get("version_title"),
            }
            if active_assignment is not None
            else None
        ),
        "framework": framework,
        "jurisdiction": jurisdiction,
        "gradeLevel": enrolled_grade or grade_level,
        "upcomingGradeLevel": upcoming_grade,
        "gradeTransition": transition,
        "academicYear": academic_year,
        "termNumber": content["term_number"],
        "calendarState": cal_state if school_bound else "not_applicable",
        "calendar": _calendar_block(eff),
        "activeUnit": content["active_unit"],
        "activeUnitId": active_unit_id,
        "priorUnits": content["prior_units"],
        "nextUnits": content["next_units"],
        "standards": standards,
        "honesty": honesty,
        "objectives": content["objectives"],
        "objectiveDetails": objective_details,
        "prerequisites": [],
        "holidayPrep": content["holiday_prep"],
        "summerBridge": content["summer_bridge"],
        "breakTarget": break_target,
        "zipJurisdiction": zip_block,
        "personalizationInputs": {},
        "fallbackUsed": honesty["fallbackUsed"],
        "provenance": provenance,
        "degradationReason": degradation_reason,
    }
    record_histogram(
        "brain_curriculum_resolver_latency_seconds", time.monotonic() - started
    )
    return _finalize_context(result)


def _degraded_context(subject: str, on: str, *, reason: str, grade_level: str | None) -> dict:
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
    honesty: CurriculumSourceHonesty = {
        "state": "fallback",
        "fallbackUsed": True,
        "standardsStandIn": None,
        "unverifiedStandards": [],
    }
    return {
        "learnerId": None,
        "tenantId": None,
        "timezone": None,
        "subject": subject,
        "schoolingMode": None,
        "deliveryMode": DM_DEGRADED_FALLBACK,
        "curriculumSource": SRC_GRADE_FALLBACK,
        "curriculumSourceId": None,
        "sourceStatus": "fallback",
        "gradeLevel": grade_level,
        "calendarState": CAL_NONE,
        "standards": [],
        "honesty": honesty,
        "objectives": [],
        "fallbackUsed": honesty["fallbackUsed"],
        "provenance": prov,
        "degradationReason": reason,
    }


def _find_active_plan(db: Any, learner_id: str, subject: str) -> Any:
    """Active pacing plan for the learner+subject, tolerant of subject-naming
    differences (e.g. lesson-svc "Mathematics" vs. pacing "math"). Tries the
    most-specific subject candidate first; falls back to any active plan whose
    stored subject matches a candidate case-insensitively."""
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


def _break_kind_on(db: Any, calendar_id: Any, on_date: str) -> str | None:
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


def legacy_uploads_fallback_enabled() -> bool:
    """Bounded compatibility window for the legacy ``curriculum_uploads``
    teacher tier (WS7). The 2026-06-30 sunset has passed, so the default is
    now OFF — a tenant still mid-reconciliation opts back in explicitly
    with ``AIVO_LEGACY_CURRICULUM_UPLOADS_FALLBACK=on`` for its migration
    window; once off, curriculum_uploads can never be an authoritative
    teacher source again. The tier is always labelled
    ``legacy_active_upload`` and never renders a published/connected claim."""
    raw = str(os.environ.get("AIVO_LEGACY_CURRICULUM_UPLOADS_FALLBACK", "")).strip().lower()
    return raw in ("true", "1", "on", "yes")


def _active_teacher_upload_id(db: Any, learner_id: str, subject: str, on: str) -> str | None:
    """Legacy weekly-focus compatibility fallback for the teacher tier: the
    ACTIVE ``curriculum_uploads`` row matching THIS subject whose week window
    covers ``on`` (undated rows count as current). Mirrors tutor-svc's
    getActiveCurriculumFocus selection — filtering happens here because the
    row set is tiny and the subject seam ("Mathematics" vs "math") needs the
    canonical-subject compare, not SQL equality. Assignment-backed teacher
    plans always win over this fallback.

    Unlike the core stores, a failure here degrades QUIETLY to "no legacy
    tier" (logged + counted): the legacy table is optional by design and its
    absence is a correct answer, not an infrastructure lie."""
    if not legacy_uploads_fallback_enabled():
        return None
    try:
        rows = (
            db.execute(
                text(
                    """SELECT id, subject, week_start, week_end FROM curriculum_uploads
                       WHERE learner_id = :lid AND status = 'ACTIVE'
                       ORDER BY created_at DESC LIMIT 20"""
                ),
                {"lid": learner_id},
            )
            .mappings()
            .all()
        )
    except Exception as exc:
        logger.warning(
            "curriculum_resolver_legacy_uploads_read_failed", extra={"error": str(exc)[:300]}
        )
        inc_counter("brain_curriculum_legacy_upload_read_failures_total")
        return None
    want = canonical_subject(subject)
    on_day = _date_str(on) or ""
    dated_pick: str | None = None
    undated_pick: str | None = None
    for r in rows:
        if canonical_subject(r.get("subject")) != want:
            continue
        start = _date_str(r.get("week_start"))
        end = _date_str(r.get("week_end"))
        if start or end:
            if (not start or start <= on_day) and (not end or on_day <= end):
                dated_pick = dated_pick or (str(r["id"]) if r.get("id") else None)
        else:
            undated_pick = undated_pick or (str(r["id"]) if r.get("id") else None)
    return dated_pick or undated_pick


def _accepted_teacher_ids(db: Any, learner_id: str) -> set[str]:
    """User ids of teachers whose relationship with the learner is currently
    ACCEPTED. Python-side status filter is deliberate: revocation must take
    effect on the very next resolution, and the set is tiny."""
    try:
        rows = (
            db.execute(
                text(
                    """SELECT teacher_user_id, status FROM learner_teachers
                       WHERE learner_id = :lid"""
                ),
                {"lid": learner_id},
            )
            .mappings()
            .all()
        )
    except Exception as exc:
        raise _store_failure("learner_teachers", exc) from exc
    return {
        str(r["teacher_user_id"])
        for r in rows
        if r.get("teacher_user_id") and str(r.get("status") or "") == "ACCEPTED"
    }


def _learner_classroom_ids(db: Any, learner_id: str) -> list[str]:
    try:
        rows = (
            db.execute(
                text(
                    """SELECT classroom_id FROM classroom_enrollments
                       WHERE learner_id = :lid"""
                ),
                {"lid": learner_id},
            )
            .mappings()
            .all()
        )
    except Exception as exc:
        raise _store_failure("classroom_enrollments", exc) from exc
    return [str(r["classroom_id"]) for r in rows if r.get("classroom_id")]


def _assignment_rows(
    db: Any, learner_id: str, learner: dict, classroom_ids: list[str]
) -> list[dict]:
    """Candidate assignment rows across every scope the learner belongs to,
    joined to their version + source so the pure eligibility filter and
    selector can apply the tenant/scope/verification/date truth conditions.

    Tenant isolation is EXPLICIT here: the SQL restricts candidates to the
    learner's tenant (tenant-NULL rows pass through for the pure filter's
    documented platform/jurisdiction global-source rule); the pure
    :func:`filter_eligible_assignment_rows` then re-verifies every row —
    the policy lives in exhaustively-tested Python, the SQL just narrows.

    A query failure raises :class:`ResolverStoreError` — it must never
    silently drop the teacher/school/district tiers (invariant 15)."""
    scope_ids = [learner_id]
    scope_ids += classroom_ids
    if learner.get("school_id"):
        scope_ids.append(str(learner["school_id"]))
    if learner.get("district_id"):
        scope_ids.append(str(learner["district_id"]))
    try:
        rows = (
            db.execute(
                text(
                    """SELECT a.id AS assignment_id, a.scope_type, a.scope_id, a.subject,
                              a.grade_level, a.effective_from, a.effective_to, a.precedence,
                              a.status AS assignment_status, a.assigned_by, a.tenant_id,
                              v.id AS version_id, v.status AS version_status,
                              v.title AS version_title, v.subject AS version_subject,
                              v.academic_year, v.course_code, v.course_name,
                              v.effective_from AS version_effective_from,
                              v.effective_to AS version_effective_to,
                              v.tenant_id AS version_tenant_id,
                              s.id AS source_row_id,
                              s.tenant_id AS source_tenant_id,
                              s.authority_type, s.authority_ref, s.authority_name,
                              s.verification_status
                       FROM curriculum_assignments a
                       JOIN curriculum_versions v ON v.id = a.curriculum_version_id
                       LEFT JOIN curriculum_sources s ON s.id = v.source_id
                       WHERE a.scope_id = ANY(:scope_ids)
                         AND a.status IN ('active', 'scheduled')
                         AND (a.tenant_id IS NULL OR a.tenant_id = :tenant_id)"""
                ),
                {
                    "scope_ids": scope_ids,
                    "tenant_id": str(learner["tenant_id"]) if learner.get("tenant_id") else None,
                },
            )
            .mappings()
            .all()
        )
    except Exception as exc:
        raise _store_failure("curriculum_assignments", exc) from exc
    return [dict(r) for r in rows]


def _version_units(db: Any, version_id: str) -> list[dict]:
    try:
        rows = (
            db.execute(
                text(
                    """SELECT id, term_number, order_index, title, duration_weeks,
                              topics, vocabulary, pacing_start, pacing_end
                       FROM curriculum_version_units
                       WHERE version_id = :vid
                       ORDER BY term_number ASC, order_index ASC"""
                ),
                {"vid": version_id},
            )
            .mappings()
            .all()
        )
    except Exception as exc:
        raise _store_failure("curriculum_version_units", exc) from exc
    return [dict(r) for r in rows]


def _unit_objectives(db: Any, unit_id: str) -> list[dict]:
    """Return a unit's validated standards and separate adult-review codes."""
    try:
        rows = (
            db.execute(
                text(
                    """SELECT o.id, o.unit_id, o.order_index, o.objective_text,
                              o.requirement, o.cognitive_level, o.skill_refs,
                              -- BX06 (0346): read through to_jsonb so a DB that
                              -- predates the column answers NULL (→ the
                              -- backfill rule in objective_mapping_status)
                              -- instead of failing the whole resolution.
                              to_jsonb(o) ->> 'mapping_status' AS mapping_status,
                              to_jsonb(o) ->> 'mapping_source' AS mapping_source,
                              -- SG08: the objective's own source requirements
                              -- (ingestion columns). Same to_jsonb read: a DB
                              -- without the columns answers NULL = none.
                              to_jsonb(o) -> 'teacher_constraints' AS teacher_constraints,
                              to_jsonb(o) -> 'source_anchor' AS source_anchor,
                              COALESCE(codes.valid, '[]'::json) AS standard_codes,
                              COALESCE(codes.unverified, '[]'::json) AS unverified_standard_codes
                       FROM curriculum_unit_objectives o
                       LEFT JOIN LATERAL (
                           SELECT json_agg(s.standard_code)
                                      FILTER (WHERE s.validation_status = 'valid') AS valid,
                                  json_agg(DISTINCT s.standard_code ORDER BY s.standard_code)
                                      FILTER (WHERE s.validation_status IN ('pending', 'unrecognized'))
                                      AS unverified
                           FROM curriculum_objective_standards s
                           WHERE s.objective_id = o.id
                       ) codes ON TRUE
                       WHERE o.unit_id = :uid
                       ORDER BY o.order_index ASC"""
                ),
                {"uid": unit_id},
            )
            .mappings()
            .all()
        )
    except Exception as exc:
        raise _store_failure("curriculum_unit_objectives", exc) from exc
    out = []
    for r in rows:
        d = dict(r)
        d["standard_codes"] = _safe_json(d.get("standard_codes"), [])
        d["unverified_standard_codes"] = _safe_json(d.get("unverified_standard_codes"), [])
        out.append(d)
    return out


UNIT_PICK_SYLLABUS_PACING = "syllabus_pacing"
UNIT_PICK_PACING_WEEK_TITLE = "pacing_week_title"
UNIT_PICK_SYLLABUS_GAP = "syllabus_pacing_gap"
UNIT_PICK_SYLLABUS_NOT_STARTED = "syllabus_pacing_not_started"
UNIT_PICK_FIRST_UNIT_FALLBACK = "first_unit_fallback"


def pick_active_unit_with_reason(
    units: list[dict], on: str, pacing_unit_title: str | None
) -> tuple[dict | None, str | None]:
    """The unit the class is on right now, and HOW it was chosen (BX06).

    Order (strongest first):
      1. a unit whose pacing window covers the date (``syllabus_pacing``) —
         explicit planning-assistant dates and the brain-computed calendar
         walk (``unit_pacing``) both land in pacing_start/pacing_end;
      2. the unit matching the live pacing week's title
         (``pacing_week_title``);
      3. a dated syllabus whose windows do not cover the date: the most
         recently started unit (``syllabus_pacing_gap`` — e.g. a break
         between units, or after the last unit ended), or the first dated
         unit when nothing has started yet (``syllabus_pacing_not_started``);
      4. the first unit in sequence (``first_unit_fallback``) — the last
         resort, labelled so provenance never hides it.
    Never None while units exist."""
    if not units:
        return None, None
    on_day = _date_str(on) or ""
    dated: list[tuple[str, dict]] = []
    for u in units:
        start = _date_str(u.get("pacing_start"))
        end = _date_str(u.get("pacing_end"))
        if start and end and start <= on_day <= end:
            return u, UNIT_PICK_SYLLABUS_PACING
        if start and end:
            dated.append((start, u))
    if pacing_unit_title:
        want = str(pacing_unit_title).strip().lower()
        for u in units:
            if str(u.get("title") or "").strip().lower() == want:
                return u, UNIT_PICK_PACING_WEEK_TITLE
    if dated:
        dated.sort(key=lambda pair: pair[0])
        started = [u for start, u in dated if start <= on_day]
        if started:
            return started[-1], UNIT_PICK_SYLLABUS_GAP
        return dated[0][1], UNIT_PICK_SYLLABUS_NOT_STARTED
    return units[0], UNIT_PICK_FIRST_UNIT_FALLBACK


def _pick_active_unit(units: list[dict], on: str, pacing_unit_title: str | None) -> dict | None:
    """Back-compat shim over :func:`pick_active_unit_with_reason` (callers
    that only need the unit). Never None while units exist."""
    unit, _reason = pick_active_unit_with_reason(units, on, pacing_unit_title)
    return unit


# ---------------------------------------------------------------------------
# BX06 — objective → skill mapping on the wire (contract C)
# ---------------------------------------------------------------------------
MAPPING_PROPOSED = "proposed"
MAPPING_CONFIRMED = "confirmed"
MAPPING_UNMAPPED = "unmapped"
MAPPING_STATUSES = (MAPPING_PROPOSED, MAPPING_CONFIRMED, MAPPING_UNMAPPED)

#: tenants.settings key that lets 'proposed' (model/standard-suggested,
#: not yet teacher-confirmed) mappings steer lessons. Default false.
PROPOSED_MAPPINGS_STEER_KEY = "teacherObjectiveProposedMappingsSteer"


def flatten_skill_refs(value: Any) -> list[str]:
    """Bare graph skill ids from a stored ``skill_refs`` value.

    Tolerates both stored shapes — ``[{graph, skillId}]`` (the documented
    schema shape; ``skill_id`` accepted too) and plain strings — plus a
    JSON-encoded string of either. Blank / non-string ids are dropped
    (aivo-intelligence-contracts requires non-empty strings) and order is
    kept with duplicates removed."""
    refs = _safe_json(value, [])
    if isinstance(refs, (str, dict)):
        refs = [refs]
    if not isinstance(refs, list):
        return []
    out: list[str] = []
    for r in refs:
        if isinstance(r, str):
            sid = r.strip()
        elif isinstance(r, dict):
            raw = r.get("skillId", r.get("skill_id"))
            sid = raw.strip() if isinstance(raw, str) else ""
        else:
            continue
        if sid and sid not in out:
            out.append(sid)
    return out


def objective_mapping_status(row: dict) -> str:
    """The objective's mapping status. A row from a database that predates
    migration 0346 has no ``mapping_status`` (NULL through ``to_jsonb``):
    mirror 0346's backfill — non-empty skill refs were hand-authored, so
    ``confirmed``; otherwise ``unmapped``. Unknown values never steer."""
    raw = row.get("mapping_status")
    if raw is None:
        return MAPPING_CONFIRMED if flatten_skill_refs(row.get("skill_refs")) else MAPPING_UNMAPPED
    status = str(raw).strip().lower()
    return status if status in MAPPING_STATUSES else MAPPING_UNMAPPED


def mapping_steers(status: str, *, proposed_mappings_steer: bool) -> bool:
    """Contract B: confirmed always steers; proposed only under the tenant
    policy; unmapped (and anything unknown) never."""
    if status == MAPPING_CONFIRMED:
        return True
    if status == MAPPING_PROPOSED:
        return bool(proposed_mappings_steer)
    return False


#: SG08 bounds — a teacher constraint is a short source line, not a document.
TEACHER_CONSTRAINT_MAX_CHARS = 300
TEACHER_CONSTRAINTS_MAX = 8
_SOURCE_LINE_CONTROL_RE = re.compile(r"[\x00-\x1f\x7f\u2028\u2029]+")
_SOURCE_LINE_SPACE_RE = re.compile(r"\s{2,}")


def _source_line(value: Any, limit: int) -> str | None:
    """One untrusted source string as a bounded single line, or None."""
    if not isinstance(value, str):
        return None
    line = _SOURCE_LINE_SPACE_RE.sub(" ", _SOURCE_LINE_CONTROL_RE.sub(" ", value)).strip()
    if not line:
        return None
    return line if len(line) <= limit else line[: limit - 1].rstrip() + "…"


def objective_teacher_constraints(raw: Any) -> list[str]:
    """SG08: the method/material lines the class source requires for one
    objective (wire contract §2 ``teacherConstraints``). Strings only, one
    line each, bounded, de-duplicated in source order. A missing column, a
    NULL or any other shape is ``[]`` — a method is never invented."""
    raw = _safe_json(raw, [])
    if not isinstance(raw, list):
        return []
    out: list[str] = []
    for item in raw:
        line = _source_line(item, TEACHER_CONSTRAINT_MAX_CHARS)
        if line and line not in out:
            out.append(line)
        if len(out) >= TEACHER_CONSTRAINTS_MAX:
            break
    return out


def objective_source_anchor(raw: Any) -> dict | None:
    """SG08: the objective's source anchor in the wire-contract shape
    ``{label, page, locator}``. Only an object with a non-empty ``label`` is
    an anchor; legacy shapes (``{line}``, ``{start, end}``) are ``None``."""
    raw = _safe_json(raw, None)
    if not isinstance(raw, dict):
        return None
    label = _source_line(raw.get("label"), 160)
    if not label:
        return None
    page = raw.get("page")
    return {
        "label": label,
        "page": page if isinstance(page, int) and not isinstance(page, bool) and page > 0 else None,
        "locator": _source_line(raw.get("locator"), 160),
    }


def build_objective_details(rows: list[dict], *, proposed_mappings_steer: bool) -> list[dict]:
    """objectiveDetails wire entries (contract C). ``skillRefs`` carries the
    flattened graph skill ids ONLY when the mapping steers — a non-steering
    mapping must not reach the sequencer's focus set — and
    ``mappingStatus`` always says which state the objective is in.

    SG08: each entry also carries the objective's own ``teacherConstraints``
    (``[]`` when the source states none) and ``sourceAnchor`` (``None`` when
    unknown), so the lesson contract can keep the teacher's required
    method/material and cite where the objective sits in the source."""
    out: list[dict] = []
    for o in rows:
        status = objective_mapping_status(o)
        steers = mapping_steers(status, proposed_mappings_steer=proposed_mappings_steer)
        out.append(
            {
                "id": str(o.get("id")),
                "text": o.get("objective_text"),
                "requirement": o.get("requirement") or "required",
                "cognitiveLevel": o.get("cognitive_level"),
                "standardCodes": list(o.get("standard_codes") or []),
                "skillRefs": flatten_skill_refs(o.get("skill_refs")) if steers else [],
                "mappingStatus": status,
                "teacherConstraints": objective_teacher_constraints(o.get("teacher_constraints")),
                "sourceAnchor": objective_source_anchor(o.get("source_anchor")),
            }
        )
    return out


def _proposed_mappings_steer(db: Any, tenant_id: Any) -> bool:
    """The tenant policy key ``settings.teacherObjectiveProposedMappingsSteer``
    — strictly ``true`` turns it on. Missing tenant / unreadable settings
    fail closed to False (a proposal steering is the riskier direction)."""
    if not tenant_id:
        return False
    try:
        row = (
            db.execute(
                text("SELECT settings FROM tenants WHERE id = CAST(:tid AS uuid)"),
                {"tid": str(tenant_id)},
            )
            .mappings()
            .first()
        )
    except Exception as exc:
        logger.warning(
            "curriculum_resolver_tenant_policy_read_failed", extra={"error": str(exc)[:300]}
        )
        return False
    settings = _safe_json(row.get("settings") if row else None, {})
    return isinstance(settings, dict) and settings.get(PROPOSED_MAPPINGS_STEER_KEY) is True


async def _validate_standards(
    standards: list[str],
    *,
    subject: str | None,
    grade_band: str | None,
    country: str | None,
    region: str | None,
    postal_code: str | None,
    district_id: str | None,
    language: str | None = None,
    validate_codes: Callable[..., Awaitable[Any]] | None = None,
) -> tuple[list[str], str | None]:
    """Validate proposed standard codes against curriculum-svc. Returns the
    accepted codes and an optional degradation reason. The validator is
    imported lazily / injectable so this module stays importable without the
    httpx-backed dependency and is unit-testable offline."""
    proposed = [{"code": s} for s in standards if s]
    if not proposed:
        return [], None
    try:
        if validate_codes is None:
            from brain_svc.services.curriculum_validator import (
                validate_against_catalogue,
            )

            validate_codes = validate_against_catalogue
        result = await validate_codes(
            proposed,
            subject=subject,
            grade_band=grade_band,
            country=country,
            region=region,
            postal_code=postal_code,
            district_id=district_id,
            language=language,
        )
    except Exception as exc:
        logger.warning("standard validation error: %s", exc)
        return [], "standard_validation_unavailable"

    accepted = [
        str(n["code"])
        for n in getattr(result, "accepted", [])
        if isinstance(n, dict) and n.get("code")
    ]
    if not getattr(result, "catalogue_available", True):
        return [], "catalogue_unavailable_standards_dropped"
    if getattr(result, "rejected", None):
        logger.info("resolver dropped %d unvalidated standards", len(result.rejected))
    return accepted, None
