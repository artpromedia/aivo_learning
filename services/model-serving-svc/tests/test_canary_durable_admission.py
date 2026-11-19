"""R20 tests: durable cross-replica canary roster store + authenticated /invoke admission."""

from __future__ import annotations

import hashlib
import hmac
import json
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine

from model_serving_svc import canary, canary_context, canary_roster_store
from model_serving_svc.canary import (
    APPROVAL_KIND,
    CanaryController,
    SustainedShadowEvidence,
    cohort_digest,
)
from model_serving_svc.canary_roster_store import SqlCanaryRosterStore
from model_serving_svc.routes import invoke as invoke_module
from model_serving_svc.workload_identity import WorkloadPrincipal

REPO_ROOT = Path(__file__).resolve().parents[3]
DRIZZLE = REPO_ROOT / "packages/db/drizzle"
KEY_ENV = {"AIVO_TRAINING_RECEIPT_KEY_V1": "test-durable-canary-key"}
TENANT_A = "a" * 32
CANARY_DIGEST = "sha256:" + "1" * 64
BASELINE_DIGEST = "sha256:" + "2" * 64


def _student_hash(index: int) -> str:
    return hashlib.sha256(f"durable-student-{index}".encode()).hexdigest()[:32]


def _signed_approval(ctrl: CanaryController) -> dict:
    payload = {
        "kind": APPROVAL_KIND,
        "purpose": "start-canary",
        "modelId": ctrl.model_id,
        "candidateDeploymentId": ctrl.candidate_deployment_id,
        "candidateArtifactDigest": ctrl.candidate_artifact_digest,
        "cohortDigest": cohort_digest(ctrl.cohort),
        "rollbackDeploymentId": ctrl.rollback_deployment_id,
        "approver": "release-approver-01",
        "decidedAt": "2026-11-19T12:00:00Z",
        "rationale": "Authorized durable-roster canary trial",
    }
    canonical = json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False)
    payload_sha = hashlib.sha256(canonical.encode("utf-8")).hexdigest()
    signed_at = "2026-11-19T12:00:00Z"
    sig = hmac.new(
        KEY_ENV["AIVO_TRAINING_RECEIPT_KEY_V1"].encode("utf-8"),
        f"{payload['approver']}\n{signed_at}\n{payload_sha}".encode(),
        hashlib.sha256,
    ).hexdigest()
    return {
        **payload,
        "signature": {
            "alg": "hmac-sha256",
            "keyVersion": 1,
            "payloadSha256": payload_sha,
            "signature": sig,
            "signedAt": signed_at,
            "signer": payload["approver"],
        },
    }


def _start_controller(
    store: SqlCanaryRosterStore, *, max_distinct_students: int = 50
) -> CanaryController:
    ctrl = CanaryController(
        model_id="aivo-tutor",
        candidate_deployment_id="dep-omniedu-9b-canary",
        candidate_artifact_digest=CANARY_DIGEST,
        rollback_deployment_id="dep-baseline-prod",
        hosted_fallback_route="hosted://aivo-authored-fallback",
        cohort=(TENANT_A,),
        max_distinct_students=max_distinct_students,
        roster_store=store,
    )
    shadow = SustainedShadowEvidence(
        campaign_id="shadow-omniedu-durable-01",
        model_id="aivo-tutor",
        candidate_deployment_id="dep-omniedu-9b-canary",
        candidate_artifact_digest=CANARY_DIGEST,
        samples=1200,
        sample_target=1000,
        duration_seconds=7 * 86400 + 60,
        stop_triggers=("sample_target_reached",),
        isolation_violations=0,
        safety_flagged=0,
        schema_invalid=0,
    )
    ok, issues = ctrl.start(_signed_approval(ctrl), shadow, env=KEY_ENV)
    assert ok is True, issues
    return ctrl


