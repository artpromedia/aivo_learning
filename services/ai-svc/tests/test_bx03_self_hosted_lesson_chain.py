"""BX03 item 1 — content generation is self-hosted only.

Pins, with the same stubbing pattern as test_llm_gateway_plane_contract.py
(no HTTP servers):

  * the lesson-generation ladder env parse + default;
  * the BOOT REFUSAL: any hosted (non-aivo) entry in
    AIVO_LESSON_GENERATION_MODEL_CHAIN refuses to boot, in every environment,
    with no opt-out;
  * generate_completion_self_hosted serves from the plane, declares the
    traffic class on every plane payload, and NEVER calls the hosted SDK —
    when nothing self-hosted serves it raises the typed
    SelfHostedUnavailable whose envelope is retryable and names the
    attempted ladder;
  * a plane guardrail refusal stays terminal (C11), exactly as on the
    legacy path.
"""

import sys
import types

import pytest

try:  # pragma: no cover - depends on the toolchain
    import litellm  # noqa: F401
except BaseException:
    stub = types.ModuleType("litellm")
    stub.set_verbose = False
    sys.modules.setdefault("litellm", stub)

from ai_svc.main import assert_lesson_generation_chain_self_hosted
from ai_svc.routing.errors import SelfHostedUnavailable
from ai_svc.routing.orchestrator import RoutingContext
from ai_svc.routing.taxonomy import RoutingSignals
from ai_svc.services import llm_gateway, self_hosted_route
from ai_svc.services.self_hosted_route import (
    DEFAULT_LESSON_GENERATION_CHAIN,
    lesson_generation_model_chain,
)


@pytest.fixture(autouse=True)
def _clean(monkeypatch):
    for var in (
        "AIVO_SELF_HOSTED_FIRST",
        "AIVO_SELF_HOSTED_MODELS",
        "AIVO_SELF_HOSTED_DEFAULT_MODEL",
        "AIVO_SELF_HOSTED_RETRY_SECONDS",
        "AIVO_MODEL_GATEWAY_URL",
        "AIVO_LESSON_GENERATION_MODEL_CHAIN",
        "INTERNAL_SERVICE_TOKEN",
    ):
        monkeypatch.delenv(var, raising=False)
    self_hosted_route._reset_counters_for_tests()
    yield
    self_hosted_route._reset_counters_for_tests()


def _routing(synthetic=False):
    return RoutingContext(
        signals=RoutingSignals(
            task_type="lesson_delivery",
            subject="math",
            grade_band="3-5",
            functioning_level="STANDARD",
            tenancy_kind="b2c_family",
            surface="learner_app",
        ),
        delivery_level="3",
        is_synthetic=synthetic,
    )


def _enable_plane(monkeypatch, models="aivo-educore,aivo-tutor,aivo-reasoner"):
    monkeypatch.setenv("AIVO_MODEL_GATEWAY_URL", "http://model-serving.svc")
    monkeypatch.setenv("AIVO_SELF_HOSTED_MODELS", models)


def _stub_hosted(monkeypatch, calls):
    async def fake_acompletion(**kwargs):
        calls.append(kwargs)
        raise AssertionError("hosted SDK must never be reached by the lesson chain")

    monkeypatch.setattr(llm_gateway.litellm, "acompletion", fake_acompletion)


def _stub_plane(monkeypatch, result_by_model):
    """Serve `result_by_model[model]` (None = honest unavailable)."""
    captured: list[tuple[str, dict]] = []

    async def fake_try(model_id, payload, tenant_id=None):
        captured.append((model_id, payload))
        self_hosted_route._counters["attempted"] += 1
        result = result_by_model.get(model_id)
        if isinstance(result, dict):
            self_hosted_route._counters["served"] += 1
            return result
        self_hosted_route._counters["fell_back"] += 1
        return None

    monkeypatch.setattr(llm_gateway, "try_self_hosted", fake_try)
    return captured


PLANE_RESULT = {
    "output": {"text": "aivo lesson", "usage": {"promptTokens": 3, "completionTokens": 4}},
    "deploymentId": "dep_1",
    "artifactDigest": "sha256:" + "b" * 64,
    "stage": "production",
}


# ── chain env + boot guard ────────────────────────────────────────────────


def test_chain_defaults_to_the_aivo_ladder_and_parses_the_env():
    assert lesson_generation_model_chain({}) == DEFAULT_LESSON_GENERATION_CHAIN
    assert lesson_generation_model_chain(
        {"AIVO_LESSON_GENERATION_MODEL_CHAIN": " aivo-educore , aivo-tutor "}
    ) == ("aivo-educore", "aivo-tutor")


def test_boot_refuses_any_hosted_provider_in_the_chain():
    with pytest.raises(RuntimeError) as err:
        assert_lesson_generation_chain_self_hosted(
            {"AIVO_LESSON_GENERATION_MODEL_CHAIN": "aivo-educore,claude-sonnet-4-5"}
        )
    assert "claude-sonnet-4-5" in str(err.value)
    # NODE_ENV never excuses it — the guard has no environment carve-out.
    with pytest.raises(RuntimeError):
        assert_lesson_generation_chain_self_hosted(
            {
                "AIVO_LESSON_GENERATION_MODEL_CHAIN": "gemini/gemini-3.1-flash",
                "NODE_ENV": "development",
            }
        )
    # The default chain and an all-aivo chain boot fine.
    assert_lesson_generation_chain_self_hosted({})
    assert_lesson_generation_chain_self_hosted(
        {"AIVO_LESSON_GENERATION_MODEL_CHAIN": "aivo-educore"}
    )


