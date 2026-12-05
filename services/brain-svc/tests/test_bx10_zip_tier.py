"""BX10 phase 2 items 4-6 in the resolver (contract B.2/B.3, F) — offline.

  * the zip_jurisdiction tier sits below teacher / school / district and
    above the jurisdiction label and grade fallback; for home modes it sits
    above the parent-selected framework (D-30: homeschoolers follow their
    state's standards from their ZIP — no family framework override);
  * a state whose standards were ingested under recorded terms serves its
    own codes in its own order (proved ONLY with the synthetic ``us-zz``
    fixture state); a state without them resolves to ``us-ccss`` with
    ``ccss_proxy_for_<st>`` provenance and an adult-only notice;
  * a ZIP spanning districts yields ranked candidates and NO guess;
  * a district's jurisdiction_public curriculum refines the order for
    in-school / independent learners whose ZIP resolves to it — never for
    homeschoolers.
"""
from __future__ import annotations

import asyncio
import json
from pathlib import Path
from types import SimpleNamespace

import httpx
import pytest

from brain_svc.services import next_grade
from brain_svc.services.curriculum_resolver import (
    SRC_GRADE_FALLBACK,
    SRC_HOMESCHOOL_FRAMEWORK,
    SRC_JURISDICTION,
    SRC_TEACHER_PLAN,
    TIER_DISTRICT,
    TIER_HOMESCHOOL_FRAMEWORK,
    TIER_JURISDICTION_LABEL,
    TIER_SCHOOL,
    TIER_TEACHER_PLAN,
    TIER_ZIP_JURISDICTION,
    build_zip_jurisdiction_block,
    resolve_curriculum_context,
    select_curriculum_source_tier,
    select_jurisdiction_public_assignment,
    source_for_tier,
    source_tier_precedence,
)
from brain_svc.services.next_grade import (
    ccss_short_code,
    crosswalk_code,
    fetch_zip_jurisdiction,
    group_state_skills_into_units,
    units_from_skills,
)

REPO_ROOT = Path(__file__).resolve().parents[3]
US_ZZ = REPO_ROOT / "packages" / "content-pack" / "data" / "us-zz" / "catalogue.json"
TENANT = "22222222-2222-2222-2222-222222222222"


def _zz_skill_out(grade: str) -> list[dict]:
    """The us-zz fixture's skills as curriculum-svc's SkillOut serializes them."""
    raw = json.loads(US_ZZ.read_text(encoding="utf-8"))
    return [
        {
            "id": s["id"], "subject": s["subject"], "gradeBand": s["gradeBand"],
            "label": s["label"], "summary": s["summary"],
            "prerequisites": s["prerequisites"], "source": s["source"],
            "stateCode": s["stateCode"], "stateOrder": s["stateOrder"],
            "crosswalk": s["crosswalk"],
        }
        for s in raw["skills"]
        if s["gradeBand"] == grade
    ]


ZZ_PROVENANCE = {
    "framework": "us-zz-fixture-authority", "provenance": "state_standards", "stateCode": "ZZ",
    "stateName": "Synthetic", "stateStandardsIngested": True,
    "adultNotice": "AIVO teaches ZZ's own published standards here.",
}
VA_PROVENANCE = {
    "framework": "us-ccss", "provenance": "ccss_proxy_for_va", "stateCode": "VA",
    "stateName": "Virginia", "stateStandardsIngested": False,
    "adultNotice": "AIVO is teaching the Common Core State Standards here as a stand-in.",
}


def _resolved(*, leaid, name, state, prov, skills, units):
    return {"status": "resolved",
            "district": {"id": f"d-{leaid}", "leaid": leaid, "name": name, "state": state},
            "standardsProvenance": prov, "skills": skills, "units": units, "candidates": []}


class Jurisdiction:
    def __init__(self, result):
        self.result = result
        self.calls: list[tuple] = []

    async def __call__(self, subject, grade_band, **kw):
        self.calls.append((subject, grade_band, kw))
        return self.result


def _zz_jurisdiction(grade="1"):
    skills = list(reversed(_zz_skill_out(grade)))  # response order is NOT state order
    return Jurisdiction(_resolved(
        leaid="9900001", name="SYNTHETIC Fixture District", state="ZZ", prov=ZZ_PROVENANCE,
        skills=skills, units=units_from_skills(skills, "math", grade),
    ))


