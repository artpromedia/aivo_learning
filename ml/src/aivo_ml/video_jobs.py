"""Strict Python validation for the lesson video job wire contracts."""

from __future__ import annotations

import re
import sys
from typing import Any

MODEL_ID = "aivo-video"
VARIANTS = ("i2v-a14b", "t2v-a14b", "ti2v-5b")
RESOLUTIONS = ("832x480", "1280x720")
STEPS = 4
FRAMES = 81
FPS = 16
FIXED_NEGATIVE_PROMPT = "no text, no letters, no numbers, no logos, no realistic faces, no flashing"
MAX_SEED = 2**53 - 1
SHA256 = re.compile(r"[0-9a-f]{64}")
DIGEST = re.compile(r"sha256:[0-9a-f]{64}")
REQUEST_KEYS = {
    "model",
    "variant",
    "steps",
    "resolution",
    "frames",
    "seed",
    "prompt",
    "negative_prompt",
    "keyframe",
}
STATUS_KEYS = {
    "job_id",
    "status",
    "artifact",
    "timings_ms",
    "weights_digest",
    "lora_digest",
    "error",
}


def _object(value: Any, keys: set[str]) -> bool:
    return isinstance(value, dict) and set(value) == keys


def _text(value: Any) -> bool:
    return isinstance(value, str) and bool(value.strip())


def _int(value: Any, minimum: int, maximum: int) -> bool:
    return type(value) is int and minimum <= value <= maximum


def _reference(value: Any, keys: set[str]) -> bool:
    return (
        _object(value, keys)
        and _text(value["uri"])
        and isinstance(value["sha256"], str)
        and SHA256.fullmatch(value["sha256"]) is not None
    )


def validate_request(value: Any) -> dict[str, Any]:
    if not _object(value, REQUEST_KEYS):
        raise ValueError("video_request_fields_invalid")
    variant = value["variant"]
    if (
        value["model"] != MODEL_ID
        or variant not in VARIANTS
        or not _int(value["steps"], STEPS, STEPS)
        or not _int(value["frames"], FRAMES, FRAMES)
        or value["resolution"] not in RESOLUTIONS
        or not _int(value["seed"], -MAX_SEED, MAX_SEED)
        or not _text(value["prompt"])
        or not _text(value["negative_prompt"])
    ):
        raise ValueError("video_request_values_invalid")
    keyframe = value["keyframe"]
    if (variant == "i2v-a14b" and keyframe is None) or (
        variant == "t2v-a14b" and keyframe is not None
    ):
        raise ValueError("video_keyframe_variant_mismatch")
    if keyframe is not None and not _reference(keyframe, {"uri", "sha256"}):
        raise ValueError("video_keyframe_reference_invalid")
    return value


def validate_status(value: Any) -> dict[str, Any]:
    if not _object(value, STATUS_KEYS):
        raise ValueError("video_status_fields_invalid")
    timings = value["timings_ms"]
    state = value["status"]
    if (
        state not in ("queued", "running", "succeeded", "failed")
        or not _text(value["job_id"])
        or not isinstance(timings, dict)
        or not set(timings) <= {"queue", "inference", "total"}
        or not all(_int(ms, 0, MAX_SEED) for ms in timings.values())
        or not all(
            isinstance(value[key], str) and DIGEST.fullmatch(value[key])
            for key in ("weights_digest", "lora_digest")
        )
    ):
        raise ValueError("video_status_values_invalid")
    artifact, error = value["artifact"], value["error"]
    if state == "succeeded":
        if not _reference(artifact, {"uri", "sha256", "frames", "fps"}):
            raise ValueError("video_artifact_invalid")
        fps = artifact["fps"]
        if (
            not _int(artifact["frames"], FRAMES, FRAMES)
            or isinstance(fps, bool)
            or not isinstance(fps, (float, int))
            or not 0 < fps <= sys.float_info.max
            or error is not None
        ):
            raise ValueError("video_artifact_invalid")
    elif artifact is not None or (not _text(error) if state == "failed" else error is not None):
        raise ValueError("video_status_result_mismatch")
    return value
