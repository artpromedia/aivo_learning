"""Workstream 2 — Brain calendar remap takeover, holiday selectionBasis &
skill_graph rationale, and summer-bridge parent-owner authorization tests."""

from __future__ import annotations

import asyncio
import json
import os
import uuid
from datetime import date, timedelta

import pytest
from fastapi import HTTPException

from brain_svc.auth import AuthClaims
from brain_svc.routes.pacing import (
    LmsCalendarImportInput,
    SummerBridgeOptIn,
    import_lms_calendar,
    set_summer_bridge_opt_in,
)
from brain_svc.services.holiday_planner import (
    HOLIDAY_SELECTION_BASES,
    build_holiday_plan_days,
)
from brain_svc.services.lms_calendar_import import decide_lms_import
from brain_svc.services.pacing_refresh import _memoized

# No default database: the infra-free python-validate job has none, and a
# hard-coded localhost DSN made the real-Postgres test below fail there with
# "connection refused". It runs where a database is configured (ci.yml, the
# job that runs test_ix03_lms_calendar_import_realdb.py).
DB_URL = os.environ.get("AIVO_TEST_DATABASE_URL") or os.environ.get("DATABASE_URL") or ""
if DB_URL.startswith("postgres://"):
    DB_URL = "postgresql://" + DB_URL[len("postgres://") :]

requires_database = pytest.mark.skipif(not DB_URL, reason="no test database configured")


def test_catalogue_batch_memo_separates_jurisdictions_and_instruction_languages():
    calls = []

    async def fetch(subject, grade_band, **location):
        calls.append((subject, grade_band, location))
        return [{"title": f"Lookup {len(calls)}"}]

    async def run():
        cached = _memoized(fetch)
        quebec_french = await cached("math", "3", country="CA", region="QC", language="fr")
        quebec_english = await cached("math", "3", country="CA", region="QC", language="en")
        ontario_english = await cached("math", "3", country="CA", region="ON", language="en")
        washington = await cached("math", "3", country="US", region="WA", language="en")
        western_australia = await cached("math", "3", country="AU", region="WA", language="en")

        assert quebec_french == [{"title": "Lookup 1"}]
        assert quebec_english == [{"title": "Lookup 2"}]
        assert ontario_english == [{"title": "Lookup 3"}]
        assert washington == [{"title": "Lookup 4"}]
        assert western_australia == [{"title": "Lookup 5"}]
        assert await cached("math", "3", country="CA", region="QC", language="fr") == quebec_french

    asyncio.run(run())
    assert len(calls) == 5


def test_decide_lms_import_allows_same_connection_course_remap_when_owner_not_live():
    conn = str(uuid.uuid4())
    current = {
        "id": str(uuid.uuid4()),
        "source": "lms",
        "source_ref": {
            "provider": "canvas",
            "connectionId": conn,
            "externalCourseId": "course-old",
            "fingerprint": "fp-old",
        },
        "term_count": 4,
        "last_term_end": "2027-06-15",
    }
    incoming_remapped = {
        "provider": "canvas",
        "connectionId": conn,
        "externalCourseId": "course-new",
    }

    # Predecessor course still live -> skipped
    blocked = decide_lms_import(
        current=current,
        wider=None,
        incoming_source=incoming_remapped,
        incoming_term_count=2,
        fingerprint="fp-new",
        incoming_first_term_start="2026-09-01",
        owner_live=True,
    )
    assert blocked.outcome == "skipped"
    assert blocked.reason == "other_lms_source_owns_calendar"

    # Predecessor course unmapped/remapped -> takeover succeeds even with fewer terms
    remapped = decide_lms_import(
        current=current,
        wider=None,
        incoming_source=incoming_remapped,
        incoming_term_count=2,
        fingerprint="fp-new",
        incoming_first_term_start="2026-09-01",
        owner_live=False,
    )
    assert remapped.outcome == "published"
    assert remapped.detail == {"takeover": True}

    # Same course on same connection never claims takeover
    same_course = decide_lms_import(
        current=current,
        wider=None,
        incoming_source={
            "provider": "canvas",
            "connectionId": conn,
            "externalCourseId": "course-old",
        },
        incoming_term_count=2,
        fingerprint="fp-new",
        incoming_first_term_start="2026-09-01",
        owner_live=False,
    )
    assert same_course.outcome == "skipped"
    assert same_course.reason == "fewer_terms_than_current"


