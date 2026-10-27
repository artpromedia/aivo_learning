"""IX03 item 2 — LMS calendar import against the migrated schema (real Postgres).

``POST /api/brain/pacing/internal/calendars/lms-import`` end to end:

  1. a Canvas course's terms + Winter Break publish as the classroom's
     calendar (``source 'lms'``), through the one publish path: the child's
     pacing plan is laid by BX08's refresh with ``reason=calendar_imported``;
     GET exposes ``source`` / ``sourceRef`` (never the connection, never to
     another tenant); a teacher's "Quiz after Thanksgiving Break" never
     pauses a pacing week;
  2. a replay is ``unchanged`` and writes nothing; a changed calendar
     re-publishes and re-lays the plan; fewer terms never replace more;
  3. a hand-entered classroom calendar is never overwritten, and another
     LMS course never takes over a classroom's calendar — unless it is a
     past year's calendar from the same connection, or its connection is
     no longer live (a reconnect's new connection takes over; the lookup is
     tenant-scoped and safe for a malformed owner id);
  4. a SCHOOL or DISTRICT calendar with terms governs: the import is skipped,
     or — when the LMS calendar came first — handed back with a zero-term
     yield row (in the wider calendar's timezone); a later hand-entered
     SCHOOL publish yields it automatically, the child's effective calendar
     then has the school's terms and the classroom's syllabus is laid on
     them; the superseded LMS row shields no one (publish flagging, the
     nightly repair's candidates);
  5. refusals (403 non-service / tenant mismatch, 404 another tenant's
     classroom), honest skips (no terms, invalid terms, Google Classroom,
     defaulted timezone);
  6. the advisory locks the precedence rule relies on are really taken, and
     a school publish never buries a person's in-flight classroom calendar
     under a yield row (two real sessions).

Dates are relative to today (term 1 began ten weeks ago). Skips without a
database (AIVO_TEST_DATABASE_URL / DATABASE_URL), like the other DB-gated
brain-svc suites. Creates its own tenant fixture rows and deletes them.
"""

from __future__ import annotations

import asyncio
import json
import os
import threading
import time
import uuid
from datetime import date, timedelta

import pytest

DB_URL = os.environ.get("AIVO_TEST_DATABASE_URL") or os.environ.get("DATABASE_URL") or ""
# SQLAlchemy 2 refuses the libpq "postgres://" scheme CI's DATABASE_URL uses.
if DB_URL.startswith("postgres://"):
    DB_URL = "postgresql://" + DB_URL[len("postgres://") :]

pytestmark = pytest.mark.skipif(not DB_URL, reason="no test database configured")

if DB_URL:
    from sqlalchemy import create_engine, text
    from sqlalchemy.exc import OperationalError
    from sqlalchemy.orm import sessionmaker

    engine = create_engine(DB_URL)
    SessionLocal = sessionmaker(bind=engine)

TZ = "America/New_York"
CONN = "5d0c1f00-1a2b-4c3d-8e9f-00000000a001"
OTHER_CONN = "5d0c1f00-1a2b-4c3d-8e9f-00000000a002"
COURSE_ROW = "5d0c1f00-1a2b-4c3d-8e9f-00000000b001"


def _today() -> date:
    from brain_svc.services.curriculum_resolver import _today_in_timezone

    return date.fromisoformat(_today_in_timezone(TZ))


def _dates() -> dict:
    today = _today()
    base = today - timedelta(days=today.weekday()) - timedelta(weeks=10)  # a Monday
    t1 = (base, base + timedelta(weeks=18) - timedelta(days=3))
    winter = (base + timedelta(weeks=18), base + timedelta(weeks=18, days=11))
    t2 = (winter[0] + timedelta(weeks=2), winter[0] + timedelta(weeks=22) - timedelta(days=3))
    return {"today": today, "t1": t1, "winter": winter, "t2": t2}


class _Auth:
    def __init__(self, role: str = "service", tenant_id: str | None = None):
        self.role = role
        self.sub = "ix03-brain-cal"
        self.user_id = "ix03-brain-cal"
        self.tenant_id = tenant_id


@pytest.fixture()
def audits(monkeypatch):
    calls: list[dict] = []

    async def _capture(**kwargs):
        calls.append(kwargs)

    import brain_svc.routes.pacing as pacing_routes

    monkeypatch.setattr(pacing_routes, "emit_brain_audit", _capture)
    return calls


@pytest.fixture()
def refreshes(monkeypatch):
    """Spy on the ONE refresh hook (it still runs for real)."""
    import brain_svc.routes.pacing as pacing_routes

    calls: list[dict] = []
    real = pacing_routes._refresh_pacing_best_effort

    async def _spy(db, learner_ids, *, reason, subject=None):
        calls.append({"learners": sorted(learner_ids), "reason": reason})
        return await real(db, learner_ids, reason=reason, subject=subject)

    monkeypatch.setattr(pacing_routes, "_refresh_pacing_best_effort", _spy)
    return calls


@pytest.fixture(autouse=True)
def _no_catalogue_network(monkeypatch):
    async def _no_units(*_a, **_k):
        return []

    import brain_svc.services.pacing_refresh as refresh

    monkeypatch.setattr(refresh, "fetch_grade_units", _no_units)


