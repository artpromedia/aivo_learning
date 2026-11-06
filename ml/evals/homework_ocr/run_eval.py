"""HW-1 homework OCR bake-off / accuracy eval — HUMAN-RUN against a real model.

Scores a reading model on SYNTHETIC worksheets only. It never fabricates a
result: with no reachable endpoint it exits non-zero and writes nothing.
Results are recorded only from real runs (the output file carries the
endpoint, the model identity the gateway attributed, and a timestamp).

Usage (operator, from the repo root):

    python -I ml/evals/homework_ocr/run_eval.py \\
        --manifest ml/evals/homework_ocr/manifest.example.json \\
        --endpoint http://ai-svc.<ns>.svc.cluster.local:3004 \\
        --tenant <synthetic-eval-tenant> \\
        --out ml/evals/homework_ocr/results/<candidate>-<date>.json

The endpoint is ai-svc's ``POST /api/ai/homework/ocr`` (so the whole
pipeline — the Aivo gateway, the model AND the deterministic post-processing
— is what gets scored). ``INTERNAL_AI_TOKEN`` must be set in the environment.

Manifest: a JSON list of items
    {"id": "...", "image": "relative/path.png", "mime": "image/png",
     "category": "printed|math|handwriting_k2|handwriting_35|handwriting_612|angle_light",
     "expected_problems": ["3 + 4 = ?", "Which is bigger? A) 1/2 B) 1/4"]}

Metrics per category: character error rate (CER) over the joined problem
text, problem-count accuracy, mean latency, and how many problems were
flagged needs_confirmation (and how many of those were actually wrong — the
threshold calibration the owner uses to pick AIVO_OCR_CONFIRM_THRESHOLD).
"""

from __future__ import annotations

import argparse
import base64
import json
import os
import statistics
import sys
import time
import urllib.error
import urllib.request
from collections import defaultdict
from datetime import UTC, datetime
from pathlib import Path


def levenshtein(a: str, b: str) -> int:
    if a == b:
        return 0
    prev = list(range(len(b) + 1))
    for i, ca in enumerate(a, 1):
        cur = [i]
        for j, cb in enumerate(b, 1):
            cur.append(min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (ca != cb)))
        prev = cur
    return prev[-1]


def cer(expected: str, actual: str) -> float:
    exp = " ".join(expected.split())
    act = " ".join(actual.split())
    return levenshtein(exp, act) / max(1, len(exp))


def call_ocr(
    endpoint: str, token: str, tenant: str, image_b64: str, mime: str
) -> tuple[int, dict, float]:
    if not endpoint.startswith(("http://", "https://")):
        raise SystemExit("--endpoint must be an http(s) URL")
    body = json.dumps({"image_base64": image_b64, "mime_type": mime, "tenant_id": tenant}).encode()
    req = urllib.request.Request(  # noqa: S310 - scheme checked above; operator-supplied internal URL
        f"{endpoint.rstrip('/')}/api/ai/homework/ocr",
        data=body,
        headers={"Content-Type": "application/json", "X-Internal-Auth": token},
        method="POST",
    )
    started = time.monotonic()
    try:
        with urllib.request.urlopen(req, timeout=120) as resp:  # noqa: S310 - scheme checked above
            return resp.status, json.loads(resp.read()), time.monotonic() - started
    except urllib.error.HTTPError as exc:
        try:
            payload = json.loads(exc.read())
        except ValueError:
            payload = {}
        return exc.code, payload, time.monotonic() - started


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--manifest", required=True)
    ap.add_argument("--endpoint", required=True)
    ap.add_argument("--tenant", required=True)
    ap.add_argument("--out", required=True)
    args = ap.parse_args()
    token = os.environ.get("INTERNAL_AI_TOKEN")
    if not token:
        print("INTERNAL_AI_TOKEN is not set — nothing run, nothing written.", file=sys.stderr)
        return 2

    manifest_path = Path(args.manifest)
    items = json.loads(manifest_path.read_text(encoding="utf-8"))
    per_cat: dict[str, list[dict]] = defaultdict(list)
    identity: dict[str, object] = {}
    for item in items:
        image = (manifest_path.parent / item["image"]).read_bytes()
        status, payload, latency = call_ocr(
            args.endpoint, token, args.tenant, base64.b64encode(image).decode(), item["mime"]
        )
        if status != 200:
            per_cat[item["category"]].append(
                {
                    "id": item["id"],
                    "status": status,
                    "error": payload.get("detail"),
                    "latency": latency,
                }
            )
            continue
        identity = {
            "model": payload.get("model"),
            "deployment_id": payload.get("deployment_id"),
            "model_version": payload.get("model_version"),
            "engine_version": payload.get("engine_version"),
            "confirm_threshold": payload.get("confirm_threshold"),
        }
        got = [p.get("problem_text", "") for p in payload.get("problems", [])]
        expected = item["expected_problems"]
        flagged = [p for p in payload.get("problems", []) if p.get("needs_confirmation")]
        wrong_flagged = sum(
            1
            for i, p in enumerate(payload.get("problems", []))
            if p.get("needs_confirmation")
            and (i >= len(expected) or cer(expected[i], p.get("problem_text", "")) > 0.05)
        )
        per_cat[item["category"]].append(
            {
                "id": item["id"],
                "status": 200,
                "cer": cer("\n".join(expected), "\n".join(got)),
                "count_ok": len(got) == len(expected),
                "flagged": len(flagged),
                "flagged_and_wrong": wrong_flagged,
                "latency": latency,
            }
        )

    if not any(r.get("status") == 200 for rows in per_cat.values() for r in rows):
        print(
            "No item was read successfully — nothing written (no fabricated results).",
            file=sys.stderr,
        )
        return 1

    summary = {}
    for cat, rows in per_cat.items():
        ok = [r for r in rows if r.get("status") == 200]
        summary[cat] = {
            "items": len(rows),
            "read": len(ok),
            "mean_cer": round(statistics.mean(r["cer"] for r in ok), 4) if ok else None,
            "problem_count_accuracy": round(sum(r["count_ok"] for r in ok) / len(ok), 3)
            if ok
            else None,
            "mean_latency_s": round(statistics.mean(r["latency"] for r in rows), 3),
            "flagged": sum(r.get("flagged", 0) for r in ok),
            "flagged_and_wrong": sum(r.get("flagged_and_wrong", 0) for r in ok),
        }
    out = {
        "kind": "homework-ocr-eval/1",
        "ranAt": datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "endpoint": args.endpoint,
        "manifest": str(manifest_path),
        "dataOrigin": "synthetic",
        "identity": identity,
        "summary": summary,
        "items": per_cat,
    }
    Path(args.out).parent.mkdir(parents=True, exist_ok=True)
    Path(args.out).write_text(json.dumps(out, indent=2), encoding="utf-8")
    print(json.dumps(summary, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
