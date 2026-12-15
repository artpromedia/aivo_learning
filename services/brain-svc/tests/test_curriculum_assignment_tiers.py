"""GEN-ED Curriculum Alignment — assignment-backed resolver tiers.

Regression tests for the verified defects in the pre-alignment resolver
(docs/curriculum-mode-e2e-audit.md §16.8 + the alignment gap ledger):

  * the school/district tiers claimed `school_curriculum` /
    `district_curriculum` from mere `learners.school_id` / `district_id`
    presence — no published assignment row required (invariant 1 violation);
  * `_active_teacher_upload_id(db, learner_id, subject)` ignored its
    ``subject`` argument and any date window, so a science upload drove math
    lessons and an expired week drove today's;
  * nothing checked that the teacher relationship behind a teacher plan was
    still ACCEPTED, so a revoked teacher's plan kept teaching;
  * scheduled/superseded versions had no activation semantics.

These tests pin the corrected truth conditions:

  school/district/classroom/learner tiers resolve ONLY from an
  active-or-date-entered-scheduled `curriculum_assignments` row joined to a
  PUBLISHED (or date-entered SCHEDULED) `curriculum_versions` row covering
  (scope, subject, date) — with the legacy `curriculum_uploads` weekly focus
  demoted to a subject+date-filtered compatibility fallback for the teacher
  tier only.

Run:  PYTHONPATH=services/brain-svc/src pytest services/brain-svc/tests/test_curriculum_assignment_tiers.py -v
"""
from __future__ import annotations

import asyncio
import time
from types import SimpleNamespace

from brain_svc.services.curriculum_resolver import (
    DM_HOMESCHOOL_ADAPTIVE,
    DM_HYBRID_HOME,
    LESSON_CATALOGUE_BUDGET_SECONDS,
    RES_UNAVAILABLE,
    SRC_DISTRICT,
    SRC_GRADE_FALLBACK,
    SRC_HOMESCHOOL_FRAMEWORK,
    SRC_JURISDICTION,
    SRC_SCHOOL,
    SRC_TEACHER_PLAN,
    resolve_curriculum_context,
    select_active_assignment,
    source_precedence,
)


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
        teacher_uploads=None,
        assignments=None,
        teacher_relationships=None,
        version_units=None,
        unit_objectives=None,
    ):
        self.learner = learner
        self.plan = plan
        self.current_week = current_week
        self.next_week = next_week
        self.breaks = breaks or []
        self.all_weeks = all_weeks or []
        self.teacher_uploads = list(teacher_uploads or ([] if teacher_upload is None else [teacher_upload]))
        self.assignments = assignments or []
        self.teacher_relationships = teacher_relationships or []
        self.version_units = version_units or []
        self.unit_objectives = unit_objectives or []

    def execute(self, stmt, params=None):
        sql = str(stmt)
        if "FROM learners WHERE id" in sql:
            return _Result([self.learner] if self.learner else [])
        if "FROM curriculum_assignments" in sql:
            return _Result(self.assignments)
        if "FROM learner_teachers" in sql:
            return _Result(self.teacher_relationships)
        if "FROM curriculum_version_units" in sql:
            return _Result(self.version_units)
        if "FROM curriculum_unit_objectives" in sql:
            return _Result(self.unit_objectives)
        if "FROM learner_pacing_plans" in sql:
            return _Result([self.plan] if self.plan else [])
        if "learner_pacing_weeks" in sql and "week_start <= :on" in sql:
            return _Result([self.current_week] if self.current_week else [])
        if "learner_pacing_weeks" in sql and "week_start > :on" in sql:
            return _Result([self.next_week] if self.next_week else [])
        if "school_calendar_breaks" in sql:
            return _Result(self.breaks)
        if "learner_pacing_weeks" in sql:
            return _Result(self.all_weeks)
        if "curriculum_uploads" in sql:
            return _Result(self.teacher_uploads)
        return _Result([])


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
        "school_id": "sch-9",
        "zip_code": "94110",
        "country": "US",
        "region": "CA",
        # WS2 scope-membership: school/district tiers require a CONFIRMED
        # affiliation — mere school_id presence is not affiliation.
        "affiliation_status": "confirmed",
    }
    base.update(over)
    return base