def _va_jurisdiction():
    skills = [{"id": "ccss.math.3.oa.a.1", "label": "Interpret products", "source":
               "CCSS.Math.Content.3.OA.A.1", "gradeBand": "3"}]
    return Jurisdiction(_resolved(
        leaid="5103640", name="Fairfax County Public Schools", state="VA", prov=VA_PROVENANCE,
        skills=skills, units=units_from_skills(skills, "math", "3"),
    ))


SPLIT = Jurisdiction({"status": "selection_required", "district": None,
                      "standardsProvenance": None, "skills": [], "units": [],
                      "candidates": [{"leaid": "4823640", "name": "Houston ISD", "weight": 0.7},
                                     {"leaid": "4816110", "name": "Aldine ISD", "weight": 0.3}]})


class _Result:
    def __init__(self, rows):
        self._rows = list(rows)

    def mappings(self):
        return self

    def first(self):
        return self._rows[0] if self._rows else None

    def all(self):
        return list(self._rows)


class FakeDB:
    def __init__(self, learner, *, assignments=(), public=(), units=None, objectives=None,
                 enrollments=(), teachers=()):
        self.learner = learner
        self.assignments = list(assignments)
        self.public = list(public)
        self.units = units or {}
        self.objectives = objectives or {}
        self.enrollments = list(enrollments)
        self.teachers = list(teachers)
        self.public_queries = 0

    def execute(self, stmt, params=None):
        sql = str(stmt)
        p = params or {}
        if "FROM learners WHERE id" in sql:
            return _Result([self.learner])
        if "FROM curriculum_assignments" in sql and "jurisdictionPublic" in sql:
            self.public_queries += 1
            return _Result([r for r in self.public if r["scope_id"] == p.get("leaid")])
        if "FROM curriculum_assignments" in sql:
            return _Result(self.assignments)
        if "FROM learner_teachers" in sql:
            return _Result(self.teachers)
        if "FROM classroom_enrollments" in sql:
            return _Result([{"classroom_id": c} for c in self.enrollments])
        if "FROM curriculum_version_units" in sql:
            return _Result(self.units.get(p.get("vid"), []))
        if "FROM curriculum_unit_objectives" in sql:
            return _Result(self.objectives.get(p.get("uid"), []))
        return _Result([])


def _learner(**over):
    base = {
        "tenant_id": TENANT, "grade_level": "1", "upcoming_grade": None,
        "academic_year": "2026-2027", "curriculum_framework": "Charlotte Mason",
        "curriculum_alignment": {"framework_id": "parent-picked-framework"},
        "schooling_mode": "homeschool", "subject_source_policies": {},
        "summer_bridge_preference": None, "jurisdiction": None,
        "district_id": None, "district_name": None, "school_id": None,
        "zip_code": "99001", "country": "US", "region": None,
        "affiliation_status": None,
    }
    base.update(over)
    return base


async def _accept_all(proposed, **_kw):
    return SimpleNamespace(accepted=list(proposed), rejected=[], catalogue_available=True)


class Units:
    def __init__(self):
        self.calls: list[str] = []

    async def __call__(self, subject, band, **kw):
        self.calls.append(band)
        return [{"title": f"Grade {band} label units", "grade_band": band,
                 "topics": ["label topic"], "standards": ["CCSS.Math.Content.1.OA.A.1"]}]


def _resolve(db, jurisdiction, *, subject="math", on="2026-10-07", units=None):
    units = units or Units()
    ctx = asyncio.run(resolve_curriculum_context(
        db, "L1", subject, on_date=on, fetch_units=units, validate_codes=_accept_all,
        fetch_jurisdiction=jurisdiction,
    ))
    return ctx, units


# ---------------------------------------------------------------------------
# Precedence (pure)
# ---------------------------------------------------------------------------
def test_tier_precedence_school_bound_and_home_modes():
    assert source_tier_precedence("in_school", "school") == [
        TIER_TEACHER_PLAN, TIER_SCHOOL, TIER_DISTRICT, TIER_ZIP_JURISDICTION,
        TIER_JURISDICTION_LABEL, "grade_fallback",
    ]
    home = [TIER_TEACHER_PLAN, TIER_ZIP_JURISDICTION, TIER_HOMESCHOOL_FRAMEWORK,
            TIER_JURISDICTION_LABEL, "grade_fallback"]
    assert source_tier_precedence("homeschool", "home") == home
    assert source_tier_precedence("not_in_school", "home") == home
    assert source_tier_precedence("hybrid", "home") == home
    assert source_tier_precedence("hybrid", "school")[3] == TIER_ZIP_JURISDICTION


