"""BX10 phase 1 — one district id, honest CCSS labelling, the state terms gate.

* A catalogue district is found by its NCES LEAID (``4823640`` →
  ``tx-houston-isd``), and a ZIP resolves through the SAME NCES directory
  identity-svc uses — proven against identity-svc's own resolver when the
  workspace's node toolchain is present.
* A Texas district resolves to ``us-ccss`` with provenance
  ``ccss_proxy_for_tx`` (and still receives the same CCSS content); a CCSS
  state keeps the plain ``ccss`` provenance.
* State standards load only through the CC-23 terms gate: the SYNTHETIC
  US-ZZ fixture loads (in tests) with its codes in state order; Texas —
  whose card is awaiting review — is refused by the gate and by the build.
"""

from __future__ import annotations

import copy
import json
import os
import shutil
import subprocess
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from curriculum_svc.catalogue import (
    UnservableSnapshotError,
    assert_servable_snapshot,
    get_catalogue,
    load_catalogue_from_dict,
)
from curriculum_svc.main import app
from curriculum_svc.nces_directory import bundled_directory
from curriculum_svc.state_standards import (
    StateTermsRefused,
    ccss_relationship,
    load_source_card_registry,
    standards_provenance,
    terms_verdict,
)

_SERVICE = Path(__file__).resolve().parents[1]
_REPO = _SERVICE.parents[1]
_SCRIPTS = _SERVICE / "scripts"
_FIXTURE_REGISTRY = (
    _REPO / "packages/curriculum-sync/fixtures/us-zz/source-card-registry.fixture.json"
)
_FIXTURE_DOC = _REPO / "packages/curriculum-sync/fixtures/us-zz/SYNTHETIC-us-zz-mathematics.txt"
DEV = {"X-Service-Token": "aivo-internal-dev-token"}

client = TestClient(app)


def _build_snapshot():
    sys.path.insert(0, str(_SCRIPTS))
    import build_snapshot

    return build_snapshot


def _fixture_registry() -> dict:
    return json.loads(_FIXTURE_REGISTRY.read_text(encoding="utf-8"))


# ── 1. One district id ────────────────────────────────────────────────


def test_a_leaid_finds_the_catalogue_district():
    cat = get_catalogue()
    houston = cat.get_district("4823640")
    assert houston is not None and houston.id == "tx-houston-isd"
    assert cat.get_district("tx-houston-isd").leaid == "4823640"
    # Every US catalogue district carries its LEAID (the production compiler
    # refuses one without); hand-catalogue districts were matched by name.
    us = cat.list_districts(country="US")
    assert us and all(d.leaid and len(d.leaid) == 7 for d in us)
    assert cat.get_district("2733840").id == "mn-stpaul-public-schools"
    assert cat.get_district("5308700").id == "wa-tacoma-public-schools"
    # An LEAID with no catalogue scope is not a district here.
    assert cat.get_district("2732430") is None


def test_lookup_and_resolve_accept_a_leaid_district_id():
    r = client.get(
        "/api/curriculum/lookup",
        params={"districtId": "4823640", "subject": "math", "gradeBand": "3"},
        headers=DEV,
    )
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["district"]["id"] == "tx-houston-isd"
    assert body["district"]["leaid"] == "4823640"
    assert body["skills"], "a LEAID learner must get catalogue units, not a grade fallback"

    j = client.get(
        "/api/curriculum/jurisdictions/resolve",
        params={"country": "US", "districtId": "4823640", "subject": "math"},
        headers=DEV,
    )
    assert j.status_code == 200, j.text
    assert j.json()["districtId"] == "tx-houston-isd"


def test_zip_77002_resolves_through_nces_like_identity_svc():
    cat = get_catalogue()
    nces = cat.resolve_zip_nces("77002")
    assert nces.dominant is not None and nces.dominant.leaid == "4823640"
    # The catalogue's own list names 77092 for Houston, never 77002: the
    # answer comes from NCES, not the hand list.
    assert "77002" not in cat.get_district("tx-houston-isd").zip_codes
    assert cat.resolve_district_by_zip("77002").id == "tx-houston-isd"
    r = client.get("/api/curriculum/districts/resolve", params={"zipCode": "77002"}, headers=DEV)
    assert r.status_code == 200
    assert r.json()["district"] == {
        "id": "tx-houston-isd",
        "name": "HOUSTON ISD",
        "state": "TX",
        "zipCodes": ["77092"],
        "leaid": "4823640",
    }


