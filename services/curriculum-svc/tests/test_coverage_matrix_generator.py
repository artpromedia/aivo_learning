"""F12 / C5 — the supported-curriculum coverage matrix generator.

The matrix (docs/curriculum/coverage-matrix.json + .md) is GENERATED from the
bundled data files, deterministically: two runs are byte-identical, every
count is derived, and no cell may claim production_qualified because no
task-quality evidence store exists.

Run:
    PYTHONPATH=services/curriculum-svc/src pytest services/curriculum-svc/tests/test_coverage_matrix_generator.py -v
"""
from __future__ import annotations

import importlib.util
import json
import subprocess
import sys
from pathlib import Path

_SCRIPT = (
    Path(__file__).resolve().parents[1] / "scripts" / "build_coverage_matrix.py"
)


def _load_module():
    spec = importlib.util.spec_from_file_location("build_coverage_matrix", _SCRIPT)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def _run(out_dir: Path) -> None:
    subprocess.run(
        [sys.executable, str(_SCRIPT), "--out", str(out_dir)],
        check=True,
        capture_output=True,
    )


def test_two_runs_are_byte_identical(tmp_path):
    a = tmp_path / "run-a"
    b = tmp_path / "run-b"
    _run(a)
    _run(b)
    assert (a / "coverage-matrix.json").read_bytes() == (b / "coverage-matrix.json").read_bytes()
    assert (a / "coverage-matrix.md").read_bytes() == (b / "coverage-matrix.md").read_bytes()


def test_matrix_counts_are_derived_and_honest(tmp_path):
    _run(tmp_path)
    matrix = json.loads((tmp_path / "coverage-matrix.json").read_text(encoding="utf-8"))
    summary = matrix["summary"]

    # The audit's honest inventory numbers, derived from the bundled data —
    # never hand-written. If the data changes, these change WITH it (update
    # the pins alongside the data, exactly like the snapshot check).
    assert summary["authorities"] == 135
    assert summary["countries"] == 21
    # BX10: +18 CCSS proxy packs (same skills, honest standards role).
    assert summary["contentPacks"] == 62
    # K12-0: +62 planner skills that were seeded but never exported until
    # the catalogue staleness fix (1538 -> 1600). K12-2 pilot: +1 — the
    # expansion graph's new skills share ids with the CCSS import's
    # standards/components except ccss.math.1.nbt.c.4.regrouping, the
    # scope-remainder draft skill (1600 -> 1601). K12-2 SEL slice: +122
    # aivo.sel.* draft skills, the first subject with no framework id
    # space to merge into (1601 -> 1723). K12-2 science slice: +149
    # (113 NGSS-coded incl. .g6 engineering variants + 36 aivo.science.*;
    # the CCSS import covers only math/ELA, so none merge) (1723 -> 1872).
    # K12-2 math 2-8 slice: +1 — all 212 CCSS-coded ids (letters included)
    # merge with the CCSS import's; only the 6.SP.B.5.context variant is
    # new (1872 -> 1873). SEL adversarial review: +1 — the
    # casel.sa.feelings.3 adoption was reverted into the split draft skill
    # aivo.sel.3.early-warning-signals (1873 -> 1874). K12-2 reading +
    # writing slices: +603 — the ELA seed id convention (grade-first,
    # ccss.ela.3.rf.4) differs from the CCSS import's spelling, so unlike
    # math none of the 604 new skills merge; the same asymmetry already
    # held for the pre-K12-2 ELA seeds (1874 -> 2477). K12-2
    # social-studies slice + science review fixes: +326 — 323 new
    # social-studies draft skills (312 core + 11 split/replacement
    # skills; C3 and aivo.social-studies.* ids have no import to merge
    # into) and 3 science scope-remainder variants (2477 -> 2803).
    # Math adversarial-review fixes: +6 scope-remainder variants
    # (2.G.A.1.draw, 2.MD.A.1.tools, 3.MD.C.7b.represent,
    # 4.OA.A.3.modeling, 6.EE.B.5.inequalities, 8.F.A.1.graph)
    # (2803 -> 2809). Reading adversarial-review fixes: +3 remainders
    # (2.RI.2.paragraphs, 2.RF.4.expression, 6.RL.4.meaning)
    # (2809 -> 2812). Writing adversarial-review fixes: +8 (four
    # scope-conflict remainders, four whole-piece genre integration
    # skills; the 1.L.1 bare-id rename is net zero) (2812 -> 2820).
    # Social-studies adversarial-review fixes: +3 scope-remainders
    # (D3.Src.1.pick-the-source, Geo.2.photographs,
    # Civ.4.officials-levels) (2820 -> 2823).
    # K12-2 Wave 2 adds 2,503 normalized seed ids. 0 merge with
    # existing source ids, so the Wave 1 snapshot grows from 2,823 to 5,326.
    # The owner included 12 calculus and 12 AP Statistics Aivo-native IDs.
    # They are distinct from the imported source IDs (5,326 + 24 = 5,350).
    # One draft integration skill covers the shared HS-ETS1-2 expectation
    # (5,350 + 1 = 5,351). The teaching-studio merge grew the PRE_K
    # aivo-platform seed in skill_graphs.json across 16 subjects; its 206
    # new ids merge with nothing (5,351 + 206 = 5,557).
    assert summary["uniqueSkills"] == 5557

    # Nothing may claim production_qualified: no task-quality evidence exists.
    assert summary["cellsByStatus"]["production_qualified"] == 0
    assert summary["authoritiesByStatus"]["production_qualified"] == 0
    assert all(c["status"] != "production_qualified" for c in matrix["cells"])

    # Registration alone is not coverage: registered-only authorities are
    # listed explicitly, and the buckets add up.
    assert summary["registeredOnlyAuthorities"] == len(matrix["registeredOnly"])
    assert (
        sum(summary["authoritiesByStatus"].values()) == summary["authorities"]
    )
    assert sum(summary["cellsByStatus"].values()) == summary["cells"] == len(matrix["cells"])