def _plan(**over):
    base = {
        "id": "p1",
        "plan_start": "2025-08-25",
        "framework": "CCSS",
        "grade_level": "4",
        "calendar_id": "c1",
        "opt_in_summer_bridge": False,
        "subject": "math",
    }
    base.update(over)
    return base


def _week(**over):
    base = {
        "id": "w5",
        "kind": "instruction",
        "week_index": 5,
        "term_number": 1,
        "unit_title": "Fractions",
        "topics": ["compare fractions"],
        "standards": ["4.NF.A.1"],
        "objectives": ["compare fractions"],
    }
    base.update(over)
    return base


def _assignment(**over):
    base = {
        "assignment_id": "asg-1",
        "scope_type": "SCHOOL",
        "scope_id": "sch-9",
        "subject": "math",
        "grade_level": "4",
        "effective_from": "2025-08-01",
        "effective_to": "2026-06-30",
        "precedence": 0,
        "assignment_status": "active",
        "version_id": "ver-1",
        "version_status": "PUBLISHED",
        "version_title": "Grade 4 Mathematics",
        "version_subject": "math",
        "academic_year": "2025-2026",
        "course_name": "Grade 4 Mathematics",
        "authority_type": "school",
        "authority_ref": "sch-9",
        "assigned_by": "admin-1",
        "tenant_id": "t1",
        "version_tenant_id": "t1",
        "source_tenant_id": "t1",
        # WS2 eligibility: institutional sources require a dated human
        # `verified` decision — the fixture is the verified happy path.
        "verification_status": "verified",
    }
    base.update(over)
    return base


async def _accept_all(proposed, **kw):
    return SimpleNamespace(accepted=list(proposed), rejected=[], catalogue_available=True)


async def _no_units(*a, **k):
    return []


def _run(coro):
    return asyncio.run(coro)


def _resolve(db, subject="math", on="2025-10-01"):
    return _run(
        resolve_curriculum_context(
            db, "L1", subject, on_date=on, fetch_units=_no_units, validate_codes=_accept_all
        )
    )


# =====================================================================
def test_slow_catalogue_validation_is_bounded_without_dropping_assignment_source():
    db = FakeDB(
        learner=_learner(),
        plan=_plan(),
        current_week=_week(),
        assignments=[_assignment()],
    )
    validator_calls = []

    async def slow_validate(proposed, **_):
        validator_calls.append(list(proposed))
        await asyncio.sleep(6)
        return SimpleNamespace(accepted=list(proposed), rejected=[], catalogue_available=True)

    started = time.monotonic()
    context = _run(
        resolve_curriculum_context(
            db,
            "L1",
            "math",
            on_date="2025-10-01",
            fetch_units=_no_units,
            validate_codes=slow_validate,
        )
    )
    elapsed = time.monotonic() - started

    assert (
        validator_calls
        and context.get("curriculumSource") == SRC_SCHOOL
        and context.get("degradationReason") == "standard_validation_unavailable"
        and context.get("resolutionState") != "unavailable"
        and elapsed < 3.5
    ), (
        f"elapsed={elapsed:.2f}s calls={len(validator_calls)} "
        f"source={context.get('curriculumSource')} "
        f"reason={context.get('degradationReason')} "
        f"state={context.get('resolutionState')}"
    )


