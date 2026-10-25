"""CC-12 — deterministic authority resolution: exact pins or explicit unresolved.

Covers, against the bundled graph + catalogue:

* the shared golden cases (hand-written expectations + byte-identical
  committed responses, so the TypeScript contract test validates the SAME
  output);
* precedence school > district > parent/homeschool selection > jurisdiction
  default, conflicts failing closed, homeschool never inheriting;
* a version transition with a PINNED learner (synthetic graph): a new
  edition becomes current, the pinned learner keeps the old one, and the old
  row is unchanged;
* every mapped grade scheme pins a grade, every unmapped one refuses to;
* the never-infer rule: no ZIP, region or country produces an authority
  without graph evidence.
"""

from __future__ import annotations

import json
import subprocess
import sys
from datetime import date
from pathlib import Path

import pytest

from curriculum_svc.authority_graph import get_graph, parse_graph
from curriculum_svc.authority_resolver import (
    EVIDENCE_KINDS,
    UNRESOLVED_REASONS,
    AuthorityResolver,
    ResolveRequest,
)
from curriculum_svc.catalogue import get_catalogue, load_catalogue_from_dict, parse_authority_pin
from curriculum_svc.coverage import authority_coverage
from curriculum_svc.grade_schemes import get_scheme, is_scheme_mapped
from curriculum_svc.jurisdiction import AuthorityPin

_REPO_ROOT = Path(__file__).resolve().parents[3]
_SERVICE = _REPO_ROOT / "services" / "curriculum-svc"
_GOLDEN = _SERVICE / "src" / "curriculum_svc" / "data" / "authority_resolver_golden_cases.json"
sys.path.insert(0, str(_SERVICE / "scripts"))
import build_authority_golden_cases as golden  # noqa: E402

TODAY = date(2026, 9, 1)


def _resolver(pins: list[AuthorityPin] = (), catalogue=None) -> AuthorityResolver:
    cat = catalogue if catalogue is not None else get_catalogue()
    graph = get_graph()
    return AuthorityResolver(
        graph=graph,
        catalogue=cat,
        pins=pins,
        coverage_fn=lambda aid, **kw: authority_coverage(cat, aid, graph, **kw),
        today=TODAY,
    )


# ── Golden cases (shared with the TypeScript contract suite) ─────────

_GOLDEN_DOC = json.loads(_GOLDEN.read_text(encoding="utf-8"))


@pytest.mark.parametrize("case", _GOLDEN_DOC["cases"], ids=lambda c: c["id"])
def test_golden_case_meets_its_hand_written_expectations(case):
    response = golden.run_case(case)
    assert golden.check_expectations(case, response) == []
    # The committed response is what the TS suite validated — it must be the
    # live output, byte for byte.
    assert response == case["response"], (
        "committed golden response drifted — run scripts/build_authority_golden_cases.py"
    )


def test_golden_file_is_in_sync_with_the_graph_and_catalogue():
    assert _GOLDEN_DOC["graphVersion"] == get_graph().graph_version
    assert _GOLDEN_DOC["curriculumVersion"] == get_catalogue().curriculum_version
    result = subprocess.run(
        [sys.executable, "scripts/build_authority_golden_cases.py", "--check"],
        cwd=_SERVICE,
        capture_output=True,
        text=True,
        check=False,
    )
    assert result.returncode == 0, result.stderr


def test_golden_cases_cover_every_unresolved_reason_that_the_bundled_graph_can_produce():
    reasons = {c["response"].get("reason") for c in _GOLDEN_DOC["cases"]} - {None}
    # edition_ambiguous needs a defective table (synthetic graph below);
    # district_multiple_frameworks needs a two-family district (below).
    expected = set(UNRESOLVED_REASONS) - {"edition_ambiguous", "district_multiple_frameworks"}
    assert expected <= reasons, sorted(expected - reasons)


def test_golden_cases_cover_every_evidence_kind():
    kinds = {c["response"].get("evidence") for c in _GOLDEN_DOC["cases"]} - {None}
    assert set(EVIDENCE_KINDS) == kinds


