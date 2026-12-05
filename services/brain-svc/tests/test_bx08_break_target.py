"""BX08 items 2-4 + 6 in the resolver (contract B.1) — offline.

On a break day the curriculum context carries ``breakTarget``: a
holiday_prep / summer_bridge preview ONE step ahead of the child's own level
in the subject, even when the child opened a tutor normally (no holiday plan)
and even when no pacing week covers the date. The next term comes from the
teacher's published syllabus when one governs the first school day, else the
skill graph at the preview band; preview standards are validated against the
PREVIEW band; the current year's unit 1 never overwrites the preview.
"""
from __future__ import annotations

import asyncio
from datetime import date
from types import SimpleNamespace

import pytest

from brain_svc.services.curriculum_resolver import (
    DM_DEGRADED_FALLBACK,
    DM_HOLIDAY_PREP,
    DM_HOMESCHOOL_ADAPTIVE,
    DM_INDEPENDENT_ADAPTIVE,
    DM_SCHOOL_SYNC,
    DM_SUMMER_BRIDGE,
    build_break_target,
    calendar_state,
    resolve_curriculum_context,
    skill_graph_preview_objectives,
    summer_bridge_opted_in,
    syllabus_preview_objectives,
)

TENANT = "11111111-1111-1111-1111-111111111111"

# 2026-27 district calendar: two terms, a 2-week winter break, a June-August
# summer (contract A.2/A.3 test calendar).
DISTRICT_CAL = {"id": "cal-d", "scope_type": "DISTRICT", "scope_id": "4823640",
                "learner_id": None, "timezone": "America/Los_Angeles",
                "academic_year": "2026-27", "term_count": 2}
TERMS = [
    {"term_number": 1, "title": "Fall", "start_date": "2026-08-17", "end_date": "2026-12-18"},
    {"term_number": 2, "title": "Spring", "start_date": "2027-01-04", "end_date": "2027-05-28"},
]
WINTER = {"id": "brk-w", "calendar_id": "cal-d", "kind": "break", "name": "Winter break",
          "start_date": "2026-12-21", "end_date": "2027-01-01"}
SUMMER = {"id": "brk-s", "calendar_id": "cal-d", "kind": "summer", "name": "Summer",
          "start_date": "2027-06-01", "end_date": "2027-08-14"}


class _Result:
    def __init__(self, rows):
        self._rows = list(rows)

    def mappings(self):
        return self

    def first(self):
        return self._rows[0] if self._rows else None

    def all(self):
        return list(self._rows)


class FakeDB:
    """SQL-substring router (the house fake) that also answers the BX08
    effective-calendar queries from fixture rows."""

    def __init__(self, *, learner, calendars=(), terms=None, breaks=(), plan=None, weeks=(),
                 assignments=(), version_units=None, unit_objectives=None,
                 enrollments=(), teachers=()):
        self.learner = learner
        self.calendars = list(calendars)
        self.terms = terms or {}
        self.breaks = list(breaks)
        self.plan = plan
        self.weeks = list(weeks)
        self.assignments = list(assignments)
        self.version_units = version_units or {}
        self.unit_objectives = unit_objectives or {}
        self.enrollments = list(enrollments)
        self.teachers = list(teachers)
        self.sql: list[str] = []

    def execute(self, stmt, params=None):
        sql = str(stmt)
        p = params or {}
        self.sql.append(sql)
        if "FROM learners WHERE id" in sql:
            return _Result([self.learner] if self.learner else [])
        if "FROM school_calendars c" in sql:
            return _Result(self.calendars)
        if "FROM school_calendar_terms" in sql:
            return _Result(self.terms.get(p.get("cid"), []))
        if "FROM school_calendar_breaks" in sql and "ANY(" in sql:
            ids = set(p.get("ids") or [])
            return _Result([b for b in self.breaks if b["calendar_id"] in ids])
        if "FROM school_calendar_breaks" in sql:
            on = p.get("on")
            return _Result([b for b in self.breaks if b["calendar_id"] == p.get("cid")
                            and b["start_date"] <= on <= b["end_date"]])
        if "FROM curriculum_assignments" in sql:
            if "jurisdictionPublic" in sql:
                return _Result([])
            return _Result(self.assignments)
        if "FROM learner_teachers" in sql:
            return _Result(self.teachers)
        if "FROM classroom_enrollments" in sql:
            return _Result([{"classroom_id": c} for c in self.enrollments])
        if "FROM learner_pacing_plans" in sql:
            return _Result([self.plan] if self.plan else [])
        if "FROM learner_pacing_weeks" in sql or "learner_pacing_weeks" in sql:
            on = p.get("on")
            if "week_start <= :on" in sql:
                return _Result([w for w in self.weeks if w["week_start"] <= on <= w["week_end"]][:1])
            if "week_start > :on" in sql:
                return _Result([w for w in self.weeks if w["week_start"] > on][:1])
            return _Result(self.weeks)
        if "FROM curriculum_version_units" in sql:
            return _Result(self.version_units.get(p.get("vid"), []))
        if "FROM curriculum_unit_objectives" in sql:
            return _Result(self.unit_objectives.get(p.get("uid"), []))
        if "FROM tenants WHERE id" in sql:
            return _Result([{"settings": {}}])
        return _Result([])


