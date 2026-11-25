"""CC-10 — overload fails BEFORE the runtime (so before GPU memory), a
deadline answers a clean 504, and a cancelled request frees every slot.

The registry lookup is replaced by a verified fake row (the scorecard
authority's serve-time verdict is exercised for real on that row) and the
runtime call by a recorder, so every assertion about "the runtime saw N
calls" and "slots returned to baseline" is exact and needs no database.
"""

from __future__ import annotations

import asyncio
import threading
import time

import httpx
import pytest
from fastapi.testclient import TestClient

from model_serving_svc import admission, observability
from model_serving_svc.admission import (
    BoundedSlots,
    ClientGone,
    DeadlineExceeded,
    GatewayAdmission,
    SlotTimeout,
    run_bounded,
)
from model_serving_svc.request_controls import RequestShape, TenantLimits
from model_serving_svc.routes import invoke as invoke_module

TOKEN = {"x-service-token": "test-token"}
MODEL = "aivo-embed"
URL = f"/api/model-serving/v1/{MODEL}/invoke"
ARTIFACT = "sha256:" + "b" * 64
RECEIPT_DIGEST = "sha256:" + "1" * 64


def verified_row(**overrides):
    """A binding row joined to its verified ledger row — exactly the
    columns scorecard_authority.TRAFFIC_BINDING_SQL yields."""
    row = {
        "deployment_id": "dep_fake",
        "model_id": MODEL,
        "model_version": "1.0.0",
        "artifact_digest": ARTIFACT,
        "stage": "production",
        "receipt_status": "verified",
        "receipt_digest": RECEIPT_DIGEST,
        "scorecard": {
            "scorecardId": "sc_fake",
            "modelId": MODEL,
            "modelVersion": "1.0.0",
            "evaluatedAt": "2026-07-01T00:00:00Z",
            "dataOrigin": "real",
            "datasetManifestIds": ["sha256:" + "a" * 64],
        },
        "sc_state": "verified",
        "sc_origin": "real",
        "sc_artifact": ARTIFACT,
        "sc_model": MODEL,
        "sc_version": "1.0.0",
        "sc_passed": True,
        "sc_receipt": RECEIPT_DIGEST,
    }
    row.update(overrides)
    return row


class FakeRuntime:
    """Stands in for _post_to_runtime: records every call, observes
    cancellation, and can be slow or broken on demand."""

    def __init__(self, *, delay: float = 0.0, status: int = 200, fail: bool = False) -> None:
        self.delay = delay
        self.status = status
        self.fail = fail
        self.calls: list[dict] = []
        self.cancelled = 0

    async def __call__(self, url: str, body: dict, timeout: float):
        self.calls.append(body)
        if self.fail:
            raise httpx.ConnectError("runtime down")
        try:
            await asyncio.sleep(self.delay)
        except asyncio.CancelledError:
            self.cancelled += 1
            raise
        return self.status, {"text": "ok", "artifactDigest": ARTIFACT}


@pytest.fixture(autouse=True)
def _env(monkeypatch):
    monkeypatch.setenv("INTERNAL_SERVICE_TOKEN", "test-token")
    monkeypatch.delenv("AIVO_MODEL_KILL_SWITCH", raising=False)
    # Loopback is egress-allowed; it is never contacted (the call is faked).
    monkeypatch.setenv("AIVO_MODEL_RUNTIME_AIVO_EMBED_URL", "http://127.0.0.1:9/")


@pytest.fixture()
def client():
    from model_serving_svc.main import app

    with TestClient(app) as c:
        yield c


@pytest.fixture()
def registry(monkeypatch):
    """The registry answers with a verified production binding."""
    lookups: list[str] = []
    state = {"row": verified_row()}

    def fake_lookup(model_id: str):
        lookups.append(model_id)
        return "ok", state["row"]

    monkeypatch.setattr(invoke_module, "_lookup_traffic_binding", fake_lookup)
    monkeypatch.setattr(invoke_module, "_lookup_baseline_binding", fake_lookup)
    state["lookups"] = lookups
    return state


@pytest.fixture()
def runtime(monkeypatch):
    fake = FakeRuntime()
    monkeypatch.setattr(invoke_module, "_post_to_runtime", fake)
    return fake


def _gate(**kw) -> GatewayAdmission:
    limits = kw.pop("limits", None) or TenantLimits(**kw.pop("tenant", {}))
    gate = GatewayAdmission(limits, **kw)
    admission.reset_for_tests(gate)
    return gate