def test_teacher_beats_district_beats_zip_and_zip_beats_framework():
    full = {TIER_TEACHER_PLAN: "t", TIER_DISTRICT: "d", TIER_ZIP_JURISDICTION: "z",
            TIER_JURISDICTION_LABEL: "j"}
    assert select_curriculum_source_tier(full, "in_school") == (TIER_TEACHER_PLAN, "t")
    full.pop(TIER_TEACHER_PLAN)
    assert select_curriculum_source_tier(full, "in_school") == (TIER_DISTRICT, "d")
    full.pop(TIER_DISTRICT)
    assert select_curriculum_source_tier(full, "in_school") == (TIER_ZIP_JURISDICTION, "z")
    home = {TIER_ZIP_JURISDICTION: "z", TIER_HOMESCHOOL_FRAMEWORK: "f", TIER_SCHOOL: "s"}
    assert select_curriculum_source_tier(home, "homeschool", "home") == (TIER_ZIP_JURISDICTION, "z")
    home.pop(TIER_ZIP_JURISDICTION)
    assert select_curriculum_source_tier(home, "homeschool", "home") == (TIER_HOMESCHOOL_FRAMEWORK, "f")
    assert source_for_tier(TIER_ZIP_JURISDICTION) == SRC_JURISDICTION
    assert source_for_tier(TIER_JURISDICTION_LABEL) == SRC_JURISDICTION


# ---------------------------------------------------------------------------
# Homeschool + us-zz fixture ZIP → the fixture state's standards, state order
# ---------------------------------------------------------------------------
def test_homeschool_learner_with_fixture_zip_gets_state_standards_in_state_order():
    j = _zz_jurisdiction("1")
    ctx, units = _resolve(FakeDB(_learner()), j)
    assert ctx["curriculumSource"] == SRC_JURISDICTION
    assert ctx["curriculumSourceTier"] == TIER_ZIP_JURISDICTION
    assert ctx["provenance"]["sourceTier"] == TIER_ZIP_JURISDICTION
    assert ctx["curriculumSourceId"] == "9900001"
    assert ctx["sourceStatus"] == "standards_catalogue"
    zj = ctx["zipJurisdiction"]
    assert zj["status"] == "resolved" and zj["tier"] == "zip_jurisdiction"
    assert zj["provenance"] == "state_standards" and zj["framework"] == "us-zz-fixture"
    assert zj["state"] == "ZZ" and zj["stateStandardsIngested"] is True
    assert zj["contentSource"] == "state_standards"
    order = zj["stateOrder"]
    assert order["stateCode"] == "ZZ" and order["gradeBand"] == "1" and order["subject"] == "math"
    assert [s["code"] for s in order["standards"]] == ["ZZ.M.1.1", "ZZ.M.1.2", "ZZ.M.1.3"]
    assert [s["order"] for s in order["standards"]] == [1, 2, 3]
    assert order["standards"][0]["crosswalkCodes"] == ["1.NBT.A.1"]
    assert order["standards"][1]["crosswalk"] == ["ccss.math.1.oa.a.1"]
    # Content follows the state's order, not the response order / CCSS ids.
    assert ctx["standards"] == ["ZZ.M.1.1", "ZZ.M.1.2", "ZZ.M.1.3"]
    assert ctx["objectives"][0] == "SYNTHETIC: count forward to 120"
    # The parent's framework label does NOT override the state (D-30) and the
    # label catalogue is never consulted.
    assert units.calls == []
    assert ctx["provenance"]["zipJurisdiction"] == {
        "status": "resolved", "state": "ZZ", "leaid": "9900001", "framework": "us-zz-fixture",
        "provenance": "state_standards", "contentSource": "state_standards",
    }
    # The ZIP tier was asked for the ENROLLED grade's standards by ZIP.
    assert j.calls[0][1] == "1" and j.calls[0][2]["zip_code"] == "99001"


