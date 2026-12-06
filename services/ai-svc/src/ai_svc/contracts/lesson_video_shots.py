"""Strict internal wire models for scene selection and shot review."""

from __future__ import annotations

from typing import Annotated, Literal, Self, get_args

from pydantic import Field, model_validator

from .lesson_overview import LessonScriptMode, Locale, OverviewLevel, StrictModel

ShotTemplate = Literal[
    "object_motion", "growth_timelapse", "process_cycle", "scale_zoom", "demonstration"
]
ShotSubject = Literal[
    "ball",
    "ramp",
    "block",
    "cube",
    "sphere",
    "cylinder",
    "cone",
    "lever",
    "pulley",
    "wheel",
    "cart",
    "pendulum",
    "spring",
    "magnet",
    "domino",
    "water",
    "ice",
    "water_vapor",
    "droplet",
    "cloud",
    "river",
    "ocean",
    "glass",
    "container",
    "sand",
    "soil",
    "rock",
    "salt",
    "seed",
    "root",
    "stem",
    "leaf",
    "flower",
    "plant",
    "tree",
    "fruit",
    "earth",
    "moon",
    "sun",
    "planet",
    "shadow",
    "light_beam",
    "prism",
    "mirror",
]
ShotMotion = Literal[
    "roll_downhill",
    "fall",
    "bounce",
    "slide",
    "grow",
    "rotate",
    "orbit",
    "flow",
    "evaporate",
    "condense",
    "zoom_in",
    "zoom_out",
    "tilt",
    "stack",
    "separate",
    "dissolve",
    "mix",
    "remain_still",
]
ShotReviewReason = Literal[
    "scientific_inaccuracy",
    "level_mismatch",
    "depiction_policy_violation",
    "on_screen_text",
    "unsupported_subject",
    "unsupported_motion",
    "invalid_shot",
    "review_unavailable",
]

MAX_SCENE_CANDIDATES = 32
MAX_SHOTS = 4
MAX_SUBJECTS = 8

OpaqueReference = Annotated[
    str, Field(min_length=1, max_length=180, pattern=r"^[A-Za-z0-9][A-Za-z0-9._:/-]*$")
]
ShotSeed = Annotated[int, Field(ge=-9007199254740991, le=9007199254740991)]
SceneNumber = Annotated[int, Field(ge=0, lt=MAX_SCENE_CANDIDATES)]


class ShotRoutingScope(StrictModel):
    tenant_id: str = Field(min_length=1, max_length=180)
    overview_id: OpaqueReference
    locale: Locale
    level: OverviewLevel
    lesson_script_mode: LessonScriptMode


class EligibleScene(StrictModel):
    """Closed inputs from the renderer's eligibility and a deterministic keyframe."""

    scene_id: OpaqueReference
    keyframe_ref: OpaqueReference
    templates: list[ShotTemplate] = Field(min_length=1, max_length=len(get_args(ShotTemplate)))
    subjects: list[ShotSubject] = Field(min_length=1, max_length=MAX_SUBJECTS)
    motions: list[ShotMotion] = Field(min_length=1, max_length=len(get_args(ShotMotion)))

    @model_validator(mode="after")
    def enforce_unique_options(self) -> Self:
        if any(
            len(options) != len(set(options))
            for options in (self.templates, self.subjects, self.motions)
        ):
            raise ValueError("duplicate scene options")
        return self


class ShotListRequest(ShotRoutingScope):
    scenes: list[EligibleScene] = Field(max_length=MAX_SCENE_CANDIDATES)

    @model_validator(mode="after")
    def enforce_unique_scenes(self) -> Self:
        if len({scene.scene_id for scene in self.scenes}) != len(self.scenes):
            raise ValueError("duplicate scene identifiers")
        return self


class ShotSpec(StrictModel):
    template: ShotTemplate
    subjects: list[ShotSubject] = Field(min_length=1, max_length=MAX_SUBJECTS)
    motion: ShotMotion

    @model_validator(mode="after")
    def enforce_unique_subjects(self) -> Self:
        if len(set(self.subjects)) != len(self.subjects):
            raise ValueError("duplicate shot subjects")
        return self


class ShotProposal(ShotSpec):
    scene_index: SceneNumber


class ShotProposals(StrictModel):
    shots: list[ShotProposal] = Field(max_length=MAX_SHOTS)

    @model_validator(mode="after")
    def enforce_one_proposal_per_scene(self) -> Self:
        if len({shot.scene_index for shot in self.shots}) != len(self.shots):
            raise ValueError("duplicate shot scene")
        return self


class OverviewShot(ShotSpec):
    shot_id: OpaqueReference
    scene_id: OpaqueReference
    keyframe_ref: OpaqueReference
    duration_s: Literal[5]
    seed: ShotSeed


class OverviewShotList(StrictModel):
    overview_id: OpaqueReference
    shots: list[OverviewShot] = Field(max_length=MAX_SHOTS)


class ShotReviewRequest(ShotRoutingScope):
    scene: EligibleScene
    shot: OverviewShot


class ShotReviewDecision(StrictModel):
    approved: bool
    reasons: list[ShotReviewReason] = Field(max_length=len(get_args(ShotReviewReason)))

    @model_validator(mode="after")
    def enforce_consistent_reasons(self) -> Self:
        if self.approved == bool(self.reasons) or len(set(self.reasons)) != len(self.reasons):
            raise ValueError("inconsistent shot review")
        return self


class ShotReviewVerdict(ShotReviewDecision):
    shot_id: OpaqueReference


class ShotReviewResult(StrictModel):
    verdict: ShotReviewVerdict
    prompt: str | None
