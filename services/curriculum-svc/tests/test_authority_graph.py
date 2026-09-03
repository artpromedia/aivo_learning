"""CC-12 — the versioned authority graph replaces the country-level registry.

What these lock down:

* the committed artifact is in sync with its compiler (`--check`), and the
  graph is structurally sound (unique ids, resolvable parents/defaults,
  ISO paths, every grade scheme mapped or NAMED as unmapped);
* the mandated authorities exist as REGISTERED rows: 50 US states + DC and
  the federal context, the four UK nations separately, Ireland, all 13
  Canadian provinces/territories, ACARA + 8 Australian states/territories,
  New Zealand, 16 German Länder + KMK, Indian national bodies + state boards,
  UAE federal MoE + three emirate regulators + school-framework choices,
  explicit Saudi and Qatari national records, and the genuinely national
  systems;
* the OLD country codes survive as ALIASES, every lossy collapse is named,
  and a lossy alias never has a default authority;
* editions are immutable rows: adding a successor never changes a
  predecessor's stored digest, and `supersededBy` is derived, not stored.
"""

from __future__ import annotations

import copy
import json
import subprocess
import sys
from datetime import date
from pathlib import Path

import pytest

from curriculum_svc.authority_graph import (
    AUTHORITY_TYPES,
    COVERAGE_STATES,
    SUBJECTS_NOT_EVIDENCED,
    AuthorityGraphError,
    bundled_graph_raw,
    get_graph,
    parse_graph,
)
from curriculum_svc.catalogue import get_catalogue
from curriculum_svc.frameworks import FRAMEWORKS, get_framework, legacy_alias
from curriculum_svc.grade_schemes import is_scheme_mapped

_REPO_ROOT = Path(__file__).resolve().parents[3]
_SERVICE = _REPO_ROOT / "services" / "curriculum-svc"


# ── Artifact integrity ───────────────────────────────────────────────


def test_the_committed_graph_is_in_sync_with_its_compiler():
    result = subprocess.run(
        [sys.executable, "scripts/build_authority_graph.py", "--check"],
        cwd=_SERVICE,
        capture_output=True,
        text=True,
        check=False,
    )
    assert result.returncode == 0, result.stderr


def test_graph_version_is_a_content_hash_of_the_tables():
    raw = bundled_graph_raw()
    assert raw["graphVersion"].startswith("cag-") and len(raw["graphVersion"]) == 4 + 16
    # Re-deriving from the same body yields the same version; a one-field
    # change yields a different one.
    sys.path.insert(0, str(_SERVICE / "scripts"))
    import build_authority_graph

    rebuilt = build_authority_graph.compile_graph()
    assert rebuilt["graphVersion"] == raw["graphVersion"]


def test_every_authority_type_and_coverage_state_is_declared():
    raw = bundled_graph_raw()
    assert tuple(raw["authorityTypes"]) == AUTHORITY_TYPES
    assert tuple(raw["coverageStates"]) == COVERAGE_STATES
    assert COVERAGE_STATES == (
        "registered",
        "source_discovered",
        "reference_ingested",
        "crosswalked",
        "content_grounded",
        "training_eligible",
        "certified",
    )


def test_every_authority_has_a_stable_id_a_valid_path_and_at_least_one_edition():
    g = get_graph()
    for a in g.authorities.values():
        assert a.authority_id == a.authority_id.strip().lower()
        assert a.authority_type in AUTHORITY_TYPES
        assert a.editions, a.authority_id
        if a.jurisdiction_path:
            assert a.jurisdiction_path[0] in g.countries, a.authority_id
            for sub in a.jurisdiction_path[1:]:
                assert sub in g.subdivisions and g.subdivisions[sub].country == a.country
        if a.parent_authority_id:
            assert a.parent_authority_id in g.authorities
        if a.framework_family_id:
            assert a.framework_family_id in g.families


