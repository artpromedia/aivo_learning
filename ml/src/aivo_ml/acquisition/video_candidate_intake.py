"""Video clip model candidate intake for the ``aivo-video`` role.

The language-model intake in :mod:`aivo_ml.acquisition.model_stack_intake`
assumes vLLM/llama.cpp runtimes and text context windows, so it cannot
validate diffusion video models. This module validates the records under
``ml/model-stack-candidates/video/`` against video-specific rules:

* diffusion runtime profiles kept apart from the vLLM profiles, so a vLLM
  receipt can never certify a video deployment and vice versa;
* a red-team license screen that is separate from, and never a substitute
  for, the legal review recorded in ``weightLicenseRecord``;
* fail-closed serving: a record may bind ``learnerServingAliases`` only when
  its legal review is done, its license screen is ``eligible`` and its
  source revision is pinned;
* clip policy bounds: prompts come from lesson scripts only, clips are made
  ahead of time for the reserve, and automated gates run on every clip.
"""

from __future__ import annotations

import json
import re
from collections.abc import Mapping
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from aivo_ml.acquisition.model_stack_intake import (
    ADMISSION_CLASSES,
    SCHEMA_VERSION,
)

VIDEO_ROLES: tuple[str, ...] = ("explainer_scene_clip_generator",)
VIDEO_CANONICAL_MODEL_ID = "aivo-video"
VIDEO_POOL = "video-clip-reserve"

LICENSE_SCREEN_VERDICTS: tuple[str, ...] = ("eligible", "restricted", "excluded")
SELECTION_RANKS: tuple[str, ...] = ("primary", "fallback", "watch", "not_selected")
ARTIFACT_KINDS: tuple[str, ...] = ("base_weights", "distillation_lora")
VIDEO_PRECISIONS: tuple[str, ...] = ("bf16", "fp8")
#: Territories AIVO serves today (privacy policy cites COPPA/FERPA, EU GDPR, UK GDPR).
SERVED_TERRITORIES: tuple[str, ...] = ("US", "EU", "UK")

_DIGEST_RE = re.compile(r"^sha256:[0-9a-f]{64}$")
_SHA40_RE = re.compile(r"^[0-9a-f]{40}$")
_MODEL_REF_RE = re.compile(r"^hf:[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$")
_SLUG_RE = re.compile(r"^[a-z0-9][a-z0-9._-]{2,63}$")
_DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")


@dataclass(frozen=True)
class VideoRuntimeProfile:
    """One diffusion serving lane. Never interchangeable with a vLLM profile."""

    profile_id: str
    vendor: str
    runtime: str
    gpu_family: str
    min_usable_gpu_memory_mib: int
    supported_precisions: tuple[str, ...]


#: Closed table of diffusion video serving lanes. Separate from
#: ``MODEL_STACK_HARDWARE_PROFILES`` on purpose (different runtime, different receipts).
VIDEO_HARDWARE_PROFILES: dict[str, VideoRuntimeProfile] = {
    p.profile_id: p
    for p in (
        VideoRuntimeProfile(
            "runpod-h100-sxm-80gb-diffusers-cuda",
            "nvidia",
            "diffusers",
            "nvidia-h100-80gb",
            80000,
            ("bf16", "fp8"),
        ),
        VideoRuntimeProfile(
            "runpod-h100-pcie-80gb-diffusers-cuda",
            "nvidia",
            "diffusers",
            "nvidia-h100-80gb",
            80000,
            ("bf16", "fp8"),
        ),
        VideoRuntimeProfile(
            "runpod-a100-sxm-80gb-diffusers-cuda",
            "nvidia",
            "diffusers",
            "nvidia-a100-80gb",
            80000,
            ("bf16",),
        ),
        VideoRuntimeProfile(
            "runpod-l40s-48gb-diffusers-cuda",
            "nvidia",
            "diffusers",
            "nvidia-l40s-48gb",
            46000,
            ("bf16", "fp8"),
        ),
        VideoRuntimeProfile(
            "amd-mi300x-192gb-diffusers-rocm",
            "amd",
            "diffusers",
            "amd-mi300x-192gb",
            190000,
            ("bf16", "fp8"),
        ),
    )
}


def _valid_optional_digest(value: Any) -> bool:
    return value is None or (isinstance(value, str) and bool(_DIGEST_RE.match(value)))


