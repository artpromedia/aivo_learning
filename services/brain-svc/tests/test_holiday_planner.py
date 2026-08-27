"""Syllabus-sync WS10 — deterministic holiday planner policy truth conditions.

Every recommendation rule is pinned pure: rest/offline preservation, age
workload clamping (with the parent-facing warning), candidate priority
(provider-due first), subject exclusion/alternation, per-day activity caps,
summer-bridge opt-in gating, plain-language rationale, and the replan rule
that missed work is redistributed — never stacked onto one day. One
route-level test drives the recommend endpoint against the house FakeDB.

Run:  PYTHONPATH=services/brain-svc/src pytest services/brain-svc/tests/test_holiday_planner.py -v
"""
from __future__ import annotations

import asyncio
import copy
from itertools import pairwise

from brain_svc.services.holiday_planner import (
    HOLIDAY_PLANNER_POLICY_VERSION,
    build_holiday_plan_days,
    clamp_max_minutes,
    replan_holiday_plan_days,
    workload_cap_for_grade,
)


def _inputs(**over):
    base = {
        "break_dates": {"start": "2026-12-21", "end": "2026-12-27", "timezone": "America/Chicago"},
        "available_days": [],
        "rest_days": [],
        "offline_days": [],
        "preferred_time_windows": ["morning"],
        "max_minutes_per_day": 20,
        "subject_priorities": {"emphasize": [], "exclude": [], "focus": "balanced"},
        "unmastered_objectives": [],
        "upcoming_unit_prerequisites": [],
        "approved_lms_items_due": [],
        "grade_level": "6",
        "summer_bridge_opt_in": False,
        "frustration_tolerance": None,
        "provenance_notes": [],
    }
    base.update(over)
    return base


def _objective(n: int, subject: str = "math", **over):
    base = {
        "objectiveId": f"obj-{subject}-{n}",
        "text": f"Objective {n} for {subject}",
        "subject": subject,
        "unitId": "unit-1",
        "versionId": "ver-1",
        "standardCodes": [f"CODE.{n}"],
        "masteryEvidence": [],
    }
    base.update(over)
    return base


def _all_activities(result):
    return [a for d in result["days"] for a in d["activities"]]


# ---------------------------------------------------------------------------
# Age workload policy
# ---------------------------------------------------------------------------
def test_workload_caps_by_grade_band():
    assert workload_cap_for_grade("K") == 20
    assert workload_cap_for_grade("2") == 20
    assert workload_cap_for_grade("3") == 20
    assert workload_cap_for_grade("4") == 30
    assert workload_cap_for_grade("5") == 30
    assert workload_cap_for_grade("6") == 40
    assert workload_cap_for_grade("8") == 40
    assert workload_cap_for_grade("9") == 50
    assert workload_cap_for_grade("12") == 50


def test_unparseable_grade_gets_the_most_protective_cap():
    assert workload_cap_for_grade(None) == 20
    assert workload_cap_for_grade("about right") == 20


def test_clamp_emits_plain_language_warning_only_when_exceeded():
    clamped, warning = clamp_max_minutes(60, "2")
    assert clamped == 20
    assert warning is not None and "20" in warning["reason"]
    assert "mastered" not in warning["reason"].lower()
    clamped, warning = clamp_max_minutes(15, "2")
    assert clamped == 15
    assert warning is None


def test_over_cap_request_is_clamped_in_the_plan_with_warning():
    result = build_holiday_plan_days(
        _inputs(
            grade_level="2",
            max_minutes_per_day=90,
            unmastered_objectives=[_objective(i) for i in range(1, 4)]
            + [_objective(i, subject="reading") for i in range(4, 7)],
        )
    )
    assert result["workload_warning"] is not None
    for day in result["days"]:
        assert sum(a["minutes"] for a in day["activities"]) <= 20


# ---------------------------------------------------------------------------
# Day structure
# ---------------------------------------------------------------------------
def test_rest_and_offline_days_have_no_activities():
    result = build_holiday_plan_days(
        _inputs(
            rest_days=["2026-12-25"],
            offline_days=["2026-12-22"],
            unmastered_objectives=[_objective(i) for i in range(1, 10)],
        )
    )
    by_date = {d["date"]: d for d in result["days"]}
    assert by_date["2026-12-25"]["kind"] == "rest"
    assert by_date["2026-12-25"]["activities"] == []
    assert by_date["2026-12-22"]["kind"] == "offline"
    assert by_date["2026-12-22"]["activities"] == []


