#!/usr/bin/env python3
"""
Golden resolver cases shared by the Python and TypeScript suites (CC-12).

Each case is an input to :class:`curriculum_svc.authority_resolver.AuthorityResolver`
plus the key facts a reviewer asserted by hand (``expect``). This script runs
the resolver over the bundled graph + catalogue with a FIXED ``today`` and
writes ``data/authority_resolver_golden_cases.json`` carrying, per case, the
full ``response`` the resolver produced.

Two suites consume the file:

* ``tests/test_authority_resolver.py`` re-runs every case and checks the
  hand-written ``expect`` facts (so a regenerated snapshot can never quietly
  redefine what "correct" means) and that the committed ``response`` is
  byte-identical to the live result (``--check`` semantics);
* ``packages/aivo-intelligence-contracts/src/curriculum-authority.test.ts``
  validates every committed ``response`` against the frozen
  ``CurriculumAuthorityResolution`` Zod contract — the Python wire shape and
  the TypeScript/JSON-Schema contract are proven to agree on real output.

Usage::

    python build_authority_golden_cases.py            # regenerate in place
    python build_authority_golden_cases.py --check    # exit 1 if stale
"""

from __future__ import annotations

import argparse
import json
import sys
from datetime import date
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

_REPO_ROOT = Path(__file__).resolve().parents[3]
_ARTIFACT_PATH = (
    _REPO_ROOT
    / "services"
    / "curriculum-svc"
    / "src"
    / "curriculum_svc"
    / "data"
    / "authority_resolver_golden_cases.json"
)

#: Fixed so the ``asOf`` echo and edition selection are reproducible.
GOLDEN_TODAY = date(2026, 9, 1)

