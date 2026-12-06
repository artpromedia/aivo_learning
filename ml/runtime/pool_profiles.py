"""ADR 0024 — serving-pool profiles derived from the governed model registry.

The two dual-model pools (``default-tutoring`` → aivo-tutor, ``advanced-
reasoning`` → aivo-reasoner) are described ONCE, in ``ml/model-registry/
<model>.json`` (``servingProfile`` + ``contextWindow`` + ``variants``).
Everything the serving layer needs for a pool is DERIVED from that record
here, so the k8s runtime-bounds ConfigMaps, the RunPod fleet env, the
hardened vLLM argv and the runtime adapter bounds can never drift from
what the registry says (``ml/tests/test_dual_model_runtime.py`` asserts the
committed manifests against these derivations).

Stdlib only, like the rest of ``ml/runtime`` — this module ships to the
inference Pod (docker/Dockerfile.ali-inference copies ``ml/model-registry``
next to it) and must not import ``aivo_ml``.
"""

from __future__ import annotations

import json
import os
from dataclasses import dataclass
from pathlib import Path
from typing import Any

#: Closed vocabularies — TWINS of adapter.THINKING_MODES and of
#: vllm_config.ALLOWED_QUANTIZATIONS / ALLOWED_REASONING_PARSERS. Kept here
#: (rather than imported) so this module is import-free like the rest of the
#: runtime layer under mypy's package mapping; ml/tests/test_dual_model_runtime.py
#: asserts the twins are identical.
THINKING_MODES: tuple[str, ...] = ("non_thinking", "thinking")
ALLOWED_QUANTIZATIONS: tuple[str, ...] = ("", "fp8")
ALLOWED_REASONING_PARSERS: tuple[str, ...] = ("", "qwen3")

#: Served precisions (twin of aivo_ml.model_registry.PRECISIONS).
PRECISIONS: tuple[str, ...] = ("bf16", "fp8")


def _vllm_quantization(precision: str) -> str:
    """The vLLM ``--quantization`` value for a served precision: FP8
    checkpoints are served as FP8; bf16 is the native dtype (no flag)."""
    return "fp8" if precision == "fp8" else ""


#: The two pools, and the GPU class both are registered for. Neither pool
#: may ever share an accelerator with the other (``colocateWithOtherPool``
#: must be false in every record); each runs at least two replicas across
#: two failure domains.
POOLS: tuple[str, ...] = ("default-tutoring", "advanced-reasoning")
POOL_GPU_CLASS: tuple[str, ...] = ("a100-pcie-80gb", "a100-sxm-80gb")
# Diffusion has no text context window or vLLM token budget. Keep this
# distinct from the two registry-derived text pools validated below.
VIDEO_POOL = "video-clip-reserve"
MIN_REPLICAS = 2
MIN_FAILURE_DOMAINS = 2
#: Inline image ceiling per request for a multimodal pool (the gateway's
#: admission bound is the first line; this is the runtime's own).
POOL_MAX_IMAGES = 4
POOL_MAX_IMAGE_BYTES = 4 * 1024 * 1024
#: Chars-per-token lower bound used to turn the context length into the
#: adapter's input-character ceiling (a prompt longer than this could never
#: fit the context window anyway).
_CHARS_PER_TOKEN_FLOOR = 3

#: Where the registry lives: an explicit env override, the image location
#: (Dockerfile.ali-inference), or the repository checkout.
REGISTRY_DIR_ENV = "AIVO_MODEL_REGISTRY_DIR"
IMAGE_REGISTRY_DIR = Path("/opt/aivo/ml/model-registry")


class PoolProfileError(ValueError):
    """A registry record cannot be served as a pool (fail closed)."""

    def __init__(self, issues: list[str]):
        super().__init__("pool profile refused: " + "; ".join(issues))
        self.issues = issues