@pytest.fixture()
def ids(audits, refreshes):
    keys = (
        "tenant", "school", "classroom", "parent", "teacher", "learner", "learner_user",
        "source", "version", "assignment", "u1", "u2",
        "other_tenant", "other_school", "other_classroom",
    )
    ids = {k: str(uuid.uuid4()) for k in keys}
    ids["district"] = f"ix03-lea-{ids['tenant'][:8]}"
    db = SessionLocal()
    try:
        for tenant, school, classroom in (
            ("tenant", "school", "classroom"),
            ("other_tenant", "other_school", "other_classroom"),
        ):
            db.execute(
                text("INSERT INTO tenants (id, name, settings) VALUES (:id, 'ix03-brain', '{}'::jsonb)"),
                {"id": ids[tenant]},
            )
            db.execute(
                text("INSERT INTO schools (id, tenant_id, name) VALUES (:id, :tid, 'IX03 School')"),
                {"id": ids[school], "tid": ids[tenant]},
            )
            db.execute(
                text("""INSERT INTO classrooms (id, school_id, tenant_id, name, grade_level)
                        VALUES (:id, :sid, :tid, 'Math 5', '5')"""),
                {"id": ids[classroom], "sid": ids[school], "tid": ids[tenant]},
            )
        for key, role in (("parent", "PARENT"), ("teacher", "TEACHER"), ("learner_user", "LEARNER")):
            db.execute(
                text("""INSERT INTO users (id, tenant_id, email, name, role)
                        VALUES (:id, :tid, :email, 'IX03', :role)"""),
                {"id": ids[key], "tid": ids["tenant"], "email": f"ix03-{ids[key]}@test.local", "role": role},
            )
        db.execute(
            text("""INSERT INTO learners
                        (id, tenant_id, user_id, parent_id, name, grade_level, school_id, district_id,
                         affiliation_status, schooling_mode, curriculum_alignment)
                    VALUES (:id, :tid, :uid, :pid, 'IX03 kid', '5', :sid, :did, 'confirmed',
                            'in_school', CAST(:align AS jsonb))"""),
            {
                "id": ids["learner"], "tid": ids["tenant"], "uid": ids["learner_user"],
                "pid": ids["parent"], "sid": ids["school"], "did": ids["district"],
                "align": json.dumps({"delivery_levels": {"math": "3"}}),
            },
        )
        db.execute(
            text("INSERT INTO classroom_enrollments (classroom_id, learner_id) VALUES (:cid, :lid)"),
            {"cid": ids["classroom"], "lid": ids["learner"]},
        )
        # Both LMS connections are live in this tenant unless a test says
        # otherwise (an upsert: the ids are fixed across runs).
        for conn in (CONN, OTHER_CONN):
            db.execute(
                text("""INSERT INTO integration_connections
                            (id, tenant_id, connector_id, connector_name, connector_type, status)
                        VALUES (:id, :tid, 'canvas_lms', 'Canvas', 'lms', 'active')
                        ON CONFLICT (id) DO UPDATE
                          SET tenant_id = EXCLUDED.tenant_id, status = EXCLUDED.status,
                              disconnected_at = NULL"""),
                {"id": conn, "tid": ids["tenant"]},
            )
        db.execute(
            text("""INSERT INTO curriculum_sources
                        (id, tenant_id, authority_type, authority_name, source_type, verification_status)
                    VALUES (:id, :tid, 'school', 'IX03 School', 'upload', 'verified')"""),
            {"id": ids["source"], "tid": ids["tenant"]},
        )
        db.execute(
            text("""INSERT INTO curriculum_versions
                        (id, tenant_id, source_id, title, subject, grade_level, term_count, status,
                         version_number, provenance, created_by)
                    VALUES (:id, :tid, :src, 'Grade 5 math', 'math', '5', 2, 'PUBLISHED', 1, '{}', :actor)"""),
            {"id": ids["version"], "tid": ids["tenant"], "src": ids["source"], "actor": ids["teacher"]},
        )
        db.execute(
            text("""INSERT INTO curriculum_assignments
                        (id, curriculum_version_id, tenant_id, scope_type, scope_id, subject,
                         effective_from, precedence, status, assigned_by)
                    VALUES (:id, :vid, :tid, 'CLASSROOM', :sid, 'math', '2026-01-01', 0,
                            'active', :actor)"""),
            {"id": ids["assignment"], "vid": ids["version"], "tid": ids["tenant"],
             "sid": ids["classroom"], "actor": ids["teacher"]},
        )
        for order, (key, title) in enumerate((("u1", "Place value"), ("u2", "Fractions"))):
            db.execute(
                text("""INSERT INTO curriculum_version_units
                            (id, version_id, term_number, order_index, title, duration_weeks)
                        VALUES (:id, :vid, 1, :ord, :title, 6)"""),
                {"id": ids[key], "vid": ids["version"], "ord": order, "title": title},
            )
            oid = str(uuid.uuid4())
            db.execute(
                text("""INSERT INTO curriculum_unit_objectives (id, unit_id, order_index, objective_text)
                        VALUES (:id, :uid, 0, :txt)"""),
                {"id": oid, "uid": ids[key], "txt": f"{title} objective"},
            )
            db.execute(
                text("""INSERT INTO curriculum_objective_standards
                            (objective_id, standard_code, validation_status)
                        VALUES (:oid, :code, 'valid')"""),
                {"oid": oid, "code": f"5.NBT.A.{order + 1}"},
            )
        db.commit()
        yield ids
    finally:
        db.rollback()
        for sql, param in [
            ("DELETE FROM learner_pacing_plans WHERE tenant_id = :id", "tenant"),
            ("DELETE FROM school_calendars WHERE tenant_id = :id", "tenant"),
            ("DELETE FROM school_calendars WHERE tenant_id = :id", "other_tenant"),
            ("DELETE FROM curriculum_assignments WHERE tenant_id = :id", "tenant"),
            ("DELETE FROM curriculum_versions WHERE tenant_id = :id", "tenant"),
            ("DELETE FROM curriculum_sources WHERE tenant_id = :id", "tenant"),
            ("DELETE FROM classroom_enrollments WHERE classroom_id = :id", "classroom"),
            ("DELETE FROM classrooms WHERE id = :id", "classroom"),
            ("DELETE FROM classrooms WHERE id = :id", "other_classroom"),
            ("DELETE FROM learners WHERE tenant_id = :id", "tenant"),
            ("DELETE FROM users WHERE tenant_id = :id", "tenant"),
            ("DELETE FROM integration_connections WHERE tenant_id = :id", "tenant"),
            ("DELETE FROM integration_connections WHERE tenant_id = :id", "other_tenant"),
            ("DELETE FROM schools WHERE id = :id", "school"),
            ("DELETE FROM schools WHERE id = :id", "other_school"),
            ("DELETE FROM tenants WHERE id = :id", "tenant"),
            ("DELETE FROM tenants WHERE id = :id", "other_tenant"),
        ]:
            db.execute(text(sql), {"id": ids[param]})
        db.commit()
        db.close()


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------


def _terms(n: int = 2) -> list[dict]:
    d = _dates()
    spans = [("Term 1", d["t1"], "gp-1"), ("Term 2", d["t2"], "gp-2")][:n]
    return [
        {"title": title, "startDate": s.isoformat(), "endDate": e.isoformat(), "externalRef": ref}
        for title, (s, e), ref in spans
    ]


def _events(winter_shift_days: int = 0) -> list[dict]:
    d = _dates()
    ws, we = d["winter"]
    shift = timedelta(days=winter_shift_days)
    return [
        {"title": "Winter Break", "startDate": (ws + shift).isoformat(),
         "endDate": (we + shift).isoformat(), "externalRef": "ev-1,ev-2"},
        {"title": "Picture Day", "startDate": d["t1"][0].isoformat(),
         "endDate": d["t1"][0].isoformat(), "externalRef": "ev-3"},
    ]


def _body(ids, *, connection=CONN, course="101", terms=None, events=None, tz=TZ, classroom=None) -> dict:
    return {
        "tenantId": ids["tenant"],
        "classroomId": classroom or ids["classroom"],
        "source": {
            "provider": "canvas_lms",
            "connectionId": connection,
            "externalCourseId": course,
            "externalCourseRowId": COURSE_ROW,
        },
        "name": "Math 5 (Canvas)",
        "timezone": tz,
        "terms": _terms() if terms is None else terms,
        "events": _events() if events is None else events,
    }


def _import(db, body, *, role="service", x_tenant_id=None, idem=None):
    from brain_svc.routes.pacing import LmsCalendarImportInput, import_lms_calendar

    return asyncio.run(
        import_lms_calendar(
            LmsCalendarImportInput(**body),
            db=db,
            auth=_Auth(role),
            x_tenant_id=x_tenant_id,
            x_idempotency_key=idem,
            x_correlation_id="corr-ix03",
        )
    )


def _scope_calendar(tenant_id: str, *, title_prefix: str, terms: bool = True, breaks=()):
    from brain_svc.routes.pacing import BreakInput, ScopeCalendarInput, TermInput

    d = _dates()
    return ScopeCalendarInput(
        name=f"{title_prefix} calendar",
        academic_year="2026-27",
        timezone="America/Chicago",
        tenant_id=tenant_id,
        terms=(
            [
                TermInput(term_number=1, title=f"{title_prefix} Fall",
                          start_date=d["t1"][0].isoformat(), end_date=d["t1"][1].isoformat()),
                TermInput(term_number=2, title=f"{title_prefix} Spring",
                          start_date=d["t2"][0].isoformat(), end_date=d["t2"][1].isoformat()),
            ]
            if terms
            else []
        ),
        breaks=[BreakInput(**b) for b in breaks],
    )


def _put(db, scope: str, scope_id: str, calendar) -> dict:
    from brain_svc.routes.pacing import put_scope_calendar

    return asyncio.run(put_scope_calendar(scope, scope_id, calendar, db=db, auth=_Auth("service")))


def _classroom_rows(db, classroom_id: str) -> list[dict]:
    return [
        dict(r)
        for r in db.execute(
            text("""SELECT c.id, c.source, c.source_ref, c.timezone, c.name,
                           (SELECT count(*) FROM school_calendar_terms t WHERE t.calendar_id = c.id)
                             AS term_count,
                           (SELECT count(*) FROM school_calendar_breaks b WHERE b.calendar_id = c.id)
                             AS break_count
                    FROM school_calendars c
                    WHERE c.scope_type = 'CLASSROOM' AND c.scope_id = :cid
                    ORDER BY c.created_at DESC"""),
            {"cid": classroom_id},
        )
        .mappings()
        .all()
    ]


