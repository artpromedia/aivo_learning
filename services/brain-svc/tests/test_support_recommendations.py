"""Support reviews keep separately measured subjects and governed plan versions."""
import json
import os
import uuid
from datetime import date

import pytest
from sqlalchemy import create_engine, text
from sqlalchemy.orm import Session

from brain_svc.services.recommendation_generator import (
    _canonical_accommodations,
    _last_session_recheck,
    _short_recheck_reason,
    collect_support_review_candidates,
)


def test_short_recheck_excludes_weekends_and_school_breaks():
    calendar = {
        "terms": [{"start_date": "2026-01-01", "end_date": "2026-06-30"}],
        "breaks": [{"kind": "holiday", "start_date": "2026-01-19", "end_date": "2026-01-19"}],
    }
    assert _short_recheck_reason(calendar, date(2026, 1, 5), date(2026, 2, 5)) is None
    assert _short_recheck_reason(calendar, date(2026, 1, 5), date(2026, 2, 6)) == "after_21_school_days"
    assert _short_recheck_reason({}, date(2025, 1, 5), date(2026, 2, 6)) is None


def test_short_recheck_triggers_after_summer_even_with_no_missed_school_days():
    calendar = {"breaks": [{"kind": "summer", "start_date": "2026-06-10", "end_date": "2026-08-20"}]}
    assert _short_recheck_reason(calendar, date(2026, 6, 9), date(2026, 8, 20)) is None
    assert _short_recheck_reason(calendar, date(2026, 6, 9), date(2026, 8, 21)) == "after_summer_break"
    assert _short_recheck_reason(calendar, date(2026, 8, 5), date(2026, 8, 21)) is None


