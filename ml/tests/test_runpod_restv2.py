"""RunPod REST v2 transport contract tests (C01).

A LOCAL ``http.server`` fake stands in for ``api.runpod.io`` (loopback
http is the one non-https base the client accepts). Every request the
client sends is recorded, so the nested v2 request shapes, the auth
header, pagination, actions, error envelopes, retries and the lost-
response path are asserted against real bytes on a socket — no mocks of
``urllib``. A fake transport proves ADAPTER behaviour only; it is never a
GPU/runtime qualification receipt.
"""

from __future__ import annotations

import contextlib
import copy
import json
import socket
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

import pytest

REPO_ROOT = Path(__file__).resolve().parents[2]
for extra in (REPO_ROOT / "infra" / "runpod",):
    if str(extra) not in sys.path:
        sys.path.insert(0, str(extra))

from aivo_runpod.client import (  # noqa: E402
    POD_RECORD_KEYS,
    RunPodClient,
    RunPodNotSent,
    RunPodProviderError,
    RunPodResponseLost,
    RunPodUnavailable,
)
from aivo_runpod.restv2 import (  # noqa: E402
    CONTRACT_PATH,
    REDACTED,
    RunPodRestV2Client,
    build_create_body,
    get_path,
    load_contract,
    normalize_gpu_availability,
    normalize_pod,
    scrub_env,
    set_path,
)

TEST_KEY = "rpa_TESTKEY0123456789abcdefXYZ"
DIGEST = "sha256:" + "d" * 64
IMAGE = f"ghcr.io/artpromedia/aivo-ali-inference@{DIGEST}"


def spec(**overrides):
    base = {
        "name": "aivo-ali-inference-tutor-a",
        "imageName": IMAGE,
        "gpuTypeId": "NVIDIA A100 80GB PCIe",
        "gpuCount": 1,
        "cloudType": "SECURE",
        "dataCenterIds": ["US-KS-2"],
        "containerDiskGb": 80,
        "networkVolumeId": "vol-kans-tutor-a",
        "volumeMountPath": "/models",
        "volumeReadOnly": True,
        "volumeKind": "network-volume",
        "storagePolicy": {"bindings": [], "providerEnforced": False},
        "interruptible": False,
        "ports": [],
        "portPolicies": [],
        "costCeilingUsdPerHour": 2.5,
        "spendControls": {"maxRunHours": 0},
        "principal": "aivo-model-inference-ro",
        "env": {
            "AIVO_POOL": "default-tutoring",
            "AIVO_RUNTIME_PROXY_TOKEN": "{{ RUNPOD_SECRET_AIVO_RUNTIME_PROXY_TOKEN }}",
        },
    }
    base.update(overrides)
    return base


def pod_record(**overrides):
    record = {
        "id": "pod-0001",
        "name": "aivo-ali-inference-tutor-a",
        "status": "PROVISIONING",
        "actions": ["stop", "terminate"],
        "image": IMAGE,
        "args": "",
        "disk": 80,
        "env": {
            "AIVO_POOL": "default-tutoring",
            "AIVO_IDEMPOTENCY_KEY": "aivo-ali-inference-tutor-a-v1",
            "AIVO_RUNTIME_PROXY_TOKEN": "{{ RUNPOD_SECRET_AIVO_RUNTIME_PROXY_TOKEN }}",
            "HF_TOKEN": "hf_abcdefghijklmnopqrstuvwxyz",
            "AIVO_MAX_OUTPUT_TOKENS": "2048",
        },
        "ports": ["8000/http"],
        "registry": "reg-1",
        "mounts": {"network": [{"volumeId": "vol-kans-tutor-a", "path": "/models"}]},
        "gpu": {"id": "NVIDIA A100 80GB PCIe", "count": 1, "vcpuCount": 8, "memory": 32},
        "cloud": "SECURE",
        "dataCenterId": "US-KS-2",
        "cudaVersion": "12.8",
        "ssh": {
            "proxy": {"host": "ssh.runpod.io", "port": 22, "username": "x", "command": "ssh"},
            "direct": None,
        },
        "template": None,
        "cost": 1.64,
        "locked": False,
        "globalNetworking": {"enabled": False, "ip": "10.0.0.5"},
        "runtime": {
            "ports": [{"private": 8000, "public": 40001, "type": "http", "ip": "203.0.113.9"}]
        },
        "createdAt": "2026-09-22T00:00:00Z",
        "startedAt": None,
    }
    record.update(overrides)
    return record


def problem(status, title, detail, **extra):
    return {
        "status": status,
        "json": {"title": title, "status": status, "detail": detail, **extra},
        "problem": True,
    }


# ── the local v2 fake ─────────────────────────────────────────────────


