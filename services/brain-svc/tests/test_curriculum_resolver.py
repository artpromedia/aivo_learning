"""Curriculum-Mode E2E — shared resolver behavior.

Proves the ONE server-side resolver selects the correct delivery mode +
curriculum source for every schooling context and calendar state, validates
standards against the catalogue, and degrades visibly instead of guessing.

Two layers:
  * pure policy core (mode/source/precedence/provenance) — exhaustive, offline.
  * async ``resolve_curriculum_context`` — stubbed DB + injected catalogue
    fetchers, so the full orchestration runs deterministically with no network.

Run:  PYTHONPATH=services/brain-svc/src pytest services/brain-svc/tests/test_curriculum_resolver.py -v
"""
from __future__ import annotations

import asyncio
from types import SimpleNamespace

import pytest

from brain_svc.services.curriculum_resolver import (
    DM_DEGRADED_FALLBACK,
    DM_HOLIDAY_PREP,
    DM_HOMESCHOOL_ADAPTIVE,
    DM_HYBRID_HOME,
    DM_HYBRID_SCHOOL,
    DM_INDEPENDENT_ADAPTIVE,
    DM_SCHOOL_SYNC,
    DM_SUMMER_BRIDGE,
    SRC_DISTRICT,
    SRC_GRADE_FALLBACK,
    SRC_JURISDICTION,
    SRC_SCHOOL,
    SRC_TEACHER_PLAN,
    resolve_curriculum_context,
    resolve_delivery_mode,
    select_curriculum_source,
)


# =====================================================================
# Pure policy core
# =====================================================================
def test_delivery_mode_matrix_covers_every_schooling_context():
    # In-school, term time → school sync.
    assert resolve_delivery_mode("in_school", "instruction") == DM_SCHOOL_SYNC
    # In-school, holiday/summer.
    assert resolve_delivery_mode("in_school", "holiday") == DM_HOLIDAY_PREP
    assert resolve_delivery_mode("in_school", "summer") == DM_SUMMER_BRIDGE
    # Summer with the bridge disabled → optional independent enrichment.
    assert (
        resolve_delivery_mode("in_school", "summer", summer_bridge_enabled=False)
        == DM_INDEPENDENT_ADAPTIVE
    )
    # Homeschool is always adaptive — never a school holiday/summer mode.
    assert resolve_delivery_mode("homeschool", "holiday") == DM_HOMESCHOOL_ADAPTIVE
    assert resolve_delivery_mode("homeschool", "none") == DM_HOMESCHOOL_ADAPTIVE
    # Not-in-school / unclassified → independent adaptive.
    assert resolve_delivery_mode("not_in_school", "none") == DM_INDEPENDENT_ADAPTIVE
    assert resolve_delivery_mode(None, "none") == DM_INDEPENDENT_ADAPTIVE
    # Hybrid: per-subject source decides.
    assert resolve_delivery_mode("hybrid", "instruction", subject_source="home") == DM_HYBRID_HOME
    assert (
        resolve_delivery_mode("hybrid", "instruction", subject_source="school") == DM_HYBRID_SCHOOL
    )
    assert resolve_delivery_mode("hybrid", "summer", subject_source="school") == DM_SUMMER_BRIDGE


def test_delivery_mode_degrades_visibly_for_school_bound_gaps():
    # No calendar / plan → degraded, never silent instruction.
    assert resolve_delivery_mode("in_school", "none") == DM_DEGRADED_FALLBACK
    # Instruction week but no authoritative source → degraded.
    assert (
        resolve_delivery_mode("in_school", "instruction", source_resolved=False)
        == DM_DEGRADED_FALLBACK
    )
    # Homeschool with no resolvable source → degraded (catalogue down + no framework).
    assert resolve_delivery_mode("homeschool", "none", source_resolved=False) == DM_DEGRADED_FALLBACK
    # Independent path never depends on a school source, so it never degrades here.
    assert resolve_delivery_mode("not_in_school", "none", source_resolved=False) == DM_INDEPENDENT_ADAPTIVE


