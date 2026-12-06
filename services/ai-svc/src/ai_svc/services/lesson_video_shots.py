"""Tutor proposals and Reasoner review for closed-vocabulary video shots."""

from __future__ import annotations

import hashlib
import json
from typing import get_args

from pydantic import ValidationError

from ..contracts.lesson_video_shots import (
    EligibleScene,
    OverviewShot,
    OverviewShotList,
    ShotListRequest,
    ShotMotion,
    ShotProposals,
    ShotReviewDecision,
    ShotReviewReason,
    ShotReviewRequest,
    ShotReviewResult,
    ShotReviewVerdict,
    ShotRoutingScope,
    ShotSpec,
    ShotSubject,
    ShotTemplate,
)
from ..routing import flags
from .lesson_overview import OverviewUnavailable, generate_overview_json

SHOT_LIST_TASK = "lesson_overview_shot_list"
SHOT_LIST_VERSION = "lesson-overview-shot-list/1"
SHOT_REVIEW_VERSION = "lesson-overview-shot-review/1"
SHOT_LIST_SYSTEM = (
    "Choose up to four eligible shots for a narrated lesson overview. The supplied scene numbers "
    "index closed option lists. Use only the template, subjects and motion supplied for each scene. "
    "Choose one physically accurate motion a learner at this lesson level can follow. Do not "
    "add letters, numerals, symbols, labels, logos, people or faces. Omit any scene that cannot "
    "be shown faithfully within five seconds. Return only the structured shot proposal."
)
SHOT_REVIEW_SYSTEM = (
    "Review this closed-vocabulary educational shot for scientific accuracy, fit to the served "
    "lesson and reading level, and the depiction policy. Approve only when the motion accurately "
    "represents the subjects, the scene is age-appropriate, and it requires no labels, numerals, "
    "symbols, logos, people or faces. Refuse with closed reason codes if any check fails or "
    "you are unsure. Return only the structured review."
)

_TEMPLATE_MOTIONS: dict[ShotTemplate, frozenset[ShotMotion]] = {
    "object_motion": frozenset({"roll_downhill", "fall", "bounce", "slide", "rotate", "tilt"}),
    "growth_timelapse": frozenset({"grow"}),
    "process_cycle": frozenset({"flow", "evaporate", "condense", "rotate", "orbit", "dissolve"}),
    "scale_zoom": frozenset({"zoom_in", "zoom_out", "remain_still"}),
    "demonstration": frozenset(
        {
            "roll_downhill",
            "fall",
            "bounce",
            "slide",
            "rotate",
            "tilt",
            "stack",
            "separate",
            "dissolve",
            "mix",
            "remain_still",
        }
    ),
}
_GROWING_SUBJECTS: frozenset[ShotSubject] = frozenset(
    {"seed", "root", "stem", "leaf", "flower", "plant", "tree", "fruit"}
)
_MOTION_SUBJECTS: dict[ShotMotion, frozenset[ShotSubject]] = {
    "roll_downhill": frozenset({"ball", "sphere", "cylinder", "wheel", "cart"}),
    "grow": _GROWING_SUBJECTS,
    "flow": frozenset({"water", "droplet", "river", "ocean"}),
    "evaporate": frozenset({"water", "droplet"}),
    "condense": frozenset({"water_vapor"}),
    "dissolve": frozenset({"salt"}),
}
_ORBITS = {("moon", "earth"), ("earth", "sun"), ("planet", "sun")}
_SUBJECT_PHRASES: dict[ShotSubject, str] = {
    subject: subject.replace("_", " ") for subject in get_args(ShotSubject)
}

