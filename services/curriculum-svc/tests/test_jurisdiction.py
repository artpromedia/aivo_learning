"""Tests for the Jurisdiction model (Sprint 2).

Covers US ZIP resolution, international resolution (NG/AE/GB), the
critical no-silent-US-fallback guarantee for unseeded and unknown
countries, and malformed input — at both the catalogue/unit level and the
HTTP route level.

Run with:
    PYTHONPATH=services/curriculum-svc/src pytest services/curriculum-svc/tests/test_jurisdiction.py -v
"""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from curriculum_svc import jurisdiction
from curriculum_svc.catalogue import get_catalogue, load_catalogue_from_dict
from curriculum_svc.frameworks import get_framework
from curriculum_svc.main import app

client = TestClient(app)
DEV = {"X-Service-Token": "aivo-internal-dev-token"}
_RESOLVE = "/api/curriculum/jurisdictions/resolve"


# ── Framework registry ────────────────────────────────────────────────


def test_framework_registry_is_single_source():
    assert get_framework("NG").standards_code == "NG-NERDC"
    assert get_framework("AE").standards_code == "UAE-MOE"
    assert get_framework("GB").standards_code == "UK-NC"
    # Case-insensitive.
    assert get_framework("us").standards_code == "US-CCSS"
    # Unknown country → no framework.
    assert get_framework("ZZ") is None


# ── US path (unchanged behaviour) ─────────────────────────────────────


def test_resolve_us_by_zip():
    cat = get_catalogue()
    r = cat.resolve_jurisdiction(country="US", postal_code="55104")
    assert r.country == "US"
    assert r.district_id == "mn-stpaul-public-schools"
    assert r.framework_code == "US-CCSS"
    assert r.grade_band_scheme == "US-K12"


def test_resolve_us_by_district_id():
    cat = get_catalogue()
    r = cat.resolve_jurisdiction(country="US", district_id="wa-tacoma-public-schools")
    assert r.district_id == "wa-tacoma-public-schools"


def test_resolve_us_unmapped_zip_is_not_seeded():
    cat = get_catalogue()
    with pytest.raises(jurisdiction.JurisdictionNotSeededError):
        cat.resolve_jurisdiction(country="US", postal_code="00000")


def test_resolve_us_without_postal_or_district_is_malformed():
    cat = get_catalogue()
    with pytest.raises(jurisdiction.MalformedJurisdictionError):
        cat.resolve_jurisdiction(country="US")


def test_resolve_us_bad_zip_is_malformed():
    cat = get_catalogue()
    with pytest.raises(jurisdiction.MalformedJurisdictionError):
        cat.resolve_jurisdiction(country="US", postal_code="abc")


# ── International: resolves to its OWN framework, never US ─────────────


def test_resolve_ng_lagos_returns_nerdc_not_us():
    cat = get_catalogue()
    r = cat.resolve_jurisdiction(country="NG", region="Lagos")
    assert r.country == "NG"
    assert r.district_id == "ng-lagos-state"
    assert r.framework_code == "NG-NERDC"
    assert r.grade_band_scheme == "NG-BASIC"


def test_resolve_ae_emirates_return_uae_moe():
    cat = get_catalogue()
    for region, district in (("Dubai", "ae-dubai"), ("Abu Dhabi", "ae-abu-dhabi")):
        r = cat.resolve_jurisdiction(country="AE", region=region)
        assert r.district_id == district
        assert r.framework_code == "UAE-MOE"


def test_resolve_gb_country_only_names_no_district():
    # CC-12: "GB" is a lossy legacy alias (four nations). Even the legacy
    # catalogue-level resolver must not hand out England's district for a
    # bare country code; naming the nation does.
    cat = get_catalogue()
    with pytest.raises(jurisdiction.JurisdictionNotSeededError, match="legacy alias"):
        cat.resolve_jurisdiction(country="GB")
    r = cat.resolve_jurisdiction(country="GB", region="England")
    assert r.district_id == "gb-england"
    assert r.framework_code == "UK-NC"


def test_resolve_ae_country_only_names_no_district():
    cat = get_catalogue()
    with pytest.raises(jurisdiction.JurisdictionNotSeededError, match="legacy alias"):
        cat.resolve_jurisdiction(country="AE")


