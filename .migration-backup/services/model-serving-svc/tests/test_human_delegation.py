"""C02 — the human delegation assertion over the REAL governance routes.

DB-free: `db.get_engine` is disabled, so a request that passes BOTH gates
(workload scope + human delegation) answers the honest
`registry-database-unconfigured` envelope (503) or a validation 422 —
never an auth 401/403 — and the routes whose separation rules matter
(campaign transition, manifest decision) run against a fake session that
records the rows and events they would write.

The realm mounts a trust document with the cluster issuer AND the
`aivo:platform-admin` delegation issuer (its own RSA key); delegations are
minted exactly as the platform-admin BFF mints them (mint.ts): RS256 +
kid, 60 s, bound to subject / operation / method / path / body digest /
jti, `sut` for step-up operations.
"""

from __future__ import annotations

import hashlib
import json
import logging
import time
import uuid
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient

from model_serving_svc import db as db_module, human_delegation as hd, workload_identity as wi
from model_serving_svc.routes import model_program as model_program_routes
from tests.test_auth_negative_suite import passed_gate, reason
from tests.test_workload_identity import GRANTS, RSA_OLD, SUBJECTS, write_json
from tests.workload_identity_testkit import (
    K8S_ISSUER,
    jwks,
    k8s_claims,
    mint,
    rsa_key,
    trust_document,
)

PA_KID = "platform-admin-2026-09"
PREFIX = "/api/model-serving"
SOURCES = f"{PREFIX}/internal/model-program/sources"
MANIFESTS = f"{PREFIX}/internal/model-program/manifests"
CAMPAIGNS = f"{PREFIX}/internal/model-program/campaigns"
SERVICE_TOKEN = "test-token"

AUTHOR = "11111111-1111-4111-8111-111111111111"
APPROVER = "22222222-2222-4222-8222-222222222222"
QUALIFIER = "33333333-3333-4333-8333-333333333333"
AUTOMATION_ACTOR = "44444444-4444-4444-8444-444444444444"
AUTOMATION_SUBJECT = "system:serviceaccount:aivo-prod:release-pipeline"
AUTOMATION_OPERATIONS = [
    "model_program.source.register",
    "model_program.campaign.transition.queued",
    "model_program.campaign.transition.staging",
    "model_program.campaign.transition.canary",
]


def canonical(body: Any) -> bytes:
    return json.dumps(body, sort_keys=True, separators=(",", ":")).encode("utf-8")


def sha(raw: bytes | str) -> str:
    data = raw.encode("utf-8") if isinstance(raw, str) else raw
    return "sha256:" + hashlib.sha256(data).hexdigest()


def delegation_claims(
    *,
    sub: str,
    role: str,
    operation: str,
    method: str,
    path: str,
    body: bytes,
    now: float | None = None,
    ttl: int = 60,
    step_up_token: str | None = None,
    jti: str | bool | None = True,
    **overrides: Any,
) -> dict[str, Any]:
    issued = int(time.time() if now is None else now)
    claims: dict[str, Any] = {
        "iss": wi.HUMAN_DELEGATION_ISSUER,
        "sub": sub,
        "aud": hd.DELEGATION_AUDIENCE,
        "act": operation,
        "htm": method.upper(),
        "htu": path,
        "bh": sha(body),
        "role": role,
        "sid": "sid-login-1",
        "iat": issued,
        "nbf": issued,
        "exp": issued + ttl,
    }
    if step_up_token is not None:
        claims["sut"] = sha(step_up_token)
    if jti is True:
        claims["jti"] = str(uuid.uuid4())
    elif isinstance(jti, str):
        claims["jti"] = jti
    claims.update(overrides)
    # `...` (Ellipsis) as a value REMOVES the claim — tests use it to drop a
    # required claim such as `role`.
    return {k: v for k, v in claims.items() if v is not ...}


def mint_delegation(**kw: Any) -> str:
    return mint(rsa_key(PA_KID), delegation_claims(**kw))


