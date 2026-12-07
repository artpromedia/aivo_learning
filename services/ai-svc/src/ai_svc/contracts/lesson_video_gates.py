"""Authenticated sampled-frame inputs and shared ClipGateReceipt check fields."""

from __future__ import annotations

from typing import Literal

from pydantic import Field, model_validator

from .lesson_overview import LessonScriptMode, StrictModel

MAX_SAMPLE_FRAMES = 4
# Four encoded frames plus narration and the schema fit the gateway's 1 MiB
# request limit. Downsample a larger frame in the renderer before posting it.
MAX_FRAME_BASE64 = 240_000


class SampledFrame(StrictModel):
    frame_index: int = Field(ge=0, le=80)
    timestamp_ms: int = Field(ge=0, le=10_000)
    frame_digest: str = Field(pattern=r"^(?:sha256:)?[0-9a-f]{64}$")
    image_base64: str = Field(min_length=1, max_length=MAX_FRAME_BASE64)


class ClipGateRequest(StrictModel):
    clip_id: str = Field(min_length=1, max_length=180, pattern=r"^[A-Za-z0-9_.:-]+$")
    frames: list[SampledFrame] = Field(min_length=1, max_length=MAX_SAMPLE_FRAMES)

    @model_validator(mode="after")
    def ordered_samples(self) -> ClipGateRequest:
        indices = [frame.frame_index for frame in self.frames]
        times = [frame.timestamp_ms for frame in self.frames]
        if indices != sorted(set(indices)) or times != sorted(set(times)):
            raise ValueError("sampled frames must be unique and chronological")
        return self


class VisionClipReviewRequest(ClipGateRequest):
    stage: Literal["vision_clip_review"]
    tenant_id: str = Field(min_length=1, max_length=180)
    lesson_narration: str = Field(min_length=1, max_length=4_000)
    lesson_script_mode: LessonScriptMode


class ClipGateCheck(StrictModel):
    passed: bool
    checker: str
    model_ref: str | None
    model_digest: str | None
    reason_codes: list[str]