# (case id, resolver input, pins, hand-asserted expectations)
CASES: list[dict[str, Any]] = [
    {
        "id": "us-zip-maps-to-district-served-framework",
        "input": {"country": "US", "postal_code": "55104", "grade_band": "3", "subject": "math"},
        "expect": {
            "status": "resolved",
            "evidence": "district_catalogue",
            "authorityId": "us-ccss",
            "authorityVersionId": "us-ccss:2010",
            "districtId": "mn-stpaul-public-schools",
            "coverageState": "content_grounded",
            "normalizedBands": ["3"],
            "jurisdictionDefaultAuthorityId": "us-mn-mde",
        },
    },
    {
        # D-30 (BX10 phase 2): a homeschool learner follows the standards
        # their ZIP's jurisdiction serves — no selection required, and a
        # different family selection does not override it.
        "id": "us-homeschool-follows-zip-jurisdiction",
        "input": {
            "country": "US",
            "postal_code": "77002",
            "schooling_mode": "homeschool",
            "authority_id": "ibo",
            "grade_band": "4",
            "subject": "math",
        },
        "expect": {
            "status": "resolved",
            "evidence": "district_catalogue",
            "authorityId": "us-ccss",
            "districtId": "tx-houston-isd",
            "jurisdictionDefaultAuthorityId": "us-tx-tea",
            "overriddenIncludes": ["parent_selection", "jurisdiction_default"],
        },
    },
    {
        "id": "us-bare-country-is-selection-required",
        "input": {"country": "US"},
        "expect": {
            "status": "unresolved",
            "reason": "selection_required",
            "selectionRequired": True,
            "candidatesInclude": ["us-tx-tea", "us-ca-cde", "us-dc-osse", "us-ccss"],
            "candidatesExclude": ["us-ed", "gb-eng-dfe"],
        },
    },
    {
        "id": "us-unmapped-zip-infers-nothing",
        "input": {"country": "US", "postal_code": "00000"},
        "expect": {"status": "unresolved", "reason": "postal_code_not_mapped", "candidates": []},
    },
    {
        "id": "us-malformed-zip",
        "input": {"country": "US", "postal_code": "abc"},
        "expect": {"status": "unresolved", "reason": "postal_code_malformed"},
    },
    {
        "id": "us-state-subdivision-is-registered-not-seeded",
        "input": {"country": "US", "subdivision": "US-TX"},
        "expect": {
            "status": "resolved",
            "evidence": "jurisdiction_default",
            "authorityId": "us-tx-tea",
            "authorityVersionId": "us-tx-tea:unspecified",
            "coverageState": "registered",
            "contentServed": False,
            "servedInJurisdictionIncludes": ["us-ccss"],
        },
    },
    {
        "id": "us-school-pin-overrides-district",
        "input": {"country": "US", "postal_code": "55104", "school_id": "school-tx-1"},
        "pins": [{"scopeType": "school", "scopeId": "school-tx-1", "authorityId": "us-tx-tea"}],
        "expect": {
            "status": "resolved",
            "evidence": "school_pin",
            "authorityId": "us-tx-tea",
            "overriddenIncludes": ["district_catalogue"],
        },
    },
    {
        "id": "us-conflicting-school-pins-fail-closed",
        "input": {"country": "US", "school_id": "school-dup"},
        "pins": [
            {"scopeType": "school", "scopeId": "school-dup", "authorityId": "us-tx-tea"},
            {"scopeType": "school", "scopeId": "school-dup", "authorityId": "us-ca-cde"},
        ],
        "expect": {"status": "unresolved", "reason": "conflicting_assignment"},
    },
    {
        "id": "us-district-pin-to-exact-edition",
        "input": {"country": "US", "district_id": "tx-houston-isd"},
        "pins": [
            {
                "scopeType": "district",
                "scopeId": "tx-houston-isd",
                "authorityId": "us-ccss",
                "authorityVersionId": "us-ccss:2010",
                "effectiveFrom": "2020-08-01",
            }
        ],
        "expect": {
            "status": "resolved",
            "evidence": "district_pin",
            "authorityId": "us-ccss",
            "authorityVersionId": "us-ccss:2010",
            "districtId": "tx-houston-isd",
        },
    },
    {
        "id": "us-expired-district-pin-is-ignored",
        "input": {"country": "US", "district_id": "tx-houston-isd"},
        "pins": [
            {
                "scopeType": "district",
                "scopeId": "tx-houston-isd",
                "authorityId": "us-tx-tea",
                "effectiveFrom": "2019-08-01",
                "effectiveTo": "2020-08-01",
            }
        ],
        "expect": {
            "status": "resolved",
            "evidence": "district_catalogue",
            "authorityId": "us-ccss",
        },
    },
    {
        "id": "us-district-pins-with-different-editions-conflict",
        "input": {"country": "US", "district_id": "tx-houston-isd"},
        "pins": [
            {
                "scopeType": "district",
                "scopeId": "tx-houston-isd",
                "authorityId": "us-ccss",
                "authorityVersionId": "us-ccss:2010",
                "effectiveFrom": "2020-08-01",
            },
            {"scopeType": "district", "scopeId": "tx-houston-isd", "authorityId": "us-ccss"},
        ],
        "expect": {
            "status": "unresolved",
            "reason": "conflicting_assignment",
            "candidatesInclude": ["us-ccss"],
        },
    },
    {
        "id": "gb-bare-country-is-four-nations",
        "input": {"country": "GB"},
        "expect": {
            "status": "unresolved",
            "reason": "selection_required",
            "candidatesInclude": ["gb-eng-dfe", "gb-sct-es", "gb-wls-hwb", "gb-nir-ccea"],
            "candidatesExclude": ["ae-sf-british", "us-ccss"],
        },
    },
    {
        "id": "gb-england-year-1",
        "input": {"country": "GB", "region": "England", "grade_band": "Year 1"},
        "expect": {
            "status": "resolved",
            "evidence": "jurisdiction_default",
            "authorityId": "gb-eng-dfe",
            "authorityVersionId": "gb-eng-dfe:nc-2014",
            "districtId": "gb-england",
            "coverageState": "content_grounded",
            "normalizedBands": ["K"],
            "language": "en-GB",
        },
    },
    {
        "id": "gb-scotland-language-selection-required",
        # Curriculum for Excellence is published in English and Gaelic; which
        # one a learner follows is a school fact, not list order.
        "input": {"country": "GB", "subdivision": "GB-SCT"},
        "expect": {
            "status": "unresolved",
            "reason": "language_selection_required",
            "selectionRequired": True,
            "candidates": ["gb-sct-es"],
            "availableLanguages": ["en-GB", "gd"],
        },
    },
    {
        "id": "gb-scotland-registered-unmapped-scheme",
        "input": {"country": "GB", "subdivision": "GB-SCT", "language": "en-GB"},
        "expect": {
            "status": "resolved",
            "authorityId": "gb-sct-es",
            "authorityVersionId": "gb-sct-es:cfe-2010",
            "coverageState": "registered",
            "gradeSchemeMapped": False,
            "language": "en-GB",
        },
    },
    {
        "id": "gb-scotland-grade-cannot-pin",
        "input": {
            "country": "GB",
            "subdivision": "GB-SCT",
            "grade_band": "P1",
            "language": "en-GB",
        },
        "expect": {
            "status": "unresolved",
            "reason": "grade_scheme_unmapped",
            "selectionRequired": False,
        },
    },
    {
        "id": "gb-wales-welsh-language-pin",
        "input": {"country": "GB", "subdivision": "GB-WLS", "language": "cy"},
        "expect": {"status": "resolved", "authorityId": "gb-wls-hwb", "language": "cy"},
    },
    {
        "id": "gb-northern-ireland-language-unavailable",
        "input": {"country": "GB", "subdivision": "GB-NIR", "language": "fr-FR"},
        "expect": {"status": "unresolved", "reason": "language_unavailable"},
    },
    {
        "id": "gb-region-not-a-nation",
        "input": {"country": "GB", "region": "Narnia"},
        "expect": {"status": "unresolved", "reason": "subdivision_unknown"},
    },
    {
        "id": "gb-england-before-2014-has-no-effective-edition",
        "input": {"country": "GB", "region": "England", "as_of": "2013-01-01"},
        "expect": {"status": "unresolved", "reason": "no_edition_effective"},
    },
    {
        "id": "ie-national-language-selection-required",
        # English-medium and Irish-medium schools follow the same NCCA
        # curriculum in different languages: the language is a selection.
        "input": {"country": "IE"},
        "expect": {
            "status": "unresolved",
            "reason": "language_selection_required",
            "selectionRequired": True,
            "candidates": ["ie-ncca"],
            "availableLanguages": ["en-IE", "ga"],
        },
    },
    {
        "id": "ie-national-english-medium-pin",
        "input": {"country": "IE", "language": "en-IE"},
        "expect": {
            "status": "resolved",
            "evidence": "national_default",
            "authorityId": "ie-ncca",
            "language": "en-IE",
        },
    },
    {
        "id": "ca-int-legacy-alias-is-lossy",
        "input": {"country": "CA_INT"},
        "expect": {
            "status": "unresolved",
            "reason": "selection_required",
            "candidatesInclude": ["ca-on-moe", "ca-qc-meq", "ca-nu-education"],
            "candidatesExclude": ["ca-cmec"],
            "warningsMention": "legacy alias",
        },
    },
    {
        "id": "ca-ontario",
        "input": {"country": "CA", "region": "Ontario", "language": "en-CA"},
        "expect": {"status": "resolved", "authorityId": "ca-on-moe", "coverageState": "registered"},
    },
    {
        "id": "ca-ontario-language-selection-required",
        "input": {"country": "CA", "region": "Ontario"},
        "expect": {
            "status": "unresolved",
            "reason": "language_selection_required",
            "candidates": ["ca-on-moe"],
            "availableLanguages": ["en-CA", "fr-CA"],
        },
    },
    {
        "id": "ca-quebec-french-unmapped-scheme",
        "input": {"country": "CA", "region": "Québec", "language": "fr-CA"},
        "expect": {
            "status": "resolved",
            "authorityId": "ca-qc-meq",
            "language": "fr-CA",
            "gradeSchemeMapped": False,
        },
    },
    {
        "id": "au-bare-country",
        "input": {"country": "AU"},
        "expect": {
            "status": "unresolved",
            "reason": "selection_required",
            "candidatesInclude": ["au-acara", "au-nsw-nesa", "au-nt-education"],
        },
    },
    {
        "id": "au-new-south-wales",
        "input": {"country": "AU", "subdivision": "AU-NSW", "grade_band": "Year 1"},
        "expect": {"status": "resolved", "authorityId": "au-nsw-nesa", "normalizedBands": ["1"]},
    },
    {
        "id": "nz-national",
        "input": {"country": "NZ", "grade_band": "Year 1", "language": "en-NZ"},
        "expect": {"status": "resolved", "authorityId": "nz-moe", "normalizedBands": ["K"]},
    },
    {
        "id": "de-bare-country-is-sixteen-laender",
        "input": {"country": "DE"},
        "expect": {
            "status": "unresolved",
            "reason": "selection_required",
            "candidatesInclude": ["de-by-stmuk", "de-nw-msb", "de-be-senbjf"],
            "candidatesExclude": ["de-kmk"],
        },
    },
    {
        "id": "de-bayern",
        "input": {"country": "DE", "subdivision": "DE-BY"},
        "expect": {"status": "resolved", "authorityId": "de-by-stmuk", "gradeSchemeMapped": False},
    },
    {
        "id": "in-bare-country",
        "input": {"country": "IN"},
        "expect": {
            "status": "unresolved",
            "reason": "selection_required",
            "candidatesInclude": ["in-cbse", "in-cisce", "in-ncert", "in-mh-msbshse"],
        },
    },
    {
        "id": "in-maharashtra-has-no-single-default",
        "input": {"country": "IN", "subdivision": "IN-MH"},
        "expect": {
            "status": "unresolved",
            "reason": "selection_required",
            "candidatesInclude": ["in-mh-msbshse", "in-cbse", "in-cisce"],
            "candidatesExclude": ["in-tn-dge"],
        },
    },
    {
        "id": "in-cbse-parent-selection",
        "input": {
            "country": "IN",
            "subdivision": "IN-MH",
            "authority_id": "in-cbse",
            "grade_band": "Class 3",
            "language": "en-IN",
        },
        "expect": {
            "status": "resolved",
            "evidence": "parent_selection",
            "authorityId": "in-cbse",
            "normalizedBands": ["3"],
        },
    },
    {
        "id": "ae-bare-country-lists-frameworks-not-regulators",
        "input": {"country": "AE"},
        "expect": {
            "status": "unresolved",
            "reason": "selection_required",
            "candidatesInclude": [
                "ae-moe",
                "ae-sf-british",
                "ae-sf-american",
                "ae-sf-indian-cbse",
                "ibo",
                "cambridge-international",
            ],
            "candidatesExclude": ["ae-du-khda", "ae-ad-adek", "ae-sh-spea"],
        },
    },
    {
        "id": "ae-dubai-region-does-not-imply-moe",
        "input": {"country": "AE", "region": "Dubai"},
        "expect": {"status": "unresolved", "reason": "selection_required"},
    },
    {
        "id": "ae-explicit-district-language-selection-required",
        # The district is evidenced (ae-moe serves it) but the MoE curriculum
        # is published in Arabic and English: the language must be selected.
        # The district scope survives in resolvedJurisdiction so a content
        # lookup can still serve BY DISTRICT while saying the pin is missing.
        "input": {"country": "AE", "district_id": "ae-dubai", "grade_band": "Grade 1"},
        "expect": {
            "status": "unresolved",
            "reason": "language_selection_required",
            "selectionRequired": True,
            "candidates": ["ae-moe"],
            "availableLanguages": ["ar-AE", "en-AE"],
            "resolvedDistrictId": "ae-dubai",
        },
    },
    {
        "id": "ae-explicit-district-serves-moe",
        "input": {
            "country": "AE",
            "district_id": "ae-dubai",
            "grade_band": "Grade 1",
            "language": "ar-AE",
        },
        "expect": {
            "status": "resolved",
            "evidence": "district_catalogue",
            "authorityId": "ae-moe",
            "coverageState": "content_grounded",
            "normalizedBands": ["1"],
            "language": "ar-AE",
            "districtId": "ae-dubai",
        },
    },
    {
        "id": "ae-homeschool-inherits-nothing",
        "input": {"country": "AE", "district_id": "ae-dubai", "schooling_mode": "homeschool"},
        "expect": {"status": "unresolved", "reason": "homeschool_selection_required"},
    },
    {
        "id": "ae-homeschool-british-selection",
        "input": {
            "country": "AE",
            "district_id": "ae-dubai",
            "schooling_mode": "homeschool",
            "authority_id": "ae-sf-british",
            "grade_band": "Year 1",
        },
        "expect": {
            "status": "resolved",
            "evidence": "parent_selection",
            "authorityId": "ae-sf-british",
            "authorityVersionId": "gb-eng-dfe:nc-2014",
            "coverageAuthorityId": "gb-eng-dfe",
            "normalizedBands": ["K"],
            "overriddenIncludes": ["district_catalogue"],
        },
    },
    {
        "id": "ae-homeschool-learner-pin",
        "input": {
            "country": "AE",
            "schooling_mode": "homeschool",
            "learner_id": "learner-9",
            "language": "en",
        },
        "pins": [{"scopeType": "learner_homeschool", "scopeId": "learner-9", "authorityId": "ibo"}],
        "expect": {"status": "resolved", "evidence": "learner_pin", "authorityId": "ibo"},
    },
    {
        "id": "ae-regulator-is-not-selectable",
        "input": {"country": "AE", "authority_id": "ae-du-khda"},
        "expect": {"status": "unresolved", "reason": "authority_not_selectable"},
    },
    {
        "id": "sa-national-language-selection-required",
        "input": {"country": "SA"},
        "expect": {
            "status": "unresolved",
            "reason": "language_selection_required",
            "selectionRequired": True,
            "candidates": ["sa-moe"],
            "availableLanguages": ["ar-SA", "en-SA"],
        },
    },
    {
        "id": "sa-national-registered-only",
        "input": {"country": "SA", "language": "ar-SA"},
        "expect": {
            "status": "resolved",
            "evidence": "national_default",
            "authorityId": "sa-moe",
            "authorityVersionId": "sa-moe:unspecified",
            "coverageState": "registered",
            "contentServed": False,
            "gradeSchemeMapped": False,
            "districtId": None,
            "language": "ar-SA",
        },
    },
    {
        "id": "qa-national-english-pin",
        "input": {"country": "QA", "language": "en-QA"},
        "expect": {
            "status": "resolved",
            "authorityId": "qa-moehe",
            "language": "en-QA",
            "coverageState": "registered",
        },
    },
    {
        "id": "ng-lagos-primary-3",
        "input": {"country": "NG", "region": "Lagos", "grade_band": "Primary 3", "subject": "math"},
        "expect": {
            "status": "resolved",
            "evidence": "jurisdiction_default",
            "authorityId": "ng-nerdc",
            "districtId": "ng-lagos-state",
            "coverageState": "content_grounded",
            "normalizedBands": ["3"],
        },
    },
    {
        "id": "ng-unregistered-region-still-national",
        "input": {"country": "NG", "region": "Atlantis"},
        "expect": {
            "status": "resolved",
            "authorityId": "ng-nerdc",
            "warningsMention": "not a registered subdivision",
        },
    },
    {
        "id": "ng-bare-country-national-default-attaches-the-only-nerdc-district",
        # The AUTHORITY is the national default; the single Nigerian district
        # (serving NERDC content) is attached as the content scope because it
        # cannot change that answer. A second district would detach it.
        "input": {"country": "NG", "grade_band": "Primary 3"},
        "expect": {
            "status": "resolved",
            "evidence": "national_default",
            "authorityId": "ng-nerdc",
            "districtId": "ng-lagos-state",
            "coverageState": "content_grounded",
        },
    },
    {
        "id": "zz-unknown-country",
        "input": {"country": "ZZ"},
        "expect": {"status": "unresolved", "reason": "country_unknown", "selectionRequired": False},
    },
    {
        "id": "missing-country",
        "input": {},
        "expect": {"status": "unresolved", "reason": "country_missing"},
    },
    {
        "id": "pinned-historical-edition",
        "input": {"authority_version_id": "gb-eng-dfe:nc-2014"},
        "expect": {"status": "resolved", "evidence": "pinned_version", "authorityId": "gb-eng-dfe"},
    },
    {
        "id": "pinned-unknown-edition",
        "input": {"authority_version_id": "gb-eng-dfe:nc-2099"},
        "expect": {"status": "unresolved", "reason": "pinned_version_unknown"},
    },
    {
        "id": "selection-conflicts-with-district-country",
        "input": {"country": "US", "postal_code": "55104", "authority_id": "gb-eng-dfe"},
        "expect": {"status": "unresolved", "reason": "conflicting_assignment"},
    },
    {
        "id": "unknown-district",
        "input": {"country": "US", "district_id": "nowhere-isd"},
        "expect": {"status": "unresolved", "reason": "district_unknown"},
    },
    {
        "id": "unknown-selected-authority",
        "input": {"country": "NG", "authority_id": "ng-made-up"},
        "expect": {"status": "unresolved", "reason": "authority_unknown"},
    },
    {
        "id": "gb-england-unrecognised-band-label",
        "input": {"country": "GB", "region": "England", "grade_band": "Klasse 3"},
        "expect": {
            "status": "unresolved",
            "reason": "grade_band_unrecognized",
            "selectionRequired": False,
        },
    },
]