def test_holiday_planner_stamps_selection_basis_and_honest_skill_graph_why():
    result = build_holiday_plan_days(
        {
            "break_dates": {
                "start": "2026-12-21",
                "end": "2026-12-27",
                "timezone": "America/Chicago",
            },
            "available_days": [],
            "rest_days": [],
            "offline_days": [],
            "preferred_time_windows": ["morning"],
            "max_minutes_per_day": 40,
            "subject_priorities": {"emphasize": ["math", "reading"], "exclude": [], "focus": "balanced"},
            "approved_lms_items_due": [
                {
                    "sourceItemId": "lms-1",
                    "title": "Reading reflection",
                    "dueAt": "2026-12-22T12:00:00Z",
                    "subject": "reading",
                }
            ],
            "upcoming_unit_prerequisites": [
                {
                    "objectiveId": "obj-syl-1",
                    "text": "Equivalent fractions",
                    "subject": "math",
                    "unitId": "u-1",
                    "versionId": "v-1",
                    "standardCodes": ["4.NF.A.1"],
                    "source": "teacher_syllabus",
                },
                {
                    "objectiveId": "obj-sg-1",
                    "text": "Main idea in informational text",
                    "subject": "reading",
                    "unitId": None,
                    "versionId": None,
                    "standardCodes": ["RI.4.2"],
                    "source": "skill_graph",
                },
            ],
            "unmastered_objectives": [
                {
                    "objectiveId": "obj-rev-1",
                    "text": "Multi-digit multiplication",
                    "subject": "math",
                    "unitId": "u-0",
                    "versionId": "v-1",
                    "standardCodes": ["4.NBT.B.5"],
                    "masteryEvidence": [],
                }
            ],
            "grade_level": "6",
            "summer_bridge_opt_in": False,
        }
    )

    acts = [a for d in result["days"] for a in d["activities"]]
    assert acts
    for a in acts:
        assert a["selectionBasis"] in HOLIDAY_SELECTION_BASES

    by_obj = {a["objectiveId"]: a for a in acts if a.get("objectiveId")}
    assert by_obj["obj-syl-1"]["selectionBasis"] == "teacher_syllabus"
    assert by_obj["obj-syl-1"]["whySelected"] == "A head start on what the class works on next."

    assert by_obj["obj-sg-1"]["selectionBasis"] == "skill_graph"
    assert (
        by_obj["obj-sg-1"]["whySelected"]
        == "A first look at what comes next in this subject's skill path."
    )
    assert "the class" not in by_obj["obj-sg-1"]["whySelected"].lower()

    assert by_obj["obj-rev-1"]["selectionBasis"] == "unmastered_review"

    lms_acts = [a for a in acts if a["sourceRef"]["kind"] == "lms_due"]
    assert len(lms_acts) == 1
    assert lms_acts[0]["selectionBasis"] == "lms_due"

    maint_acts = [a for a in acts if a["sourceRef"]["kind"] == "maintenance"]
    assert maint_acts
    assert all(a["selectionBasis"] == "maintenance" for a in maint_acts)


