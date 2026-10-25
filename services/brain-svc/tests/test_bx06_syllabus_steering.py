"""BX06 — the teacher's syllabus chooses the lesson (brain-svc, offline).

Pins, without a database:

  * contract C — every objectiveDetails entry carries ``skillRefs`` (bare
    graph skill ids flattened from either stored shape) and
    ``mappingStatus``; refs ride the wire ONLY for steering statuses;
  * contract B — confirmed always steers, proposed only under the tenant
    policy ``settings.teacherObjectiveProposedMappingsSteer === true``,
    unmapped never; a pre-0346 row (no status) mirrors the backfill rule;
  * contract F — the pure unit-pacing walk skips a 2-week winter break,
    honours duration_weeks / term starts / explicit dates and is
    deterministic; the resolver's unit pick uses the dates and labels the
    units[0] fallback in provenance;
  * the internal unit-pacing route is service-only and 404s a foreign
    tenant / malformed id.

Real-Postgres coverage (persisted dates, idempotency, calendar publish hook)
lives in test_bx06_unit_pacing_realdb.py.
"""
from __future__ import annotations

import asyncio
from types import SimpleNamespace

import pytest
from fastapi import HTTPException

from brain_svc.services.curriculum_resolver import (
    MAPPING_CONFIRMED,
    MAPPING_PROPOSED,
    MAPPING_UNMAPPED,
    UNIT_PICK_FIRST_UNIT_FALLBACK,
    UNIT_PICK_PACING_WEEK_TITLE,
    UNIT_PICK_SYLLABUS_GAP,
    UNIT_PICK_SYLLABUS_NOT_STARTED,
    UNIT_PICK_SYLLABUS_PACING,
    _pick_active_unit,
    build_objective_details,
    flatten_skill_refs,
    mapping_steers,
    objective_mapping_status,
    pick_active_unit_with_reason,
    resolve_curriculum_context,
)
from brain_svc.services.unit_pacing import (
    SOURCE_COMPUTED,
    SOURCE_EXPLICIT,
    compute_unit_pacing,
    explicit_unit_ids,
)


# ---------------------------------------------------------------------
# Offline DB stub (house pattern: route SQL by keyword)
# ---------------------------------------------------------------------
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
    def __init__(self, *, assignments, version_units, unit_objectives, tenant_settings=None):
        self.assignments = assignments
        self.version_units = version_units
        self.unit_objectives = unit_objectives
        self.tenant_settings = tenant_settings
        self.tenant_reads = 0
        self.objective_sql: list[str] = []

    def execute(self, stmt, params=None):
        sql = str(stmt)
        if "FROM learners WHERE id" in sql:
            return _Result([_learner()])
        if "FROM curriculum_assignments" in sql:
            return _Result(self.assignments)
        if "FROM curriculum_version_units" in sql:
            return _Result(self.version_units)
        if "FROM curriculum_unit_objectives" in sql:
            self.objective_sql.append(sql)
            return _Result(self.unit_objectives)
        if "FROM tenants WHERE id" in sql:
            self.tenant_reads += 1
            if self.tenant_settings is None:
                return _Result([])
            return _Result([{"settings": self.tenant_settings}])
        return _Result([])


def _learner():
    return {
        "tenant_id": "11111111-1111-1111-1111-111111111111",
        "grade_level": "4",
        "upcoming_grade": None,
        "academic_year": "2026-2027",
        "curriculum_framework": "Common Core State Standards",
        "curriculum_alignment": {"framework": "CCSS", "grade_band": "4"},
        "schooling_mode": "in_school",
        "subject_source_policies": {},
        "summer_bridge_preference": "optional",
        "jurisdiction": "CA, US",
        "district_id": "dist-1",
        "district_name": "Unified",
        "school_id": "sch-9",
        "zip_code": "94110",
        "country": "US",
        "region": "CA",
        "affiliation_status": "confirmed",
    }


