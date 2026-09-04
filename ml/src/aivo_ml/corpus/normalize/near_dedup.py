"""Near-duplicate detection over normalized text units (CC-25).

A thin, deterministic wrapper over ``corpus.dedup.deduplicate`` (MinHash
+ LSH, seeded permutations). Units are presented in a canonical order —
raw-object digest, then document order — so which copy is KEPT does not
depend on the order objects were listed in the snapshot manifest. The
report is content-addressed and its digest is bound into the run
receipt; duplicates are recorded as exclusions, never silently dropped.
"""

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass

from aivo_ml.corpus.dedup import (
    DEFAULT_NUM_PERM,
    DEFAULT_SHINGLE_SIZE,
    DEFAULT_THRESHOLD,
    DedupReport,
    deduplicate,
)

from .schemas import Detector

NEAR_DEDUP_VERSION = "1.0.0"
DETECTOR = Detector("near-dedup-minhash", NEAR_DEDUP_VERSION)


@dataclass(frozen=True)
class DuplicateOf:
    kept_id: str
    similarity: float
    kind: str


def dedup_units(
    units: Sequence[tuple[str, str]],
    threshold: float = DEFAULT_THRESHOLD,
    num_perm: int = DEFAULT_NUM_PERM,
    shingle_size: int = DEFAULT_SHINGLE_SIZE,
) -> DedupReport:
    """``units`` must already be in canonical order (the pipeline sorts)."""
    return deduplicate(list(units), threshold, num_perm, shingle_size)


def duplicate_map(report: DedupReport) -> dict[str, DuplicateOf]:
    return {
        pair.duplicate_id: DuplicateOf(pair.kept_id, round(pair.similarity, 4), pair.kind)
        for pair in report.pairs
    }