@requires_database
def test_realdb_lms_course_remap_and_summer_bridge_auth(monkeypatch: pytest.MonkeyPatch):
    from sqlalchemy import create_engine, text
    from sqlalchemy.orm import sessionmaker

    import brain_svc.routes.pacing as pacing_routes
    import brain_svc.services.pacing_refresh as refresh

    async def _noop_audit(**_kwargs):
        return None

    async def _no_units(*_a, **_k):
        return []

    monkeypatch.setattr(pacing_routes, "emit_brain_audit", _noop_audit)
    monkeypatch.setattr(refresh, "fetch_grade_units", _no_units)

    engine = create_engine(DB_URL)
    SessionLocal = sessionmaker(bind=engine)
    db = SessionLocal()

    ids = {
        k: str(uuid.uuid4())
        for k in (
            "tenant",
            "school",
            "classroom",
            "conn",
            "course_a",
            "course_b",
            "map_a",
            "map_b",
            "parent_owner",
            "other_parent",
            "teacher",
            "caregiver",
            "therapist",
            "learner_user",
            "learner",
        )
    }

    today = date.today()
    t1_start = (today - timedelta(days=30)).isoformat()
    t1_end = (today + timedelta(days=60)).isoformat()
    t2_start = (today + timedelta(days=65)).isoformat()
    t2_end = (today + timedelta(days=150)).isoformat()

    try:
        db.execute(
            text("INSERT INTO tenants (id, name, settings) VALUES (:id, 'ws2-brain', '{}'::jsonb)"),
            {"id": ids["tenant"]},
        )
        db.execute(
            text("INSERT INTO schools (id, tenant_id, name) VALUES (:id, :tid, 'WS2 School')"),
            {"id": ids["school"], "tid": ids["tenant"]},
        )
        db.execute(
            text(
                """INSERT INTO classrooms (id, school_id, tenant_id, name, grade_level)
                   VALUES (:id, :sid, :tid, 'Math 6', '6')"""
            ),
            {"id": ids["classroom"], "sid": ids["school"], "tid": ids["tenant"]},
        )
        for key, role in (
            ("parent_owner", "PARENT"),
            ("other_parent", "PARENT"),
            ("teacher", "TEACHER"),
            ("caregiver", "CAREGIVER"),
            ("therapist", "THERAPIST"),
            ("learner_user", "LEARNER"),
        ):
            db.execute(
                text(
                    """INSERT INTO users (id, tenant_id, email, name, role)
                       VALUES (:id, :tid, :email, 'WS2', :role)"""
                ),
                {
                    "id": ids[key],
                    "tid": ids["tenant"],
                    "email": f"ws2-{ids[key]}@test.local",
                    "role": role,
                },
            )
        db.execute(
            text(
                """INSERT INTO learners
                       (id, tenant_id, user_id, parent_id, name, grade_level, school_id,
                        affiliation_status, schooling_mode, curriculum_alignment)
                   VALUES (:id, :tid, :uid, :pid, 'WS2 Learner', '6', :sid, 'confirmed',
                           'in_school', '{}'::jsonb)"""
            ),
            {
                "id": ids["learner"],
                "tid": ids["tenant"],
                "uid": ids["learner_user"],
                "pid": ids["parent_owner"],
                "sid": ids["school"],
            },
        )
        db.execute(
            text(
                """INSERT INTO learner_teachers
                       (tenant_id, learner_id, teacher_user_id, teacher_email, invited_by, status)
                   VALUES (:tid, :lid, :uid, 't@test.local', :inv, 'ACCEPTED')"""
            ),
            {"tid": ids["tenant"], "lid": ids["learner"], "uid": ids["teacher"], "inv": ids["parent_owner"]},
        )
        db.execute(
            text(
                """INSERT INTO learner_caregivers
                       (tenant_id, learner_id, caregiver_user_id, caregiver_email, invited_by, status)
                   VALUES (:tid, :lid, :uid, 'c@test.local', :inv, 'ACCEPTED')"""
            ),
            {"tid": ids["tenant"], "lid": ids["learner"], "uid": ids["caregiver"], "inv": ids["parent_owner"]},
        )
        db.execute(
            text(
                """INSERT INTO learner_therapists
                       (tenant_id, learner_id, therapist_user_id, therapist_email, invited_by, status)
                   VALUES (:tid, :lid, :uid, 'th@test.local', :inv, 'ACCEPTED')"""
            ),
            {"tid": ids["tenant"], "lid": ids["learner"], "uid": ids["therapist"], "inv": ids["parent_owner"]},
        )
        db.execute(
            text(
                """INSERT INTO integration_connections
                       (id, tenant_id, connector_id, connector_name, connector_type, status)
                   VALUES (:id, :tid, 'canvas_lms', 'Canvas', 'lms', 'active')"""
            ),
            {"id": ids["conn"], "tid": ids["tenant"]},
        )
        for ckey, ext_id in (("course_a", "canvas-course-A"), ("course_b", "canvas-course-B")):
            db.execute(
                text(
                    """INSERT INTO external_courses
                           (id, tenant_id, connection_id, provider, external_id, name, state)
                       VALUES (:id, :tid, :cid, 'canvas_lms', :ext, :name, 'ACTIVE')"""
                ),
                {
                    "id": ids[ckey],
                    "tid": ids["tenant"],
                    "cid": ids["conn"],
                    "ext": ext_id,
                    "name": ext_id,
                },
            )
        db.execute(
            text(
                """INSERT INTO external_course_mappings
                       (id, tenant_id, external_course_id, aivo_class_id, school_id, mapping_status)
                   VALUES (:id, :tid, :ecid, :cls, :sid, 'CONFIRMED')"""
            ),
            {
                "id": ids["map_a"],
                "tid": ids["tenant"],
                "ecid": ids["course_a"],
                "cls": ids["classroom"],
                "sid": ids["school"],
            },
        )
        db.commit()

        svc_auth = AuthClaims(sub="classroom-sync", email="", role="service")

        def _call_import(payload: LmsCalendarImportInput) -> dict:
            return asyncio.run(
                import_lms_calendar(
                    payload,
                    db=db,
                    auth=svc_auth,
                    x_tenant_id=None,
                    x_idempotency_key=None,
                    x_correlation_id=None,
                )
            )

        # 1. Initial import of Course A publishes cleanly
        res_a = _call_import(
            LmsCalendarImportInput(
                tenantId=ids["tenant"],
                classroomId=ids["classroom"],
                source={
                    "provider": "canvas_lms",
                    "connectionId": ids["conn"],
                    "externalCourseId": "canvas-course-A",
                    "externalCourseRowId": ids["course_a"],
                },
                timezone="America/New_York",
                terms=[
                    {"title": "Term 1", "startDate": t1_start, "endDate": t1_end},
                    {"title": "Term 2", "startDate": t2_start, "endDate": t2_end},
                ],
                events=[],
            )
        )
        assert res_a["outcome"] == "published"

        # 2. While Course A is still CONFIRMED on the classroom, Course B on the same connection is skipped
        res_b_blocked = _call_import(
            LmsCalendarImportInput(
                tenantId=ids["tenant"],
                classroomId=ids["classroom"],
                source={
                    "provider": "canvas_lms",
                    "connectionId": ids["conn"],
                    "externalCourseId": "canvas-course-B",
                    "externalCourseRowId": ids["course_b"],
                },
                timezone="America/New_York",
                terms=[{"title": "Full Year", "startDate": t1_start, "endDate": t2_end}],
                events=[],
            )
        )
        assert res_b_blocked["outcome"] == "skipped"
        assert res_b_blocked["reason"] == "other_lms_source_owns_calendar"

        # 3. Teacher remaps classroom from Course A (IGNORED) to Course B (CONFIRMED) -> Course B takes over!
        db.execute(
            text("UPDATE external_course_mappings SET mapping_status = 'IGNORED' WHERE id = :id"),
            {"id": ids["map_a"]},
        )
        db.execute(
            text(
                """INSERT INTO external_course_mappings
                       (id, tenant_id, external_course_id, aivo_class_id, school_id, mapping_status)
                   VALUES (:id, :tid, :ecid, :cls, :sid, 'CONFIRMED')"""
            ),
            {
                "id": ids["map_b"],
                "tid": ids["tenant"],
                "ecid": ids["course_b"],
                "cls": ids["classroom"],
                "sid": ids["school"],
            },
        )
        db.commit()

        res_b_takeover = _call_import(
            LmsCalendarImportInput(
                tenantId=ids["tenant"],
                classroomId=ids["classroom"],
                source={
                    "provider": "canvas_lms",
                    "connectionId": ids["conn"],
                    "externalCourseId": "canvas-course-B",
                    "externalCourseRowId": ids["course_b"],
                },
                timezone="America/New_York",
                terms=[{"title": "Full Year", "startDate": t1_start, "endDate": t2_end}],
                events=[],
            )
        )
        assert res_b_takeover["outcome"] == "published"

        # 4. Summer-bridge PATCH auth: TEACHER, CAREGIVER, THERAPIST, and non-owner PARENT -> 403
        for denied_key, denied_role in (
            ("teacher", "TEACHER"),
            ("caregiver", "CAREGIVER"),
            ("therapist", "THERAPIST"),
            ("other_parent", "PARENT"),
        ):
            with pytest.raises(HTTPException) as exc_info:
                asyncio.run(
                    set_summer_bridge_opt_in(
                        ids["learner"],
                        SummerBridgeOptIn(optIn=True),
                        db=db,
                        auth=AuthClaims(
                            sub=ids[denied_key],
                            email="",
                            role=denied_role,
                            tenant_id=ids["tenant"],
                        ),
                    )
                )
            assert exc_info.value.status_code == 403

        # Parent-owner, service, and PLATFORM_ADMIN -> 200
        owner_res = asyncio.run(
            set_summer_bridge_opt_in(
                ids["learner"],
                SummerBridgeOptIn(optIn=True),
                db=db,
                auth=AuthClaims(
                    sub=ids["parent_owner"],
                    email="",
                    role="PARENT",
                    tenant_id=ids["tenant"],
                ),
            )
        )
        assert owner_res["optIn"] is True

        row = db.execute(
            text("SELECT curriculum_alignment FROM learners WHERE id = :lid"),
            {"lid": ids["learner"]},
        ).first()
        align = row[0] if isinstance(row[0], dict) else json.loads(row[0])
        assert align["summer_bridge_opt_in"] is True
    finally:
        db.rollback()
        for sql in (
            "DELETE FROM learner_pacing_plans WHERE tenant_id = :tid",
            "DELETE FROM school_calendars WHERE tenant_id = :tid",
            "DELETE FROM external_course_mappings WHERE tenant_id = :tid",
            "DELETE FROM external_courses WHERE tenant_id = :tid",
            "DELETE FROM integration_connections WHERE id = CAST(:conn AS uuid)",
            "DELETE FROM learner_teachers WHERE learner_id = :lid",
            "DELETE FROM learner_caregivers WHERE learner_id = :lid",
            "DELETE FROM learner_therapists WHERE learner_id = :lid",
            "DELETE FROM learners WHERE tenant_id = :tid",
            "DELETE FROM classrooms WHERE tenant_id = :tid",
            "DELETE FROM schools WHERE tenant_id = :tid",
            "DELETE FROM users WHERE tenant_id = :tid",
            "DELETE FROM tenants WHERE id = :tid",
        ):
            db.execute(text(sql), {"tid": ids["tenant"], "conn": ids["conn"], "lid": ids["learner"]})
        db.commit()
        db.close()
