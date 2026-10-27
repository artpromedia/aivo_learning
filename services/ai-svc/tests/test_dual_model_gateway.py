"""ADR 0024 — the routing hook in front of the LLM gateway, the upload
validation, and the redaction twin of the runtime layer."""

from __future__ import annotations

import base64
import importlib.util
import json
import sys
import types
from pathlib import Path

import pytest

try:  # pragma: no cover - depends on the toolchain
    import litellm  # noqa: F401
except BaseException:
    stub = types.ModuleType("litellm")
    stub.set_verbose = False
    sys.modules.setdefault("litellm", stub)

from ai_svc.routing import flags, orchestrator
from ai_svc.routing.errors import HighImpactReviewQueued, SelfHostedUnavailable
from ai_svc.routing.orchestrator import RoutingContext
from ai_svc.routing.taxonomy import RoutingSignals
from ai_svc.services import llm_gateway, self_hosted_route
from ai_svc.vision.upload_validation import validate_upload

REPO_ROOT = Path(__file__).resolve().parents[3]
DIGEST = "sha256:" + "b" * 64
TUTOR_OK = json.dumps(
    {
        "reply": "Let us look at the first step together.",
        "next_step": None,
        "check_for_understanding": None,
    }
)


@pytest.fixture(autouse=True)
def _clean(monkeypatch):
    for var in (
        "AIVO_SELF_HOSTED_FIRST",
        "AIVO_SELF_HOSTED_MODELS",
        "AIVO_SELF_HOSTED_DEFAULT_MODEL",
        "AIVO_SELF_HOSTED_RETRY_SECONDS",
        "AIVO_MODEL_GATEWAY_URL",
        "INTERNAL_SERVICE_TOKEN",
        "DATABASE_URL",
        flags.FEATURE_ENV,
        flags.KILL_ENV,
        flags.STAGE_ENV,
    ):
        monkeypatch.delenv(var, raising=False)
    self_hosted_route._reset_counters_for_tests()
    yield
    self_hosted_route._reset_counters_for_tests()


class _Usage:
    prompt_tokens = 10
    completion_tokens = 5


class _HostedResponse:
    def __init__(self, text):
        self.choices = [types.SimpleNamespace(message=types.SimpleNamespace(content=text))]
        self.usage = _Usage()


def _stub_hosted(monkeypatch, calls):
    async def fake_acompletion(**kwargs):
        calls.append(kwargs["model"])
        return _HostedResponse("hosted answer")

    monkeypatch.setattr(llm_gateway.litellm, "acompletion", fake_acompletion)


def _stub_pools(monkeypatch, script):
    calls = []

    async def fake_try(model, payload, tenant_id=None):
        calls.append((model, payload))
        answer = script.get(model)
        if answer is None:
            return None
        return {
            "modelId": model,
            "deploymentId": f"dep-{model}",
            "modelVersion": "1.0.0",
            "artifactDigest": DIGEST,
            "stage": "production",
            "latencyMs": 3,
            "output": {"text": answer, "usage": {"inputTokens": 4, "outputTokens": 6}},
        }

    monkeypatch.setattr(orchestrator, "try_self_hosted", fake_try)
    monkeypatch.setattr(llm_gateway, "try_self_hosted", fake_try)
    return calls


def _enable(monkeypatch, stage="ga"):
    monkeypatch.setenv(flags.FEATURE_ENV, "true")
    monkeypatch.setenv(flags.STAGE_ENV, stage)


def _ctx(task="tutor_conversation", **over):
    return RoutingContext(signals=RoutingSignals(task_type=task, **over))


@pytest.mark.asyncio
async def test_flag_off_uses_owned_ladder(monkeypatch):
    monkeypatch.setenv("AIVO_MODEL_GATEWAY_URL", "http://gw")
    monkeypatch.setenv("AIVO_SELF_HOSTED_MODELS", "aivo-educore")
    hosted = []
    _stub_hosted(monkeypatch, hosted)
    pools = _stub_pools(monkeypatch, {"aivo-educore": "Owned answer"})
    result = await llm_gateway.generate_completion(
        system_prompt="s", user_prompt="u", routing=_ctx(), tenant_id="t1"
    )
    assert result["content"] == "Owned answer"
    assert hosted == [] and [m for m, _ in pools] == ["aivo-educore"]


