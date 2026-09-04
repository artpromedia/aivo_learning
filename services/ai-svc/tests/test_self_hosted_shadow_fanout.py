"""CC-35 — the asynchronous shadow fan-out hook in ai-svc.

Default OFF; consent + purpose gate before anything is sent; the tenant
boundary is an HMAC under a server-side secret (never the raw id); the
gateway's receipt is returned with any content-shaped field dropped; a
gateway problem is a counted non-event, never a learner-visible failure.
"""

from __future__ import annotations

import asyncio
import json

import httpx
import pytest

from ai_svc.services import self_hosted_route as route


@pytest.fixture(autouse=True)
def _clean(monkeypatch):
    for var in (
        "AIVO_SHADOW_FANOUT",
        "AIVO_SHADOW_FANOUT_MODELS",
        "AIVO_SHADOW_TENANT_HASH_SECRET",
        "AIVO_MODEL_GATEWAY_URL",
        "INTERNAL_SERVICE_TOKEN",
        "AIVO_WORKLOAD_TOKEN_FILE",
        "AIVO_ENV",
    ):
        monkeypatch.delenv(var, raising=False)
    route._reset_counters_for_tests()
    yield
    route._reset_counters_for_tests()


def _enable(monkeypatch):
    monkeypatch.setenv("AIVO_SHADOW_FANOUT", "on")
    monkeypatch.setenv("AIVO_SHADOW_FANOUT_MODELS", "aivo-educore")
    monkeypatch.setenv("AIVO_SHADOW_TENANT_HASH_SECRET", "server-side-secret")
    monkeypatch.setenv("AIVO_MODEL_GATEWAY_URL", "http://model-serving.svc")
    monkeypatch.setenv("INTERNAL_SERVICE_TOKEN", "test-token")


def _context(**over):
    kwargs = {
        "tenant_id": "tenant-acme",
        "request_id": "req-1",
        "consent_model_evaluation": True,
        "purpose": "model-evaluation",
        "serving_source": "hosted-fallback",
        "served_via_fallback": True,
        "serving_attribution": {"provider": "provider-x", "modelVersion": "m-1", "prompt": "never"},
        "tutor": "nova",
        "slice_label": "grade-3-5",
    }
    kwargs.update(over)
    return route.shadow_context(**kwargs)


class _Resp:
    def __init__(self, status_code, payload=None, raises=False):
        self.status_code = status_code
        self._payload = payload
        self._raises = raises

    def json(self):
        if self._raises:
            raise ValueError("not json")
        return self._payload


def _stub_post(monkeypatch, result, calls):
    class _Client:
        def __init__(self, *a, **k):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *a):
            return False

        async def post(self, url, json=None, headers=None):
            calls.append({"url": url, "json": json, "headers": headers})
            if isinstance(result, Exception):
                raise result
            return result

    monkeypatch.setattr(route.httpx, "AsyncClient", _Client)


def test_default_is_off_and_nothing_is_sent(monkeypatch):
    calls: list = []
    _stub_post(monkeypatch, _Resp(200, {"outcome": "recorded"}), calls)
    assert (
        asyncio.run(route.fan_out_shadow("aivo-educore", {"prompt": "p"}, "served", _context()))
        is None
    )
    assert calls == []
    assert route.shadow_fanout_counters()["skipped_disabled"] == 1


def test_context_requires_consent_purpose_and_the_hash_secret(monkeypatch):
    monkeypatch.setenv("AIVO_SHADOW_TENANT_HASH_SECRET", "server-side-secret")
    assert _context(consent_model_evaluation=False) is None
    assert _context(purpose="tutor_turn") is None
    assert route.shadow_fanout_counters()["skipped_no_consent"] == 2
    monkeypatch.delenv("AIVO_SHADOW_TENANT_HASH_SECRET")
    assert _context() is None
    assert route.shadow_fanout_counters()["skipped_no_secret"] == 1


