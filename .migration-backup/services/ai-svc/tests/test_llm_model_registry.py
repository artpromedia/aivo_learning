"""The model chains and the tables that must move with them.

Three things have to stay in lockstep whenever a model is added to a chain,
and none of them fail loudly on their own:

  1. **Sampling.** Anthropic REMOVED `temperature` on Opus 4.7 and every Opus
     since — sending it is a 400, not a warning. A missing entry in
     MODELS_WITHOUT_TEMPERATURE means every call to that model fails and the
     gateway quietly cascades to a cheaper, weaker fallback. The symptom is
     "the expensive model never seems to be used", which nobody files a bug for.

  2. **Pricing.** `_calculate_cost` feeds the per-tenant daily budget ledger.
     An unpriced model bills at a placeholder rate far below any frontier
     model, so the cap trips late and the tenant overspends.

  3. **Thinking.** Opus 5 thinks by default where Opus 4.7/4.8 did not, and
     `max_tokens` bounds thinking and answer together — so inheriting that
     default silently truncates the JSON callers.

The scans below read the ai_svc source tree rather than a hand-maintained
list, so an Opus added to a chain in a file this suite has never heard of is
still caught.
"""

import pathlib
import re

import pytest

SRC = pathlib.Path(__file__).resolve().parents[1] / "src" / "ai_svc"

# Published Anthropic rates, USD per MILLION tokens. The table under test is
# per 1K, so the expected value is these divided by 1000 — stated in the units
# the pricing page uses, since that is what a future editor will be reading.
PUBLISHED_USD_PER_MTOK = {
    "anthropic/claude-opus-5": (5.00, 25.00),
    "anthropic/claude-opus-4-8": (5.00, 25.00),
    "anthropic/claude-opus-4-7": (5.00, 25.00),
    "anthropic/claude-sonnet-4-6": (3.00, 15.00),
    "anthropic/claude-haiku-4-5": (1.00, 5.00),
}


def _gateway():
    """Import the gateway without requiring the provider SDK to load."""
    import sys
    import types

    try:  # pragma: no cover - depends on the toolchain, not on our logic
        import litellm  # noqa: F401
    except BaseException:  # a broken native dep raises PanicException
        stub = types.ModuleType("litellm")
        stub.set_verbose = False
        sys.modules.setdefault("litellm", stub)

    from ai_svc.services import llm_gateway

    return llm_gateway


def _anthropic_models_in_source() -> dict[str, list[str]]:
    """Every `anthropic/claude-*` literal in the service source, by model."""
    found: dict[str, list[str]] = {}
    for path in SRC.rglob("*.py"):
        for match in re.finditer(r'"(anthropic/claude-[a-z0-9.\-]+)"', path.read_text(encoding="utf-8")):
            found.setdefault(match.group(1), []).append(str(path.relative_to(SRC)))
    return found


class TestChainOrder:
    def test_priority_leads_with_the_newest_opus(self):
        g = _gateway()
        assert g.MODEL_PRIORITY[0] == "anthropic/claude-opus-5"
        assert g.MODEL_PRIORITY[1] == "anthropic/claude-opus-4-8"

    def test_anthropic_is_preferred_over_every_other_provider(self):
        # The whole chain is Anthropic-first by design; a non-Anthropic model
        # ahead of an Anthropic one would silently re-order the house model.
        g = _gateway()
        providers = [m.split("/", 1)[0] for m in g.MODEL_PRIORITY]
        last_anthropic = max(i for i, p in enumerate(providers) if p == "anthropic")
        assert providers[: last_anthropic + 1] == ["anthropic"] * (last_anthropic + 1), (
            f"non-Anthropic model ahead of an Anthropic one: {g.MODEL_PRIORITY}"
        )

    def test_agent_tiers_are_self_hosted(self):
        # BX08 item 7: the agent/planning tiers run only on AIVO's own
        # models; the plan tier is the reasoner (no hosted Opus any more).
        from ai_svc.agent.tiering import MODEL_TIERS

        assert MODEL_TIERS["plan"] == ["aivo-reasoner"]
        for chain in MODEL_TIERS.values():
            assert chain and all(m.startswith("aivo-") for m in chain), chain


