"""X9: a deployed ai-svc never sends the public dev token / key as a credential.

The senders used to fall back to aivo-internal-dev-token /
``aivo-internal-dev-key`` whenever ``NODE_ENV != "production"`` (so staging
sent it), and some had no guard at all. They now go through
``ai_svc.internal_secret.internal_sender_secret``: the configured value, the
dev value only in local development, else "".
"""

from __future__ import annotations

import pytest

from ai_svc.internal_secret import internal_sender_secret, is_deployed_environment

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
def test_ai_senders_send_no_dev_token_when_deployed(monkeypatch, node_env):
    from ai_svc import audit
    from ai_svc.services import curriculum_client, responsible_ai_client

    monkeypatch.delenv("INTERNAL_SERVICE_TOKEN", raising=False)
    monkeypatch.delenv("ENV", raising=False)
    monkeypatch.setenv("NODE_ENV", node_env)
    # curriculum_client had no guard at all: it sent the dev token everywhere.
    assert curriculum_client._service_headers() == {"X-Service-Token": ""}
    assert responsible_ai_client.service_token() is None
    assert audit._service_token() == "\0PROD_TOKEN_NOT_CONFIGURED\0"


def test_ai_senders_keep_the_dev_token_locally(monkeypatch):
    from ai_svc.services import curriculum_client

    monkeypatch.delenv("INTERNAL_SERVICE_TOKEN", raising=False)
    monkeypatch.delenv("ENV", raising=False)
    monkeypatch.setenv("NODE_ENV", "test")
    assert curriculum_client._service_headers() == {"X-Service-Token": "aivo-internal-dev-token"}


@pytest.mark.parametrize("node_env", ["staging", "production"])
def test_ai_internal_token_receiver_refuses_the_dev_default_when_deployed(monkeypatch, node_env):
    # ai-svc's X-Internal-Auth check accepted "dev-tutor-svc-internal" in
    # staging (only NODE_ENV == "production" was checked).
    from ai_svc import auth

    monkeypatch.delenv("INTERNAL_AI_TOKEN", raising=False)
    monkeypatch.delenv("ENV", raising=False)
    monkeypatch.setenv("NODE_ENV", node_env)
    assert auth._internal_service_token() is None
    assert internal_sender_secret("INTERNAL_AI_TOKEN") == ""


def test_ai_internal_token_dev_default_stays_local(monkeypatch):
    from ai_svc import auth

    monkeypatch.delenv("INTERNAL_AI_TOKEN", raising=False)
    monkeypatch.delenv("ENV", raising=False)
    monkeypatch.setenv("NODE_ENV", "development")
    assert auth._internal_service_token() == "dev-tutor-svc-internal"


@pytest.mark.asyncio
async def test_emit_ai_audit_sends_authorization_bearer_for_audit_svc(monkeypatch):
    """D23 (staging run 1300): audit-svc verifies INTERNAL_SERVICE_TOKEN via
    Authorization: Bearer, not X-Service-Token."""
    from ai_svc import audit

    captured: dict[str, object] = {}

    class _FakeResp:
        status_code = 201
        text = "{}"

    class _FakeClient:
        async def post(self, url, *, json=None, headers=None):
            captured["url"] = url
            captured["headers"] = headers
            captured["json"] = json
            return _FakeResp()

    async def _fake_client():
        return _FakeClient()

    monkeypatch.setenv("INTERNAL_SERVICE_TOKEN", "synthetic-audit-bearer-token")
    monkeypatch.setenv("AUDIT_SVC_URL", "http://audit-svc.internal:3050")
    monkeypatch.setattr(audit, "_get_client", _fake_client)

    await audit.emit_ai_audit(
        event_type="ai.lesson.generated",
        tenant_id="t-1",
        learner_id="l-1",
    )
    assert captured["url"] == "http://audit-svc.internal:3050/api/audit-events"
    assert captured["headers"] == {"Authorization": "Bearer synthetic-audit-bearer-token"}
