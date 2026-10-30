"""C09 — the per-pool balancer's identity, auth, drain and bounds contract.

The REAL ``infra/runpod/balancer/balancer.py`` as a process on loopback in
front of in-test replica servers (the ingress DTO shape, configurable
identity / readiness / latency / token / failure). Wrong token, digest,
bundle, model, version and stage are refused (quarantined, never
selected); a missing adapter and the raw paths refuse; all-down is an
honest 503 ``no-capacity``; a slow replica honours the deadline; a
disconnected client is cancelled, not failed over; failover, the admin
drain/resume contract and mixed identity are exercised over real HTTP.
"""

from __future__ import annotations

import json
import socket
import subprocess
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any

import pytest

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import runtime_testkit as tk  # noqa: E402

EXPECTED = {
    "modelId": "aivo-tutor",
    "modelVersion": "1.0.0+test",
    "artifactDigest": tk.WEIGHTS,
    "bundleDigest": None,
    "stage": "shadow",
    "pool": "default-tutoring",
}
UPSTREAM_TOKEN = "upstream-token-value-0001"
INBOUND = "inbound-token-value-0001"
ADMIN = "admin-token-value-0001"


class Replica:
    """An in-test stand-in for one ingress: the aligned DTO, a token gate,
    and knobs for the negative cases. Counts every hit."""

    def __init__(self, **identity: Any) -> None:
        self.identity = {**EXPECTED, **identity}
        self.ready = True
        self.token: str | None = UPSTREAM_TOKEN
        self.delay = 0.0
        self.fail_status: int | None = None
        self.response_identity: dict[str, Any] | None = None
        self.hits: list[dict[str, Any]] = []
        self.deadlines: list[str] = []
        replica = self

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

            def _authorized(self) -> bool:
                return replica.token is None or self.headers.get(tk.TOKEN_HEADER) == replica.token

            def do_GET(self) -> None:
                if self.path == "/ping":
                    self._reply(200, {"status": "ok"})
                    return
                if self.path != "/healthz":
                    self._reply(404, {"error": "not_found"})
                    return
                if not self._authorized():
                    self._reply(401, {"error": "unauthorized"})
                    return
                self._reply(
                    200 if replica.ready else 503,
                    {
                        "status": "ok" if replica.ready else "not-ready",
                        **replica.identity,
                        "readiness": {"ready": replica.ready},
                        "inflight": 0,
                    },
                )

            def do_POST(self) -> None:
                if self.path != "/invoke":
                    self._reply(404, {"error": "not_found"})
                    return
                if not self._authorized():
                    self._reply(401, {"error": "unauthorized"})
                    return
                length = int(self.headers.get("content-length") or 0)
                body = json.loads(self.rfile.read(length) or b"{}")
                replica.hits.append(body)
                replica.deadlines.append(self.headers.get("x-aivo-deadline-ms", ""))
                if replica.delay:
                    time.sleep(replica.delay)
                if replica.fail_status:
                    self._reply(replica.fail_status, {"error": "backend_error"})
                    return
                self._reply(200, {"text": "ok", **(replica.response_identity or replica.identity)})

        self.server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        self.server.daemon_threads = True
        threading.Thread(target=self.server.serve_forever, daemon=True).start()

    @property
    def port(self) -> int:
        return int(self.server.server_address[1])

    @property
    def url(self) -> str:
        return f"http://127.0.0.1:{self.port}"

    def stop(self) -> None:
        self.server.shutdown()
        self.server.server_close()


def balancer_env(replicas: dict[str, Replica], port: int, **extra: str) -> dict[str, str]:
    env = tk.child_env(
        AIVO_BALANCER_PORT=str(port),
        AIVO_BALANCER_UPSTREAMS=",".join(f"{n}={r.url}" for n, r in replicas.items()),
        AIVO_BALANCER_UPSTREAM_TOKEN=UPSTREAM_TOKEN,
        AIVO_BALANCER_EXPECTED_MODEL_ID=EXPECTED["modelId"],
        AIVO_BALANCER_EXPECTED_MODEL_VERSION=EXPECTED["modelVersion"],
        AIVO_BALANCER_EXPECTED_ARTIFACT_DIGEST=EXPECTED["artifactDigest"],
        AIVO_BALANCER_EXPECTED_STAGE=EXPECTED["stage"],
        AIVO_BALANCER_EXPECTED_POOL=EXPECTED["pool"],
        AIVO_BALANCER_INBOUND_TOKEN=INBOUND,
        AIVO_BALANCER_ADMIN_TOKEN=ADMIN,
        AIVO_BALANCER_PROBE_INTERVAL_SECONDS="0.5",
        AIVO_BALANCER_PROBE_TIMEOUT_SECONDS="2",
        AIVO_BALANCER_TIMEOUT_SECONDS="10",
        AIVO_BALANCER_FAILURE_THRESHOLD="2",
        AIVO_BALANCER_COOLDOWN_SECONDS="0.5",
    )
    env.update(extra)
    return env