@dataclass(frozen=True)
class PoolProfile:
    """Everything the serving layer needs for ONE pool, derived from its record."""

    model_id: str
    pool: str
    precision: str
    model_ref: str
    revision: str
    candidate_slug: str
    max_model_len: int
    max_num_batched_tokens: int
    max_num_seqs: int
    max_output_tokens: int
    gpu_memory_utilization: float
    thinking_modes: tuple[str, ...]
    default_thinking_mode: str
    reasoning_parser: str
    gpu_profiles: tuple[str, ...]
    multimodal: bool
    min_replicas: int
    failure_domains: int
    colocate_with_other_pool: bool

    @property
    def quantization(self) -> str:
        """The vLLM ``--quantization`` value for this pool's precision."""
        return _vllm_quantization(self.precision)

    @property
    def max_input_chars(self) -> int:
        return self.max_model_len * _CHARS_PER_TOKEN_FLOOR

    @property
    def max_images(self) -> int:
        return POOL_MAX_IMAGES if self.multimodal else 0

    @property
    def served_model_name(self) -> str:
        return self.model_id


def registry_dir() -> Path:
    override = os.environ.get(REGISTRY_DIR_ENV, "").strip()
    if override:
        return Path(override)
    if IMAGE_REGISTRY_DIR.is_dir():
        return IMAGE_REGISTRY_DIR
    return Path(__file__).resolve().parents[1] / "model-registry"


def _int(record: dict[str, Any], path: tuple[str, ...], issues: list[str]) -> int:
    node: Any = record
    for key in path:
        node = node.get(key) if isinstance(node, dict) else None
    if isinstance(node, bool) or not isinstance(node, int) or node <= 0:
        issues.append("invalid:" + ".".join(path))
        return 0
    return node


def profile_from_record(record: dict[str, Any]) -> PoolProfile:
    """Derive the pool profile; every problem is reported at once."""
    issues: list[str] = []
    model_id = str(record.get("modelId") or "")
    pool = str(record.get("pool") or "")
    if pool not in POOLS:
        issues.append(f"pool-unknown:{pool!r}")
    serving_variant = str(record.get("servingVariant") or "")
    variant = next(
        (
            v
            for v in record.get("variants") or []
            if isinstance(v, dict) and v.get("precision") == serving_variant
        ),
        None,
    )
    if variant is None:
        issues.append(f"serving-variant-not-declared:{serving_variant!r}")
        variant = {}
    profile = record.get("servingProfile") or {}
    if not isinstance(profile, dict):
        issues.append("servingProfile:missing")
        profile = {}
    # The record spells the served precision ("bf16" = the checkpoint's
    # native dtype, no vLLM quantization flag; "fp8" = the FP8 checkpoint).
    quantization = str(profile.get("quantization") or "")
    if quantization not in PRECISIONS:
        issues.append(f"quantization-not-allowed:{quantization!r}")
    elif quantization != serving_variant:
        issues.append("servingProfile.quantization-differs-from-servingVariant")
    if _vllm_quantization(quantization) not in ALLOWED_QUANTIZATIONS:
        issues.append(f"quantization-not-allowed:{quantization!r}")
    reasoning_parser = str(profile.get("reasoningParser") or "")
    if reasoning_parser not in ALLOWED_REASONING_PARSERS:
        issues.append(f"reasoning-parser-not-allowed:{reasoning_parser!r}")
    modes = tuple(str(m) for m in profile.get("thinkingModes") or ())
    if not modes or any(m not in THINKING_MODES for m in modes):
        issues.append(f"thinking-modes-invalid:{modes!r}")
    default_mode = str(profile.get("defaultThinkingMode") or "")
    if default_mode not in modes:
        issues.append(f"default-thinking-mode-not-allowed:{default_mode!r}")
    if "thinking" in modes and not reasoning_parser:
        issues.append("thinking-mode-without-a-reasoning-parser: private reasoning could leak")
    gpu_profiles = tuple(str(g) for g in profile.get("gpuProfiles") or ())
    if not gpu_profiles or any(g not in POOL_GPU_CLASS for g in gpu_profiles):
        issues.append(f"gpu-profiles-outside-the-80gb-class:{gpu_profiles!r}")
    if profile.get("colocateWithOtherPool") is not False:
        issues.append("colocateWithOtherPool:must-be-false")
    replicas = profile.get("replicas") or {}
    min_replicas = _int({"r": replicas}, ("r", "minimum"), issues)
    failure_domains = _int({"r": replicas}, ("r", "failureDomains"), issues)
    if min_replicas and min_replicas < MIN_REPLICAS:
        issues.append(f"replicas-below-minimum:{min_replicas}<{MIN_REPLICAS}")
    if failure_domains and failure_domains < MIN_FAILURE_DOMAINS:
        issues.append(f"failure-domains-below-minimum:{failure_domains}<{MIN_FAILURE_DOMAINS}")
    max_model_len = _int(profile, ("maxModelLen",), issues)
    serving_len = _int(record, ("contextWindow", "servingMaxModelLen"), issues)
    if max_model_len and serving_len and max_model_len != serving_len:
        issues.append("servingProfile.maxModelLen-differs-from-contextWindow.servingMaxModelLen")
    max_output = _int(record, ("contextWindow", "maxOutputTokens"), issues)
    if max_model_len and max_output and max_output >= max_model_len:
        issues.append("maxOutputTokens-not-below-max-model-len")
    utilisation_raw = profile.get("gpuMemoryUtilization")
    utilisation = (
        float(utilisation_raw)
        if isinstance(utilisation_raw, (int, float)) and not isinstance(utilisation_raw, bool)
        else 0.0
    )
    if not 0.0 < utilisation <= 0.98:
        issues.append(f"gpu-memory-utilization-out-of-range:{utilisation_raw!r}")
    modalities = set(record.get("modalities") or ())
    if issues:
        raise PoolProfileError(sorted(issues))
    return PoolProfile(
        model_id=model_id,
        pool=pool,
        precision=serving_variant,
        model_ref=str(variant.get("modelRef") or ""),
        revision=str(variant.get("revision") or ""),
        candidate_slug=str(variant.get("candidateSlug") or ""),
        max_model_len=max_model_len,
        max_num_batched_tokens=_int(profile, ("maxNumBatchedTokens",), issues),
        max_num_seqs=_int(profile, ("maxNumSeqs",), issues),
        max_output_tokens=max_output,
        gpu_memory_utilization=utilisation,
        thinking_modes=modes,
        default_thinking_mode=default_mode,
        reasoning_parser=reasoning_parser,
        gpu_profiles=gpu_profiles,
        multimodal="image" in modalities,
        min_replicas=min_replicas,
        failure_domains=failure_domains,
        colocate_with_other_pool=False,
    )