@pytest.mark.asyncio
async def test_shadow_stage_still_uses_owned_ladder(monkeypatch):
    _enable(monkeypatch, "shadow")
    monkeypatch.setenv("AIVO_MODEL_GATEWAY_URL", "http://gw")
    monkeypatch.setenv("AIVO_SELF_HOSTED_MODELS", "aivo-educore")
    hosted = []
    _stub_hosted(monkeypatch, hosted)
    pools = _stub_pools(monkeypatch, {"aivo-educore": "Owned answer"})
    result = await llm_gateway.generate_completion(
        system_prompt="s", user_prompt="u", routing=_ctx(), tenant_id="t1"
    )
    assert result["content"] == "Owned answer" and hosted == []
    assert [m for m, _ in pools] == ["aivo-educore"]


@pytest.mark.asyncio
async def test_active_stage_serves_from_the_default_pool(monkeypatch):
    _enable(monkeypatch)
    hosted = []
    _stub_hosted(monkeypatch, hosted)
    pools = _stub_pools(monkeypatch, {"aivo-tutor": TUTOR_OK})
    result = await llm_gateway.generate_completion(
        system_prompt="s", user_prompt="u", routing=_ctx(), tenant_id="t1"
    )
    assert result["self_hosted"] is True and result["model"] == "aivo-tutor"
    assert result["served_pool"] == "default-tutoring" and result["artifact_digest"] == DIGEST
    assert result["validation"]["verdict"] == "pass" and result["structured"]["reply"].startswith(
        "Let us"
    )
    assert hosted == [] and [m for m, _ in pools] == ["aivo-tutor"]
    assert result["receipt_id"]


@pytest.mark.asyncio
async def test_pools_unavailable_is_typed_and_never_calls_vendor(monkeypatch, caplog):
    _enable(monkeypatch)
    hosted = []
    _stub_hosted(monkeypatch, hosted)
    pools = _stub_pools(monkeypatch, {})
    with pytest.raises(SelfHostedUnavailable):
        await llm_gateway.generate_completion(
            system_prompt="s", user_prompt="u", routing=_ctx(), tenant_id="t1"
        )
    assert hosted == []
    assert [m for m, _ in pools] == ["aivo-tutor", "aivo-reasoner"]


@pytest.mark.asyncio
async def test_high_impact_task_raises_instead_of_downgrading(monkeypatch):
    _enable(monkeypatch)
    hosted = []
    _stub_hosted(monkeypatch, hosted)
    _stub_pools(monkeypatch, {"aivo-reasoner": "not a contract"})
    with pytest.raises(HighImpactReviewQueued) as excinfo:
        await llm_gateway.generate_completion(
            system_prompt="s",
            user_prompt="u",
            routing=_ctx("assessment_generation"),
            tenant_id="t1",
        )
    assert excinfo.value.task_type == "assessment_generation"
    assert excinfo.value.envelope()["retryable"] is False
    assert hosted == []  # the hosted cascade never sees a high-impact task


@pytest.mark.asyncio
async def test_an_explicit_pin_to_another_aivo_family_is_respected(monkeypatch):
    _enable(monkeypatch)
    monkeypatch.setenv("AIVO_MODEL_GATEWAY_URL", "http://gw")
    monkeypatch.setenv("AIVO_SELF_HOSTED_MODELS", "aivo-educore")
    hosted = []
    _stub_hosted(monkeypatch, hosted)
    pools = _stub_pools(monkeypatch, {"aivo-educore": "educore answer", "aivo-tutor": TUTOR_OK})
    result = await llm_gateway.generate_completion(
        system_prompt="s",
        user_prompt="u",
        preferred_model="aivo-educore",
        routing=_ctx(),
        tenant_id="t1",
    )
    assert result["model"] == "aivo-educore" and [m for m, _ in pools] == ["aivo-educore"]
    assert "routing" not in result


@pytest.mark.asyncio
async def test_chat_completion_path_routes_the_conversation(monkeypatch):
    _enable(monkeypatch)
    hosted = []
    _stub_hosted(monkeypatch, hosted)
    pools = _stub_pools(monkeypatch, {"aivo-tutor": TUTOR_OK})
    messages = [{"role": "system", "content": "persona"}, {"role": "user", "content": "hi"}]
    result, model = await llm_gateway.generate_chat_completion(
        messages=messages, routing=_ctx(), tenant_id="t1"
    )
    assert model == "aivo-tutor" and result["served_pool"] == "default-tutoring"
    payload = pools[0][1]
    assert payload["messages"][0]["content"].startswith("persona") and payload["messages"][-1] == {
        "role": "user",
        "content": "hi",
    }


# ── upload validation ──────────────────────────────────────────────────

PNG = base64.b64encode(b"\x89PNG\r\n\x1a\n" + b"\x00" * 32).decode()


