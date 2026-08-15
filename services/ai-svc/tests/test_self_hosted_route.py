"""GL-A8-2 — self-hosted-first routing switch.

Conservative by construction: only an explicitly-allowlisted model is tried
on the self-hosted plane, and ANY problem there (unavailable envelope,
error, timeout, junk) falls back to the hosted cascade rather than failing
a learner's request. Every fallback is counted and logged with its reason,
so residual vendor egress is a measured number, not an assumption.
"""
import json
import logging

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
    ):
        monkeypatch.delenv(var, raising=False)
    route._reset_counters_for_tests()
    yield
    route._reset_counters_for_tests()


def _configure(monkeypatch, models="aivo-educore"):
    monkeypatch.setenv("AIVO_MODEL_GATEWAY_URL", "http://model-serving.svc")
    monkeypatch.setenv("AIVO_SELF_HOSTED_MODELS", models)


def test_default_is_no_behavior_change(monkeypatch):
    # Empty allowlist (the default) => the hosted cascade handles everything.
    assert route.should_try_self_hosted("aivo-educore") is False
    monkeypatch.setenv("AIVO_MODEL_GATEWAY_URL", "http://model-serving.svc")
    assert route.should_try_self_hosted("aivo-educore") is False


def test_only_allowlisted_models_are_tried(monkeypatch):
    _configure(monkeypatch, models="aivo-educore")
    assert route.should_try_self_hosted("aivo-educore") is True
    # Never guessed from a name — a model not on the list is not tried.
    assert route.should_try_self_hosted("aivo-embed") is False
    assert route.should_try_self_hosted("anthropic/claude-opus-4-7") is False


def test_kill_switch_disables_self_hosted_routing(monkeypatch):
    _configure(monkeypatch)
    monkeypatch.setenv("AIVO_SELF_HOSTED_FIRST", "off")
    assert route.should_try_self_hosted("aivo-educore") is False


class _Resp:
    def __init__(self, status_code: int, payload=None, raises=False):
        self.status_code = status_code
        self._payload = payload
        self._raises = raises

    def json(self):
        if self._raises:
            raise ValueError("not json")
        return self._payload


def _stub_post(monkeypatch, result):
    class _Client:
        def __init__(self, *a, **k):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *a):
            return False

        async def post(self, *a, **k):
            if isinstance(result, Exception):
                raise result
            return result

    monkeypatch.setattr(route.httpx, "AsyncClient", _Client)


@pytest.mark.asyncio
async def test_serves_from_the_self_hosted_plane(monkeypatch):
    _configure(monkeypatch)
    _stub_post(
        monkeypatch,
        _Resp(200, {"output": {"text": "ok"}, "deploymentId": "dep_1", "stage": "production"}),
    )
    result = await route.try_self_hosted("aivo-educore", {"input": "x"})
    assert result is not None
    assert result["deploymentId"] == "dep_1"
    assert route.routing_counters() == {
        "attempted": 1, "served": 1, "fell_back": 0, "suppressed": 0,
        "halted_skips": 0, "not_in_rollout": 0,
    }


@pytest.mark.asyncio
async def test_unavailable_envelope_falls_back_and_records_the_reason(monkeypatch, caplog):
    _configure(monkeypatch)
    _stub_post(
        monkeypatch,
        _Resp(503, {"unavailable": {"reasonCodes": ["no-active-traffic-deployment"]}}),
    )
    with caplog.at_level(logging.WARNING, logger="ai-svc.self_hosted_route"):
        result = await route.try_self_hosted("aivo-educore", {})
    assert result is None  # caller uses the hosted cascade
    assert route.routing_counters()["fell_back"] == 1
    line = next(
        json.loads(r.message)
        for r in caplog.records
        if r.message.startswith("{") and json.loads(r.message).get("event") == "self_hosted_fallback"
    )
    # The gateway's own reason is preserved, not flattened to "failed".
    assert "no-active-traffic-deployment" in line["reason"]


@pytest.mark.asyncio
async def test_transport_failure_falls_back_never_raises(monkeypatch):
    _configure(monkeypatch)
    _stub_post(monkeypatch, httpx.ConnectError("refused"))
    assert await route.try_self_hosted("aivo-educore", {}) is None
    assert route.routing_counters()["fell_back"] == 1


