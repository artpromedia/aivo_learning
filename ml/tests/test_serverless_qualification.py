"""Dual-model serverless transport and non-mutating qualification plans."""

from __future__ import annotations

import contextlib
import http.client
import json
import subprocess
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import pytest

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
for directory in (HERE, ROOT / "infra/runpod/balancer", ROOT / "infra/runpod/scripts"):
    sys.path.insert(0, str(directory))

import balancer as bridge  # noqa: E402
import runtime_testkit as tk  # noqa: E402
import serverless_qualification as planner  # noqa: E402
from pool_profiles import profile_for_model, runtime_bounds_configmap  # noqa: E402
from test_balancer_identity import EXPECTED, INBOUND, UPSTREAM_TOKEN  # noqa: E402
from test_runtime_supervisor import Run  # noqa: E402

API_KEY = "test-endpoint-scoped-api-key"


def bridge_env(**overrides):
    return {
        "AIVO_BALANCER_UPSTREAM_MODE": "runpod-serverless",
        "AIVO_BALANCER_UPSTREAMS": "endpoint=https://test-endpoint.api.runpod.ai",
        "AIVO_BALANCER_RUNPOD_API_KEY": API_KEY,
        "AIVO_BALANCER_UPSTREAM_TOKEN_ENDPOINT": UPSTREAM_TOKEN,
        "AIVO_BALANCER_INBOUND_TOKEN": INBOUND,
        "AIVO_BALANCER_EXPECTED_MODEL_ID": EXPECTED["modelId"],
        "AIVO_BALANCER_EXPECTED_MODEL_VERSION": EXPECTED["modelVersion"],
        "AIVO_BALANCER_EXPECTED_ARTIFACT_DIGEST": EXPECTED["artifactDigest"],
        "AIVO_BALANCER_EXPECTED_STAGE": EXPECTED["stage"],
        "AIVO_BALANCER_EXPECTED_POOL": EXPECTED["pool"],
        "AIVO_BALANCER_COLD_START_TIMEOUT_SECONDS": "0.3",
        "AIVO_BALANCER_TIMEOUT_SECONDS": "1",
        "AIVO_BALANCER_MAX_CONCURRENCY": "1",
        **overrides,
    }


class Endpoint:
    def __init__(self, identity):
        self.calls = []
        self.health_status = 200
        self.post_status = 200
        self.health_delay = 0
        self.identity = dict(identity)
        self.response = {"text": "ok", **identity}
        self.forward_url = None
        endpoint = self

        class Handler(BaseHTTPRequestHandler):
            def log_message(self, *_args):
                pass

            def respond(self, status, data):
                raw = json.dumps(data).encode()
                self.send_response(status)
                self.send_header("Content-Length", str(len(raw)))
                self.end_headers()
                with contextlib.suppress(BrokenPipeError, ConnectionResetError):
                    self.wfile.write(raw)

            def authorized(self):
                endpoint.calls.append((self.command, self.path))
                return (
                    self.headers.get("Authorization") == f"Bearer {API_KEY}"
                    and self.headers.get(tk.TOKEN_HEADER) == UPSTREAM_TOKEN
                )

            def do_GET(self):
                if not self.authorized():
                    self.respond(401, {})
                    return
                time.sleep(endpoint.health_delay)
                if endpoint.forward_url:
                    status, data = tk.http(
                        endpoint.forward_url + self.path,
                        headers={tk.TOKEN_HEADER: UPSTREAM_TOKEN},
                    )
                    self.respond(status, data)
                    return
                self.respond(
                    endpoint.health_status,
                    {
                        **endpoint.identity,
                        "readiness": {"ready": True},
                    },
                )

            def do_POST(self):
                body = json.loads(self.rfile.read(int(self.headers.get("Content-Length", "0"))))
                if not self.authorized():
                    self.respond(401, {})
                    return
                if endpoint.forward_url:
                    status, data = tk.http(
                        endpoint.forward_url + self.path,
                        "POST",
                        body,
                        headers={tk.TOKEN_HEADER: UPSTREAM_TOKEN},
                    )
                    self.respond(status, data)
                    return
                self.respond(endpoint.post_status, endpoint.response)

        self.server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        self.server.daemon_threads = True
        threading.Thread(target=self.server.serve_forever, daemon=True).start()
        self.url = f"http://127.0.0.1:{self.server.server_address[1]}"

    def close(self):
        self.server.shutdown()
        self.server.server_close()


