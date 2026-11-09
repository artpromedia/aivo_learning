"""CC-07 — the governed generation client (``services/ai_svc_client.py``).

Pins, offline (MockTransport, no network, no provider library):

  * configuration: dev defaults vs production fail-closed (no URL/token →
    refusal BEFORE any request), timeout parsing + clamping;
  * every pre-flight gate in ``GenerationScope.validate`` (purpose, learner
    grant, tenant, consent, readiness/teach status, operator grant/role,
    vendor-model refusal) refuses with a closed code and NO outbound call;
  * the wire contract sent to ai-svc (schema version, surface, wire purpose,
    versioned prompt id, tenant header == body tenant, request-id header,
    internal-auth header, AIVO-only model_family, bounded max_tokens/timeout);
  * the parsed served answer: neutral attribution, deterministic receipt
    hash, receipt reference without prompt text, audit with hashes only;
  * every failure class: 429 budget refusal (never retried), 401, 403, 422,
    5xx, non-JSON, truncated stream, socket timeout, unreachable, answer
    shape violations (vendor id in the attribution, request-id mismatch,
    vocabulary drift) — each exactly ONE request, each mapped to a stable
    HTTP envelope by ``http_exception_for``.
"""

from __future__ import annotations

import json
import logging

import pytest

from brain_svc.services import ai_svc_client
from brain_svc.services.ai_svc_client import (
    FALLBACK_CLASSES,
    GENERATE_PATH,
    MAX_PROMPT_CHARS,
    MAX_TOKENS_CEILING,
    PURPOSES,
    REFUSAL_CODES,
    SCHEMA_VERSION,
    SURFACE,
    UNAVAILABLE_REASONS,
    WIRE_PURPOSE,
    GenerationBudgetRefused,
    GenerationRefused,
    GenerationScope,
    GenerationUnavailable,
    LearnerGrant,
    OperatorGrant,
    generate,
    http_exception_for,
    receipt_hash_for,
)
from tests._governed_fakes import (
    SERVED_TEXT,
    VENDOR_MODEL_ID,
    make_learner_scope,
    make_operator_scope,
)

SYSTEM = "You are AIVO's Brain Analyst."
PROMPT = "Analyze this learner's Brain Clone. mastery_levels: {math: 0.7}"
CONTEXT = "LEARNER CONTEXT — accommodations: extended time"


async def _call(scope, **over):
    kwargs = {"scope": scope, "system": SYSTEM, "prompt": PROMPT, "max_tokens": 80}
    kwargs.update(over)
    return await generate(**kwargs)


# ── configuration ────────────────────────────────────────────────────────


def test_dev_defaults_and_production_fail_closed(monkeypatch):
    for key in ("AI_SVC_URL", "INTERNAL_AI_TOKEN", "NODE_ENV", "ENV"):
        monkeypatch.delenv(key, raising=False)
    assert ai_svc_client.ai_svc_url() == "http://localhost:3004"
    assert ai_svc_client.internal_ai_token() == "dev-tutor-svc-internal"
    for env in ("production", "staging"):
        monkeypatch.setenv("NODE_ENV", env)
        assert ai_svc_client.ai_svc_url() is None
        assert ai_svc_client.internal_ai_token() is None
        status = ai_svc_client.configuration_status()
        assert status == {
            "aiSvcUrlConfigured": False,
            "internalAiTokenConfigured": False,
            "productionLike": True,
            "timeoutMs": 20_000,
        }
    monkeypatch.setenv("AI_SVC_URL", "https://ai-svc.internal/")
    monkeypatch.setenv("INTERNAL_AI_TOKEN", "s3cret")
    assert ai_svc_client.ai_svc_url() == "https://ai-svc.internal"
    assert ai_svc_client.internal_ai_token() == "s3cret"