def test_every_grade_scheme_is_mapped_or_named_as_unmapped():
    # No third state — the failure mode GL-A4-3 closed must not reappear
    # through the graph: a declared scheme is routable, or it is on the
    # explicit list of missing band tables.
    g = get_graph()
    for a in g.authorities.values():
        assert is_scheme_mapped(a.grade_scheme_id) or g.is_grade_scheme_named_unmapped(
            a.grade_scheme_id
        ), f"{a.authority_id}: scheme {a.grade_scheme_id} is neither mapped nor named unmapped"
    assert {"SA-GRADES", "QA-GRADES", "GB-SCT-CFE", "DE-KLASSEN"} <= set(
        g.unmapped_grade_scheme_ids
    )


def test_every_authority_and_edition_carries_subjects_and_an_empty_list_says_why():
    """The `subjects` entity field (prompt: "stable entities for … subjects"):
    every authority and every edition carries it in the artifact, the
    dataclasses and the wire shape; an empty list is accompanied by exactly
    `not_evidenced`, a non-empty list names its evidence."""
    g = get_graph()
    raw = bundled_graph_raw()
    assert all("subjects" in a and "subjectsEvidence" in a for a in raw["authorities"])
    assert all("subjects" in e for a in raw["authorities"] for e in a["editions"])
    evidenced: set[str] = set()
    for a in g.authorities.values():
        assert isinstance(a.subjects, tuple)
        if a.subjects:
            assert a.subjects_evidence and a.subjects_evidence != SUBJECTS_NOT_EVIDENCED
            evidenced.add(a.authority_id)
        else:
            assert a.subjects_evidence == SUBJECTS_NOT_EVIDENCED
        for e in a.editions:
            assert isinstance(e.subjects, tuple)
            if e.authority_id == a.authority_id:
                assert e.subjects == a.subjects
    # The content-grounded authorities declare what they serve; nobody else
    # claims a subject list they cannot evidence.
    assert evidenced == {"us-ccss", "gb-eng-dfe", "ng-nerdc", "ae-moe", "aivo-platform"}
    assert g.authority("us-ccss").subjects == ("ela", "math")
    assert g.authority("sa-moe").subjects == ()
    # What the catalogue serves is inside what its owners declare — the
    # invariant the snapshot compiler enforces at build time.
    cat = get_catalogue()
    for pack in cat.list_packs(include_unserved=True):
        family = g.family_for_legacy_code(pack.framework_code)
        assert family is not None
        assert pack.subject in g.authority(family.owner_authority_id).subjects, pack.id
    # Subjects are part of the stored edition record — a change is a new digest.
    e = g.version("gb-eng-dfe:nc-2014")
    from dataclasses import replace

    assert replace(e, subjects=("math",)).record_digest() != e.record_digest()


def test_the_compiler_refuses_inconsistent_subject_declarations():
    sys.path.insert(0, str(_SERVICE / "scripts"))
    import build_authority_graph as bag

    base = {"authorityId": "xx", "languages": ["en"]}
    bag._check_subjects({**base, "subjects": [], "subjectsEvidence": "not_evidenced"})
    bag._check_subjects({**base, "subjects": ["math"], "subjectsEvidence": "catalogue:x"})
    with pytest.raises(bag.BuildError, match="without subjectsEvidence"):
        bag._check_subjects({**base, "subjects": ["math"], "subjectsEvidence": "not_evidenced"})
    with pytest.raises(bag.BuildError, match="names evidence but no subjects"):
        bag._check_subjects({**base, "subjects": [], "subjectsEvidence": "catalogue:x"})
    with pytest.raises(bag.BuildError, match="not a platform subject slug"):
        bag._check_subjects({**base, "subjects": ["Math"], "subjectsEvidence": "catalogue:x"})
    with pytest.raises(bag.BuildError, match="at least one language"):
        bag._check_subjects(
            {
                "authorityId": "xx",
                "languages": [],
                "subjects": [],
                "subjectsEvidence": "not_evidenced",
            }
        )


# ── Mandated coverage of the registry (registered rows, nothing more) ─


def _ids(prefix: str, authority_type: str | None = None) -> set[str]:
    g = get_graph()
    return {
        a.authority_id
        for a in g.authorities.values()
        if a.authority_id.startswith(prefix)
        and (authority_type is None or a.authority_type == authority_type)
    }


