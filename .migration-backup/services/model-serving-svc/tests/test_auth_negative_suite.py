"""CC-05 — the auth negative suite over the REAL gateway routes (HTTP level).

The app is booted the way production boots — `AIVO_ENV=production`,
`MODEL_SERVING_AUTH_MODE=identity`, a mounted trust document + JWKS — and
every case below is a request against the live FastAPI routes. No DB is
needed: authorization is decided BEFORE any registry access, so a request
that "passes the gate" answers the honest `registry-database-unconfigured`
envelope (503) rather than 401/403. Each test name is the case; the
evidence bundle (docs/aivo-model-program/evidence/cc-05/auth-negative-suite.json)
is generated from this file's junit output.

Registry: `DATABASE_URL` is set to a placeholder so the production boot gate
(PROD-AUTH-SHARED-STATE) is satisfied, and `db.get_engine` is disabled so no
connection is ever attempted. Consequently the single-use replay store and
the runtime kill switch run PROCESS-LOCAL here — disclosed by the gateway on
every audit line, in `/health` and in the kill-switch responses (asserted
below). The registry-backed, cross-replica behaviour is proven against real
PostgreSQL in tests/test_shared_state_db.py.
"""

from __future__ import annotations

import json
import logging
import time
import uuid
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient

from model_serving_svc import db as db_module, kill_switch, workload_identity as wi
from model_serving_svc.jws_verify import b64url_encode
from tests.test_workload_identity import GRANTS, RSA_NEW, RSA_OLD, SUBJECTS, write_json
from tests.workload_identity_testkit import (
    K8S_ISSUER,
    ec_key,
    jwks,
    k8s_claims,
    mint,
    rsa_key,
    trust_document,
)

INVOKE = "/api/model-serving/v1/aivo-embed/invoke"
SHADOW = "/api/model-serving/v1/aivo-embed/shadow-invoke"
REGISTER = "/api/model-serving/internal/deployments"
ROLLBACK = "/api/model-serving/internal/deployments/dep_x/rollback"
KILL = "/api/model-serving/internal/kill-switch"
CLAIM = "/api/model-serving/internal/model-program/campaigns/claim"
SOURCES = "/api/model-serving/internal/model-program/sources"
READINESS = "/api/model-serving/readiness"
DEPLOYMENTS = "/api/model-serving/deployments"
HEALTH = "/api/model-serving/health"

MUTATIONS = [
    ("register", "POST", REGISTER, {"stage": "offline"}),
    ("promote", "POST", REGISTER, {"stage": "canary"}),
    ("rollback", "POST", ROLLBACK, None),
    ("kill-switch", "POST", KILL, {"modelId": "aivo-embed", "engaged": True, "reason": "test"}),
    ("program.govern", "POST", SOURCES, {}),
    ("campaign.run", "POST", CLAIM, {"runnerId": "r"}),
]


def bearer(token: str, **extra: str) -> dict[str, str]:
    return {"authorization": f"Bearer {token}", **extra}


class HttpRealm:
    def __init__(self, root: Path, monkeypatch: pytest.MonkeyPatch):
        self.jwks_path = root / "jwks.json"
        self.trust_path = root / "trust.json"
        write_json(self.jwks_path, jwks(rsa_key(RSA_OLD)))
        write_json(self.trust_path, trust_document(K8S_ISSUER, str(self.jwks_path), GRANTS))
        for var in (
            "DATABASE_URL",
            "INTERNAL_SERVICE_TOKEN",
            "AIVO_TRAINING_RUNNER_TOKEN",
            "AIVO_MODEL_KILL_SWITCH",
            wi.SUNSET_ENV,
            wi.TRUST_JSON_ENV,
        ):
            monkeypatch.delenv(var, raising=False)
        monkeypatch.setenv("AIVO_ENV", "production")
        monkeypatch.setenv(wi.AUTH_MODE_ENV, "identity")
        monkeypatch.setenv(wi.TRUST_FILE_ENV, str(self.trust_path))
        # The boot gate requires a registry for cross-replica state; the engine
        # itself is disabled so the honest envelope proves the gate was passed
        # and nothing ever connects to the placeholder.
        monkeypatch.setenv("DATABASE_URL", "postgresql://registry-disabled.invalid/aivo")
        monkeypatch.setattr(db_module, "_state", {"engine": None, "sessions": None})
        monkeypatch.setattr(db_module, "get_engine", lambda: None)
        # Hot-reload the trust document on every request in tests.
        monkeypatch.setattr(wi, "TRUST_RELOAD_CHECK_SECONDS", 0.0)
        self.monkeypatch = monkeypatch
        wi.reset_state_for_tests()
        kill_switch.reset_for_tests()

    def token(self, who: str, audience: str | list[str], key=None, **overrides: Any) -> str:
        _, _, namespace, name = SUBJECTS[who].split(":", 3)
        return mint(key or rsa_key(RSA_OLD), k8s_claims(namespace, name, audience, **overrides))