def test_boot_configuration_is_loud_and_optionally_hard(monkeypatch, caplog):
    monkeypatch.setenv("NODE_ENV", "production")
    monkeypatch.delenv("AI_SVC_URL", raising=False)
    monkeypatch.delenv("INTERNAL_AI_TOKEN", raising=False)
    monkeypatch.delenv("AIVO_BRAIN_GENERATION_REQUIRED", raising=False)
    with caplog.at_level(logging.ERROR):
        ai_svc_client.assert_boot_configuration()  # loud, not fatal
    assert "missing AI_SVC_URL, INTERNAL_AI_TOKEN" in caplog.text
    monkeypatch.setenv("AIVO_BRAIN_GENERATION_REQUIRED", "1")
    with pytest.raises(RuntimeError):
        ai_svc_client.assert_boot_configuration()
    # Configured → silent.
    monkeypatch.setenv("AI_SVC_URL", "https://ai-svc.internal")
    monkeypatch.setenv("INTERNAL_AI_TOKEN", "s3cret")
    ai_svc_client.assert_boot_configuration()
    # Dev → nothing to assert.
    monkeypatch.setenv("NODE_ENV", "development")
    monkeypatch.delenv("AI_SVC_URL", raising=False)
    ai_svc_client.assert_boot_configuration()


def test_timeout_is_bounded_and_robust(monkeypatch):
    monkeypatch.delenv("AIVO_AI_SVC_TIMEOUT_MS", raising=False)
    assert ai_svc_client.request_timeout_ms() == 20_000
    monkeypatch.setenv("AIVO_AI_SVC_TIMEOUT_MS", "5000")
    assert ai_svc_client.request_timeout_ms() == 5_000
    monkeypatch.setenv("AIVO_AI_SVC_TIMEOUT_MS", "999999")
    assert ai_svc_client.request_timeout_ms() == 120_000
    monkeypatch.setenv("AIVO_AI_SVC_TIMEOUT_MS", "5")
    assert ai_svc_client.request_timeout_ms() == 1_000
    for bad in ("-3", "banana", "0", ""):
        monkeypatch.setenv("AIVO_AI_SVC_TIMEOUT_MS", bad)
        assert ai_svc_client.request_timeout_ms() == 20_000


@pytest.mark.asyncio
async def test_unconfigured_production_refuses_before_any_request(fake_ai_svc, monkeypatch):
    monkeypatch.setenv("NODE_ENV", "production")
    monkeypatch.delenv("AI_SVC_URL", raising=False)
    with pytest.raises(GenerationRefused) as err:
        await _call(make_learner_scope())
    assert err.value.code == "client-unconfigured"
    assert err.value.http_status == 503
    monkeypatch.setenv("AI_SVC_URL", "http://ai-svc.test")
    monkeypatch.delenv("INTERNAL_AI_TOKEN", raising=False)
    with pytest.raises(GenerationRefused) as err:
        await _call(make_learner_scope())
    assert err.value.code == "internal-token-unconfigured"
    assert fake_ai_svc.requests == []


# ── pre-flight gates ─────────────────────────────────────────────────────


def test_purpose_vocabulary_is_closed():
    assert set(PURPOSES) == {
        "brain_analysis_summary",
        "brain_regression_analysis",
        "curriculum_scaffold",
        "operator_playground",
    }
    for purpose, version in PURPOSES.items():
        assert version.startswith("brain-svc/") and version.endswith("/v1"), purpose
    with pytest.raises(ValueError):
        GenerationRefused("made-up-code", "x")
    with pytest.raises(ValueError):
        GenerationUnavailable("made-up-reason", "x")


