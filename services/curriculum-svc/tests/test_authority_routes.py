"""CC-12 — the HTTP surface never equates registry presence with seeded curriculum.

* `/jurisdictions/resolve` returns exact pins (200) or an explicit
  `status: "unresolved"` body (409 selection required / 404 absent / 400
  malformed) — never a guessed 200, never US/CCSS for a non-US learner;
* `/jurisdictions/authorities` lists REGISTERED rows with a DERIVED
  coverage state, and the honest counts on `/jurisdictions/coverage` and
  `/version` come from the catalogue;
* every `/lookup` carries a `resolution` block with the pins for the
  content it served;
* the admin district list marks legacy alias strings as lossy and reports
  what a district actually serves.
"""

from __future__ import annotations

from fastapi.testclient import TestClient

from curriculum_svc.authority_graph import get_graph
from curriculum_svc.main import app
from curriculum_svc.routes.jurisdictions import REGISTRY_NOTE

client = TestClient(app)
DEV = {"X-Service-Token": "aivo-internal-dev-token"}
RESOLVE = "/api/curriculum/jurisdictions/resolve"


# ── Resolve ───────────────────────────────────────────────────────────


def test_resolved_response_carries_exact_pins_and_derived_coverage():
    r = client.get(
        RESOLVE, params={"country": "GB", "region": "England", "gradeBand": "Year 1"}, headers=DEV
    )
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["status"] == "resolved"
    pins = body["authority"]
    assert pins["authorityId"] == "gb-eng-dfe"
    assert pins["authorityVersionId"] == "gb-eng-dfe:nc-2014"
    assert pins["language"] == "en-GB"
    assert pins["gradeScheme"] == {"schemeId": "GB-KS", "mapped": True}
    assert pins["gradePin"]["normalizedBands"] == ["K"]
    assert pins["evidence"] == "jurisdiction_default"
    assert body["coverage"]["state"] == "content_grounded"
    assert body["coverage"]["contentServed"] is True
    assert body["registryNote"] == REGISTRY_NOTE
    # Legacy fields still present for existing consumers.
    assert body["districtId"] == "gb-england" and body["frameworkCode"] == "UK-NC"
    assert body["gradeBandScheme"] == "GB-KS" and body["gradeBands"]
    assert body["graphVersion"] == get_graph().graph_version


def test_registered_only_authority_resolves_but_is_visibly_not_seeded():
    r = client.get(RESOLVE, params={"country": "SA", "language": "ar-SA"}, headers=DEV)
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["authority"]["authorityId"] == "sa-moe"
    assert body["authority"]["language"] == "ar-SA"
    assert "languageDefaulted" not in body["authority"]
    assert body["authority"]["authorityVersionId"] == "sa-moe:unspecified"
    assert body["authority"]["editionEvidence"] == "registered_only"
    assert body["districtId"] is None
    assert body["coverage"]["state"] == "registered"
    assert body["coverage"]["contentServed"] is False
    assert (
        body["gradeBands"] is None
        and "no authored band table" in body["gradeBandsUnavailableReason"]
    )
    assert "ccss" not in r.text.lower()


def test_multilingual_edition_without_language_is_an_explicit_selection_not_a_default():
    # sa-moe is published in ar-SA and en-SA; the service never picks the
    # first. The body names the languages so the selection can be made.
    r = client.get(RESOLVE, params={"country": "SA"}, headers=DEV)
    assert r.status_code == 409, r.text
    body = r.json()
    assert body["status"] == "unresolved" and body["reason"] == "language_selection_required"
    assert body["selectionRequired"] is True
    assert body["availableLanguages"] == ["ar-SA", "en-SA"]
    assert [c["authorityId"] for c in body["candidates"]] == ["sa-moe"]
    assert "authorityVersionId" not in body
    # The unresolved shape is uniform: non-language reasons carry an empty list.
    r = client.get(RESOLVE, params={"country": "GB"}, headers=DEV)
    assert r.status_code == 409 and r.json()["availableLanguages"] == []


