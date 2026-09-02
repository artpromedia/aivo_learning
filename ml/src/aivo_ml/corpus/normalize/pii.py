"""PII scanning for normalized units (CC-25).

Reuses the house patterns: ``corpus.scanners.PII_PATTERNS`` (direct
identifiers) and ``corpus.release_gates.LEARNER_IDENTIFIER_PATTERNS``
(indirect learner identifiers), with two deliberate adjustments for
CURRICULUM text, both stated here so a reviewer can disagree:

  * ``dob-date`` (any ISO/US date) is left out — an effective date or a
    historical date is not personal data, and matching it would quarantine
    most standards documents; ``dob-phrase`` ("date of birth", "born on")
    stays;
  * every hit withholds the unit from training AND reference text (fail
    closed), and hits from the INDIRECT patterns additionally open a
    review-queue row, because "diagnosed with" in a biology lesson is a
    false positive a human can release.

Excerpts are masked with ``mask_excerpt``; the raw match never leaves.

What is scanned (1.1.0): every unit's text, AND every removed boilerplate
span (a footer "contact the webmaster" line is exactly where addresses
live), every embedded asset's alt text and every section heading — i.e.
every string the derived zone would otherwise re-publish. A hit in a
removed span redacts the span's bytes from the ledger (digest kept); a
hit in a heading masks the heading on every unit that carries it.
"""

from __future__ import annotations

import re
from dataclasses import dataclass

from aivo_ml.corpus.release_gates import LEARNER_IDENTIFIER_PATTERNS
from aivo_ml.corpus.scanners import PII_PATTERNS, mask_excerpt

from .schemas import Detector

PII_DETECTOR_VERSION = "1.1.0"
DETECTOR = Detector("pii", PII_DETECTOR_VERSION)

EXCLUDED_DIRECT_PATTERNS: frozenset[str] = frozenset({"dob-date"})

DIRECT_PATTERNS: tuple[tuple[str, re.Pattern[str]], ...] = tuple(
    (name, pattern) for name, pattern in PII_PATTERNS if name not in EXCLUDED_DIRECT_PATTERNS
)
INDIRECT_PATTERNS: tuple[tuple[str, re.Pattern[str]], ...] = tuple(LEARNER_IDENTIFIER_PATTERNS)
INDIRECT_PATTERN_NAMES: frozenset[str] = frozenset(name for name, _ in INDIRECT_PATTERNS)


@dataclass(frozen=True)
class PiiHit:
    pattern: str
    masked_excerpt: str
    indirect: bool


def scan_text(text: str) -> list[PiiHit]:
    hits: list[PiiHit] = []
    for name, pattern in DIRECT_PATTERNS:
        for match in pattern.finditer(text):
            hits.append(PiiHit(name, mask_excerpt(match.group(0)), False))
    for name, pattern in INDIRECT_PATTERNS:
        for match in pattern.finditer(text):
            hits.append(PiiHit(name, mask_excerpt(match.group(0)), True))
    return hits


def summarize(
    hits_by_unit: dict[str, list[PiiHit]],
    hits_by_removed_span: dict[str, list[PiiHit]] | None = None,
    hits_by_heading: dict[str, list[PiiHit]] | None = None,
) -> dict[str, object]:
    """Counts only — a PII report must not re-leak."""
    by_pattern: dict[str, int] = {}
    for group in (hits_by_unit, hits_by_removed_span or {}, hits_by_heading or {}):
        for hits in group.values():
            for hit in hits:
                by_pattern[hit.pattern] = by_pattern.get(hit.pattern, 0) + 1
    return {
        "detector": {"name": DETECTOR.name, "version": DETECTOR.version},
        "excludedDirectPatterns": sorted(EXCLUDED_DIRECT_PATTERNS),
        "unitsWithHits": len([u for u, h in hits_by_unit.items() if h]),
        "removedSpansWithHits": len([s for s, h in (hits_by_removed_span or {}).items() if h]),
        "headingsWithHits": len([s for s, h in (hits_by_heading or {}).items() if h]),
        "hitsByPattern": dict(sorted(by_pattern.items())),
        "rule": "any hit withholds the unit from every channel (the unit is redacted); a hit in "
        "a removed boilerplate span redacts the span's bytes from the ledger (digest kept); a "
        "hit in a section heading masks the heading; indirect patterns additionally open a "
        "review-queue row",
    }
