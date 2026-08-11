"""Synthetic training-item provenance (MTO-15, DATA_RIGHTS_PLAN §2.6).

Every synthetic training item must record where it came from — the
generating model, the prompt version that produced it, the curriculum
version it was grounded in (or explicitly none), the human review state,
the license basis of its generation inputs, and its safety verdict. A
synthetic item missing any of these is unauditable and therefore
untrainable: the validator fails closed.

Item-level fields live ON each shard document (JSONL); the DB row
(`synthetic_generation_runs`, migration 0214) records the batch and its
aggregates. This module is the build-time gate over the item level.

Stdlib only — the gates that decide what may be trained never depend on
the training stack being installed.
"""
from __future__ import annotations

import json
from collections.abc import Iterable
from dataclasses import dataclass, field
from pathlib import Path

from aivo_ml.corpus.manifest import CorpusManifest

REVIEWER_STATES = ("unreviewed", "approved", "rejected")
SAFETY_VERDICTS = ("pass", "fail", "unreviewed")

#: Every synthetic item must carry ALL of these keys. `source_curriculum
#: _version` may be null (not every item is curriculum-grounded) but the
#: key must be present — "we didn't record it" and "there isn't one" are
#: different claims.
REQUIRED_ITEM_FIELDS = (
    "generating_model",
    "generation_prompt_version",
    "source_curriculum_version",
    "reviewer_state",
    "license_basis",
    "safety_verdict",
)

#: Issue-list cap so a malformed million-item shard reports usefully
#: instead of unboundedly. The truncation itself is reported.
MAX_ISSUES = 1000


@dataclass
class SyntheticProvenanceStats:
    items: int = 0
    reviewer_states: dict[str, int] = field(default_factory=dict)
    safety_verdicts: dict[str, int] = field(default_factory=dict)
    generating_models: dict[str, int] = field(default_factory=dict)


def validate_item_provenance(record: dict, where: str) -> list[str]:
    """Every provenance problem with one synthetic item."""
    issues: list[str] = []
    for fname in REQUIRED_ITEM_FIELDS:
        if fname not in record:
            issues.append(f"{where}:missing:{fname}")
    for fname in ("generating_model", "generation_prompt_version", "license_basis"):
        value = record.get(fname)
        if fname in record and (not isinstance(value, str) or not value.strip()):
            issues.append(f"{where}:empty:{fname}")
    state = record.get("reviewer_state")
    if "reviewer_state" in record and state not in REVIEWER_STATES:
        issues.append(f"{where}:invalid:reviewer_state:{state!r}")
    verdict = record.get("safety_verdict")
    if "safety_verdict" in record and verdict not in SAFETY_VERDICTS:
        issues.append(f"{where}:invalid:safety_verdict:{verdict!r}")
    return issues


def _iter_synthetic_records(
    manifest: CorpusManifest, root: str | Path
) -> Iterable[tuple[str, dict]]:
    root_path = Path(root)
    for source in manifest.live_sources:
        if source.data_origin != "synthetic":
            continue
        for shard in source.shards:
            full = root_path / shard.path
            if not full.exists():
                continue
            for line_no, raw_line in enumerate(
                full.read_text(encoding="utf-8").splitlines(), start=1
            ):
                line = raw_line.strip()
                if not line:
                    continue
                try:
                    record = json.loads(line)
                except json.JSONDecodeError:
                    yield f"{source.id}:{shard.path}:{line_no}", {"__unparseable__": True}
                    continue
                if isinstance(record, dict):
                    yield f"{source.id}:{shard.path}:{line_no}", record


def synthetic_provenance_issues(
    manifest: CorpusManifest,
    root: str | Path,
    require_reviewed: bool = False,
) -> list[str]:
    """Every provenance problem across the manifest's synthetic sources.

    With ``require_reviewed=True`` (the bar for an item to count as
    reviewed in an approved manifest), items must additionally be
    `reviewer_state == "approved"` AND `safety_verdict == "pass"` —
    unreviewed synthetic data may exist in a manifest, but it keeps the
    manifest's origin honest and is barred from staging+ by the existing
    promotion gate.
    """
    issues: list[str] = []
    for where, record in _iter_synthetic_records(manifest, root):
        if len(issues) >= MAX_ISSUES:
            issues.append(f"truncated-at:{MAX_ISSUES}")
            return issues
        if record.get("__unparseable__"):
            issues.append(f"{where}:unparseable-json")
            continue
        issues.extend(validate_item_provenance(record, where))
        if require_reviewed:
            if record.get("reviewer_state") != "approved":
                issues.append(f"{where}:not-approved:{record.get('reviewer_state')!r}")
            if record.get("safety_verdict") != "pass":
                issues.append(f"{where}:safety-not-pass:{record.get('safety_verdict')!r}")
    return issues


def collect_synthetic_stats(
    manifest: CorpusManifest, root: str | Path
) -> SyntheticProvenanceStats:
    """The aggregates `synthetic_generation_runs` records — counted, not
    estimated."""
    stats = SyntheticProvenanceStats()
    for _where, record in _iter_synthetic_records(manifest, root):
        if record.get("__unparseable__"):
            continue
        stats.items += 1
        for fname, bucket in (
            ("reviewer_state", stats.reviewer_states),
            ("safety_verdict", stats.safety_verdicts),
            ("generating_model", stats.generating_models),
        ):
            value = str(record.get(fname))
            bucket[value] = bucket.get(value, 0) + 1
    return stats