# ── Never infer ───────────────────────────────────────────────────────


def test_nothing_is_inferred_from_a_zip_without_a_district_mapping():
    # BX10: ZIPs resolve through the NCES directory. 55003 lies wholly in
    # Stillwater Area (2738190), which has no catalogue scope — so the ZIP is
    # unmapped and the state is still never inferred from it.
    out = _resolver().resolve(ResolveRequest(country="US", postal_code="55003"))
    assert out["status"] == "unresolved"
    assert out["reason"] == "postal_code_not_mapped"
    assert out["candidates"] == []
    assert "2738190" in out["message"]
    assert "us-mn-mde" not in json.dumps(out)
    # 55117 spans Roseville (52%, unscoped), Saint Paul (47%) and White Bear
    # Lake: the hand list once claimed it for Saint Paul, the dominant-LEA
    # rule then called it unmapped; both were picks. Now nothing is picked.
    split = _resolver().resolve(ResolveRequest(country="US", postal_code="55117"))
    assert split["reason"] == "selection_required" and split["selectionRequired"] is True
    assert split["resolvedJurisdiction"]["districtId"] is None
    assert "us-mn-mde" not in json.dumps(split)
    # A ZIP absent from the NCES overlaps entirely is unmapped too.
    miss = _resolver().resolve(ResolveRequest(country="US", postal_code="00000"))
    assert miss["reason"] == "postal_code_not_mapped"
    assert "us-ca-cde" not in json.dumps(miss)


def test_a_bare_zip_is_a_us_lookup_but_still_only_names_a_district():
    out = _resolver().resolve(ResolveRequest(postal_code="55104"))
    assert out["status"] == "resolved"
    assert out["districtId"] == "mn-stpaul-public-schools"
    assert out["evidence"] == "district_catalogue"


def test_country_with_subnational_authorities_never_resolves_alone():
    for country in ("US", "GB", "CA", "CA_INT", "AU", "DE", "IN", "AE"):
        out = _resolver().resolve(ResolveRequest(country=country))
        assert out["status"] == "unresolved", country
        assert out["selectionRequired"] is True
        assert out["candidates"], country


def test_every_resolved_result_carries_all_four_pins():
    r = _resolver()
    for req in (
        ResolveRequest(country="NG", region="Lagos", grade_band="Primary 3"),
        ResolveRequest(country="GB", region="England", grade_band="Year 2"),
        ResolveRequest(country="US", postal_code="98405", grade_band="K"),
        ResolveRequest(country="SA", language="ar-SA"),
    ):
        out = r.resolve(req)
        assert out["status"] == "resolved", req
        assert out["authorityId"] and out["authorityVersionId"]
        assert out["language"] and out["language"] in out["availableLanguages"]
        assert "languageDefaulted" not in out
        assert out["gradeScheme"]["schemeId"]
        if req.grade_band:
            assert out["gradePin"]["normalizedBands"]


def test_a_multilingual_edition_without_a_requested_language_is_never_defaulted():
    # ar-SA / en-SA: list order is not evidence of the learner's language of
    # instruction, so the answer is an explicit selection, not the first entry.
    out = _resolver().resolve(ResolveRequest(country="SA"))
    assert out["status"] == "unresolved"
    assert out["reason"] == "language_selection_required"
    assert out["selectionRequired"] is True
    assert out["availableLanguages"] == ["ar-SA", "en-SA"]
    assert [c["authorityId"] for c in out["candidates"]] == ["sa-moe"]
    assert "authorityVersionId" not in out and "language" not in out
    # Selecting either published language pins it exactly.
    for lang in ("ar-SA", "en-SA"):
        pinned = _resolver().resolve(ResolveRequest(country="SA", language=lang))
        assert pinned["status"] == "resolved" and pinned["language"] == lang
    # A language the edition is not published in stays unavailable.
    bad = _resolver().resolve(ResolveRequest(country="SA", language="fr-FR"))
    assert bad["reason"] == "language_unavailable" and bad["availableLanguages"] == [
        "ar-SA",
        "en-SA",
    ]
    # A single-language edition pins without a request.
    ng = _resolver().resolve(ResolveRequest(country="NG"))
    assert ng["status"] == "resolved" and ng["language"] == "en-NG"


