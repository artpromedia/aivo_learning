"""GL-A4-3 — international curriculum is routable, not just present.

The defect these lock down: `frameworks.py` declared a `grade_band_scheme`
for 19 countries but the platform could parse exactly one of them. The
seeded international catalogues spell their bands "Year-1", "Primary-3",
"Grade-1"; band filtering was an exact string match against that native
label, so every band-scoped query dropped them. The content compiled into
the served snapshot, counted as coverage, and reached nobody.

These tests assert the whole chain: the bundled table matches the one
@aivo/scoring owns, the snapshot carries a normalized projection for every
row, band queries reach international content, and the compiler REFUSES to
emit a row it cannot route.
"""

import json
import subprocess
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from curriculum_svc.catalogue import (
    ContentPack,
    Skill,
    get_catalogue,
    matches_grade_band,
)
from curriculum_svc.frameworks import FRAMEWORKS
from curriculum_svc.grade_schemes import (
    BandLabelNotRecognizedError,
    SchemeNotMappedError,
    get_scheme,
    is_scheme_mapped,
    label_key,
    resolve_bands_any_scheme,
    scheme_for_country,
    unmapped_scheme_codes,
)
from curriculum_svc.main import app

SERVICE = {"X-Service-Token": "aivo-internal-dev-token"}
_REPO_ROOT = Path(__file__).resolve().parents[3]


def _skill(skill_id: str, native: str, normalized: tuple[str, ...]) -> Skill:
    return Skill(
        id=skill_id,
        subject="math",
        grade_band=native,
        normalized_grade_bands=normalized,
        label="",
        summary="",
        prerequisites=(),
    )


# ── The band table itself ────────────────────────────────────────────


def test_bundled_table_matches_the_scoring_package_artifact():
    # The service must resolve bands against the same table the snapshot was
    # compiled with, or a query and its content disagree about what "K" means.
    bundled = (
        _REPO_ROOT / "services/curriculum-svc/src/curriculum_svc/data/grade_band_schemes.json"
    ).read_text(encoding="utf-8")
    source = (_REPO_ROOT / "packages/scoring/data/grade-band-schemes.json").read_text(
        encoding="utf-8"
    )
    assert bundled == source


def test_every_declared_scheme_is_either_mapped_or_named_as_unmapped():
    # No third state: a scheme is implemented, or it is on the list of known
    # missing work. Silence is what let unroutable content ship.
    declared = {f.grade_band_scheme for f in FRAMEWORKS.values()}
    for scheme_code in declared:
        assert is_scheme_mapped(scheme_code) or scheme_code in unmapped_scheme_codes(), (
            f"{scheme_code} is declared by the framework registry but is neither "
            "mapped nor listed as unmapped"
        )


@pytest.mark.parametrize(
    ("country", "native", "expected"),
    [
        ("GB", "Year-1", ("K",)),
        ("NG", "Primary-3", ("3",)),
        ("AE", "Grade-1", ("1",)),
        ("US", "3", ("3",)),
    ],
)
def test_seeded_jurisdictions_resolve_their_native_labels(country, native, expected):
    assert scheme_for_country(country).resolve(native).bands == expected


def test_the_same_label_resolves_differently_per_jurisdiction():
    # Why this is a table and not a regex: England's Year 1 is a year behind
    # Australia's. A generic "Year N -> grade N" rule misplaces one of them.
    assert scheme_for_country("GB").resolve("Year 1").bands == ("K",)
    assert scheme_for_country("AU").resolve("Year 1").bands == ("1",)


def test_a_span_reports_every_band_it_covers():
    # UAE Cycle 1 is Grades 1-4; collapsing it to one band would lose reach.
    assert scheme_for_country("AE").resolve("Cycle 1").bands == ("1", "2", "3", "4")