def test_virginia_zip_without_sol_ingested_is_an_honest_ccss_proxy():
    learner = _learner(grade_level="3", zip_code="22030")
    ctx, _units = _resolve(FakeDB(learner), _va_jurisdiction())
    zj = ctx["zipJurisdiction"]
    assert ctx["curriculumSourceTier"] == TIER_ZIP_JURISDICTION
    assert zj["framework"] == "us-ccss" and zj["provenance"] == "ccss_proxy_for_va"
    assert zj["stateOrder"] is None and zj["stateStandardsIngested"] is False
    assert zj["contentSource"] == "ccss_catalogue"
    assert "stand-in" in zj["adultNotice"]  # adult-only notice, passed through
    assert ctx["honesty"] == {
        "state": "stand_in",
        "fallbackUsed": False,
        "standardsStandIn": {
            "framework": "us-ccss",
            "reason": VA_PROVENANCE["adultNotice"],
        },
        "unverifiedStandards": [],
    }
    assert ctx["sourceStatus"] == "standards_catalogue"
    assert ctx["fallbackUsed"] is False


def test_split_zip_returns_candidates_and_guesses_nothing():
    ctx, units = _resolve(FakeDB(_learner()), SPLIT)
    zj = ctx["zipJurisdiction"]
    assert zj["status"] == "selection_required"
    assert [c["leaid"] for c in zj["candidates"]] == ["4823640", "4816110"]
    assert zj["leaid"] is None and zj["state"] is None and zj["contentSource"] is None
    # No district picked → the parent framework label applies (ZIP cannot decide).
    assert ctx["curriculumSource"] == SRC_HOMESCHOOL_FRAMEWORK
    assert ctx["curriculumSourceTier"] == TIER_HOMESCHOOL_FRAMEWORK
    assert units.calls == ["1"]


def test_split_zip_ending_in_grade_fallback_says_why():
    learner = _learner(curriculum_framework=None, curriculum_alignment={}, zip_code="77003")

    async def none(*_a, **_k):
        return []

    ctx, _u = _resolve(FakeDB(learner), SPLIT, units=none)
    assert ctx["curriculumSource"] == SRC_GRADE_FALLBACK
    assert ctx["curriculumSourceTier"] == "grade_fallback"
    assert ctx["degradationReason"] == "no_catalogue_units_for_grade"
    assert ctx["zipJurisdiction"]["status"] == "selection_required"


def test_learner_leaid_is_preferred_over_the_zip():
    j = _zz_jurisdiction()
    _resolve(FakeDB(_learner(district_id="9900001")), j)
    assert j.calls[0][2] == {"zip_code": "99001", "district_id": "9900001", "country": "US"}
    j2 = _zz_jurisdiction()
    _resolve(FakeDB(_learner(district_id="tx-houston-isd")), j2)
    assert j2.calls[0][2]["district_id"] is None  # a slug never outranks the ZIP


# ---------------------------------------------------------------------------
# In-school: teacher syllabus beats district beats ZIP
# ---------------------------------------------------------------------------
def _assignment(**over):
    base = {
        "assignment_id": "asg-t", "scope_type": "CLASSROOM", "scope_id": "room-1",
        "subject": "math", "grade_level": "1", "effective_from": "2026-08-01",
        "effective_to": None, "precedence": 0, "assignment_status": "active",
        "tenant_id": TENANT, "version_id": "ver-t", "version_status": "PUBLISHED",
        "version_title": "Room 1 Math", "version_subject": "math", "academic_year": "2026-2027",
        "course_code": None, "course_name": None, "version_effective_from": None,
        "version_effective_to": None, "version_tenant_id": TENANT, "source_tenant_id": TENANT,
        "authority_type": "classroom_teacher", "authority_ref": "teach-1",
        "authority_name": "Mr. Lee", "assigned_by": "teach-1", "verification_status": "unverified",
    }
    base.update(over)
    return base


DISTRICT_ROW = _assignment(assignment_id="asg-d", scope_type="DISTRICT", scope_id="9900001",
                           version_id="ver-d", authority_type="district", authority_ref="9900001",
                           authority_name="Fixture District", verification_status="verified")


def _in_school(**over):
    return _learner(schooling_mode="in_school", district_id="9900001",
                    affiliation_status="confirmed", **over)