class Bal:
    def __init__(self, replicas: dict[str, Replica], **extra: str) -> None:
        self.port = tk.free_port()
        self.process = tk.spawn(
            [sys.executable, str(tk.BALANCER)], balancer_env(replicas, self.port, **extra)
        )
        assert tk.wait_until(lambda: tk.http(self.url + "/ping")[0] == 200, 20)

    @property
    def url(self) -> str:
        return f"http://127.0.0.1:{self.port}"

    def healthz(self) -> tuple[int, Any]:
        return tk.http(self.url + "/healthz")

    def invoke(
        self, headers: dict[str, str] | None = None, path: str = "/invoke"
    ) -> tuple[int, Any]:
        return tk.http(
            self.url + path,
            "POST",
            {"prompt": "x"},
            headers={tk.TOKEN_HEADER: INBOUND, **(headers or {})},
        )

    def stop(self) -> None:
        tk.stop(self.process)


@pytest.fixture()
def pair():
    replicas = {"a": Replica(), "b": Replica()}
    yield replicas
    for replica in replicas.values():
        replica.stop()


@pytest.fixture()
def balancer_for():
    started: list[Bal] = []

    def start(replicas: dict[str, Replica], **extra: str) -> Bal:
        bal = Bal(replicas, **extra)
        started.append(bal)
        return bal

    yield start
    for bal in started:
        bal.stop()


def _wait_status(bal: Bal, status: str, timeout: float = 10.0) -> dict[str, Any]:
    holder: dict[str, Any] = {}

    def check() -> bool:
        _code, dto = bal.healthz()
        holder.update(dto or {})
        return bool(dto) and dto.get("status") == status

    assert tk.wait_until(check, timeout), holder
    return holder


# ── Aggregate identity + status vocabulary ──────────────────────────────


def test_healthz_reports_only_eligible_identity_and_the_status_vocabulary(pair, balancer_for):
    bal = balancer_for(pair)
    code, dto = bal.healthz()
    assert code == 200 and dto["status"] == "ok" and dto["eligible"] == 2
    for key, value in EXPECTED.items():
        assert dto[key] == value, key
    assert dto["readiness"] == {"ready": True}
    assert {u["eligibility"] for u in dto["upstreams"].values()} == {"eligible"}

    pair["b"].ready = False
    dto = _wait_status(bal, "degraded-redundancy")
    assert bal.healthz()[0] == 200 and dto["artifactDigest"] == tk.WEIGHTS
    assert dto["upstreams"]["b"]["eligibility"].startswith("unhealthy:not-ready")

    pair["a"].ready = False
    dto = _wait_status(bal, "no-capacity")
    assert bal.healthz()[0] == 503
    assert dto["artifactDigest"] is None and dto["modelId"] is None and dto["stage"] is None
    assert dto["readiness"] == {"ready": False}

    # two healthy replicas that disagree with each other: mixed identity
    pair["a"].ready = pair["b"].ready = True
    pair["a"].identity["artifactDigest"] = "sha256:" + "1" * 64
    pair["b"].identity["artifactDigest"] = "sha256:" + "2" * 64
    dto = _wait_status(bal, "mixed-identity")
    assert bal.healthz()[0] == 503 and dto["mixedArtifacts"] is True and dto["eligible"] == 0