@pytest.mark.asyncio
async def test_error_status_and_junk_body_both_fall_back(monkeypatch):
    _configure(monkeypatch)
    # Breaker off for this test: both failure shapes must actually reach the
    # gateway; the breaker's own behavior is tested separately below.
    monkeypatch.setenv("AIVO_SELF_HOSTED_RETRY_SECONDS", "0")
    _stub_post(monkeypatch, _Resp(500, None))
    assert await route.try_self_hosted("aivo-educore", {}) is None
    _stub_post(monkeypatch, _Resp(200, None, raises=True))
    assert await route.try_self_hosted("aivo-educore", {}) is None
    assert route.routing_counters()["fell_back"] == 2
    assert route.routing_counters()["served"] == 0


@pytest.mark.asyncio
async def test_unconfigured_model_is_not_even_attempted(monkeypatch):
    _configure(monkeypatch, models="aivo-embed")
    assert await route.try_self_hosted("aivo-educore", {}) is None
    # Not a fallback — it was never a self-hosted candidate.
    assert route.routing_counters() == {
        "attempted": 0, "served": 0, "fell_back": 0, "suppressed": 0,
        "halted_skips": 0, "not_in_rollout": 0,
    }


# ── Default-first routing (AIVO engine as the default) ───────────────


def test_default_model_qualifies_without_the_allowlist(monkeypatch):
    monkeypatch.setenv("AIVO_MODEL_GATEWAY_URL", "http://model-serving.svc")
    monkeypatch.setenv("AIVO_SELF_HOSTED_DEFAULT_MODEL", "aivo-educore")
    assert route.default_self_hosted_model() == "aivo-educore"
    assert route.should_try_self_hosted("aivo-educore") is True
    # The default names ONE model; nothing else is guessed from it.
    assert route.should_try_self_hosted("aivo-embed") is False


def test_default_model_needs_a_gateway_and_respects_the_kill_switch(monkeypatch):
    monkeypatch.setenv("AIVO_SELF_HOSTED_DEFAULT_MODEL", "aivo-educore")
    # No gateway URL: no default — there is nowhere to route to.
    assert route.default_self_hosted_model() is None
    monkeypatch.setenv("AIVO_MODEL_GATEWAY_URL", "http://model-serving.svc")
    assert route.default_self_hosted_model() == "aivo-educore"
    monkeypatch.setenv("AIVO_SELF_HOSTED_FIRST", "off")
    assert route.default_self_hosted_model() is None


def test_a_hosted_id_as_default_is_ignored_not_honored(monkeypatch):
    # Honoring it would send vendor traffic through the AIVO gateway.
    monkeypatch.setenv("AIVO_MODEL_GATEWAY_URL", "http://model-serving.svc")
    monkeypatch.setenv("AIVO_SELF_HOSTED_DEFAULT_MODEL", "anthropic/claude-opus-4-7")
    assert route.default_self_hosted_model() is None


def test_is_aivo_model_recognizes_the_family():
    assert route.is_aivo_model("aivo-educore") is True
    assert route.is_aivo_model("anthropic/claude-opus-4-7") is False


# ── The circuit breaker ──────────────────────────────────────────────


@pytest.mark.asyncio
async def test_a_fallback_opens_the_breaker_and_suppression_is_counted(monkeypatch):
    _configure(monkeypatch)
    _stub_post(
        monkeypatch,
        _Resp(503, {"unavailable": {"reasonCodes": ["no-active-traffic-deployment"]}}),
    )
    assert await route.try_self_hosted("aivo-educore", {}) is None  # real attempt
    assert await route.try_self_hosted("aivo-educore", {}) is None  # suppressed
    assert await route.try_self_hosted("aivo-educore", {}) is None  # suppressed
    # One HTTP round-trip, not three — and the skips are measured, not silent.
    assert route.routing_counters() == {
        "attempted": 1, "served": 0, "fell_back": 1, "suppressed": 2,
        "halted_skips": 0, "not_in_rollout": 0,
    }


@pytest.mark.asyncio
async def test_the_breaker_is_per_model(monkeypatch):
    _configure(monkeypatch, models="aivo-educore,aivo-embed")
    _stub_post(monkeypatch, httpx.ConnectError("refused"))
    assert await route.try_self_hosted("aivo-educore", {}) is None
    # educore's breaker is open; embed has its own and is still attempted.
    _stub_post(
        monkeypatch,
        _Resp(200, {"output": {"text": "ok"}, "deploymentId": "dep_9", "stage": "production"}),
    )
    result = await route.try_self_hosted("aivo-embed", {})
    assert result is not None and result["deploymentId"] == "dep_9"
    assert route.routing_counters()["suppressed"] == 0