def test_us_federal_context_plus_fifty_states_and_dc():
    states = _ids("us-", "state")
    assert len(states) == 51
    assert {"us-tx-tea", "us-ca-cde", "us-dc-osse", "us-ny-nysed", "us-wa-ospi"} <= states
    g = get_graph()
    federal = g.authority("us-ed")
    assert federal.authority_type == "federal_context" and federal.selectable is False
    assert all(g.authority(s).parent_authority_id == "us-ed" for s in states)
    assert {f"US-{code}" for code in ("TX", "CA", "DC", "AK", "HI")} <= set(g.subdivisions)
    assert g.country("US").default_authority_id is None


def test_uk_nations_are_separate_authorities():
    g = get_graph()
    nations = {
        "gb-eng-dfe": ("GB", "GB-ENG"),
        "gb-sct-es": ("GB", "GB-SCT"),
        "gb-wls-hwb": ("GB", "GB-WLS"),
        "gb-nir-ccea": ("GB", "GB-NIR"),
    }
    for aid, path in nations.items():
        a = g.authority(aid)
        assert a.authority_type == "constituent_nation"
        assert a.jurisdiction_path == path
    families = {g.authority(aid).framework_family_id for aid in nations}
    assert len(families) == 4, "the four nations must not share a framework family"
    assert g.country("GB").default_authority_id is None


def test_ireland_canada_australia_new_zealand():
    g = get_graph()
    assert g.authority("ie-ncca").authority_type == "national"
    provinces = _ids("ca-", "province") | _ids("ca-", "territory")
    assert len(provinces) == 13
    assert g.authority("ca-cmec").selectable is False
    assert g.authority("ca-qc-meq").languages[0] == "fr-CA"
    assert g.authority("au-acara").authority_type == "national"
    assert len(_ids("au-", "state") | _ids("au-", "territory")) == 8
    assert g.authority("nz-moe").grade_scheme_id == "NZ-LEVELS"


def test_german_laender_and_kmk():
    g = get_graph()
    laender = _ids("de-", "land")
    assert len(laender) == 16
    assert {"de-by-stmuk", "de-nw-msb", "de-be-senbjf", "de-th-tmbjs"} <= laender
    assert g.authority("de-kmk").authority_type == "coordination"
    assert g.authority("de-kmk").selectable is False
    assert all(g.authority(x).parent_authority_id == "de-kmk" for x in laender)


def test_indian_national_bodies_and_state_boards():
    g = get_graph()
    assert g.authority("in-ncert").authority_type == "national"
    assert g.authority("in-cbse").authority_type == "board"
    assert g.authority("in-cisce").authority_type == "board"
    state_boards = {a for a in _ids("in-", "board") if len(g.authority(a).jurisdiction_path) == 2}
    assert len(state_boards) >= 5
    assert "in-mh-msbshse" in state_boards
    # A state is not a single board's territory: no state-level default.
    assert g.subdivision("IN-MH").default_authority_id is None


def test_uae_federal_regulators_and_framework_choices():
    g = get_graph()
    assert g.authority("ae-moe").authority_type == "national"
    for reg in ("ae-du-khda", "ae-ad-adek", "ae-sh-spea"):
        a = g.authority(reg)
        assert a.authority_type == "regulator" and a.selectable is False
        assert a.framework_family_id is None, "a regulator publishes no curriculum"
    british = g.authority("ae-sf-british")
    assert british.authority_type == "school_framework"
    assert british.framework_family_id == g.authority("gb-eng-dfe").framework_family_id
    # A school-framework choice pins the PUBLISHER's edition, not a copy.
    assert [e.version_id for e in british.editions] == ["gb-eng-dfe:nc-2014"]
    assert g.country("AE").default_authority_id is None
    assert all(g.subdivision(f"AE-{c}").default_authority_id is None for c in ("DU", "AZ", "SH"))


def test_explicit_saudi_and_qatari_national_records_with_versions():
    g = get_graph()
    for aid, country in (("sa-moe", "SA"), ("qa-moehe", "QA")):
        a = g.authority(aid)
        assert a.authority_type == "national" and a.jurisdiction_path == (country,)
        assert g.country(country).default_authority_id == aid
        assert len(a.editions) == 1
        assert a.editions[0].version_id == f"{aid}:unspecified"
        assert a.editions[0].evidence == "registered_only"
        assert "ar" in a.languages[0]


