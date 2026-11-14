"""BX08 item 1 — pacing plans EXIST, real Postgres (brain-lifecycle).

Against the migrated schema:

  1. publishing a district calendar CREATES the plan of every school-bound
     learner it governs, from the published curriculum (no model call), with
     break weeks for the 2-week winter break and summer weeks for June-Aug;
     a second identical refresh writes nothing; a corrected calendar re-lays
     the future while elapsed weeks stay byte-identical;
  2. a classroom join (``pacing.refresh.requested`` via the outbox route)
     creates the joining learner's plan;
  3. a curriculum publication event creates the plan for the new subject;
  4. a family learning period (term-less LEARNER calendar) adds its break
     days to the plan while the district's terms stay in force;
  5. homeschool learners and learners without a calendar are untouched;
  6. the nightly repair pass is idempotent (second pass writes nothing);
  7. the summer bridge preview band is one step ahead of the CHILD's level;
  8. (IX03) a configured service logger never rolls a new plan back; a plan
     laid during the break starts on Term 2's first unit and re-anchors when
     the district moves Term 2's first day, keeps Term 2 once a week has
     elapsed, and a generated plan keeps the start a person chose and is
     laid whole.

Calendar dates are relative to today (term 1 began ten weeks ago) so the
suite stays valid whenever it runs; the routes use the learner's "today".
Skips without a database (AIVO_TEST_DATABASE_URL / DATABASE_URL).
"""

from __future__ import annotations

import asyncio
import json
import os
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
    from sqlalchemy.orm import sessionmaker

    engine = create_engine(DB_URL)
    SessionLocal = sessionmaker(bind=engine)

TZ = "America/Chicago"


def _today() -> date:
    from brain_svc.services.curriculum_resolver import _today_in_timezone

    return date.fromisoformat(_today_in_timezone(TZ))


def _dates() -> dict:
    today = _today()
    base = today - timedelta(days=today.weekday()) - timedelta(weeks=10)  # a Monday
    t1_start = base
    t1_end = base + timedelta(weeks=18) - timedelta(days=3)  # Friday, week 18
    winter_start = base + timedelta(weeks=18)
    winter_end = winter_start + timedelta(days=11)  # two weeks, Mon..Fri
    t2_start = winter_start + timedelta(weeks=2)
    t2_end = t2_start + timedelta(weeks=20) - timedelta(days=3)
    summer_start = t2_start + timedelta(weeks=20)
    summer_end = summer_start + timedelta(weeks=11) - timedelta(days=3)
    return {
        "today": today,
        "t1": (t1_start, t1_end),
        "winter": (winter_start, winter_end),
        "t2": (t2_start, t2_end),
        "summer": (summer_start, summer_end),
    }


def _calendar_input(ids: dict, *, winter_shift_weeks: int = 0):
    from brain_svc.routes.pacing import BreakInput, ScopeCalendarInput, TermInput

    d = _dates()
    ws, we = d["winter"]
    shift = timedelta(weeks=winter_shift_weeks)
    return ScopeCalendarInput(
        name="BX08 district 26-27",
        academic_year="2026-27",
        timezone=TZ,
        tenant_id=ids["tenant"],
        terms=[
            TermInput(
                term_number=1,
                title="Fall",
                start_date=d["t1"][0].isoformat(),
                end_date=d["t1"][1].isoformat(),
            ),
            TermInput(
                term_number=2,
                title="Spring",
                start_date=d["t2"][0].isoformat(),
                end_date=d["t2"][1].isoformat(),
            ),
        ],
        breaks=[
            BreakInput(
                kind="break",
                name="Winter break",
                start_date=(ws + shift).isoformat(),
                end_date=(we + shift).isoformat(),
            ),
            BreakInput(
                kind="summer",
                name="Summer",
                start_date=d["summer"][0].isoformat(),
                end_date=d["summer"][1].isoformat(),
            ),
        ],
    )


class _Auth:
    def __init__(self, role: str = "service", tenant_id: str | None = None):
        self.role = role
        self.sub = "bx08-lifecycle"
        self.user_id = "bx08-lifecycle"
        self.tenant_id = tenant_id


@pytest.fixture(autouse=True)
def _no_audit_network(monkeypatch):
    async def _noop(**_kwargs):
        return None

    import brain_svc.routes.pacing as pacing_routes

    monkeypatch.setattr(pacing_routes, "emit_brain_audit", _noop)


@pytest.fixture(autouse=True)
def _no_catalogue_network(monkeypatch):
    """The zip-jurisdiction catalogue is curriculum-svc; offline here it
    answers no units (the same answer an unseeded jurisdiction gives)."""

    async def _no_units(*_a, **_k):
        return []

    import brain_svc.services.pacing_refresh as refresh

    monkeypatch.setattr(refresh, "fetch_grade_units", _no_units)


UNITS = [("u1", "Place value", 4), ("u2", "Multiply and divide", 4), ("u3", "Fractions", 4)]


