"""Model-Stack 2026-11 candidate intake & multi-format artifact governance.

Keeps eval-only candidates (e.g., inference-only Gemma 4 26B-A4B) strictly
distinct from training-approved bases and learner-serving aliases, treats BF16,
FP8, and each GGUF quantization as separate artifacts, enforces scale-matched
vision projector pinning on multimodal GGUF files, refuses GGUF as a training
base, and maintains independent model-weight permission vs. training-data
rights records.
"""

from __future__ import annotations

import hashlib
import json
import re
from collections.abc import Mapping
from pathlib import Path
from typing import Any

from aivo_ml.acquisition.hardware_profiles import (
    MODEL_STACK_HARDWARE_PROFILES,
    get_hardware_profile,
)

SCHEMA_VERSION = "aivo.model-stack-candidate/1"

CANDIDATE_ROLES: tuple[str, ...] = (
    "current_tutor_control",
    "current_reasoner_same_base_control",
    "routine_tutor_challenger",
    "deeper_teaching_challenger",
    "optional_visual_latency_comparison",
)

ADMISSION_CLASSES: tuple[str, ...] = (
    "approved_control",
    "challenger_pending_acquisition",
    "eval_only",
    "training_approved",
    "rejected",
)

ARTIFACT_FORMATS: tuple[str, ...] = ("safetensors", "gguf")
QUANTIZATION_PRECISIONS: tuple[str, ...] = (
    "bf16",
    "fp8",
    "gguf_q8_0",
    "gguf_q6_k",
    "gguf_q4_k_m",
)
THINKING_MODES: tuple[str, ...] = ("non_thinking", "thinking")

_DIGEST_RE = re.compile(r"^sha256:[0-9a-f]{64}$")
_SHA40_RE = re.compile(r"^[0-9a-f]{40}$")
_MODEL_REF_RE = re.compile(r"^hf:[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$")
_SLUG_RE = re.compile(r"^[a-z0-9][a-z0-9._-]{2,63}$")


def _canonical_sha256(payload: Any) -> str:
    body = json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False)
    return "sha256:" + hashlib.sha256(body.encode("utf-8")).hexdigest()


def _valid_optional_digest(value: Any) -> bool:
    return value is None or (isinstance(value, str) and bool(_DIGEST_RE.match(value)))


def validate_artifact_variant(
    variant: Mapping[str, Any],
    *,
    require_pinned_digests: bool = False,
    for_training: bool = False,
) -> list[str]:
    """Validate one concrete precision/format artifact (BF16, FP8, or GGUF)."""
    issues: list[str] = []
    artifact_id = str(variant.get("artifactId") or "").strip()
    if not artifact_id:
        issues.append("artifact-missing-artifactId")

    fmt = str(variant.get("artifactFormat") or "").strip()
    if fmt not in ARTIFACT_FORMATS:
        issues.append(f"artifact-invalid-format:{fmt!r}")

    precision = str(variant.get("precision") or "").strip()
    if precision not in QUANTIZATION_PRECISIONS:
        issues.append(f"artifact-invalid-precision:{precision!r}")

    if fmt == "gguf" and not precision.startswith("gguf_") and precision != "bf16":
        issues.append(f"gguf-artifact-unexpected-precision:{precision!r}")
    if fmt == "safetensors" and precision.startswith("gguf_"):
        issues.append(f"safetensors-artifact-cannot-carry-gguf-precision:{precision!r}")

    # GGUF is NEVER an adaptation / training base.
    training_eligible = bool(variant.get("trainingAdaptationEligible"))
    if fmt == "gguf" and training_eligible:
        issues.append("gguf-cannot-be-training-adaptation-base")
    if for_training:
        if fmt == "gguf":
            issues.append("training-refused:gguf-inference-file-is-not-an-adaptation-base")
        if not training_eligible:
            issues.append("training-refused:artifact-not-trainingAdaptationEligible")

    # Hardware profiles referenced must exist and accept the format + precision.
    hw_profiles = variant.get("hardwareProfileIds")
    if not isinstance(hw_profiles, list) or not hw_profiles:
        issues.append("artifact-missing-hardwareProfileIds")
    else:
        for pid in hw_profiles:
            if pid not in MODEL_STACK_HARDWARE_PROFILES:
                issues.append(f"artifact-unknown-hardwareProfileId:{pid!r}")
                continue
            prof = get_hardware_profile(pid)
            if fmt in ARTIFACT_FORMATS and fmt not in prof.artifact_formats:
                issues.append(f"artifact-format-incompatible-with-profile:{fmt}:{pid}")
            if precision in QUANTIZATION_PRECISIONS and precision not in prof.supported_precisions:
                issues.append(f"artifact-precision-incompatible-with-profile:{precision}:{pid}")
            if for_training and not prof.supports_training:
                issues.append(f"training-refused:profile-does-not-support-training:{pid}")

    # Digest fields (strict SHA-256 format whenever populated; mandatory when pinned).
    digest_fields = (
        "weightsDigest",
        "tokenizerDigest",
        "chatTemplateDigest",
        "processorDigest",
        "runtimeImageDigest",
    )
    for field_name in digest_fields:
        val = variant.get(field_name)
        if not _valid_optional_digest(val):
            issues.append(f"artifact-malformed-digest:{field_name}")
        elif require_pinned_digests and val is None:
            issues.append(f"artifact-unpinned-digest:{field_name}")

    # GGUF multimodal path MUST pin scale-matched vision projector + language weights.
    supports_vision = bool(variant.get("supportsVision"))
    proj_digest = variant.get("visionProjectorDigest")
    if not _valid_optional_digest(proj_digest):
        issues.append("artifact-malformed-digest:visionProjectorDigest")
    if fmt == "gguf" and supports_vision:
        lang_scale = str(variant.get("languageWeightsScale") or "").strip()
        proj_scale = str(variant.get("visionProjectorScale") or "").strip()
        if not lang_scale or not proj_scale:
            issues.append("gguf-vision-missing-scale-declaration")
        elif lang_scale != proj_scale:
            issues.append(
                f"gguf-vision-projector-scale-mismatch:{proj_scale}!={lang_scale}"
            )
        if not str(variant.get("visionProjectorFilename") or "").strip():
            issues.append("gguf-vision-missing-visionProjectorFilename")
        if require_pinned_digests and proj_digest is None:
            issues.append("gguf-vision-unpinned-visionProjectorDigest")

    ctx = variant.get("contextLimit")
    if not isinstance(ctx, int) or isinstance(ctx, bool) or ctx < 4096:
        issues.append(f"artifact-invalid-contextLimit:{ctx!r}")

    if not str(variant.get("runtimeBuild") or "").strip():
        issues.append("artifact-missing-runtimeBuild")

    return issues