def test_legacy_region_field_keeps_the_state_code_consumers_persist():
    # identity-svc persists `region` as the learner's US state; ai-svc copies
    # it into district.state. It must stay the CODE, not the display name.
    r = client.get(RESOLVE, params={"country": "US", "postalCode": "55104"}, headers=DEV)
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["region"] == "MN"
    assert body["resolvedJurisdiction"]["subdivision"] == "US-MN"
    assert body["resolvedJurisdiction"]["subdivisionName"] == "Minnesota"
    # No district scope: the ISO-3166-2 suffix, still a code.
    r = client.get(RESOLVE, params={"country": "US", "subdivision": "US-TX"}, headers=DEV)
    assert r.status_code == 200 and r.json()["region"] == "TX"
    assert r.json()["districtId"] is None
    # Non-US districts keep their legacy region label.
    r = client.get(RESOLVE, params={"country": "GB", "region": "England"}, headers=DEV)
    assert r.json()["region"] == "England"
    r = client.get(RESOLVE, params={"country": "NG", "region": "Lagos"}, headers=DEV)
    assert r.json()["region"] == "Lagos"


def test_selection_required_is_409_with_candidates():
    r = client.get(RESOLVE, params={"country": "GB"}, headers=DEV)
    assert r.status_code == 409
    body = r.json()
    assert body["status"] == "unresolved" and body["selectionRequired"] is True
    ids = [c["authorityId"] for c in body["candidates"]]
    assert {"gb-eng-dfe", "gb-sct-es", "gb-wls-hwb", "gb-nir-ccea"} <= set(ids)
    assert all(c["coverageState"] in ("registered", "content_grounded") for c in body["candidates"])
    assert "us-ccss" not in ids


def test_lossy_legacy_alias_is_selection_required_with_a_warning():
    r = client.get(RESOLVE, params={"country": "CA_INT"}, headers=DEV)
    assert r.status_code == 409
    body = r.json()
    assert body["reason"] == "selection_required"
    assert any("legacy alias" in w for w in body["warnings"])
    assert "ca-on-moe" in {c["authorityId"] for c in body["candidates"]}


def test_unmapped_zip_is_409_and_infers_nothing():
    r = client.get(RESOLVE, params={"country": "US", "postalCode": "00000"}, headers=DEV)
    assert r.status_code == 409
    assert r.json()["reason"] == "postal_code_not_mapped"
    assert r.json()["candidates"] == []


def test_unknown_country_and_unknown_edition_are_404_and_malformed_is_400():
    assert client.get(RESOLVE, params={"country": "ZZ"}, headers=DEV).status_code == 404
    r = client.get(RESOLVE, params={"authorityVersionId": "gb-eng-dfe:nc-2099"}, headers=DEV)
    assert r.status_code == 404 and r.json()["reason"] == "pinned_version_unknown"
    r = client.get(RESOLVE, params={"country": "US", "postalCode": "abc"}, headers=DEV)
    assert r.status_code == 400 and r.json()["reason"] == "postal_code_malformed"
    r = client.get(RESOLVE, headers=DEV)
    assert r.status_code == 400 and r.json()["reason"] == "country_missing"
    r = client.get(
        RESOLVE, params={"country": "GB", "region": "England", "asOf": "yesterday"}, headers=DEV
    )
    assert r.status_code == 400


def test_pinned_historical_edition_and_as_of():
    r = client.get(RESOLVE, params={"authorityVersionId": "gb-eng-dfe:nc-2014"}, headers=DEV)
    assert r.status_code == 200 and r.json()["authority"]["evidence"] == "pinned_version"
    r = client.get(
        RESOLVE, params={"country": "GB", "region": "England", "asOf": "2013-01-01"}, headers=DEV
    )
    assert r.status_code == 409 and r.json()["reason"] == "no_edition_effective"


