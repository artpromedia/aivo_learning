"""IX03 — ai-svc must not boot in production/staging without the flags map.

AIVO_FEATURE_RESPONSIBLE_AI_GUARDRAILS arrives only through the
aivo-enterprise-flags ConfigMap. Its consumers read ABSENT as OFF, so a pod
that never received the map ran the guardrail plane silently disabled. The
boot guard turns that into one loud rollout failure, while an explicit
"false" stays a legal operator kill-switch.
"""

import pytest

from ai_svc.main import GUARDRAIL_FLAG_ENV, assert_guardrail_flags_configured


class TestGuardrailFlagBootGuard:
    def test_production_with_flag_unset_refuses(self):
        with pytest.raises(RuntimeError, match="aivo-enterprise-flags ConfigMap never"):
            assert_guardrail_flags_configured({"NODE_ENV": "production"})

    def test_env_production_with_flag_unset_refuses(self):
        with pytest.raises(RuntimeError, match="not set"):
            assert_guardrail_flags_configured({"ENV": "production"})

    def test_staging_with_flag_unset_refuses(self):
        with pytest.raises(RuntimeError, match="not set"):
            assert_guardrail_flags_configured({"NODE_ENV": "staging"})

    def test_production_with_blank_flag_refuses(self):
        with pytest.raises(RuntimeError, match="not set"):
            assert_guardrail_flags_configured({"NODE_ENV": "production", GUARDRAIL_FLAG_ENV: "  "})

    def test_production_with_true_boots(self):
        assert_guardrail_flags_configured({"NODE_ENV": "production", GUARDRAIL_FLAG_ENV: "true"})

    @pytest.mark.parametrize("value", ["false", "FALSE", "0", "no", "off", " False "])
    def test_production_explicit_kill_switch_boots(self, value):
        assert_guardrail_flags_configured({"NODE_ENV": "production", GUARDRAIL_FLAG_ENV: value})

    @pytest.mark.parametrize("value", ["1", "yes", "on", "TRUE"])
    def test_staging_truthy_spellings_boot(self, value):
        assert_guardrail_flags_configured({"ENV": "staging", GUARDRAIL_FLAG_ENV: value})

    @pytest.mark.parametrize("value", ["maybe", "enabled", "2", "tru"])
    def test_production_non_boolean_refuses(self, value):
        with pytest.raises(RuntimeError, match="is not a boolean"):
            assert_guardrail_flags_configured({"NODE_ENV": "production", GUARDRAIL_FLAG_ENV: value})

    def test_development_with_flag_unset_boots(self):
        assert_guardrail_flags_configured({})
        assert_guardrail_flags_configured({"NODE_ENV": "development"})
        assert_guardrail_flags_configured({"NODE_ENV": "test"})

    def test_development_with_garbage_boots(self):
        # Dev/test stay permissive: only prod-like pods prove the mount.
        assert_guardrail_flags_configured({"NODE_ENV": "development", GUARDRAIL_FLAG_ENV: "maybe"})