def validate_candidate_record(
    record: Mapping[str, Any],
    *,
    require_pinned_for_execution: bool = False,
    for_training: bool = False,
) -> list[str]:
    """Validate a Model-Stack 2026-11 candidate intake record fail-closed."""
    issues: list[str] = []
    if record.get("schema") != SCHEMA_VERSION:
        issues.append(f"unexpected-schema:{record.get('schema')!r}")

    slug = str(record.get("candidateSlug") or "")
    if not _SLUG_RE.match(slug):
        issues.append(f"invalid-candidateSlug:{slug!r}")

    model_ref = str(record.get("modelRef") or "")
    if not _MODEL_REF_RE.match(model_ref):
        issues.append(f"invalid-modelRef:{model_ref!r}")

    role = str(record.get("role") or "")
    if role not in CANDIDATE_ROLES:
        issues.append(f"invalid-role:{role!r}")

    admission_class = str(record.get("admissionClass") or "")
    if admission_class not in ADMISSION_CLASSES:
        issues.append(f"invalid-admissionClass:{admission_class!r}")

    # Source revision must be 40-hex when present (mandatory for live execution).
    rev = record.get("sourceRevision")
    if rev is not None and (not isinstance(rev, str) or not _SHA40_RE.match(rev)):
        issues.append(f"invalid-sourceRevision:{rev!r}")
    if require_pinned_for_execution and rev is None:
        issues.append("unpinned-sourceRevision")

    # Separate weight-permission record vs. training-data rights record.
    weight_license = record.get("weightLicenseRecord")
    training_rights = record.get("trainingDataRightsRecord")
    if not isinstance(weight_license, Mapping):
        issues.append("missing-weightLicenseRecord")
    else:
        if not str(weight_license.get("licenseId") or "").strip():
            issues.append("weightLicenseRecord-missing-licenseId")
        if not _valid_optional_digest(weight_license.get("noticeDigest")):
            issues.append("weightLicenseRecord-malformed-noticeDigest")
        if not _valid_optional_digest(weight_license.get("licenseTextDigest")):
            issues.append("weightLicenseRecord-malformed-licenseTextDigest")
        if require_pinned_for_execution and not weight_license.get("reviewed"):
            issues.append("weightLicenseRecord-not-reviewed")

    if not isinstance(training_rights, Mapping):
        issues.append("missing-trainingDataRightsRecord")
    else:
        if training_rights.get("separateFromWeightLicense") is not True:
            issues.append("trainingDataRightsRecord-must-declare-separateFromWeightLicense")
        if training_rights.get("dataRightsPlanSection2_5Enforced") is not True:
            issues.append("trainingDataRightsRecord-missing-section2_5-enforcement")

    # Serving vs. eval-only vs. training separation.
    eval_only = admission_class == "eval_only"
    training_allowed = bool(record.get("trainingAllowed"))
    if eval_only and training_allowed:
        issues.append("eval-only-candidate-cannot-set-trainingAllowed")
    if for_training and (eval_only or not training_allowed):
        issues.append(f"training-refused:candidate-admissionClass={admission_class}")

    serving_aliases = record.get("learnerServingAliases")
    if not isinstance(serving_aliases, list):
        issues.append("missing-learnerServingAliases-list")
    elif eval_only and serving_aliases:
        issues.append("eval-only-candidate-cannot-bind-learnerServingAliases")

    # OmniEdu non-thinking & publisher template/processor requirement.
    chat_cfg = record.get("chatConfiguration")
    if not isinstance(chat_cfg, Mapping):
        issues.append("missing-chatConfiguration")
    else:
        default_thinking = str(chat_cfg.get("defaultThinkingMode") or "")
        if default_thinking not in THINKING_MODES:
            issues.append(f"invalid-defaultThinkingMode:{default_thinking!r}")
        if "omni-edu" in slug and default_thinking != "non_thinking":
            issues.append("omniedu-must-default-to-non_thinking")
        if "omni-edu" in slug and chat_cfg.get("usePublisherChatTemplateAndProcessor") is not True:
            issues.append("omniedu-must-use-publisher-chat-template-and-processor")

    # Modality & speech-route separation (critical for inference-only Gemma 4 26B-A4B).
    modalities = record.get("modalities")
    if not isinstance(modalities, Mapping):
        issues.append("missing-modalities")
    elif "gemma-4" in slug:
        if modalities.get("audioOutput") is not False:
            issues.append("gemma-4-26b-a4b-does-not-produce-audio-output")
        if modalities.get("speechRoute") != "separate_owned_asr_tts":
            issues.append("gemma-4-26b-a4b-must-declare-separate_owned_asr_tts")
        if admission_class != "eval_only":
            issues.append("gemma-4-26b-a4b-must-remain-eval_only-until-separate-decision")

    # Validate each precision/format artifact independently and require unique artifactIds.
    variants = record.get("artifacts")
    if not isinstance(variants, list) or not variants:
        issues.append("missing-artifacts-list")
    else:
        seen_ids: set[str] = set()
        seen_pairs: set[tuple[str, str]] = set()
        for idx, variant in enumerate(variants):
            if not isinstance(variant, Mapping):
                issues.append(f"artifact[{idx}]-not-object")
                continue
            aid = str(variant.get("artifactId") or "")
            if aid in seen_ids:
                issues.append(f"duplicate-artifactId:{aid}")
            seen_ids.add(aid)
            pair = (str(variant.get("artifactFormat") or ""), str(variant.get("precision") or ""))
            if pair in seen_pairs:
                issues.append(f"duplicate-artifact-format-precision:{pair}")
            seen_pairs.add(pair)
            issues.extend(
                f"artifact[{aid or idx}]:{i}"
                for i in validate_artifact_variant(
                    variant,
                    require_pinned_digests=require_pinned_for_execution,
                    for_training=for_training,
                )
            )

    return issues


