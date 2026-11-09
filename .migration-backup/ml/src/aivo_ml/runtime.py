"""Minimal model runtime (Phase 5 — what AIVO_MODEL_RUNTIME_<ID>_URL
points at).

Loads a VERIFIED export bundle (export.py refuses tampered bytes) and
serves greedy/temperature decoding over HTTP. Every response carries the
model identity and artifact digest, so version attribution survives all
the way to the caller — the gateway's provenance chain starts here.

Deliberately tiny and stdlib-only (plus torch): this is the runtime for
pipeline proofs, CPU smoke deployments and the E2E; a production GPU
runtime (vLLM et al.) replaces the process, not the contract. The
contract is: POST /generate {"prompt", "maxNewTokens"?, "temperature"?}
→ {"text", "modelId", "modelVersion", "artifactDigest", "bundleDigest",
"usage"} and GET /healthz → identity.
"""

from __future__ import annotations

import argparse
import json
import logging
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any

from aivo_ml.checkpoints import load_payload
from aivo_ml.export import ExportBundle, load_bundle
from aivo_ml.tokenizer.bpe import BpeTokenizer
from aivo_ml.training.config import ModelConfig
from aivo_ml.training.model import _torch, build_model

logger = logging.getLogger("aivo-ml.runtime")

MAX_PROMPT_CHARS = 32_768
MAX_NEW_TOKENS_CEILING = 1024


class ModelRuntime:
    """A loaded bundle that can decode."""

    def __init__(self, bundle: ExportBundle):
        self.bundle = bundle
        self.tokenizer = BpeTokenizer.load(bundle.root / "tokenizer.json")
        self.config = ModelConfig(**bundle.model_config)
        # The bundle manifest's artifactDigest (already verified by load_bundle)
        # is the digest the weights must carry; the shared loader re-verifies
        # it and deserializes weights-only (NEW-TORCH-LOAD-PICKLE).
        payload = load_payload(bundle.root / "model.pt", bundle.artifact_digest)
        self.model = build_model(self.config)
        self.model.load_state_dict(payload["model"])
        self.model.eval()
        self._lock = threading.Lock()

    @classmethod
    def from_bundle_dir(cls, bundle_dir: str | Path) -> ModelRuntime:
        return cls(load_bundle(bundle_dir))

    def generate(
        self,
        prompt: str,
        max_new_tokens: int = 64,
        temperature: float = 0.0,
    ) -> dict[str, Any]:
        """Decode. temperature 0 = greedy (deterministic)."""
        torch = _torch()
        if not isinstance(prompt, str) or not prompt:
            raise ValueError("prompt required")
        if len(prompt) > MAX_PROMPT_CHARS:
            raise ValueError(f"prompt exceeds {MAX_PROMPT_CHARS} characters")
        max_new_tokens = max(1, min(int(max_new_tokens), MAX_NEW_TOKENS_CEILING))
        eos = self.tokenizer.special_id("<|eos|>")
        ids = self.tokenizer.encode(prompt, add_bos=True)
        prompt_tokens = len(ids)
        started = time.monotonic()
        generated: list[int] = []
        with self._lock, torch.no_grad():
            for _ in range(max_new_tokens):
                window = ids[-self.config.max_seq_len :]
                tensor = torch.tensor([window], dtype=torch.long)
                logits = self.model(tensor)["logits"][0, -1]
                if temperature and temperature > 0:
                    probabilities = torch.softmax(logits / float(temperature), dim=-1)
                    next_id = int(torch.multinomial(probabilities, 1).item())
                else:
                    next_id = int(torch.argmax(logits).item())
                if next_id == eos:
                    break
                ids.append(next_id)
                generated.append(next_id)
        seconds = time.monotonic() - started
        return {
            "text": self.tokenizer.decode(generated),
            "modelId": self.bundle.model_id,
            "modelVersion": self.bundle.model_version,
            "artifactDigest": self.bundle.artifact_digest,
            "bundleDigest": self.bundle.bundle_digest,
            "usage": {
                "promptTokens": prompt_tokens,
                "completionTokens": len(generated),
                "latencySeconds": round(seconds, 4),
            },
        }

    def identity(self) -> dict[str, Any]:
        return {
            "status": "ok",
            "modelId": self.bundle.model_id,
            "modelVersion": self.bundle.model_version,
            "artifactDigest": self.bundle.artifact_digest,
            "bundleDigest": self.bundle.bundle_digest,
        }


def build_server(runtime: ModelRuntime, host: str = "127.0.0.1", port: int = 0):
    """An HTTP server over the runtime; returns it unstarted so tests and
    the CLI share the exact same wiring."""

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *_args: Any) -> None:
            pass

        def _reply(self, status: int, payload: dict[str, Any]) -> None:
            data = json.dumps(payload).encode("utf-8")
            self.send_response(status)
            self.send_header("content-type", "application/json")
            self.send_header("content-length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)

        def do_GET(self) -> None:
            if self.path == "/healthz":
                self._reply(200, runtime.identity())
            else:
                self._reply(404, {"error": "not_found"})

        def do_POST(self) -> None:
            # /generate is the runtime's native route; /invoke is the same
            # handler under the name the model-serving gateway posts to
            # (AIVO_MODEL_RUNTIME_<ID>_URL + "/invoke").
            if self.path not in ("/generate", "/invoke"):
                self._reply(404, {"error": "not_found"})
                return
            try:
                length = int(self.headers.get("content-length", 0))
                body = json.loads(self.rfile.read(length) or b"{}")
                result = runtime.generate(
                    body.get("prompt", ""),
                    max_new_tokens=body.get("maxNewTokens", 64),
                    temperature=body.get("temperature", 0.0),
                )
                self._reply(200, result)
            except ValueError as exc:
                self._reply(422, {"error": "invalid_request", "reason": str(exc)})
            except Exception as exc:
                logger.exception("generation failed")
                self._reply(500, {"error": "generation_failed", "reason": type(exc).__name__})

    return ThreadingHTTPServer((host, port), Handler)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        prog="aivo-ml-runtime",
        description="Serve a verified AIVO export bundle over HTTP.",
    )
    parser.add_argument("--bundle", required=True, help="export bundle directory")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8090)
    args = parser.parse_args(argv)

    logging.basicConfig(level=logging.INFO, format="%(message)s")
    runtime = ModelRuntime.from_bundle_dir(args.bundle)
    server = build_server(runtime, args.host, args.port)
    logger.info(
        json.dumps(
            {
                "event": "runtime-serving",
                **runtime.identity(),
                "address": f"{args.host}:{server.server_address[1]}",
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
