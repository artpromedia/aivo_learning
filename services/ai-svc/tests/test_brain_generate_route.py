"""CC-06 — governed Brain generation route (`POST /api/ai/brain/generate`).

The web Brain's ONLY generation door. These tests pin the contract the web
client (apps/web/src/server/brain/aiSvcClient.ts) relies on:

  * internal auth (401), tenant authorization (403 tenant-scope-violation),
    schema version + request-id agreement (422), AIVO-family-only model
    preference (422);
  * central routing: self-hosted success and hosted fallback are BOTH
    reflected in a provider-neutral attribution (route, model family,
    version hash, fallback class/hash) that never carries a vendor model
    id, deployment id, endpoint, or error message;
  * budget refusal (429 quota-exhausted, retryable=false), timeout (504),
    total failure (503) — all as ApiErrorEnvelope bodies;
  * a served gateway result WITHOUT a receipt id is refused (503), never
    served — "every generation has a central routing receipt" is enforced
    at this boundary;
  * attribution hashes are KEYED (HMAC under a server-side key) so the
    vendor model ids / error classes behind them cannot be recovered by
    dictionary from the learner-facing decision trace; a hosted answer
    carries no version hash at all; with no key configured the hashes are
    omitted, never emitted unkeyed;
  * prompt/context text is hashed, never logged or audited;
  * the receipt registry underneath the attribution.

The gateway is faked at the route's lazy seam so no provider library or
network is needed.
"""

from __future__ import annotations

import asyncio
import json
import logging

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

import ai_svc.routes.brain_generate as bg
from ai_svc.error_envelopes import install_error_envelope_handlers
from ai_svc.services import routing_receipts
from ai_svc.services.budget_caps import BudgetExceeded
from ai_svc.services.gateway_error import gateway_error_reason
from ai_svc.services.routing_receipts import (
    KEYED_HASH_PREFIX,
    build_brain_attribution,
    emit_routing_receipt,
    keyed_hash,
    lookup_receipt,
    model_family_for,
    receipt_hash_key,
    route_summary,
    sha256_hex,
)

DEV_TOKEN = "dev-tutor-svc-internal"
TENANT = "tenant-demo"
SECRET_CONTEXT = "LEARNER CONTEXT — accommodations: extended time; IEP goal: decoding"
PERSONA = "You are Nova, a warm math tutor."
PROMPT = "The learner just asked: what is a quarter?"


def _app() -> FastAPI:
    app = FastAPI()
    install_error_envelope_handlers(app)
    app.include_router(bg.router)
    return app


def _client(token: str | None = DEV_TOKEN) -> TestClient:
    headers = {"X-Internal-Auth": token} if token else {}
    return TestClient(_app(), headers=headers)


def _body(**over):
    body = {
        "schema_version": bg.SCHEMA_VERSION,
        "request_id": "req-0001",
        "purpose": "tutor_turn",
        "surface": "web-brain",
        "tenant_id": TENANT,
        "learner_id": "liam",
        "system": PERSONA,
        "prompt": PROMPT,
        "governed_context": SECRET_CONTEXT,
        "max_tokens": 80,
        "timeout_ms": 5000,
    }
    body.update(over)
    return body


def _headers(tenant: str | None = TENANT, request_id: str | None = None):
    h = {}
    if tenant is not None:
        h["X-Tenant-Id"] = tenant
    if request_id is not None:
        h["X-Request-Id"] = request_id
    return h


@pytest.fixture(autouse=True)
def _isolate(monkeypatch):
    monkeypatch.delenv("DATABASE_URL", raising=False)
    routing_receipts._reset_engine_for_tests()
    audits: list[dict] = []

    async def fake_audit(**kwargs):
        audits.append(kwargs)

    monkeypatch.setattr(bg, "emit_ai_audit", fake_audit)
    yield audits
    routing_receipts._reset_engine_for_tests()