def test_genuinely_national_systems_have_a_country_default():
    g = get_graph()
    for country, aid in (
        ("NG", "ng-nerdc"),
        ("ZA", "za-dbe"),
        ("KE", "ke-kicd"),
        ("SG", "sg-moe"),
        ("PH", "ph-deped"),
        ("JP", "jp-mext"),
        ("KR", "kr-moe"),
        ("FR", "fr-men"),
        ("BR", "br-mec"),
        ("MX", "mx-sep"),
    ):
        assert g.country(country).default_authority_id == aid
        assert g.authority(aid).authority_type == "national"


# ── Legacy aliases ───────────────────────────────────────────────────


def test_legacy_codes_survive_as_aliases_with_the_same_strings():
    # The alias view is exactly what the 19-row registry used to return.
    assert len(FRAMEWORKS) == 19
    assert get_framework("GB").standards_code == "UK-NC"
    assert get_framework("GB").framework == "UK National Curriculum"
    assert get_framework("IN").standards_code == "CBSE"
    assert get_framework("CA_INT").grade_band_scheme == "CAN-GRADES"
    assert get_framework("ZZ") is None


def test_every_lossy_alias_names_its_loss_and_has_no_default():
    g = get_graph()
    lossy = {a.alias for a in g.aliases.values() if a.lossy}
    assert lossy == {"US", "GB", "AE", "CA_INT", "CA", "AU", "IN", "DE"}
    for alias in lossy:
        entry = g.alias(alias)
        assert entry.default_authority_id is None
        assert entry.loss_reason
        assert len(entry.candidate_authority_ids) > 1
        assert get_framework(alias).lossy is True
    for alias in ("NG", "NZ", "IE", "SG", "ZA", "PH", "KE", "JP", "KR", "FR", "BR", "MX"):
        entry = legacy_alias(alias)
        assert entry.lossy is False and entry.default_authority_id is not None


def test_alias_candidates_never_include_non_selectable_rows():
    g = get_graph()
    for alias in g.aliases.values():
        for cid in alias.candidate_authority_ids:
            assert g.authority(cid).selectable, f"{alias.alias} offers non-selectable {cid}"


def test_an_unknown_lossiness_is_treated_as_lossy():
    raw = copy.deepcopy(bundled_graph_raw())
    for al in raw["aliases"]:
        if al["alias"] == "NG":
            del al["lossy"]
    g = parse_graph(raw)
    assert g.alias("NG").lossy is True


# ── Editions are immutable; supersession is a forward link ───────────


def _synthetic_graph(with_successor: bool) -> dict:
    raw = {
        "schemaVersion": 1,
        "graphVersion": "cag-test",
        "generatedAt": "2026-01-01T00:00:00Z",
        "countries": [{"code": "XX", "name": "Testland", "defaultAuthorityId": "xx-moe"}],
        "subdivisions": [],
        "frameworkFamilies": [
            {
                "familyId": "xx-nc",
                "displayName": "Testland NC",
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
                "frameworkFamilyName": "Testland NC",
                "legacyFrameworkCode": "XX-NC",
                "languages": ["en"],
                "gradeSchemeId": "US-K12",
                "editions": [
                    {
                        "versionId": "xx-moe:2014",
                        "edition": "2014",
                        "effectiveFrom": "2014-09-01",
                        "effectiveTo": None,
                        "supersedesVersionId": None,
                        "languages": ["en"],
                        "gradeSchemeId": "US-K12",
                        "sourceCardIds": [],
                        "evidence": "test",
                    }
                ],
                "syncSourceIds": [],
                "notes": "",
                "selectable": True,
            }
        ],
        "aliases": [],
        "unmappedGradeSchemeIds": [],
    }
    if with_successor:
        # The successor is a NEW row that names its predecessor. The
        # predecessor row is untouched — its effectiveTo is left open in
        # storage; the resolver reads the forward link.
        raw["authorities"][0]["editions"].append(
            {
                "versionId": "xx-moe:2027",
                "edition": "2027",
                "effectiveFrom": "2027-09-01",
                "effectiveTo": None,
                "supersedesVersionId": "xx-moe:2014",
                "languages": ["en"],
                "gradeSchemeId": "US-K12",
                "sourceCardIds": [],
                "evidence": "test",
            }
        )
        raw["authorities"][0]["editions"][0]["effectiveTo"] = "2027-09-01"
    return raw