def test_source_precedence_school_then_district_then_jurisdiction_then_fallback():
    # Teacher-approved plan beats everything.
    assert select_curriculum_source(
        {SRC_TEACHER_PLAN: "u1", SRC_SCHOOL: "s1", SRC_DISTRICT: "d1"}, "in_school"
    ) == (SRC_TEACHER_PLAN, "u1")
    # School beats district + jurisdiction.
    assert select_curriculum_source({SRC_SCHOOL: "s1", SRC_DISTRICT: "d1"}, "in_school") == (
        SRC_SCHOOL,
        "s1",
    )
    # District applies when no school override.
    assert select_curriculum_source({SRC_DISTRICT: "d1", SRC_JURISDICTION: "j"}, "in_school") == (
        SRC_DISTRICT,
        "d1",
    )
    # Jurisdiction when neither school nor district.
    assert select_curriculum_source({SRC_JURISDICTION: "j"}, "in_school") == (SRC_JURISDICTION, "j")
    # Clearly-marked grade fallback when nothing stronger exists.
    assert select_curriculum_source({}, "in_school") == (SRC_GRADE_FALLBACK, None)
    # Homeschool never sees school/district sources, even if ids leak in.
    assert select_curriculum_source({SRC_SCHOOL: "s1", SRC_JURISDICTION: "j"}, "homeschool") == (
        SRC_JURISDICTION,
        "j",
    )


# =====================================================================
# Async orchestration — stubbed DB + injected catalogue fetchers
# =====================================================================
class _Result:
    def __init__(self, rows):
        self._rows = rows

    def mappings(self):
        return self

    def first(self):
        return self._rows[0] if self._rows else None

    def all(self):
        return list(self._rows)


class FakeDB:
    """Routes the resolver's SQL by keyword so the orchestration runs offline."""

    def __init__(
        self,
        *,
        learner=None,
        plan=None,
        current_week=None,
        next_week=None,
        breaks=None,
        all_weeks=None,
        teacher_upload=None,
        assignments=None,
        teacher_relationships=None,
    ):
        self.learner = learner
        self.plan = plan
        self.current_week = current_week
        self.next_week = next_week
        self.breaks = breaks or []
        self.all_weeks = all_weeks or []
        self.teacher_upload = teacher_upload
        self.assignments = assignments or []
        self.teacher_relationships = teacher_relationships or []

    def execute(self, stmt, params=None):
        sql = str(stmt)
        if "FROM learners WHERE id" in sql:
            return _Result([self.learner] if self.learner else [])
        if "FROM curriculum_assignments" in sql:
            return _Result(self.assignments)
        if "FROM learner_teachers" in sql:
            return _Result(self.teacher_relationships)
        if "FROM learner_pacing_plans" in sql:
            return _Result([self.plan] if self.plan else [])
        if "learner_pacing_weeks" in sql and "week_start <= :on" in sql:
            return _Result([self.current_week] if self.current_week else [])
        if "learner_pacing_weeks" in sql and "week_start > :on" in sql:
            return _Result([self.next_week] if self.next_week else [])
        if "school_calendar_breaks" in sql:
            return _Result(self.breaks)
        if "learner_pacing_weeks" in sql:  # _load_all_weeks (no week_start filter)
            return _Result(self.all_weeks)
        if "curriculum_uploads" in sql:
            return _Result([self.teacher_upload] if self.teacher_upload else [])
        return _Result([])


