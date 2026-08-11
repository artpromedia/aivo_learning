"""AIVO-engine-first routing with an Anthropic-first hosted fallback.

The interim posture until an AIVO model is trained (GL-A8-7 remainder):
with AIVO_SELF_HOSTED_DEFAULT_MODEL set, EVERY completion tries the AIVO
Adaptive Intelligence Engine's serving plane first, and any problem there
falls back to the hosted cascade — whose first entries are the Anthropic
models, so "fall back to Anthropic" is the cascade's own ordering, not a
special case.

What these tests pin:
  * the default AIVO model heads the chain without being allowlisted;
  * an unavailable plane (today's reality — nothing is trained) falls back
    to the FIRST hosted model, and the learner request still succeeds;
  * an AIVO id is NEVER handed to the vendor SDK;
  * a live deployment is served the moment it exists, same config;
  * unset (the default) is byte-identical prior behavior.
"""
import sys
import types

import pytest

# The gateway imports litellm at module level; a stub keeps these tests
# independent of the vendor SDK's native deps (same pattern as
# test_llm_upstream_timeout.py).
try:  # pragma: no cover - depends on the toolchain
    import litellm  # noqa: F401
except BaseException:
    stub = types.ModuleType("litellm")
    stub.set_verbose = False
    sys.modules.setdefault("litellm", stub)

from ai_svc.services import llm_gateway, self_hosted_route

# The claim under test is "the hosted cascade's own head serves the
# fallback", not a particular model generation — pin to the cascade itself
# so a tier move in MODEL_PRIORITY cannot silently invalidate these tests.
CASCADE_HEAD = llm_gateway.MODEL_PRIORITY[0]


@pytest.fixture(autouse=True)
def _clean(monkeypatch):
    for var in (
        "AIVO_SELF_HOSTED_FIRST",
        "AIVO_SELF_HOSTED_MODELS",
        "AIVO_SELF_HOSTED_DEFAULT_MODEL",
        "AIVO_SELF_HOSTED_RETRY_SECONDS",
        "AIVO_MODEL_GATEWAY_URL",
        "INTERNAL_SERVICE_TOKEN",
    ):
        monkeypatch.delenv(var, raising=False)
    self_hosted_route._reset_counters_for_tests()
    yield
    self_hosted_route._reset_counters_for_tests()


def _enable_default(monkeypatch, model="aivo-educore"):
    monkeypatch.setenv("AIVO_MODEL_GATEWAY_URL", "http://model-serving.svc")
    monkeypatch.setenv("AIVO_SELF_HOSTED_DEFAULT_MODEL", model)


class _Usage:
    prompt_tokens = 10
    completion_tokens = 5


class _Choice:
    def __init__(self, text):
        self.message = types.SimpleNamespace(content=text)


class _HostedResponse:
    def __init__(self, text):
        self.choices = [_Choice(text)]
        self.usage = _Usage()


def _stub_hosted(monkeypatch, calls):
    """Capture every model handed to the vendor SDK; answer as the provider."""

    async def fake_acompletion(**kwargs):
        calls.append(kwargs["model"])
        return _HostedResponse("hosted answer")

    monkeypatch.setattr(llm_gateway.litellm, "acompletion", fake_acompletion)


def _stub_plane(monkeypatch, result):
    """Stand in for the AIVO serving plane (model-serving-svc)."""

    async def fake_try(model_id, payload, tenant_id=None):
        if isinstance(result, dict):
            self_hosted_route._counters["attempted"] += 1
            self_hosted_route._counters["served"] += 1
            return result
        self_hosted_route._counters["attempted"] += 1
        self_hosted_route._counters["fell_back"] += 1
        return None

    monkeypatch.setattr(llm_gateway, "try_self_hosted", fake_try)


@pytest.mark.asyncio
async def test_unavailable_plane_falls_back_to_the_first_anthropic_model(monkeypatch):
    # Today's reality: no AIVO model is trained, so the plane cannot serve.
    _enable_default(monkeypatch)
    hosted_calls: list[str] = []
    _stub_hosted(monkeypatch, hosted_calls)
    _stub_plane(monkeypatch, None)

    result = await llm_gateway.generate_completion(
        system_prompt="s", user_prompt="u", tenant_id=None
    )

    # The learner request succeeded, served by the hosted cascade — whose
    # head is Anthropic. The AIVO id never reached the vendor SDK.
    assert result["content"] == "hosted answer"
    assert result["model"] == CASCADE_HEAD
    assert hosted_calls == [CASCADE_HEAD]
    assert self_hosted_route.routing_counters()["fell_back"] == 1


