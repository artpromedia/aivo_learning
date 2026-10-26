"""BX06 contract F + C against the migrated schema (real Postgres, 0346).

  1. the internal unit-pacing route lays a CLASSROOM-assigned version's
     units onto the classroom calendar, skipping a 2-week winter break, and
     is idempotent (second run: same dates, nothing written);
  2. publishing / importing a scope calendar re-runs the pacing for the
     published versions it governs (dates move when the break appears);
  3. explicit (planning-assistant) unit dates survive a recompute;
  4. the resolver then picks the dated unit for this week
     (provenance.unitSelection = 'syllabus_pacing') — and before any dates
     exist it labels the units[0] pick 'first_unit_fallback';
  5. objectiveDetails carry flattened skillRefs only for steering mapping
     statuses read from the real 0346 columns, with proposed refs steering
     only under tenants.settings.teacherObjectiveProposedMappingsSteer.

Skips without a database (AIVO_TEST_DATABASE_URL / DATABASE_URL), like the
other DB-gated brain-svc suites. Creates its own tenant fixture rows and
deletes them afterward.
"""
from __future__ import annotations

import asyncio
import json
import os
import uuid
from types import SimpleNamespace

import pytest

DB_URL = os.environ.get("AIVO_TEST_DATABASE_URL") or os.environ.get("DATABASE_URL") or ""
# SQLAlchemy 2 refuses the libpq "postgres://" scheme CI's DATABASE_URL uses.
if DB_URL.startswith("postgres://"):
    DB_URL = "postgresql://" + DB_URL[len("postgres://") :]

pytestmark = pytest.mark.skipif(not DB_URL, reason="no test database configured")

if DB_URL:
    from sqlalchemy import create_engine, text
    from sqlalchemy.orm import sessionmaker

    engine = create_engine(DB_URL)
    SessionLocal = sessionmaker(bind=engine)

UNIT_WEEKS = (("u1", "Place Value", 2), ("u2", "Multiplication", 4), ("u3", "Division", 1))


