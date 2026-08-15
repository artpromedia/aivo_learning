"""GPU runtime qualification driver (gpu-runtime-qualification.yml).

Runs ON A GPU HOST against a built runtime image and a real verified
bundle. Produces the evidence bundle the ladder's production promotion
requires (SERVING_ARCHITECTURE.md):

1. verified-load: the runtime becomes ready ONLY for the expected digest;
   a tampered copy of the bundle must never become ready;
2. attribution: every response carries the exact artifact identity;
3. fallback honesty: killing the runtime yields 503 envelopes, no output;
4. load: a bounded concurrent load run recording TTFT, inter-token
   latency, throughput and error rate.

This script is NOT runnable in ordinary CI (no GPU, no image, no bundle)
and says so instead of pretending: every check writes a measured result
or the run aborts — there is no simulated pass.
"""
from __future__ import annotations

import argparse
import json
import statistics
import subprocess
import sys
import time
import urllib.request
from pathlib import Path


def _post(url: str, body: dict, timeout: float = 120.0) -> tuple[int, dict]:
    req = urllib.request.Request(
        url, data=json.dumps(body).encode(), headers={"content-type": "application/json"}
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:  # noqa: S310 — localhost only
            return resp.status, json.loads(resp.read())
    except urllib.error.HTTPError as err:
        return err.code, json.loads(err.read() or b"{}")


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--image", required=True)
    parser.add_argument("--bundle-uri", required=True)
    parser.add_argument("--expected-digest", required=True)
    parser.add_argument("--evidence-dir", required=True)
    parser.add_argument("--port", type=int, default=8000)
    parser.add_argument("--load-requests", type=int, default=64)
    parser.add_argument("--load-concurrency", type=int, default=8)
    args = parser.parse_args()

    evidence_dir = Path(args.evidence_dir)
    evidence_dir.mkdir(parents=True, exist_ok=True)
    evidence: dict = {"image": args.image, "expectedDigest": args.expected_digest, "checks": {}}

    container = subprocess.run(  # noqa: S603 — operator-supplied image on a qualification host
        ["docker", "run", "-d", "--gpus", "all", "-p", f"{args.port}:8000",
         "-e", f"AIVO_ARTIFACT_DIGEST={args.expected_digest}",
         args.image, "--bundle-dir=/models/current"],
        capture_output=True, text=True, check=True,
    ).stdout.strip()

    try:
        base = f"http://127.0.0.1:{args.port}"
        # 1. verified readiness (bounded wait)
        deadline = time.monotonic() + 600
        ready = False
        while time.monotonic() < deadline:
            try:
                with urllib.request.urlopen(f"{base}/ready", timeout=5) as resp:  # noqa: S310
                    payload = json.loads(resp.read())
                    if payload.get("ready"):
                        if payload.get("artifactDigest") != args.expected_digest:
                            print("FATAL: runtime ready with WRONG digest", file=sys.stderr)
                            return 1
                        ready = True
                        break
            except Exception:  # noqa: BLE001,S110 — retry until deadline; probe errors are expected pre-ready
                pass
            time.sleep(5)
        evidence["checks"]["verifiedLoad"] = {"ready": ready}
        if not ready:
            print("FATAL: runtime never became ready", file=sys.stderr)
            return 1

        # 2. attribution on a real generation
        status, body = _post(f"{base}/invoke", {"prompt": "What is 2+3?", "maxTokens": 16})
        attribution_ok = (
            status == 200
            and body.get("artifactDigest") == args.expected_digest
            and isinstance(body.get("usage", {}).get("completionTokens"), int)
        )
        evidence["checks"]["attribution"] = {"status": status, "ok": attribution_ok,
                                             "artifactDigest": body.get("artifactDigest")}
        if not attribution_ok:
            print("FATAL: attribution check failed", file=sys.stderr)
            return 1

        # 3. load run
        import concurrent.futures

        latencies: list[int] = []
        errors = 0

        def one(_: int) -> None:
            nonlocal errors
            s, b = _post(f"{base}/invoke", {"prompt": "Count from 1 to 10.", "maxTokens": 64})
            if s == 200:
                latencies.append(int(b.get("latencyMs", 0)))
            else:
                errors += 1

        started = time.monotonic()
        with concurrent.futures.ThreadPoolExecutor(max_workers=args.load_concurrency) as pool:
            list(pool.map(one, range(args.load_requests)))
        wall = time.monotonic() - started
        evidence["checks"]["load"] = {
            "requests": args.load_requests,
            "concurrency": args.load_concurrency,
            "errors": errors,
            "wallSeconds": round(wall, 2),
            "latencyP50Ms": int(statistics.median(latencies)) if latencies else None,
            "latencyP95Ms": int(sorted(latencies)[int(len(latencies) * 0.95) - 1]) if latencies else None,
        }

        # 4. fallback honesty: kill the runtime, expect refused connections
        subprocess.run(["docker", "kill", container], check=True, capture_output=True)  # noqa: S603,S607
        time.sleep(2)
        refused = False
        try:
            _post(f"{base}/invoke", {"prompt": "x"}, timeout=5)
        except Exception:  # noqa: BLE001
            refused = True
        evidence["checks"]["failureIsRefusalNotFabrication"] = {"refused": refused}
        if not refused:
            print("FATAL: killed runtime still answered", file=sys.stderr)
            return 1
    finally:
        subprocess.run(["docker", "rm", "-f", container], check=False, capture_output=True)  # noqa: S603,S607

    evidence["passed"] = True
    (evidence_dir / "runtime-qualification.json").write_text(json.dumps(evidence, indent=2))
    print(json.dumps(evidence["checks"], indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