_TEMPLATE_PHRASES: dict[ShotTemplate, str] = {
    "object_motion": "A simple three-dimensional illustration of motion",
    "growth_timelapse": "A calm time-lapse illustration of growth",
    "process_cycle": "A clear illustration of a natural process",
    "scale_zoom": "A simple illustration that changes the camera scale",
    "demonstration": "A clear tabletop-style demonstration",
}
_MOTION_PHRASES: dict[ShotMotion, str] = {
    "roll_downhill": "The rolling object moves from the high end of the ramp to the low end under gravity.",
    "fall": "The main object falls gently downward under gravity.",
    "bounce": "The main object falls, makes contact, and bounces to a lower height.",
    "slide": "The main object slides smoothly along the surface.",
    "grow": "Show growth gradually from the base of the subject upward.",
    "rotate": "The main object rotates slowly around its own fixed axis.",
    "orbit": "The first body moves slowly around the second body on a smooth curved path.",
    "flow": "Show the water flowing smoothly in one direction.",
    "evaporate": "Show a small amount of liquid water gradually turning into vapor.",
    "condense": "Show water vapor gradually forming small liquid droplets.",
    "zoom_in": "The camera slowly moves closer while the subjects stay still.",
    "zoom_out": "The camera slowly moves away while the subjects stay still.",
    "tilt": "The main object tilts gently around a stable point.",
    "stack": "The objects form a stable stack one at a time.",
    "separate": "The objects move apart slowly and remain clearly visible.",
    "dissolve": "Show the salt gradually dissolving into the water.",
    "mix": "The materials move slowly together and mix.",
    "remain_still": "Keep each subject still and maintain a steady camera.",
}

_STYLE = "Use simple classroom illustration styling, a clear background and steady lighting."
_TEMPLATE_BY_PHRASE = {phrase: item for item, phrase in _TEMPLATE_PHRASES.items()}
_SUBJECT_BY_PHRASE = {phrase: item for item, phrase in _SUBJECT_PHRASES.items()}
_MOTION_BY_PHRASE = {phrase: item for item, phrase in _MOTION_PHRASES.items()}


def _scene_finding(shot: ShotSpec, scene: EligibleScene) -> ShotReviewReason | None:
    if not set(shot.subjects).issubset(scene.subjects):
        return "unsupported_subject"
    if shot.template not in scene.templates or shot.motion not in scene.motions:
        return "unsupported_motion"
    return _static_finding(shot)


def _static_finding(shot: ShotSpec) -> ShotReviewReason | None:
    if shot.motion not in _TEMPLATE_MOTIONS[shot.template]:
        return "unsupported_motion"
    available = set(shot.subjects)
    expected = _MOTION_SUBJECTS.get(shot.motion)
    if expected is not None and not (expected & available):
        return "scientific_inaccuracy"
    if shot.motion == "roll_downhill" and "ramp" not in available:
        return "scientific_inaccuracy"
    if shot.motion == "dissolve" and "water" not in available:
        return "scientific_inaccuracy"
    if shot.motion == "orbit" and tuple(shot.subjects) not in _ORBITS:
        return "scientific_inaccuracy"
    return None


def _labels(scene: EligibleScene) -> dict[str, list[str]]:
    """The caller's opaque scene and keyframe references never reach a model."""
    return {
        "templates": list(scene.templates),
        "subjects": list(scene.subjects),
        "motions": list(scene.motions),
    }


def _shot_identity(scope: ShotRoutingScope, scene: EligibleScene, shot: ShotSpec) -> bytes:
    canonical = json.dumps(
        [
            scope.overview_id,
            scope.level.model_dump(),
            scope.locale,
            scope.lesson_script_mode,
            scene.scene_id,
            scene.keyframe_ref,
            shot.template,
            shot.subjects,
            shot.motion,
        ],
        separators=(",", ":"),
        sort_keys=True,
    )
    return hashlib.sha256(canonical.encode()).digest()


def build_video_prompt(shot: ShotSpec) -> str:
    """Render only code-authored phrases and validated closed subject labels."""
    subjects = ", ".join(_SUBJECT_PHRASES[subject] for subject in shot.subjects)
    return (
        f"{_TEMPLATE_PHRASES[shot.template]} featuring {subjects}. "
        f"{_MOTION_PHRASES[shot.motion]} {_STYLE}"
    )


