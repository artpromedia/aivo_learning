"""BX10 phase 2 review fixes — the curriculum-svc lookup on the wire.

* brain-svc calls ``GET {CURRICULUM_SVC_URL}/api/curriculum/lookup``:
  ``CURRICULUM_SVC_URL`` is the service ROOT (svc-urls-configmap
  ``http://curriculum-svc:3000``) and curriculum-svc mounts its lookup router
  under ``/api/curriculum`` — a bare ``/lookup`` is a 404 for every learner.
* A split-ZIP refusal arrives as the BODY ROOT (curriculum-svc's
  error-envelope handler passes a dict-valued HTTPException detail through
  as the whole body) and must surface ``selection_required`` + candidates.
* 401/403/429 (and every non-200 other than 400/404/409) are an outage of
  the lookup — ``unavailable``, never "this ZIP is not mapped".

The response bodies below were RECORDED from a locally started curriculum-svc
(``uvicorn curriculum_svc.main:app``) on 2026-10-26 and trimmed (the 200's
skill list is cut to two rows and its resolution to the fields read here).
"""
from __future__ import annotations

import asyncio

import httpx
import pytest

from brain_svc.services import next_grade
from brain_svc.services.next_grade import (
    CURRICULUM_LOOKUP_PATH,
    curriculum_lookup_url,
    fetch_grade_units,
    fetch_next_grade_units,
    fetch_zip_jurisdiction,
)
from tests.test_bx10_zip_tier import FakeDB, _learner, _resolve

# GET /api/curriculum/lookup?subject=math&zipCode=77002&gradeBand=4 → 200 (trimmed)
RECORDED_77002_GRADE4 = {
    "district": {"id": "tx-houston-isd", "name": "HOUSTON ISD", "state": "TX",
                 "zipCodes": ["77092"], "leaid": "4823640"},
    "skills": [
        {"id": "ccss.math.4.g.a", "subject": "math", "gradeBand": "4",
         "label": "Draw and identify lines and angles, and classify shapes by properties of their…",
         "summary": "Draw and identify lines and angles, and classify shapes by properties of "
                    "their lines and angles.",
         "prerequisites": [], "source": "CCSS.Math.Content.4.G.A", "license": None,
         "misconceptionIds": [], "stateCode": None, "stateOrder": None, "crosswalk": []},
        {"id": "ccss.math.4.g.a.1", "subject": "math", "gradeBand": "4",
         "label": "Draw points, lines, line segments, rays, angles (right, acute, obtuse), and…",
         "summary": "Draw points, lines, line segments, rays, angles (right, acute, obtuse), "
                    "and perpendicular and parallel lines. Identify these in two-dimensional "
                    "figures.",
         "prerequisites": [], "source": "CCSS.Math.Content.4.G.A.1", "license": None,
         "misconceptionIds": [], "stateCode": None, "stateOrder": None, "crosswalk": []},
    ],
    "contentPacks": [],
    "curriculumVersion": None,
    "resolution": {
        "status": "resolved",
        "standardsProvenance": {
            "framework": "us-ccss", "provenance": "ccss_proxy_for_tx", "stateCode": "TX",
            "stateName": "Texas", "stateAuthorityId": "us-tx-tea",
            "stateFrameworkName": "Texas Essential Knowledge and Skills",
            "stateStandardsIngested": False, "ccssRelationship": "never_adopted",
            "adultNotice": "AIVO is teaching the Common Core State Standards here as a "
                           "stand-in: Texas sets its own standards (Texas Essential Knowledge "
                           "and Skills), and AIVO has not loaded Texas's own standards yet. "
                           "Topics and their order may differ from what the child's school "
                           "teaches.",
        },
    },
}

