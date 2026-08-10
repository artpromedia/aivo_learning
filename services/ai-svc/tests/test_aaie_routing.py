"""AAIE is the default engine; Anthropic is the fallback that must still work.

Two properties carry the whole design and both are easy to break silently:

  1. **Unconfigured AAIE changes nothing.** Until the engine is trained and
     served, `AIVO_AAIE_BASE_URL` is unset everywhere. If a stray AAIE entry
     leaked into a chain, every request would spend a failed call (or a full
     timeout) before reaching Claude — a latency and reliability regression
     with no visible cause. The chain must be byte-identical to the
     Anthropic-only one.

  2. **A failing AAIE falls back, and stops being tried.** Falling back is the
     gateway's ordinary loop, so the risk is not that it fails to happen — it
     is that AAIE is retried on every subsequent request while it is down,
     paying its timeout each time. The cooldown breaker is what prevents that,
     so it is asserted directly.

The provider SDK is stubbed the same way `test_llm_upstream_timeout.py` does
it: these are routing assertions, and a broken native crypto chain in the
local toolchain must not masquerade as a routing bug.
"""

import asyncio
import sys
import types

import pytest


def _gateway():
    """Import the gateway without requiring a working provider SDK."""
    try:  # pragma: no cover - depends on the toolchain, not on our logic
        import litellm  # noqa: F401
    except BaseException:  # a broken native dep raises PanicException, not ImportError
        stub = types.ModuleType("litellm")
        stub.set_verbose = False
        sys.modules.setdefault("litellm", stub)

    from ai_svc.services import llm_gateway

    return llm_gateway


@pytest.fixture
def aaie(monkeypatch):
    from ai_svc.services import aaie as mod

    for name in (
        "AIVO_AAIE_BASE_URL",
        "AIVO_AAIE_MODEL",
        "AIVO_AAIE_API_KEY",
        "AIVO_AAIE_TIMEOUT_SECONDS",
        "AIVO_AAIE_COOLDOWN_SECONDS",
    ):
        monkeypatch.delenv(name, raising=False)
    mod.reset_breaker()
    yield mod
    mod.reset_breaker()


class TestOffByDefault:
    def test_unconfigured_engine_is_not_available(self, aaie):
        assert aaie.is_configured() is False
        assert aaie.is_available() is False
        assert aaie.chain_head() == []

    def test_unconfigured_prepend_leaves_the_chain_identical(self, aaie):
        g = _gateway()
        assert aaie.prepend(list(g.MODEL_PRIORITY)) == list(g.MODEL_PRIORITY)

    def test_no_aaie_entry_is_hardcoded_into_any_shipped_chain(self, aaie):
        # The engine must enter a chain only through `prepend`, never as a
        # literal — a literal would be tried even when nothing serves it.
        g = _gateway()
        for chain in (g.MODEL_PRIORITY, g.VISION_MODEL_PRIORITY):
            assert not any(aaie.is_aaie(m) for m in chain), chain