def test_resolve_never_returns_the_first_of_several_districts():
    raw = {
        "schemaVersion": 2,
        "districts": [
            {"id": "ke-a", "name": "A", "country": "KE", "region": "Nairobi", "zipCodes": []},
            {"id": "ke-b", "name": "B", "country": "KE", "region": "Nairobi", "zipCodes": []},
        ],
        "skills": [],
        "contentPacks": [],
    }
    cat = load_catalogue_from_dict(raw)
    with pytest.raises(jurisdiction.JurisdictionNotSeededError, match="districtId is required"):
        cat.resolve_jurisdiction(country="KE", region="Nairobi")
    chosen = cat.resolve_jurisdiction(country="KE", region="Nairobi", district_id="ke-b")
    assert chosen.district_id == "ke-b"


def test_resolve_known_but_unseeded_country_is_not_seeded_not_us():
    # AU has a registered framework (ACARA) but no seeded content yet.
    # It must raise NotSeeded — never fall back to US/CCSS.
    cat = get_catalogue()
    with pytest.raises(jurisdiction.JurisdictionNotSeededError) as exc:
        cat.resolve_jurisdiction(country="AU")
    assert "AU" in str(exc.value)


def test_resolve_unknown_country_is_unknown_not_us():
    cat = get_catalogue()
    with pytest.raises(jurisdiction.UnknownJurisdictionError):
        cat.resolve_jurisdiction(country="ZZ", region="Nowhere")


def test_resolve_missing_country_is_malformed():
    cat = get_catalogue()
    with pytest.raises(jurisdiction.MalformedJurisdictionError):
        cat.resolve_jurisdiction(country="")


def test_module_level_resolve_convenience():
    # jurisdiction.resolve() delegates to the process-wide catalogue.
    r = jurisdiction.resolve(country="US", postal_code="98405")
    assert r.district_id == "wa-tacoma-public-schools"
    with pytest.raises(jurisdiction.UnknownJurisdictionError):
        jurisdiction.resolve(country="ZZ")


# ── International happy path (with seeded data) ────────────────────────


def test_resolve_intl_with_seeded_data():
    # Mirrors what Sprint 3 will seed: an NG district + pack. Proves the
    # intl resolution path returns the right framework, not US.
    cat = load_catalogue_from_dict(
        {
            "schemaVersion": 2,
            "districts": [
                {
                    "id": "ng-lagos-state",
                    "name": "Lagos State",
                    "state": "",
                    "country": "NG",
                    "region": "Lagos",
                    "zipCodes": [],
                }
            ],
            "skills": [
                {
                    "id": "ng-nerdc.math.p3.num.1",
                    "subject": "math",
                    "gradeBand": "Primary-3",
                    "label": "Whole numbers to 999",
                    "summary": "",
                    "prerequisites": [],
                }
            ],
            "contentPacks": [
                {
                    "id": "ng-lagos-p3-math",
                    "subject": "math",
                    "gradeBand": "Primary-3",
                    "districtIds": ["ng-lagos-state"],
                    "skillIds": ["ng-nerdc.math.p3.num.1"],
                    "frameworkCode": "NG-NERDC",
                }
            ],
        }
    )
    r = cat.resolve_jurisdiction(country="NG", region="Lagos")
    assert r.country == "NG"
    assert r.district_id == "ng-lagos-state"
    assert r.framework_code == "NG-NERDC"
    assert r.grade_band_scheme == "NG-BASIC"


# ── HTTP route ────────────────────────────────────────────────────────


def test_route_resolve_us_zip():
    r = client.get(_RESOLVE, params={"country": "US", "postalCode": "55104"}, headers=DEV)
    assert r.status_code == 200
    body = r.json()
    assert body["districtId"] == "mn-stpaul-public-schools"
    assert body["frameworkCode"] == "US-CCSS"


def test_route_resolve_ng_lagos_200():
    r = client.get(_RESOLVE, params={"country": "NG", "region": "Lagos"}, headers=DEV)
    assert r.status_code == 200
    assert r.json()["frameworkCode"] == "NG-NERDC"


def test_route_resolve_known_but_unseeded_country_is_explicitly_unresolved():
    # CC-12: AU is registered (ACARA + 8 state/territory implementations) but
    # a bare country code cannot pick one — the route answers with an
    # EXPLICIT unresolved body naming the candidates (409), never a 200 that
    # a consumer could read as seeded curriculum, and never US/CCSS.
    r = client.get(_RESOLVE, params={"country": "AU"}, headers=DEV)
    assert r.status_code == 409
    body = r.json()
    assert body["status"] == "unresolved"
    assert body["reason"] == "selection_required"
    assert body["selectionRequired"] is True
    candidate_ids = {c["authorityId"] for c in body["candidates"]}
    assert "au-acara" in candidate_ids and "au-nsw-nesa" in candidate_ids
    assert all(
        c["coverageState"] == "registered"
        for c in body["candidates"]
        if c["authorityId"].startswith("au-")
    )
    assert "ccss" not in r.text.lower() and "us-ccss" not in candidate_ids