#: Authorities whose live coverage is snapshotted for the TS contract test —
#: one content-grounded, one registered-only state, one registered national,
#: the CCSS consortium, a UAE school framework and the platform baseline.
COVERAGE_SAMPLE_IDS = (
    "gb-eng-dfe",
    "us-tx-tea",
    "sa-moe",
    "us-ccss",
    "ae-sf-british",
    "aivo-platform",
)


def build_resolver(pins: list[dict[str, Any]]):
    from curriculum_svc.authority_graph import get_graph
    from curriculum_svc.authority_resolver import AuthorityResolver
    from curriculum_svc.catalogue import get_catalogue, parse_authority_pin
    from curriculum_svc.coverage import authority_coverage

    cat = get_catalogue()
    graph = get_graph()

    def coverage_fn(authority_id: str, **kwargs: Any) -> dict[str, Any]:
        return authority_coverage(cat, authority_id, graph, **kwargs)

    return AuthorityResolver(
        graph=graph,
        catalogue=cat,
        pins=[parse_authority_pin(p) for p in pins],
        coverage_fn=coverage_fn,
        today=GOLDEN_TODAY,
    )


def run_case(case: dict[str, Any]) -> dict[str, Any]:
    from curriculum_svc.authority_resolver import ResolveRequest

    raw = dict(case["input"])
    if raw.get("as_of"):
        raw["as_of"] = date.fromisoformat(raw["as_of"])
    return build_resolver(case.get("pins", [])).resolve(ResolveRequest(**raw))


