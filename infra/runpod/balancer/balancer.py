"""Runtime-side balancer for the Runpod replica pair (ADR 0023 follow-up).

The gateway resolves ONE runtime URL per model id — this process is that
URL. It runs in-cluster, labeled `app.aivo.dev/role: model-runtime`, so
the gateway's existing default-deny NetworkPolicy already permits the hop
(gateway → :8000 in-namespace) and the gateway needs NO egress amendment
and NO entry in AIVO_MODEL_EGRESS_ALLOWLIST: this balancer is the single,
reviewable egress point to the Runpod proxy, and it is the one place the
pod path secrets live (in its upstream URLs, from an ExternalSecret).

Behavior, deliberately small:
  * POST /invoke | /generate — forward verbatim to the healthy upstream
    with the fewest generations in flight; on a connect failure or 5xx,
    try the other replica once (a failed generation has no side effects
    to double-apply). A 4xx is the caller's problem and passes through
    unretried. All upstreams failing answers 502 in the adapter's own
    error grammar.
  * POST/GET /replica/<name>/… — direct passthrough to that one replica,
    no failover: the gateway's SHADOW runtime URL points here, and release
    operators use it to address a specific card.
  * GET /healthz — probes every upstream, reports each one's identity and
    in-flight count, flags mixed artifact digests in the traffic pool, and
    is 200 only while at least one upstream is healthy (the Deployment's
    readiness probe — liveness uses /ping, which never depends on Runpod).

The balancer never rewrites a response: model identity and artifact
digests reach the gateway exactly as the pod adapters attest them. It has
no inbound auth by design — it is cluster-internal, reachable only under
the same NetworkPolicy posture as an in-cluster runtime would be.
Privacy: log upstream names, statuses and latencies, never prompt or
completion content (same rule as the adapter and infra/lora).

Stdlib-only on purpose, like serving/adapter.py.
"""

from __future__ import annotations

import json
import logging
import os
import re
import sys
import threading
import time
import urllib.error
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any

logging.basicConfig(level=logging.INFO, format="%(message)s")
logger = logging.getLogger("aivo-runtime-balancer")

PORT = int(os.environ.get("AIVO_BALANCER_PORT", "8000"))
FORWARD_TIMEOUT = float(os.environ.get("AIVO_BALANCER_TIMEOUT_SECONDS", "300"))
PROBE_TIMEOUT = float(os.environ.get("AIVO_BALANCER_PROBE_TIMEOUT_SECONDS", "5"))
#: After this many consecutive failures an upstream rests for the cooldown
#: before traffic tries it again (probes and /replica bypass the cooldown).
FAILURE_THRESHOLD = int(os.environ.get("AIVO_BALANCER_FAILURE_THRESHOLD", "3"))
COOLDOWN = float(os.environ.get("AIVO_BALANCER_COOLDOWN_SECONDS", "15"))

_NAME_RE = re.compile(r"^[a-z0-9][a-z0-9-]*$")


class Upstream:
    def __init__(self, name: str, base_url: str) -> None:
        self.name = name
        self.base_url = base_url.rstrip("/")
        self.inflight = 0
        self.consecutive_failures = 0
        self.down_until = 0.0


def _parse_upstreams(raw: str) -> dict[str, Upstream]:
    """AIVO_BALANCER_UPSTREAMS="a=https://…,b=https://…" → named upstreams."""
    upstreams: dict[str, Upstream] = {}
    for entry in (part.strip() for part in raw.split(",") if part.strip()):
        name, _, url = entry.partition("=")
        if not _NAME_RE.match(name) or not url.startswith(("http://", "https://")):
            logger.error(json.dumps({"event": "refusing-to-start", "bad_upstream": name}))
            sys.exit(2)
        upstreams[name] = Upstream(name, url)
    if not upstreams:
        logger.error(
            json.dumps({"event": "refusing-to-start", "missing": "AIVO_BALANCER_UPSTREAMS"})
        )
        sys.exit(2)
    return upstreams


UPSTREAMS = _parse_upstreams(os.environ.get("AIVO_BALANCER_UPSTREAMS", ""))
_LOCK = threading.Lock()


def _acquire() -> list[Upstream]:
    """Traffic order: healthy first, fewest in flight first. Upstreams in
    cooldown go LAST rather than nowhere — when everything is marked down,
    trying is still better than refusing without trying."""
    now = time.monotonic()
    with _LOCK:
        ranked = sorted(
            UPSTREAMS.values(),
            key=lambda u: (u.down_until > now, u.inflight, u.name),
        )
    return ranked


def _record(upstream: Upstream, ok: bool) -> None:
    with _LOCK:
        if ok:
            upstream.consecutive_failures = 0
            upstream.down_until = 0.0
        else:
            upstream.consecutive_failures += 1
            if upstream.consecutive_failures >= FAILURE_THRESHOLD:
                upstream.down_until = time.monotonic() + COOLDOWN


def _forward(upstream: Upstream, method: str, path: str, body: bytes | None) -> tuple[int, bytes]:
    request = urllib.request.Request(  # noqa: S310 — upstream set is operator-configured env
        f"{upstream.base_url}{path}",
        data=body,
        headers={"content-type": "application/json"},
        method=method,
    )
    with urllib.request.urlopen(  # noqa: S310 — see above
        request, timeout=FORWARD_TIMEOUT if method == "POST" else PROBE_TIMEOUT
    ) as response:
        return response.status, response.read()