def _assignment():
    return {
        "assignment_id": "asg-1",
        "scope_type": "SCHOOL",
        "scope_id": "sch-9",
        "subject": "math",
        "grade_level": "4",
        "effective_from": "2026-08-01",
        "effective_to": None,
        "precedence": 0,
        "assignment_status": "active",
        "version_id": "ver-1",
        "version_status": "PUBLISHED",
        "version_title": "Grade 4 Mathematics",
        "authority_type": "school",
        "authority_ref": "sch-9",
        "assigned_by": "admin-1",
        "tenant_id": "11111111-1111-1111-1111-111111111111",
        "version_tenant_id": "11111111-1111-1111-1111-111111111111",
        "source_tenant_id": "11111111-1111-1111-1111-111111111111",
        "verification_status": "verified",
    }


def _unit(uid, title, *, start=None, end=None, term=1, order=0, weeks=1):
    return {
        "id": uid,
        "term_number": term,
        "order_index": order,
        "title": title,
        "duration_weeks": weeks,
        "topics": [],
        "vocabulary": [],
        "pacing_start": start,
        "pacing_end": end,
    }


def _objective(oid, *, refs, status, order=0):
    row = {
        "id": oid,
        "unit_id": "u-2",
        "order_index": order,
        "objective_text": f"objective {oid}",
        "requirement": "required",
        "cognitive_level": None,
        "skill_refs": refs,
        "standard_codes": [],
    }
    if status is not ...:
        row["mapping_status"] = status
    return row


async def _no_units(*_a, **_k):
    return []


async def _accept_all(proposed, **_k):
    return SimpleNamespace(accepted=list(proposed), rejected=[], catalogue_available=True)


def _resolve(db, on):
    return asyncio.run(
        resolve_curriculum_context(
            db, "L1", "math", on_date=on, fetch_units=_no_units, validate_codes=_accept_all
        )
    )


DATED_UNITS = [
    _unit("u-1", "Place Value", start="2026-11-16", end="2026-11-29", order=0, weeks=2),
    _unit("u-2", "Multiplication", start="2026-11-30", end="2027-01-10", order=1, weeks=4),
    _unit("u-3", "Division", start="2027-01-11", end="2027-01-17", order=2, weeks=1),
]


# =====================================================================
# Contract C — flattening + mapping status
# =====================================================================
def test_flatten_skill_refs_tolerates_both_stored_shapes():
    assert flatten_skill_refs(
        [
            {"graph": "ccss-math", "skillId": "ccss-math.4.NBT.B.4"},
            "ccss-math.4.NBT.B.5",
            {"graph": "ccss-math", "skill_id": "ccss-math.4.NBT.B.6"},
            {"graph": "ccss-math", "skillId": "ccss-math.4.NBT.B.4"},  # duplicate
            {"graph": "ccss-math", "skillId": ""},  # blank → dropped
            {"graph": "ccss-math"},  # no id → dropped
            "   ",
            42,
            None,
        ]
    ) == ["ccss-math.4.NBT.B.4", "ccss-math.4.NBT.B.5", "ccss-math.4.NBT.B.6"]
    # JSON-encoded jsonb text and empty / null values
    assert flatten_skill_refs('[{"graph":"g","skillId":"ccss-math.4.NF.A.1"}]') == [
        "ccss-math.4.NF.A.1"
    ]
    assert flatten_skill_refs([]) == []
    assert flatten_skill_refs(None) == []
    # every emitted id is a non-empty string (aivo-intelligence-contracts)
    assert all(isinstance(s, str) and s for s in flatten_skill_refs(["a", {"skillId": "b"}]))


def test_mapping_status_reads_column_and_mirrors_0346_backfill_when_absent():
    refs = [{"graph": "ccss-math", "skillId": "ccss-math.4.NBT.B.4"}]
    assert objective_mapping_status({"mapping_status": "proposed", "skill_refs": refs}) == MAPPING_PROPOSED
    assert objective_mapping_status({"mapping_status": "CONFIRMED", "skill_refs": []}) == MAPPING_CONFIRMED
    assert objective_mapping_status({"mapping_status": "unmapped", "skill_refs": refs}) == MAPPING_UNMAPPED
    assert objective_mapping_status({"mapping_status": "bogus", "skill_refs": refs}) == MAPPING_UNMAPPED
    # Pre-0346 database: no status → non-empty refs were hand-authored.
    assert objective_mapping_status({"mapping_status": None, "skill_refs": refs}) == MAPPING_CONFIRMED
    assert objective_mapping_status({"skill_refs": refs}) == MAPPING_CONFIRMED
    assert objective_mapping_status({"skill_refs": []}) == MAPPING_UNMAPPED


