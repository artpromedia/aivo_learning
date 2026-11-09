"""RETIRED (C08/C09, 2026-09-22): the path-secret adapter lane.

``main()`` refuses to start (exit 2) — the ONE supported entrypoint is the
canonical signed image (docker/Dockerfile.ali-inference, ``python3 -m
supervisor``) whose ingress (ml/runtime/ingress.py) authenticates with the
``x-aivo-runtime-token`` header or mutual TLS, never a ``/t/<token>`` path.
The pure functions below stay importable ONLY so
ml/tests/test_dual_model_runtime.py can keep asserting redaction parity
with ml/runtime/adapter.py; see infra/runpod/serving/README.md.

Original description follows.

The model-serving gateway speaks ONE runtime contract
(ml/src/aivo_ml/runtime.py): POST /invoke {"prompt" | "messages",
"maxNewTokens"?, "temperature"?, "topP"?, "stop"?, "responseSchema"?,
"images"?, "runtimeOptions"?: {"thinking"}} → {"text", "modelId",
"modelVersion", "artifactDigest", "bundleDigest", "finishReason",
"reasoningRedacted", "thinkingMode", "usage"}, GET /healthz → identity.
vLLM speaks OpenAI routes. This process owns the pod's exposed port and
translates — "a production GPU runtime replaces the process, not the
contract."

ADR 0024 (dual-model pools): the pool's thinking modes, image ceiling and
output ceiling arrive as env (the SAME keys as the k8s runtime-bounds
ConfigMap, derived by ml/runtime/pool_profiles.py). A thinking mode the
pool does not allow is REFUSED (422), never silently downgraded. Private
reasoning (``reasoning_content``, ``<think>`` blocks) is DROPPED here
before any byte leaves the pod — a client, a log line or an analytics
record can never see it. The redaction rules mirror
ml/runtime/adapter.py (ml/tests/test_dual_model_runtime.py asserts the
two stay in parity).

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
import re
import sys
import time
import urllib.error
import urllib.request
from http.server import BaseHTTPRequestHandler
from typing import Any

logging.basicConfig(level=logging.INFO, format="%(message)s")
logger = logging.getLogger("aivo-runpod-adapter")

# Mirrors ml/src/aivo_ml/runtime.py — the contract's limits, not new ones.
# A pool raises them through the SAME env keys the k8s runtime-bounds
# ConfigMap carries (ml/runtime/pool_profiles.runtime_bounds_configmap).
MAX_PROMPT_CHARS = int(os.environ.get("AIVO_MAX_PROMPT_CHARS", "32768"))
MAX_NEW_TOKENS_CEILING = int(os.environ.get("AIVO_MAX_OUTPUT_TOKENS", "1024"))
#: Images are refused unless the pool is multimodal (AIVO_MAX_IMAGES > 0).
MAX_IMAGES = int(os.environ.get("AIVO_MAX_IMAGES", "0"))
MAX_IMAGE_BYTES = int(os.environ.get("AIVO_MAX_IMAGE_BYTES", str(4 * 1024 * 1024)))
#: ADR 0024 thinking modes (twin of ml/runtime/adapter.THINKING_MODES).
THINKING_MODES = ("non_thinking", "thinking")
ALLOWED_THINKING_MODES = tuple(
    m.strip() for m in os.environ.get("AIVO_THINKING_MODES", "non_thinking").split(",") if m.strip()
)
DEFAULT_THINKING_MODE = os.environ.get("AIVO_DEFAULT_THINKING_MODE", "non_thinking").strip()
#: Response keys a reasoning-capable runtime uses for private reasoning
#: (values never read; presence only sets the redaction flag).
REASONING_RESPONSE_KEYS = frozenset(
    {"reasoning_content", "reasoning", "thinking", "thought", "thoughts"}
)
IMAGE_DATA_URL_RE = re.compile(r"^data:image/(?:png|jpeg|webp);base64,([A-Za-z0-9+/=\s]+)$")
_THINK_BLOCK_RE = re.compile(r"<think>.*?</think>", re.DOTALL | re.IGNORECASE)
_THINK_OPEN_RE = re.compile(r"<think>.*\Z", re.DOTALL | re.IGNORECASE)
_THINK_STRAY_CLOSE_RE = re.compile(r"</think>", re.IGNORECASE)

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


def _refuse_start(reason: str, detail: str) -> None:
    logger.error(json.dumps({"event": "refusing-to-start", "reason": reason, "detail": detail}))
    sys.exit(2)


# ADR 0024: the pool's thinking posture is validated at boot, not per request.
if not ALLOWED_THINKING_MODES or any(m not in THINKING_MODES for m in ALLOWED_THINKING_MODES):
    _refuse_start("thinking-modes-invalid", ",".join(ALLOWED_THINKING_MODES))
if DEFAULT_THINKING_MODE not in ALLOWED_THINKING_MODES:
    _refuse_start("default-thinking-mode-not-allowed", DEFAULT_THINKING_MODE)
if MAX_NEW_TOKENS_CEILING < 1 or MAX_PROMPT_CHARS < 1 or MAX_IMAGES < 0 or MAX_IMAGE_BYTES < 1:
    _refuse_start("bounds-invalid", "AIVO_MAX_OUTPUT_TOKENS/AIVO_MAX_PROMPT_CHARS/AIVO_MAX_IMAGES")


def _identity() -> dict[str, Any]:
    return {
        "status": "ok",
        "modelId": MODEL_ID,
        "modelVersion": MODEL_VERSION,
        "artifactDigest": ARTIFACT_DIGEST,
        "bundleDigest": BUNDLE_DIGEST,
        # Capability facts (never secrets): what this pool will and will not do.
        "thinkingModes": list(ALLOWED_THINKING_MODES),
        "defaultThinkingMode": DEFAULT_THINKING_MODE,
        "maxImages": MAX_IMAGES,
        "maxOutputTokens": MAX_NEW_TOKENS_CEILING,
    }


def strip_private_reasoning(text: str) -> tuple[str, bool]:
    """Remove every private-reasoning artefact (mirror of ml/runtime/adapter)."""
    if not text:
        return "", False
    cleaned, terminated = _THINK_BLOCK_RE.subn("", text)
    cleaned, unterminated = _THINK_OPEN_RE.subn("", cleaned)
    cleaned, stray = _THINK_STRAY_CLOSE_RE.subn("", cleaned)
    redacted = (terminated + unterminated + stray) > 0
    return (cleaned.strip() if redacted else cleaned), redacted


def resolve_thinking_mode(body: dict[str, Any]) -> str:
    options = body.get("runtimeOptions")
    requested = options.get("thinking") if isinstance(options, dict) else None
    if requested is None:
        mode = DEFAULT_THINKING_MODE
    elif requested not in THINKING_MODES:
        raise ValueError(f"thinking-mode-unknown:{requested!r}")
    else:
        mode = str(requested)
    if mode not in ALLOWED_THINKING_MODES:
        raise ValueError(f"thinking-mode-not-allowed:{mode}")
    return mode


def _image_part(item: Any, index: int) -> dict[str, Any]:
    if isinstance(item, dict):
        data_url = item.get("dataUrl")
        if data_url is None and item.get("base64") and item.get("mimeType"):
            data_url = f"data:{item['mimeType']};base64,{item['base64']}"
    else:
        data_url = item
    if not isinstance(data_url, str):
        raise ValueError(f"image-not-inline:{index}")
    match = IMAGE_DATA_URL_RE.match(data_url.strip())
    if match is None:
        raise ValueError(f"image-type-or-reference-refused:{index}")
    payload = re.sub(r"\s+", "", match.group(1))
    decoded = (len(payload) * 3) // 4 - payload.count("=", -2)
    if decoded > MAX_IMAGE_BYTES:
        raise ValueError(f"image-too-large:{index}:{decoded}>{MAX_IMAGE_BYTES}")
    return {"type": "image_url", "image_url": {"url": data_url.strip()}}


def _chat_messages(body: dict[str, Any]) -> list[dict[str, Any]]:
    """The chat turns for vLLM: ``messages`` as given (or ``prompt`` as one
    user turn), with bounded inline images attached to the last user turn."""
    prompt = body.get("prompt")
    messages = body.get("messages")
    if messages is not None and not isinstance(messages, list):
        raise ValueError("messages must be a list")
    if not messages and not (isinstance(prompt, str) and prompt):
        raise ValueError("prompt or messages required")
    text_size = len(str(prompt or "")) + sum(
        len(str(m.get("content", ""))) for m in (messages or []) if isinstance(m, dict)
    )
    if text_size > MAX_PROMPT_CHARS:
        raise ValueError(f"input exceeds {MAX_PROMPT_CHARS} characters")
    images = body.get("images") or []
    if not isinstance(images, list):
        raise ValueError("images must be a list")
    if len(images) > MAX_IMAGES:
        raise ValueError(f"images exceed the pool limit of {MAX_IMAGES}")
    turns: list[dict[str, Any]] = (
        [dict(m) for m in messages if isinstance(m, dict)]
        if messages
        else [{"role": "user", "content": str(prompt)}]
    )
    if not images:
        return turns
    parts = [_image_part(item, i) for i, item in enumerate(images)]
    for message in reversed(turns):
        if message.get("role") == "user":
            content = message.get("content")
            if isinstance(content, list):
                message["content"] = [*content, *parts]
            else:
                message["content"] = [{"type": "text", "text": str(content or "")}, *parts]
            return turns
    raise ValueError("images-without-a-user-turn")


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


def build_completion_request(body: dict[str, Any]) -> tuple[dict[str, Any], str]:
    """(vLLM chat payload, thinking mode) for one contract request. Pure —
    every refusal is a ValueError before any runtime call."""
    messages = _chat_messages(body)
    requested = body.get("maxNewTokens", body.get("maxOutputTokens", 64))
    if isinstance(requested, bool) or not isinstance(requested, int):
        raise ValueError("maxNewTokens must be an integer")
    max_new_tokens = max(1, min(requested, MAX_NEW_TOKENS_CEILING))
    thinking = resolve_thinking_mode(body)
    payload: dict[str, Any] = {
        "model": VLLM_MODEL,
        "messages": messages,
        "max_tokens": max_new_tokens,
        "temperature": float(body.get("temperature") or 0.0),
        "stream": False,
    }
    if body.get("topP") is not None:
        payload["top_p"] = float(body["topP"])
    if body.get("stop"):
        payload["stop"] = body["stop"]
    if body.get("responseSchema"):
        payload["response_format"] = {
            "type": "json_schema",
            "json_schema": {"name": "aivo_response", "schema": body["responseSchema"]},
        }
    if ALLOWED_THINKING_MODES != ("non_thinking",):
        # A thinking-capable template: state the mode on EVERY call so the
        # template default can never silently switch the pool.
        payload["chat_template_kwargs"] = {"enable_thinking": thinking == "thinking"}
    return payload, thinking


def normalize_completion(
    completion: dict[str, Any], thinking: str, seconds: float
) -> dict[str, Any]:
    """The contract result: visible text only, identity, counts. Private
    reasoning is dropped structurally; only its presence is recorded."""
    choice = (completion.get("choices") or [{}])[0]
    message = choice.get("message") if isinstance(choice, dict) else None
    if not isinstance(message, dict):
        raise ValueError("runtime returned no message")
    reasoning_present = any(message.get(key) for key in REASONING_RESPONSE_KEYS)
    text, redacted = strip_private_reasoning(str(message.get("content") or ""))
    usage = completion.get("usage") or {}
    details = usage.get("completion_tokens_details") or {}
    reasoning_tokens = details.get("reasoning_tokens") if isinstance(details, dict) else 0
    return {
        "text": text,
        "modelId": MODEL_ID,
        "modelVersion": MODEL_VERSION,
        "artifactDigest": ARTIFACT_DIGEST,
        "bundleDigest": BUNDLE_DIGEST,
        "finishReason": choice.get("finish_reason"),
        "reasoningRedacted": bool(redacted or reasoning_present),
        "thinkingMode": thinking,
        "usage": {
            "promptTokens": usage.get("prompt_tokens", 0),
            "completionTokens": usage.get("completion_tokens", 0),
            "reasoningTokens": int(reasoning_tokens or 0),
            "latencySeconds": round(seconds, 4),
        },
    }


def generate(body: dict[str, Any]) -> dict[str, Any]:
    payload, thinking = build_completion_request(body)
    started = time.monotonic()
    completion = _vllm("/v1/chat/completions", payload)
    return normalize_completion(completion, thinking, time.monotonic() - started)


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
            if not isinstance(body, dict):
                raise ValueError("body must be a JSON object")
            result = generate(body)
            self._reply(200, result)
            logger.info(
                json.dumps(
                    {
                        "event": "generation",
                        "promptTokens": result["usage"]["promptTokens"],
                        "completionTokens": result["usage"]["completionTokens"],
                        "reasoningTokens": result["usage"]["reasoningTokens"],
                        "reasoningRedacted": result["reasoningRedacted"],
                        "thinkingMode": result["thinkingMode"],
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


RETIREMENT_NOTICE = (
    "infra/runpod/serving is retired; use the canonical image "
    "docker/Dockerfile.ali-inference (CMD: python3 -m supervisor --release-target "
    "/etc/aivo/release-target.json). See infra/runpod/serving/README.md"
)


def main() -> int:
    """Refuse to serve: the path-secret lane is retired (exit 2)."""
    logger.error(
        json.dumps(
            {
                "event": "refusing-to-start",
                "reason": "serving-lane-retired",
                "detail": RETIREMENT_NOTICE,
            }
        )
    )
    return 2


if __name__ == "__main__":
    raise SystemExit(main())
