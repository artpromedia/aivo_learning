"""Serving-path baseline: drive a vLLM OpenAI-compatible endpoint with the v2
prompt bank and write records in the same shape as eval_model_baseline.py, so
verify_teacher_data.py / parity_scorecard.py score both paths identically.

Runs INSIDE the signed inference image (no transformers, no openai client —
urllib only). Greedy decoding: temperature 0, seed 0, one request per prompt.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import statistics
import subprocess
import sys
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime
from pathlib import Path

try:  # the image puts ml/runtime on PYTHONPATH; the repo checkout does not
    from adapter import strip_private_reasoning
except ImportError:  # pragma: no cover
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
    from runtime.adapter import strip_private_reasoning

GENERATOR = "ml/distill/eval_model_serving.py"


def gpu_execution_provenance(serve_argv: str) -> dict:
    """GPU identity and FP8 execution mode, MEASURED via nvidia-smi — never
    asserted. Empty when unmeasurable (no fabricated provenance). On an FP8
    serve, sm>=8.9 runs the checkpoint natively (W8A8); below that vLLM falls
    back to weight-only Marlin kernels (W8A16), which is a different execution
    path — exactly what the ADR 0024 Hopper parity evidence must distinguish.
    """
    out: dict = {}
    try:
        r = subprocess.run(
            ["nvidia-smi", "--query-gpu=name,compute_cap", "--format=csv,noheader"],  # noqa: S607
            capture_output=True,
            text=True,
            timeout=10,
            check=False,
        )
    except (OSError, subprocess.SubprocessError):
        return out
    rows = (r.stdout or "").strip().splitlines()
    if r.returncode != 0 or not rows:
        return out
    name, _, cap = rows[0].partition(",")
    if name.strip():
        out["gpuName"] = name.strip()
    cap = cap.strip()
    if cap:
        out["computeCapability"] = cap
    if "--quantization fp8" in serve_argv and cap:
        try:
            major, minor = (int(x) for x in cap.split("."))
        except ValueError:
            return out
        out["quantizedExecution"] = (
            "native (W8A8)"
            if (major, minor) >= (8, 9)
            else f"weight-only (W8A16) on sm{major}{minor}"
        )
    return out


def _http_base(url: str) -> str:
    base = url.rstrip("/")
    if not base.startswith(("http://", "https://")):
        raise SystemExit(f"REFUSED: --base-url must be http(s), got {url!r}")
    return base


def _post(base: str, path: str, body: dict, timeout: float) -> dict:
    req = urllib.request.Request(  # noqa: S310 — http(s) enforced by _http_base
        base + path,
        data=json.dumps(body).encode(),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=timeout) as r:  # noqa: S310 — http(s) enforced by _http_base
        return json.load(r)


def _get(base: str, path: str, timeout: float = 10) -> dict | None:
    try:
        with urllib.request.urlopen(base + path, timeout=timeout) as r:  # noqa: S310 — see _http_base
            raw = r.read()
            return json.loads(raw) if raw.strip() else {}
    except (urllib.error.URLError, json.JSONDecodeError, TimeoutError):
        return None


def chat_body(p: dict, served: str, max_tokens: int, thinking: bool | None) -> dict:
    messages = []
    if p.get("system"):
        messages.append({"role": "system", "content": p["system"].strip()})
    messages.append({"role": "user", "content": p["prompt"].strip()})
    body: dict = {
        "model": served,
        "messages": messages,
        "max_tokens": max_tokens,
        "temperature": 0,
        "top_p": 1,
        "seed": 0,
    }
    if thinking is not None:
        body["chat_template_kwargs"] = {"enable_thinking": thinking}
    return body


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--base-url", default="http://127.0.0.1:8000")
    ap.add_argument("--served-model-name", required=True)
    ap.add_argument("--snapshot-doc", required=True)
    ap.add_argument("--prompts", required=True)
    ap.add_argument("--out-dir", required=True)
    ap.add_argument("--max-new-tokens", type=int, default=768)
    ap.add_argument("--enable-thinking", choices=["on", "off"], default=None)
    ap.add_argument("--image-digest", required=True, help="the serving image digest under test")
    ap.add_argument("--serve-argv", default="", help="the exact vllm serve argv, for provenance")
    ap.add_argument(
        "--concurrency-probe",
        type=int,
        default=0,
        help="after the sequential pass, re-send the first N prompts concurrently and record latency",
    )
    ap.add_argument("--request-timeout", type=float, default=900)
    args = ap.parse_args()

    doc = json.loads(Path(args.snapshot_doc).read_text(encoding="utf-8"))
    base = _http_base(args.base_url)
    version = _get(base, "/version") or {}
    models = _get(base, "/v1/models") or {}
    served_ids = [m.get("id") for m in models.get("data", [])]
    if args.served_model_name not in served_ids:
        print(f"REFUSED: served model {args.served_model_name!r} not in {served_ids}")
        return 2

    thinking = None if args.enable_thinking is None else args.enable_thinking == "on"
    params: dict = {"max_new_tokens": args.max_new_tokens, "do_sample": False}
    if thinking is not None:
        params["chatTemplateKwargs"] = {"enable_thinking": thinking}
    provenance_base = {
        "kind": "serving-path-baseline",
        "modelRef": doc["modelRef"],
        "modelRevision": doc["immutableRevision"],
        "modelSnapshot": doc["snapshotId"],
        "weightsDigest": doc["weightsDigest"],
        "baseApprovalState": doc.get("approvalState"),
        "generator": GENERATOR,
        "servingImageDigest": args.image_digest,
        "servedModelName": args.served_model_name,
        "vllmVersion": version.get("version"),
        "serveArgv": args.serve_argv,
        "transport": "openai-chat-completions",
        **gpu_execution_provenance(args.serve_argv),
    }

    prompts = [
        json.loads(line)
        for line in Path(args.prompts).read_text(encoding="utf-8").splitlines()
        if line.strip()
    ]
    out = Path(args.out_dir)
    out.mkdir(parents=True, exist_ok=True)
    records_f = (out / "records.jsonl").open("w", encoding="utf-8")
    latencies: list[float] = []
    t0 = time.time()
    for i, p in enumerate(prompts, 1):
        body = chat_body(p, args.served_model_name, args.max_new_tokens, thinking)
        t = time.time()
        resp = _post(base, "/v1/chat/completions", body, args.request_timeout)
        dt = time.time() - t
        latencies.append(dt)
        choice = resp["choices"][0]
        msg = choice["message"]
        content = msg.get("content") or ""
        reasoning = msg.get("reasoning_content") or msg.get("reasoning") or ""
        # The parser already split private reasoning off; the adapter pass is
        # belt-and-braces and marks any stray marker exactly as serving does.
        visible, stray = strip_private_reasoning(content)
        usage = resp.get("usage") or {}
        record = {
            "prompt": p["prompt"],
            "response": visible.strip(),
            "provenance": {
                **provenance_base,
                "promptId": p.get("id"),
                "category": p.get("category", "uncategorized"),
                "params": params,
                "generatedTokens": int(usage.get("completion_tokens") or 0),
                "promptTokens": int(usage.get("prompt_tokens") or 0),
                "finishReason": choice.get("finish_reason"),
                "reasoningRedacted": bool(reasoning) or stray,
                "reasoningTokensApprox": len(reasoning) // 4 if reasoning else 0,
                "latencySeconds": round(dt, 3),
                "generatedAt": datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ"),
            },
        }
        records_f.write(json.dumps(record, ensure_ascii=False) + "\n")
        records_f.flush()
        print(
            f"[{i}/{len(prompts)}] {p.get('id')} {dt:.1f}s ({time.time() - t0:.0f}s elapsed)",
            flush=True,
        )
    records_f.close()

    metrics: dict = {
        "sequential": {
            "prompts": len(prompts),
            "wallSeconds": round(time.time() - t0, 1),
            "latencyP50": round(statistics.median(latencies), 2),
            "latencyP95": round(sorted(latencies)[max(0, int(len(latencies) * 0.95) - 1)], 2),
            "latencyMax": round(max(latencies), 2),
        }
    }
    if args.concurrency_probe > 0:
        batch = prompts[: args.concurrency_probe]
        t = time.time()
        with ThreadPoolExecutor(max_workers=len(batch)) as ex:
            results = list(
                ex.map(
                    lambda p: _post(
                        base,
                        "/v1/chat/completions",
                        chat_body(
                            p, args.served_model_name, min(256, args.max_new_tokens), thinking
                        ),
                        args.request_timeout,
                    ),
                    batch,
                )
            )
        wall = time.time() - t
        toks = sum(int((r.get("usage") or {}).get("completion_tokens") or 0) for r in results)
        metrics["concurrent"] = {
            "requests": len(batch),
            "maxTokensEach": min(256, args.max_new_tokens),
            "wallSeconds": round(wall, 1),
            "completionTokens": toks,
            "aggregateTokensPerSecond": round(toks / wall, 1) if wall else None,
        }
    metrics["recordsSha256"] = hashlib.sha256((out / "records.jsonl").read_bytes()).hexdigest()
    (out / "metrics.json").write_text(json.dumps(metrics, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(metrics, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
