"""AIVO runtime proxy — the ONLY ingress of a model-serving pod.

Every inference pod (infra/k8s/model-serving/inference-replicas.yaml and
dual-model-pools.yaml) runs vLLM bound to LOOPBACK and this sidecar as the
sole exposed container (port 9090). The container contract is exactly what
the manifests declare:

  * forwards ONLY the approved upstream paths (``AIVO_ALLOWED_PATHS``,
    default ``/invoke,/healthz``) to ``AIVO_UPSTREAM`` — the Aivo INGRESS on
    loopback (http://127.0.0.1:8080, ``ml/runtime/ingress.py``) — any other
    path is 404, never a transparent proxy. C09: the raw vLLM routes
    (``/v1/*``) are refused at start unless ``AIVO_PROXY_ALLOW_RAW_PATHS=1``,
    and that opt-in is itself refused in the production posture
    (``AIVO_PROXY_POSTURE`` defaults to ``production``); a raw completion
    route was never a gateway contract and is now never a pod ingress;
  * forwards the hop headers the C09 contract names — the caller's
    ``x-aivo-runtime-token`` (or ``AIVO_UPSTREAM_TOKEN`` when the caller sent
    none: the mTLS proxy is the pod's declared auth boundary),
    ``x-aivo-request-id`` and ``x-aivo-deadline-ms``;
  * bounded admission: ``AIVO_MAX_CONCURRENCY`` in-flight forwards, a
    bounded wait queue of ``AIVO_MAX_QUEUE_DEPTH``, a queue-wait ceiling —
    beyond either bound the answer is an honest 503 + Retry-After, never
    an unbounded pile-up;
  * ``/health`` (readiness: the ingress ``/healthz`` answers 200 — its
    identity verified, live probes passed — AND not draining; with a raw
    allowlist it is the legacy engine ``/health``), ``/live`` (process
    liveness), ``/metrics`` (Prometheus text, bounded label set) — served
    locally, never forwarded;
  * drain awareness: the vLLM container's preStop touches
    ``/var/run/aivo/draining`` (the shared ``run`` volume); from that
    moment readiness and new work answer 503 while accepted forwards
    finish;
  * optional mTLS termination: when ``AIVO_TLS_CERT_FILE`` /
    ``AIVO_TLS_KEY_FILE`` / ``AIVO_TLS_CLIENT_CA_FILE`` are ALL set the
    listener requires a verified client certificate; a PARTIAL TLS
    configuration refuses to start (fail closed) rather than serving
    plaintext while claiming otherwise;
  * privacy: log lines carry method, path, status, latency and counts —
    never a request or response body (same rule as infra/runpod/serving).

Stdlib-only on purpose — the sidecar's dependency surface is the Python
image's; this file must never add to it. The guardrail re-measure layer
the 2026-09-19 security verdict names (pii_leakage / curriculum_grounding
through this proxy) plugs in HERE when it is built — it does not exist
yet and nothing in this file pretends it does.
"""

from __future__ import annotations

import json
import logging
import os
import ssl
import sys
import threading
import time
import urllib.error
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

logging.basicConfig(level=logging.INFO, format="%(message)s")
logger = logging.getLogger("aivo-runtime-proxy")

#: The ingress on loopback (C09). ``8000`` is the raw engine and is no longer
#: a default upstream anywhere.
DEFAULT_UPSTREAM = "http://127.0.0.1:8080"
DEFAULT_ALLOWED_PATHS = "/invoke,/healthz"
#: Raw engine routes: never a pod ingress in production posture.
RAW_PATH_PREFIXES = ("/v1/",)
UPSTREAM = os.environ.get("AIVO_UPSTREAM", DEFAULT_UPSTREAM).rstrip("/")
ALLOWED_PATHS = tuple(
    p.strip()
    for p in os.environ.get("AIVO_ALLOWED_PATHS", DEFAULT_ALLOWED_PATHS).split(",")
    if p.strip()
)
#: Sent on the proxy's own health probe of the ingress and injected on a
#: forward when the caller presented no token (name from the pod Secret).
UPSTREAM_TOKEN = os.environ.get("AIVO_UPSTREAM_TOKEN", "").strip()
PORT = int(os.environ.get("AIVO_PROXY_PORT", "9090"))
MAX_CONCURRENCY = int(os.environ.get("AIVO_MAX_CONCURRENCY", "32"))
MAX_QUEUE_DEPTH = int(os.environ.get("AIVO_MAX_QUEUE_DEPTH", "64"))
MAX_QUEUE_WAIT_SECONDS = float(os.environ.get("AIVO_MAX_QUEUE_WAIT_SECONDS", "30"))
#: Backstop only — the gateway's admission bounds are the first line.
MAX_BODY_BYTES = int(os.environ.get("AIVO_MAX_BODY_BYTES", str(32 * 1024 * 1024)))
UPSTREAM_TIMEOUT_SECONDS = float(os.environ.get("AIVO_UPSTREAM_TIMEOUT_SECONDS", "300"))
DRAINING_FILE = os.environ.get("AIVO_DRAINING_FILE", "/var/run/aivo/draining")

