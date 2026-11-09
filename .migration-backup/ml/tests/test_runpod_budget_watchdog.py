"""C04 — price/capacity validation before create, a durable aggregate
budget under a file lock, lost-response reconciliation, post-create
verification with compensating shutdown, and the out-of-workload watchdog
(lease, deadline/idle/spend/crash, verified cleanup, restart). Fakes only."""

from __future__ import annotations

import json
import subprocess
import sys
import threading
from datetime import UTC, datetime, timedelta
from pathlib import Path

import pytest

REPO_ROOT = Path(__file__).resolve().parents[2]
INFRA = REPO_ROOT / "infra" / "runpod"
for extra in (INFRA, INFRA / "scripts"):
    if str(extra) not in sys.path:
        sys.path.insert(0, str(extra))

import deploy  # noqa: E402
from aivo_runpod.budget import (  # noqa: E402
    BudgetLedger,
    BudgetRefused,
    conservative_reservation,
    reconcile_create,
    validate_price,
)
from aivo_runpod.client import (  # noqa: E402
    FakeRunPodClient,
    RunPodProviderError,
    RunPodResponseLost,
    RunPodSdkClient,
    RunPodUnavailable,
)
from aivo_runpod.config import DeploymentConfig, SecretRef, SpendControls  # noqa: E402
from aivo_runpod.drain import FakeAdmission  # noqa: E402
from aivo_runpod.lifecycle import DeploymentLifecycle  # noqa: E402
from aivo_runpod.storage_bindings import StorageBinding  # noqa: E402
from aivo_runpod.watchdog import (  # noqa: E402
    WatchdogController,
    lease_status,
    read_lease,
    renew_lease,
    start_lease,
)
from runpod_funded_testkit import funded  # noqa: E402

DIGEST_A = "sha256:" + "a" * 64
DIGEST_B = "sha256:" + "b" * 64
SNAPSHOT_KEY = "snapshots/aivo-educore/" + "d" * 40 + "/model.safetensors"
GPU_A100 = "NVIDIA A100 80GB PCIe"
GPU_ADA = "NVIDIA RTX 6000 Ada Generation"
T0 = datetime(2026, 9, 22, 12, 0, 0, tzinfo=UTC)


@pytest.fixture(autouse=True)
def _signing_key(monkeypatch):
    monkeypatch.setenv("AIVO_TRAINING_RECEIPT_KEY_V1", "test-key-c04")


def _training(**overrides) -> DeploymentConfig:
    defaults = {
        "name": "aivo-ali-training-a100",
        "workload": "training",
        "cloud_type": "SECURE_CLOUD",
        "gpu_profile": "a100-pcie-80gb",
        "gpu_count": 1,
        "image_digest": DIGEST_A,
        "model_snapshot_digest": DIGEST_B,
        "snapshot_object_key": SNAPSHOT_KEY,
        "region": "us",
        "data_center_ids": ("US-KS-2",),
        "cost_ceiling_usd_per_hour": 2.5,
        "max_replicas": 1,
        "volume_read_only": False,
        "volume_mount_path": "/workspace",
        "principal": "aivo-model-training-rw",
        "secrets": (
            SecretRef(
                "AIVO_TRAINING_OBJECT_STORE_ACCESS_KEY", "AIVO_TRAINING_OBJECT_STORE_ACCESS_KEY"
            ),
        ),
        "spend_controls": SpendControls(24, 30, True, 60),
        "idempotency_key": "train-k-1",
        "storage_bindings": (
            StorageBinding(
                "checkpoint-staging",
                "runpod-network-volume",
                "vol-ks2-train",
                "US-KS-2",
                200,
                "/workspace",
                "rw",
                "aivo-model-training-rw",
            ),
            StorageBinding(
                "authoritative-artifacts",
                "s3-object-store",
                "aivo-model-artifacts",
                "US-KS-2",
                None,
                None,
                "rw",
                "aivo-model-training-rw",
            ),
        ),
    }
    defaults.update(overrides)
    return DeploymentConfig(**defaults)


def _client(price: float = 1.89) -> FakeRunPodClient:
    client = FakeRunPodClient()
    client.volumes["vol-ks2-train"] = {
        "id": "vol-ks2-train",
        "name": "train",
        "sizeGb": 750,
        "dataCenterId": "US-KS-2",
    }
    client.prices[(GPU_A100, "US-KS-2")] = price
    return client


def _ledger(tmp_path, cap: float = 500.0) -> BudgetLedger:
    return BudgetLedger(tmp_path / "ledger.json", aggregate_cap_usd=cap)


