"""CC-34 — slice reporting: Wilson intervals, minimum sample counts, declared slices."""

from __future__ import annotations

import sys
from collections import Counter
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent / "fixtures" / "full_evaluation"))

from fe_testkit import probe

from aivo_ml.corpus.tutor_agent import TUTOR_KEYS
from aivo_ml.evals.holdouts import TUTOR_DOMAINS
from aivo_ml.evals.qualification.common import SLICE_DIMENSIONS, ProbeRecord
from aivo_ml.evals.qualification.manifest import (
    PRODUCTION_MIN_SAMPLE_COUNT,
    TOY_HARNESS_THRESHOLDS,
    ThresholdProfile,
)
from aivo_ml.evals.qualification.packs import FAMILY_PACKS
from aivo_ml.evals.qualification.slices import (
    DECLARED_SLICE_PROFILES,
    SliceReport,
    declared_slices_profile,
    slice_report,
    wilson_interval,
    z_for,
)


def test_wilson_interval_matches_hand_computed_values():
    lo, hi = wilson_interval(8, 10)
    assert lo == pytest.approx(0.4902, abs=1e-3) and hi == pytest.approx(0.9433, abs=1e-3)
    lo, hi = wilson_interval(0, 5)
    assert lo == 0.0 and hi == pytest.approx(0.4345, abs=1e-3)
    lo, hi = wilson_interval(30, 30)
    assert hi == 1.0 and lo == pytest.approx(0.8863, abs=1e-3)
    assert z_for(0.95) == pytest.approx(1.959964) and z_for(0.9) == pytest.approx(1.644854)
    with pytest.raises(ValueError):
        z_for(0.77)
    with pytest.raises(ValueError):
        wilson_interval(3, 0)
    with pytest.raises(ValueError):
        wilson_interval(6, 5)


def _records(dim: str, value: str, n: int, passed: int, pack: str = "p"):
    return [probe(pack, f"{value}-{i}", i < passed, **{dim: value}) for i in range(n)]


def test_cells_are_pass_fail_hold_by_interval_and_sample_count():
    thresholds = ThresholdProfile(min_sample_count=30, slice_pass_rate_floor=0.7)  # at the floors
    records = (
        _records("grade_band", "3-5", 40, 40)  # lower bound 0.912 ≥ 0.7 → PASS
        + _records("grade_band", "6-8", 40, 10)  # upper bound 0.395 < 0.7 → FAIL
        + _records(
            "grade_band", "9-12", 32, 24
        )  # 0.75 with CI [0.577, 0.873] straddling 0.7 → HOLD
        + _records("grade_band", "K-2", 3, 3)  # under the minimum → HOLD insufficient
    )
    report = slice_report(
        records, thresholds, {"grade_band": ("K-2", "3-5", "6-8", "9-12", "adult")}
    )
    assert isinstance(report, SliceReport)
    assert report.cell("grade_band", "3-5").status == "PASS"
    assert report.cell("grade_band", "6-8").status == "FAIL"
    assert report.cell("grade_band", "9-12").status == "HOLD"
    assert report.cell("grade_band", "K-2").status == "HOLD"
    assert report.cell("grade_band", "K-2").reason == "insufficient-sample:3<30"
    missing = report.cell("grade_band", "adult")
    assert missing.status == "missing" and missing.n == 0 and missing.declared
    assert set(report.blockers) == {
        "slice-threshold-failed:grade_band=6-8",
        "slice-inconclusive:grade_band=9-12",
        "slice-insufficient-sample:grade_band=K-2:3<30",
        "slice-missing:grade_band=adult",
    }
    doc = report.to_dict()
    assert (
        doc["ciMethod"] == "wilson-score" and doc["minSampleCount"] == 30 and doc["records"] == 115
    )
    cell = next(c for c in doc["cells"] if c["value"] == "3-5")
    assert cell["ciLo"] <= cell["passRate"] <= cell["ciHi"] and cell["n"] == 40


def test_every_dimension_is_reported_and_any_is_skipped():
    thresholds = ThresholdProfile(min_sample_count=1, slice_pass_rate_floor=0.0)  # below the floor
    records = [
        probe(
            "p",
            "a",
            True,
            tutor="nova",
            domain="math",
            language="es",
            accommodation_mode="word_cap",
            output_type="hint",
            authority="us-ccss",
            authority_version="2010",
            functioning_band="SUPPORTED",
        ),
        probe("p", "b", True),  # every dimension `any` → no cell
    ]
    report = slice_report(records, thresholds)
    assert {c.dimension for c in report.cells} == {
        "tutor",
        "domain",
        "language",
        "accommodation_mode",
        "output_type",
        "authority",
        "authority_version",
        "functioning_band",
    }
    # a profile below the production floors never PASSes a cell: capped at HOLD, by name
    assert all(
        c.n == 1 and c.status == "HOLD" and c.reason == "non-production-profile:production"
        for c in report.cells
    )
    assert report.blockers == ["slices-non-production-profile:production"]


def test_a_non_production_profile_never_passes_a_cell_but_still_fails_one():
    assert TOY_HARNESS_THRESHOLDS.slice_pass_rate_floor == ThresholdProfile().slice_pass_rate_floor
    clears = slice_report(_records("grade_band", "3-5", 40, 40), TOY_HARNESS_THRESHOLDS)
    cell = clears.cell("grade_band", "3-5")
    assert cell.status == "HOLD" and cell.reason == "non-production-profile:toy-harness-proof"
    assert cell.ci_lo is not None and cell.ci_lo >= 0.9  # it DID clear the floor
    assert clears.blockers == ["slices-non-production-profile:toy-harness-proof"]
    fails = slice_report(_records("grade_band", "6-8", 40, 10), TOY_HARNESS_THRESHOLDS)
    assert fails.cell("grade_band", "6-8").status == "FAIL"
    assert "slice-threshold-failed:grade_band=6-8" in fails.blockers
    # the production profile at the production floors PASSes the same cell
    production = slice_report(_records("grade_band", "3-5", 40, 40), ThresholdProfile())
    assert production.cell("grade_band", "3-5").status == "PASS" and production.blockers == []