_TLS_ENV = ("AIVO_TLS_CERT_FILE", "AIVO_TLS_KEY_FILE", "AIVO_TLS_CLIENT_CA_FILE")

#: Request headers forwarded upstream; everything else (cluster identity
#: headers, cookies) stops here. The runtime token is the C09 hop
#: credential the ingress verifies; the request id and deadline are the
#: correlation / budget the ingress honours.
_FORWARD_HEADERS = (
    "content-type",
    "accept",
    "x-aivo-runtime-token",
    "x-aivo-request-id",
    "x-aivo-deadline-ms",
)
_TRUTHY = ("1", "true", "yes", "on")


def _is_raw_path(path: str) -> bool:
    return any(path.startswith(prefix) for prefix in RAW_PATH_PREFIXES)


def config_issues(env: dict[str, str] | None = None) -> list[str]:
    """Every reason this configuration must not serve (issue-list
    convention). Checked before the socket opens."""
    e = os.environ if env is None else env
    issues: list[str] = []
    upstream = e.get("AIVO_UPSTREAM", DEFAULT_UPSTREAM)
    if not upstream.startswith(("http://127.0.0.1", "http://localhost", "https://127.0.0.1")):
        issues.append(f"upstream-not-loopback:{upstream}")
    allowed = [p.strip() for p in e.get("AIVO_ALLOWED_PATHS", DEFAULT_ALLOWED_PATHS).split(",")]
    if not any(allowed):
        issues.append("no-allowed-paths")
    raw_opt_in = e.get("AIVO_PROXY_ALLOW_RAW_PATHS", "").strip().lower() in _TRUTHY
    posture = e.get("AIVO_PROXY_POSTURE", "production").strip().lower() or "production"
    for p in allowed:
        if p and not p.startswith("/"):
            issues.append(f"allowed-path-not-absolute:{p}")
        elif p and _is_raw_path(p):
            # C09: the raw engine routes are never a pod ingress. The opt-in
            # exists for a lab posture only and is refused in production.
            if not raw_opt_in:
                issues.append(
                    f"raw-runtime-path-allowed:{p}: set AIVO_ALLOWED_PATHS=/invoke,/healthz"
                )
            elif posture == "production":
                issues.append(f"raw-runtime-path-opt-in-refused-in-production:{p}")
    for name in ("AIVO_MAX_CONCURRENCY", "AIVO_MAX_QUEUE_DEPTH"):
        raw = e.get(name, "1")
        if not raw.isdigit() or int(raw) < 1:
            issues.append(f"bound-not-positive:{name}={raw}")
    tls_set = [name for name in _TLS_ENV if e.get(name)]
    if tls_set and len(tls_set) != len(_TLS_ENV):
        missing = sorted(set(_TLS_ENV) - set(tls_set))
        issues.append("tls-partial-config:missing:" + ",".join(missing))
    return issues