def _learner(**over):
    base = {
        "tenant_id": TENANT,
        "grade_level": "5",
        "upcoming_grade": None,
        "academic_year": "2026-2027",
        "curriculum_framework": "Common Core State Standards",
        "curriculum_alignment": {"framework": "CCSS", "grade_band": "5",
                                 "delivery_levels": {"math": "3", "reading": "5"}},
        "schooling_mode": "in_school",
        "subject_source_policies": {},
        "summer_bridge_preference": None,
        "jurisdiction": "TX, US",
        "district_id": "4823640",
        "district_name": "Houston ISD",
        "school_id": None,
        "zip_code": "77002",
        "country": "US",
        "region": "TX",
        "affiliation_status": "confirmed",
    }
    base.update(over)
    return base


def _units_by_band(subject, band):
    return [{
        "title": f"Grade {band} Fractions",
        "grade_band": band,
        "topics": [f"grade {band} topic A", f"grade {band} topic B", f"grade {band} topic C"],
        "standards": [f"CCSS.Math.Content.{band}.NF.A.1", f"CCSS.Math.Content.{band}.NF.A.2",
                      f"CCSS.Math.Content.{band}.NF.A.3"],
        "vocabulary": [],
    }]


class Catalogue:
    """fetch_units + validate_codes fakes that record the bands asked for.
    The validator accepts a code only for ITS OWN band (so validating a
    grade-4 preview against grade 5 would drop it)."""

    def __init__(self, units=_units_by_band):
        self.units = units
        self.unit_bands: list[str] = []
        self.validated: list[tuple[str, list[str]]] = []

    async def fetch_units(self, subject, band, **kw):
        self.unit_bands.append(band)
        return self.units(subject, band)

    async def validate(self, proposed, **kw):
        band = kw.get("grade_band")
        codes = [n["code"] for n in proposed]
        self.validated.append((band, codes))
        ok = [n for n in proposed if f".{band}." in n["code"]]
        bad = [n for n in proposed if n not in ok]
        return SimpleNamespace(accepted=ok, rejected=bad, catalogue_available=True)


async def _no_zip(*_a, **_k):
    return {"status": "not_mapped", "district": None, "standardsProvenance": None,
            "skills": [], "units": [], "candidates": []}


def _resolve(db, on, *, subject="math", cat=None):
    cat = cat or Catalogue()
    ctx = asyncio.run(resolve_curriculum_context(
        db, "L1", subject, on_date=on, fetch_units=cat.fetch_units,
        validate_codes=cat.validate, fetch_jurisdiction=_no_zip,
    ))
    return ctx, cat


def _calendar_db(**over):
    kw = {
        "learner": _learner(),
        "calendars": [DISTRICT_CAL],
        "terms": {"cal-d": TERMS},
        "breaks": [WINTER, SUMMER],
    }
    kw.update(over)
    return FakeDB(**kw)