def validate_video_artifact(
    artifact: Mapping[str, Any], *, require_pinned: bool = False
) -> list[str]:
    issues: list[str] = []
    if not str(artifact.get("artifactId") or "").strip():
        issues.append("artifact-missing-artifactId")
    kind = artifact.get("artifactKind")
    if kind not in ARTIFACT_KINDS:
        issues.append(f"artifact-invalid-artifactKind:{kind!r}")
    if kind == "distillation_lora" and not str(artifact.get("baseArtifactId") or "").strip():
        issues.append("distillation-lora-missing-baseArtifactId")
    ref = artifact.get("modelRef")
    if ref is not None and not _MODEL_REF_RE.match(str(ref)):
        issues.append(f"artifact-invalid-modelRef:{ref!r}")
    if artifact.get("artifactFormat") != "safetensors":
        issues.append(f"artifact-invalid-format:{artifact.get('artifactFormat')!r}")
    precision = artifact.get("precision")
    if precision not in VIDEO_PRECISIONS:
        issues.append(f"artifact-invalid-precision:{precision!r}")
    if artifact.get("trainingAdaptationEligible") is not False:
        issues.append("video-artifact-is-inference-only")
    profiles = artifact.get("hardwareProfileIds")
    if not isinstance(profiles, list) or not profiles:
        issues.append("artifact-missing-hardwareProfileIds")
    else:
        for pid in profiles:
            prof = VIDEO_HARDWARE_PROFILES.get(pid)
            if prof is None:
                issues.append(f"artifact-unknown-video-hardwareProfileId:{pid!r}")
            elif precision in VIDEO_PRECISIONS and precision not in prof.supported_precisions:
                issues.append(f"artifact-precision-incompatible-with-profile:{precision}:{pid}")
    for field in ("weightsDigest", "runtimeImageDigest"):
        value = artifact.get(field)
        if not _valid_optional_digest(value):
            issues.append(f"artifact-malformed-digest:{field}")
        elif require_pinned and value is None:
            issues.append(f"artifact-unpinned-digest:{field}")
    if not str(artifact.get("runtimeBuild") or "").strip():
        issues.append("artifact-missing-runtimeBuild")
    return issues


def _validate_license_screen(screen: Any) -> list[str]:
    if not isinstance(screen, Mapping):
        return ["missing-licenseScreen"]
    issues: list[str] = []
    verdict = screen.get("verdict")
    if verdict not in LICENSE_SCREEN_VERDICTS:
        issues.append(f"licenseScreen-invalid-verdict:{verdict!r}")
    excluded = screen.get("territoriesExcluded")
    if not isinstance(excluded, list):
        issues.append("licenseScreen-missing-territoriesExcluded")
    elif verdict == "eligible" and any(t in SERVED_TERRITORIES for t in excluded):
        issues.append("licenseScreen-eligible-but-excludes-a-served-territory")
    if not isinstance(screen.get("sources"), list) or not screen.get("sources"):
        issues.append("licenseScreen-missing-sources")
    if not _DATE_RE.match(str(screen.get("screenedAt") or "")):
        issues.append("licenseScreen-missing-screenedAt")
    if screen.get("isLegalReview") is not False:
        issues.append("licenseScreen-must-declare-isLegalReview-false")
    return issues