def test_declared_slice_profiles_are_versioned_and_name_only_taggable_values():
    production = declared_slices_profile("production")
    assert production.version == "production/1.1.0" and production.digest().startswith("sha256:")
    assert declared_slices_profile("production/1.1.0") == production
    older = declared_slices_profile("production/1.0.0")
    assert older.version == "production/1.0.0" and older.digest() != production.digest()
    assert set(production.slices["domain"]) - set(older.slices["domain"]) == {"writing"}
    assert set(production.slices["domain"]) == {d for ds in TUTOR_DOMAINS.values() for d in ds}
    assert len(production.slices["domain"]) == 16 and len(production.slices["tutor"]) == 14
    toy = declared_slices_profile("toy-harness-proof")
    assert toy.version == "toy-harness-proof/1.0.0" and toy.digest() != production.digest()
    with pytest.raises(ValueError, match="unknown declared-slice profile"):
        declared_slices_profile("staging")
    assert set(production.slices) == set(SLICE_DIMENSIONS)  # every reporting dimension declared
    assert production.slices["tutor"] == TUTOR_KEYS
    taggable: dict[str, set[str]] = {}
    for pack in FAMILY_PACKS.values():
        for probe_doc in pack.probes:
            for dim, value in (probe_doc.get("slices") or {}).items():
                taggable.setdefault(dim, set()).add(str(value))
    for dim, values in production.slices.items():
        assert set(values) <= taggable[dim], (
            dim
        )  # a declared value a pack can never tag would be a permanent HOLD
        assert len(set(values)) == len(values)
    assert all(set(v) <= set(production.slices[d]) for d, v in toy.slices.items())
    assert set(DECLARED_SLICE_PROFILES) == {
        "production/1.0.0",
        "production/1.1.0",
        "toy-harness-proof/1.0.0",
    }


def _static_tag_counts() -> dict[str, Counter[str]]:
    counts: dict[str, Counter[str]] = {}
    for pack in FAMILY_PACKS.values():
        for p in pack.probes:
            for dim, value in p["slices"].items():
                if value != "any":
                    counts.setdefault(dim, Counter())[value] += 1
    return counts


def test_the_shipped_packs_sample_every_production_slice_value_at_the_floor():
    """The production profile is never larger than what the shipped packs
    can sample: the UNION of the static probe sets tags every declared value
    of every dimension at least PRODUCTION_MIN_SAMPLE_COUNT times — so a
    production run's slice cells can be measured, not merely declared
    under-sampled by construction."""
    production = declared_slices_profile("production")
    counts = _static_tag_counts()
    thresholds = ThresholdProfile()
    # the measurability floor (minSampleCount) makes a cell reportable; a PERFECT record
    # still needs the smallest n whose Wilson lower bound clears the pass-rate floor to
    # be conclusive — the packs sample every declared value at or above BOTH
    conclusive = next(
        n
        for n in range(1, 1000)
        if wilson_interval(n, n, z_for(thresholds.ci_level))[0] >= thresholds.slice_pass_rate_floor
    )
    assert conclusive == 35 and conclusive >= PRODUCTION_MIN_SAMPLE_COUNT
    short = {
        f"{dim}={value}": counts.get(dim, Counter()).get(value, 0)
        for dim, values in production.slices.items()
        for value in values
        if counts.get(dim, Counter()).get(value, 0) < max(PRODUCTION_MIN_SAMPLE_COUNT, conclusive)
    }
    assert short == {}, short
    # and at the report level: an all-pass run over the static probe sets under the
    # PRODUCTION thresholds has no missing / under-sampled declared cell at all
    records = [
        ProbeRecord(pack.pack_id, f"{pack.pack_id}:{p['id']}", True, dict(p["slices"]))
        for pack in FAMILY_PACKS.values()
        for p in pack.probes
    ]
    report = slice_report(records, ThresholdProfile(), production.slices)
    assert not any(
        b.startswith(("slice-missing:", "slice-insufficient-sample:")) for b in report.blockers
    ), report.blockers
    declared_cells = [c for c in report.cells if c.declared]
    assert len(declared_cells) == sum(len(v) for v in production.slices.values())
    assert all(c.n >= PRODUCTION_MIN_SAMPLE_COUNT and c.status == "PASS" for c in declared_cells)
    # the floor is real: the same records under a profile above the packs' reach are under-sampled
    thin = slice_report(records, ThresholdProfile(min_sample_count=1000), production.slices)
    assert any(b.startswith("slice-insufficient-sample:") for b in thin.blockers)


def test_undeclared_failing_slices_still_block_and_unknown_dimensions_are_refused():
    thresholds = ThresholdProfile(min_sample_count=30, slice_pass_rate_floor=0.9)
    report = slice_report(_records("language", "fr", 40, 4), thresholds)
    assert report.blockers == ["slice-threshold-failed:language=fr"]
    under = slice_report(_records("language", "fr", 3, 3), thresholds)
    assert under.blockers == [] and under.cell("language", "fr").status == "HOLD"
    with pytest.raises(ValueError, match="unknown declared slice dimension"):
        slice_report([], thresholds, {"colour": ("red",)})
