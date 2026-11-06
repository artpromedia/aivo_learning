"""CC-06 — governed Brain generation route (`POST /api/ai/brain/generate`).

The web Brain's ONLY generation door. These tests pin the contract the web
client (apps/web/src/server/brain/aiSvcClient.ts) relies on:

  * internal auth (401) through the SHARED ``require_internal_service``
    dependency (fail-closed in production), tenant-scope consistency (403
    when header and body disagree) AND the real authorization — learner ∈
    tenant verified against the authoritative table via
    ``resolve_service_learner_scope`` BEFORE any gateway call (403 for a
    learner from another tenant or an unknown learner, 503 when the lookup
    cannot run, 400 for a non-UUID learner; learner-bound purposes require a
    learner; a learner-less request is honestly ``caller-asserted``);
    schema version + request-id agreement (422), AIVO-family-only model
    preference (422);
  * central routing: self-hosted success and hosted fallback are BOTH
    reflected in a provider-neutral attribution (route, model family,
    version hash, fallback class/hash) that never carries a vendor model
    id, deployment id, endpoint, or error message;
  * budget refusal (429 quota-exhausted, retryable=false), timeout (504 —
    with the shielded late result LINKED to the request id by log + audit),
    total failure (503) — all as ApiErrorEnvelope bodies;
  * a served gateway result WITHOUT a receipt id is refused (503), never
    served — "every generation has a central routing receipt" is enforced
    at this boundary;
  * attribution hashes are KEYED (HMAC under a server-side key) so the
    vendor model ids / error classes behind them cannot be recovered by
    dictionary from the learner-facing decision trace; a hosted answer
    carries no version hash at all; with no key configured the hashes are
    omitted, never emitted unkeyed; the public dev token keys hashes ONLY
    under NODE_ENV development/test and marks them ``hmac-sha256-devkey:``;
  * prompt/context text is hashed, never logged or audited;
  * the receipt registry underneath the attribution.

The gateway is faked at the route's lazy seam so no provider library or
network is needed.
"""

from __future__ import annotations

import asyncio
import json
import logging
import time

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

import ai_svc.routes.brain_generate as bg
from ai_svc import log_redaction
from ai_svc.auth import RelationshipLookupUnavailable, require_internal_service
from ai_svc.error_envelopes import install_error_envelope_handlers
from ai_svc.routing.errors import ThirdPartyTransferNotPermitted
from ai_svc.services import routing_receipts
from ai_svc.services.budget_caps import BudgetExceeded
from ai_svc.services.gateway_error import gateway_error_reason
from ai_svc.services.routing_receipts import (
    DEVKEY_HASH_PREFIX,
    KEYED_HASH_PREFIX,
    build_brain_attribution,
    emit_routing_receipt,
    keyed_hash,
    lookup_receipt,
    model_family_for,
    receipt_hash_key,
    resolve_receipt_hash_key,
    route_summary,
    sha256_hex,
)

DEV_TOKEN = "dev-tutor-svc-internal"
# The tests run with a configured shared token, as production does: auth is
# checked against it and the attribution hashes are keyed from it.
TEST_TOKEN = "test-internal-ai-token"
TENANT = "tenant-demo"
OTHER_TENANT = "tenant-other"


def _as_logged(receipt_id: str) -> set[str]:
    """A receipt id as it may appear in a LOG line: raw, or — once the
    process-wide log redaction hook is installed (log_redaction) — its stable
    ``uuid:<pseudonym>``. The audit event always carries the raw id; the log
    is the secondary, pseudonym-stable correlation."""
    return {receipt_id, "uuid:" + log_redaction._pseudonym(receipt_id, 12)}


# Learner ids are UUIDs (learners.id); the lookup is the authoritative table.
LEARNER = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
OTHER_TENANT_LEARNER = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"
UNKNOWN_LEARNER = "cccccccc-cccc-4ccc-8ccc-cccccccccccc"
SECRET_CONTEXT = "LEARNER CONTEXT — accommodations: extended time; IEP goal: decoding"
PERSONA = "You are Nova, a warm math tutor."
PROMPT = "The learner just asked: what is a quarter?"


