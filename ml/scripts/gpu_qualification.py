"""Multi-GPU release qualification driver (gpu-release-qualification.yml,
GPU lane 2/3). Launched under torchrun on a 4-GPU node.

Two phases, two separate torchrun invocations:
  --phase train-checkpoint : FSDP2-shard the model across all ranks, run
      BF16 training steps, save a DCP sharded checkpoint (collective).
  --phase resume-export    : a FRESH process group (the simulated
      preemption) resumes from the sharded checkpoint, verifies the step
      counter, trains further, exports the artifact and writes the
      qualification evidence with the device plan's receipt fields.

Fail-closed: CUDA and the full rank count are required; a partial node
refuses rather than qualifying with fewer ranks than the profile states.
The model here is the repo tiny fixture — the lane qualifies the
DISTRIBUTED MACHINERY (sharding, collectives, DCP, resume), never model
quality; a real campaign runs the same code path via aivo_ml.campaign.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import sys
import time
from pathlib import Path

from aivo_ml.gpu.device_plan import build_device_plan, move_batch
from aivo_ml.gpu.dist_checkpoint import load_distributed, save_distributed
from aivo_ml.gpu.fsdp import build_fsdp2_model, nccl_health_check
from aivo_ml.gpu.profiles import GPU_PROFILES


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--campaign-id", required=True)
    parser.add_argument("--profile", default="four-h100-sxm-80gb")
    parser.add_argument("--precision", default="bf16")
    parser.add_argument("--phase", choices=["train-checkpoint", "resume-export"], required=True)
    parser.add_argument("--steps", type=int, default=30)
    parser.add_argument("--fixture", default="tests/fixtures/tiny-qwen2")
    parser.add_argument("--evidence-dir", default=".gpu-qualification-evidence")
    args = parser.parse_args()

    import torch
    import torch.distributed as dist

    if not torch.cuda.is_available():
        print("FATAL: CUDA unavailable", file=sys.stderr)
        return 1

    dist.init_process_group("nccl")
    rank = dist.get_rank()
    torch.cuda.set_device(int(os.environ.get("LOCAL_RANK", "0")))

    profile = dict(GPU_PROFILES[args.profile])
    profile["precision"] = args.precision
    plan = build_device_plan(profile, seed=20260815)
    if isinstance(plan, list):
        print(f"FATAL: device plan refused: {plan}", file=sys.stderr)
        return 1
    health = nccl_health_check()
    if health:
        print(f"FATAL: NCCL health check failed: {health}", file=sys.stderr)
        return 1

    from transformers import AutoModelForCausalLM, AutoTokenizer

    fixture = Path(args.fixture)
    tokenizer = AutoTokenizer.from_pretrained(fixture, trust_remote_code=False)
    model = AutoModelForCausalLM.from_pretrained(
        fixture, trust_remote_code=False, torch_dtype=torch.bfloat16
    ).to(plan.device)
    model, notes = build_fsdp2_model(model, plan, activation_checkpointing=True)
    optimizer = torch.optim.AdamW(model.parameters(), lr=1e-4)

    text = "Distributed checkpoints must survive preemption. " * 6
    encoded = tokenizer(text, return_tensors="pt", truncation=True, max_length=128)
    batch = move_batch(dict(encoded), plan.device)
    labels = batch["input_ids"].clone()

    config_digest = "sha256:" + hashlib.sha256(
        json.dumps({"campaign": args.campaign_id, "profile": args.profile}, sort_keys=True).encode()
    ).hexdigest()
    ckpt_dir = Path(args.evidence_dir) / "dcp-checkpoint"

    def train(steps: int) -> list[float]:
        losses = []
        for _ in range(steps):
            with torch.autocast(device_type="cuda", dtype=torch.bfloat16):
                out = model(**batch, labels=labels)
            out.loss.backward()
            optimizer.step()
            optimizer.zero_grad()
            losses.append(float(out.loss.detach()))
        return losses

    started = time.monotonic()
    if args.phase == "train-checkpoint":
        losses = train(args.steps)
        save_distributed(model, optimizer, args.steps, 0, config_digest, ckpt_dir)
        if rank == 0:
            print(json.dumps({"phase": "train-checkpoint", "notes": notes,
                              "steps": args.steps, "lastLoss": losses[-1]}))
    else:
        resumed = load_distributed(model, optimizer, ckpt_dir, config_digest)
        if resumed["step"] != args.steps:
            print(f"FATAL: resume expected step {args.steps}, got {resumed['step']}", file=sys.stderr)
            return 1
        losses = train(10)
        if rank == 0:
            export_dir = Path(args.evidence_dir) / "export"
            export_dir.mkdir(parents=True, exist_ok=True)
            # Gather the full state dict on rank 0 for export only (the
            # TRAINING path never does this — DCP stays sharded).
            from torch.distributed.checkpoint.state_dict import get_model_state_dict
            full_state = get_model_state_dict(model)
            torch.save(full_state, export_dir / "qualified-model.pt")
            evidence = {
                "lane": "gpu-release-qualification",
                "campaignId": args.campaign_id,
                "devicePlan": plan.to_receipt_fields(),
                "fsdpNotes": notes,
                "resumedFromStep": resumed["step"],
                "postResumeSteps": 10,
                "lastLoss": losses[-1],
                "wallSeconds": round(time.monotonic() - started, 2),
            }
            (Path(args.evidence_dir) / "qualification-evidence.json").write_text(
                json.dumps(evidence, indent=2)
            )
            print(json.dumps(evidence, indent=2))

    dist.barrier()
    dist.destroy_process_group()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