def check_expectations(case: dict[str, Any], response: dict[str, Any]) -> list[str]:
    """Compare the hand-written ``expect`` facts against a response. Returns
    the list of mismatches (empty when the case passes)."""
    exp = case["expect"]
    problems: list[str] = []

    def want(name: str, actual: Any) -> None:
        if name in exp and exp[name] != actual:
            problems.append(f"{name}: expected {exp[name]!r}, got {actual!r}")

    want("status", response["status"])
    if response["status"] == "resolved":
        want("evidence", response["evidence"])
        want("authorityId", response["authorityId"])
        want("authorityVersionId", response["authorityVersionId"])
        want("coverageAuthorityId", response["coverageAuthorityId"])
        want("districtId", response["districtId"])
        want("language", response["language"])
        want("gradeSchemeMapped", response["gradeScheme"]["mapped"])
        pin = response.get("gradePin")
        want("normalizedBands", pin["normalizedBands"] if pin else None)
        cov = response.get("coverage") or {}
        want("coverageState", cov.get("state"))
        want("contentServed", cov.get("contentServed"))
        jur = response.get("resolvedJurisdiction") or {}
        want("jurisdictionDefaultAuthorityId", jur.get("jurisdictionDefaultAuthorityId"))
        served = {f["frameworkFamilyId"] for f in cov.get("frameworksServedInJurisdiction", [])}
        for fid in exp.get("servedInJurisdictionIncludes", []):
            if fid not in served:
                problems.append(f"servedInJurisdictionIncludes: {fid} not in {sorted(served)}")
        overridden = {o["tier"] for o in response.get("overridden", [])}
        for tier in exp.get("overriddenIncludes", []):
            if tier not in overridden:
                problems.append(f"overriddenIncludes: {tier} not in {sorted(overridden)}")
    else:
        want("reason", response["reason"])
        want("selectionRequired", response["selectionRequired"])
        want("availableLanguages", response["availableLanguages"])
        jur = response.get("resolvedJurisdiction") or {}
        want("resolvedDistrictId", jur.get("districtId"))
        ids = [c["authorityId"] for c in response["candidates"]]
        want("candidates", ids)
        for cid in exp.get("candidatesInclude", []):
            if cid not in ids:
                problems.append(f"candidatesInclude: {cid} not in {ids}")
        for cid in exp.get("candidatesExclude", []):
            if cid in ids:
                problems.append(f"candidatesExclude: {cid} unexpectedly in candidates")
    mention = exp.get("warningsMention")
    if mention and not any(mention in w for w in response.get("warnings", [])):
        problems.append(f"warningsMention: no warning contains {mention!r}")
    return problems


