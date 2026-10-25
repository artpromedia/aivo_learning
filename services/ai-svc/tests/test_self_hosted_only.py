"""B08: self_hosted_only inference is the default, and it fails closed.

Every failure of the self-hosted plane is a typed unavailable state; nothing
falls back to a vendor and LiteLLM is never called with a hosted id. Learner
calls carry the full gateway application contract (SERVING_GUARDRAILS.md §4):
curriculumScope + curriculumReferences from curriculum-svc (B21), known
identifiers, and trafficDataClass real_learner.
"""

from __future__ import annotations

import time

import httpx
import pytest

import ai_svc.routes.generate as generate_mod
from ai_svc.services import inference_policy, llm_gateway, self_hosted_route
from ai_svc.services.ai_errors import HostedProviderForbidden, SelfHostedUnavailable
from tests.b08_fakes import (
    LEARNER,
    FakeNetwork,
    app_with,
    envelope,
    install_network,
    math_references_response,
    no_rai,
    record_litellm,
    served_body,
    tutor_chat_body,
    unsupported_references_response,
)


@pytest.fixture(autouse=True)
def _reset():
    self_hosted_route._reset_counters_for_tests()
    yield
    self_hosted_route._reset_counters_for_tests()


@pytest.fixture
def chat(monkeypatch):
    no_rai(monkeypatch)
    return app_with(generate_mod.router)


def _post_chat(chat, **over):
    return chat.post(
        "/api/ai/tutor/chat",
        json=tutor_chat_body(**over),
        headers={"x-aivo-learner-id": LEARNER},
    )


# ── fail closed ──────────────────────────────────────────────────────────


def test_gateway_timeout_is_503_and_litellm_is_never_called(monkeypatch, chat):
    net = install_network(
        monkeypatch,
        FakeNetwork(
            gateway=httpx.ReadTimeout("gateway timed out"),
            curriculum=httpx.Response(200, json=math_references_response()),
        ),
    )
    litellm_calls = record_litellm(monkeypatch)

    res = _post_chat(chat)

    assert res.status_code == 503
    assert res.json() == {"code": "ai.temporarily_unavailable"}
    assert litellm_calls == []
    assert len(net.gateway_calls()) == 1
    assert self_hosted_route.routing_counters()["fell_back"] == 1


def test_canary_halt_is_503_not_hosted(monkeypatch, chat):
    net = install_network(
        monkeypatch,
        FakeNetwork(
            gateway=httpx.Response(200, json=served_body()),
            curriculum=httpx.Response(200, json=math_references_response()),
        ),
    )
    litellm_calls = record_litellm(monkeypatch)
    self_hosted_route._halted_until["aivo-tutor"] = time.monotonic() + 600

    res = _post_chat(chat)

    assert res.status_code == 503
    assert res.json() == {"code": "ai.temporarily_unavailable"}
    assert net.gateway_calls() == []
    assert litellm_calls == []
    assert self_hosted_route.routing_counters()["halted_skips"] == 1


def test_rollout_bucket_outside_the_canary_is_503(monkeypatch, chat):
    net = install_network(
        monkeypatch,
        FakeNetwork(
            gateway=httpx.Response(200, json=served_body()),
            curriculum=httpx.Response(200, json=math_references_response()),
        ),
    )
    litellm_calls = record_litellm(monkeypatch)
    monkeypatch.setenv("AIVO_SELF_HOSTED_ROLLOUT_PERCENT_AIVO_TUTOR", "0")

    res = _post_chat(chat)

    assert res.status_code == 503
    assert res.json() == {"code": "ai.temporarily_unavailable"}
    assert net.gateway_calls() == []
    assert litellm_calls == []
    assert self_hosted_route.routing_counters()["not_in_rollout"] == 1


