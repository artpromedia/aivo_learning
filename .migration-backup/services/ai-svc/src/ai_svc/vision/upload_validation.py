"""Image / document upload validation for the vision routes (ADR 0024).

A homework upload is learner-controlled bytes that reach a multimodal model.
Before any model call: the MIME type must be on the allowlist, the payload
must be valid base64 within the size ceiling, and the decoded bytes must
START with the signature of the declared type — a mislabelled file is
refused, never sniffed into something else.
"""

from __future__ import annotations

import base64
import binascii
import os
from dataclasses import dataclass

ALLOWED_MIME_TYPES: tuple[str, ...] = ("image/jpeg", "image/png", "image/webp", "application/pdf")
MAX_UPLOAD_BYTES_ENV = "AIVO_MAX_UPLOAD_IMAGE_BYTES"
MAX_UPLOAD_BYTES_DEFAULT = 8 * 1024 * 1024
_MAGIC: dict[str, tuple[bytes, ...]] = {
    "image/jpeg": (b"\xff\xd8\xff",),
    "image/png": (b"\x89PNG\r\n\x1a\n",),
    "image/webp": (b"RIFF",),
    "application/pdf": (b"%PDF-",),
}


@dataclass(frozen=True)
class UploadVerdict:
    ok: bool
    code: str
    decoded_bytes: int = 0

    @property
    def status_code(self) -> int:
        return {
            "ok": 200,
            "mime-not-allowed": 415,
            "upload-too-large": 413,
            "base64-invalid": 400,
            "signature-mismatch": 415,
            "empty": 400,
        }.get(self.code, 400)


def max_upload_bytes() -> int:
    raw = os.environ.get(MAX_UPLOAD_BYTES_ENV, "").strip()
    try:
        return max(1024, int(raw)) if raw else MAX_UPLOAD_BYTES_DEFAULT
    except ValueError:
        return MAX_UPLOAD_BYTES_DEFAULT


def validate_upload(image_base64: str | None, mime_type: str) -> UploadVerdict:
    if mime_type not in ALLOWED_MIME_TYPES:
        return UploadVerdict(False, "mime-not-allowed")
    if not image_base64 or not image_base64.strip():
        return UploadVerdict(False, "empty")
    payload = image_base64.strip()
    if payload.startswith("data:"):
        # A data URL is accepted only when its declared type matches.
        header, _, payload = payload.partition(",")
        if header != f"data:{mime_type};base64":
            return UploadVerdict(False, "mime-not-allowed")
    compact = "".join(payload.split())
    ceiling = max_upload_bytes()
    # Bound BEFORE decoding: base64 inflates 4:3.
    if (len(compact) * 3) // 4 > ceiling + 3:
        return UploadVerdict(False, "upload-too-large", (len(compact) * 3) // 4)
    try:
        decoded = base64.b64decode(compact, validate=True)
    except (binascii.Error, ValueError):
        return UploadVerdict(False, "base64-invalid")
    if not decoded:
        return UploadVerdict(False, "empty")
    if len(decoded) > ceiling:
        return UploadVerdict(False, "upload-too-large", len(decoded))
    if not any(decoded.startswith(magic) for magic in _MAGIC[mime_type]):
        return UploadVerdict(False, "signature-mismatch", len(decoded))
    if mime_type == "image/webp" and decoded[8:12] != b"WEBP":
        return UploadVerdict(False, "signature-mismatch", len(decoded))
    return UploadVerdict(True, "ok", len(decoded))
