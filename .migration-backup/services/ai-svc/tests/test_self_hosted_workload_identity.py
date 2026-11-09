"""CC-05 — ai-svc attaches a projected workload assertion to gateway calls.

The client side of the model-serving workload-identity migration: a
projected service-account token (audience `model-serving:invoke`) mounted
at `AIVO_WORKLOAD_TOKEN_FILE` is sent as `Authorization: Bearer`; the legacy
static token is a non-production fallback only; production without a
workload token never sends a static secret; bearer material never reaches
the logs; and AIVO model ids still never reach a vendor SDK.
"""

import json
import logging

import pytest

from ai_svc.services import self_hosted_route as route

TOKEN_V1 = "eyJhbGciOiJSUzI1NiIsImtpZCI6ImsxIn0.eyJzdWIiOiJzeXN0ZW06c2VydmljZWFjY291bnQ6YWl2by1wcm9kOmFpLXN2YyJ9.c2lnbmF0dXJlLXYx"
TOKEN_V2 = "eyJhbGciOiJSUzI1NiIsImtpZCI6ImsyIn0.eyJzdWIiOiJzeXN0ZW06c2VydmljZWFjY291bnQ6YWl2by1wcm9kOmFpLXN2YyJ9.c2lnbmF0dXJlLXYy"
STATIC = "static-service-secret"


@pytest.fixture(autouse=True)
def _clean_env(monkeypatch):
    for var in (
        "AIVO_SELF_HOSTED_FIRST",
        "AIVO_SELF_HOSTED_MODELS",
        "AIVO_SELF_HOSTED_RETRY_SECONDS",
        "AIVO_MODEL_GATEWAY_URL",
        "INTERNAL_SERVICE_TOKEN",
        "AIVO_WORKLOAD_TOKEN_FILE",
        "AIVO_ENV",
        "APP_ENV",
        "ENVIRONMENT",
        "NODE_ENV",
        "DEPLOY_ENV",
    ):
        monkeypatch.delenv(var, raising=False)
    monkeypatch.setenv("AIVO_MODEL_GATEWAY_URL", "http://model-serving.svc")
    monkeypatch.setenv("AIVO_SELF_HOSTED_MODELS", "aivo-educore")
    monkeypatch.setenv("AIVO_SELF_HOSTED_RETRY_SECONDS", "0")
    route._reset_counters_for_tests()
    yield
    route._reset_counters_for_tests()


class _Resp:
    def __init__(self, status_code, payload=None):
        self.status_code = status_code
        self._payload = payload

    def json(self):
        return self._payload


def _capture_post(monkeypatch):
    """Stub httpx.AsyncClient; records every call's kwargs."""
    calls: list[dict] = []

    class _Client:
        def __init__(self, *a, **k):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *a):
            return False

        async def post(self, url, **kwargs):
            calls.append({"url": url, **kwargs})
            return _Resp(
                200, {"output": {"text": "ok"}, "deploymentId": "dep_1", "stage": "production"}
            )

    monkeypatch.setattr(route.httpx, "AsyncClient", _Client)
    return calls


def _token_file(tmp_path, content):
    path = tmp_path / "token"
    path.write_text(content, encoding="utf-8")
    return path


@pytest.mark.asyncio
async def test_projected_token_is_sent_as_bearer_and_static_token_is_not(monkeypatch, tmp_path):
    monkeypatch.setenv("AIVO_WORKLOAD_TOKEN_FILE", str(_token_file(tmp_path, TOKEN_V1 + "\n")))
    monkeypatch.setenv("INTERNAL_SERVICE_TOKEN", STATIC)  # present but must NOT be used
    calls = _capture_post(monkeypatch)
    assert await route.try_self_hosted("aivo-educore", {"input": "x"}) is not None
    assert calls[0]["headers"] == {"authorization": f"Bearer {TOKEN_V1}"}
    assert "x-service-token" not in calls[0]["headers"]


@pytest.mark.asyncio
async def test_token_file_is_reread_per_call_so_rotation_needs_no_restart(monkeypatch, tmp_path):
    path = _token_file(tmp_path, TOKEN_V1)
    monkeypatch.setenv("AIVO_WORKLOAD_TOKEN_FILE", str(path))
    calls = _capture_post(monkeypatch)
    await route.try_self_hosted("aivo-educore", {})
    path.write_text(TOKEN_V2, encoding="utf-8")  # the kubelet rotated the projected token
    await route.try_self_hosted("aivo-educore", {})
    assert [c["headers"]["authorization"] for c in calls] == [
        f"Bearer {TOKEN_V1}",
        f"Bearer {TOKEN_V2}",
    ]


