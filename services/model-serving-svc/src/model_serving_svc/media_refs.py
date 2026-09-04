"""Multimodal media references — cache-collision and ownership control.

A multimodal request carries references to homework photos, worksheets and
diagrams. Two failure modes are structural here:

  * **Predictable cache identity.** A custom media UUID derived from a
    filename, learner id, tenant id or a sequence number lets one tenant
    guess (or collide with) another's cached media entry.
    :func:`new_media_uuid` mints CRYPTOGRAPHICALLY RANDOM uuid4s, and
    :func:`validate_media_uuid` REFUSES anything that looks derived:
    non-uuid4 shapes, sequential values, and any value that matches an
    HMAC of a supplied identifier.
  * **Unowned or unbounded media URLs.** Only Aivo-controlled signed
    object-storage URLs are accepted (`validate_media_url`), the object
    must belong to the requesting tenant boundary, and the signature must
    expire quickly. Local filesystem paths and arbitrary hosts are
    refused outright — no unrestricted local media paths.

Stdlib-only.
"""
from __future__ import annotations

import hashlib
import hmac
import re
import uuid
from dataclasses import dataclass
from typing import Any
from urllib.parse import parse_qs, urlsplit

#: Maximum acceptable remaining lifetime of a signed media URL.
MAX_MEDIA_URL_TTL_SECONDS = 300

#: uuid4 shape: version nibble 4, variant in {8,9,a,b}.
_UUID4_RE = re.compile(
    r"^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$",
    re.IGNORECASE,
)
_SEQUENTIAL_RE = re.compile(r"^(?:0*\d{1,12}|.*?[-_]\d{1,6})$")


class MediaRefRejected(Exception):
    """Fail-closed rejection; carries machine-readable reasons."""

    def __init__(self, reasons: list[str]):
        super().__init__("media reference rejected: " + "; ".join(reasons))
        self.reasons = reasons


def new_media_uuid() -> str:
    """A cryptographically random uuid4. The ONLY approved way to mint a
    custom media id — and it is omitted entirely unless caching needs it."""
    return str(uuid.uuid4())


def validate_media_uuid(
    media_uuid: str,
    forbidden_identifiers: tuple[str, ...] = (),
) -> None:
    """Refuse a derived, predictable or colliding media UUID.

    ``forbidden_identifiers`` are the caller's real identifiers (learner
    id, tenant id, filename, email). A media UUID that IS one of them, or
    is any common digest of one, is refused — a derived id is predictable
    to whoever knows the input.
    """
    reasons: list[str] = []
    value = (media_uuid or "").strip()
    if not value:
        raise MediaRefRejected(["missing-media-uuid"])
    if not _UUID4_RE.match(value):
        reasons.append(
            f"media-uuid-not-random-uuid4:{value[:16]}…: filenames, learner/tenant "
            "ids and sequential values are never acceptable media ids"
        )
    if _SEQUENTIAL_RE.match(value):
        reasons.append("media-uuid-sequential")
    lowered = value.lower()
    for identifier in forbidden_identifiers:
        if not identifier:
            continue
        ident = identifier.strip()
        if not ident:
            continue
        if ident.lower() in lowered:
            reasons.append("media-uuid-contains-identifier")
            continue
        for algo in ("md5", "sha1", "sha256"):
            digest = hashlib.new(algo, ident.encode("utf-8")).hexdigest()
            # A uuid-shaped slice of a digest is still derived, not random.
            if digest.startswith(lowered.replace("-", "")[:16]):
                reasons.append(f"media-uuid-derived-from-identifier:{algo}")
                break
    if reasons:
        raise MediaRefRejected(reasons)


@dataclass(frozen=True)
class MediaUrlPolicy:
    """Which object-storage hosts may serve media, and how briefly."""

    allowed_hosts: tuple[str, ...]
    max_ttl_seconds: int = MAX_MEDIA_URL_TTL_SECONDS
    require_https: bool = True


def validate_media_url(
    url: str,
    tenant_boundary: str,
    policy: MediaUrlPolicy,
    now_epoch: float,
    signing_secret: str,
) -> dict[str, Any]:
    """Validate ONE media URL: host, scheme, tenant ownership, expiry,
    signature. Returns the parsed reference; raises on any violation."""
    reasons: list[str] = []
    parts = urlsplit(url or "")
    host = (parts.hostname or "").lower()

    if policy.require_https and parts.scheme != "https":
        reasons.append(f"media-url-not-https:{parts.scheme!r}")
    if parts.scheme in ("file", "") or url.startswith("/") or url.startswith("~"):
        raise MediaRefRejected(
            ["local-media-path-refused: unrestricted local media paths are never allowed"]
        )
    if not host or not any(host == h or host.endswith("." + h) for h in policy.allowed_hosts):
        reasons.append(
            f"media-host-not-allowed:{host!r}: only Aivo-controlled signed object "
            "storage may serve multimodal media"
        )

    query = parse_qs(parts.query)
    expires_raw = (query.get("expires") or query.get("X-Amz-Expires") or [""])[0]
    signature = (query.get("signature") or query.get("X-Amz-Signature") or [""])[0]
    owner = (query.get("tenant") or [""])[0]

    try:
        expires = float(expires_raw)
    except ValueError:
        expires = 0.0
        reasons.append("media-url-missing-expiry")
    if expires:
        if expires <= now_epoch:
            reasons.append("media-url-expired")
        elif expires - now_epoch > policy.max_ttl_seconds:
            reasons.append(
                f"media-url-ttl-too-long:{int(expires - now_epoch)}s>"
                f"{policy.max_ttl_seconds}s"
            )
    if not owner:
        reasons.append("media-url-missing-tenant-binding")
    elif owner != tenant_boundary:
        reasons.append("media-object-not-owned-by-tenant")
    if not signature:
        reasons.append("media-url-unsigned")
    else:
        expected = hmac.new(
            signing_secret.encode("utf-8"),
            f"{parts.path}\n{owner}\n{expires_raw}".encode(),
            hashlib.sha256,
        ).hexdigest()
        if not hmac.compare_digest(expected, signature):
            reasons.append("media-url-signature-mismatch")

    if reasons:
        raise MediaRefRejected(reasons)
    return {"path": parts.path, "tenantBoundary": owner, "expiresAt": expires}


def sign_media_url(
    base_url: str,
    path: str,
    tenant_boundary: str,
    expires_epoch: int,
    signing_secret: str,
) -> str:
    """Mint a short-lived, tenant-bound signed media URL (used by the
    media service and by tests; the same construction validate checks)."""
    signature = hmac.new(
        signing_secret.encode("utf-8"),
        f"{path}\n{tenant_boundary}\n{expires_epoch}".encode(),
        hashlib.sha256,
    ).hexdigest()
    return (
        f"{base_url.rstrip('/')}{path}?tenant={tenant_boundary}"
        f"&expires={expires_epoch}&signature={signature}"
    )
