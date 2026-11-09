"""C04 — the application drain state machine: admission withdrawn on every
balancer replica, bounded in-flight settle, stop by id, never resume,
durable state that survives a crash. Fakes only — no network."""

from __future__ import annotations

import json
import os
import sys
from pathlib import Path

import pytest

REPO_ROOT = Path(__file__).resolve().parents[2]
for extra in (REPO_ROOT / "infra" / "runpod",):
    if str(extra) not in sys.path:
        sys.path.insert(0, str(extra))

from aivo_runpod.budget import BudgetLedger  # noqa: E402
from aivo_runpod.client import FakeRunPodClient  # noqa: E402
from aivo_runpod.config import DeploymentConfig, SecretRef, SpendControls  # noqa: E402
from aivo_runpod.drain import (  # noqa: E402
    AdmissionUnavailable,
    DrainPolicy,
    DrainStateMachine,
    FakeAdmission,
    HttpBalancerAdmission,
    NullAdmission,
    resume_drain,
    run_drain,
    state_file_for,
)
from aivo_runpod.lifecycle import DeploymentLifecycle  # noqa: E402
from aivo_runpod.storage_bindings import StorageBinding  # noqa: E402
from aivo_runpod.watchdog import start_lease  # noqa: E402

DIGEST_A = "sha256:" + "a" * 64
DIGEST_B = "sha256:" + "b" * 64
SNAPSHOT_KEY = "snapshots/aivo-educore/" + "d" * 40 + "/model.safetensors"


@pytest.fixture(autouse=True)
def _signing_key(monkeypatch):
    monkeypatch.setenv("AIVO_TRAINING_RECEIPT_KEY_V1", "test-key-c04")