@pytest.mark.parametrize(
    ("scope", "code", "status"),
    [
        (make_learner_scope(purpose="marketing_copy"), "purpose-unknown", 400),
        (
            make_learner_scope(model_family=VENDOR_MODEL_ID),
            "vendor-model-not-a-caller-decision",
            400,
        ),
        (make_learner_scope(model_family="gpt-5.5"), "vendor-model-not-a-caller-decision", 400),
        (GenerationScope(purpose="brain_analysis_summary"), "learner-grant-missing", 403),
        (make_learner_scope(tenant_id=""), "tenant-missing", 403),
        (make_learner_scope(consent=False), "consent-missing", 403),
        (make_learner_scope(readiness=False), "readiness-missing", 404),
        (make_learner_scope(approval_status="pending_parent_review"), "brain_not_approved", 403),
        (make_learner_scope(approval_status="declined"), "brain_not_approved", 403),
        (make_learner_scope(approval_status=None), "brain_not_approved", 403),
        (GenerationScope(purpose="operator_playground"), "operator-grant-missing", 403),
        (make_operator_scope(role="TEACHER"), "operator-role-not-allowed", 403),
        (make_operator_scope(role="PARENT"), "operator-role-not-allowed", 403),
        (make_operator_scope(budget_tenant_id=""), "tenant-missing", 403),
    ],
)
@pytest.mark.asyncio
async def test_each_gate_refuses_with_no_outbound_call(fake_ai_svc, scope, code, status):
    assert code in REFUSAL_CODES
    with pytest.raises(GenerationRefused) as err:
        await _call(scope)
    assert err.value.code == code
    assert err.value.http_status == status
    assert fake_ai_svc.requests == [], "a refused call must never reach ai-svc"


@pytest.mark.asyncio
async def test_consent_and_readiness_must_name_the_same_learner(fake_ai_svc):
    base = make_learner_scope()
    wrong_consent = GenerationScope(
        purpose=base.purpose,
        learner=base.learner,
        consent=ai_svc_client.ConsentEvidence(learner_id="lr_other", consent_types=("x",)),
        readiness=base.readiness,
    )
    with pytest.raises(GenerationRefused) as err:
        await _call(wrong_consent)
    assert err.value.code == "consent-missing"
    wrong_readiness = GenerationScope(
        purpose=base.purpose,
        learner=base.learner,
        consent=base.consent,
        readiness=ai_svc_client.ReadinessEvidence("lr_other", "bs_x", 1, "approved"),
    )
    with pytest.raises(GenerationRefused) as err:
        await _call(wrong_readiness)
    assert err.value.code == "readiness-missing"
    assert fake_ai_svc.requests == []


@pytest.mark.asyncio
async def test_amended_brain_is_teachable_and_generates(fake_ai_svc):
    result = await _call(make_learner_scope(approval_status="amended"))
    assert result.content == SERVED_TEXT
    assert len(fake_ai_svc.requests) == 1


@pytest.mark.asyncio
async def test_oversized_or_empty_context_is_refused_not_truncated(fake_ai_svc):
    with pytest.raises(GenerationRefused) as err:
        await _call(make_learner_scope(), prompt="x" * (MAX_PROMPT_CHARS + 1))
    assert err.value.code == "context-too-large"
    assert err.value.http_status == 413
    with pytest.raises(GenerationRefused) as err:
        await _call(make_learner_scope(), governed_context="c" * 16_001)
    assert err.value.code == "context-too-large"
    with pytest.raises(GenerationRefused) as err:
        await _call(make_learner_scope(), prompt="   ")
    assert err.value.code == "context-too-large"
    assert fake_ai_svc.requests == []


# ── wire contract ────────────────────────────────────────────────────────


