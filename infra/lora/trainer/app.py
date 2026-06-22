"""
AIVO per-student LoRA trainer (FastAPI).

Receives a learner's SFT dataset (chat-format NDJSON) from the AIVO web app's `triggerLoraTraining`
seam, fine-tunes a LoRA adapter on a small open base model, and exposes the adapter by id for the
serving layer (LoRAX/vLLM) to load.

Contract — matches apps/web/src/server/services/brain/personalization.ts:triggerLoraTraining:

  POST /train
    headers: content-type: application/x-ndjson
             x-tenant-id, x-learner-id
             authorization: Bearer <TRAINER_API_KEY>     (required when TRAINER_API_KEY is set)
    body:    JSONL, one example per line:
             {"messages":[{"role","content"}...], "reward": float, "metadata": {...}}
    -> 200 {"jobId": "...", "adapterId": "lora-{tenant}-{learner}"}

  GET /jobs/{jobId}   -> {"status": queued|running|succeeded|failed, "adapterId"?, "error"?, "examples"?}
  GET /adapters/{adapterId} -> {"exists": bool}
  GET /healthz        -> {"ok": true}

SCAFFOLD: the job store is in-process and training runs in a background thread. Swap for a real queue
+ object storage and one worker per GPU in production. Message contents are never logged (PII).
"""
from __future__ import annotations

import os
import re
import json
import uuid
import shutil
import tempfile
import threading
import logging
from dataclasses import dataclass, field, asdict
from typing import Optional

from fastapi import FastAPI, Request, Header, HTTPException
from fastapi.responses import JSONResponse

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
log = logging.getLogger("aivo.lora.trainer")

TRAINER_API_KEY = os.environ.get("TRAINER_API_KEY", "")
ADAPTER_DIR = os.environ.get("ADAPTER_DIR", "/adapters")
BASE_MODEL = os.environ.get("LORA_BASE_MODEL", "meta-llama/Llama-3.2-1B-Instruct")
MIN_EXAMPLES = int(os.environ.get("LORA_MIN_TRAIN_EXAMPLES", "32"))

app = FastAPI(title="AIVO per-student LoRA trainer")


@dataclass
class Job:
    job_id: str
    adapter_id: str
    status: str = "queued"  # queued | running | succeeded | failed
    examples: int = 0
    error: str = ""


JOBS: dict[str, Job] = {}
_LOCK = threading.Lock()


def _auth(authorization: Optional[str]) -> None:
    if not TRAINER_API_KEY:
        return  # auth disabled (dev only) — set TRAINER_API_KEY in any shared environment
    if authorization != f"Bearer {TRAINER_API_KEY}":
        raise HTTPException(status_code=401, detail="unauthorized")


def adapter_id_for(tenant: str, learner: str) -> str:
    """Stable, filesystem-safe, tenant-namespaced adapter id (also the serving model name)."""
    safe = lambda x: re.sub(r"[^a-zA-Z0-9_-]", "-", x).strip("-").lower()  # noqa: E731
    return f"lora-{safe(tenant)}-{safe(learner)}"


def _run_job(job_id: str, dataset_path: str) -> None:
    job = JOBS[job_id]
    with _LOCK:
        job.status = "running"
    try:
        from train import run_training  # heavy imports deferred to the worker

        out_dir = os.path.join(ADAPTER_DIR, job.adapter_id)
        n = run_training(dataset_path=dataset_path, base_model=BASE_MODEL, output_dir=out_dir)
        with _LOCK:
            job.examples = n
            job.status = "succeeded"
        log.info("job %s succeeded: adapter=%s examples=%d", job_id, job.adapter_id, n)
    except Exception as exc:  # noqa: BLE001 — surface the failure to the caller, not the dataset
        with _LOCK:
            job.status = "failed"
            job.error = type(exc).__name__
        log.exception("job %s failed", job_id)
    finally:
        try:
            os.remove(dataset_path)  # dataset is PII — do not retain past the job
        except OSError:
            pass


@app.get("/healthz")
def healthz() -> dict:
    return {"ok": True, "baseModel": BASE_MODEL}


@app.get("/adapters/{adapter_id}")
def adapter_exists(adapter_id: str) -> dict:
    path = os.path.join(ADAPTER_DIR, adapter_id, "adapter_config.json")
    return {"exists": os.path.exists(path), "adapterId": adapter_id}


@app.delete("/adapters/{adapter_id}")
def adapter_delete(adapter_id: str, authorization: Optional[str] = Header(default=None)) -> dict:
    """FERPA right-to-erasure for adapter weights — called by the web app's purgeAdapter on erasure."""
    _auth(authorization)
    path = os.path.join(ADAPTER_DIR, adapter_id)
    existed = os.path.isdir(path)
    if existed:
        shutil.rmtree(path, ignore_errors=True)
    log.info("adapter delete %s existed=%s", adapter_id, existed)
    return {"deleted": existed, "adapterId": adapter_id}


@app.get("/jobs/{job_id}")
def job_status(job_id: str) -> JSONResponse:
    job = JOBS.get(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="job not found")
    return JSONResponse(asdict(job))


@app.post("/train")
async def train(
    request: Request,
    x_tenant_id: str = Header(default=""),
    x_learner_id: str = Header(default=""),
    authorization: Optional[str] = Header(default=None),
) -> JSONResponse:
    _auth(authorization)
    if not x_tenant_id or not x_learner_id:
        raise HTTPException(status_code=400, detail="x-tenant-id and x-learner-id required")

    raw = (await request.body()).decode("utf-8", errors="replace")
    examples = []
    for line in raw.splitlines():
        line = line.strip()
        if not line:
            continue
        try:
            obj = json.loads(line)
        except json.JSONDecodeError:
            raise HTTPException(status_code=422, detail="invalid NDJSON line")
        if isinstance(obj.get("messages"), list) and obj["messages"]:
            examples.append(obj)
    if len(examples) < MIN_EXAMPLES:
        raise HTTPException(status_code=422, detail=f"need >= {MIN_EXAMPLES} examples, got {len(examples)}")

    adapter_id = adapter_id_for(x_tenant_id, x_learner_id)
    job_id = uuid.uuid4().hex

    fd, path = tempfile.mkstemp(prefix="aivo-lora-", suffix=".jsonl")
    with os.fdopen(fd, "w", encoding="utf-8") as f:
        for ex in examples:
            f.write(json.dumps(ex) + "\n")

    JOBS[job_id] = Job(job_id=job_id, adapter_id=adapter_id, examples=len(examples))
    threading.Thread(target=_run_job, args=(job_id, path), daemon=True).start()
    log.info("queued job %s adapter=%s examples=%d", job_id, adapter_id, len(examples))  # no contents
    return JSONResponse({"jobId": job_id, "adapterId": adapter_id})


if __name__ == "__main__":
    import uvicorn

    os.makedirs(ADAPTER_DIR, exist_ok=True)
    uvicorn.run(app, host="0.0.0.0", port=int(os.environ.get("PORT", "8081")))
