"""Acquisition receipts — every acquisition attempt leaves evidence.

House rule extended from training (ml/src/aivo_ml/receipts.py): every
EXIT writes a receipt. A failed acquisition writes ``outcome:"failed"``
with the refusal issues; only an acquisition whose cache verified writes
``completed``.

Prompt-02 hardening: receipts and snapshot manifests are SIGNED with the
same HMAC keyring the training receipts use (``AIVO_TRAINING_RECEIPT_KEY_V<N>``).
Signing fails closed by default — an acquisition without a configured key
refuses to complete unless the caller explicitly passes
``allow_unsigned=True`` (a dev/test posture recorded in the receipt).

Signing policy (C10): ``sign_document`` signs ONLY with the keyring's
``active_version`` and refuses when that version is verify-only / retired
or its key is absent (``SigningKeyring.signing_refusals``);
``verify_document_signature`` additionally reports a signature dated after
a rotated-out version's cutoff. A keyring built by
``aivo_ml.signing_policy.policy_keyring`` carries those facts; the legacy
``keyring_from_env`` keyring carries none, so every existing caller keeps
its behaviour. Remember that an HMAC verification key can also sign —
"verify-only" is policy plus exposure scoping, not cryptography.

Credential hygiene is structural, not best-effort:
  * source URLs are reduced to scheme+host at construction
    (:func:`redact_source_url`) — path, query, fragment and userinfo are
    all dropped, so a presigned URL or ``?token=`` can never be stored;
  * ``validate()`` scans EVERY string in the serialized receipt for
    token-shaped material (hf_ tokens, Authorization headers, bearer
    values, userinfo URLs) and reports each hit — a receipt that might
    embed a credential fails closed and is never written.

Stdlib-only.
"""

from __future__ import annotations

import hashlib
import hmac as hmac_mod
import json
import re
from dataclasses import dataclass, field
from datetime import UTC, datetime
from typing import Any
from urllib.parse import urlsplit

from aivo_ml.receipts import SigningKeyring, keyring_from_env

ACQUISITION_OUTCOMES: tuple[str, ...] = ("completed", "failed")

_DIGEST_RE = re.compile(r"^sha256:[0-9a-f]{64}$")
_RFC3339_RE = re.compile(r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$")
#: Token-shaped material that must never appear anywhere in a receipt.
_CREDENTIAL_RE = re.compile(
    r"hf_[A-Za-z0-9]{16,}"  # Hugging Face user access tokens
    r"|api_org_[A-Za-z0-9]{16,}"  # HF org tokens
    r"|(?i:authorization\s*[:=])"  # header dumps
    r"|(?i:bearer\s+[A-Za-z0-9._\-]{8,})"
    r"|(?i:[?&](?:token|access_token|x-amz-signature)=)"
    r"|://[^/\s]*@"  # userinfo in any URL
)


def canonicalize(payload: Any) -> str:
    return json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False)


def payload_digest(payload: Any) -> str:
    return "sha256:" + hashlib.sha256(canonicalize(payload).encode("utf-8")).hexdigest()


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


class SigningRequired(RuntimeError):
    """No signing key configured and unsigned output was not permitted."""


def sign_document(
    payload: dict[str, Any],
    signer: str,
    keyring: SigningKeyring | None = None,
    signed_at: str | None = None,
) -> dict[str, Any]:
    """HMAC-SHA256 signature block over a canonical JSON payload.

    Same keyring and MAC construction as training receipts: signer and
    time are inside the MAC, so a document cannot be re-attributed or
    re-dated without the key. Raises :class:`SigningRequired` when no
    keyring is configured.
    """
    ring = keyring if keyring is not None else keyring_from_env()
    if ring is None:
        raise SigningRequired(
            "no AIVO_TRAINING_RECEIPT_KEY_V<N> configured; refusing to emit an "
            "unsigned acquisition document"
        )
    refusals = ring.signing_refusals()
    if refusals:
        raise SigningRequired("signing refused by keyring policy: " + "; ".join(refusals))
    when = signed_at or datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")
    digest = payload_digest(payload)
    key = ring.keys[ring.active_version]
    message = f"{signer}\n{when}\n{digest}".encode()
    mac = hmac_mod.new(key.encode("utf-8"), message, hashlib.sha256).hexdigest()
    return {
        "alg": "hmac-sha256",
        "keyVersion": ring.active_version,
        "signer": signer,
        "signedAt": when,
        "payloadSha256": digest,
        "signature": mac,
    }


def verify_document_signature(
    payload: dict[str, Any],
    signature: dict[str, Any],
    keyring: SigningKeyring | None = None,
) -> list[str]:
    """Issue-list verification of a sign_document block. Empty = valid."""
    ring = keyring if keyring is not None else keyring_from_env()
    issues: list[str] = []
    if ring is None:
        return ["signature-unverifiable: no keyring configured"]
    if signature.get("alg") != "hmac-sha256":
        issues.append(f"unknown-signature-alg:{signature.get('alg')!r}")
    version = signature.get("keyVersion")
    key = ring.keys.get(version) if isinstance(version, int) else None
    if key is None or not isinstance(version, int):
        issues.append(f"unknown-key-version:{version!r}")
        return issues
    issues.extend(ring.signature_policy_issues(version, str(signature.get("signedAt") or "")))
    digest = payload_digest(payload)
    if digest != signature.get("payloadSha256"):
        issues.append("payload-digest-mismatch")
    message = f"{signature.get('signer')}\n{signature.get('signedAt')}\n{digest}".encode()
    expected = hmac_mod.new(key.encode("utf-8"), message, hashlib.sha256).hexdigest()
    if not hmac_mod.compare_digest(expected, str(signature.get("signature", ""))):
        issues.append("signature-mismatch")
    return issues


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
    #: {"path","sha256","byteSize"[,"lfsOid"]} for every file actually written.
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
    #: sign_document block, or None. Absent signature means UNSIGNED —
    #: never implied; ``unsigned_allowed`` records that the caller opted in.
    signature: dict[str, Any] | None = None
    unsigned_allowed: bool = False

    def to_dict(self) -> dict[str, Any]:
        doc: dict[str, Any] = {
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
            "unsignedAllowed": self.unsigned_allowed,
        }
        if self.signature is not None:
            doc["signature"] = dict(self.signature)
        return doc

    def payload(self) -> dict[str, Any]:
        """The signed portion: everything except the signature block."""
        doc = self.to_dict()
        doc.pop("signature", None)
        return doc

    def digest(self) -> str:
        return payload_digest(self.to_dict())

    def sign(self, signer: str, keyring: SigningKeyring | None = None) -> None:
        self.signature = sign_document(self.payload(), signer, keyring)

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
        if self.outcome == "completed" and self.signature is None and not self.unsigned_allowed:
            issues.append("completed-without-signature")
        if not _DIGEST_RE.match(self.policy_digest or ""):
            issues.append("invalid:policyDigest")
        for name, when in (("startedAt", self.started_at), ("finishedAt", self.finished_at)):
            if not _RFC3339_RE.match(when or ""):
                issues.append(f"invalid:{name}")
        for i, url in enumerate(self.source_urls):
            if redact_source_url(url) != url:
                issues.append(f"unredacted-source-url:[{i}]")
        if self.signature is not None:
            issues.extend(verify_document_signature(self.payload(), self.signature))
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
    target.write_text(
        json.dumps(receipt.to_dict(), indent=2, sort_keys=True) + "\n", encoding="utf-8"
    )