@pytest.mark.asyncio
async def test_request_matches_the_ai_svc_brain_generate_contract(fake_ai_svc, monkeypatch):
    monkeypatch.setenv("AIVO_AI_SVC_TIMEOUT_MS", "7000")
    scope = make_learner_scope(model_family="aivo-educore", request_id="req-0042")
    result = await _call(scope, governed_context=CONTEXT, max_tokens=99_999)
    (req,) = fake_ai_svc.requests
    assert req["url"] == "http://ai-svc.test" + GENERATE_PATH
    headers = req["headers"]
    assert headers["x-internal-auth"] == "test-internal-ai-token"
    assert headers["x-tenant-id"] == "t_1"
    assert headers["x-request-id"] == "req-0042"
    body = req["body"]
    assert body["schema_version"] == SCHEMA_VERSION
    assert body["request_id"] == "req-0042"
    assert body["purpose"] == WIRE_PURPOSE == "brain_generic"
    assert body["surface"] == SURFACE == "brain-svc"
    assert body["tenant_id"] == headers["x-tenant-id"]
    assert body["learner_id"] == "lr_1"
    assert body["model_family"] == "aivo-educore"
    assert body["system"] == SYSTEM
    assert body["prompt"] == PROMPT
    assert body["governed_context"] == CONTEXT
    assert body["max_tokens"] == MAX_TOKENS_CEILING  # clamped, never above the ceiling
    assert body["timeout_ms"] == 7_000
    assert body["prompt_version"] == PURPOSES["brain_analysis_summary"]
    # No sampling / vendor parameters ride on the wire.
    assert set(body) == {
        "schema_version",
        "request_id",
        "purpose",
        "surface",
        "tenant_id",
        "learner_id",
        "model_family",
        "system",
        "prompt",
        "governed_context",
        "max_tokens",
        "timeout_ms",
        "prompt_version",
    }
    assert result.request_id == "req-0042"


@pytest.mark.asyncio
async def test_operator_scope_carries_no_learner_and_the_isolated_budget_tenant(fake_ai_svc):
    scope = make_operator_scope(
        actor_tenant_id="district-9", budget_tenant_id="operator-playground"
    )
    await _call(scope)
    body = fake_ai_svc.last_body
    assert body["learner_id"] is None
    assert body["tenant_id"] == "operator-playground"
    assert fake_ai_svc.last_headers["x-tenant-id"] == "operator-playground"
    assert body["prompt_version"] == PURPOSES["operator_playground"]
    (audit,) = [a for a in fake_ai_svc.audits if a["event_type"] == "BRAIN_GENERATION_SERVED"]
    assert audit["actor_user_id"] == "admin_1"
    assert audit["actor_role"] == "PLATFORM_ADMIN"
    assert audit["learner_id"] is None


# ── served answer ────────────────────────────────────────────────────────


@pytest.mark.asyncio
async def test_served_answer_carries_a_neutral_receipt_and_hashes_only(fake_ai_svc, caplog):
    scope = make_learner_scope(request_id="req-0007")
    with caplog.at_level(logging.INFO):
        result = await _call(scope, governed_context=CONTEXT)
    assert result.content == SERVED_TEXT
    assert result.route == "self-hosted"
    assert result.model_family == "aivo-educore"
    assert result.receipt_id == "rcpt-0001"
    assert result.prompt_tokens == 120 and result.completion_tokens == 30
    assert result.cost_cents == 3
    assert result.receipt_hash.startswith("sha256:")
    assert result.receipt_hash == receipt_hash_for(result.attribution)
    # Deterministic: the same attribution hashes the same.
    assert receipt_hash_for(dict(result.attribution)) == result.receipt_hash
    ref = result.receipt_reference()
    assert ref["receiptId"] == "rcpt-0001"
    assert ref["receiptHash"] == result.receipt_hash
    assert ref["promptVersion"] == PURPOSES["brain_analysis_summary"]
    assert ref["modelFamily"] == "aivo-educore"
    assert ref["route"] == "self-hosted"
    assert ref["schemaVersion"] == SCHEMA_VERSION
    dumped = json.dumps(ref) + json.dumps(result.as_completion_dict())
    assert PROMPT not in dumped and SYSTEM not in dumped and CONTEXT not in dumped
    # Log line: hashes, never text.
    assert "brain_generation_served" in caplog.text
    assert PROMPT not in caplog.text and CONTEXT not in caplog.text and SYSTEM not in caplog.text
    # Audit: receipt reference, never text; actor from the grant.
    served = [a for a in fake_ai_svc.audits if a["event_type"] == "BRAIN_GENERATION_SERVED"]
    (audit,) = served
    assert audit["tenant_id"] == "t_1" and audit["learner_id"] == "lr_1"
    assert audit["resource_id"] == "rcpt-0001"
    assert audit["actor_user_id"] == "parent_1" and audit["actor_role"] == "PARENT"
    assert audit["details"]["receiptHash"] == result.receipt_hash
    assert audit["details"]["surface"] == "brain-svc"
    assert audit["details"]["requestId"] == "req-0007"
    assert PROMPT not in json.dumps(audit) and CONTEXT not in json.dumps(audit)