def test_upload_validation_allowlist_size_and_signature(monkeypatch):
    assert validate_upload(PNG, "image/png").ok
    assert validate_upload(f"data:image/png;base64,{PNG}", "image/png").ok
    assert validate_upload(PNG, "image/gif").code == "mime-not-allowed"
    assert validate_upload(PNG, "image/jpeg").code == "signature-mismatch"
    assert validate_upload("not*base64", "image/png").code == "base64-invalid"
    assert validate_upload("", "image/png").code == "empty"
    monkeypatch.setenv("AIVO_MAX_UPLOAD_IMAGE_BYTES", "2048")
    big = base64.b64encode(b"\x89PNG\r\n\x1a\n" + b"\x00" * 4096).decode()
    verdict = validate_upload(big, "image/png")
    assert verdict.code == "upload-too-large" and verdict.status_code == 413
    pdf = base64.b64encode(b"%PDF-1.7\n" + b"\x00" * 10).decode()
    assert validate_upload(pdf, "application/pdf").ok
    assert (
        validate_upload(f"data:image/png;base64,{pdf}", "application/pdf").code
        == "mime-not-allowed"
    )


# ── redaction twin of the runtime layer ────────────────────────────────


def test_redaction_rules_are_twins_of_the_runtime_adapter():
    from ai_svc.routing import redaction

    spec = importlib.util.spec_from_file_location(
        "runtime_adapter_under_test", REPO_ROOT / "ml" / "runtime" / "adapter.py"
    )
    module = importlib.util.module_from_spec(spec)
    assert spec.loader is not None
    sys.modules[spec.name] = module  # dataclasses resolve annotations via sys.modules
    spec.loader.exec_module(module)
    corpus = [
        "plain",
        "<think>a</think>b",
        "<THINK>A</THINK>\n\nB",
        "x<think>1</think>y<think>2</think>z",
        "<think>unterminated",
        "stray </think> tag",
        "",
    ]
    for text in corpus:
        assert redaction.strip_private_reasoning(text) == module.strip_private_reasoning(text), text
    assert redaction.REASONING_RESPONSE_KEYS == module.REASONING_RESPONSE_KEYS
    visible, usage = redaction.extract_text(
        {"text": "<think>x</think>ok", "reasoning_content": "x", "usage": {"reasoningTokens": 3}}
    )
    assert visible == "ok" and usage == {"reasoningTokens": 3}
    assert redaction.extract_text("legacy string") == ("legacy string", {})


# ── the third-party transfer gate at the gateway itself ─────────────────────
#
# The route decides WHETHER a learner has the permission; this is the layer
# that makes the decision bite. The hosted chain's first model is a hosted
# one, so reaching `_generate_completion_legacy` at all IS the disclosure —
# these prove it is not reached, rather than reached and discarded.


@pytest.mark.asyncio
async def test_no_permission_never_calls_vendor(monkeypatch):
    from unittest.mock import AsyncMock

    legacy = AsyncMock(side_effect=AssertionError("vendor reached"))
    monkeypatch.setattr(llm_gateway, "_generate_completion_legacy", legacy)
    with pytest.raises(SelfHostedUnavailable):
        await llm_gateway.generate_completion(
            system_prompt="s", user_prompt="private", hosted_allowed=False
        )
    legacy.assert_not_awaited()


@pytest.mark.asyncio
async def test_legacy_permission_cannot_enable_vendor(monkeypatch):
    from unittest.mock import AsyncMock

    legacy = AsyncMock(side_effect=AssertionError("vendor reached"))
    monkeypatch.setattr(llm_gateway, "_generate_completion_legacy", legacy)
    with pytest.raises(SelfHostedUnavailable):
        await llm_gateway.generate_completion(
            system_prompt="s", user_prompt="private", hosted_allowed=True
        )
    legacy.assert_not_awaited()


@pytest.mark.asyncio
async def test_default_never_calls_vendor(monkeypatch):
    from unittest.mock import AsyncMock

    legacy = AsyncMock(side_effect=AssertionError("vendor reached"))
    monkeypatch.setattr(llm_gateway, "_generate_completion_legacy", legacy)
    with pytest.raises(SelfHostedUnavailable):
        await llm_gateway.generate_completion(system_prompt="s", user_prompt="private")
    legacy.assert_not_awaited()


@pytest.mark.asyncio
async def test_chat_never_calls_vendor(monkeypatch):
    from unittest.mock import AsyncMock

    legacy = AsyncMock(side_effect=AssertionError("vendor reached"))
    monkeypatch.setattr(llm_gateway, "_generate_chat_completion_legacy", legacy)
    with pytest.raises(SelfHostedUnavailable):
        await llm_gateway.generate_chat_completion(
            messages=[{"role": "user", "content": "private"}], hosted_allowed=False
        )
    legacy.assert_not_awaited()