def test_slow_catalogue_units_make_homeschool_lesson_unavailable_not_grade_fallback():
    db = FakeDB(
        learner=_learner(schooling_mode="homeschool", school_id=None,
                         district_id=None, district_name=None),
    )
    fetch_calls = []

    async def slow_units(subject, band, **_):
        fetch_calls.append((subject, band))
        await asyncio.sleep(6)
        return [{"title": "Fractions", "grade_band": "4", "topics": ["halves"]}]

    async def no_jurisdiction(*_args, **_kwargs):
        return {"status": "not_mapped"}

    started = time.monotonic()
    context = _run(resolve_curriculum_context(
        db,
        "L1",
        "math",
        on_date="2025-10-01",
        requested_activity="lesson",
        fetch_units=slow_units,
        validate_codes=_accept_all,
        fetch_jurisdiction=no_jurisdiction,
    ))
    elapsed = time.monotonic() - started

    assert fetch_calls
    assert context["resolutionState"] == RES_UNAVAILABLE
    assert context["failedOperation"] == "catalogue_budget_exceeded"
    assert context["degradationReason"] != "no_catalogue_units_for_grade"
    assert context["retryable"] is True
    assert elapsed < LESSON_CATALOGUE_BUDGET_SECONDS + 0.5, f"elapsed={elapsed:.2f}s"


def test_slow_zip_jurisdiction_lookup_is_answered_as_unavailable_within_budget():
    # A ZIP jurisdiction lookup that outlasts the lesson budget used to raise
    # NameError out of the resolver: the timeout handler named a helper and a
    # status that this module never imported. The lookup must be answered as
    # unavailable, and the lesson context as the honest unavailable shape.
    db = FakeDB(
        learner=_learner(schooling_mode="homeschool", school_id=None,
                         district_id=None, district_name=None),
    )
    jurisdiction_calls = []
    unit_calls = []

    async def slow_jurisdiction(*_args, **kwargs):
        jurisdiction_calls.append(kwargs)
        await asyncio.sleep(6)
        return {"status": "resolved"}

    async def quick_units(subject, band, **_):
        unit_calls.append((subject, band))
        return [{"title": "Fractions", "grade_band": "4", "topics": ["halves"]}]

    started = time.monotonic()
    context = _run(resolve_curriculum_context(
        db,
        "L1",
        "math",
        on_date="2025-10-01",
        requested_activity="lesson",
        fetch_units=quick_units,
        validate_codes=_accept_all,
        fetch_jurisdiction=slow_jurisdiction,
    ))
    elapsed = time.monotonic() - started

    assert len(jurisdiction_calls) == 1
    # The budget is one total: the lookup spent it, so no catalogue call follows.
    assert unit_calls == []
    assert context["resolutionState"] == RES_UNAVAILABLE
    assert context["failedOperation"] == "catalogue_budget_exceeded"
    assert context["retryable"] is True
    assert elapsed < LESSON_CATALOGUE_BUDGET_SECONDS + 0.5, f"elapsed={elapsed:.2f}s"


# Pure selection core — subject/date/status filtering must be provable
# offline (this is the function the orchestration delegates to).
# =====================================================================
def test_select_active_assignment_filters_by_subject():
    rows = [
        _assignment(assignment_id="a-sci", subject="science", version_id="v-sci"),
        _assignment(assignment_id="a-math", subject="math", version_id="v-math"),
    ]
    picked = select_active_assignment(rows, "math", "2025-10-01")
    assert picked is not None and picked["assignment_id"] == "a-math"
    assert select_active_assignment(
        [_assignment(assignment_id="a-sci", subject="science")], "math", "2025-10-01"
    ) is None


def test_select_active_assignment_filters_by_effective_date():
    expired = _assignment(assignment_id="a-old", effective_from="2024-08-01", effective_to="2025-06-30")
    future = _assignment(assignment_id="a-next", effective_from="2026-08-01", effective_to=None)
    active = _assignment(assignment_id="a-now", effective_from="2025-08-01", effective_to=None)
    assert select_active_assignment([expired, future], "math", "2025-10-01") is None
    picked = select_active_assignment([expired, future, active], "math", "2025-10-01")
    assert picked is not None and picked["assignment_id"] == "a-now"


