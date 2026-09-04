"""Corpus acquisition receipts + exclusion/failure ledger (CC-24).

Extends the base-model receipt discipline (``receipts.py``): every run
writes ONE signed receipt naming exactly what happened — the plan digest
it obeyed, every source card / version / digest / terms snapshot it
touched, every object it landed (content address, size, media type, HTTP
status, canonical URLs without queries, redirect hosts, ETag /
Last-Modified, retrieval UTC, reproducibility headers, checksum and
signature verification, attempts and retry history, connector / parser
versions), the budgets it consumed, and the digest of the exclusion
ledger — plus an outcome that CANNOT overstate:

  * ``completed`` only when every planned object of every entry landed
    and nothing was refused, failed or cancelled;
  * ``partial`` when some landed and some did not (or landed bytes that
    diverge from what reviewers approved and must re-enter review);
  * ``failed`` when nothing landed; ``cancelled`` when the run was cancelled.

``validate()`` re-derives the outcome from the entries and refuses a
receipt whose claimed outcome is more favourable than its own rows; the
credential scan, canonical-URL rule and signature check of the base
receipt apply unchanged. Digest convention: ``digest_of(<whole document>)``,
the same value CC-28's release gate computes for ``--receipts``.

Stdlib-only.
"""

from __future__ import annotations

import hashlib
import json
import re
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any
from urllib.parse import urlsplit

from aivo_ml.acquisition.receipts import (
    find_credential_material,
    payload_digest,
    sign_document,
    verify_document_signature,
)
from aivo_ml.receipts import SigningKeyring

CORPUS_RECEIPT_VERSION = "1.0.0"
CORPUS_ACQUISITION_OUTCOMES: tuple[str, ...] = ("completed", "partial", "failed", "cancelled")
ENTRY_OUTCOMES: tuple[str, ...] = (
    "landed",
    "landed_review_required",
    "partial",
    "refused",
    "failed",
    "cancelled",
)
EXCLUSION_KINDS: tuple[str, ...] = ("refused", "failed", "excluded", "cancelled")

