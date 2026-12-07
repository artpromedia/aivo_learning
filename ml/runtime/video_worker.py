"""Authenticated, offline async lesson-shot worker for a single Wan GPU."""

from __future__ import annotations

import argparse
import base64
import hashlib
import hmac
import json
import logging
import math
import os
import re
import subprocess
import threading
import time
import uuid
from collections import deque
from collections.abc import Callable
from contextlib import asynccontextmanager
from dataclasses import dataclass, field
from typing import TYPE_CHECKING, Any

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import Response
from prometheus_client import (
    CONTENT_TYPE_LATEST,
    CollectorRegistry,
    Counter,
    Gauge,
    Histogram,
    generate_latest,
)
from starlette.concurrency import run_in_threadpool

from aivo_ml.video_jobs import FPS, FRAMES, MODEL_ID, validate_request

if TYPE_CHECKING:
    from runtime import pool_profiles, video_backend
else:
    import pool_profiles
    import video_backend

logger = logging.getLogger("aivo-video-worker")
MAX_JOB_SECONDS = 300.0
MAX_QUEUE_CAPACITY = 8
DEFAULT_QUEUE_CAPACITY = 2
MAX_RETAINED_JOBS = 12
JOB_RESULT_TTL_SECONDS = 600.0
MAX_PROMPT_BYTES = 2000
MAX_REQUEST_BYTES = 4 * ((video_backend.MAX_KEYFRAME_BYTES + 2) // 3) + 8192
PNG_PREFIX = "data:image/png;base64,"
MP4_PREFIX = "data:video/mp4;base64,"
_OWNER = re.compile(r"[a-zA-Z0-9._-]{1,128}")
_JOB_ID = re.compile(r"[0-9a-f]{32}")
_PNG_SIGNATURE = b"\x89PNG\r\n\x1a\n"


class WorkerUnavailable(RuntimeError):
    """The worker has stopped accepting new jobs."""


class QueueFull(RuntimeError):
    """Every local waiting slot is occupied."""


class JobMetrics:
    def __init__(self) -> None:
        self.registry = CollectorRegistry()
        self.shots = Counter(
            "shots_total", "Video shot outcomes", ("outcome",), registry=self.registry
        )
        self.seconds = Histogram(
            "shot_seconds",
            "Video shot runtime in seconds",
            buckets=(1, 5, 15, 30, 60, 90, 120, 180, 240, 300),
            registry=self.registry,
        )
        self.queue_depth = Gauge(
            "queue_depth", "Video shots waiting for the GPU", registry=self.registry
        )
        self.gpu_peak = Gauge(
            "gpu_memory_peak_bytes",
            "Peak GPU bytes allocated for the most recent shot",
            registry=self.registry,
        )


@dataclass
class Job:
    job_id: str
    owner: str
    enqueued_at: float
    deadline_at: float
    request: dict[str, Any]
    keyframe: bytes | None
    status: str = "queued"
    artifact: dict[str, Any] | None = None
    timings: dict[str, int] = field(default_factory=dict)
    error: str | None = None
    completed_at: float | None = None

    def wire(self, snapshot: video_backend.VerifiedVideo) -> dict[str, Any]:
        return {
            "job_id": self.job_id,
            "status": self.status,
            "artifact": self.artifact,
            "timings_ms": dict(self.timings),
            "weights_digest": snapshot.weights_digest,
            "lora_digest": snapshot.lora_digest,
            "error": self.error,
        }


def _keyframe_bytes(reference: dict[str, str] | None) -> bytes | None:
    if reference is None:
        return None
    uri = reference["uri"]
    if not uri.startswith(PNG_PREFIX):
        raise ValueError("video_keyframe_not_inline_png")
    if len(uri) > MAX_REQUEST_BYTES:
        raise ValueError("video_keyframe_oversized")
    encoded = uri[len(PNG_PREFIX) :]
    raw = base64.b64decode(encoded, validate=True)
    if len(raw) > video_backend.MAX_KEYFRAME_BYTES or not raw.startswith(_PNG_SIGNATURE):
        raise ValueError("video_keyframe_invalid")
    if not hmac.compare_digest(hashlib.sha256(raw).hexdigest(), reference["sha256"]):
        raise ValueError("video_keyframe_digest_mismatch")
    return raw


class VideoWorker:
    def __init__(
        self,
        snapshot: video_backend.VerifiedVideo,
        render: Callable[[dict[str, Any], bytes | None, float], bytes],
        *,
        queue_capacity: int = DEFAULT_QUEUE_CAPACITY,
        gpu_peak: Callable[[], int] = lambda: 0,
    ) -> None:
        if not 1 <= queue_capacity <= MAX_QUEUE_CAPACITY:
            raise ValueError("video_queue_capacity_out_of_bounds")
        self.snapshot = snapshot
        self.render = render
        self.gpu_peak = gpu_peak
        self.queue_capacity = queue_capacity
        self.metrics = JobMetrics()
        self._jobs: dict[str, Job] = {}
        self._waiting: deque[Job] = deque()
        self._state = threading.Condition()
        self._thread: threading.Thread | None = None
        self._draining = False

    @property
    def live(self) -> bool:
        return self._thread is not None and self._thread.is_alive()

    @property
    def ready(self) -> bool:
        with self._state:
            return self.live and not self._draining

    def identity(self) -> dict[str, Any]:
        return {
            "modelId": MODEL_ID,
            "modelVersion": self.snapshot.model_version,
            "artifactDigest": self.snapshot.weights_digest,
            "loraDigest": self.snapshot.lora_digest,
            "variant": self.snapshot.variant,
            "pool": pool_profiles.VIDEO_POOL,
        }

    def start(self) -> None:
        with self._state:
            if self._thread is not None or self._draining:
                raise RuntimeError("video_worker_start_state_invalid")
            self._thread = threading.Thread(target=self._run, name="aivo-video-gpu", daemon=True)
            self._thread.start()

    def _prune(self, now: float) -> None:
        # Bound terminal state and the inline output bytes it retains. The
        # queue and the currently running shot are never evicted as capacity.
        for key, job in list(self._jobs.items()):
            if job.completed_at is not None and now - job.completed_at >= JOB_RESULT_TTL_SECONDS:
                del self._jobs[key]
        while len(self._jobs) >= MAX_RETAINED_JOBS:
            oldest = min(
                (job for job in self._jobs.values() if job.completed_at is not None),
                key=lambda job: job.completed_at or 0.0,
                default=None,
            )
            if oldest is None:
                break
            del self._jobs[oldest.job_id]

    def submit(self, owner: str, request: Any, deadline_seconds: float) -> dict[str, Any]:
        body = validate_request(request)
        if body["variant"] != self.snapshot.variant:
            raise ValueError("video_variant_not_bound_to_worker")
        if (
            max(len(body[name].encode()) for name in ("prompt", "negative_prompt"))
            > MAX_PROMPT_BYTES
        ):
            raise ValueError("video_prompt_oversized")
        keyframe = _keyframe_bytes(body["keyframe"])
        if not 0 < deadline_seconds <= MAX_JOB_SECONDS:
            raise ValueError("video_deadline_invalid")
        started = time.monotonic()
        with self._state:
            if self._draining or not self.live:
                raise WorkerUnavailable("video_worker_draining")
            if len(self._waiting) >= self.queue_capacity:
                self.metrics.shots.labels("queue_full").inc()
                raise QueueFull("video_queue_full")
            self._prune(started)
            job = Job(
                uuid.uuid4().hex,
                owner,
                started,
                started + deadline_seconds,
                {**body, "keyframe": None, "negative_prompt": video_backend.FIXED_NEGATIVE_PROMPT},
                keyframe,
            )
            self._jobs[job.job_id] = job
            self._waiting.append(job)
            self.metrics.queue_depth.set(len(self._waiting))
            self._state.notify()
            return job.wire(self.snapshot)

    def poll(self, owner: str, job_id: str) -> dict[str, Any] | None:
        with self._state:
            job = self._jobs.get(job_id)
            if job is None or not hmac.compare_digest(owner, job.owner):
                return None
            if job.completed_at is not None and (
                time.monotonic() - job.completed_at >= JOB_RESULT_TTL_SECONDS
            ):
                del self._jobs[job_id]
                return None
            return job.wire(self.snapshot)

    def _finish(self, job: Job, outcome: str, start: float | None = None) -> None:
        now = time.monotonic()
        job.status = "succeeded" if outcome == "succeeded" else "failed"
        job.error = None if outcome == "succeeded" else outcome
        job.completed_at = now
        job.timings["total"] = int((now - job.enqueued_at) * 1000)
        if start is not None:
            job.timings["inference"] = int((now - start) * 1000)
            self.metrics.seconds.observe(now - start)
            self.metrics.gpu_peak.set(self.gpu_peak())
        self.metrics.shots.labels(outcome).inc()
        job.keyframe = None
        job.request.clear()

    def begin_drain(self) -> None:
        """Reject new jobs and release queued shots, leaving the active shot to finish."""
        with self._state:
            self._draining = True
            while self._waiting:
                self._finish(self._waiting.popleft(), "video_worker_draining")
            self.metrics.queue_depth.set(0)
            self._state.notify_all()

    def close(self) -> None:
        self.begin_drain()
        if self._thread is not None:
            self._thread.join(timeout=MAX_JOB_SECONDS + 5)

    def _run(self) -> None:
        while True:
            with self._state:
                self._state.wait_for(lambda: self._draining or bool(self._waiting))
                if self._draining:
                    return
                job = self._waiting.popleft()
                self.metrics.queue_depth.set(len(self._waiting))
                start = time.monotonic()
                job.timings["queue"] = int((start - job.enqueued_at) * 1000)
                if start >= job.deadline_at:
                    self._finish(job, "video_deadline_exceeded")
                    continue
                job.status = "running"
            outcome = "succeeded"
            artifact: dict[str, Any] | None = None
            try:
                logger.info("video_job_running job_id=%s seed=%s", job.job_id, job.request["seed"])
                raw = self.render(job.request, job.keyframe, job.deadline_at)
                if time.monotonic() >= job.deadline_at:
                    raise TimeoutError("video_deadline_exceeded")
                if not 12 <= len(raw) <= video_backend.MAX_ARTIFACT_BYTES or raw[4:8] != b"ftyp":
                    raise ValueError("video_result_not_mp4")
                artifact = {
                    "uri": MP4_PREFIX + base64.b64encode(raw).decode("ascii"),
                    "sha256": hashlib.sha256(raw).hexdigest(),
                    "frames": FRAMES,
                    "fps": FPS,
                }
            except (TimeoutError, subprocess.TimeoutExpired):
                outcome = "video_deadline_exceeded"
            except Exception as exc:
                # No prompt, keyframe, traceback or model path goes in the
                # transport error or logs.
                logger.warning("video_job_failed job_id=%s kind=%s", job.job_id, type(exc).__name__)
                outcome = "video_inference_failed"
            with self._state:
                job.artifact = artifact
                self._finish(job, outcome, start)


def build_app(worker: VideoWorker, token: str) -> FastAPI:
    if len(token) < 32 or not token.isascii():
        raise ValueError("video_runtime_token_required")

    @asynccontextmanager
    async def lifespan(_app: FastAPI):
        worker.start()
        try:
            yield
        finally:
            await run_in_threadpool(worker.close)

    app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None, lifespan=lifespan)

    def authorize(request: Request) -> None:
        presented = request.headers.get("x-aivo-runtime-token", "")
        if not presented.isascii() or not hmac.compare_digest(presented, token):
            raise HTTPException(401, "unauthorized")

    def owner(request: Request) -> str:
        authorize(request)
        value = request.headers.get("x-aivo-video-owner", "")
        if _OWNER.fullmatch(value) is None:
            raise HTTPException(401, "video_workload_required")
        return value

    @app.get("/healthz")
    @app.get("/readyz")
    async def readiness(request: Request):
        authorize(request)
        if not worker.ready:
            raise HTTPException(503, "video_worker_not_ready")
        return {"status": "ok", "readiness": {"ready": True}, **worker.identity()}

    @app.get("/livez")
    async def liveness(request: Request):
        authorize(request)
        if not worker.live:
            raise HTTPException(503, "video_worker_not_live")
        return {"status": "ok"}

    @app.get("/metrics")
    async def metrics(request: Request):
        authorize(request)
        return Response(generate_latest(worker.metrics.registry), media_type=CONTENT_TYPE_LATEST)

    @app.post("/jobs", status_code=202)
    async def submit(request: Request, response: Response):
        workload = owner(request)
        response.headers["Cache-Control"] = "no-store"
        raw = bytearray()
        async for chunk in request.stream():
            if len(raw) + len(chunk) > MAX_REQUEST_BYTES:
                raise HTTPException(413, "video_request_too_large")
            raw.extend(chunk)
        try:
            deadline = float(request.headers.get("x-aivo-deadline-ms", "300000")) / 1000
            if not math.isfinite(deadline):
                raise ValueError("video_deadline_invalid")
            return await run_in_threadpool(
                lambda: worker.submit(workload, json.loads(raw), deadline)
            )
        except QueueFull as exc:
            raise HTTPException(429, "video_queue_full", headers={"Retry-After": "1"}) from exc
        except WorkerUnavailable as exc:
            raise HTTPException(503, "video_worker_draining") from exc
        except (ValueError, RecursionError, TypeError) as exc:
            raise HTTPException(422, "video_request_invalid") from exc

    @app.get("/jobs/{job_id}")
    async def poll(job_id: str, request: Request, response: Response):
        workload = owner(request)
        response.headers["Cache-Control"] = "no-store"
        result = worker.poll(workload, job_id) if _JOB_ID.fullmatch(job_id) else None
        if result is None:
            raise HTTPException(404, "video_job_unknown")
        return result

    return app