class GovernanceRealm:
    """Static-token workload auth (local/test) + a trusted delegation issuer.
    `auth_mode="identity"` instead mints cluster tokens (automation tests)."""

    def __init__(
        self,
        root: Path,
        monkeypatch: pytest.MonkeyPatch,
        *,
        auth_mode: str = "static",
        delegation_mode: str | None = None,
    ):
        self.jwks_path = root / "jwks.json"
        self.pa_jwks_path = root / "platform-admin-jwks.json"
        self.trust_path = root / "trust.json"
        write_json(self.jwks_path, jwks(rsa_key(RSA_OLD)))
        write_json(self.pa_jwks_path, jwks(rsa_key(PA_KID)))
        write_json(self.trust_path, self.document())
        for var in (
            "DATABASE_URL",
            "AIVO_ENV",
            "INTERNAL_SERVICE_TOKEN",
            "AIVO_TRAINING_RUNNER_TOKEN",
            "IDENTITY_SVC_URL",
            "INTERNAL_SERVICE_KEY",
            hd.DELEGATION_MODE_ENV,
            wi.SUNSET_ENV,
            wi.TRUST_JSON_ENV,
        ):
            monkeypatch.delenv(var, raising=False)
        monkeypatch.setenv(wi.AUTH_MODE_ENV, auth_mode)
        monkeypatch.setenv("INTERNAL_SERVICE_TOKEN", SERVICE_TOKEN)
        monkeypatch.setenv("AIVO_TRAINING_RUNNER_TOKEN", "runner-token")
        monkeypatch.setenv(wi.TRUST_FILE_ENV, str(self.trust_path))
        if delegation_mode is not None:
            monkeypatch.setenv(hd.DELEGATION_MODE_ENV, delegation_mode)
        monkeypatch.setattr(db_module, "_state", {"engine": None, "sessions": None})
        monkeypatch.setattr(db_module, "get_engine", lambda: None)
        monkeypatch.setattr(wi, "TRUST_RELOAD_CHECK_SECONDS", 0.0)
        self.monkeypatch = monkeypatch
        wi.reset_state_for_tests()
        hd.set_step_up_verifier_for_tests(None)

    def document(self) -> dict[str, Any]:
        return trust_document(
            K8S_ISSUER,
            str(self.jwks_path),
            GRANTS,
            extra_issuers=[
                {
                    "issuer": wi.HUMAN_DELEGATION_ISSUER,
                    "jwksFile": str(self.pa_jwks_path),
                    "algorithms": ["RS256"],
                    "maxTokenTtlSeconds": 120,
                }
            ],
            extra_grants=[
                {
                    "issuer": K8S_ISSUER,
                    "subject": AUTOMATION_SUBJECT,
                    "scopes": ["program.govern", "read"],
                    "automationOperations": AUTOMATION_OPERATIONS,
                    "automationActorId": AUTOMATION_ACTOR,
                }
            ],
        )

    def workload_token(self, subject: str, audience: str = "model-serving:program.govern") -> str:
        _, _, namespace, name = subject.split(":", 3)
        return mint(rsa_key(RSA_OLD), k8s_claims(namespace, name, audience))

    def headers(self, *, workload: str | None = None) -> dict[str, str]:
        if workload is not None:
            return {"authorization": f"Bearer {workload}"}
        return {"x-service-token": SERVICE_TOKEN}

    def govern(
        self,
        client: TestClient,
        method: str,
        path: str,
        body: dict[str, Any] | None,
        *,
        sub: str | None,
        role: str = "PLATFORM_ADMIN",
        operation: str = "",
        step_up: str | None = None,
        forward_step_up: bool = True,
        workload: str | None = None,
        extra_headers: dict[str, str] | None = None,
        token: str | None = None,
        **claim_overrides: Any,
    ):
        """One governance call, delegated the way the BFF delegates it."""
        raw = canonical(body) if body is not None else b""
        headers = {"content-type": "application/json", **self.headers(workload=workload)}
        if sub is not None or token is not None:
            headers[hd.DELEGATION_HEADER] = token or mint_delegation(
                sub=sub,
                role=role,
                operation=operation,
                method=method,
                path=path,
                body=raw,
                step_up_token=step_up,
                **claim_overrides,
            )
        if step_up is not None and forward_step_up:
            headers[hd.STEP_UP_HEADER] = step_up
        if extra_headers:
            headers.update(extra_headers)
        return client.request(method, path, content=raw, headers=headers)


