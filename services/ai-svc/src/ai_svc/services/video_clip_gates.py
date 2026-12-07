"""Bounded, fail-closed local checks for synthetic lesson-video frames."""

from __future__ import annotations

import asyncio
import base64
import binascii
import hashlib
import io
import json
import os
import re
import shutil
import subprocess
import time
from dataclasses import dataclass
from pathlib import Path

import httpx
from PIL import Image, UnidentifiedImageError
from pydantic import Field, ValidationError

from ..contracts.lesson_overview import StrictModel
from ..contracts.lesson_video_gates import MAX_FRAME_BASE64, ClipGateCheck, SampledFrame

# Verified against the pinned upstream metadata and LFS pointer (2026-12-05).
# Upstream declares Apache-2.0. This classifier screens for NSFW content only
# and cannot clear the separate depiction, text, flash or Reasoner checks.
SAFETY_MODEL = "hf:Falconsai/nsfw_image_detection@96cb0d0342c7afb80cab76ecc58b265fa44da256"
SAFETY_DIGEST = "sha256:97b2ce64ec146884b37f98ee7944ca4891aa72f6827dc0cb10684a1cbecd5830"
FACE_MODEL = (
    "github:opencv/opencv_zoo/face_detection_yunet_2023mar@48b10fa505aeb51fbd127fc60a5c660040e823b7"
)
FACE_DIGEST = "sha256:8f2383e4dd3cfbb4553ea8718107fc0423210dc964f9f4280604804ed2552fa4"

MAX_SAMPLE_WIDTH = 1280
MAX_SAMPLE_HEIGHT = 720
MAX_ADAPTER_REPLY = 8192
LOCAL_ADAPTER_TIMEOUT_S = 8.0
OCR_FRAME_TIMEOUT_S = 3.0
OCR_BATCH_TIMEOUT_S = 15.0
OCR_LANGUAGE = re.compile(r"[a-z]{3}(?:_[a-z]{3})?\Z")


class ClipGateUnavailable(Exception):
    """A typed reason without request content, frame bytes, or OCR output."""


@dataclass(frozen=True)
class FrameImage:
    index: int
    body: bytes
    mime_type: str

    def base64(self) -> str:
        return base64.b64encode(self.body).decode("ascii")


def safe_frame_images(samples: list[SampledFrame]) -> list[FrameImage]:
    """Verify input bytes and re-encode pixels with no embedded metadata."""
    frames = []
    for sample in samples:
        try:
            raw = base64.b64decode(sample.image_base64, validate=True)
            if hashlib.sha256(raw).hexdigest() != sample.frame_digest.removeprefix("sha256:"):
                raise ClipGateUnavailable("frame_digest_mismatch")
            with Image.open(io.BytesIO(raw), formats=("PNG", "JPEG")) as source:
                if getattr(source, "is_animated", False) or not (
                    1 <= source.width <= MAX_SAMPLE_WIDTH
                    and 1 <= source.height <= MAX_SAMPLE_HEIGHT
                ):
                    raise ClipGateUnavailable("frame_image_out_of_bounds")
                # A fresh image keeps only pixels; PIL conversion can keep
                # info fields such as ICC profiles and EXIF from the source.
                with (
                    source.convert("RGB") as rgb,
                    Image.frombytes("RGB", rgb.size, rgb.tobytes()) as pixels,
                ):
                    output = io.BytesIO()
                    pixels.save(output, format=source.format or "PNG", quality=92)
            body = output.getvalue()
            if len(body) * 4 // 3 + 4 > MAX_FRAME_BASE64:
                raise ClipGateUnavailable("frame_image_out_of_bounds")
            mime_type = "image/png" if body.startswith(b"\x89PNG\r\n\x1a\n") else "image/jpeg"
            frames.append(FrameImage(sample.frame_index, body, mime_type))
        except (
            binascii.Error,
            UnidentifiedImageError,
            Image.DecompressionBombError,
            OSError,
            ValueError,
        ) as exc:
            raise ClipGateUnavailable("invalid_frame_image") from exc
    if not frames:
        raise ClipGateUnavailable("no_sampled_frames")
    return frames


def gate_check(
    checker: str,
    reason: str | None = None,
    *,
    model_ref: str | None = None,
    model_digest: str | None = None,
) -> ClipGateCheck:
    return ClipGateCheck(
        passed=reason is None,
        checker=checker,
        model_ref=model_ref,
        model_digest=model_digest,
        reason_codes=[reason] if reason else [],
    )


class _FrameFinding(StrictModel):
    frame_index: int = Field(ge=0, le=80)
    detected: bool


class _DetectorReply(StrictModel):
    model_ref: str = Field(min_length=1, max_length=240)
    model_digest: str = Field(pattern=r"^sha256:[0-9a-f]{64}$")
    findings: list[_FrameFinding] = Field(min_length=1, max_length=4)


@dataclass(frozen=True)
class LocalDetector:
    checker: str
    socket_env: str
    model_ref: str
    model_digest: str
    flagged_reason: str