def _published_assignment(**over):
    """An active published curriculum assignment row as the resolver's
    assignment query returns it (post-alignment: id presence alone never
    claims a school/district tier — these rows are the truth condition)."""
    base = {
        "assignment_id": "asg-1",
        "scope_type": "SCHOOL",
        "scope_id": "sch-9",
        "subject": "math",
        "grade_level": "4",
        "effective_from": "2025-08-01",
        "effective_to": None,
        "precedence": 0,
        "assignment_status": "active",
        "tenant_id": "t1",
        "version_id": "ver-1",
        "version_status": "PUBLISHED",
        "version_title": "Grade 4 Mathematics",
        "version_subject": "math",
        "academic_year": "2025-2026",
        "course_name": "Grade 4 Mathematics",
        "version_tenant_id": "t1",
        "source_tenant_id": "t1",
        "authority_type": "school",
        "authority_ref": "sch-9",
        "assigned_by": "admin-1",
        # WS2 eligibility: institutional sources require a dated human
        # `verified` decision — the fixture is the verified happy path.
        "verification_status": "verified",
    }
    base.update(over)
    return base


def _learner(**over):
    base = {
        "tenant_id": "t1",
        "grade_level": "4",
        "upcoming_grade": None,
        "academic_year": "2025-2026",
        "curriculum_framework": "Common Core State Standards",
        "curriculum_alignment": {"framework": "CCSS", "grade_band": "4"},
        "schooling_mode": "in_school",
        "subject_source_policies": {},
        "summer_bridge_preference": "optional",
        "jurisdiction": "CA, US",
        "district_id": "dist-1",
        "district_name": "Unified",
        "school_id": None,
        "zip_code": "94110",
        "country": "US",
        "region": "CA",
        # WS2 scope-membership: school/district tiers require a CONFIRMED
        # affiliation — mere school_id presence is not affiliation.
        "affiliation_status": "confirmed",
    }
    base.update(over)
    return base


async def _accept_all(proposed, **kw):
    return SimpleNamespace(accepted=list(proposed), rejected=[], catalogue_available=True)


async def _no_units(*a, **k):
    return []


def _run(coro):
    return asyncio.run(coro)


# ---- A. In-school active term ---------------------------------------
def test_in_school_active_term_uses_current_unit_and_school_sync():
    # Post-alignment truth condition: the school tier needs an ACTIVE
    # PUBLISHED school assignment row — school_id presence alone no longer
    # claims a school curriculum (invariant 1).
    db = FakeDB(
        learner=_learner(school_id="sch-9"),
        plan={"id": "p1", "plan_start": "2025-08-25", "framework": "CCSS",
              "grade_level": "4", "calendar_id": "c1", "opt_in_summer_bridge": True},
        current_week={"id": "w5", "kind": "instruction", "week_index": 5, "term_number": 1,
                      "unit_title": "Fractions", "topics": ["compare fractions"],
                      "standards": ["4.NF.A.1"], "objectives": ["compare fractions"]},
        next_week={"id": "w6", "kind": "instruction", "unit_title": "Decimals",
                   "topics": ["tenths"], "standards": ["4.NF.C.6"]},
        assignments=[_published_assignment()],
    )
    ctx = _run(resolve_curriculum_context(db, "L1", "math", on_date="2025-10-01",
                                          fetch_units=_no_units, validate_codes=_accept_all))
    assert ctx["deliveryMode"] == DM_SCHOOL_SYNC
    # school assignment beats district/jurisdiction (no teacher upload here).
    assert ctx["curriculumSource"] == SRC_SCHOOL
    assert ctx["activeUnit"] == "Fractions"
    assert ctx["termNumber"] == 1
    assert ctx["standards"] == ["4.NF.A.1"]
    assert ctx["provenance"]["pacingPlanId"] == "p1"
    assert ctx["provenance"]["pacingWeekId"] == "w5"
    assert ctx["degradationReason"] is None


