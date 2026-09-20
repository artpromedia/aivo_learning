"""The runtime-proxy sidecar honors its manifest contract (infra/runtime-proxy).

The k8s pods declare the contract (inference-replicas.yaml /
dual-model-pools.yaml `runtime-proxy` container): path allowlist, bounded
queue + concurrency, /health // live //metrics, drain awareness, fail-closed
configuration. These tests run the REAL module against a real local
upstream — stdlib only, no network beyond loopback.
"""

from __future__ import annotations

import importlib
import json
import sys
import threading
import time
import urllib.error
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import pytest

_PROXY_DIR = str(Path(__file__).resolve().parents[2] / "infra" / "runtime-proxy")


class _Upstream(BaseHTTPRequestHandler):
    """A loopback stand-in for vLLM's OpenAI server."""

    gate = threading.Event()  # when cleared, POST handlers block (queue tests)
    gate.set()

    def do_GET(self):
        if self.path == "/health":
            self._ok(b"ok")
        else:
            self._respond(404, b"nope")

    def do_POST(self):
        type(self).gate.wait(timeout=30)
        length = int(self.headers.get("Content-Length") or 0)
        self.rfile.read(length)
        self._ok(json.dumps({"choices": [{"message": {"content": "12"}}]}).encode())

    def _ok(self, payload: bytes) -> None:
        self._respond(200, payload)

    def _respond(self, status: int, payload: bytes) -> None:
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def log_message(self, *args):
        pass


@pytest.fixture()
def proxy(tmp_path, monkeypatch):
    """The real proxy module serving on an ephemeral port over a real
    loopback upstream, with small bounds so the refusals are reachable."""
    upstream = ThreadingHTTPServer(("127.0.0.1", 0), _Upstream)
    threading.Thread(target=upstream.serve_forever, daemon=True).start()
    draining = tmp_path / "draining"
    monkeypatch.setenv("AIVO_UPSTREAM", f"http://127.0.0.1:{upstream.server_port}")
    monkeypatch.setenv("AIVO_ALLOWED_PATHS", "/v1/chat/completions,/v1/completions")
    monkeypatch.setenv("AIVO_MAX_CONCURRENCY", "2")
    monkeypatch.setenv("AIVO_MAX_QUEUE_DEPTH", "1")
    monkeypatch.setenv("AIVO_MAX_QUEUE_WAIT_SECONDS", "0.2")
    monkeypatch.setenv("AIVO_MAX_BODY_BYTES", "4096")
    monkeypatch.setenv("AIVO_DRAINING_FILE", str(draining))
    monkeypatch.syspath_prepend(_PROXY_DIR)
    sys.modules.pop("proxy", None)
    mod = importlib.import_module("proxy")
    server = ThreadingHTTPServer(("127.0.0.1", 0), mod.Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    _Upstream.gate.set()
    yield {"port": server.server_port, "draining": draining, "module": mod}
    server.shutdown()
    upstream.shutdown()
    server.server_close()
    upstream.server_close()
    sys.modules.pop("proxy", None)


def _call(port: int, path: str, body: bytes | None = None, method: str | None = None):
    req = urllib.request.Request(
        f"http://127.0.0.1:{port}{path}",
        data=body,
        method=method or ("POST" if body is not None else "GET"),
        headers={"Content-Type": "application/json"} if body else {},
    )
    try:
        with urllib.request.urlopen(req, timeout=10) as res:
            return res.status, res.read()
    except urllib.error.HTTPError as err:
        return err.code, err.read()


def test_allowlisted_path_forwards_and_everything_else_is_refused(proxy):
    status, payload = _call(proxy["port"], "/v1/chat/completions", b'{"messages": []}')
    assert status == 200 and b"choices" in payload
    for path in ("/v1/models", "/admin", "/v1/chat/completions/../../etc"):
        status, _ = _call(proxy["port"], path, b"{}")
        assert status == 404, path
    # GET on a forwardable path family is refused unless allowlisted too.
    status, _ = _call(proxy["port"], "/v1/models")
    assert status == 404


def test_health_live_and_metrics_are_local(proxy):
    assert _call(proxy["port"], "/live")[0] == 200
    assert _call(proxy["port"], "/health")[0] == 200
    status, payload = _call(proxy["port"], "/metrics")
    assert status == 200
    text = payload.decode()
    assert "aivo_runtime_proxy_requests_total" in text
    assert "aivo_runtime_proxy_draining 0" in text


def test_draining_refuses_new_work_but_stays_live(proxy):
    proxy["draining"].touch()
    assert _call(proxy["port"], "/health")[0] == 503
    assert _call(proxy["port"], "/live")[0] == 200
    status, payload = _call(proxy["port"], "/v1/chat/completions", b"{}")
    assert status == 503 and b"draining" in payload


def test_bounded_queue_refuses_the_overflow_request(proxy):
    _Upstream.gate.clear()  # upstream blocks: 2 in flight + 1 queued fill the bounds
    results: list[int] = []

    def call():
        results.append(_call(proxy["port"], "/v1/completions", b"{}")[0])

    threads = [threading.Thread(target=call) for _ in range(3)]
    for t in threads:
        t.start()
    time.sleep(0.5)  # let them occupy concurrency (2) + queue (1)
    status, payload = _call(proxy["port"], "/v1/completions", b"{}")
    assert status == 503 and (b"queue-full" in payload or b"queue-wait" in payload)
    _Upstream.gate.set()
    for t in threads:
        t.join(timeout=30)
    # The queued request either finished (200) or honestly timed out (503).
    assert len(results) == 3 and all(code in (200, 503) for code in results)


def test_body_size_backstop(proxy):
    status, payload = _call(
        proxy["port"], "/v1/completions", b"x" * (proxy["module"].MAX_BODY_BYTES + 1)
    )
    assert status == 413 and b"body-size" in payload


def test_partial_tls_configuration_refuses_to_start(proxy):
    issues = proxy["module"].config_issues(
        {
            "AIVO_UPSTREAM": "http://127.0.0.1:8000",
            "AIVO_ALLOWED_PATHS": "/v1/completions",
            "AIVO_TLS_CERT_FILE": "/etc/tls/tls.crt",
        }
    )
    assert any(i.startswith("tls-partial-config") for i in issues)


def test_non_loopback_upstream_refuses_to_start(proxy):
    issues = proxy["module"].config_issues(
        {"AIVO_UPSTREAM": "http://vllm.internal:8000", "AIVO_ALLOWED_PATHS": "/v1/completions"}
    )
    assert any(i.startswith("upstream-not-loopback") for i in issues)
