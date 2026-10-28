"""Production requires owned inference; vendor credentials are insufficient."""

import pytest

from ai_svc.main import assert_llm_keys_configured


@pytest.mark.parametrize("stage", ["production", "staging"])
@pytest.mark.parametrize(
    "extra",
    [
        {},
        {"ANTHROPIC_API_KEY": "sk-test"},
        {"GEMINI_API_KEY": "test"},
        {"AIVO_ALLOW_KEYLESS_AI": "1"},
    ],
)
def test_runtime_cannot_boot_with_only_a_vendor_key_or_bypass(stage, extra):
    with pytest.raises(RuntimeError):
        assert_llm_keys_configured({"NODE_ENV": stage, **extra})


def test_owned_inference_needs_no_vendor_key():
    assert_llm_keys_configured(
        {
            "NODE_ENV": "production",
            "AIVO_MODEL_GATEWAY_URL": "http://models.svc",
            "AIVO_SELF_HOSTED_MODELS": "aivo-educore,aivo-tutor",
            "AIVO_WORKLOAD_TOKEN_FILE": "/run/aivo/token",
        }
    )


def test_development_may_boot_without_inference():
    assert_llm_keys_configured({"NODE_ENV": "development"})