def test_weekday_name_tokens_mark_rest_days():
    # 2026-12-26/27 are Saturday/Sunday.
    result = build_holiday_plan_days(
        _inputs(rest_days=["saturday", "sunday"], unmastered_objectives=[_objective(1)])
    )
    by_date = {d["date"]: d for d in result["days"]}
    assert by_date["2026-12-26"]["kind"] == "rest"
    assert by_date["2026-12-27"]["kind"] == "rest"


def test_days_outside_available_days_are_rest():
    result = build_holiday_plan_days(
        _inputs(
            available_days=["2026-12-21", "2026-12-23"],
            unmastered_objectives=[_objective(i) for i in range(1, 8)],
        )
    )
    for day in result["days"]:
        if day["date"] not in ("2026-12-21", "2026-12-23"):
            assert day["kind"] == "rest"
            assert day["activities"] == []


def test_at_most_two_activities_per_day_and_extras_optional():
    result = build_holiday_plan_days(
        _inputs(
            grade_level="8",
            max_minutes_per_day=40,
            unmastered_objectives=[_objective(i) for i in range(1, 4)]
            + [_objective(i, subject="reading") for i in range(4, 7)],
        )
    )
    for day in result["days"]:
        assert len(day["activities"]) <= 2
        for i, act in enumerate(day["activities"]):
            assert act["optional"] is (i > 0)


def test_low_frustration_tolerance_limits_to_one_activity_per_day():
    result = build_holiday_plan_days(
        _inputs(
            grade_level="8",
            max_minutes_per_day=40,
            frustration_tolerance="low",
            unmastered_objectives=[_objective(i) for i in range(1, 4)]
            + [_objective(i, subject="reading") for i in range(4, 7)],
        )
    )
    for day in result["days"]:
        assert len(day["activities"]) <= 1


def test_subjects_alternate_across_consecutive_activity_days():
    result = build_holiday_plan_days(
        _inputs(
            unmastered_objectives=[_objective(i) for i in range(1, 4)]
            + [_objective(i, subject="reading") for i in range(4, 7)],
        )
    )
    firsts = [d["activities"][0]["subject"] for d in result["days"] if d["activities"]]
    assert len(firsts) >= 4
    for prev, cur in pairwise(firsts):
        assert cur != prev


# ---------------------------------------------------------------------------
# Candidate policy
# ---------------------------------------------------------------------------
def test_provider_due_items_come_first_and_stay_provider_sourced():
    result = build_holiday_plan_days(
        _inputs(
            approved_lms_items_due=[
                {"sourceItemId": "lms-2", "title": "Chapter quiz", "dueAt": "2026-12-24T12:00:00Z", "subject": "math"},
                {"sourceItemId": "lms-1", "title": "Reading log", "dueAt": "2026-12-22T12:00:00Z", "subject": "reading"},
            ],
            unmastered_objectives=[_objective(1)],
        )
    )
    acts = _all_activities(result)
    assert acts[0]["sourceRef"]["kind"] == "lms_due"
    assert acts[1]["sourceRef"]["kind"] == "lms_due"
    # Earlier due date schedules first.
    assert acts[0]["sourceItemId"] == "lms-1"
    assert acts[1]["sourceItemId"] == "lms-2"
    lms_kinds = {a["sourceRef"]["kind"] for a in acts if a["sourceItemId"]}
    assert lms_kinds == {"lms_due"}


def test_prerequisites_outrank_unmastered_review():
    result = build_holiday_plan_days(
        _inputs(
            upcoming_unit_prerequisites=[
                {"objectiveId": "pre-1", "text": "Get ready", "subject": "science",
                 "unitId": "unit-2", "versionId": "ver-1", "standardCodes": []},
            ],
            unmastered_objectives=[_objective(1)],
        )
    )
    acts = _all_activities(result)
    assert acts[0]["sourceRef"]["kind"] == "upcoming_unit"
    assert acts[0]["activityType"] == "preview"


def test_excluded_subjects_never_appear():
    result = build_holiday_plan_days(
        _inputs(
            subject_priorities={"emphasize": [], "exclude": ["math"], "focus": "balanced"},
            unmastered_objectives=[_objective(i) for i in range(1, 4)]
            + [_objective(i, subject="reading") for i in range(4, 6)],
        )
    )
    assert all(a["subject"] != "math" for a in _all_activities(result))
    assert any(a["subject"] == "reading" for a in _all_activities(result))