# ---------------------------------------------------------------------------
# Break day, no holiday plan, no pacing plan → holiday_prep at the child's level
# ---------------------------------------------------------------------------
def test_winter_break_grade5_child_at_math_delivery3_previews_grade4_math():
    ctx, cat = _resolve(_calendar_db(), "2026-12-22")
    assert ctx["deliveryMode"] == DM_HOLIDAY_PREP
    assert ctx["calendarState"] == "holiday"
    bt = ctx["breakTarget"]
    assert bt["mode"] == "holiday_prep"
    assert bt["previewBand"] == "4" and bt["deliveryLevel"] == "3" and bt["enrolledGrade"] == "5"
    assert bt["basis"] == "delivery_level" and bt["capped"] is False
    assert bt["nextTermSource"] == "skill_graph"
    assert cat.unit_bands == ["4"]  # never grade 6 (enrolled + 1)
    assert [o["text"] for o in bt["objectives"]] == ["grade 4 topic A", "grade 4 topic B"]
    assert bt["standards"] == ["CCSS.Math.Content.4.NF.A.1", "CCSS.Math.Content.4.NF.A.2"]
    assert bt["focusStandardCodes"] == ["4.NF.A.1", "4.NF.A.2"]
    assert bt["objectives"][0]["id"] is None and bt["skillRefs"] == []
    assert bt["breakId"] == "brk-w" and bt["breakName"] == "Winter break"
    assert bt["breakStart"] == "2026-12-21" and bt["breakEnd"] == "2027-01-01"
    assert bt["firstSchoolDay"] == "2027-01-04"
    assert bt["calendarId"] == "cal-d" and bt["timezone"] == "America/Los_Angeles"
    # Preview codes validated against the PREVIEW band, and they survive.
    assert ("4", ["CCSS.Math.Content.4.NF.A.1", "CCSS.Math.Content.4.NF.A.2"]) in cat.validated
    assert ctx["standards"] == bt["standards"]
    # Provenance records BOTH the child's level and the enrolled grade.
    prov = ctx["provenance"]["breakTarget"]
    assert prov == {"mode": "holiday_prep", "previewBand": "4", "deliveryLevel": "3",
                    "enrolledGrade": "5", "capped": False, "basis": "delivery_level",
                    "nextTermSource": "skill_graph", "breakId": "brk-w",
                    "firstSchoolDay": "2027-01-04"}
    assert ctx["calendar"] == {"calendarId": "cal-d", "scopeType": "DISTRICT",
                               "timezone": "America/Los_Angeles", "breakCalendarIds": ["cal-d"]}


def test_same_child_reading_at_delivery5_previews_grade6():
    ctx, cat = _resolve(_calendar_db(), "2026-12-22", subject="Reading & Writing")
    assert ctx["breakTarget"]["previewBand"] == "6"
    assert cat.unit_bands == ["6"]


def test_instruction_day_without_a_plan_is_unchanged():
    ctx, _cat = _resolve(_calendar_db(), "2026-10-07")
    assert ctx["deliveryMode"] == DM_DEGRADED_FALLBACK
    assert ctx["degradationReason"] == "no_school_pacing_plan"
    assert ctx["breakTarget"] is None


def test_summer_with_opt_in_is_summer_bridge_with_next_band_standards_accepted():
    db = _calendar_db(learner=_learner(curriculum_alignment={
        "grade_band": "5", "delivery_levels": {"math": "5"}, "summer_bridge_opt_in": True,
    }))
    ctx, cat = _resolve(db, "2027-07-06")
    assert ctx["deliveryMode"] == DM_SUMMER_BRIDGE
    assert ctx["calendarState"] == "summer"
    bt = ctx["breakTarget"]
    assert bt["mode"] == "summer_bridge" and bt["previewBand"] == "6"
    assert bt["summerBridgeOptIn"] is True
    assert bt["firstSchoolDay"] == "2027-08-16"
    # Next-band (grade 6) standards validated against band 6 — accepted.
    assert bt["standards"] == ["CCSS.Math.Content.6.NF.A.1", "CCSS.Math.Content.6.NF.A.2"]
    assert all(band == "6" for band, _codes in cat.validated)
    assert ctx["summerBridge"]["next_grade_band"] == "6"
    assert cat.unit_bands == ["6"]  # fetched once, reused for the target


def test_summer_without_opt_in_stays_independent_and_infers_no_next_grade_work():
    ctx, cat = _resolve(_calendar_db(), "2027-07-06")
    assert ctx["deliveryMode"] == DM_INDEPENDENT_ADAPTIVE
    assert ctx["breakTarget"] is None
    assert cat.unit_bands == []


def test_terminal_band_keeps_a_review_only_holiday_target():
    db = _calendar_db(learner=_learner(grade_level="12", curriculum_alignment={
        "delivery_levels": {"math": "12"}}))
    ctx, cat = _resolve(db, "2026-12-22")
    bt = ctx["breakTarget"]
    assert bt["mode"] == "holiday_prep" and bt["previewBand"] is None
    assert bt["basis"] == "terminal" and bt["objectives"] == []
    assert cat.unit_bands == []


def test_summer_bridge_without_preview_units_falls_back_to_holiday_prep():
    db = _calendar_db(learner=_learner(curriculum_alignment={
        "delivery_levels": {"math": "5"}, "summer_bridge_opt_in": True}))
    ctx, _cat = _resolve(db, "2027-07-06", cat=Catalogue(units=lambda s, b: []))
    assert ctx["deliveryMode"] == DM_HOLIDAY_PREP
    assert ctx["degradationReason"] == "no_next_grade_catalogue_units"
    assert ctx["breakTarget"]["mode"] == "holiday_prep"
    assert ctx["breakTarget"]["objectives"] == []