# GET /api/curriculum/lookup?subject=math&zipCode=22030&gradeBand=3 → 409 (verbatim)
RECORDED_22030_SPLIT = {
    "status": "unresolved", "reason": "selection_required", "selectionRequired": True,
    "candidates": [],
    "message": "ZIP 22030 spans 2 school districts (5101260 Fairfax County Public Schools, VA "
               "(76.06%) → va-fairfax-county-public-schools; 5101230 Fairfax City Public "
               "Schools, VA (23.94%) → no catalogue scope); a districtId is required — "
               "no district is picked from a postal code that spans districts",
    "availableLanguages": [],
    "resolvedJurisdiction": {"country": "US", "subdivision": None, "subdivisionName": None,
                             "path": ["US"], "jurisdictionDefaultAuthorityId": None,
                             "districtId": None, "districtName": None},
    "evidenceConsidered": [
        {"tier": "postal_code_candidate", "scopeId": "5101260",
         "districtId": "va-fairfax-county-public-schools"},
        {"tier": "postal_code_candidate", "scopeId": "5101230", "districtId": "5101230"},
    ],
    "warnings": [],
    "graphVersion": "cag-f75e67554498d8f4",
}

# GET /api/curriculum/lookup?subject=math&zipCode=00001&gradeBand=3 → 409 (verbatim, warnings cut)
RECORDED_00001_NOT_MAPPED = {
    "status": "unresolved", "reason": "postal_code_not_mapped", "selectionRequired": True,
    "candidates": [],
    "message": "ZIP 00001 is not mapped to any catalogue district; no authority is inferred "
               "from a postal code",
    "availableLanguages": [], "evidenceConsidered": [], "warnings": [],
    "graphVersion": "cag-f75e67554498d8f4",
}

# Same request with a wrong X-Service-Token → 401 (verbatim)
RECORDED_401 = {"error": {"code": "unauthorized",
                          "message": "authentication required (X-Service-Token or verified "
                                     "Bearer JWT)",
                          "retryable": False}}


@pytest.fixture()
def wire(monkeypatch):
    """Route next_grade's httpx client through a MockTransport, with the
    production base URL (the service root)."""
    state: dict = {"handler": None, "requests": []}
    real_client = httpx.AsyncClient

    def _factory(*args, **kwargs):
        def handler(request: httpx.Request) -> httpx.Response:
            state["requests"].append(request)
            return state["handler"](request)

        return real_client(transport=httpx.MockTransport(handler), timeout=kwargs.get("timeout"))

    monkeypatch.setattr(next_grade.httpx, "AsyncClient", _factory)
    monkeypatch.setenv("CURRICULUM_SVC_URL", "http://curriculum-svc:3000")
    return state


def _run(coro):
    return asyncio.run(coro)


def _routed(status: int, body: dict):
    """Answer like curriculum-svc: the lookup lives ONLY under /api/curriculum."""
    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.path != "/api/curriculum/lookup":
            return httpx.Response(404, json={"detail": "Not Found"})
        return httpx.Response(status, json=body)

    return handler


def test_lookup_url_is_the_api_curriculum_prefix_under_the_service_root(monkeypatch):
    assert CURRICULUM_LOOKUP_PATH == "/api/curriculum/lookup"
    monkeypatch.setenv("CURRICULUM_SVC_URL", "http://curriculum-svc:3000/")
    assert curriculum_lookup_url() == "http://curriculum-svc:3000/api/curriculum/lookup"


def test_zip_77002_resolves_through_the_real_path_with_the_recorded_body(wire):
    wire["handler"] = _routed(200, RECORDED_77002_GRADE4)
    out = _run(fetch_zip_jurisdiction("math", "4", zip_code="77002"))
    req = wire["requests"][0]
    assert req.url.host == "curriculum-svc" and req.url.port == 3000
    assert req.url.path == "/api/curriculum/lookup"
    assert dict(req.url.params) == {"subject": "math", "gradeBand": "4", "zipCode": "77002"}
    assert out["status"] == "resolved"
    assert out["district"] == {"id": "tx-houston-isd", "leaid": "4823640",
                               "name": "HOUSTON ISD", "state": "TX"}
    assert out["standardsProvenance"]["provenance"] == "ccss_proxy_for_tx"
    assert out["standardsProvenance"]["stateStandardsIngested"] is False
    assert [s["source"] for s in out["skills"]] == ["CCSS.Math.Content.4.G.A",
                                                     "CCSS.Math.Content.4.G.A.1"]
    assert out["units"] and out["units"][0]["standards"]