def test_context_is_minimized_and_the_tenant_is_hashed(monkeypatch):
    monkeypatch.setenv("AIVO_SHADOW_TENANT_HASH_SECRET", "server-side-secret")
    context = _context()
    assert context is not None
    assert context["tenantBoundaryHash"] != "tenant-acme"
    assert len(context["tenantBoundaryHash"]) == 64
    assert "tenant-acme" not in json.dumps(context)
    assert context["servingAttribution"] == {"provider": "provider-x", "modelVersion": "m-1"}
    assert context["purpose"] == "model-evaluation" and context["consent"] == {
        "modelEvaluation": True
    }
    # Deterministic per tenant under one secret, different across secrets.
    assert route.shadow_tenant_boundary_hash("tenant-acme") == context["tenantBoundaryHash"]
    monkeypatch.setenv("AIVO_SHADOW_TENANT_HASH_SECRET", "another")
    assert route.shadow_tenant_boundary_hash("tenant-acme") != context["tenantBoundaryHash"]


def test_fan_out_posts_to_the_gateway_and_returns_a_content_free_receipt(monkeypatch):
    _enable(monkeypatch)
    calls: list = []
    _stub_post(
        monkeypatch,
        _Resp(
            200,
            {
                "outcome": "recorded",
                "campaignId": "c-1",
                "status": "running",
                "output": "LEAK",
                "text": "LEAK",
            },
        ),
        calls,
    )
    receipt = asyncio.run(
        route.fan_out_shadow("aivo-educore", {"prompt": "p"}, "served text", _context())
    )
    assert receipt == {"outcome": "recorded", "campaignId": "c-1", "status": "running"}
    assert (
        calls[0]["url"]
        == "http://model-serving.svc/api/model-serving/v1/aivo-educore/shadow-compare"
    )
    assert calls[0]["json"]["servedOutput"] == "served text"
    assert calls[0]["json"]["request"] == {"prompt": "p"}
    assert calls[0]["headers"] == {"x-service-token": "test-token"}
    counters = route.shadow_fanout_counters()
    assert counters["attempted"] == 1 and counters["recorded"] == 1


def test_refusals_and_failures_are_counted_never_raised(monkeypatch):
    _enable(monkeypatch)
    calls: list = []
    _stub_post(monkeypatch, _Resp(200, {"outcome": "refused", "refusal": "consent-missing"}), calls)
    receipt = asyncio.run(route.fan_out_shadow("aivo-educore", {"prompt": "p"}, "s", _context()))
    assert receipt is not None and receipt["outcome"] == "refused"
    _stub_post(monkeypatch, _Resp(503, {"unavailable": {}}), calls)
    assert (
        asyncio.run(route.fan_out_shadow("aivo-educore", {"prompt": "p"}, "s", _context())) is None
    )
    _stub_post(monkeypatch, httpx.ConnectError("boom"), calls)
    assert (
        asyncio.run(route.fan_out_shadow("aivo-educore", {"prompt": "p"}, "s", _context())) is None
    )
    _stub_post(monkeypatch, _Resp(200, raises=True), calls)
    assert (
        asyncio.run(route.fan_out_shadow("aivo-educore", {"prompt": "p"}, "s", _context())) is None
    )
    counters = route.shadow_fanout_counters()
    assert counters == {**counters, "attempted": 4, "refused": 1, "failed": 3}


def test_only_allowlisted_models_and_never_a_static_secret_in_production(monkeypatch):
    _enable(monkeypatch)
    calls: list = []
    _stub_post(monkeypatch, _Resp(200, {"outcome": "recorded"}), calls)
    assert asyncio.run(route.fan_out_shadow("aivo-embed", {"prompt": "p"}, "s", _context())) is None
    assert calls == []
    monkeypatch.setenv("AIVO_ENV", "production")
    assert (
        asyncio.run(route.fan_out_shadow("aivo-educore", {"prompt": "p"}, "s", _context())) is None
    )
    assert calls == []
    assert route.shadow_fanout_counters()["failed"] == 1