# ---------------------------------------------------------------------------
# Pacing plans: trailing summer, plan grade is a label only
# ---------------------------------------------------------------------------
PLAN = {"id": "plan-1", "plan_start": "2026-08-17", "framework": "CCSS", "grade_level": "4",
        "calendar_id": "cal-d", "opt_in_summer_bridge": True, "subject": "math"}
WEEKS = [
    {"id": "w0", "week_index": 0, "week_start": "2026-12-14", "week_end": "2026-12-20",
     "kind": "instruction", "term_number": 1, "unit_title": "Fractions",
     "topics": ["compare fractions"], "standards": ["CCSS.Math.Content.5.NF.A.1"],
     "objectives": [], "vocabulary": []},
    {"id": "w1", "week_index": 1, "week_start": "2026-12-21", "week_end": "2026-12-27",
     "kind": "break", "term_number": None, "unit_title": "Winter break",
     "topics": [], "standards": [], "objectives": [], "vocabulary": []},
    {"id": "w2", "week_index": 2, "week_start": "2027-01-04", "week_end": "2027-01-10",
     "kind": "instruction", "term_number": 2, "unit_title": "Decimals",
     "topics": ["tenths"], "standards": ["CCSS.Math.Content.5.NBT.A.3"],
     "objectives": [], "vocabulary": []},
]


def test_summer_date_past_the_last_pacing_week_is_summer_not_none():
    # The plan's weeks end in January; July has no pacing week (an older plan
    # laid before trailing weeks existed). The calendar still places it.
    ctx, _cat = _resolve(_calendar_db(plan=PLAN, weeks=WEEKS), "2027-07-06")
    assert ctx["calendarState"] == "summer"
    assert ctx["deliveryMode"] == DM_SUMMER_BRIDGE
    assert ctx["provenance"]["pacingPlanId"] == "plan-1"


def test_plan_grade_no_longer_overrides_the_fresher_learner_grade():
    ctx, cat = _resolve(_calendar_db(plan=PLAN, weeks=WEEKS), "2026-12-22")
    assert ctx["gradeLevel"] == "5"
    assert ctx["provenance"]["gradeLevel"] == "5"
    assert ctx["provenance"]["planGradeLevel"] == "4"
    assert ctx["gradeTransition"]["current"] == "5"
    assert ctx["breakTarget"]["enrolledGrade"] == "5"
    # Plan-week review still feeds the target.
    assert ctx["breakTarget"]["reviewTopics"] == ["compare fractions"]
    assert ctx["holidayPrep"]["preview_topics"] == ["tenths"]
    assert cat.unit_bands == ["4"]


def test_instruction_week_with_plan_is_school_sync_without_break_target():
    ctx, _cat = _resolve(_calendar_db(plan=PLAN, weeks=WEEKS), "2027-01-06")
    assert ctx["deliveryMode"] != DM_HOLIDAY_PREP
    assert ctx["breakTarget"] is None


# ---------------------------------------------------------------------------
# Teacher syllabus supplies the next term (BX06 mappings) — and the current
# year's unit 1 never overwrites the preview
# ---------------------------------------------------------------------------
def _assignment(**over):
    base = {
        "assignment_id": "asg-now", "scope_type": "CLASSROOM", "scope_id": "room-5",
        "subject": "math", "grade_level": "5", "effective_from": "2026-08-01",
        "effective_to": "2027-06-30", "precedence": 0, "assignment_status": "active",
        "tenant_id": TENANT, "version_id": "ver-now", "version_status": "PUBLISHED",
        "version_title": "Grade 5 Math", "version_subject": "math",
        "academic_year": "2026-2027", "course_code": None, "course_name": "Grade 5 Math",
        "version_effective_from": None, "version_effective_to": None,
        "version_tenant_id": TENANT, "source_tenant_id": TENANT,
        "authority_type": "classroom_teacher", "authority_ref": "teach-1",
        "authority_name": "Ms. Rivera", "assigned_by": "teach-1",
        "verification_status": "unverified",
    }
    base.update(over)
    return base