@pytest.mark.asyncio
async def test_a_live_deployment_is_served_first_with_the_same_config(monkeypatch):
    # The moment a trained model is deployed, the identical configuration
    # serves it — no code change, no flag flip.
    _enable_default(monkeypatch)
    hosted_calls: list[str] = []
    _stub_hosted(monkeypatch, hosted_calls)
    _stub_plane(
        monkeypatch,
        {"output": "aivo answer", "deploymentId": "dep_1", "stage": "production"},
    )

    result = await llm_gateway.generate_completion(
        system_prompt="s", user_prompt="u", tenant_id=None
    )

    assert result["self_hosted"] is True
    assert result["model"] == "aivo-educore"
    assert result["deployment_id"] == "dep_1"
    # No vendor egress at all on this request.
    assert hosted_calls == []


@pytest.mark.asyncio
async def test_unset_default_is_byte_identical_prior_behavior(monkeypatch):
    hosted_calls: list[str] = []
    _stub_hosted(monkeypatch, hosted_calls)

    result = await llm_gateway.generate_completion(
        system_prompt="s", user_prompt="u", tenant_id=None
    )

    assert result["model"] == CASCADE_HEAD
    # No AIVO attempt was ever made — the tally is untouched.
    assert self_hosted_route.routing_counters() == {
        "attempted": 0, "served": 0, "fell_back": 0, "suppressed": 0,
        "halted_skips": 0, "not_in_rollout": 0,
    }


@pytest.mark.asyncio
async def test_the_kill_switch_restores_hosted_only_routing(monkeypatch):
    _enable_default(monkeypatch)
    monkeypatch.setenv("AIVO_SELF_HOSTED_FIRST", "off")
    hosted_calls: list[str] = []
    _stub_hosted(monkeypatch, hosted_calls)

    result = await llm_gateway.generate_completion(
        system_prompt="s", user_prompt="u", tenant_id=None
    )
    assert result["model"] == CASCADE_HEAD
    assert self_hosted_route.routing_counters()["attempted"] == 0


@pytest.mark.asyncio
async def test_chat_path_gets_the_same_default_first_fallback(monkeypatch):
    _enable_default(monkeypatch)
    hosted_calls: list[str] = []
    _stub_hosted(monkeypatch, hosted_calls)
    _stub_plane(monkeypatch, None)

    result, served_model = await llm_gateway.generate_chat_completion(
        messages=[{"role": "system", "content": "s"}, {"role": "user", "content": "u"}],
        tenant_id=None,
    )
    assert result["content"] == "hosted answer"
    assert served_model == CASCADE_HEAD
    assert hosted_calls == [CASCADE_HEAD]


@pytest.mark.asyncio
async def test_streaming_requests_skip_the_plane_honestly(monkeypatch):
    # The self-hosted invoke surface is request/response; a stream caller
    # handed a non-stream body would break. Streams go straight to the
    # hosted cascade rather than through a shim.
    _enable_default(monkeypatch)
    hosted_calls: list[str] = []

    async def fake_acompletion(**kwargs):
        hosted_calls.append(kwargs["model"])
        if kwargs.get("stream"):
            return "stream-handle"
        return _HostedResponse("hosted answer")

    monkeypatch.setattr(llm_gateway.litellm, "acompletion", fake_acompletion)

    stream_handle, served_model = await llm_gateway.generate_chat_completion(
        messages=[{"role": "user", "content": "u"}], stream=True, tenant_id=None
    )
    # The gateway hands back the provider coroutine as the stream handle by
    # design; dispose of it so the test does not leak an unawaited coroutine.
    stream_handle.close()
    assert served_model == CASCADE_HEAD
    assert self_hosted_route.routing_counters()["attempted"] == 0


@pytest.mark.asyncio
async def test_an_aivo_id_in_an_explicit_chain_never_reaches_the_vendor_sdk(monkeypatch):
    # Even with self-hosted routing entirely unconfigured, an AIVO family id
    # in a caller's chain is skipped, not sent to LiteLLM.
    hosted_calls: list[str] = []
    _stub_hosted(monkeypatch, hosted_calls)

    result = await llm_gateway.generate_completion(
        system_prompt="s",
        user_prompt="u",
        model_chain=["aivo-educore", "anthropic/claude-haiku-4-5"],
        tenant_id=None,
    )
    assert result["model"] == "anthropic/claude-haiku-4-5"
    assert hosted_calls == ["anthropic/claude-haiku-4-5"]