def test_homeschool_selection_and_school_framework_choice():
    r = client.get(
        RESOLVE,
        params={"country": "AE", "districtId": "ae-dubai", "schoolingMode": "homeschool"},
        headers=DEV,
    )
    assert r.status_code == 409 and r.json()["reason"] == "homeschool_selection_required"
    r = client.get(
        RESOLVE,
        params={
            "country": "AE",
            "districtId": "ae-dubai",
            "schoolingMode": "homeschool",
            "authorityId": "ae-sf-british",
            "gradeBand": "Year 1",
        },
        headers=DEV,
    )
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["authority"]["authorityId"] == "ae-sf-british"
    assert body["authority"]["authorityVersionId"] == "gb-eng-dfe:nc-2014"
    assert body["authority"]["coverageAuthorityId"] == "gb-eng-dfe"
    assert body["coverage"]["authorityId"] == "gb-eng-dfe"
    assert [o["tier"] for o in body["overridden"]] == ["district_catalogue"]


def test_d30_homeschool_texas_zip_resolves_through_the_route_with_honest_proxy_provenance():
    # D-30: a homeschooled child follows their state's standards from their
    # ZIP — no selection needed; Texas is served CCSS labelled as a proxy.
    r = client.get(
        RESOLVE,
        params={"postalCode": "77002", "schoolingMode": "homeschool", "subject": "math"},
        headers=DEV,
    )
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["authority"]["authorityId"] == "us-ccss"
    assert body["authority"]["evidence"] == "district_catalogue"
    assert body["standardsProvenance"]["provenance"] == "ccss_proxy_for_tx"
    assert body["standardsProvenance"]["adultNotice"]
    assert any("D-30" in w for w in body["warnings"])
    # A family selection of another framework does not override the ZIP.
    r = client.get(
        RESOLVE,
        params={
            "postalCode": "77002",
            "schoolingMode": "homeschool",
            "authorityId": "ibo",
            "language": "en-US",
        },
        headers=DEV,
    )
    assert r.status_code == 200, r.text
    assert r.json()["authority"]["authorityId"] == "us-ccss"
    assert "parent_selection" in {o["tier"] for o in r.json()["overridden"]}
    # A split ZIP still picks nothing for a homeschool learner (409, candidates).
    r = client.get(
        RESOLVE, params={"postalCode": "55117", "schoolingMode": "homeschool"}, headers=DEV
    )
    assert r.status_code == 409 and r.json()["reason"] == "selection_required"


def test_conflicting_assignment_is_409():
    r = client.get(
        RESOLVE,
        params={"country": "US", "postalCode": "55104", "authorityId": "gb-eng-dfe"},
        headers=DEV,
    )
    assert r.status_code == 409 and r.json()["reason"] == "conflicting_assignment"


def test_resolve_requires_auth():
    assert client.get(RESOLVE, params={"country": "SA"}).status_code == 401


# ── Authorities / coverage / aliases ─────────────────────────────────


def test_authority_list_states_are_derived_and_registered_is_the_default():
    r = client.get("/api/curriculum/jurisdictions/authorities", headers=DEV)
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["total"] == len(get_graph().authorities)
    assert body["registryNote"] == REGISTRY_NOTE
    by_id = {a["authorityId"]: a for a in body["authorities"]}
    assert (
        by_id["sa-moe"]["coverageState"] == "registered"
        and by_id["sa-moe"]["contentServed"] is False
    )
    # sourceDiscovered agrees with the detail endpoint / coverage definition.
    for aid in ("gb-eng-dfe", "sa-moe", "us-tx-tea", "ng-nerdc"):
        detail = client.get(f"/api/curriculum/jurisdictions/authorities/{aid}", headers=DEV).json()
        assert by_id[aid]["sourceDiscovered"] == detail["coverage"]["sourceDiscovered"]
    assert by_id["gb-eng-dfe"]["coverageState"] == "content_grounded"
    assert by_id["us-tx-tea"]["coverageState"] == "registered"
    assert by_id["gb-sct-es"]["gradeSchemeMapped"] is False
    grounded = {a["authorityId"] for a in body["authorities"] if a["contentServed"]}
    assert grounded == {"us-ccss", "gb-eng-dfe", "ng-nerdc", "ae-moe", "aivo-platform"}