def main() -> int:
    import uvicorn

    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=int(os.environ.get("AIVO_VIDEO_PORT", "8092")))
    parser.add_argument("--self-check", action="store_true")
    parser.add_argument("--evaluation-only", action="store_true", help="Bind to loopback for DV8.")
    args = parser.parse_args()
    logging.basicConfig(level=logging.INFO)
    video_backend.disable_egress()
    try:
        base = video_backend.SnapshotPin.from_env(
            "AIVO_VIDEO_SNAPSHOT", digest_env="AIVO_VIDEO_ARTIFACT_DIGEST"
        )
        snapshot = video_backend.verify_video(
            os.environ.get("AIVO_VIDEO_VARIANT", "i2v-a14b"),
            os.environ.get("AIVO_VIDEO_MODEL_VERSION", ""),
            base,
            video_backend.SnapshotPin.from_env("AIVO_VIDEO_LORA_HIGH"),
            video_backend.SnapshotPin.from_env("AIVO_VIDEO_LORA_LOW"),
            evaluation_only=args.evaluation_only,
        )
        backend = video_backend.WanBackend(snapshot)
        backend.load()
        if args.self_check:
            print(json.dumps(video_backend.self_check(backend), sort_keys=True))
            return 0
        worker = VideoWorker(
            snapshot,
            backend.render,
            queue_capacity=int(os.environ.get("AIVO_VIDEO_QUEUE_CAPACITY", DEFAULT_QUEUE_CAPACITY)),
            gpu_peak=lambda: backend.peak_memory,
        )
        app = build_app(worker, os.environ.get("AIVO_VIDEO_RUNTIME_TOKEN", ""))
    except Exception as exc:
        logger.error("video_startup_failed kind=%s", type(exc).__name__)
        if args.self_check:
            reason = str(exc) if str(exc).startswith("video_") else "video_self_check_failed"
            print(
                json.dumps(
                    {
                        "status": "blocked" if reason == "video_gpu_required" else "failed",
                        "reason": reason,
                    },
                    sort_keys=True,
                )
            )
        return 1

    class DrainingServer(uvicorn.Server):
        def handle_exit(self, sig, frame):
            worker.begin_drain()
            super().handle_exit(sig, frame)

    host = "127.0.0.1" if args.evaluation_only else "0.0.0.0"
    DrainingServer(uvicorn.Config(app, host=host, port=args.port, access_log=False)).run()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
