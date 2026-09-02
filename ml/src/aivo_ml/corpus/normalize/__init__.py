"""Deterministic extraction, normalization and third-party exclusion of
approved raw snapshots (CC-25).

Converts content-addressed raw objects (the downloader's landing zone,
CC-24) into normalized curriculum / instructional records while preserving
hierarchy, provenance, language, rights and EXPLICIT exclusions. Nothing in
this package widens rights: the licence decision on every normalized unit
is read from the training-source card chain (CC-11) and carried through
unchanged; a unit whose source is not a decided ``TRAINING_CANDIDATE`` can
populate the reference graph or the reference-text store but never a
training shard (``pipeline.route_channels``).

Modules:

  * ``schemas``        versioned record schemas + JSON Schema emission
  * ``parsers``        deterministic JSON / XML / CSV / HTML / text / PDF parsers
  * ``boilerplate``    reversible boilerplate removal (removed-span ledger)
  * ``exclusions``     third-party / assessment / teacher-only / PII / licence-marker detection
  * ``language``       Unicode-script + stopword language detection (never translates)
  * ``segmentation``   sentence and section segmentation
  * ``quality``        deterministic quality scoring
  * ``pii``            PII scanning (reuses corpus.scanners / release_gates patterns)
  * ``near_dedup``     MinHash near-duplicate detection (reuses corpus.dedup)
  * ``provenance``     raw-byte verification, derived-version ids, run diffs
  * ``reference_graph`` standards graph records written apart from training text
  * ``pipeline``       the orchestration + channel routing + run receipt

Stdlib-only except the optional ``pypdf`` import in the PDF parser.
"""

from __future__ import annotations

from .schemas import NORMALIZATION_SCHEMA_VERSION, PIPELINE_VERSION

__all__ = ["NORMALIZATION_SCHEMA_VERSION", "PIPELINE_VERSION"]