def test_authority_list_filters():
    r = client.get(
        "/api/curriculum/jurisdictions/authorities", params={"country": "DE"}, headers=DEV
    )
    assert r.json()["total"] == 17
    r = client.get(
        "/api/curriculum/jurisdictions/authorities",
        params={"coverageState": "content_grounded"},
        headers=DEV,
    )
    assert r.json()["total"] == 5
    r = client.get(
        "/api/curriculum/jurisdictions/authorities",
        params={"authorityType": "regulator"},
        headers=DEV,
    )
    assert {a["authorityId"] for a in r.json()["authorities"]} == {
        "ae-du-khda",
        "ae-ad-adek",
        "ae-sh-spea",
    }


def test_authority_detail_and_404():
    r = client.get("/api/curriculum/jurisdictions/authorities/gb-eng-dfe", headers=DEV)
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["authority"]["editions"][0]["versionId"] == "gb-eng-dfe:nc-2014"
    assert body["authority"]["editions"][0]["recordDigest"].startswith("sha256:")
    assert body["coverage"]["state"] == "content_grounded"
    assert "GB" in body["aliasesReferencing"]
    assert (
        client.get("/api/curriculum/jurisdictions/authorities/nope", headers=DEV).status_code == 404
    )


def test_coverage_endpoint_counts_add_up():
    r = client.get("/api/curriculum/jurisdictions/coverage", headers=DEV)
    assert r.status_code == 200, r.text
    body = r.json()
    assert sum(body["byCoverageState"].values()) == body["authorities"]
    assert body["byCoverageState"]["certified"] == 0
    assert body["byCoverageState"]["training_eligible"] == 0
    r = client.get("/api/curriculum/jurisdictions/coverage", params={"country": "SA"}, headers=DEV)
    assert r.json()["perAuthority"] == [
        {
            "authorityId": "sa-moe",
            "authorityType": "national",
            "country": "SA",
            "state": "registered",
            "editions": 1,
        }
    ]


def test_alias_endpoint_names_every_lossy_collapse():
    r = client.get("/api/curriculum/jurisdictions/aliases", headers=DEV)
    assert r.status_code == 200
    body = r.json()
    assert body["lossy"] == 8
    by = {a["alias"]: a for a in body["aliases"]}
    assert by["US"]["lossy"] and by["US"]["defaultAuthorityId"] is None
    assert "51 state" in by["US"]["lossReason"]
    assert by["NG"]["lossy"] is False and by["NG"]["defaultAuthorityId"] == "ng-nerdc"


# ── Lookup and version ───────────────────────────────────────────────

LOOKUP = "/api/curriculum/lookup"


def _no_content_served(r) -> None:
    body = r.json()
    assert body["status"] == "unresolved"
    assert "skills" not in body and "contentPacks" not in body and "district" not in body
    assert "authorityVersionId" not in body


def test_lookup_with_a_bare_lossy_country_serves_nothing_and_is_explicitly_unresolved():
    # The old resolver picked the first district in the "GB" bucket (England)
    # and served UK-NC content to a learner who may be in Scotland. Now the
    # content route and /jurisdictions/resolve give the SAME answer.
    for params in (
        {"country": "GB", "subject": "math", "gradeBand": "Year 2"},
        {"country": "AE", "subject": "math", "gradeBand": "Grade 3"},
        {"country": "AE", "region": "Dubai", "subject": "math", "gradeBand": "Grade 3"},
        {"country": "IN", "region": "Maharashtra", "subject": "math", "gradeBand": "Class 3"},
        {"country": "US", "subject": "math", "gradeBand": "K"},
    ):
        r = client.get(LOOKUP, params=params, headers=DEV)
        assert r.status_code == 409, (params, r.text)
        _no_content_served(r)
        assert r.json()["reason"] == "selection_required", params
        assert r.json()["selectionRequired"] is True
        assert "gb-england" not in r.text and "ae-abu-dhabi" not in r.text
        if params["country"] != "US":
            assert "us-ccss" not in {c["authorityId"] for c in r.json()["candidates"]}
        resolve = client.get(
            RESOLVE,
            params={k: v for k, v in params.items() if k in ("country", "region")},
            headers=DEV,
        )
        assert resolve.status_code == 409 and resolve.json()["reason"] == r.json()["reason"]


