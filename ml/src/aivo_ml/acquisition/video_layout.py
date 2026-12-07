"""Reviewed video artifact layouts, independent of publisher-supplied code.

The class and path maps come from the publishers' immutable Hub metadata.
Only those built-in Diffusers/Transformers classes are loadable. LongCat's
native layout is recognized for quarantine inspection without importing it.
"""

from __future__ import annotations

import fnmatch
import re
from collections.abc import Mapping
from dataclasses import dataclass
from typing import Any

from aivo_ml.acquisition.inspection import MAX_JSON_DEPTH, inspect_json_document, json_depth
from aivo_ml.acquisition.policy import AcquisitionPolicy

DIFFUSION_WEIGHT_STEM = "diffusion_pytorch_model"
TOKENIZER_CLASSES = ("T5Tokenizer", "T5TokenizerFast")
SHARD_SUFFIX = r"-(\d{5})-of-(\d{5})\.safetensors"
TOKENIZER_FILES = frozenset(
    {"special_tokens_map.json", "spiece.model", "tokenizer.json", "tokenizer_config.json"}
)
STOCK_COMPONENTS = {
    "scheduler": ("diffusers", "UniPCMultistepScheduler"),
    "text_encoder": ("transformers", "UMT5EncoderModel"),
    "tokenizer": ("transformers", "T5TokenizerFast"),
    "transformer": ("diffusers", "WanTransformer3DModel"),
    "vae": ("diffusers", "AutoencoderKLWan"),
}


@dataclass(frozen=True)
class VideoArtifactLayout:
    repo: str
    kind: str
    pipeline_class: str | None = None
    components: tuple[str, ...] = ()
    null_components: tuple[str, ...] = ()
    adapter_path: str | None = None
    base_slug: str | None = None

    def required_metadata(self) -> set[str]:
        if self.kind == "video_lora":
            return set()
        configs = {"model_index.json", "scheduler/scheduler_config.json"}
        configs.update(f"tokenizer/{name}" for name in TOKENIZER_FILES)
        configs.update(
            f"{name}/config.json"
            for name in self.components
            if name not in ("tokenizer", "scheduler")
        )
        if self.kind == "native_video":
            configs.add("config.json")
        return configs

    def weight_stems(self) -> dict[str, str]:
        return {
            component: "model" if component == "text_encoder" else DIFFUSION_WEIGHT_STEM
            for component in self.components
            if component not in ("scheduler", "tokenizer")
        }

    def permitted_directories(self) -> set[str]:
        if self.adapter_path is not None:
            parent, _, _ = self.adapter_path.rpartition("/")
            return {parent} if parent else set()
        return set(self.components) | ({"lora"} if self.kind == "native_video" else set())

    def classify(self, path: str) -> str:
        if path in self.required_metadata():
            return "tokenizer" if path.startswith("tokenizer/") else "config"
        if self.adapter_path is not None and path == self.adapter_path:
            return "single-adapter"
        if self.kind == "native_video" and path in (
            "lora/cfg_step_lora.safetensors",
            "lora/refinement_lora.safetensors",
        ):
            return "single-adapter"
        folder, _, name = path.rpartition("/")
        stem = self.weight_stems().get(folder)
        if stem is not None:
            if name == f"{stem}.safetensors" or re.fullmatch(re.escape(stem) + SHARD_SUFFIX, name):
                return "weight"
            if name == f"{stem}.safetensors.index.json":
                return "weight-index"
        if not folder and any(
            fnmatch.fnmatchcase(path, pattern) for pattern in ("README*", "LICENSE*", "NOTICE*")
        ):
            return "doc"
        if path in ("acquisition_manifest.json", "sbom.json"):
            return "sidecar"
        return "unexpected"

    def intentionally_excluded(self, path: str) -> bool:
        # Hub display assets and workflow examples are outside the model
        # payload. Filename taint checks run before this exclusion.
        if path == ".gitattributes":
            return True
        if self.kind == "video_lora":
            return self.classify(path) == "unexpected"
        return bool(re.fullmatch(r"(?:assets|examples)/[^/]+\.(?:png|jpe?g|svg)", path, re.I))

    def missing_file_issues(self, paths: set[str]) -> list[str]:
        required = self.required_metadata()
        if self.adapter_path:
            required.add(self.adapter_path)
        if self.kind == "native_video":
            required.update({"lora/cfg_step_lora.safetensors", "lora/refinement_lora.safetensors"})
        issues = [f"missing-required-file:{name}" for name in sorted(required - paths)]
        for folder in self.weight_stems():
            if not any(
                path.startswith(folder + "/") and self.classify(path) == "weight" for path in paths
            ):
                issues.append(f"missing-required-file:{folder}/safetensors")
        return issues


def _lightning(path: str, base_slug: str) -> VideoArtifactLayout:
    return VideoArtifactLayout(
        repo="lightx2v/Wan2.2-Lightning",
        kind="video_lora",
        adapter_path=path,
        base_slug=base_slug,
    )