@pytest.mark.parametrize(
    ("zip_code", "expected"),
    [
        # 50.16% Baltimore City / 49.84% Anne Arundel — once "resolved" to
        # Baltimore City by the highest-weight rule.
        (
            "21226",
            [
                ("2400090", "md-baltimore-city-public-schools"),
                ("2400060", "md-anne-arundel-county-public-schools"),
            ],
        ),
        # 51.4% Aldine / 48.6% Humble — once silently flipped Humble → Aldine.
        ("77338", [("4807710", "tx-aldine-isd"), ("4823910", "tx-humble-isd")]),
    ],
)
def test_a_zip_spanning_districts_picks_none_of_them(zip_code, expected):
    cat = get_catalogue()
    match = cat.match_zip(zip_code)
    assert match.status == "multiple_candidates" and match.selection_required
    assert match.district is None
    assert [(c.leaid, c.district_id) for c in match.candidates] == expected
    assert cat.resolve_district_by_zip(zip_code) is None

    # The authority resolver: selection required, every candidate named as an
    # evidence row (LEAID + catalogue district), no district written.
    r = client.get(
        "/api/curriculum/jurisdictions/resolve",
        params={"country": "US", "postalCode": zip_code},
        headers=DEV,
    )
    assert r.status_code == 409, r.text
    body = r.json()
    assert body["status"] == "unresolved"
    assert body["reason"] == "selection_required" and body["selectionRequired"] is True
    assert body["resolvedJurisdiction"]["districtId"] is None
    rows = [e for e in body["evidenceConsidered"] if e["tier"] == "postal_code_candidate"]
    assert [(e["scopeId"], e["districtId"]) for e in rows] == expected
    for leaid, _ in expected:
        assert leaid in body["message"]

    # The content lookup serves nothing for the bare ZIP …
    lk = client.get(
        "/api/curriculum/lookup",
        params={"zipCode": zip_code, "subject": "math", "gradeBand": "3"},
        headers=DEV,
    )
    assert lk.status_code == 409, lk.text
    assert "skills" not in lk.json()

    # … the legacy district endpoint lists the candidates …
    d = client.get("/api/curriculum/districts/resolve", params={"zipCode": zip_code}, headers=DEV)
    assert d.status_code == 409
    detail = d.json()
    assert detail["reason"] == "postal_code_spans_districts" and detail["selectionRequired"]
    assert [(c["leaid"], c["districtId"]) for c in detail["candidates"]] == expected

    # … and the family's choice among them (catalogue id or LEAID) resolves.
    for leaid, district_id in expected:
        for chosen in (district_id, leaid):
            ok = client.get(
                "/api/curriculum/districts/resolve",
                params={"zipCode": zip_code, "districtId": chosen},
                headers=DEV,
            )
            assert ok.status_code == 200, ok.text
            assert ok.json()["district"]["id"] == district_id
        pinned = client.get(
            "/api/curriculum/jurisdictions/resolve",
            params={"country": "US", "postalCode": zip_code, "districtId": district_id},
            headers=DEV,
        )
        assert pinned.status_code == 200, pinned.text
        assert pinned.json()["districtId"] == district_id
    # A district the ZIP does not overlap is not a valid choice.
    bad = client.get(
        "/api/curriculum/districts/resolve",
        params={"zipCode": zip_code, "districtId": "tx-houston-isd"},
        headers=DEV,
    )
    assert bad.status_code == 409


def test_the_legacy_jurisdiction_resolver_refuses_a_split_zip_too():
    from curriculum_svc.jurisdiction import JurisdictionNotSeededError

    with pytest.raises(JurisdictionNotSeededError, match="spans 2 school districts"):
        get_catalogue().resolve_jurisdiction(country="US", postal_code="21226")


def test_a_single_district_zip_still_resolves_directly():
    match = get_catalogue().match_zip("77002")
    assert match.status == "single_candidate" and not match.selection_required
    assert match.district is not None and match.district.id == "tx-houston-isd"
    assert [c.leaid for c in match.candidates] == ["4823640"]


def test_the_bundled_nces_directory_is_byte_identical_to_identity_svcs():
    bundled = _SERVICE / "src/curriculum_svc/data/nces-directory.json.gz"
    source = _REPO / "packages/db/data/nces/nces-directory.json.gz"
    assert bundled.read_bytes() == source.read_bytes()
    assert len(bundled_directory().districts) == 19762


_TSX = _REPO / "services/identity-svc/node_modules/.bin/tsx"
_ID_RESOLVER = _REPO / "services/identity-svc/src/services/zip-district-resolver.ts"


