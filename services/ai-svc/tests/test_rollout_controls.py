"""Phase 8 — self-hosted rollout controls: percentage cohorts, tenant
eligibility, and the SLO-based automatic canary halt.

The invariants under test: cohort assignment is deterministic (a tenant is
stably in or out of a canary), everything ambiguous fails SAFE (hosted
fallback), and a fallback-rate SLO breach halts the canary loudly.
"""
import httpx
import pytest

from ai_svc.services import self_hosted_route as route


@pytest.fixture(autouse=True)
def _clean_env(monkeypatch):
    for var in (
        "AIVO_SELF_HOSTED_FIRST",
        "AIVO_SELF_HOSTED_MODELS",
        "AIVO_SELF_HOSTED_DEFAULT_MODEL",
        "AIVO_SELF_HOSTED_RETRY_SECONDS",
        "AIVO_MODEL_GATEWAY_URL",
        "INTERNAL_SERVICE_TOKEN",
        "AIVO_SELF_HOSTED_ROLLOUT_PERCENT",
        "AIVO_SELF_HOSTED_ROLLOUT_PERCENT_AIVO_EDUCORE",
        "AIVO_SELF_HOSTED_TENANTS",
        "AIVO_SELF_HOSTED_TENANTS_AIVO_EDUCORE",
        "AIVO_CANARY_MAX_FALLBACK_RATE",
        "AIVO_CANARY_MIN_SAMPLES",
        "AIVO_CANARY_HALT_SECONDS",
        "AIVO_CANARY_WINDOW_SECONDS",
    ):
        monkeypatch.delenv(var, raising=False)
    route._reset_counters_for_tests()
    yield
    route._reset_counters_for_tests()


def _configure(monkeypatch, models="aivo-educore"):
    monkeypatch.setenv("AIVO_MODEL_GATEWAY_URL", "http://model-serving.svc")
    monkeypatch.setenv("AIVO_SELF_HOSTED_MODELS", models)


# ── Rollout percentage + cohorts ─────────────────────────────────────


def test_default_rollout_is_full_send():
    assert route.rollout_percent("aivo-educore") == 100


def test_per_model_percent_overrides_global(monkeypatch):
    monkeypatch.setenv("AIVO_SELF_HOSTED_ROLLOUT_PERCENT", "50")
    monkeypatch.setenv("AIVO_SELF_HOSTED_ROLLOUT_PERCENT_AIVO_EDUCORE", "10")
    assert route.rollout_percent("aivo-educore") == 10
    assert route.rollout_percent("aivo-embed") == 50


def test_malformed_percent_fails_safe_to_hosted(monkeypatch):
    monkeypatch.setenv("AIVO_SELF_HOSTED_ROLLOUT_PERCENT", "lots")
    assert route.rollout_percent("aivo-educore") == 0


def test_cohort_buckets_are_deterministic_and_spread():
    first = route.cohort_bucket("aivo-educore", "tenant-1")
    assert first == route.cohort_bucket("aivo-educore", "tenant-1")
    buckets = {route.cohort_bucket("aivo-educore", f"tenant-{i}") for i in range(200)}
    assert len(buckets) > 50  # spread, not clustered
    # Cohorts are PER MODEL: the same tenant lands differently elsewhere.
    assert any(
        route.cohort_bucket("aivo-educore", f"t{i}")
        != route.cohort_bucket("aivo-embed", f"t{i}")
        for i in range(20)
    )


def test_rollout_percentage_gates_by_stable_cohort(monkeypatch):
    _configure(monkeypatch)
    monkeypatch.setenv("AIVO_SELF_HOSTED_ROLLOUT_PERCENT_AIVO_EDUCORE", "30")
    inside = [t for t in (f"tenant-{i}" for i in range(100))
              if route.cohort_bucket("aivo-educore", t) < 30]
    outside = [t for t in (f"tenant-{i}" for i in range(100))
               if route.cohort_bucket("aivo-educore", t) >= 30]
    assert inside and outside
    assert route.should_try_self_hosted("aivo-educore", inside[0]) is True
    assert route.should_try_self_hosted("aivo-educore", outside[0]) is False
    assert route.routing_counters()["not_in_rollout"] == 1