def _served_result(*, self_hosted: bool, route: list[dict], model: str, **extra):
    """Build a gateway result the way llm_gateway does: the receipt is
    emitted (hashes only) and its id rides on the result."""
    receipt_id = emit_routing_receipt(
        tenant_id=TENANT,
        requested_model=extra.pop("requested_model", None),
        served_model=model,
        route=route,
        system_prompt=f"{SECRET_CONTEXT}\n\n{PERSONA}",
        response_content=extra.get("content", "A quarter is one of four equal parts."),
        prompt_tokens=extra.get("prompt_tokens", 0),
        completion_tokens=extra.get("completion_tokens", 0),
        cost_cents=extra.get("cost_cents", 0),
        cache_hit=extra.get("cache_hit", False),
        prompt_version="web-brain/v1",
    )
    result = {
        "content": "A quarter is one of four equal parts.",
        "model": model,
        "prompt_tokens": 0,
        "completion_tokens": 0,
        "total_tokens": 0,
        "cost_cents": 0,
        "cache_hit": False,
        "cache_read_tokens": 0,
        "receipt_id": receipt_id,
    }
    if self_hosted:
        result.update(
            {
                "self_hosted": True,
                "deployment_id": "dep_secret_123",
                "artifact_digest": "sha256:" + "ab" * 32,
                "serving_stage": "canary",
            }
        )
    result.update(extra)
    return result


def _fake_gateway(
    monkeypatch, result=None, *, raises: BaseException | None = None, delay: float = 0
):
    calls: list[dict] = []

    async def fake(**kwargs):
        calls.append(kwargs)
        if delay:
            await asyncio.sleep(delay)
        if raises is not None:
            raise raises
        return result

    monkeypatch.setattr(bg, "_generate_completion", fake)
    return calls


# ── auth + authorization ────────────────────────────────────────────────


def test_rejects_missing_internal_token():
    res = _client(token=None).post("/api/ai/brain/generate", json=_body(), headers=_headers())
    assert res.status_code == 401


def test_rejects_wrong_internal_token():
    res = _client(token="nope").post("/api/ai/brain/generate", json=_body(), headers=_headers())
    assert res.status_code == 401


def test_tenant_header_must_match_body(monkeypatch):
    calls = _fake_gateway(
        monkeypatch, _served_result(self_hosted=True, route=[], model="aivo-educore")
    )
    res = _client().post(
        "/api/ai/brain/generate",
        json=_body(tenant_id=TENANT),
        headers=_headers(tenant="tenant-other"),
    )
    assert res.status_code == 403
    assert res.json()["error"]["code"] == "tenant-scope-violation"
    assert res.json()["error"]["retryable"] is False
    assert calls == []  # refused BEFORE any gateway call


def test_missing_tenant_header_is_refused_not_defaulted(monkeypatch):
    calls = _fake_gateway(
        monkeypatch, _served_result(self_hosted=True, route=[], model="aivo-educore")
    )
    res = _client().post("/api/ai/brain/generate", json=_body(), headers=_headers(tenant=None))
    assert res.status_code == 403
    assert res.json()["error"]["code"] == "tenant-scope-violation"
    assert calls == []


def test_schema_version_mismatch_is_refused(monkeypatch):
    calls = _fake_gateway(
        monkeypatch, _served_result(self_hosted=True, route=[], model="aivo-educore")
    )
    res = _client().post(
        "/api/ai/brain/generate",
        json=_body(schema_version="aivo.brain-generate.v0"),
        headers=_headers(),
    )
    assert res.status_code == 422
    body = res.json()["error"]
    assert body["code"] == "validation-failed"
    assert body["details"]["expected"] == bg.SCHEMA_VERSION
    assert calls == []


def test_request_id_header_must_agree_with_body(monkeypatch):
    calls = _fake_gateway(
        monkeypatch, _served_result(self_hosted=True, route=[], model="aivo-educore")
    )
    res = _client().post(
        "/api/ai/brain/generate",
        json=_body(request_id="req-a"),
        headers=_headers(request_id="req-b"),
    )
    assert res.status_code == 422
    assert calls == []


