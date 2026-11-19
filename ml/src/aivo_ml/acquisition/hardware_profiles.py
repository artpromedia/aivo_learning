"""Multi-vendor hardware & runtime profile registry for Aivo Model-Stack 2026-11.

Defines accurately identified hardware + runtime profiles for:
  - RunPod NVIDIA A100 PCIe 80 GB / H100 PCIe 80 GB / H100 SXM5 80 GB (vLLM / CUDA)
  - AMD Ryzen AI Max+ 395 128 GB (vLLM / ROCm and llama.cpp / HIP)
  - Configurable AMD enterprise / custom ROCm hosts (e.g., MI300X 192 GB)

Strict fail-closed invariants enforced by this module:
  1. A CUDA receipt NEVER certifies an AMD deployment (and vice versa).
  2. A vLLM receipt NEVER certifies a llama.cpp deployment (and vice versa).
  3. An A100 receipt NEVER certifies an H100 deployment (and vice versa).
  4. ``llama.cpp`` RPC experiments are strictly restricted to isolated synthetic
     environments (never staging, canary, or production learner traffic).
  5. Real hardware capture parses vendor-native tool outputs (``nvidia-smi`` for
     NVIDIA, ``rocm-smi`` / ``amd-smi`` for AMD) and never fabricates measurements.
"""

from __future__ import annotations

import json
import re
from collections.abc import Mapping
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any

SCHEMA_VERSION = "aivo.hardware-profiles/1"

ACCELERATOR_VENDORS: tuple[str, ...] = ("nvidia", "amd")
RUNTIME_ENGINES: tuple[str, ...] = ("vllm", "llama.cpp")
EXECUTION_BACKENDS: tuple[str, ...] = ("vllm_cuda", "vllm_rocm", "llamacpp_hip")

#: Artifact formats accepted per runtime engine. GGUF is inference-only (never training).
ENGINE_ARTIFACT_FORMATS: dict[str, tuple[str, ...]] = {
    "vllm": ("safetensors",),
    "llama.cpp": ("gguf",),
}

#: Environments in which llama.cpp RPC experiments are allowed.
LLAMACPP_RPC_ALLOWED_ENVIRONMENTS: tuple[str, ...] = ("isolated_synthetic",)


@dataclass(frozen=True)
class HardwareRuntimeProfile:
    """One accurately identified hardware + runtime backend lane."""

    profile_id: str
    vendor: str
    runtime_engine: str
    backend: str
    gpu_family: str
    gpu_name_markers: tuple[str, ...]
    min_usable_gpu_memory_mib: int
    supported_precisions: tuple[str, ...]
    artifact_formats: tuple[str, ...]
    supports_training: bool
    supports_vision_serving: bool
    unified_memory: bool = False
    configurable_host: bool = False
    rpc_serving_allowed: bool = False
    notes: str = ""

    def __post_init__(self) -> None:
        if self.vendor not in ACCELERATOR_VENDORS:
            raise ValueError(f"unknown accelerator vendor {self.vendor!r}")
        if self.runtime_engine not in RUNTIME_ENGINES:
            raise ValueError(f"unknown runtime engine {self.runtime_engine!r}")
        if self.backend not in EXECUTION_BACKENDS:
            raise ValueError(f"unknown execution backend {self.backend!r}")
        if self.min_usable_gpu_memory_mib <= 0:
            raise ValueError("min_usable_gpu_memory_mib must be positive")
        if self.rpc_serving_allowed:
            raise ValueError("llama.cpp RPC is never allowed on learner-serving profiles")

    def to_dict(self) -> dict[str, Any]:
        return {
            "profileId": self.profile_id,
            "vendor": self.vendor,
            "runtimeEngine": self.runtime_engine,
            "backend": self.backend,
            "gpuFamily": self.gpu_family,
            "gpuNameMarkers": list(self.gpu_name_markers),
            "minUsableGpuMemoryMiB": self.min_usable_gpu_memory_mib,
            "supportedPrecisions": list(self.supported_precisions),
            "artifactFormats": list(self.artifact_formats),
            "supportsTraining": self.supports_training,
            "supportsVisionServing": self.supports_vision_serving,
            "unifiedMemory": self.unified_memory,
            "configurableHost": self.configurable_host,
            "rpcServingAllowed": self.rpc_serving_allowed,
            "notes": self.notes,
        }


