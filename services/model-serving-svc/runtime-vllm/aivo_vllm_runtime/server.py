"""The vLLM serving app (EduCore production program, Phase 12).

Contract (SERVING_ARCHITECTURE.md):
- The runtime becomes READY only after (a) the bundle in --bundle-dir
  re-verifies (digests were already checked by the init container; the
  runtime re-checks so a mutated cache can never serve) and (b) model
  warmup completed. /ready is the verified-readiness probe.
- EVERY response carries the attribution stamp: modelId, modelVersion,
  artifactDigest, bundleDigest, deploymentId, runtimeImageDigest,
  servingMode, usage (real token counts from the engine), latencyMs.
- /drain stops admission for graceful rollout; in-flight requests finish.
- Errors are structured envelopes; the runtime never fabricates output.

Engine: vLLM AsyncLLMEngine, imported lazily. On a host without vllm/CUDA
the app can be constructed with an injected engine (the contract tests do
this with a fake) but `build_engine` itself fails closed — there is no
silent CPU fallback for the production runtime.
"""
from __future__ import annotations

import argparse
import json
import os
import time
import uuid
from pathlib import Path
from typing import Any, Protocol

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

from .verify import BundleVerificationError, verify_bundle_dir


class GenerationEngine(Protocol):
    """What the server needs from an engine — satisfied by the vLLM wrapper
    and by the contract-test fake."""

    async def generate(self, prompt: str, params: dict[str, Any]) -> dict[str, Any]:
        """Returns {"text": str, "promptTokens": int, "completionTokens": int}."""
        ...


class VllmEngine:
    """Thin wrapper over vLLM's AsyncLLMEngine. Requires CUDA + the vllm
    wheel; import and construction FAIL CLOSED anywhere else."""

    def __init__(self, bundle_dir: Path, precision: str, max_model_len: int | None) -> None:
        from vllm import AsyncEngineArgs, AsyncLLMEngine  # noqa: PLC0415 — GPU-only import

        dtype = {"bf16": "bfloat16", "fp16_grad_scaled": "float16", "fp32": "float32"}.get(
            precision, "bfloat16"
        )
        self._engine = AsyncLLMEngine.from_engine_args(
            AsyncEngineArgs(
                model=str(bundle_dir),
                dtype=dtype,
                max_model_len=max_model_len,
                trust_remote_code=False,  # non-negotiable (SECURITY_AND_PRIVACY.md)
                enable_prefix_caching=True,
            )
        )

    async def generate(self, prompt: str, params: dict[str, Any]) -> dict[str, Any]:
        from vllm import SamplingParams  # noqa: PLC0415

        sampling = SamplingParams(
            max_tokens=int(params.get("maxTokens", 512)),
            temperature=float(params.get("temperature", 0.0)),
            stop=params.get("stop"),
        )
        request_id = str(uuid.uuid4())
        final = None
        async for output in self._engine.generate(prompt, sampling, request_id):
            final = output
        assert final is not None
        completion = final.outputs[0]
        return {
            "text": completion.text,
            "promptTokens": len(final.prompt_token_ids),
            "completionTokens": len(completion.token_ids),
        }


