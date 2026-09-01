"""Dataset rights ledger — the per-source record release gates run on.

EXTENDS the existing corpus system (manifest.py stays the corpus system
of record): a :class:`SourceRights` row references a ``CorpusSource`` by
id and carries the governance facts the dataset-release gates need —
ownership, origin, the legal basis, commercial-training permission,
child-data status, consent basis, permitted purposes, retention/deletion
rules, jurisdiction, reviewer + date, source and document hashes, and
revocation status. Nothing here duplicates the license allowlist logic in
manifest.py; the release gates consume BOTH.

A pseudonymous learner ID alone does not make a record de-identified:
``pseudonymized_only`` deliberately counts as identifiable child data.

Stdlib-only; issue-list ``validate()`` (house convention).
"""

from __future__ import annotations

import hashlib
import json
import re
from dataclasses import dataclass, field
from typing import Any

CHILD_DATA_STATUSES: tuple[str, ...] = ("none", "possible", "present")
COMMERCIAL_PERMISSIONS: tuple[str, ...] = ("granted", "unclear", "denied")
CONSENT_BASES: tuple[str, ...] = (
    "not-applicable-no-personal-data",
    "public-domain",
    "license-grant",
    "contractual-grant",
    "verified-parental-consent",
    "school-authorization",
)
BEHAVIORAL_GRANULARITIES: tuple[str, ...] = ("none", "aggregated", "exact")
COPYRIGHT_REVIEW_STATES: tuple[str, ...] = ("not-applicable", "reviewed-cleared", "unreviewed")

_RFC3339_DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}")
_SHA256_RE = re.compile(r"^[0-9a-f]{64}$")
_SOURCE_CARD_ID_RE = re.compile(r"^[a-z0-9][a-z0-9._:-]{2,63}$")

#: The purpose a TRAINING release requires; its absence fails closed.
TRAINING_PURPOSE = "model_training"


def _canonical(payload: Any) -> str:
    return json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False)


