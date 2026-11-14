"""High-severity moderation alerts never go to a made-up address.

Red team 2026-11-04: ``ADMIN_ALERT_EMAIL`` defaulted to ``safety@aivo.local``,
which cannot receive mail, and no environment set the variable, so every
high-severity alert was posted to comms-svc for an address nobody reads.

The recipient is now resolved (``ADMIN_ALERT_EMAIL``, then the helm-delivered
``SAFETY_MODERATOR_EMAIL``, then a local default only in development/test).
With no recipient the alert is NOT posted: it is logged at error level and a
content-free marker is written to the local moderation log.

Synthetic data only; no network.
"""

import json
import logging
from unittest.mock import MagicMock

import pytest

from ai_svc.services import moderation_client

PAYLOAD = {
    "content": "synthetic flagged text that must not be copied into the marker",
    "flagReason": "self_harm",
    "flagConfidence": 0.97,
    "tutorSku": "atlas",
    "modelUsed": "synthetic/model",
    "learnerId": "lrn_synthetic",
}


@pytest.fixture
def local_log(monkeypatch, tmp_path):
    path = tmp_path / "moderation.log"
    monkeypatch.setattr(moderation_client, "LOCAL_LOG_PATH", path)
    return path


@pytest.fixture
def http_client(monkeypatch):
    client_cls = MagicMock()
    monkeypatch.setattr(moderation_client.httpx, "Client", client_cls)
    return client_cls


def _posts(client_cls):
    return client_cls.return_value.__enter__.return_value.post.call_args_list


class TestResolveAdminAlertEmail:
    def test_service_specific_override_wins(self):
        env = {
            "ADMIN_ALERT_EMAIL": " alerts@example.test ",
            "SAFETY_MODERATOR_EMAIL": "moderator@example.test",
            "NODE_ENV": "production",
        }
        assert moderation_client.resolve_admin_alert_email(env) == "alerts@example.test"

    @pytest.mark.parametrize("node_env", ["production", "staging", "development", "test", None])
    def test_falls_back_to_the_shared_moderator_inbox(self, node_env):
        env = {"SAFETY_MODERATOR_EMAIL": "moderator@example.test"}
        if node_env is not None:
            env["NODE_ENV"] = node_env
        assert moderation_client.resolve_admin_alert_email(env) == "moderator@example.test"

    @pytest.mark.parametrize("node_env", ["development", "test"])
    def test_local_default_only_in_development_and_test(self, node_env):
        resolved = moderation_client.resolve_admin_alert_email({"NODE_ENV": node_env})
        assert resolved == moderation_client.LOCAL_ADMIN_ALERT_EMAIL
        assert resolved.endswith("@localhost")

    @pytest.mark.parametrize("node_env", ["production", "staging", "prod", "", None])
    def test_no_recipient_is_none_never_a_made_up_address(self, node_env):
        env = {} if node_env is None else {"NODE_ENV": node_env}
        assert moderation_client.resolve_admin_alert_email(env) is None
        blank = {**env, "ADMIN_ALERT_EMAIL": "  ", "SAFETY_MODERATOR_EMAIL": ""}
        assert moderation_client.resolve_admin_alert_email(blank) is None

    def test_the_old_undeliverable_default_is_gone(self):
        from pathlib import Path

        source = Path(moderation_client.__file__).read_text(encoding="utf-8")
        assert '"safety@aivo.local"' not in source


class TestSendAdminAlert:
    def test_configured_recipient_is_posted_to_comms(self, monkeypatch, http_client, local_log):
        monkeypatch.setattr(moderation_client, "ADMIN_ALERT_EMAIL", "moderator@example.test")
        moderation_client._send_admin_alert(dict(PAYLOAD))
        posts = _posts(http_client)
        assert len(posts) == 1
        assert posts[0].args[0].endswith("/api/comms/internal/admin-alert")
        assert posts[0].kwargs["json"]["to"] == "moderator@example.test"
        assert posts[0].kwargs["json"]["flagReason"] == "self_harm"
        assert not local_log.exists()

    def test_missing_recipient_is_loud_and_tracked_not_sent(
        self, monkeypatch, http_client, local_log, caplog
    ):
        monkeypatch.setattr(moderation_client, "ADMIN_ALERT_EMAIL", None)
        with caplog.at_level(logging.ERROR, logger="ai-svc.moderation_client"):
            moderation_client._send_admin_alert(dict(PAYLOAD))
        assert _posts(http_client) == []
        errors = [r for r in caplog.records if r.levelno >= logging.ERROR]
        assert len(errors) == 1
        assert "no recipient configured" in errors[0].getMessage()
        lines = local_log.read_text(encoding="utf-8").splitlines()
        assert len(lines) == 1
        marker = json.loads(lines[0])
        assert marker["adminAlert"] == "undelivered_no_recipient"
        assert marker["flagReason"] == "self_harm"
        assert marker["tutorSku"] == "atlas"
        # The marker carries no flagged content, learner id or address.
        assert "content" not in marker
        assert "learnerId" not in marker
        assert "@" not in lines[0]

    def test_high_severity_event_without_recipient_never_posts_an_alert(
        self, monkeypatch, http_client, local_log
    ):
        monkeypatch.setattr(moderation_client, "ADMIN_ALERT_EMAIL", None)
        monkeypatch.setattr(moderation_client, "_trip_circuit_if_needed", lambda *a, **k: None)
        moderation_client.log_moderation_event(
            content="synthetic", flag_reason="self_harm", flag_confidence=0.95, tutor_sku="atlas"
        )
        urls = [call.args[0] for call in _posts(http_client)]
        assert len(urls) == 1 and urls[0].endswith("/api/admin-svc/internal/moderation")
        assert all("admin-alert" not in url for url in urls)
        markers = [json.loads(line) for line in local_log.read_text(encoding="utf-8").splitlines()]
        assert [m.get("adminAlert") for m in markers] == ["undelivered_no_recipient"]