@pytest.fixture
def realm(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    yield HttpRealm(tmp_path, monkeypatch)
    wi.reset_state_for_tests()
    kill_switch.reset_for_tests()


@pytest.fixture
def client(realm: HttpRealm):
    from model_serving_svc.main import app

    with TestClient(app) as test_client:
        yield test_client


def passed_gate(response) -> bool:
    """Authorization succeeded: the route answered from BEHIND the gate — a
    2xx/404/422, or the registry's honest unavailable envelope (503), never an
    auth 401/403/503."""
    if response.status_code in (401, 403):
        return False
    if response.status_code != 503:
        return True
    body = response.json()
    detail = body.get("detail")
    return "unavailable" in body or (isinstance(detail, dict) and "unavailable" in detail)


def reason(response) -> str:
    return response.json()["detail"]["reason"]


# ── Missing / static credentials ─────────────────────────────────────────


@pytest.mark.parametrize(
    "name,method,path,body",
    [("invoke", "POST", INVOKE, {}), ("shadow", "POST", SHADOW, {}), *MUTATIONS],
)
def test_missing_token_is_401(client: TestClient, name: str, method: str, path: str, body):
    response = client.request(method, path, json=body)
    assert response.status_code == 401, response.text
    assert reason(response) == "missing-credentials"


def test_static_token_is_refused_in_production_after_cutover(client: TestClient, realm: HttpRealm):
    realm.monkeypatch.setenv("INTERNAL_SERVICE_TOKEN", "s3cret")
    realm.monkeypatch.setenv("AIVO_TRAINING_RUNNER_TOKEN", "runner-s3cret")
    for _, method, path, body in [("invoke", "POST", INVOKE, {}), *MUTATIONS]:
        response = client.request(
            method,
            path,
            json=body,
            headers={"x-service-token": "s3cret", "x-runner-token": "runner-s3cret"},
        )
        assert response.status_code == 401, (path, response.text)
        assert reason(response) == "missing-credentials"


def test_static_mode_cannot_even_boot_in_production(realm: HttpRealm):
    from model_serving_svc.config_validator import ProductionConfigError
    from model_serving_svc.main import app

    realm.monkeypatch.setenv(wi.AUTH_MODE_ENV, "static")
    realm.monkeypatch.setenv("INTERNAL_SERVICE_TOKEN", "s3cret")
    with pytest.raises(ProductionConfigError) as excinfo, TestClient(app):
        pass
    assert "PROD-AUTH-STATIC" in str(excinfo.value)
    # Defense in depth: even a process that skipped the boot gate refuses per request.
    response = TestClient(app).post(INVOKE, json={}, headers={"x-service-token": "s3cret"})
    assert response.status_code == 503 and reason(response) == "static-mode-refused-in-production"


def test_static_token_after_sunset_in_dual_mode_is_refused(client: TestClient, realm: HttpRealm):
    realm.monkeypatch.setenv(wi.AUTH_MODE_ENV, "dual")
    realm.monkeypatch.setenv(wi.SUNSET_ENV, "2026-01-01T00:00:00Z")  # already passed
    realm.monkeypatch.setenv("INTERNAL_SERVICE_TOKEN", "s3cret")
    response = client.post(INVOKE, json={}, headers={"x-service-token": "s3cret"})
    assert response.status_code == 401 and reason(response) == "static-token-sunset"
    # Identity still serves.
    assert passed_gate(
        client.post(INVOKE, json={}, headers=bearer(realm.token("ai-svc", "model-serving:invoke")))
    )


def test_dual_mode_accepts_static_and_identity_during_the_window(
    client: TestClient, realm: HttpRealm, caplog
):
    realm.monkeypatch.setenv(wi.AUTH_MODE_ENV, "dual")
    realm.monkeypatch.setenv(
        wi.SUNSET_ENV, time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(time.time() + 7 * 86400))
    )
    realm.monkeypatch.setenv("INTERNAL_SERVICE_TOKEN", "s3cret")
    with caplog.at_level(logging.INFO, logger="model-serving-svc.auth"):
        static = client.post(INVOKE, json={}, headers={"x-service-token": "s3cret"})
        identity = client.post(
            INVOKE, json={}, headers=bearer(realm.token("ai-svc", "model-serving:invoke"))
        )
        broken = client.post(
            INVOKE, json={}, headers={**bearer("not.a.jwt"), "x-service-token": "s3cret"}
        )
    assert passed_gate(static) and passed_gate(identity)
    assert broken.status_code == 401 and reason(broken) == "malformed-token"  # never downgraded
    modes = [
        record["authMode"]
        for record in (
            json.loads(r.getMessage()) for r in caplog.records if r.getMessage().startswith("{")
        )
        if record.get("event") == "auth_decision"
    ]
    assert "static" in modes and "identity" in modes  # the soak can count remaining static callers
    assert "s3cret" not in "\n".join(r.getMessage() for r in caplog.records)