class TestConfiguredRouting:
    def test_configured_engine_leads_the_chain(self, aaie, monkeypatch):
        g = _gateway()
        monkeypatch.setenv("AIVO_AAIE_BASE_URL", "http://aaie.internal:8080")
        chain = aaie.prepend(list(g.MODEL_PRIORITY))
        assert chain[0] == "aivo/aaie-v0"
        # ...and Anthropic still follows it, unchanged and in order.
        assert chain[1:] == list(g.MODEL_PRIORITY)

    def test_model_name_is_overridable(self, aaie, monkeypatch):
        monkeypatch.setenv("AIVO_AAIE_BASE_URL", "http://aaie.internal:8080")
        monkeypatch.setenv("AIVO_AAIE_MODEL", "aaie-2026-08")
        assert aaie.model_id() == "aivo/aaie-2026-08"

    def test_prepend_is_idempotent(self, aaie, monkeypatch):
        g = _gateway()
        monkeypatch.setenv("AIVO_AAIE_BASE_URL", "http://aaie.internal:8080")
        once = aaie.prepend(list(g.MODEL_PRIORITY))
        assert aaie.prepend(once) == once

    def test_a_caller_supplied_chain_also_gets_the_engine(self, aaie, monkeypatch):
        # Agent tiers pass an explicit model_chain; AAIE must lead those too.
        monkeypatch.setenv("AIVO_AAIE_BASE_URL", "http://aaie.internal:8080")
        assert aaie.prepend(["anthropic/claude-haiku-4-5"]) == [
            "aivo/aaie-v0",
            "anthropic/claude-haiku-4-5",
        ]

    def test_call_overrides_route_to_our_own_openai_compatible_endpoint(
        self, aaie, monkeypatch
    ):
        monkeypatch.setenv("AIVO_AAIE_BASE_URL", "http://aaie.internal:8080/")
        overrides = aaie.call_overrides("aivo/aaie-v0")
        # The `aivo/` id is internal — the wire call must name a routable one.
        assert overrides["model"] == "openai/aaie-v0"
        assert overrides["api_base"] == "http://aaie.internal:8080/v1"
        assert overrides["api_key"]  # never empty: the OpenAI client rejects that
        assert overrides["timeout"] == aaie.DEFAULT_TIMEOUT_SECONDS

    def test_aaie_timeout_is_tighter_than_the_shared_upstream_bound(self, aaie):
        # A slow in-house model must leave room for Anthropic to still answer.
        g = _gateway()
        assert g._upstream_timeout_seconds() > aaie.DEFAULT_TIMEOUT_SECONDS


class TestCooldownBreaker:
    def test_failure_takes_the_engine_out_of_the_chain(self, aaie, monkeypatch):
        g = _gateway()
        monkeypatch.setenv("AIVO_AAIE_BASE_URL", "http://aaie.internal:8080")
        assert aaie.prepend(list(g.MODEL_PRIORITY))[0] == "aivo/aaie-v0"

        aaie.note_failure()

        assert aaie.in_cooldown() is True
        assert aaie.is_available() is False
        # The whole point: the next request goes straight to Anthropic instead
        # of paying the AAIE timeout again.
        assert aaie.prepend(list(g.MODEL_PRIORITY)) == list(g.MODEL_PRIORITY)

    def test_cooldown_expires_and_the_engine_returns(self, aaie, monkeypatch):
        g = _gateway()
        monkeypatch.setenv("AIVO_AAIE_BASE_URL", "http://aaie.internal:8080")
        monkeypatch.setenv("AIVO_AAIE_COOLDOWN_SECONDS", "30")

        clock = {"now": 1_000.0}
        monkeypatch.setattr(aaie.time, "monotonic", lambda: clock["now"])

        aaie.note_failure()
        clock["now"] += 29.0
        assert aaie.is_available() is False
        clock["now"] += 2.0
        assert aaie.is_available() is True
        assert aaie.prepend(list(g.MODEL_PRIORITY))[0] == "aivo/aaie-v0"

    def test_success_closes_the_breaker_immediately(self, aaie, monkeypatch):
        monkeypatch.setenv("AIVO_AAIE_BASE_URL", "http://aaie.internal:8080")
        aaie.note_failure()
        assert aaie.is_available() is False
        aaie.note_success()
        assert aaie.is_available() is True

    def test_an_unconfigured_engine_is_never_available_even_when_closed(self, aaie):
        aaie.note_success()
        assert aaie.is_available() is False


class TestBilling:
    def test_self_hosted_inference_costs_a_tenant_nothing(self, aaie):
        g = _gateway()
        assert g._calculate_cost("aivo/aaie-v0", 100_000, 100_000) == 0

    def test_zero_cost_is_not_the_unpriced_model_warning(self, aaie, caplog):
        # An unpriced METERED model must still warn — the AAIE branch must not
        # have swallowed that guard for everything else.
        g = _gateway()
        with caplog.at_level("WARNING"):
            g._calculate_cost("aivo/aaie-v0", 1_000, 1_000)
        assert not caplog.records
        with caplog.at_level("WARNING"):
            g._calculate_cost("someprovider/unpriced-model", 1_000, 1_000)
        assert any("COST_PER_1K_TOKENS" in r.message for r in caplog.records)


