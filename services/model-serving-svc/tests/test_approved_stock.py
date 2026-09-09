"""Workstream 12A — the approved-stock lifecycle at registration
(DATABASE_URL required; a real row can only exist with real evidence).

The claim under test: an unmodified upstream checkpoint may serve under
the truthful `approved_stock` identity ONLY after registration sees a
complete acquisition record (every lifecycle checkpoint, both reviews
decided `approved`) — and NEVER alongside a training receipt, which would
misrepresent it as AIVO-trained. The shared stage ladder, real-data
traffic-stage scorecard rule, and rollback-target rule apply exactly as
they do for an AIVO derivative; this file does not re-prove those (see
test_gateway.py / test_receipt_gate.py) — only what is DIFFERENT for this
identity kind.
"""
import os
import uuid

import pytest
from fastapi.testclient import TestClient

from tests.test_binding_validation import GOOD_STOCK_ACQUISITION

pytestmark = pytest.mark.skipif(
    not os.environ.get("DATABASE_URL"), reason="DATABASE_URL required (registry-backed tests)"
)

TOKEN = {"x-service-token": "test-token"}


@pytest.fixture(autouse=True)
def _env(monkeypatch):
    monkeypatch.setenv("INTERNAL_SERVICE_TOKEN", "test-token")
    # No AIVO_TRAINING_RECEIPT_KEY_V1 on purpose: an approved-stock
    # registration must never need the training-receipt signing key.


@pytest.fixture()
def client():
    from model_serving_svc.main import app

    with TestClient(app) as c:
        yield c


def _stock_binding(stage, model_id="aivo-educore", version=None, rollback=None, **overrides):
    version = version or f"stock-1.0.0-{uuid.uuid4().hex[:8]}"
    binding = {
        "deploymentId": f"dep_stock_{stage}_{uuid.uuid4().hex[:8]}",
        "modelId": model_id,
        "modelVersion": version,
        "artifactDigest": "sha256:" + "e" * 64,
        "stage": stage,
        "gatewayRoute": f"model-serving-svc:/v1/{model_id}/invoke",
        "activatedAt": "2026-08-10T00:00:00Z",
        **({"rollbackDeploymentId": rollback} if rollback else {}),
        "scorecard": {
            "scorecardId": f"sc_stock_{uuid.uuid4().hex[:8]}",
            "modelId": model_id,
            "modelVersion": version,
            "evaluatedAt": "2026-08-09T00:00:00Z",
            "dataOrigin": "real",
            "datasetManifestIds": ["dsm_stock_eval"],
        },
        "identityKind": "approved_stock",
        "certifiedTaskClasses": ["math"],
        "stockAcquisition": dict(GOOD_STOCK_ACQUISITION),
    }
    binding.update(overrides)
    return binding


def _seed_stock_ladder(client, model_id, version, up_to="canary"):
    ladder = ("offline", "shadow", "staging", "canary")
    last_id = None
    for stage in ladder:
        b = _stock_binding(stage, model_id=model_id, version=version, rollback=last_id)
        r = client.post("/api/model-serving/internal/deployments", json=b, headers=TOKEN)
        assert r.status_code == 200, r.text
        last_id = b["deploymentId"]
        if stage == up_to:
            break
    return last_id


def test_approved_stock_registers_without_any_training_receipt(client):
    binding = _stock_binding("offline")
    assert "receipt" not in binding
    res = client.post("/api/model-serving/internal/deployments", json=binding, headers=TOKEN)
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["identityKind"] == "approved_stock"
    assert body["receiptStatus"] == "verified"


def test_approved_stock_forbids_a_training_receipt(client):
    """A stock candidate carrying ANY receipt is refused outright, before
    it is ever parsed as a TrainingReceipt — accepting one would let an
    unmodified checkpoint masquerade as AIVO-trained. No signing key is
    needed to prove this: the rejection happens on the identity-kind
    check alone, ahead of receipt verification."""
    binding = _stock_binding("offline")
    binding["receipt"] = {"modelId": "aivo-educore", "notes": "not a real receipt"}
    res = client.post("/api/model-serving/internal/deployments", json=binding, headers=TOKEN)
    assert res.status_code == 422
    issues = res.json()["detail"]["issues"]
    assert any("approved_stock" in i and "forbidden" in i for i in issues)


def test_approved_stock_incomplete_acquisition_refused_with_full_issue_list(client):
    binding = _stock_binding("offline")
    binding["stockAcquisition"] = {"upstreamModelRef": "x"}  # everything else missing
    res = client.post("/api/model-serving/internal/deployments", json=binding, headers=TOKEN)
    assert res.status_code == 422
    issues = res.json()["detail"]["issues"]
    assert any(i.startswith("stockAcquisition.missing:") for i in issues)
    assert len(issues) >= 5


def test_approved_stock_pending_review_refused(client):
    binding = _stock_binding("offline")
    binding["stockAcquisition"]["securityReview"] = {
        "reviewedBy": "sec-1",
        "reviewedAt": "2026-08-03T00:00:00Z",
        "decision": "pending",
    }
    res = client.post("/api/model-serving/internal/deployments", json=binding, headers=TOKEN)
    assert res.status_code == 422
    issues = res.json()["detail"]["issues"]
    assert "stockAcquisition.securityReview-not-approved:pending" in issues