@pytest.mark.skipif(not os.getenv("AIVO_TEST_DATABASE_URL"), reason="requires migrated Postgres")
def test_canonical_versions_and_subject_qualified_evidence():
    tenant, parent, learner, school, iep, iep_prior, iep_scheduled, section_504, version_504 = (
        str(uuid.uuid4()) for _ in range(9)
    )
    scope = {
        "tid": tenant, "parent": parent, "lid": learner, "school": school,
        "iep": iep, "prior": iep_prior, "scheduled": iep_scheduled,
        "plan_504": section_504, "v504": version_504,
    }
    profile = {
        "version": 1, "learnerId": learner, "academic": {}, "access": {},
        "healthSafety": {"seizurePlanOnFile": False, "checkWhenUnresponsive": False},
    }
    engine = create_engine(os.environ["AIVO_TEST_DATABASE_URL"].replace("postgres://", "postgresql://", 1))
    try:
        with Session(engine) as db:
            db.execute(text("INSERT INTO tenants (id, name, type) VALUES (:tid, 'CX5 Fixture', 'B2C_FAMILY')"), scope)
            db.execute(text("INSERT INTO users (id, name, email, role) VALUES (:parent, 'Fixture Parent', :email, 'PARENT')"),
                       {**scope, "email": f"{parent}@test.local"})
            db.execute(text("""
                INSERT INTO learners (id, tenant_id, user_id, parent_id, name, support_profile,
                                      support_profile_version, support_profile_updated_at)
                VALUES (:lid, :tid, :parent, :parent, 'Support Fixture', CAST(:profile AS jsonb),
                        1, TIMESTAMPTZ '2026-01-01')
            """), {**scope, "profile": json.dumps(profile)})
            db.execute(text("""
                INSERT INTO sped_iep_plans (id, tenant_id, district_id, school_id, learner_id, plan_type, lifecycle_state)
                VALUES (:iep, :tid, :tid, :school, :lid, 'iep', 'active'),
                       (:plan_504, :tid, :tid, :school, :lid, 'section_504', 'active')
            """), scope)
            db.execute(text("""
                INSERT INTO sped_iep_versions (id, tenant_id, district_id, school_id, learner_id, plan_id,
                                               version_number, state, content_hash, reason, effective_start, activated_at)
                VALUES (:prior, :tid, :tid, :school, :lid, :iep, 1, 'superseded', 'fixture', 'initial',
                        DATE '2026-01-01', TIMESTAMPTZ '2025-12-01'),
                       (:scheduled, :tid, :tid, :school, :lid, :iep, 2, 'active', 'fixture', 'amendment',
                        DATE '2026-12-20', TIMESTAMPTZ '2026-12-01'),
                       (:v504, :tid, :tid, :school, :lid, :plan_504, 1, 'active', 'fixture', 'initial',
                        DATE '2026-01-01', TIMESTAMPTZ '2025-12-02')
            """), scope)
            db.execute(text("""
                INSERT INTO sped_accommodations (tenant_id, district_id, school_id, learner_id, plan_id, version_id, name, description)
                VALUES (:tid, :tid, :school, :lid, :iep, :prior, 'captions', 'Fixture'),
                       (:tid, :tid, :school, :lid, :iep, :scheduled, 'audio_description', 'Fixture'),
                       (:tid, :tid, :school, :lid, :plan_504, :v504, 'breaks', 'Fixture')
            """), scope)
            db.execute(text("""
                INSERT INTO learner_support_evidence (tenant_id, learner_id, axis, field, value, source, reporter_role, recorded_at)
                VALUES (:tid, :lid, 'access', 'confirmBeforeSubmit', 'true', 'care_team', 'teacher', TIMESTAMPTZ '2026-12-01'),
                       (:tid, :lid, 'academic', 'math', '{"currentInstructionalLevel":"4"}', 'baseline', 'teacher', TIMESTAMPTZ '2026-12-01'),
                       (:tid, :lid, 'academic', 'reading', '{"currentInstructionalLevel":"5"}', 'session', 'teacher', TIMESTAMPTZ '2026-12-01')
            """), scope)

            def names(day: date) -> list[str]:
                return [row["name"] for row in _canonical_accommodations(db, learner, tenant, day)]

            assert names(date(2026, 12, 6)) == ["captions", "breaks"]
            assert names(date(2026, 12, 20)) == ["audio_description", "breaks"]
            candidates = collect_support_review_candidates(db, learner, tenant)
            assert candidates["profileRevision"] == 1
            assert [(item["axis"], item.get("subject")) for item in candidates["changes"]] == [
                ("academic", "math"), ("access", None),
            ]
            assert {item["planType"] for item in candidates["activePlanAccommodations"]} == {"iep", "section_504"}
            assert all("name" not in item for item in candidates["activePlanAccommodations"])
            assert collect_support_review_candidates(db, learner, str(uuid.uuid4())) is None

            calendar_id = db.execute(text("""
                INSERT INTO school_calendars (tenant_id, learner_id, scope_type, scope_id)
                VALUES (:tid, :lid, 'LEARNER', :lid) RETURNING id
            """), scope).scalar_one()
            db.execute(text("""
                INSERT INTO school_calendar_terms (calendar_id, term_number, start_date, end_date)
                VALUES (:calendar, 1, DATE '2026-01-01', DATE '2026-06-30')
            """), {"calendar": calendar_id})
            db.execute(text("""
                INSERT INTO lesson_sessions (tenant_id, learner_id, tutor_sku, subject, status, completed_at)
                VALUES (:tid, :lid, 'math', 'math', 'COMPLETED', TIMESTAMP '2026-01-05 16:00'),
                       (:tid, :lid, 'math', 'math', 'COMPLETED', TIMESTAMP '2026-02-06 16:00')
            """), scope)
            assert _last_session_recheck(db, learner, tenant, date(2026, 2, 6)) == {
                "reason": "after_21_school_days", "lastSessionAt": "2026-01-05T16:00:00",
            }
            assert _last_session_recheck(db, learner, tenant, date(2026, 2, 7)) is None
    finally:
        engine.dispose()
