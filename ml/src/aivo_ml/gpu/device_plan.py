"""Device planning — env + profile → a concrete, receipt-ready plan.

The plan is the fail-closed bridge between a reviewed
``GpuExecutionProfile`` (aivo_ml.gpu.profiles) and the machine the
process actually landed on:

  * ``cpu-proof`` is always satisfiable on CPU — that is its purpose;
  * ANY profile with ``gpuCount >= 1`` on a machine where
    ``torch.cuda.is_available()`` is False produces the issue
    ``"cuda-unavailable: profile <id> requires N GPUs"`` and NO plan.
    There is no silent CPU fallback: a "GPU" run that quietly trained
    on CPU would produce an artifact whose receipt lies about how it
    was made;
  * with CUDA present, the visible device count must cover the
    profile's ``gpuCount``.

Seeding is explicit: ``torch.manual_seed`` always, plus
``torch.cuda.manual_seed_all`` when the plan is on CUDA, so a plan pins
the RNG state the receipt claims.

torch is imported lazily so the stdlib gate modules stay importable
without a deep-learning stack.

CPU-proof status (honest): the CPU branch, the cuda-unavailable refusal,
OOM classification and dtype placement are fully exercised by tests on
CPU. The CUDA-present branch (device enumeration, cuda seeding, NCCL
version capture) runs the same code but is NOT exercised in CI — the GPU
release lane must prove it.
"""
from __future__ import annotations

import os
from collections.abc import Mapping
from dataclasses import dataclass, field
from typing import Any


def _torch() -> Any:
    try:
        import torch
    except ImportError as exc:  # pragma: no cover - environment dependent
        raise RuntimeError(
            "torch is required for device planning; install ml/requirements.txt"
        ) from exc
    return torch


#: PrecisionMode → torch dtype attribute name. fp8_experimental has NO
#: entry on purpose: there is no reviewed fp8 execution path yet, and a
#: mapping that pretended otherwise would be a lie.
_DTYPE_BY_PRECISION: dict[str, str] = {
    "bf16": "bfloat16",
    "fp16_grad_scaled": "float16",
    "fp32": "float32",
}


@dataclass
class DevicePlan:
    """Where and how this process runs. Everything a receipt needs."""

    profile_id: str
    world_size: int
    rank: int
    local_rank: int
    device: str
    precision: str
    seed: int
    torch_version: str
    cuda_version: str | None = None
    driver_version: str | None = None
    nccl_version: str | None = None
    #: One entry per visible GPU: {"index", "name", "totalMemoryBytes"}.
    gpus: list[dict[str, Any]] = field(default_factory=list)

    def to_receipt_fields(self) -> dict[str, Any]:
        """camelCase receipt fields. Unknown identity is an explicit null,
        never an omitted key — an absent field cannot be audited."""
        return {
            "gpuProfileId": self.profile_id,
            "precision": self.precision,
            "worldSize": self.world_size,
            "rank": self.rank,
            "localRank": self.local_rank,
            "device": self.device,
            "seed": self.seed,
            "torchVersion": self.torch_version,
            "cudaVersion": self.cuda_version,
            "driverVersion": self.driver_version,
            "ncclVersion": self.nccl_version,
            "gpus": self.gpus if self.gpus else None,
        }