def _active_plans(db, learner_id: str) -> list[dict]:
    return [
        dict(r)
        for r in db.execute(
            text("""SELECT id, subject, calendar_id, rebase_state FROM learner_pacing_plans
                    WHERE learner_id = CAST(:lid AS uuid) AND status = 'active'"""),
            {"lid": learner_id},
        )
        .mappings()
        .all()
    ]


def _lms_counter(provider: str, outcome: str, reason: str | None = None) -> float:
    from brain_svc._observability import _counters

    labels = {"provider": provider, "outcome": outcome, **({"reason": reason} if reason else {})}
    return _counters["brain_pacing_calendar_lms_imports_total"][json.dumps(labels, sort_keys=True)]


# ---------------------------------------------------------------------------
# 1. Publish
# ---------------------------------------------------------------------------


def test_an_lms_calendar_publishes_and_lays_the_childs_pacing_plan(ids, audits, refreshes):
    from brain_svc.routes.pacing import get_scope_calendar

    db = SessionLocal()
    try:
        before = _lms_counter("canvas_lms", "published")
        out = _import(db, _body(ids), x_tenant_id=ids["tenant"].upper(), idem="k" * 200)
        assert out["outcome"] == "published"
        assert out["scope"] == {"type": "CLASSROOM", "id": ids["classroom"]}
        assert len(out["fingerprint"]) == 64
        assert [t["title"] for t in out["terms"]] == ["Term 1", "Term 2"]
        assert [(b["name"], b["kind"]) for b in out["breaks"]] == [("Winter Break", "break")]
        assert [s["item"] for s in out["skipped"]] == ["Picture Day"]
        assert out["warnings"] == []
        assert out["learnersInScope"] == 1
        assert out["pacingRefresh"]["created"] == 1 and out["pacingRefresh"]["failed"] == 0
        assert refreshes == [{"learners": [ids["learner"]], "reason": "calendar_imported"}]
        assert _lms_counter("canvas_lms", "published") == before + 1

        rows = _classroom_rows(db, ids["classroom"])
        assert len(rows) == 1
        row = rows[0]
        assert str(row["id"]) == out["calendarId"]
        assert row["source"] == "lms" and row["timezone"] == TZ
        assert (row["term_count"], row["break_count"]) == (2, 1)
        ref = row["source_ref"]
        assert set(ref) == {
            "provider", "connectionId", "externalCourseId", "externalCourseRowId",
            "fingerprint", "timezoneSource", "importedAt",
        }
        assert ref["provider"] == "canvas_lms" and ref["connectionId"] == CONN
        assert ref["externalCourseId"] == "101" and ref["externalCourseRowId"] == COURSE_ROW
        assert ref["fingerprint"] == out["fingerprint"] and ref["timezoneSource"] == "provider"

        plans = _active_plans(db, ids["learner"])
        assert [p["subject"] for p in plans] == ["math"]
        assert str(plans[0]["calendar_id"]) == out["calendarId"]

        published = [a for a in audits if a["event_type"] == "ACADEMIC_CALENDAR_PUBLISHED"]
        assert len(published) == 1
        details = published[0]["details"]
        assert details["importSource"] == "lms" and details["lmsOutcome"] == "published"
        assert details["provider"] == "canvas_lms" and details["fingerprint"] == out["fingerprint"]
        assert details["importSkipped"] == 1 and details["pacingPlansCreated"] == 1
        assert details["idempotencyKey"] == "k" * 160 and details["correlationId"] == "corr-ix03"

        got = asyncio.run(get_scope_calendar("CLASSROOM", ids["classroom"], db=db, auth=_Auth()))
        cal = got["calendar"]
        assert cal["source"] == "lms"
        assert set(cal["sourceRef"]) == {"provider", "externalCourseId", "timezoneSource", "importedAt"}
        assert CONN not in json.dumps(got)
        assert [t["title"] for t in cal["terms"]] == ["Term 1", "Term 2"]
    finally:
        db.close()


def _pacing_weeks(db, learner_id: str, start: date, end: date) -> dict[str, str]:
    rows = db.execute(
        text("""SELECT w.week_start, w.kind FROM learner_pacing_weeks w
                JOIN learner_pacing_plans p ON p.id = w.pacing_plan_id
                WHERE p.learner_id = CAST(:lid AS uuid) AND p.status = 'active'
                  AND w.week_start BETWEEN :a AND :b
                ORDER BY w.week_start"""),
        {"lid": learner_id, "a": start, "b": end},
    ).mappings().all()
    return {r["week_start"].isoformat(): r["kind"] for r in rows}


def test_a_course_event_that_mentions_a_break_never_pauses_a_pacing_week(ids):
    db = SessionLocal()
    try:
        today = _dates()["today"]
        monday = today - timedelta(days=today.weekday()) + timedelta(weeks=2)  # a term-1 school week
        events = [
            *_events(),
            {"title": "Quiz after Thanksgiving Break", "startDate": monday.isoformat(),
             "endDate": monday.isoformat(), "externalRef": "ev-9"},
        ]
        out = _import(db, _body(ids, events=events))
        assert out["outcome"] == "published"
        assert [b["name"] for b in out["breaks"]] == ["Winter Break"]
        assert {"item": "Quiz after Thanksgiving Break",
                "reason": "course event does not read as a school closure (names classwork, a "
                          "deadline, a classroom activity or the edge of a break)"} in out["skipped"]
        # The child's plan pauses for no week before the real Winter Break
        # (the false break had made the quiz's week kind=break and pushed
        # every later unit back a week).
        d = _dates()
        weeks = _pacing_weeks(db, ids["learner"], d["t1"][0], d["winter"][0] - timedelta(days=1))
        assert "instruction" in weeks.values()
        assert "break" not in weeks.values() and weeks.get(monday.isoformat()) != "break"
    finally:
        db.close()


def test_a_replay_is_unchanged_and_writes_nothing(ids, refreshes):
    db = SessionLocal()
    try:
        first = _import(db, _body(ids))
        refreshes.clear()
        again = _import(db, _body(ids, events=list(reversed(_events()))))
        assert again == {
            "outcome": "unchanged",
            "calendarId": first["calendarId"],
            "fingerprint": first["fingerprint"],
        }
        assert len(_classroom_rows(db, ids["classroom"])) == 1
        assert refreshes == []
    finally:
        db.close()


def test_a_changed_lms_calendar_republishes_and_relays_the_plan(ids):
    db = SessionLocal()
    try:
        first = _import(db, _body(ids))
        moved = _import(db, _body(ids, events=_events(winter_shift_days=7)))
        assert moved["outcome"] == "published"
        assert moved["calendarId"] != first["calendarId"]
        assert moved["fingerprint"] != first["fingerprint"]
        assert moved["pacingRefresh"]["relaid"] == 1
        plans = _active_plans(db, ids["learner"])
        assert str(plans[0]["calendar_id"]) == moved["calendarId"]
        assert len(_classroom_rows(db, ids["classroom"])) == 2
    finally:
        db.close()


def test_terms_are_never_replaced_with_fewer_terms(ids):
    db = SessionLocal()
    try:
        _import(db, _body(ids))
        out = _import(db, _body(ids, terms=_terms(1)))
        assert out["outcome"] == "skipped" and out["reason"] == "fewer_terms_than_current"
        assert (out["currentTermCount"], out["incomingTermCount"]) == (2, 1)
        assert len(_classroom_rows(db, ids["classroom"])) == 1
    finally:
        db.close()


# ---------------------------------------------------------------------------
# 2. Never overwrite a person's calendar or another course's
# ---------------------------------------------------------------------------


def test_a_hand_entered_classroom_calendar_is_never_overwritten(ids):
    db = SessionLocal()
    try:
        # LMS first, then the teacher hand-enters one: the person wins …
        _import(db, _body(ids))
        manual = _put(db, "CLASSROOM", ids["classroom"], _scope_calendar(ids["tenant"], title_prefix="Room"))
        # … and every later import leaves it alone.
        out = _import(db, _body(ids, events=_events(winter_shift_days=7)))
        assert out["outcome"] == "skipped" and out["reason"] == "manual_calendar_exists"
        assert out["calendarId"] == manual["calendarId"]
        rows = _classroom_rows(db, ids["classroom"])
        assert str(rows[0]["id"]) == manual["calendarId"] and rows[0]["source"] == "manual"
        assert len(rows) == 2
    finally:
        db.close()


