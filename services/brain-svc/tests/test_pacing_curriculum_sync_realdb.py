"""Publication→pacing orchestration + hierarchical calendars, real Postgres.

Slice 5 (WS8/WS9) end-to-end against the migrated schema (0241):

  1. a published curriculum event fans its CLASSROOM scope out to enrolled
     learners, pins their ACTIVE pacing plans to the new assignment/version
     and flags rebase_required — the other learner's plan is untouched;
  2. replaying the exact same delivery (same idempotency key) is a durable
     no-op that answers with the original outcome;
  3. superseded/ended events act ONLY on plans pinned to that assignment —
     supersede flags, ended detaches;
  4. calendar hierarchy: a district calendar governs learners without a
     more specific one; a learner calendar shields its learner.

Skips without a database (AIVO_TEST_DATABASE_URL / DATABASE_URL) — same
convention as the other DB-gated suites. Creates its own tenant fixture
rows and deletes them afterward.
"""
from __future__ import annotations

import os
import uuid

import pytest

DB_URL = os.environ.get("AIVO_TEST_DATABASE_URL") or os.environ.get("DATABASE_URL") or ""

pytestmark = pytest.mark.skipif(not DB_URL, reason="no test database configured")

if DB_URL:
    from sqlalchemy import create_engine, text
    from sqlalchemy.orm import sessionmaker

    from brain_svc.services.calendar_resolution import resolve_effective_calendar_row
    from brain_svc.services.curriculum_event_worker import (
        apply_curriculum_event,
        resolve_affected_learner_ids,
    )

    engine = create_engine(DB_URL)
    SessionLocal = sessionmaker(bind=engine)


@pytest.fixture()
def fixture_rows():
    """Tenant + school + classroom + two learners (L1 enrolled, L2 not) +
    published curriculum version/assignment + one ACTIVE math plan each."""
    ids = {
        "tenant": str(uuid.uuid4()),
        "school": str(uuid.uuid4()),
        "classroom": str(uuid.uuid4()),
        "parent_user": str(uuid.uuid4()),
        "source": str(uuid.uuid4()),
        "version": str(uuid.uuid4()),
        "assignment": str(uuid.uuid4()),
        "old_assignment": str(uuid.uuid4()),
    }
    for learner in ("l1", "l2"):
        ids[learner] = str(uuid.uuid4())
        ids[f"{learner}_user"] = str(uuid.uuid4())
        ids[f"{learner}_plan"] = str(uuid.uuid4())
    db = SessionLocal()
    try:
        db.execute(
            text("INSERT INTO tenants (id, name) VALUES (:id, 'pacing-sync-e2e')"),
            {"id": ids["tenant"]},
        )
        db.execute(
            text("INSERT INTO schools (id, tenant_id, name) VALUES (:id, :tid, 'E2E School')"),
            {"id": ids["school"], "tid": ids["tenant"]},
        )
        db.execute(
            text(
                """INSERT INTO classrooms (id, school_id, name, grade_level)
                   VALUES (:id, :sid, 'Room 6A', '6')"""
            ),
            {"id": ids["classroom"], "sid": ids["school"]},
        )
        db.execute(
            text(
                """INSERT INTO users (id, tenant_id, email, name, role)
                   VALUES (:id, :tid, :email, 'E2E Parent', 'PARENT')"""
            ),
            {"id": ids["parent_user"], "tid": ids["tenant"], "email": f"e2e-{ids['parent_user']}@test.local"},
        )
        for learner in ("l1", "l2"):
            db.execute(
                text(
                    """INSERT INTO users (id, tenant_id, email, name, role)
                       VALUES (:id, :tid, :email, 'E2E Learner', 'LEARNER')"""
                ),
                {
                    "id": ids[f"{learner}_user"],
                    "tid": ids["tenant"],
                    "email": f"e2e-{ids[f'{learner}_user']}@test.local",
                },
            )
            db.execute(
                text(
                    """INSERT INTO learners
                           (id, tenant_id, user_id, parent_id, name, grade_level,
                            school_id, district_id, affiliation_status)
                       VALUES (:id, :tid, :uid, :pid, :name, '6', :sid, :did, 'confirmed')"""
                ),
                {
                    "id": ids[learner],
                    "tid": ids["tenant"],
                    "uid": ids[f"{learner}_user"],
                    "pid": ids["parent_user"],
                    "name": f"E2E {learner}",
                    "sid": ids["school"],
                    "did": "e2e-district-1",
                },
            )
            db.execute(
                text(
                    """INSERT INTO learner_pacing_plans
                           (id, tenant_id, learner_id, subject, status, plan_start)
                       VALUES (:id, :tid, :lid, 'math', 'active', '2026-08-24')"""
                ),
                {"id": ids[f"{learner}_plan"], "tid": ids["tenant"], "lid": ids[learner]},
            )
        db.execute(
            text(
                """INSERT INTO classroom_enrollments (classroom_id, learner_id)
                   VALUES (:cid, :lid)"""
            ),
            {"cid": ids["classroom"], "lid": ids["l1"]},
        )
        db.execute(
            text(
                """INSERT INTO curriculum_sources
                       (id, tenant_id, authority_type, authority_name, source_type,
                        verification_status)
                   VALUES (:id, :tid, 'school', 'E2E School', 'upload', 'verified')"""
            ),
            {"id": ids["source"], "tid": ids["tenant"]},
        )
        db.execute(
            text(
                """INSERT INTO curriculum_versions
                       (id, tenant_id, source_id, title, subject, term_count, status,
                        version_number, provenance, created_by)
                   VALUES (:id, :tid, :src, 'Grade 6 Math', 'math', 4, 'PUBLISHED',
                           1, '{}', :actor)"""
            ),
            {"id": ids["version"], "tid": ids["tenant"], "src": ids["source"], "actor": ids["parent_user"]},
        )
        for key, status in (("assignment", "active"), ("old_assignment", "ended")):
            db.execute(
                text(
                    """INSERT INTO curriculum_assignments
                           (id, curriculum_version_id, tenant_id, scope_type, scope_id,
                            subject, effective_from, precedence, status, assigned_by)
                       VALUES (:id, :vid, :tid, 'CLASSROOM', :sid, 'math',
                               '2026-08-24', 0, :status, :actor)"""
                ),
                {
                    "id": ids[key],
                    "vid": ids["version"],
                    "tid": ids["tenant"],
                    "sid": ids["classroom"],
                    "status": status,
                    "actor": ids["parent_user"],
                },
            )
        db.commit()
        yield ids
    finally:
        db.rollback()
        for sql, param in [
            ("DELETE FROM pacing_curriculum_event_log WHERE tenant_id = :id", "tenant"),
            ("DELETE FROM learner_pacing_plans WHERE tenant_id = :id", "tenant"),
            ("DELETE FROM school_calendars WHERE tenant_id = :id", "tenant"),
            ("DELETE FROM curriculum_assignments WHERE tenant_id = :id", "tenant"),
            ("DELETE FROM curriculum_versions WHERE tenant_id = :id", "tenant"),
            ("DELETE FROM curriculum_sources WHERE tenant_id = :id", "tenant"),
            ("DELETE FROM classroom_enrollments WHERE classroom_id = :id", "classroom"),
            ("DELETE FROM classrooms WHERE id = :id", "classroom"),
            ("DELETE FROM learners WHERE tenant_id = :id", "tenant"),
            ("DELETE FROM users WHERE tenant_id = :id", "tenant"),
            ("DELETE FROM schools WHERE id = :id", "school"),
            ("DELETE FROM tenants WHERE id = :id", "tenant"),
        ]:
            db.execute(text(sql), {"id": ids[param]})
        db.commit()
        db.close()