VIDEO_ARTIFACTS = {
    "wan-video": VideoArtifactLayout(
        repo="Wan-AI/Wan2.2-I2V-A14B-Diffusers",
        kind="diffusers_video",
        pipeline_class="WanImageToVideoPipeline",
        components=(*STOCK_COMPONENTS, "transformer_2"),
        null_components=("image_encoder", "image_processor"),
    ),
    "wan-video-t2v": VideoArtifactLayout(
        repo="Wan-AI/Wan2.2-T2V-A14B-Diffusers",
        kind="diffusers_video",
        pipeline_class="WanPipeline",
        components=(*STOCK_COMPONENTS, "transformer_2"),
    ),
    "wan-video-ti2v": VideoArtifactLayout(
        repo="Wan-AI/Wan2.2-TI2V-5B-Diffusers",
        kind="diffusers_video",
        pipeline_class="WanPipeline",
        components=tuple(STOCK_COMPONENTS),
        null_components=("transformer_2",),
    ),
    "longcat-video": VideoArtifactLayout(
        repo="meituan-longcat/LongCat-Video",
        kind="native_video",
        components=("dit", "scheduler", "text_encoder", "tokenizer", "vae"),
    ),
    "wan-video-lora-i2v-high": _lightning(
        "Wan2.2-I2V-A14B-4steps-lora-rank64-Seko-V1/high_noise_model.safetensors",
        "wan-video",
    ),
    "wan-video-lora-i2v-low": _lightning(
        "Wan2.2-I2V-A14B-4steps-lora-rank64-Seko-V1/low_noise_model.safetensors",
        "wan-video",
    ),
    "wan-video-lora-t2v-high": _lightning(
        "Wan2.2-T2V-A14B-4steps-lora-rank64-Seko-V1.1/high_noise_model.safetensors",
        "wan-video-t2v",
    ),
    "wan-video-lora-t2v-low": _lightning(
        "Wan2.2-T2V-A14B-4steps-lora-rank64-Seko-V1.1/low_noise_model.safetensors",
        "wan-video-t2v",
    ),
}


def component_classes(layout: VideoArtifactLayout) -> dict[str, tuple[str, str]]:
    if layout.kind == "native_video":
        return {
            "scheduler": ("diffusers", "FlowMatchEulerDiscreteScheduler"),
            "dit": ("native", "LongCatVideoTransformer3DModel"),
            **{key: STOCK_COMPONENTS[key] for key in ("text_encoder", "tokenizer", "vae")},
        }
    return {
        name: STOCK_COMPONENTS["transformer" if name == "transformer_2" else name]
        for name in layout.components
    }


def inspect_video_document(layout: VideoArtifactLayout, name: str, payload: Any) -> list[str]:
    if not isinstance(payload, dict):
        return [f"video-metadata-not-an-object:{name}"]
    if json_depth(payload) > MAX_JSON_DEPTH:
        return [f"video-metadata-too-deep:{name}"]
    issues = inspect_json_document(
        name,
        payload,
        require_model_type=name == "text_encoder/config.json",
        tokenizer_classes=TOKENIZER_CLASSES,
    )
    if name in ("model_index.json", "config.json") and layout.kind == "native_video":
        if payload != {"model_name": "LongCat-Video"}:
            issues.append(f"unreviewed-native-video-index:{name}")
    elif name == "model_index.json":
        classes: dict[str, list[str | None]] = {
            key: list(value) for key, value in component_classes(layout).items()
        }
        classes.update({key: [None, None] for key in layout.null_components})
        if payload.get("_class_name") != layout.pipeline_class:
            issues.append(f"unreviewed-video-pipeline:{payload.get('_class_name')!r}")
        for key, value in classes.items():
            if payload.get(key) != value:
                issues.append(f"unreviewed-video-component:{key}:{payload.get(key)!r}")
        allowed_metadata = {
            "_class_name",
            "_diffusers_version",
            "boundary_ratio",
            "expand_timesteps",
        }
        for key in sorted(set(payload) - set(classes) - allowed_metadata):
            issues.append(f"unknown-video-index-field:{key}")
        version = payload.get("_diffusers_version")
        if version is not None and not isinstance(version, str):
            issues.append("invalid-diffusers-version")
        ratio = payload.get("boundary_ratio")
        if ratio is not None and (
            isinstance(ratio, bool) or not isinstance(ratio, (int, float)) or not 0 < ratio < 1
        ):
            issues.append("invalid-video-boundary-ratio")
        if "expand_timesteps" in payload and not isinstance(payload["expand_timesteps"], bool):
            issues.append("invalid-video-expand-timesteps")
    elif name == "text_encoder/config.json":
        if payload.get("model_type") != "umt5" or payload.get("architectures") != [
            "UMT5EncoderModel"
        ]:
            issues.append(f"unreviewed-video-component-config:{name}")
    elif name.endswith(("config.json", "scheduler_config.json")) and not name.startswith(
        "tokenizer/"
    ):
        folder = name.partition("/")[0]
        klass = component_classes(layout).get(folder)
        if klass is not None and payload.get("_class_name") != klass[1]:
            issues.append(f"unreviewed-video-component-config:{name}")
    return issues


def video_layout_for_record(record: Mapping[str, Any] | None) -> VideoArtifactLayout | None:
    if record is None:
        return None
    slug = str(record.get("candidateSlug") or "")
    layout = VIDEO_ARTIFACTS.get(slug)
    return layout if layout and record.get("modelRef") == f"hf:{layout.repo}" else None


def classify_video_listing(
    layout: VideoArtifactLayout, path: str, policy: AcquisitionPolicy
) -> tuple[str, list[str]]:
    """The Hub may list display assets. Its entire tree still gets the taint screen."""
    findings = policy.check_filename(path) + AcquisitionPolicy().check_filename(path)
    blockers = [
        problem
        for problem in dict.fromkeys(findings)
        if not problem.startswith("file-not-allowlisted")
    ]
    if blockers:
        return "tainting", blockers
    role = layout.classify(path)
    if role not in ("unexpected", "sidecar"):
        return "acquirable", []
    if layout.intentionally_excluded(path):
        return "not-allowlisted", []
    return "tainting", [f"unreviewed-video-file:{path}"]
