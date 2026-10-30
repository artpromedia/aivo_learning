"""SG-1 — one balancer, one binding, mixed warm Pod + approved Serverless
upstreams: standby endpoints are never probed or woken, readiness is the
replica's own claim ladder (never an HTTP answer alone), headroom is finite,
abandoned work holds its lease, and the qualification contract is untouched.
"""

from __future__ import annotations

import json
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any

import pytest

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
import sys  # noqa: E402

for directory in (HERE, ROOT / "infra/runpod/balancer"):
    if str(directory) not in sys.path:
        sys.path.insert(0, str(directory))

import balancer as bridge  # noqa: E402
import runtime_testkit as tk  # noqa: E402
from test_balancer_identity import ADMIN, EXPECTED, INBOUND, UPSTREAM_TOKEN  # noqa: E402

API_KEY = "endpoint-scoped-api-key-0001"
OVERFLOW_ORIGIN = "https://ep-mixed-test.api.runpod.ai"


class Worker:
    """One fake runtime (ingress DTO shape) with a configurable readiness
    ladder; records every hit with its headers."""

    def __init__(self, **identity: Any) -> None:
        self.identity = {**EXPECTED, **identity}
        self.readiness: dict[str, Any] = {"static": True, "live": True, "ready": True}
        self.status = "ok"
        self.health_status = 200
        self.delay = 0.0
        self.fail_status: int | None = None
        self.response_extra: dict[str, Any] | None = None
        self.health_hits = 0
        self.hits: list[dict[str, Any]] = []
        self.auth_headers: list[str | None] = []
        worker = self

        class Handler(BaseHTTPRequestHandler):
            protocol_version = "HTTP/1.1"

            def log_message(self, *_a: Any) -> None:
                pass

            def _reply(self, status: int, payload: dict[str, Any]) -> None:
                data = json.dumps(payload).encode()
                self.send_response(status)
                self.send_header("content-type", "application/json")
                self.send_header("content-length", str(len(data)))
                self.end_headers()
                self.wfile.write(data)

            def do_GET(self) -> None:
                if self.path != "/healthz":
                    self._reply(404, {"error": "not_found"})
                    return
                worker.health_hits += 1
                if self.headers.get(tk.TOKEN_HEADER) != UPSTREAM_TOKEN:
                    self._reply(401, {"error": "unauthorized"})
                    return
                self._reply(
                    worker.health_status,
                    {
                        "status": worker.status,
                        **worker.identity,
                        "readiness": dict(worker.readiness),
                        "inflight": 0,
                    },
                )

            def do_POST(self) -> None:
                if self.headers.get(tk.TOKEN_HEADER) != UPSTREAM_TOKEN:
                    self._reply(401, {"error": "unauthorized"})
                    return
                length = int(self.headers.get("content-length") or 0)
                body = json.loads(self.rfile.read(length) or b"{}")
                worker.hits.append(body)
                worker.auth_headers.append(self.headers.get("Authorization"))
                if worker.delay:
                    time.sleep(worker.delay)
                if worker.fail_status:
                    self._reply(worker.fail_status, {"error": "backend_error"})
                    return
                payload = (
                    {"text": "ok", **worker.identity}
                    if worker.response_extra is None
                    else {"text": "ok", **worker.response_extra}
                )
                self._reply(200, payload)

        self.server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        self.server.daemon_threads = True
        threading.Thread(target=self.server.serve_forever, daemon=True).start()

    @property
    def url(self) -> str:
        return f"http://127.0.0.1:{self.server.server_address[1]}"

    def stop(self) -> None:
        self.server.shutdown()
        self.server.server_close()