def test_teacher_syllabus_beats_district_beats_zip():
    j = _zz_jurisdiction()
    db = FakeDB(_in_school(), assignments=[_assignment(), DISTRICT_ROW], enrollments=["room-1"],
                teachers=[{"teacher_user_id": "teach-1", "status": "ACCEPTED"}])
    ctx, _u = _resolve(db, j)
    assert ctx["curriculumSource"] == SRC_TEACHER_PLAN
    assert ctx["curriculumSourceTier"] == TIER_TEACHER_PLAN
    assert ctx["zipJurisdiction"] is None and j.calls == []  # no extra network call

    j = _zz_jurisdiction()
    ctx, _u = _resolve(FakeDB(_in_school(), assignments=[DISTRICT_ROW]), j)
    assert ctx["curriculumSourceTier"] == TIER_DISTRICT and j.calls == []

    j = _zz_jurisdiction()
    ctx, _u = _resolve(FakeDB(_in_school()), j)
    assert ctx["curriculumSourceTier"] == TIER_ZIP_JURISDICTION
    assert ctx["curriculumSource"] == SRC_JURISDICTION


def test_in_school_without_published_curriculum_or_plan_still_carries_zip_content():
    ctx, _u = _resolve(FakeDB(_in_school()), _zz_jurisdiction())
    assert ctx["deliveryMode"] == "degraded_fallback"
    assert ctx["degradationReason"] == "no_school_pacing_plan"
    assert ctx["standards"] == ["ZZ.M.1.1", "ZZ.M.1.2", "ZZ.M.1.3"]
    assert ctx["zipJurisdiction"]["stateOrder"] is not None
    assert ctx["curriculumSourceId"] == "9900001"


def test_zip_tier_unavailable_falls_to_the_jurisdiction_label():
    down = Jurisdiction({"status": "unavailable", "district": None, "standardsProvenance": None,
                         "skills": [], "units": [], "candidates": []})
    ctx, _u = _resolve(FakeDB(_in_school(jurisdiction="ZZ, US")), down)
    assert ctx["curriculumSourceTier"] == TIER_JURISDICTION_LABEL
    assert ctx["zipJurisdiction"]["status"] == "unavailable"
    assert ctx["zipJurisdiction"]["contentSource"] is None


# ---------------------------------------------------------------------------
# jurisdiction_public district curricula (contract F)
# ---------------------------------------------------------------------------
def _public_row(**over):
    row = dict(DISTRICT_ROW, tenant_id="other-tenant", version_tenant_id="other-tenant",
               source_tenant_id="other-tenant",
               version_provenance={"jurisdictionPublic": {"asg-d": {"enabled": True,
                                                                     "districtLeaid": "9900001"}}})
    row.update(over)
    return row


PUBLIC_UNITS = {"ver-d": [{"id": "u-d1", "term_number": 1, "order_index": 0,
                           "title": "District unit: counting", "duration_weeks": 3,
                           "topics": [], "vocabulary": [], "pacing_start": None,
                           "pacing_end": None}]}
PUBLIC_OBJECTIVES = {"u-d1": [{"id": "od-1", "unit_id": "u-d1", "order_index": 0,
                               "objective_text": "Count to 120", "requirement": "required",
                               "cognitive_level": None, "skill_refs": [],
                               "mapping_status": "unmapped", "mapping_source": None,
                               "standard_codes": ["CCSS.Math.Content.1.NBT.A.1"]}]}


def test_public_district_curriculum_refines_the_order_for_in_school_learners():
    db = FakeDB(_in_school(), public=[_public_row()], units=PUBLIC_UNITS,
                objectives=PUBLIC_OBJECTIVES)
    ctx, _u = _resolve(db, _zz_jurisdiction())
    assert ctx["curriculumSource"] == SRC_JURISDICTION
    assert ctx["curriculumSourceTier"] == TIER_ZIP_JURISDICTION
    assert ctx["sourceStatus"] == "published"
    assert ctx["curriculumVersionId"] == "ver-d"
    assert ctx["provenance"]["assignmentId"] == "asg-d"
    assert ctx["activeUnitId"] == "u-d1"
    assert ctx["objectives"] == ["Count to 120"]
    zj = ctx["zipJurisdiction"]
    assert zj["contentSource"] == "district_public_curriculum"
    assert zj["districtPublicCurriculum"] == {"assignmentId": "asg-d", "versionId": "ver-d",
                                              "districtLeaid": "9900001"}


