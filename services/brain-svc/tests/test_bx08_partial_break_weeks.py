"""BX08 review fixes in the resolver — offline.

* Break detection is DAY-level: a pacing week that only partly overlaps a
  break is laid as a break/summer row, but its in-term school days (the
  effective calendar's terms, no union break covering the day) are taught —
  never steered to a holiday_prep / summer_bridge preview. The week kind
  decides only when no calendar can place the day.
* The teacher-syllabus next-term preview on a mid-year break is what comes
  NEXT: an undated syllabus's unit 1 (``first_unit_fallback``) and a unit
  whose window ended before the break are rejected (the skill graph at the
  preview band previews instead); the next instruction pacing week's unit
  title picks the syllabus unit when the windows cannot.
"""
from __future__ import annotations

from datetime import date

from brain_svc.services.calendar_resolution import is_term_school_day
from brain_svc.services.curriculum_resolver import (
    DM_HOLIDAY_PREP,
    DM_SCHOOL_SYNC,
    DM_SUMMER_BRIDGE,
    next_instruction_unit_title,
)
from brain_svc.services.pacing_engine import build_pacing_weeks
from tests.test_bx08_break_target import (
    NEXT_OBJECTIVES,
    NEXT_UNITS,
    NOW_UNITS,
    PLAN,
    TERMS,
    WINTER,
    _calendar_db,
    _learner,
    _obj,
    _resolve,
    _syllabus_db,
)

# A spring term that ends on a WEDNESDAY; summer starts Thursday.
MIDWEEK_TERMS = [{"term_number": 1, "title": "Spring", "start_date": "2027-01-04",
                  "end_date": "2027-06-02"}]
MIDWEEK_SUMMER = {"id": "brk-s2", "calendar_id": "cal-d", "kind": "summer", "name": "Summer",
                  "start_date": "2027-06-03", "end_date": "2027-08-14"}
MIDWEEK_SCOPE = {"terms": [{"term_number": 1, "units": [
    {"title": f"U{i}", "duration_weeks": 1, "learning_objectives": [f"objective {i}"],
     "standards_addressed": [f"CCSS.Math.Content.5.NF.A.{i % 3 + 1}"]}
    for i in range(21)
]}]}


def _laid(scope, breaks, start):
    weeks = build_pacing_weeks(scope, breaks, start)
    for i, w in enumerate(weeks):
        w["id"] = f"w{i}"
    return weeks


def _midweek_db(**over):
    weeks = _laid(MIDWEEK_SCOPE, [MIDWEEK_SUMMER], "2027-01-04")
    plan = dict(PLAN, plan_start="2027-01-04", grade_level="5")
    kw = {
        "terms": {"cal-d": MIDWEEK_TERMS},
        "breaks": [MIDWEEK_SUMMER],
        "plan": plan,
        "weeks": weeks,
        "learner": _learner(curriculum_alignment={"delivery_levels": {"math": "5"},
                                                  "summer_bridge_opt_in": True}),
    }
    kw.update(over)
    return _calendar_db(**kw), weeks


def test_summer_starting_midweek_keeps_the_terms_last_school_days_taught():
    db, weeks = _midweek_db()
    summer_week = next(w for w in weeks if w["week_start"] == "2027-05-31")
    assert summer_week["kind"] == "summer"  # the WEEK overlaps summer
    for school_day in ("2027-05-31", "2027-06-01", "2027-06-02"):
        ctx, cat = _resolve(db, school_day)
        assert ctx["calendarState"] == "instruction", school_day
        assert ctx["deliveryMode"] == DM_SCHOOL_SYNC, school_day
        assert ctx["breakTarget"] is None, school_day
        # The class is still on the unit of the last instruction week.
        assert ctx["activeUnit"] == "U20"
        assert ctx["summerBridge"] is None and ctx["holidayPrep"] is None
        assert cat.unit_bands == []  # no next-year preview fetched
    # Thursday onward the calendar places summer.
    for summer_day in ("2027-06-03", "2027-06-05"):
        ctx, _cat = _resolve(db, summer_day)
        assert ctx["calendarState"] == "summer", summer_day
        assert ctx["deliveryMode"] == DM_SUMMER_BRIDGE, summer_day
        assert ctx["breakTarget"]["mode"] == "summer_bridge"