def _baseline(gate: GatewayAdmission) -> None:
    snap = gate.snapshot()
    assert snap["globalInUse"] == 0, snap
    assert snap["globalWaiting"] == 0, snap
    assert snap["queued"] == 0, snap
    assert snap["boundarySlotsInUse"] == 0, snap
    assert snap["controller"]["globalInFlight"] == 0, snap


# ── BoundedSlots (cancellation-safe FIFO semaphore) ────────────────────────


@pytest.mark.asyncio
async def test_slots_are_fifo_and_bounded():
    slots = BoundedSlots(1)
    await slots.acquire(1.0)
    order: list[str] = []

    async def waiter(name: str):
        await slots.acquire(5.0)
        order.append(name)

    first = asyncio.create_task(waiter("first"))
    await asyncio.sleep(0)
    second = asyncio.create_task(waiter("second"))
    await asyncio.sleep(0)
    assert slots.waiting == 2 and slots.in_use == 1
    slots.release()
    await first
    assert order == ["first"] and slots.in_use == 1
    slots.release()
    await second
    assert order == ["first", "second"]
    slots.release()
    assert slots.in_use == 0 and slots.waiting == 0


@pytest.mark.asyncio
async def test_slot_wait_is_bounded_in_time():
    slots = BoundedSlots(1)
    await slots.acquire(1.0)
    started = time.monotonic()
    with pytest.raises(SlotTimeout):
        await slots.acquire(0.1)
    assert time.monotonic() - started < 1.0
    assert slots.waiting == 0 and slots.in_use == 1
    with pytest.raises(SlotTimeout):
        await slots.acquire(0.0)  # a zero wait never queues


@pytest.mark.asyncio
async def test_slot_granted_and_cancelled_in_the_same_tick_is_handed_on():
    """The asyncio.Semaphore leak: a waiter cancelled after the slot was
    handed to it but before it resumed must give the slot back."""
    slots = BoundedSlots(1)
    await slots.acquire(1.0)
    waiter = asyncio.create_task(slots.acquire(5.0))
    await asyncio.sleep(0)
    slots.release()  # grants to `waiter`, which has not resumed yet
    assert slots.in_use == 1
    waiter.cancel()
    with pytest.raises(asyncio.CancelledError):
        await waiter
    assert slots.in_use == 0 and slots.waiting == 0
    assert slots.try_acquire()


@pytest.mark.asyncio
async def test_cancellation_storm_leaves_no_leaked_slot():
    slots = BoundedSlots(2)
    holders = [asyncio.create_task(slots.acquire(5.0)) for _ in range(2)]
    await asyncio.gather(*holders)
    waiters = [asyncio.create_task(slots.acquire(5.0)) for _ in range(200)]
    await asyncio.sleep(0.01)
    assert slots.waiting == 200
    for task in waiters[::2]:
        task.cancel()
    await asyncio.sleep(0.01)
    slots.release()
    slots.release()
    await asyncio.sleep(0.01)
    for task in waiters:
        task.cancel()
    results = await asyncio.gather(*waiters, return_exceptions=True)
    granted = sum(1 for r in results if r is None)
    assert granted == slots.in_use == 2
    for _ in range(granted):
        slots.release()
    assert slots.in_use == 0 and slots.waiting == 0
    assert all(t.done() for t in waiters)


# ── GatewayAdmission (sync decision + async slots) ─────────────────────────


@pytest.mark.asyncio
async def test_gate_refuses_shape_before_any_slot_is_taken():
    gate = GatewayAdmission(TenantLimits(max_input_tokens=10))
    with pytest.raises(admission.AdmissionRefused) as exc:
        await gate.acquire("t", MODEL, RequestShape(input_tokens=11))
    assert exc.value.status == 422 and exc.value.reason == "input-tokens-exceeded"
    _baseline(gate)


@pytest.mark.asyncio
async def test_tenant_slots_time_out_to_429_and_global_slots_to_503():
    gate = GatewayAdmission(
        TenantLimits(concurrent_generations=1, max_queue_wait_seconds=0.05),
        global_concurrency=2,
    )
    lease = await gate.acquire("t", MODEL, RequestShape())
    with pytest.raises(admission.AdmissionRefused) as tenant_exc:
        await gate.acquire("t", MODEL, RequestShape())
    assert tenant_exc.value.status == 429
    assert tenant_exc.value.reason == "concurrency-limit-exceeded"
    assert tenant_exc.value.headers()["Retry-After"] == "1"
    other = await gate.acquire("u", MODEL, RequestShape())  # global capacity 2: fits
    with pytest.raises(admission.AdmissionRefused) as global_exc:
        await gate.acquire("v", MODEL, RequestShape())
    assert global_exc.value.status == 503
    assert global_exc.value.reason == "global-concurrency-exceeded"
    lease.release()
    other.release()
    _baseline(gate)