def test_select_active_assignment_accepts_subject_display_aliases():
    # learning-svc asks for "Mathematics"; assignments are stored as "math".
    rows = [_assignment(assignment_id="a-math", subject="math")]
    picked = select_active_assignment(rows, "Mathematics", "2025-10-01")
    assert picked is not None and picked["assignment_id"] == "a-math"


def test_select_active_assignment_requires_published_version():
    draft = _assignment(assignment_id="a-draft", version_status="DRAFT")
    superseded = _assignment(assignment_id="a-old", version_status="SUPERSEDED")
    assert select_active_assignment([draft, superseded], "math", "2025-10-01") is None


def test_select_active_assignment_activates_scheduled_on_effective_date():
    scheduled = _assignment(
        assignment_id="a-sched",
        assignment_status="scheduled",
        version_status="SCHEDULED",
        effective_from="2026-08-18",
        effective_to=None,
    )
    # Before the window opens: not selectable (academic-year rollover has not
    # happened yet).
    assert select_active_assignment([scheduled], "math", "2026-08-17") is None
    # On/after effective_from the scheduled version activates.
    picked = select_active_assignment([scheduled], "math", "2026-08-18")
    assert picked is not None and picked["assignment_id"] == "a-sched"


def test_select_active_assignment_ignores_revoked_and_ended():
    revoked = _assignment(assignment_id="a-rev", assignment_status="revoked")
    ended = _assignment(assignment_id="a-end", assignment_status="ended")
    assert select_active_assignment([revoked, ended], "math", "2025-10-01") is None


def test_select_active_assignment_prefers_higher_precedence_then_recency():
    low = _assignment(assignment_id="a-low", precedence=0, effective_from="2025-08-01")
    high = _assignment(assignment_id="a-high", precedence=5, effective_from="2025-08-01")
    picked = select_active_assignment([low, high], "math", "2025-10-01")
    assert picked is not None and picked["assignment_id"] == "a-high"


# =====================================================================
# Orchestration — truth conditions for each tier
# =====================================================================
def test_school_source_requires_published_school_assignment():
    """A populated learners.school_id alone must NOT claim school curriculum
    (invariant 1). With no assignment rows the source honestly falls to the
    jurisdiction tier."""
    db = FakeDB(
        learner=_learner(school_id="sch-9", district_id=None, district_name=None),
        plan=_plan(),
        current_week=_week(),
        assignments=[],
    )
    ctx = _resolve(db)
    assert ctx["curriculumSource"] == SRC_JURISDICTION
    assert ctx["curriculumSourceId"] != "sch-9"


def test_district_source_requires_published_district_assignment():
    """district_id presence must not claim district curriculum without an
    active published DISTRICT assignment row."""
    db = FakeDB(
        learner=_learner(school_id=None),
        plan=_plan(),
        current_week=_week(),
        assignments=[],
    )
    ctx = _resolve(db)
    assert ctx["curriculumSource"] == SRC_JURISDICTION
    assert ctx["curriculumSourceId"] != "dist-1"


def test_published_school_assignment_resolves_school_tier_with_version():
    asg = _assignment()
    db = FakeDB(
        learner=_learner(),
        plan=_plan(),
        current_week=_week(),
        assignments=[asg],
    )
    ctx = _resolve(db)
    assert ctx["curriculumSource"] == SRC_SCHOOL
    assert ctx["curriculumVersionId"] == "ver-1"
    assert ctx["provenance"]["curriculumVersionId"] == "ver-1"
    assert ctx["sourceStatus"] == "published"


def test_published_district_assignment_resolves_district_tier():
    asg = _assignment(
        assignment_id="asg-d", scope_type="DISTRICT", scope_id="dist-1", authority_type="district"
    )
    db = FakeDB(
        learner=_learner(),
        plan=_plan(),
        current_week=_week(),
        assignments=[asg],
    )
    ctx = _resolve(db)
    assert ctx["curriculumSource"] == SRC_DISTRICT
    assert ctx["curriculumVersionId"] == "ver-1"