def test_dual_mode_in_production_without_a_sunset_refuses_static(realm: HttpRealm):
    from model_serving_svc.config_validator import ProductionConfigError
    from model_serving_svc.main import app

    realm.monkeypatch.setenv(wi.AUTH_MODE_ENV, "dual")
    realm.monkeypatch.setenv("INTERNAL_SERVICE_TOKEN", "s3cret")
    with pytest.raises(ProductionConfigError) as excinfo, TestClient(app):
        pass
    assert "PROD-AUTH-DUAL-SUNSET" in str(excinfo.value)
    response = TestClient(app).post(INVOKE, json={}, headers={"x-service-token": "s3cret"})
    assert response.status_code == 503 and reason(response) == "dual-mode-sunset-unconfigured"


# ── Positive paths and separation of duties ──────────────────────────────


def test_invoke_identity_passes_the_gate_for_inference(client: TestClient, realm: HttpRealm):
    token = realm.token("ai-svc", "model-serving:invoke")
    response = client.post(INVOKE, json={"input": "x"}, headers=bearer(token))
    assert response.status_code == 503 and response.json()["unavailable"]["reasonCodes"] == [
        "registry-database-unconfigured"
    ]
    assert passed_gate(client.post(SHADOW, json={}, headers=bearer(token)))
    # Reusable within its lifetime by design (projected tokens are presented on every call).
    assert passed_gate(client.post(INVOKE, json={}, headers=bearer(token)))
    # Unknown model ids stay 404 behind the gate, never a fallback.
    assert (
        client.post(
            "/api/model-serving/v1/gpt-9/invoke", json={}, headers=bearer(token)
        ).status_code
        == 404
    )


@pytest.mark.parametrize("name,method,path,body", MUTATIONS)
def test_privilege_escalation_invoke_identity_cannot_mutate(
    client: TestClient, realm: HttpRealm, name: str, method: str, path: str, body
):
    token = realm.token("ai-svc", "model-serving:invoke")
    response = client.request(method, path, json=body, headers=bearer(token))
    assert response.status_code == 403, (name, response.text)
    assert reason(response) == "scope-not-granted"


