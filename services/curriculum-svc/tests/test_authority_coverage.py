"""CC-12 — coverage is DERIVED from the served catalogue, never declared.

The invariant these pin: a row in the authority graph means `registered`;
every higher state must be earned by real catalogue evidence, per
subject / grade / language / version, and `training_eligible` / `certified`
can only ever come from an explicit external provider.

Planted-defect checks: a draft pack does not ground content; a pack served
in Texas under CCSS is CCSS coverage and never TEKS coverage; deleting the
only pack drops the state back to `registered`; a tampered catalogue that
claims an unknown framework code contributes nothing.
"""

from __future__ import annotations

import copy
import json
from pathlib import Path

from curriculum_svc.authority_graph import COVERAGE_STATES, get_graph
from curriculum_svc.catalogue import get_catalogue, load_catalogue_from_dict
from curriculum_svc.coverage import (
    CoverageProviders,
    authority_coverage,
    coverage_cells,
    coverage_summary,
    highest_state,
    served_frameworks_by_jurisdiction,
)

_SNAPSHOT = (
    Path(__file__).resolve().parents[1] / "src" / "curriculum_svc" / "data" / "skill_graphs.json"
)


def _raw() -> dict:
    return json.loads(_SNAPSHOT.read_text(encoding="utf-8"))


# ── Ladder semantics ─────────────────────────────────────────────────


def test_the_ladder_is_ordered_and_highest_state_respects_it():
    assert (
        highest_state(["registered", "content_grounded", "reference_ingested"])
        == "content_grounded"
    )
    assert highest_state([]) == "registered"
    assert highest_state(["certified", "registered"]) == "certified"
    assert list(COVERAGE_STATES).index("training_eligible") > list(COVERAGE_STATES).index(
        "content_grounded"
    )


# ── Derived from the real catalogue ──────────────────────────────────


def test_registered_only_authorities_report_registered_and_no_content():
    cat = get_catalogue()
    for aid in (
        "sa-moe",
        "qa-moehe",
        "gb-sct-es",
        "de-by-stmuk",
        "ca-on-moe",
        "in-mh-msbshse",
        "us-tx-tea",
    ):
        cov = authority_coverage(cat, aid)
        assert cov["state"] == "registered", aid
        assert cov["contentServed"] is False and cov["certified"] is False
        assert cov["totals"] == {
            "referenceIngested": 0,
            "crosswalked": 0,
            "contentGrounded": 0,
            "trainingEligible": 0,
            "certified": 0,
        }
        assert cov["cells"] == []


def test_england_counts_match_the_catalogue_exactly():
    cat = get_catalogue()
    cov = authority_coverage(cat, "gb-eng-dfe")
    served_skill_ids = {
        sid
        for p in cat.list_packs(district_id="gb-england")
        if p.framework_code == "UK-NC"
        for sid in p.skill_ids
    }
    assert cov["state"] == "content_grounded"
    assert cov["totals"]["referenceIngested"] == len(served_skill_ids) == 5
    assert cov["totals"]["contentGrounded"] == 5
    by_subject = {}
    for cell in cov["cells"]:
        by_subject[cell["subject"]] = (
            by_subject.get(cell["subject"], 0) + cell["counts"]["referenceIngested"]
        )
    assert by_subject == {"math": 3, "ela": 2}
    assert all(cell["gradeBand"] == "K" for cell in cov["cells"])
    # Language is NOT claimed: the catalogue carries no content language.
    assert all(cell["language"] is None for cell in cov["cells"])
    # The sole edition is attributed, and says so.
    assert all(cell["authorityVersionId"] == "gb-eng-dfe:nc-2014" for cell in cov["cells"])
    assert all(cell["versionAttribution"] == "sole_edition" for cell in cov["cells"])


def test_narrowing_by_subject_grade_and_version_changes_the_counts():
    cat = get_catalogue()
    math_k = authority_coverage(cat, "gb-eng-dfe", subject="math", grade_bands=["K"])
    assert math_k["totals"]["referenceIngested"] == 3
    ela = authority_coverage(cat, "gb-eng-dfe", subject="ela")
    assert ela["totals"]["referenceIngested"] == 2
    none = authority_coverage(cat, "gb-eng-dfe", subject="science")
    assert none["state"] == "source_discovered" and none["totals"]["referenceIngested"] == 0
    wrong_version = authority_coverage(cat, "gb-eng-dfe", version_id="gb-eng-dfe:nc-2099")
    assert wrong_version["totals"]["referenceIngested"] == 0


def test_ccss_served_in_texas_is_ccss_coverage_not_teks_coverage():
    cat = get_catalogue()
    tea = authority_coverage(cat, "us-tx-tea")
    assert tea["state"] == "registered"
    served = {f["frameworkFamilyId"]: f for f in tea["frameworksServedInJurisdiction"]}
    assert "us-ccss" in served and served["us-ccss"]["isOwnFramework"] is False
    assert served["us-ccss"]["skills"] > 1000
    ccss = authority_coverage(cat, "us-ccss")
    assert ccss["state"] == "content_grounded"
    assert ccss["totals"]["referenceIngested"] >= 1129


def test_served_frameworks_are_bucketed_by_jurisdiction_prefix():
    cat = get_catalogue()
    served = served_frameworks_by_jurisdiction(cat)
    assert "us-ccss" in served[("US", "US-TX")]
    assert "us-ccss" in served[("US",)]
    assert served[("GB", "GB-ENG")] == {"gb-eng-nc": 5}
    assert served[("AE", "AE-DU")] == {"ae-moe-curriculum": 5}
    assert ("SA",) not in served