@pytest.mark.asyncio
async def test_completion_dict_keeps_the_historical_shape(fake_ai_svc):
    result = await _call(make_learner_scope())
    d = result.as_completion_dict()
    for key in (
        "content",
        "model",
        "prompt_tokens",
        "completion_tokens",
        "total_tokens",
        "latency_ms",
    ):
        assert key in d
    assert d["total_tokens"] == 150
    assert d["model"] == "aivo-educore"
    assert d["receipt_id"] == "rcpt-0001"
    assert d["route"] == "self-hosted"
    assert d["attribution"]["fallback_class"] == "none"


@pytest.mark.asyncio
async def test_hosted_fallback_is_reflected_but_never_names_a_vendor(fake_ai_svc):
    fake_ai_svc.route = "hosted-fallback"
    fake_ai_svc.model_family = "hosted"
    fake_ai_svc.fallback_class = "self_hosted_unavailable"
    result = await _call(make_learner_scope())
    assert result.route == "hosted-fallback"
    assert result.model_family == "hosted"
    assert result.attribution["fallback_class"] == "self_hosted_unavailable"
    assert result.attribution["fallback_reason_hash"].startswith("sha256:")
    assert result.attribution["serving_stage"] is None


# ── failure classes: exactly one request, nothing served ─────────────────


@pytest.mark.asyncio
async def test_budget_refusal_is_surfaced_and_never_retried(fake_ai_svc):
    fake_ai_svc.responder = fake_ai_svc.budget_refusal
    with pytest.raises(GenerationBudgetRefused) as err:
        await _call(make_learner_scope())
    assert err.value.tenant_id == "t_1"
    assert err.value.details["capCents"] == 8000
    assert len(fake_ai_svc.requests) == 1
    refused = [a for a in fake_ai_svc.audits if a["event_type"] == "BRAIN_GENERATION_REFUSED"]
    assert refused and refused[0]["details"]["code"] == "quota-exhausted"
    assert refused[0]["details"]["retryable"] is False
    assert not [a for a in fake_ai_svc.audits if a["event_type"] == "BRAIN_GENERATION_SERVED"]
    http = http_exception_for(err.value, request_id="req-test-0001")
    assert http.status_code == 429
    assert http.detail["code"] == "quota-exhausted" and http.detail["retryable"] is False


@pytest.mark.parametrize(
    ("responder", "reason", "status", "retryable"),
    [
        ("server_error", "http_5xx", 503, True),
        ("gateway_timeout", "http_5xx", 504, True),
        ("malformed_json", "malformed_response", 200, False),
        ("partial_stream", "transport_error", None, True),
        ("socket_timeout", "timeout", None, True),
        ("unreachable", "unreachable", None, True),
        ("contract_rejected", "schema_mismatch", 422, False),
        ("bad_token", "unauthorized", 401, False),
    ],
)
@pytest.mark.asyncio
async def test_each_failure_is_one_request_and_nothing_served(
    fake_ai_svc, responder, reason, status, retryable
):
    assert reason in UNAVAILABLE_REASONS
    fake_ai_svc.responder = getattr(fake_ai_svc, responder)
    with pytest.raises(GenerationUnavailable) as err:
        await _call(make_learner_scope())
    assert err.value.reason == reason
    assert err.value.status == status
    assert err.value.retryable is retryable
    assert len(fake_ai_svc.requests) == 1, "the client never retries on its own"
    failed = [a for a in fake_ai_svc.audits if a["event_type"] == "BRAIN_GENERATION_FAILED"]
    assert failed and failed[0]["details"]["reason"] == reason
    assert not [a for a in fake_ai_svc.audits if a["event_type"] == "BRAIN_GENERATION_SERVED"]
    http = http_exception_for(err.value, request_id="req-test-0001")
    assert http.status_code == (503 if retryable else 502)
    assert http.detail["code"] == "dependency-unavailable"
    assert http.detail["reason"] == reason
    assert http.detail["retryable"] is retryable