def mixed_env(**overrides: str) -> dict[str, str]:
    env = {
        "AIVO_BALANCER_UPSTREAM_MODE": "mixed",
        "AIVO_BALANCER_UPSTREAMS": f"warm=http://127.0.0.1:1,overflow={OVERFLOW_ORIGIN}",
        "AIVO_BALANCER_UPSTREAM_TRANSPORT_OVERFLOW": "runpod-serverless",
        "AIVO_BALANCER_UPSTREAM_TOKEN": UPSTREAM_TOKEN,
        "AIVO_BALANCER_UPSTREAM_MAX_INFLIGHT": "2",
        "AIVO_BALANCER_RUNPOD_API_KEY": API_KEY,
        "AIVO_BALANCER_INBOUND_TOKEN": INBOUND,
        "AIVO_BALANCER_ADMIN_TOKEN": ADMIN,
        "AIVO_BALANCER_EXPECTED_MODEL_ID": EXPECTED["modelId"],
        "AIVO_BALANCER_EXPECTED_MODEL_VERSION": EXPECTED["modelVersion"],
        "AIVO_BALANCER_EXPECTED_ARTIFACT_DIGEST": EXPECTED["artifactDigest"],
        "AIVO_BALANCER_EXPECTED_STAGE": EXPECTED["stage"],
        "AIVO_BALANCER_EXPECTED_POOL": EXPECTED["pool"],
        "AIVO_BALANCER_PROBE_INTERVAL_SECONDS": "30",
        "AIVO_BALANCER_PROBE_TIMEOUT_SECONDS": "2",
        "AIVO_BALANCER_TIMEOUT_SECONDS": "5",
        "AIVO_BALANCER_ABANDON_GRACE_SECONDS": "0.6",
    }
    env.update(overrides)
    return env


class Mixed:
    """The REAL balancer Handler in-process: the config is validated against
    the real serverless origin contract, then only the network destinations
    are rewritten to the in-test workers (same seam as the qualification
    suite)."""

    def __init__(self, monkeypatch: Any, workers: dict[str, Worker], **overrides: str) -> None:
        self.config = bridge.Config(mixed_env(**overrides))
        assert self.config.issues == [], self.config.issues
        for name, worker in workers.items():
            self.config.upstreams[name].base_url = worker.url
        self.balancer = bridge.Balancer(self.config)
        monkeypatch.setattr(bridge, "BALANCER", self.balancer)
        self.server = ThreadingHTTPServer(("127.0.0.1", 0), bridge.Handler)
        self.server.daemon_threads = True
        threading.Thread(target=self.server.serve_forever, daemon=True).start()

    @property
    def url(self) -> str:
        return f"http://127.0.0.1:{self.server.server_address[1]}"

    def healthz(self) -> tuple[int, Any]:
        return tk.http(self.url + "/healthz")

    def invoke(self, timeout: float = 10.0) -> tuple[int, Any]:
        return tk.http(
            self.url + "/invoke",
            "POST",
            {"prompt": "x"},
            headers={tk.TOKEN_HEADER: INBOUND},
            timeout=timeout,
        )

    def admin(self, name: str, action: str) -> tuple[int, Any]:
        return tk.http(
            self.url + f"/admin/upstreams/{name}/{action}",
            "POST",
            {},
            headers={"x-aivo-balancer-admin-token": ADMIN},
        )

    def stop(self) -> None:
        self.balancer._stop.set()
        self.server.shutdown()
        self.server.server_close()


@pytest.fixture()
def pair():
    workers = {"warm": Worker(), "overflow": Worker()}
    yield workers
    for worker in workers.values():
        worker.stop()


@pytest.fixture()
def mixed_for(monkeypatch):
    started: list[Mixed] = []

    def start(workers: dict[str, Worker], **overrides: str) -> Mixed:
        mixed = Mixed(monkeypatch, workers, **overrides)
        started.append(mixed)
        return mixed

    yield start
    for mixed in started:
        mixed.stop()


# ── Configuration contract ───────────────────────────────────────────────


@pytest.mark.parametrize(
    ("overrides", "fragment"),
    [
        (
            {
                "AIVO_BALANCER_UPSTREAMS": f"overflow={OVERFLOW_ORIGIN}",
                "AIVO_BALANCER_UPSTREAM_TRANSPORT_OVERFLOW": "runpod-serverless",
            },
            "mixed-mode-requires-a-warm-pod-upstream",
        ),
        ({"AIVO_BALANCER_UPSTREAM_MAX_INFLIGHT": ""}, "mixed-max-inflight-required:warm"),
        ({"AIVO_BALANCER_RUNPOD_API_KEY": ""}, "missing:AIVO_BALANCER_RUNPOD_API_KEY"),
        ({"AIVO_BALANCER_INBOUND_TOKEN": ""}, "mixed-inbound-token-required"),
        (
            {"AIVO_BALANCER_UPSTREAM_TRANSPORT_OVERFLOW": "queue"},
            "upstream-transport-invalid:overflow",
        ),
        (
            {
                "AIVO_BALANCER_UPSTREAMS": (
                    "warm=http://127.0.0.1:1,overflow=https://x.api.runpod.ai.evil.example"
                )
            },
            "serverless-endpoint-origin-invalid:overflow",
        ),
        (
            {"AIVO_BALANCER_UPSTREAM_MODE": "pods"},
            "upstream-transport-needs-serverless-or-mixed-mode:overflow",
        ),
    ],
)
def test_mixed_config_refuses(overrides, fragment):
    config = bridge.Config(mixed_env(**overrides))
    assert any(fragment in issue for issue in config.issues), config.issues