#: Closed table of accurately identified Model-Stack 2026-11 hardware + runtime profiles.
MODEL_STACK_HARDWARE_PROFILES: dict[str, HardwareRuntimeProfile] = {
    "runpod-a100-pcie-80gb-vllm-cuda": HardwareRuntimeProfile(
        profile_id="runpod-a100-pcie-80gb-vllm-cuda",
        vendor="nvidia",
        runtime_engine="vllm",
        backend="vllm_cuda",
        gpu_family="nvidia-a100-80gb",
        gpu_name_markers=("A100",),
        min_usable_gpu_memory_mib=80000,
        supported_precisions=("bf16", "fp8"),
        artifact_formats=("safetensors",),
        supports_training=True,
        supports_vision_serving=True,
        notes="CC-29 / ADR 0024 RunPod A100 PCIe 80 GB CUDA + vLLM baseline lane.",
    ),
    "runpod-a100-sxm-80gb-vllm-cuda": HardwareRuntimeProfile(
        profile_id="runpod-a100-sxm-80gb-vllm-cuda",
        vendor="nvidia",
        runtime_engine="vllm",
        backend="vllm_cuda",
        gpu_family="nvidia-a100-80gb",
        gpu_name_markers=("A100",),
        min_usable_gpu_memory_mib=80000,
        supported_precisions=("bf16", "fp8"),
        artifact_formats=("safetensors",),
        supports_training=True,
        supports_vision_serving=True,
        notes="RunPod A100 SXM4 80 GB CUDA + vLLM lane.",
    ),
    "runpod-h100-pcie-80gb-vllm-cuda": HardwareRuntimeProfile(
        profile_id="runpod-h100-pcie-80gb-vllm-cuda",
        vendor="nvidia",
        runtime_engine="vllm",
        backend="vllm_cuda",
        gpu_family="nvidia-h100-80gb",
        gpu_name_markers=("H100",),
        min_usable_gpu_memory_mib=80000,
        supported_precisions=("bf16", "fp8"),
        artifact_formats=("safetensors",),
        supports_training=True,
        supports_vision_serving=True,
        notes="RunPod H100 PCIe 80 GB CUDA + vLLM lane; separate from A100 receipts.",
    ),
    "runpod-h100-sxm-80gb-vllm-cuda": HardwareRuntimeProfile(
        profile_id="runpod-h100-sxm-80gb-vllm-cuda",
        vendor="nvidia",
        runtime_engine="vllm",
        backend="vllm_cuda",
        gpu_family="nvidia-h100-80gb",
        gpu_name_markers=("H100",),
        min_usable_gpu_memory_mib=80000,
        supported_precisions=("bf16", "fp8"),
        artifact_formats=("safetensors",),
        supports_training=True,
        supports_vision_serving=True,
        notes="RunPod H100 SXM5 80 GB CUDA + vLLM lane; separate from A100 receipts.",
    ),
    "amd-ryzen-ai-max-395-128gb-vllm-rocm": HardwareRuntimeProfile(
        profile_id="amd-ryzen-ai-max-395-128gb-vllm-rocm",
        vendor="amd",
        runtime_engine="vllm",
        backend="vllm_rocm",
        gpu_family="amd-strix-halo-128gb",
        gpu_name_markers=("Radeon 8060S", "Strix Halo", "gfx1151", "Ryzen AI Max"),
        min_usable_gpu_memory_mib=96000,
        supported_precisions=("bf16", "fp8"),
        artifact_formats=("safetensors",),
        supports_training=True,
        supports_vision_serving=True,
        unified_memory=True,
        configurable_host=True,
        notes=(
            "Reference AMD AI GPU server option (Ryzen AI Max+ 395 / 128 GB unified memory) "
            "running vLLM on ROCm/HIP. Requires AMD-specific receipts; CUDA receipts refused."
        ),
    ),
    "amd-ryzen-ai-max-395-128gb-llamacpp-hip": HardwareRuntimeProfile(
        profile_id="amd-ryzen-ai-max-395-128gb-llamacpp-hip",
        vendor="amd",
        runtime_engine="llama.cpp",
        backend="llamacpp_hip",
        gpu_family="amd-strix-halo-128gb",
        gpu_name_markers=("Radeon 8060S", "Strix Halo", "gfx1151", "Ryzen AI Max"),
        min_usable_gpu_memory_mib=96000,
        supported_precisions=("bf16", "gguf_q8_0", "gguf_q6_k", "gguf_q4_k_m"),
        artifact_formats=("gguf",),
        supports_training=False,
        supports_vision_serving=True,
        unified_memory=True,
        configurable_host=True,
        notes=(
            "Reference AMD AI GPU server option running llama.cpp/HIP inference. "
            "GGUF artifacts are inference-only (never a training base) and require a "
            "scale-matched vision projector digest for multimodal inputs."
        ),
    ),
    "amd-mi300x-192gb-vllm-rocm": HardwareRuntimeProfile(
        profile_id="amd-mi300x-192gb-vllm-rocm",
        vendor="amd",
        runtime_engine="vllm",
        backend="vllm_rocm",
        gpu_family="amd-mi300x-192gb",
        gpu_name_markers=("MI300X", "gfx942"),
        min_usable_gpu_memory_mib=190000,
        supported_precisions=("bf16", "fp8"),
        artifact_formats=("safetensors",),
        supports_training=True,
        supports_vision_serving=True,
        configurable_host=True,
        notes="Configurable AMD Instinct MI300X 192 GB ROCm + vLLM host lane.",
    ),
    "amd-custom-rocm-host": HardwareRuntimeProfile(
        profile_id="amd-custom-rocm-host",
        vendor="amd",
        runtime_engine="vllm",
        backend="vllm_rocm",
        gpu_family="amd-custom-rocm",
        gpu_name_markers=("AMD", "Radeon", "Instinct", "gfx"),
        min_usable_gpu_memory_mib=64000,
        supported_precisions=("bf16", "fp8"),
        artifact_formats=("safetensors",),
        supports_training=True,
        supports_vision_serving=True,
        configurable_host=True,
        notes=(
            "Configurable AMD ROCm host profile; exact SKU, RAM, usable GPU memory, "
            "storage, and network must be captured in the host hardware record."
        ),
    ),
}