class TestFallbackToAnthropic:
    """End-to-end through the gateway loop, with the provider call faked."""

    @staticmethod
    def _run(coro):
        return asyncio.new_event_loop().run_until_complete(coro)

    def test_a_failing_engine_falls_through_to_anthropic(self, aaie, monkeypatch):
        g = _gateway()
        monkeypatch.setenv("AIVO_AAIE_BASE_URL", "http://aaie.internal:8080")

        tried: list[str] = []

        async def fake_acompletion(**kwargs):
            tried.append(kwargs["model"])
            if kwargs["model"].startswith("openai/aaie"):
                raise RuntimeError("connection refused")
            return _fake_response("from claude")

        monkeypatch.setattr(g.litellm, "acompletion", fake_acompletion, raising=False)

        result = self._run(g.generate_completion("sys", "hi"))

        assert result["content"] == "from claude"
        assert result["model"] == "anthropic/claude-opus-5"
        # AAIE was genuinely attempted first, then Anthropic served the turn.
        assert tried[0] == "openai/aaie-v0"
        assert tried[1] == "anthropic/claude-opus-5"
        # ...and the failure opened the breaker, so the next call skips it.
        assert aaie.in_cooldown() is True

    def test_a_healthy_engine_serves_the_turn_and_bills_nothing(self, aaie, monkeypatch):
        g = _gateway()
        monkeypatch.setenv("AIVO_AAIE_BASE_URL", "http://aaie.internal:8080")

        tried: list[str] = []

        async def fake_acompletion(**kwargs):
            tried.append(kwargs["model"])
            return _fake_response("from aaie")

        monkeypatch.setattr(g.litellm, "acompletion", fake_acompletion, raising=False)

        result = self._run(g.generate_completion("sys", "hi"))

        assert result["content"] == "from aaie"
        assert result["model"] == "aivo/aaie-v0"
        assert result["cost_cents"] == 0
        assert tried == ["openai/aaie-v0"]  # Anthropic never called

    def test_streaming_stays_on_anthropic_because_it_cannot_fall_back(
        self, aaie, monkeypatch
    ):
        # A streaming call returns the provider coroutine to the caller
        # un-awaited, so a failure never reaches the gateway's fallback loop.
        # AAIE first there would make an engine outage a hard error with
        # Anthropic sitting unused behind it.
        g = _gateway()
        monkeypatch.setenv("AIVO_AAIE_BASE_URL", "http://aaie.internal:8080")

        tried: list[str] = []

        async def fake_acompletion(**kwargs):
            tried.append(kwargs["model"])
            return _fake_response("streamed")

        monkeypatch.setattr(g.litellm, "acompletion", fake_acompletion, raising=False)

        _stream, model = self._run(
            g.generate_chat_completion([{"role": "user", "content": "hi"}], stream=True)
        )

        assert model == "anthropic/claude-opus-5"
        assert not any(m.startswith("openai/aaie") for m in tried)

    def test_non_streaming_chat_does_use_the_engine(self, aaie, monkeypatch):
        g = _gateway()
        monkeypatch.setenv("AIVO_AAIE_BASE_URL", "http://aaie.internal:8080")

        async def fake_acompletion(**kwargs):
            return _fake_response("from aaie")

        monkeypatch.setattr(g.litellm, "acompletion", fake_acompletion, raising=False)

        _result, model = self._run(
            g.generate_chat_completion([{"role": "user", "content": "hi"}])
        )

        assert model == "aivo/aaie-v0"

    def test_unconfigured_engine_leaves_the_anthropic_path_untouched(
        self, aaie, monkeypatch
    ):
        g = _gateway()
        tried: list[str] = []

        async def fake_acompletion(**kwargs):
            tried.append(kwargs["model"])
            return _fake_response("from claude")

        monkeypatch.setattr(g.litellm, "acompletion", fake_acompletion, raising=False)

        result = self._run(g.generate_completion("sys", "hi"))

        assert result["model"] == "anthropic/claude-opus-5"
        assert tried == ["anthropic/claude-opus-5"]


def _fake_response(content: str):
    usage = types.SimpleNamespace(prompt_tokens=10, completion_tokens=5)
    message = types.SimpleNamespace(content=content)
    choice = types.SimpleNamespace(message=message)
    return types.SimpleNamespace(choices=[choice], usage=usage)