def test_another_lms_course_never_takes_over_the_classroom_calendar(ids):
    db = SessionLocal()
    try:
        first = _import(db, _body(ids))
        for body in (_body(ids, connection=OTHER_CONN), _body(ids, course="202")):
            out = _import(db, body)
            assert out["outcome"] == "skipped"
            assert out["reason"] == "other_lms_source_owns_calendar"
            assert out["calendarId"] == first["calendarId"]
        assert len(_classroom_rows(db, ids["classroom"])) == 1
    finally:
        db.close()


def test_a_past_years_lms_calendar_gives_way_to_the_new_year(ids, audits):
    today = _dates()["today"]

    def span(a: int, b: int, title: str) -> dict:
        return {"title": title, "startDate": (today + timedelta(days=a)).isoformat(),
                "endDate": (today + timedelta(days=b)).isoformat(), "externalRef": title}

    db = SessionLocal()
    try:
        # Last year's course: two terms, both over.
        old = _import(db, _body(ids, terms=[span(-420, -280, "Old fall"), span(-270, -130, "Old spring")],
                                events=[]))
        assert old["outcome"] == "published"
        # This year the classroom maps to another course on the same
        # connection, one term: neither the other-course nor the fewer-terms
        # rule may strand the classroom on terms that are all in the past.
        new = _import(db, _body(ids, course="202", terms=[span(-30, 150, "This year")], events=[]))
        assert new["outcome"] == "published"
        newest = _classroom_rows(db, ids["classroom"])[0]
        assert str(newest["id"]) == new["calendarId"] and newest["term_count"] == 1
        assert newest["source_ref"]["externalCourseId"] == "202"
        details = next(a["details"] for a in audits if a["resource_id"] == new["calendarId"])
        assert details["rolledOver"] is True
        # Last year's course never takes the classroom back.
        again = _import(db, _body(ids, terms=[span(-420, -280, "Old fall"), span(-270, -130, "Old spring")],
                                  events=[]))
        assert again["outcome"] == "skipped" and again["reason"] == "other_lms_source_owns_calendar"
        # Another connection never rolls over.
        other = _import(db, _body(ids, connection=OTHER_CONN, terms=[span(200, 300, "Next year")], events=[]))
        assert other["outcome"] == "skipped" and other["reason"] == "other_lms_source_owns_calendar"
    finally:
        db.close()


def _connection(
    db, conn: str, status: str, *, tenant_id: str | None = None, disconnected: bool = False
) -> None:
    db.execute(
        text("""UPDATE integration_connections
                SET status = CAST(:st AS connection_status),
                    tenant_id = COALESCE(CAST(:tid AS uuid), tenant_id),
                    disconnected_at = CASE WHEN CAST(:gone AS boolean) THEN NOW() END
                WHERE id = CAST(:id AS uuid)"""),
        {"st": status, "tid": tenant_id, "id": conn, "gone": disconnected},
    )
    db.commit()


def test_after_a_reconnect_the_live_connection_takes_over_the_classroom_calendar(ids, audits):
    """A disconnect then reconnect inserts a NEW connection row (integration-
    svc); the old connection's calendar must not strand the classroom on
    dates nothing feeds any more."""
    db = SessionLocal()
    try:
        assert _import(db, _body(ids))["outcome"] == "published"
        reconnect = _body(ids, connection=OTHER_CONN, course="202", terms=_terms(1))
        # Live, and so refused: integration-svc reuses the SAME row for a
        # re-auth (``pending``) and for a recovery from ``error`` (one failed
        # sync, a queue outage, the stale-sync watchdog) — a transient status
        # never hands the classroom to another connection for good.
        for status in ("active", "authorized", "syncing", "pending", "error"):
            _connection(db, CONN, status)
            refused = _import(db, reconnect)
            assert refused["outcome"] == "skipped", status
            assert refused["reason"] == "other_lms_source_owns_calendar"
        _connection(db, CONN, "disconnected")
        new = _import(db, reconnect)
        # One term replaces the dead calendar's two: the fewer-terms rule
        # never holds a classroom to a connection that is gone.
        assert new["outcome"] == "published"
        newest = _classroom_rows(db, ids["classroom"])[0]
        assert str(newest["id"]) == new["calendarId"] and newest["term_count"] == 1
        assert newest["source_ref"]["connectionId"] == OTHER_CONN
        assert newest["source_ref"]["externalCourseId"] == "202"
        details = next(a["details"] for a in audits if a["resource_id"] == new["calendarId"])
        assert details["takeover"] is True and details["rolledOver"] is False
        plans = _active_plans(db, ids["learner"])
        assert str(plans[0]["calendar_id"]) == new["calendarId"]
        # The new owner is live: the old connection, back or not, is refused.
        _connection(db, CONN, "active")
        back = _import(db, _body(ids))
        assert back["outcome"] == "skipped" and back["reason"] == "other_lms_source_owns_calendar"
        assert _import(db, reconnect)["outcome"] == "unchanged"
    finally:
        db.close()


def test_a_disconnected_connection_that_a_late_sync_flipped_to_error_is_still_gone(ids):
    """A sync in flight at the disconnect can fail afterwards and set the
    row to ``error``; its ``disconnected_at`` still says it is gone."""
    db = SessionLocal()
    try:
        assert _import(db, _body(ids))["outcome"] == "published"
        _connection(db, CONN, "error", disconnected=True)
        taken = _import(db, _body(ids, connection=OTHER_CONN, course="202"))
        assert taken["outcome"] == "published"
        newest = _classroom_rows(db, ids["classroom"])[0]
        assert newest["source_ref"]["connectionId"] == OTHER_CONN
    finally:
        db.close()


def test_a_dead_connection_never_lets_an_import_override_a_wider_or_hand_entered_calendar(ids):
    db = SessionLocal()
    try:
        _import(db, _body(ids))
        school_cal = _scope_calendar(ids["tenant"], title_prefix="School")
        school = _put(db, "SCHOOL", ids["school"], school_cal)
        assert school["lmsCalendarsYielded"] == 1
        _connection(db, CONN, "disconnected")
        out = _import(db, _body(ids, connection=OTHER_CONN))
        assert out["outcome"] == "skipped" and out["reason"] == "wider_calendar_governs"
        assert out["governedBy"] == {"scopeType": "SCHOOL", "calendarId": school["calendarId"]}
        room_cal = _scope_calendar(ids["tenant"], title_prefix="Room")
        manual = _put(db, "CLASSROOM", ids["classroom"], room_cal)
        out = _import(db, _body(ids, connection=OTHER_CONN))
        assert out["outcome"] == "skipped" and out["reason"] == "manual_calendar_exists"
        assert out["calendarId"] == manual["calendarId"]
    finally:
        db.close()


def test_the_owner_lookup_is_tenant_scoped_and_survives_a_malformed_connection_id(ids):
    db = SessionLocal()
    try:
        _import(db, _body(ids))
        # Live, but another tenant's: it never holds this tenant's classroom.
        _connection(db, CONN, "active", tenant_id=ids["other_tenant"])
        taken = _import(db, _body(ids, connection=OTHER_CONN))
        assert taken["outcome"] == "published"
        # A stored owner id that is no uuid names no connection: a takeover,
        # never a 503.
        db.execute(
            text("""UPDATE school_calendars
                    SET source_ref = jsonb_set(source_ref, '{connectionId}', '"not-a-uuid"')
                    WHERE id = CAST(:id AS uuid)"""),
            {"id": taken["calendarId"]},
        )
        db.commit()
        again = _import(db, _body(ids))
        assert again["outcome"] == "published"
        assert _classroom_rows(db, ids["classroom"])[0]["source_ref"]["connectionId"] == CONN
    finally:
        db.close()