def test_two_effective_pins_for_one_authority_with_different_editions_fail_closed():
    pins = [
        _pin(
            "district",
            "tx-houston-isd",
            "us-ccss",
            authorityVersionId="us-ccss:2010",
            effectiveFrom="2020-08-01",
        ),
        _pin("district", "tx-houston-isd", "us-ccss"),
    ]
    out = _resolver(pins).resolve(ResolveRequest(country="US", district_id="tx-houston-isd"))
    assert out["status"] == "unresolved" and out["reason"] == "conflicting_assignment"
    assert "different editions" in out["message"]
    # Closing the older pin removes the ambiguity: one effective pin remains.
    pins[1] = _pin(
        "district",
        "tx-houston-isd",
        "us-ccss",
        effectiveFrom="2015-08-01",
        effectiveTo="2020-08-01",
    )
    out = _resolver(pins).resolve(ResolveRequest(country="US", district_id="tx-houston-isd"))
    assert out["status"] == "resolved" and out["authorityVersionId"] == "us-ccss:2010"


def test_a_national_default_attaches_the_only_district_and_detaches_on_a_second():
    # NG: the authority is the national default either way; the single
    # Lagos district is attached as content scope because it serves NERDC
    # content and nothing else could change the answer.
    out = _resolver().resolve(ResolveRequest(country="NG"))
    assert out["evidence"] == "national_default" and out["districtId"] == "ng-lagos-state"
    raw = json.loads(
        (_SERVICE / "src" / "curriculum_svc" / "data" / "skill_graphs.json").read_text("utf-8")
    )
    raw["districts"].append(
        {"id": "ng-kano-state", "name": "Kano", "country": "NG", "region": "Kano", "zipCodes": []}
    )
    cat = load_catalogue_from_dict(raw)
    out = _resolver(catalogue=cat).resolve(ResolveRequest(country="NG"))
    assert out["status"] == "resolved" and out["authorityId"] == "ng-nerdc"
    assert out["districtId"] is None, "two districts: none is guessed"
    # Naming the region again attaches exactly that district.
    out = _resolver(catalogue=cat).resolve(ResolveRequest(country="NG", region="Lagos"))
    assert out["districtId"] == "ng-lagos-state"


# ── Precedence and conflicts ─────────────────────────────────────────


def _pin(scope_type: str, scope_id: str, authority_id: str, **kw) -> AuthorityPin:
    return parse_authority_pin(
        {"scopeType": scope_type, "scopeId": scope_id, "authorityId": authority_id, **kw}
    )


def test_school_pin_beats_district_beats_selection_beats_default():
    pins = [
        _pin("school", "s1", "us-tx-tea"),
        _pin("district", "mn-stpaul-public-schools", "us-mn-mde"),
    ]
    r = _resolver(pins)
    base = ResolveRequest(country="US", postal_code="55104", authority_id="us-ccss")
    out = r.resolve(ResolveRequest(**{**base.__dict__, "school_id": "s1"}))
    assert out["authorityId"] == "us-tx-tea" and out["evidence"] == "school_pin"
    tiers = [o["tier"] for o in out["overridden"]]
    assert tiers == ["district_pin", "parent_selection", "jurisdiction_default"]

    out = r.resolve(base)
    assert out["authorityId"] == "us-mn-mde" and out["evidence"] == "district_pin"

    out = _resolver().resolve(base)
    assert out["authorityId"] == "us-ccss" and out["evidence"] == "district_catalogue"

    out = _resolver().resolve(
        ResolveRequest(country="US", subdivision="US-MN", authority_id="us-ccss")
    )
    assert out["authorityId"] == "us-ccss" and out["evidence"] == "parent_selection"
    assert [o["tier"] for o in out["overridden"]] == ["jurisdiction_default"]

    out = _resolver().resolve(ResolveRequest(country="US", subdivision="US-MN"))
    assert out["authorityId"] == "us-mn-mde" and out["evidence"] == "jurisdiction_default"