def is_closed_video_prompt(prompt: str) -> bool:
    """Reject any positive prompt which cannot be reconstructed from the closed vocabulary."""
    template_phrase, template_separator, scene = prompt.partition(" featuring ")
    subject_phrases, subject_separator, motion_and_style = scene.partition(". ")
    motion_phrase, style_separator, extra = motion_and_style.rpartition(f" {_STYLE}")
    if not (template_separator and subject_separator and style_separator) or extra:
        return False
    try:
        shot = ShotSpec(
            template=_TEMPLATE_BY_PHRASE[template_phrase],
            subjects=[_SUBJECT_BY_PHRASE[phrase] for phrase in subject_phrases.split(", ")],
            motion=_MOTION_BY_PHRASE[motion_phrase],
        )
    except (KeyError, ValidationError):
        return False
    return _static_finding(shot) is None and build_video_prompt(shot) == prompt


async def write_shot_list(request: ShotListRequest) -> OverviewShotList:
    if not request.scenes:
        return OverviewShotList(overview_id=request.overview_id, shots=[])
    proposed, _ = await generate_overview_json(
        request,
        prompt=SHOT_LIST_SYSTEM,
        quoted_data={
            "level": request.level.model_dump(),
            "scenes": [_labels(scene) for scene in request.scenes],
        },
        schema=ShotProposals,
        prompt_version=SHOT_LIST_VERSION,
        task=SHOT_LIST_TASK,
        model=flags.default_model_id(),
    )
    shots: list[OverviewShot] = []
    for shot in proposed.shots:
        if shot.scene_index >= len(request.scenes):
            raise OverviewUnavailable("shot_scene_out_of_bounds")
        scene = request.scenes[shot.scene_index]
        if _scene_finding(shot, scene):
            raise OverviewUnavailable("shot_proposal_outside_scene_scope")
        digest = _shot_identity(request, scene, shot)
        shots.append(
            OverviewShot(
                **shot.model_dump(exclude={"scene_index"}),
                shot_id=f"shot-{digest.hex()}",
                scene_id=scene.scene_id,
                keyframe_ref=scene.keyframe_ref,
                duration_s=5,
                seed=int.from_bytes(digest[:4], "big"),
            )
        )
    return OverviewShotList(overview_id=request.overview_id, shots=shots)


def reject_review(shot: OverviewShot, reason: ShotReviewReason) -> ShotReviewResult:
    return ShotReviewResult(
        verdict=ShotReviewVerdict(shot_id=shot.shot_id, approved=False, reasons=[reason]),
        prompt=None,
    )


async def review_shot(request: ShotReviewRequest) -> ShotReviewResult:
    shot = request.shot
    scene = request.scene
    if (shot.scene_id, shot.keyframe_ref) != (scene.scene_id, scene.keyframe_ref):
        return reject_review(shot, "invalid_shot")
    finding = _scene_finding(shot, scene)
    if finding:
        return reject_review(shot, finding)
    digest = _shot_identity(request, scene, shot)
    if shot.shot_id != f"shot-{digest.hex()}" or shot.seed != int.from_bytes(digest[:4], "big"):
        return reject_review(shot, "invalid_shot")
    try:
        decision, _ = await generate_overview_json(
            request,
            prompt=SHOT_REVIEW_SYSTEM,
            quoted_data={
                "level": request.level.model_dump(),
                "scene": _labels(scene),
                "shot": {
                    "template": shot.template,
                    "subjects": shot.subjects,
                    "motion": shot.motion,
                },
            },
            schema=ShotReviewDecision,
            prompt_version=SHOT_REVIEW_VERSION,
            task="verification",
            model=flags.advanced_model_id(),
        )
    except Exception:
        return reject_review(shot, "review_unavailable")
    return ShotReviewResult(
        verdict=ShotReviewVerdict(shot_id=shot.shot_id, **decision.model_dump()),
        prompt=build_video_prompt(shot) if decision.approved else None,
    )
