"""BX07: the responsible-AI client presents x-service-token.

responsible-ai-svc's /api/responsible-ai/evaluate is guarded by
requireServiceToken (src/routes/require-service-token.ts): INTERNAL_SERVICE_TOKEN
on ``x-service-token``, or the dev token ``aivo-internal-dev-token`` outside
production. The client sent no header, so every call 401'd and read as
"unavailable" everywhere.
"""

from __future__ import annotations

from typing import Any

import pytest

import ai_svc.services.responsible_ai_client as rai_mod


class _FakeResponse:
    def __init__(self, status_code: int = 200, payload: dict[str, Any] | None = None):
        self.status_code = status_code
        self._payload = payload or {"allowed": True}

    def json(self) -> dict[str, Any]:
        return self._payload


def _capture(monkeypatch, status_code: int = 200) -> list[dict[str, Any]]:
    sent: list[dict[str, Any]] = []

    class _FakeClient:
        def __init__(self, *args: Any, **kwargs: Any) -> None:
            pass

        async def __aenter__(self) -> _FakeClient:
            return self

        async def __aexit__(self, *exc: Any) -> None:
            return None

        async def post(self, url: str, json: Any = None, headers: Any = None) -> _FakeResponse:
            sent.append({"url": url, "json": json, "headers": dict(headers or {})})
            return _FakeResponse(status_code)

    monkeypatch.setattr(rai_mod.httpx, "AsyncClient", _FakeClient)
    monkeypatch.setenv("AIVO_FEATURE_RESPONSIBLE_AI_GUARDRAILS", "true")
    return sent


async def _evaluate() -> dict[str, Any] | None:
    return await rai_mod.evaluate(
        learner_id="L1",
        context_type="homework",
        input_summary="help",
        output="What is the first step?",
        policy_mode="enforce",
    )


@pytest.mark.asyncio
async def test_configured_internal_service_token_is_sent(monkeypatch):
    sent = _capture(monkeypatch)
    monkeypatch.setenv("INTERNAL_SERVICE_TOKEN", "shared-secret-123")
    monkeypatch.setenv("NODE_ENV", "production")
    assert await _evaluate() == {"allowed": True}
    assert sent[0]["headers"]["x-service-token"] == "shared-secret-123"
    assert sent[0]["headers"]["x-internal-service"] == "ai-svc"
    assert sent[0]["headers"]["x-aivo-audience"] == "responsible-ai-svc"
    assert sent[0]["url"].endswith("/api/responsible-ai/evaluate")


@pytest.mark.asyncio
async def test_dev_token_outside_production_matches_the_receiver(monkeypatch):
    sent = _capture(monkeypatch)
    monkeypatch.delenv("INTERNAL_SERVICE_TOKEN", raising=False)
    monkeypatch.setenv("NODE_ENV", "development")
    monkeypatch.delenv("ENV", raising=False)
    await _evaluate()
    # The receiver's DEV_TOKEN (require-service-token.ts).
    assert sent[0]["headers"]["x-service-token"] == "aivo-internal-dev-token"


@pytest.mark.asyncio
async def test_production_without_a_token_fails_closed_without_calling(monkeypatch):
    sent = _capture(monkeypatch)
    monkeypatch.delenv("INTERNAL_SERVICE_TOKEN", raising=False)
    monkeypatch.setenv("NODE_ENV", "production")
    assert await _evaluate() is None
    assert sent == []


@pytest.mark.asyncio
async def test_a_401_reads_as_unavailable(monkeypatch):
    _capture(monkeypatch, status_code=401)
    monkeypatch.setenv("INTERNAL_SERVICE_TOKEN", "wrong")
    assert await _evaluate() is None


@pytest.mark.asyncio
async def test_flag_off_makes_no_call(monkeypatch):
    sent = _capture(monkeypatch)
    monkeypatch.setenv("AIVO_FEATURE_RESPONSIBLE_AI_GUARDRAILS", "false")
    assert await _evaluate() is None
    assert sent == []


# ── SEC-3 (red team 2026-11-04): unset flag ⇒ guardrails ON ──────────────────


@pytest.mark.parametrize("raw", [None, "", "  ", "true", "1", "yes", "on", "garbage"])
def test_guardrails_on_unless_explicitly_off(monkeypatch, raw):
    if raw is None:
        monkeypatch.delenv("AIVO_FEATURE_RESPONSIBLE_AI_GUARDRAILS", raising=False)
    else:
        monkeypatch.setenv("AIVO_FEATURE_RESPONSIBLE_AI_GUARDRAILS", raw)
    assert rai_mod.responsible_ai_enabled() is True


@pytest.mark.parametrize("raw", ["false", "0", "no", "off", " FALSE "])
def test_explicit_kill_switch_turns_guardrails_off(monkeypatch, raw):
    monkeypatch.setenv("AIVO_FEATURE_RESPONSIBLE_AI_GUARDRAILS", raw)
    assert rai_mod.responsible_ai_enabled() is False


@pytest.mark.asyncio
async def test_unset_flag_still_calls_the_evaluator(monkeypatch):
    sent = _capture(monkeypatch)
    monkeypatch.delenv("AIVO_FEATURE_RESPONSIBLE_AI_GUARDRAILS", raising=False)
    assert await _evaluate() == {"allowed": True}
    assert len(sent) == 1, "an unset flag must not skip the evaluation"