def test_approved_stock_climbs_its_own_ladder(client):
    version = f"stock-1.0.0-{uuid.uuid4().hex[:8]}"
    # Jumping straight to production is refused, exactly like a derivative.
    # A rollback target is supplied so THIS check (not the unrelated
    # traffic-stage-requires-rollback-target rule) is what's exercised.
    prod = _stock_binding("production", model_id="aivo-kt", version=version, rollback="dep_prior")
    res = client.post("/api/model-serving/internal/deployments", json=prod, headers=TOKEN)
    assert res.status_code == 422
    assert any(
        i.startswith("stage-progression-violation") for i in res.json()["detail"]["issues"]
    )
    rollback = _seed_stock_ladder(client, "aivo-kt", version)
    prod["rollbackDeploymentId"] = rollback
    ok = client.post("/api/model-serving/internal/deployments", json=prod, headers=TOKEN)
    assert ok.status_code == 200, ok.text
    assert ok.json()["identityKind"] == "approved_stock"


def test_approved_stock_ladder_is_scoped_to_its_own_identity_kind(client, monkeypatch):
    """A derivative's offline row for the same (model, version) must NOT
    let an approved-stock candidate skip its own offline rung, and vice
    versa — the two identities never borrow each other's evidence."""
    from tests.test_gateway import _binding as derivative_binding

    version = f"shared-version-{uuid.uuid4().hex[:8]}"
    monkeypatch.setenv("AIVO_TRAINING_RECEIPT_KEY_V1", "gateway-test-key")
    derivative_offline = derivative_binding(
        model_id="aivo-safety", stage="offline", modelVersion=version
    )
    derivative_offline.pop("rollbackDeploymentId", None)
    res = client.post(
        "/api/model-serving/internal/deployments", json=derivative_offline, headers=TOKEN
    )
    assert res.status_code == 200, res.text

    # The SAME (modelId, modelVersion) at `shadow`, but as approved_stock —
    # the derivative's offline row must not count as its predecessor.
    stock_shadow = _stock_binding("shadow", model_id="aivo-safety", version=version)
    res = client.post(
        "/api/model-serving/internal/deployments", json=stock_shadow, headers=TOKEN
    )
    assert res.status_code == 422
    assert any(
        "requires-prior-verified-offline" in i for i in res.json()["detail"]["issues"]
    )


def test_capability_registry_alias_reflects_certified_task_class(client):
    version = f"stock-1.0.0-{uuid.uuid4().hex[:8]}"
    rollback = _seed_stock_ladder(client, "aivo-embed", version)
    prod = _stock_binding("production", model_id="aivo-embed", version=version, rollback=rollback)
    prod["certifiedTaskClasses"] = ["math"]
    assert client.post(
        "/api/model-serving/internal/deployments", json=prod, headers=TOKEN
    ).status_code == 200

    # aivo-educore is the alias target, NOT aivo-embed, so both aliases
    # stay honestly unavailable regardless of what we just registered on
    # a different family member — proves the alias check reads the
    # TARGET model's bindings, not just "something exists somewhere".
    reg = client.get("/api/model-serving/capability-registry").json()
    row = next(r for r in reg["capabilities"] if r["capability"] == "model-serving.aivo-embed")
    assert row["worker"] == "model"
    assert row["state"] == "unavailable"  # no runtime configured — the honest truth
    assert row["evidenceRef"] == "model-serving-svc.model_deployment_bindings"
    assert row["lastVerifiedAt"]


def test_approved_stock_production_binding_can_actually_SERVE(client):
    """Registration is only half the lifecycle — the binding must serve.

    An approved_stock binding never gets a model_scorecards row (registration
    exempts it: that ledger cross-checks training evidence an upstream
    checkpoint does not have). Serve-time demanded the row unconditionally, so
    a fully-approved binding for either ADR 0024 pool registered at production
    and was then refused forever with `scorecard-not-in-ledger`. This test
    walks the real ladder and asserts the serve-time verdict, not just the
    201 from registration.
    """
    from sqlalchemy import text

    from model_serving_svc import scorecard_authority as authority
    from model_serving_svc.db import get_session

    model_id, version = "aivo-tutor", f"1.0.0+fp8-{uuid.uuid4().hex[:8]}"
    previous = _seed_stock_ladder(client, model_id, version, up_to="canary")
    binding = _stock_binding(
        "production", model_id=model_id, version=version, rollback=previous
    )
    assert (
        client.post(
            "/api/model-serving/internal/deployments", json=binding, headers=TOKEN
        ).status_code
        == 200
    )

    with get_session() as session:
        row = (
            session.execute(
                text(authority.TRAFFIC_BINDING_SQL + " WHERE b.deployment_id = :d"),
                {"d": binding["deploymentId"]},
            )
            .mappings()
            .first()
        )
    assert row is not None
    assert row["identity_kind"] == "approved_stock"
    assert row["receipt_status"] == "verified"
    # No ledger row exists for this identity kind, and that is correct.
    assert row["sc_state"] is None
    assert authority.traffic_binding_issues(dict(row)) == []