def test_mapping_steering_policy_matrix():
    assert mapping_steers(MAPPING_CONFIRMED, proposed_mappings_steer=False) is True
    assert mapping_steers(MAPPING_CONFIRMED, proposed_mappings_steer=True) is True
    assert mapping_steers(MAPPING_PROPOSED, proposed_mappings_steer=False) is False
    assert mapping_steers(MAPPING_PROPOSED, proposed_mappings_steer=True) is True
    assert mapping_steers(MAPPING_UNMAPPED, proposed_mappings_steer=True) is False


def test_build_objective_details_carries_refs_only_for_steering_statuses():
    rows = [
        _objective("o-c", refs=[{"graph": "g", "skillId": "ccss-math.4.NBT.B.4"}], status="confirmed"),
        _objective("o-p", refs=["ccss-math.4.NBT.B.5"], status="proposed", order=1),
        _objective("o-u", refs=[{"graph": "g", "skillId": "ccss-math.4.NBT.B.6"}], status="unmapped", order=2),
    ]
    off = {d["id"]: d for d in build_objective_details(rows, proposed_mappings_steer=False)}
    assert off["o-c"]["skillRefs"] == ["ccss-math.4.NBT.B.4"]
    assert off["o-p"]["skillRefs"] == []
    assert off["o-u"]["skillRefs"] == []
    assert [off[k]["mappingStatus"] for k in ("o-c", "o-p", "o-u")] == [
        "confirmed",
        "proposed",
        "unmapped",
    ]
    on = {d["id"]: d for d in build_objective_details(rows, proposed_mappings_steer=True)}
    assert on["o-p"]["skillRefs"] == ["ccss-math.4.NBT.B.5"]
    assert on["o-u"]["skillRefs"] == []  # unmapped never steers


def _steering_db(tenant_settings):
    return FakeDB(
        assignments=[_assignment()],
        version_units=DATED_UNITS,
        unit_objectives=[
            _objective("o-c", refs=[{"graph": "ccss-math", "skillId": "ccss-math.4.NBT.B.4"}], status="confirmed"),
            _objective("o-p", refs=[{"graph": "ccss-math", "skillId": "ccss-math.4.NBT.B.5"}], status="proposed", order=1),
            _objective("o-u", refs=["ccss-math.4.NBT.B.6"], status="unmapped", order=2),
        ],
        tenant_settings=tenant_settings,
    )


def test_resolver_objective_details_carry_steering_refs_policy_off_by_default():
    db = _steering_db(tenant_settings={})
    ctx = _resolve(db, on="2026-12-02")
    details = {d["id"]: d for d in ctx["objectiveDetails"]}
    assert details["o-c"]["skillRefs"] == ["ccss-math.4.NBT.B.4"]
    assert details["o-c"]["mappingStatus"] == "confirmed"
    assert details["o-p"]["skillRefs"] == []
    assert details["o-p"]["mappingStatus"] == "proposed"
    assert details["o-u"]["skillRefs"] == []
    assert details["o-u"]["mappingStatus"] == "unmapped"
    # The policy was consulted because a proposal exists.
    assert db.tenant_reads == 1
    # The SQL reads the status through to_jsonb so a pre-0346 DB degrades.
    assert any("to_jsonb(o) ->> 'mapping_status'" in s for s in db.objective_sql)