def test_grade_unit_fetchers_use_the_same_path(wire):
    wire["handler"] = _routed(200, RECORDED_77002_GRADE4)
    assert _run(fetch_grade_units("math", "4", zip_code="77002"))
    assert _run(fetch_next_grade_units("math", "4", district_id="4823640"))
    assert {r.url.path for r in wire["requests"]} == {"/api/curriculum/lookup"}


def test_grade_lookup_forwards_country_region_and_language_without_us_zip(wire):
    wire["handler"] = _routed(200, {"skills": []})
    assert _run(fetch_grade_units("math", "3", country="GB", region="ENG", language="en")) == []
    assert dict(wire["requests"][0].url.params) == {
        "subject": "math", "gradeBand": "3", "country": "GB", "region": "ENG", "language": "en",
    }


def test_preview_preserves_international_postal_format(wire):
    wire["handler"] = _routed(200, {"skills": []})
    _run(fetch_next_grade_units("reading", "4", zip_code="H2Y 1C6", country="CA", region="QC", language="fr"))
    assert dict(wire["requests"][0].url.params) == {
        "subject": "ela", "gradeBand": "4", "postalCode": "H2Y 1C6",
        "country": "CA", "region": "QC", "language": "fr",
    }


def test_us_zip_path_accepts_edition_language_and_keeps_district_priority(wire):
    wire["handler"] = _routed(200, RECORDED_77002_GRADE4)
    _run(fetch_zip_jurisdiction("math", "4", zip_code="77002", district_id="4823640",
                               country="US", region="TX", language="en"))
    assert dict(wire["requests"][0].url.params) == {
        "subject": "math", "gradeBand": "4", "districtId": "4823640",
        "country": "US", "region": "TX", "language": "en",
    }


def test_legacy_zip_plus_four_normalizes_only_a_real_us_zip(wire):
    wire["handler"] = _routed(200, RECORDED_77002_GRADE4)

    out = _run(fetch_zip_jurisdiction("math", "4", zip_code="77002-1234"))

    assert out["status"] == "resolved"
    assert wire["requests"][0].url.params["zipCode"] == "77002"
    assert _run(fetch_zip_jurisdiction("math", "4", zip_code="770021"))["status"] == "no_zip"
    assert _run(fetch_grade_units("math", "4", zip_code="770021")) == []
    assert len(wire["requests"]) == 1


def _international_catalogue(country, region, framework):
    return {
        "district": {"id": f"{country}-{region}", "name": region, "state": region},
        "skills": [{
            "id": f"{framework}.math.1.number-sense",
            "label": "Count and compare numbers",
            "source": "NUM-1",
            "gradeBand": "1",
        }],
        "resolution": {
            "status": "resolved",
            "authority": {
                "jurisdictionPath": [country, region],
                "legacyFrameworkCode": framework,
            },
        },
    }


def test_resolver_preserves_international_postal_and_ignores_stale_nces_scope(wire):
    wire["handler"] = _routed(200, _international_catalogue("CA", "QC", "ca-qc"))
    db = FakeDB(_learner(
        country="CA", region="QC", zip_code="H2Y 1C6", district_id="4823640",
        instruction_language="fr", schooling_mode="not_in_school",
    ))

    ctx, _units = _resolve(db, fetch_zip_jurisdiction)

    assert dict(wire["requests"][0].url.params) == {
        "subject": "math", "gradeBand": "1", "postalCode": "H2Y 1C6",
        "country": "CA", "region": "QC", "language": "fr",
    }
    assert ctx["curriculumSourceId"] == "CA-QC"
    assert ctx["standards"] == ["NUM-1"]
    assert ctx["honesty"]["state"] == "aligned"
    assert ctx["zipJurisdiction"]["framework"] == "ca-qc"
    assert ctx["zipJurisdiction"]["zip"] is None
    assert ctx["zipJurisdiction"]["leaid"] is None
    assert ctx["zipJurisdiction"]["contentSource"] is None
    assert db.public_queries == 0


