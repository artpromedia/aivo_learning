"""Base-model approval ladder — distinct, dated, attributable, signed.

The approval state machine for an acquired snapshot:

    metadata_unverified → security_reviewed → license_reviewed
        → benchmark_qualified → approved_for_adaptation

Rules (all fail-closed):

  * ACQUISITION CODE NEVER ADVANCES THE STATE. ``acquire()`` writes
    ``metadata_unverified`` and nothing in this package exposes a way for
    an automated path to reach ``approved_for_adaptation`` — advancing
    requires an :class:`ApprovalRecord`, which requires a signer.
  * Legal (license), security, educational (benchmark) and release
    approvals are DISTINCT states with distinct review kinds; one review
    cannot stand in for another.
  * A record is a dated, attributable, SIGNED decision linked to the
    immutable snapshot by snapshotId AND weightsDigest — an approval
    cannot be re-pointed at different bytes.
  * States advance one rung at a time, in order. Skipping a rung is
    refused.
  * A license string in repo metadata ("license: apache-2.0") approves
    NOTHING: license_reviewed requires a human reviewer over the frozen
    license text digest.
  * The training-config APPROVED_BASE_MODELS registry stays EMPTY until a
    valid approved_for_adaptation record exists; nothing here writes it.

Stdlib-only.
"""
from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Any

from aivo_ml.acquisition.receipts import (
    payload_digest,
    sign_document,
    verify_document_signature,
)
from aivo_ml.receipts import SigningKeyring

APPROVAL_STATES: tuple[str, ...] = (
    "metadata_unverified",
    "security_reviewed",
    "license_reviewed",
    "benchmark_qualified",
    "approved_for_adaptation",
)

#: The review kind each ADVANCE requires (target state → kind).
REQUIRED_REVIEW_KIND: dict[str, str] = {
    "security_reviewed": "security",
    "license_reviewed": "legal",
    "benchmark_qualified": "educational",
    "approved_for_adaptation": "release",
}

_DIGEST_RE = re.compile(r"^sha256:[0-9a-f]{64}$")
_RFC3339_RE = re.compile(
    r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$"
)


def next_state(current: str) -> str | None:
    try:
        idx = APPROVAL_STATES.index(current)
    except ValueError:
        return None
    return APPROVAL_STATES[idx + 1] if idx + 1 < len(APPROVAL_STATES) else None


@dataclass
class ApprovalRecord:
    """One dated, attributable, signed approval decision."""

    snapshot_id: str
    weights_digest: str
    from_state: str
    to_state: str
    review_kind: str
    reviewer: str
    decided_at: str
    rationale: str
    #: sign_document block; a record without one is INVALID, never pending.
    signature: dict[str, Any] | None = None

    def payload(self) -> dict[str, Any]:
        return {
            "snapshotId": self.snapshot_id,
            "weightsDigest": self.weights_digest,
            "fromState": self.from_state,
            "toState": self.to_state,
            "reviewKind": self.review_kind,
            "reviewer": self.reviewer,
            "decidedAt": self.decided_at,
            "rationale": self.rationale,
        }

    def to_dict(self) -> dict[str, Any]:
        doc = self.payload()
        if self.signature is not None:
            doc["signature"] = dict(self.signature)
        return doc

    def digest(self) -> str:
        return payload_digest(self.to_dict())

    def sign(self, keyring: SigningKeyring | None = None) -> None:
        self.signature = sign_document(self.payload(), self.reviewer, keyring)

    def validate(self, keyring: SigningKeyring | None = None) -> list[str]:
        """Every problem at once; empty = a valid, usable approval."""
        issues: list[str] = []
        if not self.snapshot_id.strip():
            issues.append("missing:snapshotId")
        if not _DIGEST_RE.match(self.weights_digest or ""):
            issues.append("invalid:weightsDigest")
        if self.from_state not in APPROVAL_STATES:
            issues.append(f"unknown-from-state:{self.from_state!r}")
        if self.to_state not in APPROVAL_STATES:
            issues.append(f"unknown-to-state:{self.to_state!r}")
        if self.from_state in APPROVAL_STATES and self.to_state != next_state(self.from_state):
            issues.append(
                f"state-skip:{self.from_state}->{self.to_state}: states advance "
                "one rung at a time, in order"
            )
        required_kind = REQUIRED_REVIEW_KIND.get(self.to_state)
        if required_kind is not None and self.review_kind != required_kind:
            issues.append(
                f"wrong-review-kind:{self.review_kind!r}: advancing to "
                f"{self.to_state} requires a {required_kind} review — reviews "
                "are distinct and not interchangeable"
            )
        if not self.reviewer.strip():
            issues.append("missing:reviewer — an approval must be attributable")
        if not _RFC3339_RE.match(self.decided_at or ""):
            issues.append("invalid:decidedAt — an approval must be dated")
        if not self.rationale.strip():
            issues.append("missing:rationale")
        if self.signature is None:
            issues.append("unsigned-approval: an approval must be signed")
        else:
            issues.extend(verify_document_signature(self.payload(), self.signature, keyring))
        return issues


def apply_approval(
    snapshot: dict[str, Any],
    record: ApprovalRecord,
    keyring: SigningKeyring | None = None,
) -> dict[str, Any]:
    """Advance a snapshot document's approvalState with a VALID record.

    Fail-closed: the record must validate (signed, dated, attributable,
    right review kind, single-rung advance) AND must bind to THIS
    snapshot's id and weights digest. Returns a NEW snapshot dict; the
    input is not mutated.
    """
    issues = record.validate(keyring)
    if record.snapshot_id != snapshot.get("snapshotId"):
        issues.append(
            f"snapshot-mismatch:{record.snapshot_id!r}!={snapshot.get('snapshotId')!r}"
        )
    if record.weights_digest != snapshot.get("weightsDigest"):
        issues.append("weights-digest-mismatch: approval bound to different bytes")
    current = snapshot.get("approvalState", "metadata_unverified")
    if record.from_state != current:
        issues.append(f"stale-approval:from-state {record.from_state!r} != current {current!r}")
    if issues:
        raise ApprovalRefused(issues)
    advanced = dict(snapshot)
    advanced["approvalState"] = record.to_state
    approvals = list(snapshot.get("approvals", []))
    approvals.append(record.to_dict())
    advanced["approvals"] = approvals
    return advanced


class ApprovalRefused(ValueError):
    """Fail-closed refusal; carries the full issue list."""

    def __init__(self, issues: list[str]):
        super().__init__("approval refused: " + "; ".join(issues))
        self.issues = issues