def test_teacher_uploaded_plan_overrides_school_and_district(monkeypatch):
    # Reconciliation-window mode (post-sunset the legacy tier is opt-in
    # only): the legacy weekly-focus fallback still wins the teacher tier
    # over the published school assignment — but only for a subject-matched,
    # current upload (the pre-alignment any-subject/any-date behavior is gone).
    monkeypatch.setenv("AIVO_LEGACY_CURRICULUM_UPLOADS_FALLBACK", "on")
    db = FakeDB(
        learner=_learner(school_id="sch-9"),
        plan={"id": "p1", "plan_start": "2025-08-25", "framework": "CCSS",
              "grade_level": "4", "calendar_id": "c1", "opt_in_summer_bridge": False},
        current_week={"id": "w5", "kind": "instruction", "week_index": 5, "term_number": 2,
                      "unit_title": "Geometry", "topics": ["angles"], "standards": ["4.G.A.1"],
                      "objectives": []},
        teacher_upload={"id": "upload-77", "subject": "math",
                        "week_start": None, "week_end": None},
        assignments=[_published_assignment()],
    )
    ctx = _run(resolve_curriculum_context(db, "L1", "math", on_date="2025-11-01",
                                          fetch_units=_no_units, validate_codes=_accept_all))
    assert ctx["curriculumSource"] == SRC_TEACHER_PLAN
    assert ctx["curriculumSourceId"] == "upload-77"
    assert ctx["deliveryMode"] == DM_SCHOOL_SYNC


def test_plan_matched_across_subject_naming_difference():
    # Lesson-svc asks for "Mathematics"; the pacing plan is stored as "math".
    # The resolver must still find it (school_sync), not degrade.
    db = FakeDB(
        learner=_learner(school_id="sch-9"),
        plan={"id": "p1", "plan_start": "2025-08-25", "framework": "CCSS",
              "grade_level": "4", "calendar_id": "c1", "opt_in_summer_bridge": False,
              "subject": "math"},
        current_week={"id": "w5", "kind": "instruction", "week_index": 5, "term_number": 1,
                      "unit_title": "Fractions", "topics": [], "standards": ["4.NF.A.1"],
                      "objectives": []},
    )
    ctx = _run(resolve_curriculum_context(db, "L1", "Mathematics", on_date="2025-10-01",
                                          fetch_units=_no_units, validate_codes=_accept_all))
    assert ctx["deliveryMode"] == DM_SCHOOL_SYNC
    assert ctx["activeUnit"] == "Fractions"


def test_plan_matched_for_umbrella_tutor_domain():
    # learning-svc sessions for Sage ask for "Reading & Writing" (the
    # umbrella tutor domain); the pacing plan is stored as "reading". The
    # resolver must still find it (school_sync), not degrade.
    db = FakeDB(
        learner=_learner(school_id="sch-9"),
        plan={"id": "p2", "plan_start": "2025-08-25", "framework": "CCSS",
              "grade_level": "4", "calendar_id": "c1", "opt_in_summer_bridge": False,
              "subject": "reading"},
        current_week={"id": "w5", "kind": "instruction", "week_index": 5, "term_number": 1,
                      "unit_title": "Poetry", "topics": [], "standards": ["RF.4.1"],
                      "objectives": []},
    )
    ctx = _run(resolve_curriculum_context(db, "L1", "Reading & Writing", on_date="2025-10-01",
                                          fetch_units=_no_units, validate_codes=_accept_all))
    assert ctx["deliveryMode"] == DM_SCHOOL_SYNC
    assert ctx["activeUnit"] == "Poetry"


def test_district_curriculum_applies_when_no_school_override():
    # District tier truth condition: an ACTIVE PUBLISHED district assignment
    # row — district_id presence alone no longer claims district curriculum.
    db = FakeDB(
        learner=_learner(school_id=None, district_id="dist-1"),  # no school assignment
        plan={"id": "p1", "plan_start": "2025-08-25", "framework": "CCSS",
              "grade_level": "4", "calendar_id": "c1", "opt_in_summer_bridge": False},
        current_week={"id": "w5", "kind": "instruction", "week_index": 5, "term_number": 1,
                      "unit_title": "Fractions", "topics": [], "standards": [], "objectives": []},
        assignments=[_published_assignment(
            assignment_id="asg-d", scope_type="DISTRICT", scope_id="dist-1",
            authority_type="district", authority_ref="dist-1",
        )],
    )
    ctx = _run(resolve_curriculum_context(db, "L1", "math", on_date="2025-10-01",
                                          fetch_units=_no_units, validate_codes=_accept_all))
    assert ctx["curriculumSource"] == SRC_DISTRICT
    assert ctx["deliveryMode"] == DM_SCHOOL_SYNC