def test_qualification_mode_cannot_relabel_its_endpoint_as_a_pod():
    config = bridge.Config(
        mixed_env(
            AIVO_BALANCER_UPSTREAM_MODE="runpod-serverless",
            AIVO_BALANCER_UPSTREAMS=f"overflow={OVERFLOW_ORIGIN}",
            AIVO_BALANCER_UPSTREAM_TRANSPORT_OVERFLOW="pod",
        )
    )
    assert any("serverless-qualification-transport-fixed" in i for i in config.issues)


# ── Standby: never probed, never woken, never routed ─────────────────────


def test_standby_overflow_is_never_probed_or_woken(pair, mixed_for):
    mixed = mixed_for(pair)
    code, dto = mixed.healthz()  # refresh probes active upstreams only
    assert code == 200
    assert dto["upstreams"]["overflow"]["eligibility"] == "standby"
    assert dto["upstreams"]["overflow"]["phase"] == "standby"
    assert dto["upstreams"]["overflow"]["transport"] == "runpod-serverless"
    assert dto["upstreams"]["warm"]["phase"] == "ready"
    for _ in range(3):
        assert mixed.invoke()[0] == 200
    assert pair["overflow"].health_hits == 0
    assert pair["overflow"].hits == []
    assert len(pair["warm"].hits) == 3


def test_saturated_warm_with_standby_overflow_is_honest_busy_not_cold_wait(pair, mixed_for):
    mixed = mixed_for(pair, AIVO_BALANCER_UPSTREAM_MAX_INFLIGHT="1")
    mixed.healthz()
    pair["warm"].delay = 0.8
    results: list[tuple[int, Any]] = []
    first = threading.Thread(target=lambda: results.append(mixed.invoke()))
    first.start()
    assert tk.wait_until(lambda: len(pair["warm"].hits) == 1, 5)
    started = time.monotonic()
    code, body = mixed.invoke()
    elapsed = time.monotonic() - started
    first.join()
    assert code == 503 and body["reason"] == "no-headroom"
    assert elapsed < 0.5  # refused at once: no learner waits through a cold start
    assert pair["overflow"].health_hits == 0 and pair["overflow"].hits == []
    assert results[0][0] == 200


# ── Activation: the same binding through one gateway ─────────────────────


def test_activated_ready_overflow_serves_the_same_binding(pair, mixed_for):
    mixed = mixed_for(pair, AIVO_BALANCER_UPSTREAM_MAX_INFLIGHT="1")
    assert mixed.admin("warm", "activate")[0] == 409  # activation is serverless-only
    code, out = mixed.admin("overflow", "activate")
    assert code == 200 and out["activation"] == "active"
    code, dto = mixed.healthz()
    assert code == 200 and dto["upstreams"]["overflow"]["eligibility"] == "eligible"
    assert dto["eligible"] == 2 and dto["artifactDigest"] == EXPECTED["artifactDigest"]

    pair["warm"].delay = 0.8
    results: list[tuple[int, Any]] = []
    first = threading.Thread(target=lambda: results.append(mixed.invoke()))
    first.start()
    assert tk.wait_until(lambda: len(pair["warm"].hits) == 1, 5)
    code, _body = mixed.invoke()
    first.join()
    assert code == 200 and results[0][0] == 200
    assert len(pair["overflow"].hits) == 1  # overflow absorbed the burst
    # Provider auth went ONLY to the serverless transport.
    assert pair["overflow"].auth_headers == [f"Bearer {API_KEY}"]
    assert pair["warm"].auth_headers == [None]


def test_standby_again_forgets_the_observation(pair, mixed_for):
    mixed = mixed_for(pair)
    mixed.admin("overflow", "activate")
    mixed.healthz()
    code, out = mixed.admin("overflow", "standby")
    assert code == 200 and out["activation"] == "standby"
    _code, dto = mixed.healthz()
    assert dto["upstreams"]["overflow"]["status"] == "unprobed"
    assert dto["upstreams"]["overflow"]["eligibility"] == "standby"


# ── Identity on every transport ──────────────────────────────────────────