def test_resolver_proposed_refs_steer_only_with_tenant_policy_true():
    on = {d["id"]: d for d in _resolve(_steering_db({"teacherObjectiveProposedMappingsSteer": True}), on="2026-12-02")["objectiveDetails"]}
    assert on["o-p"]["skillRefs"] == ["ccss-math.4.NBT.B.5"]
    assert on["o-u"]["skillRefs"] == []
    # Only a literal true turns it on (no truthy strings).
    truthy = {d["id"]: d for d in _resolve(_steering_db({"teacherObjectiveProposedMappingsSteer": "true"}), on="2026-12-02")["objectiveDetails"]}
    assert truthy["o-p"]["skillRefs"] == []
    # No tenant row → fail closed.
    missing = {d["id"]: d for d in _resolve(_steering_db(None), on="2026-12-02")["objectiveDetails"]}
    assert missing["o-p"]["skillRefs"] == []


def test_resolver_skips_tenant_policy_read_without_proposals():
    db = FakeDB(
        assignments=[_assignment()],
        version_units=DATED_UNITS,
        unit_objectives=[_objective("o-c", refs=["ccss-math.4.NBT.B.4"], status="confirmed")],
        tenant_settings={"teacherObjectiveProposedMappingsSteer": True},
    )
    ctx = _resolve(db, on="2026-12-02")
    assert ctx["objectiveDetails"][0]["skillRefs"] == ["ccss-math.4.NBT.B.4"]
    assert db.tenant_reads == 0


def test_resolver_pre_0346_rows_without_status_follow_backfill_rule():
    db = FakeDB(
        assignments=[_assignment()],
        version_units=DATED_UNITS,
        unit_objectives=[
            _objective("o-legacy", refs=[{"graph": "g", "skillId": "ccss-math.4.NBT.B.4"}], status=...),
            _objective("o-empty", refs=[], status=..., order=1),
        ],
    )
    details = {d["id"]: d for d in _resolve(db, on="2026-12-02")["objectiveDetails"]}
    assert details["o-legacy"]["mappingStatus"] == "confirmed"
    assert details["o-legacy"]["skillRefs"] == ["ccss-math.4.NBT.B.4"]
    assert details["o-empty"]["mappingStatus"] == "unmapped"
    assert details["o-empty"]["skillRefs"] == []


# =====================================================================
# Unit pick — dates first, labelled fallback
# =====================================================================
def test_pick_uses_dated_window_for_this_week():
    unit, why = pick_active_unit_with_reason(DATED_UNITS, "2026-12-22", None)  # inside winter break
    assert unit["id"] == "u-2" and why == UNIT_PICK_SYLLABUS_PACING
    unit, why = pick_active_unit_with_reason(DATED_UNITS, "2027-01-12", "Place Value")
    assert unit["id"] == "u-3" and why == UNIT_PICK_SYLLABUS_PACING  # date beats title


def test_pick_title_then_gap_then_not_started_then_labelled_fallback():
    unit, why = pick_active_unit_with_reason(DATED_UNITS, "2027-03-01", "Multiplication")
    assert unit["id"] == "u-2" and why == UNIT_PICK_PACING_WEEK_TITLE
    unit, why = pick_active_unit_with_reason(DATED_UNITS, "2027-03-01", None)
    assert unit["id"] == "u-3" and why == UNIT_PICK_SYLLABUS_GAP  # last started
    unit, why = pick_active_unit_with_reason(DATED_UNITS, "2026-09-01", None)
    assert unit["id"] == "u-1" and why == UNIT_PICK_SYLLABUS_NOT_STARTED
    undated = [_unit("a", "A"), _unit("b", "B", order=1)]
    unit, why = pick_active_unit_with_reason(undated, "2026-12-02", None)
    assert unit["id"] == "a" and why == UNIT_PICK_FIRST_UNIT_FALLBACK
    assert pick_active_unit_with_reason([], "2026-12-02", None) == (None, None)
    # back-compat shim: never None while units exist
    assert _pick_active_unit(undated, "2026-12-02", None)["id"] == "a"


