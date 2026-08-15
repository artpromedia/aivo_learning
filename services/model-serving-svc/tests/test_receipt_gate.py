"""ADR 0018 — the deployment-registration receipt gate (DATABASE_URL
required; rides the billing-integration CI job).

The claim under test: a binding row can no longer exist without verified
evidence that its artifact was actually trained — and legacy rows are
explicitly `unverified_legacy`, visible, and barred from justifying
promotions.
"""
import os
import uuid

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text

from tests.test_gateway import _binding, signed_receipt_for

pytestmark = pytest.mark.skipif(
    not os.environ.get("DATABASE_URL"), reason="DATABASE_URL required (registry-backed tests)"
)

TOKEN = {"x-service-token": "test-token"}


@pytest.fixture(autouse=True)
def _env(monkeypatch):
    monkeypatch.setenv("INTERNAL_SERVICE_TOKEN", "test-token")
    monkeypatch.setenv("AIVO_TRAINING_RECEIPT_KEY_V1", "gateway-test-key")


@pytest.fixture()
def client():
    from model_serving_svc.main import app

    with TestClient(app) as c:
        yield c


@pytest.fixture()
def db():
    url = os.environ["DATABASE_URL"]
    for prefix in ("postgres://", "postgresql://"):
        if url.startswith(prefix):
            url = url.replace(prefix, "postgresql+psycopg2://", 1)
            break
    engine = create_engine(url)
    yield engine
    engine.dispose()


def _post(client, binding):
    return client.post("/api/model-serving/internal/deployments", json=binding, headers=TOKEN)


def test_registration_without_a_receipt_is_refused(client):
    binding = _binding(stage="offline")
    binding.pop("receipt")
    res = _post(client, binding)
    assert res.status_code == 422
    assert any("receipt:required" in i for i in res.json()["detail"]["issues"])


def test_an_unsigned_receipt_is_refused(client):
    binding = _binding(stage="offline")
    binding["receipt"]["signature"] = None
    res = _post(client, binding)
    assert res.status_code == 422
    assert any("receipt:missing:signature" in i for i in res.json()["detail"]["issues"])


def test_a_tampered_receipt_is_refused(client):
    binding = _binding(stage="offline")
    binding["receipt"]["run"]["stepsCompleted"] = 999_999  # body changed after signing
    res = _post(client, binding)
    assert res.status_code == 422


def test_a_receipt_for_a_different_artifact_is_refused(client):
    binding = _binding(stage="offline")
    other = dict(binding, artifactDigest="sha256:" + "9" * 64)
    binding["receipt"] = signed_receipt_for(other)
    res = _post(client, binding)
    assert res.status_code == 422
    assert any("artifact-digest-mismatch" in i for i in res.json()["detail"]["issues"])


def test_synthetic_corpus_stops_at_shadow(client):
    """Invariant 19 enforced AT REGISTRATION: a synthetic-corpus receipt
    registers at offline and shadow, never staging+."""
    version = f"1.0.0-{uuid.uuid4().hex[:8]}"
    offline = _binding(model_id="aivo-kt", stage="offline", modelVersion=version)
    offline["receipt"] = signed_receipt_for(offline, data_origin="synthetic")
    assert _post(client, offline).status_code == 200

    shadow = _binding(model_id="aivo-kt", stage="shadow", modelVersion=version)
    shadow["receipt"] = signed_receipt_for(shadow, data_origin="synthetic")
    assert _post(client, shadow).status_code == 200

    staging = _binding(model_id="aivo-kt", stage="staging", modelVersion=version)
    staging["receipt"] = signed_receipt_for(staging, data_origin="synthetic")
    res = _post(client, staging)
    assert res.status_code == 422
    assert any(
        "corpus-data-origin-not-real:synthetic" in i for i in res.json()["detail"]["issues"]
    )


def test_cpu_proof_receipt_stops_at_shadow(client):
    """EduCore production Phase 18 enforced AT REGISTRATION: a receipt whose
    SIGNED run block records the cpu-proof profile (or predates the field —
    same decoded value) registers at offline and shadow, never staging+.
    GPU release evidence is required for promotion even though PR CI is
    CPU-only."""
    version = f"1.0.0-{uuid.uuid4().hex[:8]}"
    offline = _binding(model_id="aivo-kt", stage="offline", modelVersion=version)
    offline["receipt"] = signed_receipt_for(offline, gpu_profile="cpu-proof")
    assert _post(client, offline).status_code == 200

    shadow = _binding(model_id="aivo-kt", stage="shadow", modelVersion=version)
    shadow["receipt"] = signed_receipt_for(shadow, gpu_profile="cpu-proof")
    assert _post(client, shadow).status_code == 200

    staging = _binding(model_id="aivo-kt", stage="staging", modelVersion=version)
    staging["receipt"] = signed_receipt_for(staging, gpu_profile="cpu-proof")
    res = _post(client, staging)
    assert res.status_code == 422
    assert any(
        "gpu-profile-cannot-justify-traffic" in i for i in res.json()["detail"]["issues"]
    )

    # The profile lives inside the SIGNED payload: editing it after signing
    # invalidates the signature, so a doctored cpu-proof receipt cannot
    # promote by mutation either.
    doctored = _binding(model_id="aivo-kt", stage="staging", modelVersion=version)
    doctored["receipt"] = signed_receipt_for(doctored, gpu_profile="cpu-proof")
    doctored["receipt"]["run"]["gpu_profile"] = "four-h100-sxm-80gb"
    res = _post(client, doctored)
    assert res.status_code == 422
    assert any("signature" in i for i in res.json()["detail"]["issues"])