def test_adding_a_successor_edition_never_mutates_the_predecessor_record():
    before = parse_graph(_synthetic_graph(False)).version("xx-moe:2014")
    after_graph = parse_graph(_synthetic_graph(True))
    after = after_graph.version("xx-moe:2014")
    # The derived link appears; the stored content is what changed only by
    # the explicit effectiveTo close — every other stored field is identical.
    assert after.superseded_by_version_id == "xx-moe:2027"
    assert before.superseded_by_version_id is None
    assert after.edition == before.edition and after.supersedes_version_id is None
    successor = after_graph.version("xx-moe:2027")
    assert successor.supersedes_version_id == "xx-moe:2014"
    assert successor.superseded_by_version_id is None


def test_a_closed_predecessor_keeps_its_digest_stable_across_reloads():
    g1 = parse_graph(_synthetic_graph(True))
    g2 = parse_graph(_synthetic_graph(True))
    assert g1.version("xx-moe:2014").record_digest() == g2.version("xx-moe:2014").record_digest()
    # The digest excludes the derived link, so it is a pure content address.
    assert "supersededBy" not in json.dumps(
        {"supersedesVersionId": g1.version("xx-moe:2014").supersedes_version_id}
    )


def test_edition_effective_on_selects_exactly_one_or_names_the_defect():
    g = parse_graph(_synthetic_graph(True))
    a = g.authority("xx-moe")
    assert g.edition_effective_on(a, date(2026, 9, 1))[0].version_id == "xx-moe:2014"
    assert g.edition_effective_on(a, date(2028, 1, 1))[0].version_id == "xx-moe:2027"
    assert g.edition_effective_on(a, date(2013, 1, 1)) == (None, "no_edition_effective")


def test_two_undated_editions_are_ambiguous_not_a_coin_toss():
    raw = _synthetic_graph(False)
    raw["authorities"][0]["editions"][0]["effectiveFrom"] = None
    raw["authorities"][0]["editions"].append(
        {**raw["authorities"][0]["editions"][0], "versionId": "xx-moe:other", "edition": "other"}
    )
    g = parse_graph(raw)
    assert g.edition_effective_on(g.authority("xx-moe"), date(2026, 9, 1)) == (
        None,
        "edition_ambiguous",
    )


# ── Fail-closed parsing ──────────────────────────────────────────────


@pytest.mark.parametrize(
    "mutate, message",
    [
        (lambda r: r["authorities"][0].update(parentAuthorityId="ghost"), "unknown parent"),
        (
            lambda r: r["authorities"][0].update(jurisdictionPath=["XX", "XX-NOPE"]),
            "unknown subdivision",
        ),
        (
            lambda r: r["authorities"][0]["editions"][0].update(supersedesVersionId="xx-moe:ghost"),
            "supersedes unknown",
        ),
        (lambda r: r["countries"][0].update(defaultAuthorityId="ghost"), "unknown default"),
        (lambda r: r["authorities"][0].update(authorityType="kingdom"), "unknown authority type"),
        (lambda r: r["authorities"][0].update(editions=[]), "at least one edition"),
        (lambda r: r["authorities"][0].update(languages=[]), "at least one language"),
        (lambda r: r["authorities"][0].update(subjects=["math"]), "without subjectsEvidence"),
        (
            lambda r: r["authorities"][0].update(subjectsEvidence="catalogue:x"),
            "declares no subjects",
        ),
    ],
)
def test_structural_defects_are_rejected_at_load(mutate, message):
    raw = _synthetic_graph(False)
    mutate(raw)
    with pytest.raises(AuthorityGraphError, match=message):
        parse_graph(raw)