@pytest.mark.parametrize(
    ("field", "value"),
    [
        ("artifactDigest", "sha256:" + "9" * 64),
        ("modelId", "aivo-reasoner"),
        ("modelVersion", "2.0.0"),
        ("stage", "production"),
        ("pool", "advanced-reasoning"),
    ],
)
def test_a_replica_with_the_wrong_identity_is_quarantined_and_never_selected(
    pair, balancer_for, field, value
):
    pair["b"].identity[field] = value
    bal = balancer_for(pair)
    dto = _wait_status(bal, "degraded-redundancy")
    assert dto["upstreams"]["b"]["eligibility"] == f"quarantined:{field}-mismatch"
    assert dto["upstreams"]["a"]["eligibility"] == "eligible"
    for _ in range(6):
        code, out = bal.invoke()
        assert code == 200 and out["artifactDigest"] == tk.WEIGHTS
    assert len(pair["a"].hits) == 6 and pair["b"].hits == []
    # operators can still address the quarantined replica directly
    code, out = tk.http(bal.url + "/replica/b/healthz", headers={tk.TOKEN_HEADER: INBOUND})
    assert code == 200 and out[field] == value


def test_expected_bundle_digest_is_enforced_when_configured(pair, balancer_for):
    pair["a"].identity["bundleDigest"] = tk.BUNDLE
    pair["b"].identity["bundleDigest"] = "sha256:" + "8" * 64
    bal = balancer_for(pair, AIVO_BALANCER_EXPECTED_BUNDLE_DIGEST=tk.BUNDLE)
    dto = _wait_status(bal, "degraded-redundancy")
    assert dto["upstreams"]["b"]["eligibility"] == "quarantined:bundleDigest-mismatch"
    assert dto["bundleDigest"] == tk.BUNDLE


def test_response_identity_drift_quarantines_the_replica_and_fails_over(pair, balancer_for):
    pair["a"].response_identity = {**EXPECTED, "artifactDigest": "sha256:" + "7" * 64}
    bal = balancer_for(pair)
    _wait_status(bal, "ok")
    code, out = bal.invoke()
    assert code == 200 and out["artifactDigest"] == tk.WEIGHTS  # served by b after the drift
    assert len(pair["a"].hits) == 1 and len(pair["b"].hits) == 1
    _code, dto = bal.healthz()
    assert dto["upstreams"]["a"]["eligibility"].startswith(
        "quarantined:response-identity:artifactDigest-mismatch"
    )
    code, out = bal.invoke()
    assert code == 200 and len(pair["b"].hits) == 2 and len(pair["a"].hits) == 1
    # sticky: a healthz that claims the right identity again does not lift it …
    time.sleep(1.2)
    eligibility = bal.healthz()[1]["upstreams"]["a"]["eligibility"]
    assert eligibility.startswith("quarantined:response-identity")
    # … only an operator resume does
    code, out = tk.http(
        bal.url + "/admin/upstreams/a/resume",
        "POST",
        {},
        headers={"x-aivo-balancer-admin-token": ADMIN},
    )
    assert code == 200
    pair["a"].response_identity = None
    _wait_status(bal, "ok")


# ── Auth on both hops ───────────────────────────────────────────────────


def test_wrong_upstream_token_makes_the_replica_unhealthy_not_served(pair, balancer_for):
    pair["b"].token = "another-token"
    bal = balancer_for(pair)
    dto = _wait_status(bal, "degraded-redundancy")
    assert dto["upstreams"]["b"]["eligibility"] == "unhealthy:http-401:auth"
    for _ in range(3):
        assert bal.invoke()[0] == 200
    assert pair["b"].hits == []


def test_inbound_token_is_required_and_rotation_overlaps(pair, balancer_for):
    bal = balancer_for(pair, AIVO_BALANCER_INBOUND_TOKEN=f"{INBOUND},next-inbound-token")
    _wait_status(bal, "ok")
    assert tk.http(bal.url + "/invoke", "POST", {"prompt": "x"})[0] == 401
    assert (
        tk.http(bal.url + "/invoke", "POST", {"prompt": "x"}, headers={tk.TOKEN_HEADER: "wrong"})[0]
        == 401
    )
    assert tk.http(bal.url + "/replica/a/healthz")[0] == 401
    assert tk.http(bal.url + "/healthz")[0] == 200 and tk.http(bal.url + "/ping")[0] == 200
    for token in (INBOUND, "next-inbound-token"):
        assert (
            tk.http(bal.url + "/invoke", "POST", {"prompt": "x"}, headers={tk.TOKEN_HEADER: token})[
                0
            ]
            == 200
        )


# ── Missing adapter, raw paths, all-down ────────────────────────────────


