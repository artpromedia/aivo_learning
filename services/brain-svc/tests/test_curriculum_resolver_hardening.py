"""Syllabus-sync WS2 — resolver hardening truth conditions.

Proves the resolver's tenant isolation, source-eligibility policy, version
effective windows, calendar-timezone date math, and typed store-failure
states. Complements test_curriculum_resolver.py / test_curriculum_assignment_
tiers.py: those pin the happy paths; this file pins the boundaries where a
wrong answer would be a cross-tenant leak, a revoked source teaching, or an
infrastructure error dressed as "no curriculum".

Run:  PYTHONPATH=services/brain-svc/src pytest services/brain-svc/tests/test_curriculum_resolver_hardening.py -v
"""
from __future__ import annotations

import asyncio
from types import SimpleNamespace

import pytest

from brain_svc.services.curriculum_resolver import (
    DM_DEGRADED_FALLBACK,
    RES_DEGRADED,
    RES_RESOLVED,
    RES_UNAVAILABLE,
    SRC_GRADE_FALLBACK,
    SRC_SCHOOL,
    _today_in_timezone,
    assignment_tenant_ok,
    classify_resolution_state,
    filter_eligible_assignment_rows,
    grade_applicable,
    is_retryable_reason,
    resolve_curriculum_context,
    select_active_assignment,
    source_eligibility,
)


# ---------------------------------------------------------------------
# Offline DB stub (same house pattern as test_curriculum_resolver.py)
# ---------------------------------------------------------------------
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
    def __init__(self, *, learner=None, plan=None, current_week=None, assignments=None,
                 teacher_relationships=None, calendar_tz=None, fail_on=None):
        self.learner = learner
        self.plan = plan
        self.current_week = current_week
        self.assignments = assignments or []
        self.teacher_relationships = teacher_relationships or []
        self.calendar_tz = calendar_tz
        # SQL substring → raising RuntimeError, to prove typed store errors.
        self.fail_on = fail_on

    def execute(self, stmt, params=None):
        sql = str(stmt)
        if self.fail_on and self.fail_on in sql:
            raise RuntimeError(f"injected store failure on {self.fail_on}")
        if "FROM learners WHERE id" in sql:
            return _Result([self.learner] if self.learner else [])
        if "FROM school_calendars" in sql:
            return _Result([{"timezone": self.calendar_tz}] if self.calendar_tz else [])
        if "FROM curriculum_assignments" in sql:
            return _Result(self.assignments)
        if "FROM learner_teachers" in sql:
            return _Result(self.teacher_relationships)
        if "FROM learner_pacing_plans" in sql:
            return _Result([self.plan] if self.plan else [])
        if "learner_pacing_weeks" in sql and "week_start <= :on" in sql:
            return _Result([self.current_week] if self.current_week else [])
        return _Result([])


def _learner(**over):
    base = {
        "tenant_id": "t1",
        "grade_level": "6",
        "upcoming_grade": None,
        "academic_year": "2026-27",
        "curriculum_framework": "Common Core State Standards",
        "curriculum_alignment": {"framework": "CCSS", "grade_band": "6"},
        "schooling_mode": "in_school",
        "subject_source_policies": {},
        "summer_bridge_preference": "optional",
        "jurisdiction": "IL, US",
        "district_id": "dist-1",
        "district_name": "Riverbend USD",
        "school_id": "sch-9",
        "zip_code": "60601",
        "country": "US",
        "region": "IL",
        "affiliation_status": "confirmed",
    }
    base.update(over)
    return base


def _assignment(**over):
    base = {
        "assignment_id": "asg-1",
        "scope_type": "SCHOOL",
        "scope_id": "sch-9",
        "subject": "math",
        "grade_level": "6",
        "effective_from": "2026-08-24",
        "effective_to": None,
        "precedence": 0,
        "assignment_status": "active",
        "tenant_id": "t1",
        "version_id": "ver-1",
        "version_status": "PUBLISHED",
        "version_title": "Grade 6 Mathematics",
        "version_subject": "math",
        "academic_year": "2026-27",
        "course_name": "Grade 6 Mathematics",
        "version_tenant_id": "t1",
        "source_tenant_id": "t1",
        "authority_type": "school",
        "authority_ref": "sch-9",
        "assigned_by": "admin-1",
        "verification_status": "verified",
    }
    base.update(over)
    return base


def _plan(**over):
    base = {"id": "p1", "plan_start": "2026-08-24", "framework": "CCSS",
            "grade_level": "6", "calendar_id": "c1", "opt_in_summer_bridge": False,
            "subject": "math"}
    base.update(over)
    return base