# ---- B. Holiday / term transitions ----------------------------------
def test_holiday_break_activates_holiday_prep_with_review_and_preview():
    all_weeks = [
        {"week_index": 3, "kind": "instruction", "unit_title": "Measurement",
         "topics": ["tell time"], "standards": ["3.MD.A.1"], "vocabulary": ["minute"]},
        {"week_index": 4, "kind": "break", "unit_title": "Winter Break",
         "topics": [], "standards": [], "vocabulary": []},
        {"week_index": 5, "kind": "instruction", "unit_title": "Fractions",
         "topics": ["unit fractions"], "standards": ["3.NF.A.1"], "vocabulary": ["numerator"]},
    ]
    db = FakeDB(
        learner=_learner(grade_level="3"),
        plan={"id": "p1", "plan_start": "2025-08-25", "framework": "CCSS",
              "grade_level": "3", "calendar_id": "c1", "opt_in_summer_bridge": True},
        current_week={"id": "w4", "kind": "break", "week_index": 4, "term_number": None,
                      "unit_title": "Winter Break", "topics": [], "standards": [], "objectives": []},
        next_week={"id": "w5", "kind": "instruction", "unit_title": "Fractions",
                   "topics": ["unit fractions"], "standards": ["3.NF.A.1"]},
        breaks=[{"kind": "holiday"}],
        all_weeks=all_weeks,
    )
    ctx = _run(resolve_curriculum_context(db, "L1", "math", on_date="2025-12-24",
                                          fetch_units=_no_units, validate_codes=_accept_all))
    assert ctx["deliveryMode"] == DM_HOLIDAY_PREP
    assert ctx["calendarState"] == "holiday"
    assert ctx["holidayPrep"] is not None
    # reviews the nearest prior unit and previews the next.
    assert "tell time" in ctx["holidayPrep"]["review_topics"]
    assert "unit fractions" in ctx["holidayPrep"]["preview_topics"]
    assert ctx["provenance"]["deliveryMode"] == DM_HOLIDAY_PREP


def test_summer_break_with_optin_builds_bridge_from_next_grade_catalogue():
    all_weeks = [
        {"week_index": 8, "kind": "instruction", "unit_title": "Division",
         "topics": ["long division"], "standards": ["4.NBT.B.6"], "vocabulary": []},
        {"week_index": 9, "kind": "break", "unit_title": "Summer",
         "topics": [], "standards": [], "vocabulary": []},
    ]

    async def fake_units(subject, band, **kw):
        assert band == "5"  # next grade after 4
        return [{"title": "Grade 5 Place Value", "grade_band": "5",
                 "topics": ["powers of ten"], "standards": ["5.NBT.A.1"]}]

    db = FakeDB(
        learner=_learner(grade_level="4"),
        plan={"id": "p1", "plan_start": "2025-08-25", "framework": "CCSS",
              "grade_level": "4", "calendar_id": "c1", "opt_in_summer_bridge": True},
        current_week={"id": "w9", "kind": "break", "week_index": 9, "term_number": None,
                      "unit_title": "Summer", "topics": [], "standards": [], "objectives": []},
        breaks=[{"kind": "summer"}],
        all_weeks=all_weeks,
    )
    ctx = _run(resolve_curriculum_context(db, "L1", "math", on_date="2026-07-01",
                                          fetch_units=fake_units, validate_codes=_accept_all))
    assert ctx["deliveryMode"] == DM_SUMMER_BRIDGE
    assert ctx["calendarState"] == "summer"
    assert ctx["summerBridge"] is not None
    assert ctx["summerBridge"]["next_grade_band"] == "5"
    assert "powers of ten" in ctx["summerBridge"]["preview_topics"]
    assert ctx["upcomingGradeLevel"] == "5"