def test_the_aivo_ladder_resolves_inside_every_mapped_scheme():
    # So a caller can ask any jurisdiction for "grade 3" without first
    # learning its vocabulary.
    for code in {f.grade_band_scheme for f in FRAMEWORKS.values()}:
        if not is_scheme_mapped(code):
            continue
        assert get_scheme(code).resolve("3").bands == ("3",)


def test_unmapped_scheme_and_bad_label_are_different_failures():
    # One is missing work with a name; the other is a data error. Collapsing
    # them into a single None is what hid this gap for so long.
    with pytest.raises(SchemeNotMappedError):
        scheme_for_country("SG")
    with pytest.raises(BandLabelNotRecognizedError):
        scheme_for_country("GB").resolve("Year 99")


def test_consensus_resolution_refuses_a_genuinely_ambiguous_label():
    # Every scheme that knows "Grade-1" agrees on it.
    assert resolve_bands_any_scheme("Grade-1") == ("1",)
    # England/NZ and Australia disagree about "Year-1", so without a
    # jurisdiction there is no answer to give — and guessing would place
    # content a full year off for one of them.
    assert resolve_bands_any_scheme("Year-1") is None
    assert resolve_bands_any_scheme("not-a-band") is None


def test_label_key_tolerates_spelling_without_merging_bands():
    assert label_key("Year-1") == label_key("year 1") == label_key("YEAR_1")
    assert label_key("Year 1") != label_key("Year 11")


# ── Matching ─────────────────────────────────────────────────────────


def test_match_accepts_both_the_native_label_and_the_normalized_band():
    row = _skill("uk.y1", "Year-1", ("K",))
    assert matches_grade_band(row, "Year-1")  # jurisdiction vocabulary
    assert matches_grade_band(row, "K")  # AIVO ladder — the case that was broken
    assert matches_grade_band(row, "Year 1")  # spelling variant
    assert not matches_grade_band(row, "1")


def test_a_span_matches_on_any_band_it_covers():
    pack = ContentPack(
        id="p",
        title="P",
        subject="math",
        grade_band="Cycle-1",
        normalized_grade_bands=("1", "2", "3", "4"),
        skill_ids=(),
        district_ids=(),
    )
    assert all(matches_grade_band(pack, b) for b in ("1", "2", "3", "4"))
    assert not matches_grade_band(pack, "5")


def test_an_unprojected_row_degrades_to_native_comparison():
    # A row from an older snapshot is no worse off than before GL-A4-3, and
    # is never placed on a rung we did not derive.
    legacy = _skill("legacy", "Year-1", ())
    assert matches_grade_band(legacy, "Year-1")
    assert not matches_grade_band(legacy, "K")


# ── The served snapshot ──────────────────────────────────────────────


def test_every_snapshot_row_carries_a_normalized_projection():
    cat = get_catalogue()
    unrouted = [s.id for s in cat.list_skills() if not s.normalized_grade_bands]
    assert unrouted == [], f"{len(unrouted)} skills cannot be routed by band"


def test_international_skills_are_reachable_by_an_aivo_band_query():
    cat = get_catalogue()
    # Each of these was returned by ZERO band-scoped queries before GL-A4-3.
    gb = {s.id for s in cat.list_skills(grade_band="K", district_id="gb-england")}
    assert "uk-nc.math.y1.number-to-100" in gb

    ng = {s.id for s in cat.list_skills(grade_band="3", district_id="ng-lagos-state")}
    assert "ng-nerdc.math.p3.number.whole-numbers" in ng

    ae = {s.id for s in cat.list_skills(grade_band="1", district_id="ae-dubai")}
    assert "uae-moe.math.g1.numbers-to-20" in ae


def test_the_native_vocabulary_keeps_working():
    # Existing callers that already speak the jurisdiction's language are
    # not broken by adding the normalized path.
    cat = get_catalogue()
    assert len(cat.list_skills(grade_band="Year-1")) == 5