def test_not_every_unfinished_objective_becomes_work():
    result = build_holiday_plan_days(
        _inputs(unmastered_objectives=[_objective(i) for i in range(1, 21)])
    )
    review = [a for a in _all_activities(result) if a["sourceRef"]["kind"] == "unmastered_objective"]
    # Review depth is bounded per subject — a break is not a remediation backlog.
    assert len(review) <= 3


def test_objectives_with_mastered_evidence_are_filtered_out():
    result = build_holiday_plan_days(
        _inputs(
            unmastered_objectives=[
                _objective(1, masteryEvidence=[{"outcome": "mastered_independent"}]),
                _objective(2, masteryEvidence=[{"outcome": "attempted"}]),
            ],
        )
    )
    ids = [a["objectiveId"] for a in _all_activities(result) if a["objectiveId"]]
    assert "obj-math-1" not in ids
    assert "obj-math-2" in ids


def test_next_grade_previews_require_summer_bridge_opt_in():
    previews = [
        {"text": "A peek at ratios", "subject": "math", "unitId": None, "versionId": None, "standardCodes": []}
    ]
    opted_out = build_holiday_plan_days(
        _inputs(summer_bridge_opt_in=False, next_grade_previews=previews)
    )
    assert all(
        "next year" not in a["whySelected"] for a in _all_activities(opted_out)
    )
    opted_in = build_holiday_plan_days(
        _inputs(summer_bridge_opt_in=True, next_grade_previews=previews)
    )
    assert any("next year" in a["whySelected"] for a in _all_activities(opted_in))
    assert "summer_bridge_opt_in" in opted_in["provenance_inputs"]


def test_rationale_is_plain_language_without_diagnostic_claims():
    result = build_holiday_plan_days(
        _inputs(
            approved_lms_items_due=[
                {"sourceItemId": "lms-1", "title": "Quiz", "dueAt": "2026-12-22T12:00:00Z", "subject": "math"}
            ],
            upcoming_unit_prerequisites=[
                {"objectiveId": "pre-1", "text": "Get ready", "subject": "science",
                 "unitId": "u", "versionId": "v", "standardCodes": []}
            ],
            unmastered_objectives=[_objective(1)],
        )
    )
    for act in _all_activities(result):
        why = act["whySelected"].lower()
        assert "master" not in why
        assert "deficit" not in why and "diagnos" not in why
        assert act["whySelected"].strip()


def test_totals_reflect_days_and_minutes():
    result = build_holiday_plan_days(
        _inputs(rest_days=["2026-12-25"], unmastered_objectives=[_objective(i) for i in range(1, 4)])
    )
    active = [d for d in result["days"] if d["kind"] == "activity"]
    assert result["totals"]["activeDays"] == len(active)
    assert result["totals"]["restDays"] == len(result["days"]) - len(active)
    assert result["totals"]["plannedMinutes"] == sum(
        a["minutes"] for a in _all_activities(result)
    )


def test_same_inputs_produce_identical_output():
    inputs = _inputs(
        approved_lms_items_due=[
            {"sourceItemId": "lms-1", "title": "Quiz", "dueAt": "2026-12-22T12:00:00Z", "subject": "math"}
        ],
        unmastered_objectives=[_objective(i) for i in range(1, 6)]
        + [_objective(i, subject="reading") for i in range(6, 9)],
        rest_days=["2026-12-25"],
    )
    a = build_holiday_plan_days(copy.deepcopy(inputs))
    b = build_holiday_plan_days(copy.deepcopy(inputs))
    assert a == b


# ---------------------------------------------------------------------------
# Replan
# ---------------------------------------------------------------------------
def _existing_plan_days():
    inputs = _inputs(
        grade_level="6",
        max_minutes_per_day=40,
        unmastered_objectives=[_objective(i) for i in range(1, 4)]
        + [_objective(i, subject="reading") for i in range(4, 7)],
    )
    return build_holiday_plan_days(inputs)["days"]