def test_unknown_purpose_and_surface_are_refused(monkeypatch):
    calls = _fake_gateway(
        monkeypatch, _served_result(self_hosted=True, route=[], model="aivo-educore")
    )
    for bad in ({"purpose": "marketing_copy"}, {"surface": "mobile-direct"}):
        res = _client().post("/api/ai/brain/generate", json=_body(**bad), headers=_headers())
        assert res.status_code == 422
    assert calls == []


def test_hosted_model_family_is_not_a_caller_decision(monkeypatch):
    """AIVO ids may be preferred; a vendor model may never be named by the
    caller — hosted fallback is a central routing decision."""
    calls = _fake_gateway(
        monkeypatch, _served_result(self_hosted=True, route=[], model="aivo-educore")
    )
    for vendor in ("anthropic/claude-opus-4-8", "gpt-5.5", "claude-haiku-4-5"):
        res = _client().post(
            "/api/ai/brain/generate", json=_body(model_family=vendor), headers=_headers()
        )
        assert res.status_code == 422, vendor
        assert res.json()["error"]["code"] == "validation-failed"
    assert calls == []


# ── central routing + attribution ───────────────────────────────────────


def test_self_hosted_success_carries_a_neutral_attribution(monkeypatch, _isolate, caplog):
    result = _served_result(
        self_hosted=True,
        route=[{"model": "aivo-educore", "outcome": "served_self_hosted"}],
        model="aivo-educore",
        requested_model="aivo-educore",
    )
    calls = _fake_gateway(monkeypatch, result)
    with caplog.at_level(logging.INFO):
        res = _client().post(
            "/api/ai/brain/generate",
            json=_body(model_family="aivo-educore"),
            headers=_headers(request_id="req-0001"),
        )
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["schema_version"] == bg.SCHEMA_VERSION
    assert body["request_id"] == "req-0001"
    assert body["text"] == "A quarter is one of four equal parts."
    att = body["attribution"]
    assert att["receipt_id"] == result["receipt_id"]
    assert att["route"] == "self-hosted"
    assert att["model_family"] == "aivo-educore"
    assert att["model_version_hash"].startswith(KEYED_HASH_PREFIX)
    assert att["fallback_class"] == "none"
    assert att["fallback_reason_hash"] is None
    assert att["serving_stage"] == "canary"
    assert att["prompt_version"] == "web-brain/v1"
    # Provider internals never leave the service.
    dumped = json.dumps(body)
    assert "dep_secret_123" not in dumped
    assert "ab" * 32 not in dumped
    # The gateway received the governed context FIRST, persona after, prompt
    # as the user message, the tenant, and the AIVO family preference.
    (call,) = calls
    assert call["system_prompt"] == f"{SECRET_CONTEXT}\n\n{PERSONA}"
    assert call["user_prompt"] == PROMPT
    assert call["tenant_id"] == TENANT
    assert call["preferred_model"] == "aivo-educore"
    assert call["max_tokens"] == 80
    # Prompt/context text is never logged; only hashes.
    assert SECRET_CONTEXT not in caplog.text
    assert PERSONA not in caplog.text
    # Audit trail names the route/family/receipt, never the text.
    (audit,) = _isolate
    assert audit["event_type"] == "AI_BRAIN_GENERATED"
    assert audit["tenant_id"] == TENANT
    assert audit["details"]["route"] == "self-hosted"
    assert audit["details"]["modelFamily"] == "aivo-educore"
    assert SECRET_CONTEXT not in json.dumps(audit)
    assert PROMPT not in json.dumps(audit)


