#!/usr/bin/env python3
"""Distillation data generator: receipted Ministral-3-8B-Instruct-2512 teacher ->
provenance-stamped SFT pairs for the aivo-educore student (Qwen2.5-7B-Instruct).

Reads prompts JSONL ({"id","category","skill","prompt"[,"system"]} + optional
verification metadata consumed by verify_teacher_data.py) and writes
out/train.jsonl + out/validation.jsonl. Each record carries BOTH the
provenance the dataset gates need (teacher repo/revision/acquisition receipt,
license, generation params) AND the AdapterExample fields the governed QLoRA
loop requires (sourceDocumentId / templateFamily / skillFamily — see
ml/src/aivo_ml/training/adapter_run.py). Loads the teacher from the
digest-verified receipted cache — NOT a fresh download, NOT a quantized GGUF —
via its own tekken chat template (transformers MistralCommonBackend; the
snapshot ships no Jinja template).

Canonical copy: ml/distill/gen_teacher_data.py (repo). Deployed to the
training pod at /workspace/distill/gen_teacher_data.py.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import time
from datetime import UTC, datetime
from pathlib import Path

import torch
from transformers import Mistral3ForConditionalGeneration, MistralCommonBackend

TEACHER_DIR = Path(
    "/workspace/model-cache/models/huggingface/mistralai/Ministral-3-8B-Instruct-2512/5b26027e7b19eeb4b7352e1fed3926375dd2cb4d"
)
PROVENANCE = {
    "kind": "synthetic-distillation",
    "teacherRepo": "mistralai/Ministral-3-8B-Instruct-2512",
    "teacherRevision": "5b26027e7b19eeb4b7352e1fed3926375dd2cb4d",
    "teacherLicense": "apache-2.0",
    "acquisitionReceipt": "acq-5be7c88a97ce3363",
    "generator": "ml/distill/gen_teacher_data.py",
}


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--prompts", default="/workspace/distill/prompts.v2.jsonl")
    ap.add_argument("--out-dir", default="/workspace/distill/out")
    ap.add_argument("--max-new-tokens", type=int, default=512)
    ap.add_argument("--temperature", type=float, default=0.7)
    ap.add_argument("--seed", type=int, default=20260904)
    ap.add_argument("--validation-share", type=float, default=0.1)
    ap.add_argument("--limit", type=int, default=0, help="0 = all prompts")
    ap.add_argument("--only-ids", default="", help="comma-separated prompt ids to (re)generate")
    args = ap.parse_args()

    prompts = [
        json.loads(line) for line in Path(args.prompts).read_text().splitlines() if line.strip()
    ]
    if args.only_ids:
        wanted = {i.strip() for i in args.only_ids.split(",") if i.strip()}
        prompts = [p for p in prompts if p.get("id") in wanted]
    if args.limit:
        prompts = prompts[: args.limit]
    prompts_name = Path(args.prompts).name
    print(f"loading teacher from {TEACHER_DIR} ...", flush=True)
    torch.manual_seed(args.seed)
    tokenizer = MistralCommonBackend.from_pretrained(TEACHER_DIR)
    model = Mistral3ForConditionalGeneration.from_pretrained(
        TEACHER_DIR, torch_dtype=torch.bfloat16, device_map="cuda"
    ).eval()
    gen_params = {
        "max_new_tokens": args.max_new_tokens,
        "temperature": args.temperature,
        "do_sample": args.temperature > 0,
        "seed": args.seed,
    }

    out = Path(args.out_dir)
    out.mkdir(parents=True, exist_ok=True)
    train_f = (out / "train.jsonl").open("a")
    val_f = (out / "validation.jsonl").open("a")
    done = 0
    t0 = time.time()
    for p in prompts:
        # Instruct model: its own chat template carries the policy framing.
        messages = []
        if p.get("system"):
            messages.append({"role": "system", "content": p["system"].strip()})
        messages.append({"role": "user", "content": p["prompt"].strip()})
        inputs = tokenizer.apply_chat_template(
            messages,
            add_generation_prompt=True,
            return_dict=True,
            return_tensors="pt",
        )
        inputs = {k: (v.to("cuda") if hasattr(v, "to") else v) for k, v in inputs.items()}
        with torch.no_grad():
            out_ids = model.generate(
                **inputs,
                max_new_tokens=args.max_new_tokens,
                temperature=args.temperature,
                do_sample=args.temperature > 0,
                pad_token_id=tokenizer.eos_token_id,
                eos_token_id=tokenizer.eos_token_id,
            )
        response = tokenizer.decode(
            out_ids[0][inputs["input_ids"].shape[1] :], skip_special_tokens=True
        ).strip()
        record = {
            "prompt": p["prompt"],
            "response": response,
            # AdapterExample contract (ml/src/aivo_ml/training/adapter_run.py):
            # grouping fields the validation split separates by.
            "sourceDocumentId": f"{prompts_name}#{p.get('id')}",
            "templateFamily": p.get("category", "uncategorized"),
            "skillFamily": p.get("skill", "general"),
            "tutor": "shared",
            "slice": "general",
            "provenance": {
                **PROVENANCE,
                "promptId": p.get("id"),
                "category": p.get("category"),
                "params": gen_params,
                "generatedAt": datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ"),
            },
        }
        # deterministic split by prompt-id hash, not order
        h = int(hashlib.sha256(str(p.get("id", p["prompt"])).encode()).hexdigest(), 16)
        target = val_f if (h % 1000) < args.validation_share * 1000 else train_f
        target.write(json.dumps(record, ensure_ascii=False) + "\n")
        target.flush()
        done += 1
        print(
            f"[{done}/{len(prompts)}] {p.get('id')} ({len(response)} chars, {time.time() - t0:.0f}s elapsed)",
            flush=True,
        )
    train_f.close()
    val_f.close()
    print("done:", done, "records ->", out)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