def test_deployment_identity_cannot_invoke_unless_separately_granted(
    client: TestClient, realm: HttpRealm
):
    release = client.post(
        INVOKE, json={}, headers=bearer(realm.token("release", "model-serving:promote"))
    )
    assert release.status_code == 403 and reason(release) == "scope-not-granted"
    verifier = client.post(
        INVOKE, json={}, headers=bearer(realm.token("canary-verifier", "model-serving:invoke"))
    )
    assert passed_gate(verifier)


def test_register_and_promote_are_distinct_scopes(client: TestClient, realm: HttpRealm):
    register_token = realm.token("release", "model-serving:binding.register")
    promote_token = realm.token("release", "model-serving:promote")
    # A register-audience token cannot register at a TRAFFIC stage...
    response = client.post(REGISTER, json={"stage": "canary"}, headers=bearer(register_token))
    assert response.status_code == 403 and reason(response) == "scope-not-granted"
    assert "promote" in response.json()["detail"]["message"]
    # ...and a promote-audience token cannot register below traffic.
    response = client.post(REGISTER, json={"stage": "offline"}, headers=bearer(promote_token))
    assert (
        response.status_code == 403 and "binding.register" in response.json()["detail"]["message"]
    )
    # The right audience passes the gate (and then meets body validation, 422 — behind the gate).
    response = client.post(
        REGISTER,
        json={"stage": "offline"},
        headers=bearer(realm.token("release", "model-serving:binding.register")),
    )
    assert response.status_code == 422
    response = client.post(
        REGISTER,
        json={"stage": "production"},
        headers=bearer(realm.token("release", "model-serving:promote")),
    )
    assert response.status_code == 422


def test_rollback_and_kill_switch_scopes(client: TestClient, realm: HttpRealm):
    assert passed_gate(
        client.post(ROLLBACK, headers=bearer(realm.token("release", "model-serving:rollback")))
    )
    ops_no_rollback = client.post(
        ROLLBACK, headers=bearer(realm.token("ops", "model-serving:rollback"))
    )
    assert ops_no_rollback.status_code == 403
    release_no_kill = client.post(
        KILL,
        json={"modelId": "aivo-embed", "engaged": True, "reason": "x"},
        headers=bearer(realm.token("release", "model-serving:kill-switch")),
    )
    assert release_no_kill.status_code == 403


def test_kill_switch_engaged_by_ops_identity_stops_inference(client: TestClient, realm: HttpRealm):
    invoke_token = realm.token("ai-svc", "model-serving:invoke")
    before = client.post(INVOKE, json={}, headers=bearer(invoke_token))
    assert before.json()["unavailable"]["reasonCodes"] == ["registry-database-unconfigured"]
    engaged = client.post(
        KILL,
        json={"modelId": "aivo-embed", "engaged": True, "reason": "incident INC-1"},
        headers=bearer(realm.token("ops", "model-serving:kill-switch")),
    )
    assert engaged.status_code == 200, engaged.text
    assert engaged.json()["state"]["engagedModels"] == ["aivo-embed"]
    assert SUBJECTS["ops"] in engaged.json()["killSwitch"]["actor"]
    after = client.post(INVOKE, json={}, headers=bearer(invoke_token))
    assert after.status_code == 503 and after.json()["unavailable"]["reasonCodes"] == [
        "kill-switch"
    ]
    assert client.get(HEALTH).json()["killSwitch"] == ["aivo-embed"]
    released = client.post(
        KILL,
        json={"modelId": "aivo-embed", "engaged": False, "reason": "resolved"},
        headers=bearer(realm.token("ops", "model-serving:kill-switch")),
    )
    assert released.status_code == 200 and released.json()["killSwitch"]["wasEngaged"] is True
    assert client.post(INVOKE, json={}, headers=bearer(invoke_token)).json()["unavailable"][
        "reasonCodes"
    ] == ["registry-database-unconfigured"]
    invalid = client.post(
        KILL,
        json={"modelId": "gpt-9", "engaged": "yes"},
        headers=bearer(realm.token("ops", "model-serving:kill-switch")),
    )
    assert invalid.status_code == 422 and {"engaged:must-be-boolean", "reason:required"} <= set(
        invalid.json()["detail"]["issues"]
    )