def test_partial_winter_break_week_school_days_are_instruction():
    # Fall ends Wednesday 2026-12-16; winter break from Thursday.
    terms = [dict(TERMS[0], end_date="2026-12-16"), TERMS[1]]
    winter = dict(WINTER, start_date="2026-12-17")
    scope = {"terms": [{"term_number": 1, "units": [
        {"title": "Place Value", "duration_weeks": 1, "learning_objectives": ["read numbers"],
         "standards_addressed": []},
        {"title": "Fractions", "duration_weeks": 1, "learning_objectives": ["add fractions"],
         "standards_addressed": []},
    ]}]}
    weeks = _laid(scope, [winter], "2026-12-07")
    assert [w["kind"] for w in weeks][:3] == ["instruction", "break", "break"]
    db = _calendar_db(terms={"cal-d": terms}, breaks=[winter],
                      plan=dict(PLAN, plan_start="2026-12-07"), weeks=weeks)
    tue, _ = _resolve(db, "2026-12-15")
    assert tue["calendarState"] == "instruction" and tue["deliveryMode"] == DM_SCHOOL_SYNC
    assert tue["activeUnit"] == "Place Value" and tue["breakTarget"] is None
    assert tue["nextUnits"][0]["unit_title"] == "Fractions"
    fri, _ = _resolve(db, "2026-12-18")
    assert fri["calendarState"] == "holiday" and fri["deliveryMode"] == DM_HOLIDAY_PREP
    assert fri["breakTarget"]["mode"] == "holiday_prep"


def test_without_a_calendar_the_week_kind_still_decides():
    # No governing calendar: the plan's own break rows place the day (legacy).
    db, _weeks = _midweek_db(calendars=[])
    ctx, _cat = _resolve(db, "2027-06-01")
    assert ctx["calendarState"] == "summer"


def test_is_term_school_day_rules():
    eff = {"terms": MIDWEEK_TERMS, "breaks": [MIDWEEK_SUMMER]}
    assert is_term_school_day(eff, "2027-06-02") is True
    assert is_term_school_day(eff, "2027-06-03") is False  # summer covers it
    assert is_term_school_day(eff, "2027-05-29") is False  # Saturday
    assert is_term_school_day(eff, "2026-12-01") is False  # outside every term
    assert is_term_school_day({"terms": [], "breaks": []}, "2027-06-02") is False
    assert is_term_school_day(None, "2027-06-02") is False
    assert is_term_school_day(eff, "not-a-date") is False
    with_family = {"terms": MIDWEEK_TERMS, "breaks": [
        {"start_date": "2027-03-08", "end_date": "2027-03-12", "kind": "break"}]}
    assert is_term_school_day(with_family, "2027-03-09") is False


# ---------------------------------------------------------------------------
# Teacher-syllabus next-term preview: what comes NEXT, never unit 1 again
# ---------------------------------------------------------------------------
def _undated_objectives():
    return {
        "u-now-1": [{**_obj("now-1", "Read multi-digit numbers"), "unit_id": "u-now-1"}],
        "u-now-2": [{**_obj("f1", "Add fractions", refs=["ccss-math.5.NF.A.1"]),
                     "unit_id": "u-now-2"}],
    }


def test_undated_syllabus_on_winter_break_never_previews_unit_one():
    ctx, cat = _resolve(_syllabus_db(unit_objectives=_undated_objectives()), "2026-12-22")
    bt = ctx["breakTarget"]
    assert bt["mode"] == "holiday_prep"
    assert bt["nextTermSource"] == "skill_graph"
    assert bt["unitId"] is None
    assert "Read multi-digit numbers" not in [o["text"] for o in bt["objectives"]]
    assert ctx["provenance"]["unitSelection"] != "first_unit_fallback"
    assert cat.unit_bands == [bt["previewBand"]]