def load_pool_profiles(root: Path | None = None) -> dict[str, PoolProfile]:
    """Every pool the registry serves, keyed by pool. Fails closed on a
    record that cannot be served, a pool served twice, or a missing pool."""
    directory = root if root is not None else registry_dir()
    profiles: dict[str, PoolProfile] = {}
    issues: list[str] = []
    for path in sorted(directory.glob("*.json")):
        try:
            record = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, ValueError) as exc:
            issues.append(f"{path.name}:unreadable:{type(exc).__name__}")
            continue
        if not isinstance(record, dict) or "servingProfile" not in record:
            continue
        try:
            profile = profile_from_record(record)
        except PoolProfileError as exc:
            issues.extend(f"{path.name}:{i}" for i in exc.issues)
            continue
        if profile.pool in profiles:
            issues.append(f"pool-served-twice:{profile.pool}")
            continue
        profiles[profile.pool] = profile
    for pool in POOLS:
        if pool not in profiles:
            issues.append(f"pool-missing:{pool}")
    if issues:
        raise PoolProfileError(sorted(issues))
    return profiles


def profile_for_model(model_id: str, root: Path | None = None) -> PoolProfile:
    for profile in load_pool_profiles(root).values():
        if profile.model_id == model_id:
            return profile
    raise PoolProfileError([f"model-not-a-pool:{model_id}"])


