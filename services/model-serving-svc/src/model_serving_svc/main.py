"""model-serving-svc — the authenticated internal model gateway (A8).

Charter: one gateway, isolated deployments, application code never calls
raw model runtimes. This service is the registry + routing half; runtimes
(vLLM/ONNX/triton) attach per model via AIVO_MODEL_RUNTIME_<MODEL>_URL.
Until a real deployment binding AND runtime exist for a model, every invoke
answers the truthful UnavailableStateEnvelope — no mock inference exists in
this codebase.
"""
from __future__ import annotations

import os

from fastapi import FastAPI

from model_serving_svc.routes import deployments, educore, invoke, model_program, readiness

app = FastAPI(
    title="AIVO Model Serving Gateway",
    version="1.0.0",
    description="The one authenticated internal gateway for self-hosted AIVO model inference. "
    "Serves only from registered, contract-validated deployment bindings; honest unavailable "
    "states otherwise.",
)

app.include_router(deployments.router, prefix="/api/model-serving", tags=["deployments"])
app.include_router(invoke.router, prefix="/api/model-serving", tags=["inference"])
app.include_router(readiness.router, prefix="/api/model-serving", tags=["readiness"])
app.include_router(model_program.router, prefix="/api/model-serving", tags=["model-program"])
app.include_router(educore.router, prefix="/api/model-serving", tags=["educore-production"])


@app.get("/api/model-serving/health")
def health() -> dict:
    from model_serving_svc.db import get_engine

    return {
        "status": "ok",
        "registryConfigured": get_engine() is not None,
        "killSwitch": [
            m.strip()
            for m in os.environ.get("AIVO_MODEL_KILL_SWITCH", "").split(",")
            if m.strip()
        ],
    }