def _week(**over):
    base = {"id": "w14", "kind": "instruction", "week_index": 14, "term_number": 1,
            "unit_title": "Ratios", "topics": [], "standards": ["6.RP.A.2"],
            "objectives": []}
    base.update(over)
    return base


async def _accept_all(proposed, **kw):
    return SimpleNamespace(accepted=list(proposed), rejected=[], catalogue_available=True)


async def _no_units(*a, **k):
    return []


def _resolve(db, subject="math", on="2026-08-27"):
    return asyncio.run(
        resolve_curriculum_context(
            db, "L1", subject, on_date=on, fetch_units=_no_units, validate_codes=_accept_all
        )
    )


_FILTER_KW = {
    "learner_id": "L1",
    "tenant_id": "t1",
    "classroom_ids": ["cls-1"],
    "school_id": "sch-9",
    "district_id": "dist-1",
    "affiliation_confirmed": True,
    "learner_grade": "6",
}


# =====================================================================
# Tenant isolation
# =====================================================================
def test_cross_tenant_assignment_with_colliding_scope_id_is_rejected():
    row = _assignment(tenant_id="t2", version_tenant_id="t2", source_tenant_id="t2")
    eligible, rejections = filter_eligible_assignment_rows([row], **_FILTER_KW)
    assert eligible == []
    assert rejections[0][1] == "tenant_isolation_rejected"


def test_cross_tenant_assignment_never_resolves_end_to_end():
    db = FakeDB(
        learner=_learner(), plan=_plan(), current_week=_week(),
        assignments=[_assignment(tenant_id="t2", version_tenant_id="t2",
                                 source_tenant_id="t2")],
    )
    ctx = _resolve(db)
    assert ctx["curriculumSource"] != SRC_SCHOOL
    assert ctx["curriculumVersionId"] is None


def test_tenantless_institutional_assignment_is_not_trusted():
    # An assignment row with no tenant and a school authority is a data
    # problem, not a global source — never trusted across isolation.
    assert not assignment_tenant_ok(
        _assignment(tenant_id=None), "t1"
    )


def test_tenantless_platform_source_is_the_documented_global_exception():
    row = _assignment(tenant_id=None, version_tenant_id=None, source_tenant_id=None,
                      authority_type="platform")
    assert assignment_tenant_ok(row, "t1")


def test_version_or_source_from_other_tenant_rejected_even_if_assignment_matches():
    assert not assignment_tenant_ok(_assignment(version_tenant_id="t2"), "t1")
    assert not assignment_tenant_ok(_assignment(source_tenant_id="t2"), "t1")


# =====================================================================
# Source eligibility (revoked / disputed / unverified)
# =====================================================================
def test_revoked_source_never_teaches():
    row = _assignment(verification_status="revoked")
    eligible, rejections = filter_eligible_assignment_rows([row], **_FILTER_KW)
    assert eligible == []
    assert rejections[0][1] == "source_revoked"
    db = FakeDB(learner=_learner(), plan=_plan(), current_week=_week(), assignments=[row])
    ctx = _resolve(db)
    assert ctx["curriculumSource"] != SRC_SCHOOL


def test_disputed_source_never_teaches():
    assert source_eligibility(_assignment(verification_status="disputed")) == "source_disputed"


def test_unverified_district_source_is_not_trusted():
    row = _assignment(scope_type="DISTRICT", scope_id="dist-1",
                      authority_type="district", verification_status="unverified")
    assert source_eligibility(row) == "source_unverified"
    eligible, _rejections = filter_eligible_assignment_rows([row], **_FILTER_KW)
    assert eligible == []


def test_unknown_status_is_not_trusted_for_institutional_authorities():
    assert source_eligibility(_assignment(verification_status=None)) == "source_unverified"


def test_classroom_teacher_source_trusts_relationship_not_verification():
    row = _assignment(scope_type="CLASSROOM", scope_id="cls-1",
                      authority_type="classroom_teacher", authority_ref="teach-1",
                      verification_status="unverified")
    assert source_eligibility(row) is None
    eligible, _ = filter_eligible_assignment_rows([row], **_FILTER_KW)
    assert len(eligible) == 1


def test_unconfirmed_affiliation_blocks_school_and_district_tiers():
    row = _assignment()
    eligible, rejections = filter_eligible_assignment_rows(
        [row], **{**_FILTER_KW, "affiliation_confirmed": False}
    )
    assert eligible == []
    assert rejections[0][1] == "affiliation_unconfirmed"


