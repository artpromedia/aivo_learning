"""
FastAPI observability middleware — Python equivalent of fastify-plugin.ts.

Vendored copy of packages/observability/src/fastapi-middleware.py because
this repo doesn't yet ship a published Python package for shared modules.
Keep in sync with the canonical file under packages/observability/.

Usage in a FastAPI main.py:
    from observability_middleware import add_observability
    add_observability(app, service_name="ai-svc")
"""

from __future__ import annotations

import json
import logging
import re
import time
import uuid
from collections import defaultdict
from collections.abc import Callable

from fastapi import FastAPI, Request, Response
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.types import ASGIApp

from .log_redaction import RedactingFilter, install_log_redaction

SENSITIVE_KEY_RE_PARTS = ["token", "key", "secret", "password", "credential", "auth"]

# CC-10: metric labels and request logs must never carry a stable
# identifier. The label is the MATCHED ROUTE TEMPLATE whenever the router
# matched one (``/api/ai/speech-buddy/sessions/:session_id/turn`` — a closed
# vocabulary by construction); only an unmatched path (404s, probes) falls
# back to ``normalize_path_label``, which replaces identifier-shaped
# segments (UUIDs, long hex, numeric, opaque tokens) by ``:id``. The opaque
# token branch requires a digit or an uppercase letter so hyphenated route
# words (``generate-discovery-chapter``, ``evaluation-evidence-summary``)
# are never mistaken for ids.
_ID_SEGMENT_RE = re.compile(
    r"^(?:[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}"
    r"|[0-9a-fA-F]{16,}"
    r"|\d+"
    r"|(?=[A-Za-z0-9_-]*[0-9A-Z])[A-Za-z0-9_-]{24,})$"
)
_ROUTE_PARAM_RE = re.compile(r"\{([A-Za-z_][A-Za-z0-9_]*)(?::[^}]*)?\}")


def normalize_path_label(path: str) -> str:
    """Collapse identifier-shaped segments so a path is a route template."""
    parts = path.split("/")
    return "/".join(":id" if part and _ID_SEGMENT_RE.match(part) else part for part in parts)


def route_label(request: Request) -> str:
    """The matched route's template (``{param}`` → ``:param``), or the
    normalized raw path when no route matched."""
    template = getattr(request.scope.get("route"), "path", None)
    if isinstance(template, str) and template:
        return _ROUTE_PARAM_RE.sub(lambda m: ":" + m.group(1), template)
    return normalize_path_label(request.url.path)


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
        # Belt and braces: the process-wide record hook (install_log_redaction)
        # already redacts at creation; the handler filter covers records
        # created before the hook was installed.
        handler.addFilter(RedactingFilter("aivo-log-redaction"))
        logger.addHandler(handler)
    logger.setLevel(logging.DEBUG)
    return logger


# ── Simple Prometheus counter/histogram ─────────────────────────────────────

_counters: dict[str, dict[str, float]] = defaultdict(lambda: defaultdict(float))
_histograms: dict[str, list[float]] = defaultdict(list)


def inc_counter(name: str, labels: dict[str, str] | None = None, value: float = 1.0) -> None:
    key = json.dumps(labels or {}, sort_keys=True)
    _counters[name][key] += value


def record_histogram(name: str, value: float, labels: dict[str, str] | None = None) -> None:
    key = json.dumps(labels or {}, sort_keys=True)
    _histograms[f"{name}|{key}"].append(value)


def export_metrics() -> str:
    lines: list[str] = []
    for name, label_map in _counters.items():
        lines.append(f"# TYPE {name} counter")
        for lj, val in label_map.items():
            lv = json.loads(lj)
            ls = ",".join(f'{k}="{v}"' for k, v in lv.items())
            lines.append(f"{name}{{{ls}}} {val}" if ls else f"{name} {val}")
    return "\n".join(lines)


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
        # Route template, never the raw path: a learner/session id in a URL
        # segment must not become a log field or a metric label (CC-10).
        path = route_label(request)
        method = request.method
        status = response.status_code

        self.logger.info(  # noqa: PLE1205 — JsonFormatter deliberately consumes the dict via record.args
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
    """Add structured request logging and /metrics endpoint to a FastAPI app.

    Also installs the process-wide log redaction hook (CC-10): every
    LogRecord created afterwards — any logger, any handler — has raw
    prompts/concepts/transcripts/payloads and stable learner/tenant/session
    identifiers replaced by digests and one-way pseudonyms.
    """
    install_log_redaction()
    app.add_middleware(ObservabilityMiddleware, service=service_name)

    @app.get("/metrics", include_in_schema=False)
    async def metrics_endpoint() -> Response:
        return Response(content=export_metrics(), media_type="text/plain; version=0.0.4")