def test_public_district_curriculum_never_reaches_homeschoolers():
    db = FakeDB(_learner(district_id="9900001"), public=[_public_row()], units=PUBLIC_UNITS,
                objectives=PUBLIC_OBJECTIVES)
    ctx, _u = _resolve(db, _zz_jurisdiction())
    assert db.public_queries == 0
    assert ctx["zipJurisdiction"]["contentSource"] == "state_standards"
    assert ctx["sourceStatus"] == "standards_catalogue"


def test_public_flag_source_and_scope_rules():
    pick = select_jurisdiction_public_assignment(
        [_public_row()], subject="math", on="2026-10-07", leaid="9900001", learner_grade="1")
    assert pick and pick["assignment_id"] == "asg-d"
    for bad in (
        _public_row(version_provenance={}),
        _public_row(version_provenance={"jurisdictionPublic": {"asg-d": {"enabled": False}}}),
        _public_row(version_provenance={"jurisdictionPublic": {"other": {"enabled": True}}}),
        _public_row(verification_status="unverified"),
        _public_row(authority_type="school"),
        _public_row(scope_id="1234567"),
        _public_row(grade_level="5"),
        _public_row(scope_type="SCHOOL"),
    ):
        assert select_jurisdiction_public_assignment(
            [bad], subject="math", on="2026-10-07", leaid="9900001", learner_grade="1") is None


def test_public_rows_from_two_tenants_pick_nothing_and_log_ids_only(caplog):
    rival = _public_row(
        assignment_id="asg-x", version_id="ver-x", tenant_id="rival-tenant",
        version_tenant_id="rival-tenant", source_tenant_id="rival-tenant",
        authority_name="Rival District Name", version_title="Rival Title",
        version_provenance={"jurisdictionPublic": {"asg-x": {"enabled": True}}})
    with caplog.at_level("WARNING", logger="brain-svc.curriculum_resolver"):
        pick = select_jurisdiction_public_assignment(
            [_public_row(), rival], subject="math", on="2026-10-07", leaid="9900001",
            learner_grade="1")
    assert pick is None
    rec = next(r for r in caplog.records
               if r.getMessage() == "curriculum_resolver_jurisdiction_public_multiple_tenants")
    assert rec.leaid == "9900001"
    assert rec.tenantIds == ["other-tenant", "rival-tenant"]
    assert rec.assignmentIds == ["asg-d", "asg-x"]
    logged = repr(rec.__dict__)
    assert "Rival District Name" not in logged and "Rival Title" not in logged
    # A row whose version or source sits in another tenant is a second owner too.
    split = _public_row(version_tenant_id="rival-tenant")
    assert select_jurisdiction_public_assignment(
        [split], subject="math", on="2026-10-07", leaid="9900001", learner_grade="1") is None
    # One tenant with several public rows still picks (no false conflict);
    # a rival's row for ANOTHER district never counts against this one.
    same = _public_row(assignment_id="asg-d2", subject="ela",
                       version_provenance={"jurisdictionPublic": {"asg-d2": {"enabled": True}}})
    elsewhere = dict(rival, scope_id="1234567")
    pick = select_jurisdiction_public_assignment(
        [_public_row(), same, elsewhere], subject="math", on="2026-10-07", leaid="9900001",
        learner_grade="1")
    assert pick and pick["assignment_id"] == "asg-d"


def test_two_tenants_marking_one_district_public_degrade_to_the_state_order():
    rival = _public_row(
        assignment_id="asg-x", version_id="ver-x", tenant_id="rival-tenant",
        version_tenant_id="rival-tenant", source_tenant_id="rival-tenant",
        version_provenance={"jurisdictionPublic": {"asg-x": {"enabled": True}}})
    units = dict(PUBLIC_UNITS, **{"ver-x": [dict(PUBLIC_UNITS["ver-d"][0], id="u-x1",
                                                 title="Rival unit")]})
    db = FakeDB(_in_school(), public=[_public_row(), rival], units=units,
                objectives=PUBLIC_OBJECTIVES)
    ctx, _u = _resolve(db, _zz_jurisdiction())
    assert db.public_queries == 1
    assert ctx["curriculumSourceTier"] == TIER_ZIP_JURISDICTION
    # No cross-tenant curriculum: no version, assignment, unit or objective
    # from either district version — the state's own order instead.
    assert ctx["sourceStatus"] == "standards_catalogue"
    assert ctx["curriculumVersionId"] is None and ctx["course"] is None
    assert ctx["provenance"]["assignmentId"] is None
    assert ctx["activeUnitId"] is None
    assert ctx["activeUnit"] not in ("District unit: counting", "Rival unit")
    assert "Count to 120" not in ctx["objectives"]
    assert ctx["standards"] == ["ZZ.M.1.1", "ZZ.M.1.2", "ZZ.M.1.3"]
    zj = ctx["zipJurisdiction"]
    assert zj["districtPublicCurriculum"] is None
    assert zj["contentSource"] == "state_standards"
    assert zj["stateOrder"]["standards"][0]["code"] == "ZZ.M.1.1"