@pytest.fixture(params=["aivo-tutor", "aivo-reasoner"])
def serverless(monkeypatch, request):
    profile = profile_for_model(request.param)
    endpoint = Endpoint({**EXPECTED, "modelId": profile.model_id, "pool": profile.pool})
    config = bridge.Config(
        bridge_env(
            AIVO_BALANCER_EXPECTED_MODEL_ID=profile.model_id,
            AIVO_BALANCER_EXPECTED_POOL=profile.pool,
        )
    )
    assert config.issues == []
    # Replace only the network destination after validating the real origin contract.
    config.upstreams["endpoint"].base_url = endpoint.url
    balancer = bridge.Balancer(config)
    monkeypatch.setattr(bridge, "BALANCER", balancer)
    server = ThreadingHTTPServer(("127.0.0.1", 0), bridge.Handler)
    server.daemon_threads = True
    threading.Thread(target=server.serve_forever, daemon=True).start()
    url = f"http://127.0.0.1:{server.server_address[1]}"
    try:
        yield endpoint, balancer, url
    finally:
        balancer._stop.set()
        server.shutdown()
        server.server_close()
        endpoint.close()


def invoke(url, *, traffic="synthetic", headers=None):
    return tk.http(
        url + "/invoke",
        "POST",
        {"prompt": "Explain fractions", "trafficDataClass": traffic},
        headers={tk.TOKEN_HEADER: INBOUND, **(headers or {})},
    )


def test_passive_probes_and_replica_routes_never_wake_worker(serverless):
    endpoint, balancer, url = serverless
    balancer.start_prober()
    for _ in range(3):
        assert tk.http(url + "/ping")[0] == 200
        status, dto = tk.http(url + "/healthz")
        assert status == 503 and dto["readiness"]["ready"] is False
    assert tk.http(url + "/replica/endpoint/healthz", headers={tk.TOKEN_HEADER: INBOUND})[0] == 404
    assert endpoint.calls == []


def test_request_deadline_bounds_incomplete_upload_without_waking(serverless):
    endpoint, _balancer, url = serverless
    connection = http.client.HTTPConnection(url.removeprefix("http://"), timeout=2)
    try:
        connection.putrequest("POST", "/invoke")
        connection.putheader(tk.TOKEN_HEADER, INBOUND)
        connection.putheader("Content-Length", "100")
        connection.putheader("x-aivo-deadline-ms", "50")
        connection.endheaders()
        started = time.monotonic()
        response = connection.getresponse()
        assert response.status == 504
        assert json.loads(response.read())["error"] == "deadline-exceeded"
        assert time.monotonic() - started < 1
        assert endpoint.calls == []
    finally:
        connection.close()


def test_authenticated_synthetic_invoke_wakes_checks_and_forwards_once(serverless):
    endpoint, balancer, url = serverless
    status, dto = invoke(url)
    assert status == 200 and dto["artifactDigest"] == tk.WEIGHTS
    assert endpoint.calls == [("GET", "/healthz"), ("POST", "/invoke")]
    assert balancer.healthz()[0] == 200
    balancer.upstreams["endpoint"].probed_at -= balancer.config.probe_interval + 1
    status, dto = balancer.healthz()
    assert status == 503 and dto["artifactDigest"] is None
    assert dto["upstreams"]["endpoint"]["eligibility"] == "unverified-idle"
    assert len(endpoint.calls) == 2


def test_serverless_bridge_to_real_supervised_ingress_and_fake_engine(serverless, tmp_path):
    endpoint, balancer, url = serverless
    profile = profile_for_model(endpoint.identity["modelId"])
    bounds = runtime_bounds_configmap(profile)
    run = Run(
        tmp_path,
        token=UPSTREAM_TOKEN,
        extra=["--serverless-health-port", str(tk.free_port())],
        target_overrides={
            "modelId": profile.model_id,
            "pool": profile.pool,
            "bounds": bounds,
        },
    )
    try:
        assert tk.wait_until(
            lambda: (
                tk.http(run.url + "/healthz", headers={tk.TOKEN_HEADER: UPSTREAM_TOKEN})[0] == 200
            ),
            60,
        ), run.events()
        endpoint.forward_url = run.url
        balancer.config.forward_timeout = 10
        status, dto = invoke(url)
        assert status == 200, dto
        assert dto["modelId"] == profile.model_id
        assert dto["modelVersion"] == run.target["modelVersion"]
        assert dto["artifactDigest"] == tk.WEIGHTS
        assert dto["deploymentId"] == run.target["deploymentId"]
        target = planner.load_release_target(run.target_path)
        runtime_config = target.vllm_runtime_config("/models")
        assert runtime_config.max_model_len == profile.max_model_len
        assert runtime_config.quantization == profile.quantization
        assert target.runtime_bounds().max_output_tokens == profile.max_output_tokens
        assert target.runtime_bounds().default_thinking_mode == profile.default_thinking_mode
    finally:
        run.process.terminate()
        run.wait_exit(40)
        run.close()