@dataclass(frozen=True)
class SourceRights:
    """Governance facts for ONE corpus source (references manifest.py)."""

    source_id: str
    owner: str
    origin: str
    #: SPDX id, allowlist token, or contract reference — mirrors the
    #: manifest source's license; the release gate cross-checks the two.
    license_or_grant: str
    commercial_training_permission: str
    child_data_status: str
    consent_basis: str
    permitted_purposes: tuple[str, ...]
    retention_rule: str
    deletion_rule: str
    jurisdiction: str
    reviewer: str
    review_date: str
    #: sha256 (bare hex) of the source's canonical byte stream.
    source_hash: str
    included_document_hashes: tuple[str, ...] = ()
    excluded_document_hashes: tuple[str, ...] = ()
    revoked: bool = False
    #: Records with ONLY a pseudonymous learner id are still identifiable.
    pseudonymized_only: bool = False
    contains_raw_photographs: bool = False
    contains_raw_voice_recordings: bool = False
    behavioral_history_granularity: str = "none"
    copyrighted_textbook_review: str = "not-applicable"
    unresolved_deletion_requests: int = 0
    notes: str = ""
    #: The training-source card (CC-11) this rights record rests on —
    #: ``sourceId`` + exact ``version``. REQUIRED for every real-origin
    #: manifest source (release_gates.py); synthetic sources are governed
    #: by provenance.py instead.
    source_card_id: str | None = None
    source_card_version: str | None = None
    #: Descendant card source ids EXPLICITLY excluded at extraction — the
    #: only way a collection may enter a manifest while one of its items
    #: is ineligible (a collection cannot launder an item).
    excluded_source_ids: tuple[str, ...] = ()

    def to_dict(self) -> dict[str, Any]:
        return {
            "sourceId": self.source_id,
            "owner": self.owner,
            "origin": self.origin,
            "licenseOrGrant": self.license_or_grant,
            "commercialTrainingPermission": self.commercial_training_permission,
            "childDataStatus": self.child_data_status,
            "consentBasis": self.consent_basis,
            "permittedPurposes": list(self.permitted_purposes),
            "retentionRule": self.retention_rule,
            "deletionRule": self.deletion_rule,
            "jurisdiction": self.jurisdiction,
            "reviewer": self.reviewer,
            "reviewDate": self.review_date,
            "sourceHash": self.source_hash,
            "includedDocumentHashes": list(self.included_document_hashes),
            "excludedDocumentHashes": list(self.excluded_document_hashes),
            "revoked": self.revoked,
            "pseudonymizedOnly": self.pseudonymized_only,
            "containsRawPhotographs": self.contains_raw_photographs,
            "containsRawVoiceRecordings": self.contains_raw_voice_recordings,
            "behavioralHistoryGranularity": self.behavioral_history_granularity,
            "copyrightedTextbookReview": self.copyrighted_textbook_review,
            "unresolvedDeletionRequests": self.unresolved_deletion_requests,
            "notes": self.notes,
            "sourceCardId": self.source_card_id,
            "sourceCardVersion": self.source_card_version,
            "excludedSourceIds": list(self.excluded_source_ids),
        }

    def digest(self) -> str:
        return "sha256:" + hashlib.sha256(_canonical(self.to_dict()).encode("utf-8")).hexdigest()

    def validate(self) -> list[str]:
        """Every RECORD-SHAPE problem at once. Release-gate policy
        decisions (e.g. 'unclear permission blocks release') live in
        release_gates.py — this validates that the facts are present."""
        issues: list[str] = []
        sid = self.source_id
        if not sid.strip():
            issues.append("missing:sourceId")
        for label, value in (
            ("owner", self.owner),
            ("origin", self.origin),
            ("licenseOrGrant", self.license_or_grant),
            ("retentionRule", self.retention_rule),
            ("deletionRule", self.deletion_rule),
            ("jurisdiction", self.jurisdiction),
            ("reviewer", self.reviewer),
        ):
            if not value.strip():
                issues.append(f"{sid}:missing:{label}")
        if self.commercial_training_permission not in COMMERCIAL_PERMISSIONS:
            issues.append(
                f"{sid}:invalid:commercialTrainingPermission:{self.commercial_training_permission!r}"
            )
        if self.child_data_status not in CHILD_DATA_STATUSES:
            issues.append(f"{sid}:invalid:childDataStatus:{self.child_data_status!r}")
        if self.consent_basis not in CONSENT_BASES:
            issues.append(f"{sid}:invalid:consentBasis:{self.consent_basis!r}")
        if not self.permitted_purposes:
            issues.append(f"{sid}:missing:permittedPurposes")
        if not _RFC3339_DATE_RE.match(self.review_date or ""):
            issues.append(f"{sid}:invalid:reviewDate:{self.review_date!r}")
        if not _SHA256_RE.match(self.source_hash or ""):
            issues.append(f"{sid}:invalid:sourceHash")
        for label, hashes in (
            ("includedDocumentHashes", self.included_document_hashes),
            ("excludedDocumentHashes", self.excluded_document_hashes),
        ):
            for h in hashes:
                if not _SHA256_RE.match(h):
                    issues.append(f"{sid}:invalid:{label}:{h[:16]}…")
        if self.behavioral_history_granularity not in BEHAVIORAL_GRANULARITIES:
            issues.append(
                f"{sid}:invalid:behavioralHistoryGranularity:{self.behavioral_history_granularity!r}"
            )
        if self.copyrighted_textbook_review not in COPYRIGHT_REVIEW_STATES:
            issues.append(
                f"{sid}:invalid:copyrightedTextbookReview:{self.copyrighted_textbook_review!r}"
            )
        if self.unresolved_deletion_requests < 0:
            issues.append(f"{sid}:invalid:unresolvedDeletionRequests")
        if self.source_card_id is not None and not _SOURCE_CARD_ID_RE.match(self.source_card_id):
            issues.append(f"{sid}:invalid:sourceCardId:{self.source_card_id!r}")
        if (self.source_card_id is None) != (self.source_card_version is None):
            issues.append(f"{sid}:invalid:sourceCardId-and-sourceCardVersion-must-be-set-together")
        for excluded in self.excluded_source_ids:
            if not _SOURCE_CARD_ID_RE.match(excluded):
                issues.append(f"{sid}:invalid:excludedSourceIds:{excluded!r}")
        return issues


@dataclass
class RightsLedger:
    """Every source's rights record, keyed by source id."""

    records: dict[str, SourceRights] = field(default_factory=dict)

    def add(self, record: SourceRights) -> None:
        if record.source_id in self.records:
            raise ValueError(f"duplicate rights record for source {record.source_id!r}")
        self.records[record.source_id] = record

    def get(self, source_id: str) -> SourceRights | None:
        return self.records.get(source_id)

    def to_dict(self) -> dict[str, Any]:
        return {
            "records": {sid: r.to_dict() for sid, r in sorted(self.records.items())},
        }

    def digest(self) -> str:
        return "sha256:" + hashlib.sha256(_canonical(self.to_dict()).encode("utf-8")).hexdigest()

    def validate(self) -> list[str]:
        issues: list[str] = []
        for record in self.records.values():
            issues.extend(record.validate())
        return issues