@pytest.mark.skipif(
    not _TSX.exists() or shutil.which("node") is None,
    reason="identity-svc's node toolchain is not installed here; the byte-identity test above "
    "still pins that both services read the same NCES artifact",
)
def test_zip_resolution_agrees_with_identity_svc_resolver(tmp_path):
    cat = get_catalogue()
    zips = sorted(
        {"77002", "00000", "21226", "77338", "55117", "55003"}
        | {z for d in cat.list_districts(country="US") for z in d.zip_codes}
    )
    script = tmp_path / "zip.mts"
    script.write_text(
        f'import {{ resolveZipToDistricts }} from "{_ID_RESOLVER.as_posix()}";\n'
        "const out: Record<string, unknown> = {};\n"
        "for (const z of process.argv.slice(2)) {\n"
        "  const r = await resolveZipToDistricts(z);\n"
        "  out[z] = { status: r.status, dominant: r.dominant?.ncesId ?? null, alternates: r.alternates.map((a) => a.ncesId) };\n"
        "}\n"
        "console.log(JSON.stringify(out));\n"
        "process.exit(0);\n",
        encoding="utf-8",
    )
    env = {k: v for k, v in os.environ.items() if k != "DATABASE_URL"}
    proc = subprocess.run(
        [str(_TSX), str(script), *zips],
        cwd=_REPO / "services/identity-svc",
        env=env,
        capture_output=True,
        text=True,
        timeout=120,
        check=False,
    )
    assert proc.returncode == 0, proc.stderr
    identity = json.loads(proc.stdout.strip().splitlines()[-1])
    for z in zips:
        ours = cat.resolve_zip_nces(z)
        assert identity[z]["dominant"] == (ours.dominant.leaid if ours.dominant else None), z
        assert identity[z]["alternates"] == [a.leaid for a in ours.alternates], z
        # The DECISION agrees too: identity-svc picks nothing on a split ZIP,
        # and neither does curriculum-svc.
        match = cat.match_zip(z)
        assert identity[z]["status"] == match.status, z
        if identity[z]["status"] == "multiple_candidates":
            assert match.district is None, z
    assert identity["77002"]["dominant"] == "4823640"
    assert identity["77002"]["status"] == "single_candidate"
    assert identity["21226"]["status"] == identity["77338"]["status"] == "multiple_candidates"


# ── 2. Honest CCSS labelling ──────────────────────────────────────────


def test_a_texas_district_resolves_to_ccss_labelled_as_a_proxy_for_texas():
    r = client.get(
        "/api/curriculum/lookup",
        params={"districtId": "tx-houston-isd", "subject": "math", "gradeBand": "3"},
        headers=DEV,
    )
    assert r.status_code == 200, r.text
    body = r.json()
    res = body["resolution"]
    assert res["status"] == "resolved"
    assert res["authority"]["authorityId"] == "us-ccss"
    prov = res["standardsProvenance"]
    assert prov["framework"] == "us-ccss"
    assert prov["provenance"] == "ccss_proxy_for_tx"
    assert prov["ccssRelationship"] == "never_adopted"
    assert prov["stateAuthorityId"] == "us-tx-tea"
    assert prov["stateStandardsIngested"] is False
    assert "Texas" in prov["adultNotice"] and "stand-in" in prov["adultNotice"]
    assert "Texas Essential Knowledge and Skills" in prov["adultNotice"]
    # No regression: the SAME official CCSS grade-3 skills a CCSS state gets.
    ccss_packs = [p["id"] for p in body["contentPacks"] if p["frameworkCode"] == "US-CCSS"]
    assert ccss_packs == ["us-ccss-proxy-math-3"]
    ca = client.get(
        "/api/curriculum/lookup",
        params={"districtId": "ca-los-angeles-unified", "subject": "math", "gradeBand": "3"},
        headers=DEV,
    ).json()
    assert [s["id"] for s in body["skills"]] == [s["id"] for s in ca["skills"]]
    assert {s["id"] for s in body["skills"]} >= {"ccss.math.3.nf.a.1", "ccss.math.3.oa.a.1"}
    assert len(body["skills"]) > 20

    j = client.get(
        "/api/curriculum/jurisdictions/resolve",
        params={"country": "US", "districtId": "tx-houston-isd"},
        headers=DEV,
    ).json()
    assert j["authority"]["authorityId"] == "us-ccss"
    assert j["standardsProvenance"]["provenance"] == "ccss_proxy_for_tx"