class _Metrics:
    """Prometheus text exposition with a CLOSED label set."""

    def __init__(self) -> None:
        self.lock = threading.Lock()
        self.requests_total: dict[str, int] = {}  # by outcome
        self.inflight = 0
        self.queued = 0

    def count(self, outcome: str) -> None:
        with self.lock:
            self.requests_total[outcome] = self.requests_total.get(outcome, 0) + 1

    def render(self) -> str:
        with self.lock:
            lines = [
                "# TYPE aivo_runtime_proxy_requests_total counter",
                *(
                    f'aivo_runtime_proxy_requests_total{{outcome="{o}"}} {n}'
                    for o, n in sorted(self.requests_total.items())
                ),
                "# TYPE aivo_runtime_proxy_inflight gauge",
                f"aivo_runtime_proxy_inflight {self.inflight}",
                "# TYPE aivo_runtime_proxy_queued gauge",
                f"aivo_runtime_proxy_queued {self.queued}",
                "# TYPE aivo_runtime_proxy_draining gauge",
                f"aivo_runtime_proxy_draining {int(_draining())}",
            ]
        return "\n".join(lines) + "\n"


METRICS = _Metrics()
_CONCURRENCY = threading.BoundedSemaphore(MAX_CONCURRENCY)
_QUEUE_SLOTS = threading.BoundedSemaphore(MAX_QUEUE_DEPTH)


def _draining() -> bool:
    return os.path.exists(DRAINING_FILE)


#: The ingress health path when the ingress contract is allowlisted; the
#: legacy engine ``/health`` only for a (lab-only) raw allowlist.
UPSTREAM_HEALTH_PATH = "/healthz" if "/healthz" in ALLOWED_PATHS else "/health"


def _upstream_healthy() -> bool:
    """The ingress ``/healthz`` is 200 ONLY when its identity is verified
    and the live probes passed — the proxy inherits exactly that verdict."""
    try:
        headers = {"x-aivo-runtime-token": UPSTREAM_TOKEN} if UPSTREAM_TOKEN else {}
        req = urllib.request.Request(  # noqa: S310 — loopback ingress only
            f"{UPSTREAM}{UPSTREAM_HEALTH_PATH}", method="GET", headers=headers
        )
        with urllib.request.urlopen(req, timeout=5) as res:  # noqa: S310 — loopback ingress only
            return 200 <= res.status < 300
    except (urllib.error.URLError, OSError, ValueError):
        return False


