"""GL-A4-4 remainder — curriculum entity lookup APIs.

The alignment hierarchy (version → units → objectives → standards) is
finally SERVED, with the truth rules pinned here:

  * every response carries the exact version pin + source authority block;
  * lifecycle is served as stored (`servable` explicit, DRAFT never masked);
  * standards keep their real validation states — `validated` is true only
    for catalogue-confirmed codes, and the version standard set never
    merges validated with unvalidated;
  * skill refs are references, not duplicated skill models;
  * unknown ids are 404s; foreign tenants are 403s; platform rows
    (tenant NULL) are readable by any authenticated principal.

Handlers are exercised directly with a keyword-routing FakeDB — the same
offline pattern as test_curriculum_assignment_tiers.py.
"""
from __future__ import annotations

import pytest
from fastapi import HTTPException

from brain_svc.auth import AuthClaims
from brain_svc.routes.curriculum_entities import (
    get_objective,
    get_unit,
    get_version,
    get_version_standards,
)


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
    """Routes the routes' SQL by table keyword so handlers run offline."""

    def __init__(self, *, versions=None, units=None, objectives=None, standards=None,
                 version_standards=None, superseded_by=None):
        self.versions = versions or {}
        self.units = units or []
        self.objectives = objectives or []
        self.standards = standards or []
        self.version_standards = version_standards or []
        self.superseded_by = superseded_by or []

    def execute(self, clause, params=None):
        sql = str(clause)
        params = params or {}
        if "FROM curriculum_versions v" in sql:
            row = self.versions.get(str(params.get("vid")))
            return _Result([row] if row else [])
        if "supersedes_version_id = :vid" in sql:
            return _Result(self.superseded_by)
        if "FROM curriculum_objective_standards s" in sql and "GROUP BY" in sql:
            return _Result(self.version_standards)
        if "FROM curriculum_objective_standards" in sql:
            oids = {str(o) for o in (params.get("oids") or [])}
            return _Result([s for s in self.standards if str(s["objective_id"]) in oids])
        if "FROM curriculum_version_units" in sql and "WHERE id = :uid" in sql:
            rows = [u for u in self.units if str(u["id"]) == str(params.get("uid"))]
            return _Result(rows)
        if "FROM curriculum_version_units" in sql:
            return _Result([u for u in self.units if str(u.get("version_id", "v1")) == str(params.get("vid")) or "version_id" not in u])
        if "FROM curriculum_unit_objectives o" in sql and "JOIN curriculum_version_units" in sql:
            rows = [o for o in self.objectives if str(o["id"]) == str(params.get("oid"))]
            return _Result(rows)
        if "FROM curriculum_unit_objectives" in sql:
            return _Result([o for o in self.objectives if str(o["unit_id"]) == str(params.get("uid"))])
        raise AssertionError(f"unrouted SQL in FakeDB: {sql[:120]}")


def _version_row(**over):
    row = {
        "id": "v1",
        "tenant_id": "ten-1",
        "title": "Grade 4 Mathematics",
        "subject": "math",
        "grade_level": "4",
        "grade_level_high": None,
        "academic_year": "2026-2027",
        "term": "Fall",
        "term_count": 2,
        "course_code": "MATH-4",
        "course_name": "Mathematics Grade 4",
        "status": "PUBLISHED",
        "version_number": 3,
        "effective_from": None,
        "effective_to": None,
        "published_at": None,
        "supersedes_version_id": "v0",
        "change_summary": "Re-sequenced fractions unit",
        "created_at": None,
        "source_id": "src-1",
        "authority_type": "district",
        "authority_name": "Springfield USD",
        "authority_ref": "nces-12345",
        "source_type": "official_publication",
        "source_url": "https://springfield.example/curriculum.pdf",
        "licensing": {"license": "district-internal"},
        "verification_status": "verified",
        "verified_at": None,
    }
    row.update(over)
    return row


AUTH_SAME_TENANT = AuthClaims(sub="u1", email="t@x", role="TEACHER", tenant_id="ten-1")
AUTH_OTHER_TENANT = AuthClaims(sub="u2", email="o@x", role="TEACHER", tenant_id="ten-2")
AUTH_SERVICE = AuthClaims(sub="svc", email="s@x", role="service", tenant_id=None)


def _db_with_hierarchy(version=None):
    return FakeDB(
        versions={"v1": version or _version_row()},
        units=[
            {
                "id": "u1", "version_id": "v1", "term_number": 1, "order_index": 0,
                "title": "Fractions", "duration_weeks": 3, "topics": ["equivalence"],
                "vocabulary": ["numerator"], "pacing_start": None, "pacing_end": None,
                "confidence": 0.92, "source_anchor": {"start": 120, "end": 480},
            },
        ],
        objectives=[
            {
                "id": "o1", "unit_id": "u1", "order_index": 0,
                "objective_text": "Explain fraction equivalence",
                "requirement": "required", "cognitive_level": "understand",
                "confidence": 0.9, "skill_refs": [{"graph": "aivo", "skillId": "math.4.nf.1"}],
                "version_id": "v1", "unit_title": "Fractions",
            },
        ],
        standards=[
            {"objective_id": "o1", "standard_code": "CCSS.4.NF.A.1", "framework": "CCSS",
             "validation_status": "valid"},
            {"objective_id": "o1", "standard_code": "CCSS.TYPO.1", "framework": "CCSS",
             "validation_status": "unrecognized"},
        ],
    )