# ---------------------------------------------------------------------------
# 3. School and district calendars govern
# ---------------------------------------------------------------------------


def test_a_school_calendar_with_terms_governs_and_the_import_is_skipped(ids):
    db = SessionLocal()
    try:
        # A term-less school calendar (closures only) does NOT govern terms.
        _put(db, "SCHOOL", ids["school"], _scope_calendar(ids["tenant"], title_prefix="Closures", terms=False,
                                                           breaks=[{"name": "Fair day", "kind": "holiday",
                                                                    "start_date": _dates()["t1"][0].isoformat(),
                                                                    "end_date": _dates()["t1"][0].isoformat()}]))
        school = _put(db, "SCHOOL", ids["school"], _scope_calendar(ids["tenant"], title_prefix="School"))
        out = _import(db, _body(ids))
        assert out["outcome"] == "skipped" and out["reason"] == "wider_calendar_governs"
        assert out["governedBy"] == {"scopeType": "SCHOOL", "calendarId": school["calendarId"]}
        assert out["fingerprint"] and _classroom_rows(db, ids["classroom"]) == []
        assert _lms_counter("canvas_lms", "skipped", "wider_calendar_governs") >= 1
    finally:
        db.close()


def test_a_district_calendar_governs_through_the_childs_district(ids):
    db = SessionLocal()
    try:
        district = _put(db, "DISTRICT", ids["district"], _scope_calendar(ids["tenant"], title_prefix="District"))
        out = _import(db, _body(ids))
        assert out["outcome"] == "skipped" and out["reason"] == "wider_calendar_governs"
        assert out["governedBy"] == {"scopeType": "DISTRICT", "calendarId": district["calendarId"]}
    finally:
        db.close()


def test_an_lms_calendar_yields_when_a_wider_calendar_with_terms_exists(ids, refreshes):
    db = SessionLocal()
    try:
        first = _import(db, _body(ids))
        # A school calendar written outside the publish path (pre-IX03 data):
        # the next import notices and hands the classroom back.
        school_cal = str(uuid.uuid4())
        db.execute(
            text("""INSERT INTO school_calendars (id, tenant_id, scope_type, scope_id, name, timezone)
                    VALUES (:id, :tid, 'SCHOOL', :sid, 'Legacy school', 'America/Chicago')"""),
            {"id": school_cal, "tid": ids["tenant"], "sid": ids["school"]},
        )
        d = _dates()
        db.execute(
            text("""INSERT INTO school_calendar_terms (calendar_id, term_number, title, start_date, end_date)
                    VALUES (:cid, 1, 'Legacy year', :s, :e)"""),
            {"cid": school_cal, "s": d["t1"][0], "e": d["t2"][1]},
        )
        db.commit()
        refreshes.clear()
        out = _import(db, _body(ids))
        assert out["outcome"] == "yielded"
        assert out["governedBy"] == {"scopeType": "SCHOOL", "calendarId": school_cal}
        assert out["pacingRefresh"]["failed"] == 0
        assert refreshes == [{"learners": [ids["learner"]], "reason": "calendar_imported"}]
        newest = _classroom_rows(db, ids["classroom"])[0]
        assert str(newest["id"]) == out["calendarId"]
        assert newest["source"] == "lms" and (newest["term_count"], newest["break_count"]) == (0, 0)
        assert newest["source_ref"]["yieldedTo"] == out["governedBy"]
        # The yield row carries the governing calendar's zone, not the course's.
        assert newest["timezone"] == "America/Chicago"
        assert newest["source_ref"]["fingerprint"] == first["fingerprint"]
        # Idempotent: already handed back.
        again = _import(db, _body(ids))
        assert again["outcome"] == "skipped" and again["reason"] == "wider_calendar_governs"
        assert len(_classroom_rows(db, ids["classroom"])) == 2
    finally:
        db.close()


def test_a_school_publish_yields_the_lms_calendar_and_the_child_gets_the_school_terms(ids, audits):
    from brain_svc.routes.pacing import get_scope_calendar
    from brain_svc.services.calendar_resolution import resolve_effective_calendar

    db = SessionLocal()
    try:
        lms = _import(db, _body(ids))
        eff = resolve_effective_calendar(db, ids["learner"])
        assert eff["scope"]["type"] == "CLASSROOM"
        assert [b["name"] for b in eff["breaks"]] == ["Winter Break"]

        # A closures-only school calendar never takes the classroom's terms.
        empty = _put(db, "SCHOOL", ids["school"], _scope_calendar(ids["tenant"], title_prefix="X", terms=False))
        assert empty["lmsCalendarsYielded"] == 0
        assert str(_classroom_rows(db, ids["classroom"])[0]["id"]) == lms["calendarId"]

        school = _put(db, "SCHOOL", ids["school"], _scope_calendar(ids["tenant"], title_prefix="School"))
        assert school["lmsCalendarsYielded"] == 1
        published = [a for a in audits if a["resource_id"] == school["calendarId"]]
        assert published[0]["details"]["lmsCalendarsYielded"] == 1

        newest = _classroom_rows(db, ids["classroom"])[0]
        assert newest["source"] == "lms" and newest["term_count"] == 0
        assert newest["source_ref"]["yieldedTo"] == {"scopeType": "SCHOOL", "calendarId": school["calendarId"]}
        assert newest["timezone"] == "America/Chicago"  # the school's zone (the course's is New York)
        got = asyncio.run(get_scope_calendar("CLASSROOM", ids["classroom"], db=db, auth=_Auth()))
        assert got["calendar"]["sourceRef"]["yieldedTo"]["scopeType"] == "SCHOOL"

        eff = resolve_effective_calendar(db, ids["learner"])
        assert eff["scope"] == {"type": "SCHOOL", "id": ids["school"]}
        assert [t["title"] for t in eff["terms"]] == ["School Fall", "School Spring"]
        assert "Winter Break" not in [b["name"] for b in eff["breaks"]]
        plans = _active_plans(db, ids["learner"])
        assert str(plans[0]["calendar_id"]) == school["calendarId"]

        out = _import(db, _body(ids, events=_events(winter_shift_days=7)))
        assert out["outcome"] == "skipped" and out["reason"] == "wider_calendar_governs"
    finally:
        db.close()


def test_when_the_wider_calendar_stops_governing_the_lms_calendar_returns(ids):
    db = SessionLocal()
    try:
        first = _import(db, _body(ids))
        _put(db, "SCHOOL", ids["school"], _scope_calendar(ids["tenant"], title_prefix="School"))
        # The school replaces its calendar with a term-less one: its terms no
        # longer govern, so the same LMS calendar publishes again (a yield
        # row never answers "unchanged").
        _put(db, "SCHOOL", ids["school"], _scope_calendar(ids["tenant"], title_prefix="X", terms=False))
        out = _import(db, _body(ids))
        assert out["outcome"] == "published"
        assert out["fingerprint"] == first["fingerprint"] and out["calendarId"] != first["calendarId"]
        assert _classroom_rows(db, ids["classroom"])[0]["term_count"] == 2
    finally:
        db.close()


def test_a_yielded_lms_calendar_never_shields_the_child_from_the_school_calendar(ids):
    """Only a scope's NEWEST row shields a learner from a wider publish: the
    LMS classroom calendar a yield row superseded no longer does."""
    db = SessionLocal()
    try:
        lms = _import(db, _body(ids))
        assert str(_active_plans(db, ids["learner"])[0]["calendar_id"]) == lms["calendarId"]
        school_cal = _scope_calendar(ids["tenant"], title_prefix="School")
        school = _put(db, "SCHOOL", ids["school"], school_cal)
        assert school["lmsCalendarsYielded"] == 1
        assert school["pacingPlansFlagged"] == 1
        assert str(_active_plans(db, ids["learner"])[0]["calendar_id"]) == school["calendarId"]
        # A current classroom calendar with terms still shields the child.
        _put(db, "CLASSROOM", ids["classroom"], _scope_calendar(ids["tenant"], title_prefix="Room"))
        again = _put(db, "SCHOOL", ids["school"], _scope_calendar(ids["tenant"], title_prefix="S2"))
        assert again["lmsCalendarsYielded"] == 0 and again["pacingPlansFlagged"] == 0
    finally:
        db.close()