class Handler(BaseHTTPRequestHandler):
    server_version = "aivo-runtime-proxy"
    protocol_version = "HTTP/1.1"

    # ── local endpoints (never forwarded) ─────────────────────────────

    def do_GET(self) -> None:
        if self.path == "/live":
            self._respond(200, b"live\n", "text/plain")
        elif self.path == "/health":
            if _draining():
                self._respond(503, b"draining\n", "text/plain")
            elif _upstream_healthy():
                self._respond(200, b"ok\n", "text/plain")
            else:
                self._respond(503, b"upstream-unavailable\n", "text/plain")
        elif self.path == "/metrics":
            self._respond(200, METRICS.render().encode(), "text/plain; version=0.0.4")
        elif self._path_allowed():
            self._forward(body=None)
        else:
            METRICS.count("refused_path")
            self._respond(404, b'{"error": "path-not-allowed"}\n', "application/json")

    def do_POST(self) -> None:
        if not self._path_allowed():
            METRICS.count("refused_path")
            self._respond(404, b'{"error": "path-not-allowed"}\n', "application/json")
            return
        if _draining():
            METRICS.count("refused_draining")
            self._respond(503, b'{"error": "draining"}\n', "application/json", retry_after=30)
            return
        length = int(self.headers.get("Content-Length") or 0)
        if length <= 0 or length > MAX_BODY_BYTES:
            METRICS.count("refused_body_size")
            self.close_connection = True
            self._respond(413, b'{"error": "body-size"}\n', "application/json")
            return
        body = self.rfile.read(length)
        self._forward(body=body)

    # ── bounded forward ────────────────────────────────────────────────

    def _path_allowed(self) -> bool:
        return self.path.split("?", 1)[0] in ALLOWED_PATHS

    def _forward(self, body: bytes | None) -> None:
        if not _QUEUE_SLOTS.acquire(blocking=False):
            METRICS.count("refused_queue_full")
            self._respond(503, b'{"error": "queue-full"}\n', "application/json", retry_after=2)
            return
        with METRICS.lock:
            METRICS.queued += 1
        try:
            admitted = _CONCURRENCY.acquire(timeout=MAX_QUEUE_WAIT_SECONDS)
        finally:
            with METRICS.lock:
                METRICS.queued -= 1
            _QUEUE_SLOTS.release()
        if not admitted:
            METRICS.count("refused_queue_wait")
            self._respond(503, b'{"error": "queue-wait"}\n', "application/json", retry_after=5)
            return
        with METRICS.lock:
            METRICS.inflight += 1
        started = time.monotonic()
        try:
            status, payload, content_type = self._call_upstream(body)
            METRICS.count(f"upstream_{status // 100}xx")
            self._respond(status, payload, content_type)
        finally:
            with METRICS.lock:
                METRICS.inflight -= 1
            _CONCURRENCY.release()
            logger.info(
                json.dumps(
                    {
                        "event": "proxied",
                        "method": self.command,
                        "path": self.path.split("?", 1)[0],
                        "ms": int((time.monotonic() - started) * 1000),
                    }
                )
            )

    def _call_upstream(self, body: bytes | None) -> tuple[int, bytes, str]:
        headers = {k: v for k, v in self.headers.items() if k.lower() in _FORWARD_HEADERS}
        if UPSTREAM_TOKEN and not any(k.lower() == "x-aivo-runtime-token" for k in headers):
            headers["x-aivo-runtime-token"] = UPSTREAM_TOKEN
        req = urllib.request.Request(  # noqa: S310 — loopback ingress only
            f"{UPSTREAM}{self.path}", data=body, headers=headers, method=self.command
        )
        try:
            with urllib.request.urlopen(  # noqa: S310 — loopback ingress only
                req, timeout=UPSTREAM_TIMEOUT_SECONDS
            ) as res:
                return (
                    res.status,
                    res.read(),
                    res.headers.get("Content-Type", "application/json"),
                )
        except urllib.error.HTTPError as err:
            return err.code, err.read(), err.headers.get("Content-Type", "application/json")
        except (urllib.error.URLError, OSError) as err:
            logger.info(json.dumps({"event": "upstream-error", "error": type(err).__name__}))
            return 502, b'{"error": "upstream-unreachable"}\n', "application/json"

    def _respond(
        self, status: int, payload: bytes, content_type: str, retry_after: int | None = None
    ) -> None:
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(payload)))
        if retry_after is not None:
            self.send_header("Retry-After", str(retry_after))
        self.end_headers()
        self.wfile.write(payload)

    def log_message(self, format: str, *args: object) -> None:
        """Default access log prints the request line (may embed caller
        data in query strings) — replaced by the bounded JSON line above."""


def _tls_context() -> ssl.SSLContext | None:
    cert, key, ca = (os.environ.get(n) for n in _TLS_ENV)
    if not (cert and key and ca):
        return None
    ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    ctx.minimum_version = ssl.TLSVersion.TLSv1_2
    ctx.load_cert_chain(cert, key)
    ctx.load_verify_locations(ca)
    ctx.verify_mode = ssl.CERT_REQUIRED
    return ctx


def main() -> int:
    if "--self-check" in sys.argv:
        issues = config_issues()
        print(json.dumps({"selfCheck": "ok" if not issues else "refused", "issues": issues}))
        return 0 if not issues else 2
    issues = config_issues()
    if issues:
        logger.error(json.dumps({"event": "refusing-to-start", "issues": issues}))
        return 2
    server = ThreadingHTTPServer(("0.0.0.0", PORT), Handler)  # the pod's sole declared ingress
    tls = _tls_context()
    if tls is not None:
        server.socket = tls.wrap_socket(server.socket, server_side=True)
    logger.info(
        json.dumps(
            {
                "event": "listening",
                "port": PORT,
                "upstream": UPSTREAM,
                "allowedPaths": list(ALLOWED_PATHS),
                "upstreamHealthPath": UPSTREAM_HEALTH_PATH,
                "upstreamToken": bool(UPSTREAM_TOKEN),
                "maxConcurrency": MAX_CONCURRENCY,
                "maxQueueDepth": MAX_QUEUE_DEPTH,
                "mtls": tls is not None,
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
    sys.exit(main())
