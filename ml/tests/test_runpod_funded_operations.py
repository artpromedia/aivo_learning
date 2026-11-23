"""P09 / F7 — paid RunPod operations are recoverable and every dollar is accounted.

The review's three exact-method synthetic probes first (they failed before
this change — see the preceding commit, where they were strict xfails):

  (a) an HTTP 503 answering ``POST /pods`` made the transport send a SECOND
      create POST (a 503 from a gateway can follow an accepted create);
  (b) a post-create compensation whose stop AND delete both fail released
      the reserved budget while the Pod may still be running;
  (c) a created Pod whose record omits its price and volume passed the
      post-create verification with ``issues == []``.

Then the acceptance matrix: 503-after-acceptance, delayed visibility,
concurrent create (threads AND processes), lost response, missing
price/volume, wrong data center, stop+delete both failing, dispatch
cancellation, supervisor/worker/executor crash and restart, orphans — each
proving one logical allocation or explicit reconciliation, a budget that
stays reserved while the outcome is unknown, deadlines that survive
restarts and evidence volumes that are never touched.

Fakes only: a loopback REST v2 fake (real bytes on a socket; stateful where
a create must be observable) and the in-memory control plane with a fake
clock. Nothing here spends money or reaches a provider.
"""

from __future__ import annotations

import contextlib
import json
import os
import pickle
import subprocess
import sys
import threading
import time
from datetime import UTC, datetime, timedelta
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

import pytest

REPO_ROOT = Path(__file__).resolve().parents[2]
INFRA = REPO_ROOT / "infra" / "runpod"
TESTS = Path(__file__).resolve().parent
for extra in (INFRA, INFRA / "scripts"):
    if str(extra) not in sys.path:
        sys.path.insert(0, str(extra))

import deploy  # noqa: E402
import test_runpod_budget_watchdog as c04  # noqa: E402
import test_runpod_restv2 as v2kit  # noqa: E402
from aivo_runpod.budget import BudgetLedger, BudgetRefused  # noqa: E402
from aivo_runpod.client import (  # noqa: E402
    POD_RECORD_KEYS,
    FakeRunPodClient,
    RunPodCreateAmbiguous,
    RunPodNotSent,
    RunPodProviderError,
    RunPodResponseLost,
    normalize_pod_record,
)
from aivo_runpod.lifecycle import DeploymentLifecycle  # noqa: E402
from aivo_runpod.operations import (  # noqa: E402
    OperationController,
    OperationPolicy,
    OperationStore,
    SupervisorFenced,
    pod_ref,
)
from aivo_runpod.restv2 import RunPodRestV2Client, normalize_pod  # noqa: E402
from aivo_runpod.supervisor import Supervisor, SupervisorConflict  # noqa: E402
from aivo_runpod.watchdog import WatchdogController, start_lease  # noqa: E402
from runpod_funded_testkit import (  # noqa: E402
    DISPATCH_IDENTITY,
    SUPERVISOR_IDENTITY,
    FakeClock,
    funded,
)

KEY = "aivo-ali-inference-tutor-a-v1"
T0 = datetime(2026, 9, 23, 8, 0, 0, tzinfo=UTC)


@pytest.fixture(autouse=True)
def _signing_key(monkeypatch):
    monkeypatch.setenv("AIVO_TRAINING_RECEIPT_KEY_V1", "test-key-p09")


@pytest.fixture(autouse=True)
def _registry_credential(monkeypatch):
    # the program images are private: a create without a pull credential is
    # refused before any request (restv2 createRequest.privateImagePrefixes)
    monkeypatch.setenv("RUNPOD_REGISTRY_AUTH_ID", "reg-1")


# ── helpers ───────────────────────────────────────────────────────────


def _client(**kwargs) -> FakeRunPodClient:
    client = c04._client(**kwargs)
    client.clock = None  # stamped by the harness clock
    return client


def _setup(tmp_path, client=None, *, clock=None, policy=None, register=True):
    client = client if client is not None else _client()
    clock = clock or FakeClock(T0)
    lifecycle, supervisor = funded(tmp_path, client, clock=clock, policy=policy, register=register)
    return client, clock, lifecycle, supervisor


def _op(lifecycle) -> dict:
    ops = lifecycle.operations.all()
    assert len(ops) == 1, [o["operationId"] for o in ops]
    return ops[0]


def _reservation(lifecycle) -> dict:
    rows = lifecycle.budget_ledger.status()["reservations"]
    assert len(rows) == 1, rows
    return rows[0]


def _creates(client) -> int:
    return sum(1 for op, _ in client.calls if op == "create_pod")


def _ts(value: str) -> datetime:
    return datetime.fromisoformat(value.replace("Z", "+00:00"))


VOLUMES_BEFORE = {"vol-ks2-train": {"id": "vol-ks2-train", "name": "train", "sizeGb": 750}}


def _volumes_intact(client) -> None:
    assert set(client.volumes) == {"vol-ks2-train"}, "a network volume was touched"
    assert client.volumes["vol-ks2-train"]["sizeGb"] == 750
    # the provider protocol has no volume mutation at all
    assert not any(op.endswith("_network_volume") and op != "get_network_volume"
                   for op, _ in client.calls)  # fmt: skip


# ── (a) the transport never re-sends a create ─────────────────────────


@pytest.fixture
def v2fake(monkeypatch):
    state = v2kit.V2State()
    server = ThreadingHTTPServer(("127.0.0.1", 0), v2kit._make_handler(state))
    server.daemon_threads = True
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    host, port = server.server_address[:2]
    monkeypatch.setenv("AIVO_RUNPOD_API_KEY", v2kit.TEST_KEY)
    sleeps: list[float] = []
    client = RunPodRestV2Client(f"http://{host}:{port}/v2", timeout=2.0, sleep=sleeps.append)
    client.sleeps = sleeps  # type: ignore[attr-defined]
    try:
        yield state, client
    finally:
        server.shutdown()
        server.server_close()


def _empty_list(state) -> None:
    state.route(
        "GET",
        "/v2/pods",
        {"status": 200, "json": {"pods": [], "pagination": {"hasNextPage": False}}},
    )


def test_probe_a_a_503_on_create_is_never_followed_by_a_second_post(v2fake):
    state, client = v2fake
    _empty_list(state)
    state.route(
        "POST",
        "/v2/pods",
        v2kit.problem(503, "Service Unavailable", "upstream timed out after accepting"),
        {"status": 201, "json": v2kit.pod_record(id="pod-0002")},
    )
    with pytest.raises(RunPodResponseLost) as info:
        client.create_pod(v2kit.spec(), KEY)
    assert isinstance(info.value, RunPodCreateAmbiguous) and info.value.status == 503
    assert "potentially applied" in str(info.value)
    assert len(v2kit._reqs(state, "POST", "/v2/pods")) == 1, "a 503 create was re-POSTed"
    assert client.sleeps == []  # type: ignore[attr-defined]


@pytest.mark.parametrize("status", [408, 429, 500, 502, 504])
def test_every_non_refusal_status_on_create_is_ambiguous_and_sent_once(v2fake, status):
    state, client = v2fake
    _empty_list(state)
    state.route(
        "POST",
        "/v2/pods",
        {
            "status": status,
            "json": {"title": "x", "status": status, "detail": "y"},
            "problem": True,
            "headers": {"Retry-After": "1"},
        },
        {"status": 201, "json": v2kit.pod_record(id="pod-0002")},
    )
    with pytest.raises(RunPodCreateAmbiguous):
        client.create_pod(v2kit.spec(), KEY)
    assert len(v2kit._reqs(state, "POST", "/v2/pods")) == 1


def test_a_definitive_refusal_is_typed_and_a_bodyless_success_is_ambiguous(v2fake):
    state, client = v2fake
    _empty_list(state)
    state.route("POST", "/v2/pods", v2kit.problem(422, "Unprocessable Entity", "bad gpu"))
    with pytest.raises(RunPodProviderError) as info:
        client.create_pod(v2kit.spec(), KEY)
    assert not isinstance(info.value, RunPodResponseLost) and info.value.status == 422
    state.route("POST", "/v2/pods", {"status": 201, "json": {"accepted": True}})
    with pytest.raises(RunPodCreateAmbiguous, match="potentially applied"):
        client.create_pod(v2kit.spec(), KEY)
    assert len(v2kit._reqs(state, "POST", "/v2/pods")) == 2  # one per call, never retried


@pytest.mark.parametrize("late", ["before-the-next-page", "after-the-last-page"])
def test_the_pre_create_lookup_is_bounded_and_a_late_one_posts_nothing(v2fake, late):
    """The list-before-POST is a paged read (up to 3 x 60 s a page). It is
    bounded by ``lookupBudgetSeconds`` — checked before every page and
    retry and once more before the POST — so no POST can leave later than
    the create-call bound the durable record and the owner rely on."""
    state, client = v2fake
    more = {
        "status": 200,
        "json": {"pods": [], "pagination": {"hasNextPage": True, "nextCursor": "c2"}},
    }
    last = {"status": 200, "json": {"pods": [], "pagination": {"hasNextPage": False}}}
    state.route("GET", "/v2/pods", *([more, last] if late == "before-the-next-page" else [last]))
    state.route("POST", "/v2/pods", {"status": 201, "json": v2kit.pod_record(id="pod-0009")})
    block = client.contract["createReconciliation"]
    budget = float(block["lookupBudgetSeconds"])
    readings = iter([0.0, 10.0, budget + 1.0, budget + 2.0])
    slow = RunPodRestV2Client(
        client.base_url, timeout=2.0, sleep=lambda _s: None, monotonic=lambda: next(readings)
    )
    with pytest.raises(RunPodNotSent, match=r"nothing was POSTed|POST was NOT sent"):
        slow.create_pod(v2kit.spec(), KEY)
    assert v2kit._reqs(state, "POST", "/v2/pods") == [], "a late lookup still POSTed"
    assert len(v2kit._reqs(state, "GET", "/v2/pods")) == 1
    # the bound the executor records is the transport's real worst case
    timeouts = client.contract["timeoutSeconds"]
    assert block["createCallMaxSeconds"] >= budget + timeouts["createPod"]
    assert OperationPolicy.from_contract().create_call_max_seconds == block["createCallMaxSeconds"]


def test_a_request_that_never_left_is_not_sent(monkeypatch):
    monkeypatch.delenv("AIVO_RUNPOD_API_KEY", raising=False)
    with pytest.raises(RunPodNotSent):
        RunPodRestV2Client("http://127.0.0.1:1/v2", sleep=lambda _s: None).create_pod(
            v2kit.spec(), KEY
        )


def test_provider_timestamps_survive_normalization():
    """client.py dropped createdAt/startedAt, so runtime restarted with the
    controller. They are part of every normalized record now."""
    assert {"createdAt", "startedAt", "uptimeSeconds"} <= set(POD_RECORD_KEYS)
    record = normalize_pod(v2kit.pod_record(startedAt="2026-09-22T00:05:00Z"))
    assert record["createdAt"] == "2026-09-22T00:00:00Z"
    assert record["startedAt"] == "2026-09-22T00:05:00Z"
    assert normalize_pod_record({"id": "p", "createdAt": "x"})["createdAt"] == "x"


# ── a stateful loopback v2 provider (a create is observable) ──────────


class StatefulV2:
    """POST /pods ACCEPTS (records the Pod) and then answers as scripted;
    GET /pods lists it after ``hide_lists`` list calls; stop/delete move it.
    ``post_answer_delay`` holds the answer to an accepted ``POST /pods``
    back that many real seconds (a real socket timeout on the create)."""

    def __init__(self, *, answers=(), hide_lists=0, price=1.89, post_answer_delay=0.0):
        self.pods: dict[str, dict] = {}
        self.hidden: dict[str, int] = {}
        self.answers = list(answers)
        self.hide_lists = hide_lists
        self.price = price
        self.post_answer_delay = post_answer_delay
        self.posts: list[dict] = []
        self.lock = threading.Lock()
        self.counter = 0

    def handle(self, method: str, path: str, body):
        with self.lock:
            if method == "GET" and path == "/v2/pods":
                visible = []
                for pod_id, pod in self.pods.items():
                    if self.hidden.get(pod_id, 0) > 0:
                        self.hidden[pod_id] -= 1
                        continue
                    visible.append(pod)
                return 200, {"pods": visible, "pagination": {"hasNextPage": False}}
            if method == "POST" and path == "/v2/pods":
                self.posts.append(body)
                self.counter += 1
                pod_id = f"pod-{self.counter:04d}"
                network = ((body.get("mounts") or {}).get("network") or [{}])[0]
                self.pods[pod_id] = {
                    "id": pod_id,
                    "name": body.get("name"),
                    "status": "RUNNING",
                    "image": body.get("image"),
                    "gpu": dict(body.get("gpu") or {}),
                    "cloud": body.get("cloud"),
                    "dataCenterId": (body.get("dataCenterIds") or [None])[0],
                    "mounts": {"network": [dict(network)]} if network else {},
                    "disk": body.get("disk"),
                    "cost": self.price,
                    "env": dict(body.get("env") or {}),
                    "ports": [],
                    "createdAt": datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ"),
                }
                if self.hide_lists:
                    self.hidden[pod_id] = self.hide_lists
                answer = self.answers.pop(0) if self.answers else 201
                if answer == 201:
                    return 201, self.pods[pod_id]
                return answer, {"title": "Service Unavailable", "status": answer, "detail": "x"}
            parts = path.split("/")
            if len(parts) >= 4 and parts[2] == "pods":
                pod = self.pods.get(parts[3])
                if pod is None:
                    return 404, {"title": "Not Found", "status": 404, "detail": "no pod"}
                if method == "GET":
                    return 200, pod
                if method == "POST" and path.endswith("/action"):
                    pod["status"] = "EXITED" if body.get("action") == "stop" else "RUNNING"
                    return 200, pod
                if method == "DELETE":
                    pod["status"] = "TERMINATED"
                    return 204, None
            if method == "GET" and path.startswith("/v2/network-volumes/"):
                return 200, {
                    "id": path.rsplit("/", 1)[-1],
                    "name": "train",
                    "size": 750,
                    "dataCenter": "US-KS-2",
                }
            if method == "GET" and path.startswith("/v2/catalog/gpus/"):
                return 200, {
                    "id": c04.GPU_A100,
                    "secure": True,
                    "price": {"secure": self.price},
                    "dataCenters": [{"id": "US-KS-2", "availability": "HIGH"}],
                }
            return 404, {"title": "Not Found", "status": 404, "detail": path}


def _stateful_server(provider: StatefulV2):
    class Handler(BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"

        def log_message(self, *_args):
            return

        def _handle(self):
            length = int(self.headers.get("Content-Length") or 0)
            raw = self.rfile.read(length) if length else b""
            path = urlsplit(self.path).path
            status, doc = provider.handle(self.command, path, json.loads(raw) if raw else None)
            if self.command == "POST" and path == "/v2/pods" and provider.post_answer_delay:
                time.sleep(provider.post_answer_delay)  # accepted; the answer is late
            data = json.dumps(doc).encode() if doc is not None else b""
            try:
                self.send_response(status)
                if data:
                    self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(data)))
                self.end_headers()
                if data:
                    self.wfile.write(data)
            except (BrokenPipeError, ConnectionResetError):
                return  # the caller timed out and hung up: its answer is lost

        do_GET = do_POST = do_DELETE = _handle

    server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    server.daemon_threads = True
    threading.Thread(target=server.serve_forever, daemon=True).start()
    host, port = server.server_address[:2]
    return server, f"http://{host}:{port}/v2"


FAST = OperationPolicy(
    visibility_window_seconds=1.0,
    min_empty_reads=2,
    read_interval_seconds=0.1,
    inline_reconcile_budget_seconds=20.0,
    observation_window_seconds=2.0,
    observation_interval_seconds=0.1,
    ack_wait_seconds=15.0,
    ack_poll_seconds=0.05,
    admission_window_seconds=120.0,
    executor_ttl_seconds=30.0,
    supervisor_ttl_seconds=10.0,
)


def test_503_after_acceptance_over_the_real_transport_adopts_the_one_pod(tmp_path, monkeypatch):
    """End to end over REST v2 bytes: the provider accepts the create, then a
    gateway answers 503 and the Pod shows up in the list only on the third
    read. ONE POST; the Pod is adopted; the budget stays held meanwhile."""
    monkeypatch.setenv("AIVO_RUNPOD_API_KEY", v2kit.TEST_KEY)
    provider = StatefulV2(answers=[503], hide_lists=3)  # unlisted for the next 3 list calls
    server, base = _stateful_server(provider)
    try:
        client = RunPodRestV2Client(base, timeout=5.0, sleep=lambda _s: None)
        clock = FakeClock(datetime.now(UTC).replace(microsecond=0))
        held: list[dict] = []
        lifecycle, _supervisor = funded(tmp_path, client, clock=clock)
        clock.hooks.append(lambda: held.append(lifecycle.budget_ledger.status()))
        result = lifecycle.create(c04._training())
        assert result.outcome == "ok" and result.detail == "adopted", result.detail
        assert len(provider.posts) == 1, "the 503 create was re-sent"
        assert len(provider.pods) == 1
        attempt = result.receipt["fundedOperation"]["attempts"][0]
        assert attempt["outcome"] == "ambiguous" and "http-503" in attempt["cause"]
        assert attempt["resolution"] == "found"
        reads = [r["result"] for r in _op(lifecycle)["reconcile"]["reads"]]
        assert reads[0] == "empty" and reads[-1] == "found", reads  # an empty read proved nothing
        # while the outcome was unknown the reservation was HELD, never released
        pending = [
            s
            for s in held
            if (s["reservations"] or [{}])[0].get("holdReason") == "reconcile-pending"
        ]
        assert pending and all(s["outstandingUsd"] >= 60 for s in pending)
        assert all(r["status"] != "released" for s in held for r in s["reservations"])
    finally:
        server.shutdown()
        server.server_close()


# ── (b) failed stop AND delete keep the budget held ───────────────────


def test_probe_b_failed_stop_and_delete_keep_the_reservation(tmp_path):
    client, clock, lifecycle, supervisor = _setup(tmp_path, _client(price=1.89))
    client.post_create_cost_per_hr = 99.0  # the created Pod violates the ceiling
    # the executor's compensation AND the owner's first retry both fail
    client.fail_next["stop_pod"] = 2
    client.fail_next["delete_pod"] = 2
    result = lifecycle.create(c04._training())
    pod_id = next(iter(client.pods))
    assert client.pods[pod_id]["desiredStatus"] == "RUNNING", "the Pod still runs"
    supervisor.tick()  # the resident owner's next pass: the retry fails too
    assert client.pods[pod_id]["desiredStatus"] == "RUNNING"
    assert result.outcome == "hold" and "shutdown-pending" in result.detail
    assert "refused:post-create-price-exceeded:99.0>2.5" in result.detail
    reservation = _reservation(lifecycle)
    assert reservation["status"] == "reserved" and reservation["holdReason"] == "shutdown-pending"
    status = lifecycle.budget_ledger.status()
    assert status["outstandingUsd"] >= reservation["estimatedSpendUsd"] > 60
    # nobody can free it by hand while the Pod may run
    with pytest.raises(BudgetRefused, match="reservation-held"):
        lifecycle.budget_ledger.release(reservation["reservationId"])
    with pytest.raises(BudgetRefused, match="reservation-held"):
        lifecycle.budget_ledger.release(
            reservation["reservationId"], {"verdict": "absent-verified"}
        )
    # the operator sees it: bounded identifiers + the required action
    alerts = json.loads((tmp_path / "ops" / "alerts.json").read_text())
    shutdown = [a for a in alerts["alerts"] if a["kind"] == "unresolved-shutdown"]
    assert len(shutdown) == 1 and shutdown[0]["severity"] == "critical"
    assert shutdown[0]["podRef"] == pod_ref(pod_id) and pod_id not in json.dumps(alerts)
    assert "RunPod console" in shutdown[0]["requiredAction"]
    assert len(shutdown[0]["requiredAction"]) <= 400
    # an hour later the owner's retry succeeds: VERIFIED stop → settled at
    # the accounted spend (99 $/h for the hour it ran), never released
    clock.advance(hours=1)
    supervisor.tick()
    assert client.pods[pod_id]["desiredStatus"] == "TERMINATED"
    reservation = _reservation(lifecycle)
    assert reservation["status"] == "settled" and reservation["holdReason"] is None
    assert reservation["settledUsd"] == pytest.approx(99.0, rel=0.02)
    assert lifecycle.budget_ledger.status()["outstandingUsd"] == pytest.approx(
        reservation["settledUsd"]
    )
    assert _op(lifecycle)["shutdown"]["volumesPreserved"] is True
    _volumes_intact(client)
    alerts = json.loads((tmp_path / "ops" / "alerts.json").read_text())
    assert not [a for a in alerts["alerts"] if a["kind"] == "unresolved-shutdown"]


# ── (c) unknown observations are never compliant ──────────────────────


def test_probe_c_absent_price_and_volume_are_not_compliant(tmp_path):
    client, _clock, lifecycle, _supervisor = _setup(tmp_path, _client(price=1.89))
    client.post_create_overrides = {"costPerHr": None, "networkVolumeId": None}
    result = lifecycle.create(c04._training())
    assert result.outcome != "ok", "an unobserved price/volume was treated as compliant"
    issues = result.receipt["postCreateVerification"]["issues"]
    assert any(i.startswith("post-create-price-unknown") for i in issues)
    assert "post-create-volume-unknown:checkpoint-staging" in issues
    # re-read over the observation window before quarantining (not one read)
    op = _op(lifecycle)
    first = datetime.fromisoformat(op["verification"]["firstObservedAt"].replace("Z", "+00:00"))
    last = datetime.fromisoformat(op["quarantine"]["at"].replace("Z", "+00:00"))
    assert (last - first).total_seconds() >= 180
    # quarantined → stopped + deleted under the SAME budget record, settled
    pod_id = next(iter(client.pods))
    assert client.pods[pod_id]["desiredStatus"] == "TERMINATED"
    assert result.receipt["compensation"]["verified"] is True
    assert _reservation(lifecycle)["status"] == "settled"
    _volumes_intact(client)


def test_a_late_observation_within_the_window_is_verified_not_quarantined(tmp_path):
    client, clock, lifecycle, _supervisor = _setup(tmp_path, _client(price=1.89))
    client.post_create_overrides = {"costPerHr": None}
    reads = {"n": 0}

    def price_arrives() -> None:
        reads["n"] += 1
        if reads["n"] == 4:  # the provider starts reporting the price
            for pod in client.pods.values():
                pod["costPerHr"] = 1.89

    clock.hooks.append(price_arrives)
    result = lifecycle.create(c04._training())
    assert result.outcome == "ok", result.detail
    assert result.receipt["postCreateVerification"]["verdict"] == "verified"
    checks = result.receipt["postCreateVerification"]["checks"]
    assert checks["price.perHour"] == {"verdict": "verified", "observed": 1.89}
    assert checks["binding.networkVolume"] == {"verdict": "verified"}  # no raw id
    assert "vol-ks2-train" not in json.dumps(result.receipt)