def _plan(db, plan_id: str) -> dict:
    row = db.execute(
        text(
            """SELECT curriculum_assignment_id, curriculum_version_id,
                      curriculum_authority, rebase_state
               FROM learner_pacing_plans WHERE id = :id"""
        ),
        {"id": plan_id},
    ).mappings().first()
    assert row is not None
    return dict(row)


def _published_payload(ids: dict) -> dict:
    return {
        "assignmentId": ids["assignment"],
        "curriculumVersionId": ids["version"],
        "tenantId": ids["tenant"],
        "scopeType": "CLASSROOM",
        "scopeId": ids["classroom"],
        "subject": "math",
        "gradeLevel": "6",
        "effectiveFrom": "2026-08-24",
        "effectiveTo": None,
        "authorityLevel": "school",
    }


def test_published_event_pins_and_flags_only_scope_members(fixture_rows):
    ids = fixture_rows
    db = SessionLocal()
    try:
        key = f"e2e-pub-{ids['assignment']}"
        outcome = apply_curriculum_event(
            db,
            event_type="curriculum.assignment.published",
            payload=_published_payload(ids),
            idempotency_key=key,
        )
        db.commit()
        assert outcome["replayed"] is False
        assert outcome["affectedLearners"] == 1  # only the enrolled learner
        assert outcome["plansFlagged"] == 1

        pinned = _plan(db, ids["l1_plan"])
        assert pinned["curriculum_assignment_id"] is not None
        assert str(pinned["curriculum_assignment_id"]) == ids["assignment"]
        assert str(pinned["curriculum_version_id"]) == ids["version"]
        assert pinned["curriculum_authority"] == "school"
        assert pinned["rebase_state"] == "rebase_required"

        untouched = _plan(db, ids["l2_plan"])
        assert untouched["curriculum_assignment_id"] is None
        assert untouched["rebase_state"] == "in_sync"

        # -- replay: same idempotency key answers the original outcome and
        #    applies nothing (the flagged plan keeps its state, the log has
        #    exactly one row for the key).
        replay = apply_curriculum_event(
            db,
            event_type="curriculum.assignment.published",
            payload=_published_payload(ids),
            idempotency_key=key,
        )
        db.commit()
        assert replay["replayed"] is True
        assert replay["plansFlagged"] == 1  # the ORIGINAL outcome, replayed
        rows = db.execute(
            text(
                "SELECT count(*) FROM pacing_curriculum_event_log WHERE idempotency_key = :k"
            ),
            {"k": key},
        ).scalar()
        assert rows == 1
    finally:
        db.close()