def test_teacher_assignment_beats_school_and_district():
    school = _assignment()
    district = _assignment(assignment_id="asg-d", scope_type="DISTRICT", scope_id="dist-1")
    teacher = _assignment(
        assignment_id="asg-t",
        scope_type="LEARNER",
        scope_id="L1",
        version_id="ver-t",
        authority_type="classroom_teacher",
        authority_ref="teach-1",
        assigned_by="teach-1",
    )
    db = FakeDB(
        learner=_learner(),
        plan=_plan(),
        current_week=_week(),
        assignments=[school, district, teacher],
        teacher_relationships=[{"teacher_user_id": "teach-1", "status": "ACCEPTED"}],
    )
    ctx = _resolve(db)
    assert ctx["curriculumSource"] == SRC_TEACHER_PLAN
    assert ctx["curriculumVersionId"] == "ver-t"


def test_teacher_assignment_for_other_subject_does_not_drive_lesson():
    teacher_science = _assignment(
        assignment_id="asg-t",
        scope_type="LEARNER",
        scope_id="L1",
        subject="science",
        version_subject="science",
        version_id="ver-sci",
        authority_type="classroom_teacher",
        authority_ref="teach-1",
        assigned_by="teach-1",
    )
    db = FakeDB(
        learner=_learner(school_id=None, district_id=None, district_name=None),
        plan=_plan(),
        current_week=_week(),
        assignments=[teacher_science],
        teacher_relationships=[{"teacher_user_id": "teach-1", "status": "ACCEPTED"}],
    )
    ctx = _resolve(db, subject="math")
    assert ctx["curriculumSource"] != SRC_TEACHER_PLAN


def test_revoked_teacher_relationship_immediately_stops_teacher_tier():
    teacher = _assignment(
        assignment_id="asg-t",
        scope_type="LEARNER",
        scope_id="L1",
        version_id="ver-t",
        authority_type="classroom_teacher",
        authority_ref="teach-1",
        assigned_by="teach-1",
    )
    school = _assignment()
    db = FakeDB(
        learner=_learner(),
        plan=_plan(),
        current_week=_week(),
        assignments=[teacher, school],
        teacher_relationships=[{"teacher_user_id": "teach-1", "status": "REVOKED"}],
    )
    ctx = _resolve(db)
    # The revoked teacher's plan must not teach; the school assignment wins.
    assert ctx["curriculumSource"] == SRC_SCHOOL
    assert ctx["curriculumVersionId"] == "ver-1"


# =====================================================================
# Legacy weekly-focus compatibility fallback (curriculum_uploads)
# =====================================================================
def test_legacy_teacher_upload_fallback_filters_by_subject(monkeypatch):
    """Pre-alignment defect: the latest ACTIVE curriculum_uploads row drove
    every subject. The compatibility fallback must only match the requested
    subject. Runs in reconciliation-window mode — with the post-sunset
    default the tier is off entirely and this assertion would be vacuous."""
    monkeypatch.setenv("AIVO_LEGACY_CURRICULUM_UPLOADS_FALLBACK", "on")
    db = FakeDB(
        learner=_learner(school_id=None, district_id=None, district_name=None),
        plan=_plan(),
        current_week=_week(),
        teacher_uploads=[{"id": "upload-sci", "subject": "science", "week_start": None, "week_end": None}],
    )
    ctx = _resolve(db, subject="math")
    assert ctx["curriculumSource"] != SRC_TEACHER_PLAN


def test_legacy_teacher_upload_fallback_matches_subject(monkeypatch):
    # Post-sunset the legacy tier is opt-in only (reconciliation window).
    monkeypatch.setenv("AIVO_LEGACY_CURRICULUM_UPLOADS_FALLBACK", "on")
    db = FakeDB(
        learner=_learner(school_id=None, district_id=None, district_name=None),
        plan=_plan(),
        current_week=_week(),
        teacher_uploads=[{"id": "upload-math", "subject": "math", "week_start": None, "week_end": None}],
    )
    ctx = _resolve(db, subject="Mathematics")
    assert ctx["curriculumSource"] == SRC_TEACHER_PLAN
    assert ctx["curriculumSourceId"] == "upload-math"


