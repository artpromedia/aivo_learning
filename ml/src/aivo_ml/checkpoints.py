"""The ONE checkpoint loader (gap NEW-TORCH-LOAD-PICKLE, CC-30).

Every ``torch.load`` in the ml package used to disable ``weights_only``:
a checkpoint is a pickle stream, and a tampered one executes arbitrary code
on the serving or training host at load time. This module replaces every
one of those sites with a single loader that

  1. resolves the digest the artifact is EXPECTED to have — from the caller
     (a manifest, a signed receipt, a bundle manifest), else from the
     sidecar ``<file>.sha256`` the shared saver wrote next to the file, else
     from the ``artifactDigest`` of a ``receipt.json`` beside a ``model.pt``;
     with no source at all the load is REFUSED (never "trust the bytes");
  2. streams the bytes through sha256 and REFUSES on any mismatch BEFORE a
     single byte is deserialized;
  3. deserializes with ``weights_only=True`` — tensors, primitive containers
     and nothing else; a planted ``__reduce__`` callable is refused by the
     unpickler and surfaces as :class:`CheckpointRefused`.

The saver is the mirror: atomic write (tmp + replace, so a half-written
checkpoint is never mistaken for a good one) plus the digest sidecar.

Threat model, stated honestly: the sidecar proves the bytes were not
altered after the writer finished — a whole-file integrity check, not
authentication. Authentication is the SIGNED receipt / manifest that
carries the same digest; callers that hold one pass it explicitly and the
sidecar is then only a cross-check.
"""

from __future__ import annotations

import hashlib
import json
import os
import pickle
import re
from pathlib import Path
from typing import Any

from aivo_ml.training.model import _torch

_DIGEST_RE = re.compile(r"^sha256:[0-9a-f]{64}$")

#: Written next to every payload the shared saver produces.
DIGEST_SIDECAR_SUFFIX = ".sha256"
#: A ``receipt.json`` beside a file with this name may carry its digest.
RECEIPT_BOUND_FILENAME = "model.pt"
RECEIPT_FILENAME = "receipt.json"

DIGEST_SOURCES: tuple[str, ...] = ("explicit", "sidecar", "receipt")


class CheckpointRefused(RuntimeError):
    """The checkpoint is not loaded. The message names the exact reason."""

    def __init__(self, reason: str, path: Path | None = None):
        self.reason = reason
        self.path = path
        super().__init__(f"{reason}" + (f": {path}" if path is not None else ""))


class CheckpointDigestUnavailable(CheckpointRefused):
    """No expected digest could be resolved — refused, never trusted."""


class CheckpointDigestMismatch(CheckpointRefused):
    """The bytes on disk are not the bytes the digest describes."""


def file_sha256(path: str | Path) -> str:
    """``sha256:<hex>`` of a file, streamed."""
    digest = hashlib.sha256()
    with Path(path).open("rb") as handle:
        for chunk in iter(lambda: handle.read(1 << 20), b""):
            digest.update(chunk)
    return "sha256:" + digest.hexdigest()


def normalize_digest(value: Any) -> str | None:
    """Accept ``sha256:<hex>`` or bare ``<hex>``; None for anything else."""
    if not isinstance(value, str):
        return None
    text = value.strip().lower()
    if re.fullmatch(r"[0-9a-f]{64}", text):
        text = "sha256:" + text
    return text if _DIGEST_RE.match(text) else None


def sidecar_path(path: str | Path) -> Path:
    target = Path(path)
    return target.with_name(target.name + DIGEST_SIDECAR_SUFFIX)


def write_digest_sidecar(path: str | Path) -> str:
    """Write ``<file>.sha256`` atomically; returns the digest written."""
    target = Path(path)
    digest = file_sha256(target)
    side = sidecar_path(target)
    tmp = side.with_name(side.name + ".tmp")
    tmp.write_text(digest + "\n", encoding="utf-8")
    os.replace(tmp, side)
    return digest


def save_payload(path: str | Path, payload: dict[str, Any]) -> str:
    """Atomic ``torch.save`` + digest sidecar. Returns the file digest.

    The payload must be a mapping of tensors / primitive containers — the
    only shape the hardened loader will ever read back. Anything else is
    refused HERE so a writer cannot produce a file nobody can load.
    """
    torch = _torch()
    if not isinstance(payload, dict):
        raise CheckpointRefused(f"payload-not-a-mapping:{type(payload).__name__}")
    target = Path(path)
    target.parent.mkdir(parents=True, exist_ok=True)
    tmp = target.with_name(target.name + ".tmp")
    torch.save(payload, tmp)
    os.replace(tmp, target)
    return write_digest_sidecar(target)