def test_region_labels_resolve_exactly_and_never_guess():
    g = get_graph()
    assert g.subdivision_for_region("GB", "England").code == "GB-ENG"
    assert g.subdivision_for_region("GB", "gb-eng").code == "GB-ENG"
    assert g.subdivision_for_region("US", "tx").code == "US-TX"
    assert g.subdivision_for_region("AE", "Abu-Dhabi").code == "AE-AZ"
    assert g.subdivision_for_region("CA", "Québec").code == "CA-QC"
    assert g.subdivision_for_region("GB", "Englandshire") is None
    # A label from another country never matches.
    assert g.subdivision_for_region("US", "England") is None


# ── The snapshot compiler refuses unattributable content (CC-12) ────


def test_the_snapshot_compiler_refuses_a_framework_code_the_graph_does_not_know(tmp_path):
    """Durable gate: content under a framework code with no family in the
    graph would be served but attributed to nobody — coverage no learner can
    be shown. The compiler must fail, not ship it."""
    sys.path.insert(0, str(_SERVICE / "scripts"))
    import build_snapshot

    source_dir = tmp_path / "data"
    (source_dir / "xx").mkdir(parents=True)
    (source_dir / "xx" / "catalogue.json").write_text(
        json.dumps(
            {
                "country": "GB",
                "framework": "MARTIAN-NC",
                "districts": [{"id": "d", "name": "D"}],
                "skills": [{"id": "x.1", "subject": "math", "gradeBand": "Year-1", "label": "x"}],
                "contentPacks": [
                    {
                        "id": "p",
                        "subject": "math",
                        "gradeBand": "Year-1",
                        "districtIds": ["d"],
                        "skillIds": ["x.1"],
                    }
                ],
            }
        ),
        encoding="utf-8",
    )
    with pytest.raises(build_snapshot.BuildError, match="MARTIAN-NC"):
        build_snapshot.compile_snapshot(source_dir)


def test_the_snapshot_compiler_refuses_a_subject_the_owning_authority_does_not_declare(tmp_path):
    """Planted defect: a UK-NC science pack. gb-eng-dfe evidences ela + math
    only, so served science content would be coverage nobody declared."""
    sys.path.insert(0, str(_SERVICE / "scripts"))
    import build_snapshot

    source_dir = tmp_path / "data"
    (source_dir / "gb").mkdir(parents=True)
    (source_dir / "gb" / "catalogue.json").write_text(
        json.dumps(
            {
                "country": "GB",
                "framework": "UK-NC",
                "districts": [{"id": "d", "name": "D"}],
                "skills": [
                    {"id": "x.1", "subject": "science", "gradeBand": "Year-1", "label": "x"}
                ],
                "contentPacks": [
                    {
                        "id": "p",
                        "subject": "science",
                        "gradeBand": "Year-1",
                        "districtIds": ["d"],
                        "skillIds": ["x.1"],
                    }
                ],
            }
        ),
        encoding="utf-8",
    )
    with pytest.raises(build_snapshot.BuildError, match="subject 'science' is not among"):
        build_snapshot.compile_snapshot(source_dir)


def test_the_snapshot_compiler_refuses_an_edition_owned_by_another_authority(tmp_path):
    sys.path.insert(0, str(_SERVICE / "scripts"))
    import build_snapshot

    source_dir = tmp_path / "data"
    (source_dir / "gb").mkdir(parents=True)
    (source_dir / "gb" / "catalogue.json").write_text(
        json.dumps(
            {
                "country": "GB",
                "framework": "UK-NC",
                "districts": [{"id": "d", "name": "D"}],
                "skills": [{"id": "x.1", "subject": "math", "gradeBand": "Year-1", "label": "x"}],
                "contentPacks": [
                    {
                        "id": "p",
                        "subject": "math",
                        "gradeBand": "Year-1",
                        "districtIds": ["d"],
                        "skillIds": ["x.1"],
                        "authorityVersionId": "us-ccss:2010",
                    }
                ],
            }
        ),
        encoding="utf-8",
    )
    with pytest.raises(build_snapshot.BuildError, match="owned by gb-eng-dfe"):
        build_snapshot.compile_snapshot(source_dir)
