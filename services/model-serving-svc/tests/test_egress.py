"""GL-A8-4 — egress policy for the self-hosted model plane (invariant 13).

Hosted-provider hosts are ALWAYS refused (no allowlist re-enables them);
an explicit allowlist is default-deny; without one, only cluster-internal
targets pass; an unparseable host fails closed.
"""
import pytest

from model_serving_svc.egress import (
    HOSTED_PROVIDER_DENYLIST,
    EgressDenied,
    check_egress,
    is_egress_allowed,
)


@pytest.fixture(autouse=True)
def _clear_allowlist(monkeypatch):
    monkeypatch.delenv("AIVO_MODEL_EGRESS_ALLOWLIST", raising=False)


def test_hosted_providers_are_always_denied_even_with_allowlist(monkeypatch):
    monkeypatch.setenv("AIVO_MODEL_EGRESS_ALLOWLIST", "api.openai.com,api.anthropic.com")
    for host in ("api.openai.com", "api.anthropic.com", "generativelanguage.googleapis.com"):
        with pytest.raises(EgressDenied) as info:
            check_egress(f"https://{host}/v1/invoke")
        assert "hosted-provider" in info.value.reason
    # Regional subdomains of a denied host are covered by suffix match.
    with pytest.raises(EgressDenied):
        check_egress("https://eastus.api.openai.azure.com/invoke")


def test_denylist_is_non_empty_and_covers_the_majors():
    assert "openai.com" in HOSTED_PROVIDER_DENYLIST
    assert "api.anthropic.com" in HOSTED_PROVIDER_DENYLIST


def test_cluster_internal_targets_pass_without_an_allowlist():
    assert is_egress_allowed("http://aivo-kt-runtime.aivo-prod.svc:8000/invoke")
    assert is_egress_allowed("http://127.0.0.1:8000/invoke")
    assert is_egress_allowed("http://localhost:8001/invoke")


def test_external_host_denied_without_allowlist():
    with pytest.raises(EgressDenied) as info:
        check_egress("https://evil.example.com/invoke")
    assert "not cluster-internal" in info.value.reason


def test_allowlist_is_default_deny(monkeypatch):
    monkeypatch.setenv("AIVO_MODEL_EGRESS_ALLOWLIST", "runtime.internal:8000")
    assert is_egress_allowed("http://runtime.internal:8000/invoke")
    # A sub-host of an allowlisted host is permitted.
    assert is_egress_allowed("http://a.runtime.internal/invoke")
    # Anything else is refused, even loopback (allowlist overrides defaults).
    with pytest.raises(EgressDenied):
        check_egress("http://other.internal/invoke")


def test_unparseable_host_fails_closed():
    with pytest.raises(EgressDenied) as info:
        check_egress("not-a-url")
    assert "no parseable host" in info.value.reason
