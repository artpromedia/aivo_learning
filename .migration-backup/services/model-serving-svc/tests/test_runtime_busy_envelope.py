"""SG-3 — a SATURATED runtime plane (the SG-1 balancer's bounded no-headroom /
queue refusals) answers the caller a typed busy envelope carrying the
upstream's own honest retry hint — never a generic runtime error, and never
a queue into a cold start. An unrecognized failure stays the generic,
truthful runtime-error."""

from __future__ import annotations

import asyncio
import json
import sys
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

if str(Path(__file__).resolve().parent) not in sys.path:
    sys.path.insert(0, str(Path(__file__).resolve().parent))

from test_overload_and_cancellation import TOKEN, URL, verified_row

from model_serving_svc import admission
from model_serving_svc.admission import GatewayAdmission
from model_serving_svc.request_controls import TenantLimits
from model_serving_svc.routes import invoke as invoke_module


@pytest.fixture(autouse=True)
def _env(monkeypatch):
    monkeypatch.setenv("INTERNAL_SERVICE_TOKEN", "test-token")
    monkeypatch.delenv("AIVO_MODEL_KILL_SWITCH", raising=False)
    monkeypatch.setenv("AIVO_MODEL_RUNTIME_AIVO_EMBED_URL", "http://127.0.0.1:9/")
    admission.reset_for_tests(GatewayAdmission(TenantLimits()))


@pytest.fixture()
def client():
    from model_serving_svc.main import app

    with TestClient(app) as c:
        yield c


@pytest.fixture()
def registry(monkeypatch):
    monkeypatch.setattr(invoke_module, "_lookup_traffic_binding", lambda _m: ("ok", verified_row()))


class SaturatedRuntime:
    """Stands in for _post_to_runtime answering the balancer's bounded
    refusal shapes."""

    def __init__(self, status: int, body):
        self.status = status
        self.body = body

    async def __call__(self, url: str, body: dict, timeout: float):
        return self.status, self.body


def post(client):
    return client.post(URL, json={"prompt": "hello"}, headers=TOKEN)


def test_no_headroom_is_a_typed_busy_with_the_upstream_retry_hint(client, registry, monkeypatch):
    monkeypatch.setattr(
        invoke_module,
        "_post_to_runtime",
        SaturatedRuntime(
            503,
            {"error": "backend_error", "reason": "no-headroom", "retryAfterSeconds": 1.0},
        ),
    )
    res = post(client)
    assert res.status_code == 503
    envelope = res.json()["unavailable"]
    assert envelope["reasonCodes"] == ["runtime-busy:no-headroom"]
    assert envelope["retryAfterSeconds"] == 1.0
    assert res.headers["retry-after"] == "1"


@pytest.mark.parametrize("reason", ["queue-full", "queue-wait"])
def test_bounded_queue_refusals_map_to_busy(client, registry, monkeypatch, reason):
    monkeypatch.setattr(
        invoke_module,
        "_post_to_runtime",
        SaturatedRuntime(503, {"error": "backend_error", "reason": reason}),
    )
    envelope = post(client).json()["unavailable"]
    assert envelope["reasonCodes"] == [f"runtime-busy:{reason}"]
    assert envelope["retryAfterSeconds"] == 1.0  # honest default when no hint came


def test_no_capacity_is_typed_with_a_longer_hint(client, registry, monkeypatch):
    monkeypatch.setattr(
        invoke_module,
        "_post_to_runtime",
        SaturatedRuntime(503, {"error": "backend_error", "reason": "no-capacity", "eligible": 0}),
    )
    res = post(client)
    envelope = res.json()["unavailable"]
    assert envelope["reasonCodes"] == ["runtime-no-capacity:no-capacity"]
    assert envelope["retryAfterSeconds"] == 5.0


def test_unrecognized_failures_stay_the_generic_truthful_error(client, registry, monkeypatch):
    monkeypatch.setattr(
        invoke_module,
        "_post_to_runtime",
        SaturatedRuntime(503, {"something": "else"}),
    )
    envelope = post(client).json()["unavailable"]
    assert envelope["reasonCodes"] == ["runtime-error:http_503"]
    assert "retryAfterSeconds" not in envelope
    monkeypatch.setattr(invoke_module, "_post_to_runtime", SaturatedRuntime(500, None))
    assert post(client).json()["unavailable"]["reasonCodes"] == ["runtime-error:http_500"]


def test_retry_after_header_parsing_is_bounded():
    parse = invoke_module._retry_after_seconds
    assert parse("3") == 3.0
    assert parse("9999") == 60.0  # a runaway hint is capped
    assert parse("0") is None
    assert parse("soon") is None
    assert parse(None) is None


def test_post_to_runtime_keeps_the_saturation_body_and_retry_header():
    """Against a REAL local HTTP server: the 503 body and Retry-After come
    back together; a malformed 200 stays a finished 502 failure."""

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *_a):
            pass

        def do_POST(self):
            self.rfile.read(int(self.headers.get("content-length") or 0))
            if self.path != "/invoke":
                self.send_response(404)
                self.end_headers()
                return
            if self.server.mode == "busy":  # type: ignore[attr-defined]
                data = json.dumps({"error": "backend_error", "reason": "queue-full"}).encode()
                self.send_response(503)
                self.send_header("retry-after", "2")
            else:
                data = b"this is not json"
                self.send_response(200)
            self.send_header("content-type", "application/json")
            self.send_header("content-length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)

    server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    server.mode = "busy"  # type: ignore[attr-defined]
    server.daemon_threads = True
    threading.Thread(target=server.serve_forever, daemon=True).start()
    url = f"http://127.0.0.1:{server.server_address[1]}"
    try:
        status, body = asyncio.run(invoke_module._post_to_runtime(url, {"prompt": "x"}, 5.0))
        assert status == 503
        assert body == {"error": "backend_error", "reason": "queue-full", "retryAfterSeconds": 2.0}
        server.mode = "malformed"  # type: ignore[attr-defined]
        status, body = asyncio.run(invoke_module._post_to_runtime(url, {"prompt": "x"}, 5.0))
        assert (status, body) == (502, None)
    finally:
        server.shutdown()
        server.server_close()