def test_us_content_is_unaffected():
    cat = get_catalogue()
    assert "ccss.math.k.cc.a.1" in {s.id for s in cat.list_skills(grade_band="K")}
    assert "ccss.ela.1.l.1" in {s.id for s in cat.list_skills(grade_band="1")}


# ── The fail-closed compiler gate ────────────────────────────────────


def test_the_compiler_refuses_a_band_it_cannot_route(tmp_path):
    """The gate that makes this closure durable.

    Without it, the next international seed with an unrecognized band label
    would silently repeat the original bug: compiled, counted, unreachable.
    """
    sys.path.insert(0, str(_REPO_ROOT / "services/curriculum-svc/scripts"))
    import build_snapshot

    source_dir = tmp_path / "data"
    (source_dir / "xx").mkdir(parents=True)
    (source_dir / "xx" / "catalogue.json").write_text(
        json.dumps(
            {
                "country": "GB",
                "framework": "UK-NC",
                "districts": [{"id": "d", "name": "D"}],
                "skills": [
                    {
                        "id": "x.1",
                        "subject": "math",
                        "gradeBand": "Klasse-3",  # not a GB-KS band
                        "label": "x",
                    }
                ],
                "contentPacks": [],
            }
        ),
        encoding="utf-8",
    )
    with pytest.raises(build_snapshot.BuildError, match="Klasse-3"):
        build_snapshot.compile_snapshot(source_dir)


def test_an_unmapped_country_also_fails_the_build(tmp_path):
    sys.path.insert(0, str(_REPO_ROOT / "services/curriculum-svc/scripts"))
    import build_snapshot

    source_dir = tmp_path / "data"
    (source_dir / "sg").mkdir(parents=True)
    (source_dir / "sg" / "catalogue.json").write_text(
        json.dumps(
            {
                "country": "SG",
                "framework": "SG-MOE",
                "districts": [{"id": "sg", "name": "SG"}],
                "skills": [
                    {"id": "s.1", "subject": "math", "gradeBand": "Primary 1", "label": "s"}
                ],
                "contentPacks": [],
            }
        ),
        encoding="utf-8",
    )
    with pytest.raises(build_snapshot.BuildError, match="no authored grade-band table"):
        build_snapshot.compile_snapshot(source_dir)


def test_the_committed_snapshot_is_in_sync():
    result = subprocess.run(
        [sys.executable, "scripts/build_snapshot.py", "--check"],
        cwd=_REPO_ROOT / "services/curriculum-svc",
        capture_output=True,
        text=True,
        check=False,
    )
    assert result.returncode == 0, result.stderr


# ── The jurisdictions surface ────────────────────────────────────────


@pytest.fixture()
def client():
    with TestClient(app) as c:
        yield c


def test_resolve_publishes_the_jurisdictions_band_vocabulary(client):
    # CC-12: a bare "GB" is four curricula, not one — the England scheme is
    # published only once England is actually the resolved jurisdiction.
    res = client.get(
        "/api/curriculum/jurisdictions/resolve",
        headers=SERVICE,
        params={"country": "GB", "region": "England"},
    )
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["authority"]["authorityId"] == "gb-eng-dfe"
    assert body["gradeBandScheme"] == "GB-KS"
    labels = {b["label"]: b for b in body["gradeBands"]}
    # A client can now learn that GB says "Year 1" and what it means.
    assert labels["Year 1"]["normalizedBands"] == ["K"]
    # The age anchor is published, so the basis of the mapping is inspectable
    # rather than an opaque claim.
    assert labels["Year 1"]["entryAge"] == 5
    assert body["gradeBandsUnavailableReason"] is None


def test_us_resolution_still_publishes_its_own_ladder(client):
    res = client.get(
        "/api/curriculum/jurisdictions/resolve",
        headers=SERVICE,
        params={"country": "US", "postalCode": "36618"},
    )
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["gradeBandScheme"] == "US-K12"
    assert "Grade 3" in {b["label"] for b in body["gradeBands"]}