def test_a_ccss_state_keeps_its_normal_provenance():
    r = client.get(
        "/api/curriculum/lookup",
        params={"districtId": "ca-los-angeles-unified", "subject": "math", "gradeBand": "3"},
        headers=DEV,
    )
    body = r.json()
    prov = body["resolution"]["standardsProvenance"]
    assert body["resolution"]["authority"]["authorityId"] == "us-ccss"
    assert prov["provenance"] == "ccss" and prov["ccssRelationship"] == "adopted"
    assert "uses the Common Core" in prov["adultNotice"]
    ccss_packs = [p["id"] for p in body["contentPacks"] if p["frameworkCode"] == "US-CCSS"]
    assert ccss_packs == ["us-ccss-import-math-3"]


@pytest.mark.parametrize("state", ["TX", "FL", "VA", "AK", "NE", "OK", "IN", "SC"])
def test_states_outside_the_ccss_are_labelled_proxies_for_both_subjects(state):
    for subject in ("math", "ela"):
        rel = ccss_relationship(state, subject)
        assert rel.relationship in ("never_adopted", "withdrawn")
        assert rel.evidence  # every row names its evidence
        prov = standards_provenance(
            authority_id="us-ccss", country="US", state=state, subject=subject
        )
        assert prov["provenance"] == f"ccss_proxy_for_{state.lower()}"
        assert "sets its own standards" in prov["adultNotice"]


def test_an_unverified_state_is_a_proxy_never_assumed_to_be_ccss():
    # Washington's relationship to the CCSS is not evidenced in this repo.
    prov = standards_provenance(authority_id="us-ccss", country="US", state="WA", subject="math")
    assert prov["provenance"] == "ccss_proxy_for_wa"
    assert prov["ccssRelationship"] == "unverified"
    assert "has not verified" in prov["adultNotice"]
    # Minnesota is subject-specific: CCSS math was never adopted.
    assert ccss_relationship("MN", "math").relationship == "never_adopted"
    mixed = standards_provenance(authority_id="us-ccss", country="US", state="MN")
    assert mixed["provenance"] == "ccss_proxy_for_mn" and mixed["ccssRelationship"] == "mixed"
    # Outside the US there is no CCSS provenance at all.
    assert standards_provenance(authority_id="ng-nerdc", country="NG", state="LA") is None


def test_every_us_district_is_served_ccss_exactly_once():
    cat = get_catalogue()
    for d in cat.list_districts(country="US"):
        packs = cat.list_packs(subject="math", grade_band="3", district_id=d.id)
        roles = [p.standards_role for p in packs if p.framework_code == "US-CCSS"]
        assert len(roles) == 1, (d.id, roles)
        expected = (
            "ccss" if ccss_relationship(d.state, "math").relationship == "adopted" else "ccss_proxy"
        )
        assert roles == [expected], d.id


# ── 3. The terms gate ─────────────────────────────────────────────────


def test_texas_is_refused_by_the_gate_its_card_awaits_review():
    registry = load_source_card_registry()
    assert registry is not None
    verdict = terms_verdict(registry, "us-tx-tea-standards-portal")
    assert verdict.cleared is False and verdict.reason == "terms_pending_review"
    with pytest.raises(StateTermsRefused, match="terms_pending_review"):
        verdict.require()
    assert terms_verdict(registry, "us-xx-no-such-card").reason == "no_source_card"
    assert terms_verdict(None, "us-tx-tea-standards-portal").reason == "registry_unavailable"


def test_a_pending_state_catalogue_is_refused_by_the_build(tmp_path):
    build_snapshot = _build_snapshot()
    doc = tmp_path / "placeholder.txt"
    # Placeholder text — NOT TEKS text (none has been read under recorded terms).
    doc.write_text("TX.PLACEHOLDER.1 PLACEHOLDER — not Texas standards text.\n", encoding="utf-8")
    src = tmp_path / "data"
    (src / "us-tx").mkdir(parents=True)
    (src / "us-tx" / "catalogue.json").write_text(
        json.dumps(
            {
                "country": "US",
                "framework": "US-TX-STANDARDS",
                "stateStandards": {
                    "stateCode": "TX",
                    "sourceCardId": "us-tx-tea-standards-portal",
                    "sourceDocument": {"path": str(doc), "sha256": "0" * 64},
                },
                "districts": [],
                "skills": [
                    {
                        "id": "tx.placeholder.1",
                        "subject": "math",
                        "gradeBand": "1",
                        "summary": "PLACEHOLDER — not Texas standards text.",
                        "stateCode": "TX.PLACEHOLDER.1",
                        "stateOrder": 1,
                    }
                ],
                "contentPacks": [],
            }
        ),
        encoding="utf-8",
    )
    with pytest.raises(build_snapshot.BuildError, match="terms_pending_review"):
        build_snapshot.compile_snapshot(src)