@pytest.mark.parametrize("traffic", [None, "real", "real_learner", "mirrored_learner"])
def test_missing_auth_and_real_traffic_do_not_wake_worker(serverless, traffic):
    endpoint, _balancer, url = serverless
    assert invoke(url, headers={tk.TOKEN_HEADER: "wrong"})[0] == 401
    assert invoke(url, traffic=traffic)[0] == 403
    assert endpoint.calls == []


def test_bad_health_identity_never_receives_prompt(serverless):
    endpoint, _balancer, url = serverless
    endpoint.identity["modelId"] = "aivo-educore"
    assert invoke(url)[0] == 503
    assert endpoint.calls == [("GET", "/healthz")]


def test_other_pool_health_never_receives_prompt(serverless):
    endpoint, _balancer, url = serverless
    other = profile_for_model(
        "aivo-reasoner" if endpoint.identity["modelId"] == "aivo-tutor" else "aivo-tutor"
    )
    endpoint.identity.update(modelId=other.model_id, pool=other.pool)
    assert invoke(url)[0] == 503
    assert endpoint.calls == [("GET", "/healthz")]


def test_generation_failure_is_not_retried(serverless):
    endpoint, _balancer, url = serverless
    endpoint.post_status = 503
    assert invoke(url)[0] == 502
    assert endpoint.calls == [("GET", "/healthz"), ("POST", "/invoke")]


def test_incomplete_response_identity_is_sticky_quarantined(serverless):
    endpoint, balancer, url = serverless
    del endpoint.response["modelVersion"]
    assert invoke(url)[0] == 502
    assert balancer.upstreams["endpoint"].quarantine_sticky is True
    calls = list(endpoint.calls)
    assert invoke(url)[0] == 503
    assert endpoint.calls == calls


def test_drained_endpoint_does_not_wake(serverless):
    endpoint, balancer, url = serverless
    balancer.admin("endpoint", "drain")
    assert invoke(url)[0] == 503
    assert endpoint.calls == []


def test_cold_start_respects_caller_deadline_and_never_posts(serverless):
    endpoint, _balancer, url = serverless
    endpoint.health_delay = 1
    started = time.monotonic()
    status, _dto = invoke(url, headers={"x-aivo-deadline-ms": "150"})
    elapsed = time.monotonic() - started
    assert status == 504
    assert elapsed < 0.8
    assert endpoint.calls == [("GET", "/healthz")]


def test_queue_wait_is_part_of_serverless_deadline(serverless):
    endpoint, balancer, url = serverless
    balancer._concurrency.acquire()
    try:
        started = time.monotonic()
        assert invoke(url, headers={"x-aivo-deadline-ms": "100"})[0] == 504
        assert time.monotonic() - started < 0.5
        assert endpoint.calls == []
    finally:
        balancer._concurrency.release()


@pytest.mark.parametrize(
    "overrides,issue",
    [
        ({"AIVO_BALANCER_RUNPOD_API_KEY": ""}, "missing:AIVO_BALANCER_RUNPOD_API_KEY"),
        ({"AIVO_BALANCER_INBOUND_TOKEN": ""}, "serverless-inbound-token-required"),
        (
            {"AIVO_BALANCER_EXPECTED_MODEL_ID": "aivo-reasoner"},
            "serverless-qualification-dual-model-shadow-only",
        ),
        (
            {"AIVO_BALANCER_EXPECTED_STAGE": "production"},
            "serverless-qualification-dual-model-shadow-only",
        ),
        (
            {"AIVO_BALANCER_EXPECTED_POOL": "advanced-reasoning"},
            "serverless-qualification-dual-model-shadow-only",
        ),
        (
            {
                "AIVO_BALANCER_EXPECTED_MODEL_ID": "aivo-reasoner",
                "AIVO_BALANCER_EXPECTED_POOL": "advanced-reasoning",
                "AIVO_BALANCER_EXPECTED_STAGE": "production",
            },
            "serverless-qualification-dual-model-shadow-only",
        ),
        ({"AIVO_BALANCER_COLD_START_TIMEOUT_SECONDS": "121"}, "serverless-cold-start-bound"),
        (
            {"AIVO_BALANCER_UPSTREAMS": "endpoint=https://api.openai.com"},
            "serverless-endpoint-origin-invalid",
        ),
        (
            {"AIVO_BALANCER_UPSTREAMS": "endpoint=https://x.api.runpod.ai.evil.example"},
            "serverless-endpoint-origin-invalid",
        ),
        (
            {"AIVO_BALANCER_UPSTREAMS": "endpoint=http://localhost"},
            "serverless-endpoint-origin-invalid",
        ),
        (
            {
                "AIVO_BALANCER_UPSTREAMS": "a=https://a.api.runpod.ai,b=https://b.api.runpod.ai",
                "AIVO_BALANCER_UPSTREAM_TOKEN": UPSTREAM_TOKEN,
            },
            "serverless-qualification-one-endpoint",
        ),
    ],
)
def test_serverless_config_fails_closed(overrides, issue):
    config = bridge.Config(bridge_env(**overrides))
    assert any(item.startswith(issue) for item in config.issues), config.issues