def get_hardware_profile(profile_id: str) -> HardwareRuntimeProfile:
    if profile_id not in MODEL_STACK_HARDWARE_PROFILES:
        known = ", ".join(sorted(MODEL_STACK_HARDWARE_PROFILES))
        raise KeyError(f"unknown hardware profile {profile_id!r}; expected one of: {known}")
    return MODEL_STACK_HARDWARE_PROFILES[profile_id]


def _now_utc() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def hardware_record_from_nvidia_smi(
    csv_output: str,
    *,
    cuda_version: str | None = None,
    captured_by: str = "nvidia-smi",
    captured_at_utc: str | None = None,
) -> dict[str, Any]:
    """Parse ``nvidia-smi --query-gpu=name,memory.total,driver_version --format=csv,noheader,nounits``."""
    rows = [line.strip() for line in csv_output.splitlines() if line.strip()]
    if not rows:
        raise ValueError("nvidia-smi output is empty")
    parsed: list[tuple[str, int, str]] = []
    for row in rows:
        parts = [p.strip() for p in row.split(",")]
        if len(parts) < 3:
            raise ValueError(f"malformed nvidia-smi row: {row!r}")
        name = parts[0]
        mem_mib = int(float(parts[1]))
        driver = parts[2]
        parsed.append((name, mem_mib, driver))
    gpu_name = parsed[0][0]
    min_mem = min(m for _, m, _ in parsed)
    driver_version = parsed[0][2]
    return {
        "schema": "aivo.hardware-capture-record/1",
        "vendor": "nvidia",
        "gpuName": gpu_name,
        "gpuCount": len(parsed),
        "usableGpuMemoryMiB": min_mem,
        "gpuMemoryMiB": min_mem,
        "driverVersion": driver_version,
        "cudaVersion": cuda_version,
        "rocmVersion": None,
        "hipVersion": None,
        "capturedBy": captured_by,
        "capturedAtUtc": captured_at_utc or _now_utc(),
    }