@pytest.fixture()
def rows():
    ids = {k: str(uuid.uuid4()) for k in (
        "tenant", "school", "classroom", "teacher", "parent", "learner_user", "learner",
        "source", "version", "assignment", "u1", "u2", "u3", "o_conf", "o_prop", "o_unm",
    )}
    db = SessionLocal()
    try:
        db.execute(text("INSERT INTO tenants (id, name, settings) VALUES (:id, 'bx06-pacing', '{}'::jsonb)"),
                   {"id": ids["tenant"]})
        db.execute(text("INSERT INTO schools (id, tenant_id, name) VALUES (:id, :tid, 'BX06 School')"),
                   {"id": ids["school"], "tid": ids["tenant"]})
        db.execute(
            text("""INSERT INTO classrooms (id, school_id, tenant_id, name, grade_level)
                    VALUES (:id, :sid, :tid, 'Room 4B', '4')"""),
            {"id": ids["classroom"], "sid": ids["school"], "tid": ids["tenant"]},
        )
        for key, role in (("teacher", "TEACHER"), ("parent", "PARENT"), ("learner_user", "LEARNER")):
            db.execute(
                text("""INSERT INTO users (id, tenant_id, email, name, role)
                        VALUES (:id, :tid, :email, 'BX06', :role)"""),
                {"id": ids[key], "tid": ids["tenant"], "email": f"bx06-{ids[key]}@test.local", "role": role},
            )
        db.execute(
            text("""INSERT INTO learners
                        (id, tenant_id, user_id, parent_id, name, grade_level, school_id,
                         district_id, affiliation_status, schooling_mode)
                    VALUES (:id, :tid, :uid, :pid, 'BX06 learner', '4', :sid,
                            'bx06-district', 'confirmed', 'in_school')"""),
            {"id": ids["learner"], "tid": ids["tenant"], "uid": ids["learner_user"],
             "pid": ids["parent"], "sid": ids["school"]},
        )
        db.execute(text("INSERT INTO classroom_enrollments (classroom_id, learner_id) VALUES (:cid, :lid)"),
                   {"cid": ids["classroom"], "lid": ids["learner"]})
        db.execute(
            text("""INSERT INTO curriculum_sources
                        (id, tenant_id, authority_type, authority_name, source_type, verification_status)
                    VALUES (:id, :tid, 'school', 'BX06 School', 'upload', 'verified')"""),
            {"id": ids["source"], "tid": ids["tenant"]},
        )
        db.execute(
            text("""INSERT INTO curriculum_versions
                        (id, tenant_id, source_id, title, subject, grade_level, term_count, status,
                         version_number, effective_from, provenance, created_by)
                    VALUES (:id, :tid, :src, 'Grade 4 Math', 'math', '4', 2, 'PUBLISHED',
                            1, '2026-11-16', '{}', :actor)"""),
            {"id": ids["version"], "tid": ids["tenant"], "src": ids["source"], "actor": ids["teacher"]},
        )
        db.execute(
            text("""INSERT INTO curriculum_assignments
                        (id, curriculum_version_id, tenant_id, scope_type, scope_id, subject,
                         effective_from, precedence, status, assigned_by)
                    VALUES (:id, :vid, :tid, 'CLASSROOM', :sid, 'math', '2026-08-01', 0,
                            'active', :actor)"""),
            {"id": ids["assignment"], "vid": ids["version"], "tid": ids["tenant"],
             "sid": ids["classroom"], "actor": ids["teacher"]},
        )
        for order, (key, title, weeks) in enumerate(UNIT_WEEKS):
            db.execute(
                text("""INSERT INTO curriculum_version_units
                            (id, version_id, term_number, order_index, title, duration_weeks)
                        VALUES (:id, :vid, 1, :ord, :title, :weeks)"""),
                {"id": ids[key], "vid": ids["version"], "ord": order, "title": title, "weeks": weeks},
            )
        for order, (key, refs, status) in enumerate((
            ("o_conf", [{"graph": "ccss-math", "skillId": "ccss-math.4.NBT.B.4"}], "confirmed"),
            ("o_prop", [{"graph": "ccss-math", "skillId": "ccss-math.4.NBT.B.5"}], "proposed"),
            ("o_unm", ["ccss-math.4.NBT.B.6"], "unmapped"),
        )):
            db.execute(
                text("""INSERT INTO curriculum_unit_objectives
                            (id, unit_id, order_index, objective_text, skill_refs, mapping_status,
                             mapping_source)
                        VALUES (:id, :uid, :ord, :txt, CAST(:refs AS jsonb), :status, :source)"""),
                {"id": ids[key], "uid": ids["u2"], "ord": order, "txt": f"objective {key}",
                 "refs": json.dumps(refs), "status": status,
                 "source": None if status == "unmapped" else "standard"},
            )
        db.commit()
        yield ids
    finally:
        db.rollback()
        for sql, param in [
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


@pytest.fixture(autouse=True)
def _no_audit_network(monkeypatch):
    async def _noop(**_kwargs):
        return None

    import brain_svc.routes.pacing as pacing_routes

    monkeypatch.setattr(pacing_routes, "emit_brain_audit", _noop)


def _service():
    from brain_svc.auth import AuthClaims

    return AuthClaims(sub="service", email="", role="service")


def _calendar(tenant_id: str, *, winter_break: bool):
    from brain_svc.routes.pacing import BreakInput, ScopeCalendarInput, TermInput

    return ScopeCalendarInput(
        name="Room 4B 2026-27",
        academic_year="2026-27",
        timezone="America/Chicago",
        tenant_id=tenant_id,
        # One school-year term, so the ONLY thing that can pause the walk
        # is the declared winter break.
        terms=[TermInput(term_number=1, start_date="2026-08-24", end_date="2027-05-28")],
        breaks=(
            [BreakInput(name="Winter break", kind="holiday", start_date="2026-12-21", end_date="2027-01-01")]
            if winter_break
            else []
        ),
    )


def _publish(db, ids, *, winter_break: bool) -> dict:
    from brain_svc.routes.pacing import put_scope_calendar

    return asyncio.run(
        put_scope_calendar("CLASSROOM", ids["classroom"], _calendar(ids["tenant"], winter_break=winter_break),
                           db=db, auth=_service())
    )


def _unit_pacing_route(db, ids, *, tenant=None) -> dict:
    from brain_svc.routes.pacing import compute_version_unit_pacing

    return asyncio.run(
        compute_version_unit_pacing(ids["version"], db=db, auth=_service(), x_tenant_id=tenant or ids["tenant"])
    )


def _stored_dates(db, ids) -> dict:
    out = {}
    for key, _title, _weeks in UNIT_WEEKS:
        row = db.execute(
            text("SELECT pacing_start, pacing_end FROM curriculum_version_units WHERE id = :id"),
            {"id": ids[key]},
        ).mappings().first()
        out[key] = (
            row["pacing_start"].isoformat() if row["pacing_start"] else None,
            row["pacing_end"].isoformat() if row["pacing_end"] else None,
        )
    return out


WITH_BREAK = {
    "u1": ("2026-11-16", "2026-11-29"),
    "u2": ("2026-11-30", "2027-01-10"),  # spans the skipped winter break
    "u3": ("2027-01-11", "2027-01-17"),
}


async def _no_units(*_a, **_k):
    return []


async def _accept_all(proposed, **_k):
    return SimpleNamespace(accepted=list(proposed), rejected=[], catalogue_available=True)


def _resolve(db, ids, on):
    from brain_svc.services.curriculum_resolver import resolve_curriculum_context

    return asyncio.run(
        resolve_curriculum_context(db, ids["learner"], "math", on_date=on,
                                   fetch_units=_no_units, validate_codes=_accept_all)
    )


def test_unit_pacing_route_skips_winter_break_and_is_idempotent(rows):
    ids = rows
    db = SessionLocal()
    try:
        # Calendar row inserted directly (no hook) so the route does the work.
        from brain_svc.routes.pacing import _insert_calendar

        _insert_calendar(db, ids["tenant"], None, _calendar(ids["tenant"], winter_break=True),
                         scope_type="CLASSROOM", scope_id=ids["classroom"])
        db.commit()

        first = _unit_pacing_route(db, ids)
        assert first["calendarScope"] == {"type": "CLASSROOM", "id": ids["classroom"]}
        assert first["calendarId"]
        assert first["startDate"] == "2026-11-16" and first["startSource"] == "effective_from"
        assert first["skippedBreakWeeks"] == 2
        assert first["updatedUnits"] == 3
        assert first["degradedReason"] is None
        assert {u["unitId"]: (u["pacingStart"], u["pacingEnd"]) for u in first["units"]} == {
            ids[k]: v for k, v in WITH_BREAK.items()
        }
        assert _stored_dates(db, ids) == WITH_BREAK

        second = _unit_pacing_route(db, ids)
        assert second["updatedUnits"] == 0
        assert second["units"] == first["units"]
        assert _stored_dates(db, ids) == WITH_BREAK
        prov = db.execute(text("SELECT provenance FROM curriculum_versions WHERE id = :id"),
                          {"id": ids["version"]}).scalar()
        assert prov["unitPacing"]["calendarId"] == first["calendarId"]
        assert prov["unitPacing"]["units"][ids["u2"]] == {"start": "2026-11-30", "end": "2027-01-10"}

        # Another tenant's caller learns nothing.
        from fastapi import HTTPException

        with pytest.raises(HTTPException) as exc:
            _unit_pacing_route(db, ids, tenant=str(uuid.uuid4()))
        assert exc.value.status_code == 404
    finally:
        db.close()


def test_calendar_publish_recomputes_and_explicit_dates_survive(rows):
    ids = rows
    db = SessionLocal()
    try:
        no_break = _publish(db, ids, winter_break=False)
        assert no_break["unitPacing"]["versionsRecomputed"] == [ids["version"]]
        assert no_break["unitPacing"]["versionsFailed"] == []
        assert _stored_dates(db, ids) == {
            "u1": ("2026-11-16", "2026-11-29"),
            "u2": ("2026-11-30", "2026-12-27"),
            "u3": ("2026-12-28", "2027-01-03"),
        }

        # The classroom publishes a corrected calendar WITH the winter break:
        # the published syllabus re-lays without anyone calling the route.
        with_break = _publish(db, ids, winter_break=True)
        assert with_break["unitPacing"]["versionsRecomputed"] == [ids["version"]]
        assert _stored_dates(db, ids) == WITH_BREAK

        # A planning-assistant edit to u3 is explicit and survives recompute.
        db.execute(
            text("""UPDATE curriculum_version_units
                    SET pacing_start = '2027-02-01', pacing_end = '2027-02-07' WHERE id = :id"""),
            {"id": ids["u3"]},
        )
        db.commit()
        again = _unit_pacing_route(db, ids)
        by_id = {u["unitId"]: u for u in again["units"]}
        assert by_id[ids["u3"]]["source"] == "explicit"
        assert _stored_dates(db, ids)["u3"] == ("2027-02-01", "2027-02-07")
        assert _stored_dates(db, ids)["u2"] == WITH_BREAK["u2"]
    finally:
        db.close()


def test_resolver_picks_dated_unit_and_labels_fallback_before_pacing(rows):
    ids = rows
    db = SessionLocal()
    try:
        before = _resolve(db, ids, "2026-12-02")
        assert before["activeUnitId"] == ids["u1"]
        assert before["provenance"]["unitSelection"] == "first_unit_fallback"
        db.rollback()

        _publish(db, ids, winter_break=True)
        during_break = _resolve(db, ids, "2026-12-22")
        assert during_break["activeUnitId"] == ids["u2"]
        assert during_break["provenance"]["unitSelection"] == "syllabus_pacing"
        db.rollback()
        january = _resolve(db, ids, "2027-01-12")
        assert january["activeUnitId"] == ids["u3"]
        assert january["provenance"]["unitSelection"] == "syllabus_pacing"
    finally:
        db.close()


def test_objective_details_steer_from_real_mapping_columns(rows):
    ids = rows
    db = SessionLocal()
    try:
        _publish(db, ids, winter_break=True)
        details = {d["id"]: d for d in _resolve(db, ids, "2026-12-02")["objectiveDetails"]}
        db.rollback()
        assert details[ids["o_conf"]]["skillRefs"] == ["ccss-math.4.NBT.B.4"]
        assert details[ids["o_conf"]]["mappingStatus"] == "confirmed"
        assert details[ids["o_prop"]]["skillRefs"] == []
        assert details[ids["o_prop"]]["mappingStatus"] == "proposed"
        assert details[ids["o_unm"]]["skillRefs"] == []
        assert details[ids["o_unm"]]["mappingStatus"] == "unmapped"

        db.execute(
            text("""UPDATE tenants
                    SET settings = jsonb_build_object('teacherObjectiveProposedMappingsSteer', true)
                    WHERE id = :id"""),
            {"id": ids["tenant"]},
        )
        db.commit()
        details = {d["id"]: d for d in _resolve(db, ids, "2026-12-02")["objectiveDetails"]}
        db.rollback()
        assert details[ids["o_prop"]]["skillRefs"] == ["ccss-math.4.NBT.B.5"]
        assert details[ids["o_unm"]]["skillRefs"] == []
    finally:
        db.close()


# ---------------------------------------------------------------------------
# Shared unit dates never follow ONE learner's personal calendar
# ---------------------------------------------------------------------------
# A teacher publish (packages/db/src/curriculum-publication.ts) inserts every
# LEARNER and CLASSROOM assignment in one transaction, precedence 0, same
# effective_from and created_at. The ids below force a LEARNER row to sort
# FIRST on the old tie order, so this fails if a learner row can govern.
_LEARNER_ASSIGNMENT_ID = "00000000-0000-4000-8000-000000000001"
_LEARNER2_ASSIGNMENT_ID = "00000000-0000-4000-8000-000000000002"
_CLASSROOM_ASSIGNMENT_ID = "ffffffff-ffff-4fff-bfff-ffffffffffff"


def _family_trip_calendar():
    """A parent's personal calendar: a 2-week family trip, NO winter break."""
    from brain_svc.routes.pacing import BreakInput, CalendarInput, TermInput

    return CalendarInput(
        name="Our family calendar",
        academic_year="2026-27",
        timezone="America/Chicago",
        terms=[TermInput(term_number=1, start_date="2026-08-24", end_date="2027-05-28")],
        breaks=[BreakInput(name="Family trip", kind="holiday", start_date="2026-11-23", end_date="2026-12-04")],
    )


def _teacher_publish_assignments(db, ids, *, classroom: bool = True, learners=("learner", "learner2")):
    """Replace the fixture's single assignment with the teacher-publish shape:
    LEARNER + CLASSROOM rows written in ONE transaction (identical
    precedence / effective_from / created_at)."""
    db.execute(text("DELETE FROM curriculum_assignments WHERE curriculum_version_id = :vid"),
               {"vid": ids["version"]})
    rows = []
    if "learner" in learners:
        rows.append((_LEARNER_ASSIGNMENT_ID, "LEARNER", ids["learner"]))
    if "learner2" in learners:
        rows.append((_LEARNER2_ASSIGNMENT_ID, "LEARNER", ids["learner2"]))
    if classroom:
        rows.append((_CLASSROOM_ASSIGNMENT_ID, "CLASSROOM", ids["classroom"]))
    for aid, stype, sid in rows:
        db.execute(
            text("""INSERT INTO curriculum_assignments
                        (id, curriculum_version_id, tenant_id, scope_type, scope_id, subject,
                         effective_from, precedence, status, assigned_by)
                    VALUES (:id, :vid, :tid, :stype, :sid, 'math', '2026-08-01', 0,
                            'active', :actor)"""),
            {"id": aid, "vid": ids["version"], "tid": ids["tenant"], "stype": stype,
             "sid": sid, "actor": ids["teacher"]},
        )
    db.commit()


def _add_second_learner(db, ids):
    ids["learner2_user"] = str(uuid.uuid4())
    ids["learner2"] = str(uuid.uuid4())
    db.execute(
        text("""INSERT INTO users (id, tenant_id, email, name, role)
                VALUES (:id, :tid, :email, 'BX06 two', 'LEARNER')"""),
        {"id": ids["learner2_user"], "tid": ids["tenant"], "email": f"bx06-{ids['learner2_user']}@test.local"},
    )
    db.execute(
        text("""INSERT INTO learners
                    (id, tenant_id, user_id, parent_id, name, grade_level, school_id,
                     district_id, affiliation_status, schooling_mode)
                VALUES (:id, :tid, :uid, :pid, 'BX06 learner two', '4', :sid,
                        'bx06-district', 'confirmed', 'in_school')"""),
        {"id": ids["learner2"], "tid": ids["tenant"], "uid": ids["learner2_user"],
         "pid": ids["parent"], "sid": ids["school"]},
    )
    db.execute(text("INSERT INTO classroom_enrollments (classroom_id, learner_id) VALUES (:cid, :lid)"),
               {"cid": ids["classroom"], "lid": ids["learner2"]})
    db.commit()


def _parent_saves_personal_calendar(db, ids) -> dict:
    from brain_svc.auth import AuthClaims
    from brain_svc.routes.pacing import put_school_calendar

    parent = AuthClaims(sub=ids["parent"], email="", role="PARENT", tenant_id=ids["tenant"])
    return asyncio.run(put_school_calendar(ids["learner"], _family_trip_calendar(), db=db, auth=parent))


def test_parent_personal_calendar_never_moves_a_class_syllabus(rows):
    """LEARNER + CLASSROOM assignments (teacher-publish shape); one learner's
    parent saves a personal calendar with a family trip. The classroom
    calendar (winter break) still governs the shared unit dates, the parent's
    save does not move them, and the pick is stable across runs."""
    ids = rows
    db = SessionLocal()
    try:
        _add_second_learner(db, ids)
        _teacher_publish_assignments(db, ids)
        _publish(db, ids, winter_break=True)
        assert _stored_dates(db, ids) == WITH_BREAK

        saved = _parent_saves_personal_calendar(db, ids)
        # The parent's save re-ran pacing for the class version (it is in
        # scope) — and it re-resolved to the CLASSROOM calendar.
        assert ids["version"] in saved["unitPacing"]["versionsRecomputed"]
        assert _stored_dates(db, ids) == WITH_BREAK

        for _ in range(2):  # deterministic + idempotent across runs
            run = _unit_pacing_route(db, ids)
            assert run["calendarScope"] == {"type": "CLASSROOM", "id": ids["classroom"]}
            assert run["skippedBreakWeeks"] == 2
            assert run["updatedUnits"] == 0
        assert _stored_dates(db, ids) == WITH_BREAK
    finally:
        db.close()


def test_learner_only_versions_personal_calendar_only_for_a_single_learner(rows):
    """Multi-learner, LEARNER-only version → each learner resolves through the
    classroom/school/district chain (the personal calendar is ignored). A
    version reaching exactly ONE learner is theirs, so their personal
    calendar governs."""
    ids = rows
    db = SessionLocal()
    try:
        _add_second_learner(db, ids)
        from brain_svc.routes.pacing import _insert_calendar

        _insert_calendar(db, ids["tenant"], None, _calendar(ids["tenant"], winter_break=True),
                         scope_type="CLASSROOM", scope_id=ids["classroom"])
        _insert_calendar(db, ids["tenant"], ids["learner"], _family_trip_calendar())
        db.commit()

        _teacher_publish_assignments(db, ids, classroom=False)
        multi = _unit_pacing_route(db, ids)
        assert multi["calendarScope"] == {"type": "CLASSROOM", "id": ids["classroom"]}
        assert _stored_dates(db, ids) == WITH_BREAK

        _teacher_publish_assignments(db, ids, classroom=False, learners=("learner",))
        single = _unit_pacing_route(db, ids)
        assert single["calendarScope"] == {"type": "LEARNER", "id": ids["learner"]}
        assert single["skippedBreakWeeks"] == 2
        # Family trip covers the weeks of 11-23 and 11-30, so the 2-week
        # Place Value unit spans 11-16 .. 12-13.
        assert _stored_dates(db, ids)["u1"] == ("2026-11-16", "2026-12-13")
    finally:
        db.close()