NOW_UNITS = [
    {"id": "u-now-1", "term_number": 1, "order_index": 0, "title": "Place Value",
     "duration_weeks": 3, "topics": [], "vocabulary": [], "pacing_start": None, "pacing_end": None},
    {"id": "u-now-2", "term_number": 2, "order_index": 1, "title": "Fractions",
     "duration_weeks": 3, "topics": [], "vocabulary": [], "pacing_start": None, "pacing_end": None},
]
NEXT_UNITS = [
    {"id": "u-next-1", "term_number": 1, "order_index": 0, "title": "Ratios",
     "duration_weeks": 4, "topics": [], "vocabulary": [],
     "pacing_start": date(2027, 8, 16), "pacing_end": date(2027, 9, 12)},
    {"id": "u-next-2", "term_number": 1, "order_index": 1, "title": "Expressions",
     "duration_weeks": 4, "topics": [], "vocabulary": [],
     "pacing_start": date(2027, 9, 13), "pacing_end": date(2027, 10, 10)},
]


def _obj(oid, text, *, requirement="required", refs=(), status="confirmed", codes=()):
    return {"id": oid, "unit_id": "u-next-1", "order_index": 0, "objective_text": text,
            "requirement": requirement, "cognitive_level": None,
            "skill_refs": [{"graph": "ccss-math", "skillId": r} for r in refs],
            "mapping_status": status, "mapping_source": "teacher", "standard_codes": list(codes)}


NEXT_OBJECTIVES = [
    _obj("o1", "Understand ratio language", refs=["ccss-math.6.RP.A.1"],
         codes=["CCSS.Math.Content.6.RP.A.1"]),
    _obj("o2", "Optional enrichment", requirement="optional", refs=["ccss-math.6.RP.A.9"]),
    _obj("o3", "Unit rates", refs=["ccss-math.6.RP.A.2"], status="proposed",
         codes=["CCSS.Math.Content.6.RP.A.2"]),
    _obj("o4", "Ratio tables", refs=["ccss-math.6.RP.A.3"]),
]


def _syllabus_db(**over):
    kw = {
        "learner": _learner(curriculum_alignment={"delivery_levels": {"math": "5"},
                                                  "summer_bridge_opt_in": True}),
        "enrollments": ["room-5"],
        "teachers": [{"teacher_user_id": "teach-1", "status": "ACCEPTED"}],
        "assignments": [
            _assignment(),
            _assignment(assignment_id="asg-next", version_id="ver-next", grade_level="6",
                        effective_from="2027-08-16", effective_to=None,
                        assignment_status="scheduled", version_status="SCHEDULED",
                        version_title="Grade 6 Math"),
        ],
        "version_units": {"ver-now": NOW_UNITS, "ver-next": NEXT_UNITS},
        "unit_objectives": {"u-next-1": NEXT_OBJECTIVES, "u-now-1": [
            {**_obj("now-1", "Read multi-digit numbers"), "unit_id": "u-now-1"}]},
    }
    kw.update(over)
    return _calendar_db(**kw)


def test_summer_preview_comes_from_the_teachers_next_year_syllabus():
    ctx, cat = _resolve(_syllabus_db(), "2027-07-06")
    assert ctx["deliveryMode"] == DM_SUMMER_BRIDGE
    bt = ctx["breakTarget"]
    assert bt["nextTermSource"] == "teacher_syllabus"
    assert bt["curriculumVersionId"] == "ver-next" and bt["assignmentId"] == "asg-next"
    assert bt["unitId"] == "u-next-1" and bt["unitTitle"] == "Ratios"
    # First two REQUIRED objectives; proposed mapping does not steer (tenant
    # policy off) so it carries no skill refs (BX06 rule B verbatim).
    assert [o["id"] for o in bt["objectives"]] == ["o1", "o3"]
    assert bt["objectives"][1]["skillRefs"] == []
    assert bt["skillRefs"] == ["ccss-math.6.RP.A.1"]
    assert bt["standards"] == ["CCSS.Math.Content.6.RP.A.1", "CCSS.Math.Content.6.RP.A.2"]
    assert bt["focusStandardCodes"] == ["6.RP.A.1", "6.RP.A.2"]
    # Publish-validated syllabus codes are not re-validated.
    assert not any("RP" in c for _b, codes in cat.validated for c in codes)
    # The current year's unit 1 (first_unit_fallback) never overwrites it.
    assert ctx["activeUnit"] == "Ratios" and ctx["activeUnitId"] == "u-next-1"
    assert "Read multi-digit numbers" not in ctx["objectives"]
    assert [d["id"] for d in ctx["objectiveDetails"]] == ["o1", "o3"]
    prov = ctx["provenance"]
    assert prov["unitId"] == "u-next-1" and prov["objectiveIds"] == ["o1", "o3"]
    assert prov["curriculumVersionId"] == "ver-next"
    assert prov["unitSelection"] == "syllabus_pacing"
    assert prov["unitSelection"] != "first_unit_fallback"