def hardware_record_from_rocm_smi(
    raw_output: str,
    *,
    sku: str,
    system_ram_mib: int,
    storage_summary: str,
    network_summary: str,
    rocm_version: str,
    hip_version: str,
    captured_by: str = "rocm-smi",
    captured_at_utc: str | None = None,
) -> dict[str, Any]:
    """Parse AMD ``rocm-smi`` / ``amd-smi`` JSON (or key=value/CSV lines) into a governed record.

    Accepts either:
      - JSON mapping of card entries (``rocm-smi --showproductname --showmeminfo vram --json``
        or ``amd-smi static --json`` style dicts with ``Card Series``/``gpuName`` and VRAM bytes/MiB)
      - Plain CSV lines ``<gpu_name>,<usable_vram_mib>,<driver_or_rocm_version>``
    """
    text = raw_output.strip()
    if not text:
        raise ValueError("rocm-smi output is empty")
    if not sku.strip():
        raise ValueError("AMD host capture requires non-empty sku")
    if system_ram_mib <= 0:
        raise ValueError("AMD host capture requires positive system_ram_mib")
    if not rocm_version.strip() or not hip_version.strip():
        raise ValueError("AMD host capture requires both rocm_version and hip_version")

    devices: list[tuple[str, int, str]] = []
    if text.startswith("{") or text.startswith("["):
        data = json.loads(text)
        entries = list(data.values()) if isinstance(data, dict) else list(data)
        for entry in entries:
            if not isinstance(entry, dict):
                continue
            name = str(
                entry.get("Card Series")
                or entry.get("Card Model")
                or entry.get("gpuName")
                or entry.get("name")
                or ""
            ).strip()
            vram_mib_raw = (
                entry.get("usableGpuMemoryMiB")
                or entry.get("vramMiB")
                or entry.get("VRAM Total Memory (MiB)")
            )
            if vram_mib_raw is None and entry.get("VRAM Total Memory (B)") is not None:
                vram_mib_raw = int(entry["VRAM Total Memory (B)"]) // (1024 * 1024)
            driver = str(
                entry.get("Driver version")
                or entry.get("driverVersion")
                or rocm_version
            ).strip()
            if name and vram_mib_raw is not None:
                devices.append((name, int(float(vram_mib_raw)), driver))
    else:
        for raw_line in text.splitlines():
            line = raw_line.strip()
            if not line or line.startswith("#"):
                continue
            parts = [p.strip() for p in line.split(",")]
            if len(parts) < 2:
                raise ValueError(f"malformed rocm-smi CSV row: {line!r}")
            name = parts[0]
            mem_mib = int(float(parts[1]))
            driver = parts[2] if len(parts) >= 3 and parts[2] else rocm_version
            devices.append((name, mem_mib, driver))

    if not devices:
        raise ValueError("no AMD GPU devices parsed from rocm-smi output")

    return {
        "schema": "aivo.hardware-capture-record/1",
        "vendor": "amd",
        "sku": sku.strip(),
        "gpuName": devices[0][0],
        "gpuCount": len(devices),
        "usableGpuMemoryMiB": min(m for _, m, _ in devices),
        "gpuMemoryMiB": min(m for _, m, _ in devices),
        "systemRamMiB": int(system_ram_mib),
        "driverVersion": devices[0][2],
        "cudaVersion": None,
        "rocmVersion": rocm_version.strip(),
        "hipVersion": hip_version.strip(),
        "storageSummary": storage_summary.strip(),
        "networkSummary": network_summary.strip(),
        "capturedBy": captured_by,
        "capturedAtUtc": captured_at_utc or _now_utc(),
    }