FRAME_SAFETY = LocalDetector(
    "falconsai-nsfw/v1",
    "AIVO_VIDEO_FRAME_SAFETY_SOCKET",
    SAFETY_MODEL,
    SAFETY_DIGEST,
    "frame_safety_flagged",
)
DEPICTION = LocalDetector(
    "opencv-yunet/v1",
    "AIVO_VIDEO_FACE_SOCKET",
    FACE_MODEL,
    FACE_DIGEST,
    "face_detected",
)


async def _call_detector(socket_path: Path, frames: list[FrameImage]) -> _DetectorReply:
    payload = {
        "frames": [
            {
                "frame_index": frame.index,
                "mime_type": frame.mime_type,
                "image_base64": frame.base64(),
            }
            for frame in frames
        ],
    }
    transport = httpx.AsyncHTTPTransport(uds=str(socket_path), retries=0)
    async with (
        asyncio.timeout(LOCAL_ADAPTER_TIMEOUT_S),
        httpx.AsyncClient(transport=transport, trust_env=False, follow_redirects=False) as client,
        client.stream("POST", "http://local-detector/v1/detect", json=payload) as response,
    ):
        response.raise_for_status()
        body = bytearray()
        async for chunk in response.aiter_bytes():
            body.extend(chunk)
            if len(body) > MAX_ADAPTER_REPLY:
                raise ClipGateUnavailable("detector_malformed_response")
    return _DetectorReply.model_validate_json(body)


async def detector_check(samples: list[SampledFrame], detector: LocalDetector) -> ClipGateCheck:
    try:
        socket_path = Path(os.environ.get(detector.socket_env, ""))
        if not socket_path.is_absolute() or not socket_path.is_socket():
            raise ClipGateUnavailable("detector_unavailable")
        frames = safe_frame_images(samples)
        reply = await _call_detector(socket_path, frames)
        if (reply.model_ref, reply.model_digest) != (detector.model_ref, detector.model_digest):
            raise ClipGateUnavailable("detector_attribution_mismatch")
        if [finding.frame_index for finding in reply.findings] != [frame.index for frame in frames]:
            raise ClipGateUnavailable("detector_incomplete_frames")
    except ClipGateUnavailable as exc:
        return gate_check(detector.checker, str(exc))
    except ValidationError:
        return gate_check(detector.checker, "detector_malformed_response")
    except (httpx.HTTPError, OSError, TimeoutError):
        return gate_check(detector.checker, "detector_unavailable")

    flagged = any(finding.detected for finding in reply.findings)
    return gate_check(
        detector.checker,
        detector.flagged_reason if flagged else None,
        model_ref=reply.model_ref,
        model_digest=reply.model_digest,
    )


def _sha256_file(path: Path) -> str:
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def _ocr_gate(samples: list[SampledFrame]) -> ClipGateCheck:
    checker = "tesseract-glyph/v1"
    try:
        binary_path = shutil.which("tesseract")
        data_dir = Path(os.environ.get("AIVO_VIDEO_OCR_TESSDATA_DIR", ""))
        languages = sorted(set(os.environ.get("AIVO_VIDEO_OCR_LANGUAGES", "eng").split("+")))
        if (
            not binary_path
            or not data_dir.is_absolute()
            or not 1 <= len(languages) <= 4
            or any(not OCR_LANGUAGE.fullmatch(language) for language in languages)
        ):
            raise ClipGateUnavailable("ocr_unavailable")
        binary = Path(binary_path).resolve()
        files = {
            language: _sha256_file(data_dir / f"{language}.traineddata") for language in languages
        }
        identity = json.dumps(
            {"binary": _sha256_file(binary), "languages": files},
            sort_keys=True,
            separators=(",", ":"),
        )
        digest = f"sha256:{hashlib.sha256(identity.encode()).hexdigest()}"
        model_ref = f"tesseract:{'+'.join(languages)}"
        images = safe_frame_images(samples)
        deadline = time.monotonic() + OCR_BATCH_TIMEOUT_S
        for frame in images:
            # Sparse and block modes together catch small isolated glyphs
            # and multi-symbol strings; any non-whitespace output rejects.
            for segmentation in ("6", "11"):
                remaining = min(OCR_FRAME_TIMEOUT_S, deadline - time.monotonic())
                if remaining <= 0:
                    raise ClipGateUnavailable("ocr_timeout")
                result = subprocess.run(  # noqa: S603 -- resolved local OCR and fixed argv, frames on stdin
                    [
                        str(binary),
                        "stdin",
                        "stdout",
                        "--tessdata-dir",
                        str(data_dir),
                        "-l",
                        "+".join(languages),
                        "--psm",
                        segmentation,
                    ],
                    input=frame.body,
                    stdout=subprocess.PIPE,
                    stderr=subprocess.DEVNULL,
                    timeout=remaining,
                    check=True,
                )
                if result.stdout.strip():
                    return gate_check(
                        checker, "glyph_detected", model_ref=model_ref, model_digest=digest
                    )
        return gate_check(checker, model_ref=model_ref, model_digest=digest)
    except ClipGateUnavailable as exc:
        return gate_check(checker, str(exc))
    except (OSError, subprocess.SubprocessError):
        return gate_check(checker, "ocr_unavailable")


async def ocr_check(samples: list[SampledFrame]) -> ClipGateCheck:
    return await asyncio.to_thread(_ocr_gate, samples)