def test_cross_country_evidence_fails_closed_instead_of_picking_a_winner():
    pins = [_pin("school", "s-abroad", "gb-eng-dfe")]
    out = _resolver(pins).resolve(
        ResolveRequest(country="US", postal_code="55104", school_id="s-abroad")
    )
    assert out["status"] == "unresolved" and out["reason"] == "conflicting_assignment"
    assert {c["authorityId"] for c in out["candidates"]} == {"gb-eng-dfe", "us-ccss"}


def test_an_international_publisher_never_conflicts_with_a_country():
    pins = [_pin("school", "ib-school", "ibo")]
    out = _resolver(pins).resolve(
        ResolveRequest(country="US", postal_code="55104", school_id="ib-school", language="en")
    )
    assert out["status"] == "resolved" and out["authorityId"] == "ibo"


def test_homeschool_never_inherits_school_or_district_pins():
    pins = [
        _pin("school", "s1", "us-tx-tea"),
        _pin("district", "mn-stpaul-public-schools", "us-mn-mde"),
    ]
    out = _resolver(pins).resolve(
        ResolveRequest(
            country="US", postal_code="55104", school_id="s1", schooling_mode="homeschool"
        )
    )
    assert out["status"] == "unresolved" and out["reason"] == "homeschool_selection_required"
    assert {"us-mn-mde", "us-ccss", "ibo"} <= {c["authorityId"] for c in out["candidates"]}
    # With a learner pin the homeschool learner resolves through it — and the
    # ignored school/district tiers are reported, not silently dropped.
    pins.append(_pin("learner_homeschool", "L1", "us-ccss"))
    out = _resolver(pins).resolve(
        ResolveRequest(
            country="US",
            postal_code="55104",
            school_id="s1",
            learner_id="L1",
            schooling_mode="homeschool",
        )
    )
    assert out["status"] == "resolved" and out["evidence"] == "learner_pin"
    assert {o["tier"] for o in out["overridden"]} == {"school_pin", "district_pin"}


def test_unknown_schooling_mode_is_rejected():
    out = _resolver().resolve(ResolveRequest(country="NG", schooling_mode="boarding"))
    assert out["status"] == "unresolved"


def test_a_district_serving_two_framework_families_is_ambiguous():
    raw = json.loads(
        (_SERVICE / "src" / "curriculum_svc" / "data" / "skill_graphs.json").read_text("utf-8")
    )
    raw["contentPacks"].append(
        {
            "id": "gb-england-us-import",
            "title": "imported",
            "subject": "math",
            "gradeBand": "Year-1",
            "districtIds": ["gb-england"],
            "skillIds": ["ccss.math.k.cc.a.1"],
            "frameworkCode": "US-CCSS",
            "scope": "district",
        }
    )
    cat = load_catalogue_from_dict(raw)
    out = _resolver(catalogue=cat).resolve(ResolveRequest(country="GB", district_id="gb-england"))
    assert out["status"] == "unresolved" and out["reason"] == "district_multiple_frameworks"
    assert {c["authorityId"] for c in out["candidates"]} == {"gb-eng-dfe", "us-ccss"}