def validate_video_candidate_record(
    record: Mapping[str, Any], *, require_pinned_for_execution: bool = False
) -> list[str]:
    """Validate one video clip model candidate record, fail closed."""
    issues: list[str] = []
    if record.get("schema") != SCHEMA_VERSION:
        issues.append(f"unexpected-schema:{record.get('schema')!r}")
    slug = str(record.get("candidateSlug") or "")
    if not _SLUG_RE.match(slug):
        issues.append(f"invalid-candidateSlug:{slug!r}")
    if not _MODEL_REF_RE.match(str(record.get("modelRef") or "")):
        issues.append(f"invalid-modelRef:{record.get('modelRef')!r}")
    if record.get("role") not in VIDEO_ROLES:
        issues.append(f"invalid-video-role:{record.get('role')!r}")
    admission = record.get("admissionClass")
    if admission not in ADMISSION_CLASSES:
        issues.append(f"invalid-admissionClass:{admission!r}")
    if record.get("targetCanonicalModelId") != VIDEO_CANONICAL_MODEL_ID:
        issues.append("video-candidate-must-target-aivo-video")
    if record.get("targetCanonicalPool") != VIDEO_POOL:
        issues.append("video-candidate-must-target-video-clip-reserve")
    if record.get("trainingAllowed") is not False:
        issues.append("video-candidate-is-inference-only")
    rank = record.get("selectionRank")
    if rank not in SELECTION_RANKS:
        issues.append(f"invalid-selectionRank:{rank!r}")

    rev = record.get("sourceRevision")
    if rev is not None and not (isinstance(rev, str) and _SHA40_RE.match(rev)):
        issues.append(f"invalid-sourceRevision:{rev!r}")
    if require_pinned_for_execution and rev is None:
        issues.append("unpinned-sourceRevision")

    weight_license = record.get("weightLicenseRecord")
    if (
        not isinstance(weight_license, Mapping)
        or not str(weight_license.get("licenseId") or "").strip()
    ):
        issues.append("missing-weightLicenseRecord-licenseId")
        weight_license = {}
    for field in ("licenseTextDigest", "noticeDigest"):
        if not _valid_optional_digest(weight_license.get(field)):
            issues.append(f"weightLicenseRecord-malformed-{field}")

    screen = record.get("licenseScreen")
    issues.extend(_validate_license_screen(screen))
    verdict = screen.get("verdict") if isinstance(screen, Mapping) else None
    if verdict == "excluded" and admission != "rejected":
        issues.append("license-excluded-candidate-must-be-rejected")
    if verdict == "excluded" and rank in ("primary", "fallback"):
        issues.append("license-excluded-candidate-cannot-be-selected")
    if rank in ("primary", "fallback") and verdict != "eligible":
        issues.append("selected-candidate-needs-eligible-licenseScreen")

    aliases = record.get("learnerServingAliases")
    if not isinstance(aliases, list):
        issues.append("missing-learnerServingAliases-list")
    elif aliases:
        if weight_license.get("reviewed") is not True:
            issues.append("serving-alias-requires-completed-legal-review")
        if verdict != "eligible":
            issues.append("serving-alias-requires-eligible-licenseScreen")
        if rev is None:
            issues.append("serving-alias-requires-pinned-sourceRevision")
        if admission in ("rejected", "eval_only"):
            issues.append(f"serving-alias-forbidden-for-admissionClass:{admission}")

    modalities = record.get("modalities")
    if not isinstance(modalities, Mapping) or modalities.get("videoOutput") is not True:
        issues.append("video-candidate-must-declare-videoOutput")

    bounds = record.get("clipPolicyBounds")
    if not isinstance(bounds, Mapping):
        issues.append("missing-clipPolicyBounds")
    else:
        if bounds.get("promptSource") != "lesson_script_derived_only":
            issues.append("clip-prompts-must-be-lesson-script-derived")
        if bounds.get("generationTrigger") != "reserve_ahead_of_time_only":
            issues.append("clips-must-be-generated-ahead-of-time-for-the-reserve")
        if bounds.get("requiresAutomatedGatesAndWs9VisionReview") is not True:
            issues.append("clips-must-pass-automated-gates-and-ws9-review")
        lo, hi = bounds.get("minDurationSec"), bounds.get("maxDurationSec")
        if not (isinstance(lo, int) and isinstance(hi, int) and 0 < lo <= hi <= 15):
            issues.append(f"clip-duration-bounds-invalid:{lo!r}..{hi!r}")

    artifacts = record.get("artifacts")
    if not isinstance(artifacts, list) or not artifacts:
        issues.append("missing-artifacts-list")
    else:
        seen: set[str] = set()
        ids = {str(a.get("artifactId")) for a in artifacts if isinstance(a, Mapping)}
        for idx, art in enumerate(artifacts):
            if not isinstance(art, Mapping):
                issues.append(f"artifact[{idx}]-not-object")
                continue
            aid = str(art.get("artifactId") or idx)
            if aid in seen:
                issues.append(f"duplicate-artifactId:{aid}")
            seen.add(aid)
            base = art.get("baseArtifactId")
            if base is not None and str(base) not in ids:
                issues.append(f"artifact[{aid}]:baseArtifactId-not-in-record:{base}")
            issues.extend(
                f"artifact[{aid}]:{i}"
                for i in validate_video_artifact(art, require_pinned=require_pinned_for_execution)
            )
    return issues


def validate_video_candidate_directory(
    directory: Path, *, require_pinned_for_execution: bool = False
) -> dict[str, Any]:
    """Validate every video candidate under ``directory`` plus cross-record rules."""
    files = sorted(Path(directory).glob("*.json"))
    records: list[dict[str, Any]] = []
    all_issues: dict[str, list[str]] = {}
    ranks: dict[str, list[str]] = {}
    for path in files:
        doc = json.loads(path.read_text(encoding="utf-8"))
        issues = validate_video_candidate_record(
            doc, require_pinned_for_execution=require_pinned_for_execution
        )
        slug = str(doc.get("candidateSlug") or "")
        if slug != path.stem:
            issues.append(f"filename-slug-mismatch:{path.stem}!={slug}")
        ranks.setdefault(str(doc.get("selectionRank")), []).append(slug)
        if issues:
            all_issues[path.name] = issues
        records.append(
            {
                "file": path.name,
                "candidateSlug": slug,
                "modelRef": doc.get("modelRef"),
                "admissionClass": doc.get("admissionClass"),
                "selectionRank": doc.get("selectionRank"),
                "licenseScreen": (doc.get("licenseScreen") or {}).get("verdict"),
            }
        )
    cross: list[str] = []
    for rank in ("primary", "fallback"):
        if len(ranks.get(rank, [])) != 1:
            cross.append(f"exactly-one-{rank}-required:{sorted(ranks.get(rank, []))}")
    if cross:
        all_issues["<directory>"] = cross
    return {
        "schema": "aivo.video-candidate-validation/1",
        "directory": str(directory),
        "count": len(records),
        "valid": not all_issues and bool(records),
        "records": records,
        "issues": all_issues,
    }


__all__ = [
    "LICENSE_SCREEN_VERDICTS",
    "SELECTION_RANKS",
    "SERVED_TERRITORIES",
    "VIDEO_CANONICAL_MODEL_ID",
    "VIDEO_HARDWARE_PROFILES",
    "VIDEO_POOL",
    "VIDEO_ROLES",
    "VideoRuntimeProfile",
    "validate_video_artifact",
    "validate_video_candidate_directory",
    "validate_video_candidate_record",
]