def test_replan_never_stacks_missed_work_onto_one_day():
    days = _existing_plan_days()
    # Nothing was done on the first three days — everything there is missed.
    for d in days[:3]:
        for a in d["activities"]:
            a["status"] = "missed"
    result = replan_holiday_plan_days(
        days,
        _inputs(grade_level="6", max_minutes_per_day=40, replan_from="2026-12-24"),
    )
    for day in result["days"]:
        if day["date"] >= "2026-12-24":
            assert len(day["activities"]) <= 2
            assert sum(a["minutes"] for a in day["activities"]) <= 40


def test_replan_preserves_completed_items_byte_identical():
    days = _existing_plan_days()
    done = days[0]["activities"][0]
    done["status"] = "completed"
    frozen = copy.deepcopy(done)
    result = replan_holiday_plan_days(
        days, _inputs(grade_level="6", max_minutes_per_day=40, replan_from="2026-12-23")
    )
    kept = [
        a
        for d in result["days"]
        if d["date"] == days[0]["date"]
        for a in d["activities"]
    ]
    assert frozen in kept


def test_replan_moves_unfinished_past_work_forward():
    days = _existing_plan_days()
    unfinished_ids = {
        a["id"] for d in days if d["date"] < "2026-12-24" for a in d["activities"]
        if a["status"] == "planned"
    }
    assert unfinished_ids
    result = replan_holiday_plan_days(
        days, _inputs(grade_level="6", max_minutes_per_day=40, replan_from="2026-12-24")
    )
    past_ids = {
        a["id"] for d in result["days"] if d["date"] < "2026-12-24" for a in d["activities"]
    }
    assert past_ids.isdisjoint(unfinished_ids)
    future_ids = {
        a["id"] for d in result["days"] if d["date"] >= "2026-12-24" for a in d["activities"]
    }
    assert unfinished_ids & future_ids


def test_replan_respects_rest_days():
    days = _existing_plan_days()
    result = replan_holiday_plan_days(
        days,
        _inputs(
            grade_level="6",
            max_minutes_per_day=40,
            replan_from="2026-12-24",
            rest_days=["2026-12-25"],
        ),
    )
    by_date = {d["date"]: d for d in result["days"]}
    assert by_date["2026-12-25"]["kind"] == "rest"
    assert by_date["2026-12-25"]["activities"] == []


def test_replan_is_deterministic():
    days = _existing_plan_days()
    for d in days[:2]:
        for a in d["activities"]:
            a["status"] = "missed"
    inputs = _inputs(grade_level="6", max_minutes_per_day=40, replan_from="2026-12-23")
    a = replan_holiday_plan_days(copy.deepcopy(days), copy.deepcopy(inputs))
    b = replan_holiday_plan_days(copy.deepcopy(days), copy.deepcopy(inputs))
    assert a == b


# ---------------------------------------------------------------------------
# Route-level: recommend endpoint against the house FakeDB
# ---------------------------------------------------------------------------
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
    def __init__(self, *, learner, break_row, assignments=None, units=None,
                 objectives_by_unit=None, evidence=None):
        self.learner = learner
        self.break_row = break_row
        self.assignments = assignments or []
        self.units = units or []
        self.objectives_by_unit = objectives_by_unit or {}
        self.evidence = evidence or []

    def execute(self, stmt, params=None):
        sql = str(stmt)
        if "FROM learners WHERE id" in sql:
            return _Result([self.learner])
        if "FROM school_calendars c" in sql:
            # 0241 hierarchy: the break's calendar governs this learner.
            return _Result([
                {
                    "id": self.break_row["calendar_id"],
                    "scope_type": "LEARNER",
                    "scope_id": "L1",
                    "learner_id": "L1",
                    "name": None,
                    "academic_year": None,
                    "timezone": self.break_row.get("timezone"),
                    "created_at": "2026-08-01",
                }
            ])
        if "FROM school_calendar_breaks b" in sql:
            return _Result([self.break_row])
        if "FROM classroom_enrollments" in sql:
            return _Result([])
        if "FROM curriculum_assignments" in sql:
            return _Result(self.assignments)
        if "FROM adaptive_mastery_evidence" in sql:
            return _Result(self.evidence)
        if "FROM external_learner_assignments" in sql:
            raise RuntimeError("external tables absent on this tenant")
        if "FROM learner_pacing_plans" in sql:
            return _Result([{"opted": False}])
        if "curriculum_version_units" in sql:
            return _Result(self.units)
        if "curriculum_unit_objectives" in sql:
            return _Result(self.objectives_by_unit.get((params or {}).get("uid"), []))
        return _Result([])