def compile_cases() -> dict[str, Any]:
    from curriculum_svc.authority_graph import get_graph
    from curriculum_svc.catalogue import get_catalogue

    out_cases: list[dict[str, Any]] = []
    failures: list[str] = []
    for case in CASES:
        response = run_case(case)
        problems = check_expectations(case, response)
        if problems:
            failures.append(f"{case['id']}: " + "; ".join(problems))
        out_cases.append(
            {
                "id": case["id"],
                "input": case["input"],
                "pins": case.get("pins", []),
                "expect": case["expect"],
                "response": response,
            }
        )
    if failures:
        raise SystemExit("golden expectations failed:\n  " + "\n  ".join(failures))
    from curriculum_svc.authority_graph import authority_to_dict
    from curriculum_svc.coverage import authority_coverage

    graph = get_graph()
    cat = get_catalogue()
    return {
        "schemaVersion": 1,
        "today": GOLDEN_TODAY.isoformat(),
        "graphVersion": graph.graph_version,
        "curriculumVersion": cat.curriculum_version,
        "cases": out_cases,
        # Every authority record in its WIRE shape, and a sample of live
        # coverage blocks, so the TypeScript suite validates the same
        # objects the Python suite validates against the JSON Schema.
        "authorities": [
            authority_to_dict(a)
            for a in sorted(graph.authorities.values(), key=lambda a: a.authority_id)
        ],
        "coverageSamples": [authority_coverage(cat, aid, graph) for aid in COVERAGE_SAMPLE_IDS],
    }


def render(doc: dict[str, Any]) -> str:
    return json.dumps(doc, indent=2, ensure_ascii=False, sort_keys=False) + "\n"


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Compile the resolver golden cases.")
    parser.add_argument(
        "--check", action="store_true", help="exit 1 if the committed file is stale"
    )
    args = parser.parse_args(argv)
    rendered = render(compile_cases())
    if args.check:
        current = _ARTIFACT_PATH.read_text(encoding="utf-8") if _ARTIFACT_PATH.exists() else ""
        if current != rendered:
            print(
                "✗ authority_resolver_golden_cases.json is stale — run "
                "`python services/curriculum-svc/scripts/build_authority_golden_cases.py`.",
                file=sys.stderr,
            )
            return 1
        print("✓ authority_resolver_golden_cases.json is up to date.")
        return 0
    _ARTIFACT_PATH.write_text(rendered, encoding="utf-8")
    print(f"✓ wrote {_ARTIFACT_PATH.relative_to(_REPO_ROOT)} — {len(CASES)} cases.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
