"""BX10 phase 2 against the migrated schema (real Postgres).

  1. contract F: a district's published curriculum marked jurisdiction_public
     (``curriculum_versions.provenance.jurisdictionPublic[<assignmentId>]``)
     gives its unit order to an in-school learner of ANOTHER tenant whose ZIP
     resolves to that district (no published curriculum of their own) — the
     deliberate, flag-gated tenant-isolation exception; off by default, off
     when the flag is false, and never for a homeschooler (D-30);
  2. teacher syllabus beats district beats ZIP on real assignment rows;
  3. a homeschooled learner with the us-zz fixture ZIP gets the fixture
     state's standards with zip_jurisdiction provenance;
  4. two tenants marking the same NCES district public → neither is picked
     (no cross-tenant curriculum); the learner gets the state's order.

The ZIP tier's curriculum-svc lookup is injected (``fetch_jurisdiction``);
everything else reads the real schema. Skips without a database.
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

LEAID = "9900002"  # synthetic LEAID (never a real district)


def _insert_version(db, *, tenant, source, version, assignment, actor, scope_type, scope_id,
                    unit, objective, title, provenance=None):
    db.execute(
        text("""INSERT INTO curriculum_versions
                    (id, tenant_id, source_id, title, subject, grade_level, term_count, status,
                     version_number, effective_from, provenance, created_by)
                VALUES (:id, :tid, :src, :title, 'math', '1', 1, 'PUBLISHED', 1, '2026-08-01',
                        CAST(:prov AS jsonb), :actor)"""),
        {"id": version, "tid": tenant, "src": source, "title": title,
         "prov": json.dumps(provenance or {}), "actor": actor},
    )
    db.execute(
        text("""INSERT INTO curriculum_assignments
                    (id, curriculum_version_id, tenant_id, scope_type, scope_id, subject,
                     effective_from, precedence, status, assigned_by)
                VALUES (:id, :vid, :tid, :st, :sid, 'math', '2026-08-01', 0, 'active', :actor)"""),
        {"id": assignment, "vid": version, "tid": tenant, "st": scope_type, "sid": scope_id,
         "actor": actor},
    )
    db.execute(
        text("""INSERT INTO curriculum_version_units (id, version_id, term_number, order_index, title,
                                                      duration_weeks)
                VALUES (:id, :vid, 1, 0, :title, 4)"""),
        {"id": unit, "vid": version, "title": f"{title} unit 1"},
    )
    db.execute(
        text("""INSERT INTO curriculum_unit_objectives (id, unit_id, order_index, objective_text)
                VALUES (:id, :uid, 0, :txt)"""),
        {"id": objective, "uid": unit, "txt": f"{title} objective"},
    )


@pytest.fixture()
def rows():
    keys = ("tenant_a", "tenant_b", "admin_a", "parent_b", "kid_user", "kid", "home_user", "home",
            "school_b", "classroom_b", "teacher_b",
            "src_a", "ver_a", "asg_a", "unit_a", "obj_a")
    ids = {k: str(uuid.uuid4()) for k in keys}
    db = SessionLocal()
    try:
        for t in ("tenant_a", "tenant_b"):
            db.execute(text("INSERT INTO tenants (id, name, settings) VALUES (:id, :n, '{}'::jsonb)"),
                       {"id": ids[t], "n": f"bx10-{t}"})
        for key, tenant, role in (("admin_a", "tenant_a", "DISTRICT_ADMIN"),
                                  ("parent_b", "tenant_b", "PARENT"),
                                  ("teacher_b", "tenant_b", "TEACHER"),
                                  ("kid_user", "tenant_b", "LEARNER"),
                                  ("home_user", "tenant_b", "LEARNER")):
            db.execute(
                text("""INSERT INTO users (id, tenant_id, email, name, role)
                        VALUES (:id, :tid, :email, 'BX10', :role)"""),
                {"id": ids[key], "tid": ids[tenant], "email": f"bx10-{ids[key]}@test.local", "role": role},
            )
        db.execute(text("INSERT INTO schools (id, tenant_id, name) VALUES (:id, :tid, 'BX10 School')"),
                   {"id": ids["school_b"], "tid": ids["tenant_b"]})
        db.execute(
            text("""INSERT INTO classrooms (id, school_id, tenant_id, name, grade_level)
                    VALUES (:id, :sid, :tid, 'Room 1', '1')"""),
            {"id": ids["classroom_b"], "sid": ids["school_b"], "tid": ids["tenant_b"]},
        )
        for key, user, mode in (("kid", "kid_user", "in_school"), ("home", "home_user", "homeschool")):
            db.execute(
                text("""INSERT INTO learners
                            (id, tenant_id, user_id, parent_id, name, grade_level, district_id,
                             affiliation_status, schooling_mode, zip_code, country, curriculum_framework)
                        VALUES (:id, :tid, :uid, :pid, 'BX10 learner', '1', :did, 'confirmed', :mode,
                                '99002', 'US', 'Parent-picked framework')"""),
                {"id": ids[key], "tid": ids["tenant_b"], "uid": ids[user], "pid": ids["parent_b"],
                 "did": LEAID, "mode": mode},
            )
        db.execute(
            text("""INSERT INTO curriculum_sources
                        (id, tenant_id, authority_type, authority_name, source_type, verification_status)
                    VALUES (:id, :tid, 'district', 'Fixture District', 'upload', 'verified')"""),
            {"id": ids["src_a"], "tid": ids["tenant_a"]},
        )
        _insert_version(
            db, tenant=ids["tenant_a"], source=ids["src_a"], version=ids["ver_a"],
            assignment=ids["asg_a"], actor=ids["admin_a"], scope_type="DISTRICT", scope_id=LEAID,
            unit=ids["unit_a"], objective=ids["obj_a"], title="District public order",
            provenance={"jurisdictionPublic": {ids["asg_a"]: {
                "enabled": True, "districtLeaid": LEAID, "setBy": ids["admin_a"],
                "setAt": "2026-10-26T00:00:00Z", "reason": None}}},
        )
        db.commit()
        yield ids
    finally:
        db.rollback()
        for t in ("tenant_a", "tenant_b"):
            for sql in (
                "DELETE FROM curriculum_assignments WHERE tenant_id = :id",
                "DELETE FROM curriculum_versions WHERE tenant_id = :id",
                "DELETE FROM curriculum_sources WHERE tenant_id = :id",
                "DELETE FROM learner_teachers WHERE learner_id IN (SELECT id FROM learners WHERE tenant_id = :id)",
                "DELETE FROM classroom_enrollments WHERE learner_id IN (SELECT id FROM learners WHERE tenant_id = :id)",
                "DELETE FROM classrooms WHERE tenant_id = :id",
                "DELETE FROM learners WHERE tenant_id = :id",
                "DELETE FROM schools WHERE tenant_id = :id",
                "DELETE FROM users WHERE tenant_id = :id",
                "DELETE FROM tenants WHERE id = :id",
            ):
                db.execute(text(sql), {"id": ids[t]})
        db.commit()
        db.close()


def _zz_skills():
    from pathlib import Path

    raw = json.loads((Path(__file__).resolve().parents[3] / "packages" / "content-pack" / "data"
                      / "us-zz" / "catalogue.json").read_text(encoding="utf-8"))
    return [dict(s) for s in raw["skills"] if s["gradeBand"] == "1"]


async def _zz(subject, grade_band, **_kw):
    from brain_svc.services.next_grade import units_from_skills

    skills = _zz_skills()
    return {"status": "resolved",
            "district": {"id": "us-zz-fixture-district", "leaid": LEAID, "name": "Fixture", "state": "ZZ"},
            "standardsProvenance": {"framework": "us-zz", "provenance": "state_standards",
                                    "stateCode": "ZZ", "stateStandardsIngested": True,
                                    "adultNotice": "fixture"},
            "skills": skills, "units": units_from_skills(skills, "math", grade_band), "candidates": []}


async def _accept(proposed, **_kw):
    return SimpleNamespace(accepted=list(proposed), rejected=[], catalogue_available=True)


async def _no_units(*_a, **_k):
    return []


def test_home_lookup_forwards_persisted_jurisdiction_and_instruction_language(rows):
    from brain_svc.services.curriculum_resolver import resolve_curriculum_context

    calls = []

    async def record_units(subject, grade, **location):
        calls.append((subject, grade, location))
        return []

    async def unmapped_jurisdiction(*_args, **_kwargs):
        return {"status": "not_mapped"}

    with SessionLocal() as db:
        db.execute(text("""UPDATE learners SET country = 'CA', region = 'QC',
                                             district_id = NULL, zip_code = NULL
                            WHERE id = :id"""), {"id": rows["home"]})
        db.execute(text("""INSERT INTO language_profiles
                            (learner_id, primary_language, preferred_instruction_language)
                            VALUES (:id, 'fr', 'fr')"""), {"id": rows["home"]})
        asyncio.run(resolve_curriculum_context(
            db, rows["home"], "math", on_date="2026-10-07", fetch_units=record_units,
            validate_codes=_accept, fetch_jurisdiction=unmapped_jurisdiction,
        ))

    assert calls == [("math", "1", {
        "zip_code": None, "district_id": None, "country": "CA", "region": "QC", "language": "fr",
    })]


def _resolve(db, learner_id):
    from brain_svc.services.curriculum_resolver import resolve_curriculum_context

    ctx = asyncio.run(resolve_curriculum_context(
        db, learner_id, "math", on_date="2026-10-07", fetch_units=_no_units,
        validate_codes=_accept, fetch_jurisdiction=_zz,
    ))
    db.rollback()
    return ctx


def test_jurisdiction_public_district_order_reaches_another_tenants_learner(rows):
    ids = rows
    db = SessionLocal()
    try:
        ctx = _resolve(db, ids["kid"])
        assert ctx["curriculumSource"] == "jurisdictional_curriculum"
        assert ctx["curriculumSourceTier"] == "zip_jurisdiction"
        assert ctx["sourceStatus"] == "published"
        assert ctx["curriculumVersionId"] == ids["ver_a"]
        assert ctx["activeUnitId"] == ids["unit_a"]
        assert ctx["objectives"] == ["District public order objective"]
        zj = ctx["zipJurisdiction"]
        assert zj["contentSource"] == "district_public_curriculum"
        assert zj["districtPublicCurriculum"] == {
            "assignmentId": ids["asg_a"], "versionId": ids["ver_a"], "districtLeaid": LEAID}
        assert zj["stateOrder"]["standards"][0]["code"] == "ZZ.M.1.1"

        # Flag off → the state's standards, nothing from the district version.
        db.execute(
            text("""UPDATE curriculum_versions
                    SET provenance = jsonb_set(provenance, ARRAY['jurisdictionPublic', :aid, 'enabled'],
                                               'false'::jsonb)
                    WHERE id = :vid"""),
            {"aid": ids["asg_a"], "vid": ids["ver_a"]},
        )
        db.commit()
        off = _resolve(db, ids["kid"])
        assert off["sourceStatus"] == "standards_catalogue"
        assert off["curriculumVersionId"] is None
        assert off["zipJurisdiction"]["contentSource"] == "state_standards"
        assert off["standards"] == ["ZZ.M.1.1", "ZZ.M.1.2", "ZZ.M.1.3"]
    finally:
        db.close()


def test_homeschooler_follows_the_state_and_never_the_public_district_order(rows):
    ids = rows
    db = SessionLocal()
    try:
        ctx = _resolve(db, ids["home"])
        assert ctx["deliveryMode"] == "homeschool_adaptive"
        assert ctx["curriculumSourceTier"] == "zip_jurisdiction"
        assert ctx["provenance"]["sourceTier"] == "zip_jurisdiction"
        assert ctx["zipJurisdiction"]["provenance"] == "state_standards"
        assert ctx["zipJurisdiction"]["contentSource"] == "state_standards"
        assert ctx["curriculumVersionId"] is None
        assert ctx["standards"] == ["ZZ.M.1.1", "ZZ.M.1.2", "ZZ.M.1.3"]
    finally:
        db.close()


def test_resolver_exposes_unverified_published_codes_without_steering(rows):
    with SessionLocal() as db:
        db.execute(
            text(
                """INSERT INTO curriculum_objective_standards
                       (objective_id, standard_code, validation_status)
                   VALUES (:objective_id, :code, :status)"""
            ),
            [
                {"objective_id": rows["obj_a"], "code": code, "status": status}
                for code, status in (
                    ("1.NBT.A.1", "valid"),
                    ("1.NBT.A.2", "pending"),
                    ("1.NBT.A.2", "pending"),
                    ("1.NBT.A.3", "unrecognized"),
                    ("1.NBT.A.4", "invalid"),
                )
            ],
        )
        db.commit()

        ctx = _resolve(db, rows["kid"])

    assert ctx["sourceStatus"] == "published"
    assert ctx["honesty"]["unverifiedStandards"] == ["1.NBT.A.2", "1.NBT.A.3"]
    assert ctx["standards"] == ["1.NBT.A.1"]
    assert ctx["provenance"]["standardCodes"] == ["1.NBT.A.1"]
    assert ctx["objectiveDetails"][0]["standardCodes"] == ["1.NBT.A.1"]


def test_teacher_syllabus_beats_district_beats_zip_on_real_rows(rows):
    ids = rows
    extra = {k: str(uuid.uuid4()) for k in (
        "src_d", "ver_d", "asg_d", "unit_d", "obj_d", "src_t", "ver_t", "asg_t", "unit_t", "obj_t")}
    db = SessionLocal()
    try:
        db.execute(
            text("""INSERT INTO curriculum_sources
                        (id, tenant_id, authority_type, authority_name, source_type, verification_status)
                    VALUES (:id, :tid, 'district', 'Own District', 'upload', 'verified')"""),
            {"id": extra["src_d"], "tid": ids["tenant_b"]},
        )
        _insert_version(
            db, tenant=ids["tenant_b"], source=extra["src_d"], version=extra["ver_d"],
            assignment=extra["asg_d"], actor=ids["parent_b"], scope_type="DISTRICT", scope_id=LEAID,
            unit=extra["unit_d"], objective=extra["obj_d"], title="Own district",
        )
        db.commit()
        district = _resolve(db, ids["kid"])
        assert district["curriculumSource"] == "district_curriculum"
        assert district["curriculumSourceTier"] == "district"
        assert district["zipJurisdiction"] is None

        db.execute(text("INSERT INTO classroom_enrollments (classroom_id, learner_id) VALUES (:c, :l)"),
                   {"c": ids["classroom_b"], "l": ids["kid"]})
        db.execute(
            text("""INSERT INTO learner_teachers
                        (tenant_id, learner_id, teacher_email, teacher_user_id, invited_by, status)
                    VALUES (:tid, :l, :email, :t, :p, 'ACCEPTED')"""),
            {"tid": ids["tenant_b"], "l": ids["kid"], "email": f"bx10-{ids['teacher_b']}@test.local",
             "t": ids["teacher_b"], "p": ids["parent_b"]},
        )
        db.execute(
            text("""INSERT INTO curriculum_sources
                        (id, tenant_id, authority_type, authority_ref, authority_name, source_type,
                         verification_status)
                    VALUES (:id, :tid, 'classroom_teacher', :ref, 'Room 1 teacher', 'upload', 'unverified')"""),
            {"id": extra["src_t"], "tid": ids["tenant_b"], "ref": ids["teacher_b"]},
        )
        _insert_version(
            db, tenant=ids["tenant_b"], source=extra["src_t"], version=extra["ver_t"],
            assignment=extra["asg_t"], actor=ids["teacher_b"], scope_type="CLASSROOM",
            scope_id=ids["classroom_b"], unit=extra["unit_t"], objective=extra["obj_t"],
            title="Teacher syllabus",
        )
        db.commit()
        teacher = _resolve(db, ids["kid"])
        assert teacher["curriculumSource"] == "teacher_uploaded_plan"
        assert teacher["curriculumSourceTier"] == "teacher_plan"
        assert teacher["activeUnitId"] == extra["unit_t"]
    finally:
        db.rollback()
        db.execute(text("DELETE FROM learner_teachers WHERE learner_id = :l"), {"l": ids["kid"]})
        db.commit()
        db.close()


def test_two_tenants_marking_one_district_public_select_nothing(rows, caplog):
    """Contract F defence in depth: identity-svc lets one tenant hold an LEAID
    public, but if a second tenant's live public assignment for the same
    NCES district exists anyway, the reader refuses both — no cross-tenant
    curriculum, a warning with ids only — and the ZIP tier serves the
    state's own order."""
    ids = rows
    rival = {k: str(uuid.uuid4()) for k in (
        "tenant_c", "admin_c", "src_c", "ver_c", "asg_c", "unit_c", "obj_c")}
    db = SessionLocal()
    try:
        db.execute(text("INSERT INTO tenants (id, name, settings) VALUES (:id, 'bx10-tenant_c', '{}'::jsonb)"),
                   {"id": rival["tenant_c"]})
        db.execute(
            text("""INSERT INTO users (id, tenant_id, email, name, role)
                    VALUES (:id, :tid, :email, 'BX10', 'DISTRICT_ADMIN')"""),
            {"id": rival["admin_c"], "tid": rival["tenant_c"],
             "email": f"bx10-{rival['admin_c']}@test.local"},
        )
        db.execute(
            text("""INSERT INTO curriculum_sources
                        (id, tenant_id, authority_type, authority_name, source_type, verification_status)
                    VALUES (:id, :tid, 'district', 'Rival District', 'upload', 'verified')"""),
            {"id": rival["src_c"], "tid": rival["tenant_c"]},
        )
        _insert_version(
            db, tenant=rival["tenant_c"], source=rival["src_c"], version=rival["ver_c"],
            assignment=rival["asg_c"], actor=rival["admin_c"], scope_type="DISTRICT",
            scope_id=LEAID, unit=rival["unit_c"], objective=rival["obj_c"],
            title="Rival public order",
            provenance={"jurisdictionPublic": {rival["asg_c"]: {
                "enabled": True, "districtLeaid": LEAID, "setBy": rival["admin_c"],
                "setAt": "2026-10-26T00:00:00Z", "reason": None}}},
        )
        db.commit()

        with caplog.at_level("WARNING"):
            ctx = _resolve(db, ids["kid"])
        assert ctx["curriculumSource"] == "jurisdictional_curriculum"
        assert ctx["curriculumSourceTier"] == "zip_jurisdiction"
        assert ctx["sourceStatus"] == "standards_catalogue"
        assert ctx["curriculumVersionId"] is None and ctx["course"] is None
        assert ctx["provenance"]["assignmentId"] is None
        assert ctx["activeUnitId"] is None and ctx["objectiveDetails"] == []
        for title in ("District public order", "Rival public order"):
            assert f"{title} objective" not in ctx["objectives"]
            assert ctx["activeUnit"] != f"{title} unit 1"
        assert ctx["standards"] == ["ZZ.M.1.1", "ZZ.M.1.2", "ZZ.M.1.3"]
        zj = ctx["zipJurisdiction"]
        assert zj["districtPublicCurriculum"] is None
        assert zj["contentSource"] == "state_standards"
        assert zj["stateOrder"]["standards"][0]["code"] == "ZZ.M.1.1"
        rec = next(r for r in caplog.records
                   if r.getMessage() == "curriculum_resolver_jurisdiction_public_multiple_tenants")
        assert rec.leaid == LEAID
        assert rec.tenantIds == sorted([ids["tenant_a"], rival["tenant_c"]])
        assert rec.assignmentIds == sorted([ids["asg_a"], rival["asg_c"]])
        assert "Rival" not in repr(rec.__dict__) and "District public order" not in repr(rec.__dict__)

        # The rival switches its flag off → one owner again → its order applies.
        db.execute(
            text("""UPDATE curriculum_versions
                    SET provenance = jsonb_set(provenance, ARRAY['jurisdictionPublic', :aid, 'enabled'],
                                               'false'::jsonb)
                    WHERE id = :vid"""),
            {"aid": rival["asg_c"], "vid": rival["ver_c"]},
        )
        db.commit()
        back = _resolve(db, ids["kid"])
        assert back["curriculumVersionId"] == ids["ver_a"]
        assert back["zipJurisdiction"]["contentSource"] == "district_public_curriculum"
    finally:
        db.rollback()
        for sql in (
            "DELETE FROM curriculum_assignments WHERE tenant_id = :id",
            "DELETE FROM curriculum_versions WHERE tenant_id = :id",
            "DELETE FROM curriculum_sources WHERE tenant_id = :id",
            "DELETE FROM users WHERE tenant_id = :id",
            "DELETE FROM tenants WHERE id = :id",
        ):
            db.execute(text(sql), {"id": rival["tenant_c"]})
        db.commit()
        db.close()
