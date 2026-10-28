"""AIVO-engine-only routing: the owned plane serves, or the request refuses.

The launch posture (owned inference, fail-closed): every completion runs on
the AIVO Adaptive Intelligence Engine's serving plane. There is no hosted
cascade behind it any more — when the plane cannot serve, the gateway raises
the typed ``SelfHostedUnavailable`` (routes answer a retryable 503) instead
of handing learner traffic to a vendor SDK.

What these tests pin:
  * an unavailable plane refuses — the vendor SDK is never called;
  * a live deployment is served with the same configuration;
  * unset default / kill switch halt the plane WITHOUT restoring vendor
    egress — refusal, not fallback;
  * a hosted id anywhere in an explicit chain is refused outright;
  * streaming is a TypeError, never an unreceipted provider stream.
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

from ai_svc.routing.errors import SelfHostedUnavailable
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
async def test_unavailable_plane_refuses_instead_of_vendor_egress(monkeypatch):
    # No deployment can serve: the request refuses with the typed error and
    # the vendor SDK is never called — fail-closed, not fall-back.
    _enable_default(monkeypatch)
    hosted_calls: list[str] = []
    _stub_hosted(monkeypatch, hosted_calls)
    _stub_plane(monkeypatch, None)

    with pytest.raises(SelfHostedUnavailable):
        await llm_gateway.generate_completion(system_prompt="s", user_prompt="u", tenant_id=None)

    assert hosted_calls == []
    assert self_hosted_route.routing_counters()["fell_back"] >= 1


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
async def test_unset_default_refuses_without_touching_a_vendor(monkeypatch):
    # With the plane entirely unconfigured there is nothing that may serve:
    # the request refuses, the vendor SDK is never consulted, and the AIVO
    # tally stays untouched.
    hosted_calls: list[str] = []
    _stub_hosted(monkeypatch, hosted_calls)

    with pytest.raises(SelfHostedUnavailable):
        await llm_gateway.generate_completion(system_prompt="s", user_prompt="u", tenant_id=None)

    assert hosted_calls == []
    assert self_hosted_route.routing_counters() == {
        "attempted": 0,
        "served": 0,
        "fell_back": 0,
        "suppressed": 0,
        "halted_skips": 0,
        "not_in_rollout": 0,
    }


@pytest.mark.asyncio
async def test_the_kill_switch_halts_the_plane_without_authorizing_vendor_egress(monkeypatch):
    # The kill switch stops plane attempts; it does NOT reopen the hosted
    # cascade — there is no vendor path left to restore.
    _enable_default(monkeypatch)
    monkeypatch.setenv("AIVO_SELF_HOSTED_FIRST", "off")
    hosted_calls: list[str] = []
    _stub_hosted(monkeypatch, hosted_calls)

    with pytest.raises(SelfHostedUnavailable):
        await llm_gateway.generate_completion(system_prompt="s", user_prompt="u", tenant_id=None)

    assert hosted_calls == []
    assert self_hosted_route.routing_counters()["attempted"] == 0


@pytest.mark.asyncio
async def test_chat_path_is_served_by_the_same_owned_plane(monkeypatch):
    _enable_default(monkeypatch)
    hosted_calls: list[str] = []
    _stub_hosted(monkeypatch, hosted_calls)
    _stub_plane(
        monkeypatch,
        {"output": "aivo answer", "deploymentId": "dep_1", "stage": "production"},
    )

    result, served_model = await llm_gateway.generate_chat_completion(
        messages=[{"role": "system", "content": "s"}, {"role": "user", "content": "u"}],
        tenant_id=None,
    )
    assert result["self_hosted"] is True
    assert served_model == "aivo-educore"
    assert hosted_calls == []


@pytest.mark.asyncio
async def test_streaming_requests_are_refused_not_shimmed(monkeypatch):
    # CC-07 follow-up (NEW-AI-SVC-STREAM-PATH-UNRECEIPTED): the streaming
    # branch that handed back the raw provider stream — no receipt, no
    # ledger record, no self-hosted-first routing — is gone. ``stream`` is
    # not a parameter any more, so a caller cannot reach the hosted cascade
    # unreceipted; the request never touches the provider.
    _enable_default(monkeypatch)
    hosted_calls: list[str] = []
    _stub_hosted(monkeypatch, hosted_calls)

    with pytest.raises(TypeError):
        await llm_gateway.generate_chat_completion(
            messages=[{"role": "user", "content": "u"}], stream=True, tenant_id=None
        )
    assert hosted_calls == []
    assert self_hosted_route.routing_counters()["attempted"] == 0


@pytest.mark.asyncio
async def test_a_hosted_id_in_an_explicit_chain_is_refused_outright(monkeypatch):
    # A hosted id anywhere in a caller's chain is a refusal before any model
    # is tried — never a routing instruction, never a LiteLLM call.
    hosted_calls: list[str] = []
    _stub_hosted(monkeypatch, hosted_calls)

    with pytest.raises(SelfHostedUnavailable) as err:
        await llm_gateway.generate_completion(
            system_prompt="s",
            user_prompt="u",
            model_chain=["aivo-educore", "anthropic/claude-haiku-4-5"],
            tenant_id=None,
        )
    assert {"model": "anthropic/claude-haiku-4-5", "outcome": "refused_hosted_entry"} in err.value.attempted
    assert hosted_calls == []