def test_zip_block_shape_for_unavailable_and_no_zip():
    block = build_zip_jurisdiction_block({"status": "no_zip"}, zip_code=None, subject="math",
                                         enrolled_grade="3")
    assert block["status"] == "no_zip" and block["zip"] is None
    assert block["candidates"] == [] and block["stateOrder"] is None


# ---------------------------------------------------------------------------
# fetch_zip_jurisdiction transport mapping (never raises)
# ---------------------------------------------------------------------------
@pytest.fixture()
def lookup(monkeypatch):
    """Route next_grade's httpx client through a MockTransport."""
    state: dict = {"handler": None, "requests": []}
    real_client = httpx.AsyncClient

    def _factory(*args, **kwargs):
        def handler(request: httpx.Request) -> httpx.Response:
            state["requests"].append(request)
            return state["handler"](request)

        return real_client(transport=httpx.MockTransport(handler), timeout=kwargs.get("timeout"))

    monkeypatch.setattr(next_grade.httpx, "AsyncClient", _factory)
    return state


def _run(coro):
    return asyncio.run(coro)


def test_fetch_resolved_maps_district_provenance_skills_and_state_units(lookup):
    skills = _zz_skill_out("1")
    lookup["handler"] = lambda r: httpx.Response(200, json={
        "district": {"id": "us-zz-fixture-district", "name": "Fixture", "state": "ZZ",
                     "zipCodes": [], "leaid": "9900001"},
        "skills": list(reversed(skills)), "contentPacks": [],
        "resolution": {"status": "resolved", "standardsProvenance": ZZ_PROVENANCE},
    })
    out = _run(fetch_zip_jurisdiction("math", "1", zip_code="99001-1234", district_id="9900001"))
    assert out["status"] == "resolved"
    assert out["district"] == {"id": "us-zz-fixture-district", "leaid": "9900001",
                               "name": "Fixture", "state": "ZZ"}
    assert out["standardsProvenance"]["provenance"] == "state_standards"
    assert [u["standards"] for u in out["units"]] == [["ZZ.M.1.1", "ZZ.M.1.2", "ZZ.M.1.3"]]
    params = dict(lookup["requests"][0].url.params)
    assert params == {"subject": "math", "gradeBand": "1", "districtId": "9900001"}


def test_fetch_split_zip_is_selection_required_with_candidates(lookup):
    # curriculum-svc's error-envelope handler sends the refusal AS the body
    # (no FastAPI "detail" wrapper) — the shape the service really returns.
    lookup["handler"] = lambda r: httpx.Response(409, json={
        "status": "unresolved", "reason": "selection_required", "selectionRequired": True,
        "candidates": [],
        "evidenceConsidered": [
            {"tier": "postal_code_candidate", "scopeId": "4823640", "districtId": "tx-houston-isd"},
            {"tier": "postal_code_candidate", "scopeId": "4816110", "districtId": "4816110"},
        ]})
    out = _run(fetch_zip_jurisdiction("reading", "4", zip_code="77003"))
    assert out["status"] == "selection_required"
    assert [c["leaid"] for c in out["candidates"]] == ["4823640", "4816110"]
    assert out["district"] is None and out["units"] == []
    assert dict(lookup["requests"][0].url.params)["subject"] == "ela"