def test_cells_declare_language_and_status_honestly(tmp_path):
    _run(tmp_path)
    matrix = json.loads((tmp_path / "coverage-matrix.json").read_text(encoding="utf-8"))
    statuses = {"registered", "seed_content", "imported", "production_qualified"}
    for cell in matrix["cells"]:
        assert cell["status"] in statuses
        # The catalogue carries no content language: absence is explicit,
        # never guessed from the authority's primary language.
        assert cell["language"] == "unattributed"
        # An imported cell must be able to show its provenance.
        if cell["status"] == "imported":
            assert cell["importProvenance"], cell["authorityId"]
        assert cell["counts"]["skillsIngested"] >= cell["counts"]["skillsServed"] >= 0


def test_committed_matrix_matches_the_data():
    # Same contract as build_snapshot.py --check: the committed docs files
    # may never drift from the bundled data they claim to describe.
    result = subprocess.run(
        [sys.executable, str(_SCRIPT), "--check"],
        capture_output=True,
        text=True,
        check=False,  # the assert below reports stderr on failure
    )
    assert result.returncode == 0, result.stderr


def test_status_ladder_is_closed_and_defined():
    mod = _load_module()
    assert mod.MATRIX_STATUSES == (
        "registered",
        "seed_content",
        "imported",
        "production_qualified",
    )
    for status in mod.MATRIX_STATUSES:
        assert status in mod.STATUS_DEFINITIONS
    # The status derivation itself: no served packs → registered; served
    # seed → seed_content; any served imported pack → imported. Nothing
    # returns production_qualified.
    assert mod._cell_status(set(), {"imp-1"}) == "registered"
    assert mod._cell_status({"seed-1"}, {"imp-1"}) == "seed_content"
    assert mod._cell_status({"seed-1", "imp-1"}, {"imp-1"}) == "imported"