def test_partial_rollout_without_tenant_context_routes_hosted(monkeypatch):
    _configure(monkeypatch)
    monkeypatch.setenv("AIVO_SELF_HOSTED_ROLLOUT_PERCENT", "99")
    assert route.should_try_self_hosted("aivo-educore", None) is False
    # At 100 (default) the pre-rollout behavior is preserved exactly.
    monkeypatch.delenv("AIVO_SELF_HOSTED_ROLLOUT_PERCENT")
    assert route.should_try_self_hosted("aivo-educore", None) is True


# ── Tenant eligibility ───────────────────────────────────────────────


def test_tenant_allowlist_pins_the_canary_cohort(monkeypatch):
    _configure(monkeypatch)
    monkeypatch.setenv("AIVO_SELF_HOSTED_TENANTS_AIVO_EDUCORE", "district-42, district-7")
    assert route.should_try_self_hosted("aivo-educore", "district-42") is True
    assert route.should_try_self_hosted("aivo-educore", "district-7") is True
    assert route.should_try_self_hosted("aivo-educore", "district-99") is False
    # An allowlist means NO tenant context is never eligible.
    assert route.should_try_self_hosted("aivo-educore", None) is False


def test_allowlisted_tenant_bypasses_the_percentage(monkeypatch):
    _configure(monkeypatch)
    monkeypatch.setenv("AIVO_SELF_HOSTED_TENANTS_AIVO_EDUCORE", "district-42")
    monkeypatch.setenv("AIVO_SELF_HOSTED_ROLLOUT_PERCENT_AIVO_EDUCORE", "0")
    assert route.should_try_self_hosted("aivo-educore", "district-42") is True


# ── SLO-based canary halt ────────────────────────────────────────────


def _transport_error(*_args, **_kwargs):
    raise httpx.ConnectError("boom")


@pytest.mark.asyncio
async def test_slo_breach_halts_the_canary(monkeypatch, caplog):
    _configure(monkeypatch)
    monkeypatch.setenv("AIVO_SELF_HOSTED_RETRY_SECONDS", "0")  # isolate the halt
    monkeypatch.setenv("AIVO_CANARY_MIN_SAMPLES", "5")
    monkeypatch.setenv("AIVO_CANARY_MAX_FALLBACK_RATE", "0.4")
    monkeypatch.setenv("AIVO_CANARY_HALT_SECONDS", "600")
    monkeypatch.setattr(httpx.AsyncClient, "post", _transport_error)

    with caplog.at_level("ERROR"):
        for _ in range(5):
            assert await route.try_self_hosted("aivo-educore", {"prompt": "x"}) is None
    assert "self_hosted_canary_halted" in caplog.text
    assert "aivo-educore" in route.halt_status()

    # Halted: no further attempts reach the gateway; skips are counted.
    before = route.routing_counters()["attempted"]
    assert await route.try_self_hosted("aivo-educore", {"prompt": "x"}) is None
    counters = route.routing_counters()
    assert counters["attempted"] == before
    assert counters["halted_skips"] == 1


@pytest.mark.asyncio
async def test_healthy_canary_never_halts(monkeypatch):
    _configure(monkeypatch)
    monkeypatch.setenv("AIVO_CANARY_MIN_SAMPLES", "3")

    class _OK:
        status_code = 200

        @staticmethod
        def json():
            return {"output": "ok", "deploymentId": "dep", "stage": "canary"}

    async def _ok(*_args, **_kwargs):
        return _OK()

    monkeypatch.setattr(httpx.AsyncClient, "post", _ok)
    for _ in range(10):
        assert await route.try_self_hosted("aivo-educore", {"prompt": "x"}) is not None
    assert route.halt_status() == {}


@pytest.mark.asyncio
async def test_halt_disabled_when_seconds_zero(monkeypatch):
    _configure(monkeypatch)
    monkeypatch.setenv("AIVO_SELF_HOSTED_RETRY_SECONDS", "0")
    monkeypatch.setenv("AIVO_CANARY_MIN_SAMPLES", "2")
    monkeypatch.setenv("AIVO_CANARY_HALT_SECONDS", "0")
    monkeypatch.setattr(httpx.AsyncClient, "post", _transport_error)
    for _ in range(6):
        await route.try_self_hosted("aivo-educore", {"prompt": "x"})
    assert route.halt_status() == {}
    # Attempts kept flowing (breaker disabled, halt disabled).
    assert route.routing_counters()["attempted"] == 6