def _lifecycle(
    tmp_path, client, ledger=None, lease=True, clock=None, supervisor=True
) -> DeploymentLifecycle:
    """P09: a funded create is admitted by a LIVE resident supervisor's ack
    of the exact operation (runpod_funded_testkit); the watchdog lease is
    kept and recorded, but it is no longer admission."""
    if lease:
        start_lease(tmp_path / "wd", "aivo-ali-training-a100", ttl_seconds=600)
    lifecycle, _supervisor = funded(
        tmp_path,
        client,
        ledger=ledger if ledger is not None else _ledger(tmp_path),
        clock=clock,
        register=supervisor,
        watchdog_lease=tmp_path / "wd" / "lease.json" if lease else None,
    )
    return lifecycle


# ── price / capacity validation ───────────────────────────────────────


def test_price_check_passes_a_fresh_quote_under_the_ceiling_and_names_every_refusal():
    client = _client(price=1.89)
    assert validate_price(client, _training()).ok
    over = _client(price=99.0)
    check = validate_price(over, _training())
    assert not check.ok and "price-exceeds-ceiling:99.0>2.5" in check.issues
    assert check.provider_cap_guaranteed is False
    stale = _client()
    stale.quote_observed_at = (T0 - timedelta(hours=2)).strftime("%Y-%m-%dT%H:%M:%SZ")
    check = validate_price(stale, _training(), max_quote_age_seconds=300, now=T0)
    assert any(i.startswith("price-quote-stale:") for i in check.issues)
    gone = _client()
    gone.unavailable.add((GPU_A100, "US-KS-2"))
    assert any(
        i.startswith("capacity-unavailable:") for i in validate_price(gone, _training()).issues
    )
    unknown = FakeRunPodClient()
    issues = validate_price(unknown, _training()).issues
    assert any(i.startswith("price-unavailable:") for i in issues)
    assert any(i.startswith("capacity-unknown:") for i in issues)
    # a stale-quote future/past mis-clock and a missing observedAt refuse too
    noclock = _client()
    noclock.quote_observed_at = "not-a-time"
    assert any(
        i.startswith("price-quote-unobserved") for i in validate_price(noclock, _training()).issues
    )


@pytest.mark.parametrize(
    "mutate, marker",
    [
        (
            lambda c: c.prices.__setitem__((GPU_A100, "US-KS-2"), 3.1),
            "price-exceeds-ceiling:3.1>2.5",
        ),
        (lambda c: setattr(c, "quote_observed_at", "2026-01-01T00:00:00Z"), "price-quote-stale"),
        (lambda c: c.unavailable.add((GPU_A100, "US-KS-2")), "capacity-unavailable"),
    ],
)
def test_excess_stale_or_unavailable_price_refuses_the_create_before_any_post(
    tmp_path, mutate, marker
):
    client = _client()
    mutate(client)
    lifecycle = _lifecycle(tmp_path, client)
    result = lifecycle.create(_training())
    assert result.outcome == "refused" and marker in result.detail
    assert client.pods == {} and not any(op == "create_pod" for op, _ in client.calls)
    assert result.receipt["priceCheck"]["providerCapGuaranteed"] is False
    assert lifecycle.budget_ledger.status()["outstandingUsd"] == 0, "nothing reserved"


# ── the budget ledger ─────────────────────────────────────────────────


def test_conservative_reservation_uses_the_ceiling_not_the_quote_and_labels_spend():
    estimate = conservative_reservation(_training())
    assert (
        estimate["hourlyRateUsd"] == 2.5
        and estimate["hours"] == 24
        and estimate["computeUsd"] == 60.0
    )
    assert estimate["storageUsd"] > 0 and estimate["estimatedSpendUsd"] == pytest.approx(
        60.0 + estimate["storageUsd"]
    )
    assert estimate["requestedSpendUsd"] == 60 and estimate["measuredSpendUsd"] is None
    assert estimate["providerCapGuaranteed"] is False
    assert "hard cap" not in json.dumps(estimate).lower()


