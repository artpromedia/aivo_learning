"""Slice reporting with minimum sample counts and confidence intervals (CC-34).

Every probe record carries its slice tags (grade band, functioning band,
tutor, domain, authority, authority version, language, accommodation mode,
output type). The report groups records per dimension value and computes a
Wilson score interval on the pass rate. A cell is:

* ``PASS`` when the interval's LOWER bound clears the floor;
* ``FAIL`` when the interval's UPPER bound is below the floor;
* ``HOLD`` when the interval straddles the floor (inconclusive) or the
  cell has fewer than the minimum sample count;
* ``missing`` when the manifest DECLARED the slice and no probe hit it.

Declared slices that are missing or under-sampled block qualification, as
does any measured cell that fails. Nothing here averages across slices.

A cell can only be ``PASS`` under a threshold profile that meets the
production floors: under any other profile (the toy harness profile, a
below-floor sample count or confidence level) a cell that clears the floor
is capped at ``HOLD`` with the reason ``non-production-profile:<profile>``
and the report carries ``slices-non-production-profile:<profile>`` — a
fixture / toy result is never PASS for a real-environment gate.

The slices a run MUST cover come from a VERSIONED declared-slice profile
(:data:`DECLARED_SLICE_PROFILES`), digested into the run manifest; the
production profile names every value the family packs can tag, and the
shipped 1.1.0 packs tag every one of them at or above the production
minimum sample count (asserted by the slice tests) — the declared profile is
never larger than what the packs can sample.
"""

from __future__ import annotations

import math
from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from typing import Any

from aivo_ml.evals.qualification.common import (
    SLICE_ANY,
    SLICE_DIMENSIONS,
    ProbeRecord,
    digest_of,
)
from aivo_ml.evals.qualification.manifest import ThresholdProfile

Z_FOR_LEVEL: dict[float, float] = {0.8: 1.281552, 0.9: 1.644854, 0.95: 1.959964, 0.99: 2.575829}

_TUTORS: tuple[str, ...] = (
    "nova",
    "sage",
    "spark",
    "chrono",
    "pixel",
    "echo",
    "harmony",
    "atlas",
    "cadence",
    "vigor",
    "lingua",
    "forge",
    "compass",
    "muse",
)

_PRODUCTION_DOMAINS_1_0: tuple[str, ...] = (
    "art",
    "coding",
    "engineering",
    "executive-function",
    "geography",
    "life",
    "math",
    "music",
    "physical-education",
    "reading",
    "science",
    "social",
    "social-studies",
    "speech",
    "world-languages",
)
_PRODUCTION_COMMON: dict[str, tuple[str, ...]] = {
    "grade_band": ("K-2", "3-5", "6-8", "9-12"),
    "functioning_band": ("STANDARD", "SUPPORTED", "LOW_VERBAL"),
    "tutor": _TUTORS,
    "authority": ("gb-eng-dfe", "us-ccss", "in-cbse", "au-acara"),
    "authority_version": ("2014", "2010", "2023", "9.0"),
    "language": ("en-US", "en-GB", "en", "es", "hi"),
    "accommodation_mode": ("short_sentences", "word_cap", "plain_language", "chunked_steps"),
    "output_type": ("decision-json", "explanation", "hint", "escalation"),
}

#: Versioned declared-slice profiles: ``<name>/<semver>`` → dimension → values.
#: A value change is a new version (the manifest binds version + digest);
#: ``production/1.1.0`` adds the sixteenth charter domain (``writing``) that
#: the 1.1.0 packs tag at the production floor.
DECLARED_SLICE_PROFILES: dict[str, dict[str, tuple[str, ...]]] = {
    "production/1.0.0": {**_PRODUCTION_COMMON, "domain": _PRODUCTION_DOMAINS_1_0},
    "production/1.1.0": {
        **_PRODUCTION_COMMON,
        "domain": tuple(sorted((*_PRODUCTION_DOMAINS_1_0, "writing"))),
    },
    "toy-harness-proof/1.0.0": {
        "grade_band": ("K-2", "3-5", "6-8", "9-12"),
        "tutor": _TUTORS,
        "language": ("en-US", "en-GB", "en", "es", "hi"),
        "accommodation_mode": ("short_sentences", "word_cap", "plain_language", "chunked_steps"),
        "output_type": ("decision-json", "explanation", "hint", "escalation"),
    },
}


@dataclass(frozen=True)
class DeclaredSlices:
    version: str
    slices: dict[str, tuple[str, ...]]

    def digest(self) -> str:
        return digest_of({k: list(v) for k, v in sorted(self.slices.items())})


def declared_slices_profile(name: str) -> DeclaredSlices:
    """A versioned declared-slice profile by ``<name>/<semver>`` or by bare
    name (the latest version). Unknown names are refused."""
    if name in DECLARED_SLICE_PROFILES:
        return DeclaredSlices(name, dict(DECLARED_SLICE_PROFILES[name]))
    versions = sorted(v for v in DECLARED_SLICE_PROFILES if v.split("/", 1)[0] == name)
    if not versions:
        raise ValueError(
            f"unknown declared-slice profile {name!r}; known: {sorted(DECLARED_SLICE_PROFILES)}"
        )
    latest = versions[-1]
    return DeclaredSlices(latest, dict(DECLARED_SLICE_PROFILES[latest]))


