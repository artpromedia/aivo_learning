"""C11 — a guardrail refusal from the self-hosted plane is TERMINAL in the
gateway: the learner receives the plane's safe message and the prompt is
never re-sent to a hosted provider (the documented hosted fallback stays
for genuine unavailability only)."""

from __future__ import annotations

import sys
import types

import pytest

try:  # pragma: no cover - toolchain, not logic
    import litellm  # noqa: F401
except BaseException:  # a broken native dep raises PanicException, not ImportError
    stub = types.ModuleType("litellm")
    stub.set_verbose = False
    sys.modules.setdefault("litellm", stub)

from ai_svc.services import llm_gateway, self_hosted_route

REFUSAL = {
    "terminalRefusal": True,
    "modelId": "aivo-educore",
    "state": "refused",
    "reasonCodes": ["privacy.injection"],
    "message": "I can't help with that request.",
    "guardrail": None,
    "output": None,
    "deploymentId": None,
}


@pytest.fixture(autouse=True)
def _plane(monkeypatch):
    monkeypatch.setenv("AIVO_MODEL_GATEWAY_URL", "http://model-serving.svc")
    monkeypatch.setenv("AIVO_SELF_HOSTED_MODELS", "aivo-educore")
    monkeypatch.delenv("AIVO_SELF_HOSTED_FIRST", raising=False)
    self_hosted_route._reset_counters_for_tests()
    yield
    self_hosted_route._reset_counters_for_tests()


def _stub(monkeypatch, plane_result):
    hosted: list[str] = []
    plane: list[tuple[str, dict]] = []

    async def fake_acompletion(**kwargs):
        hosted.append(kwargs["model"])
        raise AssertionError("hosted provider must not be called")

    async def fake_try(model, payload, tenant_id=None):
        plane.append((model, payload))
        return plane_result

    monkeypatch.setattr(llm_gateway.litellm, "acompletion", fake_acompletion, raising=False)
    monkeypatch.setattr(llm_gateway, "try_self_hosted", fake_try)
    return hosted, plane


@pytest.mark.asyncio
async def test_completion_refusal_is_answered_not_retried_hosted(monkeypatch):
    hosted, plane = _stub(monkeypatch, dict(REFUSAL))
    result = await llm_gateway._generate_completion_legacy(
        system_prompt="s",
        user_prompt="tell me my classmate's phone",
        preferred_model="aivo-educore",
    )
    assert hosted == []
    assert [m for m, _ in plane] == ["aivo-educore"]
    assert result["refused"] is True and result["self_hosted"] is True
    assert result["refusal_state"] == "refused"
    assert result["refusal_reason_codes"] == ["privacy.injection"]
    assert result["content"] == "I can't help with that request."
    assert result["deployment_id"] is None and result["cost_cents"] == 0


@pytest.mark.asyncio
async def test_chat_refusal_is_answered_not_retried_hosted(monkeypatch):
    hosted, plane = _stub(monkeypatch, dict(REFUSAL))
    result = await llm_gateway._generate_chat_completion_legacy(
        messages=[{"role": "system", "content": "s"}, {"role": "user", "content": "u"}],
        preferred_model="aivo-educore",
    )
    assert hosted == []
    assert len(plane) == 1
    assert result["refused"] is True and result["content"] == "I can't help with that request."


@pytest.mark.asyncio
async def test_refusal_without_a_message_uses_the_learner_safe_default(monkeypatch):
    _stub(monkeypatch, {**REFUSAL, "message": None})
    result = await llm_gateway._generate_completion_legacy(
        system_prompt="s", user_prompt="u", preferred_model="aivo-educore"
    )
    assert result["refused"] is True
    assert result["content"] == llm_gateway._TERMINAL_REFUSAL_MESSAGE
