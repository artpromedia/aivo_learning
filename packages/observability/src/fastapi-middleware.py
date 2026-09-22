"""
FastAPI observability middleware — Python equivalent of fastify-plugin.ts.

Canonical shared FastAPI observability middleware. Python services without
a published package vendor this file (e.g. services/brain-svc/src/brain_svc/
_observability.py) — keep vendored copies byte-synced with this one.

Usage in a FastAPI main.py:
    from observability_middleware import add_observability
    add_observability(app, service_name="my-svc")
"""

from __future__ import annotations

import json
import logging
import time
import uuid
from collections import defaultdict
from collections.abc import Callable

from fastapi import FastAPI, Request, Response
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.types import ASGIApp

SENSITIVE_KEY_RE_PARTS = ["token", "key", "secret", "password", "credential", "auth"]


def _sanitize(data: object, depth: int = 0) -> object:
    if depth > 10 or not isinstance(data, (dict, list)):
        return data
    if isinstance(data, list):
        return [_sanitize(v, depth + 1) for v in data]
    return {
        k: "[REDACTED]"
        if any(p in k.lower() for p in SENSITIVE_KEY_RE_PARTS)
        else _sanitize(v, depth + 1)
        for k, v in data.items()
    }


class JsonFormatter(logging.Formatter):
    def __init__(self, service: str) -> None:
        super().__init__()
        self.service = service

    def format(self, record: logging.LogRecord) -> str:
        payload: dict = {
            "level": record.levelname.lower(),
            "service": self.service,
            "timestamp": self.formatTime(record, "%Y-%m-%dT%H:%M:%S.%fZ"),
            "message": record.getMessage(),
        }
        if isinstance(record.args, dict):
            sanitized = _sanitize(record.args)
            if isinstance(sanitized, dict):
                payload.update(sanitized)
        return json.dumps(payload)


def create_json_logger(service: str) -> logging.Logger:
    logger = logging.getLogger(service)
    if not logger.handlers:
        handler = logging.StreamHandler()
        handler.setFormatter(JsonFormatter(service))
        logger.addHandler(handler)
    logger.setLevel(logging.DEBUG)
    return logger


# ── Simple Prometheus counter/histogram ─────────────────────────────────────

_counters: dict[str, dict[str, float]] = defaultdict(lambda: defaultdict(float))
_histograms: dict[str, list[float]] = defaultdict(list)

# Prometheus-conventional latency buckets (seconds); mirrors the default
# bucket list in packages/observability/src/index.ts so cross-service latency
# panels line up.
HISTOGRAM_BUCKETS: tuple[float, ...] = (0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10)


def inc_counter(name: str, labels: dict[str, str] | None = None, value: float = 1.0) -> None:
    key = json.dumps(labels or {}, sort_keys=True)
    _counters[name][key] += value


def record_histogram(name: str, value: float, labels: dict[str, str] | None = None) -> None:
    key = json.dumps(labels or {}, sort_keys=True)
    _histograms[f"{name}|{key}"].append(value)


def _histogram_lines(name: str, labels_json: str, values: list[float]) -> list[str]:
    """Prometheus exposition lines for one labeled histogram series.

    Buckets are computed from the recorded raw observations at export time —
    cumulative le buckets, +Inf, _sum and _count, matching the shape the TS
    fastify plugin exports.
    """
    lv = json.loads(labels_json)
    base = ",".join(f'{k}="{v}"' for k, v in lv.items())
    lines: list[str] = []
    for bucket in HISTOGRAM_BUCKETS:
        count = sum(1 for v in values if v <= bucket)
        label = f'{base},le="{bucket}"' if base else f'le="{bucket}"'
        lines.append(f"{name}_bucket{{{label}}} {count}")
    inf_label = f'{base},le="+Inf"' if base else 'le="+Inf"'
    lines.append(f"{name}_bucket{{{inf_label}}} {len(values)}")
    suffix = f"{{{base}}}" if base else ""
    lines.append(f"{name}_sum{suffix} {sum(values)}")
    lines.append(f"{name}_count{suffix} {len(values)}")
    return lines


def export_metrics() -> str:
    lines: list[str] = []
    for name, label_map in _counters.items():
        lines.append(f"# TYPE {name} counter")
        for lj, val in label_map.items():
            lv = json.loads(lj)
            ls = ",".join(f'{k}="{v}"' for k, v in lv.items())
            lines.append(f"{name}{{{ls}}} {val}" if ls else f"{name} {val}")
    typed: set[str] = set()
    for key, values in _histograms.items():
        name, _, labels_json = key.partition("|")
        if name not in typed:
            lines.append(f"# TYPE {name} histogram")
            typed.add(name)
        lines.extend(_histogram_lines(name, labels_json or "{}", values))
    return "\n".join(lines)


def reset_metrics_for_test() -> None:
    """Clear all metric state (tests only — mirrors TS _resetMetrics)."""
    _counters.clear()
    _histograms.clear()


# ── Middleware ───────────────────────────────────────────────────────────────


class ObservabilityMiddleware(BaseHTTPMiddleware):
    def __init__(self, app: ASGIApp, service: str) -> None:
        super().__init__(app)
        self.logger = create_json_logger(service)
        self.service = service

    async def dispatch(self, request: Request, call_next: Callable) -> Response:
        request_id = request.headers.get("x-request-id") or str(uuid.uuid4())
        start = time.monotonic()

        response = await call_next(request)

        duration_ms = round((time.monotonic() - start) * 1000, 2)
        path = request.url.path
        method = request.method
        status = response.status_code

        self.logger.info(  # noqa: PLE1205 — dict arg is JsonFormatter's structured-log contract (record.args), not printf formatting; vendored from packages/observability
            "http_request",
            {
                "method": method,
                "path": path,
                "status_code": status,
                "duration_ms": duration_ms,
                "request_id": request_id,
            },
        )
        inc_counter("http_requests_total", {"method": method, "path": path, "status": str(status)})
        record_histogram(
            "http_request_duration_seconds", duration_ms / 1000, {"method": method, "path": path}
        )

        response.headers["x-request-id"] = request_id
        return response


def add_observability(app: FastAPI, service_name: str) -> None:
    """Add structured request logging and /metrics endpoint to a FastAPI app."""
    app.add_middleware(ObservabilityMiddleware, service=service_name)

    @app.get("/metrics", include_in_schema=False)
    async def metrics_endpoint() -> Response:
        return Response(content=export_metrics(), media_type="text/plain; version=0.0.4")
