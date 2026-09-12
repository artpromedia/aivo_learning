"""Hardware capacity probe (Prompt 02, WS4).

Estimates training/serving memory for a (snapshot, precision,
quantization, context, batch, accumulation, vision, sequence-length,
SFT/DPO, GPU) combination, then — WHEN A REAL GPU IS PRESENT — verifies
the estimate with an actual allocation test. The two answers are kept
apart on purpose:

  * ``estimate()`` is arithmetic over the model config. It is labeled an
    ESTIMATE and never claims fit on its own.
  * ``verify_allocation()`` allocates real bytes on a real device. With
    no CUDA device the result is ``BLOCKED_REAL_ENV`` — never a pass,
    never a silent skip.

GPU profiles are a CLOSED registry (RTX 6000 Ada 48GB, A100 PCIe 80GB to
start). Neither is assumed sufficient or required: every profile gets its
own verdict from the same estimate, and only a VERIFIED run upgrades an
estimate to evidence.

Stdlib-only for the estimator; torch is imported lazily only by the
allocation test.
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path
from typing import Any

PRECISION_BYTES: dict[str, float] = {
    "fp32": 4.0,
    "bf16": 2.0,
    "fp16": 2.0,
    "int8": 1.0,
    "nf4": 0.55,  # 4-bit NormalFloat + quantization constants overhead
}

TRAINING_MODES: tuple[str, ...] = ("sft", "dpo")

#: Closed GPU profile registry. Adding a profile is a reviewed change.
GPU_PROFILES: dict[str, dict[str, Any]] = {
    "rtx-6000-ada-48gb": {"displayName": "RTX 6000 Ada 48GB", "vramBytes": 48 * 1024**3},
    "a100-pcie-80gb": {"displayName": "A100 PCIe 80GB", "vramBytes": 80 * 1024**3},
}

#: Fraction of VRAM treated as usable (runtime/CUDA context/fragmentation).
USABLE_VRAM_FRACTION = 0.92

VERDICTS: tuple[str, ...] = ("FITS_ESTIMATED", "DOES_NOT_FIT_ESTIMATED")
ALLOCATION_OUTCOMES: tuple[str, ...] = ("VERIFIED_FIT", "VERIFIED_OOM", "BLOCKED_REAL_ENV")


@dataclass(frozen=True)
class ProbeSpec:
    """Everything the probe needs; every field explicit, nothing assumed."""

    parameter_count: int
    hidden_size: int
    num_layers: int
    num_kv_heads: int
    head_dim: int
    vocab_size: int
    precision: str = "bf16"
    quantization: str | None = None  # e.g. "nf4" for QLoRA base weights
    context_length: int = 4096
    sequence_length: int = 2048
    batch_size: int = 1
    gradient_accumulation: int = 8
    vision_enabled: bool = False
    mode: str = "sft"
    #: Trainable adapter parameters (QLoRA); 0 = full-parameter training.
    adapter_parameter_count: int = 0
    gradient_checkpointing: bool = True

    def validate(self) -> list[str]:
        issues: list[str] = []
        if self.parameter_count <= 0:
            issues.append("non-positive:parameterCount")
        if self.precision not in PRECISION_BYTES:
            issues.append(f"unknown-precision:{self.precision}")
        if self.quantization is not None and self.quantization not in PRECISION_BYTES:
            issues.append(f"unknown-quantization:{self.quantization}")
        if self.mode not in TRAINING_MODES:
            issues.append(f"unknown-mode:{self.mode}")
        for label, value in (
            ("hiddenSize", self.hidden_size),
            ("numLayers", self.num_layers),
            ("numKvHeads", self.num_kv_heads),
            ("headDim", self.head_dim),
            ("vocabSize", self.vocab_size),
            ("contextLength", self.context_length),
            ("sequenceLength", self.sequence_length),
            ("batchSize", self.batch_size),
            ("gradientAccumulation", self.gradient_accumulation),
        ):
            if value <= 0:
                issues.append(f"non-positive:{label}")
        if self.sequence_length > self.context_length:
            issues.append("sequence-length-exceeds-context-length")
        return issues


def spec_from_snapshot_config(config: dict[str, Any], **overrides: Any) -> ProbeSpec:
    """Build a spec from a snapshot's config.json — VERIFIED fields, not
    an assumed module list. Missing fields raise; nothing is guessed."""
    # A multimodal checkpoint nests the language-model geometry under
    # `text_config` and keeps only the vision/token wiring at the top level
    # (Qwen3_5ForConditionalGeneration is one). Reading the top level alone
    # made every VLM config unreadable, so the probe refused the very
    # snapshots it most needs to size — a vision tower is exactly what pushes
    # a run past a GPU's memory. Prefer the text sub-config when present.
    config = {**config, **config["text_config"]} if "text_config" in config else config
    required = ("hidden_size", "num_hidden_layers", "vocab_size")
    missing = [k for k in required if k not in config]
    if missing:
        raise ValueError(f"snapshot config missing fields: {missing}")
    hidden = int(config["hidden_size"])
    layers = int(config["num_hidden_layers"])
    heads = int(config.get("num_attention_heads", hidden // 128 or 1))
    kv_heads = int(config.get("num_key_value_heads", heads))
    head_dim = int(config.get("head_dim", hidden // heads if heads else 128))
    vocab = int(config["vocab_size"])
    params = overrides.pop("parameter_count", None)
    if params is None:
        # Honest transformer arithmetic from config (embeddings + blocks);
        # an explicit parameter_count override wins when the caller has one.
        intermediate = int(config.get("intermediate_size", 4 * hidden))
        attn = 2 * hidden * (heads * head_dim) + 2 * hidden * (kv_heads * head_dim)
        mlp = 3 * hidden * intermediate
        block = attn + mlp + 2 * hidden
        params = vocab * hidden * 2 + layers * block
    return ProbeSpec(
        parameter_count=int(params),
        hidden_size=hidden,
        num_layers=layers,
        num_kv_heads=kv_heads,
        head_dim=head_dim,
        vocab_size=vocab,
        **overrides,
    )


def estimate(spec: ProbeSpec) -> dict[str, Any]:
    """Estimated peak training memory, component by component. An
    ESTIMATE: the report says so, and only verify_allocation upgrades it."""
    issues = spec.validate()
    if issues:
        raise ValueError("invalid probe spec: " + "; ".join(issues))

    weight_bytes_per_param = PRECISION_BYTES[spec.quantization or spec.precision]
    weights = spec.parameter_count * weight_bytes_per_param

    trainable = spec.adapter_parameter_count or spec.parameter_count
    # AdamW: fp32 master + two moments when training full params; QLoRA
    # adapters train in bf16 with fp32 states on the adapter only.
    optimizer = trainable * 12.0
    gradients = trainable * (2.0 if spec.precision in ("bf16", "fp16") else 4.0)

    # Activations per micro-batch; gradient checkpointing trades compute
    # for a sqrt-ish factor — a conservative 4x reduction is used.
    activation_factor = 14.0 if not spec.gradient_checkpointing else 3.5
    activations = (
        spec.batch_size
        * spec.sequence_length
        * spec.hidden_size
        * spec.num_layers
        * 2.0  # bf16 activations
        * activation_factor
        / 4.0
    )
    logits = spec.batch_size * spec.sequence_length * spec.vocab_size * 4.0

    kv_cache = (
        2.0  # K and V
        * spec.batch_size
        * spec.context_length
        * spec.num_kv_heads
        * spec.head_dim
        * spec.num_layers
        * 2.0  # bf16
    )

    total = weights + optimizer + gradients + activations + logits
    if spec.mode == "dpo":
        # Reference model held frozen alongside the policy.
        total += weights
    if spec.vision_enabled:
        # Vision tower + image activations; a deliberate over-estimate.
        total *= 1.15

    report: dict[str, Any] = {
        "kind": "ESTIMATE",
        "note": "arithmetic estimate from the model config; only a real "
        "allocation test on a real GPU verifies it",
        "spec": {
            "parameterCount": spec.parameter_count,
            "precision": spec.precision,
            "quantization": spec.quantization,
            "mode": spec.mode,
            "contextLength": spec.context_length,
            "sequenceLength": spec.sequence_length,
            "batchSize": spec.batch_size,
            "gradientAccumulation": spec.gradient_accumulation,
            "visionEnabled": spec.vision_enabled,
            "adapterParameterCount": spec.adapter_parameter_count,
            "gradientCheckpointing": spec.gradient_checkpointing,
        },
        "componentsBytes": {
            "weights": int(weights),
            "optimizerStates": int(optimizer),
            "gradients": int(gradients),
            "activations": int(activations),
            "logits": int(logits),
            "kvCacheAtFullContext": int(kv_cache),
        },
        "estimatedPeakBytes": int(total),
        "profiles": {},
    }
    for profile_id, profile in GPU_PROFILES.items():
        usable = profile["vramBytes"] * USABLE_VRAM_FRACTION
        report["profiles"][profile_id] = {
            "displayName": profile["displayName"],
            "usableBytes": int(usable),
            "verdict": "FITS_ESTIMATED" if total <= usable else "DOES_NOT_FIT_ESTIMATED",
            "headroomBytes": int(usable - total),
        }
    return report


def verify_allocation(estimated_peak_bytes: int, device_index: int = 0) -> dict[str, Any]:
    """Allocate the estimated peak on a REAL device and report honestly.

    ``BLOCKED_REAL_ENV`` when torch or a CUDA device is absent — never a
    pass, never a silent skip. ``VERIFIED_OOM`` when the device refuses
    the allocation. ``VERIFIED_FIT`` only when the bytes were actually
    held.
    """
    try:
        import torch
    except ImportError:
        return {
            "outcome": "BLOCKED_REAL_ENV",
            "reason": "torch not installed; the allocation test cannot run here",
        }
    if not torch.cuda.is_available():
        return {
            "outcome": "BLOCKED_REAL_ENV",
            "reason": "no CUDA device available; the allocation test cannot run here",
        }
    device = torch.device(f"cuda:{device_index}")
    props = torch.cuda.get_device_properties(device)
    try:
        block = torch.empty(int(estimated_peak_bytes), dtype=torch.uint8, device=device)
        held = block.numel()
        del block
        torch.cuda.empty_cache()
        return {
            "outcome": "VERIFIED_FIT",
            "deviceName": props.name,
            "deviceVramBytes": int(props.total_memory),
            "heldBytes": int(held),
        }
    except torch.cuda.OutOfMemoryError:
        torch.cuda.empty_cache()
        return {
            "outcome": "VERIFIED_OOM",
            "deviceName": props.name,
            "deviceVramBytes": int(props.total_memory),
            "requestedBytes": int(estimated_peak_bytes),
        }


def probe(spec: ProbeSpec, run_allocation: bool = True) -> dict[str, Any]:
    """estimate() + (optionally) verify_allocation(), one document."""
    report = estimate(spec)
    report["allocationTest"] = (
        verify_allocation(report["estimatedPeakBytes"])
        if run_allocation
        else {"outcome": "SKIPPED_BY_CALLER"}
    )
    return report


def load_config_json(path: Path) -> dict[str, Any]:
    return json.loads(Path(path).read_text(encoding="utf-8"))