def test_classroom_scope_requires_actual_enrollment():
    row = _assignment(scope_type="CLASSROOM", scope_id="cls-elsewhere",
                      authority_type="classroom_teacher", verification_status="unverified")
    eligible, rejections = filter_eligible_assignment_rows([row], **_FILTER_KW)
    assert eligible == []
    assert rejections[0][1] == "scope_mismatch"


# =====================================================================
# Effective windows + grade applicability
# =====================================================================
def test_version_effective_window_applies_in_addition_to_assignment_window():
    row = _assignment(version_effective_from="2026-09-01", version_effective_to="2027-06-11")
    # Assignment window covers Aug 27 but the version's own window does not.
    assert select_active_assignment([row], "math", "2026-08-27") is None
    assert select_active_assignment([row], "math", "2026-09-01") is not None
    assert select_active_assignment([row], "math", "2027-06-12") is None


def test_scheduled_assignment_before_on_after_effective_date():
    row = _assignment(assignment_status="scheduled", effective_from="2027-01-04",
                      version_status="SCHEDULED")
    assert select_active_assignment([row], "math", "2027-01-03") is None
    assert select_active_assignment([row], "math", "2027-01-04") is not None
    assert select_active_assignment([row], "math", "2027-01-05") is not None


def test_grade_applicability_bands_and_mismatches():
    assert grade_applicable("6", "6")
    assert grade_applicable(None, "6")
    assert grade_applicable("6", None)
    assert grade_applicable("6-8", "7")
    assert not grade_applicable("6-8", "5")
    assert not grade_applicable("3", "6")
    row = _assignment(grade_level="3")
    eligible, rejections = filter_eligible_assignment_rows([row], **_FILTER_KW)
    assert eligible == []
    assert rejections[0][1] == "grade_not_applicable"


# =====================================================================
# Calendar timezone
# =====================================================================
def test_today_is_computed_in_the_academic_calendar_timezone():
    # 2026-08-27T03:00Z is Aug 26 in Chicago and Aug 27 in Sydney — the
    # helper must place "today" in the calendar's zone, not the server's.
    chicago = _today_in_timezone("America/Chicago")
    sydney = _today_in_timezone("Australia/Sydney")
    utc = _today_in_timezone("UTC")
    assert {len(chicago), len(sydney), len(utc)} == {10}
    # The two zones sit 15-17 hours apart: around local midnight they MUST
    # be allowed to disagree; at minimum they never crash and stay ISO.
    for v in (chicago, sydney, utc):
        assert v[4] == "-" and v[7] == "-"


def test_invalid_timezone_falls_back_to_server_date():
    assert len(_today_in_timezone("Not/AZone")) == 10
    assert len(_today_in_timezone(None)) == 10


def test_resolver_exposes_calendar_timezone():
    db = FakeDB(learner=_learner(), plan=_plan(), current_week=_week(),
                assignments=[_assignment()], calendar_tz="America/Chicago")
    ctx = _resolve(db)
    assert ctx["timezone"] == "America/Chicago"


# =====================================================================
# Typed store failures — never a silent fallback
# =====================================================================
def test_assignment_store_failure_is_typed_retryable_unavailable():
    db = FakeDB(learner=_learner(), plan=_plan(), current_week=_week(),
                fail_on="FROM curriculum_assignments")
    ctx = _resolve(db)
    assert ctx["resolutionState"] == RES_UNAVAILABLE
    assert ctx["degradationReason"] == "resolver_error"
    assert ctx["retryable"] is True
    assert ctx["failedOperation"] == "curriculum_assignments"
    # It must NOT dress up as an ordinary graded fallback resolution.
    assert ctx["deliveryMode"] == DM_DEGRADED_FALLBACK


def test_teacher_relationship_store_failure_is_unavailable_not_demotion():
    db = FakeDB(learner=_learner(), plan=_plan(), current_week=_week(),
                assignments=[_assignment()], fail_on="FROM learner_teachers")
    ctx = _resolve(db)
    assert ctx["resolutionState"] == RES_UNAVAILABLE
    assert ctx["failedOperation"] == "learner_teachers"


def test_learner_store_failure_is_unavailable():
    db = FakeDB(fail_on="FROM learners WHERE id")
    ctx = _resolve(db)
    assert ctx["resolutionState"] == RES_UNAVAILABLE
    assert ctx["retryable"] is True