def test_summer_bridge_falls_back_to_holiday_prep_without_next_grade_units():
    all_weeks = [
        {"week_index": 8, "kind": "instruction", "unit_title": "Algebra I",
         "topics": ["linear equations"], "standards": ["A.REI.B.3"], "vocabulary": []},
        {"week_index": 9, "kind": "break", "unit_title": "Summer",
         "topics": [], "standards": [], "vocabulary": []},
    ]
    db = FakeDB(
        learner=_learner(grade_level="9"),
        plan={"id": "p1", "plan_start": "2025-08-25", "framework": "CCSS",
              "grade_level": "9", "calendar_id": "c1", "opt_in_summer_bridge": True},
        current_week={"id": "w9", "kind": "break", "week_index": 9, "term_number": None,
                      "unit_title": "Summer", "topics": [], "standards": [], "objectives": []},
        breaks=[{"kind": "summer"}],
        all_weeks=all_weeks,
    )
    # No grade-10 catalogue units seeded → must NOT invent a preview.
    ctx = _run(resolve_curriculum_context(db, "L1", "math", on_date="2026-07-01",
                                          fetch_units=_no_units, validate_codes=_accept_all))
    assert ctx["deliveryMode"] == DM_HOLIDAY_PREP
    assert ctx["summerBridge"] is None
    assert ctx["degradationReason"] == "no_next_grade_catalogue_units"


def test_summer_break_with_optout_does_not_build_bridge():
    db = FakeDB(
        learner=_learner(grade_level="4"),
        plan={"id": "p1", "plan_start": "2025-08-25", "framework": "CCSS",
              "grade_level": "4", "calendar_id": "c1", "opt_in_summer_bridge": False},
        current_week={"id": "w9", "kind": "break", "week_index": 9, "term_number": None,
                      "unit_title": "Summer", "topics": [], "standards": [], "objectives": []},
        breaks=[{"kind": "summer"}],
        all_weeks=[],
    )
    ctx = _run(resolve_curriculum_context(db, "L1", "math", on_date="2026-07-01",
                                          fetch_units=_no_units, validate_codes=_accept_all))
    assert ctx["deliveryMode"] == DM_INDEPENDENT_ADAPTIVE  # configured alternative
    assert ctx["summerBridge"] is None


# ---- D. Homeschool --------------------------------------------------
def test_homeschool_learner_gets_grade_level_units_without_school_or_calendar():
    async def fake_units(subject, band, **kw):
        assert band == "6"
        return [{"title": "Ratios", "grade_band": "6", "topics": ["unit rate"],
                 "standards": ["6.RP.A.1"]}]

    db = FakeDB(learner=_learner(schooling_mode="homeschool", grade_level="6",
                                 school_id=None, district_id=None))
    ctx = _run(resolve_curriculum_context(db, "L1", "math", on_date="2025-12-24",
                                          fetch_units=fake_units, validate_codes=_accept_all))
    assert ctx["deliveryMode"] == DM_HOMESCHOOL_ADAPTIVE
    assert ctx["calendarState"] == "not_applicable"  # no school calendar consulted
    assert ctx["gradeLevel"] == "6"
    assert ctx["activeUnit"] == "Ratios"
    assert "6.RP.A.1" in ctx["standards"]
    # Even on a date that is a school holiday, homeschool never flips to holiday mode.
    assert ctx["deliveryMode"] != DM_HOLIDAY_PREP


def test_homeschool_catalogue_uses_recorded_location_and_instruction_language():
    async def fake_units(subject, band, **kw):
        assert (subject, band) == ("math", "3")
        assert kw == {
            "zip_code": None,
            "district_id": None,
            "country": "GB",
            "region": "ENG",
            "language": "en",
        }
        return []

    db = FakeDB(learner=_learner(
        schooling_mode="homeschool", grade_level="3", district_id=None,
        country="GB", region="ENG", zip_code=None, instruction_language="en",
        curriculum_framework="England national curriculum", jurisdiction="England",
    ))
    ctx = _run(resolve_curriculum_context(db, "L1", "math", on_date="2025-12-24",
                                          fetch_units=fake_units, validate_codes=_accept_all))
    assert ctx["curriculumSource"] == SRC_GRADE_FALLBACK