class TestEveryOpusIsRegistered:
    """Source-tree scan — catches chains in files this suite doesn't import."""

    def test_every_opus_rejects_temperature(self):
        g = _gateway()
        missing = {
            model: files
            for model, files in _anthropic_models_in_source().items()
            if "opus" in model and model not in g.MODELS_WITHOUT_TEMPERATURE
        }
        assert not missing, (
            f"Opus model(s) not in MODELS_WITHOUT_TEMPERATURE: {missing}. "
            "Sending `temperature` to these returns 400 and the gateway falls "
            "back to a weaker model instead of surfacing the error."
        )

    def test_every_anthropic_model_in_a_chain_is_priced(self):
        g = _gateway()
        from ai_svc.agent.tiering import MODEL_TIERS

        chained = set(g.MODEL_PRIORITY) | set(g.VISION_MODEL_PRIORITY)
        for chain in MODEL_TIERS.values():
            chained.update(chain)

        # Self-hosted AIVO models bill nothing through the vendor ledger
        # (the plane path records cost_cents=0), so only hosted ids need a rate.
        unpriced = sorted(
            m for m in chained if m not in g.COST_PER_1K_TOKENS and not m.startswith("aivo-")
        )
        assert not unpriced, (
            f"model(s) in a chain with no COST_PER_1K_TOKENS entry: {unpriced}. "
            "These bill at the placeholder rate, so per-tenant budget caps "
            "under-count and trip late."
        )


class TestPricing:
    @pytest.mark.parametrize("model", sorted(PUBLISHED_USD_PER_MTOK))
    def test_matches_published_rate(self, model):
        g = _gateway()
        prompt_mtok, completion_mtok = PUBLISHED_USD_PER_MTOK[model]
        entry = g.COST_PER_1K_TOKENS[model]
        assert entry["prompt"] == pytest.approx(prompt_mtok / 1000)
        assert entry["completion"] == pytest.approx(completion_mtok / 1000)

    def test_opus_costs_more_than_sonnet_costs_more_than_haiku(self):
        # A transposed decimal point still matches "some number"; ordering is
        # the check that a fat-fingered rate can't quietly pass.
        g = _gateway()
        opus = g.COST_PER_1K_TOKENS["anthropic/claude-opus-5"]["completion"]
        sonnet = g.COST_PER_1K_TOKENS["anthropic/claude-sonnet-4-6"]["completion"]
        haiku = g.COST_PER_1K_TOKENS["anthropic/claude-haiku-4-5"]["completion"]
        assert opus > sonnet > haiku

    def test_unpriced_model_warns_instead_of_silently_under_billing(self, caplog):
        g = _gateway()
        with caplog.at_level("WARNING"):
            g._calculate_cost("anthropic/claude-not-in-the-table", 1000, 1000)
        assert any("COST_PER_1K_TOKENS" in r.message for r in caplog.records)


class TestThinkingPolicy:
    def test_opus_5_does_not_inherit_thinking_on_by_default(self, monkeypatch):
        # max_tokens bounds thinking AND the answer together, so inheriting
        # Opus 5's new default would truncate the json_object callers.
        g = _gateway()
        monkeypatch.delenv("AIVO_LLM_THINKING", raising=False)
        assert g._thinking_config("anthropic/claude-opus-5") == {"type": "disabled"}

    def test_thinking_can_be_enabled_without_a_deploy(self, monkeypatch):
        g = _gateway()
        monkeypatch.setenv("AIVO_LLM_THINKING", "adaptive")
        assert g._thinking_config("anthropic/claude-opus-5") == {"type": "adaptive"}

    @pytest.mark.parametrize(
        "model",
        ["anthropic/claude-opus-4-8", "anthropic/claude-sonnet-4-6", "gemini/gemini-3.0-pro", "openai/gpt-5.5"],
    )
    def test_param_is_omitted_where_it_does_not_apply(self, model, monkeypatch):
        # Opus 4.8 already runs thinking-off when unset, and `thinking` is not
        # a defined field for the Gemini/OpenAI fallbacks — send it to neither.
        g = _gateway()
        monkeypatch.setenv("AIVO_LLM_THINKING", "adaptive")
        assert g._thinking_config(model) is None

    def test_both_call_paths_apply_the_policy(self):
        # The chat path was added later than the completion path once before;
        # pin that neither can drift without the other.
        source = (SRC / "services" / "llm_gateway.py").read_text(encoding="utf-8")
        assert source.count("_thinking_config(model)") == 2, (
            "both generate_completion and generate_chat_completion must apply "
            "the thinking policy"
        )