def test_the_synthetic_fixture_state_loads_through_the_gate_in_state_order():
    build_snapshot = _build_snapshot()
    snap = build_snapshot.compile_snapshot(
        include_synthetic=True, source_card_registry=_fixture_registry()
    )
    packs = [p for p in snap["contentPacks"] if p.get("stateCode") == "ZZ"]
    assert {p["id"] for p in packs} == {"us-zz-fixture-math-1", "us-zz-fixture-math-2"}
    assert all(p["termsClearance"]["cleared"] for p in packs)
    assert all(p["termsClearance"]["sourceCardId"] == "us-zz-fixture-standards" for p in packs)
    cat = load_catalogue_from_dict(snap)
    # The district also receives the platform baseline (aivo_global seed
    # skills); the STATE skills are the ones carrying a state code.
    skills = [
        s
        for s in cat.list_skills(subject="math", district_id="us-zz-fixture-district")
        if s.state_code
    ]
    in_state_order = sorted(skills, key=lambda s: s.state_order)
    assert [s.state_code for s in in_state_order] == [
        "ZZ.M.1.1",
        "ZZ.M.1.2",
        "ZZ.M.1.3",
        "ZZ.M.2.1",
        "ZZ.M.2.2",
        "ZZ.M.2.3",
    ]
    assert [s.state_order for s in in_state_order] == [1, 2, 3, 4, 5, 6]
    assert {s.grade_band for s in skills} == {"1", "2"}
    # Text is verbatim from the digest-pinned source document.
    text = _FIXTURE_DOC.read_text(encoding="utf-8")
    assert all(f"{s.state_code} {s.summary}" in text for s in skills)
    # Each fixture skill crosswalks to an EXISTING CCSS-anchored skill node.
    for s in skills:
        assert s.crosswalk and all(cat.get_skill(x) is not None for x in s.crosswalk)
    prov = standards_provenance(
        authority_id=None,
        country="US",
        state="ZZ",
        subject="math",
        catalogue=cat,
        district_id="us-zz-fixture-district",
    )
    assert prov["provenance"] == "state_standards" and prov["stateStandardsIngested"] is True
    # The same fixture with the PRODUCTION registry is refused (no US-ZZ card).
    with pytest.raises(build_snapshot.BuildError, match="no_source_card"):
        build_snapshot.compile_snapshot(include_synthetic=True)


def test_production_can_never_serve_the_fixture_state():
    build_snapshot = _build_snapshot()
    snap = build_snapshot.compile_snapshot()
    assert not [p for p in snap["contentPacks"] if p.get("synthetic") or p.get("stateCode")]
    assert not [d for d in snap["districts"] if d.get("synthetic")]
    cat = get_catalogue()
    assert cat.get_district("us-zz-fixture-district") is None
    assert cat.get_skill("us-zz-fixture.math.1.1") is None
    # The runtime refuses a snapshot carrying synthetic rows or an ungated
    # state pack, whatever produced it.
    poisoned = copy.deepcopy(snap)
    poisoned["districts"].append({"id": "x", "synthetic": True})
    with pytest.raises(UnservableSnapshotError, match="synthetic"):
        assert_servable_snapshot(poisoned)
    ungated = copy.deepcopy(snap)
    ungated["contentPacks"].append({"id": "us-tx-x", "standardsRole": "state_standards"})
    with pytest.raises(UnservableSnapshotError, match="terms clearance"):
        assert_servable_snapshot(ungated)
    # A synthetic card never clears without the explicit test-only switch.
    assert terms_verdict(_fixture_registry(), "us-zz-fixture-standards").reason == (
        "synthetic_card_refused"
    )