def test_the_nightly_repair_reads_only_each_scopes_newest_calendar(ids):
    from brain_svc.services.pacing_refresh import _repair_candidates

    db = SessionLocal()
    try:
        d = _dates()
        old_lms = str(uuid.uuid4())
        db.execute(
            text("""INSERT INTO school_calendars (id, tenant_id, scope_type, scope_id, name, timezone,
                                                  source, created_at, updated_at)
                    VALUES (:id, :tid, 'CLASSROOM', :cid, 'Old LMS', :tz, 'lms',
                            clock_timestamp() - interval '1 hour', clock_timestamp())"""),
            {"id": old_lms, "tid": ids["tenant"], "cid": ids["classroom"], "tz": TZ},
        )
        db.execute(
            text("""INSERT INTO school_calendar_terms (calendar_id, term_number, title, start_date, end_date)
                    VALUES (:cid, 1, 'Year', :s, :e)"""),
            {"cid": old_lms, "s": d["t1"][0], "e": d["t2"][1]},
        )
        db.commit()
        assert ids["learner"] in _repair_candidates(db, None, 100_000)
        # A newer zero-term row (a yield) supersedes it: no terms govern.
        db.execute(
            text("""INSERT INTO school_calendars (id, tenant_id, scope_type, scope_id, name, timezone,
                                                  source, created_at, updated_at)
                    VALUES (:id, :tid, 'CLASSROOM', :cid, 'Yielded', :tz, 'lms',
                            clock_timestamp(), clock_timestamp())"""),
            {"id": str(uuid.uuid4()), "tid": ids["tenant"], "cid": ids["classroom"], "tz": TZ},
        )
        db.commit()
        assert ids["learner"] not in _repair_candidates(db, None, 100_000)
    finally:
        db.rollback()
        db.close()


def test_after_a_yield_the_classroom_syllabus_is_laid_on_the_school_calendar(ids):
    from brain_svc.services.unit_pacing import compute_and_store_version_unit_pacing

    db = SessionLocal()
    try:
        _import(db, _body(ids))
        school = _put(db, "SCHOOL", ids["school"], _scope_calendar(ids["tenant"], title_prefix="School"))
        assert school["lmsCalendarsYielded"] == 1
        record = compute_and_store_version_unit_pacing(db, ids["version"], tenant_id=ids["tenant"])
        db.rollback()
        assert record["calendarScope"] == {"type": "SCHOOL", "id": ids["school"]}
        assert record["degradedReason"] is None
    finally:
        db.close()


def _school_learner_elsewhere(db, ids, district_id: str, *, enrol: bool = False) -> str:
    """Another learner of the fixture's school, in another district — NOT in
    the classroom unless ``enrol`` (deleted with the tenant by the fixture)."""
    user_id, learner_id = str(uuid.uuid4()), str(uuid.uuid4())
    db.execute(
        text("""INSERT INTO users (id, tenant_id, email, name, role)
                VALUES (:id, :tid, :email, 'IX03 other', 'LEARNER')"""),
        {"id": user_id, "tid": ids["tenant"], "email": f"ix03-{user_id}@test.local"},
    )
    db.execute(
        text("""INSERT INTO learners
                    (id, tenant_id, user_id, parent_id, name, grade_level, school_id, district_id,
                     affiliation_status, schooling_mode)
                VALUES (:id, :tid, :uid, :pid, 'IX03 other kid', '5', :sid, :did, 'confirmed',
                        'in_school')"""),
        {"id": learner_id, "tid": ids["tenant"], "uid": user_id, "pid": ids["parent"],
         "sid": ids["school"], "did": district_id},
    )
    if enrol:
        db.execute(
            text(
                "INSERT INTO classroom_enrollments (classroom_id, learner_id) VALUES (:cid, :lid)"
            ),
            {"cid": ids["classroom"], "lid": learner_id},
        )
    db.commit()
    return learner_id


def test_after_a_district_yield_the_classroom_syllabus_is_laid_on_the_classrooms_district(ids):
    """The district a classroom's syllabus falls back to is the one the yield
    decision used — the classroom's live learners' districts
    (``select_wider_calendar``), not "the one district every learner of the
    school shares": this school's learners span two districts, so that rule
    found none and laid the syllabus on the zero-term yield row."""
    from brain_svc.services.unit_pacing import compute_and_store_version_unit_pacing

    db = SessionLocal()
    try:
        d2 = f"ix03-lea2-{ids['tenant'][:8]}"
        _school_learner_elsewhere(db, ids, d2)
        _import(db, _body(ids))
        district = _put(db, "DISTRICT", ids["district"], _scope_calendar(ids["tenant"], title_prefix="District"))
        assert district["lmsCalendarsYielded"] == 1
        newest = _classroom_rows(db, ids["classroom"])[0]
        assert newest["term_count"] == 0
        assert newest["source_ref"]["yieldedTo"] == {"scopeType": "DISTRICT", "calendarId": district["calendarId"]}
        # Another district's calendar with terms does not govern this classroom.
        _put(db, "DISTRICT", d2, _scope_calendar(ids["tenant"], title_prefix="Other district"))

        record = compute_and_store_version_unit_pacing(db, ids["version"], tenant_id=ids["tenant"])
        db.rollback()
        assert record["calendarScope"] == {"type": "DISTRICT", "id": ids["district"]}
        assert record["calendarId"] == district["calendarId"]
        assert record["degradedReason"] is None
    finally:
        db.close()


def test_a_classroom_spanning_districts_lays_its_syllabus_on_the_newest_district_with_terms(ids):
    """A classroom whose live learners are in d1 AND d2 is governed by the
    newest district calendar with terms among them (``select_wider_calendar``,
    the rule the yield decision and family ``widerCalendarForClassroom``
    use), never by district-id order: d2 publishing after d1 moves the
    syllabus to d2, and a newer d1 calendar moves it back."""
    from brain_svc.services.unit_pacing import compute_and_store_version_unit_pacing
    from brain_svc.services.wider_calendar import classroom_district_ids, classroom_wider_calendar

    db = SessionLocal()
    try:
        d2 = f"ix03-lea2-{ids['tenant'][:8]}"
        _school_learner_elsewhere(db, ids, d2, enrol=True)
        assert classroom_district_ids(db, ids["tenant"], ids["classroom"]) == sorted(
            [ids["district"], d2]
        )
        _import(db, _body(ids))
        d1_cal = _put(
            db, "DISTRICT", ids["district"], _scope_calendar(ids["tenant"], title_prefix="D1")
        )
        assert d1_cal["lmsCalendarsYielded"] == 1
        d2_cal = _put(db, "DISTRICT", d2, _scope_calendar(ids["tenant"], title_prefix="D2"))

        record = compute_and_store_version_unit_pacing(db, ids["version"], tenant_id=ids["tenant"])
        db.rollback()
        assert record["calendarScope"] == {"type": "DISTRICT", "id": d2}
        assert record["calendarId"] == d2_cal["calendarId"]
        assert record["degradedReason"] is None
        wider = classroom_wider_calendar(
            db,
            ids["tenant"],
            ids["school"],
            classroom_district_ids(db, ids["tenant"], ids["classroom"]),
        )
        assert wider is not None and str(wider["id"]) == d2_cal["calendarId"]

        d1_newer = _put(
            db, "DISTRICT", ids["district"], _scope_calendar(ids["tenant"], title_prefix="D1 v2")
        )
        record = compute_and_store_version_unit_pacing(db, ids["version"], tenant_id=ids["tenant"])
        db.rollback()
        assert record["calendarScope"] == {"type": "DISTRICT", "id": ids["district"]}
        assert record["calendarId"] == d1_newer["calendarId"]
    finally:
        db.close()