def test_canary_roster_drizzle_migration_matches_module_ddl():
    tag = canary_roster_store.MIGRATION_TAG
    forward = DRIZZLE / f"{tag}.sql"
    down = DRIZZLE / "down" / f"{tag}.down.sql"
    assert forward.read_text(encoding="utf-8") == canary_roster_store.render_migration_sql()
    assert down.read_text(encoding="utf-8") == canary_roster_store.render_down_migration_sql()


def test_sql_roster_store_is_transactional_across_replicas_withdrawals_and_restarts(tmp_path):
    db_path = tmp_path / "shared_canary_roster.db"
    engine_a = create_engine(f"sqlite:///{db_path}", connect_args={"check_same_thread": False})
    engine_b = create_engine(f"sqlite:///{db_path}", connect_args={"check_same_thread": False})
    canary_roster_store.apply_statements(engine_a)

    replica_a = _start_controller(SqlCanaryRosterStore(engine_a), max_distinct_students=50)
    replica_b = _start_controller(SqlCanaryRosterStore(engine_b), max_distinct_students=50)
    assert replica_a.to_dict()["rosterStoreDurableShared"] is True

    # Two distinct gateway replicas race on 60 distinct authenticated students under a 50-student cap.
    students = [_student_hash(i) for i in range(60)]
    with ThreadPoolExecutor(max_workers=12) as pool:
        results = list(
            pool.map(
                lambda pair: (replica_a if pair[0] % 2 == 0 else replica_b).admit(
                    TENANT_A, student_boundary=pair[1], roster_member=True
                ),
                enumerate(students),
            )
        )
    assert results.count("canary") == 50
    assert results.count("baseline") == 10

    admitted = [s for s, r in zip(students, results, strict=True) if r == "canary"]
    overflow = [s for s, r in zip(students, results, strict=True) if r == "baseline"]

    # Withdraw 2 students on replica A -> immediately blocked on replica B, and never reopens slot 51.
    for withdrawn in admitted[:2]:
        assert replica_a.withdraw_student(withdrawn) is True
        assert replica_b.admit(TENANT_A, student_boundary=withdrawn, roster_member=True) == "baseline"

    assert replica_b.admit(TENANT_A, student_boundary=overflow[0], roster_member=True) == "baseline"
    assert replica_b.to_dict()["activeStudentCount"] == 48
    assert replica_b.to_dict()["withdrawnStudentCount"] == 2
    assert replica_b.to_dict()["cumulativeExposedStudents"] == 50

    # Simulate full pod restart (brand new engine + controller reading durable DB directly).
    engine_restarted = create_engine(f"sqlite:///{db_path}", connect_args={"check_same_thread": False})
    restarted = _start_controller(SqlCanaryRosterStore(engine_restarted), max_distinct_students=50)
    assert restarted.admit(TENANT_A, student_boundary=admitted[0], roster_member=True) == "baseline"
    assert restarted.admit(TENANT_A, student_boundary=admitted[5], roster_member=True) == "canary"
    assert restarted.admit(TENANT_A, student_boundary=overflow[0], roster_member=True) == "baseline"
    assert restarted.to_dict()["cumulativeExposedStudents"] == 50


def test_canary_context_validation_enforces_identity_body_and_roster_claims(monkeypatch):
    body = {"messages": [{"role": "user", "content": "Help me add 1/2 + 1/4"}]}
    principal = SimpleNamespace(auth_mode="identity", subject="tutor-svc")
    body_sha = hashlib.sha256(
        json.dumps(body, sort_keys=True, separators=(",", ":"), ensure_ascii=True).encode()
    ).hexdigest()
    base_claims = {
        "sub": "tutor-svc",
        "aud": canary_context.AUDIENCE,
        "modelId": "aivo-tutor",
        "iat": 1000,
        "nbf": 1000,
        "exp": 1020,
        "bodySha256": body_sha,
        "tenantBoundaryHash": TENANT_A,
        "studentBoundaryHash": _student_hash(1),
        "rosterMember": True,
        "syntheticAccount": False,
    }
    monkeypatch.setenv("AIVO_CANARY_CONTEXT_ISSUER", "aivo-identity")
    ctx = canary_context.validate_canary_claims(
        base_claims,
        issuer="aivo-identity",
        principal=principal,
        model_id="aivo-tutor",
        body=body,
        now=1005,
    )
    assert ctx.roster_member is True
    assert ctx.student_boundary == _student_hash(1)

    for bad in (
        {"bodySha256": "0" * 64},
        {"studentBoundaryHash": "student@school.edu"},
        {"rosterMember": "yes"},
        {"exp": 1004},
        {"modelId": "other"},
    ):
        with pytest.raises(canary_context.CanaryContextRejected):
            canary_context.validate_canary_claims(
                {**base_claims, **bad},
                issuer="aivo-identity",
                principal=principal,
                model_id="aivo-tutor",
                body=body,
                now=1005,
            )