def test_a_national_default_never_attaches_a_district_under_a_subdivision_with_its_own_default():
    raw = _transition_graph(False)
    raw["subdivisions"] = [
        {
            "code": "XX-A",
            "country": "XX",
            "name": "Alpha",
            "aliases": ["A"],
            "defaultAuthorityId": "xx-a-board",
        }
    ]
    raw["authorities"].append(
        {
            **raw["authorities"][0],
            "authorityId": "xx-a-board",
            "displayName": "Alpha board",
            "authorityType": "board",
            "jurisdictionPath": ["XX", "XX-A"],
            "frameworkFamilyId": "xx-a-fam",
            "frameworkFamilyName": "Alpha",
            "legacyFrameworkCode": None,
            "editions": [{**raw["authorities"][0]["editions"][0], "versionId": "xx-a-board:2014"}],
        }
    )
    raw["frameworkFamilies"].append(
        {
            "familyId": "xx-a-fam",
            "displayName": "Alpha",
            "legacyFrameworkCode": None,
            "ownerAuthorityId": "xx-a-board",
        }
    )
    graph = parse_graph(raw)
    cat = load_catalogue_from_dict(
        {
            "schemaVersion": 2,
            "districts": [
                {"id": "xx-a-d", "name": "D", "country": "XX", "region": "Alpha", "zipCodes": []}
            ],
            "skills": [],
            "contentPacks": [],
        }
    )
    r = AuthorityResolver(graph=graph, catalogue=cat, today=TODAY)
    out = r.resolve(ResolveRequest(country="XX"))
    assert out["status"] == "resolved" and out["authorityId"] == "xx-moe"
    assert out["districtId"] is None, "Alpha's district belongs to Alpha's board, not the MoE"
    out = r.resolve(ResolveRequest(country="XX", region="Alpha"))
    assert out["authorityId"] == "xx-a-board" and out["districtId"] == "xx-a-d"


# ── Version transition with a pinned learner ─────────────────────────


def _transition_graph(with_successor: bool) -> dict:
    edition_2014 = {
        "versionId": "xx-moe:2014",
        "edition": "2014",
        "effectiveFrom": "2014-09-01",
        "effectiveTo": "2027-09-01" if with_successor else None,
        "supersedesVersionId": None,
        "languages": ["en"],
        "gradeSchemeId": "US-K12",
        "sourceCardIds": [],
        "evidence": "test",
    }
    editions = [edition_2014]
    if with_successor:
        editions.append(
            {
                **edition_2014,
                "versionId": "xx-moe:2027",
                "edition": "2027",
                "effectiveFrom": "2027-09-01",
                "effectiveTo": None,
                "supersedesVersionId": "xx-moe:2014",
            }
        )
    return {
        "schemaVersion": 1,
        "graphVersion": "cag-transition",
        "generatedAt": "2026-01-01T00:00:00Z",
        "countries": [{"code": "XX", "name": "Testland", "defaultAuthorityId": "xx-moe"}],
        "subdivisions": [],
        "frameworkFamilies": [
            {
                "familyId": "xx-nc",
                "displayName": "NC",
                "legacyFrameworkCode": "XX-NC",
                "ownerAuthorityId": "xx-moe",
            }
        ],
        "authorities": [
            {
                "authorityId": "xx-moe",
                "displayName": "Testland MoE",
                "authorityType": "national",
                "jurisdictionPath": ["XX"],
                "parentAuthorityId": None,
                "frameworkFamilyId": "xx-nc",
                "frameworkFamilyName": "NC",
                "legacyFrameworkCode": "XX-NC",
                "languages": ["en"],
                "gradeSchemeId": "US-K12",
                "editions": editions,
                "syncSourceIds": [],
                "notes": "",
                "selectable": True,
            }
        ],
        "aliases": [],
        "unmappedGradeSchemeIds": [],
    }


def test_new_edition_becomes_current_while_the_pinned_learner_keeps_the_old_one():
    before = parse_graph(_transition_graph(False))
    after = parse_graph(_transition_graph(True))
    learner_pin = _pin("learner_homeschool", "L-pinned", "xx-moe", authorityVersionId="xx-moe:2014")

    # Before the transition: the default resolves to 2014.
    r0 = AuthorityResolver(graph=before, pins=[learner_pin], today=date(2026, 9, 1))
    assert r0.resolve(ResolveRequest(country="XX"))["authorityVersionId"] == "xx-moe:2014"

    # After the transition, as of 2028: the default is the NEW edition …
    r1 = AuthorityResolver(graph=after, pins=[learner_pin], today=date(2028, 1, 1))
    current = r1.resolve(ResolveRequest(country="XX"))
    assert current["authorityVersionId"] == "xx-moe:2027"
    assert current["editionSupersededByVersionId"] is None

    # … but the pinned learner still gets exactly the OLD edition, whose
    # stored record digest is unchanged by the successor's arrival.
    pinned = r1.resolve(
        ResolveRequest(country="XX", learner_id="L-pinned", schooling_mode="homeschool")
    )
    assert pinned["status"] == "resolved"
    assert pinned["authorityVersionId"] == "xx-moe:2014"
    assert pinned["editionSupersededByVersionId"] == "xx-moe:2027"
    assert pinned["evidence"] == "learner_pin"
    # A historical resolution by explicit version id is equally exact.
    hist = r1.resolve(ResolveRequest(authority_version_id="xx-moe:2014"))
    assert hist["authorityVersionId"] == "xx-moe:2014" and hist["evidence"] == "pinned_version"
    # A resolution as-of a date inside the old window reproduces the old answer.
    assert (
        r1.resolve(ResolveRequest(country="XX", as_of=date(2026, 9, 1)))["authorityVersionId"]
        == "xx-moe:2014"
    )