def test_missing_adapter_and_raw_paths_refuse(pair, balancer_for):
    engine_port = tk.free_port()
    bare = tk.spawn_fake_engine(engine_port, "aivo-tutor")  # a raw engine, no ingress
    try:
        assert tk.wait_until(
            lambda: tk.http(f"http://127.0.0.1:{engine_port}/health")[0] == 200, 20
        )
        replicas = {"a": pair["a"], "raw": Replica()}
        replicas["raw"].stop()
        bal = balancer_for(
            replicas,
            AIVO_BALANCER_UPSTREAMS=f"a={pair['a'].url},raw=http://127.0.0.1:{engine_port}",
        )
        dto = _wait_status(bal, "degraded-redundancy")
        assert dto["upstreams"]["raw"]["eligibility"] == "unhealthy:http-404"
        assert bal.invoke()[0] == 200 and pair["a"].hits
        for path in (
            "/v1/chat/completions",
            "/v1/completions",
            "/replica/a/v1/models",
            "/replica/a/v1/chat/completions",
        ):
            assert bal.invoke(path=path)[0] == 404, path
            assert tk.http(bal.url + path, headers={tk.TOKEN_HEADER: INBOUND})[0] == 404, path
    finally:
        tk.stop(bare)


def test_all_replicas_down_is_an_honest_503_no_capacity(balancer_for):
    dead_a, dead_b = Replica(), Replica()
    dead_a.stop()
    dead_b.stop()
    bal = balancer_for({"a": dead_a, "b": dead_b})
    code, dto = bal.healthz()
    assert code == 503 and dto["status"] == "no-capacity" and dto["artifactDigest"] is None
    code, out = bal.invoke()
    assert code == 503 and out["reason"] == "no-capacity" and out["eligible"] == 0


# ── Deadlines, cancellation, failover ───────────────────────────────────


def test_slow_replica_honours_the_deadline(pair, balancer_for):
    pair["a"].delay = pair["b"].delay = 3.0
    bal = balancer_for(pair)
    _wait_status(bal, "ok")
    started = time.monotonic()
    code, out = bal.invoke(headers={"x-aivo-deadline-ms": "600"})
    elapsed = time.monotonic() - started
    assert code == 504 and out["error"] == "deadline-exceeded", out
    assert elapsed < 2.5
    # the remaining budget was forwarded, never a fresh full timeout
    forwarded = [d for d in pair["a"].deadlines + pair["b"].deadlines if d]
    assert forwarded and all(int(d) <= 600 for d in forwarded)


def test_client_disconnect_cancels_and_never_fails_over(pair, balancer_for):
    pair["a"].delay = pair["b"].delay = 2.0
    bal = balancer_for(pair)
    _wait_status(bal, "ok")
    body = json.dumps({"prompt": "x"}).encode()
    with socket.create_connection(("127.0.0.1", bal.port), timeout=5) as sock:
        sock.sendall(
            b"POST /invoke HTTP/1.1\r\nHost: x\r\n"
            + f"{tk.TOKEN_HEADER}: {INBOUND}\r\n".encode()
            + f"content-length: {len(body)}\r\ncontent-type: application/json\r\n\r\n".encode()
            + body
        )
        time.sleep(0.4)  # the upstream call is pending; now the client goes away
    time.sleep(3.0)
    assert (
        len(pair["a"].hits) + len(pair["b"].hits) == 1
    )  # one attempt, no failover for a gone client


def test_failover_on_5xx_and_on_connect_failure(pair, balancer_for):
    pair["a"].fail_status = 500
    bal = balancer_for(pair)
    _wait_status(bal, "ok")
    code, _out = bal.invoke()
    assert code == 200 and len(pair["b"].hits) == 1
    # a 4xx is the caller's problem: passthrough, no retry
    pair["a"].fail_status = None
    pair["b"].fail_status = 422
    pair["a"].stop()  # connect failure on a: fail over to b, whose 422 passes through
    time.sleep(1.0)
    code, _out = bal.invoke()
    assert code in (200, 422)


# ── Admin drain / resume (contract b) ───────────────────────────────────