def build_device_plan(
    profile: Mapping[str, Any],
    env: Mapping[str, str] | None = None,
    seed: int = 1,
) -> DevicePlan | list[str]:
    """Return a :class:`DevicePlan`, or a non-empty issue list (fail closed).

    ``env`` defaults to ``os.environ``; torchrun's ``WORLD_SIZE`` /
    ``RANK`` / ``LOCAL_RANK`` are honored when present.
    """
    torch = _torch()
    environ = os.environ if env is None else env
    issues: list[str] = []

    profile_id = str(profile.get("profileId"))
    gpu_count = profile.get("gpuCount")
    if not isinstance(gpu_count, int) or gpu_count < 0:
        return [f"gpu-count-invalid:{gpu_count!r}"]
    precision = str(profile.get("precision"))

    world_size = int(environ.get("WORLD_SIZE", "1"))
    rank = int(environ.get("RANK", "0"))
    local_rank = int(environ.get("LOCAL_RANK", "0"))

    if gpu_count == 0:
        # cpu-proof: always valid on CPU — the point of the profile.
        torch.manual_seed(seed)
        return DevicePlan(
            profile_id=profile_id,
            world_size=world_size,
            rank=rank,
            local_rank=local_rank,
            device="cpu",
            precision=precision,
            seed=seed,
            torch_version=str(torch.__version__),
        )

    if not torch.cuda.is_available():
        # Fail closed. Never a silent CPU fallback for a GPU profile.
        return [f"cuda-unavailable: profile {profile_id} requires {gpu_count} GPUs"]

    # From here on CUDA is present — this branch is NOT exercised in CI
    # (this repo's CI is CPU-only); the GPU release lane must prove it.
    visible = torch.cuda.device_count()
    if visible < gpu_count:
        issues.append(
            f"insufficient-gpus: profile {profile_id} requires {gpu_count}, "
            f"{visible} visible"
        )
    if local_rank >= visible:
        issues.append(f"local-rank-out-of-range:{local_rank} (visible {visible})")
    if issues:
        return issues

    torch.manual_seed(seed)
    torch.cuda.manual_seed_all(seed)
    try:
        nccl: str | None = ".".join(str(part) for part in torch.cuda.nccl.version())
    except Exception:
        nccl = None
    gpus = []
    for index in range(visible):
        props = torch.cuda.get_device_properties(index)
        gpus.append(
            {
                "index": index,
                "name": props.name,
                "totalMemoryBytes": int(props.total_memory),
            }
        )
    return DevicePlan(
        profile_id=profile_id,
        world_size=world_size,
        rank=rank,
        local_rank=local_rank,
        device=f"cuda:{local_rank}",
        precision=precision,
        seed=seed,
        torch_version=str(torch.__version__),
        cuda_version=getattr(torch.version, "cuda", None),
        driver_version=None,  # not exposed by torch; the lane records it
        nccl_version=nccl,
        gpus=gpus,
    )


def classify_oom(exception: BaseException) -> str:
    """``"gpu-oom" | "cpu-oom" | "not-oom"`` from type and message.

    Classification, not recovery: the training loop uses this to write an
    honest failure receipt ("gpu-oom at step N"), never to retry blindly.
    """
    torch = _torch()
    cuda_oom = getattr(torch.cuda, "OutOfMemoryError", None)
    if cuda_oom is not None and isinstance(exception, cuda_oom):
        return "gpu-oom"
    message = str(exception)
    if "CUDA out of memory" in message or "HIP out of memory" in message:
        return "gpu-oom"
    if isinstance(exception, MemoryError):
        return "cpu-oom"
    if "DefaultCPUAllocator" in message and "alloc" in message:
        return "cpu-oom"
    return "not-oom"


def move_batch(batch: Any, device: str) -> Any:
    """Recursively move tensors in a batch (tensor / mapping / sequence)."""
    torch = _torch()
    if isinstance(batch, torch.Tensor):
        return batch.to(device)
    if isinstance(batch, Mapping):
        return {key: move_batch(value, device) for key, value in batch.items()}
    if isinstance(batch, (list, tuple)):
        moved = [move_batch(item, device) for item in batch]
        return type(batch)(moved) if isinstance(batch, tuple) else moved
    return batch


def place_model(model: Any, device: str, precision: str) -> Any | list[str]:
    """Move a model to ``device`` at ``precision``; issue list on refusal.

    Honest refusals rather than silent degradation:

      * ``fp8_experimental`` — no reviewed fp8 path exists;
      * ``fp16_grad_scaled`` on CPU — there is no CPU grad-scaler path,
        so "fp16 on CPU" would train something other than what the
        precision mode names.

    bf16 on CPU is ALLOWED: torch CPU bf16 kernels are real, which is
    what makes the cpu-proof lane able to exercise the bf16 code path.
    """
    torch = _torch()
    dtype_name = _DTYPE_BY_PRECISION.get(precision)
    if dtype_name is None:
        return [
            f"unsupported-precision:{precision!r} — no reviewed execution "
            "path maps this mode to a dtype"
        ]
    if precision == "fp16_grad_scaled" and not device.startswith("cuda"):
        return [
            "fp16-grad-scaler-requires-cuda — there is no CPU grad-scaler "
            "path; use bf16 or fp32 on CPU"
        ]
    dtype = getattr(torch, dtype_name)
    return model.to(device=device, dtype=dtype)