@pytest.mark.asyncio
async def test_static_token_is_the_non_production_fallback_only(monkeypatch):
    monkeypatch.setenv("INTERNAL_SERVICE_TOKEN", STATIC)
    calls = _capture_post(monkeypatch)
    assert await route.try_self_hosted("aivo-educore", {}) is not None
    assert calls[0]["headers"] == {"x-service-token": STATIC}


@pytest.mark.asyncio
@pytest.mark.parametrize("key", ["AIVO_ENV", "APP_ENV", "ENVIRONMENT", "NODE_ENV", "DEPLOY_ENV"])
async def test_production_without_a_workload_token_never_sends_a_static_secret(
    monkeypatch, caplog, key
):
    monkeypatch.setenv(key, "production")
    monkeypatch.setenv("INTERNAL_SERVICE_TOKEN", STATIC)
    calls = _capture_post(monkeypatch)
    with caplog.at_level(logging.WARNING, logger="ai-svc.self_hosted_route"):
        assert await route.try_self_hosted("aivo-educore", {"input": "x"}) is None
    assert calls == []  # no request left the process
    counters = route.routing_counters()
    assert counters["attempted"] == 1 and counters["fell_back"] == 1 and counters["served"] == 0
    line = next(json.loads(r.message) for r in caplog.records if r.message.startswith("{"))
    assert (
        line["event"] == "self_hosted_fallback" and line["reason"] == "workload-token-unavailable"
    )
    assert STATIC not in "\n".join(r.message for r in caplog.records)


@pytest.mark.asyncio
async def test_production_with_a_workload_token_calls_the_gateway(monkeypatch, tmp_path):
    monkeypatch.setenv("AIVO_ENV", "production")
    monkeypatch.setenv("AIVO_WORKLOAD_TOKEN_FILE", str(_token_file(tmp_path, TOKEN_V1)))
    calls = _capture_post(monkeypatch)
    assert await route.try_self_hosted("aivo-educore", {}) is not None
    assert calls[0]["headers"] == {"authorization": f"Bearer {TOKEN_V1}"}


@pytest.mark.asyncio
async def test_unreadable_or_empty_token_file_is_treated_as_absent(monkeypatch, tmp_path):
    monkeypatch.setenv("AIVO_WORKLOAD_TOKEN_FILE", str(tmp_path / "missing"))
    monkeypatch.setenv("INTERNAL_SERVICE_TOKEN", STATIC)
    calls = _capture_post(monkeypatch)
    await route.try_self_hosted("aivo-educore", {})
    assert calls[0]["headers"] == {"x-service-token": STATIC}  # non-production fallback
    monkeypatch.setenv("AIVO_WORKLOAD_TOKEN_FILE", str(_token_file(tmp_path, "   \n")))
    monkeypatch.setenv("AIVO_ENV", "production")
    assert (
        await route.try_self_hosted("aivo-educore", {}) is None
    )  # production: blocked, not static
    assert len(calls) == 1


def test_gateway_auth_headers_contract(monkeypatch, tmp_path):
    assert route.gateway_auth_headers() == (
        {},
        None,
    )  # nothing configured: legacy no-token behavior
    monkeypatch.setenv("INTERNAL_SERVICE_TOKEN", STATIC)
    assert route.gateway_auth_headers() == ({"x-service-token": STATIC}, None)
    monkeypatch.setenv("AIVO_ENV", "prod")
    assert route.gateway_auth_headers() == ({}, "workload-token-unavailable")
    monkeypatch.setenv("AIVO_WORKLOAD_TOKEN_FILE", str(_token_file(tmp_path, TOKEN_V1)))
    assert route.gateway_auth_headers() == ({"authorization": f"Bearer {TOKEN_V1}"}, None)


@pytest.mark.asyncio
async def test_bearer_material_never_reaches_the_logs(monkeypatch, tmp_path, caplog):
    monkeypatch.setenv("AIVO_WORKLOAD_TOKEN_FILE", str(_token_file(tmp_path, TOKEN_V1)))
    _capture_post(monkeypatch)
    with caplog.at_level(logging.DEBUG):
        await route.try_self_hosted("aivo-educore", {"input": "x"})
    text = "\n".join(r.message for r in caplog.records)
    assert "self_hosted_served" in text
    assert TOKEN_V1 not in text and TOKEN_V1.split(".")[2] not in text


@pytest.mark.asyncio
async def test_aivo_model_ids_still_never_reach_a_vendor_sdk(monkeypatch):
    """A blocked self-hosted call for an AIVO id is a fallback the hosted loop
    skips (`is_aivo_model`) — the id is never retried against a provider."""
    monkeypatch.setenv("AIVO_ENV", "production")  # no workload token → blocked
    calls = _capture_post(monkeypatch)
    assert await route.try_self_hosted("aivo-educore", {}) is None
    assert calls == []
    assert route.is_aivo_model("aivo-educore") is True
    assert route.is_aivo_model("anthropic/claude-opus-4-7") is False
