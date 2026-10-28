"""F06d — the legacy self-hosted branches carry the FULL request contract.

Before this fix the legacy branches forwarded only the bare user prompt (or
bare messages) to the serving plane: the system prompt (persona/safety/
format), the caller's output bound, temperature and response schema were
silently dropped, the shipped runtime would have generated from "" on the
chat path, and the learner would have been served `str(dict)` of the
runtime's structured output. These tests pin the repaired contract — the
legacy-plane twin of routing/orchestrator.build_payload — plus the F01
`trafficDataClass` declaration on every plane call from this gateway.

Same stubbing pattern as tests/test_default_first_routing.py: monkeypatch
llm_gateway.try_self_hosted capturing (model, payload), litellm.acompletion
capturing hosted calls; no HTTP servers.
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

from ai_svc.routing.errors import SelfHostedUnavailable
from ai_svc.services import llm_gateway, self_hosted_route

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


class _HostedResponse:
    def __init__(self, text):
        self.choices = [types.SimpleNamespace(message=types.SimpleNamespace(content=text))]
        self.usage = _Usage()


def _stub_hosted(monkeypatch, calls):
    async def fake_acompletion(**kwargs):
        calls.append(kwargs)
        return _HostedResponse("hosted answer")

    monkeypatch.setattr(llm_gateway.litellm, "acompletion", fake_acompletion)


def _stub_plane(monkeypatch, result):
    """Capture every (model, payload) the plane receives; serve `result`."""
    captured: list[tuple[str, dict]] = []

    async def fake_try(model_id, payload, tenant_id=None):
        captured.append((model_id, payload))
        self_hosted_route._counters["attempted"] += 1
        if isinstance(result, dict):
            self_hosted_route._counters["served"] += 1
            return result
        self_hosted_route._counters["fell_back"] += 1
        return None

    monkeypatch.setattr(llm_gateway, "try_self_hosted", fake_try)
    return captured


PLANE_RESULT = {
    "output": {"text": "aivo answer", "usage": {"promptTokens": 3, "completionTokens": 4}},
    "deploymentId": "dep_1",
    "artifactDigest": "sha256:" + "b" * 64,
    "stage": "production",
}


# ── (a)+(b) completion payload: system prompt, bounds, schema, class ──────


@pytest.mark.asyncio
async def test_completion_plane_payload_carries_the_full_contract(monkeypatch):
    _enable_default(monkeypatch)
    _stub_hosted(monkeypatch, [])
    captured = _stub_plane(monkeypatch, PLANE_RESULT)

    result = await llm_gateway.generate_completion(
        system_prompt="You are the AIVO tutor persona.",
        user_prompt="What is 2+2?",
        temperature=0.4,
        max_tokens=321,
        tenant_id=None,
        response_format={"type": "json_object"},
    )

    assert result["self_hosted"] is True
    (model, payload) = captured[0]
    assert model == "aivo-educore"
    # ONE flat-prompt representation (admission counts every string toward
    # the token bound; the reference runtime reads only `prompt`).
    assert "messages" not in payload
    assert payload["prompt"].startswith("You are the AIVO tutor persona.")
    assert "What is 2+2?" in payload["prompt"]
    assert payload["maxNewTokens"] == 321
    assert payload["temperature"] == 0.4
    assert payload["responseSchema"] == {"type": "json_object"}
    assert payload["trafficDataClass"] == "real_learner"


@pytest.mark.asyncio
async def test_completion_without_schema_sends_no_response_schema_key(monkeypatch):
    _enable_default(monkeypatch)
    _stub_hosted(monkeypatch, [])
    captured = _stub_plane(monkeypatch, PLANE_RESULT)

    await llm_gateway.generate_completion(system_prompt="s", user_prompt="u", tenant_id=None)
    assert "responseSchema" not in captured[0][1]


# ── (c) structural extraction: never the Python repr of a dict ────────────


@pytest.mark.asyncio
async def test_completion_extracts_text_structurally_never_str_of_dict(monkeypatch):
    _enable_default(monkeypatch)
    _stub_hosted(monkeypatch, [])
    _stub_plane(monkeypatch, PLANE_RESULT)

    result = await llm_gateway.generate_completion(
        system_prompt="s", user_prompt="u", tenant_id=None
    )
    assert result["content"] == "aivo answer"
    assert "{'text'" not in result["content"]
    assert result["deployment_id"] == "dep_1"
    assert result["artifact_digest"] == PLANE_RESULT["artifactDigest"]


@pytest.mark.asyncio
async def test_completion_strips_reasoning_from_plane_output(monkeypatch):
    _enable_default(monkeypatch)
    _stub_hosted(monkeypatch, [])
    _stub_plane(
        monkeypatch,
        {
            "output": {
                "text": "<think>private</think>visible",
                "reasoning_content": "never shown",
            },
            "deploymentId": "dep_1",
            "stage": "production",
        },
    )
    result = await llm_gateway.generate_completion(
        system_prompt="s", user_prompt="u", tenant_id=None
    )
    assert result["content"] == "visible"
    assert "private" not in result["content"]


# ── (d) chat path: composed system-bearing flat prompt + bounds ──────────


@pytest.mark.asyncio
async def test_chat_plane_payload_renders_system_first_with_bounds(monkeypatch):
    _enable_default(monkeypatch)
    _stub_hosted(monkeypatch, [])
    captured = _stub_plane(monkeypatch, PLANE_RESULT)

    result, served = await llm_gateway.generate_chat_completion(
        messages=[
            {"role": "system", "content": "Persona and rules."},
            {"role": "user", "content": "hi"},
            {"role": "assistant", "content": "hello"},
            {"role": "user", "content": "next question"},
        ],
        temperature=0.6,
        max_tokens=222,
        tenant_id=None,
    )

    assert served == "aivo-educore" and result["content"] == "aivo answer"
    (_, payload) = captured[0]
    assert "messages" not in payload  # single representation, no double count
    prompt = payload["prompt"]
    assert prompt.startswith("Persona and rules.")
    # Multi-turn conversations are rendered role-prefixed, in order.
    assert prompt.index("User: hi") < prompt.index("Assistant: hello") < prompt.index(
        "User: next question"
    )
    assert payload["maxNewTokens"] == 222
    assert payload["temperature"] == 0.6
    assert payload["trafficDataClass"] == "real_learner"


# ── (e) vision content-parts skip the plane instead of dropping images ───


@pytest.mark.asyncio
async def test_list_shaped_user_prompt_is_refused_not_served_by_a_vendor(monkeypatch):
    # The plane has no media contract, and there is no hosted vision cascade
    # behind it any more (vendor media is unavailable by launch decision):
    # a content-parts request refuses instead of leaving the platform.
    _enable_default(monkeypatch)
    hosted_calls: list[dict] = []
    _stub_hosted(monkeypatch, hosted_calls)
    captured = _stub_plane(monkeypatch, PLANE_RESULT)

    parts = [
        {"type": "text", "text": "what is in this picture?"},
        {"type": "image_url", "image_url": {"url": "data:image/png;base64,AAAA"}},
    ]
    with pytest.raises(SelfHostedUnavailable) as err:
        await llm_gateway.generate_completion(system_prompt="s", user_prompt=parts, tenant_id=None)

    assert captured == []  # the plane never saw a media request it cannot carry
    assert hosted_calls == []  # and neither did a vendor
    assert all(e["outcome"] in {"self_hosted_skipped_media", "skipped_self_hosted_unconfigured", "skipped_breaker"} for e in err.value.attempted)


@pytest.mark.asyncio
async def test_chat_with_content_parts_is_refused_not_served_by_a_vendor(monkeypatch):
    _enable_default(monkeypatch)
    hosted_calls: list[dict] = []
    _stub_hosted(monkeypatch, hosted_calls)
    captured = _stub_plane(monkeypatch, PLANE_RESULT)

    with pytest.raises(SelfHostedUnavailable):
        await llm_gateway.generate_chat_completion(
            messages=[
                {"role": "system", "content": "s"},
                {"role": "user", "content": [{"type": "text", "text": "see image"}]},
            ],
            tenant_id=None,
        )
    assert captured == []
    assert hosted_calls == []


# ── F01: trafficDataClass declaration ─────────────────────────────────────


@pytest.mark.asyncio
async def test_synthetic_routing_context_declares_synthetic(monkeypatch):
    from ai_svc.routing.orchestrator import RoutingContext
    from ai_svc.routing.taxonomy import RoutingSignals

    _enable_default(monkeypatch)
    _stub_hosted(monkeypatch, [])
    captured = _stub_plane(monkeypatch, PLANE_RESULT)

    ctx = RoutingContext(
        signals=RoutingSignals(task_type="tutor_conversation"), is_synthetic=True
    )
    result = await llm_gateway.generate_completion(
        system_prompt="s", user_prompt="u", tenant_id=None, routing=ctx
    )
    assert result["self_hosted"] is True
    assert captured[0][1]["trafficDataClass"] == "synthetic"


@pytest.mark.asyncio
async def test_no_routing_context_defaults_to_the_restrictive_class(monkeypatch):
    # The legacy call path cannot know the traffic's origin without a
    # RoutingContext: it declares real_learner, the restrictive class, and
    # the serving-side ceiling stays the authority.
    _enable_default(monkeypatch)
    _stub_hosted(monkeypatch, [])
    captured = _stub_plane(monkeypatch, PLANE_RESULT)

    await llm_gateway.generate_completion(system_prompt="s", user_prompt="u", tenant_id=None)
    assert captured[0][1]["trafficDataClass"] == "real_learner"


@pytest.mark.asyncio
async def test_routed_pool_calls_declare_the_traffic_class_too(monkeypatch):
    # ADR 0024 path: run_routed is handed the declaring invoke seam, so the
    # pool payloads carry the declaration exactly like the legacy branches.
    import json

    from ai_svc.routing import flags, orchestrator
    from ai_svc.routing.orchestrator import RoutingContext
    from ai_svc.routing.taxonomy import RoutingSignals

    monkeypatch.setenv(flags.FEATURE_ENV, "true")
    monkeypatch.setenv(flags.STAGE_ENV, "ga")
    monkeypatch.delenv("DATABASE_URL", raising=False)
    _stub_hosted(monkeypatch, [])
    captured: list[tuple[str, dict]] = []

    async def fake_try(model_id, payload, tenant_id=None):
        captured.append((model_id, payload))
        return {
            "modelId": model_id,
            "deploymentId": f"dep-{model_id}",
            "modelVersion": "1.0.0",
            "artifactDigest": "sha256:" + "b" * 64,
            "stage": "production",
            "output": {
                "text": json.dumps(
                    {
                        "reply": "Let us look at the first step together.",
                        "next_step": None,
                        "check_for_understanding": None,
                    }
                )
            },
        }

    monkeypatch.setattr(llm_gateway, "try_self_hosted", fake_try)
    monkeypatch.setattr(orchestrator, "try_self_hosted", fake_try)

    ctx = RoutingContext(signals=RoutingSignals(task_type="tutor_conversation"))
    result = await llm_gateway.generate_completion(
        system_prompt="persona", user_prompt="u", tenant_id="t1", routing=ctx
    )
    assert result["self_hosted"] is True
    assert captured, "the pool was never invoked"
    assert captured[0][1]["trafficDataClass"] == "real_learner"
