"""C02 — worker credentials for standalone (RunPod) runners.

DB-free: the runner routes run against a fake registry session that keeps
one campaign row (status / claimed_by / attempt) so claim, heartbeat,
suspend and fail can be driven end to end over HTTP with either credential
kind — the legacy runner token (static mode) or the worker credential the
claim issued.
"""

from __future__ import annotations

import base64
import json
import logging
import time
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient

from model_serving_svc import worker_credentials as wc, workload_identity as wi
from model_serving_svc.routes import model_program as model_program_routes
from tests.test_auth_negative_suite import reason
from tests.test_human_delegation import (
    CAMPAIGNS,
    PREFIX,
    SOURCES,
    FakeResult,
    GovernanceRealm,
    audit_lines,
)
from tests.test_workload_identity import SUBJECTS

CLAIM = f"{CAMPAIGNS}/claim"
KEY = "worker-credential-key-for-tests-only-0123456789"
RUNNER = {"x-runner-token": "runner-token"}
CAMPAIGN_ID = "aaaaaaaa-0000-4000-8000-000000000001"
OTHER_CAMPAIGN = "bbbbbbbb-0000-4000-8000-000000000002"


class RunnerFakeSession:
    """One campaign row and the statements the runner protocol issues."""

    def __init__(self, status: str = "queued", attempt: int = 0, claimed_by: str | None = None):
        self.status = status
        self.attempt = attempt
        self.claimed_by = claimed_by
        self.max_attempts = 3
        self.events: list[dict[str, Any]] = []
        self.statements: list[str] = []
        self.committed = False
        self.rolled_back = False
        self.closed = False

    def _claimable(self) -> bool:
        return self.status in ("queued", "checkpointed") and self.attempt < self.max_attempts

    def execute(self, statement, params=None):
        sql = " ".join(str(statement).split())
        self.statements.append(sql)
        params = params or {}
        if "RETURNING id, status, attempt" in sql:
            bound = "WHERE id = :cid" in sql
            if bound and (params["cid"] != CAMPAIGN_ID or params["attempt"] != self.attempt):
                return FakeResult([])
            same_runner = self.status == "running" and self.claimed_by == params["runner"]
            if not (self._claimable() or (bound and same_runner)):
                return FakeResult([])
            self.status, self.claimed_by, self.attempt = (
                "running",
                params["runner"],
                self.attempt + 1,
            )
            return FakeResult([(CAMPAIGN_ID, "running", self.attempt)])
        if "INSERT INTO training_campaign_events" in sql:
            self.events.append(dict(params))
            return FakeResult()
        if sql.startswith("SELECT * FROM training_campaigns"):
            return FakeResult([{"id": CAMPAIGN_ID, "status": self.status, "attempt": self.attempt}])
        if "FROM training_campaign_manifests" in sql:
            return FakeResult([])
        if "FROM training_campaigns WHERE id = :cid FOR UPDATE" in sql:
            if params.get("cid") != CAMPAIGN_ID:
                return FakeResult([])
            return FakeResult(
                [
                    (
                        self.status,
                        self.claimed_by,
                        "aivo-educore",
                        "0.1.0-c02",
                        "track-b",
                        "sha256:" + "c" * 64,
                        self.attempt,
                    )
                ]
            )
        if sql.startswith("UPDATE training_campaigns"):
            if "status = 'failed'" in sql:
                self.status = "failed"
            if "status = 'checkpointed'" in sql:
                self.status = "checkpointed"
            return FakeResult()
        return FakeResult()

    def commit(self):
        self.committed = True

    def rollback(self):
        self.rolled_back = True

    def close(self):
        self.closed = True


