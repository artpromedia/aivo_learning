"""BX08 item 7 — the agent and planning tiers are self-hosted only.

AIVO serves only its own Qwen models through model-serving-svc
(aivo-educore, aivo-tutor, aivo-reasoner). Pinned here:

  * MODEL_TIERS defaults name AIVO-family ids only (plan → aivo-reasoner);
  * ``tier_chain`` never returns a non-``aivo-`` id: a hosted env override is
    dropped in dev/test and refused (typed ``SelfHostedUnavailable``) in a
    production-like env; the boot guard refuses the same misconfiguration;
  * the tiering twins (``_is_aivo_model``, production env keys) match the
    gateway's ``self_hosted_route`` originals;
  * through the REAL gateway, an AIVO-only tier chain never reaches the
    vendor SDK even when no self-hosted deployment is configured.
"""

from __future__ import annotations

import asyncio

import pytest

from ai_svc.agent import tiering
from ai_svc.agent.tiering import (
    MODEL_TIERS,
    assert_agent_tiers_self_hosted,
    hosted_entries_in_tier_overrides,
    tier_chain,
)
from ai_svc.routing.errors import SelfHostedUnavailable

_PROD_KEYS = ("AIVO_ENV", "APP_ENV", "ENVIRONMENT", "NODE_ENV", "DEPLOY_ENV")


@pytest.fixture(autouse=True)
def _clean_env(monkeypatch):
    for key in (*_PROD_KEYS, *tiering._TIER_ENV.values()):
        monkeypatch.delenv(key, raising=False)


def test_defaults_are_self_hosted():
    assert MODEL_TIERS == {
        "decision": ["aivo-educore"],
        "teach": ["aivo-tutor", "aivo-educore"],
        "plan": ["aivo-reasoner"],
    }
    assert tier_chain("plan") == ["aivo-reasoner"]
    assert tier_chain("teach") == ["aivo-tutor", "aivo-educore"]
    assert tier_chain("decision") == ["aivo-educore"]
    # Unknown tier → the decision tier, still AIVO.
    assert tier_chain("nope") == ["aivo-educore"]


def test_tier_chain_returns_a_copy():
    chain = tier_chain("plan")
    chain.append("x")
    assert MODEL_TIERS["plan"] == ["aivo-reasoner"]


def test_aivo_override_is_honoured():
    env = {"AIVO_AGENT_MODELS_PLAN": "aivo-reasoner, aivo-tutor"}
    assert tier_chain("plan", env) == ["aivo-reasoner", "aivo-tutor"]


def test_hosted_override_is_dropped_outside_production(caplog):
    env = {"AIVO_AGENT_MODELS_PLAN": "anthropic/claude-opus-5,aivo-reasoner,gemini/x"}
    with caplog.at_level("WARNING", logger="ai-svc.agent-tiering"):
        assert tier_chain("plan", env) == ["aivo-reasoner"]
    assert "agent_tier_hosted_override_dropped" in caplog.text


def test_all_hosted_override_falls_back_to_the_aivo_default():
    env = {"AIVO_AGENT_MODELS_TEACH": "anthropic/claude-sonnet-4-6"}
    assert tier_chain("teach", env) == ["aivo-tutor", "aivo-educore"]


@pytest.mark.parametrize("key", _PROD_KEYS)
@pytest.mark.parametrize("value", ["production", "prod", " Production "])
def test_hosted_override_is_refused_in_production(key, value):
    env = {key: value, "AIVO_AGENT_MODELS_PLAN": "anthropic/claude-opus-5"}
    with pytest.raises(SelfHostedUnavailable) as err:
        tier_chain("plan", env)
    envelope = err.value.envelope()
    assert envelope["code"] == "self_hosted_unavailable"
    assert err.value.attempted == [
        {"model": "anthropic/claude-opus-5", "outcome": "refused_hosted_entry"}
    ]


def test_production_without_overrides_serves_the_defaults():
    assert tier_chain("plan", {"NODE_ENV": "production"}) == ["aivo-reasoner"]


def test_boot_guard():
    assert hosted_entries_in_tier_overrides({}) == {}
    env = {"AIVO_AGENT_MODELS_DECISION": "aivo-educore, openai/gpt-x"}
    assert hosted_entries_in_tier_overrides(env) == {"decision": ["openai/gpt-x"]}
    assert_agent_tiers_self_hosted(env)  # dev: warn-only (tier_chain drops)
    with pytest.raises(RuntimeError, match="AIVO_AGENT_MODELS_"):
        assert_agent_tiers_self_hosted({**env, "AIVO_ENV": "production"})
    assert_agent_tiers_self_hosted({"AIVO_ENV": "production"})


@pytest.mark.parametrize(
    "boot_env",
    [{"NODE_ENV": "staging"}, {"ENV": "staging"}, {"ENV": "production"}, {"NODE_ENV": " Staging "}],
)
def test_boot_guard_binds_wherever_the_guardrail_check_binds(boot_env):
    """The guard itself owns the staging binding (main.py calls it plain):
    NODE_ENV/ENV = production|staging refuses at boot, while tier_chain's
    call-time rule stays production-like only (staging drops and warns)."""
    env = {**boot_env, "AIVO_AGENT_MODELS_TEACH": "aivo-tutor, gemini/gemini-3.1-flash-lite"}
    with pytest.raises(RuntimeError, match="ai-svc refused to boot: AIVO_AGENT_MODELS_"):
        assert_agent_tiers_self_hosted(env)
    assert_agent_tiers_self_hosted(boot_env)  # no override: boots
    if "production" not in boot_env.values():
        assert tier_chain("teach", env) == ["aivo-tutor"]


def test_twins_match_the_gateway_originals():
    from ai_svc.services import self_hosted_route

    assert tiering._PRODUCTION_ENV_KEYS == self_hosted_route._PRODUCTION_ENV_KEYS
    for model in ("aivo-reasoner", "aivo-educore", "anthropic/claude-opus-5", "aivo", ""):
        assert tiering._is_aivo_model(model) == self_hosted_route.is_aivo_model(model)


def test_real_gateway_never_reaches_a_vendor_with_a_tier_chain(monkeypatch):
    """With no self-hosted deployment configured, every AIVO id is skipped
    and the call fails — the vendor SDK is never invoked."""
    import sys
    import types

    try:  # pragma: no cover - toolchain dependent
        import litellm
    except BaseException:
        litellm = types.ModuleType("litellm")
        litellm.set_verbose = False
        sys.modules["litellm"] = litellm
    from ai_svc.services import llm_gateway

    async def _vendor(**kwargs):  # pragma: no cover — must never run
        raise AssertionError(f"vendor SDK reached with {kwargs.get('model')}")

    monkeypatch.setattr(llm_gateway.litellm, "acompletion", _vendor, raising=False)
    for key in ("AIVO_SELF_HOSTED_MODELS", "AIVO_MODEL_GATEWAY_URL", "AIVO_SELF_HOSTED_DEFAULT_MODEL"):
        monkeypatch.delenv(key, raising=False)

    for tier in ("decision", "teach", "plan"):
        with pytest.raises(Exception) as err:
            asyncio.run(
                llm_gateway.generate_completion(
                    system_prompt="s", user_prompt="u", model_chain=tier_chain(tier)
                )
            )
        assert "vendor SDK reached" not in str(err.value)

    with pytest.raises(SelfHostedUnavailable):
        asyncio.run(
            llm_gateway.generate_completion_self_hosted(
                system_prompt="s", user_prompt="u", model_chain=tier_chain("plan")
            )
        )