def test_route_resolve_unknown_country_404():
    r = client.get(_RESOLVE, params={"country": "ZZ"}, headers=DEV)
    assert r.status_code == 404
    assert r.json()["status"] == "unresolved"
    assert r.json()["reason"] == "country_unknown"


def test_route_resolve_us_missing_location_is_selection_required():
    # CC-12: a bare "US" is not malformed — it is fifty-one state authorities
    # with nothing to choose between them. The answer is an explicit
    # selection_required (409) listing them; no ZIP means no district, and
    # no district means no authority is inferred.
    r = client.get(_RESOLVE, params={"country": "US"}, headers=DEV)
    assert r.status_code == 409
    body = r.json()
    assert body["status"] == "unresolved"
    assert body["reason"] == "selection_required"
    assert body["selectionRequired"] is True
    assert {"us-tx-tea", "us-ca-cde", "us-dc-osse"} <= {
        c["authorityId"] for c in body["candidates"]
    }
    assert body.get("authorityId") is None and body.get("districtId") is None


def test_route_resolve_requires_auth():
    r = client.get(_RESOLVE, params={"country": "US", "postalCode": "55104"})
    assert r.status_code == 401


# ── Lookup route internationalization ─────────────────────────────────


def test_lookup_ng_returns_real_nerdc_not_us_content():
    r = client.get(
        "/api/curriculum/lookup",
        params={"country": "NG", "region": "Lagos", "subject": "math", "gradeBand": "Primary-3"},
        headers=DEV,
    )
    assert r.status_code == 200
    body = r.json()
    assert body["district"]["id"] == "ng-lagos-state"
    skill_ids = [s["id"] for s in body["skills"]]
    assert "ng-nerdc.math.p3.number.whole-numbers" in skill_ids
    # Each skill cites its NERDC source.
    assert all(s["source"].startswith("NERDC") for s in body["skills"])
    # Never US content.
    assert "mn-stpaul" not in r.text and "wa-tacoma" not in r.text and "ccss" not in r.text


@pytest.mark.parametrize("grade_band", [None, "3", "4"])
def test_lookup_ng_does_not_disguise_global_math_as_nerdc(grade_band):
    params = {"country": "NG", "region": "Lagos", "subject": "math"}
    if grade_band is not None:
        params["gradeBand"] = grade_band
    r = client.get("/api/curriculum/lookup", params=params, headers=DEV)
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["district"]["id"] == "ng-lagos-state"
    assert body["resolution"]["authority"]["legacyFrameworkCode"] == "NG-NERDC"
    if grade_band == "4":
        assert body["skills"] == []
        assert body["contentPacks"] == []
    else:
        assert {p["frameworkCode"] for p in body["contentPacks"]} == {"NG-NERDC"}
        assert body["skills"]
        assert all(s["id"].startswith("ng-nerdc.") for s in body["skills"])


def test_lookup_ng_rejects_pinned_us_seed_skill_even_when_it_exists():
    cat = get_catalogue()
    seed_skills = next(p.skill_ids for p in cat.list_packs(subject="math") if p.id == "aivo-seed-math")
    r = client.get(
        "/api/curriculum/lookup",
        params={"country": "NG", "region": "Lagos", "skillId": seed_skills[0]},
        headers=DEV,
    )
    assert r.status_code == 403, r.text


def test_lookup_known_but_unseeded_country_is_explicitly_unresolved():
    # CC-12: AU is registered (ACARA + 8 states/territories) but nothing is
    # seeded and a bare country code cannot pick one. The content route
    # answers with the resolver's explicit body (409) — never US content,
    # never a guessed district.
    r = client.get(
        "/api/curriculum/lookup",
        params={"country": "AU", "subject": "math"},
        headers=DEV,
    )
    assert r.status_code == 409
    body = r.json()
    assert body["status"] == "unresolved" and body["reason"] == "selection_required"
    assert "skills" not in body and "contentPacks" not in body
    assert "ccss" not in r.text.lower() and "mn-stpaul" not in r.text


def test_lookup_unknown_country_404():
    r = client.get(
        "/api/curriculum/lookup",
        params={"country": "ZZ", "subject": "math"},
        headers=DEV,
    )
    assert r.status_code == 404