def resolve_expected_digest(
    path: str | Path, expected_digest: str | None = None
) -> tuple[str, str]:
    """``(digest, source)`` — explicit > sidecar > sibling receipt; else refuse."""
    target = Path(path)
    if expected_digest is not None:
        normalized = normalize_digest(expected_digest)
        if normalized is None:
            raise CheckpointDigestUnavailable(
                f"expected-digest-malformed:{expected_digest!r}", target
            )
        return normalized, "explicit"
    side = sidecar_path(target)
    if side.is_file():
        normalized = normalize_digest(side.read_text(encoding="utf-8"))
        if normalized is None:
            raise CheckpointDigestUnavailable("sidecar-digest-malformed", side)
        return normalized, "sidecar"
    receipt_file = target.with_name(RECEIPT_FILENAME)
    if target.name == RECEIPT_BOUND_FILENAME and receipt_file.is_file():
        try:
            receipt = json.loads(receipt_file.read_text(encoding="utf-8"))
        except (OSError, ValueError) as exc:
            raise CheckpointDigestUnavailable(
                f"sibling-receipt-unreadable:{type(exc).__name__}", receipt_file
            ) from exc
        normalized = normalize_digest((receipt or {}).get("artifactDigest"))
        if normalized is None:
            raise CheckpointDigestUnavailable("sibling-receipt-has-no-artifactDigest", receipt_file)
        return normalized, "receipt"
    raise CheckpointDigestUnavailable(
        "checkpoint-digest-unavailable: no explicit digest, no "
        f"{DIGEST_SIDECAR_SUFFIX} sidecar and no sibling {RECEIPT_FILENAME} — "
        "refusing to deserialize unverified bytes",
        target,
    )


def verify_file_digest(path: str | Path, expected_digest: str | None = None) -> dict[str, str]:
    """Resolve + compare; raises on mismatch. Returns the verified record."""
    target = Path(path)
    if not target.is_file():
        raise CheckpointRefused("checkpoint-missing", target)
    expected, source = resolve_expected_digest(target, expected_digest)
    actual = file_sha256(target)
    if actual != expected:
        raise CheckpointDigestMismatch(
            f"checkpoint-digest-mismatch: expected {expected} ({source}), file is {actual}",
            target,
        )
    return {"path": str(target), "sha256": actual, "digestSource": source}


def _weights_only_load(path: Path, map_location: str) -> Any:
    torch = _torch()
    return torch.load(path, map_location=map_location, weights_only=True)


def load_payload(
    path: str | Path,
    expected_digest: str | None = None,
    *,
    map_location: str = "cpu",
) -> dict[str, Any]:
    """Digest-verified, weights-only deserialization of a saved payload.

    Order is load-bearing: the digest is verified BEFORE ``torch.load`` is
    called, so a tampered file is never even parsed; and the parse itself
    is ``weights_only`` so a file whose digest an attacker also rewrote
    still cannot execute code.
    """
    target = Path(path)
    verify_file_digest(target, expected_digest)
    try:
        payload = _weights_only_load(target, map_location)
    except pickle.UnpicklingError as exc:
        raise CheckpointRefused(
            "checkpoint-unsafe-payload: weights-only deserialization refused the "
            f"stream ({str(exc).splitlines()[0][:200]})",
            target,
        ) from exc
    except (RuntimeError, ValueError, EOFError, OSError) as exc:
        raise CheckpointRefused(
            f"checkpoint-unreadable:{type(exc).__name__}: {str(exc)[:200]}", target
        ) from exc
    if not isinstance(payload, dict):
        raise CheckpointRefused(f"checkpoint-not-a-mapping:{type(payload).__name__}", target)
    return payload


__all__ = [
    "DIGEST_SIDECAR_SUFFIX",
    "DIGEST_SOURCES",
    "CheckpointDigestMismatch",
    "CheckpointDigestUnavailable",
    "CheckpointRefused",
    "file_sha256",
    "load_payload",
    "normalize_digest",
    "resolve_expected_digest",
    "save_payload",
    "sidecar_path",
    "verify_file_digest",
    "write_digest_sidecar",
]
