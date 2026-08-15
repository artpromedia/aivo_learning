"""FSDP2 wrapping and collective health check (EduCore Production, Phase 6).

``build_fsdp2_model`` applies the per-module FSDP2 API
(``torch.distributed.fsdp.fully_shard``) when — and only when — the plan
is genuinely multi-rank AND a process group is initialized. A world size
of 1 is a documented passthrough (note ``"single-rank passthrough"``),
because sharding one rank is overhead pretending to be parallelism. A
multi-rank plan WITHOUT an initialized process group raises: silently
returning an unsharded model would train N divergent copies.

Activation checkpointing wraps the model's decoder layers (``blocks``)
in ``torch.utils.checkpoint`` (non-reentrant) when requested — applied
on the single-rank path too, so the CPU lane exercises the recompute
code path.

``nccl_health_check`` all-reduces a one-element tensor and verifies the
sum equals the world size — the smallest possible proof that the
collective fabric works. It runs identically on gloo, which is how the
CPU lane proves it.

CPU-proof status (honest): the single-rank passthrough, the activation
checkpointing wrapper and the health check on a single-rank gloo group
are exercised by tests on CPU. Multi-rank FSDP2 execution — real
sharding, mixed-precision policies across ranks, NCCL — is UNEXERCISED
in CI; the GPU release lane must prove it before any claim is made.
"""
from __future__ import annotations

from datetime import timedelta
from typing import Any

from aivo_ml.gpu.device_plan import _DTYPE_BY_PRECISION, DevicePlan, _torch


def _wrap_activation_checkpointing(model: Any) -> int:
    """Wrap each decoder block's forward in non-reentrant checkpointing.

    Returns the number of blocks wrapped. Operates on ``model.blocks``
    (the AivoLM layout); a model without ``blocks`` is left untouched
    and reported as 0 wrapped — the caller decides whether that is
    acceptable.
    """
    torch = _torch()
    blocks = getattr(model, "blocks", None)
    if blocks is None:
        return 0
    wrapped = 0
    for block in blocks:
        if getattr(block, "_aivo_activation_checkpointed", False):
            continue
        original_forward = block.forward

        def checkpointed_forward(
            *args: Any, _original: Any = original_forward, **kwargs: Any
        ) -> Any:
            return torch.utils.checkpoint.checkpoint(
                _original, *args, use_reentrant=False, **kwargs
            )

        block.forward = checkpointed_forward
        block._aivo_activation_checkpointed = True
        wrapped += 1
    return wrapped


def build_fsdp2_model(
    model: Any, plan: DevicePlan, activation_checkpointing: bool = False
) -> tuple[Any, list[str]]:
    """Prepare ``model`` for the plan; returns ``(model, notes)``.

    ``notes`` records what actually happened (passthrough, wrap counts) so
    the receipt can state it rather than infer it.
    """
    notes: list[str] = []
    if activation_checkpointing:
        wrapped = _wrap_activation_checkpointing(model)
        notes.append(f"activation-checkpointing: wrapped {wrapped} blocks")

    if plan.world_size <= 1:
        notes.append("single-rank passthrough")
        return model, notes

    torch = _torch()
    dist = torch.distributed
    if not (dist.is_available() and dist.is_initialized()):
        # Fail closed: N uninitialized "ranks" would each train a full,
        # divergent copy while the receipt claims a sharded run.
        raise RuntimeError(
            f"fsdp2 requested for world_size {plan.world_size} but no process "
            "group is initialized — refusing to return an unsharded model"
        )

    from torch.distributed.fsdp import MixedPrecisionPolicy, fully_shard

    dtype_name = _DTYPE_BY_PRECISION.get(plan.precision)
    mp_policy = None
    if dtype_name is not None and plan.precision != "fp32":
        dtype = getattr(torch, dtype_name)
        mp_policy = MixedPrecisionPolicy(param_dtype=dtype, reduce_dtype=torch.float32)

    kwargs: dict[str, Any] = {}
    if mp_policy is not None:
        kwargs["mp_policy"] = mp_policy
    blocks = getattr(model, "blocks", None)
    sharded_blocks = 0
    if blocks is not None:
        for block in blocks:
            fully_shard(block, **kwargs)
            sharded_blocks += 1
    fully_shard(model, **kwargs)
    notes.append(
        f"fsdp2: fully_shard applied to {sharded_blocks} blocks + root "
        f"(world_size {plan.world_size}, precision {plan.precision})"
    )
    return model, notes


def nccl_health_check(timeout_seconds: float = 30.0) -> list[str]:
    """Issue-list health check of the initialized process group.

    All-reduces a one-element ones tensor; the result must equal the
    world size. Works on NCCL and gloo alike (the CPU lane proves the
    gloo path; the NCCL path is the GPU release lane's to prove).
    """
    torch = _torch()
    dist = torch.distributed
    if not dist.is_available():
        return ["torch-distributed-unavailable"]
    if not dist.is_initialized():
        return ["process-group-not-initialized"]
    try:
        backend = str(dist.get_backend())
        world = dist.get_world_size()
        device = "cuda" if backend == "nccl" else "cpu"
        probe = torch.ones(1, device=device)
        work = dist.all_reduce(probe, op=dist.ReduceOp.SUM, async_op=True)
        if not work.wait(timeout=timedelta(seconds=timeout_seconds)):
            return [f"all-reduce-timeout after {timeout_seconds}s on {backend}"]
        observed = float(probe.item())
        if observed != float(world):
            return [
                f"all-reduce-wrong-sum: expected {float(world)} on world_size "
                f"{world}, observed {observed}"
            ]
    except Exception as exc:  # collective failures surface as issues
        return [f"collective-failed: {type(exc).__name__}: {exc}"]
    return []