@pytest.mark.parametrize("mode", ["homeschool", "in_school"])
def test_region_only_lookup_serves_home_content_without_changing_school_steering(wire, mode):
    wire["handler"] = _routed(200, _international_catalogue("GB", "England", "uk-nc"))
    db = FakeDB(_learner(
        country="GB", region="England", zip_code=None, schooling_mode=mode,
        instruction_language="en-GB",
    ))

    ctx, _units = _resolve(db, fetch_zip_jurisdiction)

    assert dict(wire["requests"][0].url.params) == {
        "subject": "math", "gradeBand": "1",
        "country": "GB", "region": "England", "language": "en-GB",
    }
    assert ctx["zipJurisdiction"]["framework"] == "uk-nc"
    assert ctx["zipJurisdiction"]["contentSource"] is None
    if mode == "homeschool":
        assert ctx["honesty"]["state"] == "aligned"
        assert ctx["standards"] == ["NUM-1"]
    else:
        assert ctx["honesty"]["state"] == "label_only"
        assert ctx["standards"] == []


@pytest.mark.parametrize("resolution", [
    {"status": "unresolved", "reason": "language_selection_required"},
    {"status": "resolved", "authority": {"jurisdictionPath": ["US", "TX"]}},
])
def test_international_lookup_does_not_promote_unpinned_or_us_content(wire, resolution):
    body = {**_international_catalogue("CA", "QC", "ca-qc"), "resolution": resolution}
    wire["handler"] = _routed(200, body)

    out = _run(fetch_zip_jurisdiction("math", "1", country="CA", region="QC"))

    assert out["status"] == "not_mapped"
    assert out["units"] == []


def test_recorded_split_zip_refusal_is_selection_required_with_ranked_candidates(wire):
    wire["handler"] = _routed(409, RECORDED_22030_SPLIT)
    out = _run(fetch_zip_jurisdiction("math", "3", zip_code="22030"))
    assert out["status"] == "selection_required"
    # Ranked as served; names and shares read from the refusal, never invented.
    assert out["candidates"] == [
        {"leaid": "5101260", "name": "Fairfax County Public Schools, VA", "weight": 0.7606},
        {"leaid": "5101230", "name": "Fairfax City Public Schools, VA", "weight": 0.2394},
    ]
    assert out["district"] is None and out["units"] == [] and out["skills"] == []


def test_recorded_unmapped_zip_refusal_is_not_mapped(wire):
    wire["handler"] = _routed(409, RECORDED_00001_NOT_MAPPED)
    out = _run(fetch_zip_jurisdiction("math", "3", zip_code="00001"))
    assert out["status"] == "not_mapped" and out["candidates"] == []


@pytest.mark.parametrize("status", [400, 404])
def test_bad_or_unknown_zip_is_not_mapped(wire, status):
    wire["handler"] = lambda r: httpx.Response(status, json={"detail": "nope"})
    assert _run(fetch_zip_jurisdiction("math", "3", zip_code="00001"))["status"] == "not_mapped"


@pytest.mark.parametrize("status", [401, 403, 422, 429])
def test_auth_rate_limit_and_other_refusals_are_unavailable_not_unmapped(wire, status):
    wire["handler"] = lambda r: httpx.Response(status, json=RECORDED_401)
    out = _run(fetch_zip_jurisdiction("math", "4", zip_code="77002"))
    assert out["status"] == "unavailable"
    assert out["candidates"] == [] and out["district"] is None


def test_candidate_names_stay_null_when_the_message_does_not_name_them(wire):
    body = dict(RECORDED_22030_SPLIT, message="spans districts")
    wire["handler"] = _routed(409, body)
    out = _run(fetch_zip_jurisdiction("math", "3", zip_code="22030"))
    assert [c["leaid"] for c in out["candidates"]] == ["5101260", "5101230"]
    assert all(c["name"] is None and c["weight"] is None for c in out["candidates"])