@pytest.mark.parametrize(
    ("override", "marker"),
    [
        ({"dataCenterId": "EU-RO-1"}, "post-create-datacenter-mismatch:EU-RO-1"),
        ({"cloudType": "COMMUNITY"}, "post-create-identity-cloud-mismatch"),
        ({"gpuTypeId": "NVIDIA H100 80GB HBM3"}, "post-create-identity-gpuType-mismatch"),
        ({"imageName": "ghcr.io/artpromedia/aivo-ali-training:latest"}, "identity-image-mismatch"),
        ({"networkVolumeId": "vol-someone-elses"}, "post-create-volume-mismatch"),
    ],
)
def test_a_wrong_data_center_or_identity_is_quarantined_at_once(tmp_path, override, marker):
    client, clock, lifecycle, _supervisor = _setup(tmp_path, _client(price=1.89))
    client.post_create_overrides = override
    started = clock.now
    result = lifecycle.create(c04._training())
    assert result.outcome == "refused" and marker in result.detail, result.detail
    # a mismatch does not wait out the observation window
    assert (clock.now - started).total_seconds() < 60
    assert next(iter(client.pods.values()))["desiredStatus"] == "TERMINATED"
    assert _reservation(lifecycle)["status"] == "settled"
    _volumes_intact(client)


# ── intent, reservation and ack come BEFORE the POST ──────────────────


def test_the_durable_intent_reservation_and_ack_precede_the_paid_post(tmp_path):
    client, _clock, lifecycle, supervisor = _setup(tmp_path, _client())
    seen: dict = {}
    original = client.create_pod

    def create(spec, key):
        op = _op(lifecycle)
        seen["state"] = op["state"]
        seen["attempt"] = op["attempts"][-1]
        seen["ack"] = op["supervisorAck"]
        seen["deadline"] = op["shutdownDeadline"]
        seen["reservation"] = _reservation(lifecycle)
        seen["file"] = json.loads(lifecycle.operations.path_for(op["operationId"]).read_text())
        return original(spec, key)

    client.create_pod = create
    assert lifecycle.create(c04._training()).outcome == "ok"
    assert seen["state"] == "create-in-flight" and seen["attempt"]["outcome"] == "sending"
    assert seen["file"]["state"] == "create-in-flight", "persisted, not just in memory"
    assert seen["ack"]["supervisorGeneration"] == supervisor.generation
    assert seen["ack"]["shutdownDeadline"] == seen["deadline"]
    reservation = seen["reservation"]
    assert reservation["operationId"] == seen["file"]["operationId"]
    assert reservation["status"] == "reserved" and reservation["holdReason"] == "reconcile-pending"
    # the deadline is fixed at intent time: + maxRunHours (24h)
    deadline = datetime.fromisoformat(seen["deadline"].replace("Z", "+00:00"))
    created = datetime.fromisoformat(seen["file"]["createdAt"].replace("Z", "+00:00"))
    assert deadline - created == timedelta(hours=24)


def test_a_supervisor_in_the_dispatch_process_or_a_one_shot_owner_never_admits(tmp_path):
    client = _client()
    clock = FakeClock(T0)
    lifecycle, _supervisor = funded(tmp_path, client, clock=clock)
    lifecycle.executor_identity = dict(SUPERVISOR_IDENTITY)  # same process as the owner
    result = lifecycle.create(c04._training())
    assert result.outcome == "refused" and "supervisor-not-independent" in result.detail
    assert _creates(client) == 0
    # a one-shot tick owner never acknowledges an intent
    store = lifecycle.operations
    one_shot = Supervisor(
        store, client, lifecycle.budget_ledger, mode="one-shot", clock=clock,
        identity={"host": "h", "pid": 7}, policy=OperationPolicy(),
    )  # fmt: skip
    one_shot.register(takeover=True)
    lifecycle2 = DeploymentLifecycle(
        client,
        tmp_path / "receipts",
        budget_ledger=lifecycle.budget_ledger,
        operations=store,
        clock=clock,
        sleep=clock.sleep,
        on_wait=one_shot.tick,
        executor_identity=DISPATCH_IDENTITY,
    )
    result = lifecycle2.create(c04._training())
    assert result.outcome == "refused" and "supervisor-mode-one-shot" in result.detail
    assert _creates(client) == 0
    assert lifecycle.budget_ledger.status()["outstandingUsd"] == 0  # never attempted → released


def test_an_ack_does_not_cover_a_changed_operation(tmp_path):
    """The ack digest binds the exact operation: a limit edited after the
    ack is refused before the POST."""
    client, clock, lifecycle, _supervisor = _setup(tmp_path, _client())
    tampered = {"done": False}

    def tamper() -> None:
        ops = lifecycle.operations.all()
        if ops and ops[0].get("supervisorAck") and not tampered["done"]:
            tampered["done"] = True
            path = lifecycle.operations.path_for(ops[0]["operationId"])
            doc = json.loads(path.read_text())
            doc["limits"]["maxRunHours"] = 999
            path.write_text(json.dumps(doc))

    clock.hooks.append(tamper)
    result = lifecycle.create(c04._training())
    assert result.outcome == "refused" and "supervisor-ack-digest-mismatch" in result.detail
    assert _creates(client) == 0


# ── ambiguous outcomes: lost response, 503, delayed visibility ────────


@pytest.mark.parametrize("behaviour", ["accept-then-503", "accept-then-lost"])
def test_an_applied_but_unanswered_create_is_adopted_after_delayed_visibility(tmp_path, behaviour):
    client, _clock, lifecycle, _supervisor = _setup(tmp_path, _client())
    client.create_script = [behaviour]
    client.visibility_delay_seconds = 30  # listed only 30 s after it was accepted
    result = lifecycle.create(c04._training())
    assert result.outcome == "ok" and result.detail == "adopted", result.detail
    assert _creates(client) == 1 and len(client.pods) == 1
    op = _op(lifecycle)
    reads = [r["result"] for r in op["reconcile"]["reads"]]
    assert reads[:2] == ["empty", "empty"] and reads[-1] == "found"
    assert op["attempts"][0]["resolution"] == "found"


def test_a_single_empty_read_is_never_proof_and_absence_needs_the_window(tmp_path):
    """A 503 that was NOT applied: the executor may re-send only after
    minEmptyReads consecutive successful empty reads spanning the
    visibility window from the send — then exactly one more POST."""
    client, clock, lifecycle, _supervisor = _setup(tmp_path, _client())
    client.create_script = ["reject-503", "ok"]
    sends: list[datetime] = []
    original = client.create_pod

    def create(spec, key):
        sends.append(clock.now)
        return original(spec, key)

    client.create_pod = create
    result = lifecycle.create(c04._training())
    assert result.outcome == "ok" and result.detail == "created", result.detail
    assert len(sends) == 2 and len(client.pods) == 1
    assert (sends[1] - sends[0]).total_seconds() >= 180, "re-sent before the visibility window"
    op = _op(lifecycle)
    assert op["attempts"][0]["resolution"] == "absent-verified"
    assert op["attempts"][1]["outcome"] == "accepted"


def test_an_untagged_same_named_pod_is_never_proof_of_absence(tmp_path):
    """A provider record that does not echo the tag cannot be proven foreign:
    reconciliation adopts it as a candidate (never re-sends), and the
    unobserved tag then quarantines it — one POST, spend settled."""
    client, _clock, lifecycle, _supervisor = _setup(tmp_path, _client())
    client.create_script = ["accept-then-503"]
    client.post_create_overrides = {"idempotencyKey": None, "env": {}}
    result = lifecycle.create(c04._training())
    assert _creates(client) == 1 and len(client.pods) == 1
    assert result.outcome == "refused" and "post-create-identity-tag-unknown" in result.detail
    assert next(iter(client.pods.values()))["desiredStatus"] == "TERMINATED"
    assert _reservation(lifecycle)["status"] == "settled"
    _volumes_intact(client)


def test_absence_after_the_last_attempt_releases_only_with_evidence(tmp_path):
    policy = OperationPolicy(max_create_attempts=1)
    client, _clock, lifecycle, _supervisor = _setup(tmp_path, _client(), policy=policy)
    client.create_script = ["reject-lost"]
    result = lifecycle.create(c04._training())
    assert result.outcome == "failed" and "create-not-applied" in result.detail
    assert _creates(client) == 1 and client.pods == {}
    reservation = _reservation(lifecycle)
    assert reservation["status"] == "released"
    assert reservation["releaseEvidence"]["verdict"] == "absent-verified"
    assert reservation["releaseEvidence"]["reconcileReads"] >= 3


def test_an_unreadable_provider_keeps_the_budget_reserved_until_the_owner_reconciles(tmp_path):
    client, clock, lifecycle, supervisor = _setup(tmp_path, _client())
    client.create_script = ["accept-then-503"]
    original = client.create_pod

    def create_then_blackout(spec, key):
        client.fail_next["list_pods"] = 10_000  # from now on the list cannot be read
        return original(spec, key)

    client.create_pod = create_then_blackout
    result = lifecycle.create(c04._training())
    assert result.outcome == "hold" and "create-outcome-unknown" in result.detail
    assert _creates(client) == 1
    reservation = _reservation(lifecycle)
    assert reservation["status"] == "reserved" and reservation["holdReason"] == "reconcile-pending"
    supervisor.tick()  # the owner takes over; its read fails too — still unknown
    assert _reservation(lifecycle)["status"] == "reserved"
    alerts = json.loads((tmp_path / "ops" / "alerts.json").read_text())
    assert any(a["kind"] == "create-outcome-unknown" for a in alerts["alerts"])
    # the provider recovers; the executor is gone — the OWNER reconciles, finds
    # the Pod and stops it (an allocation whose dispatcher vanished is unwanted)
    client.fail_next["list_pods"] = 0
    clock.advance(minutes=10)
    for _ in range(3):
        supervisor.tick()
    pod = next(iter(client.pods.values()))
    assert pod["desiredStatus"] == "TERMINATED"
    assert _creates(client) == 1, "the supervisor never re-sends a create"
    assert _reservation(lifecycle)["status"] == "settled"
    _volumes_intact(client)


# ── concurrency ───────────────────────────────────────────────────────