def test_hosted_fallback_is_a_central_decision_reflected_in_the_receipt(monkeypatch):
    route = [
        {"model": "aivo-educore", "outcome": "self_hosted_fell_back"},
        {"model": "anthropic/claude-opus-5", "outcome": "error", "error": "APIConnectionError"},
        {"model": "anthropic/claude-opus-4-8", "outcome": "served"},
    ]
    result = _served_result(
        self_hosted=False,
        route=route,
        model="anthropic/claude-opus-4-8",
        requested_model="aivo-educore",
        prompt_tokens=120,
        completion_tokens=30,
        cost_cents=3,
        cache_hit=True,
    )
    _fake_gateway(monkeypatch, result)
    res = _client().post(
        "/api/ai/brain/generate", json=_body(model_family="aivo-educore"), headers=_headers()
    )
    assert res.status_code == 200, res.text
    body = res.json()
    att = body["attribution"]
    assert att["route"] == "hosted-fallback"
    assert att["model_family"] == "hosted"  # opaque — never the vendor id
    assert att["fallback_class"] == "self_hosted_unavailable"
    expected_events = (
        "aivo-educore:self_hosted_fell_back|anthropic/claude-opus-5:error:APIConnectionError"
    )
    # Keyed: an operator with the receipt key can match the chain; a reader
    # of the trace cannot recover it by hashing the (small) candidate set.
    assert att["fallback_reason_hash"] == keyed_hash(expected_events)
    assert att["fallback_reason_hash"] != "sha256:" + sha256_hex(expected_events)
    assert sha256_hex(expected_events) not in att["fallback_reason_hash"]
    # A hosted answer carries NO version hash: its only material would be a
    # vendor model id, and the web must never hold even a digest of it.
    assert att["model_version_hash"] is None
    assert att["attempts"] == 3
    assert att["cache_hit"] is True
    assert att["serving_stage"] is None
    assert body["usage"] == {"prompt_tokens": 120, "completion_tokens": 30, "cost_cents": 3}
    dumped = json.dumps(body)
    for leak in ("anthropic", "claude", "APIConnectionError", "opus"):
        assert leak not in dumped, leak


def test_receipt_registry_miss_is_honest_unknown(monkeypatch):
    """A result whose receipt this replica does not know is attributed as
    hosted-fallback/unknown — never invented as a self-hosted serve."""
    _fake_gateway(
        monkeypatch,
        {
            "content": "hi",
            "model": "anthropic/claude-haiku-4-5",
            "receipt_id": "00000000-0000-0000-0000-000000000000",
            "cost_cents": 1,
        },
    )
    res = _client().post("/api/ai/brain/generate", json=_body(), headers=_headers())
    assert res.status_code == 200
    att = res.json()["attribution"]
    assert att["route"] == "hosted-fallback"
    assert att["model_family"] == "hosted"
    assert att["fallback_class"] == "unknown"
    assert att["fallback_reason_hash"] is None
    assert att["attempts"] == 0


def test_empty_completion_is_returned_honestly_with_its_receipt(monkeypatch):
    result = _served_result(
        self_hosted=True,
        route=[{"model": "aivo-educore", "outcome": "served_self_hosted"}],
        model="aivo-educore",
        content="   ",
    )
    _fake_gateway(monkeypatch, result)
    res = _client().post("/api/ai/brain/generate", json=_body(), headers=_headers())
    assert res.status_code == 200
    assert res.json()["text"] == ""
    assert res.json()["attribution"]["receipt_id"] == result["receipt_id"]


# ── refusal / failure envelopes ─────────────────────────────────────────


def test_budget_refusal_is_a_non_retryable_quota_envelope(monkeypatch):
    calls = _fake_gateway(monkeypatch, raises=BudgetExceeded(TENANT, 8_100, 8_000))
    res = _client().post("/api/ai/brain/generate", json=_body(), headers=_headers())
    assert res.status_code == 429
    err = res.json()["error"]
    assert err["code"] == "quota-exhausted"
    assert err["retryable"] is False
    assert err["details"] == {"tenantId": TENANT, "spendCents": 8_100, "capCents": 8_000}
    assert len(calls) == 1  # one attempt, no retry storm server-side either


