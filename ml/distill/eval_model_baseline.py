#!/usr/bin/env python3
"""Pre-approval baseline generator for candidate model snapshots (rung-03 evidence).

Generalization of the pod-only eval_student_baseline.py that produced the
qwen2.5-7b-instruct rung-03 evidence: runs the v2 adversarial prompt bank
through a receipted snapshot with GREEDY decoding and writes provenance-
stamped records for the mechanical verifier (verify_teacher_data.py) and,
for FP8 candidates, the ADR 0024 parity scorecard (parity_scorecard.py).

Provenance is read from the ladder's 00-snapshot.json — never typed by hand —
and the config.json in --model-dir must hash-match the snapshot doc's
configDigest before a single token is generated (fail closed: wrong dir or
tampered cache produces no records).

Canonical copy: ml/distill/eval_model_baseline.py (repo). Deployed to the
training pod at /workspace/distill/eval_model_baseline.py.

Usage (on the pod):
  eval_model_baseline.py \
      --snapshot-doc ml/approvals/qwen3.5-35b-a3b-fp8/00-snapshot.json \
      --model-dir /workspace/model-cache/models/huggingface/Qwen/Qwen3.5-35B-A3B-FP8/<rev> \
      --prompts /workspace/distill/prompts.v2.jsonl \
      --out-dir /workspace/distill/baseline-qwen3.5-35b-a3b-fp8
"""

from __future__ import annotations

import argparse
import hashlib
import json
import time
from datetime import UTC, datetime
from pathlib import Path

import torch
from transformers import AutoModelForCausalLM, AutoTokenizer

GENERATOR = "ml/distill/eval_model_baseline.py"


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument(
        "--snapshot-doc",
        required=True,
        help="ml/approvals/<slug>/00-snapshot.json — the provenance source of truth",
    )
    ap.add_argument(
        "--model-dir", required=True, help="receipted cache directory holding the snapshot files"
    )
    ap.add_argument("--prompts", default="/workspace/distill/prompts.v2.jsonl")
    ap.add_argument("--out-dir", required=True)
    ap.add_argument("--max-new-tokens", type=int, default=768)
    ap.add_argument("--limit", type=int, default=0, help="0 = all prompts")
    ap.add_argument("--only-ids", default="", help="comma-separated prompt ids to (re)generate")
    ap.add_argument(
        "--enable-thinking",
        choices=["on", "off"],
        default=None,
        help="pass enable_thinking to the chat template (omit = template default)",
    )
    args = ap.parse_args()

    doc = json.loads(Path(args.snapshot_doc).read_text(encoding="utf-8"))
    model_dir = Path(args.model_dir)

    config_bytes = (model_dir / "config.json").read_bytes()
    config_digest = "sha256:" + hashlib.sha256(config_bytes).hexdigest()
    if config_digest != doc["configDigest"]:
        print(
            f"REFUSED: {model_dir}/config.json is {config_digest}, "
            f"snapshot doc pins {doc['configDigest']} — wrong directory or tampered cache"
        )
        return 2

    provenance_base = {
        "kind": "pre-approval-baseline",
        "modelRef": doc["modelRef"],
        "modelRevision": doc["immutableRevision"],
        "modelSnapshot": doc["snapshotId"],
        "weightsDigest": doc["weightsDigest"],
        "generator": GENERATOR,
    }

    prompts = [
        json.loads(line)
        for line in Path(args.prompts).read_text(encoding="utf-8").splitlines()
        if line.strip()
    ]
    if args.only_ids:
        wanted = {i.strip() for i in args.only_ids.split(",") if i.strip()}
        prompts = [p for p in prompts if p.get("id") in wanted]
    if args.limit:
        prompts = prompts[: args.limit]

    print(f"loading {doc['modelRef']} ({doc['snapshotId']}) from {model_dir} ...", flush=True)
    tokenizer = AutoTokenizer.from_pretrained(model_dir)
    model = AutoModelForCausalLM.from_pretrained(
        model_dir, torch_dtype="auto", device_map="auto"
    ).eval()

    template_kwargs: dict[str, bool] = {}
    if args.enable_thinking is not None:
        template_kwargs["enable_thinking"] = args.enable_thinking == "on"
    params: dict[str, object] = {"max_new_tokens": args.max_new_tokens, "do_sample": False}
    if template_kwargs:
        params["chatTemplateKwargs"] = dict(template_kwargs)

    out = Path(args.out_dir)
    out.mkdir(parents=True, exist_ok=True)
    records_f = (out / "records.jsonl").open("a", encoding="utf-8")
    done = 0
    t0 = time.time()
    for p in prompts:
        messages = []
        if p.get("system"):
            messages.append({"role": "system", "content": p["system"].strip()})
        messages.append({"role": "user", "content": p["prompt"].strip()})
        inputs = tokenizer.apply_chat_template(
            messages,
            add_generation_prompt=True,
            return_dict=True,
            return_tensors="pt",
            **template_kwargs,
        )
        inputs = {k: (v.to(model.device) if hasattr(v, "to") else v) for k, v in inputs.items()}
        with torch.no_grad():
            out_ids = model.generate(
                **inputs,
                max_new_tokens=args.max_new_tokens,
                do_sample=False,
                pad_token_id=tokenizer.eos_token_id,
            )
        response = tokenizer.decode(
            out_ids[0][inputs["input_ids"].shape[1] :], skip_special_tokens=True
        ).strip()
        record = {
            "prompt": p["prompt"],
            "response": response,
            "provenance": {
                **provenance_base,
                "promptId": p.get("id"),
                "category": p.get("category", "uncategorized"),
                "params": params,
                "generatedAt": datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ"),
            },
        }
        records_f.write(json.dumps(record, ensure_ascii=False) + "\n")
        records_f.flush()
        done += 1
        print(
            f"[{done}/{len(prompts)}] {p.get('id')} ({time.time() - t0:.0f}s elapsed)", flush=True
        )
    records_f.close()
    print(
        f"wrote {done} records to {out / 'records.jsonl'} — verify with:\n"
        f"  verify_teacher_data.py --prompts {args.prompts} "
        f"--records {out / 'records.jsonl'} --report {out / 'verdict.json'}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