def build_app(
    bundle_dir: Path,
    *,
    engine: GenerationEngine | None = None,
    deployment_id: str | None = None,
    runtime_image_digest: str | None = None,
    expected_artifact_digest: str | None = None,
    precision: str = "bf16",
    max_model_len: int | None = None,
    request_timeout_seconds: float = 60.0,
) -> FastAPI:
    """Construct the serving app. With engine=None a real VllmEngine is
    built (GPU hosts only); tests inject a fake engine and still exercise
    the full verification/attribution/drain contract."""

    app = FastAPI(title="aivo-vllm-runtime", docs_url=None, redoc_url=None)
    state: dict[str, Any] = {
        "ready": False,
        "draining": False,
        "manifest": None,
        "engine": engine,
        "inflight": 0,
        "served": 0,
        "errors": 0,
    }

    deployment_id = deployment_id or os.environ.get("AIVO_DEPLOYMENT_ID") or "unbound"
    runtime_image_digest = runtime_image_digest or os.environ.get("AIVO_RUNTIME_IMAGE_DIGEST")
    expected = expected_artifact_digest or os.environ.get("AIVO_ARTIFACT_DIGEST")

    @app.on_event("startup")
    async def startup() -> None:
        # Re-verify the cache: the init container verified it, but the
        # runtime must never trust a mutable volume across restarts.
        manifest = verify_bundle_dir(bundle_dir, expected_artifact_digest=expected)
        state["manifest"] = manifest
        if state["engine"] is None:
            state["engine"] = VllmEngine(bundle_dir, precision, max_model_len)
        # Warmup: one tiny deterministic generation so the first learner
        # request never pays graph/cache construction.
        await state["engine"].generate("warmup", {"maxTokens": 1, "temperature": 0.0})
        state["ready"] = True

    def _attribution() -> dict[str, Any]:
        manifest = state["manifest"] or {}
        stamp = {
            "modelId": manifest.get("modelId"),
            "modelVersion": manifest.get("modelVersion"),
            "artifactDigest": manifest.get("artifactDigest"),
            "bundleDigest": manifest.get("bundleDigest"),
            "deploymentId": deployment_id,
            "servingMode": "aivo_self_hosted",
        }
        # Absent is absent: the image digest is stamped only when the pod
        # was told its own immutable ref — never fabricated.
        if runtime_image_digest:
            stamp["runtimeImageDigest"] = runtime_image_digest
        return stamp

    @app.get("/healthz")
    async def healthz() -> dict[str, Any]:
        return {"status": "ok" if state["ready"] else "starting", "draining": state["draining"]}

    @app.get("/ready")
    async def ready() -> JSONResponse:
        if state["ready"] and not state["draining"]:
            return JSONResponse({"ready": True, **_attribution()})
        return JSONResponse(
            {"ready": False, "reason": "draining" if state["draining"] else "bundle-not-verified"},
            status_code=503,
        )

    @app.get("/drain")
    async def drain() -> dict[str, Any]:
        state["draining"] = True
        return {"draining": True, "inflight": state["inflight"]}

    @app.get("/metrics")
    async def metrics() -> JSONResponse:
        # Prometheus text format, hand-rolled to stay dependency-light.
        manifest = state["manifest"] or {}
        lines = [
            "# TYPE aivo_runtime_ready gauge",
            f"aivo_runtime_ready {1 if state['ready'] else 0}",
            "# TYPE aivo_runtime_inflight_requests gauge",
            f"aivo_runtime_inflight_requests {state['inflight']}",
            "# TYPE aivo_runtime_served_total counter",
            f"aivo_runtime_served_total {state['served']}",
            "# TYPE aivo_runtime_errors_total counter",
            f"aivo_runtime_errors_total {state['errors']}",
            '# TYPE aivo_runtime_info gauge',
            f'aivo_runtime_info{{artifact_digest="{manifest.get("artifactDigest", "")}",deployment_id="{deployment_id}"}} 1',
        ]
        return JSONResponse("\n".join(lines) + "\n", media_type="text/plain")

    @app.post("/invoke")
    @app.post("/generate")
    async def invoke(request: Request) -> JSONResponse:
        if state["draining"]:
            return JSONResponse(
                {"error": "draining", "reasonCodes": ["runtime-draining"]}, status_code=503
            )
        if not state["ready"]:
            return JSONResponse(
                {"error": "not_ready", "reasonCodes": ["bundle-not-verified"]}, status_code=503
            )
        try:
            body = await request.json()
        except json.JSONDecodeError:
            return JSONResponse({"error": "invalid_json"}, status_code=422)
        prompt = body.get("prompt")
        if not isinstance(prompt, str) or not prompt:
            return JSONResponse({"error": "prompt_required"}, status_code=422)

        started = time.monotonic()
        state["inflight"] += 1
        try:
            result = await state["engine"].generate(prompt, body)
        except Exception as exc:  # noqa: BLE001 — structured error, never fabricated output
            state["errors"] += 1
            return JSONResponse(
                {"error": "generation_failed", "reasonCodes": [type(exc).__name__]},
                status_code=502,
            )
        finally:
            state["inflight"] -= 1
        state["served"] += 1
        latency_ms = int((time.monotonic() - started) * 1000)
        return JSONResponse(
            {
                "output": result["text"],
                "usage": {
                    "promptTokens": result["promptTokens"],
                    "completionTokens": result["completionTokens"],
                },
                "latencyMs": latency_ms,
                **_attribution(),
            }
        )

    return app


def main(argv: list[str] | None = None) -> None:  # pragma: no cover - process entry
    parser = argparse.ArgumentParser(description="AIVO vLLM runtime")
    parser.add_argument("--bundle-dir", required=True)
    parser.add_argument("--port", type=int, default=8000)
    parser.add_argument("--max-model-len", type=int, default=None)
    args = parser.parse_args(argv)

    import uvicorn  # noqa: PLC0415

    app = build_app(
        Path(args.bundle_dir),
        precision=os.environ.get("AIVO_SERVING_PRECISION", "bf16"),
        max_model_len=args.max_model_len,
    )
    uvicorn.run(app, host="0.0.0.0", port=args.port)  # noqa: S104 — pod-internal listener


if __name__ == "__main__":  # pragma: no cover
    main()