# ── serving ───────────────────────────────────────────────────────────────


@pytest.mark.asyncio
async def test_serves_from_the_plane_and_never_touches_the_hosted_sdk(monkeypatch):
    _enable_plane(monkeypatch)
    hosted_calls: list = []
    _stub_hosted(monkeypatch, hosted_calls)
    captured = _stub_plane(monkeypatch, {"aivo-educore": PLANE_RESULT})

    result = await llm_gateway.generate_completion_self_hosted(
        system_prompt="You are Nova.",
        user_prompt="Teach 3.NF.A.1",
        routing=_routing(),
    )
    assert result["content"] == "aivo lesson"
    assert result["model"] == "aivo-educore"
    assert result["self_hosted"] is True
    assert hosted_calls == []
    # F01: every plane payload declares its class; a learner-bound call is
    # the restrictive real_learner.
    assert captured and all(p["trafficDataClass"] == "real_learner" for _, p in captured)


@pytest.mark.asyncio
async def test_synthetic_routing_declares_synthetic_traffic(monkeypatch):
    _enable_plane(monkeypatch)
    _stub_hosted(monkeypatch, [])
    captured = _stub_plane(monkeypatch, {"aivo-educore": PLANE_RESULT})
    await llm_gateway.generate_completion_self_hosted(
        system_prompt="s",
        user_prompt="u",
        routing=_routing(synthetic=True),
    )
    assert captured and all(p["trafficDataClass"] == "synthetic" for _, p in captured)


# ── failing closed ────────────────────────────────────────────────────────


@pytest.mark.asyncio
async def test_unavailable_plane_raises_the_typed_envelope_not_a_hosted_call(monkeypatch):
    _enable_plane(monkeypatch)
    hosted_calls: list = []
    _stub_hosted(monkeypatch, hosted_calls)
    _stub_plane(monkeypatch, {})  # every model honestly unavailable

    with pytest.raises(SelfHostedUnavailable) as err:
        await llm_gateway.generate_completion_self_hosted(
            system_prompt="s", user_prompt="u", routing=_routing()
        )
    assert hosted_calls == []
    envelope = err.value.envelope()
    assert envelope["code"] == "self_hosted_unavailable"
    assert envelope["retryable"] is True
    attempted = envelope["details"]["attempted"]
    assert {e["model"] for e in attempted} >= {"aivo-educore", "aivo-tutor", "aivo-reasoner"}
    assert all(e["outcome"] == "self_hosted_fell_back" for e in attempted)
    assert envelope["details"]["taskType"] == "lesson_delivery"


@pytest.mark.asyncio
async def test_a_hosted_entry_in_an_explicit_chain_is_refused_not_served(monkeypatch):
    _enable_plane(monkeypatch)
    hosted_calls: list = []
    _stub_hosted(monkeypatch, hosted_calls)
    _stub_plane(monkeypatch, {"aivo-educore": PLANE_RESULT})
    with pytest.raises(SelfHostedUnavailable) as err:
        await llm_gateway.generate_completion_self_hosted(
            system_prompt="s",
            user_prompt="u",
            model_chain=["aivo-educore", "claude-sonnet-4-5"],
            routing=_routing(),
        )
    assert hosted_calls == []
    attempted = err.value.envelope()["details"]["attempted"]
    assert attempted == [{"model": "claude-sonnet-4-5", "outcome": "refused_hosted_entry"}]


@pytest.mark.asyncio
async def test_a_plane_guardrail_refusal_stays_terminal(monkeypatch):
    _enable_plane(monkeypatch)
    hosted_calls: list = []
    _stub_hosted(monkeypatch, hosted_calls)
    refusal = {
        "terminalRefusal": True,
        "state": "refused_safety",
        "message": "Let's pick a different question.",
        "reasonCodes": ["guardrail.topic"],
    }
    _stub_plane(monkeypatch, {"aivo-educore": refusal})
    result = await llm_gateway.generate_completion_self_hosted(
        system_prompt="s", user_prompt="u", routing=_routing()
    )
    assert result["refused"] is True
    assert result["refusal_state"] == "refused_safety"
    assert result["content"] == "Let's pick a different question."
    assert hosted_calls == []


@pytest.mark.asyncio
async def test_unconfigured_models_are_skipped_and_reported(monkeypatch):
    # Gateway configured but the allowlist names only aivo-educore: the other
    # ladder entries report skipped_self_hosted_unconfigured, never a vendor.
    _enable_plane(monkeypatch, models="aivo-educore")
    _stub_hosted(monkeypatch, [])
    _stub_plane(monkeypatch, {})
    with pytest.raises(SelfHostedUnavailable) as err:
        await llm_gateway.generate_completion_self_hosted(
            system_prompt="s", user_prompt="u", routing=_routing()
        )
    outcomes = {e["model"]: e["outcome"] for e in err.value.envelope()["details"]["attempted"]}
    assert outcomes["aivo-educore"] == "self_hosted_fell_back"
    assert outcomes["aivo-tutor"] == "skipped_self_hosted_unconfigured"
    assert outcomes["aivo-reasoner"] == "skipped_self_hosted_unconfigured"