def test_legacy_teacher_upload_tier_is_gone_by_default_post_sunset():
    # Env unset (the post-2026-06-30 default): the identical upload row can
    # no longer become the teacher tier — the sunset removed it everywhere,
    # not just at the write APIs.
    db = FakeDB(
        learner=_learner(school_id=None, district_id=None, district_name=None),
        plan=_plan(),
        current_week=_week(),
        teacher_uploads=[{"id": "upload-math", "subject": "math", "week_start": None, "week_end": None}],
    )
    ctx = _resolve(db, subject="Mathematics")
    assert ctx["curriculumSource"] != SRC_TEACHER_PLAN


def test_legacy_teacher_upload_fallback_respects_week_window(monkeypatch):
    # Opt-in mode: even inside the reconciliation window, only a CURRENT
    # subject-matched upload wins — a stale week window never does.
    monkeypatch.setenv("AIVO_LEGACY_CURRICULUM_UPLOADS_FALLBACK", "on")
    stale = {
        "id": "upload-old",
        "subject": "math",
        "week_start": "2025-09-01",
        "week_end": "2025-09-07",
    }
    db = FakeDB(
        learner=_learner(school_id=None, district_id=None, district_name=None),
        plan=_plan(),
        current_week=_week(),
        teacher_uploads=[stale],
    )
    ctx = _resolve(db, subject="math", on="2025-10-01")
    assert ctx["curriculumSource"] != SRC_TEACHER_PLAN


# =====================================================================
# Version-backed content + provenance
# =====================================================================
def test_assignment_backed_context_exposes_unit_and_objective_ids():
    asg = _assignment()
    units = [
        {
            "id": "unit-1",
            "term_number": 1,
            "order_index": 0,
            "title": "Multi-Digit Multiplication",
            "duration_weeks": 3,
            "topics": ["area models"],
            "vocabulary": ["product"],
            "pacing_start": "2025-09-22",
            "pacing_end": "2025-10-12",
        }
    ]
    objectives = [
        {
            "id": "obj-1",
            "unit_id": "unit-1",
            "order_index": 0,
            "objective_text": "Multiply a four-digit number by a one-digit number",
            "requirement": "required",
            "standard_codes": ["4.NBT.B.5"],
        }
    ]
    db = FakeDB(
        learner=_learner(),
        plan=_plan(),
        current_week=_week(unit_title="Multi-Digit Multiplication"),
        assignments=[asg],
        version_units=units,
        unit_objectives=objectives,
    )
    ctx = _resolve(db, on="2025-10-01")
    assert ctx["curriculumVersionId"] == "ver-1"
    assert ctx["activeUnitId"] == "unit-1"
    assert [o["id"] for o in ctx["objectiveDetails"]] == ["obj-1"]
    assert ctx["provenance"]["objectiveIds"] == ["obj-1"]
    assert ctx["provenance"]["assignmentId"] == "asg-1"
    assert ctx["fallbackUsed"] is False


def test_unverified_standard_is_excluded_even_when_the_pacing_week_supplies_it():
    db = FakeDB(
        learner=_learner(),
        plan=_plan(),
        current_week=_week(standards=["4.NF.A.1", "4.NF.A.2"]),
        assignments=[_assignment()],
        version_units=[{"id": "unit-1", "title": "Fractions"}],
        unit_objectives=[
            {
                "id": "obj-1",
                "objective_text": "Compare fractions",
                "unverified_standard_codes": ["CCSS.Math.Content.4.NF.A.1"],
            }
        ],
    )

    ctx = _resolve(db)

    assert ctx["honesty"]["unverifiedStandards"] == ["CCSS.Math.Content.4.NF.A.1"]
    assert ctx["standards"] == ["4.NF.A.2"]
    assert ctx["provenance"]["standardCodes"] == ["4.NF.A.2"]
    assert ctx["objectiveDetails"][0]["standardCodes"] == []