@pytest.fixture()
def ids():
    ids = {
        k: str(uuid.uuid4())
        for k in (
            "tenant",
            "school",
            "classroom",
            "parent",
            "teacher",
            "source",
            "version",
            "assignment",
            "u1",
            "u2",
            "u3",
            "o1",
            "o2",
            "o3",
        )
    }
    ids["district"] = f"bx08-lc-{ids['tenant'][:8]}"
    ids["district_none"] = f"bx08-lc-none-{ids['tenant'][:8]}"
    for k in ("l1", "l2", "l3", "l4"):
        ids[k] = str(uuid.uuid4())
        ids[f"{k}_user"] = str(uuid.uuid4())
    db = SessionLocal()
    try:
        db.execute(
            text(
                "INSERT INTO tenants (id, name, settings) VALUES (:id, 'bx08-lifecycle', '{}'::jsonb)"
            ),
            {"id": ids["tenant"]},
        )
        db.execute(
            text("INSERT INTO schools (id, tenant_id, name) VALUES (:id, :tid, 'BX08 School')"),
            {"id": ids["school"], "tid": ids["tenant"]},
        )
        db.execute(
            text("""INSERT INTO classrooms (id, school_id, tenant_id, name, grade_level)
                    VALUES (:id, :sid, :tid, 'Room 5A', '5')"""),
            {"id": ids["classroom"], "sid": ids["school"], "tid": ids["tenant"]},
        )
        for key, role in (("parent", "PARENT"), ("teacher", "TEACHER")):
            db.execute(
                text("""INSERT INTO users (id, tenant_id, email, name, role)
                        VALUES (:id, :tid, :email, 'BX08', :role)"""),
                {
                    "id": ids[key],
                    "tid": ids["tenant"],
                    "email": f"bx08-{ids[key]}@test.local",
                    "role": role,
                },
            )
        alignment = json.dumps({"delivery_levels": {"math": "3"}, "summer_bridge_opt_in": True})
        for key, mode, district in (
            ("l1", "in_school", ids["district"]),
            ("l2", "in_school", ids["district"]),
            ("l3", "homeschool", ids["district"]),
            ("l4", "in_school", ids["district_none"]),
        ):
            db.execute(
                text("""INSERT INTO users (id, tenant_id, email, name, role)
                        VALUES (:id, :tid, :email, 'BX08 learner', 'LEARNER')"""),
                {
                    "id": ids[f"{key}_user"],
                    "tid": ids["tenant"],
                    "email": f"bx08-{ids[f'{key}_user']}@test.local",
                },
            )
            db.execute(
                text("""INSERT INTO learners
                            (id, tenant_id, user_id, parent_id, name, grade_level, school_id,
                             district_id, affiliation_status, schooling_mode, curriculum_alignment)
                        VALUES (:id, :tid, :uid, :pid, :name, '5', :sid, :did, 'confirmed',
                                :mode, CAST(:align AS jsonb))"""),
                {
                    "id": ids[key],
                    "tid": ids["tenant"],
                    "uid": ids[f"{key}_user"],
                    "pid": ids["parent"],
                    "name": f"BX08 {key}",
                    "sid": ids["school"] if district == ids["district"] else None,
                    "did": district,
                    "mode": mode,
                    "align": alignment,
                },
            )
        db.execute(
            text(
                "INSERT INTO classroom_enrollments (classroom_id, learner_id) VALUES (:cid, :lid)"
            ),
            {"cid": ids["classroom"], "lid": ids["l1"]},
        )
        db.execute(
            text("""INSERT INTO curriculum_sources
                        (id, tenant_id, authority_type, authority_name, source_type, verification_status)
                    VALUES (:id, :tid, 'school', 'BX08 School', 'upload', 'verified')"""),
            {"id": ids["source"], "tid": ids["tenant"]},
        )
        _publish_version(
            db, ids, version_key="version", assignment_key="assignment", subject="math", units=UNITS
        )
        db.commit()
        yield ids
    finally:
        db.rollback()
        for sql, param in [
            ("DELETE FROM pacing_curriculum_event_log WHERE tenant_id = :id", "tenant"),
            ("DELETE FROM pacing_application_receipts WHERE tenant_id = :id", "tenant"),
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


def _publish_version(db, ids, *, version_key, assignment_key, subject, units, unit_ids=None):
    db.execute(
        text("""INSERT INTO curriculum_versions
                    (id, tenant_id, source_id, title, subject, grade_level, term_count, status,
                     version_number, provenance, created_by)
                VALUES (:id, :tid, :src, :title, :subj, '5', 2, 'PUBLISHED', 1, '{}', :actor)"""),
        {
            "id": ids[version_key],
            "tid": ids["tenant"],
            "src": ids["source"],
            "title": f"Grade 5 {subject}",
            "subj": subject,
            "actor": ids["teacher"],
        },
    )
    db.execute(
        text("""INSERT INTO curriculum_assignments
                    (id, curriculum_version_id, tenant_id, scope_type, scope_id, subject,
                     effective_from, precedence, status, assigned_by)
                VALUES (:id, :vid, :tid, 'CLASSROOM', :sid, :subj, '2026-01-01', 0,
                        'active', :actor)"""),
        {
            "id": ids[assignment_key],
            "vid": ids[version_key],
            "tid": ids["tenant"],
            "sid": ids["classroom"],
            "subj": subject,
            "actor": ids["teacher"],
        },
    )
    for order, (key, title, weeks) in enumerate(units):
        uid = (unit_ids or ids)[key]
        db.execute(
            text("""INSERT INTO curriculum_version_units
                        (id, version_id, term_number, order_index, title, duration_weeks)
                    VALUES (:id, :vid, 1, :ord, :title, :weeks)"""),
            {"id": uid, "vid": ids[version_key], "ord": order, "title": title, "weeks": weeks},
        )
        oid = str(uuid.uuid4())
        db.execute(
            text("""INSERT INTO curriculum_unit_objectives
                        (id, unit_id, order_index, objective_text)
                    VALUES (:id, :uid, 0, :txt)"""),
            {"id": oid, "uid": uid, "txt": f"{title} objective"},
        )
        for code, status in ((f"5.NBT.A.{order + 1}", "valid"), (f"X.PENDING.{order}", "pending")):
            db.execute(
                text("""INSERT INTO curriculum_objective_standards
                            (objective_id, standard_code, validation_status)
                        VALUES (:oid, :code, :status)"""),
                {"oid": oid, "code": code, "status": status},
            )


def _publish_calendar(db, ids, **kw) -> dict:
    from brain_svc.routes.pacing import put_scope_calendar

    return asyncio.run(
        put_scope_calendar(
            "DISTRICT", ids["district"], _calendar_input(ids, **kw), db=db, auth=_Auth("service")
        )
    )


def _plans(db, learner_id) -> list[dict]:
    return [
        dict(r)
        for r in db.execute(
            text("""SELECT id, subject, status, calendar_id, rebase_state, curriculum_assignment_id,
                           source_scope_sequence, plan_start, opt_in_summer_bridge
                    FROM learner_pacing_plans
                    WHERE learner_id = CAST(:lid AS uuid) AND status = 'active'
                    ORDER BY subject"""),
            {"lid": learner_id},
        )
        .mappings()
        .all()
    ]


def _weeks(db, plan_id) -> list[dict]:
    return [
        dict(r)
        for r in db.execute(
            text("""SELECT id, week_index, week_start, week_end, kind, unit_title, standards,
                           created_at
                    FROM learner_pacing_weeks WHERE pacing_plan_id = :pid
                    ORDER BY week_index"""),
            {"pid": plan_id},
        )
        .mappings()
        .all()
    ]


def _refresh(db, learner_id, reason="manual"):
    from brain_svc.services.pacing_refresh import refresh_learner_pacing

    async def _no_units(*_a, **_k):
        return []

    out = asyncio.run(refresh_learner_pacing(db, learner_id, reason=reason, fetch_units=_no_units))
    db.commit()
    return out


def test_publishing_a_calendar_creates_plans_with_break_and_summer_weeks(ids):
    db = SessionLocal()
    try:
        out = _publish_calendar(db, ids)
        assert out["learnersInScope"] == 3  # l1, l2, l3 carry the district id
        assert out["pacingRefresh"]["created"] == 1  # only l1 has a deterministic scope
        assert out["pacingRefresh"]["failed"] == 0

        plans = _plans(db, ids["l1"])
        assert [p["subject"] for p in plans] == ["math"]
        plan = plans[0]
        assert str(plan["calendar_id"]) == out["calendarId"]
        assert plan["rebase_state"] == "in_sync"
        assert str(plan["curriculum_assignment_id"]) == ids["assignment"]
        assert plan["plan_start"] == _dates()["t1"][0]
        assert plan["opt_in_summer_bridge"] is True  # inherits the learner default
        scope = plan["source_scope_sequence"]
        assert scope["source"] == "published_curriculum_version"
        assert scope["versionId"] == ids["version"]
        flat = [u for t in scope["terms"] for u in t["units"]]
        assert [u["title"] for u in flat] == [t for _k, t, _w in UNITS]
        # Validated standards only — the pending code never becomes pacing.
        assert flat[0]["standards_addressed"] == ["5.NBT.A.1"]

        weeks = _weeks(db, plan["id"])
        kinds = [w["kind"] for w in weeks]
        assert kinds.count("instruction") == 12
        winter = [w for w in weeks if w["kind"] == "break"]
        summer = [w for w in weeks if w["kind"] == "summer"]
        assert len(winter) >= 2
        assert all(w["unit_title"] == "Winter break" for w in winter)
        assert len(summer) >= 10
        d = _dates()
        assert all(
            d["summer"][0] - timedelta(days=6) <= w["week_start"] <= d["summer"][1] for w in summer
        )

        # No deterministic scope (no published curriculum, catalogue empty)
        # → no invented plan; homeschool → never touched.
        assert _plans(db, ids["l2"]) == []
        assert _plans(db, ids["l3"]) == []

        # Idempotent: the same inputs write nothing.
        again = _refresh(db, ids["l1"])
        assert again["unchanged"] == ["math"]
        assert again["created"] == [] and again["relaid"] == []
        assert [w["id"] for w in _weeks(db, plan["id"])] == [w["id"] for w in weeks]
    finally:
        db.close()


def test_a_configured_service_logger_never_rolls_the_new_plan_back(ids):
    """``created`` is a reserved LogRecord attribute: once the service
    logger is enabled (``create_json_logger("brain-svc")`` — every real
    process), the refresh's ``extra={"created": ...}`` raised KeyError and
    rolled every new plan back. The suite never configured the logger."""
    import logging

    from brain_svc._observability import create_json_logger

    service = logging.getLogger("brain-svc")
    level, handlers = service.level, list(service.handlers)
    db = SessionLocal()
    try:
        create_json_logger("brain-svc")
        assert logging.getLogger("brain-svc.pacing-refresh").isEnabledFor(logging.INFO)
        out = _publish_calendar(db, ids)
        assert out["pacingRefresh"]["created"] == 1
        assert out["pacingRefresh"]["failed"] == 0
        assert [p["subject"] for p in _plans(db, ids["l1"])] == ["math"]
    finally:
        db.close()
        service.setLevel(level)
        for handler in list(service.handlers):
            if handler not in handlers:
                service.removeHandler(handler)


def _term_two_calendar(ids, *, earlier_days: int):
    """The district calendar with Term 2 (and the end of the winter break)
    moved ``earlier_days`` earlier."""
    from brain_svc.routes.pacing import BreakInput, ScopeCalendarInput, TermInput

    d = _dates()
    early = timedelta(days=earlier_days)
    return ScopeCalendarInput(
        name="BX08 district 26-27 (corrected)",
        academic_year="2026-27",
        timezone=TZ,
        tenant_id=ids["tenant"],
        terms=[
            TermInput(
                term_number=1,
                title="Fall",
                start_date=d["t1"][0].isoformat(),
                end_date=d["t1"][1].isoformat(),
            ),
            TermInput(
                term_number=2,
                title="Spring",
                start_date=(d["t2"][0] - early).isoformat(),
                end_date=d["t2"][1].isoformat(),
            ),
        ],
        breaks=[
            BreakInput(
                kind="break",
                name="Winter break",
                start_date=d["winter"][0].isoformat(),
                end_date=(d["winter"][1] - early).isoformat(),
            ),
            BreakInput(
                kind="summer",
                name="Summer",
                start_date=d["summer"][0].isoformat(),
                end_date=d["summer"][1].isoformat(),
            ),
        ],
    )


def test_a_plan_laid_during_the_break_starts_term_two_and_follows_its_corrected_start(ids):
    """IX03 journey (b): a plan laid during the winter break starts at Term
    2's first day on Term 2's first unit (never replaying Term 1), and when
    the district then moves Term 2 a week earlier the plan — with no week
    elapsed yet — re-anchors on the corrected first day."""
    from brain_svc.routes.pacing import _insert_calendar
    from brain_svc.services.pacing_refresh import refresh_learner_pacing

    async def _no_units(*_a, **_k):
        return []

    db = SessionLocal()
    try:
        db.execute(
            text(
                "UPDATE curriculum_version_units SET term_number = 2 WHERE id = CAST(:id AS uuid)"
            ),
            {"id": ids["u3"]},
        )
        db.commit()
        _publish_calendar(db, ids)  # lays today's (Term 1) plan; set it aside
        db.execute(
            text("""UPDATE learner_pacing_plans SET status = 'archived'
                    WHERE learner_id = CAST(:lid AS uuid)"""),
            {"lid": ids["l1"]},
        )
        db.commit()
        d = _dates()
        on = (d["winter"][0] + timedelta(days=2)).isoformat()  # a break day

        out = asyncio.run(
            refresh_learner_pacing(db, ids["l1"], reason="manual", on=on, fetch_units=_no_units)
        )
        db.commit()
        assert out["created"] == ["math"]
        plan = _plans(db, ids["l1"])[0]
        assert plan["plan_start"] == d["t2"][0]
        first = _weeks(db, plan["id"])[0]
        assert (first["week_start"], first["kind"], first["unit_title"]) == (
            d["t2"][0],
            "instruction",
            "Fractions",
        )
        tn = db.execute(
            text("SELECT term_number FROM learner_pacing_weeks WHERE id = :id"), {"id": first["id"]}
        ).scalar()
        assert tn == 2

        # The district corrects Term 2 to start a week earlier (written
        # without the publish hook, whose refresh would run on today's date).
        _insert_calendar(
            db,
            ids["tenant"],
            None,
            _term_two_calendar(ids, earlier_days=7),
            scope_type="DISTRICT",
            scope_id=ids["district"],
        )
        db.commit()
        out = asyncio.run(
            refresh_learner_pacing(db, ids["l1"], reason="manual", on=on, fetch_units=_no_units)
        )
        db.commit()
        assert out["relaid"] == ["math"]
        corrected = d["t2"][0] - timedelta(days=7)
        relaid = _plans(db, ids["l1"])[0]
        assert relaid["id"] == plan["id"] and relaid["plan_start"] == corrected
        first = _weeks(db, plan["id"])[0]
        assert (first["week_start"], first["kind"], first["unit_title"]) == (
            corrected,
            "instruction",
            "Fractions",
        )
        # Idempotent: the re-anchored plan is unchanged on the next pass.
        again = asyncio.run(
            refresh_learner_pacing(db, ids["l1"], reason="manual", on=on, fetch_units=_no_units)
        )
        db.commit()
        assert again["unchanged"] == ["math"]
    finally:
        db.close()


def test_a_term_two_plan_never_replays_term_one_when_term_two_moves_a_day(ids):
    """Once a Term 2 plan has an elapsed week it is not re-anchored, so the
    skip must come from the plan's own weeks: a republished calendar whose
    Term 2 starts one day later (a yield, an LMS re-sync) never re-lays
    Term 1's units in the middle of Term 2."""
    from brain_svc.routes.pacing import _insert_calendar
    from brain_svc.services.pacing_refresh import refresh_learner_pacing

    async def _no_units(*_a, **_k):
        return []

    db = SessionLocal()
    try:
        db.execute(
            text(
                "UPDATE curriculum_version_units SET term_number = 2 WHERE id = CAST(:id AS uuid)"
            ),
            {"id": ids["u3"]},
        )
        db.commit()
        _publish_calendar(db, ids)
        db.execute(
            text("""UPDATE learner_pacing_plans SET status = 'archived'
                    WHERE learner_id = CAST(:lid AS uuid)"""),
            {"lid": ids["l1"]},
        )
        db.commit()
        d = _dates()
        on = (d["winter"][0] + timedelta(days=2)).isoformat()
        out = asyncio.run(
            refresh_learner_pacing(db, ids["l1"], reason="manual", on=on, fetch_units=_no_units)
        )
        db.commit()
        assert out["created"] == ["math"]
        plan = _plans(db, ids["l1"])[0]
        _insert_calendar(
            db,
            ids["tenant"],
            None,
            _term_two_calendar(ids, earlier_days=-1),  # one day LATER
            scope_type="DISTRICT",
            scope_id=ids["district"],
        )
        db.commit()
        on = (d["t2"][0] + timedelta(days=8)).isoformat()  # Tuesday, Term 2 week 2
        out = asyncio.run(
            refresh_learner_pacing(db, ids["l1"], reason="manual", on=on, fetch_units=_no_units)
        )
        db.commit()
        rows = db.execute(
            text("""SELECT week_start, kind, term_number, unit_title FROM learner_pacing_weeks
                    WHERE pacing_plan_id = :pid AND kind = 'instruction'
                    ORDER BY week_index"""),
            {"pid": plan["id"]},
        ).all()
        assert [(r.term_number, r.unit_title) for r in rows] == [(2, "Fractions")] * 4
        assert rows[0].week_start == d["t2"][0]  # the elapsed week is untouched
    finally:
        db.close()


def test_a_refresh_never_moves_the_start_a_person_chose_for_a_generated_plan(ids):
    """Only a plan the refresh anchored itself re-anchors: a generated plan
    started today, or next Monday, keeps that start and its Unit 1 there —
    never moved back to the term's first day with the syllabus in the past."""
    from brain_svc.routes.pacing import GeneratePacingRequest, generate_pacing_plan
    from brain_svc.services.pacing_refresh import refresh_learner_pacing

    async def _no_units(*_a, **_k):
        return []

    db = SessionLocal()
    try:
        _publish_calendar(db, ids)
        today = _dates()["today"]
        scope = {
            "terms": [
                {
                    "term_number": 1,
                    "units": [{"title": f"Unit {i}", "duration_weeks": 1} for i in range(1, 9)],
                }
            ]
        }
        next_monday = today - timedelta(days=today.weekday()) + timedelta(weeks=1)
        for chosen in (next_monday, today):
            asyncio.run(
                generate_pacing_plan(
                    ids["l2"],
                    GeneratePacingRequest(
                        subject="science",
                        plan_start=chosen.isoformat(),
                        source="uploaded_term_syllabus",
                        term_scope_sequence=scope,
                    ),
                    db=db,
                    auth=_Auth("service"),
                )
            )
            out = asyncio.run(
                refresh_learner_pacing(db, ids["l2"], reason="manual", fetch_units=_no_units)
            )
            db.commit()
            assert out["unchanged"] == ["science"], out
            plan = next(p for p in _plans(db, ids["l2"]) if p["subject"] == "science")
            assert plan["plan_start"] == chosen
            first = _weeks(db, plan["id"])[0]
            assert (first["week_start"], first["unit_title"]) == (chosen, "Unit 1")
    finally:
        db.close()


def test_an_uploaded_syllabus_generated_from_term_twos_first_day_is_laid_whole(ids):
    """An uploaded syllabus numbers its terms within the document (the
    parser splits it into term 1..term_count), not the calendar's: started
    on calendar Term 2's first day it is laid whole, and a refresh keeps it
    whole (the plan's own weeks say it was laid from its term 1)."""
    from brain_svc.routes.pacing import GeneratePacingRequest, generate_pacing_plan
    from brain_svc.services.pacing_refresh import refresh_learner_pacing

    async def _no_units(*_a, **_k):
        return []

    db = SessionLocal()
    try:
        _publish_calendar(db, ids)
        d = _dates()
        scope = {
            "terms": [
                {"term_number": 1, "units": [{"title": "Rocks", "duration_weeks": 4}]},
                {"term_number": 2, "units": [{"title": "Weather", "duration_weeks": 3}]},
            ]
        }
        out = asyncio.run(
            generate_pacing_plan(
                ids["l2"],
                GeneratePacingRequest(
                    subject="science",
                    plan_start=d["t2"][0].isoformat(),
                    source="uploaded_term_syllabus",
                    term_scope_sequence=scope,
                ),
                db=db,
                auth=_Auth("service"),
            )
        )
        first = out["weeks"][0]
        assert (first["week_start"], first["term_number"], first["unit_title"]) == (
            d["t2"][0].isoformat(),
            1,
            "Rocks",
        )
        assert out["instructionWeeks"] == 7
        refreshed = asyncio.run(
            refresh_learner_pacing(db, ids["l2"], reason="manual", fetch_units=_no_units)
        )
        db.commit()
        assert refreshed["unchanged"] == ["science"], refreshed
        plan = next(p for p in _plans(db, ids["l2"]) if p["subject"] == "science")
        titles = [w["unit_title"] for w in _weeks(db, plan["id"]) if w["kind"] == "instruction"]
        assert titles == ["Rocks"] * 4 + ["Weather"] * 3
    finally:
        db.close()


def test_a_corrected_calendar_relays_the_future_and_keeps_history(ids):
    db = SessionLocal()
    try:
        _publish_calendar(db, ids)
        plan = _plans(db, ids["l1"])[0]
        before = _weeks(db, plan["id"])
        today = _dates()["today"]
        elapsed_before = [
            (w["id"], w["week_start"], w["kind"], w["unit_title"])
            for w in before
            if w["week_end"] < today
        ]
        assert elapsed_before  # term 1 started ten weeks ago

        out = _publish_calendar(db, ids, winter_shift_weeks=1)
        assert out["pacingRefresh"]["relaid"] == 1
        plan_after = _plans(db, ids["l1"])[0]
        assert plan_after["id"] == plan["id"]  # re-laid, never replaced
        assert str(plan_after["calendar_id"]) == out["calendarId"]
        after = _weeks(db, plan["id"])
        elapsed_after = [
            (w["id"], w["week_start"], w["kind"], w["unit_title"])
            for w in after
            if w["week_end"] < today
        ]
        assert elapsed_after == elapsed_before
        shifted_start = _dates()["winter"][0] + timedelta(weeks=1)
        assert any(w["kind"] == "break" and w["week_start"] == shifted_start for w in after)
    finally:
        db.close()


def test_a_classroom_join_creates_the_joining_learners_plan(ids):
    from brain_svc.routes.pacing import PacingRefreshEnvelope, ingest_pacing_refresh

    db = SessionLocal()
    try:
        _publish_calendar(db, ids)
        assert _plans(db, ids["l2"]) == []
        db.execute(
            text(
                "INSERT INTO classroom_enrollments (classroom_id, learner_id) VALUES (:cid, :lid)"
            ),
            {"cid": ids["classroom"], "lid": ids["l2"]},
        )
        db.commit()
        out = asyncio.run(
            ingest_pacing_refresh(
                PacingRefreshEnvelope(
                    eventType="pacing.refresh.requested",
                    payload={
                        "tenantId": ids["tenant"],
                        "reason": "classroom_joined",
                        "learnerIds": [ids["l2"]],
                        "scopeType": "CLASSROOM",
                        "scopeId": ids["classroom"],
                    },
                ),
                db=db,
                auth=_Auth("service"),
                x_idempotency_key=f"pacing-refresh|classroom_joined|{ids['l2']}|{ids['classroom']}",
            )
        )
        assert out["created"] == 1
        plans = _plans(db, ids["l2"])
        assert [p["subject"] for p in plans] == ["math"]
        assert str(plans[0]["curriculum_assignment_id"]) == ids["assignment"]

        # A redelivery (outbox retry) is a no-op.
        replay = asyncio.run(
            ingest_pacing_refresh(
                PacingRefreshEnvelope(
                    eventType="pacing.refresh.requested",
                    payload={
                        "tenantId": ids["tenant"],
                        "reason": "classroom_joined",
                        "learnerIds": [ids["l2"]],
                    },
                ),
                db=db,
                auth=_Auth("service"),
                x_idempotency_key="replay",
            )
        )
        assert replay["created"] == 0 and replay["relaid"] == 0
        # A wrong-tenant delivery never reaches the learner.
        foreign = asyncio.run(
            ingest_pacing_refresh(
                PacingRefreshEnvelope(
                    eventType="pacing.refresh.requested",
                    payload={
                        "tenantId": str(uuid.uuid4()),
                        "reason": "classroom_joined",
                        "learnerIds": [ids["l2"]],
                    },
                ),
                db=db,
                auth=_Auth("service"),
                x_idempotency_key="foreign",
            )
        )
        assert foreign["refreshed"] == 0 and foreign["unchanged"] == 0
    finally:
        db.close()


def test_a_curriculum_publication_creates_the_new_subjects_plan(ids):
    from brain_svc.routes.pacing import CurriculumEventEnvelope, ingest_curriculum_event

    db = SessionLocal()
    try:
        _publish_calendar(db, ids)
        reading = {k: str(uuid.uuid4()) for k in ("version", "assignment", "r1", "r2")}
        ids2 = {
            **ids,
            "reading_version": reading["version"],
            "reading_assignment": reading["assignment"],
        }
        _publish_version(
            db,
            ids2,
            version_key="reading_version",
            assignment_key="reading_assignment",
            subject="reading",
            units=[("r1", "Main idea", 3), ("r2", "Theme", 3)],
            unit_ids=reading,
        )
        db.commit()
        out = asyncio.run(
            ingest_curriculum_event(
                CurriculumEventEnvelope(
                    eventType="curriculum.assignment.published",
                    payload={
                        "assignmentId": reading["assignment"],
                        "curriculumVersionId": reading["version"],
                        "tenantId": ids["tenant"],
                        "scopeType": "CLASSROOM",
                        "scopeId": ids["classroom"],
                        "subject": "reading",
                        "authorityLevel": "school",
                    },
                ),
                db=db,
                auth=_Auth("service"),
                x_idempotency_key=f"bx08-pub-{reading['assignment']}",
            )
        )
        assert out["replayed"] is False
        assert out["pacingRefresh"]["created"] == 1
        plans = {p["subject"]: p for p in _plans(db, ids["l1"])}
        assert set(plans) == {"math", "reading"}
        assert str(plans["reading"]["curriculum_assignment_id"]) == reading["assignment"]
        assert plans["reading"]["source_scope_sequence"]["versionId"] == reading["version"]
    finally:
        db.close()


def test_a_family_learning_period_adds_break_days_and_keeps_district_terms(ids):
    from brain_svc.routes.pacing import (
        PacingRefreshEnvelope,
        _load_latest_calendar,
        ingest_pacing_refresh,
    )

    db = SessionLocal()
    try:
        published = _publish_calendar(db, ids)
        plan = _plans(db, ids["l1"])[0]
        trip_start = _dates()["today"] + timedelta(weeks=3)
        trip_start -= timedelta(days=trip_start.weekday())
        cal = db.execute(
            text("""INSERT INTO school_calendars
                        (tenant_id, learner_id, scope_type, scope_id, name, timezone)
                    VALUES (:tid, :lid, 'LEARNER', :lid, 'Family learning calendar', :tz)
                    RETURNING id"""),
            {"tid": ids["tenant"], "lid": ids["l1"], "tz": TZ},
        ).first()
        db.execute(
            text("""INSERT INTO school_calendar_breaks (calendar_id, kind, name, start_date, end_date)
                    VALUES (:cid, 'break', 'Family trip', :sd, :ed)"""),
            {"cid": cal[0], "sd": trip_start, "ed": trip_start + timedelta(days=4)},
        )
        db.commit()
        out = asyncio.run(
            ingest_pacing_refresh(
                PacingRefreshEnvelope(
                    eventType="pacing.refresh.requested",
                    payload={
                        "tenantId": ids["tenant"],
                        "reason": "learning_period_created",
                        "scopeType": "LEARNER",
                        "scopeId": ids["l1"],
                    },
                ),
                db=db,
                auth=_Auth("service"),
                x_idempotency_key="pacing-refresh|learning_period|x",
            )
        )
        assert out["relaid"] == 1
        after = _plans(db, ids["l1"])[0]
        # The DISTRICT calendar still owns the terms: the plan stays on it.
        assert str(after["calendar_id"]) == published["calendarId"]
        weeks = _weeks(db, plan["id"])
        assert any(w["kind"] == "break" and w["unit_title"] == "Family trip" for w in weeks)
        assert any(w["kind"] == "break" and w["unit_title"] == "Winter break" for w in weeks)

        eff = _load_latest_calendar(db, ids["l1"])
        assert eff is not None
        assert eff["id"] == published["calendarId"]
        assert eff["scope"]["type"] == "DISTRICT"
        assert [t["termNumber"] for t in eff["terms"]] == [1, 2]
        assert {"Family trip", "Winter break", "Summer"} <= {b["name"] for b in eff["breaks"]}
    finally:
        db.close()


def test_homeschool_and_calendarless_learners_are_untouched(ids):
    db = SessionLocal()
    try:
        _publish_calendar(db, ids)
        home = _refresh(db, ids["l3"])
        assert home["skipped"] == [{"subject": None, "reason": "not_school_bound"}]
        none = _refresh(db, ids["l4"])
        assert none["skipped"] == [{"subject": None, "reason": "no_calendar_terms"}]
        assert _plans(db, ids["l3"]) == [] and _plans(db, ids["l4"]) == []
    finally:
        db.close()


def test_the_nightly_repair_creates_missing_plans_and_is_idempotent(ids):
    from brain_svc.services.pacing_refresh import run_pacing_repair_once

    async def _no_units(*_a, **_k):
        return []

    db = SessionLocal()
    try:
        _publish_calendar(db, ids)
        # Something was missed: l1's plan is gone, l2 joined the class
        # without an event (an IX04 roster writer) — the repair converges.
        db.execute(
            text("DELETE FROM learner_pacing_plans WHERE learner_id = CAST(:lid AS uuid)"),
            {"lid": ids["l1"]},
        )
        db.execute(
            text(
                "INSERT INTO classroom_enrollments (classroom_id, learner_id) VALUES (:cid, :lid)"
            ),
            {"cid": ids["classroom"], "lid": ids["l2"]},
        )
        db.commit()
    finally:
        db.close()

    first = asyncio.run(run_pacing_repair_once(SessionLocal, fetch_units=_no_units))
    assert first["lockAcquired"] is True
    assert first["failed"] == 0
    assert first["created"] >= 2
    db = SessionLocal()
    try:
        assert [p["subject"] for p in _plans(db, ids["l1"])] == ["math"]
        assert [p["subject"] for p in _plans(db, ids["l2"])] == ["math"]
        assert _plans(db, ids["l3"]) == []  # homeschool: never a candidate
    finally:
        db.close()

    second = asyncio.run(run_pacing_repair_once(SessionLocal, fetch_units=_no_units))
    assert second["lockAcquired"] is True
    assert second["created"] == 0 and second["relaid"] == 0 and second["failed"] == 0
    assert second["unchanged"] >= 2


def test_the_repair_lock_elects_one_runner():
    from brain_svc.services.pacing_refresh import _PACING_REPAIR_LOCK_KEY, run_pacing_repair_once

    holder = SessionLocal()
    try:
        assert holder.execute(
            text("SELECT pg_try_advisory_lock(:k)"), {"k": _PACING_REPAIR_LOCK_KEY}
        ).scalar()
        out = asyncio.run(run_pacing_repair_once(SessionLocal))
        assert out["lockAcquired"] is False
        assert out["created"] == 0
    finally:
        holder.execute(text("SELECT pg_advisory_unlock(:k)"), {"k": _PACING_REPAIR_LOCK_KEY})
        holder.commit()
        holder.close()


def _repair_lock_holders(conn) -> int:
    from brain_svc.services.pacing_refresh import _PACING_REPAIR_LOCK_KEY

    return int(
        conn.execute(
            text(
                """SELECT count(*) FROM pg_locks
                   WHERE locktype = 'advisory' AND granted AND objsubid = 1
                     AND ((classid::bigint << 32) | objid::bigint) = :k"""
            ),
            {"k": _PACING_REPAIR_LOCK_KEY},
        ).scalar()
    )


def test_the_repair_lock_never_leaks_onto_a_pooled_connection(ids):
    """Reviewer repro: the election lock was taken on a work session that
    committed (handing its connection back to the pool), so the unlock ran
    on another connection and the lock stayed held fleet-wide. With the
    production pool shape and a warmed pool, a pass must leave NO holder and
    another pod (a fresh engine) must win the next election."""
    from brain_svc.services.pacing_refresh import _PACING_REPAIR_LOCK_KEY, run_pacing_repair_once

    async def _no_units(*_a, **_k):
        return []

    pod_engine = create_engine(DB_URL, pool_pre_ping=True, pool_size=5)
    other_engine = create_engine(DB_URL)
    try:
        pod_sessions = sessionmaker(bind=pod_engine, autoflush=False)
        warm = [pod_engine.connect() for _ in range(5)]  # warm the pool
        for c in warm:
            c.execute(text("SELECT 1"))
            c.close()
        db = pod_sessions()
        try:
            _publish_calendar(db, ids)  # candidates exist: a real pass runs
        finally:
            db.close()
        first = asyncio.run(run_pacing_repair_once(pod_sessions, fetch_units=_no_units))
        assert first["lockAcquired"] is True and first["pages"] >= 1
        with other_engine.connect() as probe:
            assert _repair_lock_holders(probe) == 0
            assert probe.execute(
                text("SELECT pg_try_advisory_lock(:k)"), {"k": _PACING_REPAIR_LOCK_KEY}
            ).scalar()
            probe.execute(text("SELECT pg_advisory_unlock(:k)"), {"k": _PACING_REPAIR_LOCK_KEY})
        # Another pod's pass is elected too, and so is this pod's next one.
        other = asyncio.run(
            run_pacing_repair_once(sessionmaker(bind=other_engine), fetch_units=_no_units)
        )
        assert other["lockAcquired"] is True
        again = asyncio.run(run_pacing_repair_once(pod_sessions, fetch_units=_no_units))
        assert again["lockAcquired"] is True
        with other_engine.connect() as probe:
            assert _repair_lock_holders(probe) == 0
    finally:
        pod_engine.dispose()
        other_engine.dispose()


def test_an_explicit_rebase_defaults_to_the_learners_date(ids, monkeypatch):
    """Contract §0.2: the rebase boundary is the learner's date (the
    governing calendar's timezone), never the server's UTC date."""
    import brain_svc.routes.pacing as pacing_routes
    from brain_svc.routes.pacing import RebasePacingRequest, rebase_pacing_plan

    asked: list = []
    real = pacing_routes._today_in_timezone

    def _recording(tz):
        asked.append(tz)
        return real(tz)

    monkeypatch.setattr(pacing_routes, "_today_in_timezone", _recording)
    db = SessionLocal()
    try:
        _publish_calendar(db, ids)
        db.execute(
            text(
                """UPDATE learner_pacing_plans SET rebase_state = 'rebase_required'
                   WHERE learner_id = CAST(:lid AS uuid) AND status = 'active'"""
            ),
            {"lid": ids["l1"]},
        )
        db.commit()
        out = asyncio.run(
            rebase_pacing_plan(
                ids["l1"], RebasePacingRequest(subject="math"), db=db, auth=_Auth("service")
            )
        )
        assert out["rebased"] is True
        assert TZ in asked  # resolved from the governing calendar's timezone
        assert out["boundary"] == _today().isoformat()
    finally:
        db.close()


def test_summer_bridge_preview_band_is_one_step_ahead_of_the_child(ids, monkeypatch):
    import brain_svc.routes.pacing as pacing_routes
    from brain_svc.routes.pacing import get_current_pacing_week

    asked: list[str] = []

    async def _units(subject, grade_band, **_kw):
        asked.append(grade_band)
        return [
            {
                "title": "Fractions",
                "grade_band": grade_band,
                "topics": ["Fractions as numbers"],
                "standards": ["4.NF.A.1"],
                "vocabulary": [],
            }
        ]

    monkeypatch.setattr(pacing_routes, "fetch_next_grade_units", _units)
    db = SessionLocal()
    try:
        _publish_calendar(db, ids)
        summer_day = (_dates()["summer"][0] + timedelta(days=14)).isoformat()
        out = asyncio.run(
            get_current_pacing_week(ids["l1"], "math", on=summer_day, db=db, auth=_Auth("service"))
        )
        assert out["current"]["kind"] == "summer"
        # Grade-5 child at math delivery 3 → the grade-4 band, not grade 6.
        assert asked == ["4"]
        band = out["summerBridge"]["preview_band"]
        assert band["previewBand"] == "4"
        assert band["deliveryLevel"] == "3"
        assert band["enrolledGrade"] == "5"
        assert band["basis"] == "delivery_level"
    finally:
        db.close()


def _real_resolver_offline(monkeypatch) -> list[str]:
    """The REAL resolver against the real DB, with curriculum-svc answered
    offline: the catalogue serves one unit per requested band (recorded),
    codes are accepted, the ZIP is not consulted."""
    import functools

    import brain_svc.routes.pacing as pacing_routes
    from brain_svc.services.curriculum_resolver import resolve_curriculum_context

    bands: list[str] = []

    async def _units(subject, grade_band, **_k):
        bands.append(grade_band)
        return [
            {
                "title": f"Grade {grade_band} fractions",
                "grade_band": grade_band,
                "topics": ["Understand a fraction as a number"],
                "standards": [f"CCSS.Math.Content.{grade_band}.NF.A.1"],
                "vocabulary": [],
            }
        ]

    class _Accepted:
        catalogue_available = True

        def __init__(self, proposed):
            self.accepted = list(proposed)
            self.rejected: list = []

    async def _accept(proposed, **_k):
        return _Accepted(proposed)

    async def _no_zip(*_a, **_k):
        return {
            "status": "no_zip",
            "district": None,
            "standardsProvenance": None,
            "skills": [],
            "units": [],
            "candidates": [],
        }

    monkeypatch.setattr(
        pacing_routes,
        "resolve_curriculum_context",
        functools.partial(
            resolve_curriculum_context,
            fetch_units=_units,
            validate_codes=_accept,
            fetch_jurisdiction=_no_zip,
        ),
    )
    return bands


def _break_ids(db, calendar_id) -> dict:
    rows = (
        db.execute(
            text(
                "SELECT id, kind FROM school_calendar_breaks WHERE calendar_id = CAST(:cid AS uuid)"
            ),
            {"cid": calendar_id},
        )
        .mappings()
        .all()
    )
    return {r["kind"]: str(r["id"]) for r in rows}


def test_recommend_plans_break_targets_at_the_childs_band_end_to_end(ids, monkeypatch):
    from brain_svc.routes.pacing import HolidayPlanRecommendRequest, recommend_holiday_plan

    bands = _real_resolver_offline(monkeypatch)
    db = SessionLocal()
    try:
        published = _publish_calendar(db, ids)
        breaks = _break_ids(db, published["calendarId"])

        # Winter break, proposer path: the resolver's break target is a
        # holiday_prep one step ahead of the child (grade 5, math delivery 3).
        winter = asyncio.run(
            recommend_holiday_plan(
                ids["l1"],
                HolidayPlanRecommendRequest(break_id=breaks["break"], include_break_targets=True),
                db=db,
                auth=_Auth("service"),
            )
        )
        math = [t for t in winter["breakTargets"] if t["subject"] == "math"]
        assert math, winter["breakTargets"]
        assert math[0]["mode"] == "holiday_prep"
        assert (math[0]["previewBand"], math[0]["deliveryLevel"], math[0]["enrolledGrade"]) == (
            "4",
            "3",
            "5",
        )
        assert math[0]["basis"] == "delivery_level"
        assert not any(
            a["activityType"] == "preview" and "you chose" in a["whySelected"]
            for d in winter["days"]
            for a in d["activities"]
        )

        # Summer, parent-started (no flag) but opted in: summer_bridge
        # previews are planned, at the child's band, never "next year".
        summer = asyncio.run(
            recommend_holiday_plan(
                ids["l1"],
                HolidayPlanRecommendRequest(break_id=breaks["summer"]),
                db=db,
                auth=_Auth("service"),
            )
        )
        bt = [t for t in summer["breakTargets"] if t["subject"] == "math"]
        assert bt and bt[0]["mode"] == "summer_bridge"
        assert bt[0]["previewBand"] == "4"
        previews = [
            a
            for d in summer["days"]
            for a in d["activities"]
            if "you chose to include these" in a["whySelected"]
        ]
        assert previews
        assert all("next year" not in a["whySelected"] for a in previews)
        # The catalogue was only ever asked for the child's band.
        assert set(bands) == {"4"}
        assert "next_grade_previews" in summer["provenance"]["recommendationInputs"]
        assert "break_targets" in summer["provenance"]["recommendationInputs"]
    finally:
        db.close()