def test_superseded_and_ended_act_only_on_the_pinned_assignment(fixture_rows):
    ids = fixture_rows
    db = SessionLocal()
    try:
        # Pin L1's plan to the OLD assignment directly (as an earlier publish
        # would have), leave L2's plan unpinned.
        db.execute(
            text(
                """UPDATE learner_pacing_plans
                   SET curriculum_assignment_id = :aid, curriculum_version_id = :vid,
                       rebase_state = 'in_sync'
                   WHERE id = :pid"""
            ),
            {"aid": ids["old_assignment"], "vid": ids["version"], "pid": ids["l1_plan"]},
        )
        db.commit()

        superseded = apply_curriculum_event(
            db,
            event_type="curriculum.assignment.superseded",
            payload={"assignmentId": ids["old_assignment"], "tenantId": ids["tenant"]},
            idempotency_key=f"e2e-sup-{ids['old_assignment']}",
        )
        db.commit()
        assert superseded["plansFlagged"] == 1
        assert _plan(db, ids["l1_plan"])["rebase_state"] == "rebase_required"
        assert _plan(db, ids["l2_plan"])["rebase_state"] == "in_sync"

        ended = apply_curriculum_event(
            db,
            event_type="curriculum.assignment.ended",
            payload={"assignmentId": ids["old_assignment"], "tenantId": ids["tenant"]},
            idempotency_key=f"e2e-end-{ids['old_assignment']}",
        )
        db.commit()
        assert ended["plansDetached"] == 1
        assert _plan(db, ids["l1_plan"])["rebase_state"] == "detached"
    finally:
        db.close()


def test_scope_fanout_respects_tenant_and_enrollment(fixture_rows):
    ids = fixture_rows
    db = SessionLocal()
    try:
        in_class = resolve_affected_learner_ids(db, "CLASSROOM", ids["classroom"], ids["tenant"])
        assert in_class == [ids["l1"]]
        # Wrong tenant never crosses.
        assert resolve_affected_learner_ids(db, "CLASSROOM", ids["classroom"], str(uuid.uuid4())) == []
        in_school = set(resolve_affected_learner_ids(db, "SCHOOL", ids["school"], ids["tenant"]))
        assert in_school == {ids["l1"], ids["l2"]}
        in_district = set(
            resolve_affected_learner_ids(db, "DISTRICT", "e2e-district-1", ids["tenant"])
        )
        assert in_district == {ids["l1"], ids["l2"]}
    finally:
        db.close()


def test_calendar_hierarchy_district_governs_until_learner_overrides(fixture_rows):
    ids = fixture_rows
    db = SessionLocal()
    try:
        db.execute(
            text(
                """INSERT INTO school_calendars
                       (tenant_id, scope_type, scope_id, name, timezone)
                   VALUES (:tid, 'DISTRICT', 'e2e-district-1', 'District 26-27',
                           'America/Denver')"""
            ),
            {"tid": ids["tenant"]},
        )
        db.commit()
        governed = resolve_effective_calendar_row(db, ids["l1"])
        assert governed is not None
        assert governed["scope_type"] == "DISTRICT"
        assert governed["timezone"] == "America/Denver"

        db.execute(
            text(
                """INSERT INTO school_calendars
                       (tenant_id, scope_type, scope_id, learner_id, name, timezone)
                   VALUES (:tid, 'LEARNER', :lid, :lid, 'Family calendar',
                           'America/New_York')"""
            ),
            {"tid": ids["tenant"], "lid": ids["l1"]},
        )
        db.commit()
        shielded = resolve_effective_calendar_row(db, ids["l1"])
        assert shielded is not None
        assert shielded["scope_type"] == "LEARNER"
        assert shielded["timezone"] == "America/New_York"
        # The sibling without an override still inherits the district's.
        sibling = resolve_effective_calendar_row(db, ids["l2"])
        assert sibling is not None
        assert sibling["scope_type"] == "DISTRICT"
    finally:
        db.close()