@pytest.mark.asyncio
async def test_queue_depth_is_a_hard_cap_never_a_wait():
    gate = GatewayAdmission(
        TenantLimits(concurrent_generations=1, max_queue_wait_seconds=2.0),
        global_concurrency=1,
        max_queue_depth=0,
    )
    lease = await gate.acquire("t", MODEL, RequestShape())
    started = time.monotonic()
    with pytest.raises(admission.AdmissionRefused) as exc:
        await gate.acquire("u", MODEL, RequestShape())
    assert exc.value.reason == "queue-full" and exc.value.status == 503
    assert time.monotonic() - started < 0.5  # shed immediately, not after the wait
    lease.release()
    _baseline(gate)


@pytest.mark.asyncio
async def test_boundary_tables_are_bounded_and_saturation_is_a_counted_shed():
    """A spray of distinct AUTHENTICATED subjects cannot grow the boundary
    tables past max_tracked_boundaries: idle boundaries are evicted, and
    when every tracked boundary is ACTIVE the newcomer is shed with the
    counted ``boundary-table-saturated`` reason (503 + Retry-After), never
    a silent allocation."""
    gate = GatewayAdmission(
        TenantLimits(requests_per_minute=10_000, runaway_repeat_threshold=10_000),
        global_concurrency=64,
        max_tracked_boundaries=3,
    )
    # 20_000 distinct idle boundaries: the tables never exceed the bound.
    for i in range(20_000):
        lease = await gate.acquire(admission.boundary_key(f"spray:{i}"), MODEL, RequestShape())
        lease.release()
        assert gate.tracked_boundaries <= 3
        assert gate.controller.tracked_boundaries <= 3
    _baseline(gate)
    # Three ACTIVE boundaries fill the table; a fourth is refused explicitly.
    held = [
        await gate.acquire(admission.boundary_key(f"active:{i}"), MODEL, RequestShape())
        for i in range(3)
    ]
    with pytest.raises(admission.AdmissionRefused) as exc:
        await gate.acquire(admission.boundary_key("one-more"), MODEL, RequestShape())
    assert exc.value.status == 503 and exc.value.reason == "boundary-table-saturated"
    assert exc.value.headers() == {"Retry-After": "2"}
    assert gate.shed_counts == {"boundary-table-saturated": 1}
    for lease in held:
        lease.release()
    # Released → idle → evictable: the newcomer is admitted again.
    lease = await gate.acquire(admission.boundary_key("one-more"), MODEL, RequestShape())
    lease.release()
    _baseline(gate)


@pytest.mark.asyncio
async def test_lease_release_is_idempotent_and_restores_baseline():
    gate = GatewayAdmission(TenantLimits())
    lease = await gate.acquire("t", MODEL, RequestShape())
    assert gate.snapshot()["globalInUse"] == 1
    lease.release()
    lease.release()
    _baseline(gate)


# ── run_bounded (deadline + disconnect → cancellation) ─────────────────────


async def _never_disconnected() -> bool:
    return False


async def _disconnected() -> bool:
    return True


@pytest.mark.asyncio
async def test_run_bounded_returns_the_result():
    async def quick():
        return 42

    assert await run_bounded(quick, deadline_seconds=1.0, disconnected=_never_disconnected) == 42


@pytest.mark.asyncio
async def test_run_bounded_deadline_cancels_the_call():
    seen: list[str] = []

    async def slow():
        try:
            await asyncio.sleep(10)
        except asyncio.CancelledError:
            seen.append("cancelled")
            raise

    started = time.monotonic()
    with pytest.raises(DeadlineExceeded):
        await run_bounded(
            slow, deadline_seconds=0.1, disconnected=_never_disconnected, poll_seconds=0.01
        )
    assert time.monotonic() - started < 2.0
    assert seen == ["cancelled"]  # torn down BEFORE run_bounded returned


@pytest.mark.asyncio
async def test_run_bounded_disconnect_cancels_the_call():
    seen: list[str] = []

    async def slow():
        try:
            await asyncio.sleep(10)
        except asyncio.CancelledError:
            seen.append("cancelled")
            raise

    with pytest.raises(ClientGone):
        await run_bounded(slow, deadline_seconds=5.0, disconnected=_disconnected, poll_seconds=0.01)
    assert seen == ["cancelled"]