def test_recommend_route_builds_plan_from_real_inputs():
    from brain_svc.auth import AuthClaims
    from brain_svc.routes.pacing import (
        HolidayPlanRecommendRequest,
        recommend_holiday_plan,
    )

    learner = {
        "tenant_id": "t1",
        "grade_level": "6",
        "school_id": None,
        "district_id": None,
        "affiliation_status": "confirmed",
        "curriculum_alignment": {},
    }
    break_row = {
        "id": "brk-1",
        "calendar_id": "cal-1",
        "kind": "holiday",
        "name": "Winter break",
        "start_date": "2026-12-21",
        "end_date": "2026-12-27",
        "timezone": "America/Chicago",
    }
    assignment = {
        "assignment_id": "asg-1",
        "scope_type": "LEARNER",
        "scope_id": "L1",
        "subject": "math",
        "grade_level": "6",
        "effective_from": "2026-08-24",
        "effective_to": None,
        "precedence": 0,
        "assignment_status": "active",
        "tenant_id": "t1",
        "version_id": "ver-1",
        "version_status": "PUBLISHED",
        "version_title": "Grade 6 Math",
        "version_subject": "math",
        "academic_year": "2026-27",
        "course_code": None,
        "course_name": "Grade 6 Math",
        "version_effective_from": None,
        "version_effective_to": None,
        "version_tenant_id": "t1",
        "source_row_id": "src-1",
        "source_tenant_id": "t1",
        "authority_type": "school",
        "authority_ref": "sch-9",
        "authority_name": "School",
        "assigned_by": "admin-1",
        "verification_status": "verified",
    }
    units = [
        {"id": "unit-1", "term_number": 2, "order_index": 0, "title": "Ratios",
         "duration_weeks": 3, "topics": [], "vocabulary": [],
         "pacing_start": "2026-11-30", "pacing_end": "2026-12-20"},
        {"id": "unit-2", "term_number": 3, "order_index": 0, "title": "Percents",
         "duration_weeks": 3, "topics": [], "vocabulary": [],
         "pacing_start": "2027-01-04", "pacing_end": "2027-01-24"},
    ]
    objectives_by_unit = {
        "unit-1": [
            {"id": "obj-1", "unit_id": "unit-1", "order_index": 0,
             "objective_text": "Use ratio reasoning", "requirement": "required",
             "cognitive_level": None, "skill_refs": [], "standard_codes": ["6.RP.A.2"]},
            {"id": "obj-2", "unit_id": "unit-1", "order_index": 1,
             "objective_text": "Solve unit-rate problems", "requirement": "required",
             "cognitive_level": None, "skill_refs": [], "standard_codes": ["6.RP.A.3"]},
        ],
        "unit-2": [
            {"id": "obj-3", "unit_id": "unit-2", "order_index": 0,
             "objective_text": "Understand percents", "requirement": "required",
             "cognitive_level": None, "skill_refs": [], "standard_codes": ["6.RP.A.3c"]},
        ],
    }
    evidence = [
        {"skill_id": "s1", "standard_code": "6.RP.A.3", "outcome": "mastered_independent"},
    ]
    db = FakeDB(
        learner=learner,
        break_row=break_row,
        assignments=[assignment],
        units=units,
        objectives_by_unit=objectives_by_unit,
        evidence=evidence,
    )
    auth = AuthClaims(sub="service", email="", role="service")
    out = asyncio.run(
        recommend_holiday_plan(
            "L1",
            HolidayPlanRecommendRequest(break_id="brk-1"),
            db=db,
            auth=auth,
        )
    )
    assert out["generationPolicyVersion"] == HOLIDAY_PLANNER_POLICY_VERSION
    assert out["breakRef"]["breakId"] == "brk-1"
    assert len(out["days"]) == 7
    acts = [a for d in out["days"] for a in d["activities"]]
    # The mastered objective (6.RP.A.3) was filtered; the unmastered one teaches.
    ids = {a["objectiveId"] for a in acts if a["objectiveId"]}
    assert "obj-1" in ids
    assert "obj-2" not in ids
    # The next unit's opening objective rides in as an upcoming-unit preview.
    assert "obj-3" in ids
    # The absent external tables degraded into a provenance note, not an error.
    assert "lms_classwork_unavailable" in out["provenance"]["recommendationInputs"]
    assert out["workloadWarning"] is None