def test_resolver_provenance_labels_syllabus_pacing_and_first_unit_fallback():
    dated = _resolve(_steering_db({}), on="2026-12-02")
    assert dated["activeUnitId"] == "u-2"
    assert dated["provenance"]["unitSelection"] == "syllabus_pacing"

    undated_db = FakeDB(
        assignments=[_assignment()],
        version_units=[_unit("a", "A"), _unit("b", "B", order=1)],
        unit_objectives=[],
    )
    fallback = _resolve(undated_db, on="2026-12-02")
    assert fallback["activeUnitId"] == "a"
    assert fallback["provenance"]["unitSelection"] == "first_unit_fallback"


# =====================================================================
# Contract F — the pure pacing walk
# =====================================================================
TERMS = [
    {"term_number": 1, "start_date": "2026-08-24", "end_date": "2026-12-18"},
    {"term_number": 2, "start_date": "2027-01-04", "end_date": "2027-05-28"},
]
WINTER_BREAK = [{"kind": "holiday", "name": "Winter break", "start_date": "2026-12-21", "end_date": "2027-01-01"}]
UNDATED = [
    _unit("u-1", "Place Value", order=0, weeks=2),
    _unit("u-2", "Multiplication", order=1, weeks=4),
    _unit("u-3", "Division", order=2, weeks=1),
]


def _dates(result):
    return {u["unitId"]: (u["pacingStart"], u["pacingEnd"]) for u in result["units"]}


def test_pacing_skips_two_week_winter_break_and_honours_duration_weeks():
    # Terms deliberately omitted: the winter break alone must be skipped.
    result = compute_unit_pacing(UNDATED, start="2026-11-16", breaks=WINTER_BREAK)
    assert _dates(result) == {
        "u-1": ("2026-11-16", "2026-11-29"),
        # 3 instruction weeks, the 2 break weeks skipped, 1 more week.
        "u-2": ("2026-11-30", "2027-01-10"),
        "u-3": ("2027-01-11", "2027-01-17"),
    }
    assert result["skippedBreakWeeks"] == 2
    assert result["unplacedUnitIds"] == []
    no_break = compute_unit_pacing(UNDATED, start="2026-11-16", breaks=[])
    assert _dates(no_break)["u-2"] == ("2026-11-30", "2026-12-27")
    assert no_break["skippedBreakWeeks"] == 0


def test_pacing_is_deterministic_and_inter_term_gap_is_not_instruction():
    a = compute_unit_pacing(UNDATED, start="2026-11-16", terms=TERMS, breaks=WINTER_BREAK)
    b = compute_unit_pacing(UNDATED, start="2026-11-16", terms=TERMS, breaks=WINTER_BREAK)
    assert a == b
    assert _dates(a)["u-2"] == ("2026-11-30", "2027-01-10")
    assert a["skippedBreakWeeks"] == 2


def test_pacing_partial_break_week_still_teaches_and_midweek_start_is_partial_week():
    thanksgiving = [{"start_date": "2026-11-25", "end_date": "2026-11-27"}]  # Wed-Fri
    result = compute_unit_pacing([_unit("x", "X", weeks=1), _unit("y", "Y", order=1, weeks=1)],
                                 start="2026-11-23", breaks=thanksgiving)
    assert _dates(result) == {"x": ("2026-11-23", "2026-11-29"), "y": ("2026-11-30", "2026-12-06")}
    assert result["skippedBreakWeeks"] == 0
    midweek = compute_unit_pacing([_unit("x", "X", weeks=2)], start="2026-11-18")  # a Wednesday
    assert _dates(midweek)["x"] == ("2026-11-18", "2026-11-29")


def test_pacing_jumps_to_the_units_calendar_term():
    units = [_unit("t1", "Term1 unit", term=1, weeks=1), _unit("t2", "Term2 unit", term=2, order=0, weeks=1)]
    result = compute_unit_pacing(units, start="2026-08-24", terms=TERMS, breaks=WINTER_BREAK)
    assert _dates(result) == {"t1": ("2026-08-24", "2026-08-30"), "t2": ("2027-01-04", "2027-01-10")}