@pytest.mark.asyncio
async def test_run_bounded_with_no_time_left_never_starts_the_call():
    started: list[int] = []

    async def call():
        started.append(1)

    with pytest.raises(DeadlineExceeded):
        await run_bounded(call, deadline_seconds=0.0, disconnected=_never_disconnected)
    assert started == []


# ── The route, end to end against a fake runtime ───────────────────────────


def test_served_result_carries_the_receipt_and_the_injected_output_cap(client, registry, runtime):
    gate = _gate(tenant={"max_output_tokens": 77})
    res = client.post(URL, json={"prompt": "hello"}, headers=TOKEN)
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["deploymentId"] == "dep_fake" and body["artifactDigest"] == ARTIFACT
    assert body["stage"] == "production" and body["output"]["text"] == "ok"
    assert runtime.calls == [{"prompt": "hello", "maxNewTokens": 77}]
    _baseline(gate)
    snap = observability.admission_snapshot()
    assert snap["aivo_model_requests_total"] == [
        {"model_id": MODEL, "outcome": "admitted", "value": 1}
    ]
    assert snap["aivo_model_queue_time_ms"][MODEL]["count"] == 1


def test_overload_is_refused_before_the_registry_and_the_runtime(client, registry, runtime):
    gate = _gate(tenant={"max_queue_wait_seconds": 0.05}, global_concurrency=1)
    assert gate.global_slots.try_acquire()  # a request already on the GPU
    res = client.post(URL, json={"prompt": "hello"}, headers=TOKEN)
    assert res.status_code == 503, res.text
    envelope = res.json()["unavailable"]
    assert envelope["reasonCodes"] == ["global-concurrency-exceeded"]
    assert envelope["retryAfterSeconds"] == 0.05 and res.headers["retry-after"] == "1"
    assert runtime.calls == [], "the runtime must never see an over-admitted request"
    assert registry["lookups"] == [], "overload is decided before the registry"
    gate.global_slots.release()
    assert client.post(URL, json={"prompt": "hello"}, headers=TOKEN).status_code == 200
    assert len(runtime.calls) == 1
    _baseline(gate)


def test_concurrent_requests_beyond_the_tenant_cap_get_429(client, registry, runtime):
    gate = _gate(
        tenant={"concurrent_generations": 1, "max_queue_wait_seconds": 0.1}, global_concurrency=8
    )
    runtime.delay = 1.0
    results: dict[str, httpx.Response] = {}

    def holder():
        results["first"] = client.post(URL, json={"prompt": "hold"}, headers=TOKEN)

    thread = threading.Thread(target=holder)
    thread.start()
    time.sleep(0.3)  # the first request is inside the runtime call
    second = client.post(URL, json={"prompt": "again"}, headers=TOKEN)
    thread.join(timeout=10)
    assert results["first"].status_code == 200, results["first"].text
    assert second.status_code == 429, second.text
    assert second.json()["unavailable"]["reasonCodes"] == ["concurrency-limit-exceeded"]
    assert second.headers["retry-after"] == "1"
    assert len(runtime.calls) == 1  # the shed request never reached the runtime
    _baseline(gate)


def test_tenant_quota_is_429_with_retry_after(client, registry, runtime):
    gate = _gate(tenant={"requests_per_minute": 1})
    assert client.post(URL, json={"prompt": "one"}, headers=TOKEN).status_code == 200
    res = client.post(URL, json={"prompt": "two"}, headers=TOKEN)
    assert res.status_code == 429
    assert res.json()["unavailable"]["reasonCodes"] == ["rate-limit-exceeded"]
    assert res.headers["retry-after"] == "1"
    assert len(runtime.calls) == 1
    _baseline(gate)


def test_deadline_exceeded_is_a_clean_504_and_frees_the_slot(client, registry, runtime):
    gate = _gate(tenant={"total_deadline_seconds": 0.3, "max_queue_wait_seconds": 0.1})
    runtime.delay = 10.0
    started = time.monotonic()
    res = client.post(URL, json={"prompt": "slow"}, headers=TOKEN)
    assert time.monotonic() - started < 5.0
    assert res.status_code == 504, res.text
    assert res.json()["unavailable"]["reasonCodes"] == ["deadline-exceeded"]
    assert runtime.cancelled == 1, "the runtime call must be cancelled, not abandoned"
    _baseline(gate)
    assert observability.admission_snapshot()["aivo_model_requests_total"] == [
        {"model_id": MODEL, "outcome": "admitted", "value": 1},
        {"model_id": MODEL, "outcome": "deadline", "value": 1},
    ]


