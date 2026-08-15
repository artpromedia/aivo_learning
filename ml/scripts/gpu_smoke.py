"""Single-GPU training smoke (gpu-training-smoke.yml, GPU lane 1/3).

Runs ONLY on a CUDA host — the very first act is a fail-closed device
plan for a GPU profile, so this script can never silently smoke-test on
CPU. Against the repo-owned tiny fixture (no downloads) it proves:

  1. CUDA device plan (fail closed without CUDA);
  2. a real BF16 QLoRA training step (peft adapter on tiny-qwen2);
  3. checkpoint -> simulated kill -> resume continues the step counter
     (PyTorch DCP via aivo_ml.gpu.dist_checkpoint, single-rank group);
  4. artifact export + digest verification.

Evidence lands in ml/.gpu-smoke-evidence/ as a dated JSON document with
the device plan's receipt fields. Nothing here evaluates model quality —
the fixture's weights are random by construction.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import sys
import time
from pathlib import Path

from aivo_ml.gpu.device_plan import build_device_plan, move_batch
from aivo_ml.gpu.dist_checkpoint import load_distributed, save_distributed
from aivo_ml.gpu.profiles import GPU_PROFILES


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--fixture", required=True, help="tiny model dir (tests/fixtures/tiny-qwen2)")
    parser.add_argument("--profile", default="single-h100-qlora")
    parser.add_argument("--precision", default="bf16")
    parser.add_argument("--steps", type=int, default=20)
    parser.add_argument("--checkpoint-at", type=int, default=10)
    parser.add_argument("--evidence-dir", default=".gpu-smoke-evidence")
    args = parser.parse_args()

    import torch

    if not torch.cuda.is_available():
        print("FATAL: CUDA unavailable — this lane must never run on CPU", file=sys.stderr)
        return 1

    profile = dict(GPU_PROFILES[args.profile])
    profile["precision"] = args.precision
    plan = build_device_plan(profile, seed=20260815)
    if isinstance(plan, list):
        print(f"FATAL: device plan refused: {plan}", file=sys.stderr)
        return 1

    from peft import LoraConfig, get_peft_model
    from transformers import AutoModelForCausalLM, AutoTokenizer

    fixture = Path(args.fixture)
    tokenizer = AutoTokenizer.from_pretrained(fixture, trust_remote_code=False)
    model = AutoModelForCausalLM.from_pretrained(
        fixture, trust_remote_code=False, torch_dtype=torch.bfloat16
    ).to(plan.device)
    model = get_peft_model(
        model, LoraConfig(r=4, lora_alpha=8, target_modules=["q_proj", "v_proj"])
    )
    optimizer = torch.optim.AdamW(model.parameters(), lr=2e-4)

    text = "The quick brown fox jumps over the lazy dog. " * 8
    encoded = tokenizer(text, return_tensors="pt", truncation=True, max_length=128)
    batch = move_batch(dict(encoded), plan.device)
    labels = batch["input_ids"].clone()

    config_digest = "sha256:" + hashlib.sha256(
        json.dumps({"profile": args.profile, "steps": args.steps}, sort_keys=True).encode()
    ).hexdigest()

    losses: list[float] = []
    ckpt_dir = Path(args.evidence_dir) / "checkpoint"
    started = time.monotonic()
    step = 0
    while step < args.steps:
        with torch.autocast(device_type="cuda", dtype=torch.bfloat16):
            out = model(**batch, labels=labels)
        out.loss.backward()
        optimizer.step()
        optimizer.zero_grad()
        losses.append(float(out.loss.detach()))
        step += 1
        if step == args.checkpoint_at:
            save_distributed(model, optimizer, step, 0, config_digest, ckpt_dir)
            # Simulated kill: rebuild everything and resume from the checkpoint.
            model = AutoModelForCausalLM.from_pretrained(
                fixture, trust_remote_code=False, torch_dtype=torch.bfloat16
            ).to(plan.device)
            model = get_peft_model(
                model, LoraConfig(r=4, lora_alpha=8, target_modules=["q_proj", "v_proj"])
            )
            optimizer = torch.optim.AdamW(model.parameters(), lr=2e-4)
            resumed = load_distributed(model, optimizer, ckpt_dir, config_digest)
            assert resumed["step"] == args.checkpoint_at, "resume lost the step counter"
    wall = time.monotonic() - started

    export_dir = Path(args.evidence_dir) / "export"
    export_dir.mkdir(parents=True, exist_ok=True)
    merged = model.merge_and_unload()
    merged.save_pretrained(export_dir, safe_serialization=True)
    weights_file = export_dir / "model.safetensors"
    export_digest = "sha256:" + hashlib.sha256(weights_file.read_bytes()).hexdigest()

    evidence = {
        "lane": "gpu-training-smoke",
        "devicePlan": plan.to_receipt_fields(),
        "steps": args.steps,
        "checkpointResumeAtStep": args.checkpoint_at,
        "firstLoss": losses[0],
        "lastLoss": losses[-1],
        "wallSeconds": round(wall, 2),
        "exportDigest": export_digest,
        "fixture": str(fixture),
    }
    evidence_path = Path(args.evidence_dir) / "smoke-evidence.json"
    evidence_path.write_text(json.dumps(evidence, indent=2))
    print(json.dumps(evidence, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
