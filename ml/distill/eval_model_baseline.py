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
import sys
import time
from datetime import UTC, datetime
from pathlib import Path

import torch
import transformers
from transformers import AutoTokenizer

# The Qwen3.5 / Qwen3.8 bases are *ForConditionalGeneration checkpoints that
# AutoModelForCausalLM refuses; reuse the training envelope's headed loader.
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from aivo_ml.training.qlora import load_headed_base_model

# Private reasoning is redacted exactly as the serving adapters do it, so the
# verifier scores what a learner would see and never the <think> block.
from runtime.adapter import strip_private_reasoning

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
    ap.add_argument(
        "--load-device",
        choices=["auto", "cpu"],
        default="auto",
        help="cpu: materialise (and dequantise) weights on the host, then move to CUDA; "
        "avoids GPU allocator fragmentation when transformers dequantises FP8 on sm<8.9",
    )
    args = ap.parse_args()

    doc = json.loads(Path(args.snapshot_doc).read_text(encoding="utf-8"))
    model_dir = Path(args.model_dir)

    # Byte identity comes from the snapshot's fileManifest (raw sha256 per
    # file); the top-level configDigest is the acquisition tool's normalised
    # digest and never equals the raw file hash.
    manifest = {row["path"]: row["sha256"] for row in doc.get("fileManifest", [])}
    pinned = manifest.get("config.json")
    if not pinned:
        print("REFUSED: snapshot doc has no fileManifest entry for config.json")
        return 2
    config_bytes = (model_dir / "config.json").read_bytes()
    config_digest = hashlib.sha256(config_bytes).hexdigest()
    if config_digest != pinned:
        print(
            f"REFUSED: {model_dir}/config.json is sha256:{config_digest}, "
            f"snapshot doc pins sha256:{pinned} — wrong directory or tampered cache"
        )
        return 2
    for name in ("tokenizer_config.json", "tokenizer.json"):
        if (
            name in manifest
            and hashlib.sha256((model_dir / name).read_bytes()).hexdigest() != manifest[name]
        ):
            print(f"REFUSED: {model_dir}/{name} does not match the snapshot fileManifest")
            return 2

    provenance_base = {
        "kind": "pre-approval-baseline",
        "modelRef": doc["modelRef"],
        "modelRevision": doc["immutableRevision"],
        "modelSnapshot": doc["snapshotId"],
        "weightsDigest": doc["weightsDigest"],
        "generator": GENERATOR,
    }
    quant = json.loads(config_bytes).get("quantization_config")
    if quant:
        # sm<8.9 has no FP8 tensor cores: transformers dequantises the weights to
        # bf16, so the run measures weight-only (W8A16) quantisation, not W8A8.
        cap = torch.cuda.get_device_capability()
        provenance_base["checkpointQuantization"] = quant.get("quant_method")
        provenance_base["quantizedExecution"] = (
            "native"
            if cap >= (8, 9)
            else f"dequantized-to-bf16 weight-only (W8A16) on sm{cap[0]}{cap[1]}"
        )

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
    model, loader_name = load_headed_base_model(
        transformers, str(model_dir), dtype="auto", device_map=args.load_device
    )
    if args.load_device == "cpu":
        print("weights materialised on host; moving to cuda ...", flush=True)
        model = model.to("cuda")
    model = model.eval()
    provenance_base["modelLoader"] = loader_name
    provenance_base["loadDevice"] = args.load_device
    provenance_base["transformersVersion"] = transformers.__version__
    provenance_base["torchVersion"] = torch.__version__
    print(f"loaded via {loader_name}; dtype {next(model.parameters()).dtype}", flush=True)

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
        new_ids = out_ids[0][inputs["input_ids"].shape[1] :]
        # keep the <think> markers through decode so the redaction sees them
        raw = tokenizer.decode(new_ids, skip_special_tokens=False)
        for tok in (tokenizer.eos_token, tokenizer.pad_token, "<|im_end|>", "<|endoftext|>"):
            if tok:
                raw = raw.replace(tok, "")
        # Qwen3.x templates open the reasoning block *inside the generation
        # prompt*, so the generated text carries only the closing tag. Restore
        # the opener so an unterminated block is redacted, not leaked.
        prompt_text = tokenizer.decode(inputs["input_ids"][0], skip_special_tokens=False)
        if prompt_text.count("<think>") > prompt_text.count("</think>"):
            raw = "<think>" + raw
        response, redacted = strip_private_reasoning(raw)
        response = response.strip()
        record = {
            "prompt": p["prompt"],
            "response": response,
            "provenance": {
                **provenance_base,
                "promptId": p.get("id"),
                "category": p.get("category", "uncategorized"),
                "params": params,
                "generatedTokens": int(new_ids.shape[0]),
                "reasoningRedacted": redacted,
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