def test_a_state_pack_supersedes_the_ccss_proxy_only_for_the_bands_it_covers():
    raw = {
        "districts": [{"id": "d", "name": "D", "state": "ZZ"}],
        "skills": [
            {"id": "c1", "subject": "math", "gradeBand": "1"},
            {"id": "c3", "subject": "math", "gradeBand": "3"},
            {"id": "s1", "subject": "math", "gradeBand": "1", "stateCode": "ZZ.1", "stateOrder": 1},
        ],
        "contentPacks": [
            {
                "id": "proxy-1",
                "subject": "math",
                "gradeBand": "1",
                "districtIds": ["d"],
                "skillIds": ["c1"],
                "frameworkCode": "US-CCSS",
                "standardsRole": "ccss_proxy",
            },
            {
                "id": "proxy-3",
                "subject": "math",
                "gradeBand": "3",
                "districtIds": ["d"],
                "skillIds": ["c3"],
                "frameworkCode": "US-CCSS",
                "standardsRole": "ccss_proxy",
            },
            {
                "id": "state-1",
                "subject": "math",
                "gradeBand": "1",
                "districtIds": ["d"],
                "skillIds": ["s1"],
                "frameworkCode": "US-ZZ-FIXTURE",
                "standardsRole": "state_standards",
            },
        ],
    }
    cat = load_catalogue_from_dict(raw)
    assert [p.id for p in cat.list_packs(district_id="d")] == ["proxy-3", "state-1"]
    assert [p.id for p in cat.list_packs(district_id="d", grade_band="1")] == ["state-1"]
    assert [p.id for p in cat.list_packs(district_id="d", grade_band="3")] == ["proxy-3"]
    # Without the state pack the proxy serves grade 1 as before.
    raw["contentPacks"] = raw["contentPacks"][:2]
    assert [p.id for p in load_catalogue_from_dict(raw).list_packs(district_id="d")] == [
        "proxy-1",
        "proxy-3",
    ]


@pytest.mark.parametrize(
    ("mutate", "reason"),
    [
        (lambda r: None, None),
        (lambda r: r["registry"].__setitem__("state", "awaiting_review"), "terms_pending_review"),
        (
            lambda r: r["registry"].__setitem__("state", "pending_second_approval"),
            "terms_pending_review",
        ),
        (
            lambda r: r["registry"].__setitem__("classification", "EVALUATION_ONLY"),
            "classification_forbids_serving",
        ),
        (
            lambda r: r["card"]["licence"].__setitem__("redistribution", "unclear"),
            "licence_not_permitting",
        ),
        (
            lambda r: r["card"]["licence"].__setitem__("commercialUse", "prohibited"),
            "licence_not_permitting",
        ),
        (lambda r: r["registry"].__setitem__("state", "revoked"), "card_revoked"),
        (lambda r: r["registry"].__setitem__("state", "superseded"), "no_source_card"),
    ],
)
def test_terms_gate_rules_match_the_typescript_twin(mutate, reason):
    # Same variants as packages/curriculum-sync us-state-standards.test.ts.
    registry = _fixture_registry()
    mutate(registry["revisions"][0])
    verdict = terms_verdict(registry, "us-zz-fixture-standards", allow_synthetic=True)
    assert verdict.cleared is (reason is None)
    assert verdict.reason == reason


# ── 4. Generated files ────────────────────────────────────────────────


@pytest.mark.parametrize(
    "script",
    [
        "import_ccss.py",
        "build_snapshot.py",
        "build_authority_graph.py",
        "build_authority_golden_cases.py",
    ],
)
def test_generated_artifacts_are_in_sync(script):
    proc = subprocess.run(
        [sys.executable, str(_SCRIPTS / script), "--check"],
        cwd=_SERVICE,
        capture_output=True,
        text=True,
        timeout=300,
        check=False,
    )
    assert proc.returncode == 0, proc.stdout + proc.stderr


def test_postgres_rows_get_their_leaid_and_role_back_from_the_snapshot():
    # The curriculum_* tables have no leaid / standards_role columns yet; a
    # row seeded from the snapshot regains them by id, an authored row does not.
    from curriculum_svc.store import _carry_bx10_fields_from_snapshot

    districts = [
        {"id": "tx-houston-isd", "name": "HOUSTON ISD", "state": "TX", "zipCodes": ["77092"]},
        {"id": "authored-d", "name": "A", "state": "TX", "zipCodes": ["75001"]},
    ]
    packs = [{"id": "us-ccss-proxy-math-3"}, {"id": "authored-pack"}]
    _carry_bx10_fields_from_snapshot(districts, packs)
    assert districts[0]["leaid"] == "4823640" and "leaid" not in districts[1]
    assert packs[0]["standardsRole"] == "ccss_proxy" and "standardsRole" not in packs[1]
    cat = load_catalogue_from_dict({"districts": districts, "skills": [], "contentPacks": []})
    assert cat.get_district("4823640").id == "tx-houston-isd"
    assert cat.resolve_district_by_zip("77002").id == "tx-houston-isd"