def test_wrong_identity_overflow_is_quarantined_never_routed(pair, mixed_for):
    pair["overflow"].identity = {**EXPECTED, "artifactDigest": "sha256:" + "b" * 64}
    mixed = mixed_for(pair)
    mixed.admin("overflow", "activate")
    _code, dto = mixed.healthz()
    assert dto["upstreams"]["overflow"]["eligibility"].startswith("quarantined:")
    for _ in range(3):
        assert mixed.invoke()[0] == 200
    assert pair["overflow"].hits == []


def test_serverless_response_must_claim_the_full_identity(pair, mixed_for):
    # A pod may omit optional claims; a serverless response may not — the
    # provider's routing layer sits between the balancer and the worker.
    pair["overflow"].response_extra = {"artifactDigest": EXPECTED["artifactDigest"]}
    mixed = mixed_for(pair)
    mixed.admin("overflow", "activate")
    mixed.healthz()
    mixed.admin("warm", "drain")
    code, _body = mixed.invoke()
    assert code == 502  # the only candidate answered with an unclaimed identity
    _code, dto = mixed.healthz()
    assert dto["upstreams"]["overflow"]["eligibility"].startswith("quarantined:response-identity")


# ── Readiness is the replica's own claim ladder ──────────────────────────


def test_phase_ladder_tracks_the_replica_claims(pair, mixed_for):
    mixed = mixed_for(pair)
    warm = pair["warm"]
    warm.health_status = 503
    warm.status = "not-ready"
    warm.readiness = {"static": False, "live": False, "ready": False}
    _c, dto = mixed.healthz()
    assert dto["upstreams"]["warm"]["phase"] == "validating-model"
    warm.readiness = {"static": True, "live": False, "ready": False}
    _c, dto = mixed.healthz()
    assert dto["upstreams"]["warm"]["phase"] == "loading"
    warm.health_status = 200
    warm.status = "ok"
    warm.readiness = {"static": True, "live": True, "ready": True}
    code, dto = mixed.healthz()
    assert code == 200 and dto["upstreams"]["warm"]["phase"] == "ready"
    warm.health_status = 503
    warm.status = "draining"
    warm.readiness = {"static": True, "live": True, "ready": False}
    _c, dto = mixed.healthz()
    assert dto["upstreams"]["warm"]["phase"] == "draining"
    assert mixed.admin("warm", "drain")[1]["phase"] in ("draining", "drained")


def test_http_200_without_a_readiness_claim_is_not_ready(pair, mixed_for):
    pair["warm"].readiness = {}  # answers 200, claims nothing
    mixed = mixed_for(pair)
    _code, dto = mixed.healthz()
    warm = dto["upstreams"]["warm"]
    assert warm["status"] == "unhealthy" and warm["reason"] == "not-ready"
    code, body = mixed.invoke()
    assert code == 503 and body["reason"] == "no-capacity"
    assert pair["warm"].hits == []


# ── Conservative leases ──────────────────────────────────────────────────


def test_abandoned_forward_holds_its_headroom_lease(pair, mixed_for):
    mixed = mixed_for(
        pair,
        AIVO_BALANCER_UPSTREAM_MAX_INFLIGHT="1",
        AIVO_BALANCER_TIMEOUT_SECONDS="0.3",
        AIVO_BALANCER_ABANDON_GRACE_SECONDS="0.8",
    )
    mixed.healthz()
    pair["warm"].delay = 0.6
    code, _body = mixed.invoke()
    # The forward timed out with no other candidate: an honest failure,
    # while completion upstream stays unknown.
    assert code == 502
    _code, dto = mixed.healthz()
    warm = dto["upstreams"]["warm"]
    assert warm["abandonedLeases"] == 1 and warm["headroom"] == 0
    code, body = mixed.invoke()
    assert code == 503 and body["reason"] == "no-headroom"  # the slot is not resold
    pair["warm"].delay = 0.0
    assert tk.wait_until(lambda: mixed.invoke()[0] == 200, 5)  # lease lapsed


# ── Failover stays inside the deadline, no duplicate effects ─────────────


def test_failover_to_overflow_inside_one_request(pair, mixed_for):
    mixed = mixed_for(pair)
    mixed.admin("overflow", "activate")
    mixed.healthz()
    pair["warm"].fail_status = 500
    code, body = mixed.invoke()
    assert code == 200 and body["text"] == "ok"
    assert len(pair["warm"].hits) + len(pair["overflow"].hits) == 2
    assert len(pair["overflow"].hits) == 1  # exactly one effectful completion