def runtime_bounds_kwargs(profile: PoolProfile) -> dict[str, Any]:
    """The ``adapter.RuntimeBounds`` keyword arguments for this pool (never
    looser than the registry): ``RuntimeBounds(**runtime_bounds_kwargs(p))``."""
    return {
        "max_output_tokens": profile.max_output_tokens,
        "max_input_chars": profile.max_input_chars,
        "max_images": profile.max_images,
        "max_image_bytes": POOL_MAX_IMAGE_BYTES,
        "thinking_modes": profile.thinking_modes,
        "default_thinking_mode": profile.default_thinking_mode,
    }


def runtime_config_kwargs(
    profile: PoolProfile,
    snapshot_dir: str,
    weights_digest: str,
    *,
    model_version: str = "",
    deployment_id: str = "",
    bundle_digest: str = "",
    port: int = 8000,
) -> dict[str, Any]:
    """The ``vllm_config.VllmRuntimeConfig`` keyword arguments for one replica
    of this pool: ``VllmRuntimeConfig(**runtime_config_kwargs(...))``."""
    return {
        "model_snapshot_dir": snapshot_dir,
        "served_model_name": profile.served_model_name,
        "weights_digest": weights_digest,
        "max_model_len": profile.max_model_len,
        "max_num_batched_tokens": profile.max_num_batched_tokens,
        "max_num_seqs": profile.max_num_seqs,
        "max_output_tokens": profile.max_output_tokens,
        "gpu_memory_utilization": profile.gpu_memory_utilization,
        "port": port,
        "vision_enabled": profile.multimodal,
        "limit_mm_per_prompt_image": profile.max_images or 1,
        "quantization": profile.quantization,
        "reasoning_parser": profile.reasoning_parser,
        "model_id": profile.model_id,
        "model_version": model_version,
        "bundle_digest": bundle_digest,
        "deployment_id": deployment_id,
    }


def runtime_bounds_configmap(profile: PoolProfile) -> dict[str, str]:
    """The ``aivo-ali-runtime-bounds-<pool>`` ConfigMap data, exactly — the
    manifest is asserted against this (and the RunPod fleet env mirrors it)."""
    return {
        "AIVO_POOL": profile.pool,
        "AIVO_MAX_MODEL_LEN": str(profile.max_model_len),
        "AIVO_MAX_NUM_BATCHED_TOKENS": str(profile.max_num_batched_tokens),
        "AIVO_MAX_NUM_SEQS": str(profile.max_num_seqs),
        "AIVO_MAX_OUTPUT_TOKENS": str(profile.max_output_tokens),
        "AIVO_MAX_PROMPT_CHARS": str(profile.max_input_chars),
        "AIVO_MAX_IMAGES": str(profile.max_images),
        "AIVO_MAX_IMAGE_BYTES": str(POOL_MAX_IMAGE_BYTES),
        "AIVO_THINKING_MODES": ",".join(profile.thinking_modes),
        "AIVO_DEFAULT_THINKING_MODE": profile.default_thinking_mode,
        "AIVO_REASONING_PARSER": profile.reasoning_parser,
        "AIVO_QUANTIZATION": profile.quantization,
        "AIVO_GPU_MEMORY_UTILIZATION": str(profile.gpu_memory_utilization),
        "VLLM_ALLOW_RUNTIME_LORA_UPDATING": "0",
        "AIVO_RUNTIME_EGRESS_DISABLED": "1",
        "HF_HUB_OFFLINE": "1",
        "TRANSFORMERS_OFFLINE": "1",
    }


def pool_isolation_issues(profiles: dict[str, PoolProfile]) -> list[str]:
    """Cross-pool invariants: two distinct pools, two distinct models, no
    co-location anywhere, both on the 80 GB class, HA replica posture."""
    issues: list[str] = []
    if set(profiles) != set(POOLS):
        issues.append(f"pools-served:{sorted(profiles)}!={sorted(POOLS)}")
    models = [p.model_id for p in profiles.values()]
    if len(set(models)) != len(models):
        issues.append("one-model-serves-two-pools")
    for pool, profile in sorted(profiles.items()):
        if profile.colocate_with_other_pool:
            issues.append(f"{pool}:colocated")
        if profile.min_replicas < MIN_REPLICAS or profile.failure_domains < MIN_FAILURE_DOMAINS:
            issues.append(f"{pool}:not-ha")
    return issues
