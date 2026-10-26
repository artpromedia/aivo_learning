"""BX08 items 1-4 + 6 against the migrated schema (real Postgres).

  1. a district calendar with a 2-week winter break and a June-August summer
     yields a pacing plan with break AND summer weeks (trailing walk over the
     learner's effective-calendar breaks);
  2. on a winter-break day a grade-5 child at math delivery 3 — who opened a
     tutor normally, with no holiday plan — resolves a holiday_prep target at
     grade 4, with both values in provenance; on a summer day (opted in) a
     summer_bridge target whose next-band standards survive validation;
  3. a family learning period (term-less LEARNER calendar) adds break days
     without hiding the district's terms or timezone;
  4. a homeschool learner with no calendar is unchanged;
  5. a skill-graph break preview over a published district curriculum pins
     no version and keeps the district assignment; the context and the
     target learning-svc builds from it are ``standards_catalogue``, never
     an unpinned ``published``.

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

LEAID = "9900001"  # synthetic LEAID (never a real district)


@pytest.fixture()
def rows():
    ids = {k: str(uuid.uuid4()) for k in (
        "tenant", "school", "parent", "kid_user", "kid", "home_user", "home", "district_cal",
    )}
    db = SessionLocal()
    try:
        db.execute(text("INSERT INTO tenants (id, name, settings) VALUES (:id, 'bx08-break', '{}'::jsonb)"),
                   {"id": ids["tenant"]})
        db.execute(text("INSERT INTO schools (id, tenant_id, name) VALUES (:id, :tid, 'BX08 School')"),
                   {"id": ids["school"], "tid": ids["tenant"]})
        for key, role in (("parent", "PARENT"), ("kid_user", "LEARNER"), ("home_user", "LEARNER")):
            db.execute(
                text("""INSERT INTO users (id, tenant_id, email, name, role)
                        VALUES (:id, :tid, :email, 'BX08', :role)"""),
                {"id": ids[key], "tid": ids["tenant"], "email": f"bx08-{ids[key]}@test.local", "role": role},
            )
        db.execute(
            text("""INSERT INTO learners
                        (id, tenant_id, user_id, parent_id, name, grade_level, school_id, district_id,
                         affiliation_status, schooling_mode, zip_code, country, curriculum_alignment)
                    VALUES (:id, :tid, :uid, :pid, 'BX08 kid', '5', :sid, :did, 'confirmed',
                            'in_school', '77002', 'US', CAST(:align AS jsonb))"""),
            {"id": ids["kid"], "tid": ids["tenant"], "uid": ids["kid_user"], "pid": ids["parent"],
             "sid": ids["school"], "did": LEAID,
             "align": json.dumps({"grade_band": "5", "delivery_levels": {"math": "3", "reading": "5"}})},
        )
        db.execute(
            text("""INSERT INTO learners
                        (id, tenant_id, user_id, parent_id, name, grade_level, schooling_mode,
                         zip_code, country)
                    VALUES (:id, :tid, :uid, :pid, 'BX08 homeschooler', '4', 'homeschool',
                            '77002', 'US')"""),
            {"id": ids["home"], "tid": ids["tenant"], "uid": ids["home_user"], "pid": ids["parent"]},
        )
        db.execute(
            text("""INSERT INTO school_calendars
                        (id, tenant_id, scope_type, scope_id, name, academic_year, timezone)
                    VALUES (:id, :tid, 'DISTRICT', :did, 'District 2026-27', '2026-27',
                            'America/Los_Angeles')"""),
            {"id": ids["district_cal"], "tid": ids["tenant"], "did": LEAID},
        )
        for n, (start, end) in enumerate((("2026-08-17", "2026-12-18"), ("2027-01-04", "2027-05-28")), 1):
            db.execute(
                text("""INSERT INTO school_calendar_terms (calendar_id, term_number, title, start_date, end_date)
                        VALUES (:cid, :n, :title, :s, :e)"""),
                {"cid": ids["district_cal"], "n": n, "title": f"Term {n}", "s": start, "e": end},
            )
        for kind, name, start, end in (
            ("break", "Winter break", "2026-12-21", "2027-01-01"),
            ("summer", "Summer", "2027-06-01", "2027-08-14"),
        ):
            db.execute(
                text("""INSERT INTO school_calendar_breaks (calendar_id, kind, name, start_date, end_date)
                        VALUES (:cid, :kind, :name, :s, :e)"""),
                {"cid": ids["district_cal"], "kind": kind, "name": name, "s": start, "e": end},
            )
        db.commit()
        yield ids
    finally:
        db.rollback()
        for sql, param in [
            ("DELETE FROM learner_pacing_plans WHERE tenant_id = :id", "tenant"),
            ("DELETE FROM school_calendars WHERE tenant_id = :id", "tenant"),
            ("DELETE FROM learners WHERE tenant_id = :id", "tenant"),
            ("DELETE FROM users WHERE tenant_id = :id", "tenant"),
            ("DELETE FROM schools WHERE id = :id", "school"),
            ("DELETE FROM tenants WHERE id = :id", "tenant"),
        ]:
            db.execute(text(sql), {"id": ids[param]})
        db.commit()
        db.close()


class Catalogue:
    def __init__(self):
        self.bands: list[str] = []
        self.validated: list[str | None] = []

    async def fetch_units(self, subject, band, **_kw):
        self.bands.append(band)
        return [{"title": f"Grade {band} unit", "grade_band": band,
                 "topics": [f"g{band} topic 1", f"g{band} topic 2"],
                 "standards": [f"CCSS.Math.Content.{band}.NF.A.1", f"CCSS.Math.Content.{band}.NF.A.2"],
                 "vocabulary": []}]

    async def validate(self, proposed, **kw):
        band = kw.get("grade_band")
        self.validated.append(band)
        ok = [n for n in proposed if f".{band}." in n["code"]]
        return SimpleNamespace(accepted=ok, rejected=[n for n in proposed if n not in ok],
                               catalogue_available=True)


async def _not_mapped(*_a, **_k):
    return {"status": "not_mapped", "district": None, "standardsProvenance": None,
            "skills": [], "units": [], "candidates": []}


def _resolve(db, learner_id, on, subject="math"):
    from brain_svc.services.curriculum_resolver import resolve_curriculum_context

    cat = Catalogue()
    ctx = asyncio.run(resolve_curriculum_context(
        db, learner_id, subject, on_date=on, fetch_units=cat.fetch_units,
        validate_codes=cat.validate, fetch_jurisdiction=_not_mapped,
    ))
    db.rollback()
    return ctx, cat


def _scope(n):
    return {"terms": [{"term_number": 1, "units": [
        {"title": f"Unit {i + 1}", "duration_weeks": 1, "learning_objectives": [f"objective {i + 1}"],
         "standards_addressed": []} for i in range(n)]}]}


def _lay_plan(db, ids, *, opt_in: bool) -> list[dict]:
    from brain_svc.services.calendar_resolution import resolve_effective_calendar
    from brain_svc.services.pacing_engine import build_pacing_weeks

    eff = resolve_effective_calendar(db, ids["kid"])
    weeks = build_pacing_weeks(_scope(20), eff["breaks"], "2026-08-17")
    plan_id = str(uuid.uuid4())
    db.execute(
        text("""INSERT INTO learner_pacing_plans
                    (id, tenant_id, learner_id, calendar_id, subject, framework, grade_level,
                     status, plan_start, opt_in_summer_bridge)
                VALUES (:id, :tid, :lid, :cid, 'math', 'CCSS', '5', 'active', '2026-08-17', :opt)"""),
        {"id": plan_id, "tid": ids["tenant"], "lid": ids["kid"], "cid": eff["calendarId"], "opt": opt_in},
    )
    for w in weeks:
        db.execute(
            text("""INSERT INTO learner_pacing_weeks
                        (pacing_plan_id, week_index, week_start, week_end, kind, term_number,
                         unit_title, topics, standards, objectives, vocabulary)
                    VALUES (:pid, :wi, :ws, :we, :kind, :tn, :ut, CAST(:topics AS jsonb),
                            CAST(:std AS jsonb), CAST(:obj AS jsonb), '[]'::jsonb)"""),
            {"pid": plan_id, "wi": w["week_index"], "ws": w["week_start"], "we": w["week_end"],
             "kind": w["kind"], "tn": w["term_number"], "ut": w["unit_title"],
             "topics": json.dumps(w["topics"]), "std": json.dumps(w["standards"]),
             "obj": json.dumps(w["objectives"])},
        )
    db.commit()
    return weeks


def test_pacing_plan_has_break_and_summer_weeks(rows):
    ids = rows
    db = SessionLocal()
    try:
        _lay_plan(db, ids, opt_in=False)
        kinds = db.execute(
            text("""SELECT w.kind, w.week_start, w.week_end FROM learner_pacing_weeks w
                    JOIN learner_pacing_plans p ON p.id = w.pacing_plan_id
                    WHERE p.learner_id = :lid ORDER BY w.week_index"""),
            {"lid": ids["kid"]},
        ).mappings().all()
        winter = [k for k in kinds if k["kind"] == "break"
                  and k["week_start"].isoformat() <= "2027-01-01" and k["week_end"].isoformat() >= "2026-12-21"]
        summer = [k for k in kinds if k["kind"] == "summer"]
        assert len(winter) >= 2
        assert len(summer) >= 10
        assert all("2027-05-31" <= k["week_start"].isoformat() <= "2027-08-14" for k in summer)
    finally:
        db.close()


def test_break_day_without_a_holiday_plan_previews_at_the_childs_level(rows):
    ids = rows
    db = SessionLocal()
    try:
        _lay_plan(db, ids, opt_in=True)
        ctx, cat = _resolve(db, ids["kid"], "2026-12-22")
        assert ctx["deliveryMode"] == "holiday_prep"
        bt = ctx["breakTarget"]
        assert bt["mode"] == "holiday_prep"
        assert (bt["previewBand"], bt["deliveryLevel"], bt["enrolledGrade"]) == ("4", "3", "5")
        assert bt["firstSchoolDay"] == "2027-01-04"
        assert bt["calendarId"] == ids["district_cal"]
        assert bt["timezone"] == "America/Los_Angeles"
        assert bt["breakName"] == "Winter break" and bt["breakId"]
        assert cat.bands == ["4"]
        assert bt["standards"] == ["CCSS.Math.Content.4.NF.A.1", "CCSS.Math.Content.4.NF.A.2"]
        assert ctx["provenance"]["breakTarget"]["deliveryLevel"] == "3"
        assert ctx["provenance"]["breakTarget"]["enrolledGrade"] == "5"
        assert ctx["provenance"]["pacingWeekId"]  # the break pacing week placed it

        summer, cat = _resolve(db, ids["kid"], "2027-07-06")
        assert summer["deliveryMode"] == "summer_bridge"
        assert summer["calendarState"] == "summer"
        assert summer["breakTarget"]["previewBand"] == "4"
        # Next-band standards validated against the preview band — accepted.
        assert summer["breakTarget"]["standards"] == ["CCSS.Math.Content.4.NF.A.1",
                                                      "CCSS.Math.Content.4.NF.A.2"]
        assert set(cat.validated) == {"4"}
        assert summer["summerBridge"]["next_grade_band"] == "4"

        back, _cat = _resolve(db, ids["kid"], "2027-01-06")
        assert back["breakTarget"] is None
        assert back["calendarState"] == "instruction"
    finally:
        db.close()


def test_break_day_with_no_pacing_plan_still_resolves_the_break(rows):
    ids = rows
    db = SessionLocal()
    try:
        ctx, _cat = _resolve(db, ids["kid"], "2026-12-28")
        assert ctx["deliveryMode"] == "holiday_prep"
        assert ctx["breakTarget"]["previewBand"] == "4"
        assert ctx["provenance"]["pacingPlanId"] is None
        school_day, _cat = _resolve(db, ids["kid"], "2026-10-07")
        assert school_day["deliveryMode"] == "degraded_fallback"
        assert school_day["degradationReason"] == "no_school_pacing_plan"
    finally:
        db.close()


def test_skill_graph_break_preview_over_a_published_district_curriculum_is_not_published(rows):
    """A published district curriculum governs, but its next unit has no
    objectives, so the break previews the skill graph. The district
    assignment stays recorded (the parent hub keeps the district connection
    from it) and no version is pinned, so the context and the target
    learning-svc builds are standards_catalogue — never "published" without
    the exact version pin (the target schema's published-pins rule)."""
    from tests.test_bx08_break_target import (
        _published_pins_hold,
        _target_published_pins_hold,
        _target_source_status,
    )

    ids = rows
    cur = {k: str(uuid.uuid4()) for k in ("src", "ver", "asg", "unit")}
    db = SessionLocal()
    try:
        db.execute(
            text("""INSERT INTO curriculum_sources
                        (id, tenant_id, authority_type, authority_ref, authority_name, source_type,
                         verification_status)
                    VALUES (:id, :tid, 'district', :leaid, 'BX08 District', 'upload', 'verified')"""),
            {"id": cur["src"], "tid": ids["tenant"], "leaid": LEAID},
        )
        db.execute(
            text("""INSERT INTO curriculum_versions
                        (id, tenant_id, source_id, title, subject, grade_level, term_count, status,
                         version_number, effective_from, provenance, created_by)
                    VALUES (:id, :tid, :src, 'Grade 5 Math', 'math', '5', 1, 'PUBLISHED', 1,
                            '2026-08-01', '{}'::jsonb, :actor)"""),
            {"id": cur["ver"], "tid": ids["tenant"], "src": cur["src"], "actor": ids["parent"]},
        )
        db.execute(
            text("""INSERT INTO curriculum_assignments
                        (id, curriculum_version_id, tenant_id, scope_type, scope_id, subject,
                         effective_from, precedence, status, assigned_by)
                    VALUES (:id, :vid, :tid, 'DISTRICT', :leaid, 'math', '2026-08-01', 0, 'active',
                            :actor)"""),
            {"id": cur["asg"], "vid": cur["ver"], "tid": ids["tenant"], "leaid": LEAID,
             "actor": ids["parent"]},
        )
        db.execute(
            text("""INSERT INTO curriculum_version_units
                        (id, version_id, term_number, order_index, title, duration_weeks)
                    VALUES (:id, :vid, 1, 0, 'Fractions', 4)"""),
            {"id": cur["unit"], "vid": cur["ver"]},
        )
        db.commit()

        ctx, _cat = _resolve(db, ids["kid"], "2026-12-22")
        assert ctx["deliveryMode"] == "holiday_prep"
        assert ctx["breakTarget"]["nextTermSource"] == "skill_graph"
        assert ctx["curriculumSource"] == "district_curriculum"
        assert ctx["provenance"]["assignmentId"] == cur["asg"]
        assert ctx["curriculumVersionId"] is None
        assert ctx["sourceStatus"] == "standards_catalogue"
        assert _target_source_status(ctx) == "standards_catalogue"
        assert _published_pins_hold(ctx) and _target_published_pins_hold(ctx)

        school_day, _cat = _resolve(db, ids["kid"], "2026-10-07")
        assert school_day["breakTarget"] is None
        assert school_day["sourceStatus"] == "published"
        assert school_day["curriculumVersionId"] == cur["ver"]
        assert school_day["provenance"]["assignmentId"] == cur["asg"]
    finally:
        db.rollback()
        db.execute(text("DELETE FROM curriculum_assignments WHERE id = :id"), {"id": cur["asg"]})
        db.execute(text("DELETE FROM curriculum_version_units WHERE id = :id"), {"id": cur["unit"]})
        db.execute(text("DELETE FROM curriculum_versions WHERE id = :id"), {"id": cur["ver"]})
        db.execute(text("DELETE FROM curriculum_sources WHERE id = :id"), {"id": cur["src"]})
        db.commit()
        db.close()


def test_family_learning_period_adds_break_days_and_keeps_district_terms(rows):
    from brain_svc.services.calendar_resolution import (
        resolve_effective_calendar,
        resolve_effective_calendar_row,
    )

    ids = rows
    db = SessionLocal()
    try:
        family_cal = str(uuid.uuid4())
        db.execute(
            text("""INSERT INTO school_calendars
                        (id, tenant_id, scope_type, scope_id, learner_id, name, timezone)
                    VALUES (:id, :tid, 'LEARNER', :lid, :lid, 'Family learning calendar',
                            'America/Chicago')"""),
            {"id": family_cal, "tid": ids["tenant"], "lid": ids["kid"]},
        )
        db.execute(
            text("""INSERT INTO school_calendar_breaks (calendar_id, kind, name, start_date, end_date)
                    VALUES (:cid, 'break', 'Family learning period', '2027-03-08', '2027-03-12')"""),
            {"cid": family_cal},
        )
        db.commit()

        eff = resolve_effective_calendar(db, ids["kid"])
        assert eff["calendarId"] == ids["district_cal"]
        assert eff["scope"] == {"type": "DISTRICT", "id": LEAID}
        assert eff["timezone"] == "America/Los_Angeles"
        assert [t["start_date"] for t in eff["terms"]] == ["2026-08-17", "2027-01-04"]
        assert [b["name"] for b in eff["breaks"]] == ["Winter break", "Family learning period", "Summer"]
        assert set(eff["breakCalendarIds"]) == {family_cal, ids["district_cal"]}
        # The term calendar is the district's — the family calendar never shields it.
        assert str(resolve_effective_calendar_row(db, ids["kid"])["id"]) == ids["district_cal"]
        db.rollback()

        ctx, _cat = _resolve(db, ids["kid"], "2027-03-09")
        assert ctx["deliveryMode"] == "holiday_prep"
        assert ctx["breakTarget"]["breakName"] == "Family learning period"
        assert ctx["breakTarget"]["firstSchoolDay"] == "2027-03-15"
        assert ctx["calendar"]["calendarId"] == ids["district_cal"]
        assert ctx["timezone"] == "America/Los_Angeles"
    finally:
        db.close()


def test_homeschool_learner_without_a_calendar_is_unchanged(rows):
    ids = rows
    db = SessionLocal()
    try:
        ctx, _cat = _resolve(db, ids["home"], "2026-12-22")
        assert ctx["deliveryMode"] == "homeschool_adaptive"
        assert ctx["calendarState"] == "not_applicable"
        assert ctx["breakTarget"] is None and ctx["calendar"] is None
    finally:
        db.close()