def test_timeout_is_a_504_envelope_never_a_hang(monkeypatch):
    late = _served_result(
        self_hosted=True,
        route=[{"model": "aivo-educore", "outcome": "served_self_hosted"}],
        model="aivo-educore",
        content="late",
    )
    _fake_gateway(monkeypatch, late, delay=0.5)
    res = _client().post("/api/ai/brain/generate", json=_body(timeout_ms=1000), headers=_headers())
    # timeout_ms is clamped to the 1 s floor; the fake answers in 0.5 s so
    # this proves the clamp, then a genuinely late gateway proves the 504.
    assert res.status_code == 200
    monkeypatch.setattr(bg, "MIN_TIMEOUT_MS", 50)
    _fake_gateway(monkeypatch, late, delay=0.5)
    res = _client().post("/api/ai/brain/generate", json=_body(timeout_ms=50), headers=_headers())
    assert res.status_code == 504
    err = res.json()["error"]
    assert err["code"] == "dependency-unavailable"
    assert err["retryable"] is True
    assert err["details"]["timeout_ms"] == 50


def test_total_failure_is_a_503_envelope_without_provider_internals(monkeypatch, caplog):
    boom = RuntimeError(
        "All models failed. Last error: AuthenticationError sk-abcdefghijklmnop anthropic"
    )
    _fake_gateway(monkeypatch, raises=boom)
    with caplog.at_level(logging.ERROR, logger="ai-svc.brain_generate"):
        res = _client().post("/api/ai/brain/generate", json=_body(), headers=_headers())
    assert res.status_code == 503
    err = res.json()["error"]
    assert err["code"] == "dependency-unavailable"
    assert err["retryable"] is True
    assert err["details"]["reason_hash"].startswith(KEYED_HASH_PREFIX)
    # Correlatable by an operator holding the key — and only by them.
    assert err["details"]["reason_hash"] == keyed_hash(gateway_error_reason(boom))
    assert sha256_hex(gateway_error_reason(boom)) not in err["details"]["reason_hash"]
    dumped = json.dumps(res.json())
    for leak in ("AuthenticationError", "anthropic", "sk-abcdefghijklmnop"):
        assert leak not in dumped, leak
    # The service's OWN log keeps the (key-redacted) reason for operators.
    assert "AuthenticationError" in caplog.text
    assert "sk-abcdefghijklmnop" not in caplog.text


def test_timeout_clamp_bounds():
    assert bg.clamp_timeout_ms(1) == bg.MIN_TIMEOUT_MS
    assert bg.clamp_timeout_ms(10_000) == 10_000
    assert bg.clamp_timeout_ms(10_000_000) == bg.MAX_TIMEOUT_MS


def test_compose_system_prompt_places_governed_context_first():
    assert bg.compose_system_prompt("CTX", "PERSONA") == "CTX\n\nPERSONA"
    assert bg.compose_system_prompt("  ", "PERSONA") == "PERSONA"
    assert bg.compose_system_prompt(None, "PERSONA") == "PERSONA"


# ── receipt registry + pure summary ────────────────────────────────────


def test_lookup_receipt_returns_a_copy_and_misses_honestly():
    rid = emit_routing_receipt(
        tenant_id=TENANT,
        requested_model=None,
        served_model="aivo-educore",
        route=[{"model": "aivo-educore", "outcome": "served_self_hosted"}],
        system_prompt="S",
        response_content="R",
        prompt_tokens=1,
        completion_tokens=2,
        cost_cents=0,
        cache_hit=False,
    )
    entry = lookup_receipt(rid)
    assert entry is not None
    assert entry["served_model"] == "aivo-educore"
    entry["route"].append({"model": "tamper", "outcome": "served"})
    assert len(lookup_receipt(rid)["route"]) == 1  # registry not mutated
    assert lookup_receipt("not-a-receipt") is None
    assert lookup_receipt(None) is None


