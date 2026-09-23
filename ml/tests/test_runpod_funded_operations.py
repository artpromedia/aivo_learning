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
    GET /pods lists it after ``hide_lists`` list calls; stop/delete move it."""

    def __init__(self, *, answers=(), hide_lists=0, price=1.89):
        self.pods: dict[str, dict] = {}
        self.hidden: dict[str, int] = {}
        self.answers = list(answers)
        self.hide_lists = hide_lists
        self.price = price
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
            status, doc = provider.handle(
                self.command, urlsplit(self.path).path, json.loads(raw) if raw else None
            )
            data = json.dumps(doc).encode() if doc is not None else b""
            self.send_response(status)
            if data:
                self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            if data:
                self.wfile.write(data)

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
    # `status` carries the same re-evaluation
    rc = deploy.main(["supervisor", "status", "--state-dir", state, "--budget-ledger", ledger])
    status = json.loads(capsys.readouterr().out)
    assert rc == 0 and status["supervisor"]["live"] is False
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
        deploy.main(["supervisor", "status", "--state-dir", state, "--budget-ledger", ledger]) == 0
    )
    status = json.loads(capsys.readouterr().out)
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