def test_ledger_reserve_release_measure_and_status(tmp_path):
    ledger = _ledger(tmp_path, cap=100.0)
    first = ledger.reserve("camp-1", 60.0, 2.5, 24, 0.5, requested_usd=60.0, deployment="d")
    assert first.status == "reserved" and ledger.status()["outstandingUsd"] == 60.0
    assert ledger.reserve("camp-1", 60.0, 2.5, 24, 0.5).reservation_id == first.reservation_id
    with pytest.raises(BudgetRefused, match=r"budget-aggregate-cap-exceeded:110\.0>100\.0"):
        ledger.reserve("camp-2", 50.0, 2.5, 20, 0.0)
    second = ledger.reserve("camp-2", 40.0, 2.5, 16, 0.0)
    assert ledger.status()["headroomUsd"] == 0.0
    ledger.attach_pod(first.reservation_id, "pod-1")
    measured = ledger.record_measured("pod-1", 12.25)
    assert measured.status == "measured" and measured.measured_usd == 12.25
    status = ledger.status()
    assert status["outstandingUsd"] == pytest.approx(52.25)
    ledger.release(second.reservation_id)
    assert ledger.status()["outstandingUsd"] == pytest.approx(12.25)
    with pytest.raises(BudgetRefused, match="reservation-unknown"):
        ledger.release("nope")
    with pytest.raises(BudgetRefused, match="reservation-for-pod-unknown"):
        ledger.record_measured("pod-9", 1.0)
    # an existing ledger's cap is never silently changed by a caller
    with pytest.raises(BudgetRefused, match="ledger-cap-mismatch"):
        BudgetLedger(tmp_path / "ledger.json", aggregate_cap_usd=999.0).status()
    with pytest.raises(BudgetRefused, match="aggregate-cap-required"):
        BudgetLedger(tmp_path / "fresh.json").status()
    assert "providerCapGuaranteed" in status and status["providerCapGuaranteed"] is False