def _probe(upstream: Upstream) -> dict[str, Any]:
    try:
        status, payload = _forward(upstream, "GET", "/healthz", None)
    except (urllib.error.URLError, OSError) as exc:
        return {"status": "unhealthy", "reason": type(exc).__name__}
    if status != 200:
        return {"status": "unhealthy", "reason": f"http-{status}"}
    try:
        identity = json.loads(payload)
    except ValueError:
        return {"status": "unhealthy", "reason": "bad-healthz-payload"}
    return {"status": "ok", **identity}


class Handler(BaseHTTPRequestHandler):
    def log_message(
        self, *_args: Any
    ) -> None:  # replica paths carry pod secrets? no — but stay quiet
        pass

    def _reply(self, status: int, payload: bytes | dict[str, Any]) -> None:
        data = payload if isinstance(payload, bytes) else json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("content-type", "application/json")
        self.send_header("content-length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def _replica_route(self) -> tuple[Upstream, str] | None:
        parts = self.path.split("/")
        # /replica/<name>/<rest…>
        if len(parts) >= 4 and parts[1] == "replica" and parts[2] in UPSTREAMS:
            return UPSTREAMS[parts[2]], "/" + "/".join(parts[3:])
        return None

    def do_GET(self) -> None:
        if self.path == "/ping":  # liveness — never depends on Runpod
            self._reply(200, {"status": "ok"})
            return
        replica = self._replica_route()
        if replica is not None:
            upstream, path = replica
            try:
                status, payload = _forward(upstream, "GET", path, None)
                self._reply(status, payload)
            except (urllib.error.URLError, OSError) as exc:
                self._reply(502, {"error": "backend_error", "reason": type(exc).__name__})
            return
        if self.path != "/healthz":
            self._reply(404, {"error": "not_found"})
            return
        report = {name: _probe(upstream) for name, upstream in UPSTREAMS.items()}
        with _LOCK:
            for name, upstream in UPSTREAMS.items():
                report[name]["inflight"] = upstream.inflight
        digests = {r.get("artifactDigest") for r in report.values() if r["status"] == "ok"}
        healthy = any(r["status"] == "ok" for r in report.values())
        self._reply(
            200 if healthy else 503,
            {
                "status": "ok" if healthy else "unhealthy",
                # Two replicas serving different artifacts is a release in
                # progress or a mistake — visible either way.
                "mixedArtifacts": len(digests) > 1,
                "upstreams": report,
            },
        )

    def do_POST(self) -> None:
        length = int(self.headers.get("content-length", 0))
        body = self.rfile.read(length) if length else b"{}"

        replica = self._replica_route()
        if replica is not None:
            upstream, path = replica
            if path not in ("/invoke", "/generate"):
                self._reply(404, {"error": "not_found"})
                return
            self._proxy_one(upstream, path, body, direct=True)
            return

        if self.path not in ("/invoke", "/generate"):
            self._reply(404, {"error": "not_found"})
            return
        # Try each upstream at most once, best-ranked first — with the
        # standard pair this is exactly "fail over to the other replica".
        for upstream in _acquire():
            if self._proxy_one(upstream, self.path, body):
                return
        self._reply(502, {"error": "backend_error", "reason": "all-upstreams-failed"})

    def _proxy_one(self, upstream: Upstream, path: str, body: bytes, direct: bool = False) -> bool:
        """Forward once. True = a response was sent; False = the upstream
        failed with nothing sent, so the caller may try the next one. In
        `direct` mode (a /replica route) failures ARE sent — a shadow
        comparison wants the replica's true failure, not a failover.
        """
        with _LOCK:
            upstream.inflight += 1
        started = time.monotonic()
        outcome: int | str
        sent = False
        try:
            status, payload = _forward(upstream, "POST", path, body)
            _record(upstream, True)
            self._reply(status, payload)
            outcome, sent = status, True
        except urllib.error.HTTPError as exc:
            payload = exc.read()
            outcome = exc.code
            if exc.code < 500:
                # The caller's error (422 bad prompt…) — passthrough, no
                # retry, and not the upstream's fault.
                _record(upstream, True)
                self._reply(exc.code, payload or {"error": "invalid_request"})
                sent = True
            else:
                _record(upstream, False)
                if direct:
                    self._reply(exc.code, payload or {"error": "backend_error"})
                    sent = True
        except (urllib.error.URLError, OSError) as exc:
            _record(upstream, False)
            outcome = type(exc).__name__
            if direct:
                self._reply(502, {"error": "backend_error", "reason": "upstream-unreachable"})
                sent = True
        finally:
            with _LOCK:
                upstream.inflight -= 1
        logger.info(
            json.dumps(
                {
                    "event": "forward",
                    "upstream": upstream.name,
                    "outcome": outcome,
                    "direct": direct,
                    "latencySeconds": round(time.monotonic() - started, 4),
                }
            )
        )
        return sent


def main() -> int:
    server = ThreadingHTTPServer(("0.0.0.0", PORT), Handler)  # cluster-internal service port
    logger.info(
        json.dumps(
            {
                "event": "balancer-serving",
                "port": PORT,
                "upstreams": sorted(UPSTREAMS),
                "failureThreshold": FAILURE_THRESHOLD,
                "cooldownSeconds": COOLDOWN,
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