def test_registry_is_bounded(monkeypatch):
    monkeypatch.setattr(routing_receipts, "_RECENT_MAX", 3)
    ids = [
        emit_routing_receipt(
            tenant_id=TENANT,
            requested_model=None,
            served_model="aivo-educore",
            route=[],
            system_prompt="S",
            response_content=str(i),
            prompt_tokens=0,
            completion_tokens=0,
            cost_cents=0,
            cache_hit=False,
        )
        for i in range(5)
    ]
    assert lookup_receipt(ids[0]) is None
    assert lookup_receipt(ids[1]) is None
    assert all(lookup_receipt(r) is not None for r in ids[2:])


def test_route_summary_classes():
    assert (
        route_summary([{"model": "aivo-educore", "outcome": "served_self_hosted"}])[
            "fallback_class"
        ]
        == "none"
    )
    s = route_summary(
        [
            {"model": "aivo-educore", "outcome": "skipped_self_hosted_unconfigured"},
            {"model": "anthropic/x", "outcome": "served"},
        ]
    )
    assert (s["route"], s["fallback_class"]) == ("hosted-fallback", "self_hosted_unconfigured")
    s = route_summary(
        [
            {"model": "anthropic/a", "outcome": "skipped_breaker"},
            {"model": "anthropic/b", "outcome": "served"},
        ]
    )
    assert s["fallback_class"] == "breaker"
    s = route_summary(
        [
            {"model": "anthropic/a", "outcome": "error", "error": "TimeoutError"},
            {"model": "anthropic/b", "outcome": "served"},
        ]
    )
    assert s["fallback_class"] == "provider_error"
    assert s["fallback_reason_hash"] == keyed_hash("anthropic/a:error:TimeoutError")
    assert s["fallback_reason_hash"].startswith(KEYED_HASH_PREFIX)
    # Hosted served first with no AIVO plane in the chain: honestly unconfigured.
    assert (
        route_summary([{"model": "anthropic/b", "outcome": "served"}])["fallback_class"]
        == "self_hosted_unconfigured"
    )
    assert route_summary([])["fallback_class"] == "unknown"


def test_model_family_never_exposes_a_vendor_id():
    assert model_family_for("aivo-educore") == "aivo-educore"
    assert model_family_for("anthropic/claude-opus-4-8") == "hosted"
    assert model_family_for("") == "hosted"
    assert model_family_for(None) == "hosted"


def _attr(result: dict) -> dict:
    return build_brain_attribution(
        result=result,
        request_id="r",
        schema_version=bg.SCHEMA_VERSION,
        prompt_version="web-brain/v1",
    )


def test_version_hash_binds_artifact_identity_without_exposing_it(monkeypatch):
    base = {"model": "aivo-educore", "self_hosted": True, "receipt_id": None}
    a = _attr({**base, "deployment_id": "dep_1", "artifact_digest": "sha256:aa"})
    b = _attr({**base, "deployment_id": "dep_1", "artifact_digest": "sha256:bb"})
    assert a["model_version_hash"] != b["model_version_hash"]
    assert a["model_version_hash"].startswith(KEYED_HASH_PREFIX)
    assert "dep_1" not in json.dumps(a)
    assert a["receipt_id"] is None  # no receipt → honest null, never invented
    # Keyed, not a plain digest of the material: the same material under a
    # different key yields a different hash, and the plain sha256 never
    # appears anywhere in the attribution.
    plain = sha256_hex("aivo-educore|dep_1|sha256:aa")
    assert plain not in json.dumps(a)
    monkeypatch.setenv("RECEIPT_HASH_KEY", "a-different-server-side-key")
    rekeyed = _attr({**base, "deployment_id": "dep_1", "artifact_digest": "sha256:aa"})
    assert rekeyed["model_version_hash"] != a["model_version_hash"]
    assert rekeyed["model_version_hash"].startswith(KEYED_HASH_PREFIX)


def test_hosted_answer_carries_no_version_hash():
    """The only material behind a hosted version hash would be a vendor
    model id from a small known set — even keyed, that is a value the web
    must never hold. Hosted answers therefore carry None."""
    hosted = _attr({"model": "anthropic/claude-opus-4-8", "receipt_id": "x-receipt"})
    assert hosted["route"] == "hosted-fallback"
    assert hosted["model_family"] == "hosted"
    assert hosted["model_version_hash"] is None
    assert "claude" not in json.dumps(hosted)