def test_a_termless_district_calendar_still_lends_its_breaks_to_a_classroom_syllabus(ids):
    """No calendar anywhere has terms for this classroom (no CLASSROOM or
    SCHOOL row; its one learner district publishes only a closure), so no
    wider calendar governs by the import rule — yet that district row still
    lends its breaks and timezone to the classroom's shared unit dates, the
    same row a teacher publish (CLASSROOM + LEARNER rows) resolves through
    the learner's own chain (``select_term_calendar``'s most-specific
    fallback), so the two never lay one classroom's syllabus differently.
    The school's learners span two districts and the tenant has two
    district series, so neither "the school's one district" nor the tenant
    tier can supply it."""
    from brain_svc.services.unit_pacing import compute_and_store_version_unit_pacing

    db = SessionLocal()
    try:
        d = _dates()
        d2 = f"ix03-lea2-{ids['tenant'][:8]}"
        _school_learner_elsewhere(db, ids, d2)
        winter = {
            "name": "District closure",
            "kind": "break",
            "start_date": d["winter"][0].isoformat(),
            "end_date": d["winter"][1].isoformat(),
        }
        d1_cal = _put(
            db,
            "DISTRICT",
            ids["district"],
            _scope_calendar(ids["tenant"], title_prefix="D1", terms=False, breaks=[winter]),
        )
        # Another district's calendar with terms governs none of this classroom.
        _put(db, "DISTRICT", d2, _scope_calendar(ids["tenant"], title_prefix="D2"))
        # Two 6-week units starting three weeks before the closure cross it.
        db.execute(
            text(
                "UPDATE curriculum_versions SET effective_from = :d WHERE id = CAST(:vid AS uuid)"
            ),
            {"d": d["winter"][0] - timedelta(weeks=3), "vid": ids["version"]},
        )
        db.commit()

        record = compute_and_store_version_unit_pacing(db, ids["version"], tenant_id=ids["tenant"])
        db.rollback()
        assert record["calendarScope"] == {"type": "DISTRICT", "id": ids["district"]}
        assert record["calendarId"] == d1_cal["calendarId"]
        assert record["degradedReason"] is None
        assert record["skippedBreakWeeks"] == 2

        # The teacher-publish shape: the same version also assigned to the
        # classroom's learner.
        db.execute(
            text("""INSERT INTO curriculum_assignments
                        (id, curriculum_version_id, tenant_id, scope_type, scope_id, subject,
                         effective_from, precedence, status, assigned_by)
                    VALUES (:id, :vid, :tid, 'LEARNER', :lid, 'math', '2026-01-01', 0,
                            'active', :actor)"""),
            {
                "id": str(uuid.uuid4()),
                "vid": ids["version"],
                "tid": ids["tenant"],
                "lid": ids["learner"],
                "actor": ids["teacher"],
            },
        )
        db.commit()
        published = compute_and_store_version_unit_pacing(
            db, ids["version"], tenant_id=ids["tenant"]
        )
        db.rollback()
        assert published["calendarId"] == record["calendarId"]
        assert published["units"] == record["units"]
    finally:
        db.close()


def test_after_a_yield_the_superseded_lms_break_is_no_longer_the_learners(ids):
    """A holiday plan targets only a break of each governing scope's NEWEST
    calendar: once the school calendar made the LMS classroom calendar yield,
    the LMS row's Winter Break (and the row itself) is refused, as family-svc
    refuses it on preview and create."""
    from fastapi import HTTPException

    from brain_svc.routes.pacing import HolidayPlanRecommendRequest, recommend_holiday_plan

    db = SessionLocal()
    try:
        lms = _import(db, _body(ids))
        old_break = str(
            db.execute(
                text("SELECT id FROM school_calendar_breaks WHERE calendar_id = CAST(:cid AS uuid)"),
                {"cid": lms["calendarId"]},
            ).scalar_one()
        )
        before = asyncio.run(recommend_holiday_plan(
            ids["learner"], HolidayPlanRecommendRequest(break_id=old_break), db=db, auth=_Auth()))
        assert before["breakRef"]["breakId"] == old_break

        winter = {"name": "School winter break", "kind": "break",
                  "start_date": _dates()["winter"][0].isoformat(),
                  "end_date": _dates()["winter"][1].isoformat()}
        school = _put(db, "SCHOOL", ids["school"],
                      _scope_calendar(ids["tenant"], title_prefix="School", breaks=[winter]))
        assert school["lmsCalendarsYielded"] == 1

        with pytest.raises(HTTPException) as exc:
            asyncio.run(recommend_holiday_plan(
                ids["learner"], HolidayPlanRecommendRequest(break_id=old_break), db=db, auth=_Auth()))
        assert exc.value.status_code == 404
        with pytest.raises(HTTPException) as exc:
            asyncio.run(recommend_holiday_plan(
                ids["learner"], HolidayPlanRecommendRequest(calendar_id=lms["calendarId"]),
                db=db, auth=_Auth()))
        assert exc.value.status_code == 404
        # The governing school calendar's break is still the learner's.
        school_break = str(
            db.execute(
                text("SELECT id FROM school_calendar_breaks WHERE calendar_id = CAST(:cid AS uuid)"),
                {"cid": school["calendarId"]},
            ).scalar_one()
        )
        after = asyncio.run(recommend_holiday_plan(
            ids["learner"], HolidayPlanRecommendRequest(break_id=school_break), db=db, auth=_Auth()))
        assert after["breakRef"]["calendarId"] == school["calendarId"]
        assert after["breakRef"]["breakId"] == school_break
    finally:
        db.close()


# ---------------------------------------------------------------------------
# 4. Refusals and honest skips
# ---------------------------------------------------------------------------


def test_refusals_touch_nothing(ids):
    from fastapi import HTTPException

    db = SessionLocal()
    try:
        with pytest.raises(HTTPException) as exc:
            _import(db, _body(ids), role="DISTRICT_ADMIN")
        assert exc.value.status_code == 403
        with pytest.raises(HTTPException) as exc:
            _import(db, _body(ids), x_tenant_id=ids["other_tenant"])
        assert exc.value.status_code == 403 and exc.value.detail == "tenant mismatch"
        # Another tenant's classroom, named under this tenant → 404.
        with pytest.raises(HTTPException) as exc:
            _import(db, _body(ids, classroom=ids["other_classroom"]))
        assert exc.value.status_code == 404 and exc.value.detail == "classroom not found"
        with pytest.raises(HTTPException) as exc:
            _import(db, _body(ids, classroom=str(uuid.uuid4())))
        assert exc.value.status_code == 404
        assert _classroom_rows(db, ids["classroom"]) == []
        assert _classroom_rows(db, ids["other_classroom"]) == []
    finally:
        db.close()


def test_no_terms_and_invalid_terms_are_skipped_and_a_bad_timezone_defaults(ids):
    db = SessionLocal()
    try:
        none = _import(db, _body(ids, terms=[]))
        assert none["outcome"] == "skipped" and none["reason"] == "no_term_dates"
        assert none["fingerprint"] is None
        assert [s["item"] for s in none["skipped"]] == ["Picture Day"]

        d = _dates()
        overlap = _terms()
        overlap[1] = {**overlap[1], "startDate": (d["t1"][1] - timedelta(days=5)).isoformat()}
        bad = _import(db, _body(ids, terms=overlap))
        assert bad["outcome"] == "skipped" and bad["reason"] == "validation_failed"
        assert any("overlap" in p for p in bad["problems"])
        assert _classroom_rows(db, ids["classroom"]) == []

        out = _import(db, _body(ids, tz="Mars/Olympus_Mons"))
        assert out["outcome"] == "published" and out["warnings"] == ["timezone_defaulted"]
        row = _classroom_rows(db, ids["classroom"])[0]
        assert row["timezone"] == "America/Chicago"
        assert row["source_ref"]["timezoneSource"] == "default"
    finally:
        db.close()