def test_an_ambiguous_edition_table_is_reported_not_guessed():
    raw = _transition_graph(False)
    raw["authorities"][0]["editions"][0]["effectiveFrom"] = None
    raw["authorities"][0]["editions"].append(
        {**raw["authorities"][0]["editions"][0], "versionId": "xx-moe:dup", "edition": "dup"}
    )
    r = AuthorityResolver(graph=parse_graph(raw), today=TODAY)
    out = r.resolve(ResolveRequest(country="XX"))
    assert out["status"] == "unresolved" and out["reason"] == "edition_ambiguous"


# ── Grade schemes: every mapped scheme pins, every unmapped one refuses ─


def _sample_authority_per_scheme() -> list[tuple[str, str]]:
    g = get_graph()
    seen: dict[str, str] = {}
    for a in sorted(g.authorities.values(), key=lambda a: a.authority_id):
        if a.grade_scheme_id and a.selectable and a.grade_scheme_id not in seen:
            seen[a.grade_scheme_id] = a.authority_id
    return sorted(seen.items())


@pytest.mark.parametrize(("scheme_id", "authority_id"), _sample_authority_per_scheme())
def test_grade_pin_per_scheme(scheme_id: str, authority_id: str):
    g = get_graph()
    a = g.authority(authority_id)
    country = a.country or "AE"
    # The language is REQUESTED explicitly (a multilingual edition never
    # defaults one); this test is about the grade pin.
    req = ResolveRequest(
        country=country, authority_id=authority_id, grade_band="3", language=a.languages[0]
    )
    out = _resolver().resolve(req)
    if is_scheme_mapped(scheme_id):
        assert out["status"] == "resolved", out
        # The AIVO ladder resolves inside every mapped scheme (GL-A4-3).
        assert out["gradePin"]["normalizedBands"] == ["3"]
        assert out["gradeScheme"] == {"schemeId": scheme_id, "mapped": True}
        native = get_scheme(scheme_id).entries[2].label
        out2 = _resolver().resolve(ResolveRequest(**{**req.__dict__, "grade_band": native}))
        assert out2["status"] == "resolved" and out2["gradePin"]["nativeLabel"] == native
    else:
        assert out["status"] == "unresolved" and out["reason"] == "grade_scheme_unmapped"
        # Without a grade the authority still pins, and says the scheme is unmapped.
        out3 = _resolver().resolve(ResolveRequest(**{**req.__dict__, "grade_band": None}))
        assert out3["status"] == "resolved"
        assert out3["gradeScheme"] == {"schemeId": scheme_id, "mapped": False}


def test_an_unrecognised_label_under_a_mapped_scheme_is_explicit():
    out = _resolver().resolve(ResolveRequest(country="GB", region="England", grade_band="Klasse 3"))
    assert out["status"] == "unresolved" and out["reason"] == "grade_band_unrecognized"


def test_the_same_label_pins_differently_per_jurisdiction():
    eng = _resolver().resolve(ResolveRequest(country="GB", region="England", grade_band="Year 1"))
    aus = _resolver().resolve(
        ResolveRequest(country="AU", subdivision="AU-NSW", grade_band="Year 1")
    )
    assert eng["gradePin"]["normalizedBands"] == ["K"]
    assert aus["gradePin"]["normalizedBands"] == ["1"]
