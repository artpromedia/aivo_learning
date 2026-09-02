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
import re
from collections.abc import Collection, Iterable, Mapping
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from aivo_ml.corpus.manifest import CorpusManifest
from aivo_ml.corpus.source_cards import SourceCardLedger, card_digest, verify_decision
from aivo_ml.receipts import SigningKeyring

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


def collect_synthetic_stats(manifest: CorpusManifest, root: str | Path) -> SyntheticProvenanceStats:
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


# ── CC-28 — BEGIN released-record provenance chain ────────────────────
# Every record a release family ships carries an ENVELOPE naming the
# training-source card it rests on (id + exact version + the card digest
# the record was extracted under), the rights source it belongs to, the
# acquisition receipt (CC-24 landing zone) and the extraction /
# normalization receipt (CC-25) that produced it, and the source document
# it came from. At release time the chain is re-verified against the
# LIVE card ledger and the receipts on hand — a record whose card moved,
# whose decisions do not verify, whose card is revoked, or whose receipts
# are unknown is refused. Synthetic records additionally carry the
# item-level provenance fields above (``validate_item_provenance``).

RELEASE_ENVELOPE_REQUIRED_FIELDS: tuple[str, ...] = (
    "recordKind",
    "recordId",
    "sourceCardId",
    "sourceCardVersion",
    "sourceCardDigest",
    "rightsSourceId",
    "acquisitionReceiptDigest",
    "extractionReceiptDigest",
    "sourceDocumentId",
)

_DIGEST_RE = re.compile(r"^sha256:[0-9a-f]{64}$")
_RECORD_ID_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._:@+-]{0,199}$")


def envelope_issues(record: Mapping[str, Any], where: str) -> list[str]:
    """Shape problems with one record's provenance envelope."""
    issues: list[str] = []
    for name in RELEASE_ENVELOPE_REQUIRED_FIELDS:
        if name not in record:
            issues.append(f"{where}:missing:{name}")
            continue
        value = record[name]
        if not isinstance(value, str) or not value.strip():
            issues.append(f"{where}:empty:{name}")
    record_id = record.get("recordId")
    if isinstance(record_id, str) and record_id and not _RECORD_ID_RE.match(record_id):
        issues.append(f"{where}:invalid:recordId")
    for name in ("sourceCardDigest", "acquisitionReceiptDigest", "extractionReceiptDigest"):
        value = record.get(name)
        if isinstance(value, str) and value and not _DIGEST_RE.match(value):
            issues.append(f"{where}:invalid:{name}")
    if record.get("dataOrigin") == "synthetic":
        issues.extend(validate_item_provenance(dict(record), where))
    return issues


def provenance_chain_issues(
    record: Mapping[str, Any],
    source_cards: SourceCardLedger,
    known_receipt_digests: Collection[str],
    where: str,
    keyring: SigningKeyring | None = None,
) -> list[str]:
    """Why this record's chain does NOT verify against the live ledger and
    the receipts on hand (empty = verified). Runs AFTER :func:`envelope_issues`.

    * the card ``(sourceCardId, sourceCardVersion)`` must be CURRENT
      (present, unambiguous, not superseded);
    * its digest must equal ``sourceCardDigest`` — the record was extracted
      under exactly this card revision;
    * the card must not be revoked (directly or via an ancestor);
    * every decision event on the card must verify with the keyring (no
      keyring ⇒ ``decision-unverifiable``, never a silent pass);
    * the acquisition and extraction receipt digests must be among the
      receipts handed to the release (an unknown receipt is not evidence).
    """
    issues: list[str] = []
    sid = str(record.get("sourceCardId", ""))
    ver = str(record.get("sourceCardVersion", ""))
    stored = source_cards.current(sid, ver)
    if stored is None:
        return [f"{where}:source-card-not-current:{sid}@{ver}"]
    card = stored["card"]
    if card_digest(card) != record.get("sourceCardDigest"):
        issues.append(f"{where}:source-card-digest-mismatch:{sid}@{ver}")
    registry = stored["registry"]
    if registry.get("state") == "revoked":
        via = registry.get("revokedViaAncestor")
        issues.append(f"{where}:source-card-revoked:{sid}@{ver}" + (f":via:{via}" if via else ""))
    for event in card.get("decisions") or []:
        if not isinstance(event, dict):
            issues.append(f"{where}:decision-malformed:{sid}@{ver}")
            continue
        problems = verify_decision(event, keyring)
        for problem in problems:
            issues.append(f"{where}:decision-{problem}:{sid}@{ver}:{event.get('eventId')}")
    known = set(known_receipt_digests)
    for name in ("acquisitionReceiptDigest", "extractionReceiptDigest"):
        digest = record.get(name)
        if digest not in known:
            issues.append(f"{where}:{name}:unknown-receipt")
    return issues


# ── CC-28 — END released-record provenance chain ──────────────────────