def test_missing_verification_key_fails_closed(client, monkeypatch):
    binding = _binding(stage="offline")  # signed while the key exists
    monkeypatch.delenv("AIVO_TRAINING_RECEIPT_KEY_V1", raising=False)
    res = _post(client, binding)
    assert res.status_code == 422
    assert any("verification-key-unavailable" in i for i in res.json()["detail"]["issues"])


def test_verified_rows_record_their_evidence(client):
    binding = _binding(stage="offline", modelVersion=f"1.0.0-{uuid.uuid4().hex[:8]}")
    res = _post(client, binding)
    assert res.status_code == 200
    assert res.json()["receiptStatus"] == "verified"
    listed = client.get(
        "/api/model-serving/deployments", params={"modelId": binding["modelId"]}
    ).json()["deployments"]
    row = next(d for d in listed if d["deployment_id"] == binding["deploymentId"])
    assert row["receipt_status"] == "verified"
    assert row["receipt_digest"] == res.json()["receiptDigest"]


def test_unverified_legacy_rows_cannot_justify_promotion(client, db):
    """A pre-gate row is explicitly legacy — and the ladder refuses to
    climb on it (ADR 0018: no silent grandfathering)."""
    version = f"1.0.0-{uuid.uuid4().hex[:8]}"
    legacy_id = f"dep_legacy_{uuid.uuid4().hex[:8]}"
    with db.begin() as conn:
        conn.execute(
            text(
                """INSERT INTO model_deployment_bindings
                    (deployment_id, model_id, model_version, artifact_digest,
                     stage, scorecard, gateway_route, activated_at, active,
                     receipt_status)
                   VALUES (:did, 'aivo-formative', :mv, :digest, 'offline',
                           '{}', 'model-serving-svc:/v1/aivo-formative/invoke',
                           now(), false, 'unverified_legacy')"""
            ),
            {"did": legacy_id, "mv": version, "digest": "sha256:" + "b" * 64},
        )
    shadow = _binding(model_id="aivo-formative", stage="shadow", modelVersion=version)
    res = _post(client, shadow)
    assert res.status_code == 422
    assert any(
        "requires-prior-verified-offline" in i for i in res.json()["detail"]["issues"]
    )


def test_rollback_endpoint_swaps_active_bindings(client):
    from tests.test_gateway import _seed_production

    version = f"7.0.0-{uuid.uuid4().hex[:8]}"
    prod = _seed_production(client, model_id="aivo-embed", version=version)
    listed = client.get(
        "/api/model-serving/deployments", params={"modelId": "aivo-embed"}
    ).json()["deployments"]
    active_prod = next(
        d
        for d in listed
        if d["stage"] == "production" and d["active"] and d["model_version"] == version
    )
    rollback_target = active_prod["rollback_deployment_id"]
    # The seeded rollback pointer targets the canary binding, which is a
    # different stage — the endpoint must refuse a cross-stage rollback.
    res = client.post(
        f"/api/model-serving/internal/deployments/{prod['deploymentId']}/rollback",
        headers=TOKEN,
    )
    assert res.status_code == 409
    assert any(
        "rollback-target-mismatch" in i for i in res.json()["detail"]["issues"]
    ), res.text
    assert rollback_target  # the pointer itself existed

    # Register a SECOND production version pointing at the first: the
    # production→production rollback is the automated path.
    second = _binding(model_id="aivo-embed", stage="production",
                      modelVersion=version, deploymentId=f"dep_{uuid.uuid4().hex[:12]}")
    second["rollbackDeploymentId"] = prod["deploymentId"]
    assert _post(client, second).status_code == 200
    res = client.post(
        f"/api/model-serving/internal/deployments/{second['deploymentId']}/rollback",
        headers=TOKEN,
    )
    assert res.status_code == 200
    out = res.json()
    assert out["activated"] == prod["deploymentId"]
    listed = client.get(
        "/api/model-serving/deployments",
        params={"modelId": "aivo-embed", "active": True},
    ).json()["deployments"]
    active_now = {d["deployment_id"] for d in listed if d["model_version"] == version}
    assert prod["deploymentId"] in active_now
    assert second["deploymentId"] not in active_now


def test_rollback_without_target_fails_closed(client):
    binding = _binding(stage="offline", modelVersion=f"1.0.0-{uuid.uuid4().hex[:8]}")
    binding.pop("rollbackDeploymentId")
    assert _post(client, binding).status_code == 200
    res = client.post(
        f"/api/model-serving/internal/deployments/{binding['deploymentId']}/rollback",
        headers=TOKEN,
    )
    assert res.status_code == 409
    assert any("no-rollback-target" in i for i in res.json()["detail"]["issues"])