@pytest.mark.asyncio
async def test_ai_svc_tenant_refusal_is_a_refusal_not_an_outage(fake_ai_svc):
    fake_ai_svc.responder = fake_ai_svc.tenant_refused
    with pytest.raises(GenerationRefused) as err:
        await _call(make_learner_scope())
    assert err.value.code == "tenant-scope-violation"
    assert err.value.http_status == 403
    assert len(fake_ai_svc.requests) == 1


@pytest.mark.parametrize(
    "mutate",
    [
        lambda p: p["attribution"].__setitem__("model_family", VENDOR_MODEL_ID),
        lambda p: p["attribution"].__setitem__("model_family", "claude-haiku-4-5"),
        lambda p: p["attribution"].__setitem__("request_id", "req-other"),
        lambda p: p.__setitem__("request_id", "req-other"),
        lambda p: p["attribution"].__setitem__("fallback_class", "vendor_outage"),
        lambda p: p["attribution"].__setitem__("route", "direct"),
        lambda p: p["attribution"].pop("model_version_hash"),
        lambda p: p.__setitem__("attribution", None),
        lambda p: p.__setitem__("text", None),
        lambda p: p.__setitem__("schema_version", "aivo.brain-generate.v0"),
    ],
)
@pytest.mark.asyncio
async def test_answer_shape_violations_are_never_accepted(fake_ai_svc, mutate):
    import httpx

    def responder(request, body):
        payload = fake_ai_svc.served_payload(body)
        mutate(payload)
        return httpx.Response(200, json=payload)

    fake_ai_svc.responder = responder
    with pytest.raises(GenerationUnavailable) as err:
        await _call(make_learner_scope())
    assert err.value.reason in ("malformed_response", "schema_mismatch")
    assert err.value.retryable is False
    assert not [a for a in fake_ai_svc.audits if a["event_type"] == "BRAIN_GENERATION_SERVED"]


def test_fallback_vocabulary_is_closed_and_http_mapping_for_refusals():
    assert FALLBACK_CLASSES == (
        "none",
        "self_hosted_unavailable",
        "self_hosted_unconfigured",
        "breaker",
        "provider_error",
        "unknown",
    )
    http = http_exception_for(GenerationRefused("consent-missing", "no consent"), request_id="r")
    assert http.status_code == 403
    assert http.detail == {
        "code": "consent-missing",
        "message": "no consent",
        "retryable": False,
        "requestId": "r",
    }
    generic = http_exception_for(RuntimeError("boom"), request_id="r")
    assert generic.status_code == 503 and generic.detail["code"] == "dependency-unavailable"


def test_grants_are_immutable_records():
    from dataclasses import FrozenInstanceError

    grant = LearnerGrant("lr_1", "t_1", "parent_1", "PARENT")
    with pytest.raises(FrozenInstanceError):
        grant.tenant_id = "t_other"  # type: ignore[misc]
    op = OperatorGrant("admin_1", "PLATFORM_ADMIN", None, "operator-playground")
    with pytest.raises(FrozenInstanceError):
        op.budget_tenant_id = "t_1"  # type: ignore[misc]