def test_homeschool_jurisdiction_fallback_when_catalogue_empty_marks_grade_fallback():
    db = FakeDB(learner=_learner(schooling_mode="homeschool", grade_level="2",
                                 school_id=None, district_id=None, curriculum_framework=None,
                                 curriculum_alignment={}))
    ctx = _run(resolve_curriculum_context(db, "L1", "reading", on_date="2025-12-24",
                                          fetch_units=_no_units, validate_codes=_accept_all))
    assert ctx["deliveryMode"] == DM_HOMESCHOOL_ADAPTIVE
    assert ctx["curriculumSource"] == SRC_GRADE_FALLBACK
    assert ctx["gradeLevel"] == "2"  # grade-level target preserved
    assert ctx["degradationReason"] == "no_catalogue_units_for_grade"


# ---- E. Hybrid ------------------------------------------------------
def test_hybrid_school_subject_uses_pacing_home_subject_uses_adaptive():
    # Math = school-managed → uses school pacing (school sync).
    db_math = FakeDB(
        learner=_learner(schooling_mode="hybrid",
                         subject_source_policies={"math": "school", "reading": "home"},
                         school_id="sch-1"),
        plan={"id": "p1", "plan_start": "2025-08-25", "framework": "CCSS",
              "grade_level": "4", "calendar_id": "c1", "opt_in_summer_bridge": False},
        current_week={"id": "w3", "kind": "instruction", "week_index": 3, "term_number": 1,
                      "unit_title": "Multiplication", "topics": ["arrays"],
                      "standards": ["4.OA.A.1"], "objectives": []},
    )
    ctx_math = _run(resolve_curriculum_context(db_math, "L1", "math", on_date="2025-10-01",
                                               fetch_units=_no_units, validate_codes=_accept_all))
    assert ctx_math["deliveryMode"] == DM_HYBRID_SCHOOL
    assert ctx_math["subjectSource"] == "school"
    assert ctx_math["activeUnit"] == "Multiplication"

    # Reading = home-managed → adaptive path, no school pacing consulted.
    async def fake_units(subject, band, **kw):
        return [{"title": "Narrative", "grade_band": "4", "topics": ["theme"],
                 "standards": ["RL.4.2"]}]

    db_read = FakeDB(
        learner=_learner(schooling_mode="hybrid",
                         subject_source_policies={"math": "school", "reading": "home"},
                         school_id="sch-1"),
    )
    ctx_read = _run(resolve_curriculum_context(db_read, "L1", "reading", on_date="2025-10-01",
                                               fetch_units=fake_units, validate_codes=_accept_all))
    assert ctx_read["deliveryMode"] == DM_HYBRID_HOME
    assert ctx_read["subjectSource"] == "home"
    assert ctx_read["activeUnit"] == "Narrative"


# ---- F. Not-in-school + degraded ------------------------------------
def test_not_in_school_uses_independent_adaptive_and_ignores_stale_school():
    # Learner has a stale school_id + district but is marked not_in_school:
    # the resolver must NOT resolve school pacing from the stale assignment.
    db = FakeDB(learner=_learner(schooling_mode="not_in_school", school_id="stale-sch",
                                 district_id="stale-dist", grade_level="5"))

    async def fake_units(subject, band, **kw):
        return [{"title": "Volume", "grade_band": "5", "topics": ["cubic units"],
                 "standards": ["5.MD.C.3"]}]

    ctx = _run(resolve_curriculum_context(db, "L1", "math", on_date="2025-10-01",
                                          fetch_units=fake_units, validate_codes=_accept_all))
    assert ctx["deliveryMode"] == DM_INDEPENDENT_ADAPTIVE
    assert ctx["calendarState"] == "not_applicable"
    # source is jurisdiction/home framework — never the stale school.
    assert ctx["curriculumSource"] != SRC_SCHOOL