_DIGEST_RE = re.compile(r"^sha256:[0-9a-f]{64}$")
_SHA256_RE = re.compile(r"^[0-9a-f]{64}$")
_RFC3339_RE = re.compile(r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$")
_RUN_ID_RE = re.compile(r"^acqrun-[0-9a-f]{16,32}$")


def canonical_url_issues(url: str | None, label: str) -> list[str]:
    """A receipt URL is scheme+host+path ONLY: no query, no fragment, no userinfo."""
    if url is None:
        return []
    parts = urlsplit(url)
    issues: list[str] = []
    if not parts.scheme or not parts.netloc:
        issues.append(f"{label}:not-absolute")
    if parts.query or parts.fragment:
        issues.append(f"{label}:query-or-fragment-present")
    if "@" in parts.netloc:
        issues.append(f"{label}:userinfo-present")
    return issues


# ── Exclusion ledger ─────────────────────────────────────────────────


@dataclass(frozen=True)
class ExclusionRow:
    run_id: str
    entry_id: str
    source_card_id: str
    source_card_version: str
    kind: str
    reason: str
    at_utc: str
    object_ref: str | None = None
    detail: str = ""

    def to_dict(self) -> dict[str, Any]:
        return {
            "runId": self.run_id,
            "entryId": self.entry_id,
            "sourceCardId": self.source_card_id,
            "sourceCardVersion": self.source_card_version,
            "objectRef": self.object_ref,
            "kind": self.kind,
            "reason": self.reason,
            "detail": self.detail,
            "atUtc": self.at_utc,
        }


def ledger_lines(rows: list[ExclusionRow]) -> list[str]:
    return [
        json.dumps(r.to_dict(), sort_keys=True, separators=(",", ":"), ensure_ascii=False)
        for r in rows
    ]


def ledger_sha256(lines: list[str]) -> str:
    return hashlib.sha256(("\n".join(lines) + ("\n" if lines else "")).encode("utf-8")).hexdigest()


# ── Receipt ──────────────────────────────────────────────────────────


@dataclass
class CorpusAcquisitionReceipt:
    run_id: str
    plan_id: str
    plan_digest: str
    started_at: str
    finished_at: str = ""
    outcome: str = "failed"
    cancelled: bool = False
    #: Refusal issues when nothing ran (plan / store refused). Never blank then.
    issues: list[str] = field(default_factory=list)
    entries: list[dict[str, Any]] = field(default_factory=list)
    budgets_planned: dict[str, Any] = field(default_factory=dict)
    budgets_consumed: dict[str, Any] = field(default_factory=dict)
    landing_zone: dict[str, Any] = field(default_factory=dict)
    exclusion_ledger_sha256: str | None = None
    exclusion_count: int = 0
    checkpoint_sha256: str | None = None
    fixture_mode: bool = False
    unsigned_allowed: bool = False
    resumed: bool = False
    acquired_by: str = "ml/src/aivo_ml/acquisition/corpus_downloader.py"
    downloader_version: str = "1.0.0"
    acquiring_commit: str = "unknown"
    container_digest: str = "not-recorded:bare-host-run"
    notes: list[str] = field(default_factory=list)
    signature: dict[str, Any] | None = None

    def to_dict(self) -> dict[str, Any]:
        doc: dict[str, Any] = {
            "receiptVersion": CORPUS_RECEIPT_VERSION,
            "receiptKind": "corpus-acquisition",
            "runId": self.run_id,
            "planId": self.plan_id,
            "planDigest": self.plan_digest,
            "startedAt": self.started_at,
            "finishedAt": self.finished_at,
            "outcome": self.outcome,
            "cancelled": self.cancelled,
            "issues": list(self.issues),
            "entries": [dict(e) for e in self.entries],
            "budgetsPlanned": dict(self.budgets_planned),
            "budgetsConsumed": dict(self.budgets_consumed),
            "landingZone": dict(self.landing_zone),
            "exclusionLedgerSha256": self.exclusion_ledger_sha256,
            "exclusionCount": self.exclusion_count,
            "checkpointSha256": self.checkpoint_sha256,
            "fixtureMode": self.fixture_mode,
            "unsignedAllowed": self.unsigned_allowed,
            "resumed": self.resumed,
            "acquiredBy": self.acquired_by,
            "downloaderVersion": self.downloader_version,
            "acquiringCommit": self.acquiring_commit,
            "containerDigest": self.container_digest,
            "notes": list(self.notes),
        }
        if self.signature is not None:
            doc["signature"] = dict(self.signature)
        return doc

    def payload(self) -> dict[str, Any]:
        doc = self.to_dict()
        doc.pop("signature", None)
        return doc

    def digest(self) -> str:
        """digest_of(<whole document>) — what CC-28 computes for ``--receipts``."""
        return payload_digest(self.to_dict())

    def sign(self, signer: str, keyring: SigningKeyring | None = None) -> None:
        self.signature = sign_document(self.payload(), signer, keyring)

    @classmethod
    def from_dict(cls, raw: dict[str, Any]) -> CorpusAcquisitionReceipt:
        return cls(
            run_id=str(raw.get("runId", "")),
            plan_id=str(raw.get("planId", "")),
            plan_digest=str(raw.get("planDigest", "")),
            started_at=str(raw.get("startedAt", "")),
            finished_at=str(raw.get("finishedAt", "")),
            outcome=str(raw.get("outcome", "")),
            cancelled=bool(raw.get("cancelled", False)),
            issues=list(raw.get("issues") or []),
            entries=[dict(e) for e in raw.get("entries") or []],
            budgets_planned=dict(raw.get("budgetsPlanned") or {}),
            budgets_consumed=dict(raw.get("budgetsConsumed") or {}),
            landing_zone=dict(raw.get("landingZone") or {}),
            exclusion_ledger_sha256=raw.get("exclusionLedgerSha256"),
            exclusion_count=int(raw.get("exclusionCount", 0)),
            checkpoint_sha256=raw.get("checkpointSha256"),
            fixture_mode=bool(raw.get("fixtureMode", False)),
            unsigned_allowed=bool(raw.get("unsignedAllowed", False)),
            resumed=bool(raw.get("resumed", False)),
            acquired_by=str(raw.get("acquiredBy", "")),
            downloader_version=str(raw.get("downloaderVersion", "")),
            acquiring_commit=str(raw.get("acquiringCommit", "")),
            container_digest=str(raw.get("containerDigest", "")),
            notes=list(raw.get("notes") or []),
            signature=dict(raw["signature"]) if raw.get("signature") else None,
        )

    # -- honesty --------------------------------------------------------

    def derived_outcome(self) -> str:
        """The outcome the rows support — the claimed outcome may never be better."""
        if self.cancelled:
            return "cancelled"
        if not self.entries:
            return "failed"
        outcomes = [str(e.get("outcome")) for e in self.entries]
        landed_any = any(int((e.get("counts") or {}).get("landed", 0)) > 0 for e in self.entries)
        if all(o == "landed" for o in outcomes) and not any(
            k in ("refused", "failed", "cancelled") for k in self._exclusion_kinds()
        ):
            return "completed"
        return "partial" if landed_any else "failed"

    def _exclusion_kinds(self) -> list[str]:
        kinds: list[str] = []
        for entry in self.entries:
            kinds.extend(str(x.get("kind")) for x in entry.get("exclusions") or [])
        return kinds

    def validate(self) -> list[str]:
        issues: list[str] = []
        if not _RUN_ID_RE.match(self.run_id):
            issues.append("invalid:runId")
        if not self.plan_id.strip():
            issues.append("missing:planId")
        if not _DIGEST_RE.match(self.plan_digest or ""):
            issues.append("invalid:planDigest")
        if self.outcome not in CORPUS_ACQUISITION_OUTCOMES:
            issues.append(f"invalid:outcome:{self.outcome!r}")
        for name, when in (("startedAt", self.started_at), ("finishedAt", self.finished_at)):
            if not _RFC3339_RE.match(when or ""):
                issues.append(f"invalid:{name}")
        if self.outcome == "failed" and not self.entries and not self.issues:
            issues.append("failed-without-issues")
        derived = self.derived_outcome()
        rank = {"failed": 0, "cancelled": 0, "partial": 1, "completed": 2}
        if self.outcome in rank and derived in rank and rank[self.outcome] > rank[derived]:
            issues.append(f"outcome-overstated:{self.outcome}>{derived}")
        if self.cancelled and self.outcome != "cancelled":
            issues.append("cancelled-run-must-report-cancelled")
        if self.outcome == "completed":
            if not self.entries:
                issues.append("completed-without-entries")
            if self.signature is None and not self.unsigned_allowed:
                issues.append("completed-without-signature")
        if (
            not self.landing_zone.get("authoritative", False)
            and not self.fixture_mode
            and self.outcome != "failed"
        ):
            issues.append("non-authoritative-landing-zone-without-fixture-mode")
        if (
            self.landing_zone.get("authoritative")
            and self.landing_zone.get("encryptionAtRest") != "sse-kms"
        ):
            issues.append("authoritative-landing-zone-not-encrypted")
        if self.exclusion_ledger_sha256 is not None and not _SHA256_RE.match(
            self.exclusion_ledger_sha256
        ):
            issues.append("invalid:exclusionLedgerSha256")
        for i, entry in enumerate(self.entries):
            where = f"entries[{i}]"
            if entry.get("outcome") not in ENTRY_OUTCOMES:
                issues.append(f"{where}.outcome:invalid:{entry.get('outcome')!r}")
            counts = entry.get("counts") or {}
            planned, landed = int(counts.get("planned", 0)), int(counts.get("landed", 0))
            if entry.get("outcome") in ("landed", "landed_review_required") and (
                planned == 0 or landed != planned
            ):
                issues.append(f"{where}:landed-outcome-with-incomplete-counts:{landed}/{planned}")
            if entry.get("outcome") == "landed" and entry.get("divergence"):
                issues.append(f"{where}:landed-with-divergence-must-be-review-required")
            if not _DIGEST_RE.match(str(entry.get("sourceCardDigest", ""))):
                issues.append(f"{where}.sourceCardDigest:invalid")
            if not _SHA256_RE.match(str(entry.get("termsSnapshotSha256", ""))):
                issues.append(f"{where}.termsSnapshotSha256:invalid")
            for j, obj in enumerate(entry.get("objects") or []):
                ow = f"{where}.objects[{j}]"
                if not _SHA256_RE.match(str(obj.get("sha256", ""))):
                    issues.append(f"{ow}.sha256:invalid")
                key = str(obj.get("objectKey", ""))
                expected = f"raw/{entry.get('sourceCardId')}/{entry.get('sourceCardVersion')}/{obj.get('sha256')}"
                if key != expected:
                    issues.append(f"{ow}.objectKey:not-content-addressed")
                issues.extend(canonical_url_issues(obj.get("requestedUrl"), f"{ow}.requestedUrl"))
                issues.extend(canonical_url_issues(obj.get("finalUrl"), f"{ow}.finalUrl"))
                if int(obj.get("byteSize", -1)) < 0:
                    issues.append(f"{ow}.byteSize:invalid")
                if not _RFC3339_RE.match(str(obj.get("retrievedAtUtc", ""))):
                    issues.append(f"{ow}.retrievedAtUtc:invalid")
            for j, row in enumerate(entry.get("exclusions") or []):
                if row.get("kind") not in EXCLUSION_KINDS:
                    issues.append(f"{where}.exclusions[{j}].kind:invalid")
        for hit in find_credential_material(self.to_dict()):
            issues.append(f"credential-material-in-receipt:{hit}")
        return issues

    def verify(self, keyring: SigningKeyring | None = None) -> list[str]:
        """validate() plus the signature check with the given keyring."""
        issues = self.validate()
        if self.signature is None:
            issues.append("missing:signature")
        else:
            issues.extend(verify_document_signature(self.payload(), self.signature, keyring))
        return issues


def write_corpus_receipt(path: str | Path, receipt: CorpusAcquisitionReceipt) -> Path:
    """Persist; refuses (fail-closed) if credential material is present."""
    leaks = [i for i in receipt.validate() if i.startswith("credential-material")]
    if leaks:
        raise ValueError("refusing to write receipt with credential material: " + "; ".join(leaks))
    target = Path(path)
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(
        json.dumps(receipt.to_dict(), indent=2, sort_keys=True) + "\n", encoding="utf-8"
    )
    return target


def load_corpus_receipt(path: str | Path) -> CorpusAcquisitionReceipt:
    return CorpusAcquisitionReceipt.from_dict(json.loads(Path(path).read_text(encoding="utf-8")))