def test_concurrent_threads_respect_the_aggregate_cap(tmp_path):
    path = tmp_path / "ledger.json"
    BudgetLedger(path, aggregate_cap_usd=100.0).status()  # create
    barrier = threading.Barrier(8)
    outcomes: list[str] = []
    lock = threading.Lock()

    def worker(index: int) -> None:
        ledger = BudgetLedger(path, aggregate_cap_usd=100.0)
        barrier.wait()
        try:
            ledger.reserve(f"camp-{index}", 30.0, 2.5, 12, 0.0)
            result = "reserved"
        except BudgetRefused:
            result = "refused"
        with lock:
            outcomes.append(result)

    threads = [threading.Thread(target=worker, args=(i,)) for i in range(8)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    assert outcomes.count("reserved") == 3 and outcomes.count("refused") == 5
    assert BudgetLedger(path).status()["outstandingUsd"] == 90.0


def test_concurrent_processes_respect_the_aggregate_cap(tmp_path):
    path = tmp_path / "ledger.json"
    BudgetLedger(path, aggregate_cap_usd=100.0).status()
    script = (
        "import sys, json; sys.path.insert(0, sys.argv[1]);"
        "from aivo_runpod.budget import BudgetLedger, BudgetRefused;"
        "ledger = BudgetLedger(sys.argv[2]);"
        "out = []\n"
        "for i in range(6):\n"
        "    try:\n"
        "        ledger.reserve(f'{sys.argv[3]}-{i}', 30.0, 2.5, 12, 0.0); out.append('reserved')\n"
        "    except BudgetRefused:\n"
        "        out.append('refused')\n"
        "print(json.dumps(out))"
    )
    procs = [
        subprocess.Popen(
            [sys.executable, "-c", script, str(INFRA), str(path), f"p{n}"],
            stdout=subprocess.PIPE,
            text=True,
        )
        for n in range(3)
    ]
    outcomes: list[str] = []
    for proc in procs:
        stdout, _ = proc.communicate(timeout=60)
        assert proc.returncode == 0
        outcomes.extend(json.loads(stdout.strip().splitlines()[-1]))
    assert outcomes.count("reserved") == 3
    assert BudgetLedger(path).status()["outstandingUsd"] == 90.0


def test_create_refuses_when_the_aggregate_cap_is_exhausted(tmp_path):
    client = _client()
    ledger = _ledger(tmp_path, cap=70.0)
    ledger.reserve("someone-else", 50.0, 2.5, 20, 0.0)
    result = _lifecycle(tmp_path, client, ledger).create(_training())
    assert result.outcome == "refused" and "budget-aggregate-cap-exceeded" in result.detail
    assert client.pods == {}


# ── lost response, post-create verification, receipts ─────────────────


def test_a_lost_post_response_is_reconciled_and_never_duplicates_a_pod(tmp_path):
    client = _client()
    client.lose_next_create_response = True
    lifecycle = _lifecycle(tmp_path, client)
    result = lifecycle.create(_training())
    assert result.outcome == "ok" and result.detail == "adopted", result.detail
    assert len(client.pods) == 1
    assert [op for op, _ in client.calls if op == "create_pod"] == ["create_pod"], "no blind retry"
    assert "adopted after lost response" in result.receipt["detail"]
    # and the reconciler alone finds it by key
    assert reconcile_create(client, _training())["idempotencyKey"] == "train-k-1"
    assert reconcile_create(client, _training(idempotency_key="other")) is None
    with pytest.raises(RunPodResponseLost):
        FakeRunPodClient.__dict__["create_pod"]  # the exception type is exported
        raise RunPodResponseLost("x")


def test_post_create_price_over_the_ceiling_is_shut_down_and_refused(tmp_path):
    client = _client(price=1.89)  # the quote is fine …
    client.post_create_cost_per_hr = 99.0  # … the created Pod reports $99/h
    lifecycle = _lifecycle(tmp_path, client)
    result = lifecycle.create(_training())
    assert result.outcome == "refused"
    assert "refused:post-create-price-exceeded:99.0>2.5" in result.detail
    pod_id = next(iter(client.pods))
    assert client.pods[pod_id]["desiredStatus"] == "TERMINATED", "compensating shutdown"
    assert ("stop_pod", pod_id) in client.calls and ("delete_pod", pod_id) in client.calls
    assert result.receipt["compensation"]["stopped"] and result.receipt["compensation"]["deleted"]
    assert result.receipt["compensation"]["verified"] is True
    assert result.receipt["compensation"]["volumesPreserved"] is True
    assert client.volumes["vol-ks2-train"], "volumes are never deleted"
    # P09: the Pod RAN, so its reservation is SETTLED at the accounted spend
    # after the verified stop — never released as if nothing happened
    status = lifecycle.budget_ledger.status()
    reservation = status["reservations"][0]
    assert reservation["status"] == "settled" and reservation["holdReason"] is None
    assert reservation["settlement"]["verified"] is True
    assert status["outstandingUsd"] == pytest.approx(reservation["settledUsd"])


def test_post_create_volume_mismatch_is_shut_down_too(tmp_path):
    client = _client()
    original = client.create_pod

    def create_on_wrong_volume(spec, key):
        spec = {**spec, "networkVolumeId": "vol-someone-elses"}
        return original(spec, key)

    client.create_pod = create_on_wrong_volume
    result = _lifecycle(tmp_path, client).create(_training())
    assert result.outcome == "refused" and "post-create-volume-mismatch" in result.detail
    assert next(iter(client.pods.values()))["desiredStatus"] == "TERMINATED"


def test_create_receipt_distinguishes_requested_estimated_and_measured_spend(tmp_path):
    client = _client()
    lifecycle = _lifecycle(tmp_path, client)
    result = lifecycle.create(_training())
    assert result.outcome == "ok", result.detail
    spend = result.receipt["spend"]
    assert spend["requestedSpendUsd"] == 60 and spend["estimatedSpendUsd"] > 60
    assert spend["measuredSpendUsd"] is None and spend["providerCapGuaranteed"] is False
    text = json.dumps(result.receipt).lower()
    assert "hard cap" not in text and "hardcap" not in text
    assert result.receipt["storageVerification"]["verified"] is True
    assert result.receipt["postCreateVerification"]["volumeVerdict"] == "verified"
    assert result.receipt["watchdogLease"]["active"] is True
    status = lifecycle.budget_ledger.status()
    assert status["reservations"][0]["podId"] == result.pod["id"]
    assert status["reservations"][0]["status"] == "reserved"


def test_a_watchdog_lease_alone_never_admits_a_funded_create(tmp_path):
    """P09: `watchdog start` writes a lease and exits — that proves no owner.
    An ACTIVE lease with no resident supervisor is refused before any POST
    (the intent is closed never-attempted and its reservation released);
    lease_status stays an honest, informational liveness read."""
    client = _client()
    lease_only = _lifecycle(tmp_path, client, lease=True, supervisor=False)
    assert lease_status(tmp_path / "wd" / "lease.json", "aivo-ali-training-a100")["active"]
    result = lease_only.create(_training())
    assert result.outcome == "refused"
    assert "supervisor-ack-required:no-supervisor" in result.detail
    assert client.pods == {} and not any(op == "create_pod" for op, _ in client.calls)
    assert result.receipt["watchdogLease"]["active"] is True
    assert result.receipt["fundedOperation"]["closure"]["verdict"] == "never-attempted"
    status = lease_only.budget_ledger.status()
    assert status["outstandingUsd"] == 0
    assert status["reservations"][0]["releaseEvidence"]["verdict"] == "never-attempted"
    # an expired lease is equally irrelevant to admission — and still reported
    start_lease(
        tmp_path / "wd", "aivo-ali-training-a100", ttl_seconds=1, now=T0 - timedelta(days=1)
    )
    assert lease_status(tmp_path / "wd" / "lease.json")["reason"] == "lease-expired"
    start_lease(tmp_path / "wd", "aivo-ali-inference-a", ttl_seconds=600)
    mismatch = lease_status(tmp_path / "wd" / "lease.json", "aivo-ali-training-a100")
    assert "lease-deployment-mismatch" in mismatch["reason"]
    status = lease_status(tmp_path / "wd" / "lease.json", "aivo-ali-inference-b")
    assert status["active"] is True, "one lease covers the replica set"
    assert lease_status(None)["reason"] == "lease-not-given"
    assert lease_status(tmp_path / "missing.json")["reason"] == "lease-unreadable"
    renewed = renew_lease(tmp_path / "wd", now=T0 + timedelta(days=30), pod_id="pod-x")
    assert read_lease(tmp_path / "wd").expires_at == renewed.expires_at


def test_a_partial_provider_failure_during_create_is_blocked_and_releases_the_reservation(tmp_path):
    client = _client()
    client.fail_next["gpu_availability"] = 1
    lifecycle = _lifecycle(tmp_path, client)
    result = lifecycle.create(_training())
    assert result.outcome == "blocked_real_env" and "price-check" in result.detail
    assert lifecycle.budget_ledger.status()["outstandingUsd"] == 0 and client.pods == {}
    client.fail_next["get_network_volume"] = 1
    result = lifecycle.create(_training())
    assert result.outcome == "blocked_real_env" and "storage-verification" in result.detail
    assert lifecycle.budget_ledger.status()["outstandingUsd"] == 0 and client.pods == {}
    assert lifecycle.create(_training()).outcome == "ok"


def test_retired_sdk_lane_refuses_every_mutation(monkeypatch):
    monkeypatch.setenv("AIVO_RUNPOD_API_KEY", "rpa_test")
    sdk = RunPodSdkClient()
    for call in (
        lambda: sdk.create_pod({}, "k"),
        lambda: sdk.stop_pod("p"),
        lambda: sdk.start_pod("p"),
        lambda: sdk.delete_pod("p"),
        lambda: sdk.terminate_pod("p"),
        lambda: sdk.get_network_volume("v"),
        lambda: sdk.gpu_availability("g", "dc"),
    ):
        with pytest.raises(RunPodUnavailable, match=r"retired; use aivo_runpod\.restv2"):
            call()
    fake = FakeRunPodClient()
    with pytest.raises(RunPodProviderError) as info:
        fake.stop_pod("unknown")
    assert info.value.status == 404
    with pytest.raises(RunPodProviderError):
        fake.start_pod("unknown")
    with pytest.raises(RunPodProviderError):
        fake.delete_pod("unknown")


# ── the watchdog ──────────────────────────────────────────────────────


class _Clock:
    def __init__(self, start: datetime) -> None:
        self.now = start

    def __call__(self) -> datetime:
        return self.now

    def advance(self, **delta) -> None:
        self.now = self.now + timedelta(**delta)


def _watched(tmp_path, client, clock, **kwargs) -> tuple[WatchdogController, str]:
    lifecycle = _lifecycle(tmp_path, client, clock=clock)
    created = lifecycle.create(_training())
    assert created.outcome == "ok", created.detail
    start_lease(tmp_path / "wd", "aivo-ali-training-a100", ttl_seconds=900, now=clock.now)
    pod_id = created.pod["id"]
    client.mark_running(pod_id)
    controller = WatchdogController(
        _training(),
        pod_id,
        client,
        tmp_path / "wd",
        clock=clock,
        ledger=lifecycle.budget_ledger,
        **kwargs,
    )
    return controller, pod_id


def _assert_cleaned(controller, client, pod_id, reason):
    state = controller.state
    assert state["outcome"] == "cleaned-up", state
    assert [b["kind"] for b in state["breaches"]] == reason.split(",")
    assert client.pods[pod_id]["desiredStatus"] == "EXITED"
    assert ("start_pod", pod_id) not in client.calls
    verification = state["cleanup"]["verification"]
    assert verification["verified"] and verification["volumesPreserved"] is True
    assert client.volumes["vol-ks2-train"]
    receipts = list((tmp_path_of(controller) / "receipts").glob("*-watchdog-*.json"))
    assert len(receipts) == 1
    doc = json.loads(receipts[0].read_text())
    assert doc["signature"] and doc["volumesPreserved"] is True and doc["reason"] == reason
    assert pod_id not in receipts[0].read_text()


def tmp_path_of(controller: WatchdogController) -> Path:
    return controller.state_dir


@pytest.mark.parametrize("start", [T0, T0 - timedelta(days=365), T0 + timedelta(days=365)])
def test_within_limits_the_watchdog_only_renews_and_records_spend(tmp_path, start):
    clock = _Clock(start)
    client = _client()
    controller, pod_id = _watched(tmp_path, client, clock, activity_file=tmp_path / "hb.json")
    (tmp_path / "hb.json").write_text(json.dumps({"at": clock.now.strftime("%Y-%m-%dT%H:%M:%SZ")}))
    clock.advance(minutes=10)
    (tmp_path / "hb.json").write_text(json.dumps({"at": clock.now.strftime("%Y-%m-%dT%H:%M:%SZ")}))
    tick = controller.tick()
    assert tick["outcome"] == "watching", tick
    spend = tick["state"]["spend"]
    assert spend["estimateBasis"] == "provider-costPerHr" and spend["providerCostPerHr"] == 1.89
    assert spend["providerSideEstimateUsd"] == pytest.approx(1.89 * 10 / 60, rel=1e-3)
    assert spend["conservativeInterimUsd"] == pytest.approx(2.5 * 10 / 60, rel=1e-3)
    assert spend["measuredSpendUsd"] is None and spend["providerCapGuaranteed"] is False
    assert read_lease(tmp_path / "wd").renewed_at == clock.now.strftime("%Y-%m-%dT%H:%M:%SZ")
    assert client.pods[pod_id]["desiredStatus"] == "RUNNING"


def test_deadline_breach_triggers_a_verified_cleanup(tmp_path):
    clock = _Clock(T0)
    client = _client()
    controller, pod_id = _watched(tmp_path, client, clock, activity_file=tmp_path / "hb.json")
    clock.advance(hours=25)
    (tmp_path / "hb.json").write_text(json.dumps({"at": clock.now.strftime("%Y-%m-%dT%H:%M:%SZ")}))
    tick = controller.tick()
    assert tick["outcome"] == "cleaned-up", tick
    _assert_cleaned(controller, client, pod_id, "deadline")


def test_idle_breach_triggers_cleanup_when_no_heartbeat_arrives(tmp_path):
    clock = _Clock(T0)
    client = _client()
    controller, pod_id = _watched(tmp_path, client, clock, activity_file=tmp_path / "hb.json")
    clock.advance(minutes=31)  # idleShutdownMinutes = 30, no heartbeat ever written
    assert controller.tick()["outcome"] == "cleaned-up"
    _assert_cleaned(controller, client, pod_id, "idle")
    assert "no heartbeat ever observed" in controller.state["breaches"][0]["detail"]


def test_spend_breach_uses_the_conservative_estimate_when_the_provider_omits_cost(tmp_path):
    clock = _Clock(T0)
    client = _client()
    controller, pod_id = _watched(tmp_path, client, clock, activity_file=tmp_path / "hb.json")
    client.pods[pod_id]["costPerHr"] = None  # the provider stops reporting a price
    clock.advance(hours=23, minutes=59)  # 23.98h x $2.5 = $59.96 + storage > $60
    (tmp_path / "hb.json").write_text(json.dumps({"at": clock.now.strftime("%Y-%m-%dT%H:%M:%SZ")}))
    tick = controller.tick()
    assert tick["outcome"] == "cleaned-up", tick
    assert tick["state"]["spend"]["estimateBasis"] == "ceiling"
    _assert_cleaned(controller, client, pod_id, "spend")


def test_crash_status_triggers_cleanup(tmp_path):
    clock = _Clock(T0)
    client = _client()
    controller, pod_id = _watched(tmp_path, client, clock, activity_file=tmp_path / "hb.json")
    client.pods[pod_id]["status"] = "FAILED"
    clock.advance(minutes=1)
    (tmp_path / "hb.json").write_text(json.dumps({"at": clock.now.strftime("%Y-%m-%dT%H:%M:%SZ")}))
    assert controller.tick()["outcome"] == "cleaned-up"
    _assert_cleaned(controller, client, pod_id, "crash")


def test_watchdog_survives_its_own_death_and_a_partial_provider_failure(tmp_path):
    clock = _Clock(T0)
    client = _client()
    controller, pod_id = _watched(tmp_path, client, clock)
    clock.advance(hours=25)
    client.fail_next["stop_pod"] = 1  # the stop fails once; the worker then dies
    tick = controller.tick()
    assert (
        tick["outcome"] == "cleanup-pending" and client.pods[pod_id]["desiredStatus"] == "RUNNING"
    )
    assert controller.state["cleanup"]["drainOutcome"] == "failed"
    # a NEW controller process picks the persisted state up
    reborn = WatchdogController(_training(), pod_id, client, tmp_path / "wd", clock=clock)
    assert reborn.state["ticks"] == 1 and reborn.state["outcome"] == "cleanup-pending"
    resumed = reborn.resume()
    assert resumed["outcome"] == "cleaned-up", resumed
    assert client.pods[pod_id]["desiredStatus"] == "EXITED"
    assert ("start_pod", pod_id) not in client.calls
    receipts = list((tmp_path / "wd" / "receipts").glob("*-watchdog-*.json"))
    assert len(receipts) == 2  # the failed attempt AND the verified cleanup are both receipted
    # a control-plane read failure is reported, never treated as a breach
    client.fail_next["get_pod"] = 1
    third = WatchdogController(_training(), pod_id, client, tmp_path / "wd", clock=clock)
    assert third.tick()["outcome"] == "cleaned-up"  # already done: nothing more to do


def test_watchdog_read_failure_is_blocked_real_env_not_a_breach(tmp_path):
    clock = _Clock(T0)
    client = _client()
    controller, pod_id = _watched(tmp_path, client, clock, activity_file=tmp_path / "hb.json")
    (tmp_path / "hb.json").write_text(json.dumps({"at": T0.strftime("%Y-%m-%dT%H:%M:%SZ")}))
    client.fail_next["get_pod"] = 1
    clock.advance(minutes=1)
    tick = controller.tick()
    assert (
        tick["outcome"] == "blocked_real_env" and client.pods[pod_id]["desiredStatus"] == "RUNNING"
    )
    assert controller.tick()["outcome"] == "watching"


def test_watchdog_tick_without_a_lease_stops_and_an_inference_pod_drains_through_the_balancers(
    tmp_path,
):
    clock = _Clock(T0)
    client = _client()
    controller, _ = _watched(tmp_path, client, clock)
    (tmp_path / "wd" / "lease.json").unlink()
    assert controller.tick()["outcome"] == "lease-missing"
    # an inference Pod's cleanup withdraws admission first
    client.volumes["vol-ks2-cache"] = {
        "id": "vol-ks2-cache",
        "name": "c",
        "sizeGb": 300,
        "dataCenterId": "US-KS-2",
    }
    inference = DeploymentConfig(
        **{
            **dict(_training().__dict__.items()),
            "name": "aivo-ali-inference-a",
            "workload": "inference",
            "gpu_profile": "rtx-6000-ada-48gb",
            "volume_read_only": True,
            "volume_mount_path": "/models",
            "principal": "aivo-model-inference-ro",
            "secrets": (),
            "spend_controls": SpendControls(1, 0, True, 5),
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
    pod = client.create_pod(
        {
            "name": "aivo-ali-inference-a",
            "gpuTypeId": GPU_ADA,
            "dataCenterIds": ["US-KS-2"],
            "networkVolumeId": "vol-ks2-cache",
        },
        "inf-k-1",
    )
    client.mark_running(pod["id"])
    admission = FakeAdmission(replicas=2)
    start_lease(tmp_path / "wd2", "aivo-ali-inference-a", ttl_seconds=900, now=clock.now)
    watchdog = WatchdogController(
        inference, pod["id"], client, tmp_path / "wd2", clock=clock, admission=admission
    )
    clock.advance(hours=2)
    assert watchdog.tick()["outcome"] == "cleaned-up"
    assert admission.withdrawn_everywhere("aivo-ali-inference-a")
    assert client.pods[pod["id"]]["desiredStatus"] == "EXITED"


# ── CLI wiring ────────────────────────────────────────────────────────


def _template(tmp_path: Path, pinned: bool) -> Path:
    raw = json.loads((INFRA / "deployments" / "aivo-ali-training-a100.json").read_text())
    raw.pop("$comment", None)
    if pinned:
        raw["storageBindings"][0]["resourceId"] = "vol-ks2-train"
    path = tmp_path / "template.json"
    path.write_text(json.dumps(raw))
    return path


def test_deploy_cli_watchdog_and_budget_subcommands(tmp_path, capsys, monkeypatch):
    monkeypatch.setenv("AIVO_PRIVATE_EVIDENCE_DIR", str(tmp_path / "private"))
    template = _template(tmp_path, pinned=False)
    state = tmp_path / "state"
    assert (
        deploy.main(["watchdog", "start", "--config", str(template), "--state-dir", str(state)])
        == 0
    )
    started = json.loads(capsys.readouterr().out)
    assert started["outcome"] == "ok" and (state / "lease.json").is_file()
    assert lease_status(state / "lease.json", "aivo-ali-training-a100")["active"]
    ledger = tmp_path / "ledger.json"
    assert (
        deploy.main(
            [
                "budget",
                "reserve",
                "--config",
                str(template),
                "--budget-ledger",
                str(ledger),
                "--aggregate-cap-usd",
                "100",
            ]
        )
        == 0
    )
    reserved = json.loads(capsys.readouterr().out)
    assert reserved["reservation"]["providerCapGuaranteed"] is False
    assert deploy.main(["budget", "status", "--budget-ledger", str(ledger)]) == 0
    status = json.loads(capsys.readouterr().out)
    assert status["outstandingUsd"] > 60 and status["headroomUsd"] < 40
    assert (
        deploy.main(
            [
                "budget",
                "release",
                "--budget-ledger",
                str(ledger),
                "--reservation-id",
                reserved["reservation"]["reservationId"],
            ]
        )
        == 0
    )
    capsys.readouterr()
    assert deploy.main(["budget", "bogus", "--budget-ledger", str(ledger)]) == 1
    assert "unknown-action" in capsys.readouterr().out
    # a state dir or ledger inside the repository is refused
    assert (
        deploy.main(
            [
                "watchdog",
                "start",
                "--config",
                str(template),
                "--state-dir",
                str(REPO_ROOT / "infra" / "runpod" / "x"),
            ]
        )
        == 1
    )
    assert "state-dir-inside-repository" in capsys.readouterr().out
    # a watchdog tick against the in-memory provider for a Pod it has never seen
    assert (
        deploy.main(
            [
                "watchdog",
                "tick",
                "--config",
                str(template),
                "--state-dir",
                str(state),
                "--pod-id",
                "ghost",
                "--fake",
            ]
        )
        == 0
    )
    ticked = json.loads(capsys.readouterr().out)
    assert ticked["outcome"] == "cleaned-up" and ticked["state"]["breaches"][0]["kind"] == "missing"
    assert "ghost" not in json.dumps(ticked["state"])


def test_deploy_cli_create_refuses_without_operation_store_ledger_or_verified_storage(
    tmp_path, capsys, monkeypatch
):
    monkeypatch.setenv("AIVO_PRIVATE_EVIDENCE_DIR", str(tmp_path / "private"))
    template = _template(tmp_path, pinned=True)
    assert deploy.main(["create", "--config", str(template), "--fake"]) == 1
    printed = json.loads(capsys.readouterr().out)
    assert (
        "operation-store-required" in printed["detail"]
        and "budget-ledger-required" in printed["detail"]
    )
    state = tmp_path / "state"
    started = deploy.main(
        ["watchdog", "start", "--config", str(template), "--state-dir", str(state)]
    )
    assert started == 0
    assert json.loads(capsys.readouterr().out)["admitsFundedCreate"] is False
    ledger = tmp_path / "ledger.json"
    # P09: a lease + a ledger WITHOUT the supervisor-owned operation store
    # is refused before anything is sent
    rc = deploy.main(
        [
            "create",
            "--config",
            str(template),
            "--fake",
            "--watchdog-lease",
            str(state / "lease.json"),
            "--budget-ledger",
            str(ledger),
            "--aggregate-cap-usd",
            "500",
        ]
    )
    printed = json.loads(capsys.readouterr().out)
    assert rc == 1 and "operation-store-required" in printed["detail"]
    rc = deploy.main(
        [
            "create",
            "--config",
            str(template),
            "--fake",
            "--state-dir",
            str(tmp_path / "ops"),
            "--watchdog-lease",
            str(state / "lease.json"),
            "--budget-ledger",
            str(ledger),
            "--aggregate-cap-usd",
            "500",
        ]
    )
    printed = json.loads(capsys.readouterr().out)
    # --fake: the in-memory plane owns the declared volume and quotes at the
    # ceiling and an INLINE rehearsal supervisor acknowledges, so the whole
    # path runs; the output carries no Pod id
    assert rc == 0, printed
    assert printed["outcome"] == "ok" and "id" not in printed["pod"]
    assert printed["receipt"]["priceCheck"]["quotes"][0]["source"].startswith("fake:")
    assert printed["receipt"]["fundedOperation"]["lane"] == "rehearsal"
    assert printed["receipt"]["fundedOperation"]["supervisorAcknowledged"] is True
    # the committed (unpinned) template can never execute, fake or not
    rc = deploy.main(
        [
            "create",
            "--config",
            str(_template(tmp_path, pinned=False)),
            "--fake",
            "--state-dir",
            str(tmp_path / "ops"),
            "--watchdog-lease",
            str(state / "lease.json"),
            "--budget-ledger",
            str(ledger),
        ]
    )
    printed = json.loads(capsys.readouterr().out)
    assert rc == 1 and "execute-refused:storage-binding-resource-not-pinned" in printed["detail"]
    # update always refuses; drain of an unknown Pod fails without stopping anything
    assert (
        deploy.main(
            [
                "update",
                "--config",
                str(template),
                "--fake",
                "--pod-id",
                "p",
                "--changes",
                '{"gpuCount": 2}',
            ]
        )
        == 1
    )
    assert "unsupported-update" in json.loads(capsys.readouterr().out)["detail"]
    assert (
        deploy.main(
            [
                "drain",
                "--config",
                str(template),
                "--fake",
                "--pod-id",
                "p",
                "--state-dir",
                str(state),
            ]
        )
        == 1
    )
    assert "pod-unknown" in json.loads(capsys.readouterr().out)["detail"]
    assert (
        deploy.main(
            [
                "drain",
                "--config",
                str(template),
                "--fake",
                "--pod-id",
                "p",
                "--state-dir",
                str(REPO_ROOT / "docs"),
            ]
        )
        == 4
    )
    assert "state-dir-inside-repository" in capsys.readouterr().out
