"""B08: ai-svc refuses to boot in production or staging with vendor model
credentials, a vendor endpoint, or an inference mode other than
self_hosted_only. (Formerly: refused to boot WITHOUT a vendor key.)
"""

import pytest

from ai_svc.main import assert_no_hosted_providers
from ai_svc.services.inference_policy import HOSTED_PROVIDER_ENV_VARS


class TestHostedProviderBootGuard:
    @pytest.mark.parametrize("name", HOSTED_PROVIDER_ENV_VARS)
    @pytest.mark.parametrize("env_key,env_value", [("NODE_ENV", "production"), ("AIVO_ENV", "staging")])
    def test_vendor_variable_refuses_boot(self, name, env_key, env_value):
        with pytest.raises(RuntimeError) as err:
            assert_no_hosted_providers({env_key: env_value, name: "secret-value"})
        assert name in str(err.value)
        assert "secret-value" not in str(err.value)

    def test_keyless_production_boots(self):
        assert_no_hosted_providers({"NODE_ENV": "production"})

    def test_hybrid_mode_refuses_production_boot(self):
        with pytest.raises(RuntimeError, match="AIVO_INFERENCE_MODE"):
            assert_no_hosted_providers({"ENV": "production", "AIVO_INFERENCE_MODE": "hybrid"})

    def test_non_production_is_unrestricted(self):
        assert_no_hosted_providers({})
        assert_no_hosted_providers({"NODE_ENV": "development", "ANTHROPIC_API_KEY": "sk-x"})