def test_winter_break_preview_takes_the_next_unit_of_this_years_syllabus():
    units = [dict(NOW_UNITS[0], pacing_start=date(2026, 8, 17), pacing_end=date(2026, 12, 18)),
             dict(NOW_UNITS[1], pacing_start=date(2027, 1, 4), pacing_end=date(2027, 2, 26))]
    db = _syllabus_db(
        version_units={"ver-now": units},
        unit_objectives={"u-now-2": [
            {
                **_obj("f1", "Add fractions", refs=["ccss-math.5.NF.A.1"]),
                "unit_id": "u-now-2",
                "unverified_standard_codes": ["5.NF.A.2"],
            },
        ]},
    )
    ctx, _cat = _resolve(db, "2026-12-22")
    bt = ctx["breakTarget"]
    assert bt["mode"] == "holiday_prep"
    assert bt["nextTermSource"] == "teacher_syllabus"
    assert bt["unitId"] == "u-now-2" and bt["skillRefs"] == ["ccss-math.5.NF.A.1"]
    assert ctx["honesty"]["unverifiedStandards"] == ["5.NF.A.2"]
    assert bt["standards"] == []
    # Teacher syllabus steers; the child's band is still recorded.
    assert bt["previewBand"] == "6" and bt["deliveryLevel"] == "5"


def test_no_syllabus_for_the_next_term_falls_back_to_the_skill_graph():
    db = _syllabus_db(unit_objectives={})
    ctx, cat = _resolve(db, "2027-07-06")
    assert ctx["breakTarget"]["nextTermSource"] == "skill_graph"
    assert cat.unit_bands == ["6"]
    assert ctx["activeUnitId"] is None and ctx["provenance"]["unitId"] is None
    assert ctx["provenance"]["curriculumVersionId"] is None


def _target_source_status(ctx):
    """Python mirror of learning-svc buildResolvedTarget's BX08 rule
    (services/learning-svc/src/services/instructional-target.ts): a break
    preview that is not the teacher's syllabus and pins no version is
    standards_catalogue on the TARGET, whatever the context says."""
    version = ctx.get("curriculumVersionId") or ctx["provenance"].get("curriculumVersionId")
    brk = ctx.get("breakTarget")
    if (brk and brk.get("nextTermSource") != "teacher_syllabus"
            and ctx["sourceStatus"] == "published" and not version):
        return "standards_catalogue"
    return ctx["sourceStatus"]


def _pins_hold(status, ctx):
    return status != "published" or (
        bool(ctx["curriculumVersionId"]) and bool(ctx["provenance"]["assignmentId"]))


def _published_pins_hold(ctx):
    """Python mirror of resolvedInstructionalTargetSchema's published-pins
    rule (packages/aivo-intelligence-contracts/src/schema.ts) on brain-svc's
    own context, which assessment-svc grounding and tutor-svc read
    directly: a published claim requires exact curriculumVersionId +
    assignmentId pins."""
    return _pins_hold(ctx["sourceStatus"], ctx)


def _target_published_pins_hold(ctx):
    """The same rule on the target learning-svc builds from the context."""
    return _pins_hold(_target_source_status(ctx), ctx)


def test_skill_graph_break_preview_keeps_the_connection_and_the_target_never_claims_published():
    # Winter break: this year's teacher syllabus governs (asg-now is live)
    # but its next unit has no objectives → the skill-graph preview. The
    # current assignment is still recorded (the family-svc hub keeps the
    # connected label from it) and no version is pinned, so the status is
    # the closed-vocabulary standards_catalogue, never an unpinned
    # published, on the context and on the target learning-svc builds.
    units = [dict(NOW_UNITS[0], pacing_start=date(2026, 8, 17), pacing_end=date(2026, 12, 18)),
             dict(NOW_UNITS[1], pacing_start=date(2027, 1, 4), pacing_end=date(2027, 2, 26))]
    ctx, _cat = _resolve(_syllabus_db(version_units={"ver-now": units}, unit_objectives={}),
                         "2026-12-22")
    assert ctx["deliveryMode"] == DM_HOLIDAY_PREP
    assert ctx["breakTarget"]["nextTermSource"] == "skill_graph"
    assert ctx["curriculumSource"] == "teacher_uploaded_plan"
    assert ctx["provenance"]["assignmentId"] == "asg-now"
    assert ctx["curriculumVersionId"] is None
    assert ctx["provenance"]["curriculumVersionId"] is None
    assert ctx["sourceStatus"] == "standards_catalogue"
    assert _target_source_status(ctx) == "standards_catalogue"
    assert _published_pins_hold(ctx) and _target_published_pins_hold(ctx)

    # The teacher_syllabus preview IS the published next unit: published,
    # with the preview's exact pins, on the context and the target.
    ctx, _cat = _resolve(_syllabus_db(), "2027-07-06")
    assert ctx["breakTarget"]["nextTermSource"] == "teacher_syllabus"
    assert ctx["sourceStatus"] == "published"
    assert _target_source_status(ctx) == "published"
    assert ctx["curriculumVersionId"] == "ver-next"
    assert ctx["provenance"]["assignmentId"] == "asg-next"
    assert _published_pins_hold(ctx) and _target_published_pins_hold(ctx)

    # The same school day (no break) keeps the published current version.
    ctx, _cat = _resolve(_syllabus_db(version_units={"ver-now": units}, unit_objectives={}),
                         "2026-10-07")
    assert ctx.get("breakTarget") is None
    assert ctx["sourceStatus"] == "published" and ctx["curriculumVersionId"] == "ver-now"
    assert _published_pins_hold(ctx) and _target_published_pins_hold(ctx)