def validate_hardware_record_against_profile(
    record: Mapping[str, Any],
    profile_id: str,
) -> list[str]:
    """Fail-closed check that an observed hardware capture matches ``profile_id``."""
    issues: list[str] = []
    try:
        profile = get_hardware_profile(profile_id)
    except KeyError as exc:
        return [f"unknown-hardware-profile:{exc}"]

    vendor = str(record.get("vendor") or "").strip().lower()
    if vendor != profile.vendor:
        issues.append(
            f"hardware-vendor-mismatch:profile={profile.vendor}:observed={vendor or 'missing'}"
        )

    gpu_name = str(record.get("gpuName") or "").strip()
    if not gpu_name:
        issues.append("hardware-record-missing-gpuName")
    elif not any(marker.lower() in gpu_name.lower() for marker in profile.gpu_name_markers):
        issues.append(
            f"hardware-gpu-name-mismatch:{gpu_name!r}:expected-one-of:{list(profile.gpu_name_markers)}"
        )

    mem = record.get("usableGpuMemoryMiB")
    if mem is None:
        mem = record.get("gpuMemoryMiB")
    if not isinstance(mem, int) or isinstance(mem, bool) or mem < profile.min_usable_gpu_memory_mib:
        issues.append(
            f"hardware-memory-below-floor:{mem}<{profile.min_usable_gpu_memory_mib}"
        )

    gpu_count = record.get("gpuCount")
    if not isinstance(gpu_count, int) or isinstance(gpu_count, bool) or gpu_count < 1:
        issues.append(f"hardware-gpu-count-invalid:{gpu_count!r}")

    if profile.vendor == "amd":
        if not str(record.get("rocmVersion") or "").strip():
            issues.append("amd-record-missing-rocmVersion")
        if not str(record.get("hipVersion") or "").strip():
            issues.append("amd-record-missing-hipVersion")
        if not str(record.get("sku") or "").strip():
            issues.append("amd-record-missing-sku")
        sys_ram = record.get("systemRamMiB")
        if not isinstance(sys_ram, int) or isinstance(sys_ram, bool) or sys_ram <= 0:
            issues.append("amd-record-missing-systemRamMiB")
        if not str(record.get("storageSummary") or "").strip():
            issues.append("amd-record-missing-storageSummary")
        if not str(record.get("networkSummary") or "").strip():
            issues.append("amd-record-missing-networkSummary")
    elif profile.vendor == "nvidia" and not str(record.get("driverVersion") or "").strip():
        issues.append("nvidia-record-missing-driverVersion")

    return issues


