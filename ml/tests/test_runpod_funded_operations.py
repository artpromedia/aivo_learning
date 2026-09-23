"""P09 / F7 — paid RunPod operations under ambiguous provider outcomes.

The review's three exact-method synthetic probes, reproduced first:

  (a) an HTTP 503 answering ``POST /pods`` made the transport send a SECOND
      create POST (a 503 from a gateway can follow an accepted create);
  (b) a post-create compensation whose stop AND delete both fail still
      released the reserved budget while the Pod may still be running;
  (c) a created Pod whose record omits its price and volume passed the
      post-create verification with ``issues == []``.

Fakes only: a loopback REST v2 fake (real bytes on a socket) and the
in-memory control plane. Nothing here spends money or reaches a provider.
"""

from __future__ import annotations

import sys
import threading
from http.server import ThreadingHTTPServer
from pathlib import Path

import pytest

REPO_ROOT = Path(__file__).resolve().parents[2]
INFRA = REPO_ROOT / "infra" / "runpod"
for extra in (INFRA, INFRA / "scripts"):
    if str(extra) not in sys.path:
        sys.path.insert(0, str(extra))

import test_runpod_budget_watchdog as c04  # noqa: E402
import test_runpod_restv2 as v2kit  # noqa: E402
from aivo_runpod.client import RunPodResponseLost  # noqa: E402
from aivo_runpod.restv2 import RunPodRestV2Client  # noqa: E402

KEY = "aivo-ali-inference-tutor-a-v1"


@pytest.fixture(autouse=True)
def _signing_key(monkeypatch):
    monkeypatch.setenv("AIVO_TRAINING_RECEIPT_KEY_V1", "test-key-p09")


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


# ── (a) 503 on create ─────────────────────────────────────────────────


@pytest.mark.xfail(strict=True, reason="F7 probe (a): a 503 on create is retried blindly")
def test_probe_a_a_503_on_create_is_never_followed_by_a_second_post(v2fake):
    state, client = v2fake
    _empty_list(state)
    state.route(
        "POST",
        "/v2/pods",
        v2kit.problem(503, "Service Unavailable", "upstream timed out after accepting"),
        {"status": 201, "json": v2kit.pod_record(id="pod-0002")},
    )
    with pytest.raises(RunPodResponseLost):
        client.create_pod(v2kit.spec(), KEY)
    assert len(v2kit._reqs(state, "POST", "/v2/pods")) == 1, "a 503 create was re-POSTed"


# ── (b) failed stop AND delete ────────────────────────────────────────


@pytest.mark.xfail(strict=True, reason="F7 probe (b): failed compensation released the budget")
def test_probe_b_failed_stop_and_delete_keep_the_reservation(tmp_path):
    client = c04._client(price=1.89)
    client.post_create_cost_per_hr = 99.0  # the created Pod violates the ceiling
    client.fail_next["stop_pod"] = 1
    client.fail_next["delete_pod"] = 1
    lifecycle = c04._lifecycle(tmp_path, client)
    result = lifecycle.create(c04._training())
    pod_id = next(iter(client.pods))
    assert client.pods[pod_id]["desiredStatus"] == "RUNNING", "the Pod still runs"
    assert result.outcome != "ok"
    status = lifecycle.budget_ledger.status()
    reservation = status["reservations"][0]
    assert reservation["status"] != "released", "budget freed while the Pod may still run"
    assert status["outstandingUsd"] >= reservation["estimatedSpendUsd"]


# ── (c) absent price / volume ─────────────────────────────────────────


@pytest.mark.xfail(strict=True, reason="F7 probe (c): unknown post-create price/volume passed")
def test_probe_c_absent_price_and_volume_are_not_compliant(tmp_path):
    client = c04._client(price=1.89)
    original = client.create_pod

    def create_without_observations(spec, key):
        record = original({**spec, "networkVolumeId": None}, key)
        client.pods[record["id"]]["costPerHr"] = None
        client.pods[record["id"]]["networkVolumeId"] = None
        return {**record, "costPerHr": None, "networkVolumeId": None}

    client.create_pod = create_without_observations
    lifecycle = c04._lifecycle(tmp_path, client)
    result = lifecycle.create(c04._training())
    assert result.outcome != "ok", "an unobserved price/volume was treated as compliant"
    issues = result.receipt["postCreateVerification"]["issues"]
    assert any("price" in i for i in issues) and any("volume" in i for i in issues)