def test_campaign_runner_identity_is_narrow(client: TestClient, realm: HttpRealm):
    runner = realm.token("runner", "model-serving:campaign.run")
    assert passed_gate(client.post(CLAIM, json={"runnerId": "r"}, headers=bearer(runner)))
    # A runner can never govern (approve/qualify/promote) — structurally different scope.
    assert client.post(SOURCES, json={}, headers=bearer(runner)).status_code == 403
    assert (
        client.post(REGISTER, json={"stage": "offline"}, headers=bearer(runner)).status_code == 403
    )
    # And the governance proxy identity cannot act as a runner.
    console = realm.token("console", "model-serving:program.govern")
    assert client.post(CLAIM, json={"runnerId": "r"}, headers=bearer(console)).status_code == 403
    # C02: the console WORKLOAD identity passes the workload gate but a governance
    # mutation still needs the verified HUMAN delegation (tests/test_human_delegation.py
    # covers the positive path); the workload token alone is never a human decision.
    resp = client.post(SOURCES, json={}, headers=bearer(console))
    assert resp.status_code == 401 and reason(resp) == "human-delegation-required"


# ── Wrong audience / confused deputy ─────────────────────────────────────


def test_wrong_audience_is_refused(client: TestClient, realm: HttpRealm):
    response = client.post(
        INVOKE, json={}, headers=bearer(realm.token("ai-svc", "model-serving:read"))
    )
    assert response.status_code == 403 and reason(response) == "scope-not-granted"
    response = client.post(
        ROLLBACK, headers=bearer(realm.token("release", "model-serving:promote"))
    )
    assert response.status_code == 403 and reason(response) == "scope-not-granted"


def test_confused_deputy_token_for_ai_svc_audience_is_refused(client: TestClient, realm: HttpRealm):
    response = client.post(INVOKE, json={}, headers=bearer(realm.token("ai-svc", "ai-svc")))
    assert response.status_code == 401 and reason(response) == "audience-foreign"
    response = client.post(
        INVOKE, json={}, headers=bearer(realm.token("ai-svc", ["model-serving:invoke", "ai-svc"]))
    )
    assert response.status_code == 401 and reason(response) == "audience-foreign"


# ── Time ─────────────────────────────────────────────────────────────────


def test_expired_token_is_refused(client: TestClient, realm: HttpRealm):
    token = realm.token("ai-svc", "model-serving:invoke", now=time.time() - 4000, ttl=600)
    response = client.post(INVOKE, json={}, headers=bearer(token))
    assert response.status_code == 401 and reason(response) == "token-expired"


def test_not_yet_valid_token_is_refused(client: TestClient, realm: HttpRealm):
    token = realm.token("ai-svc", "model-serving:invoke", nbf=int(time.time()) + 3600)
    response = client.post(INVOKE, json={}, headers=bearer(token))
    assert response.status_code == 401 and reason(response) == "token-not-yet-valid"


# ── Replay ───────────────────────────────────────────────────────────────


def test_replay_same_jti_twice_on_a_single_use_operation(client: TestClient, realm: HttpRealm):
    token = realm.token("ops", "model-serving:kill-switch")
    body = {"modelId": "aivo-embed", "engaged": True, "reason": "first use"}
    assert client.post(KILL, json=body, headers=bearer(token)).status_code == 200
    replay = client.post(KILL, json=body, headers=bearer(token))
    assert replay.status_code == 401 and reason(replay) == "replay-detected"
    # Same subject, fresh token → accepted again.
    assert (
        client.post(
            KILL,
            json={**body, "engaged": False},
            headers=bearer(realm.token("ops", "model-serving:kill-switch")),
        ).status_code
        == 200
    )