def test_invoke_route_enforces_authenticated_roster_cap_and_routes_overflow_to_baseline(
    tmp_path, monkeypatch
):
    db_path = tmp_path / "invoke_canary.db"
    engine = create_engine(f"sqlite:///{db_path}", connect_args={"check_same_thread": False})
    canary_roster_store.apply_statements(engine)
    store = SqlCanaryRosterStore(engine)
    ctrl = _start_controller(store, max_distinct_students=2)
    canary.register_active_canary(ctrl)

    canary_binding = {
        "model_id": "aivo-tutor",
        "deployment_id": "dep-omniedu-9b-canary",
        "model_version": "omniedu-9b-rc1",
        "artifact_digest": CANARY_DIGEST,
        "stage": "canary",
    }
    baseline_binding = {
        "model_id": "aivo-tutor",
        "deployment_id": "dep-baseline-prod",
        "model_version": "qwen3.5-control",
        "artifact_digest": BASELINE_DIGEST,
        "stage": "production",
    }

    calls: list[str] = []

    async def fake_post_to_runtime(url: str, body: dict, timeout: float):
        _ = (body, timeout)
        calls.append(url)
        if "canary" in url:
            return 200, {"text": "canary-reply", "artifactDigest": CANARY_DIGEST, "stage": "canary"}
        return 200, {"text": "baseline-reply", "artifactDigest": BASELINE_DIGEST, "stage": "production"}

    def fake_verify_context(token: str, principal, model_id: str, body: dict):
        _ = (principal, model_id, body)
        if not token:
            raise canary_context.CanaryContextRejected("canary_context_missing")
        parsed = json.loads(token)
        return canary_context.VerifiedCanaryContext(
            tenant_boundary=parsed["tenant"],
            student_boundary=parsed["student"],
            roster_member=parsed["rosterMember"],
            synthetic_account=parsed.get("synthetic", False),
        )

    monkeypatch.setenv("INTERNAL_SERVICE_TOKEN", "test-token")
    monkeypatch.setenv("AIVO_MODEL_RUNTIME_AIVO_TUTOR_URL", "http://127.0.0.1:9100/baseline")
    monkeypatch.setenv("AIVO_MODEL_CANARY_RUNTIME_AIVO_TUTOR_URL", "http://127.0.0.1:9101/canary")
    monkeypatch.delenv("AIVO_MODEL_KILL_SWITCH", raising=False)
    monkeypatch.setattr(invoke_module, "_lookup_traffic_binding", lambda _m: ("ok", canary_binding))
    monkeypatch.setattr(invoke_module, "_lookup_baseline_binding", lambda _m: ("ok", baseline_binding))
    monkeypatch.setattr(invoke_module, "traffic_binding_issues", lambda _b, lane="traffic": [])
    monkeypatch.setattr(invoke_module, "_post_to_runtime", fake_post_to_runtime)
    monkeypatch.setattr(canary_context, "verify_canary_context", fake_verify_context)
    monkeypatch.setattr(
        invoke_module.serving_ceiling, "invocation_issues", lambda _m, _b: []
    )
    from model_serving_svc.main import app

    app.dependency_overrides[invoke_module.require_invoke] = lambda: WorkloadPrincipal(
        auth_mode="identity",
        subject="tutor-svc",
        issuer="aivo-identity",
        scope="invoke",
        scopes=("invoke",),
        request_id="req-1",
    )

    try:
        with TestClient(app) as client:
            auth_headers = {"x-service-token": "test-token"}

            def _payload(n: int) -> dict:
                return {"messages": [{"role": "user", "content": f"Help me factor x^2 - {n * n}."}]}

            # 1. Unauthenticated / missing canary context stays on baseline route.
            r_unauth = client.post("/api/model-serving/v1/aivo-tutor/invoke", json=_payload(1), headers=auth_headers)
            assert r_unauth.status_code == 200, r_unauth.text
            assert r_unauth.json()["stage"] == "production"
            assert r_unauth.json()["canaryRouteDecision"] == "baseline"

            # 2. Authenticated non-roster member stays on baseline route.
            r_non_roster = client.post(
                "/api/model-serving/v1/aivo-tutor/invoke",
                json=_payload(2),
                headers={
                    **auth_headers,
                    canary_context.HEADER_NAME: json.dumps(
                        {"tenant": TENANT_A, "student": _student_hash(99), "rosterMember": False}
                    ),
                },
            )
            assert r_non_roster.status_code == 200
            assert r_non_roster.json()["stage"] == "production"
            assert r_non_roster.json()["canaryRouteDecision"] == "baseline"

            # 3. Students 1 & 2 (authenticated roster members) hit canary.
            for idx in (1, 2):
                r_ok = client.post(
                    "/api/model-serving/v1/aivo-tutor/invoke",
                    json=_payload(2 + idx),
                    headers={
                        **auth_headers,
                        canary_context.HEADER_NAME: json.dumps(
                            {"tenant": TENANT_A, "student": _student_hash(idx), "rosterMember": True}
                        ),
                    },
                )
                assert r_ok.status_code == 200, r_ok.text
                assert r_ok.json()["stage"] == "canary"
                assert r_ok.json()["canaryRouteDecision"] == "canary"

            # 4. Withdraw student 1 -> routed back to baseline; slot NOT reopened.
            assert ctrl.withdraw_student(_student_hash(1)) is True
            r_withdrawn = client.post(
                "/api/model-serving/v1/aivo-tutor/invoke",
                json=_payload(5),
                headers={
                    **auth_headers,
                    canary_context.HEADER_NAME: json.dumps(
                        {"tenant": TENANT_A, "student": _student_hash(1), "rosterMember": True}
                    ),
                },
            )
            assert r_withdrawn.status_code == 200
            assert r_withdrawn.json()["stage"] == "production"
            assert r_withdrawn.json()["canaryRouteDecision"] == "baseline"

            # 5. Student 3 (cap+1) stays strictly on the baseline route!
            r_over = client.post(
                "/api/model-serving/v1/aivo-tutor/invoke",
                json=_payload(6),
                headers={
                    **auth_headers,
                    canary_context.HEADER_NAME: json.dumps(
                        {"tenant": TENANT_A, "student": _student_hash(3), "rosterMember": True}
                    ),
                },
            )
            assert r_over.status_code == 200, r_over.text
            assert r_over.json()["stage"] == "production"
            assert r_over.json()["canaryRouteDecision"] == "baseline"

            # 6. Enrollment closed (unregistered canary) -> falls back to baseline (or 503 if none).
            canary.unregister_active_canary("aivo-tutor")
            monkeypatch.setattr(invoke_module, "_lookup_baseline_binding", lambda _m: ("ok", None))
            r_closed = client.post(
                "/api/model-serving/v1/aivo-tutor/invoke",
                json=_payload(7),
                headers={
                    **auth_headers,
                    canary_context.HEADER_NAME: json.dumps(
                        {"tenant": TENANT_A, "student": _student_hash(2), "rosterMember": True}
                    ),
                },
            )
            assert r_closed.status_code == 503
            assert "canary-admission-baseline-route" in r_closed.json()["unavailable"]["reasonCodes"]
    finally:
        app.dependency_overrides.pop(invoke_module.require_invoke, None)
        canary.clear_active_canaries()