def test_pacing_keeps_explicit_dates_and_resumes_after_them():
    units = [
        _unit("u-1", "Place Value", order=0, weeks=2),
        _unit("u-2", "Multiplication", start="2026-12-07", end="2026-12-18", order=1, weeks=4),
        _unit("u-3", "Division", order=2, weeks=1),
    ]
    result = compute_unit_pacing(
        units, start="2026-11-16", breaks=WINTER_BREAK, explicit_unit_ids={"u-2"}
    )
    by_id = {u["unitId"]: u for u in result["units"]}
    assert by_id["u-2"]["source"] == SOURCE_EXPLICIT
    assert (by_id["u-2"]["pacingStart"], by_id["u-2"]["pacingEnd"]) == ("2026-12-07", "2026-12-18")
    assert by_id["u-1"]["source"] == SOURCE_COMPUTED
    # Resumes the day after the explicit end: Sat-Sun stub skipped, the two
    # break weeks skipped, first instruction week of January.
    assert (by_id["u-3"]["pacingStart"], by_id["u-3"]["pacingEnd"]) == ("2027-01-04", "2027-01-10")


def test_explicit_unit_ids_detects_dates_this_computation_did_not_write():
    units = [
        _unit("a", "A", start="2026-11-16", end="2026-11-29"),
        _unit("b", "B", start="2026-12-01", end="2026-12-05"),
        _unit("c", "C"),
    ]
    prior = {"units": {"a": {"start": "2026-11-16", "end": "2026-11-29"}, "b": {"start": "2026-11-30", "end": "2026-12-06"}}}
    assert explicit_unit_ids(units, prior) == {"b"}
    # No computation ever recorded → every dated unit is explicit.
    assert explicit_unit_ids(units, None) == {"a", "b"}


def test_pacing_walk_is_bounded_and_never_invents_dates():
    all_break = [{"start_date": "2026-01-01", "end_date": "2031-12-31"}]
    result = compute_unit_pacing([_unit("x", "X", weeks=1)], start="2026-11-16", breaks=all_break, max_weeks=10)
    assert result["unplacedUnitIds"] == ["x"]
    assert _dates(result)["x"] == (None, None)
    with pytest.raises(ValueError):
        compute_unit_pacing([], start=None)


# =====================================================================
# Internal route gate
# =====================================================================
class _NeverDB:
    def execute(self, *a, **k):  # pragma: no cover - reaching this is the bug
        raise AssertionError("store touched")

    def rollback(self):
        pass

    def commit(self):  # pragma: no cover
        raise AssertionError("commit reached")


def _route(version_id, role, db=None, tenant=None):
    from brain_svc.auth import AuthClaims
    from brain_svc.routes.pacing import compute_version_unit_pacing

    return asyncio.run(
        compute_version_unit_pacing(
            version_id,
            db=db or _NeverDB(),
            auth=AuthClaims(sub="x", email="", role=role),
            x_tenant_id=tenant,
        )
    )


def test_unit_pacing_route_is_service_only():
    for role in ("TEACHER", "PARENT", "DISTRICT_ADMIN", "admin"):
        with pytest.raises(HTTPException) as exc:
            _route("8b0b8a43-63e4-4a8b-9fd2-1d8f6a1c2b3d", role)
        assert exc.value.status_code == 403


def test_unit_pacing_route_404s_malformed_id_without_touching_store():
    with pytest.raises(HTTPException) as exc:
        _route("not-a-uuid", "service")
    assert exc.value.status_code == 404


def test_unit_pacing_route_404s_foreign_tenant():
    class _VersionDB(_NeverDB):
        def execute(self, stmt, params=None):
            if "FROM curriculum_versions" in str(stmt):
                return _Result([{"id": params["vid"], "tenant_id": "tenant-a", "status": "PUBLISHED",
                                 "effective_from": "2026-11-16", "provenance": {}}])
            raise AssertionError("store touched past the tenant check")

    with pytest.raises(HTTPException) as exc:
        _route("8b0b8a43-63e4-4a8b-9fd2-1d8f6a1c2b3d", "service", db=_VersionDB(), tenant="tenant-b")
    assert exc.value.status_code == 404