def test_single_use_token_cannot_be_replayed_inside_the_clock_skew_grace(
    client: TestClient, realm: HttpRealm
):
    """A promote token already inside its clock-skew grace (exp 30 s ago,
    skew 60 s) is still valid — and is consumed by its first use like any
    other, so the second presentation is a replay, not a fresh acceptance."""
    token = realm.token("release", "model-serving:promote", now=time.time() - 630, ttl=600)
    first = client.post(REGISTER, json={"stage": "canary"}, headers=bearer(token))
    assert first.status_code == 422, first.text  # behind the gate (body validation)
    replay = client.post(REGISTER, json={"stage": "canary"}, headers=bearer(token))
    assert replay.status_code == 401 and reason(replay) == "replay-detected"
    dead = realm.token("release", "model-serving:promote", now=time.time() - 700, ttl=600)
    expired = client.post(REGISTER, json={"stage": "canary"}, headers=bearer(dead))
    assert expired.status_code == 401 and reason(expired) == "token-expired"


def test_single_use_operation_without_jti_is_refused(client: TestClient, realm: HttpRealm):
    token = realm.token("release", "model-serving:rollback", jti=None)
    response = client.post(ROLLBACK, headers=bearer(token))
    assert response.status_code == 401 and reason(response) == "jti-required"


# ── Forgery ──────────────────────────────────────────────────────────────


def test_unsigned_alg_none_token_is_refused(client: TestClient, realm: HttpRealm):
    claims = k8s_claims("aivo-prod", "ai-svc", "model-serving:invoke")
    token = mint(rsa_key(RSA_OLD), claims, header_overrides={"alg": "none"})
    response = client.post(INVOKE, json={}, headers=bearer(token))
    assert response.status_code == 401 and reason(response) == "algorithm-not-allowed"


def test_tampered_signature_is_refused(client: TestClient, realm: HttpRealm):
    token = realm.token("ai-svc", "model-serving:invoke")
    header, payload, signature = token.split(".")
    tampered = header + "." + payload + "." + ("A" if signature[0] != "A" else "B") + signature[1:]
    response = client.post(INVOKE, json={}, headers=bearer(tampered))
    assert response.status_code == 401 and reason(response) == "signature-invalid"


def test_tampered_claims_are_refused(client: TestClient, realm: HttpRealm):
    token = realm.token("ai-svc", "model-serving:invoke")
    header, payload, signature = token.split(".")
    claims = json.loads(wi.b64url_decode(payload))
    claims["aud"] = ["model-serving:promote"]
    payload = b64url_encode(json.dumps(claims, separators=(",", ":"), sort_keys=True).encode())
    response = client.post(
        REGISTER, json={"stage": "canary"}, headers=bearer(f"{header}.{payload}.{signature}")
    )
    assert response.status_code == 401 and reason(response) == "signature-invalid"


def test_token_signed_by_an_unpublished_key_is_refused(client: TestClient, realm: HttpRealm):
    token = realm.token("ai-svc", "model-serving:invoke", key=rsa_key("never-published"))
    response = client.post(INVOKE, json={}, headers=bearer(token))
    assert response.status_code == 401 and reason(response) == "unknown-kid"


# ── Rotation without downtime ────────────────────────────────────────────


def test_rotation_without_downtime(client: TestClient, realm: HttpRealm):
    old_token = realm.token("ai-svc", "model-serving:invoke", key=rsa_key(RSA_OLD))
    new_token = realm.token("ai-svc", "model-serving:invoke", key=rsa_key(RSA_NEW))
    assert passed_gate(client.post(INVOKE, json={}, headers=bearer(old_token)))
    assert reason(client.post(INVOKE, json={}, headers=bearer(new_token))) == "unknown-kid"
    # Overlap: publish the new key, keep the old — no request fails.
    write_json(realm.jwks_path, jwks(rsa_key(RSA_OLD), rsa_key(RSA_NEW)))
    assert passed_gate(client.post(INVOKE, json={}, headers=bearer(new_token)))
    assert passed_gate(client.post(INVOKE, json={}, headers=bearer(old_token)))
    # Retire the old key.
    write_json(realm.jwks_path, jwks(rsa_key(RSA_NEW)))
    assert reason(client.post(INVOKE, json={}, headers=bearer(old_token))) == "unknown-kid"
    assert passed_gate(client.post(INVOKE, json={}, headers=bearer(new_token)))