class FakeLookup:
    """In-memory stand-in for the authoritative learners table."""

    def __init__(self, tenants: dict[str, str] | None = None, *, outage: bool = False):
        self.tenants = (
            tenants
            if tenants is not None
            else {
                LEARNER: TENANT,
                OTHER_TENANT_LEARNER: OTHER_TENANT,
            }
        )
        self.outage = outage
        self.asked: list[str] = []

    def learner_tenant(self, learner_id: str) -> str | None:
        self.asked.append(learner_id)
        if self.outage:
            raise RelationshipLookupUnavailable("OperationalError")
        return self.tenants.get(learner_id)

    def relationship(self, learner_id: str, user_sub: str) -> str | None:  # pragma: no cover
        return None


_DEFAULT_LOOKUP = object()


def _app(lookup=_DEFAULT_LOOKUP) -> FastAPI:
    app = FastAPI()
    install_error_envelope_handlers(app)
    app.include_router(bg.router)
    resolved = FakeLookup() if lookup is _DEFAULT_LOOKUP else lookup
    app.dependency_overrides[bg.relationship_lookup_or_none] = lambda: resolved
    return app


def _client(token: str | None = TEST_TOKEN, lookup=_DEFAULT_LOOKUP) -> TestClient:
    headers = {"X-Internal-Service": "web-bff"}
    if token:
        headers["X-Internal-Auth"] = token
    return TestClient(_app(lookup), headers=headers)