class TestVersionLookup:
    def test_serves_course_lifecycle_source_and_units_with_anchors(self):
        out = get_version("v1", db=_db_with_hierarchy(), auth=AUTH_SAME_TENANT)
        assert out["curriculumVersionId"] == "v1"
        assert out["versionNumber"] == 3
        assert out["status"] == "PUBLISHED"
        assert out["servable"] is True
        assert out["supersedesVersionId"] == "v0"
        assert out["course"]["courseCode"] == "MATH-4"
        assert out["course"]["subject"] == "math"
        # Jurisdiction provenance is the verified authority block.
        assert out["source"]["authorityType"] == "district"
        assert out["source"]["verificationStatus"] == "verified"
        assert out["source"]["licensing"] == {"license": "district-internal"}
        assert out["units"][0]["unitId"] == "u1"
        assert out["units"][0]["sourceAnchor"] == {"start": 120, "end": 480}

    def test_draft_is_served_as_draft_never_masked(self):
        db = _db_with_hierarchy(version=_version_row(status="DRAFT"))
        out = get_version("v1", db=db, auth=AUTH_SAME_TENANT)
        assert out["status"] == "DRAFT"
        assert out["servable"] is False

    def test_unknown_version_is_404_not_empty_200(self):
        with pytest.raises(HTTPException) as exc:
            get_version("missing", db=_db_with_hierarchy(), auth=AUTH_SAME_TENANT)
        assert exc.value.status_code == 404

    def test_foreign_tenant_is_403(self):
        with pytest.raises(HTTPException) as exc:
            get_version("v1", db=_db_with_hierarchy(), auth=AUTH_OTHER_TENANT)
        assert exc.value.status_code == 403

    def test_platform_rows_readable_by_any_principal_and_service_reads_all(self):
        platform = _db_with_hierarchy(version=_version_row(tenant_id=None))
        out = get_version("v1", db=platform, auth=AUTH_OTHER_TENANT)
        assert out["curriculumVersionId"] == "v1"
        tenant_scoped = _db_with_hierarchy()
        out2 = get_version("v1", db=tenant_scoped, auth=AUTH_SERVICE)
        assert out2["curriculumVersionId"] == "v1"


class TestUnitAndObjectiveLookup:
    def test_unit_serves_objectives_with_real_standard_states(self):
        out = get_unit("u1", db=_db_with_hierarchy(), auth=AUTH_SAME_TENANT)
        assert out["curriculumVersionId"] == "v1"
        assert out["unit"]["title"] == "Fractions"
        obj = out["objectives"][0]
        assert obj["skillRefs"] == [{"graph": "aivo", "skillId": "math.4.nf.1"}]
        by_code = {s["standardCode"]: s for s in obj["standards"]}
        assert by_code["CCSS.4.NF.A.1"]["validated"] is True
        assert by_code["CCSS.TYPO.1"]["validated"] is False
        assert by_code["CCSS.TYPO.1"]["validationStatus"] == "unrecognized"

    def test_objective_lookup_carries_version_pin_and_unit_context(self):
        out = get_objective("o1", db=_db_with_hierarchy(), auth=AUTH_SAME_TENANT)
        assert out["curriculumVersionId"] == "v1"
        assert out["unitTitle"] == "Fractions"
        assert out["objective"]["objectiveText"] == "Explain fraction equivalence"
        assert out["source"]["authorityName"] == "Springfield USD"

    def test_unknown_unit_and_objective_are_404(self):
        db = _db_with_hierarchy()
        with pytest.raises(HTTPException) as e1:
            get_unit("missing", db=db, auth=AUTH_SAME_TENANT)
        assert e1.value.status_code == 404
        with pytest.raises(HTTPException) as e2:
            get_objective("missing", db=db, auth=AUTH_SAME_TENANT)
        assert e2.value.status_code == 404


class TestVersionStandardSet:
    def test_validated_and_unvalidated_are_never_merged(self):
        db = _db_with_hierarchy()
        db.version_standards = [
            {"standard_code": "CCSS.4.NF.A.1", "framework": "CCSS",
             "validation_status": "valid", "objective_count": 3},
            {"standard_code": "CCSS.TYPO.1", "framework": "CCSS",
             "validation_status": "unrecognized", "objective_count": 1},
        ]
        out = get_version_standards("v1", db=db, auth=AUTH_SAME_TENANT)
        assert [s["standardCode"] for s in out["validatedStandards"]] == ["CCSS.4.NF.A.1"]
        assert [s["standardCode"] for s in out["unvalidatedStandards"]] == ["CCSS.TYPO.1"]
        assert out["validatedStandards"][0]["objectiveCount"] == 3
        assert out["curriculumVersionId"] == "v1"