def verify_receipt_matches_target_profile(
    receipt: Mapping[str, Any],
    *,
    target_profile_id: str,
    target_precision: str,
    target_artifact_format: str = "safetensors",
    rpc_enabled: bool = False,
    environment: str = "production",
    traffic_data_class: str = "real_learner",
) -> list[str]:
    """Ensure a hardware/eval/serving receipt can certify the target deployment.

    Enforces:
      - A CUDA receipt NEVER certifies an AMD deployment (nor vice versa).
      - An A100 receipt NEVER certifies an H100 deployment (nor vice versa).
      - A vLLM receipt NEVER certifies a llama.cpp deployment (nor vice versa).
      - Precision and artifact format must match the receipt and target profile.
      - llama.cpp RPC is refused outside isolated synthetic environments.
    """
    issues: list[str] = []
    try:
        target = get_hardware_profile(target_profile_id)
    except KeyError as exc:
        return [f"unknown-target-profile:{exc}"]

    if rpc_enabled:
        if target.runtime_engine != "llama.cpp":
            issues.append(f"rpc-unsupported-for-engine:{target.runtime_engine}")
        if (
            environment not in LLAMACPP_RPC_ALLOWED_ENVIRONMENTS
            or traffic_data_class != "synthetic"
        ):
            issues.append(
                "llamacpp-rpc-restricted-to-isolated-synthetic:"
                f"env={environment}:dataClass={traffic_data_class}"
            )

    receipt_profile_id = str(receipt.get("hardwareProfileId") or "").strip()
    if not receipt_profile_id:
        issues.append("receipt-missing-hardwareProfileId")
    else:
        try:
            source = get_hardware_profile(receipt_profile_id)
        except KeyError:
            issues.append(f"receipt-unknown-hardwareProfileId:{receipt_profile_id}")
            source = None
        if source is not None:
            if source.vendor != target.vendor:
                issues.append(
                    f"cross-vendor-certification-refused:{source.vendor}!={target.vendor}"
                )
            if source.gpu_family != target.gpu_family:
                issues.append(
                    f"cross-gpu-family-certification-refused:{source.gpu_family}!={target.gpu_family}"
                )
            if source.runtime_engine != target.runtime_engine:
                issues.append(
                    "cross-runtime-engine-certification-refused:"
                    f"{source.runtime_engine}!={target.runtime_engine}"
                )
            if source.backend != target.backend:
                issues.append(
                    f"cross-backend-certification-refused:{source.backend}!={target.backend}"
                )

    receipt_vendor = str(receipt.get("vendor") or "").strip().lower()
    if receipt_vendor and receipt_vendor != target.vendor:
        issues.append(f"receipt-vendor-mismatch:{receipt_vendor}!={target.vendor}")

    if target_precision not in target.supported_precisions:
        issues.append(
            f"precision-unsupported-by-profile:{target_precision}:{target.profile_id}"
        )
    receipt_precision = str(receipt.get("precision") or "").strip()
    if receipt_precision != target_precision:
        issues.append(f"receipt-precision-mismatch:{receipt_precision}!={target_precision}")

    if target_artifact_format not in target.artifact_formats:
        issues.append(
            f"artifact-format-unsupported-by-profile:{target_artifact_format}:{target.profile_id}"
        )
    receipt_format = str(receipt.get("artifactFormat") or "").strip()
    if receipt_format and receipt_format != target_artifact_format:
        issues.append(
            f"receipt-artifact-format-mismatch:{receipt_format}!={target_artifact_format}"
        )

    hw_record = receipt.get("hardwareRecord")
    if not isinstance(hw_record, Mapping):
        issues.append("receipt-missing-hardwareRecord")
    else:
        issues.extend(validate_hardware_record_against_profile(hw_record, target_profile_id))

    if not re.match(r"^sha256:[0-9a-f]{64}$", str(receipt.get("runtimeImageDigest") or "")):
        issues.append("receipt-runtimeImageDigest-not-pinned")

    return issues


__all__ = [
    "ACCELERATOR_VENDORS",
    "ENGINE_ARTIFACT_FORMATS",
    "EXECUTION_BACKENDS",
    "LLAMACPP_RPC_ALLOWED_ENVIRONMENTS",
    "MODEL_STACK_HARDWARE_PROFILES",
    "RUNTIME_ENGINES",
    "SCHEMA_VERSION",
    "HardwareRuntimeProfile",
    "get_hardware_profile",
    "hardware_record_from_nvidia_smi",
    "hardware_record_from_rocm_smi",
    "validate_hardware_record_against_profile",
    "verify_receipt_matches_target_profile",
]