def _inference(**overrides) -> DeploymentConfig:
    defaults = {
        "name": "aivo-ali-inference-a",
        "workload": "inference",
        "cloud_type": "SECURE_CLOUD",
        "gpu_profile": "rtx-6000-ada-48gb",
        "gpu_count": 1,
        "image_digest": DIGEST_A,
        "model_snapshot_digest": DIGEST_B,
        "snapshot_object_key": SNAPSHOT_KEY,
        "region": "us",
        "data_center_ids": ("US-KS-2",),
        "cost_ceiling_usd_per_hour": 1.2,
        "max_replicas": 2,
        "principal": "aivo-model-inference-ro",
        "secrets": (SecretRef("AIVO_RUNTIME_PROXY_TOKEN", "AIVO_RUNTIME_PROXY_TOKEN"),),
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
    defaults.update(overrides)
    return DeploymentConfig(**defaults)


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


def _running_pod(client: FakeRunPodClient, config: DeploymentConfig) -> str:
    """A RUNNING Pod straight from the fake (the drain needs nothing else)."""
    pod = client.create_pod(
        {
            "name": config.name,
            "imageName": config.image_reference(),
            "gpuTypeId": "NVIDIA RTX 6000 Ada Generation",
            "gpuCount": 1,
            "dataCenterIds": list(config.data_center_ids),
            "networkVolumeId": "vol-ks2-cache",
            "env": {},
        },
        config.idempotency_key,
    )
    client.mark_running(pod["id"])
    return pod["id"]


class _Clock:
    def __init__(self) -> None:
        self.now = 0.0

    def __call__(self) -> float:
        return self.now

    def sleep(self, seconds: float) -> None:
        self.now += seconds


def _policy(**overrides) -> DrainPolicy:
    fields = {"max_inflight_wait_seconds": 30.0, "poll_seconds": 5.0, "cancel_after_wait": False}
    fields.update(overrides)
    return DrainPolicy(**fields)


# ── happy path: two balancers stop admission, the Pod stops, never resumes


def test_two_balancers_withdraw_admission_then_the_pod_is_stopped_never_resumed(tmp_path):
    client = FakeRunPodClient()
    pod_id = _running_pod(client, _inference())
    admission = FakeAdmission(replicas=2, inflight_sequence=[2, 1, 0])
    clock = _Clock()
    result = run_drain(
        _inference(), pod_id, client, admission, _policy(), tmp_path, clock, clock.sleep
    )
    assert result.outcome == "ok", result.detail
    assert result.state == "stopped"
    assert admission.withdrawn_everywhere("aivo-ali-inference-a")
    assert client.pods[pod_id]["desiredStatus"] == "EXITED"
    assert [op for op, _ in client.calls if op in ("start_pod", "stop_pod", "delete_pod")] == [
        "stop_pod"
    ]
    assert ("start_pod", pod_id) not in client.calls, "drain must never resume"
    # durable state with the full history, named by a fingerprint not the id
    path = state_file_for(tmp_path, pod_id)
    assert path.is_file() and pod_id not in path.name
    doc = json.loads(path.read_text())
    assert [h["state"] for h in doc["history"]][:2] == ["requested", "admission-withdrawn"]
    assert doc["state"] == "stopped" and doc["outcome"] == "ok" and doc["inflight"] == 0
    assert "id" not in (doc.get("pod") or {}), "the projection carries no Pod id"


def test_delete_after_stop_deletes_only_the_intended_pod_id(tmp_path):
    client = FakeRunPodClient()
    target = _running_pod(client, _inference())
    other = _running_pod(client, _inference(name="aivo-ali-inference-b", idempotency_key="inf-k-2"))
    result = run_drain(
        _inference(), target, client, FakeAdmission(), _policy(delete_after_stop=True), tmp_path
    )
    assert result.outcome == "ok" and result.state == "deleted"
    assert client.pods[target]["desiredStatus"] == "TERMINATED"
    assert client.pods[other]["desiredStatus"] == "RUNNING"
    assert ("delete_pod", target) in client.calls and ("delete_pod", other) not in client.calls


# ── partial acknowledgement refuses and stops nothing ─────────────────


def test_a_balancer_replica_that_does_not_ack_refuses_the_drain(tmp_path):
    client = FakeRunPodClient()
    pod_id = _running_pod(client, _inference())
    admission = FakeAdmission(replicas=2, fail_withdraw_on={1})
    result = run_drain(_inference(), pod_id, client, admission, _policy(), tmp_path)
    assert result.outcome == "refused" and result.state == "admission-partial"
    assert "admission-partial:balancer-1" in result.detail
    assert client.pods[pod_id]["desiredStatus"] == "RUNNING"
    assert not any(op in ("stop_pod", "delete_pod", "start_pod") for op, _ in client.calls)
    doc = json.loads(state_file_for(tmp_path, pod_id).read_text())
    assert doc["admission"]["acked"] is False
    # once every replica acknowledges, the same state file continues
    admission.fail_withdraw_on.clear()
    resumed = resume_drain(tmp_path, pod_id, client, admission, _policy())
    assert resumed.outcome == "ok" and resumed.state == "stopped"


def test_an_unreachable_balancer_refuses_without_stopping(tmp_path):
    class _Down:
        def withdraw(self, replica):
            raise AdmissionUnavailable("connection refused")

        def restore(self, replica):
            raise AdmissionUnavailable("connection refused")

        def inflight(self, replica):
            raise AdmissionUnavailable("connection refused")

    client = FakeRunPodClient()
    pod_id = _running_pod(client, _inference())
    result = run_drain(_inference(), pod_id, client, _Down(), _policy(), tmp_path)
    assert result.outcome == "refused" and result.state == "admission-partial"
    assert client.pods[pod_id]["desiredStatus"] == "RUNNING"


# ── in-flight completion is bounded ───────────────────────────────────


def test_inflight_wait_is_bounded_and_holds_without_a_cancel_policy(tmp_path):
    client = FakeRunPodClient()
    pod_id = _running_pod(client, _inference())
    admission = FakeAdmission(replicas=2, inflight_sequence=[4])  # never drains
    clock = _Clock()
    result = run_drain(
        _inference(),
        pod_id,
        client,
        admission,
        _policy(max_inflight_wait_seconds=20.0),
        tmp_path,
        clock,
        clock.sleep,
    )
    assert result.outcome == "hold" and result.state == "admission-withdrawn"
    assert "inflight-wait-exhausted:4" in result.detail
    assert clock.now <= 20.0 + 5.0, "the wait is bounded"
    assert (
        client.pods[pod_id]["desiredStatus"] == "RUNNING"
        and ("stop_pod", pod_id) not in client.calls
    )
    # the balancers keep admission withdrawn; a later resume finishes when idle
    assert admission.withdrawn_everywhere("aivo-ali-inference-a")
    admission.inflight_sequence = [0]
    admission._polls = 0
    resumed = resume_drain(tmp_path, pod_id, client, admission, clock=clock, sleep=clock.sleep)
    assert resumed.outcome == "ok" and resumed.state == "stopped"


def test_cancel_after_wait_stops_with_the_cancellation_recorded(tmp_path):
    client = FakeRunPodClient()
    pod_id = _running_pod(client, _inference())
    admission = FakeAdmission(replicas=2, inflight_sequence=[3])
    clock = _Clock()
    result = run_drain(
        _inference(),
        pod_id,
        client,
        admission,
        _policy(max_inflight_wait_seconds=10.0, cancel_after_wait=True),
        tmp_path,
        clock,
        clock.sleep,
    )
    assert result.outcome == "ok" and result.state == "stopped"
    doc = json.loads(state_file_for(tmp_path, pod_id).read_text())
    assert "inflight-cancelled" in [h["state"] for h in doc["history"]]
    assert client.pods[pod_id]["desiredStatus"] == "EXITED"


def test_balancer_unreachable_during_the_settle_holds(tmp_path):
    client = FakeRunPodClient()
    pod_id = _running_pod(client, _inference())
    admission = FakeAdmission(replicas=2, fail_inflight_on={0})
    result = run_drain(_inference(), pod_id, client, admission, _policy(), tmp_path)
    assert result.outcome == "hold" and "inflight-unknown" in result.detail
    assert client.pods[pod_id]["desiredStatus"] == "RUNNING"


# ── crash / timeout recovery ──────────────────────────────────────────


def test_lifecycle_restart_recovers_after_a_failed_stop(tmp_path):
    client = FakeRunPodClient()
    pod_id = _running_pod(client, _inference())
    client.fail_next["stop_pod"] = 1  # partial provider failure
    first = run_drain(_inference(), pod_id, client, FakeAdmission(), _policy(), tmp_path)
    assert first.outcome == "failed" and first.state == "inflight-settled"
    assert "stop-failed" in first.detail
    assert client.pods[pod_id]["desiredStatus"] == "RUNNING"
    # a NEW process resumes from disk: no second admission withdrawal, one stop
    fresh_admission = FakeAdmission()
    second = resume_drain(tmp_path, pod_id, client, fresh_admission)
    assert second.outcome == "ok" and second.state == "stopped"
    assert fresh_admission.calls == [], "admission was already withdrawn; not repeated"
    assert [op for op, _ in client.calls if op == "stop_pod"] == ["stop_pod", "stop_pod"]
    assert ("start_pod", pod_id) not in client.calls


def test_resume_reconciles_a_pod_the_provider_already_stopped(tmp_path):
    client = FakeRunPodClient()
    pod_id = _running_pod(client, _inference())
    machine = DrainStateMachine.start(
        tmp_path, pod_id, "aivo-ali-inference-a", "aivo-ali-inference-a", _policy()
    )
    machine.transition("admission-withdrawn", "crash happened right after this")
    client.stop_pod(pod_id)  # an operator stopped it meanwhile
    stops_before = len([1 for op, _ in client.calls if op == "stop_pod"])
    result = resume_drain(tmp_path, pod_id, client, FakeAdmission())
    assert result.outcome == "ok" and result.state == "stopped"
    assert len([1 for op, _ in client.calls if op == "stop_pod"]) == stops_before, "no second stop"
    doc = json.loads(state_file_for(tmp_path, pod_id).read_text())
    assert any("reconciled: provider reports EXITED" in h["detail"] for h in doc["history"])
    # a Pod the provider already deleted reconciles as deleted
    client.delete_pod(pod_id)
    again = resume_drain(tmp_path, pod_id, client, FakeAdmission())
    assert again.outcome == "ok"


def test_resume_without_state_is_an_error_and_a_finished_drain_is_idempotent(tmp_path):
    client = FakeRunPodClient()
    pod_id = _running_pod(client, _inference())
    with pytest.raises(FileNotFoundError, match="drain-state-missing"):
        resume_drain(tmp_path, pod_id, client, FakeAdmission())
    assert (
        run_drain(_inference(), pod_id, client, FakeAdmission(), _policy(), tmp_path).outcome
        == "ok"
    )
    again = run_drain(_inference(), pod_id, client, FakeAdmission(), _policy(), tmp_path)
    assert again.outcome == "ok" and again.detail == "drain already complete"


# ── lifecycle wiring ──────────────────────────────────────────────────


def _lifecycle(tmp_path, client, **kwargs) -> DeploymentLifecycle:
    start_lease(tmp_path / "wd", "aivo-ali-inference-a", ttl_seconds=600)
    return DeploymentLifecycle(
        client,
        tmp_path / "receipts",
        watchdog_lease=tmp_path / "wd" / "lease.json",
        budget_ledger=BudgetLedger(tmp_path / "ledger.json", aggregate_cap_usd=1000.0),
        **kwargs,
    )


def test_lifecycle_drain_needs_an_admission_controller_for_inference_but_not_training(tmp_path):
    client = FakeRunPodClient()
    pod_id = _running_pod(client, _inference())
    lifecycle = _lifecycle(tmp_path, client)
    refused = lifecycle.drain(_inference(), pod_id)
    assert refused.outcome == "refused" and "admission-controller-required" in refused.detail
    assert client.pods[pod_id]["desiredStatus"] == "RUNNING"
    training_pod = _running_pod(client, _training())
    drained = lifecycle.drain(_training(), training_pod)
    assert drained.outcome == "ok" and client.pods[training_pod]["desiredStatus"] == "EXITED"
    assert (
        drained.receipt["drainRecord"]["admission"]["results"][0]["admission"] == "not-applicable"
    )
    assert ("start_pod", training_pod) not in client.calls
    assert NullAdmission().inflight("x") == 0
    receipts = list((tmp_path / "receipts").glob("*-drain-*.json"))
    assert len(receipts) == 2
    for path in receipts:
        assert pod_id not in path.read_text() and training_pod not in path.read_text()


def test_unsupported_updates_refuse_and_never_touch_the_provider(tmp_path):
    client = FakeRunPodClient()
    pod_id = _running_pod(client, _inference())
    lifecycle = _lifecycle(tmp_path, client)
    calls_before = list(client.calls)
    for changes in (
        {"gpuCount": 2},
        {"desiredStatus": "DRAINING"},
        {"env": {"X": "1"}},
        {"imageName": "x"},
    ):
        result = lifecycle.update(_inference(), pod_id, changes)
        assert result.outcome == "refused", changes
        assert "unsupported-update" in result.detail
        assert result.receipt["applied"] == [] and result.receipt["requestedChanges"] == sorted(
            changes
        )
    assert (
        "immutable-fields:['imageName']"
        in lifecycle.update(_inference(), pod_id, {"imageName": "x"}).detail
    )
    assert client.calls == calls_before, "an update never reaches the provider"
    assert client.pods[pod_id]["desiredStatus"] == "RUNNING"


# ── the HTTP admission controller against the C09 contract ────────────


def test_http_admission_requires_every_balancer_and_the_admin_token(monkeypatch, tmp_path):
    seen: list[tuple[str, str, str]] = []
    answers = {
        "http://b0": (
            200,
            {"upstream": "aivo-ali-inference-a", "admission": "withdrawn", "inflight": 1},
        ),
        "http://b1": (
            200,
            {"upstream": "aivo-ali-inference-a", "admission": "withdrawn", "inflight": 0},
        ),
    }

    def fake_request(self, base_url, method, path):
        seen.append((base_url, method, path))
        if method == "POST":
            self._token()  # the token is read at call time, never stored
        return answers[base_url]

    monkeypatch.setattr(HttpBalancerAdmission, "_request", fake_request)
    admission = HttpBalancerAdmission(["http://b0", "http://b1"])
    monkeypatch.delenv("AIVO_BALANCER_ADMIN_TOKEN", raising=False)
    ack = admission.withdraw("aivo-ali-inference-a")
    assert ack.acked is False and all("unreachable" in r["detail"] for r in ack.results)
    monkeypatch.setenv("AIVO_BALANCER_ADMIN_TOKEN", "test-admin-token")
    ack = admission.withdraw("aivo-ali-inference-a")
    assert ack.acked is True and [r["balancer"] for r in ack.results] == [
        "balancer-0",
        "balancer-1",
    ]
    assert seen[-1] == ("http://b1", "POST", "/admin/upstreams/aivo-ali-inference-a/drain")
    answers["http://b1"] = (401, {"error": "unauthorized"})
    ack = admission.withdraw("aivo-ali-inference-a")
    assert ack.acked is False and ack.failed == ["balancer-1"]
    answers["http://b1"] = (
        200,
        {"upstream": "aivo-ali-inference-a", "admission": "open", "inflight": 0},
    )
    assert admission.restore("aivo-ali-inference-a").results[1]["acked"] is True
    # inflight is the MAX over balancer replicas, read from /healthz
    healthz = {
        "http://b0": (200, {"upstreams": {"aivo-ali-inference-a": {"inflight": 2}}}),
        "http://b1": (503, {"upstreams": {"aivo-ali-inference-a": {"inflight": 5}}}),
    }
    monkeypatch.setattr(HttpBalancerAdmission, "_request", lambda self, b, m, p: healthz[b])
    assert admission.inflight("aivo-ali-inference-a") == 5
    healthz["http://b1"] = (200, {"upstreams": {}})
    with pytest.raises(AdmissionUnavailable, match="healthz-without-upstream"):
        admission.inflight("aivo-ali-inference-a")
    assert "test-admin-token" not in json.dumps(ack.to_dict())


def test_http_admission_refuses_non_http_urls():
    admission = HttpBalancerAdmission(["file:///etc/passwd"])
    os.environ.pop("AIVO_BALANCER_ADMIN_TOKEN", None)
    ack = admission.withdraw("x")
    assert ack.acked is False