def test_admin_drain_and_resume_contract(pair, balancer_for):
    bal = balancer_for(pair)
    _wait_status(bal, "ok")
    admin = {"x-aivo-balancer-admin-token": ADMIN}
    assert (
        tk.http(
            bal.url + "/admin/upstreams/a/drain",
            "POST",
            {},
            headers={"x-aivo-balancer-admin-token": "bad"},
        )[0]
        == 401
    )
    assert tk.http(bal.url + "/admin/upstreams/zzz/drain", "POST", {}, headers=admin)[0] == 404
    assert tk.http(bal.url + "/admin/upstreams/a/pause", "POST", {}, headers=admin)[0] == 404
    code, out = tk.http(bal.url + "/admin/upstreams/a/drain", "POST", {}, headers=admin)
    assert code == 200 and out == {
        "upstream": "a",
        "admission": "withdrawn",
        "inflight": 0,
        "phase": "drained",
    }
    _code, dto = bal.healthz()
    assert (
        dto["upstreams"]["a"]["eligibility"] == "withdrawn"
        and dto["upstreams"]["a"]["admission"] == "withdrawn"
    )
    assert dto["status"] == "degraded-redundancy"
    for _ in range(4):
        assert bal.invoke()[0] == 200
    assert pair["a"].hits == [] and len(pair["b"].hits) == 4
    code, out = tk.http(bal.url + "/admin/upstreams/a/resume", "POST", {}, headers=admin)
    assert code == 200 and out == {
        "upstream": "a",
        "admission": "open",
        "inflight": 0,
        "phase": "ready",
    }
    assert bal.healthz()[1]["upstreams"]["a"]["eligibility"] == "eligible"


def test_admin_routes_do_not_exist_without_the_admin_token_env(pair, balancer_for):
    bal = balancer_for(pair, AIVO_BALANCER_ADMIN_TOKEN="")
    assert (
        tk.http(
            bal.url + "/admin/upstreams/a/drain",
            "POST",
            {},
            headers={"x-aivo-balancer-admin-token": ADMIN},
        )[0]
        == 404
    )


# ── Configuration refusals (fail closed before the socket opens) ────────


def _self_check(**env: str) -> tuple[int, list[str]]:
    base = balancer_env(
        {"a": _Stub("http://a.aivo-model-serving.svc.cluster.local:9090")}, tk.free_port()
    )
    base.update(env)
    result = subprocess.run(
        [sys.executable, str(tk.BALANCER), "--self-check"],
        env=base,
        capture_output=True,
        text=True,
        timeout=30,
        check=False,
    )
    return result.returncode, json.loads(result.stdout)["issues"]


class _Stub:
    def __init__(self, url: str) -> None:
        self.url = url


@pytest.mark.parametrize(
    ("env", "marker"),
    [
        (
            {"AIVO_BALANCER_UPSTREAMS": "a=https://pod-9090.proxy.runpod.net/t/secret"},
            "upstream-url-carries-path:a",
        ),
        (
            {"AIVO_BALANCER_UPSTREAMS": "a=http://pod-9090.proxy.runpod.net"},
            "upstream-not-https-off-cluster:a",
        ),
        (
            {
                "AIVO_BALANCER_UPSTREAMS": "a=https://pod-9090.proxy.runpod.net",
                "AIVO_BALANCER_UPSTREAM_TOKEN": "",
            },
            "upstream-token-missing:a",
        ),
        ({"AIVO_BALANCER_CLIENT_CERT_FILE": "/etc/tls/client.crt"}, "client-tls-partial-config"),
        (
            {"AIVO_BALANCER_EXPECTED_ARTIFACT_DIGEST": "sha256:" + "0" * 64},
            "expected-identity-placeholder:AIVO_BALANCER_EXPECTED_ARTIFACT_DIGEST",
        ),
        (
            {"AIVO_BALANCER_EXPECTED_MODEL_VERSION": ""},
            "expected-identity-missing:AIVO_BALANCER_EXPECTED_MODEL_VERSION",
        ),
        (
            {"AIVO_BALANCER_EXPECTED_STAGE": "<set-me:stage>"},
            "expected-identity-placeholder:AIVO_BALANCER_EXPECTED_STAGE",
        ),
        ({"AIVO_BALANCER_UPSTREAMS": ""}, "missing:AIVO_BALANCER_UPSTREAMS"),
    ],
)
def test_configuration_refusals(env, marker):
    code, issues = _self_check(**env)
    assert code == 2 and any(i.startswith(marker) for i in issues), issues


def test_clean_configuration_passes_self_check():
    code, issues = _self_check()
    assert code == 0 and issues == []