def test_missing_workload_token_in_production_is_503(monkeypatch, chat):
    install_network(
        monkeypatch,
        FakeNetwork(
            gateway=httpx.Response(200, json=served_body()),
            curriculum=httpx.Response(200, json=math_references_response()),
        ),
    )
    litellm_calls = record_litellm(monkeypatch)
    monkeypatch.setenv("APP_ENV", "production")
    monkeypatch.delenv("AIVO_WORKLOAD_TOKEN_FILE", raising=False)

    res = _post_chat(chat)

    assert res.status_code == 503
    assert litellm_calls == []


def test_no_binding_503_from_the_gateway_is_503(monkeypatch, chat):
    install_network(
        monkeypatch,
        FakeNetwork(
            gateway=httpx.Response(503, json=envelope("unavailable", ["no-active-binding"])),
            curriculum=httpx.Response(200, json=math_references_response()),
        ),
    )
    litellm_calls = record_litellm(monkeypatch)
    res = _post_chat(chat)
    assert res.status_code == 503
    assert res.json() == {"code": "ai.temporarily_unavailable"}
    assert litellm_calls == []


def test_no_gateway_configured_is_503(monkeypatch, chat):
    install_network(monkeypatch, FakeNetwork())
    monkeypatch.delenv("AIVO_MODEL_GATEWAY_URL")
    record_litellm(monkeypatch)
    res = _post_chat(chat)
    assert res.status_code == 503
    assert res.json() == {"code": "ai.temporarily_unavailable"}


def test_litellm_call_site_refuses_a_hosted_id(monkeypatch):
    record_litellm(monkeypatch)
    with pytest.raises(HostedProviderForbidden):
        import asyncio

        asyncio.run(llm_gateway._invoke_litellm(model="anthropic/claude-opus-5", messages=[]))


# ── served path: the full application contract ───────────────────────────


def test_served_turn_sends_scope_references_identifiers_and_traffic_class(monkeypatch, chat):
    net = install_network(
        monkeypatch,
        FakeNetwork(
            gateway=httpx.Response(200, json=served_body()),
            curriculum=httpx.Response(200, json=math_references_response()),
        ),
    )
    litellm_calls = record_litellm(monkeypatch)

    res = _post_chat(chat)

    assert res.status_code == 200, res.text
    assert res.json()["response"] == "Let's round 347 together."
    assert res.json()["model"] == "aivo-tutor"
    assert litellm_calls == []

    (grounding_request,) = net.curriculum_calls()
    assert grounding_request["subject"] == "math"
    assert grounding_request["gradeBand"] == "3-5"
    assert grounding_request["language"] == "en"
    assert grounding_request["jurisdiction"] == "US"
    assert "curriculum" not in grounding_request  # the provider fills it in
    assert "round 347" in grounding_request["query"]

    (payload,) = net.gateway_calls()
    provider = math_references_response()
    # Passed through UNCHANGED (full CCSS notation, provider-filled curriculum).
    assert payload["curriculumScope"] == provider["scope"]
    assert payload["curriculumReferences"] == provider["references"]
    assert payload["trafficDataClass"] == "real_learner"
    assert {"Ada Lovelace", "parent@example.com", LEARNER} <= set(payload["knownIdentifiers"])
    assert "round 347" in payload["prompt"]


def test_unsupported_coverage_is_422_without_calling_the_gateway(monkeypatch, chat):
    scope = {"subject": "science", "gradeBand": "3-5", "language": "en", "jurisdiction": "US", "curriculum": None}
    net = install_network(
        monkeypatch,
        FakeNetwork(
            gateway=httpx.Response(200, json=served_body()),
            curriculum=httpx.Response(200, json=unsupported_references_response(scope)),
        ),
    )
    res = _post_chat(chat, tutor_sku="ADDON_TUTOR_SCIENCE")
    assert res.status_code == 422
    assert res.json() == {"code": "ai.unsupported_scope", "scope": scope}
    assert net.gateway_calls() == []


def test_supported_cell_with_no_references_is_unsupported_too(monkeypatch, chat):
    net = install_network(
        monkeypatch,
        FakeNetwork(
            gateway=httpx.Response(200, json=served_body()),
            curriculum=httpx.Response(200, json=math_references_response(references=[])),
        ),
    )
    res = _post_chat(chat)
    assert res.status_code == 422
    assert res.json()["code"] == "ai.unsupported_scope"
    assert net.gateway_calls() == []


