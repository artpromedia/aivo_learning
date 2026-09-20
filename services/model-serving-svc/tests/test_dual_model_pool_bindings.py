"""The dual-model pool binding documents are real and register clean (ADR 0024).

ml/approvals/<snapshot>/bindings/offline.json are the LITERAL
POST /internal/deployments bodies for the aivo-tutor / aivo-reasoner entry
rungs — every value a committed ledger fact. This file proves three things
and nothing else (registration mechanics live in test_approved_stock.py):

  * the documents validate against the frozen contract with zero issues
    (runs everywhere, no database);
  * the documents cannot drift from the snapshot ledgers they cite —
    artifact digest, revision, reviewer identities and review timestamps
    are pinned to ml/approvals/<snapshot>/00-snapshot.json (runs
    everywhere, no database);
  * the real route accepts them against the real migrated schema
    (DATABASE_URL-gated — the CI job with Postgres runs it).

No live registry exists (servingPlaneStatus BLOCKED_REAL_ENV): a green run
proves the documents ARE registrable, not that anything is registered.
"""

import json
import os
from pathlib import Path

import pytest

from model_serving_svc.contracts import validate_binding, validate_stock_acquisition

_REPO_ROOT = Path(__file__).resolve().parents[3]

BINDING_DOCS = {
    "aivo-tutor": _REPO_ROOT / "ml/approvals/qwen3.5-35b-a3b-fp8/bindings/offline.json",
    "aivo-reasoner": _REPO_ROOT / "ml/approvals/qwen3.8-27b/bindings/offline.json",
}
SNAPSHOT_DOCS = {
    "aivo-tutor": _REPO_ROOT / "ml/approvals/qwen3.5-35b-a3b-fp8/00-snapshot.json",
    "aivo-reasoner": _REPO_ROOT / "ml/approvals/qwen3.8-27b/00-snapshot.json",
}


def _load(path: Path) -> dict:
    return json.loads(path.read_text(encoding="utf-8"))


def _wire_body(doc: dict) -> dict:
    """The exact request body: the committed document minus its $comment."""
    return {k: v for k, v in doc.items() if k != "$comment"}


@pytest.mark.parametrize("model_id", sorted(BINDING_DOCS))
def test_binding_document_validates_with_zero_issues(model_id):
    doc = _wire_body(_load(BINDING_DOCS[model_id]))
    assert validate_binding(dict(doc)) == []
    assert validate_stock_acquisition(doc["stockAcquisition"]) == []


@pytest.mark.parametrize("model_id", sorted(BINDING_DOCS))
def test_binding_document_cannot_drift_from_the_snapshot_ledger(model_id):
    doc = _wire_body(_load(BINDING_DOCS[model_id]))
    snapshot = _load(SNAPSHOT_DOCS[model_id])
    stock = doc["stockAcquisition"]

    assert doc["modelId"] == model_id
    assert doc["identityKind"] == "approved_stock"
    assert doc["stage"] == "offline", "the entry rung — no traffic stage is authorized"
    # The artifact IS the approved snapshot's weights, at its pinned revision.
    assert doc["artifactDigest"] == snapshot["weightsDigest"]
    assert stock["upstreamArtifactDigest"] == snapshot["weightsDigest"]
    assert doc["modelVersion"] == snapshot["immutableRevision"]
    assert stock["upstreamRevision"] == snapshot["immutableRevision"]
    assert stock["upstreamModelRef"] == snapshot["modelRef"]
    # Quarantine-first: capture/metadata/acquisition are the one atomic
    # snapshot capture; the reviews bind to the frozen artifacts after it.
    assert (
        stock["candidateCapturedAt"]
        == stock["metadataCapturedAt"]
        == stock["acquiredAt"]
        == snapshot["capturedAt"]
    )
    rungs = {a["toState"]: a for a in snapshot["approvals"]}
    assert stock["securityReview"]["reviewedAt"] == rungs["security_reviewed"]["decidedAt"]
    assert stock["securityReview"]["reviewedBy"] == rungs["security_reviewed"]["reviewer"]
    assert stock["termsReview"]["reviewedAt"] == rungs["license_reviewed"]["decidedAt"]
    assert stock["termsReview"]["reviewedBy"] == rungs["license_reviewed"]["reviewer"]
    # The scorecard ref names evidence committed beside the ledger.
    assert doc["scorecard"]["modelId"] == model_id
    assert doc["scorecard"]["modelVersion"] == doc["modelVersion"]


# ── The real route, the real migrated schema ──────────────────────────────

pytestmark_db = pytest.mark.skipif(
    not os.environ.get("DATABASE_URL"), reason="DATABASE_URL required (registry-backed proof)"
)

TOKEN = {"x-service-token": "test-token"}


@pytest.fixture()
def client(monkeypatch):
    monkeypatch.setenv("INTERNAL_SERVICE_TOKEN", "test-token")
    from fastapi.testclient import TestClient

    from model_serving_svc.main import app

    with TestClient(app) as c:
        yield c


@pytest.fixture()
def _clean_rows():
    """The documents carry FIXED deployment ids (they are release artifacts,
    not fixtures) — clear any rows from a previous local run so the proof
    is re-runnable. CI starts from an empty migrated schema either way."""
    from sqlalchemy import create_engine, text

    from model_serving_svc.db import _database_url

    engine = create_engine(_database_url())
    ids = tuple(_wire_body(_load(p))["deploymentId"] for p in BINDING_DOCS.values())
    with engine.begin() as conn:
        conn.execute(
            text("DELETE FROM model_deployment_bindings WHERE deployment_id = ANY(:ids)"),
            {"ids": list(ids)},
        )
    engine.dispose()


@pytestmark_db
def test_the_committed_documents_register_through_the_real_route(client, _clean_rows):
    for model_id, path in sorted(BINDING_DOCS.items()):
        body = _wire_body(_load(path))
        res = client.post("/api/model-serving/internal/deployments", json=body, headers=TOKEN)
        assert res.status_code == 200, f"{model_id}: {res.text}"
        out = res.json()
        assert out["registered"] is True
        assert out["identityKind"] == "approved_stock"
        assert out["receiptStatus"] == "verified"
        # No training receipt and no scorecard-authority claim below traffic.
        assert out["scorecardVerification"] is None

        listed = client.get(
            "/api/model-serving/deployments",
            params={"modelId": model_id, "active": "true"},
            headers=TOKEN,
        ).json()["deployments"]
        row = next(r for r in listed if r["deployment_id"] == body["deploymentId"])
        assert row["stage"] == "offline"
        assert row["artifact_digest"] == body["artifactDigest"]
        assert row["receipt_status"] == "verified"
        assert row["receipt_digest"] == out["receiptDigest"]