class V2State:
    def __init__(self):
        self.routes: dict[tuple[str, str], list[dict]] = {}
        self.requests: list[dict] = []
        self.lock = threading.Lock()

    def route(self, method, path, *responses):
        self.routes[(method, path)] = list(responses)


def _make_handler(state: V2State):
    class Handler(BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"

        def log_message(self, *_args):  # quiet
            return

        def _handle(self):
            parsed = urlsplit(self.path)
            length = int(self.headers.get("Content-Length") or 0)
            body = self.rfile.read(length) if length else b""
            with state.lock:
                state.requests.append(
                    {
                        "method": self.command,
                        "path": parsed.path,
                        "query": {
                            k: v[0] if len(v) == 1 else v for k, v in parse_qs(parsed.query).items()
                        },
                        "body": json.loads(body) if body else None,
                        "auth": self.headers.get("Authorization"),
                        "contentType": self.headers.get("Content-Type"),
                    }
                )
                queue = state.routes.get((self.command, parsed.path))
                if not queue:
                    response = {
                        "status": 404,
                        "json": {
                            "title": "Not Found",
                            "status": 404,
                            "detail": f"no route {self.command} {parsed.path}",
                        },
                        "problem": True,
                    }
                elif len(queue) > 1:
                    response = queue.pop(0)
                else:
                    response = queue[0]
            behaviour = response.get("behaviour")
            if behaviour == "sleep":
                time.sleep(float(response.get("seconds", 1.0)))
            if behaviour == "drop":
                self.close_connection = True
                with contextlib.suppress(OSError):
                    self.connection.shutdown(socket.SHUT_RDWR)
                return
            payload = response.get("json")
            data = json.dumps(payload).encode("utf-8") if payload is not None else b""
            self.send_response(int(response["status"]))
            for key, value in (response.get("headers") or {}).items():
                self.send_header(key, value)
            if data:
                self.send_header(
                    "Content-Type",
                    "application/problem+json" if response.get("problem") else "application/json",
                )
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            if data:
                self.wfile.write(data)

        do_GET = do_POST = do_DELETE = do_PATCH = _handle

    return Handler


@pytest.fixture
def v2():
    state = V2State()
    server = ThreadingHTTPServer(("127.0.0.1", 0), _make_handler(state))
    server.daemon_threads = True
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    host, port = server.server_address[:2]
    try:
        yield state, f"http://{host}:{port}/v2"
    finally:
        server.shutdown()
        server.server_close()


@pytest.fixture
def client(v2, monkeypatch):
    _state, base = v2
    monkeypatch.setenv("AIVO_RUNPOD_API_KEY", TEST_KEY)
    # the program images are private: a create needs a pull credential
    monkeypatch.setenv("RUNPOD_REGISTRY_AUTH_ID", "reg-1")
    sleeps: list[float] = []
    instance = RunPodRestV2Client(base, timeout=2.0, sleep=sleeps.append)
    instance.sleeps = sleeps  # type: ignore[attr-defined]
    return instance


def _reqs(state, method=None, path=None):
    return [
        r
        for r in state.requests
        if (method is None or r["method"] == method) and (path is None or r["path"] == path)
    ]


# ── the pinned contract ───────────────────────────────────────────────


def test_contract_is_pinned_to_the_documented_v2_shapes():
    contract = load_contract(CONTRACT_PATH)
    assert contract["kind"] == "aivo.runpod-restv2-contract/1"
    assert contract["baseUrl"] == "https://api.runpod.io/v2"
    assert "fetched: yes" in contract["schemaSource"] and "openapi.json" in contract["schemaSource"]
    assert contract["v1"]["retirementDate"] == "2026-11-15"
    ops = contract["operations"]
    assert ops["createPod"] == {
        "method": "POST",
        "path": "/pods",
        "success": [201, 200],
        "timeout": "createPod",
        # P09: a create is never re-sent by the transport; only these
        # statuses are a refusal that proves nothing was applied
        "writeSafety": "not-idempotent",
        "definitiveRefusalStatuses": [400, 401, 403, 404, 409, 422],
    }
    assert ops["podAction"]["writeSafety"] == "convergent"
    assert ops["deletePod"]["writeSafety"] == "convergent"
    assert contract["providerIdempotency"]["createPodIdempotencyKeySupported"] is False
    reconciliation = contract["createReconciliation"]
    assert reconciliation["minEmptyReads"] >= 2 and reconciliation["visibilityWindowSeconds"] > 0
    assert reconciliation["maxCreateAttempts"] >= 1
    assert ops["podAction"]["path"] == "/pods/{id}/action" and ops["podAction"]["actions"] == [
        "start",
        "stop",
        "restart",
        "terminate",
    ]
    assert (
        ops["listNetworkVolumes"]["path"] == "/network-volumes"
        and ops["listNetworkVolumes"]["listKey"] == "networkVolumes"
    )
    assert ops["getRegistry"]["path"] == "/registries/{id}"
    assert ops["gpuCatalog"]["path"] == "/catalog/gpus/{id}"
    assert (
        contract["pagination"]["cursorParam"] == "cursor"
        and contract["pagination"]["nextCursorKeys"][0] == "nextCursor"
    )
    assert contract["createRequest"]["unevaluatedProperties"] is False
    assert contract["createRequest"]["fields"]["gpu.id"] == "gpuTypeId"
    assert "volumeInGb" not in json.dumps(contract["createRequest"]["fields"])
    assert contract["problem"]["fields"] == ["title", "status", "detail", "errors"]
    assert contract["retry"]["maxAttempts"] == 3 and contract["retry"]["safeMethods"] == ["GET"]


def test_client_implements_the_provider_protocol_exactly():
    protocol_methods = {n for n in dir(RunPodClient) if not n.startswith("_")}
    for name in protocol_methods:
        assert callable(getattr(RunPodRestV2Client, name, None)), name
    assert not hasattr(RunPodRestV2Client, "update_pod")  # drain never maps to an update/resume
    for expected in (
        "stop_pod",
        "start_pod",
        "delete_pod",
        "get_network_volume",
        "list_network_volumes",
        "gpu_availability",
        "get_registry_auth",
    ):
        assert expected in protocol_methods


def test_base_url_policy_https_only_except_loopback(monkeypatch):
    monkeypatch.delenv("AIVO_RUNPOD_REST_BASE", raising=False)
    assert RunPodRestV2Client().base_url == "https://api.runpod.io/v2"
    assert RunPodRestV2Client("http://127.0.0.1:1/v2").base_url == "http://127.0.0.1:1/v2"
    with pytest.raises(ValueError, match="rest-base-not-https"):
        RunPodRestV2Client("http://api.runpod.io/v2")
    monkeypatch.setenv("AIVO_RUNPOD_REST_BASE", "https://staging.example.invalid/v2/")
    assert RunPodRestV2Client().base_url == "https://staging.example.invalid/v2"


def test_missing_key_is_unavailable_before_any_request(v2, monkeypatch):
    state, base = v2
    monkeypatch.delenv("AIVO_RUNPOD_API_KEY", raising=False)
    client = RunPodRestV2Client(base, timeout=1.0, sleep=lambda _s: None)
    with pytest.raises(RunPodUnavailable, match="AIVO_RUNPOD_API_KEY"):
        client.get_pod("pod-0001")
    with pytest.raises(RunPodUnavailable):
        client.create_pod(spec(), "k")
    assert state.requests == []


# ── create ────────────────────────────────────────────────────────────


def test_create_pod_sends_the_nested_v2_body_and_normalizes_the_response(v2, client):
    state, _ = v2
    state.route(
        "GET",
        "/v2/pods",
        {
            "status": 200,
            "json": {"pods": [], "pagination": {"nextCursor": None, "hasNextPage": False}},
        },
    )
    state.route("POST", "/v2/pods", {"status": 201, "json": pod_record()})
    record = client.create_pod(
        spec(
            registryAuthId="reg-1", ports=[8000], portPolicies=[{"port": 8000, "protocol": "http"}]
        ),
        "aivo-ali-inference-tutor-a-v1",
    )
    post = _reqs(state, "POST", "/v2/pods")
    assert len(post) == 1
    body = post[0]["body"]
    assert post[0]["auth"] == f"Bearer {TEST_KEY}" and post[0]["contentType"] == "application/json"
    assert body["name"] == "aivo-ali-inference-tutor-a" and body["image"] == IMAGE
    assert body["cloud"] == "SECURE" and body["gpu"] == {"id": "NVIDIA A100 80GB PCIe", "count": 1}
    assert body["dataCenterIds"] == ["US-KS-2"] and body["disk"] == 80
    assert body["mounts"] == {"network": [{"volumeId": "vol-kans-tutor-a", "path": "/models"}]}
    assert body["registry"] == "reg-1" and body["ports"] == ["8000/http"]
    assert body["env"]["AIVO_IDEMPOTENCY_KEY"] == "aivo-ali-inference-tutor-a-v1"
    assert body["env"]["AIVO_RUNTIME_PROXY_TOKEN"] == "{{ RUNPOD_SECRET_AIVO_RUNTIME_PROXY_TOKEN }}"
    # v1 flat keys and posture-only spec keys never reach the wire
    for forbidden in (
        "gpuTypeIds",
        "gpuCount",
        "containerDiskInGb",
        "networkVolumeId",
        "volumeInGb",
        "containerRegistryAuthId",
        "volumeReadOnly",
        "spendControls",
        "principal",
        "storagePolicy",
        "costCeilingUsdPerHour",
        "portPolicies",
    ):
        assert forbidden not in body, forbidden
    # normalized record: the contract keys, flattened
    assert set(record) == set(POD_RECORD_KEYS)
    assert record["desiredStatus"] == "RUNNING" and record["status"] == "PROVISIONING"
    assert record["gpuTypeId"] == "NVIDIA A100 80GB PCIe" and record["gpuCount"] == 1
    assert (
        record["networkVolumeId"] == "vol-kans-tutor-a" and record["volumeMountPath"] == "/models"
    )
    assert (
        record["containerDiskInGb"] == 80
        and record["costPerHr"] == 1.64
        and record["ports"] == ["8000/http"]
    )
    assert record["idempotencyKey"] == "aivo-ali-inference-tutor-a-v1"
    assert (
        record["env"]["AIVO_RUNTIME_PROXY_TOKEN"] == "{{ RUNPOD_SECRET_AIVO_RUNTIME_PROXY_TOKEN }}"
    )
    assert (
        record["env"]["HF_TOKEN"] == REDACTED and record["env"]["AIVO_MAX_OUTPUT_TOKENS"] == "2048"
    )
    text = json.dumps(record)
    assert "203.0.113.9" not in text and "ssh.runpod.io" not in text and "hf_abcdef" not in text


def test_create_pod_is_idempotent_by_key_and_never_uses_an_ambient_volume(v2, client, monkeypatch):
    state, _ = v2
    monkeypatch.setenv("RUNPOD_NETWORK_VOLUME_ID", "vol-AMBIENT")
    existing = pod_record(status="RUNNING")
    state.route(
        "GET",
        "/v2/pods",
        {
            "status": 200,
            "json": {"pods": [existing], "pagination": {"nextCursor": None, "hasNextPage": False}},
        },
    )
    state.route("POST", "/v2/pods", {"status": 201, "json": pod_record(id="pod-0002")})
    record = client.create_pod(spec(), "aivo-ali-inference-tutor-a-v1")
    assert record["id"] == "pod-0001" and _reqs(state, "POST") == []
    # a different key creates; the volume comes from the SPEC, never the env
    client.create_pod(spec(networkVolumeId=None), "aivo-ali-inference-tutor-a-v2")
    body = _reqs(state, "POST", "/v2/pods")[0]["body"]
    assert "mounts" not in body and "vol-AMBIENT" not in json.dumps(body)


def test_a_private_image_without_a_registry_credential_is_refused_before_any_request(
    v2, client, monkeypatch
):
    state, _ = v2
    monkeypatch.delenv("RUNPOD_REGISTRY_AUTH_ID")
    with pytest.raises(RunPodNotSent, match="private registry"):
        client.create_pod(spec(), "aivo-ali-inference-tutor-a-v1")
    assert state.requests == [], "a create without a pull credential reached the provider"
    state.route(
        "GET",
        "/v2/pods",
        {
            "status": 200,
            "json": {"pods": [], "pagination": {"nextCursor": None, "hasNextPage": False}},
        },
    )
    state.route("POST", "/v2/pods", {"status": 201, "json": pod_record()})
    client.create_pod(spec(registryAuthId="reg-spec"), "aivo-ali-inference-tutor-a-v2")
    monkeypatch.setenv("RUNPOD_REGISTRY_AUTH_ID", "reg-env")
    client.create_pod(spec(), "aivo-ali-inference-tutor-a-v3")
    monkeypatch.delenv("RUNPOD_REGISTRY_AUTH_ID")
    client.create_pod(
        spec(imageName=f"docker.io/library/python@{DIGEST}"), "aivo-ali-inference-tutor-a-v4"
    )
    bodies = [r["body"] for r in _reqs(state, "POST", "/v2/pods")]
    assert [b.get("registry") for b in bodies] == ["reg-spec", "reg-env", None]


def test_build_create_body_persistent_mount_and_refusals():
    body = build_create_body(spec(networkVolumeId=None, volumeGb=200), "k")
    assert body["mounts"] == {"persistent": {"size": 200, "path": "/models"}}
    with pytest.raises(ValueError, match="unknown-cloud-type"):
        build_create_body(spec(cloudType="SPOT"), "k")
    with pytest.raises(ValueError, match="create-body-missing:image"):
        build_create_body(spec(imageName=""), "k")
    body = build_create_body(spec(cloudType="SECURE_CLOUD"), "k")
    assert body["cloud"] == "SECURE"


# ── read / list / pagination ──────────────────────────────────────────


def test_get_pod_maps_404_to_none_and_normalizes(v2, client):
    state, _ = v2
    state.route("GET", "/v2/pods/pod-0001", {"status": 200, "json": pod_record(status="EXITED")})
    state.route("GET", "/v2/pods/missing", problem(404, "Not Found", "pod not found"))
    record = client.get_pod("pod-0001")
    assert record is not None and record["desiredStatus"] == "EXITED"
    assert client.get_pod("missing") is None
    assert client.sleeps == []  # type: ignore[attr-defined]


def test_list_pods_follows_cursor_pagination_across_three_pages(v2, client):
    state, _ = v2
    state.route(
        "GET",
        "/v2/pods",
        {
            "status": 200,
            "json": {
                "pods": [pod_record(id="a", name="aivo-ali-inference-tutor-a")],
                "pagination": {"nextCursor": "c2", "hasNextPage": True},
            },
        },
        {
            "status": 200,
            "json": {
                "pods": [pod_record(id="b", name="aivo-ali-inference-tutor-b")],
                "pagination": {"nextCursor": "c3", "hasNextPage": True},
            },
        },
        {
            "status": 200,
            "json": {
                "pods": [pod_record(id="c", name="aivo-ali-training-a100")],
                "pagination": {"nextCursor": None, "hasNextPage": False},
            },
        },
    )
    records = client.list_pods("aivo-ali-inference")
    assert [r["id"] for r in records] == ["a", "b"]
    queries = [r["query"] for r in _reqs(state, "GET", "/v2/pods")]
    assert len(queries) == 3
    assert (
        "cursor" not in queries[0] and queries[1]["cursor"] == "c2" and queries[2]["cursor"] == "c3"
    )
    assert all(q["limit"] == "100" and q["includeClusterPods"] == "false" for q in queries)


def test_pagination_refuses_a_repeated_cursor_and_a_page_cap(v2, client, monkeypatch):
    state, base = v2
    state.route(
        "GET",
        "/v2/pods",
        {
            "status": 200,
            "json": {"pods": [], "pagination": {"nextCursor": "loop", "hasNextPage": True}},
        },
    )
    with pytest.raises(RunPodUnavailable, match="cursor repeated"):
        client.list_pods()
    contract = copy.deepcopy(load_contract())
    contract["pagination"]["pageCap"] = 2
    capped = RunPodRestV2Client(base, contract=contract, timeout=2.0, sleep=lambda _s: None)
    state.requests.clear()
    state.route(
        "GET",
        "/v2/pods",
        {
            "status": 200,
            "json": {"pods": [], "pagination": {"nextCursor": "p2", "hasNextPage": True}},
        },
        {
            "status": 200,
            "json": {"pods": [], "pagination": {"nextCursor": "p3", "hasNextPage": True}},
        },
        {
            "status": 200,
            "json": {"pods": [], "pagination": {"nextCursor": "p4", "hasNextPage": True}},
        },
    )
    with pytest.raises(RunPodUnavailable, match="page cap"):
        capped.list_pods()
    assert len(_reqs(state, "GET", "/v2/pods")) == 2


def test_list_accepts_the_alternate_next_key_and_a_bare_envelope(v2, client):
    state, _ = v2
    state.route(
        "GET",
        "/v2/pods",
        {"status": 200, "json": {"pods": [pod_record(id="a")], "next": "n2"}},
        {"status": 200, "json": {"pods": [pod_record(id="b")]}},
    )
    assert [r["id"] for r in client.list_pods()] == ["a", "b"]


# ── actions / delete ──────────────────────────────────────────────────


def test_stop_start_delete_are_explicit_actions(v2, client):
    state, _ = v2
    state.route(
        "POST",
        "/v2/pods/pod-0001/action",
        {"status": 200, "json": pod_record(status="EXITED")},
        {"status": 204},
        {"status": 200, "json": pod_record(status="RUNNING")},
    )
    state.route("GET", "/v2/pods/pod-0001", {"status": 200, "json": pod_record(status="EXITED")})
    state.route("DELETE", "/v2/pods/pod-0001", {"status": 204})
    stopped = client.stop_pod("pod-0001")
    assert stopped["desiredStatus"] == "EXITED"
    stopped_again = client.stop_pod("pod-0001")  # 204 → the record is re-read
    assert stopped_again["desiredStatus"] == "EXITED" and stopped_again["id"] == "pod-0001"
    started = client.start_pod("pod-0001")
    assert started["desiredStatus"] == "RUNNING"
    bodies = [r["body"] for r in _reqs(state, "POST", "/v2/pods/pod-0001/action")]
    assert bodies == [{"action": "stop"}, {"action": "stop"}, {"action": "start"}]
    deleted = client.delete_pod("pod-0001")
    assert deleted["desiredStatus"] == "TERMINATED" and deleted["id"] == "pod-0001"
    assert _reqs(state, "DELETE", "/v2/pods/pod-0001")[0]["body"] is None
    with pytest.raises(ValueError, match="unknown-pod-action"):
        client._action("pod-0001", "reset")


def test_action_conflict_and_delete_conflict_are_provider_errors(v2, client):
    state, _ = v2
    state.route(
        "POST",
        "/v2/pods/pod-0001/action",
        problem(409, "Conflict", "pod is already stopped", errors=["state:EXITED"]),
    )
    state.route("DELETE", "/v2/pods/pod-0001", problem(409, "Conflict", "pod is locked"))
    with pytest.raises(RunPodProviderError) as info:
        client.stop_pod("pod-0001")
    assert (
        info.value.status == 409
        and info.value.code == "Conflict"
        and "state:EXITED" in info.value.message
    )
    with pytest.raises(RunPodProviderError) as info:
        client.delete_pod("pod-0001")
    assert info.value.status == 409
    assert client.sleeps == []  # type: ignore[attr-defined]


# ── volumes / registry / gpu ──────────────────────────────────────────


def test_network_volumes_registry_and_gpu_availability(v2, client):
    state, _ = v2
    state.route(
        "GET",
        "/v2/network-volumes",
        {
            "status": 200,
            "json": {
                "networkVolumes": [
                    {
                        "id": "vol-1",
                        "name": "aivo-models-kans",
                        "size": 300,
                        "dataCenter": "US-KS-2",
                        "type": "STANDARD",
                    }
                ]
            },
        },
    )
    state.route(
        "GET",
        "/v2/network-volumes/vol-1",
        {
            "status": 200,
            "json": {
                "id": "vol-1",
                "name": "aivo-models-kans",
                "size": 300,
                "dataCenter": "US-KS-2",
                "type": "STANDARD",
            },
        },
    )
    state.route("GET", "/v2/network-volumes/nope", problem(404, "Not Found", "volume not found"))
    state.route(
        "GET",
        "/v2/registries/reg-1",
        {
            "status": 200,
            "json": {
                "id": "reg-1",
                "name": "ghcr-read",
                "password": "rpa_SHOULDNEVERLEAK0123456789",
            },
        },
    )
    state.route(
        "GET",
        "/v2/catalog/gpus/NVIDIA%20A100%2080GB%20PCIe",
        {
            "status": 200,
            "json": {
                "id": "NVIDIA A100 80GB PCIe",
                "name": "A100 PCIe",
                "memory": 80,
                "secure": True,
                "community": True,
                "price": {"secure": 1.64, "community": 1.19},
                "maxCount": {"secure": 8, "community": 8},
                "availability": "LOW",
                "dataCenters": [
                    {"id": "US-KS-2", "name": "Kansas", "availability": "LOW"},
                    {"id": "US-TX-3", "name": "Texas", "availability": "NONE"},
                ],
            },
        },
    )
    volumes = client.list_network_volumes()
    assert (
        volumes[0]["id"] == "vol-1"
        and volumes[0]["sizeGb"] == 300
        and volumes[0]["dataCenterId"] == "US-KS-2"
    )
    assert volumes[0]["source"] == "rest-v2" and volumes[0]["observedAt"]
    assert client.get_network_volume("vol-1")["name"] == "aivo-models-kans"
    assert client.get_network_volume("nope") is None
    auth = client.get_registry_auth("reg-1")
    assert auth == {"id": "reg-1", "name": "ghcr-read"}  # names only
    quote = client.gpu_availability("NVIDIA A100 80GB PCIe", "US-KS-2", "SECURE_CLOUD")
    assert (
        quote["available"] is True
        and quote["priceUsdPerHour"] == 1.64
        and quote["source"] == "rest-v2"
    )
    assert quote["availabilityLevel"] == "LOW" and quote["cloudType"] == "SECURE"
    query = _reqs(state, "GET")[-1]["query"]
    assert query == {"include": "AVAILABILITY", "product": "POD", "cloud": "SECURE", "count": "1"}
    texas = client.gpu_availability("NVIDIA A100 80GB PCIe", "US-TX-3")
    assert texas["available"] is False and texas["availabilityLevel"] == "NONE"
    unknown = client.gpu_availability("NVIDIA A100 80GB PCIe", "EU-RO-1")
    assert unknown["available"] is False and unknown["detail"] == "data-center-not-listed"


def test_gpu_availability_without_the_availability_block_is_unknown():
    out = normalize_gpu_availability(
        {"id": "g", "price": {"secure": 2.0, "community": 1.0}, "secure": True}, "US-KS-2", "SECURE"
    )
    assert out["available"] is None and out["priceUsdPerHour"] == 2.0
    out = normalize_gpu_availability(None, "US-KS-2", "SECURE")
    assert out["available"] is None and out["detail"] == "gpu-type-not-found"
    out = normalize_gpu_availability(
        {"id": "g", "secure": False, "community": True, "price": {"secure": 0, "community": 1.0}},
        "US-KS-2",
        "SECURE",
    )
    assert out["available"] is False and out["detail"] == "gpu-not-offered-on-SECURE"


# ── errors, retries, lost responses ───────────────────────────────────


def test_error_envelopes_become_typed_errors_and_never_carry_the_key(v2, client):
    state, _ = v2
    state.route(
        "GET",
        "/v2/pods/forbidden",
        problem(403, "Forbidden", "key lacks access to this resource"),
    )
    state.routes[("GET", "/v2/pods/forbidden")][0]["headers"] = {"x-request-id": "req-42"}
    state.route(
        "GET", "/v2/pods/unauth", problem(401, "Unauthorized", f"bad key Bearer {TEST_KEY}")
    )
    state.route("GET", "/v2/pods/plain", {"status": 400, "json": {"message": "legacy shape"}})
    state.route(
        "POST",
        "/v2/pods/pod-0001/action",
        problem(422, "Unprocessable Entity", "action not allowed", errors=["action: invalid"]),
    )
    with pytest.raises(RunPodProviderError) as info:
        client.get_pod("forbidden")
    assert (
        info.value.status == 403
        and info.value.code == "Forbidden"
        and info.value.request_id == "req-42"
    )
    with pytest.raises(RunPodProviderError) as info:
        client.get_pod("unauth")
    assert (
        info.value.status == 401
        and TEST_KEY not in str(info.value)
        and TEST_KEY not in info.value.message
    )
    with pytest.raises(RunPodProviderError) as info:
        client.get_pod("plain")
    assert (
        info.value.status == 400
        and info.value.code == "http-400"
        and "legacy shape" in info.value.message
    )
    with pytest.raises(RunPodProviderError) as info:
        client.stop_pod("pod-0001")
    assert info.value.status == 422 and "action: invalid" in info.value.message
    assert client.sleeps == []  # 4xx is never retried  # type: ignore[attr-defined]


def test_429_and_5xx_are_retried_with_backoff_then_exhausted(v2, client):
    state, _ = v2
    state.route(
        "GET",
        "/v2/pods/flaky",
        problem(503, "Service Unavailable", "try later"),
        {
            "status": 429,
            "json": {"title": "Too Many Requests", "status": 429, "detail": "slow down"},
            "problem": True,
            "headers": {"Retry-After": "2"},
        },
        {"status": 200, "json": pod_record(id="flaky")},
    )
    assert client.get_pod("flaky")["id"] == "flaky"
    assert len(_reqs(state, "GET", "/v2/pods/flaky")) == 3
    assert client.sleeps == [0.5, 2.0]  # type: ignore[attr-defined]
    state.route("GET", "/v2/pods/dead", problem(502, "Bad Gateway", "upstream"))
    with pytest.raises(RunPodProviderError) as info:
        client.get_pod("dead")
    assert info.value.status == 502 and len(_reqs(state, "GET", "/v2/pods/dead")) == 3
    # a CONVERGENT write (stop) is retried on 5xx: a duplicate stop cannot
    # allocate anything (a create never is — see the P09 suite)
    state.route(
        "POST",
        "/v2/pods/pod-0001/action",
        problem(500, "Internal", "boom"),
        {"status": 200, "json": pod_record(status="EXITED")},
    )
    assert client.stop_pod("pod-0001")["desiredStatus"] == "EXITED"
    assert len(_reqs(state, "POST", "/v2/pods/pod-0001/action")) == 2


def test_lost_response_on_a_mutating_request_is_never_retried(v2, monkeypatch):
    state, base = v2
    monkeypatch.setenv("AIVO_RUNPOD_API_KEY", TEST_KEY)
    monkeypatch.setenv("RUNPOD_REGISTRY_AUTH_ID", "reg-1")
    sleeps: list[float] = []
    client = RunPodRestV2Client(base, timeout=0.3, sleep=sleeps.append)
    state.route(
        "GET",
        "/v2/pods",
        {
            "status": 200,
            "json": {"pods": [], "pagination": {"nextCursor": None, "hasNextPage": False}},
        },
    )
    state.route(
        "POST",
        "/v2/pods",
        {"status": 201, "json": pod_record(), "behaviour": "sleep", "seconds": 1.2},
    )
    with pytest.raises(RunPodResponseLost, match="reconcile"):
        client.create_pod(spec(), "aivo-ali-inference-tutor-a-v1")
    assert len(_reqs(state, "POST", "/v2/pods")) == 1 and sleeps == []
    assert issubclass(RunPodResponseLost, RunPodUnavailable)
    # a dropped connection after the body was sent is the same class
    state.route("POST", "/v2/pods/pod-0001/action", {"status": 200, "behaviour": "drop"})
    with pytest.raises(RunPodResponseLost):
        client.stop_pod("pod-0001")
    assert len(_reqs(state, "POST", "/v2/pods/pod-0001/action")) == 1 and sleeps == []


def test_a_dropped_connection_on_a_safe_read_is_retried(v2, monkeypatch):
    state, base = v2
    monkeypatch.setenv("AIVO_RUNPOD_API_KEY", TEST_KEY)
    sleeps: list[float] = []
    client = RunPodRestV2Client(base, timeout=1.0, sleep=sleeps.append)
    state.route(
        "GET",
        "/v2/pods/pod-0001",
        {"status": 200, "behaviour": "drop"},
        {"status": 200, "json": pod_record()},
    )
    assert client.get_pod("pod-0001")["id"] == "pod-0001"
    assert len(_reqs(state, "GET", "/v2/pods/pod-0001")) == 2 and sleeps == [0.5]


def test_a_refused_connection_is_unavailable_for_every_method(monkeypatch):
    monkeypatch.setenv("AIVO_RUNPOD_API_KEY", TEST_KEY)
    probe = socket.socket()
    probe.bind(("127.0.0.1", 0))
    port = probe.getsockname()[1]
    probe.close()
    sleeps: list[float] = []
    client = RunPodRestV2Client(f"http://127.0.0.1:{port}/v2", timeout=1.0, sleep=sleeps.append)
    with pytest.raises(RunPodUnavailable, match="unreachable"):
        client.get_pod("x")
    with pytest.raises(RunPodUnavailable, match="unreachable"):
        client.stop_pod("x")
    assert len(sleeps) == 4  # two attempts' worth of backoff per call, never a lost-response


# ── helpers ───────────────────────────────────────────────────────────


def test_path_helpers_and_env_scrubbing():
    body: dict = {}
    set_path(body, "mounts.network[0].volumeId", "v")
    set_path(body, "mounts.network[0].path", "/models")
    set_path(body, "gpu.id", "g")
    assert body == {
        "mounts": {"network": [{"volumeId": "v", "path": "/models"}]},
        "gpu": {"id": "g"},
    }
    assert get_path(body, "mounts.network[0].path") == "/models"
    assert get_path(body, "mounts.network[1].path") is None and get_path(body, "nope.x") is None
    env = scrub_env(
        {
            "AIVO_RUNTIME_PROXY_TOKEN": "{{ RUNPOD_SECRET_AIVO_RUNTIME_PROXY_TOKEN }}",
            "HF_TOKEN": "hf_" + "x" * 30,
            "AIVO_TRAINING_RECEIPT_KEY_V3": "plain-but-secret-named",
            "AIVO_IDEMPOTENCY_KEY": "aivo-ali-inference-tutor-a-v1",
            "AIVO_MODEL_SNAPSHOT_OBJECT_KEY": "snapshots/x/y/z",
            "AIVO_MAX_OUTPUT_TOKENS": "2048",
            "NOTE": "contains rpa_ABCDEFGHIJKLMNOPQRSTUVWXYZ inline",
            "EMPTY": None,
        }
    )
    assert env["AIVO_RUNTIME_PROXY_TOKEN"] == "{{ RUNPOD_SECRET_AIVO_RUNTIME_PROXY_TOKEN }}"
    assert env["HF_TOKEN"] == REDACTED and env["AIVO_TRAINING_RECEIPT_KEY_V3"] == REDACTED
    assert env["AIVO_IDEMPOTENCY_KEY"] == "aivo-ali-inference-tutor-a-v1"
    assert env["AIVO_MODEL_SNAPSHOT_OBJECT_KEY"] == "snapshots/x/y/z"
    assert env["AIVO_MAX_OUTPUT_TOKENS"] == "2048" and env["EMPTY"] == ""
    assert "rpa_" not in env["NOTE"] and REDACTED in env["NOTE"]
    record = normalize_pod({"id": "p", "status": "WEIRD", "ports": "8000/http,22/tcp", "env": {}})
    assert record["desiredStatus"] == "WEIRD" and record["ports"] == ["8000/http", "22/tcp"]
    assert set(record) == set(POD_RECORD_KEYS)
