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

import hashlib
import re
from collections.abc import Iterable, Mapping
from dataclasses import dataclass, field
from typing import Any

from aivo_ml.acquisition.receipts import (
    payload_digest,
    sign_document,
    verify_document_signature,
)
from aivo_ml.receipts import SigningKeyring, keyring_from_env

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

#: CC-29: a TERMINAL rejection. Any of the four reviewers may record a
#: signed rejection from any rung; nothing advances from it, and a rejected
#: candidate is refused by acquisition, the bake-off planner and training
#: admission alike (``verify_ladder`` / ``candidate_registry``).
REJECTED_STATE = "rejected"

#: The four distinct review kinds of the ladder.
REVIEW_KINDS: tuple[str, ...] = ("security", "legal", "educational", "release")

#: CC-29: identities that are TOOLS, never reviewers. An approval signed
#: in the name of the acquisition code, a CLI, a bot or a service account
#: is self-approval and is refused.
TOOL_IDENTITY_PREFIXES: tuple[str, ...] = (
    "cli:",
    "tool:",
    "bot:",
    "agent:",
    "svc:",
    "service:",
    "ml/scripts/",
    "ml/src/",
)

_DIGEST_RE = re.compile(r"^sha256:[0-9a-f]{64}$")
_RFC3339_RE = re.compile(r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$")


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
        if self.to_state == REJECTED_STATE:
            # CC-29: a rejection is terminal and may be recorded from any
            # rung by any of the four reviewers; it never needs a rung order.
            if self.review_kind not in REVIEW_KINDS:
                issues.append(
                    f"wrong-review-kind:{self.review_kind!r}: a rejection must be "
                    "signed by a security, legal, educational or release reviewer"
                )
        else:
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
        if self.reviewer.strip() and is_tool_identity(self.reviewer):
            issues.append(
                f"self-approval:{self.reviewer!r}: an approval must be signed by a "
                "human reviewer, never by acquisition tooling"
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
        issues.append(f"snapshot-mismatch:{record.snapshot_id!r}!={snapshot.get('snapshotId')!r}")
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


# ── CC-29: separation of duties, self-approval, rejection, ladder verdict ──


def normalize_identity(identity: Any) -> str:
    return str(identity or "").strip().lower()


def identity_digest(identity: Any) -> str:
    """Evidence-safe reviewer reference: sha256 of the normalised id (16 hex).
    Reviewer ids may be e-mail addresses; evidence bundles carry the digest."""
    return hashlib.sha256(normalize_identity(identity).encode("utf-8")).hexdigest()[:16]


def is_tool_identity(identity: Any) -> bool:
    """True for the acquisition code path, CLIs, bots and service accounts."""
    norm = normalize_identity(identity)
    if not norm:
        return False
    return any(norm.startswith(prefix) for prefix in TOOL_IDENTITY_PREFIXES)


def snapshot_tool_identities(snapshot: Mapping[str, Any]) -> set[str]:
    """Every identity the snapshot itself names as its producer: the
    capturing tool, the document signer, and — when recorded — the human
    operator who ran the acquisition (``acquiredByOperator``). None of them
    may approve the snapshot they produced."""
    ids: set[str] = set()
    for key in ("capturedBy", "acquiredByOperator", "acquiredBy"):
        if snapshot.get(key):
            ids.add(normalize_identity(snapshot[key]))
    signature = snapshot.get("signature")
    if isinstance(signature, Mapping) and signature.get("signer"):
        ids.add(normalize_identity(signature["signer"]))
    return {i for i in ids if i}


def ladder_governance_issues(
    snapshot: Mapping[str, Any],
    record: ApprovalRecord,
    excluded_reviewers: Iterable[str] = (),
) -> list[str]:
    """Separation-of-duties checks for ONE record against the snapshot's
    existing approvals: no self-approval, no tool identity, and a reviewer
    who already signed another rung of this snapshot may not sign again.
    Every problem at once; empty = acceptable."""
    issues: list[str] = []
    reviewer = normalize_identity(record.reviewer)
    if not reviewer:
        return ["missing:reviewer — an approval must be attributable"]
    if is_tool_identity(reviewer):
        issues.append(f"self-approval:{record.reviewer!r}: acquisition tooling can never approve")
    producers = snapshot_tool_identities(snapshot) | {
        normalize_identity(x) for x in excluded_reviewers if normalize_identity(x)
    }
    if reviewer in producers:
        issues.append(
            f"self-approval:{record.reviewer!r}: the identity that produced or "
            "signed this acquisition may not approve it"
        )
    for i, prior in enumerate(snapshot.get("approvals") or []):
        if not isinstance(prior, Mapping):
            continue
        if normalize_identity(prior.get("reviewer")) == reviewer:
            issues.append(
                f"reviewer-not-distinct:{prior.get('reviewKind')}->{record.review_kind}: "
                f"the reviewer of approval[{i}] may not sign another rung of the "
                "same snapshot — security, legal, educational and release reviews "
                "need distinct signed reviewers"
            )
    return issues


def apply_approval_governed(
    snapshot: dict[str, Any],
    record: ApprovalRecord,
    keyring: SigningKeyring | None = None,
    excluded_reviewers: Iterable[str] = (),
) -> dict[str, Any]:
    """:func:`apply_approval` PLUS separation of duties (CC-29).

    The governed path every CLI and service uses. ``apply_approval`` stays
    the mechanical rung-advance; a ladder assembled without this check is
    still caught downstream by :func:`verify_ladder`, which every consumer
    (bake-off planner, training admission) runs before trusting a state.
    """
    issues = ladder_governance_issues(snapshot, record, excluded_reviewers)
    if issues:
        raise ApprovalRefused(issues)
    return apply_approval(snapshot, record, keyring)


@dataclass
class LadderVerdict:
    """What a snapshot document's approval chain actually supports.

    ``verified_state`` counts only rungs whose signature VERIFIED under the
    configured keyring; ``provisional_state`` also counts rungs that could
    not be verified because no keyring is configured (never rungs that are
    structurally invalid). A consumer with a keyring uses
    ``verified_state``; without one the honest answer is BLOCKED_REAL_ENV.
    """

    declared_state: str
    verified_state: str
    provisional_state: str
    signature_verifiable: bool
    rejected: bool
    distinct_reviewers: bool
    self_approval: bool
    structural_issues: list[str] = field(default_factory=list)
    signature_issues: list[str] = field(default_factory=list)
    rungs: list[dict[str, Any]] = field(default_factory=list)

    @property
    def issues(self) -> list[str]:
        return [*self.structural_issues, *self.signature_issues]

    def to_dict(self) -> dict[str, Any]:
        return {
            "declaredState": self.declared_state,
            "verifiedState": self.verified_state,
            "provisionalState": self.provisional_state,
            "signatureVerifiable": self.signature_verifiable,
            "rejected": self.rejected,
            "distinctReviewers": self.distinct_reviewers,
            "selfApproval": self.self_approval,
            "structuralIssues": list(self.structural_issues),
            "signatureIssues": list(self.signature_issues),
            "rungs": [dict(r) for r in self.rungs],
        }


def _record_from_mapping(doc: Any) -> ApprovalRecord | None:
    if not isinstance(doc, Mapping):
        return None
    fields = {
        "snapshotId": "snapshot_id",
        "weightsDigest": "weights_digest",
        "fromState": "from_state",
        "toState": "to_state",
        "reviewKind": "review_kind",
        "reviewer": "reviewer",
        "decidedAt": "decided_at",
        "rationale": "rationale",
    }
    kwargs: dict[str, Any] = {}
    for key, attr in fields.items():
        value = doc.get(key)
        if not isinstance(value, str):
            return None
        kwargs[attr] = value
    signature = doc.get("signature")
    kwargs["signature"] = dict(signature) if isinstance(signature, Mapping) else None
    return ApprovalRecord(**kwargs)


_UNVERIFIABLE = "signature-unverifiable"


def verify_ladder(
    snapshot: Mapping[str, Any],
    keyring: SigningKeyring | None = None,
    excluded_reviewers: Iterable[str] = (),
) -> LadderVerdict:
    """Recompute the ladder state a snapshot document actually supports.

    Walks ``approvals`` in order and stops at the first rung that is
    structurally invalid (unsigned, bound to other bytes, out of order,
    wrong review kind, a tool identity, a reviewer who already signed
    another rung, or a signature that FAILS under the keyring). A rung
    whose signature merely cannot be checked (no keyring) counts toward
    ``provisional_state`` only. A declared ``approvalState`` the valid
    chain does not reach is reported, never trusted.
    """
    declared = str(snapshot.get("approvalState") or "")
    structural: list[str] = []
    sig_issues: list[str] = []
    rungs: list[dict[str, Any]] = []
    verified_state = APPROVAL_STATES[0]
    provisional_state = APPROVAL_STATES[0]
    # One keyring for the whole walk: the explicit one, else the environment
    # (the same fallback ``verify_document_signature`` applies) — so
    # "verifiable" and the per-rung verdicts can never disagree.
    keyring = keyring if keyring is not None else keyring_from_env()
    verifiable = keyring is not None
    rejected = False
    distinct = True
    self_approval = False

    signature = snapshot.get("signature")
    if not isinstance(signature, Mapping):
        structural.append("snapshot-document-unsigned")
    elif verifiable:
        payload = {k: v for k, v in snapshot.items() if k not in ("signature", "approvals")}
        payload["approvalState"] = APPROVAL_STATES[0]
        for problem in verify_document_signature(payload, dict(signature), keyring):
            structural.append(f"snapshot-document-signature:{problem}")
    else:
        sig_issues.append(f"snapshot-document-{_UNVERIFIABLE}: no keyring configured")

    producers = snapshot_tool_identities(snapshot) | {
        normalize_identity(x) for x in excluded_reviewers if normalize_identity(x)
    }
    seen_reviewers: dict[str, str] = {}
    expected_from = APPROVAL_STATES[0]
    approvals = snapshot.get("approvals") or []
    if not isinstance(approvals, list):
        structural.append("snapshot-document-approvals-not-list")
        approvals = []
    for i, doc in enumerate(approvals):
        record = _record_from_mapping(doc)
        if record is None:
            structural.append(f"approval[{i}]:malformed")
            break
        problems = record.validate(keyring)
        rung_sig_unverifiable = [p for p in problems if p.startswith(_UNVERIFIABLE)]
        rung_structural = [p for p in problems if not p.startswith(_UNVERIFIABLE)]
        if record.snapshot_id != snapshot.get("snapshotId"):
            rung_structural.append("snapshot-mismatch")
        if record.weights_digest != snapshot.get("weightsDigest"):
            rung_structural.append("weights-digest-mismatch: approval bound to different bytes")
        if record.from_state != expected_from:
            rung_structural.append(f"chain-break:{record.from_state!r}!={expected_from!r}")
        reviewer = normalize_identity(record.reviewer)
        if reviewer and (reviewer in producers or is_tool_identity(reviewer)):
            rung_structural.append(f"self-approval:{record.review_kind}")
            self_approval = True
        if reviewer and reviewer in seen_reviewers:
            rung_structural.append(
                f"reviewer-not-distinct:{seen_reviewers[reviewer]}->{record.review_kind}"
            )
            distinct = False
        valid = not rung_structural
        rungs.append(
            {
                "index": i,
                "reviewKind": record.review_kind,
                "fromState": record.from_state,
                "toState": record.to_state,
                "decidedAt": record.decided_at,
                "reviewerDigest": identity_digest(record.reviewer),
                "structurallyValid": valid,
                "signatureVerified": valid and verifiable and not rung_sig_unverifiable,
                "issues": [*rung_structural, *rung_sig_unverifiable],
            }
        )
        if not valid:
            structural.extend(f"approval[{i}]:{p}" for p in rung_structural)
            break
        sig_issues.extend(f"approval[{i}]:{p}" for p in rung_sig_unverifiable)
        seen_reviewers[reviewer] = record.review_kind
        provisional_state = record.to_state
        if not rung_sig_unverifiable:
            verified_state = record.to_state
        if record.to_state == REJECTED_STATE:
            rejected = True
            break
        expected_from = record.to_state
    if declared != provisional_state:
        structural.append(
            f"declared-state-not-supported-by-chain:{declared!r}!={provisional_state!r}"
        )
    return LadderVerdict(
        declared_state=declared,
        verified_state=verified_state,
        provisional_state=provisional_state,
        signature_verifiable=verifiable,
        rejected=rejected,
        distinct_reviewers=distinct,
        self_approval=self_approval,
        structural_issues=structural,
        signature_issues=sig_issues,
        rungs=rungs,
    )


def state_rank(state: str) -> int:
    """Position on the ladder; ``rejected`` and unknown states rank below zero."""
    try:
        return APPROVAL_STATES.index(state)
    except ValueError:
        return -1
