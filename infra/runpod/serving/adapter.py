"""AIVO runtime-contract adapter for a vLLM pod (infra/runpod).

The model-serving gateway speaks ONE runtime contract
(ml/src/aivo_ml/runtime.py): POST /invoke {"prompt", "maxNewTokens"?,
"temperature"?} → {"text", "modelId", "modelVersion", "artifactDigest",
"bundleDigest", "usage"}, GET /healthz → identity. vLLM speaks OpenAI
routes. This process owns the pod's exposed port and translates — "a
production GPU runtime replaces the process, not the contract."

Identity is never fabricated: AIVO_MODEL_ID, AIVO_MODEL_VERSION and
AIVO_ARTIFACT_DIGEST are required at startup, and the digest an operator
pins here must be the digest of the exact snapshot vLLM serves (the same
value goes on the deployment binding).

Auth: Runpod's HTTP proxy is internet-reachable and the gateway adds no
auth header, so when AIVO_RUNTIME_TOKEN is set every route lives under
/t/<token>/… and everything else is 404. /ping stays open for Runpod's
own liveness probe. Privacy: log counts and latencies, never prompt or
completion text (same rule as infra/lora).

Stdlib-only on purpose — the pod's dependency surface is vLLM's; this
file must never add to it.
"""

from __future__ import annotations

import json
import logging
import os
import sys
import time
import urllib.error
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any

logging.basicConfig(level=logging.INFO, format="%(message)s")
logger = logging.getLogger("aivo-runpod-adapter")

# Mirrors ml/src/aivo_ml/runtime.py — the contract's limits, not new ones.
MAX_PROMPT_CHARS = 32_768
MAX_NEW_TOKENS_CEILING = 1024

VLLM_URL = os.environ.get("AIVO_VLLM_URL", "http://127.0.0.1:8001").rstrip("/")
PORT = int(os.environ.get("AIVO_ADAPTER_PORT", "8000"))


def _required(name: str) -> str:
    value = os.environ.get(name, "").strip()
    if not value or value.startswith("<set-me:"):
        logger.error(json.dumps({"event": "refusing-to-start", "missing": name}))
        sys.exit(2)
    return value


MODEL_ID = _required("AIVO_MODEL_ID")
MODEL_VERSION = _required("AIVO_MODEL_VERSION")
ARTIFACT_DIGEST = _required("AIVO_ARTIFACT_DIGEST")
VLLM_MODEL = _required("AIVO_VLLM_MODEL")
BUNDLE_DIGEST = os.environ.get("AIVO_BUNDLE_DIGEST") or None
TOKEN = os.environ.get("AIVO_RUNTIME_TOKEN", "").strip()
PREFIX = f"/t/{TOKEN}" if TOKEN else ""


def _identity() -> dict[str, Any]:
    return {
        "status": "ok",
        "modelId": MODEL_ID,
        "modelVersion": MODEL_VERSION,
        "artifactDigest": ARTIFACT_DIGEST,
        "bundleDigest": BUNDLE_DIGEST,
    }


def _vllm(path: str, payload: dict[str, Any] | None = None, timeout: float = 300.0) -> Any:
    request = urllib.request.Request(  # noqa: S310 — loopback vLLM only
        f"{VLLM_URL}{path}",
        data=None if payload is None else json.dumps(payload).encode("utf-8"),
        headers={"content-type": "application/json"},
        method="GET" if payload is None else "POST",
    )
    with urllib.request.urlopen(request, timeout=timeout) as response:  # noqa: S310 — loopback vLLM only
        body = response.read()
        return json.loads(body) if body else None