# ---------------------------------------------------------------------------
# Home modes unchanged; family learning periods add break days
# ---------------------------------------------------------------------------
def test_homeschool_with_no_calendar_is_unchanged():
    db = FakeDB(learner=_learner(schooling_mode="homeschool", district_id=None))
    ctx, _cat = _resolve(db, "2026-12-22")
    assert ctx["deliveryMode"] == DM_HOMESCHOOL_ADAPTIVE
    assert ctx["calendarState"] == "not_applicable"
    assert ctx["breakTarget"] is None
    assert ctx["calendar"] is None


def test_homeschool_with_a_calendar_still_never_enters_break_mode():
    ctx, _cat = _resolve(_calendar_db(learner=_learner(schooling_mode="homeschool")), "2026-12-22")
    assert ctx["deliveryMode"] == DM_HOMESCHOOL_ADAPTIVE
    assert ctx["breakTarget"] is None


FAMILY_CAL = {"id": "cal-f", "scope_type": "LEARNER", "scope_id": "L1", "learner_id": "L1",
              "timezone": "America/Chicago", "academic_year": None, "term_count": 0}
FAMILY_BREAK = {"id": "brk-f", "calendar_id": "cal-f", "kind": "break",
                "name": "Family learning period", "start_date": "2027-03-08",
                "end_date": "2027-03-12"}


def test_family_learning_period_adds_a_break_day_without_hiding_district_terms():
    db = _calendar_db(calendars=[FAMILY_CAL, DISTRICT_CAL], breaks=[WINTER, FAMILY_BREAK, SUMMER])
    ctx, _cat = _resolve(db, "2027-03-09")
    assert ctx["deliveryMode"] == DM_HOLIDAY_PREP
    bt = ctx["breakTarget"]
    assert bt["breakId"] == "brk-f" and bt["breakName"] == "Family learning period"
    assert bt["firstSchoolDay"] == "2027-03-15"
    # District terms + timezone still govern.
    assert ctx["calendar"]["calendarId"] == "cal-d"
    assert ctx["calendar"]["timezone"] == "America/Los_Angeles"
    assert set(ctx["calendar"]["breakCalendarIds"]) == {"cal-f", "cal-d"}
    # The district's own winter break still applies too.
    winter, _ = _resolve(db, "2026-12-22")
    assert winter["breakTarget"]["breakId"] == "brk-w"
    school_day, _ = _resolve(db, "2027-03-16")
    assert school_day["breakTarget"] is None


def test_family_break_inside_an_instruction_pacing_week_wins():
    weeks = [dict(WEEKS[2], id="w-mar", week_start="2027-03-08", week_end="2027-03-14")]
    db = _calendar_db(calendars=[FAMILY_CAL, DISTRICT_CAL], breaks=[FAMILY_BREAK],
                      plan=PLAN, weeks=weeks)
    ctx, _cat = _resolve(db, "2027-03-09")
    assert ctx["calendarState"] == "holiday"
    assert ctx["deliveryMode"] == DM_HOLIDAY_PREP


# ---------------------------------------------------------------------------
# Pure helpers
# ---------------------------------------------------------------------------
def test_calendar_state_day_level_rules():
    assert calendar_state(None, None) == "none"
    assert calendar_state(None, "break") == "holiday"
    assert calendar_state(None, "summer") == "summer"
    assert calendar_state("summer", None) == "summer"
    assert calendar_state("summer", "holiday") == "summer"
    assert calendar_state("break", None) == "holiday"
    assert calendar_state("holiday_prep", "summer") == "summer"
    assert calendar_state("instruction", None) == "instruction"
    assert calendar_state("instruction", "holiday") == "holiday"