def test_incomplete_scope_never_reaches_curriculum_or_gateway(monkeypatch, chat):
    net = install_network(monkeypatch, FakeNetwork(gateway=httpx.Response(200, json=served_body())))
    body = tutor_chat_body()
    body["brain_context"].pop("grade")
    res = chat.post("/api/ai/tutor/chat", json=body, headers={"x-aivo-learner-id": LEARNER})
    assert res.status_code == 422
    assert res.json()["code"] == "ai.unsupported_scope"
    assert net.calls == []


def test_grounding_provider_down_is_503_and_no_gateway_call(monkeypatch, chat):
    net = install_network(
        monkeypatch,
        FakeNetwork(gateway=httpx.Response(200, json=served_body()), curriculum=httpx.Response(503, json={})),
    )
    res = _post_chat(chat)
    assert res.status_code == 503
    assert res.json() == {"code": "ai.temporarily_unavailable"}
    assert net.gateway_calls() == []


def test_tampered_reference_digest_is_refused_before_the_gateway(monkeypatch, chat):
    tampered = math_references_response()
    tampered["references"][0]["passage"] += " (edited)"
    net = install_network(
        monkeypatch,
        FakeNetwork(gateway=httpx.Response(200, json=served_body()), curriculum=httpx.Response(200, json=tampered)),
    )
    res = _post_chat(chat)
    assert res.status_code == 503
    assert net.gateway_calls() == []


# ── gateway envelopes → frontend contract ────────────────────────────────


def test_gateway_refusal_maps_to_ai_refused_with_the_learner_safe_message(monkeypatch, chat):
    message = "I can't share other people's contact details. Let's get back to rounding."
    install_network(
        monkeypatch,
        FakeNetwork(
            gateway=httpx.Response(422, json=envelope("refused", ["privacy.cross_learner_request"], message)),
            curriculum=httpx.Response(200, json=math_references_response()),
        ),
    )
    litellm_calls = record_litellm(monkeypatch)
    res = _post_chat(chat)
    assert res.status_code == 422
    assert res.json() == {
        "code": "ai.refused",
        "reasonCodes": ["privacy.cross_learner_request"],
        "message": message,
    }
    assert litellm_calls == []


def test_gateway_unsupported_maps_to_ai_unsupported_scope(monkeypatch, chat):
    install_network(
        monkeypatch,
        FakeNetwork(
            gateway=httpx.Response(422, json=envelope("unsupported", ["grounding.unsupported_curriculum"])),
            curriculum=httpx.Response(200, json=math_references_response()),
        ),
    )
    res = _post_chat(chat)
    assert res.status_code == 422
    assert res.json() == {"code": "ai.unsupported_scope", "scope": math_references_response()["scope"]}


def test_gateway_references_required_503_is_temporarily_unavailable(monkeypatch, chat):
    install_network(
        monkeypatch,
        FakeNetwork(
            gateway=httpx.Response(503, json=envelope("unavailable", ["grounding.references_required"])),
            curriculum=httpx.Response(200, json=math_references_response()),
        ),
    )
    res = _post_chat(chat)
    assert res.status_code == 503
    assert res.json() == {"code": "ai.temporarily_unavailable"}


# ── model selection ──────────────────────────────────────────────────────


def test_agent_tiers_resolve_to_aivo_ids_only(monkeypatch):
    from ai_svc.agent.tiering import tier_chain

    monkeypatch.setenv("AIVO_AGENT_MODELS_PLAN", "anthropic/claude-opus-5,aivo-reasoner")
    for tier in ("decision", "teach", "plan"):
        chain = tier_chain(tier)
        assert chain and all(m.startswith("aivo-") for m in chain)
        assert "aivo-reasoner" not in chain
    assert llm_gateway.model_priority() == ["aivo-tutor"]
    assert llm_gateway.vision_model_priority() == ["aivo-tutor"]