@pytest.fixture
def realm(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    governance = GovernanceRealm(tmp_path, monkeypatch)
    monkeypatch.setenv(wc.WORKER_CREDENTIAL_KEY_ENV, KEY)
    yield governance
    wi.reset_state_for_tests()


@pytest.fixture
def client():
    from model_serving_svc.main import app

    with TestClient(app) as test_client:
        yield test_client


def use_session(monkeypatch: pytest.MonkeyPatch, session: RunnerFakeSession) -> None:
    monkeypatch.setattr(model_program_routes, "get_session", lambda: session)


def worker(token: str) -> dict[str, str]:
    return {"authorization": f"{wc.WORKER_SCHEME} {token}"}


def claim_as_runner(client: TestClient, runner_id: str = "pod-1") -> dict[str, Any]:
    response = client.post(CLAIM, json={"runnerId": runner_id}, headers=RUNNER)
    assert response.status_code == 200, response.text
    return response.json()


# ── Unit: the token ───────────────────────────────────────────────────────


def test_mint_and_parse_roundtrip_and_ttl_rules():
    key = KEY.encode()
    now = 1_800_000_000.0
    token, cred = wc.mint_worker_credential(
        key, campaign_id=CAMPAIGN_ID, attempt=2, runner_id="pod-1", lease_seconds=900, now=now
    )
    assert token.startswith("aw1.") and len(token.split(".")) == 3
    parsed = wc.parse_worker_credential(token, key, now=now + 10)
    assert parsed == cred
    assert parsed.expires_at - parsed.issued_at == 900 * wc.LEASE_MULTIPLIER
    assert wc.worker_ttl_seconds(10_000) == wc.MAX_WORKER_TTL_SECONDS
    assert wc.worker_ttl_seconds(1) == 60
    document = cred.document(token)
    assert document["audience"] == wc.WORKER_AUDIENCE and document["campaignId"] == CAMPAIGN_ID
    assert document["attempt"] == 2 and document["runnerId"] == "pod-1"
    assert document["expiresAt"].endswith("+00:00")
    assert wc.credential_key({wc.WORKER_CREDENTIAL_KEY_ENV: "short"}) is None
    assert wc.credential_key({}) is None


@pytest.mark.parametrize(
    "mutate,expected",
    [
        (lambda t: t[:-4] + "AAAA", "worker-credential-signature-invalid"),
        (lambda t: "aw0." + t.split(".", 1)[1], "worker-credential-malformed"),
        (lambda t: "not-a-token", "worker-credential-malformed"),
    ],
)
def test_parse_refuses_tampered_or_malformed_tokens(mutate, expected):
    key = KEY.encode()
    token, _ = wc.mint_worker_credential(
        key, campaign_id=CAMPAIGN_ID, attempt=1, runner_id="pod-1", lease_seconds=60
    )
    with pytest.raises(wi.AuthRejected) as excinfo:
        wc.parse_worker_credential(mutate(token), key, now=time.time())
    assert excinfo.value.reason == expected


def _forge(payload: dict[str, Any], key: bytes = KEY.encode()) -> str:
    payload_b64 = (
        base64.urlsafe_b64encode(
            json.dumps(payload, sort_keys=True, separators=(",", ":")).encode()
        )
        .decode()
        .rstrip("=")
    )
    return f"{wc.TOKEN_VERSION}.{payload_b64}.{wc._signature(key, payload_b64)}"


def test_parse_refuses_expired_and_foreign_audience_credentials():
    now = int(time.time())
    base = {"cid": CAMPAIGN_ID, "att": 1, "rid": "pod-1", "jti": "j1", "iat": now - 100}
    expired = _forge({**base, "aud": wc.WORKER_AUDIENCE, "exp": now - 200})
    with pytest.raises(wi.AuthRejected) as excinfo:
        wc.parse_worker_credential(expired, KEY.encode(), now=now)
    assert excinfo.value.reason == "worker-credential-expired"
    foreign = _forge({**base, "aud": "model-serving:invoke", "exp": now + 200})
    with pytest.raises(wi.AuthRejected) as excinfo:
        wc.parse_worker_credential(foreign, KEY.encode(), now=now)
    assert excinfo.value.reason == "worker-credential-audience"
    other_key = _forge({**base, "aud": wc.WORKER_AUDIENCE, "exp": now + 200}, key=b"x" * 32)
    with pytest.raises(wi.AuthRejected) as excinfo:
        wc.parse_worker_credential(other_key, KEY.encode(), now=now)
    assert excinfo.value.reason == "worker-credential-signature-invalid"


# ── HTTP: claim issues, heartbeat rotates, fail retires ───────────────────


def test_claim_issues_a_worker_credential_bound_to_the_attempt(
    client: TestClient, realm: GovernanceRealm, monkeypatch: pytest.MonkeyPatch, caplog
):
    session = RunnerFakeSession()
    use_session(monkeypatch, session)
    with caplog.at_level(logging.DEBUG):
        out = claim_as_runner(client)
    assert out["claimed"] is True and out["campaign"]["id"] == CAMPAIGN_ID
    cred = out["workerCredential"]
    assert cred["campaignId"] == CAMPAIGN_ID and cred["attempt"] == 1
    assert cred["runnerId"] == "pod-1" and cred["audience"] == wc.WORKER_AUDIENCE
    assert "workerCredentialReason" not in out
    parsed = wc.parse_worker_credential(cred["token"], KEY.encode(), now=time.time())
    assert parsed.attempt == 1
    [event] = session.events
    assert event["actor"] == "runner:pod-1"
    assert json.loads(event["details"])["runnerCredential"] == "workload"
    assert cred["token"] not in "\n".join(r.getMessage() for r in caplog.records)


def test_claim_without_a_control_plane_key_still_works_for_kubernetes_callers(
    client: TestClient, realm: GovernanceRealm, monkeypatch: pytest.MonkeyPatch
):
    realm.monkeypatch.delenv(wc.WORKER_CREDENTIAL_KEY_ENV)
    use_session(monkeypatch, RunnerFakeSession())
    out = claim_as_runner(client)
    assert out["claimed"] is True
    assert out["workerCredential"] is None
    assert out["workerCredentialReason"] == wc.KEY_UNCONFIGURED
    # …but nobody can present a worker credential to such a gateway.
    response = client.post(
        f"{CAMPAIGNS}/{CAMPAIGN_ID}/heartbeat",
        json={"runnerId": "pod-1"},
        headers=worker("aw1.x.y"),
    )
    assert response.status_code == 503 and reason(response) == wc.KEY_UNCONFIGURED


def test_heartbeat_with_the_worker_credential_rotates_with_overlap(
    client: TestClient, realm: GovernanceRealm, monkeypatch: pytest.MonkeyPatch, caplog
):
    session = RunnerFakeSession()
    use_session(monkeypatch, session)
    first = claim_as_runner(client)["workerCredential"]["token"]
    with caplog.at_level(logging.INFO, logger="model-serving-svc.auth"):
        response = client.post(
            f"{CAMPAIGNS}/{CAMPAIGN_ID}/heartbeat",
            json={"runnerId": "pod-1"},
            headers=worker(first),
        )
    assert response.status_code == 200, response.text
    rotated = response.json()["workerCredential"]
    assert rotated["token"] != first and rotated["attempt"] == 1
    decision = next(
        line for line in audit_lines(caplog) if line.get("event") == "worker_credential_decision"
    )
    assert decision["outcome"] == "accepted" and decision["campaignId"] == CAMPAIGN_ID
    assert decision["runnerId"] == "pod-1" and len(decision["jtiDigest"]) == 16
    # Overlap: the previous credential keeps working until its own expiry.
    for token in (first, rotated["token"]):
        response = client.post(
            f"{CAMPAIGNS}/{CAMPAIGN_ID}/heartbeat",
            json={"runnerId": "pod-1"},
            headers=worker(token),
        )
        assert response.status_code == 200, response.text
    # A plain runner-token heartbeat is unchanged and is not handed a credential.
    response = client.post(
        f"{CAMPAIGNS}/{CAMPAIGN_ID}/heartbeat", json={"runnerId": "pod-1"}, headers=RUNNER
    )
    assert response.status_code == 200 and "workerCredential" not in response.json()


def test_a_stolen_worker_credential_cannot_touch_another_campaign(
    client: TestClient, realm: GovernanceRealm, monkeypatch: pytest.MonkeyPatch
):
    use_session(monkeypatch, RunnerFakeSession())
    token = claim_as_runner(client)["workerCredential"]["token"]
    for action, body in (
        ("heartbeat", {"runnerId": "pod-1"}),
        ("suspend", {"runnerId": "pod-1", "checkpoint": {"step": 1}}),
        ("fail", {"runnerId": "pod-1", "reason": "x"}),
        ("complete", {"runnerId": "pod-1", "artifactDigest": "sha256:" + "a" * 64, "receipt": {}}),
    ):
        response = client.post(
            f"{CAMPAIGNS}/{OTHER_CAMPAIGN}/{action}", json=body, headers=worker(token)
        )
        assert response.status_code == 403, (action, response.text)
        assert reason(response) == "worker-credential-campaign-mismatch"


def test_worker_credential_cannot_reach_governance_or_reads(
    client: TestClient, realm: GovernanceRealm, monkeypatch: pytest.MonkeyPatch
):
    use_session(monkeypatch, RunnerFakeSession())
    token = claim_as_runner(client)["workerCredential"]["token"]
    response = client.post(SOURCES, json={"actorId": "x"}, headers=worker(token))
    assert response.status_code == 401 and reason(response) == "malformed-authorization"
    response = client.post(
        f"{CAMPAIGNS}/{CAMPAIGN_ID}/transition",
        json={"toStatus": "approved"},
        headers=worker(token),
    )
    assert response.status_code == 401 and reason(response) == "malformed-authorization"
    response = client.post(
        f"{PREFIX}/internal/deployments", json={"stage": "canary"}, headers=worker(token)
    )
    assert response.status_code == 401


def test_stale_attempt_wrong_runner_expired_and_foreign_credentials_are_refused(
    client: TestClient, realm: GovernanceRealm, monkeypatch: pytest.MonkeyPatch
):
    session = RunnerFakeSession()
    use_session(monkeypatch, session)
    token = claim_as_runner(client)["workerCredential"]["token"]
    # Wrong runner id in the body for a credential bound to pod-1.
    response = client.post(
        f"{CAMPAIGNS}/{CAMPAIGN_ID}/heartbeat", json={"runnerId": "pod-2"}, headers=worker(token)
    )
    assert response.status_code == 403 and reason(response) == "worker-credential-runner-mismatch"
    # The campaign moved on to another attempt (re-claimed elsewhere).
    session.attempt = 2
    response = client.post(
        f"{CAMPAIGNS}/{CAMPAIGN_ID}/heartbeat", json={"runnerId": "pod-1"}, headers=worker(token)
    )
    assert response.status_code == 403 and reason(response) == "worker-credential-attempt-mismatch"
    session.attempt = 1
    now = int(time.time())
    expired = _forge(
        {"aud": wc.WORKER_AUDIENCE, "cid": CAMPAIGN_ID, "att": 1, "rid": "pod-1", "jti": "j",
         "iat": now - 7200, "exp": now - 3600}
    )  # fmt: skip
    response = client.post(
        f"{CAMPAIGNS}/{CAMPAIGN_ID}/heartbeat", json={"runnerId": "pod-1"}, headers=worker(expired)
    )
    assert response.status_code == 401 and reason(response) == "worker-credential-expired"
    foreign = _forge(
        {"aud": "model-serving:promote", "cid": CAMPAIGN_ID, "att": 1, "rid": "pod-1", "jti": "j",
         "iat": now, "exp": now + 600}
    )  # fmt: skip
    response = client.post(
        f"{CAMPAIGNS}/{CAMPAIGN_ID}/heartbeat", json={"runnerId": "pod-1"}, headers=worker(foreign)
    )
    assert response.status_code == 401 and reason(response) == "worker-credential-audience"
    response = client.post(
        f"{CAMPAIGNS}/{CAMPAIGN_ID}/heartbeat",
        json={"runnerId": "pod-1"},
        headers=worker(token[:-3] + "zzz"),
    )
    assert response.status_code == 401
    assert reason(response) == "worker-credential-signature-invalid"


def test_fail_retires_the_presented_credential(
    client: TestClient, realm: GovernanceRealm, monkeypatch: pytest.MonkeyPatch
):
    session = RunnerFakeSession()
    use_session(monkeypatch, session)
    token = claim_as_runner(client)["workerCredential"]["token"]
    response = client.post(
        f"{CAMPAIGNS}/{CAMPAIGN_ID}/fail",
        json={"runnerId": "pod-1", "reason": "oom"},
        headers=worker(token),
    )
    assert response.status_code == 200, response.text
    assert session.status == "failed"
    assert json.loads(session.events[-1]["details"])["runnerCredential"] == "worker-credential"
    # Replaying the retired credential is refused BEFORE the campaign is even looked at.
    response = client.post(
        f"{CAMPAIGNS}/{CAMPAIGN_ID}/heartbeat", json={"runnerId": "pod-1"}, headers=worker(token)
    )
    assert response.status_code == 401 and reason(response) == "worker-credential-consumed"
    response = client.post(CLAIM, json={"runnerId": "pod-1"}, headers=worker(token))
    assert response.status_code == 401 and reason(response) == "worker-credential-consumed"


def test_claim_with_a_worker_credential_is_a_targeted_reclaim(
    client: TestClient, realm: GovernanceRealm, monkeypatch: pytest.MonkeyPatch
):
    session = RunnerFakeSession()
    use_session(monkeypatch, session)
    token = claim_as_runner(client)["workerCredential"]["token"]
    # The Pod restarted inside its lease: the same runner re-attaches, the
    # attempt is bumped and a credential for the NEW attempt is issued.
    response = client.post(CLAIM, json={"runnerId": "pod-1"}, headers=worker(token))
    assert response.status_code == 200, response.text
    out = response.json()
    assert out["claimed"] is True and out["workerCredential"]["attempt"] == 2
    assert session.attempt == 2 and session.claimed_by == "pod-1"
    # The old credential (attempt 1) is now stale for every protocol call.
    response = client.post(CLAIM, json={"runnerId": "pod-1"}, headers=worker(token))
    assert response.status_code == 409, response.text
    assert response.json()["detail"]["error"] == "not_claimable"
    # A worker credential can never claim SOME OTHER campaign: the runner id
    # in the body is pinned and the campaign is the bound one only.
    session.status = "queued"
    response = client.post(
        CLAIM, json={"runnerId": "pod-9"}, headers=worker(out["workerCredential"]["token"])
    )
    assert response.status_code == 403 and reason(response) == "worker-credential-runner-mismatch"


def test_workload_campaign_run_identity_still_speaks_the_protocol(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
):
    realm = GovernanceRealm(tmp_path, monkeypatch, auth_mode="identity")
    monkeypatch.setenv(wc.WORKER_CREDENTIAL_KEY_ENV, KEY)
    session = RunnerFakeSession()
    use_session(monkeypatch, session)
    from model_serving_svc.main import app

    with TestClient(app) as client:
        bearer = realm.workload_token(SUBJECTS["runner"], "model-serving:campaign.run")
        response = client.post(
            CLAIM, json={"runnerId": "job-1"}, headers={"authorization": f"Bearer {bearer}"}
        )
        assert response.status_code == 200, response.text
        assert response.json()["workerCredential"]["runnerId"] == "job-1"
        # The console's govern identity is still not a runner.
        console = realm.workload_token(SUBJECTS["console"])
        response = client.post(
            CLAIM, json={"runnerId": "job-1"}, headers={"authorization": f"Bearer {console}"}
        )
        assert response.status_code == 403
    wi.reset_state_for_tests()