def validate_candidate_directory(
    directory: Path,
    *,
    require_pinned_for_execution: bool = False,
) -> dict[str, Any]:
    """Validate all candidate JSON manifests under ``directory``."""
    files = sorted(directory.glob("*.json"))
    records: list[dict[str, Any]] = []
    all_issues: dict[str, list[str]] = {}
    seen_slugs: set[str] = set()
    for path in files:
        doc = json.loads(path.read_text(encoding="utf-8"))
        issues = validate_candidate_record(
            doc, require_pinned_for_execution=require_pinned_for_execution
        )
        slug = str(doc.get("candidateSlug") or "")
        if slug != path.stem:
            issues.append(f"filename-slug-mismatch:{path.stem}!={slug}")
        if slug in seen_slugs:
            issues.append(f"duplicate-candidateSlug:{slug}")
        seen_slugs.add(slug)
        if issues:
            all_issues[path.name] = issues
        records.append(
            {
                "file": path.name,
                "candidateSlug": slug,
                "modelRef": doc.get("modelRef"),
                "role": doc.get("role"),
                "admissionClass": doc.get("admissionClass"),
                "artifactCount": len(doc.get("artifacts") or []),
                "trainingAllowed": bool(doc.get("trainingAllowed")),
                "recordDigest": _canonical_sha256(doc),
            }
        )
    return {
        "schema": "aivo.model-stack-candidate-validation/1",
        "directory": str(directory),
        "count": len(records),
        "valid": not all_issues and len(records) > 0,
        "records": records,
        "issues": all_issues,
    }


__all__ = [
    "ADMISSION_CLASSES",
    "ARTIFACT_FORMATS",
    "CANDIDATE_ROLES",
    "QUANTIZATION_PRECISIONS",
    "SCHEMA_VERSION",
    "THINKING_MODES",
    "validate_artifact_variant",
    "validate_candidate_directory",
    "validate_candidate_record",
]