def generate(prompt: str, max_new_tokens: int, temperature: float) -> dict[str, Any]:
    if not isinstance(prompt, str) or not prompt:
        raise ValueError("prompt required")
    if len(prompt) > MAX_PROMPT_CHARS:
        raise ValueError(f"prompt exceeds {MAX_PROMPT_CHARS} characters")
    max_new_tokens = max(1, min(int(max_new_tokens), MAX_NEW_TOKENS_CEILING))
    started = time.monotonic()
    completion = _vllm(
        "/v1/chat/completions",
        {
            "model": VLLM_MODEL,
            "messages": [{"role": "user", "content": prompt}],
            "max_tokens": max_new_tokens,
            "temperature": float(temperature or 0.0),
        },
    )
    seconds = time.monotonic() - started
    usage = completion.get("usage") or {}
    return {
        "text": completion["choices"][0]["message"]["content"],
        "modelId": MODEL_ID,
        "modelVersion": MODEL_VERSION,
        "artifactDigest": ARTIFACT_DIGEST,
        "bundleDigest": BUNDLE_DIGEST,
        "usage": {
            "promptTokens": usage.get("prompt_tokens", 0),
            "completionTokens": usage.get("completion_tokens", 0),
            "latencySeconds": round(seconds, 4),
        },
    }


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *_args: Any) -> None:  # request lines carry the path secret
        pass

    def _reply(self, status: int, payload: dict[str, Any]) -> None:
        data = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("content-type", "application/json")
        self.send_header("content-length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def _route(self) -> str | None:
        """Strip the auth prefix; None = wrong/missing token (answer 404,
        indistinguishable from an unknown path — no oracle for probers)."""
        if not PREFIX:
            return self.path
        if self.path == PREFIX or self.path.startswith(PREFIX + "/"):
            return self.path[len(PREFIX) :] or "/"
        return None

    def do_GET(self) -> None:
        if self.path == "/ping":  # Runpod liveness probe — no identity, no auth
            self._reply(200, {"status": "ok"})
            return
        route = self._route()
        if route == "/healthz":
            try:
                _vllm("/health", timeout=5.0)
            except (urllib.error.URLError, OSError):
                self._reply(503, {"status": "unhealthy", "reason": "vllm-unreachable"})
                return
            self._reply(200, _identity())
        else:
            self._reply(404, {"error": "not_found"})

    def do_POST(self) -> None:
        route = self._route()
        # /generate is the runtime's native route; /invoke is the same handler
        # under the name the gateway posts to — exactly as ml runtime.py does.
        if route not in ("/generate", "/invoke"):
            self._reply(404, {"error": "not_found"})
            return
        started = time.monotonic()
        try:
            length = int(self.headers.get("content-length", 0))
            body = json.loads(self.rfile.read(length) or b"{}")
            result = generate(
                body.get("prompt", ""),
                body.get("maxNewTokens", 64),
                body.get("temperature", 0.0),
            )
            self._reply(200, result)
            logger.info(
                json.dumps(
                    {
                        "event": "generation",
                        "promptTokens": result["usage"]["promptTokens"],
                        "completionTokens": result["usage"]["completionTokens"],
                        "latencySeconds": result["usage"]["latencySeconds"],
                    }
                )
            )
        except ValueError as exc:
            self._reply(422, {"error": "invalid_request", "reason": str(exc)})
        except urllib.error.HTTPError as exc:
            self._reply(502, {"error": "backend_error", "reason": f"vllm-http-{exc.code}"})
            logger.info(json.dumps({"event": "backend-error", "status": exc.code}))
        except (urllib.error.URLError, OSError):
            self._reply(502, {"error": "backend_error", "reason": "vllm-unreachable"})
        except Exception as exc:  # the contract answers JSON, never a stack trace
            self._reply(500, {"error": "generation_failed", "reason": type(exc).__name__})
            logger.info(
                json.dumps(
                    {
                        "event": "generation-failed",
                        "reason": type(exc).__name__,
                        "latencySeconds": round(time.monotonic() - started, 4),
                    }
                )
            )


def main() -> int:
    server = ThreadingHTTPServer(("0.0.0.0", PORT), Handler)  # pod port, gated by PREFIX
    logger.info(
        json.dumps(
            {
                "event": "adapter-serving",
                **_identity(),
                "port": PORT,
                "authenticated": bool(TOKEN),
            }
        )
    )
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