def test_client_disconnect_cancels_the_runtime_call_and_frees_the_slot(
    client, registry, runtime, monkeypatch
):
    gate = _gate()
    runtime.delay = 10.0

    async def gone(request):
        return True

    monkeypatch.setattr(invoke_module, "_client_disconnected", gone)
    started = time.monotonic()
    res = client.post(URL, json={"prompt": "leaving"}, headers=TOKEN)
    assert time.monotonic() - started < 5.0
    assert res.status_code == 499
    assert runtime.cancelled == 1
    _baseline(gate)


def test_cancellation_storm_returns_every_slot(client, registry, runtime, monkeypatch):
    gate = _gate(
        tenant={"requests_per_minute": 1000, "runaway_repeat_threshold": 1000}, global_concurrency=4
    )
    runtime.delay = 10.0

    async def gone(request):
        return True

    monkeypatch.setattr(invoke_module, "_client_disconnected", gone)
    for i in range(40):
        res = client.post(URL, json={"prompt": f"leave {i}"}, headers=TOKEN)
        assert res.status_code == 499
    assert len(runtime.calls) == 40 and runtime.cancelled == 40
    _baseline(gate)
    assert observability.admission_snapshot()["aivo_model_requests_total"] == [
        {"model_id": MODEL, "outcome": "admitted", "value": 40},
        {"model_id": MODEL, "outcome": "cancelled", "value": 40},
    ]


def test_runtime_failures_open_the_breaker_but_honest_unavailability_does_not(
    client, registry, runtime
):
    gate = _gate(tenant={"requests_per_minute": 1000, "runaway_repeat_threshold": 1000})
    runtime.fail = True
    for _ in range(5):
        res = client.post(URL, json={"prompt": "x"}, headers=TOKEN)
        assert res.status_code == 503
        assert res.json()["unavailable"]["reasonCodes"][0].startswith("runtime-unreachable")
    res = client.post(URL, json={"prompt": "x"}, headers=TOKEN)
    assert res.status_code == 503
    assert res.json()["unavailable"]["reasonCodes"] == ["circuit-open"]
    assert res.headers["retry-after"] == "5"
    assert len(runtime.calls) == 5  # the open breaker stops the calls
    _baseline(gate)

    # A model with no traffic binding answers honestly 20 times without ever
    # tripping the breaker: unavailability is not a runtime fault.
    gate = _gate(tenant={"requests_per_minute": 1000, "runaway_repeat_threshold": 1000})
    registry["row"] = None
    for _ in range(20):
        res = client.post(URL, json={"prompt": "x"}, headers=TOKEN)
        assert res.json()["unavailable"]["reasonCodes"] == [f"no-active-traffic-deployment:{MODEL}"]
    _baseline(gate)


@pytest.mark.parametrize(
    ("overrides", "issue"),
    [
        ({"sc_state": "unverified_legacy"}, "scorecard-unverified-legacy"),
        ({"sc_state": None}, "scorecard-not-in-ledger"),
        ({"sc_origin": "synthetic"}, "scorecard-ledger-origin-not-real"),
        ({"sc_artifact": "sha256:" + "9" * 64}, "scorecard-artifact-digest-drift"),
        ({"sc_receipt": "sha256:" + "9" * 64}, "scorecard-receipt-digest-drift"),
        ({"sc_passed": False}, "scorecard-not-passed"),
        ({"receipt_status": "unverified_legacy"}, "binding-receipt-unverified"),
    ],
)
def test_serve_time_authority_refusal_never_reaches_the_runtime(
    client, registry, runtime, overrides, issue
):
    gate = _gate()
    registry["row"] = verified_row(**overrides)
    res = client.post(URL, json={"prompt": "x"}, headers=TOKEN)
    assert res.status_code == 503, res.text
    codes = res.json()["unavailable"]["reasonCodes"]
    assert f"scorecard-authority-refused:{issue}" in codes, codes
    assert runtime.calls == []
    _baseline(gate)


def test_shadow_invoke_serves_under_the_same_gate(client, registry, runtime, monkeypatch):
    gate = _gate()
    # The shadow-binding lookup is pinned to "none" so the assertion does not
    # depend on whatever a shared registry happens to hold for this model.
    monkeypatch.setattr(invoke_module, "_active_binding", lambda _model, _stages: None)
    res = client.post(
        f"/api/model-serving/v1/{MODEL}/shadow-invoke", json={"prompt": "x"}, headers=TOKEN
    )
    assert res.status_code == 200, res.text
    assert res.json()["output"]["text"] == "ok" and res.json()["shadow"] is None
    assert len(runtime.calls) == 1
    _baseline(gate)