def test_aivo_reasoner_and_educore_are_never_selected(monkeypatch):
    net = install_network(monkeypatch, FakeNetwork(gateway=httpx.Response(200, json=served_body())))
    import asyncio

    for pin in ("aivo-reasoner", "aivo-educore", "anthropic/claude-opus-5"):
        result = asyncio.run(
            llm_gateway.generate_completion(system_prompt="s", user_prompt="u", preferred_model=pin)
        )
        assert result["model"] == "aivo-tutor"
    assert [url.rsplit("/v1/", 1)[1] for url, _ in net.calls] == ["aivo-tutor/invoke"] * 3
    monkeypatch.setenv("AIVO_SERVING_MODEL", "aivo-reasoner")
    assert inference_policy.serving_model() == "aivo-tutor"
    with pytest.raises(SelfHostedUnavailable):
        asyncio.run(self_hosted_route.invoke_self_hosted_strict("aivo-reasoner", {"prompt": "x"}))


def test_dual_model_routing_never_reaches_the_reasoner_pool(monkeypatch):
    net = install_network(monkeypatch, FakeNetwork(gateway=httpx.Response(200, json=served_body())))
    monkeypatch.setenv("AIVO_FEATURE_DUAL_MODEL_ROUTING", "true")
    monkeypatch.setenv("AIVO_DUAL_MODEL_ROLLOUT_STAGE", "ga")
    from ai_svc.routing import signals as routing_signals

    routing = routing_signals.for_brain(
        purpose="iep_draft", tenant_id="t", learner_id=None, has_context=False
    )
    import asyncio

    result = asyncio.run(
        llm_gateway.generate_completion(system_prompt="s", user_prompt="u", routing=routing)
    )
    assert result["model"] == "aivo-tutor"
    assert all("/aivo-reasoner/" not in url for url, _ in net.calls)


def test_vision_without_a_bound_image_model_is_processor_unavailable(monkeypatch):
    from ai_svc.routes import homework

    net = install_network(monkeypatch, FakeNetwork(gateway=httpx.Response(200, json=served_body())))
    client = app_with(homework.router)
    res = client.post(
        "/api/ai/homework/ocr",
        json={"image_base64": _PNG_B64, "mime_type": "image/png", "tenant_id": "tenant-1"},
        headers={"x-aivo-learner-id": LEARNER},
    )
    assert res.status_code == 503
    assert res.json() == {"code": "ai.processor_unavailable", "feature": "vision"}
    assert net.calls == []


# 1x1 transparent PNG.
_PNG_B64 = (
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII="
)


# ── mode and boot ────────────────────────────────────────────────────────


def test_self_hosted_only_is_the_default_and_hybrid_needs_a_local_machine():
    assert inference_policy.inference_mode({}) == "self_hosted_only"
    assert inference_policy.inference_mode({"AIVO_INFERENCE_MODE": "hybrid"}) == "self_hosted_only"
    assert (
        inference_policy.inference_mode({"AIVO_INFERENCE_MODE": "hybrid", "AIVO_ENV": "staging"})
        == "self_hosted_only"
    )
    assert (
        inference_policy.inference_mode({"AIVO_INFERENCE_MODE": "hybrid", "AIVO_ENV": "local"})
        == "hybrid"
    )


def test_boot_with_anthropic_key_in_production_refuses():
    from ai_svc.main import assert_no_hosted_providers

    with pytest.raises(RuntimeError, match="ANTHROPIC_API_KEY"):
        assert_no_hosted_providers({"NODE_ENV": "production", "ANTHROPIC_API_KEY": "sk-ant-xyz"})
    with pytest.raises(RuntimeError, match="AIVO_INFERENCE_MODE"):
        assert_no_hosted_providers({"AIVO_ENV": "staging", "AIVO_INFERENCE_MODE": "hybrid"})
    assert_no_hosted_providers({"NODE_ENV": "production", "AIVO_INFERENCE_MODE": "self_hosted_only"})