def test_google_classroom_never_publishes_a_calendar(ids):
    db = SessionLocal()
    try:
        body = _body(ids)
        body["source"] = {**body["source"], "provider": "google_classroom"}
        out = _import(db, body)
        assert out["outcome"] == "skipped" and out["reason"] == "no_term_dates"
        assert out["fingerprint"] is None
        assert _classroom_rows(db, ids["classroom"]) == []
        assert _lms_counter("google_classroom", "skipped", "no_term_dates") >= 1
    finally:
        db.close()


def test_get_reads_only_the_callers_tenant(ids):
    from brain_svc.routes.pacing import get_scope_calendar

    db = SessionLocal()
    try:
        _import(db, _body(ids))
        foreign = asyncio.run(get_scope_calendar(
            "CLASSROOM", ids["classroom"], db=db, auth=_Auth("DISTRICT_ADMIN", tenant_id=ids["other_tenant"])))
        assert foreign == {"scope": {"type": "CLASSROOM", "id": ids["classroom"]}, "calendar": None}
        own = asyncio.run(get_scope_calendar(
            "CLASSROOM", ids["classroom"], db=db, auth=_Auth("DISTRICT_ADMIN", tenant_id=ids["tenant"])))
        assert own["calendar"]["source"] == "lms"
        assert own["calendar"]["sourceRef"]["externalCourseId"] == "101"
    finally:
        db.close()


def test_get_reports_a_hand_entered_calendar_as_manual(ids):
    from brain_svc.routes.pacing import get_scope_calendar

    db = SessionLocal()
    try:
        _put(db, "CLASSROOM", ids["classroom"], _scope_calendar(ids["tenant"], title_prefix="Room"))
        got = asyncio.run(get_scope_calendar("CLASSROOM", ids["classroom"], db=db, auth=_Auth()))
        assert got["calendar"]["source"] == "manual" and got["calendar"]["sourceRef"] is None
    finally:
        db.close()


# ---------------------------------------------------------------------------
# 5. The locks the precedence rule relies on
# ---------------------------------------------------------------------------


def test_the_import_and_a_hand_entered_classroom_publish_share_the_classroom_lock(ids):
    impatient = sessionmaker(bind=create_engine(DB_URL, connect_args={"options": "-c lock_timeout=300"}))
    holder = SessionLocal()
    waiter = impatient()
    try:
        holder.execute(
            text("SELECT pg_advisory_xact_lock(hashtextextended(:k, 0))"),
            {"k": f"lms-calendar:{ids['classroom']}"},
        )
        from fastapi import HTTPException

        with pytest.raises(HTTPException) as exc:
            _import(waiter, _body(ids))
        assert exc.value.status_code == 503  # lock wait timed out → rolled back, retry
        with pytest.raises(OperationalError):
            _put(waiter, "CLASSROOM", ids["classroom"], _scope_calendar(ids["tenant"], title_prefix="Room"))
        waiter.rollback()
        holder.rollback()
        assert _import(waiter, _body(ids))["outcome"] == "published"
    finally:
        holder.close()
        waiter.close()


def test_a_school_publish_excludes_imports_under_its_scope(ids):
    impatient = sessionmaker(bind=create_engine(DB_URL, connect_args={"options": "-c lock_timeout=300"}))
    holder = SessionLocal()
    waiter = impatient()
    try:
        # What _yield_lms_classroom_calendars holds while it hands classrooms back.
        holder.execute(
            text("SELECT pg_advisory_xact_lock(hashtextextended(:k, 0))"),
            {"k": f"lms-calendar-scope:{ids['tenant']}:SCHOOL:{ids['school']}"},
        )
        from fastapi import HTTPException

        with pytest.raises(HTTPException) as exc:
            _import(waiter, _body(ids))
        assert exc.value.status_code == 503
        holder.rollback()
        # Imports share the scope lock with each other.
        holder.execute(
            text("SELECT pg_advisory_xact_lock_shared(hashtextextended(:k, 0))"),
            {"k": f"lms-calendar-scope:{ids['tenant']}:SCHOOL:{ids['school']}"},
        )
        assert _import(waiter, _body(ids))["outcome"] == "published"
        holder.rollback()
    finally:
        holder.close()
        waiter.close()


def _waiting_on(db, key: str) -> bool:
    """Whether some session of this database waits on advisory lock ``key``."""
    return bool(
        db.execute(
            text("""SELECT count(*) FROM pg_locks l, (SELECT hashtextextended(:k, 0) AS h) x
                    WHERE l.locktype = 'advisory' AND NOT l.granted
                      AND l.database = (SELECT oid FROM pg_database WHERE datname = current_database())
                      AND l.classid::bigint = ((x.h >> 32) & 4294967295)
                      AND l.objid::bigint = (x.h & 4294967295)"""),
            {"k": key},
        ).scalar()
    )


def test_a_school_publish_never_buries_an_in_flight_hand_entered_classroom_calendar(ids):
    """Two real sessions (IX03 review): a person's classroom publish holds
    the classroom lock and has written its row; a concurrent SCHOOL publish
    with terms must wait for it, re-read the classroom and yield nothing —
    the person's calendar stays current, and no later import replaces it."""
    person = SessionLocal()
    probe = SessionLocal()
    try:
        assert _import(probe, _body(ids))["outcome"] == "published"
        key = f"lms-calendar:{ids['classroom']}"
        # What _publish_scope_calendar holds mid-way through a hand-entered
        # CLASSROOM publish: the classroom lock, its row written, uncommitted.
        person.execute(text("SELECT pg_advisory_xact_lock(hashtextextended(:k, 0))"), {"k": key})
        manual_id = str(uuid.uuid4())
        person.execute(
            text("""INSERT INTO school_calendars (id, tenant_id, scope_type, scope_id, name, timezone,
                                                  source, created_at, updated_at)
                    VALUES (:id, :tid, 'CLASSROOM', :cid, 'Room calendar', 'America/Chicago',
                            'manual', clock_timestamp(), clock_timestamp())"""),
            {"id": manual_id, "tid": ids["tenant"], "cid": ids["classroom"]},
        )
        d = _dates()
        person.execute(
            text("""INSERT INTO school_calendar_terms (calendar_id, term_number, title, start_date, end_date)
                    VALUES (:cid, 1, 'Room year', :s, :e)"""),
            {"cid": manual_id, "s": d["t1"][0], "e": d["t2"][1]},
        )

        result: dict = {}

        def _school_publish() -> None:
            db = SessionLocal()
            try:
                result["out"] = _put(db, "SCHOOL", ids["school"], _scope_calendar(ids["tenant"], title_prefix="School"))
            except Exception as exc:  # surfaced by the assertions below
                result["error"] = exc
            finally:
                db.close()

        worker = threading.Thread(target=_school_publish, daemon=True)
        worker.start()
        deadline = time.monotonic() + 20
        while not _waiting_on(probe, key):
            probe.rollback()
            assert worker.is_alive(), f"the school publish never waited on the classroom lock: {result}"
            assert time.monotonic() < deadline, "the school publish neither waited nor finished"
            time.sleep(0.05)
        probe.rollback()
        person.commit()
        worker.join(timeout=60)
        assert not worker.is_alive() and "error" not in result, result
        assert result["out"]["lmsCalendarsYielded"] == 0

        rows = _classroom_rows(probe, ids["classroom"])
        assert str(rows[0]["id"]) == manual_id and rows[0]["source"] == "manual"
        assert not any((r["source_ref"] or {}).get("yieldedTo") for r in rows)
        # The school drops its terms; Classroom Sync runs again: the person wins.
        _put(probe, "SCHOOL", ids["school"], _scope_calendar(ids["tenant"], title_prefix="X", terms=False))
        out = _import(probe, _body(ids))
        assert out["outcome"] == "skipped" and out["reason"] == "manual_calendar_exists"
        assert str(_classroom_rows(probe, ids["classroom"])[0]["id"]) == manual_id
    finally:
        person.rollback()
        probe.rollback()
        person.close()
        probe.close()