@pytest.fixture
def realm(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    yield GovernanceRealm(tmp_path, monkeypatch)
    wi.reset_state_for_tests()
    hd.set_step_up_verifier_for_tests(None)


@pytest.fixture
def required_realm(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    yield GovernanceRealm(tmp_path, monkeypatch, delegation_mode="required")
    wi.reset_state_for_tests()
    hd.set_step_up_verifier_for_tests(None)


@pytest.fixture
def identity_realm(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    yield GovernanceRealm(tmp_path, monkeypatch, auth_mode="identity")
    wi.reset_state_for_tests()
    hd.set_step_up_verifier_for_tests(None)


@pytest.fixture
def client():
    from model_serving_svc.main import app

    with TestClient(app) as test_client:
        yield test_client


def accept_step_up(*_args: Any) -> None:
    return None


# ── Fake registry session (records rows + events; no database) ───────────


class FakeResult:
    def __init__(self, rows: list[Any] | None = None, rowcount: int = 1):
        self._rows = rows or []
        self.rowcount = rowcount

    def mappings(self):
        return self

    def first(self):
        return self._rows[0] if self._rows else None

    def all(self):
        return list(self._rows)


class FakeSession:
    """Answers the statements transition_campaign / decide_manifest issue."""

    def __init__(
        self,
        campaign: dict[str, Any] | None = None,
        manifest: tuple | None = None,
        reports: list[tuple] | None = None,
        bindings: list[Any] | None = None,
    ):
        self.campaign = campaign
        self.manifest = manifest
        self.reports = reports or []
        self.bindings = bindings or []
        self.statements: list[tuple[str, Any]] = []
        self.events: list[dict[str, Any]] = []
        self.updates: list[dict[str, Any]] = []
        self.approvals: list[dict[str, Any]] = []
        self.committed = False
        self.rolled_back = False
        self.closed = False

    def execute(self, statement, params=None):
        sql = " ".join(str(statement).split())
        self.statements.append((sql, params))
        if "INSERT INTO training_campaign_events" in sql:
            self.events.append(dict(params))
            return FakeResult()
        if "FROM training_campaigns WHERE id = :cid FOR UPDATE" in sql:
            return FakeResult([self.campaign] if self.campaign else [])
        if "FROM model_deployment_bindings" in sql:
            return FakeResult(self.bindings)
        if sql.startswith("UPDATE training_campaigns"):
            self.updates.append(dict(params))
            return FakeResult()
        if "FROM training_dataset_manifests WHERE id = :mid FOR UPDATE" in sql:
            return FakeResult([self.manifest] if self.manifest else [])
        if "FROM training_dataset_reports" in sql:
            return FakeResult(self.reports)
        if "INSERT INTO training_dataset_approvals" in sql:
            self.approvals.append(dict(params))
            return FakeResult()
        return FakeResult()

    def commit(self):
        self.committed = True

    def rollback(self):
        self.rolled_back = True

    def close(self):
        self.closed = True


def campaign_row(status: str, **overrides: Any) -> dict[str, Any]:
    row = {
        "status": status,
        "created_by": AUTHOR,
        "approved_by": None,
        "family_member": "aivo-educore",
        "model_version": "0.1.0-c02",
        "artifact_digest": None,
        "receipt_digest": None,
        "receipt": None,
        "eval_suite_version": "eval-suite-v1",
        "code_sha": "0" * 40,
    }
    row.update(overrides)
    return row


def use_session(monkeypatch: pytest.MonkeyPatch, session: FakeSession) -> None:
    monkeypatch.setattr(model_program_routes, "get_session", lambda: session)


def audit_lines(caplog) -> list[dict[str, Any]]:
    out = []
    for record in caplog.records:
        message = record.getMessage()
        if message.startswith("{"):
            try:
                out.append(json.loads(message))
            except ValueError:
                continue
    return out


# ── Unit: verify_delegation ───────────────────────────────────────────────


def _verify(realm: GovernanceRealm, token: str, *, operation: str, path: str = SOURCES,
            body: bytes = b"{}", method: str = "POST", step_up: str | None = None,
            now: float | None = None):  # fmt: skip
    state = wi.get_state()
    trust = state.trust(None, time.time())
    assert trust is not None
    return hd.verify_delegation(
        token,
        method=method,
        path=path,
        raw_body=body,
        step_up_token=step_up,
        operation=operation,
        trust=trust,
        state=state,
        now=time.time() if now is None else now,
    )


def test_verify_delegation_binds_subject_operation_request_and_body(realm: GovernanceRealm):
    body = canonical({"sourceKey": "repo:x"})
    token = mint_delegation(
        sub=AUTHOR,
        role="DEVOPS",
        operation="model_program.source.register",
        method="POST",
        path=SOURCES,
        body=body,
    )
    verified = _verify(realm, token, operation="model_program.source.register", body=body)
    assert verified["sub"] == AUTHOR and verified["role"] == "DEVOPS"
    assert verified["issuer"] == wi.HUMAN_DELEGATION_ISSUER and verified["kid"] == PA_KID
    assert verified["sid"] == "sid-login-1" and verified["step_up_digest"] is None
    assert verified["replay_store"] == "process-local"


@pytest.mark.parametrize(
    "overrides,expected",
    [
        ({"aud": "model-serving:program.govern"}, "delegation-audience"),
        ({"aud": [hd.DELEGATION_AUDIENCE, "other"]}, "delegation-audience"),
        ({"exp": int(time.time()) - 600, "iat": int(time.time()) - 660}, "delegation-expired"),
        ({"ttl": 600}, "delegation-ttl-too-long"),
        ({"sub": "not-a-uuid"}, "delegation-subject-invalid"),
        ({"act": "model_program.manifest.decide"}, "delegation-operation-mismatch"),
        ({"htm": "PUT"}, "delegation-method-mismatch"),
        ({"htu": f"{PREFIX}/internal/model-program/manifests"}, "delegation-path-mismatch"),
        ({"bh": sha(b'{"sourceKey":"tampered"}')}, "delegation-body-mismatch"),
        ({"jti": None}, "delegation-jti-required"),
        ({"role": ...}, "delegation-role-required"),
        (
            {"iat": int(time.time()) + 600, "exp": int(time.time()) + 660},
            "delegation-issued-in-future",
        ),
    ],
)
def test_verify_delegation_refuses_each_broken_binding(realm, overrides, expected):
    body = canonical({"sourceKey": "repo:x"})
    kwargs: dict[str, Any] = {
        "sub": AUTHOR,
        "role": "DEVOPS",
        "operation": "model_program.source.register",
        "method": "POST",
        "path": SOURCES,
        "body": body,
    }
    token = mint(rsa_key(PA_KID), delegation_claims(**{**kwargs, **overrides}))
    with pytest.raises(wi.AuthRejected) as excinfo:
        _verify(realm, token, operation="model_program.source.register", body=body)
    assert excinfo.value.reason == expected


def test_delegation_is_single_use(realm: GovernanceRealm):
    body = b"{}"
    token = mint_delegation(
        sub=AUTHOR, role="DEVOPS", operation="model_program.source.register", method="POST",
        path=SOURCES, body=body,
    )  # fmt: skip
    _verify(realm, token, operation="model_program.source.register", body=body)
    with pytest.raises(wi.AuthRejected) as excinfo:
        _verify(realm, token, operation="model_program.source.register", body=body)
    assert excinfo.value.reason == "delegation-replayed"


def test_delegation_signed_by_the_cluster_issuer_is_refused(realm: GovernanceRealm):
    claims = delegation_claims(
        sub=AUTHOR, role="DEVOPS", operation="model_program.source.register", method="POST",
        path=SOURCES, body=b"{}", iss=K8S_ISSUER,
    )  # fmt: skip
    token = mint(rsa_key(RSA_OLD), claims)
    with pytest.raises(wi.AuthRejected) as excinfo:
        _verify(realm, token, operation="model_program.source.register")
    assert excinfo.value.reason == "delegation-issuer-mismatch"
    # …and a delegation whose signature is not the platform-admin key at all.
    forged = mint(rsa_key(RSA_OLD), claims | {"iss": wi.HUMAN_DELEGATION_ISSUER})
    with pytest.raises(wi.AuthRejected) as excinfo:
        _verify(realm, forged, operation="model_program.source.register")
    assert excinfo.value.reason == "unknown-kid"


def test_delegation_without_the_issuer_in_the_trust_document_is_a_closed_gate(
    realm: GovernanceRealm,
):
    write_json(realm.trust_path, trust_document(K8S_ISSUER, str(realm.jwks_path), GRANTS))
    token = mint_delegation(
        sub=AUTHOR, role="DEVOPS", operation="model_program.source.register", method="POST",
        path=SOURCES, body=b"{}",
    )  # fmt: skip
    with pytest.raises(wi.AuthRejected) as excinfo:
        _verify(realm, token, operation="model_program.source.register")
    assert excinfo.value.status == 503 and excinfo.value.reason == "delegation-issuer-untrusted"


def test_step_up_operation_requires_sut_and_the_matching_grant(realm: GovernanceRealm):
    op = "model_program.manifest.decide"
    path = f"{MANIFESTS}/m1/decision"
    body = canonical({"decision": "approved"})
    hd.set_step_up_verifier_for_tests(accept_step_up)
    no_sut = mint_delegation(sub=APPROVER, role="PLATFORM_ADMIN", operation=op, method="POST",
                             path=path, body=body)  # fmt: skip
    with pytest.raises(wi.AuthRejected) as excinfo:
        _verify(realm, no_sut, operation=op, path=path, body=body, step_up="grant-1")
    assert excinfo.value.reason == "step-up-required"
    bound = mint_delegation(sub=APPROVER, role="PLATFORM_ADMIN", operation=op, method="POST",
                            path=path, body=body, step_up_token="grant-1")  # fmt: skip
    with pytest.raises(wi.AuthRejected) as excinfo:
        _verify(realm, bound, operation=op, path=path, body=body, step_up=None)
    assert excinfo.value.reason == "step-up-required"
    with pytest.raises(wi.AuthRejected) as excinfo:
        _verify(realm, bound, operation=op, path=path, body=body, step_up="another-grant")
    assert excinfo.value.reason == "step-up-token-mismatch"
    # The jti was NOT consumed by the refusals above: the bound delegation
    # still works with its own grant.
    verified = _verify(realm, bound, operation=op, path=path, body=body, step_up="grant-1")
    assert verified["step_up_digest"] == sha("grant-1")


def test_step_up_grant_is_verified_by_identity_svc_and_fails_closed(realm: GovernanceRealm):
    op = "model_program.manifest.decide"
    path = f"{MANIFESTS}/m1/decision"
    body = b"{}"
    seen: list[tuple] = []

    def rejecting(token, scope, subject, role, sid):
        seen.append((token, scope, subject, role, sid))
        return "step-up-rejected:already-used"

    hd.set_step_up_verifier_for_tests(rejecting)
    token = mint_delegation(sub=APPROVER, role="PLATFORM_ADMIN", operation=op, method="POST",
                            path=path, body=body, step_up_token="grant-2")  # fmt: skip
    with pytest.raises(wi.AuthRejected) as excinfo:
        _verify(realm, token, operation=op, path=path, body=body, step_up="grant-2")
    assert excinfo.value.status == 403 and excinfo.value.reason == "step-up-rejected:already-used"
    assert seen == [("grant-2", hd.STEP_UP_SCOPE, APPROVER, "PLATFORM_ADMIN", "sid-login-1")]
    # No verifier configured at all (no IDENTITY_SVC_URL) → 503, never a pass.
    hd.set_step_up_verifier_for_tests(None)
    fresh = mint_delegation(sub=APPROVER, role="PLATFORM_ADMIN", operation=op, method="POST",
                            path=path, body=body, step_up_token="grant-3")  # fmt: skip
    with pytest.raises(wi.AuthRejected) as excinfo:
        _verify(realm, fresh, operation=op, path=path, body=body, step_up="grant-3")
    assert excinfo.value.status == 503
    assert excinfo.value.reason == "step-up-verifier-unconfigured"


# ── Modes ─────────────────────────────────────────────────────────────────


def test_delegation_mode_defaults_follow_the_auth_mode():
    assert hd.delegation_mode({wi.AUTH_MODE_ENV: "static"}) == "optional"
    assert hd.delegation_mode({}) == "optional"
    assert hd.delegation_mode({wi.AUTH_MODE_ENV: "dual"}) == "required"
    assert hd.delegation_mode({wi.AUTH_MODE_ENV: "identity"}) == "required"
    assert hd.delegation_mode({wi.AUTH_MODE_ENV: "static", hd.DELEGATION_MODE_ENV: "required"}) == (
        "required"
    )


def test_optional_mode_is_refused_outside_static_auth(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
):
    realm = GovernanceRealm(tmp_path, monkeypatch, auth_mode="identity", delegation_mode="optional")
    from model_serving_svc.main import app

    with TestClient(app) as client:
        response = realm.govern(
            client, "POST", SOURCES, {"actorId": AUTHOR}, sub=None,
            workload=realm.workload_token(SUBJECTS["console"]),
        )  # fmt: skip
    assert response.status_code == 503
    assert reason(response) == "human-delegation-optional-refused"
    wi.reset_state_for_tests()


def test_required_mode_refuses_a_body_actor_without_a_delegation(
    client: TestClient, required_realm: GovernanceRealm
):
    response = required_realm.govern(client, "POST", SOURCES, {"actorId": AUTHOR}, sub=None)
    assert response.status_code == 401
    assert reason(response) == "human-delegation-required"


def test_optional_mode_records_the_body_actor_as_unverified(
    client: TestClient, realm: GovernanceRealm, caplog
):
    with caplog.at_level(logging.INFO, logger="model-serving-svc.auth"):
        response = realm.govern(client, "POST", SOURCES, {"actorId": AUTHOR}, sub=None)
    assert passed_gate(response), response.text
    decision = next(
        line for line in audit_lines(caplog) if line.get("event") == "human_delegation_decision"
    )
    assert decision["outcome"] == "accepted" and decision["reason"] == "body-actor-unverified"
    assert decision["kind"] == "human-unverified" and decision["subject"] == AUTHOR
    assert decision["executingService"] == "static:x-service-token"
    # And the legacy shape error for a missing / invalid body actor is unchanged.
    response = realm.govern(client, "POST", SOURCES, {"actorId": "nope"}, sub=None)
    assert response.status_code == 422 and response.json()["detail"] == hd._UUID_ERROR


# ── HTTP: delegation over the routes ──────────────────────────────────────


def test_verified_delegation_passes_the_gate_and_is_audited(
    client: TestClient, realm: GovernanceRealm, caplog
):
    with caplog.at_level(logging.INFO, logger="model-serving-svc.auth"):
        response = realm.govern(
            client, "POST", SOURCES, {"sourceKey": "repo:x"}, sub=AUTHOR, role="DEVOPS",
            operation="model_program.source.register",
            extra_headers={"x-aivo-user": "someone-else"},
        )  # fmt: skip
    assert passed_gate(response), response.text
    decision = next(
        line for line in audit_lines(caplog) if line.get("event") == "human_delegation_decision"
    )
    assert decision["outcome"] == "accepted" and decision["kind"] == "human"
    assert decision["subject"] == AUTHOR and decision["role"] == "DEVOPS"
    assert decision["operation"] == "model_program.source.register"
    assert decision["executingService"] == "static:x-service-token"
    assert decision["delegationJtiDigest"] and len(decision["delegationJtiDigest"]) == 16
    # The plain header disagreed — diagnostics only; the verified subject decided.
    assert decision["headerUser"] == "someone-else" and decision["headerUserAgrees"] is False


def test_body_actor_that_disagrees_with_the_delegation_is_actor_substitution(
    client: TestClient, realm: GovernanceRealm
):
    response = realm.govern(
        client, "POST", SOURCES, {"actorId": APPROVER, "sourceKey": "repo:x"}, sub=AUTHOR,
        role="DEVOPS", operation="model_program.source.register",
    )  # fmt: skip
    assert response.status_code == 403 and reason(response) == "actor-substitution"
    # Agreeing body actorId is fine (the console still sends it).
    response = realm.govern(
        client, "POST", SOURCES, {"actorId": AUTHOR, "sourceKey": "repo:x"}, sub=AUTHOR,
        role="DEVOPS", operation="model_program.source.register",
    )  # fmt: skip
    assert passed_gate(response), response.text


@pytest.mark.parametrize("bad_reason", ["delegation-expired", "delegation-replayed",
                                        "delegation-audience", "delegation-path-mismatch",
                                        "delegation-body-mismatch"])  # fmt: skip
def test_broken_delegations_are_refused_over_http(
    client: TestClient, realm: GovernanceRealm, bad_reason: str
):
    body = {"sourceKey": "repo:x"}
    op = "model_program.source.register"
    kwargs: dict[str, Any] = {"sub": AUTHOR, "role": "DEVOPS", "operation": op}
    if bad_reason == "delegation-expired":
        kwargs.update(exp=int(time.time()) - 300, iat=int(time.time()) - 360)
    if bad_reason == "delegation-audience":
        kwargs.update(aud="model-serving:read")
    if bad_reason == "delegation-path-mismatch":
        kwargs.update(htu=f"{PREFIX}/internal/model-program/manifests")
    if bad_reason == "delegation-body-mismatch":
        kwargs.update(bh=sha(canonical({"sourceKey": "other"})))
    if bad_reason == "delegation-replayed":
        token = mint_delegation(method="POST", path=SOURCES, body=canonical(body), **kwargs)
        first = realm.govern(client, "POST", SOURCES, body, sub=None, token=token)
        assert passed_gate(first), first.text
        response = realm.govern(client, "POST", SOURCES, body, sub=None, token=token)
    else:
        response = realm.govern(client, "POST", SOURCES, body, **kwargs)
    assert response.status_code in (401, 403), response.text
    assert reason(response) == bad_reason


def test_runner_edges_have_no_governance_operation(client: TestClient, realm: GovernanceRealm):
    for to_status in ("running", "checkpointed", "completed", "failed"):
        response = realm.govern(
            client, "POST", f"{CAMPAIGNS}/c1/transition", {"actorId": AUTHOR, "toStatus": to_status},
            sub=None,
        )  # fmt: skip
        assert response.status_code == 422, response.text
        assert response.json()["detail"]["issues"] == [f"toStatus:runner-protocol-only:{to_status}"]


# ── Separation of duties over verified identities (fake registry) ─────────


def test_two_person_rules_compare_the_verified_subject_not_the_body(
    client: TestClient, realm: GovernanceRealm, monkeypatch: pytest.MonkeyPatch
):
    hd.set_step_up_verifier_for_tests(accept_step_up)
    path = f"{CAMPAIGNS}/c1/transition"
    op = "model_program.campaign.transition.approved"
    body = {"toStatus": "approved"}
    # The author, delegated as themselves, cannot approve their own draft…
    session = FakeSession(campaign=campaign_row("draft"))
    use_session(monkeypatch, session)
    response = realm.govern(client, "POST", path, body, sub=AUTHOR, operation=op, step_up="g-1")
    assert response.status_code == 409, response.text
    assert "two-person-rule:approver-must-differ-from-author" in response.json()["detail"]["issues"]
    assert session.events == []
    # …and cannot launder that by naming the approver in the body.
    session = FakeSession(campaign=campaign_row("draft"))
    use_session(monkeypatch, session)
    response = realm.govern(
        client, "POST", path, {**body, "actorId": APPROVER}, sub=AUTHOR, operation=op, step_up="g-2"
    )
    assert response.status_code == 403 and reason(response) == "actor-substitution"
    assert session.events == []
    # A distinct approver succeeds; the row and the event carry the VERIFIED subject.
    session = FakeSession(campaign=campaign_row("draft"))
    use_session(monkeypatch, session)
    response = realm.govern(client, "POST", path, body, sub=APPROVER, operation=op, step_up="g-3")
    assert response.status_code == 200, response.text
    assert session.committed and session.updates[0]["actor"] == APPROVER
    [event] = session.events
    assert event["actor"] == f"user:{APPROVER}"
    details = json.loads(event["details"])
    assert details["requestingHuman"] == APPROVER
    assert details["requestingHumanVerification"] == "delegation"
    assert details["executingService"] == "service:static:x-service-token"
    assert details["operation"] == op and details["delegationJtiDigest"]
    assert details["stepUpTokenDigest"] == sha("g-3")


def test_qualifier_must_differ_from_author_and_approver_by_verified_identity(
    client: TestClient, realm: GovernanceRealm, monkeypatch: pytest.MonkeyPatch
):
    hd.set_step_up_verifier_for_tests(accept_step_up)
    path = f"{CAMPAIGNS}/c1/transition"
    op = "model_program.campaign.transition.qualified"
    body = {"toStatus": "qualified", "scorecard": {"scorecardId": "sc-1"}}
    for who in (AUTHOR, APPROVER):
        session = FakeSession(campaign=campaign_row("evaluating", approved_by=APPROVER))
        use_session(monkeypatch, session)
        response = realm.govern(client, "POST", path, body, sub=who, operation=op, step_up="g")
        assert response.status_code == 409, response.text
        issues = response.json()["detail"]["issues"]
        assert "two-person-rule:qualifier-must-differ-from-author-and-approver" in issues
    session = FakeSession(campaign=campaign_row("evaluating", approved_by=APPROVER))
    use_session(monkeypatch, session)
    response = realm.govern(client, "POST", path, body, sub=QUALIFIER, operation=op, step_up="g")
    # The independent qualifier is past the two-person rule; only the
    # (deliberately incomplete) scorecard evidence blocks here.
    assert response.status_code == 409, response.text
    issues = response.json()["detail"]["issues"]
    assert not any(issue.startswith("two-person-rule") for issue in issues)
    assert all(issue.startswith("scorecard:") for issue in issues)


def test_manifest_decision_two_person_rule_uses_the_verified_subject(
    client: TestClient, realm: GovernanceRealm, monkeypatch: pytest.MonkeyPatch
):
    hd.set_step_up_verifier_for_tests(accept_step_up)
    digest = sha(b"manifest")
    reports = [
        (kind, "clean", sha(kind.encode()))
        for kind in ("dedup", "contamination", "quality", "pii", "distribution")
    ]
    body = {
        "decision": "approved",
        "manifestDigestSeen": digest,
        "reportDigestsSeen": {kind: d for kind, _s, d in reports},
    }
    path = f"{MANIFESTS}/m1/decision"
    op = "model_program.manifest.decide"
    session = FakeSession(manifest=("built", digest, AUTHOR), reports=reports)
    use_session(monkeypatch, session)
    response = realm.govern(client, "POST", path, body, sub=AUTHOR, operation=op, step_up="g")
    assert response.status_code == 409
    assert (
        "two-person-rule:approver-must-differ-from-builder" in response.json()["detail"]["issues"]
    )
    session = FakeSession(manifest=("built", digest, AUTHOR), reports=reports)
    use_session(monkeypatch, session)
    response = realm.govern(client, "POST", path, body, sub=APPROVER, operation=op, step_up="g")
    assert response.status_code == 200, response.text
    assert session.approvals[0]["actor"] == APPROVER


# ── Automation (workload grant), identity mode ────────────────────────────


def test_automation_grant_acts_as_the_service_and_never_decides(
    client: TestClient, identity_realm: GovernanceRealm, monkeypatch: pytest.MonkeyPatch, caplog
):
    token = identity_realm.workload_token(AUTOMATION_SUBJECT)
    with caplog.at_level(logging.INFO, logger="model-serving-svc.auth"):
        response = identity_realm.govern(
            client, "POST", SOURCES, {"sourceKey": "repo:x"}, sub=None, workload=token
        )
    assert passed_gate(response), response.text
    decision = next(
        line for line in audit_lines(caplog) if line.get("event") == "human_delegation_decision"
    )
    assert decision["kind"] == "automation" and decision["reason"] == "automation-grant"
    assert decision["subject"] == AUTOMATION_ACTOR
    assert decision["executingService"] == AUTOMATION_SUBJECT
    # An ungranted operation is refused like a missing delegation…
    response = identity_realm.govern(
        client, "POST", MANIFESTS, {"datasetName": "x", "version": 1}, sub=None, workload=token
    )
    assert response.status_code == 401 and reason(response) == "human-delegation-required"
    # …and no grant can ever reach a human-only decision (structural).
    with pytest.raises(wi.TrustConfigError) as excinfo:
        wi.parse_trust_document(
            trust_document(
                K8S_ISSUER,
                str(identity_realm.jwks_path),
                [
                    (
                        AUTOMATION_SUBJECT,
                        ["program.govern"],
                    )
                ],
            )
            | {
                "grants": [
                    {
                        "issuer": K8S_ISSUER,
                        "subject": AUTOMATION_SUBJECT,
                        "scopes": ["program.govern"],
                        "automationOperations": ["model_program.manifest.decide"],
                        "automationActorId": AUTOMATION_ACTOR,
                    }
                ]
            }
        )
    assert any("human-only" in problem for problem in excinfo.value.problems)


def test_automation_cannot_take_a_human_only_transition_edge(
    client: TestClient, identity_realm: GovernanceRealm, monkeypatch: pytest.MonkeyPatch
):
    token = identity_realm.workload_token(AUTOMATION_SUBJECT)
    path = f"{CAMPAIGNS}/c1/transition"
    # shadow -> staging is a promotion (HUMAN_ONLY), even though `staging` as
    # a target is grantable for the demotion canary -> staging.
    session = FakeSession(campaign=campaign_row("shadow"))
    use_session(monkeypatch, session)
    response = identity_realm.govern(
        client, "POST", path, {"toStatus": "staging"}, sub=None, workload=token
    )
    assert response.status_code == 403, response.text
    assert reason(response) == "automation-cannot-take-human-only-transition"
    assert session.events == [] and session.rolled_back
    # The demotion canary -> staging with a reason is the automation's job
    # (SLO halt): recorded as the SERVICE, never as an invented human.
    session = FakeSession(campaign=campaign_row("canary", approved_by=APPROVER))
    use_session(monkeypatch, session)
    response = identity_realm.govern(
        client,
        "POST",
        path,
        {"toStatus": "staging", "reason": "slo halt"},
        sub=None,
        workload=token,
    )
    assert response.status_code == 200, response.text
    [event] = session.events
    assert event["actor"] == f"service:{AUTOMATION_SUBJECT}"
    details = json.loads(event["details"])
    assert details["requestingHuman"] is None
    assert details["requestingHumanVerification"] == "automation-grant"
    assert details["executingService"] == f"service:{AUTOMATION_SUBJECT}"


@pytest.mark.parametrize(
    "grant,problem",
    [
        (
            {"automationOperations": ["no.such.op"], "automationActorId": AUTOMATION_ACTOR},
            "unknown",
        ),
        ({"automationOperations": ["model_program.source.register"]}, "automationActorId"),
        (
            {"automationOperations": ["model_program.source.register"], "automationActorId": "x"},
            "automationActorId",
        ),
        ({"automationOperations": [], "automationActorId": AUTOMATION_ACTOR}, "non-empty"),
    ],
)
def test_trust_document_refuses_malformed_automation_grants(tmp_path: Path, grant, problem):
    document = trust_document(K8S_ISSUER, str(tmp_path / "jwks.json"), GRANTS)
    document["grants"].append(
        {"issuer": K8S_ISSUER, "subject": AUTOMATION_SUBJECT, "scopes": ["program.govern"], **grant}
    )
    with pytest.raises(wi.TrustConfigError) as excinfo:
        wi.parse_trust_document(document)
    assert any(problem in p for p in excinfo.value.problems), excinfo.value.problems


def test_automation_grant_needs_the_govern_scope(tmp_path: Path):
    document = trust_document(K8S_ISSUER, str(tmp_path / "jwks.json"), GRANTS)
    document["grants"].append(
        {
            "issuer": K8S_ISSUER,
            "subject": AUTOMATION_SUBJECT,
            "scopes": ["read"],
            "automationOperations": ["model_program.source.register"],
            "automationActorId": AUTOMATION_ACTOR,
        }
    )
    with pytest.raises(wi.TrustConfigError) as excinfo:
        wi.parse_trust_document(document)
    assert any("program.govern" in p for p in excinfo.value.problems)


def test_trust_summary_reports_delegation_issuer_and_automation_grants(realm: GovernanceRealm):
    summary = wi.parse_trust_document(realm.document()).summary()
    assert summary["humanDelegationIssuer"] is True
    grant = next(g for g in summary["grants"] if g["subject"] == AUTOMATION_SUBJECT)
    assert grant["automationOperations"] == sorted(AUTOMATION_OPERATIONS)
    console = next(g for g in summary["grants"] if g["subject"] == SUBJECTS["console"])
    assert "automationOperations" not in console


# ── Preflight + validator ─────────────────────────────────────────────────


def test_trust_check_reports_the_delegation_issuer(realm: GovernanceRealm):
    report = wi.trust_check()
    assert report["humanDelegationIssuer"] == "configured"
    assert any(i["issuer"] == wi.HUMAN_DELEGATION_ISSUER and i["kids"] == [PA_KID]
               for i in report["issuers"])  # fmt: skip


def test_config_validator_refuses_optional_delegation_and_a_missing_step_up_verifier(
    realm: GovernanceRealm,
):
    from model_serving_svc.config_validator import validate_production_config

    base = {
        "AIVO_ENV": "production",
        wi.AUTH_MODE_ENV: "identity",
        wi.TRUST_FILE_ENV: str(realm.trust_path),
        "DATABASE_URL": "postgresql://registry.invalid/aivo",
    }
    codes = {v.code for v in validate_production_config(base)}
    assert "PROD-STEP-UP-VERIFIER-UNCONFIGURED" in codes
    assert "PROD-HUMAN-DELEGATION-OPTIONAL" not in codes
    codes = {
        v.code for v in validate_production_config({**base, hd.DELEGATION_MODE_ENV: "optional"})
    }
    assert "PROD-HUMAN-DELEGATION-OPTIONAL" in codes
    clean = {**base, hd.IDENTITY_URL_ENV: "http://identity-svc:3001", hd.INTERNAL_KEY_ENV: "k"}
    codes = {v.code for v in validate_production_config(clean)}
    assert not codes & {"PROD-STEP-UP-VERIFIER-UNCONFIGURED", "PROD-HUMAN-DELEGATION-OPTIONAL"}
    # Outside production the same posture is merely reported.
    assert "PROD-HUMAN-DELEGATION-OPTIONAL" not in {
        v.code
        for v in validate_production_config(
            {wi.AUTH_MODE_ENV: "static", hd.DELEGATION_MODE_ENV: "optional"}
        )
    }


def test_no_delegation_or_step_up_material_reaches_the_logs(
    client: TestClient, realm: GovernanceRealm, caplog
):
    hd.set_step_up_verifier_for_tests(accept_step_up)
    path = f"{MANIFESTS}/m1/decision"
    body = {"decision": "approved"}
    token = mint_delegation(
        sub=APPROVER, role="PLATFORM_ADMIN", operation="model_program.manifest.decide",
        method="POST", path=path, body=canonical(body), step_up_token="step-up-grant-secret",
    )  # fmt: skip
    with caplog.at_level(logging.DEBUG):
        realm.govern(
            client, "POST", path, body, sub=None, token=token, step_up="step-up-grant-secret"
        )
        realm.govern(
            client, "POST", path, body, sub=None, token=token, step_up="step-up-grant-secret"
        )
        realm.govern(client, "POST", SOURCES, {}, sub=None, token="garbage.garbage.garbage")
    text = "\n".join(r.getMessage() for r in caplog.records)
    assert "human_delegation_decision" in text
    assert token not in text and token.split(".")[2] not in text
    assert "step-up-grant-secret" not in text
    assert SERVICE_TOKEN not in text
