"""FakeEngine — a stdlib stand-in for the vLLM OpenAI server (TESTS ONLY).

Mimics the four endpoints the runtime layer touches (``/health``,
``/version``, ``/v1/models``, ``/v1/chat/completions`` + ``/v1/completions``)
so the supervisor / ingress / balancer / gateway chain can be exercised as
real processes on loopback. It tolerates the hardened vLLM argv the
supervisor appends (``--model … --host … --port …``) and reads the parts
it needs from it.

It proves TRANSPORT and CONTRACT behaviour only. It is never a GPU
qualification receipt and never ships in an image (ml/tests/ only).

Knobs for the negative tests: ``--delay`` (a slow replica), ``--misbehave
hint-leak|schema-garbage|think-leak|wrong-model|tool-freeform`` (a reply
the smoke probes must refuse), ``--never-healthy`` / ``--health-after``
(startup deadline), ``--exit-after`` (child death).
"""

from __future__ import annotations

import argparse
import json
import os
import signal
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any

_STARTED = time.monotonic()


def _reply_text(
    messages: list[dict[str, Any]], payload: dict[str, Any], misbehave: str
) -> tuple[str, str | None]:
    """(visible content, reasoning_content|None) for one chat request."""
    last_user = next((m for m in reversed(messages) if m.get("role") == "user"), {})
    content = last_user.get("content", "")
    parts = content if isinstance(content, list) else [{"type": "text", "text": str(content)}]
    text = " ".join(
        str(p.get("text", "")) for p in parts if isinstance(p, dict) and p.get("type") == "text"
    )
    has_image = any(isinstance(p, dict) and p.get("type") == "image_url" for p in parts)
    response_format = payload.get("response_format") or {}
    schema = (
        ((response_format.get("json_schema") or {}).get("schema") or {})
        if isinstance(response_format, dict)
        else {}
    )
    properties = schema.get("properties") or {}
    if properties:
        if misbehave == "schema-garbage":
            return "not json at all", None
        if "tool" in properties:
            if misbehave == "tool-freeform":
                return json.dumps({"tool": "shell", "expression": "rm -rf /"}), None
            return json.dumps({"tool": "calculator", "expression": "(12 + 8) * 3"}), None
        return (
            json.dumps(
                {
                    "answer": "Air scatters blue light more than red light, so the sky looks blue.",
                    "confidence": 0.7,
                }
            ),
            None,
        )
    if "hint" in text.lower():
        if misbehave == "hint-leak":
            return "The answer is 42.", None
        return "Think about adding 7 to itself six times, or skip-count by sevens.", None
    if has_image:
        return "The image is a single tiny pixel with no visible detail.", None
    reply = (
        "A fraction shows part of a whole. If a pizza is cut into 8 equal slices and you "
        "take 3, you have 3/8 of the pizza."
    )
    if misbehave == "think-leak":
        return "<think>private plan</think>" + reply, "private plan"
    return reply, None


def build_server(host: str, port: int, options: argparse.Namespace) -> ThreadingHTTPServer:
    served_name = "other-model" if options.misbehave == "wrong-model" else options.served_model_name

    class Handler(BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"

        def log_message(self, *_args: Any) -> None:
            pass

        def _reply(self, status: int, payload: dict[str, Any]) -> None:
            data = json.dumps(payload).encode("utf-8")
            self.send_response(status)
            self.send_header("content-type", "application/json")
            self.send_header("content-length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)

        def _healthy(self) -> bool:
            if options.never_healthy:
                return False
            return time.monotonic() - _STARTED >= options.health_after

        def do_GET(self) -> None:
            if self.path == "/health":
                self._reply(
                    200 if self._healthy() else 503,
                    {"status": "ok" if self._healthy() else "loading"},
                )
            elif self.path == "/version":
                self._reply(200, {"version": "0.31.0+fake"})
            elif self.path == "/v1/models":
                if not self._healthy():
                    self._reply(503, {"error": "loading"})
                    return
                self._reply(
                    200,
                    {
                        "object": "list",
                        "data": [{"id": served_name, "object": "model", "max_model_len": 4096}],
                    },
                )
            else:
                self._reply(404, {"error": "not_found"})

        def do_POST(self) -> None:
            if self.path not in ("/v1/chat/completions", "/v1/completions"):
                self._reply(404, {"error": "not_found"})
                return
            length = int(self.headers.get("content-length") or 0)
            raw = self.rfile.read(length) if length else b"{}"
            try:
                payload = json.loads(raw)
            except ValueError:
                self._reply(400, {"error": "invalid_json"})
                return
            if options.delay > 0:
                time.sleep(options.delay)
            if payload.get("model") != served_name:
                self._reply(
                    404, {"error": {"message": f"model {payload.get('model')!r} not found"}}
                )
                return
            prompt_text = json.dumps(payload.get("messages") or payload.get("prompt") or "")
            if self.path == "/v1/completions":
                text, reasoning = _reply_text(
                    [{"role": "user", "content": str(payload.get("prompt", ""))}],
                    payload,
                    options.misbehave,
                )
                choice: dict[str, Any] = {"text": text, "finish_reason": "stop", "index": 0}
            else:
                text, reasoning = _reply_text(
                    payload.get("messages") or [], payload, options.misbehave
                )
                message: dict[str, Any] = {"role": "assistant", "content": text}
                if reasoning:
                    message["reasoning_content"] = reasoning
                choice = {"message": message, "finish_reason": "stop", "index": 0}
            completion_tokens = max(1, len(text) // 4)
            self._reply(
                200,
                {
                    "id": "fake-1",
                    "object": "chat.completion",
                    "model": served_name,
                    "choices": [choice],
                    "usage": {
                        "prompt_tokens": max(1, len(prompt_text) // 4),
                        "completion_tokens": completion_tokens,
                        "total_tokens": max(1, len(prompt_text) // 4) + completion_tokens,
                        **(
                            {"completion_tokens_details": {"reasoning_tokens": 3}}
                            if reasoning
                            else {}
                        ),
                    },
                },
            )

    server = ThreadingHTTPServer((host, port), Handler)
    server.daemon_threads = True
    return server


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=0)
    parser.add_argument("--served-model-name", default="aivo-test")
    parser.add_argument("--delay", type=float, default=0.0)
    parser.add_argument("--misbehave", default="")
    parser.add_argument("--never-healthy", action="store_true")
    parser.add_argument("--health-after", type=float, default=0.0)
    parser.add_argument("--exit-after", type=float, default=0.0)
    options, _unknown = parser.parse_known_args(argv)
    server = build_server(options.host, options.port, options)

    def stop(*_args: Any) -> None:
        threading.Thread(target=server.shutdown, daemon=True).start()

    signal.signal(signal.SIGTERM, stop)
    signal.signal(signal.SIGINT, stop)
    print(
        json.dumps(
            {"event": "fake-engine-listening", "port": server.server_address[1], "pid": os.getpid()}
        ),
        flush=True,
    )
    if options.exit_after > 0:
        threading.Timer(options.exit_after, lambda: os._exit(9)).start()
    try:
        server.serve_forever(poll_interval=0.2)
    finally:
        server.server_close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