def plan_target(tmp_path, **overrides):
    target = tk.release_target_document(
        storageBindings=[
            {
                "resourceId": "test-volume",
                "dataCenterId": "US-TEST-1",
                "accessMode": "ro",
                "mountPath": "/runpod-volume",
            }
        ],
        **overrides,
    )
    path = tmp_path / "target.json"
    path.write_text(json.dumps(target))
    return path


@pytest.mark.parametrize("model_id", ["aivo-tutor", "aivo-reasoner"])
def test_plan_pins_zero_idle_one_worker_and_passive_bridge_readiness(tmp_path, model_id):
    runtime_profile = profile_for_model(model_id)
    path = plan_target(
        tmp_path,
        modelId=model_id,
        pool=runtime_profile.pool,
        bounds=runtime_bounds_configmap(runtime_profile),
    )
    plan = planner.render_plan(path, "test-endpoint")
    profile = plan["profile"]
    assert profile["workersMin"] == 0 and profile["workersMax"] == 1
    assert profile["gpuCount"] == 1 and profile["idleTimeout"] == 5
    assert profile["endpointType"] == "load-balancing"
    assert profile["stage"] == "shadow" and profile["trafficDataClass"] == "synthetic"
    assert plan["applyEnabled"] is False and plan["status"] == "HOLD"
    assert profile["modelId"] == model_id and profile["pool"] == runtime_profile.pool
    artifact_dir = "/runpod-volume/aivo-serverless/" + model_id.removeprefix("aivo-")
    assert artifact_dir + "/release-target.json" in plan["worker"]["command"]
    assert artifact_dir + "/snapshot.approved.json" in plan["worker"]["command"]
    assert plan["worker"]["env"] == {
        "PORT": "9090",
        "PORT_HEALTH": "9091",
        "HEALTH_CHECK_PATH": "/ping",
        "AIVO_RUNTIME_IMAGE_DIGEST": plan["worker"]["image"].rsplit("@", 1)[1],
    }
    assert plan["balancer"]["readinessProbe"]["httpGet"]["path"] == "/ping"
    assert plan["qualificationGatewayEnv"] == {
        "AIVO_MODEL_RUNTIME_TIMEOUT_SECONDS": "150",
        "AIVO_GATEWAY_TOTAL_DEADLINE_SECONDS": "160",
    }
    assert plan["balancer"]["env"]["AIVO_BALANCER_UPSTREAMS"] == (
        "endpoint=https://test-endpoint.api.runpod.ai"
    )
    config = bridge.Config(
        {
            **plan["balancer"]["env"],
            "AIVO_BALANCER_INBOUND_TOKEN": INBOUND,
            "AIVO_BALANCER_UPSTREAM_TOKEN_ENDPOINT": UPSTREAM_TOKEN,
            "AIVO_BALANCER_RUNPOD_API_KEY": API_KEY,
        }
    )
    assert config.issues == []
    result = subprocess.run(
        [sys.executable, str(Path(planner.__file__)), "--release-target", str(path)],
        capture_output=True,
        text=True,
        check=False,
    )
    assert result.returncode == 3
    assert json.loads(result.stdout)["status"] == "HOLD"
    assert API_KEY not in result.stdout and UPSTREAM_TOKEN not in result.stdout


@pytest.mark.parametrize(
    "overrides",
    [
        {"modelId": "aivo-educore"},
        {"modelId": "aivo-reasoner"},
        {"modelId": "aivo-reasoner", "pool": "advanced-reasoning"},
        {"stage": "canary"},
        {"snapshotPath": "../outside"},
        {"gpu": {"profile": "rtx-6000-ada-48gb"}},
    ],
)
def test_plan_refuses_unqualified_targets(tmp_path, overrides):
    with pytest.raises(planner.ReleaseTargetError):
        planner.render_plan(plan_target(tmp_path, **overrides))