# =====================================================================
# F12-5 — home-mode published-plan tier (parity with school mode)
# =====================================================================
def _parent_plan(**over):
    """An active LEARNER-scope published assignment authored under the
    parent_homeschool authority — the row a parent's published uploaded
    syllabus produces (source_eligibility: relationship + human-published
    version anchor trust; no institutional `verified` state required)."""
    base = _assignment(
        assignment_id="asg-home",
        scope_type="LEARNER",
        scope_id="L1",
        version_id="ver-home",
        authority_type="parent_homeschool",
        authority_ref="parent-1",
        assigned_by="parent-1",
        verification_status="unverified",
    )
    base.update(over)
    return base


def test_home_mode_precedence_includes_the_plan_tier():
    # F12-5: a published plan outranks the bare framework label in home
    # mode, and the home list still never contains school/district tiers.
    home = source_precedence("homeschool", "home")
    assert home == [SRC_TEACHER_PLAN, SRC_HOMESCHOOL_FRAMEWORK, SRC_JURISDICTION, SRC_GRADE_FALLBACK]
    assert SRC_SCHOOL not in home and SRC_DISTRICT not in home
    assert source_precedence("hybrid", "home") == home
    assert source_precedence("not_in_school", "home") == home


def test_homeschool_published_plan_resolves_teacher_plan_tier():
    """F12-5(a): a homeschool learner's published LEARNER-scope plan resolves
    exactly like school mode's plan tier — published sourceStatus, version /
    assignment / objective provenance — instead of falling to the framework."""
    db = FakeDB(
        learner=_learner(schooling_mode="homeschool", school_id=None, district_id=None,
                         district_name=None),
        assignments=[_parent_plan()],
        version_units=[{
            "id": "unit-h1", "term_number": 1, "order_index": 0,
            "title": "Fractions at Home", "duration_weeks": 2,
            "topics": ["halves"], "vocabulary": [],
            "pacing_start": None, "pacing_end": None,
        }],
        unit_objectives=[{
            "id": "obj-h1", "unit_id": "unit-h1", "order_index": 0,
            "objective_text": "Partition shapes into halves",
            "requirement": "required", "standard_codes": ["4.NF.B.3"],
        }],
    )
    ctx = _resolve(db)
    assert ctx["curriculumSource"] == SRC_TEACHER_PLAN
    assert ctx["sourceStatus"] == "published"
    assert ctx["deliveryMode"] == DM_HOMESCHOOL_ADAPTIVE
    assert ctx["curriculumVersionId"] == "ver-home"
    assert ctx["provenance"]["assignmentId"] == "asg-home"
    assert ctx["activeUnitId"] == "unit-h1"
    assert ctx["provenance"]["objectiveIds"] == ["obj-h1"]
    assert ctx["degradationReason"] is None
    assert ctx["resolutionState"] == "resolved"


def test_homeschool_published_plan_is_not_demoted_by_an_empty_catalogue():
    # The version's own units are the target; an empty jurisdiction
    # catalogue must never demote a published plan to grade fallback.
    db = FakeDB(
        learner=_learner(schooling_mode="homeschool", school_id=None, district_id=None,
                         district_name=None),
        assignments=[_parent_plan()],
    )
    ctx = _resolve(db)
    assert ctx["curriculumSource"] == SRC_TEACHER_PLAN
    assert ctx["sourceStatus"] == "published"
    assert ctx["degradationReason"] != "no_catalogue_units_for_grade"


