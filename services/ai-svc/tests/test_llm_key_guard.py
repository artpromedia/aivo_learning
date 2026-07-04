"""ai-svc must not boot keyless in production.

A keyless production pod turns every generation route into a 503 — the
failure the adaptive-learning audit found shipping silently. The guard makes
it one loud rollout failure instead.
"""

import pytest

from ai_svc.main import assert_llm_keys_configured


class TestLlmKeyGuard:
    def test_production_without_keys_raises(self):
        with pytest.raises(RuntimeError, match="no LLM provider key"):
            assert_llm_keys_configured({"NODE_ENV": "production"})

    def test_production_with_anthropic_key_boots(self):
        assert_llm_keys_configured({"NODE_ENV": "production", "ANTHROPIC_API_KEY": "sk-x"})

    def test_production_with_fallback_provider_key_boots(self):
        assert_llm_keys_configured({"ENV": "production", "GEMINI_API_KEY": "g-x"})

    def test_explicit_keyless_opt_in_boots(self):
        assert_llm_keys_configured({"NODE_ENV": "production", "AIVO_ALLOW_KEYLESS_AI": "1"})

    def test_non_production_is_unrestricted(self):
        assert_llm_keys_configured({})
        assert_llm_keys_configured({"NODE_ENV": "development"})