def test_summary_counts_per_country_type_and_state_are_derived():
    cat = get_catalogue()
    s = coverage_summary(cat)
    assert s["authorities"] == len(get_graph().authorities)
    assert sum(s["byCoverageState"].values()) == s["authorities"]
    grounded = {r["authorityId"] for r in s["perAuthority"] if r["state"] == "content_grounded"}
    assert grounded == {"us-ccss", "gb-eng-dfe", "ng-nerdc", "ae-moe", "aivo-platform"}
    assert s["byCoverageState"]["training_eligible"] == 0
    assert s["byCoverageState"]["certified"] == 0
    assert s["byCountry"]["SA"]["registered"] == 1
    assert s["byAuthorityType"]["state"]["registered"] == 57


# ── Planted defects: coverage cannot be claimed without evidence ─────


def test_a_draft_pack_ingests_references_but_grounds_nothing():
    raw = _raw()
    for p in raw["contentPacks"]:
        if p["frameworkCode"] == "UK-NC":
            p["lifecycleStatus"] = "draft"
    cat = load_catalogue_from_dict(raw)
    cov = authority_coverage(cat, "gb-eng-dfe")
    assert cov["totals"]["referenceIngested"] == 5
    assert cov["totals"]["contentGrounded"] == 0
    assert cov["state"] == "reference_ingested" and cov["contentServed"] is False


def test_removing_the_only_packs_drops_back_to_source_discovered_or_registered():
    raw = _raw()
    raw["contentPacks"] = [p for p in raw["contentPacks"] if p["frameworkCode"] != "NG-NERDC"]
    cat = load_catalogue_from_dict(raw)
    assert authority_coverage(cat, "ng-nerdc")["state"] == "source_discovered"
    raw["contentPacks"] = [p for p in raw["contentPacks"] if p["frameworkCode"] != "UAE-MOE"]
    cat = load_catalogue_from_dict(raw)
    assert authority_coverage(cat, "ae-moe")["state"] == "source_discovered"
    # An authority with neither sync source nor content is plain registered.
    assert authority_coverage(cat, "za-dbe")["state"] == "registered"


def test_a_pack_with_an_unknown_framework_code_contributes_nothing():
    raw = _raw()
    for p in raw["contentPacks"]:
        if p["frameworkCode"] == "UK-NC":
            p["frameworkCode"] = "UK-NC-TAMPERED"
    cat = load_catalogue_from_dict(raw)
    assert authority_coverage(cat, "gb-eng-dfe")["totals"]["referenceIngested"] == 0
    assert not [c for c in coverage_cells(cat) if c.authority_id == "gb-eng-dfe"]


def test_a_declared_edition_on_a_pack_is_attributed_as_declared():
    raw = _raw()
    for p in raw["contentPacks"]:
        if p["frameworkCode"] == "UK-NC":
            p["authorityVersionId"] = "gb-eng-dfe:nc-2014"
    cat = load_catalogue_from_dict(raw)
    cells = [c for c in coverage_cells(cat) if c.authority_id == "gb-eng-dfe"]
    assert cells and all(c.version_attribution == "declared" for c in cells)


def test_a_pack_declaring_a_bogus_edition_falls_back_to_the_sole_edition_never_the_bogus_one():
    raw = _raw()
    for p in raw["contentPacks"]:
        if p["frameworkCode"] == "UK-NC":
            p["authorityVersionId"] = "gb-eng-dfe:nc-2099"
    cat = load_catalogue_from_dict(raw)
    cells = [c for c in coverage_cells(cat) if c.authority_id == "gb-eng-dfe"]
    assert cells and all(c.version_id == "gb-eng-dfe:nc-2014" for c in cells)
    assert all(c.version_attribution == "sole_edition" for c in cells)


def test_training_eligible_and_certified_only_come_from_explicit_providers():
    cat = get_catalogue()
    assert authority_coverage(cat, "us-ccss")["trainingEligible"] is False
    providers = CoverageProviders(
        training_eligible=lambda aid, vid, subject, band, lang: 1 if aid == "us-ccss" else 0,
        certified_authorities=frozenset({"gb-eng-dfe"}),
    )
    ccss = authority_coverage(cat, "us-ccss", providers=providers)
    assert ccss["state"] == "training_eligible" and ccss["trainingEligible"] is True
    eng = authority_coverage(cat, "gb-eng-dfe", providers=providers)
    assert eng["state"] == "certified" and eng["certified"] is True
    # Certification without content is not certification of anything.
    sa = authority_coverage(
        cat, "sa-moe", providers=CoverageProviders(certified_authorities=frozenset({"sa-moe"}))
    )
    assert sa["state"] == "registered"


def test_coverage_is_recomputed_when_the_catalogue_changes():
    raw = _raw()
    before = authority_coverage(load_catalogue_from_dict(copy.deepcopy(raw)), "ng-nerdc")
    raw["skills"].append(
        {
            "id": "ng-nerdc.math.p3.extra",
            "subject": "math",
            "gradeBand": "Primary-3",
            "normalizedGradeBands": ["3"],
            "label": "extra",
            "summary": "",
            "prerequisites": [],
        }
    )
    for p in raw["contentPacks"]:
        if p["id"] == "ng-lagos-p3-math-2026":
            p["skillIds"].append("ng-nerdc.math.p3.extra")
    after = authority_coverage(load_catalogue_from_dict(raw), "ng-nerdc")
    assert after["totals"]["referenceIngested"] == before["totals"]["referenceIngested"] + 1
    assert after["derivedFrom"]["graphVersion"] == before["derivedFrom"]["graphVersion"]