def test_homeschool_never_inherits_school_scope_assignments():
    """F12-5(b): a SCHOOL-scope published row alone still resolves the
    framework tier for a homeschooler — home mode consumes LEARNER-scope
    rows only."""
    db = FakeDB(
        learner=_learner(schooling_mode="homeschool"),
        assignments=[_assignment()],  # SCHOOL scope sch-9
    )

    async def fake_units(subject, band, **kw):
        return [{"title": "Ratios", "grade_band": "4", "topics": ["unit rate"],
                 "standards": ["6.RP.A.1"]}]

    ctx = _run(resolve_curriculum_context(
        db, "L1", "math", on_date="2025-10-01", fetch_units=fake_units,
        validate_codes=_accept_all,
    ))
    assert ctx["curriculumSource"] == SRC_HOMESCHOOL_FRAMEWORK
    assert ctx["sourceStatus"] == "parent_selected"
    assert ctx["curriculumVersionId"] is None


def test_revoked_parent_homeschool_source_never_teaches():
    """F12-5(c): a revoked parent_homeschool source is rejected by the
    eligibility filter — degradation-free fallback to the framework tier."""
    db = FakeDB(
        learner=_learner(schooling_mode="homeschool", school_id=None, district_id=None,
                         district_name=None),
        assignments=[_parent_plan(verification_status="revoked")],
    )

    async def fake_units(subject, band, **kw):
        return [{"title": "Ratios", "grade_band": "4", "topics": ["unit rate"],
                 "standards": ["6.RP.A.1"]}]

    ctx = _run(resolve_curriculum_context(
        db, "L1", "math", on_date="2025-10-01", fetch_units=fake_units,
        validate_codes=_accept_all,
    ))
    assert ctx["curriculumSource"] == SRC_HOMESCHOOL_FRAMEWORK
    assert ctx["sourceStatus"] == "parent_selected"


def test_home_mode_classroom_teacher_plan_requires_accepted_relationship():
    # An accepted teacher's LEARNER-scope published plan serves a homeschool
    # learner; the same row stops the moment the relationship is revoked.
    row = _parent_plan(authority_type="classroom_teacher", authority_ref="teach-1",
                       assigned_by="teach-1")
    accepted = FakeDB(
        learner=_learner(schooling_mode="homeschool", school_id=None, district_id=None,
                         district_name=None),
        assignments=[row],
        teacher_relationships=[{"teacher_user_id": "teach-1", "status": "ACCEPTED"}],
    )
    ctx = _resolve(accepted)
    assert ctx["curriculumSource"] == SRC_TEACHER_PLAN
    assert ctx["sourceStatus"] == "published"

    revoked = FakeDB(
        learner=_learner(schooling_mode="homeschool", school_id=None, district_id=None,
                         district_name=None),
        assignments=[row],
        teacher_relationships=[{"teacher_user_id": "teach-1", "status": "REVOKED"}],
    )
    ctx = _resolve(revoked)
    assert ctx["curriculumSource"] != SRC_TEACHER_PLAN


def test_published_plan_parity_across_entry_modes():
    """F12-5 cross-entry-point parity: the identical LEARNER-scope published
    plan yields the same plan tier + provenance for in_school, homeschool and
    hybrid-home resolution — only the delivery mode differs by design."""
    row = _parent_plan()
    contexts = {}
    for mode, extra in (
        ("in_school", {}),
        ("homeschool", {"school_id": None, "district_id": None, "district_name": None}),
        ("hybrid", {"subject_source_policies": {"math": "home"}}),
    ):
        db = FakeDB(
            learner=_learner(schooling_mode=mode, **extra),
            plan=_plan() if mode == "in_school" else None,
            current_week=_week() if mode == "in_school" else None,
            assignments=[row],
        )
        contexts[mode] = _resolve(db)
    for mode, ctx in contexts.items():
        assert ctx["curriculumSource"] == SRC_TEACHER_PLAN, mode
        assert ctx["sourceStatus"] == "published", mode
        assert ctx["curriculumVersionId"] == "ver-home", mode
        assert ctx["provenance"]["assignmentId"] == "asg-home", mode
    assert contexts["homeschool"]["deliveryMode"] == DM_HOMESCHOOL_ADAPTIVE
    assert contexts["hybrid"]["deliveryMode"] == DM_HYBRID_HOME
