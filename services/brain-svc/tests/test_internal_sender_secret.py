"""X9: a deployed brain-svc never sends the public dev token / key as a credential.

The senders used to fall back to aivo-internal-dev-token /
``aivo-internal-dev-key`` whenever ``NODE_ENV != "production"`` (so staging
sent it), and some had no guard at all. They now go through
``brain_svc.internal_secret.internal_sender_secret``: the configured value, the
dev value only in local development, else "".
"""

from __future__ import annotations

import pytest

from brain_svc.internal_secret import internal_sender_secret, is_deployed_environment

DEPLOYED = [
    {"NODE_ENV": "production"},
    {"NODE_ENV": "staging"},
    {"ENV": "production"},
    {"ENV": "Staging"},
    {"NODE_ENV": "development", "ENV": "staging"},
]
LOCAL = [{}, {"NODE_ENV": "development"}, {"NODE_ENV": "test"}, {"NODE_ENV": ""}]


@pytest.mark.parametrize("env", DEPLOYED)
def test_deployed_environment_sends_nothing_when_unset(env):
    assert is_deployed_environment(env) is True
    assert internal_sender_secret("INTERNAL_SERVICE_TOKEN", env) == ""
    assert internal_sender_secret("INTERNAL_SERVICE_KEY", env) == ""
    assert (
        internal_sender_secret("INTERNAL_SERVICE_TOKEN", {**env, "INTERNAL_SERVICE_TOKEN": ""})
        == ""
    )


@pytest.mark.parametrize("env", LOCAL)
def test_local_development_keeps_the_dev_fallback(env):
    assert is_deployed_environment(env) is False
    assert internal_sender_secret("INTERNAL_SERVICE_TOKEN", env) == "aivo-internal-dev-token"
    assert internal_sender_secret("INTERNAL_SERVICE_KEY", env) == "aivo-internal-dev-key"


@pytest.mark.parametrize("env", DEPLOYED + LOCAL)
def test_configured_value_wins_everywhere(env):
    assert (
        internal_sender_secret("INTERNAL_SERVICE_TOKEN", {**env, "INTERNAL_SERVICE_TOKEN": "tok"})
        == "tok"
    )
    assert (
        internal_sender_secret("INTERNAL_SERVICE_KEY", {**env, "INTERNAL_SERVICE_KEY": "key"})
        == "key"
    )
    # Each name keeps its own value.
    assert (
        internal_sender_secret(
            "INTERNAL_SERVICE_KEY", {**env, "INTERNAL_SERVICE_TOKEN": "tok", "NODE_ENV": "staging"}
        )
        == ""
    )


def test_unknown_name_is_refused():
    with pytest.raises(ValueError):
        internal_sender_secret("SOMETHING_ELSE", {})


@pytest.mark.parametrize("node_env", ["staging", "production"])
def test_brain_senders_send_no_dev_token_when_deployed(monkeypatch, node_env):
    from brain_svc import audit
    from brain_svc.routes import brain
    from brain_svc.services import outbox

    monkeypatch.delenv("INTERNAL_SERVICE_TOKEN", raising=False)
    monkeypatch.delenv("ENV", raising=False)
    monkeypatch.setenv("NODE_ENV", node_env)
    assert brain._internal_service_token() == ""
    assert outbox._internal_service_token() == ""
    assert audit._service_token() == "\0PROD_TOKEN_NOT_CONFIGURED\0"
