"""GPU execution machinery (EduCore Production, Phase 6).

CPU-provable, CUDA-guarded: every module here is importable and testable
on a CPU-only machine (torch imported lazily, CUDA paths fail closed with
issues, never a silent CPU fallback), while the same code paths are the
ones the GPU release lane runs.

  profiles.py         the 7 contract GpuExecutionProfile documents
  device_plan.py      env → DevicePlan (fail-closed CUDA gate, seeding,
                      OOM classification, dtype placement)
  fsdp.py             FSDP2 (fully_shard) wrapping + NCCL health check
  dist_checkpoint.py  torch.distributed.checkpoint save/load (rank-safe)
"""