def test_summer_bridge_opt_in_is_one_rule():
    assert summer_bridge_opted_in({"opt_in_summer_bridge": True}, {}) is True
    assert summer_bridge_opted_in(None, {"summer_bridge_opt_in": True}) is True
    assert summer_bridge_opted_in({"opt_in_summer_bridge": False}, {"summer_bridge_opt_in": True})
    assert summer_bridge_opted_in({"opt_in_summer_bridge": False}, {}) is False
    assert summer_bridge_opted_in(None, {"summer_bridge_opt_in": "yes"}) is False


def test_preview_objective_builders():
    objs = skill_graph_preview_objectives(_units_by_band("math", "4"))
    assert len(objs) == 2 and objs[1]["focusStandardCodes"] == ["4.NF.A.2"]
    assert skill_graph_preview_objectives([]) == []
    details = [{"id": "a", "text": "A", "requirement": "optional", "standardCodes": [], "skillRefs": []},
               {"id": "b", "text": "B", "requirement": "required",
                "standardCodes": ["CCSS.ELA-Literacy.RF.4.1"], "skillRefs": ["x"],
                "mappingStatus": "confirmed"}]
    out = syllabus_preview_objectives(details)
    assert [o["id"] for o in out] == ["b"] and out[0]["focusStandardCodes"] == ["RF.4.1"]


def test_build_break_target_without_a_calendar_defaults_timezone():
    bt = build_break_target(
        mode="holiday_prep", subject="Mathematics", brk=None, first_school_day=None, eff=None,
        preview={"previewBand": "4", "deliveryLevel": "3", "enrolledGrade": "5",
                 "capped": False, "basis": "delivery_level"},
        next_term_source="skill_graph", objectives=[], standards=[], syllabus=None,
        holiday_prep=None, summer_bridge=None, summer_bridge_opt_in=False,
    )
    assert bt["subject"] == "math" and bt["timezone"] == "America/Chicago"
    assert bt["breakKind"] == "break" and bt["curriculumVersionId"] is None


@pytest.mark.parametrize("subject", ["math", "Mathematics"])
def test_school_day_with_published_curriculum_unchanged(subject):
    units = [dict(NOW_UNITS[0], pacing_start=date(2026, 8, 17), pacing_end=date(2026, 12, 18))]
    db = _syllabus_db(version_units={"ver-now": units},
                      unit_objectives={"u-now-1": [{**_obj("now-1", "Read numbers"),
                                                    "unit_id": "u-now-1"}]},
                      plan=PLAN, weeks=WEEKS)
    ctx, _cat = _resolve(db, "2026-12-15", subject=subject)
    assert ctx["deliveryMode"] == DM_SCHOOL_SYNC
    assert ctx["activeUnitId"] == "u-now-1"
    assert ctx["breakTarget"] is None
    assert ctx["curriculumSourceTier"] == "teacher_plan"


def test_preview_codes_validate_through_catalogue_skill_ids_at_the_preview_band():
    def with_ids(subject, band):
        units = _units_by_band(subject, band)
        units[0]["skillIds"] = [f"ccss.math.{band}.nf.a.{i}" for i in (1, 2, 3)]
        return units

    seen: list[tuple[str, list[str]]] = []

    async def ids_only(proposed, **kw):
        band = kw.get("grade_band")
        seen.append((band, [n["code"] for n in proposed]))
        ok = [n for n in proposed if n["code"].startswith(f"ccss.math.{band}.")]
        return SimpleNamespace(accepted=ok, rejected=[n for n in proposed if n not in ok],
                               catalogue_available=True)

    cat = Catalogue(units=with_ids)
    ctx = asyncio.run(resolve_curriculum_context(
        _calendar_db(), "L1", "math", on_date="2026-12-22", fetch_units=cat.fetch_units,
        validate_codes=ids_only, fetch_jurisdiction=_no_zip,
    ))
    assert seen == [("4", ["ccss.math.4.nf.a.1", "ccss.math.4.nf.a.2"])]
    assert ctx["breakTarget"]["standards"] == ["CCSS.Math.Content.4.NF.A.1",
                                               "CCSS.Math.Content.4.NF.A.2"]
    assert ctx["breakTarget"]["objectives"][0]["focusStandardCodes"] == ["4.NF.A.1"]