def test_unclassified_mode_routes_to_independent_with_degradation_reason():
    db = FakeDB(learner=_learner(schooling_mode=None, school_id=None, district_id=None,
                                 grade_level="3"))
    ctx = _run(resolve_curriculum_context(db, "L1", "math", on_date="2025-10-01",
                                          fetch_units=_no_units, validate_codes=_accept_all))
    assert ctx["deliveryMode"] == DM_INDEPENDENT_ADAPTIVE
    assert ctx["schoolingModeUnclassified"] is True
    assert ctx["degradationReason"] == "schooling_mode_unclassified"


def test_in_school_without_pacing_plan_degrades_visibly():
    db = FakeDB(learner=_learner(schooling_mode="in_school", school_id="sch-1"), plan=None)
    ctx = _run(resolve_curriculum_context(db, "L1", "math", on_date="2025-10-01",
                                          fetch_units=_no_units, validate_codes=_accept_all))
    assert ctx["deliveryMode"] == DM_DEGRADED_FALLBACK
    assert ctx["degradationReason"] == "no_school_pacing_plan"


def test_unknown_learner_is_fully_degraded():
    db = FakeDB(learner=None)
    ctx = _run(resolve_curriculum_context(db, "ghost", "math",
                                          fetch_units=_no_units, validate_codes=_accept_all))
    assert ctx["deliveryMode"] == DM_DEGRADED_FALLBACK
    assert ctx["degradationReason"] == "learner_not_found"


# ---- G. Standard validation -----------------------------------------
def test_standards_are_validated_against_catalogue_and_invalid_ones_dropped():
    async def drop_fake(proposed, **kw):
        accepted = [n for n in proposed if n.get("code") != "4.NF.FAKE"]
        rejected = [n for n in proposed if n.get("code") == "4.NF.FAKE"]
        return SimpleNamespace(accepted=accepted, rejected=rejected, catalogue_available=True)

    db = FakeDB(
        learner=_learner(school_id="sch-9"),
        plan={"id": "p1", "plan_start": "2025-08-25", "framework": "CCSS",
              "grade_level": "4", "calendar_id": "c1", "opt_in_summer_bridge": False},
        current_week={"id": "w5", "kind": "instruction", "week_index": 5, "term_number": 1,
                      "unit_title": "Fractions", "topics": [],
                      "standards": ["4.NF.A.1", "4.NF.FAKE"], "objectives": []},
    )
    ctx = _run(resolve_curriculum_context(db, "L1", "math", on_date="2025-10-01",
                                          fetch_units=_no_units, validate_codes=drop_fake))
    assert ctx["standards"] == ["4.NF.A.1"]  # hallucinated code dropped


def test_catalogue_unavailable_drops_all_standards_with_reason():
    async def unavailable(proposed, **kw):
        return SimpleNamespace(accepted=[], rejected=list(proposed), catalogue_available=False)

    db = FakeDB(
        learner=_learner(school_id="sch-9"),
        plan={"id": "p1", "plan_start": "2025-08-25", "framework": "CCSS",
              "grade_level": "4", "calendar_id": "c1", "opt_in_summer_bridge": False},
        current_week={"id": "w5", "kind": "instruction", "week_index": 5, "term_number": 1,
                      "unit_title": "Fractions", "topics": [], "standards": ["4.NF.A.1"],
                      "objectives": []},
    )
    ctx = _run(resolve_curriculum_context(db, "L1", "math", on_date="2025-10-01",
                                          fetch_units=_no_units, validate_codes=unavailable))
    assert ctx["standards"] == []
    assert ctx["degradationReason"] == "catalogue_unavailable_standards_dropped"


if __name__ == "__main__":  # pragma: no cover
    raise SystemExit(pytest.main([__file__, "-v"]))
