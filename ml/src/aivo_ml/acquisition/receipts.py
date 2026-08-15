"""Acquisition receipts — every acquisition attempt leaves evidence.

House rule extended from training (ml/src/aivo_ml/receipts.py): every
EXIT writes a receipt. A failed acquisition writes ``outcome:"failed"``
with the refusal issues; only an acquisition whose cache verified writes
``completed``. The receipt is a plain content-addressed document today —
signable later by the same keyring machinery training receipts use; the
absence of a signature field means UNSIGNED, never implied.

Credential hygiene is structural, not best-effort:
  * source URLs are reduced to scheme+host at construction
    (:func:`redact_source_url`) — path, query, fragment and userinfo are
    all dropped, so a presigned URL or ``?token=`` can never be stored;
  * ``validate()`` scans EVERY string in the serialized receipt for
    token-shaped material (hf_ tokens, Authorization headers, bearer
    values, userinfo URLs) and reports each hit — a receipt that might
    embed a credential fails closed.

Stdlib-only. CPU-proof status (honest): fully exercised by tests on CPU
with no network, including the fake-token leak test.
"""
from __future__ import annotations

import hashlib
import json
import re
from dataclasses import dataclass, field
from typing import Any
from urllib.parse import urlsplit

ACQUISITION_OUTCOMES: tuple[str, ...] = ("completed", "failed")

_DIGEST_RE = re.compile(r"^sha256:[0-9a-f]{64}$")
_RFC3339_RE = re.compile(
    r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$"
)
#: Token-shaped material that must never appear anywhere in a receipt.
_CREDENTIAL_RE = re.compile(
    r"hf_[A-Za-z0-9]{16,}"          # Hugging Face user access tokens
    r"|api_org_[A-Za-z0-9]{16,}"    # HF org tokens
    r"|(?i:authorization\s*[:=])"   # header dumps
    r"|(?i:bearer\s+[A-Za-z0-9._\-]{8,})"
    r"|(?i:[?&](?:token|access_token|x-amz-signature)=)"
    r"|://[^/\s]*@"                 # userinfo in any URL
)


def canonicalize(payload: Any) -> str:
    return json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False)


def redact_source_url(url: str) -> str:
    """Scheme+host ONLY. Everything that could carry a secret is dropped."""
    parts = urlsplit(url)
    host = parts.hostname or ""
    scheme = parts.scheme or ""
    if not scheme or not host:
        return ""
    return f"{scheme}://{host}"


def find_credential_material(payload: Any, path: str = "$") -> list[str]:
    """Every token-shaped string in a JSON-able payload, with its path."""
    hits: list[str] = []
    if isinstance(payload, str):
        if _CREDENTIAL_RE.search(payload):
            hits.append(path)
    elif isinstance(payload, dict):
        for key, value in payload.items():
            hits.extend(find_credential_material(value, f"{path}.{key}"))
    elif isinstance(payload, (list, tuple)):
        for i, value in enumerate(payload):
            hits.extend(find_credential_material(value, f"{path}[{i}]"))
    return hits


@dataclass
class AcquisitionReceipt:
    """What one acquisition attempt did, honestly."""

    receipt_id: str
    candidate_id: str
    provider: str
    repo: str
    revision: str
    #: scheme+host only — set through :func:`redact_source_url`.
    source_urls: list[str] = field(default_factory=list)
    #: {"path","sha256","byteSize"} for every file actually written.
    files: list[dict[str, Any]] = field(default_factory=list)
    #: Role digests as recorded in the cache manifest.
    digests: dict[str, Any] = field(default_factory=dict)
    #: One row per retried fetch: {"path","attempts"}.
    retries: list[dict[str, Any]] = field(default_factory=list)
    outcome: str = "failed"
    #: Refusal/verification issues when outcome is failed. Never blank then.
    issues: list[str] = field(default_factory=list)
    policy_digest: str = ""
    started_at: str = ""
    finished_at: str = ""
    #: Tool identity (never a human approval).
    acquired_by: str = "ml/src/aivo_ml/acquisition/service.py"

    def to_dict(self) -> dict[str, Any]:
        return {
            "receiptId": self.receipt_id,
            "candidateId": self.candidate_id,
            "provider": self.provider,
            "repo": self.repo,
            "revision": self.revision,
            "sourceUrls": list(self.source_urls),
            "files": [dict(f) for f in self.files],
            "digests": dict(self.digests),
            "retries": [dict(r) for r in self.retries],
            "outcome": self.outcome,
            "issues": list(self.issues),
            "policyDigest": self.policy_digest,
            "startedAt": self.started_at,
            "finishedAt": self.finished_at,
            "acquiredBy": self.acquired_by,
        }

    def digest(self) -> str:
        return "sha256:" + hashlib.sha256(canonicalize(self.to_dict()).encode("utf-8")).hexdigest()

    def validate(self) -> list[str]:
        """Every problem at once (house convention); empty = acceptable."""
        issues: list[str] = []
        if not self.receipt_id.strip():
            issues.append("missing:receiptId")
        if not self.candidate_id.strip():
            issues.append("missing:candidateId")
        if not self.repo.strip():
            issues.append("missing:repo")
        if self.outcome not in ACQUISITION_OUTCOMES:
            issues.append(f"invalid:outcome:{self.outcome!r}")
        if self.outcome == "failed" and not self.issues:
            issues.append("failed-without-issues")
        if self.outcome == "completed" and not self.files:
            issues.append("completed-without-files")
        if not _DIGEST_RE.match(self.policy_digest or ""):
            issues.append("invalid:policyDigest")
        for name, when in (("startedAt", self.started_at), ("finishedAt", self.finished_at)):
            if not _RFC3339_RE.match(when or ""):
                issues.append(f"invalid:{name}")
        for i, url in enumerate(self.source_urls):
            if redact_source_url(url) != url:
                issues.append(f"unredacted-source-url:[{i}]")
        for hit in find_credential_material(self.to_dict()):
            issues.append(f"credential-material-in-receipt:{hit}")
        return issues


def write_receipt(path: Any, receipt: AcquisitionReceipt) -> None:
    """Persist; refuses (fail-closed) if credential material is present."""
    leaks = [i for i in receipt.validate() if i.startswith("credential-material")]
    if leaks:
        raise ValueError("refusing to write receipt with credential material: " + "; ".join(leaks))
    from pathlib import Path

    target = Path(path)
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(json.dumps(receipt.to_dict(), indent=2, sort_keys=True) + "\n", encoding="utf-8")