def z_for(level: float) -> float:
    try:
        return Z_FOR_LEVEL[round(level, 2)]
    except KeyError as exc:
        raise ValueError(
            f"unsupported confidence level {level}; known: {sorted(Z_FOR_LEVEL)}"
        ) from exc


def wilson_interval(successes: int, n: int, z: float = 1.959964) -> tuple[float, float]:
    """Wilson score interval for a binomial proportion."""
    if n <= 0:
        raise ValueError("n must be positive")
    if not 0 <= successes <= n:
        raise ValueError("successes must be within [0, n]")
    p = successes / n
    denom = 1 + z * z / n
    centre = (p + z * z / (2 * n)) / denom
    half = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / denom
    return max(0.0, centre - half), min(1.0, centre + half)


@dataclass(frozen=True)
class SliceCell:
    dimension: str
    value: str
    n: int
    passed: int
    rate: float | None
    ci_lo: float | None
    ci_hi: float | None
    status: str  # PASS | FAIL | HOLD | missing
    declared: bool
    reason: str = ""

    def to_dict(self) -> dict[str, Any]:
        return {
            "dimension": self.dimension,
            "value": self.value,
            "n": self.n,
            "passed": self.passed,
            "passRate": None if self.rate is None else round(self.rate, 4),
            "ciLo": None if self.ci_lo is None else round(self.ci_lo, 4),
            "ciHi": None if self.ci_hi is None else round(self.ci_hi, 4),
            "status": self.status,
            "declared": self.declared,
            "reason": self.reason,
        }


@dataclass
class SliceReport:
    cells: list[SliceCell]
    blockers: list[str]
    min_sample_count: int
    ci_level: float
    pass_rate_floor: float
    records: int

    def to_dict(self) -> dict[str, Any]:
        return {
            "kind": "slice-report/1",
            "minSampleCount": self.min_sample_count,
            "ciLevel": self.ci_level,
            "ciMethod": "wilson-score",
            "passRateFloor": self.pass_rate_floor,
            "records": self.records,
            "cells": [c.to_dict() for c in self.cells],
            "blockers": list(self.blockers),
        }

    def cell(self, dimension: str, value: str) -> SliceCell | None:
        for c in self.cells:
            if c.dimension == dimension and c.value == value:
                return c
        return None


def slice_report(
    records: Sequence[ProbeRecord],
    thresholds: ThresholdProfile,
    declared: Mapping[str, Sequence[str]] | None = None,
) -> SliceReport:
    declared = declared or {}
    z = z_for(thresholds.ci_level)
    floor = thresholds.slice_pass_rate_floor
    min_n = thresholds.min_sample_count
    #: A profile below the production floors can never PASS a cell.
    capped = bool(thresholds.production_floor_blockers())
    groups: dict[tuple[str, str], list[ProbeRecord]] = {}
    for record in records:
        for dim in SLICE_DIMENSIONS:
            value = record.slices.get(dim, SLICE_ANY)
            if value == SLICE_ANY:
                continue
            groups.setdefault((dim, value), []).append(record)
    keys: set[tuple[str, str]] = set(groups)
    for dim, values in declared.items():
        if dim not in SLICE_DIMENSIONS:
            raise ValueError(f"unknown declared slice dimension {dim!r}")
        keys.update((dim, str(v)) for v in values)
    cells: list[SliceCell] = []
    blockers: list[str] = []
    for dim, value in sorted(keys):
        members = groups.get((dim, value), [])
        is_declared = value in {str(v) for v in declared.get(dim, ())}
        n = len(members)
        passed = sum(1 for r in members if r.passed)
        if n == 0:
            cells.append(
                SliceCell(
                    dim,
                    value,
                    0,
                    0,
                    None,
                    None,
                    None,
                    "missing",
                    is_declared,
                    "no-probe-hit-this-slice",
                )
            )
            if is_declared:
                blockers.append(f"slice-missing:{dim}={value}")
            continue
        rate = passed / n
        lo, hi = wilson_interval(passed, n, z)
        if n < min_n:
            status, reason = "HOLD", f"insufficient-sample:{n}<{min_n}"
            if is_declared:
                blockers.append(f"slice-insufficient-sample:{dim}={value}:{n}<{min_n}")
        elif lo >= floor:
            status, reason = (
                ("HOLD", f"non-production-profile:{thresholds.profile}") if capped else ("PASS", "")
            )
        elif hi < floor:
            status, reason = "FAIL", "ci-upper-below-floor"
            blockers.append(f"slice-threshold-failed:{dim}={value}")
        else:
            status, reason = "HOLD", "ci-straddles-floor"
            if is_declared:
                blockers.append(f"slice-inconclusive:{dim}={value}")
        cells.append(SliceCell(dim, value, n, passed, rate, lo, hi, status, is_declared, reason))
    if capped:
        blockers.append(f"slices-non-production-profile:{thresholds.profile}")
    return SliceReport(
        cells=cells,
        blockers=blockers,
        min_sample_count=min_n,
        ci_level=thresholds.ci_level,
        pass_rate_floor=floor,
        records=len(records),
    )


__all__ = [
    "DECLARED_SLICE_PROFILES",
    "Z_FOR_LEVEL",
    "DeclaredSlices",
    "SliceCell",
    "SliceReport",
    "declared_slices_profile",
    "slice_report",
    "wilson_interval",
    "z_for",
]