def test_es256_jwt_svid_shaped_token_is_accepted(client: TestClient, realm: HttpRealm):
    """SPIFFE JWT-SVIDs are ES256 by default; the same verifier serves a mesh."""
    write_json(realm.jwks_path, jwks(rsa_key(RSA_OLD), ec_key("spire-1")))
    assert passed_gate(
        client.post(
            INVOKE,
            json={},
            headers=bearer(realm.token("ai-svc", "model-serving:invoke", key=ec_key("spire-1"))),
        )
    )


# ── Revocation ───────────────────────────────────────────────────────────


def test_revocation_takes_effect_without_restart(client: TestClient, realm: HttpRealm):
    jti = str(uuid.uuid4())
    token = realm.token("ai-svc", "model-serving:invoke", jti=jti)
    assert passed_gate(client.post(INVOKE, json={}, headers=bearer(token)))
    write_json(
        realm.trust_path,
        trust_document(K8S_ISSUER, str(realm.jwks_path), GRANTS, revocations={"jti": [jti]}),
    )
    response = client.post(INVOKE, json={}, headers=bearer(token))
    assert response.status_code == 401 and reason(response) == "token-revoked"
    write_json(
        realm.trust_path,
        trust_document(
            K8S_ISSUER,
            str(realm.jwks_path),
            GRANTS,
            revocations={"subjects": [{"issuer": K8S_ISSUER, "subject": SUBJECTS["ai-svc"]}]},
        ),
    )
    response = client.post(
        INVOKE, json={}, headers=bearer(realm.token("ai-svc", "model-serving:invoke"))
    )
    assert response.status_code == 403 and reason(response) == "subject-revoked"


# ── Unsigned headers, read routes, health ────────────────────────────────


def test_spoofed_identity_headers_are_ignored(client: TestClient, realm: HttpRealm):
    spoof = {
        "x-service-identity": SUBJECTS["ops"],
        "x-forwarded-client-cert": "URI=spiffe://aivo/ops",
        "x-forwarded-for": "10.1.2.3",
    }
    response = client.post(
        KILL, json={"modelId": "aivo-embed", "engaged": True, "reason": "x"}, headers=spoof
    )
    assert response.status_code == 401
    response = client.post(
        KILL,
        json={"modelId": "aivo-embed", "engaged": True, "reason": "x"},
        headers={**spoof, **bearer(realm.token("ai-svc", "model-serving:invoke"))},
    )
    assert response.status_code == 403


def test_read_routes_require_the_read_scope_in_identity_mode(client: TestClient, realm: HttpRealm):
    for path in (READINESS, DEPLOYMENTS, KILL, "/api/model-serving/model-program/campaigns"):
        assert client.get(path).status_code == 401, path
        assert (
            client.get(
                path, headers=bearer(realm.token("ai-svc", "model-serving:invoke"))
            ).status_code
            == 403
        ), path
        assert passed_gate(
            client.get(path, headers=bearer(realm.token("console", "model-serving:read")))
        ), path


def test_read_routes_stay_open_in_legacy_modes(realm: HttpRealm):
    from model_serving_svc.main import app

    realm.monkeypatch.setenv("AIVO_ENV", "development")
    realm.monkeypatch.setenv(wi.AUTH_MODE_ENV, "static")
    realm.monkeypatch.setenv("INTERNAL_SERVICE_TOKEN", "dev")
    with TestClient(app) as client:
        assert passed_gate(client.get(READINESS))
        assert client.get(KILL).status_code == 200
        # A presented bearer token is still verified rather than ignored.
        realm.monkeypatch.setenv(wi.AUTH_MODE_ENV, "dual")
        assert reason(client.get(READINESS, headers=bearer("garbage"))) == "malformed-token"


