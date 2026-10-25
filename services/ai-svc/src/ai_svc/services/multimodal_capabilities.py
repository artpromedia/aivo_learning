"""Governed multimodal capability discovery (C2C-004, Workstream B4).

Clients must never call raw model runtimes, which means they need one
governed answer to "what can this deployment actually do for OCR / vision
/ ASR / TTS, locally or hosted, in which languages, under what consent".
This module computes that answer with one rule: **everything is DETECTED
or read from enforced configuration — nothing is declared.**

  * local OCR: reported AVAILABLE_LOCAL only when the tesseract binary is
    actually on PATH, with its REAL version string and the language packs
    it actually lists (`tesseract --list-langs`). No binary → UNAVAILABLE
    with the reason, never a hopeful default.
  * local ASR / TTS / vision: no local engines ship today, and the honest
    state says exactly that. When piper/espeak/whisper.cpp are installed
    later, detection lights them up without a code change here.
  * hosted fallbacks: disclosed from the SAME configuration the gateway
    routes by (VISION_MODEL_PRIORITY, the transcription allowlist), each
    marked `egress: "hosted-vendor"` — the residual invariant-13 egress is
    a visible, per-modality fact, not a footnote.
  * consent: voice and camera capture require purpose-specific consent
    (charter B4); the flag is carried per modality so clients gate BEFORE
    capture, not after.

Locale certification for INSTRUCTIONAL content stays with the product
plane's `gateInstructionalLocale` — an engine listing a language pack is
an availability fact, not a content certification, and this payload
labels it that way.
"""
from __future__ import annotations

import logging
import shutil
import subprocess
from datetime import UTC, datetime
from typing import Any

logger = logging.getLogger("ai-svc.multimodal")

#: Cache of the detection result; process-lifetime (engines do not appear
#: mid-process). Dict-holder so tests can reset it.
_cache: dict[str, Any] = {}


def reset_detection_cache_for_tests() -> None:
    _cache.clear()


def _run(cmd: list[str]) -> str | None:
    try:
        out = subprocess.run(  # noqa: S603 - fixed argv, no shell
            cmd, capture_output=True, text=True, timeout=10, check=False
        )
    except (OSError, subprocess.TimeoutExpired):
        return None
    if out.returncode != 0:
        return None
    return (out.stdout or out.stderr).strip()


def detect_local_ocr() -> dict[str, Any]:
    """Tesseract, detected — binary, real version, real language packs."""
    if "ocr" in _cache:
        return _cache["ocr"]
    binary = shutil.which("tesseract")
    if binary is None:
        result: dict[str, Any] = {
            "state": "UNAVAILABLE",
            "reasonCodes": ["no-local-engine-installed"],
        }
        _cache["ocr"] = result
        return result
    version_out = _run([binary, "--version"])
    langs_out = _run([binary, "--list-langs"])
    if version_out is None:
        # A binary that cannot report its version is not a capability.
        result = {"state": "UNAVAILABLE", "reasonCodes": ["engine-not-executable"]}
        _cache["ocr"] = result
        return result
    version = version_out.splitlines()[0].strip()
    languages = []
    if langs_out:
        # First line is a header ("List of available languages ..."), the
        # rest are ISO 639-2/T pack names.
        languages = [
            line.strip()
            for line in langs_out.splitlines()[1:]
            if line.strip() and not line.startswith("List")
        ]
    result = {
        "state": "AVAILABLE_LOCAL",
        "engine": "tesseract",
        "version": version,
        # Availability of a language PACK — explicitly not an instructional
        # content certification (that gate lives in the product plane).
        "languagePacks": sorted(languages),
        "offlineCapable": True,
        "reasonCodes": [],
    }
    _cache["ocr"] = result
    return result


def _detect_absent(kind: str, binaries: tuple[str, ...]) -> dict[str, Any]:
    """Local-engine detection for modalities with no engine shipped today."""
    if kind in _cache:
        return _cache[kind]
    for name in binaries:
        binary = shutil.which(name)
        if binary is not None:
            version = _run([binary, "--version"]) or ""
            result: dict[str, Any] = {
                "state": "AVAILABLE_LOCAL",
                "engine": name,
                "version": version.splitlines()[0].strip() if version else "unknown",
                "offlineCapable": True,
                "reasonCodes": [],
            }
            _cache[kind] = result
            return result
    result = {"state": "UNAVAILABLE", "reasonCodes": ["no-local-engine-installed"]}
    _cache[kind] = result
    return result


def capabilities_payload() -> dict[str, Any]:
    """The complete discovery document. Detected + configured, never asserted."""
    # Imported here so the module stays importable without the vendor SDK
    # chain the gateway pulls in.
    from .inference_policy import self_hosted_only, vision_model

    # B08: in self_hosted_only mode no hosted vendor is in use for any
    # modality; vision is the self-hosted model the operator bound, if any.
    if self_hosted_only():
        hosted_vision: list[str] = []
        asr_hosted_models: list[str] = []
    else:
        from .llm_gateway import HOSTED_VISION_MODEL_PRIORITY

        hosted_vision = list(HOSTED_VISION_MODEL_PRIORITY)
        try:
            from ..routes.transcribe import WHISPER_MODEL_PRIORITY

            asr_hosted_models = list(WHISPER_MODEL_PRIORITY)
        except Exception:  # pragma: no cover - registry shape drift
            asr_hosted_models = []
    self_hosted_vision = vision_model()

    return {
        "observedAt": datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "modalities": {
            "ocr": {
                "local": detect_local_ocr(),
                "hosted": {
                    "inUse": len(hosted_vision) > 0,
                    "models": list(hosted_vision),
                    "egress": None if self_hosted_only() else "hosted-vendor",
                },
                # Camera/document capture — purpose-specific consent where
                # tenant policy requires it, gated BEFORE capture.
                "consentRequired": True,
                "consentPurpose": "camera-document-capture",
            },
            "vision": {
                "local": _detect_absent("vision", ()),
                "hosted": {
                    "inUse": len(hosted_vision) > 0,
                    "models": list(hosted_vision),
                    "egress": None if self_hosted_only() else "hosted-vendor",
                },
                "selfHosted": {
                    "inUse": self_hosted_vision is not None,
                    "models": [self_hosted_vision] if self_hosted_vision else [],
                },
                "consentRequired": True,
                "consentPurpose": "camera-document-capture",
            },
            "asr": {
                "local": _detect_absent("asr", ("whisper-cpp", "whisper.cpp", "vosk")),
                "hosted": {
                    "inUse": len(asr_hosted_models) > 0,
                    "models": asr_hosted_models,
                    "egress": None if self_hosted_only() else "hosted-vendor",
                },
                "consentRequired": True,
                "consentPurpose": "voice-capture",
            },
            "tts": {
                "local": _detect_absent("tts", ("piper", "espeak-ng", "espeak")),
                # No hosted TTS route exists in this service; saying so is
                # the honest state rather than an empty-but-plausible list.
                "hosted": {"inUse": False, "models": [], "egress": None},
                "consentRequired": False,
                "consentPurpose": None,
            },
        },
        # The blanket rule this API exists to make checkable: clients call
        # governed service APIs only, never raw runtimes.
        "clientPolicy": "governed-apis-only-no-raw-runtimes",
    }