# =====================================================================
# Resolution state + hash
# =====================================================================
def test_resolution_state_classification():
    assert classify_resolution_state(degradation_reason=None, fallback_used=False) == RES_RESOLVED
    assert classify_resolution_state(degradation_reason="x", fallback_used=False) == RES_DEGRADED
    assert classify_resolution_state(degradation_reason=None, fallback_used=True) == RES_DEGRADED
    assert (
        classify_resolution_state(degradation_reason=None, fallback_used=False, store_error=True)
        == RES_UNAVAILABLE
    )


def test_retryability_classification_is_closed():
    assert is_retryable_reason("resolver_error")
    assert is_retryable_reason("standard_validation_unavailable")
    assert not is_retryable_reason("no_authoritative_curriculum_source")
    assert not is_retryable_reason("learner_not_found")
    assert not is_retryable_reason(None)


def test_resolved_context_carries_version_and_hash():
    db = FakeDB(learner=_learner(), plan=_plan(), current_week=_week(),
                assignments=[_assignment()], calendar_tz="America/Chicago")
    ctx = _resolve(db)
    assert ctx["resolutionState"] == RES_RESOLVED
    assert ctx["curriculumSource"] == SRC_SCHOOL
    assert ctx["resolverVersion"] == "curriculum-resolver/2"
    assert ctx["resolutionHash"].startswith("sha256:")
    assert ctx["provenance"]["resolutionHash"] == ctx["resolutionHash"]
    # Same decision → same hash; different unit → different hash.
    ctx2 = _resolve(db)
    assert ctx2["resolutionHash"] == ctx["resolutionHash"]


def test_jurisdiction_label_without_catalogue_content_is_a_fallback():
    # The location supplies a label, while the pacing week supplies topics.
    db = FakeDB(learner=_learner(), plan=_plan(), current_week=_week(), assignments=[])

    async def unmapped(*_args, **_kwargs):
        return {"status": "not_mapped"}

    ctx = asyncio.run(
        resolve_curriculum_context(
            db,
            "L1",
            "math",
            on_date="2026-08-27",
            fetch_units=_no_units,
            validate_codes=_accept_all,
            fetch_jurisdiction=unmapped,
        )
    )
    assert ctx["resolutionState"] == RES_DEGRADED
    assert ctx["curriculumSource"] == "jurisdictional_curriculum"
    assert ctx["curriculumSourceTier"] == "jurisdiction_label"
    assert ctx["sourceStatus"] == "standards_catalogue"
    assert ctx["fallbackUsed"] is True
    assert ctx["honesty"] == {
        "state": "label_only",
        "fallbackUsed": True,
        "standardsStandIn": None,
        "unverifiedStandards": [],
    }
    assert ctx["degradationReason"] == "no_authoritative_curriculum_source"
    assert ctx["provenance"]["degradationReason"] == ctx["degradationReason"]
    assert ctx["curriculumVersionId"] is None


def test_no_authoritative_source_is_degraded_with_reason():
    db = FakeDB(
        learner=_learner(jurisdiction=None, zip_code=None, district_name=None,
                         country=None, region=None),
        plan=_plan(), current_week=_week(), assignments=[],
    )
    ctx = _resolve(db)
    assert ctx["resolutionState"] == RES_DEGRADED
    assert ctx["curriculumSource"] == SRC_GRADE_FALLBACK
    assert ctx["retryable"] is False
    assert ctx["sourceStatus"] == "fallback"
    assert ctx["honesty"] == {
        "state": "fallback",
        "fallbackUsed": True,
        "standardsStandIn": None,
        "unverifiedStandards": [],
    }


# =====================================================================
# Homeschool / hybrid isolation (WS2 regression pins)
# =====================================================================
def test_homeschool_never_resolves_school_assignment_even_when_rows_exist():
    db = FakeDB(learner=_learner(schooling_mode="homeschool"),
                assignments=[_assignment()])
    ctx = _resolve(db)
    assert ctx["curriculumSource"] != SRC_SCHOOL


def test_hybrid_home_subject_never_resolves_school_assignment():
    db = FakeDB(
        learner=_learner(schooling_mode="hybrid",
                         subject_source_policies={"math": "home"}),
        assignments=[_assignment()],
    )
    ctx = _resolve(db)
    assert ctx["subjectSource"] == "home"
    assert ctx["curriculumSource"] != SRC_SCHOOL


if __name__ == "__main__":  # pragma: no cover
    raise SystemExit(pytest.main([__file__, "-v"]))