def test_hash_key_resolution_order(monkeypatch):
    monkeypatch.delenv("RECEIPT_HASH_KEY", raising=False)
    monkeypatch.delenv("INTERNAL_AI_TOKEN", raising=False)
    monkeypatch.setenv("NODE_ENV", "test")
    dev_key = receipt_hash_key()
    assert dev_key is not None  # dev token derivation outside production
    monkeypatch.setenv("INTERNAL_AI_TOKEN", "shared-internal-token")
    token_key = receipt_hash_key()
    assert token_key is not None and token_key != dev_key
    monkeypatch.setenv("RECEIPT_HASH_KEY", "dedicated")
    dedicated_key = receipt_hash_key()
    assert dedicated_key is not None and dedicated_key not in (dev_key, token_key)
    # The raw secret is never the key itself (derived through a context).
    assert dedicated_key != b"dedicated"


def test_no_hash_key_in_production_fails_closed_to_omission(monkeypatch, caplog):
    """Production with neither RECEIPT_HASH_KEY nor INTERNAL_AI_TOKEN: no
    unkeyed digest is ever emitted — the hash fields are omitted (None) and
    the 503 envelope carries no reason_hash."""
    monkeypatch.delenv("RECEIPT_HASH_KEY", raising=False)
    monkeypatch.delenv("INTERNAL_AI_TOKEN", raising=False)
    monkeypatch.setenv("NODE_ENV", "production")
    with caplog.at_level(logging.WARNING, logger="ai-svc.routing_receipts"):
        assert keyed_hash("anything") is None
        assert (
            route_summary(
                [
                    {"model": "anthropic/a", "outcome": "error", "error": "TimeoutError"},
                    {"model": "anthropic/b", "outcome": "served"},
                ]
            )["fallback_reason_hash"]
            is None
        )
        att = _attr(
            {
                "model": "aivo-educore",
                "self_hosted": True,
                "receipt_id": "r1",
                "deployment_id": "dep_1",
                "artifact_digest": "sha256:aa",
            }
        )
    assert att["model_version_hash"] is None
    assert "routing_receipt_hash_key_missing" in caplog.text
    _fake_gateway(monkeypatch, raises=RuntimeError("boom"))
    res = _client().post("/api/ai/brain/generate", json=_body(), headers=_headers())
    assert res.status_code == 503
    assert "reason_hash" not in res.json()["error"]["details"]


def test_served_result_without_a_receipt_is_refused_not_served(monkeypatch, _isolate, caplog):
    """A gateway result that carries text but NO receipt id is not a
    governed generation: 503, no text, no audit — never a 200 with a null
    receipt the web could mistake for a served answer."""
    calls = _fake_gateway(
        monkeypatch,
        {"content": "text with no receipt", "model": "aivo-educore", "self_hosted": True},
    )
    with caplog.at_level(logging.ERROR, logger="ai-svc.brain_generate"):
        res = _client().post("/api/ai/brain/generate", json=_body(), headers=_headers())
    assert len(calls) == 1
    assert res.status_code == 503
    err = res.json()["error"]
    assert err["code"] == "dependency-unavailable"
    assert err["details"]["request_id"] == "req-0001"
    assert err["details"]["reason_hash"] == keyed_hash("missing_receipt")
    assert "text with no receipt" not in res.text
    assert _isolate == []  # nothing was served, so nothing is audited as served
    assert "brain_generate_missing_receipt" in caplog.text
    for empty in ("", None):
        _fake_gateway(
            monkeypatch,
            {"content": "x", "model": "anthropic/claude-haiku-4-5", "receipt_id": empty},
        )
        assert (
            _client().post("/api/ai/brain/generate", json=_body(), headers=_headers()).status_code
            == 503
        )