def test_lookup_with_explicit_district_or_region_default_still_serves():
    # Explicit district: the district's served framework is the evidence.
    r = client.get(
        LOOKUP,
        params={
            "country": "AE",
            "districtId": "ae-dubai",
            "subject": "math",
            "gradeBand": "Grade-3",
            "language": "ar-AE",
        },
        headers=DEV,
    )
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["district"]["id"] == "ae-dubai"
    assert body["resolution"]["status"] == "resolved"
    assert body["resolution"]["authority"]["authorityId"] == "ae-moe"
    assert body["resolution"]["authority"]["evidence"] == "district_catalogue"
    assert body["resolution"]["authority"]["language"] == "ar-AE"
    # A region with exactly one default authority attaches its single district.
    r = client.get(
        LOOKUP,
        params={"country": "GB", "region": "England", "subject": "math", "gradeBand": "Year-1"},
        headers=DEV,
    )
    assert r.status_code == 200, r.text
    assert r.json()["district"]["id"] == "gb-england"
    assert r.json()["resolution"]["authority"]["authorityId"] == "gb-eng-dfe"
    assert r.json()["skills"], "England content is served when England is the evidence"


def test_lookup_serves_by_district_scope_while_the_language_pin_is_explicitly_missing():
    # The district is evidenced; the MoE edition is published in two
    # languages and none was requested. Content is served BY DISTRICT and the
    # resolution block says exactly which pin is missing — never a default.
    r = client.get(
        LOOKUP,
        params={
            "country": "AE",
            "districtId": "ae-dubai",
            "subject": "math",
            "gradeBand": "Grade-3",
        },
        headers=DEV,
    )
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["district"]["id"] == "ae-dubai"
    res = body["resolution"]
    assert res["status"] == "unresolved" and res["reason"] == "language_selection_required"
    assert res["availableLanguages"] == ["ar-AE", "en-AE"]
    assert res["authority"] is None
    assert [c["authorityId"] for c in res["candidates"]] == ["ae-moe"]


def test_lookup_for_a_resolved_authority_without_a_district_scope_is_honestly_empty():
    r = client.get(
        LOOKUP, params={"country": "SA", "subject": "math", "language": "ar-SA"}, headers=DEV
    )
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["district"] is None and body["skills"] == [] and body["contentPacks"] == []
    assert body["resolution"]["status"] == "resolved"
    assert body["resolution"]["authority"]["authorityId"] == "sa-moe"
    assert body["resolution"]["coverage"]["contentServed"] is False


def test_lookup_unmapped_zip_infers_nothing():
    r = client.get(LOOKUP, params={"zipCode": "00000", "subject": "math"}, headers=DEV)
    assert r.status_code == 409, r.text
    _no_content_served(r)
    assert r.json()["reason"] == "postal_code_not_mapped" and r.json()["candidates"] == []