def test_dual_mode_anonymous_reads_end_with_the_static_window(client: TestClient, realm: HttpRealm):
    realm.monkeypatch.setenv(wi.AUTH_MODE_ENV, "dual")
    realm.monkeypatch.setenv(wi.SUNSET_ENV, "2026-01-01T00:00:00Z")  # already passed
    for path in (READINESS, DEPLOYMENTS, KILL, "/api/model-serving/model-program/campaigns"):
        response = client.get(path)
        assert response.status_code == 401 and reason(response) == "static-token-sunset", path
        assert passed_gate(
            client.get(path, headers=bearer(realm.token("console", "model-serving:read")))
        ), path
    # Inside the window the legacy open read still works.
    realm.monkeypatch.setenv(
        wi.SUNSET_ENV, time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(time.time() + 86400))
    )
    assert passed_gate(client.get(READINESS))


def test_health_stays_open_and_reports_auth_mode(client: TestClient):
    response = client.get(HEALTH)
    assert response.status_code == 200 and response.json()["authMode"] == "identity"


def test_health_and_kill_switch_disclose_process_local_state(client: TestClient, realm: HttpRealm):
    """Without a registry the runtime kill switch and replay tracking are
    per process: the gateway says so wherever it reports state — it never
    implies a cluster-wide effect it cannot deliver."""
    health = client.get(HEALTH).json()
    assert health["registryConfigured"] is False
    assert health["sharedState"] == {
        "replayStore": "process-local",
        "killSwitchStore": "process-local",
        "killSwitchStoreStatus": "process-local",
        "replicaLocal": True,
    }
    engaged = client.post(
        KILL,
        json={"modelId": "aivo-embed", "engaged": True, "reason": "disclosure check"},
        headers=bearer(realm.token("ops", "model-serving:kill-switch")),
    ).json()
    assert engaged["killSwitch"]["propagation"] == "this-process-only"
    assert engaged["killSwitch"]["replicaLocal"] is True
    assert engaged["state"]["store"] == "process-local" and engaged["state"]["replicaLocal"] is True
    state = client.get(KILL, headers=bearer(realm.token("console", "model-serving:read"))).json()
    assert state["replicaLocal"] is True and state["engagedModels"] == ["aivo-embed"]


def test_trust_document_problems_are_not_disclosed_to_the_caller(
    client: TestClient, realm: HttpRealm
):
    realm.trust_path.write_text("{not json", encoding="utf-8")
    response = client.post(
        INVOKE, json={}, headers=bearer(realm.token("ai-svc", "model-serving:invoke"))
    )
    assert response.status_code == 503 and reason(response) == "trust-document-invalid"
    assert str(realm.trust_path) not in response.text and "JSON" not in response.text


def test_no_bearer_material_ever_reaches_the_logs(client: TestClient, realm: HttpRealm, caplog):
    tokens = [
        realm.token("ai-svc", "model-serving:invoke"),
        realm.token("release", "model-serving:promote"),
        realm.token("ops", "model-serving:kill-switch"),
    ]
    realm.monkeypatch.setenv("INTERNAL_SERVICE_TOKEN", "static-should-never-log")
    with caplog.at_level(logging.DEBUG):
        client.post(INVOKE, json={}, headers=bearer(tokens[0]))
        client.post(REGISTER, json={"stage": "canary"}, headers=bearer(tokens[1]))
        client.post(
            KILL,
            json={"modelId": "aivo-embed", "engaged": True, "reason": "log check"},
            headers=bearer(tokens[2]),
        )
        client.post(
            KILL,
            json={"modelId": "aivo-embed", "engaged": True, "reason": "replay"},
            headers=bearer(tokens[2]),
        )
        client.post(INVOKE, json={}, headers={"x-service-token": "static-should-never-log"})
        client.post(INVOKE, json={}, headers=bearer("garbage.garbage.garbage"))
    text = "\n".join(r.getMessage() for r in caplog.records)
    assert "auth_decision" in text
    for token in tokens:
        assert token not in text and token.split(".")[2] not in text
    assert "static-should-never-log" not in text