def test_fetch_spans_districts_body_and_other_statuses(lookup):
    lookup["handler"] = lambda r: httpx.Response(409, json={
        "reason": "postal_code_spans_districts",
        "candidates": [{"leaid": "4823640", "name": "Houston ISD", "weight": 0.61}]})
    out = _run(fetch_zip_jurisdiction("math", "4", zip_code="77003"))
    assert out["candidates"] == [{"leaid": "4823640", "name": "Houston ISD", "weight": 0.61}]
    # A FastAPI-default {"detail": {...}} wrapper is still read (fallback).
    lookup["handler"] = lambda r: httpx.Response(409, json={"detail": {
        "reason": "postal_code_spans_districts",
        "candidates": [{"leaid": "4823640", "name": "Houston ISD", "weight": 0.61}]}})
    assert _run(fetch_zip_jurisdiction("math", "4", zip_code="77003"))["status"] == (
        "selection_required"
    )
    lookup["handler"] = lambda r: httpx.Response(409, json={"reason": "postal_code_not_mapped"})
    assert _run(fetch_zip_jurisdiction("math", "4", zip_code="00001"))["status"] == "not_mapped"
    lookup["handler"] = lambda r: httpx.Response(404, json={"detail": "nope"})
    assert _run(fetch_zip_jurisdiction("math", "4", zip_code="00001"))["status"] == "not_mapped"
    lookup["handler"] = lambda r: httpx.Response(503, text="down")
    assert _run(fetch_zip_jurisdiction("math", "4", zip_code="77002"))["status"] == "unavailable"
    lookup["handler"] = lambda r: httpx.Response(200, json={"district": None, "skills": []})
    assert _run(fetch_zip_jurisdiction("math", "4", zip_code="77002"))["status"] == "not_mapped"

    def boom(_r):
        raise httpx.ConnectError("refused")

    lookup["handler"] = boom
    assert _run(fetch_zip_jurisdiction("math", "4", zip_code="77002"))["status"] == "unavailable"
    count = len(lookup["requests"])
    assert _run(fetch_zip_jurisdiction("math", "4"))["status"] == "no_zip"
    assert len(lookup["requests"]) == count  # no network without evidence


# ---------------------------------------------------------------------------
# Codes
# ---------------------------------------------------------------------------
@pytest.mark.parametrize(
    ("code", "short"),
    [("CCSS.Math.Content.4.NF.A.1", "4.NF.A.1"), ("CCSS.ELA-Literacy.RF.4.1", "RF.4.1"),
     ("ccss.math.content.k.cc.a.1", "k.cc.a.1"), ("ZZ.M.1.1", "ZZ.M.1.1"),
     ("4.NF.A.1", "4.NF.A.1"), ("", "")],
)
def test_ccss_short_code(code, short):
    assert ccss_short_code(code) == short


@pytest.mark.parametrize(
    ("sid", "code"),
    [("ccss.math.1.oa.a.1", "1.OA.A.1"), ("ccss.ela.rf.k.1", "RF.K.1"),
     ("ccss.ela.rf.4.3a", "RF.4.3a"), ("ccss.math.4.nf.a.1", "4.NF.A.1"),
     ("us-zz-fixture.math.1.1", None), ("ccss.math", None), ("", None)],
)
def test_crosswalk_code(sid, code):
    assert crosswalk_code(sid) == code


def test_state_units_chunk_in_state_order():
    skills = [{"id": f"s{i}", "label": f"std {i}", "stateCode": f"ZZ.{i}", "stateOrder": 13 - i}
              for i in range(13)]
    units = group_state_skills_into_units(skills, "1", opening_units=None)
    assert [len(u["standards"]) for u in units] == [6, 6, 1]
    assert units[0]["standards"][0] == "ZZ.12"
    assert len(group_state_skills_into_units(skills, "1")) == 2


def test_state_codes_validate_through_their_catalogue_skill_ids():
    # The catalogue validator matches SKILL IDS (curriculum_validator), never
    # notations: a served state code survives because its id is checked.
    seen: list[list[str]] = []

    async def ids_only(proposed, **_kw):
        codes = [n["code"] for n in proposed]
        seen.append(codes)
        ok = [n for n in proposed if n["code"].startswith("us-zz-fixture.")]
        return SimpleNamespace(accepted=ok, rejected=[n for n in proposed if n not in ok],
                               catalogue_available=True)

    ctx = asyncio.run(resolve_curriculum_context(
        FakeDB(_learner()), "L1", "math", on_date="2026-10-07", fetch_units=Units(),
        validate_codes=ids_only, fetch_jurisdiction=_zz_jurisdiction("1"),
    ))
    assert seen == [["us-zz-fixture.math.1.1", "us-zz-fixture.math.1.2", "us-zz-fixture.math.1.3"]]
    assert ctx["standards"] == ["ZZ.M.1.1", "ZZ.M.1.2", "ZZ.M.1.3"]