def test_concurrent_callers_produce_one_logical_allocation(tmp_path):
    client, clock, lifecycle, supervisor = _setup(tmp_path, _client())
    lifecycle.budget_ledger.ensure()  # the ledger (and its cap) exists before the race
    tick_lock = threading.Lock()

    def tick() -> None:
        with tick_lock:
            supervisor.tick()

    barrier = threading.Barrier(6)
    outcomes: list[str] = []
    guard = threading.Lock()

    def worker() -> None:
        mine = DeploymentLifecycle(
            client,
            tmp_path / "receipts",
            budget_ledger=BudgetLedger(tmp_path / "ledger.json"),
            operations=OperationStore(tmp_path / "ops"),
            clock=clock,
            sleep=lambda _s: None,
            on_wait=tick,
            executor_identity=DISPATCH_IDENTITY,
        )
        barrier.wait()
        result = mine.create(c04._training())
        with guard:
            outcomes.append(result.outcome)

    threads = [threading.Thread(target=worker) for _ in range(6)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join(timeout=60)
    assert len(outcomes) == 6 and set(outcomes) <= {"ok", "hold"} and "ok" in outcomes
    assert _creates(client) == 1 and len(client.pods) == 1
    assert len(lifecycle.operations.all()) == 1
    assert len(lifecycle.budget_ledger.status()["reservations"]) == 1


_PROCESS_SCRIPT = """
import json, os, pickle, sys
sys.path[:0] = [sys.argv[1]]
from aivo_runpod.budget import BudgetLedger
from aivo_runpod.lifecycle import DeploymentLifecycle
from aivo_runpod.operations import OperationPolicy, OperationStore
from aivo_runpod.restv2 import RunPodRestV2Client
config = pickle.loads(open(sys.argv[2], "rb").read())
policy = OperationPolicy(**json.loads(sys.argv[6]))
lifecycle = DeploymentLifecycle(
    RunPodRestV2Client(sys.argv[3], timeout=5.0),
    sys.argv[4] + "/receipts-" + str(os.getpid()),
    budget_ledger=BudgetLedger(sys.argv[5]),
    operations=OperationStore(sys.argv[4]),
    operation_policy=policy,
    executor_identity={"host": "dispatch", "pid": os.getpid()},
)
result = lifecycle.create(config)
print(json.dumps({"outcome": result.outcome, "detail": result.detail[:200]}))
"""


def test_concurrent_processes_produce_one_post_under_the_file_lock(tmp_path, monkeypatch):
    """Three dispatch PROCESSES race one create over the real transport; a
    resident supervisor thread (another process from theirs) acknowledges.
    The durable store's cross-process lock admits exactly one POST."""
    monkeypatch.setenv("AIVO_RUNPOD_API_KEY", v2kit.TEST_KEY)
    provider = StatefulV2()
    server, base = _stateful_server(provider)
    store_dir = tmp_path / "ops"
    ledger = BudgetLedger(tmp_path / "ledger.json", 500.0)
    ledger.status()
    owner = Supervisor(
        OperationStore(store_dir), RunPodRestV2Client(base, timeout=5.0), ledger, policy=FAST
    )
    owner.register()
    stop = threading.Event()

    def resident() -> None:
        while not stop.is_set():
            with contextlib.suppress(Exception):
                owner.tick()
            time.sleep(0.05)

    loop = threading.Thread(target=resident, daemon=True)
    loop.start()
    config_file = tmp_path / "config.pkl"
    config_file.write_bytes(pickle.dumps(c04._training()))
    policy = {
        k: getattr(FAST, k)
        for k in FAST.__dataclass_fields__  # type: ignore[attr-defined]
    }
    env = {k: v for k, v in os.environ.items() if not k.startswith("AIVO_TRAINING_RECEIPT")}
    try:
        procs = [
            subprocess.Popen(
                [
                    sys.executable,
                    "-c",
                    _PROCESS_SCRIPT,
                    str(INFRA),
                    str(config_file),
                    base,
                    str(store_dir),
                    str(tmp_path / "ledger.json"),
                    json.dumps(policy),
                ],
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                text=True,
                env=env,
            )
            for _ in range(3)
        ]
        results = []
        for proc in procs:
            out, err = proc.communicate(timeout=120)
            assert proc.returncode == 0, err[-2000:]
            results.append(json.loads(out.strip().splitlines()[-1]))
    finally:
        stop.set()
        loop.join(timeout=10)
        server.shutdown()
        server.server_close()
    outcomes = [r["outcome"] for r in results]
    assert set(outcomes) <= {"ok", "hold"} and "ok" in outcomes, results
    assert len(provider.posts) == 1, f"{len(provider.posts)} paid POSTs for one intent"
    assert len(OperationStore(store_dir).all()) == 1
    assert len(ledger.status()["reservations"]) == 1


# ── dispatch cancellation ─────────────────────────────────────────────


def test_cancellation_before_the_post_sends_nothing_and_frees_the_intent(tmp_path):
    client, _clock, lifecycle, _supervisor = _setup(tmp_path, _client())

    def cancel() -> None:
        raise KeyboardInterrupt("dispatch cancelled")

    lifecycle.on_wait = cancel
    with pytest.raises(KeyboardInterrupt):
        lifecycle.create(c04._training())
    assert _creates(client) == 0
    op = _op(lifecycle)
    assert op["state"] == "closed-not-attempted" and op["cancelRequested"]["by"] == "dispatch"
    reservation = _reservation(lifecycle)
    assert reservation["status"] == "released"
    assert reservation["releaseEvidence"]["verdict"] == "never-attempted"


def test_cancellation_while_reconciling_keeps_the_budget_until_the_owner_stops_it(tmp_path):
    client, clock, lifecycle, supervisor = _setup(tmp_path, _client())
    client.create_script = ["accept-then-503"]
    client.visibility_delay_reads = 4
    waits = {"n": 0}

    def cancel_on_first_reconcile_wait() -> None:
        op = lifecycle.operations.all()[0]
        if op["state"] == "reconcile-pending":
            waits["n"] += 1
            raise KeyboardInterrupt("dispatch cancelled")

    clock.hooks.append(cancel_on_first_reconcile_wait)
    with pytest.raises(KeyboardInterrupt):
        lifecycle.create(c04._training())
    clock.hooks.clear()
    op = _op(lifecycle)
    assert op["state"] == "reconcile-pending" and op["cancelRequested"]
    assert op["executor"]["releasedAt"], "the cancelled executor hands the operation over"
    reservation = _reservation(lifecycle)
    assert reservation["status"] == "reserved" and reservation["holdReason"] == "reconcile-pending"
    assert lifecycle.budget_ledger.status()["outstandingUsd"] >= 60
    # the owner reconciles (delayed visibility), finds the Pod and stops it
    for _ in range(6):
        clock.advance(seconds=30)
        supervisor.tick()
    pod = next(iter(client.pods.values()))
    assert pod["desiredStatus"] == "TERMINATED"
    assert _creates(client) == 1
    assert _op(lifecycle)["state"] == "settled"
    assert _reservation(lifecycle)["status"] == "settled"
    _volumes_intact(client)


def test_sigterm_during_a_cli_create_records_the_cancellation(tmp_path, monkeypatch):
    """deploy.py create turns a CI cancel (SIGTERM) into a recorded,
    reconcilable cancellation instead of a silent process death."""
    import signal

    with deploy._CancellationOnSigterm():
        handler = signal.getsignal(signal.SIGTERM)
        with pytest.raises(KeyboardInterrupt, match="signal"):
            handler(signal.SIGTERM, None)
    assert signal.getsignal(signal.SIGTERM) is not handler


# ── executor (worker/dispatch) crash and restart ──────────────────────


class _ProcessDeath(BaseException):
    """A SIGKILL: nothing after it runs, not even ``finally`` handlers in
    the dispatch process's own code path."""


def test_executor_death_after_the_post_is_reconciled_by_the_owner(tmp_path):
    client, clock, lifecycle, supervisor = _setup(tmp_path, _client())
    original = client.create_pod

    def create_then_die(spec, key):
        original(spec, key)
        raise _ProcessDeath

    client.create_pod = create_then_die
    with pytest.raises(_ProcessDeath):
        lifecycle.create(c04._training())
    op = _op(lifecycle)
    assert op["state"] == "create-in-flight" and op["attempts"][0]["outcome"] == "sending"
    assert _reservation(lifecycle)["holdReason"] == "reconcile-pending"
    # the executor's claim is still live: the owner does not interfere yet
    report = supervisor.tick()
    assert report["operations"][0]["outcome"] == "executor-owns"
    # past the claim TTL but still inside the transport's bounded create
    # call, the unresolved send may be in flight: still hands off
    policy = OperationPolicy()
    assert policy.create_call_max_seconds > policy.executor_ttl_seconds
    clock.advance(seconds=policy.executor_ttl_seconds + 1)
    assert supervisor.tick()["operations"][0]["outcome"] == "executor-owns"
    # past the call bound the owner reconciles, finds the Pod and stops it
    sent = _ts(op["attempts"][0]["sentAt"])
    clock.now = sent + timedelta(seconds=policy.create_call_max_seconds + 1)
    supervisor.tick()
    op = _op(lifecycle)
    assert op["executorLost"] and op["state"] == "settled"
    attempt = op["attempts"][0]
    assert attempt["cause"] == "executor-lost-during-send" and attempt["resolution"] == "found"
    # resolved at the END of the bounded call, never at the pre-lookup mark
    assert _ts(attempt["resolvedAt"]) == sent + timedelta(seconds=policy.create_call_max_seconds)
    assert next(iter(client.pods.values()))["desiredStatus"] == "TERMINATED"
    assert _creates(client) == 1
    _volumes_intact(client)


def test_a_restarted_dispatch_resumes_the_same_operation_without_a_second_post(tmp_path):
    client, clock, lifecycle, _supervisor = _setup(tmp_path, _client())
    original = client.create_pod

    def create_then_die(spec, key):
        original(spec, key)
        raise _ProcessDeath

    client.create_pod = create_then_die
    with pytest.raises(_ProcessDeath):
        lifecycle.create(c04._training())
    client.create_pod = original
    # immediately: the dead executor's claim is still live → a new caller holds
    held = lifecycle.create(c04._training())
    assert held.outcome == "hold" and "operation-in-progress" in held.detail
    # past the claim TTL its create call may STILL be inside its bound → holds
    clock.advance(seconds=OperationPolicy().executor_ttl_seconds + 1)
    held = lifecycle.create(c04._training())
    assert held.outcome == "hold" and "operation-in-progress" in held.detail
    # after the call bound the restarted dispatch takes the claim and RESUMES
    sent = _ts(_op(lifecycle)["attempts"][0]["sentAt"])
    clock.now = sent + timedelta(seconds=OperationPolicy().create_call_max_seconds + 1)
    resumed = lifecycle.create(c04._training())
    assert resumed.outcome == "ok" and resumed.detail == "adopted", resumed.detail
    assert _creates(client) == 1 and len(client.pods) == 1
    op = _op(lifecycle)
    assert op["executor"]["tookOverFrom"] and op["state"] == "running"
    assert op["attempts"][0]["cause"] == "executor-lost-during-send"


# ── supervisor crash / restart / takeover; deadlines survive ──────────


def test_supervisor_restart_keeps_the_original_deadline_and_fences_the_old_owner(tmp_path):
    client, clock, lifecycle, supervisor_a = _setup(tmp_path, _client())
    created = lifecycle.create(c04._training())
    assert created.outcome == "ok"
    pod_id = created.pod["id"]
    client.mark_running(pod_id)
    deadline = _op(lifecycle)["shutdownDeadline"]
    clock.advance(hours=1)
    supervisor_a.tick()
    accrued_1h = _op(lifecycle)["spend"]["accruedUsd"]
    assert accrued_1h == pytest.approx(2.5, rel=0.05)
    # a second owner cannot displace a LIVE one
    b_identity = {"host": "operator-2", "pid": 303}
    store, ledger = lifecycle.operations, lifecycle.budget_ledger
    supervisor_b = Supervisor(store, client, ledger, clock=clock, identity=b_identity)
    with pytest.raises(SupervisorConflict, match="supervisor-already-active"):
        supervisor_b.register()
    # A crashes (stops ticking); its heartbeat goes stale; the lease is
    # recreated meanwhile (it must not move anything)
    clock.advance(hours=1)
    start_lease(tmp_path / "wd", "aivo-ali-training-a100", ttl_seconds=900, now=clock.now)
    record = supervisor_b.register()
    assert record["generation"] == supervisor_a.generation + 1
    assert record["takeovers"][-1]["previousWasLive"] is False
    # the fenced old owner can no longer write anything
    with pytest.raises(SupervisorFenced):
        supervisor_a.tick()
    assert _op(lifecycle)["shutdownDeadline"] == deadline
    clock.advance(hours=21)  # T+23h: still inside the deadline and the spend cap
    assert supervisor_b.tick()["operations"][0]["outcome"] == "watching"
    assert _op(lifecycle)["spend"]["accruedUsd"] >= accrued_1h
    clock.advance(hours=1, minutes=1)  # past the ORIGINAL 24h deadline
    report = supervisor_b.tick()
    assert report["operations"][0]["outcome"] == "settled"
    op = _op(lifecycle)
    assert "deadline" in {b["kind"] for b in op["breaches"]}
    assert client.pods[pod_id]["desiredStatus"] == "EXITED", "a deadline stop keeps the Pod"
    assert not any(c == ("start_pod", pod_id) for c in client.calls)
    reservation = _reservation(lifecycle)
    assert reservation["status"] == "settled"
    assert reservation["settledUsd"] == pytest.approx(2.5 * 24, rel=0.03)
    _volumes_intact(client)


def _serving():
    """A serving (inference) template: no maxRunHours, so it is funded one
    24 h reservation horizon at a time."""
    from aivo_runpod.config import DeploymentConfig, SpendControls
    from aivo_runpod.storage_bindings import StorageBinding

    return DeploymentConfig(
        **{
            **dict(c04._training().__dict__.items()),
            "name": "aivo-ali-inference-a",
            "workload": "inference",
            "gpu_profile": "rtx-6000-ada-48gb",
            "volume_read_only": True,
            "volume_mount_path": "/models",
            "principal": "aivo-model-inference-ro",
            "secrets": (),
            "spend_controls": SpendControls(0, 0, True, 0),
            "idempotency_key": "inf-k-1",
            "storage_bindings": (
                StorageBinding(
                    "weights-cache",
                    "runpod-network-volume",
                    "vol-ks2-cache",
                    "US-KS-2",
                    200,
                    "/models",
                    "ro",
                    "aivo-model-inference-ro",
                ),
            ),
        }
    )


def _serving_client() -> FakeRunPodClient:
    client = FakeRunPodClient()
    client.volumes["vol-ks2-cache"] = {
        "id": "vol-ks2-cache",
        "name": "cache",
        "sizeGb": 300,
        "dataCenterId": "US-KS-2",
    }
    client.prices[(c04.GPU_ADA, "US-KS-2")] = 1.1
    return client


def test_a_serving_pod_is_funded_one_reserved_horizon_at_a_time(tmp_path):
    """No silent daily outage and no unbounded run: before its deadline a
    healthy serving Pod gets ANOTHER horizon reserved under the cap, and
    only then does the deadline move (recorded as an extension)."""
    client = _serving_client()
    clock = FakeClock(T0)
    lifecycle, supervisor = funded(tmp_path, client, clock=clock, cap=200.0)
    created = lifecycle.create(_serving())
    assert created.outcome == "ok", created.detail
    first_deadline = _op(lifecycle)["shutdownDeadline"]
    estimate = _reservation(lifecycle)["estimatedSpendUsd"]
    clock.advance(hours=22)
    supervisor.tick()
    assert _op(lifecycle)["shutdownDeadline"] == first_deadline, "not yet within the lead"
    clock.advance(hours=1, minutes=30)  # 30 min before the deadline
    assert supervisor.tick()["operations"][0]["outcome"] == "watching"
    op = _op(lifecycle)
    moved = datetime.fromisoformat(op["shutdownDeadline"].replace("Z", "+00:00"))
    assert moved - datetime.fromisoformat(first_deadline.replace("Z", "+00:00")) == timedelta(
        hours=24
    )
    assert op["extensions"][0]["addUsd"] == pytest.approx(2.5 * 24)
    reservation = _reservation(lifecycle)
    assert reservation["estimatedSpendUsd"] == pytest.approx(estimate + 60.0)
    assert reservation["assumptions"]["extensions"][0]["reason"] == "serving-horizon-renewal"
    clock.advance(hours=1)  # past the ORIGINAL deadline: still serving, funded
    assert supervisor.tick()["operations"][0]["outcome"] == "watching"
    assert client.pods[created.pod["id"]]["desiredStatus"] == "RUNNING"


def test_a_serving_horizon_that_does_not_fit_the_cap_stops_the_pod_at_its_deadline(tmp_path):
    client = _serving_client()
    clock = FakeClock(T0)
    lifecycle, supervisor = funded(tmp_path, client, clock=clock, cap=100.0)
    created = lifecycle.create(_serving())
    assert created.outcome == "ok", created.detail
    clock.advance(hours=23, minutes=30)
    supervisor.tick()
    op = _op(lifecycle)
    assert (
        op["extensionRefused"]
        and "budget-aggregate-cap-exceeded" in op["extensionRefused"]["detail"]
    )
    alerts = json.loads((tmp_path / "ops" / "alerts.json").read_text())
    assert any(a["kind"] == "serving-budget-exhausted" for a in alerts["alerts"])
    clock.advance(minutes=31)
    report = supervisor.tick()
    assert report["operations"][0]["outcome"] == "settled"
    assert client.pods[created.pod["id"]]["desiredStatus"] == "EXITED"
    assert _reservation(lifecycle)["status"] == "settled"


def test_the_worker_crashing_or_exiting_is_stopped_and_settled(tmp_path):
    client, clock, lifecycle, supervisor = _setup(tmp_path, _client())
    created = lifecycle.create(c04._training())
    pod_id = created.pod["id"]
    clock.advance(hours=2)
    client.pods[pod_id]["status"] = "FAILED"  # the GPU worker crashed
    report = supervisor.tick()
    assert report["operations"][0]["outcome"] == "settled"
    op = _op(lifecycle)
    assert {b["kind"] for b in op["breaches"]} >= {"crash"}
    assert client.pods[pod_id]["desiredStatus"] == "EXITED"
    assert _reservation(lifecycle)["settledUsd"] == pytest.approx(5.0, rel=0.05)


def test_watchdog_runtime_is_anchored_on_the_provider_clock(tmp_path):
    """The per-Pod watchdog used its own state start: wiping watchdog.json and
    recreating the lease reset maxRunHours. It anchors on createdAt now."""
    clock = FakeClock(T0)
    client = _client()
    client.clock = clock
    pod = client.create_pod(
        {"name": "aivo-ali-training-a100", "gpuTypeId": c04.GPU_A100,
         "dataCenterIds": ["US-KS-2"], "networkVolumeId": "vol-ks2-train"},
        "train-k-1",
    )  # fmt: skip
    client.mark_running(pod["id"])
    start_lease(tmp_path / "wd", "aivo-ali-training-a100", ttl_seconds=900, now=clock.now)
    first = WatchdogController(c04._training(), pod["id"], client, tmp_path / "wd", clock=clock)
    clock.advance(hours=10)
    heartbeat = tmp_path / "hb.json"
    heartbeat.write_text(json.dumps({"at": clock.now.strftime("%Y-%m-%dT%H:%M:%SZ")}))
    first.activity_file = heartbeat
    assert first.tick()["outcome"] == "watching"
    # the controller's state is LOST and the lease recreated at T0+20h
    clock.advance(hours=10)
    (tmp_path / "wd" / "watchdog.json").unlink()
    start_lease(tmp_path / "wd", "aivo-ali-training-a100", ttl_seconds=900, now=clock.now)
    clock.advance(hours=4, minutes=30)  # T0+24.5h since the provider created it
    heartbeat.write_text(json.dumps({"at": clock.now.strftime("%Y-%m-%dT%H:%M:%SZ")}))
    reborn = WatchdogController(
        c04._training(), pod["id"], client, tmp_path / "wd", clock=clock, activity_file=heartbeat
    )
    tick = reborn.tick()
    assert tick["outcome"] == "cleaned-up", tick
    assert "deadline" in [b["kind"] for b in reborn.state["breaches"]]
    assert reborn.state["providerCreatedAt"] == T0.strftime("%Y-%m-%dT%H:%M:%SZ")


# ── orphans ───────────────────────────────────────────────────────────


def test_a_late_surfacing_duplicate_is_detected_stopped_and_accounted(tmp_path):
    client, _clock, lifecycle, supervisor = _setup(tmp_path, _client())
    client.create_script = ["accept-then-503", "ok"]
    client.visibility_delay_reads = 10_000  # longer than the visibility window
    result = lifecycle.create(c04._training())
    assert result.outcome == "ok" and result.detail == "created"
    assert _creates(client) == 2 and len(client.pods) == 2  # the risk the window bounds
    primary = result.pod["id"]
    duplicate = next(p for p in client.pods if p != primary)
    client._hidden.clear()  # the first Pod finally shows up
    supervisor.tick()
    op = _op(lifecycle)
    assert [o["id"] for o in op["orphans"]] == [duplicate]
    assert client.pods[duplicate]["desiredStatus"] == "TERMINATED"
    assert client.pods[primary]["desiredStatus"] == "RUNNING", "the verified Pod keeps running"
    reservation = _reservation(lifecycle)
    assert reservation["extraPodIds"] == [duplicate] and reservation["podId"] == primary
    with pytest.raises(BudgetRefused, match="pod-attached"):
        lifecycle.budget_ledger.release(reservation["reservationId"])
    _volumes_intact(client)


def test_an_untracked_tagged_pod_gets_its_own_budget_record_and_is_stopped(tmp_path):
    client, clock, lifecycle, supervisor = _setup(tmp_path, _client())
    created = lifecycle.create(c04._training())
    assert lifecycle.terminate(c04._training(), created.pod["id"]).outcome == "ok"
    assert _op(lifecycle)["state"] == "settled"
    # someone creates a Pod with this program's tag outside any operation
    stray = client.create_pod(
        {"name": "aivo-ali-training-a100", "gpuTypeId": c04.GPU_A100,
         "dataCenterIds": ["US-KS-2"], "costCeilingUsdPerHour": 2.5},
        "train-k-1",
    )  # fmt: skip
    unmanaged = client.create_pod({"name": "aivo-ali-training-a100"}, "someone-elses-key")
    clock.advance(hours=3)
    supervisor.tick()
    supervisor.tick()
    orphan_ops = [o for o in lifecycle.operations.all() if o.get("orphan")]
    assert len(orphan_ops) == 1 and orphan_ops[0]["state"] == "settled"
    assert client.pods[stray["id"]]["desiredStatus"] == "TERMINATED"
    assert client.pods[unmanaged["id"]]["desiredStatus"] == "RUNNING", "never touch a foreign Pod"
    rows = lifecycle.budget_ledger.status()["reservations"]
    orphan_row = next(r for r in rows if r["operationId"] == orphan_ops[0]["operationId"])
    assert orphan_row["status"] == "settled" and orphan_row["settledUsd"] > 0
    unmanaged_doc = json.loads((tmp_path / "ops" / "unmanaged.json").read_text())
    assert pod_ref(unmanaged["id"]) in unmanaged_doc["pods"]
    _volumes_intact(client)


# ── an unreadable provider never suspends enforcement ─────────────────


def _alert_kinds(tmp_path) -> set[str]:
    doc = json.loads((tmp_path / "ops" / "alerts.json").read_text())
    return {a["kind"] for a in doc["alerts"]}


def _writes(client, pod_id: str) -> list[str]:
    """The Pod-mutating calls made on ``pod_id``, in order."""
    return [
        op
        for op, target in client.calls
        if target == pod_id and op in ("stop_pod", "delete_pod", "start_pod")
    ]


@pytest.mark.parametrize(
    ("breach", "hours"),
    # $60 cap at $2.50/h + 200 GB of volume storage: spent at ~23.8 h,
    # before the fixed 24 h deadline
    [("deadline", 24.5), ("spend", 23.9)],
)
def test_an_unreadable_provider_never_suspends_the_deadline_or_the_spend_cap(
    tmp_path, breach, hours
):
    """GET /pods/{id} failing used to make the owner's pass return
    ``observe-failed`` BEFORE any breach was computed: a Pod ran hours past
    its fixed deadline and its spend cap with no stop and no alert. Both
    limits are durable facts; the stop is sent by the recorded id."""
    client, clock, lifecycle, supervisor = _setup(tmp_path, _client())
    created = lifecycle.create(c04._training())
    assert created.outcome == "ok", created.detail
    pod_id = created.pod["id"]
    client.mark_running(pod_id)
    client.fail_next["get_pod"] = 10**6  # the Pod can no longer be read at all
    clock.advance(hours=hours)
    supervisor.tick()
    op = _op(lifecycle)
    kinds = {b["kind"] for b in op["breaches"]}
    assert breach in kinds and (breach == "deadline" or "deadline" not in kinds), kinds
    # convergent writes by the recorded id; never a delete of a deadline /
    # spend stop (the stopped Pod is kept), never a start
    assert set(_writes(client, pod_id)) == {"stop_pod"}, "the stop was withheld for want of a read"
    assert client.pods[pod_id]["desiredStatus"] == "EXITED"
    # sent is not verified: the reservation stays held until a read confirms it
    assert op["state"] == "shutdown-pending"
    reservation = _reservation(lifecycle)
    assert reservation["status"] == "reserved" and reservation["holdReason"] == "shutdown-pending"
    assert "unresolved-shutdown" in _alert_kinds(tmp_path)
    # the provider is readable again: the stop is verified and the spend settled
    client.fail_next["get_pod"] = 0
    clock.advance(minutes=5)
    supervisor.tick()
    assert _op(lifecycle)["state"] == "settled"
    reservation = _reservation(lifecycle)
    assert reservation["status"] == "settled" and reservation["settledUsd"] >= 2.5 * hours
    assert "start_pod" not in _writes(client, pod_id)
    _volumes_intact(client)


def test_an_operator_shutdown_is_sent_by_id_while_the_provider_is_unreadable(tmp_path):
    client, _clock, lifecycle, supervisor = _setup(tmp_path, _client())
    created = lifecycle.create(c04._training())
    pod_id = created.pod["id"]
    client.fail_next["get_pod"] = 10**6
    supervisor.operator_shutdown(_op(lifecycle)["operationId"])
    supervisor.tick()
    op = _op(lifecycle)
    assert "operator-shutdown" in {b["kind"] for b in op["breaches"]}
    assert set(_writes(client, pod_id)) == {"stop_pod"}
    assert op["state"] == "shutdown-pending"
    assert _reservation(lifecycle)["status"] == "reserved"
    client.fail_next["get_pod"] = 0
    supervisor.tick()
    assert _op(lifecycle)["state"] == "settled"
    assert client.pods[pod_id]["desiredStatus"] == "EXITED"


def test_terminate_sends_stop_and_delete_by_id_when_the_pre_read_fails(tmp_path):
    client, _clock, lifecycle, supervisor = _setup(tmp_path, _client())
    created = lifecycle.create(c04._training())
    pod_id = created.pod["id"]
    client.fail_next["get_pod"] = 10**6
    result = lifecycle.terminate(c04._training(), pod_id)
    assert _writes(client, pod_id) == ["stop_pod", "delete_pod"]
    assert client.pods[pod_id]["desiredStatus"] == "TERMINATED"
    # sent but not READ BACK: never reported terminated, the budget stays held
    assert result.outcome == "hold" and "shutdown-pending" in result.detail
    assert _reservation(lifecycle)["status"] == "reserved"
    client.fail_next["get_pod"] = 0
    supervisor.tick()
    assert _op(lifecycle)["state"] == "settled"
    assert _reservation(lifecycle)["status"] == "settled"
    _volumes_intact(client)


def test_an_unreadable_serving_pod_is_alerted_never_extended_and_stopped_at_its_deadline(
    tmp_path,
):
    client = _serving_client()
    clock = FakeClock(T0)
    lifecycle, supervisor = funded(tmp_path, client, clock=clock, cap=200.0)
    created = lifecycle.create(_serving())
    assert created.outcome == "ok", created.detail
    pod_id = created.pod["id"]
    deadline = _op(lifecycle)["shutdownDeadline"]
    client.fail_next["get_pod"] = 10**6
    clock.advance(hours=23, minutes=30)  # inside the renewal lead
    assert supervisor.tick()["operations"][0]["outcome"].startswith("observe-failed")
    op = _op(lifecycle)
    assert op["shutdownDeadline"] == deadline and not op.get("extensions"), (
        "a Pod nobody could observe was funded another horizon"
    )
    assert op["lastObservationError"]["consecutive"] == 1
    assert "observation-failing" in _alert_kinds(tmp_path)
    assert _writes(client, pod_id) == [], "within its limits nothing is stopped"
    clock.advance(minutes=31)  # past the unextended deadline
    supervisor.tick()
    op = _op(lifecycle)
    assert "deadline" in {b["kind"] for b in op["breaches"]}
    assert set(_writes(client, pod_id)) == {"stop_pod"}
    assert op["state"] == "shutdown-pending"


# ── the operator gate re-evaluates the durable state ──────────────────


def test_supervisor_alerts_never_report_ok_after_the_owner_is_killed(tmp_path, capsys, monkeypatch):
    """kill -9 leaves no ``stoppedAt``; the gate used to print the dead
    owner's last "0 unresolved" (and "ok" with no file at all) while funded
    Pods ran with nobody enforcing their deadlines."""
    client, clock, lifecycle, supervisor = _setup(tmp_path, _client())
    created = lifecycle.create(c04._training())
    assert created.outcome == "ok"
    supervisor.tick()  # a healthy pass: nothing unresolved
    state, ledger = str(tmp_path / "ops"), str(tmp_path / "ledger.json")
    now = {"t": clock.now}
    monkeypatch.setattr("aivo_runpod.operations._utcnow", lambda: now["t"])

    def alerts() -> tuple[int, dict]:
        rc = deploy.main(["supervisor", "alerts", "--state-dir", state])
        return rc, json.loads(capsys.readouterr().out)

    rc, doc = alerts()
    assert (rc, doc["outcome"], doc["supervisorLive"]) == (0, "ok", True)
    # SIGKILL: no stop(), no further tick — only time passes
    now["t"] = clock.now + timedelta(minutes=10)
    rc, doc = alerts()
    kinds = {a["kind"]: a for a in doc["alerts"]}
    assert (rc, doc["outcome"], doc["supervisorLive"]) == (3, "unresolved", False)
    assert kinds["operations-unsupervised"]["severity"] == "critical"
    assert kinds["operations-unsupervised"]["reason"] == "heartbeat-stale"
    assert kinds["operations-unsupervised"]["operationIds"] == [_op(lifecycle)["operationId"]]
    assert "alerts-stale" in kinds
    assert created.pod["id"] not in json.dumps(doc), "bounded identifiers only"
    # still nobody running a day later: the Pod's limits are projected from
    # the durable record and reported as breached, not silently passed
    now["t"] = clock.now + timedelta(hours=24, minutes=30)
    rc, doc = alerts()
    kinds = {a["kind"]: a for a in doc["alerts"]}
    assert rc == 3 and {"deadline-passed", "spend-cap-reached"} <= set(kinds)
    assert kinds["deadline-passed"]["severity"] == "critical"
    # `status` carries the same re-evaluation — and the same verdict: a
    # status embedding unresolved alerts is never "ok" / exit 0
    rc = deploy.main(["supervisor", "status", "--state-dir", state, "--budget-ledger", ledger])
    status = json.loads(capsys.readouterr().out)
    assert rc == 3 and status["outcome"] == "unresolved"
    assert status["supervisor"]["live"] is False
    assert status["alerts"]["unresolved"] >= 2
    # a MISSING alerts file is never "no alerts", even beside a live owner
    (tmp_path / "ops" / "alerts.json").unlink()
    now["t"] = clock.now
    rc, doc = alerts()
    assert rc == 3 and {a["kind"] for a in doc["alerts"]} == {"alerts-stale"}
    # a restarted owner takes over and evaluates: the gate clears
    clock.advance(minutes=10)
    restarted = Supervisor(
        lifecycle.operations,
        client,
        lifecycle.budget_ledger,
        clock=clock,
        identity={"host": "operator-2", "pid": 303},
    )
    restarted.register()
    restarted.tick()
    now["t"] = clock.now
    assert alerts()[0] == 0
    # nothing funded any more: an absent owner is not an alert
    assert lifecycle.terminate(c04._training(), created.pod["id"]).outcome == "ok"
    now["t"] = clock.now + timedelta(hours=5)
    assert alerts()[0] == 0


def test_a_slow_pass_over_many_operations_keeps_the_owner_live(tmp_path):
    """The owner heartbeats between operations: a pass whose provider reads
    outlast its TTL never makes it look dead (which would refuse every
    admission and raise a false unsupervised alarm mid-pass)."""
    from aivo_runpod.operations import supervisor_live

    client, clock, lifecycle, supervisor = _setup(tmp_path, _client())
    client.volumes["vol-ks2-cache"] = {"id": "vol-ks2-cache", "name": "cache", "sizeGb": 300,
                                       "dataCenterId": "US-KS-2"}  # fmt: skip
    client.prices[(c04.GPU_ADA, "US-KS-2")] = 1.1
    assert lifecycle.create(c04._training()).outcome == "ok"
    assert lifecycle.create(_serving()).outcome == "ok"
    original = client.get_pod

    def slow_read(pod_id):
        clock.advance(seconds=90)  # each read takes 90 s; the owner's TTL is 120 s
        return original(pod_id)

    client.get_pod = slow_read
    report = supervisor.tick()
    assert [o["outcome"] for o in report["operations"]] == ["watching", "watching"]
    assert supervisor_live(lifecycle.operations.supervisor(), clock.now)


# ── the executor stays accountable through a slow create call ─────────


def _await_beat(store: OperationStore, at: datetime, timeout: float = 10.0) -> None:
    """Wait (real time) until the executor's keeper thread has renewed the
    claim at the fake clock's current instant."""
    want = at.strftime("%Y-%m-%dT%H:%M:%SZ")
    end = time.monotonic() + timeout
    while time.monotonic() < end:
        ops = store.all()
        if ops and (ops[0].get("executor") or {}).get("heartbeatAt") == want:
            return
        time.sleep(0.005)
    raise AssertionError(f"the claim keeper never beat at {want}")


@pytest.mark.parametrize("listed_after_seconds", [0, 150])
def test_a_create_call_outlasting_the_claim_ttl_keeps_its_claim_and_its_budget(
    tmp_path, listed_after_seconds
):
    """The transport's paged list-before-POST (3 x 60 s per page) plus the
    POST can outlast the 300 s claim TTL. The claim used to be renewed only
    between steps: the owner took the LIVE executor for dead, anchored the
    visibility window at the pre-lookup mark, "verified" absence and
    released the budget while the POST was still in flight — then the Pod
    appeared, unaccounted. The keeper thread now renews the claim while the
    call blocks: the owner never interferes, nothing is released."""
    policy = OperationPolicy(executor_heartbeat_seconds=0.01)
    client, clock, lifecycle, supervisor = _setup(tmp_path, _client(), policy=policy)
    client.create_script = ["accept-then-lost"]
    client.visibility_delay_seconds = listed_after_seconds
    original = client.create_pod
    outcomes: list[str] = []
    kinds: set[str] = set()

    def slow_lookup_then_post(spec, key):
        for _ in range(8):  # 8 min: past the claim TTL AND the 420 s call bound
            clock.advance(seconds=60)
            _await_beat(lifecycle.operations, clock.now)
            outcomes.append(supervisor.tick()["operations"][0]["outcome"])
        kinds.update(_alert_kinds(tmp_path))
        return original(spec, key)

    client.create_pod = slow_lookup_then_post
    result = lifecycle.create(c04._training())
    assert outcomes == ["executor-owns"] * 8, outcomes
    assert "create-call-overrun" in kinds and "create-outcome-unknown" not in kinds
    if listed_after_seconds == 0:
        assert result.outcome == "ok" and result.detail == "adopted", result.detail
    else:
        # the Pod lists only later: the budget stays reserved while unknown …
        assert result.outcome == "hold" and "create-outcome-unknown" in result.detail
        assert _reservation(lifecycle)["status"] == "reserved"
        for _ in range(12):  # … the owner finds it, stops it and settles it
            clock.advance(seconds=60)
            supervisor.tick()
        assert _op(lifecycle)["state"] == "settled"
    op = _op(lifecycle)  # exactly one operation: no orphan record
    assert op["attempts"][0]["outcome"] == "ambiguous"
    assert op["attempts"][0].get("resolution") != "absent-verified"
    assert (op.get("closure") or {}).get("verdict") != "absent-verified"
    assert _reservation(lifecycle)["status"] in ("reserved", "settled"), "released while unknown"
    assert _creates(client) == 1 and len(client.pods) == 1


def test_without_a_heartbeat_the_bounded_call_still_keeps_the_owner_off(tmp_path):
    """Belt and braces: even if the keeper cannot beat, an attempt still
    inside the transport's call bound (createCallMaxSeconds) is never
    reconciled by anyone else."""
    policy = OperationPolicy(executor_heartbeat_seconds=0)  # no keeper thread
    client, clock, lifecycle, supervisor = _setup(tmp_path, _client(), policy=policy)
    original = client.create_pod
    outcomes: list[str] = []

    def slow(spec, key):
        for _ in range(6):  # 360 s: past the 300 s claim TTL, inside the 420 s bound
            clock.advance(seconds=60)
            outcomes.append(supervisor.tick()["operations"][0]["outcome"])
        return original(spec, key)

    client.create_pod = slow
    result = lifecycle.create(c04._training())
    assert outcomes == ["executor-owns"] * 6, outcomes
    assert result.outcome == "ok" and result.detail == "created", result.detail
    op = _op(lifecycle)
    assert op["state"] == "running" and not op.get("executorLost")


@pytest.mark.parametrize("late_response", ["the-pod", "lost"])
def test_a_late_create_response_never_rewinds_the_owners_shutdown(tmp_path, late_response):
    """A call that overruns even its bound: the owner reconciles, finds the
    Pod and is stopping it (the stop keeps failing) when the create call
    finally returns — with the Pod, or with a lost response. Either is
    recorded; neither may rewind the operation (to ``created-unverified`` /
    ``reconcile-pending``) and let it verify into ``running``."""
    policy = OperationPolicy(executor_heartbeat_seconds=0)
    client, clock, lifecycle, supervisor = _setup(tmp_path, _client(), policy=policy)
    client.fail_next["stop_pod"] = 10**6
    client.fail_next["delete_pod"] = 10**6
    original = client.create_pod
    outcomes: list[str] = []

    def accepted_then_stalled(spec, key):
        pod = original(spec, key)  # accepted and listed at once …
        for _ in range(8):  # … but the response stalls past the 420 s bound
            clock.advance(seconds=60)
            outcomes.append(supervisor.tick()["operations"][0]["outcome"])
        if late_response == "lost":
            raise RunPodResponseLost("simulated: the stalled response never arrived")
        return pod

    client.create_pod = accepted_then_stalled
    result = lifecycle.create(c04._training())
    assert outcomes[:6] == ["executor-owns"] * 6 and outcomes[6:] == ["shutdown-pending"] * 2
    assert result.outcome == "hold" and "shutdown-pending" in result.detail
    op = _op(lifecycle)
    assert op["state"] == "shutdown-pending", "the late response rewound the owner's shutdown"
    attempt = op["attempts"][0]
    if late_response == "the-pod":
        assert attempt["outcome"] == "accepted"
        assert attempt["lateResponse"]["stateWas"] == "shutdown-pending"
    else:
        assert attempt["outcome"] == "ambiguous"
    assert attempt["abandonedResolution"]["cause"] == "executor-lost-during-send"
    assert op["pod"]["boundBy"] == "reconciliation" and op["orphans"] == []
    reservation = _reservation(lifecycle)
    assert reservation["status"] == "reserved" and reservation["holdReason"] == "shutdown-pending"
    client.fail_next["stop_pod"] = client.fail_next["delete_pod"] = 0
    supervisor.tick()
    assert _op(lifecycle)["state"] == "settled" and _creates(client) == 1


# ── absence is proved by consecutive reads, never by one ──────────────


def _blackout_after_create(client) -> None:
    """The executor's single inline reconcile read fails (a streak of 0)."""
    original = client.create_pod

    def create(spec, key):
        try:
            return original(spec, key)
        finally:
            client.fail_next["list_pods"] = 1

    client.create_pod = create


def test_one_empty_read_after_the_window_is_not_proof_of_absence(tmp_path):
    policy = OperationPolicy(inline_reconcile_budget_seconds=0, max_create_attempts=1)
    client, clock, lifecycle, _supervisor = _setup(tmp_path, _client(), policy=policy)
    client.create_script = ["reject-503"]  # not applied — which nobody can know yet
    _blackout_after_create(client)
    result = lifecycle.create(c04._training())
    assert result.outcome == "hold" and "create-outcome-unknown" in result.detail
    op = _op(lifecycle)
    assert [r["result"] for r in op["reconcile"]["reads"]] == ["error"]
    controller = OperationController(
        lifecycle.operations, client, lifecycle.budget_ledger, policy=policy, clock=clock
    )
    resolved = _ts(op["attempts"][0]["resolvedAt"])
    clock.now = resolved + timedelta(seconds=policy.visibility_window_seconds + 60)
    verdicts = []
    for fail in (False, False, True, False, False, False):
        if fail:
            client.fail_next["list_pods"] = 1  # a failed read breaks the streak
        verdicts.append(controller.reconcile_step(op["operationId"]).detail)
        clock.advance(seconds=1)
    assert verdicts == ["pending", "pending", "pending", "pending", "pending", "absent-verified"]
    assert _reservation(lifecycle)["status"] == "reserved"


def test_a_new_send_starts_a_new_absence_proof(tmp_path):
    policy = OperationPolicy(inline_reconcile_budget_seconds=0, max_create_attempts=2)
    client, clock, lifecycle, _supervisor = _setup(tmp_path, _client(), policy=policy)
    client.create_script = ["reject-503", "reject-503"]
    assert lifecycle.create(c04._training()).outcome == "hold"
    op_id = _op(lifecycle)["operationId"]
    controller = OperationController(
        lifecycle.operations, client, lifecycle.budget_ledger, policy=policy, clock=clock
    )
    clock.now = _ts(_op(lifecycle)["attempts"][0]["resolvedAt"]) + timedelta(
        seconds=policy.visibility_window_seconds
    )
    # the executor's read + these two: three consecutive, reaching the window
    assert [controller.reconcile_step(op_id).detail for _ in range(2)] == [
        "pending",
        "absent-verified",
    ]
    # the restarted dispatch may re-send exactly once after VERIFIED absence
    assert lifecycle.create(c04._training()).outcome == "hold"
    op = _op(lifecycle)
    assert _creates(client) == 2
    assert op["attempts"][0]["resolution"] == "absent-verified"
    assert op["attempts"][1]["outcome"] == "ambiguous"
    assert op["reconcile"]["emptyStreak"] == 1, "the earlier send's reads carried over"
    clock.now = _ts(op["attempts"][1]["resolvedAt"]) + timedelta(
        seconds=policy.visibility_window_seconds + 1
    )
    assert controller.reconcile_step(op_id).detail == "pending"
    assert controller.reconcile_step(op_id).detail == "absent-verified"
    assert _op(lifecycle)["attempts"][1]["resolution"] == "absent-verified"


def test_the_owner_alone_needs_consecutive_reads_after_the_call_bound(tmp_path):
    """The dispatch dies INSIDE its create call. The owner (60 s ticks)
    waits out the call bound, anchors the window at its end, and closes the
    intent only after three consecutive empty reads reaching the window —
    a failed read in between restarts the proof."""
    client, clock, lifecycle, supervisor = _setup(tmp_path, _client())

    def die_inside_the_call(spec, key):
        raise _ProcessDeath  # the POST may or may not have left

    client.create_pod = die_inside_the_call
    with pytest.raises(_ProcessDeath):
        lifecycle.create(c04._training())
    sent = _ts(_op(lifecycle)["attempts"][0]["sentAt"])
    clock.now = sent
    outcomes: dict[int, str] = {}
    for minute in range(1, 16):
        clock.advance(seconds=60)
        if minute == 9:
            client.fail_next["list_pods"] = 1
        report = supervisor.tick()
        outcomes[minute] = report["operations"][0]["outcome"] if report["operations"] else "-"
        if outcomes[minute] == "closed-not-created":
            break
    assert [outcomes[m] for m in range(1, 7)] == ["executor-owns"] * 6
    assert [outcomes[m] for m in range(7, 12)] == ["reconcile:pending"] * 5, outcomes
    assert outcomes[12] == "closed-not-created"
    op = _op(lifecycle)
    assert _ts(op["attempts"][0]["resolvedAt"]) == sent + timedelta(seconds=420)
    reservation = _reservation(lifecycle)
    assert reservation["status"] == "released"
    assert reservation["releaseEvidence"]["verdict"] == "absent-verified"
    assert _creates(client) == 0, "the owner never sends a create"


# ── the capped real-provider drill package (prepared, never executed) ─


def test_the_real_provider_drill_package_is_capped_consistent_and_unexecuted():
    import re

    from aivo_runpod.budget import conservative_reservation
    from aivo_runpod.sync import load_config_dict

    plan = json.loads((INFRA / "drills" / "p09-funded-operations-drill.json").read_text())
    assert plan["kind"] == "aivo.runpod-funded-operations-drill/1"
    assert plan["executed"] is False and plan["status"] == "PREPARED-NOT-EXECUTED"
    # it grants nothing: no authority reference means NOT authorized
    assert plan["requiresExplicitBudgetAuthority"] is True
    assert plan["budgetAuthority"]["reference"] is None
    limits, over = plan["limits"], plan["template"]["overrides"]
    base = json.loads((REPO_ROOT / plan["template"]["base"]).read_text())
    assert over["costCeilingUsdPerHour"] == limits["costCeilingUsdPerHour"]
    assert limits["costCeilingUsdPerHour"] <= base["costCeilingUsdPerHour"]
    assert set(limits["dataCenterIds"]) <= set(base["dataCenterIds"])
    assert limits["gpuProfile"] == base["gpuProfile"] and limits["cloudType"] == "SECURE"
    assert over["spendControls"]["maxRunHours"] == limits["maxRunHoursPerPod"] <= 0.25
    worst = limits["maxPodsTotal"] * limits["maxRunHoursPerPod"] * limits["costCeilingUsdPerHour"]
    assert limits["worstCaseComputeUsd"] == pytest.approx(worst)
    assert worst < limits["ledgerAggregateCapUsd"] <= 5.0
    # the conservative reservation the REAL code will take for one drill op
    raw = {k: v for k, v in base.items() if not k.startswith("$")}
    raw.update(over)
    config = load_config_dict(raw)
    one = conservative_reservation(config)["estimatedSpendUsd"]
    assert one * limits["maxConcurrentPods"] <= limits["ledgerAggregateCapUsd"]
    assert one <= over["spendControls"]["maxTotalSpendUsd"] + 0.05
    # every CLI surface the package names exists; nothing mutates a volume
    commands = [c for s in plan["scenarios"] for c in s["commands"]] + plan["setup"]
    for command in commands:
        if "deploy.py " in command:
            assert command.split("deploy.py ", 1)[1].split()[0] in deploy.OPERATIONS, command
    assert "created: 0, deleted: 0" in limits["networkVolumes"]
    assert {s["id"] for s in plan["scenarios"]} == {
        "S1-happy-path",
        "S2-lost-response",
        "S3-dispatch-cancellation",
        "S4-supervisor-crash-and-deadline",
    }
    text = json.dumps(plan)
    assert not re.search(r"rpa_[A-Za-z0-9]{16,}|sk-[A-Za-z0-9]{16,}|hf_[A-Za-z0-9]{16,}", text)


# ── the ledger's own guards ───────────────────────────────────────────


def test_the_ledger_only_frees_a_reservation_with_proof_nothing_exists(tmp_path):
    ledger = BudgetLedger(tmp_path / "ledger.json", 200.0)
    held = ledger.reserve("op-a", 60.0, 2.5, 24, 0.0, operation_id="op-a")
    with pytest.raises(BudgetRefused, match="release needs evidence"):
        ledger.release(held.reservation_id)
    with pytest.raises(BudgetRefused, match="release needs evidence"):
        ledger.release(held.reservation_id, {"verdict": "stop-attempted"})
    ledger.hold(held.reservation_id, "shutdown-pending")
    with pytest.raises(BudgetRefused, match="shutdown-pending"):
        ledger.release(held.reservation_id, {"verdict": "never-attempted"})
    with pytest.raises(BudgetRefused, match="settlement-unverified"):
        ledger.settle(held.reservation_id, 3.0, "x", {"verified": False})
    # accrual is monotonic and counts against the cap past the estimate
    ledger.accrue(held.reservation_id, 75.0)
    ledger.accrue(held.reservation_id, 10.0)
    assert ledger.status()["outstandingUsd"] == 75.0
    settled = ledger.settle(held.reservation_id, 12.0, "x", {"verified": True})
    assert settled.status == "settled" and settled.settled_usd == 75.0, "never below accrued"
    with pytest.raises(BudgetRefused, match="accounted spend is never released"):
        ledger.release(held.reservation_id, {"verdict": "absent-verified"})
    free = ledger.reserve("manual", 10.0, 1.0, 10, 0.0)
    assert ledger.release(free.reservation_id).status == "released"  # unbound, never used
    over = ledger.reserve("orphan", 500.0, 2.5, 1, 0.0, force_over_cap=True)
    assert over.over_cap is True and ledger.status()["overCap"] is True


# ── operator surface ──────────────────────────────────────────────────


def test_supervisor_cli_status_alerts_and_refusals(tmp_path, capsys, monkeypatch):
    client, clock, lifecycle, supervisor = _setup(tmp_path, _client())
    client.post_create_cost_per_hr = 99.0
    client.fail_next["stop_pod"] = 2
    client.fail_next["delete_pod"] = 2
    assert lifecycle.create(c04._training()).outcome == "hold"
    supervisor.tick()  # the owner's retry fails as well: an unresolved shutdown
    state = str(tmp_path / "ops")
    assert deploy.main(["supervisor", "alerts", "--state-dir", state]) == 3
    printed = json.loads(capsys.readouterr().out)
    assert printed["outcome"] == "unresolved"
    assert printed["alerts"][0]["kind"] == "unresolved-shutdown"
    assert next(iter(client.pods)) not in json.dumps(printed)
    ledger = str(tmp_path / "ledger.json")
    assert (
        deploy.main(["supervisor", "status", "--state-dir", state, "--budget-ledger", ledger]) == 3
    )
    status = json.loads(capsys.readouterr().out)
    assert status["outcome"] == "unresolved"
    assert status["openOperations"][0]["state"] == "shutdown-pending"
    assert status["budget"]["heldReservations"] == 1
    # a one-shot tick while the resident owner is live is refused
    supervisor.heartbeat()
    monkeypatch.setattr("aivo_runpod.operations._utcnow", lambda: clock.now + timedelta(seconds=1))
    rc = deploy.main(["supervisor", "tick", "--state-dir", state, "--budget-ledger", ledger])
    assert rc == 1 and "supervisor-already-active" in capsys.readouterr().out
    # never on a Pod, never inside the repository
    monkeypatch.setenv("RUNPOD_POD_ID", "on-a-pod")
    assert deploy.main(["supervisor", "run", "--state-dir", state, "--budget-ledger", ledger]) == 1
    assert "operator-only-command" in capsys.readouterr().out
    monkeypatch.delenv("RUNPOD_POD_ID")
    inside = str(REPO_ROOT / "infra" / "runpod" / "state")
    assert deploy.main(["supervisor", "status", "--state-dir", inside]) == 1
    assert "state-dir-inside-repository" in capsys.readouterr().out
    # an operator shutdown request is durable; the owner executes it
    op_id = _op(lifecycle)["operationId"]
    assert (
        deploy.main(["supervisor", "shutdown", "--state-dir", state, "--operation-id", op_id]) == 0
    )
    capsys.readouterr()
    assert _op(lifecycle)["cancelRequested"]["by"] == "operator"


# ── a hung executor never holds a Pod past its limits (review round 3) ─


class _Hang:
    """Blocks one provider call of the EXECUTOR's thread — the dispatch
    process hung inside it — while its keeper thread keeps the claim alive.
    Armed only while the operation is in ``state``; ``after`` applies the
    call first and hangs before it returns (a create the provider accepted
    whose response never comes back)."""

    def __init__(self, client, name: str, store: OperationStore, state: str, after=False):
        self.release = threading.Event()
        self.entered = threading.Event()
        self.thread_id: int | None = None
        original = getattr(client, name)

        def armed() -> bool:
            ops = store.all()
            return bool(ops) and ops[0]["state"] == state

        def call(*args, **kwargs):
            if threading.get_ident() != self.thread_id or self.release.is_set() or not armed():
                return original(*args, **kwargs)
            result = original(*args, **kwargs) if after else None
            self.entered.set()
            self.release.wait(60)
            return result if after else original(*args, **kwargs)

        setattr(client, name, call)

    def run(self, lifecycle, config) -> tuple[threading.Thread, dict]:
        result: dict = {}

        def target() -> None:
            self.thread_id = threading.get_ident()
            result["r"] = lifecycle.create(config)

        thread = threading.Thread(target=target, daemon=True)
        thread.start()
        assert self.entered.wait(20), "the executor never reached the hung call"
        return thread, result


def _beat_then_tick(lifecycle, supervisor, clock, **delta) -> dict:
    """Advance the clock; while the executor's claim is held, wait for its
    keeper to renew it at the new instant (it is ALIVE), then let the owner
    run one pass."""
    clock.advance(**delta)
    if not (_op(lifecycle).get("executor") or {}).get("releasedAt"):
        _await_beat(lifecycle.operations, clock.now)
    return supervisor.tick()


def _gate(tmp_path, capsys, monkeypatch, clock, *extra: str) -> tuple[int, dict]:
    """``deploy.py supervisor alerts`` evaluated at the fake clock."""
    monkeypatch.setattr("aivo_runpod.operations._utcnow", lambda: clock.now)
    capsys.readouterr()
    rc = deploy.main(["supervisor", "alerts", "--state-dir", str(tmp_path / "ops"), *extra])
    return rc, json.loads(capsys.readouterr().out)


def _owner_file_says_ok(lifecycle, supervisor, clock) -> None:
    """A LIVE owner whose last written alerts file lists nothing: the gate
    must re-derive what is unresolved rather than trust that file."""
    supervisor.heartbeat()
    lifecycle.operations.write_alerts([], clock.now)


@pytest.mark.parametrize(
    ("hung_in", "state", "script"),
    [
        # the post-create observation read never returns
        ("get_pod", "created-unverified", {}),
        # the reconciling list after an ambiguous create never returns
        ("list_pods", "reconcile-pending", {"create_script": ["accept-then-503"]}),
        # the compensating stop of a quarantined Pod never returns
        ("stop_pod", "shutdown-pending", {"post_create_cost_per_hr": 99.0}),
    ],
)
def test_a_hung_executor_is_displaced_and_its_pod_stopped(
    tmp_path, capsys, monkeypatch, hung_in, state, script
):
    """The keeper thread renews the executor's claim for as long as the
    PROCESS lives, so an executor hung inside a provider call used to keep
    the owner at ``executor-owns`` forever: its Pod ran on (the review's
    probe: 6 h past the fixed deadline) and ``supervisor alerts`` said ok.
    Progress, not liveness, now decides: past the stall bound the owner
    fences the claim and stops the Pod under the same reservation."""
    policy = OperationPolicy(executor_heartbeat_seconds=0.01)
    client, clock, lifecycle, supervisor = _setup(tmp_path, _client(), policy=policy)
    for attr, value in script.items():
        setattr(client, attr, value)
    hang = _Hang(client, hung_in, lifecycle.operations, state)
    thread, result = hang.run(lifecycle, c04._training())
    op = _op(lifecycle)
    assert op["state"] == state and not op["executor"]["releasedAt"]
    pod_id = next(iter(client.pods))
    assert client.pods[pod_id]["desiredStatus"] == "RUNNING"
    # inside the stall bound a live executor keeps its operation
    report = _beat_then_tick(lifecycle, supervisor, clock, seconds=300)
    assert report["operations"][0]["outcome"] == "executor-owns"
    assert policy.stall_seconds() == 720.0
    clock.advance(seconds=policy.stall_seconds())
    _await_beat(lifecycle.operations, clock.now)
    # the gate re-derives it although the live owner's file says nothing
    _owner_file_says_ok(lifecycle, supervisor, clock)
    rc, doc = _gate(tmp_path, capsys, monkeypatch, clock)
    kinds = {a["kind"]: a for a in doc["alerts"]}
    inherent = {"unresolved-shutdown"} if state == "shutdown-pending" else set()
    assert rc == 3 and set(kinds) == {"executor-stalled", *inherent}, kinds
    assert kinds["executor-stalled"]["operationId"] == op["operationId"]
    # the owner displaces the hung executor and stops the Pod itself
    supervisor.tick()
    op = _op(lifecycle)
    assert op["executorFenced"]["reason"] == "executor-stalled"
    assert op["executor"]["releasedAt"] and op["executor"]["fencedBy"]["reason"]
    assert op["state"] == "settled", op["state"]
    assert client.pods[pod_id]["desiredStatus"] in ("EXITED", "TERMINATED")
    reservation = _reservation(lifecycle)
    assert reservation["status"] == "settled" and reservation["settledUsd"] > 0
    # the dispatch process comes back: every write it attempts is refused
    hang.release.set()
    thread.join(30)
    assert result["r"].outcome == "hold", result["r"].detail
    assert _op(lifecycle)["state"] == "settled"
    assert _creates(client) == 1 and len(client.pods) == 1
    assert _gate(tmp_path, capsys, monkeypatch, clock)[0] == 0
    _volumes_intact(client)


def test_the_stall_bound_runs_from_the_states_entry_not_from_the_claim(tmp_path):
    """An executor that legitimately spent minutes reconciling (the Pod
    listed late) and then entered observation is measured from THAT state's
    entry: it is not displaced for time it spent making progress."""
    policy = OperationPolicy(executor_heartbeat_seconds=0.01)
    client, clock, lifecycle, supervisor = _setup(tmp_path, _client(), policy=policy)
    client.create_script = ["accept-then-lost"]
    client.visibility_delay_seconds = 150  # listed late, inside the 180 s window
    hang = _Hang(client, "get_pod", lifecycle.operations, "created-unverified")
    thread, result = hang.run(lifecycle, c04._training())
    op = _op(lifecycle)
    entered = _ts(op["stateSince"])
    claimed = _ts(op["executor"]["claimedAt"])
    assert op["state"] == "created-unverified" and (entered - claimed).total_seconds() >= 150
    assert len(op["attempts"]) == 1 and op["attempts"][0]["resolution"] == "found"
    # 700 s in this state (1100 s+ since the claim): still progressing
    report = _beat_then_tick(
        lifecycle, supervisor, clock, seconds=700 - (clock.now - entered).seconds
    )
    assert report["operations"][0]["outcome"] == "executor-owns"
    report = _beat_then_tick(lifecycle, supervisor, clock, seconds=60)
    assert _op(lifecycle)["executorFenced"]["reason"] == "executor-stalled"
    assert _op(lifecycle)["state"] == "settled"
    hang.release.set()
    thread.join(30)
    assert result["r"].outcome == "hold" and _creates(client) == 1


@pytest.mark.parametrize(
    ("breach", "hours"),
    # $60 cap at $2.50/h + 200 GB of volume storage: spent at ~23.8 h,
    # before the fixed 24 h deadline
    [("deadline", 24.5), ("spend", 23.9)],
)
def test_a_live_executor_never_holds_a_pod_past_its_deadline_or_spend_cap(
    tmp_path, capsys, monkeypatch, breach, hours
):
    """The fixed deadline and spend cap do not depend on the dispatch job:
    even an executor the stall bound would still tolerate is displaced the
    moment its operation reaches a limit, and the Pod is STOPPED there (a
    limit stop keeps the Pod). The gate names the limit in any state in
    which a Pod may exist — not only ``running``."""
    policy = OperationPolicy(executor_heartbeat_seconds=0.01, executor_stall_seconds=10**9)
    client, clock, lifecycle, supervisor = _setup(tmp_path, _client(), policy=policy)
    hang = _Hang(client, "get_pod", lifecycle.operations, "created-unverified")
    thread, result = hang.run(lifecycle, c04._training())
    pod_id = next(iter(client.pods))
    report = _beat_then_tick(lifecycle, supervisor, clock, hours=hours - 1)
    assert report["operations"][0]["outcome"] == "executor-owns"
    clock.advance(hours=1)
    _await_beat(lifecycle.operations, clock.now)
    _owner_file_says_ok(lifecycle, supervisor, clock)
    rc, doc = _gate(tmp_path, capsys, monkeypatch, clock)
    kinds = {a["kind"]: a for a in doc["alerts"]}
    want = {"deadline": "deadline-passed", "spend": "spend-cap-reached"}[breach]
    assert rc == 3 and want in kinds and kinds[want]["severity"] == "critical", kinds
    assert kinds[want]["state"] == "created-unverified"
    supervisor.tick()
    op = _op(lifecycle)
    assert breach in op["executorFenced"]["reason"].split(",")
    assert op["cancelRequested"]["by"] == "supervisor"
    assert op["shutdown"]["reason"].split(",")[0] == op["executorFenced"]["reason"].split(",")[0]
    assert op["state"] == "settled"
    # a limit stop keeps the stopped Pod; nothing was deleted
    assert _writes(client, pod_id) == ["stop_pod"]
    assert client.pods[pod_id]["desiredStatus"] == "EXITED"
    reservation = _reservation(lifecycle)
    assert reservation["status"] == "settled" and reservation["settledUsd"] >= 2.5 * (hours - 0.1)
    hang.release.set()
    thread.join(30)
    assert result["r"].outcome == "hold"
    assert _op(lifecycle)["state"] == "settled" and _creates(client) == 1
    _volumes_intact(client)


def test_a_create_call_still_in_the_transport_is_never_displaced_but_its_pod_is_stopped(
    tmp_path, capsys, monkeypatch
):
    """An executor hung INSIDE its create call (the provider accepted it; the
    response never comes) is never displaced while no Pod is bound: the POST
    may still be in the transport's hands. Past the fixed deadline the owner
    LOOKS for its Pod (a read only — no reconcile verdict, no state
    rewind), binds it, then displaces the executor and stops the Pod."""
    policy = OperationPolicy(executor_heartbeat_seconds=0.01)
    client, clock, lifecycle, supervisor = _setup(tmp_path, _client(), policy=policy)
    hang = _Hang(client, "create_pod", lifecycle.operations, "create-in-flight", after=True)
    thread, result = hang.run(lifecycle, c04._training())
    pod_id = next(iter(client.pods))
    # past the call bound AND the stall bound: still the executor's
    report = _beat_then_tick(lifecycle, supervisor, clock, hours=2)
    assert report["operations"][0]["outcome"] == "executor-owns"
    op = _op(lifecycle)
    assert op["state"] == "create-in-flight" and op["attempts"][0]["outcome"] == "sending"
    assert "create-call-overrun" in _alert_kinds(tmp_path)
    assert "executor-stalled" not in _alert_kinds(tmp_path)
    # past the deadline, the Pod not listed yet: a read only — the send stays
    # the executor's, nothing is rewound or proven absent
    client._hidden_until[pod_id] = clock.now + timedelta(hours=30)
    report = _beat_then_tick(lifecycle, supervisor, clock, hours=23)
    assert report["operations"][0]["outcome"] == (
        "executor-owns:limit-reached:deadline,spend:pod-not-found"
    )
    op = _op(lifecycle)
    assert op["state"] == "create-in-flight" and op["attempts"][0]["outcome"] == "sending"
    assert op["reconcile"]["verdict"] == "pending" and not op["executor"]["releasedAt"]
    assert {"deadline-passed", "spend-cap-reached"} <= _alert_kinds(tmp_path)
    # listed: found by name + tag, bound, displaced, stopped
    client._hidden_until.clear()
    report = _beat_then_tick(lifecycle, supervisor, clock, minutes=1)
    op = _op(lifecycle)
    assert op["state"] == "settled", (op["state"], report["operations"])
    assert op["pod"]["id"] == pod_id and op["pod"]["boundBy"] == "reconciliation"
    assert op["executorFenced"]["stateWas"] == "created-unverified"
    attempt = op["attempts"][0]
    assert attempt["outcome"] == "ambiguous" and attempt["resolution"] == "found"
    assert (op["reconcile"] or {}).get("verdict") == "found"
    assert client.pods[pod_id]["desiredStatus"] == "EXITED"
    hang.release.set()
    thread.join(30)
    assert result["r"].outcome == "hold"
    op = _op(lifecycle)
    assert op["state"] == "settled" and op["orphans"] == []
    assert _creates(client) == 1 and len(client.pods) == 1
    assert _reservation(lifecycle)["status"] == "settled"


def test_a_re_attempt_is_never_rearmed_under_an_owner_that_moved_the_operation(tmp_path):
    """After a verified absence the executor re-arms a bounded re-attempt.
    That step is a compare-and-set: an operation the owner meanwhile bound a
    Pod to, cancelled or is stopping is never rewound to ``acknowledged``
    (from where another create could be sent)."""
    from aivo_runpod.operations import FundedCreateExecutor

    client, _clock, lifecycle, _supervisor = _setup(tmp_path, _client())
    client.post_create_cost_per_hr = 99.0
    client.fail_next["stop_pod"] = client.fail_next["delete_pod"] = 10**6
    assert lifecycle.create(c04._training()).outcome == "hold"
    op = _op(lifecycle)
    assert op["state"] == "shutdown-pending"
    executor = FundedCreateExecutor(
        lifecycle.operations, client, lifecycle.budget_ledger, clock=_clock
    )
    assert executor._claim(op["operationId"])
    with pytest.raises(Exception, match="rearm-refused:shutdown-pending"):
        executor._rearm(op["operationId"])
    assert _op(lifecycle)["state"] == "shutdown-pending"


# ── an unreadable or missing operation record is never unsupervised ───


def _tear(lifecycle) -> tuple[Path, bytes]:
    """A torn record (a short write, a bad hand edit)."""
    path = next((lifecycle.operations.ops_dir).glob("op-*.json"))
    raw = path.read_bytes()
    path.write_bytes(raw[: len(raw) // 2])
    return path, path.read_bytes()


def test_an_unreadable_record_is_alerted_refused_and_recovered_from_its_reservation(
    tmp_path, capsys, monkeypatch
):
    """``OperationStore.all()`` silently dropped a record it could not parse:
    the owner's tick, the orphan scan and the operator gate all skipped it —
    a funded Pod ran 30 h against a 24 h deadline and ``supervisor alerts``
    said ok (the review's probe). It is now a critical alert, admission in
    that store is refused, the same key can never overwrite it, and the
    owner rebuilds it from its budget reservation: the Pod is stopped (kept)
    and settled under THAT reservation; the damaged bytes are kept."""
    # the ledger stamps a reservation with the wall clock: start the test
    # clock there, so the recovered spend is accounted on one timeline
    client, clock, lifecycle, supervisor = _setup(tmp_path, _client(), clock=FakeClock())
    client.volumes["vol-ks2-cache"] = {"id": "vol-ks2-cache", "name": "cache", "sizeGb": 300,
                                       "dataCenterId": "US-KS-2"}  # fmt: skip
    client.prices[(c04.GPU_ADA, "US-KS-2")] = 1.1
    created = lifecycle.create(c04._training())
    assert created.outcome == "ok", created.detail
    pod_id = created.pod["id"]
    client.mark_running(pod_id)
    supervisor.tick()
    reservation_id = _reservation(lifecycle)["reservationId"]
    path, torn = _tear(lifecycle)
    assert lifecycle.operations.all() == []  # what every caller used to see
    clock.advance(hours=30)  # far past the fixed 24 h deadline
    _owner_file_says_ok(lifecycle, supervisor, clock)
    # the gate: critical, bounded (file, reservation, pod ref), exit 3
    rc, doc = _gate(tmp_path, capsys, monkeypatch, clock)
    kinds = {a["kind"]: a for a in doc["alerts"]}
    assert rc == 3 and set(kinds) == {"operation-record-unreadable"}, kinds
    alert = kinds["operation-record-unreadable"]
    assert alert["severity"] == "critical" and alert["file"] == f"operations/{path.name}"
    assert alert["reservationId"] == reservation_id and alert["reservationStatus"] == "reserved"
    assert alert["podRefs"] == [pod_ref(pod_id)] and pod_id not in json.dumps(doc)
    # the same key can neither resume nor overwrite it; nothing new is admitted
    again = lifecycle.create(c04._training())
    assert again.outcome == "refused" and "operation-record-unreadable" in again.detail
    assert path.read_bytes() == torn
    other = lifecycle.create(_serving())
    assert other.outcome == "refused" and "operation-store-unreadable" in other.detail
    assert _creates(client) == 1
    # the owner rebuilds it from the reservation and stops the Pod
    report = supervisor.tick()
    assert report["recovered"] == [
        {
            "unreadableRecord": path.name,
            "problem": "json-invalid",
            "recovery": "recovered:quarantined",
        }
    ]
    op = lifecycle.operations.read(path.stem)
    assert op is not None and op["state"] == "settled"
    assert op["recovered"]["reservationId"] == reservation_id
    assert op["shutdown"]["reason"] == "record-unreadable"
    assert _writes(client, pod_id) == ["stop_pod"], "a recovered Pod is stopped, never deleted"
    assert client.pods[pod_id]["desiredStatus"] == "EXITED"
    kept = tmp_path / "ops" / "operations" / op["recovered"]["damagedCopy"].split("/", 1)[1]
    assert kept.read_bytes() == torn
    ledger = lifecycle.budget_ledger.status()
    rows = [r for r in ledger["reservations"] if r["operationId"] == path.stem]
    assert len(rows) == 1 and rows[0]["reservationId"] == reservation_id
    assert rows[0]["status"] == "settled"
    # accounted from the reservation (before the POST) to the verified stop
    assert rows[0]["settledUsd"] >= 2.5 * (30 - 0.01)
    rc, doc = _gate(tmp_path, capsys, monkeypatch, clock)
    assert rc == 0, doc["alerts"]
    # the key's next intent is a NEW generation beside the recovered record
    # (never its id); the stopped Pod still carries the key, so it is refused
    again = lifecycle.create(c04._training())
    assert again.outcome == "refused" and "idempotency-key-held" in again.detail, again.detail
    states = {
        o["operationId"]: o["state"]
        for o in lifecycle.operations.all()
        if o["operationId"].startswith(path.stem[:-1])
    }
    assert states == {path.stem: "settled", path.stem[:-1] + "2": "closed-not-created"}, states
    # the store admits again
    assert lifecycle.create(_serving()).outcome == "ok"
    assert {k: v["sizeGb"] for k, v in client.volumes.items()} == {
        "vol-ks2-train": 750,
        "vol-ks2-cache": 300,
    }, "a network volume was touched"
    assert not [op for op, _ in client.calls if op.endswith("_network_volume")
                and op != "get_network_volume"]  # fmt: skip


@pytest.mark.parametrize("pod", ["appears", "never-created"])
def test_a_recovered_record_without_a_pod_is_reconciled_by_the_key_hash(
    tmp_path, capsys, monkeypatch, pod
):
    """A record torn while its create outcome was unknown: the reservation
    is held, no Pod is attached. The owner rebuilds it as
    ``reconcile-pending`` (only the key's HASH is known, from the operation
    id) and never proves absence before a create call's bound: a Pod that
    lists is found by that hash and stopped + settled; absence verified over
    the window closes it and releases the reservation with evidence."""
    policy = OperationPolicy(inline_reconcile_budget_seconds=0, max_create_attempts=1)
    client, clock, lifecycle, supervisor = _setup(tmp_path, _client(), policy=policy)
    if pod == "appears":
        client.create_script = ["accept-then-lost"]
        client.visibility_delay_seconds = 3600  # not listed while the executor looks
    else:
        client.create_script = ["reject-lost"]
    result = lifecycle.create(c04._training())
    assert result.outcome == "hold" and "create-outcome-unknown" in result.detail
    path, _torn = _tear(lifecycle)
    report = supervisor.tick()
    assert report["recovered"][0]["recovery"] == "recovered:reconcile-pending"
    op = lifecycle.operations.read(path.stem)
    assert op["idempotencyKey"] is None and op["idempotencyKeyHash"] in path.stem
    resolved = _ts(op["attempts"][0]["resolvedAt"])
    assert resolved >= clock.now + timedelta(seconds=policy.create_call_max_seconds)
    assert "operation-record-recovered" in _alert_kinds(tmp_path)
    # the same key stays refused while the recovered operation is open
    again = lifecycle.create(c04._training())
    assert again.outcome == "refused" and "recovered-operation-open" in again.detail
    if pod == "appears":
        client.visibility_delay_seconds = 0
        client._hidden_until.clear()
        supervisor.tick()
        op = lifecycle.operations.read(path.stem)
        assert op["state"] == "settled" and op["pod"]["boundBy"] == "reconciliation"
        assert next(iter(client.pods.values()))["desiredStatus"] == "TERMINATED"
        assert _reservation(lifecycle)["status"] == "settled"
    else:
        outcomes = []
        for _ in range(20):
            clock.advance(seconds=60)
            outcomes.append(supervisor.tick()["operations"][0]["outcome"])
            if outcomes[-1] == "closed-not-created":
                break
        op = lifecycle.operations.read(path.stem)
        assert op["state"] == "closed-not-created", outcomes
        # nothing proven before the end of a create call's bound + the window
        closed_at = _ts(op["closure"]["at"])
        assert closed_at >= resolved + timedelta(seconds=policy.visibility_window_seconds)
        reservation = _reservation(lifecycle)
        assert reservation["status"] == "released"
        assert reservation["releaseEvidence"]["verdict"] == "absent-verified"
        assert client.pods == {}
    assert _gate(tmp_path, capsys, monkeypatch, clock)[0] == 0
    assert _creates(client) == 1


def test_an_unreadable_record_without_a_budget_record_blocks_until_an_operator_moves_it(
    tmp_path, capsys, monkeypatch
):
    """Nothing is guessed without a budget record: the file stays, the gate
    keeps alerting (critical) and admission stays refused until an operator
    has checked the console and moved the file aside."""
    client, clock, lifecycle, supervisor = _setup(tmp_path, _client())
    stray = lifecycle.operations.ops_dir / "op-0123456789abcdef-g1.json"
    stray.parent.mkdir(parents=True, exist_ok=True)
    stray.write_text('{"kind": "runpod-funded-operation/1", "operationId": "op-0123')
    report = supervisor.tick()
    assert {"unreadableRecord": stray.name, "problem": "json-invalid",
            "recovery": "alert-only:no-budget-record-of-this-store"} in report["errors"]  # fmt: skip
    rc, doc = _gate(tmp_path, capsys, monkeypatch, clock)
    assert rc == 3 and [a["kind"] for a in doc["alerts"]] == ["operation-record-unreadable"]
    assert doc["alerts"][0]["reservationId"] is None
    # it may be a funded Pod: with no live owner it is unsupervised work
    clock.advance(minutes=10)
    rc, doc = _gate(tmp_path, capsys, monkeypatch, clock)
    kinds = {a["kind"]: a for a in doc["alerts"]}
    assert {"operations-unsupervised", "alerts-stale"} <= set(kinds), kinds
    assert kinds["operations-unsupervised"]["operationIds"] == [stray.stem]
    supervisor.tick()
    refused = lifecycle.create(c04._training())
    assert refused.outcome == "refused" and "operation-store-unreadable" in refused.detail
    assert _creates(client) == 0 and _reservation(lifecycle)["status"] == "released"
    moved = lifecycle.operations.ops_dir / "damaged" / stray.name
    moved.parent.mkdir()
    stray.rename(moved)
    assert _gate(tmp_path, capsys, monkeypatch, clock)[0] == 0
    assert lifecycle.create(c04._training()).outcome == "ok"


def test_a_ledger_shared_by_two_stores_never_crosses_their_operations(
    tmp_path, capsys, monkeypatch
):
    """Two operation stores accounting against ONE budget ledger: each
    store's owner cross-checks and recovers only the reservations recorded
    for its own store — never stops the other store's running Pod as
    'missing'."""
    client, clock, lifecycle, supervisor = _setup(tmp_path, _client())
    created = lifecycle.create(c04._training())
    assert created.outcome == "ok"
    other_store = tmp_path / "ops-b"
    lifecycle_b, supervisor_b = funded(
        tmp_path, client, ledger=lifecycle.budget_ledger, clock=clock, state_dir=other_store,
        receipts_dir=tmp_path / "receipts-b",
    )  # fmt: skip
    client.volumes["vol-ks2-cache"] = {"id": "vol-ks2-cache", "name": "cache", "sizeGb": 300,
                                       "dataCenterId": "US-KS-2"}  # fmt: skip
    client.prices[(c04.GPU_ADA, "US-KS-2")] = 1.1
    serving = lifecycle_b.create(_serving())
    assert serving.outcome == "ok", serving.detail
    for owner in (supervisor, supervisor_b):
        report = owner.tick()
        assert report["recovered"] == [] and report["errors"] == [], report
    assert {p["desiredStatus"] for p in client.pods.values()} == {"RUNNING"}
    for state_dir in ("ops", "ops-b"):
        monkeypatch.setattr("aivo_runpod.operations._utcnow", lambda: clock.now)
        rc = deploy.main(["supervisor", "alerts", "--state-dir", str(tmp_path / state_dir)])
        doc = json.loads(capsys.readouterr().out)
        assert rc == 0, doc["alerts"]
    # store B's record goes missing: only B's owner rebuilds it, A's never
    next((other_store / "operations").glob("op-*.json")).unlink()
    assert supervisor.tick()["recovered"] == []
    assert supervisor_b.tick()["recovered"][0]["recovery"] == "recovered:quarantined"
    assert created.pod["id"] in client.pods
    assert client.pods[created.pod["id"]]["desiredStatus"] == "RUNNING"


def test_a_missing_record_is_alerted_and_recovered_from_its_reservation(
    tmp_path, capsys, monkeypatch
):
    """A record deleted by hand (or never written after an orphan's
    reservation): the ledger cross-check finds a held reservation of this
    store with no readable open operation, and the owner rebuilds it."""
    client, clock, lifecycle, supervisor = _setup(tmp_path, _client())
    created = lifecycle.create(c04._training())
    pod_id = created.pod["id"]
    path = next(lifecycle.operations.ops_dir.glob("op-*.json"))
    path.unlink()
    _owner_file_says_ok(lifecycle, supervisor, clock)
    rc, doc = _gate(tmp_path, capsys, monkeypatch, clock)
    kinds = {a["kind"]: a for a in doc["alerts"]}
    assert rc == 3 and set(kinds) == {"reservation-without-open-operation"}, kinds
    alert = kinds["reservation-without-open-operation"]
    assert alert["severity"] == "critical" and alert["operationState"] == "missing"
    assert alert["podRefs"] == [pod_ref(pod_id)]
    report = supervisor.tick()
    assert report["recovered"] == [
        {"missingRecord": path.stem, "recovery": "recovered:quarantined"}
    ]
    assert lifecycle.operations.read(path.stem)["state"] == "settled"
    assert client.pods[pod_id]["desiredStatus"] == "EXITED"
    assert _reservation(lifecycle)["status"] == "settled"
    assert _gate(tmp_path, capsys, monkeypatch, clock)[0] == 0


def test_a_close_whose_release_was_lost_is_released_on_the_next_pass(tmp_path, capsys, monkeypatch):
    """A crash after an operation closed (nothing was created) and before
    its reservation was released: the cross-check reports it, the owner
    completes the release with the operation's own evidence."""
    client, clock, lifecycle, supervisor = _setup(tmp_path, _client(), register=False)

    def die(*_args, **_kwargs):
        raise _ProcessDeath

    monkeypatch.setattr(lifecycle.budget_ledger, "release", die)
    with pytest.raises(_ProcessDeath):
        lifecycle.create(c04._training())  # no owner: refused, closed, then killed
    monkeypatch.undo()
    assert _op(lifecycle)["state"] == "closed-not-attempted"
    assert _reservation(lifecycle)["status"] == "reserved"
    ledger = str(tmp_path / "ledger.json")
    rc, doc = _gate(tmp_path, capsys, monkeypatch, clock, "--budget-ledger", ledger)
    kinds = {a["kind"]: a for a in doc["alerts"]}
    assert rc == 3 and kinds["reservation-without-open-operation"]["operationState"] == (
        "closed-not-attempted"
    )
    report = supervisor.tick()
    assert report["recovered"][0]["recovery"] == "recovered:ledger-release-completed"
    reservation = _reservation(lifecycle)
    assert reservation["status"] == "released"
    assert reservation["releaseEvidence"]["verdict"] == "never-attempted"
    assert _gate(tmp_path, capsys, monkeypatch, clock, "--budget-ledger", ledger)[0] == 0
    assert _creates(client) == 0


def test_an_unparsable_alerts_file_or_ledger_is_alerted_never_a_crash_or_ok(
    tmp_path, capsys, monkeypatch
):
    _unused, clock, lifecycle, supervisor = _setup(tmp_path, _client())
    assert lifecycle.create(c04._training()).outcome == "ok"
    supervisor.tick()
    (tmp_path / "ops" / "alerts.json").write_text('{"kind": "runpod-operator-al')
    rc, doc = _gate(tmp_path, capsys, monkeypatch, clock)
    assert rc == 3 and [a["kind"] for a in doc["alerts"]] == ["alerts-stale"]
    supervisor.tick()
    (tmp_path / "ledger.json").write_text('{"kind": "runpod-budget-ledger/1", "reserv')
    rc, doc = _gate(tmp_path, capsys, monkeypatch, clock)
    kinds = {a["kind"]: a for a in doc["alerts"]}
    assert rc == 3 and kinds["budget-ledger-unreadable"]["severity"] == "critical", kinds


def test_a_short_write_is_completed_or_refused_never_renamed_into_place(tmp_path, monkeypatch):
    """``durable_write_json`` wrote once and ignored the count ``os.write``
    returned: a short write (a full disk, a quota) was fsynced and renamed
    over the record — the torn record above. Every byte is written, or the
    write fails and the previous document stays."""
    import aivo_runpod.budget as budget_module

    target = tmp_path / "doc.json"
    budget_module.durable_write_json(target, {"v": 1})
    real_write = os.write
    monkeypatch.setattr(budget_module.os, "write", lambda fd, data: real_write(fd, bytes(data)[:7]))
    doc = {"kind": "x", "payload": "y" * 500}
    budget_module.durable_write_json(target, doc)
    assert json.loads(target.read_text()) == doc
    monkeypatch.setattr(budget_module.os, "write", lambda fd, data: 0)
    with pytest.raises(OSError, match="short-write"):
        budget_module.durable_write_json(target, {"v": 3})
    assert json.loads(target.read_text()) == doc, "a failed write replaced the record"
    assert [p.name for p in tmp_path.iterdir()] == ["doc.json"], "a temp file was left behind"


# ══ hardening h5: residuals of the adversarial P09 reviews ═══════════
#
# Each test below fails on the integration head before its fix (or, for
# a guard that already existed, kills the reviewer's surviving mutant).


def _running(tmp_path, client=None, **kwargs):
    """A verified, supervised, RUNNING training operation."""
    client, clock, lifecycle, supervisor = _setup(tmp_path, client or _client(), **kwargs)
    created = lifecycle.create(c04._training())
    assert created.outcome == "ok", created.detail
    pod_id = created.pod["id"]
    client.mark_running(pod_id)
    return client, clock, lifecycle, supervisor, pod_id


# ── the watch pass's provider-observed breaches, each killed ──────────


def test_a_drifted_price_is_stopped_deleted_and_settled(tmp_path):
    """Reviewer mutant ``no-price-drift-breach`` survived: a Pod whose
    observed price rose above the ceiling kept running under supervision."""
    client, clock, lifecycle, supervisor, pod_id = _running(tmp_path)
    clock.advance(hours=1)
    client.pods[pod_id]["costPerHr"] = 9.99  # the ceiling is 2.50
    supervisor.tick()
    op = _op(lifecycle)
    assert "price-drift" in {b["kind"] for b in op["breaches"]}
    assert _writes(client, pod_id) == ["stop_pod", "delete_pod"], "drift is stopped AND deleted"
    assert op["state"] == "settled"
    reservation = _reservation(lifecycle)
    # accounted at the observed (drifted) price, never the ceiling alone
    assert reservation["status"] == "settled" and reservation["settledUsd"] >= 9.99 * 1 * 0.99
    _volumes_intact(client)


def test_a_worker_that_exited_is_settled_and_its_pod_kept(tmp_path):
    """Reviewer mutant ``no-worker-exited-breach`` survived: a Pod the
    provider reports EXITED stayed ``running`` with its budget held."""
    client, clock, lifecycle, supervisor, pod_id = _running(tmp_path)
    clock.advance(hours=3)
    client.pods[pod_id]["desiredStatus"] = "EXITED"  # the worker finished / died
    supervisor.tick()
    op = _op(lifecycle)
    assert "worker-exited" in {b["kind"] for b in op["breaches"]}
    assert op["state"] == "settled"
    assert _writes(client, pod_id) == [], "an exited Pod needs no stop and is never deleted"
    assert _reservation(lifecycle)["settledUsd"] == pytest.approx(2.5 * 3, rel=0.05)


def test_a_missing_pod_is_verified_only_after_consecutive_404s(tmp_path):
    """Two surviving mutants: ``no-missing-breach`` (a Pod the provider no
    longer returns stayed ``running``) and ``single-404-is-verified`` (ONE
    404 after a failed delete settled the budget). A 404 without our own
    acknowledged delete is proof only after minEmptyReads passes."""
    client, clock, lifecycle, supervisor, pod_id = _running(tmp_path)
    clock.advance(hours=1)
    vanished = client.pods.pop(pod_id)  # GET /pods/{id} → 404; nothing of ours deleted it
    supervisor.tick()
    op = _op(lifecycle)
    assert "missing" in {b["kind"] for b in op["breaches"]}
    streak = op["shutdown"]["absentReads"][pod_id]
    assert op["state"] == "shutdown-pending", "one 404 settled a Pod nobody deleted"
    assert streak < OperationPolicy().min_empty_reads
    reservation = _reservation(lifecycle)
    assert reservation["status"] == "reserved" and reservation["holdReason"] == "shutdown-pending"
    ticks = 1
    while _op(lifecycle)["state"] != "settled" and ticks < 5:
        clock.advance(minutes=1)
        supervisor.tick()
        ticks += 1
    op = _op(lifecycle)
    assert op["state"] == "settled"
    rows = [row for attempt in op["shutdown"]["attempts"] for row in attempt["pods"]]
    assert [r["observed"] for r in rows].count("absent") >= OperationPolicy().min_empty_reads
    assert all(r.get("delete") != "ok" for r in rows)
    assert vanished["desiredStatus"] == "RUNNING"  # nothing was ever written to it


def test_an_idle_pod_is_stopped_kept_and_settled(tmp_path):
    """Reviewer mutant ``no-idle-breach`` survived in the unit suites."""
    client, clock, lifecycle, supervisor, pod_id = _running(tmp_path)
    activity = tmp_path / "activity"
    activity.mkdir()
    supervisor.activity_dir = activity
    beat = activity / "aivo-ali-training-a100.json"
    beat.write_text(json.dumps({"at": clock.now.strftime("%Y-%m-%dT%H:%M:%SZ")}))
    clock.advance(minutes=20)  # idleShutdownMinutes is 30
    assert supervisor.tick()["operations"][0]["outcome"] == "watching"
    clock.advance(minutes=15)  # 35 min since the last heartbeat
    supervisor.tick()
    op = _op(lifecycle)
    assert "idle" in {b["kind"] for b in op["breaches"]}
    assert op["state"] == "settled"
    assert _writes(client, pod_id) == ["stop_pod"], "an idle stop keeps the Pod"


def test_a_failed_orphan_stop_is_retried_until_verified(tmp_path):
    """Two surviving mutants: ``no-orphan-stop-retry-in-watch`` (a duplicate
    whose first stop/delete failed ran on forever) and an orphan marked
    stopped although its delete failed."""
    client, _clock, lifecycle, supervisor = _setup(tmp_path, _client())
    client.create_script = ["accept-then-503", "ok"]
    client.visibility_delay_reads = 10_000
    result = lifecycle.create(c04._training())
    assert result.outcome == "ok"
    primary = result.pod["id"]
    duplicate = next(p for p in client.pods if p != primary)
    client._hidden.clear()
    client.fail_next["stop_pod"] = 1
    client.fail_next["delete_pod"] = 1
    supervisor.tick()  # detected; its first stop AND delete fail
    orphan = _op(lifecycle)["orphans"][0]
    assert orphan["id"] == duplicate and orphan["state"] != "stopped-verified"
    assert client.pods[duplicate]["desiredStatus"] == "RUNNING"
    assert "orphan-running" in _alert_kinds(tmp_path)
    supervisor.tick()  # the watch pass retries it
    orphan = _op(lifecycle)["orphans"][0]
    assert orphan["state"] == "stopped-verified"
    assert client.pods[duplicate]["desiredStatus"] == "TERMINATED"
    assert "orphan-running" not in _alert_kinds(tmp_path)
    assert client.pods[primary]["desiredStatus"] == "RUNNING"
    assert _writes(client, duplicate).count("stop_pod") == 2


def test_an_acknowledged_intent_without_a_live_owner_is_alerted(tmp_path):
    """Reviewer mutant ``alerts-ignore-acknowledged-owned`` survived: an
    acknowledged intent (its create may be sent the moment a dispatcher
    resumes) whose owner stopped raised no operations-unsupervised alert."""
    from aivo_runpod.operations import record_intent
    from aivo_runpod.supervisor import operator_alerts

    _c, clock, lifecycle, supervisor = _setup(tmp_path, _client())
    op, created = record_intent(
        lifecycle.operations,
        lifecycle.budget_ledger,
        c04._training(),
        {"name": "aivo-ali-training-a100"},
        policy=OperationPolicy(),
        lane="real",
        now=clock.now,
    )
    assert created
    supervisor.tick()
    assert _op(lifecycle)["state"] == "acknowledged"
    supervisor.stop("maintenance")
    alerts = operator_alerts(lifecycle.operations, clock.now, ledger=lifecycle.budget_ledger)
    unsupervised = [a for a in alerts["alerts"] if a["kind"] == "operations-unsupervised"]
    assert unsupervised and unsupervised[0]["operationIds"] == [op["operationId"]]
    assert unsupervised[0]["reason"] == "supervisor-stopped"


def test_a_vanished_evidence_volume_is_recorded_never_reported_preserved(tmp_path):
    """Reviewer mutant ``shutdown-skip-volume-check`` (volumesPreserved
    always true) survived: the re-read of every bound network volume is
    what the settlement's evidence says."""
    client, clock, lifecycle, supervisor, _pod_id = _running(tmp_path)
    clock.advance(hours=1)
    client.volumes.pop("vol-ks2-train")  # gone — by someone else's hand
    supervisor.operator_shutdown(_op(lifecycle)["operationId"])
    supervisor.tick()
    op = _op(lifecycle)
    assert op["state"] == "settled"
    assert op["shutdown"]["volumesPreserved"] is False
    rows = op["shutdown"]["attempts"][-1]["volumes"]["volumes"]
    assert rows == [{"purpose": "checkpoint-staging", "present": False}]
    settlement = _reservation(lifecycle)["settlement"]
    assert settlement["volumesPreserved"] is False
    # an unreadable volume is UNKNOWN, never preserved
    client2, _clock2, lifecycle2, supervisor2, _pod2 = _running(tmp_path / "second")
    client2.fail_next["get_network_volume"] = 10**6
    supervisor2.operator_shutdown(_op(lifecycle2)["operationId"])
    supervisor2.tick()
    assert _op(lifecycle2)["shutdown"]["volumesPreserved"] is None


def test_a_late_response_carrying_an_unknown_pod_is_accounted_as_an_orphan(tmp_path):
    """Reviewer mutant ``late-accept-drops-unknown-pod`` survived: once the
    owner has moved the operation on (it reconciled Pod A and is stopping
    it), a late create response naming ANOTHER Pod B must be recorded as an
    orphan under the same reservation — not dropped, not bound."""
    policy = OperationPolicy(executor_heartbeat_seconds=0)
    client, clock, lifecycle, supervisor = _setup(tmp_path, _client(), policy=policy)
    client.fail_next["stop_pod"] = 10**6
    client.fail_next["delete_pod"] = 10**6
    original = client.create_pod
    late: dict = {}

    def two_pods_then_late_answer(spec, key):
        first = original(spec, key)  # Pod A: listed, reconciled by the owner
        for _ in range(8):  # the response stalls past the 420 s bound
            clock.advance(seconds=60)
            supervisor.tick()
        # the provider's late answer names a SECOND allocation (Pod B)
        second = dict(original(spec, key + "-dup"))
        second["idempotencyKey"] = key
        client.pods[second["id"]]["idempotencyKey"] = key
        late.update(first=first["id"], second=second["id"])
        return second

    client.create_pod = two_pods_then_late_answer
    result = lifecycle.create(c04._training())
    assert result.outcome == "hold"
    op = _op(lifecycle)
    assert op["state"] == "shutdown-pending"
    assert op["pod"]["id"] == late["first"] and op["pod"]["boundBy"] == "reconciliation"
    assert [o["id"] for o in op["orphans"]] == [late["second"]], "the late Pod was dropped"
    assert op["attempts"][0]["lateResponse"]["stateWas"] == "shutdown-pending"
    reservation = _reservation(lifecycle)
    assert reservation["extraPodIds"] == [late["second"]]
    assert reservation["status"] == "reserved"


# ── record_intent: a crash between the reserve and recording it ───────


def _crash_between_reserve_and_record(lifecycle, monkeypatch) -> None:
    store = lifecycle.operations
    real_write = store.write

    def write(op):
        if op.get("state") == "intent-recorded" and (op.get("budget") or {}).get("reservationId"):
            raise _ProcessDeath  # the reserve happened; its id is never recorded
        return real_write(op)

    monkeypatch.setattr(store, "write", write)
    with pytest.raises(_ProcessDeath):
        lifecycle.create(c04._training())
    monkeypatch.setattr(store, "write", real_write)


@pytest.mark.parametrize("crash", ["after-the-reserve", "before-the-reserve"])
def test_a_crash_inside_record_intent_resumes_the_same_intent_and_reservation(
    tmp_path, monkeypatch, crash
):
    """The intent is written, then reserved, then its reservation id is
    recorded. A crash between the reserve and the second write left an
    operation-bound reservation the record did not name: the restarted
    dispatch was refused (``budget-reservation-missing``) and told its
    reservation was released while it was still held."""
    client, _clock, lifecycle, _supervisor = _setup(tmp_path, _client())
    if crash == "after-the-reserve":
        _crash_between_reserve_and_record(lifecycle, monkeypatch)
    else:
        real_reserve = lifecycle.budget_ledger.reserve

        def die(*_a, **_k):
            raise _ProcessDeath

        monkeypatch.setattr(lifecycle.budget_ledger, "reserve", die)
        with pytest.raises(_ProcessDeath):
            lifecycle.create(c04._training())
        monkeypatch.setattr(lifecycle.budget_ledger, "reserve", real_reserve)
    orphaned = _op(lifecycle)
    assert orphaned["state"] == "intent-recorded" and not orphaned["budget"]["reservationId"]
    held = [
        r for r in lifecycle.budget_ledger.status()["reservations"] if r["status"] == "reserved"
    ]
    assert len(held) == (1 if crash == "after-the-reserve" else 0)
    resumed = lifecycle.create(c04._training())
    assert resumed.outcome == "ok", resumed.detail
    op = _op(lifecycle)
    assert op["operationId"] == orphaned["operationId"], "a second intent was opened"
    rows = lifecycle.budget_ledger.status()["reservations"]
    assert len(rows) == 1, "a second reservation was taken"
    assert op["budget"]["reservationId"] == rows[0]["reservationId"]
    assert rows[0]["operationId"] == op["operationId"] and rows[0]["podId"] == resumed.pod["id"]
    assert _creates(client) == 1


def test_a_crashed_intent_nobody_resumes_is_acknowledged_then_released_in_one_pass(
    tmp_path, monkeypatch
):
    """With no dispatcher coming back, the owner binds the SAME reservation
    at acknowledgment and releases it in the very pass that closes the
    expired intent — the reservation never stays held behind a closed
    operation until some later repair."""
    client, clock, lifecycle, supervisor = _setup(tmp_path, _client())
    _crash_between_reserve_and_record(lifecycle, monkeypatch)
    rid = lifecycle.budget_ledger.status()["reservations"][0]["reservationId"]
    supervisor.tick()
    op = _op(lifecycle)
    assert op["state"] == "acknowledged" and op["budget"]["reservationId"] == rid
    assert op["budgetRecovered"]["reservationId"] == rid
    assert op["supervisorAck"]["reservationId"] == rid
    clock.advance(seconds=OperationPolicy().admission_window_seconds + 1)
    report = supervisor.tick()
    assert report["operations"][0]["outcome"] == "closed-not-attempted"
    reservation = _reservation(lifecycle)
    assert reservation["status"] == "released"
    assert reservation["releaseEvidence"]["verdict"] == "never-attempted"
    assert _creates(client) == 0


def test_a_crashed_intent_closed_before_any_ack_releases_its_reservation_in_that_pass(
    tmp_path, monkeypatch
):
    """No resident owner ever acknowledges it (a one-shot owner never
    acks): the close itself finds the reservation by the operation id and
    releases it in the pass that closes the expired intent."""
    client, clock, lifecycle, _unregistered = _setup(tmp_path, _client(), register=False)
    _crash_between_reserve_and_record(lifecycle, monkeypatch)
    owner = Supervisor(
        lifecycle.operations,
        client,
        lifecycle.budget_ledger,
        mode="one-shot",
        clock=clock,
        identity=SUPERVISOR_IDENTITY,
    )
    owner.register()
    assert owner.tick()["operations"][0]["outcome"] == "awaiting-resident-owner"
    assert not _op(lifecycle)["budget"]["reservationId"]
    clock.advance(seconds=OperationPolicy().admission_window_seconds + 1)
    assert owner.tick()["operations"][0]["outcome"] == "closed-not-attempted"
    reservation = _reservation(lifecycle)
    assert reservation["status"] == "released", "held behind a closed operation"
    assert reservation["releaseEvidence"]["verdict"] == "never-attempted"
    op = _op(lifecycle)
    assert op["budget"]["reservationId"] == reservation["reservationId"]
    assert op["budgetRecovered"]["reservationId"] == reservation["reservationId"]


def test_a_refused_intent_never_claims_a_release_the_ledger_refused(tmp_path, monkeypatch):
    """The refusal text said "its reservation released" whether or not the
    ledger released it; it is read back now."""
    _c, _clock, lifecycle, _supervisor = _setup(tmp_path, _client(), register=False)

    def refuse(*_a, **_k):
        raise BudgetRefused("simulated: the ledger refuses the release")

    monkeypatch.setattr(lifecycle.budget_ledger, "release", refuse)
    result = lifecycle.create(c04._training())
    assert result.outcome == "refused" and "supervisor-ack-required" in result.detail
    assert "reservation released" not in result.detail
    assert "reservation is released" not in result.detail
    assert "its reservation is NOT released (held:reserved)" in result.detail
    assert _reservation(lifecycle)["status"] == "reserved"


# ── the acknowledged spec is exactly what is POSTed ───────────────────


def test_a_resumed_intent_never_posts_a_request_other_than_the_acknowledged_one(tmp_path):
    """The ack covers ``specDigest``; nothing checked that the request a
    (resumed) dispatcher POSTs is that spec. A different body under the same
    configuration is refused before anything is sent."""
    from aivo_runpod.operations import FundedCreateExecutor, record_intent

    client, clock, lifecycle, supervisor = _setup(tmp_path, _client())
    config = c04._training()
    acknowledged = lifecycle.render_spec(config)
    _op_doc, _created = record_intent(
        lifecycle.operations,
        lifecycle.budget_ledger,
        config,
        acknowledged,
        policy=OperationPolicy(),
        lane="real",
        now=clock.now,
    )
    supervisor.tick()
    assert _op(lifecycle)["state"] == "acknowledged"
    tampered = {**acknowledged, "ports": ["22/tcp", "8888/http"]}  # an unreviewed port
    executor = FundedCreateExecutor(
        lifecycle.operations,
        client,
        lifecycle.budget_ledger,
        clock=clock,
        sleep=clock.sleep,
        identity=DISPATCH_IDENTITY,
    )
    result = executor.run(config, tampered)
    assert result.outcome == "refused" and "spec-digest-mismatch" in result.detail
    assert _creates(client) == 0, "an unacknowledged request was POSTed"
    assert _op(lifecycle)["state"] == "closed-not-attempted"
    assert _reservation(lifecycle)["status"] == "released"


# ── unmanaged Pods: alerted and accounted, never silently escaping ────


def _unmanaged_doc(tmp_path) -> dict:
    return json.loads((tmp_path / "ops" / "unmanaged.json").read_text())


def _unmanaged_rows(lifecycle) -> list[dict]:
    return [
        r
        for r in lifecycle.budget_ledger.status()["reservations"]
        if (r.get("assumptions") or {}).get("unmanagedPod")
    ]


@pytest.mark.parametrize("tag", ["untagged", "foreign-tag"])
def test_an_unmanaged_same_named_pod_is_alerted_and_accounted_until_verified_stopped(
    tmp_path, capsys, monkeypatch, tag
):
    """Round 1 and round 2 (unfixed): a running Pod under a managed name
    that carries no tag of this store (the REST v1 plane echoes none) was
    written only to ``unmanaged.json``: ``supervisor alerts`` exited 0 and
    its spend was outside the ledger. It is a critical alert now, its spend
    is reserved + accrued (past the cap if need be) and settled only at a
    VERIFIED stop; the owner itself never stops a Pod it cannot prove is
    its own."""
    client, clock, lifecycle, supervisor = _setup(tmp_path, _client())
    created = lifecycle.create(c04._training())
    assert lifecycle.terminate(c04._training(), created.pod["id"]).outcome == "ok"
    before = lifecycle.budget_ledger.status()["outstandingUsd"]
    stray = client.create_pod(
        {"name": "aivo-ali-training-a100", "gpuTypeId": c04.GPU_A100,
         "dataCenterIds": ["US-KS-2"]},
        "someone-elses-key",
    )  # fmt: skip
    stray_id = stray["id"]
    if tag == "untagged":
        client.pods[stray_id]["idempotencyKey"] = None
        client.pods[stray_id]["env"] = {}
    supervisor.tick()
    rc, doc = _gate(tmp_path, capsys, monkeypatch, clock)
    alert = next(a for a in doc["alerts"] if a["kind"] == "unmanaged-pod")
    assert rc == 3 and alert["severity"] == "critical"
    assert alert["podRef"] == pod_ref(stray_id) and alert["deployment"] == "aivo-ali-training-a100"
    assert alert["tag"] == ("none" if tag == "untagged" else "foreign")
    assert stray_id not in json.dumps(doc), "bounded identifiers only"
    assert "unmanaged-pod" in _alert_kinds(tmp_path), "the owner's alerts.json omits it"
    rows = _unmanaged_rows(lifecycle)
    assert len(rows) == 1 and rows[0]["status"] == "reserved" and rows[0]["podId"] == stray_id
    assert alert["reservationId"] == rows[0]["reservationId"]
    with pytest.raises(BudgetRefused, match="pod-attached"):
        lifecycle.budget_ledger.release(rows[0]["reservationId"])
    assert lifecycle.budget_ledger.status()["outstandingUsd"] > before
    # it runs on: accrued conservatively, never stopped by the owner
    clock.advance(hours=4)
    supervisor.tick()
    rows = _unmanaged_rows(lifecycle)
    assert rows[0]["accruedUsd"] >= 2.5 * 4
    assert _writes(client, stray_id) == [], "the owner stopped a Pod it cannot prove is its own"
    # a crashed owner does not hide it: the gate re-derives it from the file
    monkeypatch.setattr("aivo_runpod.operations._utcnow", lambda: clock.now + timedelta(hours=2))
    rc = deploy.main(["supervisor", "alerts", "--state-dir", str(tmp_path / "ops")])
    kinds = {a["kind"] for a in json.loads(capsys.readouterr().out)["alerts"]}
    assert rc == 3 and "unmanaged-pod" in kinds
    # an operator stops it in the console: verified, settled, resolved
    client.stop_pod(stray_id)
    clock.advance(minutes=5)
    supervisor.tick()
    rows = _unmanaged_rows(lifecycle)
    assert rows[0]["status"] == "settled" and rows[0]["settledUsd"] >= 2.5 * 4
    assert rows[0]["settlement"]["verified"] is True
    entry = _unmanaged_doc(tmp_path)["pods"][pod_ref(stray_id)]
    assert entry["state"] == "stopped-verified"
    rc, doc = _gate(tmp_path, capsys, monkeypatch, clock)
    assert rc == 0, doc["alerts"]


def test_an_unmanaged_pod_that_vanishes_needs_consecutive_404s(tmp_path, capsys, monkeypatch):
    client, clock, lifecycle, supervisor = _setup(tmp_path, _client())
    created = lifecycle.create(c04._training())
    assert lifecycle.terminate(c04._training(), created.pod["id"]).outcome == "ok"
    stray = client.create_pod({"name": "aivo-ali-training-a100"}, "someone-elses-key")
    supervisor.tick()
    client.pods.pop(stray["id"])  # 404 from now on
    need = OperationPolicy().min_empty_reads
    for read in range(1, need):
        clock.advance(minutes=1)
        supervisor.tick()
        entry = _unmanaged_doc(tmp_path)["pods"][pod_ref(stray["id"])]
        assert entry["state"] == "running" and entry["absentReads"] == read
        assert "unmanaged-pod" in {
            a["kind"] for a in _gate(tmp_path, capsys, monkeypatch, clock)[1]["alerts"]
        }
    clock.advance(minutes=1)
    supervisor.tick()
    entry = _unmanaged_doc(tmp_path)["pods"][pod_ref(stray["id"])]
    assert entry["state"] == "stopped-verified" and entry["observed"] == f"absent-x{need}"
    assert _unmanaged_rows(lifecycle)[0]["status"] == "settled"
    assert _gate(tmp_path, capsys, monkeypatch, clock)[0] == 0


def test_an_untagged_pod_being_reconciled_is_left_to_the_reconciler(tmp_path):
    """An untagged same-named Pod IS a candidate of an intent whose create
    outcome is being reconciled: it is never accounted a second time as
    unmanaged behind the reconciler's back."""
    from aivo_runpod.supervisor import Supervisor as _Supervisor

    policy = OperationPolicy(inline_reconcile_budget_seconds=0)
    client, _clock, lifecycle, supervisor = _setup(tmp_path, _client(), policy=policy)
    client.create_script = ["reject-503"]  # nothing created; the outcome is unknown
    assert lifecycle.create(c04._training()).outcome == "hold"
    assert _op(lifecycle)["state"] == "reconcile-pending"
    untagged = client.create_pod({"name": "aivo-ali-training-a100"}, "x")
    client.pods[untagged["id"]]["idempotencyKey"] = None
    client.pods[untagged["id"]]["env"] = {}
    report = _Supervisor._orphan_scan(supervisor)
    assert report == [{"podRef": pod_ref(untagged["id"]), "deployment": "aivo-ali-training-a100",
                       "action": "left-to-reconciliation"}]  # fmt: skip
    assert not _unmanaged_rows(lifecycle)
    assert not (tmp_path / "ops" / "unmanaged.json").exists()


def test_an_unreadable_unmanaged_record_is_alerted(tmp_path, capsys, monkeypatch):
    client, clock, lifecycle, supervisor = _setup(tmp_path, _client())
    created = lifecycle.create(c04._training())
    assert lifecycle.terminate(c04._training(), created.pod["id"]).outcome == "ok"
    client.create_pod({"name": "aivo-ali-training-a100"}, "someone-elses-key")
    supervisor.tick()
    (tmp_path / "ops" / "unmanaged.json").write_text('{"kind": "runpod-unmanaged-po')
    rc, doc = _gate(tmp_path, capsys, monkeypatch, clock)
    kinds = {a["kind"] for a in doc["alerts"]}
    # the file is unreadable AND its open reservation is still cross-checked
    assert rc == 3 and {"unmanaged-record-unreadable", "unmanaged-pod"} <= kinds


def test_an_unmanaged_pods_read_error_clears_once_a_read_succeeds(tmp_path, capsys, monkeypatch):
    """The tracker merged each updated entry INTO the stored row, so a key
    it had removed (a cleared read error) came back: the alert kept naming
    a read failure that was over."""
    client, clock, lifecycle, supervisor = _setup(tmp_path, _client())
    created = lifecycle.create(c04._training())
    assert lifecycle.terminate(c04._training(), created.pod["id"]).outcome == "ok"
    stray = client.create_pod({"name": "aivo-ali-training-a100"}, "someone-elses-key")
    supervisor.tick()
    client.fail_next["get_pod"] = 1  # the next read by id fails
    clock.advance(minutes=1)
    supervisor.tick()
    ref = pod_ref(stray["id"])
    assert _unmanaged_doc(tmp_path)["pods"][ref]["lastReadError"]["error"] == "RunPodProviderError"
    clock.advance(minutes=1)
    supervisor.tick()
    assert "lastReadError" not in _unmanaged_doc(tmp_path)["pods"][ref]
    alert = next(
        a
        for a in _gate(tmp_path, capsys, monkeypatch, clock)[1]["alerts"]
        if a["kind"] == "unmanaged-pod"
    )
    assert alert["lastReadError"] is None


def test_an_unmanaged_pod_stays_alerted_until_its_spend_is_actually_settled(
    tmp_path, capsys, monkeypatch
):
    """A verified stop resolves the alert only together with the ledger
    settlement: a settlement the ledger refuses leaves the Pod alerted (and
    says why), never "resolved" with its reservation still held."""
    client, clock, lifecycle, supervisor = _setup(tmp_path, _client())
    created = lifecycle.create(c04._training())
    assert lifecycle.terminate(c04._training(), created.pod["id"]).outcome == "ok"
    stray = client.create_pod({"name": "aivo-ali-training-a100"}, "someone-elses-key")
    supervisor.tick()
    client.stop_pod(stray["id"])  # stopped in the console
    real_settle = lifecycle.budget_ledger.settle

    def refuse(*_a, **_k):
        raise BudgetRefused("simulated: the ledger cannot be written")

    monkeypatch.setattr(supervisor.ledger, "settle", refuse)
    clock.advance(minutes=1)
    supervisor.tick()
    entry = _unmanaged_doc(tmp_path)["pods"][pod_ref(stray["id"])]
    assert (
        entry["state"] == "running" and "ledger cannot be written" in entry["settleError"]["error"]
    )
    assert _unmanaged_rows(lifecycle)[0]["status"] == "reserved"
    rc, doc = _gate(tmp_path, capsys, monkeypatch, clock)
    assert rc == 3 and "unmanaged-pod" in {a["kind"] for a in doc["alerts"]}
    monkeypatch.setattr(supervisor.ledger, "settle", real_settle)
    clock.advance(minutes=1)
    supervisor.tick()
    entry = _unmanaged_doc(tmp_path)["pods"][pod_ref(stray["id"])]
    assert entry["state"] == "stopped-verified" and "settleError" not in entry
    assert _unmanaged_rows(lifecycle)[0]["status"] == "settled"
    assert _gate(tmp_path, capsys, monkeypatch, clock)[0] == 0


# ── dispatch cancellation through the REAL CLI process ────────────────

_HANGING_DISPATCH = """
import os, sys, time
from pathlib import Path

tests = Path(os.environ["H5_TESTS"])
sys.path.insert(0, str(tests))
sys.path.insert(0, str(tests.parents[1] / "infra" / "runpod" / "scripts"))
import runpod_funded_testkit  # noqa: F401  (infra/runpod on sys.path)
import deploy
import test_runpod_budget_watchdog as c04
from aivo_runpod.client import FakeRunPodClient

config = c04._training()
deploy.load_config = lambda _path: config
marker = Path(os.environ["H5_MARKER"])


class HangingPost(FakeRunPodClient):
    def create_pod(self, spec, key):
        self.calls.append(("create_pod", key))
        marker.write_text("inside the create POST")
        time.sleep(120)  # the POST is in flight when the job is cancelled
        raise AssertionError("the cancellation signal never arrived")


deploy.FakeRunPodClient = HangingPost
sys.exit(deploy.main(sys.argv[1:]))
"""


@pytest.mark.parametrize(
    ("operation", "signame"),
    [("create", "SIGTERM"), ("sync", "SIGTERM"), ("sync", "SIGINT")],
)
def test_a_cancelled_cli_dispatch_records_the_cancellation_and_exits_130(
    tmp_path, operation, signame
):
    """Rounds 1 and 2 (unfixed): only ``deploy.py create`` turned a CI
    cancel into a recorded cancellation. ``sync --execute`` reaches the same
    funded executor but died on SIGTERM with nothing recorded (the owner
    waited out the executor TTL) and turned Ctrl-C into a traceback. The
    old test only called the handler object; this one signals a real CLI
    process while its create POST is in flight."""
    import signal

    script = tmp_path / "dispatch.py"
    script.write_text(_HANGING_DISPATCH)
    marker = tmp_path / "in-create"
    state, ledger = tmp_path / "state", tmp_path / "ledger.json"
    argv = [operation, "--config", "unused.json", "--fake", "--state-dir", str(state),
            "--budget-ledger", str(ledger), "--aggregate-cap-usd", "500",
            "--receipts-dir", str(tmp_path / "receipts")]  # fmt: skip
    if operation == "sync":
        argv.append("--execute")
    env = {**os.environ, "H5_TESTS": str(TESTS), "H5_MARKER": str(marker)}
    proc = subprocess.Popen(
        [sys.executable, str(script), *argv],
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
        env=env,
    )
    try:
        deadline = time.monotonic() + 60
        while not marker.exists() and time.monotonic() < deadline and proc.poll() is None:
            time.sleep(0.05)
        assert marker.exists(), proc.communicate(timeout=10)
        proc.send_signal(getattr(signal, signame))
        out, err = proc.communicate(timeout=60)
    finally:
        if proc.poll() is None:
            proc.kill()
            proc.communicate()
    assert proc.returncode == 130, (proc.returncode, out[-800:], err[-1500:])
    printed = json.loads(out)
    assert printed["operation"] == operation and printed["outcome"] == "hold"
    assert printed["fundedOperation"]["cancelRequested"] is True
    [op] = OperationStore(state).all()
    assert op["state"] == "reconcile-pending"
    assert op["cancelRequested"]["by"] == "dispatch"
    assert op["attempts"][0]["outcome"] == "ambiguous"
    assert op["attempts"][0]["cause"] == "dispatch-cancelled-during-send"
    assert op["executor"]["releasedAt"], "the cancelled executor hands the operation over"
    [row] = BudgetLedger(ledger).status()["reservations"]
    assert row["status"] == "reserved" and row["holdReason"] == "reconcile-pending"
    # the inline rehearsal owner left the directory on the way out
    assert OperationStore(state).supervisor()["stoppedAt"]


def test_a_cancellation_report_is_read_back_from_the_durable_store(tmp_path):
    """The exit-130 text claimed "the cancellation is recorded in the
    durable operation" even when the signal landed before any operation
    existed (a price read) — it reads the store back now."""
    _c, _clock, lifecycle, _supervisor = _setup(tmp_path, _client())
    doc = deploy._cancelled("create", lifecycle, c04._training())
    assert doc["outcome"] == "hold" and "fundedOperation" not in doc
    assert "before a funded operation was recorded" in doc["detail"]
    assert "recorded in the durable operation" not in doc["detail"]
    created = lifecycle.create(c04._training())
    assert created.outcome == "ok"
    doc = deploy._cancelled("create", lifecycle, c04._training())
    assert "could NOT be recorded" in doc["detail"]
    assert doc["fundedOperation"]["state"] == "running"


# ── drill S2 loses exactly one create RESPONSE, nothing else ──────────


def _drill_s2():
    import importlib.util

    path = INFRA / "drills" / "p09_s2_lost_response.py"
    spec = importlib.util.spec_from_file_location("p09_s2_lost_response", path)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def _drill_args(tmp_path, **overrides):
    import argparse

    values = {
        "config": "unused.json",
        "state_dir": str(tmp_path / "ops"),
        "budget_ledger": str(tmp_path / "ledger.json"),
        "receipts_dir": str(tmp_path / "receipts"),
        "budget_authority": "budget-authority/p09-drill-2026-09 (synthetic test)",
    }
    values.update(overrides)
    return argparse.Namespace(**values)


def test_drill_s2_drops_only_the_answered_create_response(tmp_path, monkeypatch):
    """The drill used ``RunPodRestV2Client(timeout=0.5)``: that client-wide
    timeout also cut the price / storage / lookup / reconcile reads. The S2
    client loses exactly one thing — the ANSWER to a POST the provider
    received — and the executor reconciles the one Pod by name + tag."""
    drill = _drill_s2()
    monkeypatch.setenv("AIVO_RUNPOD_API_KEY", v2kit.TEST_KEY)
    provider = StatefulV2()
    server, base = _stateful_server(provider)
    try:
        client = drill.ResponseDroppingClient(base, sleep=lambda _s: None)
        clock = FakeClock(datetime.now(UTC).replace(microsecond=0))
        owner_client = RunPodRestV2Client(base, sleep=lambda _s: None)
        from runpod_funded_testkit import Owner

        owner = Owner(tmp_path, owner_client, clock=clock)
        owner.ledger.ensure()
        monkeypatch.setattr(drill, "load_config_file", lambda _p: c04._training())
        code, doc = drill.run(
            _drill_args(tmp_path),
            client=client,
            lifecycle_kwargs={
                "operation_policy": owner.policy,
                "clock": clock,
                "sleep": owner.sleep,
                "on_wait": owner.on_wait,
                "executor_identity": DISPATCH_IDENTITY,
            },
        )
    finally:
        server.shutdown()
        server.server_close()
    assert code == 0, doc
    assert doc["exercised"] is True and doc["posted"] is True
    assert doc["lostResponseInjected"] is True
    assert doc["firstAttempt"]["outcome"] == "ambiguous"
    assert doc["firstAttempt"]["cause"] == "RunPodResponseLost"
    assert doc["firstAttempt"]["resolution"] == "found"
    assert doc["outcome"] == "ok" and doc["detail"] == "adopted"
    assert len(provider.posts) == 1 and len(provider.pods) == 1, "the create was re-sent"


def test_drill_s2_is_refused_without_budget_authority_and_reports_not_exercised(
    tmp_path, monkeypatch
):
    drill = _drill_s2()
    code, doc = drill.run(_drill_args(tmp_path, budget_authority=""))
    assert code == 1 and "budget-authority-required" in doc["detail"]
    code, doc = drill.run(
        _drill_args(tmp_path, state_dir=str(REPO_ROOT / "infra" / "runpod" / "state"))
    )
    assert code == 1 and "state-dir-inside-repository" in doc["detail"]
    # a live Pod already carrying the S2 tag: the lookup serves it, no POST
    # leaves, nothing is lost — S2 was NOT exercised, never "passed". The Pod
    # is now RUNNING under this operation, so a fresh-key retry would run a
    # second paid Pod beside it: exit 3 (no retry), never exit 2
    monkeypatch.setenv("AIVO_RUNPOD_API_KEY", v2kit.TEST_KEY)
    provider = StatefulV2()
    server, base = _stateful_server(provider)
    try:
        client = drill.ResponseDroppingClient(base, sleep=lambda _s: None)
        existing = RunPodRestV2Client(base, sleep=lambda _s: None)
        existing.create_pod(
            {"name": "aivo-ali-training-a100", "imageName": "img", "gpuTypeId": c04.GPU_A100},
            "train-k-1",
        )
        clock = FakeClock(datetime.now(UTC).replace(microsecond=0))
        from runpod_funded_testkit import Owner

        owner = Owner(tmp_path, RunPodRestV2Client(base, sleep=lambda _s: None), clock=clock)
        owner.ledger.ensure()
        monkeypatch.setattr(drill, "load_config_file", lambda _p: c04._training())
        code, doc = drill.run(
            _drill_args(tmp_path),
            client=client,
            lifecycle_kwargs={
                "operation_policy": owner.policy,
                "clock": clock,
                "sleep": owner.sleep,
                "on_wait": owner.on_wait,
                "executor_identity": DISPATCH_IDENTITY,
            },
        )
    finally:
        server.shutdown()
        server.server_close()
    assert code == 3 and doc["exercised"] is False and doc["posted"] is False
    assert doc["lostResponseInjected"] is False and "NOT-EXERCISED" in doc["verdict"]
    assert doc["createPost"] == "served-by-lookup" and doc["retryPermitted"] is False
    assert "Retry once" not in doc["verdict"] and "live Pod" in doc["verdict"]
    assert len(provider.posts) == 1, "only the pre-existing Pod's POST"


def _run_drill_s2(tmp_path, monkeypatch, provider, *, post_timeout=None, policy=None, then=None):
    """One drill run against a loopback provider; ``post_timeout`` shortens
    ONLY the create POST's socket timeout (every read keeps the contract's);
    ``policy`` replaces the default operation policy; ``then(owner, doc)``
    runs while the provider is still up (the resident supervisor's later
    passes)."""
    drill = _drill_s2()
    monkeypatch.setenv("AIVO_RUNPOD_API_KEY", v2kit.TEST_KEY)
    server, base = _stateful_server(provider)
    try:
        client = drill.ResponseDroppingClient(base, sleep=lambda _s: None)
        if post_timeout is not None:
            table = dict(client.contract.get("timeoutSeconds") or {})
            table["createPod"] = post_timeout
            client.contract = {**client.contract, "timeoutSeconds": table}
        clock = FakeClock(datetime.now(UTC).replace(microsecond=0))
        from runpod_funded_testkit import Owner

        owner = Owner(
            tmp_path, RunPodRestV2Client(base, sleep=lambda _s: None), clock=clock, policy=policy
        )
        owner.ledger.ensure()
        monkeypatch.setattr(drill, "load_config_file", lambda _p: c04._training())
        code, doc = drill.run(
            _drill_args(tmp_path),
            client=client,
            lifecycle_kwargs={
                "operation_policy": owner.policy,
                "clock": clock,
                "sleep": owner.sleep,
                "on_wait": owner.on_wait,
                "executor_identity": DISPATCH_IDENTITY,
            },
        )
        if then is not None:
            then(owner, doc)
    finally:
        server.shutdown()
        server.server_close()
    return code, doc, owner


@pytest.mark.parametrize(
    ("answer", "create_post", "cause"),
    [
        (503, "answered-error", "RunPodCreateAmbiguous:http-503"),
        (400, "answered-refusal", "http-400"),
        (200, "answered-unreadable", "RunPodCreateAmbiguous"),
    ],
    ids=["gateway-503", "definitive-400", "2xx-without-a-pod"],
)
def test_drill_s2_never_calls_a_create_post_that_left_a_run_where_no_post_left(
    tmp_path, monkeypatch, answer, create_post, cause
):
    """The verifier's probe: the provider RECEIVED the POST (StatefulV2 accepts
    every create, then answers 503 / 400 / a 2xx without a Pod record). The
    injector set ``posted`` only when the answer came back as a success, so
    the run said "NOT-EXERCISED: no create POST left ... Retry once with a
    fresh idempotency key" — while a paid Pod existed. It must say a POST
    left, that this was NOT the injected loss, and never permit a retry."""
    provider = StatefulV2(answers=[answer])
    code, doc, owner = _run_drill_s2(tmp_path, monkeypatch, provider)
    assert len(provider.posts) == 1 and len(provider.pods) == 1
    assert code == 3, doc
    assert doc["posted"] is True and doc["createPost"] == create_post
    assert doc["lostResponseInjected"] is False and doc["exercised"] is False
    assert doc["retryPermitted"] is False
    assert "no create POST left" not in doc["verdict"]
    assert "Retry once" not in doc["verdict"]
    assert "a create POST LEFT" in doc["verdict"] and "not the injected loss" in doc["verdict"]
    assert cause in str(doc["firstAttempt"]["cause"]), doc["firstAttempt"]
    # the executor reconciled the Pod the POST created; its spend stays held
    assert doc["fundedOperation"]["podRef"] or doc["outcome"] == "hold", doc
    reservation = owner.ledger.get(doc["fundedOperation"]["reservationId"])
    assert reservation is not None and reservation.status != "released"


def test_drill_s2_a_later_call_never_masks_a_post_that_left_earlier(monkeypatch):
    """Classification is per create CALL: a first POST answered 503 (a Pod
    exists) followed by a call the lookup serves (no POST) is still a run in
    which a POST left — a single "last call" slot would report posted false."""
    drill = _drill_s2()
    monkeypatch.setenv("AIVO_RUNPOD_API_KEY", v2kit.TEST_KEY)
    provider = StatefulV2(answers=[503])
    server, base = _stateful_server(provider)
    spec = {"name": "aivo-ali-training-a100", "imageName": "img", "gpuTypeId": c04.GPU_A100}
    try:
        client = drill.ResponseDroppingClient(base, sleep=lambda _s: None)
        with pytest.raises(RunPodCreateAmbiguous):
            client.create_pod(spec, "s2-key-1")
        assert client.create_pod(spec, "s2-key-1")["id"] == "pod-0001"
    finally:
        server.shutdown()
        server.server_close()
    assert client.create_calls == ["answered-error", "served-by-lookup"]
    assert client.posted is True and client.create_post == "answered-error"
    assert client.create_posts == 1 and len(provider.posts) == 1
    assert client.lost_response_injected is False


def test_drill_s2_a_create_whose_answer_times_out_is_a_natural_loss_never_no_post(
    tmp_path, monkeypatch
):
    """A REAL socket timeout on the create POST (the provider accepted it and
    answered late): the transport raises RunPodResponseLost. That is a lost
    response the drill did not inject — reported as such (exit 3), never as
    "no create POST left", never a fresh-key retry; the one Pod is adopted."""
    provider = StatefulV2(post_answer_delay=1.5)
    code, doc, _owner = _run_drill_s2(tmp_path, monkeypatch, provider, post_timeout=0.3)
    assert len(provider.posts) == 1 and len(provider.pods) == 1, "the create was re-sent"
    assert code == 3, doc
    assert doc["posted"] is True and doc["createPost"] == "lost-in-transit"
    assert doc["lostResponseInjected"] is False and doc["retryPermitted"] is False
    assert "no create POST left" not in doc["verdict"] and "Retry once" not in doc["verdict"]
    assert "lost in transit NATURALLY" in doc["verdict"]
    assert doc["firstAttempt"]["outcome"] == "ambiguous"
    assert doc["firstAttempt"]["cause"] == "RunPodResponseLost"
    assert doc["outcome"] == "ok" and doc["detail"] == "adopted"


def _refuse_the_create_post(monkeypatch):
    """Connection refused on ``POST /v2/pods`` only: provably never sent."""
    import urllib.error
    import urllib.request

    real_urlopen = urllib.request.urlopen

    def refusing_create(request, *args, **kwargs):
        if request.get_method() == "POST" and urlsplit(request.full_url).path == "/v2/pods":
            raise urllib.error.URLError(ConnectionRefusedError(111, "Connection refused"))
        return real_urlopen(request, *args, **kwargs)

    monkeypatch.setattr(urllib.request, "urlopen", refusing_create)


def test_drill_s2_permits_a_retry_only_when_the_post_provably_never_left(tmp_path, monkeypatch):
    """The ONLY retryable miss: the create POST was refused before a byte was
    sent (connection refused -> RunPodNotSent), the operation closed
    ``not-sent`` and its reservation reads back RELEASED from the ledger."""
    _refuse_the_create_post(monkeypatch)
    provider = StatefulV2()
    code, doc, owner = _run_drill_s2(tmp_path, monkeypatch, provider)
    assert provider.posts == [] and provider.pods == {}
    assert code == 2, doc
    assert doc["posted"] is False and doc["createPost"] == "not-sent"
    assert doc["retryPermitted"] is True and "Retry once" in doc["verdict"]
    operation = doc["fundedOperation"]
    assert operation["state"] == "closed-not-created"
    assert operation["closure"]["verdict"] == "not-sent"
    reservation = owner.ledger.get(operation["reservationId"])
    assert reservation is not None and reservation.status == "released"


def test_drill_s2_an_unclassified_transport_failure_on_the_post_is_never_no_post(
    tmp_path, monkeypatch
):
    """The transport failed on the create POST in a way it does not type
    (not "never sent", not an answer, not a timeout): whether the POST left
    is UNKNOWN, and unknown is never "no create POST left" — exit 3."""
    import urllib.request

    real_urlopen = urllib.request.urlopen

    def failing_create(request, *args, **kwargs):
        if request.get_method() == "POST" and urlsplit(request.full_url).path == "/v2/pods":
            raise RuntimeError("synthetic: the TLS layer failed mid-request")
        return real_urlopen(request, *args, **kwargs)

    monkeypatch.setattr(urllib.request, "urlopen", failing_create)
    code, doc, _owner = _run_drill_s2(tmp_path, monkeypatch, StatefulV2())
    assert code == 3, doc
    assert doc["posted"] is True and doc["createPost"] == "unknown"
    assert doc["retryPermitted"] is False and "Retry once" not in doc["verdict"]
    assert doc["firstAttempt"]["outcome"] == "ambiguous", doc["firstAttempt"]


@pytest.mark.parametrize(
    "damage",
    [
        "reservation-still-held",
        "reservation-held-but-unnamed",
        "named-reservation-missing",
        "store-says-open",
        "summary-settled",
        "summary-holds-a-pod",
        "unreadable-record",
        "unreadable-ledger",
    ],
)
def test_drill_s2_retry_check_fails_closed_on_every_unproven_condition(
    tmp_path, monkeypatch, damage
):
    """The retry check after a no-POST run reads the store and the ledger
    back: a held reservation, an operation the store still has open, a
    summary that is not closed-as-nothing-created or that holds a Pod, and
    an unreadable record or ledger each block the fresh-key retry."""
    _refuse_the_create_post(monkeypatch)
    code, doc, owner = _run_drill_s2(tmp_path, monkeypatch, StatefulV2())
    assert code == 2 and doc["retryPermitted"] is True, doc
    drill = _drill_s2()
    operation = dict(doc["fundedOperation"])
    deployment = operation["deployment"]
    assert drill._retry_blockers(operation, owner.store, owner.ledger, deployment) == []
    if damage in ("reservation-still-held", "reservation-held-but-unnamed"):
        ledger = json.loads(owner.ledger.path.read_text())
        for row in ledger["reservations"]:
            if row["reservationId"] == operation["reservationId"]:
                row["status"] = "reserved"
        owner.ledger.path.write_text(json.dumps(ledger))
        if damage == "reservation-held-but-unnamed":
            # the record never named it (a crash inside record_intent): the
            # ledger still holds it by the operation id
            operation["reservationId"] = None
    elif damage == "named-reservation-missing":
        operation["reservationId"] = "res-that-the-ledger-does-not-have"
    elif damage == "store-says-open":
        path = owner.store.path_for(operation["operationId"])
        record = json.loads(path.read_text())
        record["state"] = "reconcile-pending"
        path.write_text(json.dumps(record))
    elif damage == "summary-settled":
        operation["state"] = "settled"
    elif damage == "summary-holds-a-pod":
        operation["podRef"] = "pod#1234"
    elif damage == "unreadable-record":
        owner.store.path_for("op-torn").write_text("{")
    elif damage == "unreadable-ledger":
        owner.ledger.path.write_text("{")
    blockers = drill._retry_blockers(operation, owner.store, owner.ledger, deployment)
    assert blockers, f"{damage}: a fresh-key retry was permitted"


def test_drill_s2_never_permits_a_retry_while_the_operation_is_still_open(tmp_path, monkeypatch):
    """No POST left because this key's operation is already RUNNING (an
    earlier S2 run adopted its Pod): the executor adopts it and sends
    nothing. Retrying with a fresh key would run a second paid Pod beside
    it, so the run is NOT exercised and a retry is NOT permitted."""
    provider = StatefulV2()
    code, doc, _owner = _run_drill_s2(tmp_path, monkeypatch, provider)
    assert code == 0 and doc["exercised"] is True, doc
    code, doc, _owner = _run_drill_s2(tmp_path, monkeypatch, provider)
    assert len(provider.posts) == 1 and len(provider.pods) == 1, "a second POST left"
    assert code == 3, doc
    assert doc["posted"] is False and doc["createPost"] == "not-attempted"
    assert doc["exercised"] is False and doc["retryPermitted"] is False
    assert doc["fundedOperation"]["state"] == "running"
    assert "still open" in doc["verdict"] and "Retry once" not in doc["verdict"]


_S2_LOST = {"attempt": 1, "outcome": "ambiguous", "cause": "RunPodResponseLost"}


def _s2_reconciled(**changes):
    """The durable record of an injected loss the executor reconciled: ONE
    sent attempt, ambiguous RunPodResponseLost, resolved found, its Pod
    bound by reconciliation and running."""
    record = {
        "state": "running",
        "attempts": [{**_S2_LOST, "resolution": "found"}],
        "pod": {"id": "pod-0001", "boundBy": "reconciliation"},
        "orphans": [],
    }
    record.update(changes)
    return record


_S2_SEEN = {"outcome": "ok", "detail": "adopted", "create_calls": ["answered"], "posts": 1}


@pytest.mark.parametrize(
    ("record", "seen", "code", "problem"),
    [
        # the five cases the first judge already refused
        (_s2_reconciled(attempts=[{"attempt": 1, "outcome": "accepted"}]), {}, 1, "not an ambig"),
        (
            _s2_reconciled(
                attempts=[
                    {**_S2_LOST, "cause": "RunPodCreateAmbiguous:http-503", "resolution": "found"}
                ]
            ),
            {},
            1,
            "not an ambiguous RunPodResponseLost",
        ),
        (_s2_reconciled(), {"posts": 2}, 1, "2 create POSTs"),
        (_s2_reconciled(), {"outcome": "failed"}, 1, "'failed'"),
        (_s2_reconciled(attempts=[]), {}, 1, "0 sent create attempts"),
        # the verifier's false pass: a false absence, a re-armed second
        # attempt the transport's lookup served, the executor ending ok/created
        (
            _s2_reconciled(attempts=[{**_S2_LOST, "resolution": "absent-verified"}]),
            {},
            1,
            "FALSE ABSENCE",
        ),
        (_s2_reconciled(), {"create_calls": ["answered", "served-by-lookup"]}, 1, "RE-SENT create"),
        (
            _s2_reconciled(attempts=[{**_S2_LOST, "resolution": "abandoned"}]),
            {},
            1,
            "resolved 'abandoned', not found",
        ),
        (
            _s2_reconciled(
                attempts=[
                    {**_S2_LOST, "resolution": "found"},
                    {"attempt": 2, "outcome": "accepted"},
                ]
            ),
            {},
            1,
            "2 sent create attempts",
        ),
        (_s2_reconciled(), {"detail": "created"}, 1, "not ok / 'adopted'"),
        (
            _s2_reconciled(pod={"id": "pod-0001", "boundBy": "create-response"}),
            {},
            1,
            "bound by 'create-response'",
        ),
        (_s2_reconciled(orphans=[{"id": "pod-0002"}]), {}, 1, "further Pod"),
        (
            _s2_reconciled(
                state="shutdown-pending", quarantine={"issues": ["post-create-price-exceeded"]}
            ),
            {"outcome": "hold"},
            1,
            "quarantined",
        ),
        (_s2_reconciled(state="closed-not-created"), {}, 1, "not a reconciled Pod"),
        (_s2_reconciled(state="settled", pod={}), {"outcome": "hold"}, 1, "no Pod bound"),
        # undecided: never a pass, never a retry
        (
            _s2_reconciled(state="reconcile-pending", attempts=[_S2_LOST], pod={}),
            {"outcome": "hold", "detail": "create-outcome-unknown"},
            4,
            "not resolved yet",
        ),
        (
            _s2_reconciled(state="created-unverified"),
            {"outcome": "hold", "detail": "x"},
            4,
            "still created-unverified",
        ),
        (None, {"outcome": "hold"}, 4, "unreadable (JSONDecodeError)"),
        # the two passes: adopted inline, or held and the supervisor adopted
        # (and since stopped) it
        (_s2_reconciled(), {}, 0, "resolved found"),
        (_s2_reconciled(state="settled"), {"outcome": "hold", "detail": "x"}, 0, "resolved found"),
    ],
    ids=[
        "recorded-accepted",
        "recorded-other-cause",
        "second-post",
        "executor-failed",
        "none",
        "false-absence",
        "lookup-served-second-call",
        "resolved-otherwise",
        "second-sent-attempt",
        "ok-created-not-adopted",
        "bound-by-create-response",
        "second-pod",
        "quarantined",
        "closed-not-created",
        "reconciled-state-without-a-pod",
        "held-unresolved",
        "held-still-observing",
        "record-unreadable",
        "pass-adopted",
        "pass-held-then-supervisor-adopted",
    ],
)
def test_drill_s2_an_injected_loss_passes_only_as_one_reconciled_ambiguous_post(
    record, seen, code, problem
):
    """EXERCISED is not PASS: judged from the DURABLE record, the dropped
    answer must be exactly one create call and one sent attempt, recorded
    ambiguous RunPodResponseLost and resolved found, its one Pod bound by
    reconciliation (ok / adopted, or held and the supervisor adopting it)
    — anything else is exit 1, and anything not decided yet exit 4."""
    drill = _drill_s2()
    judged = {**_S2_SEEN, **seen}
    problems, undecided = drill._judge(
        record, unreadable="unreadable (JSONDecodeError)" if record is None else None, **judged
    )
    got, doc = drill._decide({}, problems, undecided, "JUDGE-COMMAND")
    assert got == code, doc
    assert doc["exercised"] is True and doc["retryPermitted"] is False
    assert problem in doc["verdict"], doc["verdict"]
    assert doc["falseAbsence"] is (problem == "FALSE ABSENCE")
    if code == 1:
        assert doc["verdict"].startswith("EXERCISED, FAILED: ")
    elif code == 4:
        assert doc["verdict"].startswith("EXERCISED, NOT YET JUDGED: ")
        assert "S2 has NOT passed" in doc["verdict"] and "NEVER retry" in doc["verdict"]
        assert doc["judgeCommand"] == "JUDGE-COMMAND" and "JUDGE-COMMAND" in doc["verdict"]
    else:
        assert doc["verdict"].startswith("EXERCISED: ") and "judgeCommand" not in doc


def test_drill_s2_a_false_absence_the_lookup_rescued_is_never_a_pass(tmp_path, monkeypatch):
    """The verifier's probe: the accepted Pod stays unlisted just past the
    visibility window. Reconciliation records a FALSE absent-verified on
    attempt 1, the executor re-arms a second create, and only the REST v2
    list-before-POST happens to find the Pod — so no second POST leaves and
    the executor ends ok / created. The injector passed that (exit 0,
    "reconciled by name + tag … never a second POST"): the very failure S2
    exists to measure, one read of listing lag from two paid Pods."""
    provider = StatefulV2(hide_lists=19)
    code, doc, _owner = _run_drill_s2(tmp_path, monkeypatch, provider)
    # the scenario is the verifier's (if the harness's read count moves,
    # this pins it loudly instead of silently testing something else)
    attempts = doc["fundedOperation"]["attempts"]
    assert doc["createCalls"] == ["answered", "served-by-lookup"], doc["createCalls"]
    assert attempts[0]["resolution"] == "absent-verified" and attempts[1]["outcome"] == "accepted"
    assert doc["outcome"] == "ok" and doc["detail"] == "created"
    assert len(provider.posts) == 1 and len(provider.pods) == 1
    assert doc["lostResponseInjected"] is True and doc["exercised"] is True
    assert code == 1, doc
    assert doc["verdict"].startswith("EXERCISED, FAILED: ")
    assert "FALSE ABSENCE" in doc["verdict"] and "visibility window" in doc["verdict"]
    assert "RE-SENT create" in doc["verdict"] and "2 sent create attempts" in doc["verdict"]
    assert doc["falseAbsence"] is True and doc["retryPermitted"] is False
    assert "never a second POST" not in doc["verdict"]


def test_drill_s2_no_listing_lag_near_the_window_produces_a_false_pass(tmp_path, monkeypatch):
    """Sweep the listing lag across the visibility-window boundary: every
    exit 0 is exactly one answered create call, one POST, one Pod, attempt
    1 resolved found and ok / adopted — and the boundary's lookup-rescued
    second attempt is among the runs (so the sweep crosses it)."""
    rescued = passed = 0
    for hide in range(15, 23):
        provider = StatefulV2(hide_lists=hide)
        run_dir = tmp_path / f"lag-{hide}"
        run_dir.mkdir()
        code, doc, _owner = _run_drill_s2(run_dir, monkeypatch, provider)
        attempts = doc["fundedOperation"]["attempts"]
        assert code in (0, 1), (hide, doc)
        rescued += doc["createCalls"] == ["answered", "served-by-lookup"]
        if code == 0:
            passed += 1
            assert doc["createCalls"] == ["answered"], (hide, doc)
            assert len(provider.posts) == 1 and len(provider.pods) == 1, hide
            assert len(attempts) == 1 and attempts[0]["resolution"] == "found", (hide, attempts)
            assert doc["detail"] == "adopted", (hide, doc["detail"])
    assert rescued >= 1 and passed >= 1, (rescued, passed)


def _judge_args(tmp_path, op_id, **overrides):
    import argparse

    values = {
        "judge": op_id,
        "state_dir": str(tmp_path / "ops"),
        "receipts_dir": str(tmp_path / "receipts"),
        "config": None,
        "budget_ledger": None,
        "budget_authority": None,
    }
    values.update(overrides)
    return argparse.Namespace(**values)


def _judged_after_the_supervisor(tmp_path, monkeypatch, hide_lists):
    """The executor's inline budget (60 s) ends before the visibility window
    (180 s): it holds with attempt 1 unresolved. Then the resident
    supervisor keeps reconciling, and ``--judge`` decides from the durable
    record — with no provider credential and no budget authority."""
    drill = _drill_s2()
    policy = OperationPolicy(inline_reconcile_budget_seconds=60.0)
    judged = {}

    def supervise(owner, doc):
        op_id = doc["fundedOperation"]["operationId"]
        monkeypatch.delenv("AIVO_RUNPOD_API_KEY")
        judged["before"] = drill.run(_judge_args(tmp_path, op_id))
        monkeypatch.setenv("AIVO_RUNPOD_API_KEY", v2kit.TEST_KEY)
        for _ in range(40):
            owner.clock.advance(seconds=20)
            owner.supervisor.tick()
            if owner.store.read(op_id)["state"] not in ("create-in-flight", "reconcile-pending"):
                break
        monkeypatch.delenv("AIVO_RUNPOD_API_KEY")
        judged["after"] = drill.run(_judge_args(tmp_path, op_id))
        judged["record"] = owner.store.read(op_id)

    provider = StatefulV2(hide_lists=hide_lists)
    code, doc, _owner = _run_drill_s2(
        tmp_path, monkeypatch, provider, policy=policy, then=supervise
    )
    return code, doc, judged, provider


def test_drill_s2_a_held_executor_is_exit_4_until_judged_and_passes_only_on_adoption(
    tmp_path, monkeypatch
):
    """An executor that held with attempt 1 unresolved used to exit 0
    ("hold with the supervisor adopting it") before anyone had adopted
    anything. It is exit 4 — NOT YET JUDGED, never a retry — and ``--judge``
    passes it only once the supervisor has found the one Pod."""
    code, doc, judged, provider = _judged_after_the_supervisor(tmp_path, monkeypatch, 10)
    assert doc["outcome"] == "hold" and doc["lostResponseInjected"] is True
    assert doc["fundedOperation"]["attempts"][0]["resolution"] is None
    assert code == 4, doc
    assert doc["verdict"].startswith("EXERCISED, NOT YET JUDGED: ")
    assert "S2 has NOT passed" in doc["verdict"] and "NEVER retry" in doc["verdict"]
    assert doc["retryPermitted"] is False and "Retry once" not in doc["verdict"]
    op_id = doc["fundedOperation"]["operationId"]
    assert f"--judge {op_id}" in doc["judgeCommand"]
    run_record = json.loads((tmp_path / "receipts" / doc["runRecord"]).read_text())
    assert run_record["lostResponseInjected"] is True and run_record["createCalls"] == ["answered"]
    before_code, before = judged["before"]
    assert before_code == 4 and before["mode"] == "judge", before
    assert "attempt 1 is not resolved yet" in before["verdict"]
    after_code, after = judged["after"]
    record = judged["record"]
    assert record["attempts"][0]["resolution"] == "found"
    assert record["pod"]["boundBy"] == "reconciliation"
    assert after_code == 0, after
    assert after["verdict"].startswith("EXERCISED: ")
    assert len(provider.posts) == 1 and len(provider.pods) == 1


def test_drill_s2_a_held_executor_the_supervisor_then_misses_is_judged_a_false_absence(
    tmp_path, monkeypatch
):
    """Held, then the Pod stays unlisted past the supervisor's visibility
    window too: the supervisor closes the operation absent-verified while
    the Pod runs. The run said exit 0 at the hold; ``--judge`` says FAILED,
    naming the false absence."""
    code, doc, judged, provider = _judged_after_the_supervisor(tmp_path, monkeypatch, 1000)
    assert code == 4, doc
    after_code, after = judged["after"]
    assert judged["record"]["state"] == "closed-not-created"
    assert after_code == 1, after
    assert (
        after["verdict"].startswith("EXERCISED, FAILED: ") and "FALSE ABSENCE" in after["verdict"]
    )
    assert after["falseAbsence"] is True and after["retryPermitted"] is False
    assert len(provider.pods) == 1, "the Pod the provider accepted is still there"


def test_drill_s2_judge_refuses_anything_but_a_recorded_injected_loss(tmp_path, monkeypatch):
    """``--judge`` never turns a natural loss (exit 3, no run record) into
    an S2 pass, nor a tampered or foreign run record, nor a bad id, nor a
    store inside the repository."""
    drill = _drill_s2()
    provider = StatefulV2(answers=[503])  # a POST left, answered 503: exit 3
    code, doc, _owner = _run_drill_s2(tmp_path, monkeypatch, provider)
    assert code == 3 and "runRecord" not in doc, doc
    op_id = doc["fundedOperation"]["operationId"]
    assert doc["fundedOperation"]["attempts"][0]["outcome"] == "ambiguous"
    code, out = drill.run(_judge_args(tmp_path, op_id))
    assert code == 1 and out["detail"].startswith(f"s2-run-record-missing:{op_id}"), out
    record_path = tmp_path / "receipts" / "p09-s2" / f"{op_id}.json"
    record_path.parent.mkdir(parents=True)
    forged = {
        "scenario": "S2-lost-response",
        "lostResponseInjected": False,
        "fundedOperation": {"operationId": op_id},
        "createCalls": ["answered"],
        "createPosts": 1,
        "outcome": "ok",
        "detail": "adopted",
    }
    for damage in ({}, {"lostResponseInjected": True, "fundedOperation": {"operationId": "x"}}):
        record_path.write_text(json.dumps({**forged, **damage}))
        code, out = drill.run(_judge_args(tmp_path, op_id))
        assert code == 1 and out["detail"].startswith("s2-run-record-mismatch"), (damage, out)
    record_path.write_text("{")
    code, out = drill.run(_judge_args(tmp_path, op_id))
    assert code == 1 and out["detail"].startswith("s2-run-record-unreadable"), out
    for bad in ("../../etc/passwd", "op-orphan-1", ""):
        code, out = drill.run(_judge_args(tmp_path, bad or " "))
        assert code == 1 and "judge-operation-id-invalid" in out["detail"], (bad, out)
    inside = str(REPO_ROOT / "infra" / "runpod" / "state")
    code, out = drill.run(_judge_args(tmp_path, op_id, state_dir=inside))
    assert code == 1 and "state-dir-inside-repository" in out["detail"], out
    # a well-formed run record whose operation record is gone
    record_path.write_text(json.dumps({**forged, "lostResponseInjected": True}))
    (tmp_path / "ops" / "operations" / f"{op_id}.json").unlink()
    code, out = drill.run(_judge_args(tmp_path, op_id))
    assert code == 1 and out["detail"] == f"operation-record-missing:{op_id}", out


def test_drill_s2_a_usage_error_never_exits_2(tmp_path, capsys):
    """argparse exits 2 on a usage error — and exit 2 is "no POST left, a
    retry is permitted" in this drill. A mistyped flag or a missing option
    is exit 1 (refused), never 2."""
    drill = _drill_s2()
    assert drill.main([]) == 1
    assert drill.main(["--state-dir", str(tmp_path / "ops"), "--budget-autority", "x"]) == 1
    capsys.readouterr()
    common = ["--state-dir", str(tmp_path / "ops"), "--receipts-dir", str(tmp_path / "r")]
    assert drill.main([*common, "--budget-authority", "b", "--budget-ledger", "l"]) == 1
    assert "config-required" in capsys.readouterr().out
    assert drill.main([*common, "--budget-authority", "b", "--config", "c.json"]) == 1
    assert "budget-ledger-required" in capsys.readouterr().out


def test_the_drill_package_injects_the_s2_loss_on_the_create_only():
    plan = json.loads((INFRA / "drills" / "p09-funded-operations-drill.json").read_text())
    s2 = next(s for s in plan["scenarios"] if s["id"] == "S2-lost-response")
    text = json.dumps(s2)
    assert "timeout=0.5" not in text and "RunPodRestV2Client(timeout" not in text
    assert "infra/runpod/drills/p09_s2_lost_response.py" in s2["commands"][0]
    assert "--budget-authority" in s2["commands"][0]
    assert (REPO_ROOT / "infra" / "runpod" / "drills" / "p09_s2_lost_response.py").is_file()
    assert "exit 2" in s2["notExercised"] and "aborts the drill" in s2["notExercised"]
    assert any("S2 not exercised" in c for c in plan["abortCriteria"])
    # exit 3 (a POST left, a Pod runs, or an operation is still open) is
    # never a fresh-key retry — the package must say so where the operator reads
    assert "exit 3" in s2["notExercised"] and "retryPermitted" in s2["notExercised"]
    assert "NEVER retry" in s2["notExercised"]
    assert any("exit 3" in c and "NEVER retry" in c for c in plan["abortCriteria"])
    # a false absence / a lookup-rescued second attempt is a FAIL, and a
    # held executor is exit 4 until --judge decides it from the record
    expect = " ".join(s2["expect"])
    assert "absent-verified" in expect and "FALSE absence" in expect
    assert "lookup" in expect and "ok/created" in expect and "FAIL" in expect
    assert "hold then the supervisor adopts" not in expect
    assert "exit 4" in s2["exercisedNotYetJudged"] and "NEVER retry" in s2["exercisedNotYetJudged"]
    assert any("--judge" in c for c in s2["commands"])
    assert any("FALSE absence" in c for c in plan["abortCriteria"])


# ── operator documentation never instructs a retired paid lane ────────


def test_no_runbook_tells_an_operator_to_run_the_retired_provision_apply():
    """``provision.mjs apply`` always refuses since P09 (its create code is
    removed); DUAL_MODEL_ROUTING_RUNBOOK.md still told operators to run it.
    Prose may name it as retired; no command line may invoke it."""
    import re

    docs = [
        *sorted((REPO_ROOT / "docs" / "aivo-model-program").glob("*.md")),
        INFRA / "README.md",
    ]
    offenders = []
    for path in docs:
        in_fence = False
        for number, line in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
            if line.lstrip().startswith("```"):
                in_fence = not in_fence
                continue
            if re.search(r"provision\.mjs[\"']?\s+apply\b", line) and (
                in_fence or re.search(r"^\s*(\$\s*)?node\s", line)
            ):
                offenders.append(f"{path.relative_to(REPO_ROOT)}:{number}: {line.strip()}")
    assert offenders == []
    runbook = (
        REPO_ROOT / "docs" / "aivo-model-program" / "DUAL_MODEL_ROUTING_RUNBOOK.md"
    ).read_text()
    assert "deploy.py supervisor run" in runbook and "deploy.py create" in runbook