def _body(**over):
    body = {
        "schema_version": bg.SCHEMA_VERSION,
        "request_id": "req-0001",
        "purpose": "tutor_turn",
        "surface": "web-brain",
        "tenant_id": TENANT,
        "learner_id": LEARNER,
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
    monkeypatch.delenv("RECEIPT_HASH_KEY", raising=False)
    monkeypatch.setenv("INTERNAL_AI_TOKEN", TEST_TOKEN)
    monkeypatch.delenv("NODE_ENV", raising=False)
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
    # The dev default is not accepted once a real token is configured.
    res = _client(token=DEV_TOKEN).post("/api/ai/brain/generate", json=_body(), headers=_headers())
    assert res.status_code == 401


def test_internal_auth_is_the_one_shared_dependency():
    """No second copy of the credential check lives in this module: the
    router is gated by ai_svc.auth.require_internal_service and nothing
    else, so the two cannot drift."""
    assert [d.dependency for d in bg.router.dependencies] == [require_internal_service]
    assert not hasattr(bg, "_require_internal")
    assert not hasattr(bg, "_INTERNAL_TOKEN")


def test_production_without_internal_token_refuses_everything(monkeypatch):
    monkeypatch.delenv("INTERNAL_AI_TOKEN", raising=False)
    monkeypatch.setenv("NODE_ENV", "production")
    calls = _fake_gateway(
        monkeypatch, _served_result(self_hosted=True, route=[], model="aivo-educore")
    )
    for token in (DEV_TOKEN, TEST_TOKEN, None):
        res = _client(token=token).post("/api/ai/brain/generate", json=_body(), headers=_headers())
        assert res.status_code == 401, token
    assert calls == []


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


# ── tenant AUTHORIZATION: learner ∈ tenant against the authoritative table ─


def test_learner_from_another_tenant_is_refused_before_any_gateway_call(monkeypatch):
    """The path every production caller reaches: header and body AGREE (the
    BFF wrote both), yet the learner belongs to a different tenant — refused
    by the authoritative-table check, no budget spent, nothing audited."""
    calls = _fake_gateway(
        monkeypatch, _served_result(self_hosted=True, route=[], model="aivo-educore")
    )
    lookup = FakeLookup()
    res = _client(lookup=lookup).post(
        "/api/ai/brain/generate",
        json=_body(learner_id=OTHER_TENANT_LEARNER),
        headers=_headers(),
    )
    assert res.status_code == 403
    err = res.json()["error"]
    assert err["code"] == "tenant-scope-violation"
    assert err["retryable"] is False
    assert err["details"] == {"reason": "tenant-scope-violation"}
    assert lookup.asked == [OTHER_TENANT_LEARNER]
    assert calls == []


def test_unknown_learner_is_refused_identically(monkeypatch, _isolate):
    """No existence oracle: an unknown learner and another tenant's learner
    get the same refusal."""
    calls = _fake_gateway(
        monkeypatch, _served_result(self_hosted=True, route=[], model="aivo-educore")
    )
    res = _client().post(
        "/api/ai/brain/generate", json=_body(learner_id=UNKNOWN_LEARNER), headers=_headers()
    )
    assert res.status_code == 403
    assert res.json()["error"]["code"] == "tenant-scope-violation"
    assert calls == []
    assert _isolate == []


def test_learner_scope_lookup_outage_fails_closed(monkeypatch):
    calls = _fake_gateway(
        monkeypatch, _served_result(self_hosted=True, route=[], model="aivo-educore")
    )
    res = _client(lookup=FakeLookup(outage=True)).post(
        "/api/ai/brain/generate", json=_body(), headers=_headers()
    )
    assert res.status_code == 503
    err = res.json()["error"]
    assert err["code"] == "dependency-unavailable"
    assert err["retryable"] is True
    assert err["details"] == {"reason": "relationship-lookup-unavailable"}
    assert calls == []


def test_learner_bound_request_with_no_lookup_configured_is_refused_not_trusted(monkeypatch):
    """No DATABASE_URL in this process → no lookup → a learner-bound request
    is 503, never served on the caller's word."""
    calls = _fake_gateway(
        monkeypatch, _served_result(self_hosted=True, route=[], model="aivo-educore")
    )
    res = _client(lookup=None).post("/api/ai/brain/generate", json=_body(), headers=_headers())
    assert res.status_code == 503
    err = res.json()["error"]
    assert err["code"] == "dependency-unavailable"
    assert err["details"] == {"reason": "relationship-lookup-unavailable"}
    assert calls == []


def test_relationship_lookup_or_none_maps_only_the_unconfigured_503(monkeypatch):
    monkeypatch.delenv("DATABASE_URL", raising=False)
    from ai_svc import auth as auth_mod

    auth_mod.reset_relationship_lookup()
    assert bg.relationship_lookup_or_none() is None  # no DATABASE_URL → None, not a raise


def test_learner_bound_purposes_require_a_learner(monkeypatch):
    calls = _fake_gateway(
        monkeypatch, _served_result(self_hosted=True, route=[], model="aivo-educore")
    )
    for purpose in bg.LEARNER_BOUND_PURPOSES:
        res = _client().post(
            "/api/ai/brain/generate",
            json=_body(purpose=purpose, learner_id=None),
            headers=_headers(),
        )
        assert res.status_code == 400, purpose
        assert res.json()["error"]["code"] == "validation-failed"
    assert calls == []


def test_non_uuid_learner_id_is_refused(monkeypatch):
    calls = _fake_gateway(
        monkeypatch, _served_result(self_hosted=True, route=[], model="aivo-educore")
    )
    res = _client().post(
        "/api/ai/brain/generate", json=_body(learner_id="liam"), headers=_headers()
    )
    assert res.status_code == 400
    err = res.json()["error"]
    assert err["code"] == "validation-failed"
    assert err["details"] == {"reason": "learner-invalid"}
    assert calls == []


def test_auth_refusals_are_normalized_into_the_closed_envelope_vocabulary():
    """Every bare auth.py refusal this route can see maps to a closed
    envelope code; an unknown one passes through untouched."""
    from fastapi import HTTPException

    for reason, (code, retryable, status) in {
        "tenant-scope-violation": ("tenant-scope-violation", False, 403),
        "learner-access-denied": ("tenant-scope-violation", False, 403),
        "learner-invalid": ("validation-failed", False, 400),
        "scope-required": ("validation-failed", False, 400),
        "relationship-lookup-unavailable": ("dependency-unavailable", True, 503),
    }.items():
        raw = HTTPException(
            status_code=status,
            detail={"code": reason, "message": "m", "retryable": retryable},
        )
        out = bg._normalize_auth_refusal(raw)
        assert out.status_code == status
        assert out.detail == {
            "error": {
                "code": code,
                "message": "m",
                "retryable": retryable,
                "details": {"reason": reason},
            }
        }
    other = HTTPException(status_code=418, detail={"code": "teapot"})
    assert bg._normalize_auth_refusal(other) is other


def test_learner_less_generic_request_is_honestly_caller_asserted(monkeypatch, _isolate):
    """Nothing to verify → the tenant stays the caller's assertion, and the
    attribution + audit say exactly that (never 'verified')."""
    calls = _fake_gateway(
        monkeypatch,
        _served_result(
            self_hosted=True,
            route=[{"model": "aivo-educore", "outcome": "served_self_hosted"}],
            model="aivo-educore",
        ),
    )
    res = _client(lookup=None).post(
        "/api/ai/brain/generate",
        json=_body(purpose="brain_generic", learner_id=None),
        headers=_headers(),
    )
    assert res.status_code == 200, res.text
    assert res.json()["attribution"]["tenant_authorization"] == "caller-asserted"
    assert len(calls) == 1
    (audit,) = _isolate
    assert audit["details"]["tenantAuthorization"] == "caller-asserted"
    assert audit["details"]["caller"] == "web-bff"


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
    # What was enforced for the tenant scope — and only that.
    assert att["tenant_authorization"] == "verified-learner-scope"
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
    assert audit["details"]["tenantAuthorization"] == "verified-learner-scope"
    assert audit["details"]["caller"] == "web-bff"
    assert audit["learner_id"] == LEARNER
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


def test_late_result_after_a_timeout_is_linked_to_the_request_not_orphaned(
    monkeypatch, _isolate, caplog
):
    """The caller got its 504; the shielded gateway call still settles with a
    real receipt (and, for a hosted answer, real spend). That receipt is
    linked to the request id by a log line and an AI_BRAIN_GENERATED_LATE
    audit event marked servedToCaller=false — never an unlinked row."""
    monkeypatch.setattr(bg, "MIN_TIMEOUT_MS", 50)
    late = _served_result(
        self_hosted=False,
        route=[
            {"model": "aivo-educore", "outcome": "self_hosted_fell_back"},
            {"model": "anthropic/claude-opus-4-8", "outcome": "served"},
        ],
        model="anthropic/claude-opus-4-8",
        content="late hosted answer",
        cost_cents=4,
    )
    _fake_gateway(monkeypatch, late, delay=0.3)
    # A lifespan-scoped client keeps ONE event loop alive across the request
    # so the shielded task can finish after the 504 was returned.
    with (
        caplog.at_level(logging.WARNING, logger="ai-svc.brain_generate"),
        TestClient(_app(), headers={"X-Internal-Auth": TEST_TOKEN}) as client,
    ):
        res = client.post(
            "/api/ai/brain/generate",
            json=_body(request_id="req-late-1", timeout_ms=50),
            headers=_headers(),
        )
        assert res.status_code == 504
        assert "late hosted answer" not in res.text
        deadline = time.monotonic() + 5.0
        while time.monotonic() < deadline and not any(
            a["event_type"] == "AI_BRAIN_GENERATED_LATE" for a in _isolate
        ):
            time.sleep(0.02)
    assert "brain_generate_late_result" in caplog.text
    line = next(
        json.loads(r.getMessage())
        for r in caplog.records
        if "brain_generate_late_result" in r.getMessage()
    )
    assert line["request_id"] == "req-late-1"
    assert line["outcome"] == "completed"
    assert line["receipt_id"] in _as_logged(late["receipt_id"])
    assert line["route"] == "hosted-fallback"
    assert line["model_family"] == "hosted"
    assert line["cost_cents"] == 4
    assert line["served_to_caller"] is False
    assert "claude" not in caplog.text.split("brain_generate_late_result", 1)[1].split("\n")[0]
    (audit,) = [a for a in _isolate if a["event_type"] == "AI_BRAIN_GENERATED_LATE"]
    assert audit["resource_id"] == late["receipt_id"]
    assert audit["tenant_id"] == TENANT
    assert audit["learner_id"] == LEARNER
    assert audit["details"]["servedToCaller"] is False
    assert audit["details"]["requestId"] == "req-late-1"
    assert audit["details"]["costCents"] == 4
    # Nothing was audited as SERVED for this request.
    assert not any(a["event_type"] == "AI_BRAIN_GENERATED" for a in _isolate)


def test_settle_late_result_handles_every_task_outcome(caplog):
    """Unit: cancelled → logged only; failed → logged with the redacted
    reason; completed with a receipt → logged + audited (scheduled on the
    running loop); completed without a receipt → logged, not audited."""
    audits: list[dict] = []
    served_receipts: list[str] = []

    async def fake_audit(**kwargs):
        audits.append(kwargs)

    async def scenario():
        loop = asyncio.get_running_loop()
        common = {
            "request_id": "req-x",
            "purpose": "tutor_turn",
            "tenant_id": TENANT,
            "learner_id": LEARNER,
            "timeout_ms": 50,
        }
        cancelled: asyncio.Future = loop.create_future()
        cancelled.cancel()
        bg._settle_late_result(cancelled, **common)
        failed: asyncio.Future = loop.create_future()
        failed.set_exception(RuntimeError("AuthenticationError sk-abcdefghijklmnop"))
        bg._settle_late_result(failed, **common)
        no_receipt: asyncio.Future = loop.create_future()
        no_receipt.set_result({"content": "x", "model": "aivo-educore", "self_hosted": True})
        bg._settle_late_result(no_receipt, **common)
        done: asyncio.Future = loop.create_future()
        served = _served_result(
            self_hosted=True,
            route=[{"model": "aivo-educore", "outcome": "served_self_hosted"}],
            model="aivo-educore",
        )
        served_receipts.append(served["receipt_id"])
        done.set_result(served)
        bg._settle_late_result(done, **common)
        await asyncio.sleep(0)  # let the scheduled audit task run
        await asyncio.sleep(0)

    import ai_svc.routes.brain_generate as module

    original = module.emit_ai_audit
    module.emit_ai_audit = fake_audit  # type: ignore[assignment]
    try:
        with caplog.at_level(logging.WARNING, logger="ai-svc.brain_generate"):
            asyncio.run(scenario())
    finally:
        module.emit_ai_audit = original  # type: ignore[assignment]
    lines = [
        json.loads(r.getMessage())
        for r in caplog.records
        if "brain_generate_late_result" in r.getMessage()
    ]
    assert [ln["outcome"] for ln in lines] == ["cancelled", "failed", "completed", "completed"]
    assert "sk-abcdefghijklmnop" not in caplog.text  # gateway_error_reason redacts
    assert lines[2]["receipt_id"] is None
    (raw_receipt,) = served_receipts
    assert lines[3]["receipt_id"] in _as_logged(raw_receipt)
    # The AUDIT event is the durable link and carries the RAW receipt id.
    assert [a["resource_id"] for a in audits] == [raw_receipt]
    assert audits[0]["event_type"] == "AI_BRAIN_GENERATED_LATE"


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
    assert dev_key is not None  # dev token derivation under development/test only
    assert resolve_receipt_hash_key() == (dev_key, "dev-token")
    monkeypatch.setenv("INTERNAL_AI_TOKEN", "shared-internal-token")
    token_key = receipt_hash_key()
    assert token_key is not None and token_key != dev_key
    assert resolve_receipt_hash_key() == (token_key, "internal-token")
    monkeypatch.setenv("RECEIPT_HASH_KEY", "dedicated")
    dedicated_key = receipt_hash_key()
    assert dedicated_key is not None and dedicated_key not in (dev_key, token_key)
    assert resolve_receipt_hash_key() == (dedicated_key, "dedicated")
    # The raw secret is never the key itself (derived through a context).
    assert dedicated_key != b"dedicated"


def test_dev_token_keys_are_marked_and_only_used_under_development_or_test(monkeypatch, caplog):
    """A hash keyed under the PUBLIC dev token is reversible in practice, so
    it is (a) marked with its own prefix, (b) warned about once, and (c)
    never used outside NODE_ENV development/test: a staging namespace that
    forgot the token gets NO hash rather than a fake-keyed one."""
    monkeypatch.delenv("RECEIPT_HASH_KEY", raising=False)
    monkeypatch.delenv("INTERNAL_AI_TOKEN", raising=False)
    for env in ("development", "test"):
        routing_receipts._reset_engine_for_tests()
        monkeypatch.setenv("NODE_ENV", env)
        with caplog.at_level(logging.WARNING, logger="ai-svc.routing_receipts"):
            h = keyed_hash("anthropic/claude-opus-4-8")
        assert h is not None and h.startswith(DEVKEY_HASH_PREFIX), env
        assert not h.startswith(KEYED_HASH_PREFIX)
        assert "routing_receipt_hash_key_is_dev_token" in caplog.text
        caplog.clear()
    monkeypatch.delenv("NODE_ENV", raising=False)  # default is development
    assert (keyed_hash("x") or "").startswith(DEVKEY_HASH_PREFIX)
    for env in ("staging", "production", "preview", "qa"):
        routing_receipts._reset_engine_for_tests()
        monkeypatch.setenv("NODE_ENV", env)
        with caplog.at_level(logging.WARNING, logger="ai-svc.routing_receipts"):
            assert keyed_hash("anthropic/claude-opus-4-8") is None, env
        assert "routing_receipt_hash_key_missing" in caplog.text
        assert f'"node_env": "{env}"' in caplog.text
        caplog.clear()
    # With a real token the marking disappears in every environment.
    monkeypatch.setenv("INTERNAL_AI_TOKEN", "shared-internal-token")
    for env in ("staging", "production", "test"):
        monkeypatch.setenv("NODE_ENV", env)
        h = keyed_hash("x")
        assert h is not None and h.startswith(KEYED_HASH_PREFIX) and "devkey" not in h, env


def test_no_hash_key_in_production_fails_closed_to_omission(monkeypatch, caplog):
    """Production with neither RECEIPT_HASH_KEY nor INTERNAL_AI_TOKEN: no
    unkeyed digest is ever emitted — the hash fields are omitted (None) and
    a 503 envelope carries no reason_hash. (Such a deployment also cannot
    authenticate any caller — 401 — so the route-level omission is proven
    with the key resolver forced to None under a valid credential.)"""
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
    assert res.status_code == 401  # no credential can be valid either
    monkeypatch.setenv("INTERNAL_AI_TOKEN", TEST_TOKEN)
    monkeypatch.setattr(routing_receipts, "resolve_receipt_hash_key", lambda: None)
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


# ── third-party transfer gate (subprocessor register: parentalPermission) ──
#
# The register records the hosted AI processor with
# `parentalPermission: "required"` and a decline fallback of "first-party
# inference only". Nothing enforced it: `hasThirdPartyAiConsent` was called
# nowhere, this service had no notion of the permission at all, and a tutor
# turn for a learner whose guardian had never been asked went straight down
# the hosted cascade. These pin the gate at the transfer point.


def test_learner_bound_request_without_the_permission_forbids_the_hosted_cascade(
    monkeypatch, _isolate
):
    """REGRESSION: absent permission must not mean "assume yes"."""
    calls = _fake_gateway(
        monkeypatch,
        _served_result(
            self_hosted=True, route=[{"model": "aivo-educore"}], model="aivo-educore"
        ),
    )
    res = _client().post("/api/ai/brain/generate", json=_body(), headers=_headers())
    assert res.status_code == 200
    # Self-hosted still serves — that IS the decline fallback the register
    # promises — but the hosted chain was closed for this request.
    assert calls[0]["hosted_allowed"] is False


def test_explicit_false_forbids_the_hosted_cascade(monkeypatch, _isolate):
    calls = _fake_gateway(
        monkeypatch,
        _served_result(
            self_hosted=True, route=[{"model": "aivo-educore"}], model="aivo-educore"
        ),
    )
    _client().post(
        "/api/ai/brain/generate",
        json=_body(third_party_ai_consent=False),
        headers=_headers(),
    )
    assert calls[0]["hosted_allowed"] is False


def test_asserted_permission_opens_the_hosted_cascade(monkeypatch, _isolate):
    calls = _fake_gateway(
        monkeypatch,
        _served_result(
            self_hosted=True, route=[{"model": "aivo-educore"}], model="aivo-educore"
        ),
    )
    _client().post(
        "/api/ai/brain/generate",
        json=_body(third_party_ai_consent=True),
        headers=_headers(),
    )
    assert calls[0]["hosted_allowed"] is True


def test_learnerless_purpose_is_not_gated(monkeypatch, _isolate):
    """`brain_generic` carries no learner, so there is no learner-derived
    content to protect and nothing to gate."""
    calls = _fake_gateway(
        monkeypatch,
        _served_result(
            self_hosted=True, route=[{"model": "aivo-educore"}], model="aivo-educore"
        ),
    )
    res = _client().post(
        "/api/ai/brain/generate",
        json=_body(purpose="brain_generic", learner_id=None),
        headers=_headers(),
    )
    assert res.status_code == 200
    assert calls[0]["hosted_allowed"] is True


def test_refused_transfer_answers_403_and_serves_no_text(monkeypatch, _isolate, caplog):
    """The gateway refuses rather than cascading; the route turns that into a
    non-retryable 403 that names the permission — not a 5xx, because nothing
    failed, and not a 200, because nothing was generated."""
    calls = _fake_gateway(
        monkeypatch, raises=ThirdPartyTransferNotPermitted(purpose="tutor_turn")
    )
    with caplog.at_level(logging.INFO, logger="ai-svc.brain_generate"):
        res = _client().post("/api/ai/brain/generate", json=_body(), headers=_headers())
    assert len(calls) == 1
    assert res.status_code == 403
    err = res.json()["error"]
    # The API error vocabulary is closed and contract-mirrored, so the
    # refusal speaks `forbidden` and names the permission in details rather
    # than inventing a code a shared schema does not know.
    assert err["code"] == "forbidden"
    assert err["retryable"] is False
    assert err["details"]["permission"] == "third_party_ai"
    assert err["details"]["purpose"] == "tutor_turn"
    # No content, and no audit claiming an answer was served.
    assert "text" not in res.json()
    assert _isolate == []
    assert "brain_generate_third_party_transfer_refused" in caplog.text


def test_refusal_message_never_blames_the_learner_or_leaks_the_vendor(
    monkeypatch, _isolate
):
    _fake_gateway(monkeypatch, raises=ThirdPartyTransferNotPermitted(purpose="tutor_turn"))
    res = _client().post("/api/ai/brain/generate", json=_body(), headers=_headers())
    body = res.text.lower()
    # A permission nobody has granted is not the child's fault and not an
    # error; and the envelope never names the processor.
    assert "anthropic" not in body
    assert "claude" not in body
    assert "error" not in res.json()["error"]["message"].lower()


# ── content surfaces (K-T2 translation pipeline) ───────────────────────
#
# `content-pipeline` carries program-authored content strings (the
# translation pipeline, docs/i18n/kt2-translation-pipeline-design.md
# decision 8). It is admitted as a caller, routed as SYNTHETIC traffic, and
# closed to every learner-shaped field before any lookup, budget or
# gateway call.

BUDGET_TENANT = "content-pipeline-budget"
TRANSLATE_SYSTEM = "You translate children's learning content."
TRANSLATE_PROMPT = 'Translate into Spanish.\n{"fields":[{"path":"lesson.title","text":"Comparing fractions"}]}'


def _content_body(**over):
    """The body the pipeline's gateway provider sends
    (packages/content-variants/src/server/translate/gateway-provider.ts)."""
    body = {
        "schema_version": bg.SCHEMA_VERSION,
        "request_id": "ctr-0001",
        "purpose": "brain_generic",
        "surface": "content-pipeline",
        "tenant_id": BUDGET_TENANT,
        "learner_id": None,
        "model_family": None,
        "system": TRANSLATE_SYSTEM,
        "prompt": TRANSLATE_PROMPT,
        "governed_context": None,
        "max_tokens": 400,
        "timeout_ms": 5000,
        "prompt_version": "content-translate/v1",
        "third_party_ai_consent": False,
    }
    body.update(over)
    return body


def _self_hosted_result():
    return _served_result(
        self_hosted=True,
        route=[{"model": "aivo-educore", "outcome": "served_self_hosted"}],
        model="aivo-educore",
    )


def test_surface_vocabulary_and_request_literal_agree():
    from typing import get_args

    literal = get_args(bg.BrainGenerateRequest.model_fields["surface"].annotation)
    assert tuple(literal) == bg.SURFACES
    assert "content-pipeline" in bg.SURFACES
    assert set(bg.CONTENT_SURFACES) <= set(bg.SURFACES)
    # The existing callers' surfaces are unchanged and are not content surfaces.
    assert {"web-brain", "brain-svc"} <= set(bg.SURFACES)
    assert not {"web-brain", "brain-svc"} & set(bg.CONTENT_SURFACES)


def test_content_pipeline_surface_is_admitted_as_synthetic_traffic(monkeypatch, _isolate):
    from ai_svc.services.llm_gateway import _traffic_data_class

    lookup = FakeLookup()
    calls = _fake_gateway(monkeypatch, _self_hosted_result())
    res = _client(lookup=lookup).post(
        "/api/ai/brain/generate",
        json=_content_body(),
        headers=_headers(tenant=BUDGET_TENANT, request_id="ctr-0001"),
    )
    assert res.status_code == 200, res.text
    att = res.json()["attribution"]
    assert att["tenant_authorization"] == "caller-asserted"
    assert att["prompt_version"] == "content-translate/v1"
    (call,) = calls
    routing = call["routing"]
    # Routed as program-authored content: the serving plane is told
    # `trafficDataClass: synthetic`, never `real_learner`.
    assert routing is not None
    assert routing.is_synthetic is True
    assert routing.learner_ref is None
    assert _traffic_data_class(routing) == "synthetic"
    # No learner context reached the gateway; the central router decides the model.
    assert call["system_prompt"] == TRANSLATE_SYSTEM
    assert call["user_prompt"] == TRANSLATE_PROMPT
    assert call["preferred_model"] is None
    assert call["tenant_id"] == BUDGET_TENANT
    # No learner to verify, so no lookup ran.
    assert lookup.asked == []
    (audit,) = [a for a in _isolate if a["event_type"] == "AI_BRAIN_GENERATED"]
    assert audit["learner_id"] is None
    assert audit["tenant_id"] == BUDGET_TENANT
    assert audit["details"]["surface"] == "content-pipeline"
    assert audit["details"]["trafficDataClass"] == "synthetic"
    assert audit["details"]["tenantAuthorization"] == "caller-asserted"


@pytest.mark.parametrize(
    "over, fields",
    [
        ({"learner_id": LEARNER}, ["learner_id"]),
        ({"learner_id": ""}, ["learner_id"]),
        ({"governed_context": SECRET_CONTEXT}, ["governed_context"]),
        ({"third_party_ai_consent": True}, ["third_party_ai_consent"]),
        ({"model_family": "aivo-educore"}, ["model_family"]),
        ({"purpose": "tutor_turn", "learner_id": LEARNER}, ["purpose", "learner_id"]),
        ({"purpose": "iep_draft"}, ["purpose"]),
    ],
)
def test_content_pipeline_surface_refuses_learner_data(monkeypatch, _isolate, over, fields):
    lookup = FakeLookup()
    calls = _fake_gateway(monkeypatch, _self_hosted_result())
    res = _client(lookup=lookup).post(
        "/api/ai/brain/generate",
        json=_content_body(**over),
        headers=_headers(tenant=BUDGET_TENANT),
    )
    assert res.status_code == 422, res.text
    err = res.json()["error"]
    assert err["code"] == "validation-failed"
    assert err["retryable"] is False
    assert err["details"] == {"surface": "content-pipeline", "fields": fields}
    # Refused before any learner lookup, budget or gateway call, and no
    # audit claims an answer.
    assert calls == []
    assert lookup.asked == []
    assert _isolate == []
    # The learner context never appears in the refusal.
    assert SECRET_CONTEXT not in res.text


def test_a_vendor_model_on_the_content_surface_is_refused_like_any_other(monkeypatch):
    calls = _fake_gateway(monkeypatch, _self_hosted_result())
    res = _client().post(
        "/api/ai/brain/generate",
        json=_content_body(model_family="anthropic/claude-opus-4-8"),
        headers=_headers(tenant=BUDGET_TENANT),
    )
    assert res.status_code == 422
    assert res.json()["error"]["code"] == "validation-failed"
    assert calls == []


@pytest.mark.parametrize(
    "over",
    [
        {},
        {"purpose": "brain_generic", "learner_id": None, "governed_context": None},
        {"surface": "brain-svc", "purpose": "brain_generic", "learner_id": None, "governed_context": None},
    ],
)
def test_other_surfaces_are_still_learner_traffic(monkeypatch, _isolate, over):
    from ai_svc.services.llm_gateway import _traffic_data_class

    calls = _fake_gateway(monkeypatch, _self_hosted_result())
    res = _client().post("/api/ai/brain/generate", json=_body(**over), headers=_headers())
    assert res.status_code == 200, res.text
    (call,) = calls
    assert call["routing"].is_synthetic is False
    assert _traffic_data_class(call["routing"]) == "real_learner"
    (audit,) = [a for a in _isolate if a["event_type"] == "AI_BRAIN_GENERATED"]
    assert audit["details"]["trafficDataClass"] == "real_learner"