def test_undated_syllabus_follows_the_next_instruction_pacing_weeks_unit():
    weeks = [
        {"id": "w0", "week_index": 0, "week_start": "2026-12-14", "week_end": "2026-12-20",
         "kind": "instruction", "term_number": 1, "unit_title": "Place Value",
         "topics": [], "standards": [], "objectives": [], "vocabulary": []},
        {"id": "w1", "week_index": 1, "week_start": "2026-12-21", "week_end": "2026-12-27",
         "kind": "break", "term_number": None, "unit_title": "Winter break",
         "topics": [], "standards": [], "objectives": [], "vocabulary": []},
        {"id": "w2", "week_index": 2, "week_start": "2026-12-28", "week_end": "2027-01-03",
         "kind": "break", "term_number": None, "unit_title": "Winter break",
         "topics": [], "standards": [], "objectives": [], "vocabulary": []},
        {"id": "w3", "week_index": 3, "week_start": "2027-01-04", "week_end": "2027-01-10",
         "kind": "instruction", "term_number": 2, "unit_title": "Fractions",
         "topics": [], "standards": [], "objectives": [], "vocabulary": []},
    ]
    db = _syllabus_db(unit_objectives=_undated_objectives(), plan=PLAN, weeks=weeks)
    ctx, _cat = _resolve(db, "2026-12-22")
    bt = ctx["breakTarget"]
    assert bt["nextTermSource"] == "teacher_syllabus"
    assert bt["unitId"] == "u-now-2" and bt["unitTitle"] == "Fractions"
    assert ctx["provenance"]["unitSelection"] == "pacing_week_title"


def test_unit_that_ended_before_the_break_is_not_the_next_term():
    units = [dict(NOW_UNITS[0], pacing_start=date(2026, 8, 17), pacing_end=date(2026, 12, 11)),
             dict(NOW_UNITS[1], pacing_start=date(2027, 2, 1), pacing_end=date(2027, 3, 26))]
    db = _syllabus_db(version_units={"ver-now": units}, unit_objectives=_undated_objectives())
    ctx, _cat = _resolve(db, "2026-12-22")
    bt = ctx["breakTarget"]
    assert bt["nextTermSource"] == "skill_graph"
    assert bt["unitId"] is None


def test_summer_keeps_next_years_unit_one_from_an_undated_syllabus():
    undated_next = [dict(u, pacing_start=None, pacing_end=None) for u in NEXT_UNITS]
    db = _syllabus_db(version_units={"ver-now": NOW_UNITS, "ver-next": undated_next},
                      unit_objectives={"u-next-1": NEXT_OBJECTIVES})
    ctx, _cat = _resolve(db, "2027-07-06")
    bt = ctx["breakTarget"]
    assert bt["mode"] == "summer_bridge"
    assert bt["nextTermSource"] == "teacher_syllabus"
    assert bt["curriculumVersionId"] == "ver-next" and bt["unitId"] == "u-next-1"
    assert ctx["provenance"]["unitSelection"] == "first_unit_fallback"


def test_next_instruction_unit_title_pure():
    weeks = [{"week_index": 0, "kind": "instruction", "unit_title": "A"},
             {"week_index": 1, "kind": "break", "unit_title": "Winter"},
             {"week_index": 2, "kind": "instruction", "unit_title": "B"}]
    assert next_instruction_unit_title(weeks[1], None, weeks) == "B"
    assert next_instruction_unit_title(None, weeks[1], weeks) == "B"
    assert next_instruction_unit_title(None, weeks[2], []) == "B"
    assert next_instruction_unit_title(weeks[2], None, weeks) is None
    assert next_instruction_unit_title(None, None, weeks) is None