def test_prereq_path_and_validate_use_the_same_scope_rule():
    r = client.get(
        "/api/curriculum/skills/uk-nc.math.y1.number-to-100/path",
        params={"country": "GB"},
        headers=DEV,
    )
    assert r.status_code == 409 and r.json()["reason"] == "selection_required"
    r = client.get(
        "/api/curriculum/skills/uk-nc.math.y1.number-to-100/path",
        params={"country": "GB", "region": "England"},
        headers=DEV,
    )
    assert r.status_code == 200, r.text
    assert r.json()["district"]["id"] == "gb-england"
    assert r.json()["resolution"]["authority"]["authorityId"] == "gb-eng-dfe"
    v = client.post(
        "/api/curriculum/validate",
        json={"country": "GB", "subject": "math", "gradeBand": "Year-1", "topics": ["x"]},
        headers=DEV,
    )
    assert v.status_code == 409 and v.json()["reason"] == "selection_required"
    v = client.post(
        "/api/curriculum/validate",
        json={
            "country": "GB",
            "region": "England",
            "subject": "math",
            "gradeBand": "Year-1",
            "topics": ["number"],
        },
        headers=DEV,
    )
    assert v.status_code == 200, v.text
    assert v.json()["jurisdictionDistrictId"] == "gb-england"
    assert v.json()["frameworkCode"] == "UK-NC"
    assert v.json()["resolution"]["authority"]["authorityId"] == "gb-eng-dfe"


def test_every_lookup_carries_a_resolution_block():
    r = client.get(
        "/api/curriculum/lookup",
        params={"country": "NG", "region": "Lagos", "subject": "math", "gradeBand": "Primary-3"},
        headers=DEV,
    )
    assert r.status_code == 200, r.text
    body = r.json()
    res = body["resolution"]
    assert res["status"] == "resolved"
    assert res["authority"]["authorityId"] == "ng-nerdc"
    assert res["authority"]["gradePin"]["normalizedBands"] == ["3"]
    assert res["coverage"]["state"] == "content_grounded"
    assert res["registryNote"] == REGISTRY_NOTE
    assert res["authority"]["language"] == "en-NG"
    assert body["contentPacks"][0]["frameworkCode"] == "NG-NERDC"
    assert body["contentPacks"][0]["authorityVersionId"] is None  # unattributed, honestly


def test_us_lookup_resolution_is_ccss_content_not_a_state_authority():
    r = client.get(
        "/api/curriculum/lookup",
        params={"zipCode": "55104", "subject": "math", "gradeBand": "K"},
        headers=DEV,
    )
    assert r.status_code == 200, r.text
    res = r.json()["resolution"]
    assert res["authority"]["authorityId"] == "us-ccss"
    assert res["authority"]["evidence"] == "district_catalogue"


def test_skill_lookup_also_carries_resolution():
    r = client.get(
        "/api/curriculum/lookup",
        params={"zipCode": "55104", "skillId": "ccss.math.k.cc.a.1"},
        headers=DEV,
    )
    assert r.status_code == 200, r.text
    assert r.json()["resolution"]["authority"]["authorityVersionId"] == "us-ccss:2010"


def test_version_endpoint_splits_registered_from_grounded():
    r = client.get("/api/curriculum/version", headers=DEV)
    assert r.status_code == 200
    body = r.json()
    assert body["graphVersion"] == get_graph().graph_version
    assert body["authoritiesRegistered"] == len(get_graph().authorities)
    assert body["authoritiesContentGrounded"] == 5
    assert body["authoritiesContentGrounded"] < body["authoritiesRegistered"]
    assert body["registryNote"] == REGISTRY_NOTE


# ── Admin district list ──────────────────────────────────────────────


def test_admin_district_list_marks_lossy_aliases_and_reports_served_families():
    r = client.get("/api/curriculum/admin/districts", headers=DEV)
    assert r.status_code == 200, r.text
    body = r.json()
    assert "not seeded curriculum" in body["registryNote"]
    by_id = {d["id"]: d for d in body["districts"]}
    tx = by_id["tx-houston-isd"]
    assert tx["frameworkLossy"] is True
    assert tx["servedFrameworkFamilies"] == ["us-ccss"]
    assert tx["jurisdictionDefaultAuthorityId"] == "us-tx-tea"
    ng = by_id["ng-lagos-state"]
    assert ng["frameworkLossy"] is False and ng["servedFrameworkFamilies"] == ["ng-nerdc-bec"]
    assert ng["jurisdictionDefaultAuthorityId"] == "ng-nerdc"
    ae = by_id["ae-abu-dhabi"]
    assert ae["frameworkLossy"] is True and ae["jurisdictionDefaultAuthorityId"] is None