@pytest.mark.asyncio
async def test_the_breaker_reopens_after_its_window(monkeypatch):
    _configure(monkeypatch)
    _stub_post(monkeypatch, _Resp(500, None))
    assert await route.try_self_hosted("aivo-educore", {}) is None
    assert await route.try_self_hosted("aivo-educore", {}) is None  # suppressed

    # The window elapses: the next call is a REAL attempt again, and a live
    # deployment is served the moment it exists — no restart, no flag flip.
    now = route.time.monotonic()
    monkeypatch.setattr(route.time, "monotonic", lambda: now + 31.0)
    _stub_post(
        monkeypatch,
        _Resp(200, {"output": {"text": "ok"}, "deploymentId": "dep_2", "stage": "production"}),
    )
    result = await route.try_self_hosted("aivo-educore", {})
    assert result is not None
    counters = route.routing_counters()
    assert counters["attempted"] == 2 and counters["served"] == 1


@pytest.mark.asyncio
async def test_retry_seconds_zero_disables_the_back_off(monkeypatch):
    _configure(monkeypatch)
    monkeypatch.setenv("AIVO_SELF_HOSTED_RETRY_SECONDS", "0")
    _stub_post(monkeypatch, _Resp(500, None))
    assert await route.try_self_hosted("aivo-educore", {}) is None
    assert await route.try_self_hosted("aivo-educore", {}) is None
    assert route.routing_counters()["attempted"] == 2
    assert route.routing_counters()["suppressed"] == 0


# ── EP-31: rollout-cohort forwarding + recorded fallback reasons ─────


def _stub_capturing_post(monkeypatch, result, captured):
    """Like _stub_post, but records the url/json/headers of every POST."""

    class _Client:
        def __init__(self, *a, **k):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *a):
            return False

        async def post(self, url, json=None, headers=None):
            captured.append({"url": url, "json": json, "headers": headers or {}})
            if isinstance(result, Exception):
                raise result
            return result

    monkeypatch.setattr(route.httpx, "AsyncClient", _Client)


@pytest.mark.asyncio
async def test_rollout_key_header_is_the_tenant_hash_cohort_key(monkeypatch):
    _configure(monkeypatch)
    captured: list[dict] = []
    _stub_capturing_post(
        monkeypatch,
        _Resp(200, {"output": {"text": "ok"}, "deploymentId": "dep_1", "stage": "production"}),
        captured,
    )
    result = await route.try_self_hosted(
        "aivo-educore", {"input": "x"}, tenant_id="district-42"
    )
    assert result is not None
    key = captured[0]["headers"]["x-aivo-rollout-key"]
    # The SAME deterministic tenant hash the rollout admission uses — not a
    # second derivation, and never a raw tenant or learner id.
    assert key == route.rollout_cohort_key("aivo-educore", "district-42")
    assert len(key) == 64 and set(key) <= set("0123456789abcdef")
    assert "district-42" not in key
    # cohort_bucket derives from this exact digest, so the gateway's canary
    # split acts on the identical cohort assignment.
    assert int(key[:16], 16) % 100 == route.cohort_bucket("aivo-educore", "district-42")


@pytest.mark.asyncio
async def test_no_tenant_context_sends_no_rollout_key(monkeypatch):
    _configure(monkeypatch)
    captured: list[dict] = []
    _stub_capturing_post(
        monkeypatch,
        _Resp(200, {"output": "ok", "deploymentId": "dep_1", "stage": "canary"}),
        captured,
    )
    assert await route.try_self_hosted("aivo-educore", {}) is not None
    # No tenant context: nothing to hash, so no header — never a fabricated key.
    assert "x-aivo-rollout-key" not in captured[0]["headers"]


@pytest.mark.asyncio
async def test_fallback_reason_is_recorded_for_the_receipt_and_cleared_on_serve(monkeypatch):
    _configure(monkeypatch)
    monkeypatch.setenv("AIVO_SELF_HOSTED_RETRY_SECONDS", "0")
    assert route.last_fallback_reason("aivo-educore") is None  # absent is absent
    _stub_post(
        monkeypatch,
        _Resp(503, {"unavailable": {"reasonCodes": ["no-active-traffic-deployment"]}}),
    )
    assert await route.try_self_hosted("aivo-educore", {}) is None
    reason = route.last_fallback_reason("aivo-educore")
    # The receipt gets the gateway's own reason, not a flattened "failed".
    assert reason is not None and "no-active-traffic-deployment" in reason
    # A later successful serve clears it — a stale reason must not be
    # attached to a request that was actually served.
    _stub_post(
        monkeypatch,
        _Resp(200, {"output": "ok", "deploymentId": "dep_2", "stage": "production"}),
    )
    assert await route.try_self_hosted("aivo-educore", {}) is not None
    assert route.last_fallback_reason("aivo-educore") is None
