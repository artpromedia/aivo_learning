"""ADR 0024 — the gateway's model-registry read model and /metrics exporter."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from model_serving_svc import metrics, observability

TOKEN = {"x-service-token": "test-token"}


@pytest.fixture(autouse=True)
def _env(monkeypatch):
    monkeypatch.setenv("INTERNAL_SERVICE_TOKEN", "test-token")
    monkeypatch.delenv("DATABASE_URL", raising=False)
    observability.reset_admission_for_tests()
    metrics.reset_serving_state_for_tests()
    yield
    observability.reset_admission_for_tests()
    metrics.reset_serving_state_for_tests()


@pytest.fixture()
def client():
    from model_serving_svc.main import app

    with TestClient(app) as c:
        yield c


# ── GET /model-registry ──────────────────────────────────────────────────


def test_model_registry_is_guarded_by_the_same_read_dependency_as_readiness():
    """Structural proof: the route depends on ``require_read`` (legacy modes
    open reads exactly as /readiness does; identity mode enforces the scope)."""
    from model_serving_svc.routes import model_registry, readiness
    from model_serving_svc.workload_identity import require_read

    route = next(
        r for r in model_registry.router.routes if getattr(r, "path", "") == "/model-registry"
    )
    readiness_route = next(
        r for r in readiness.router.routes if getattr(r, "path", "") == "/readiness"
    )
    assert [d.call for d in route.dependant.dependencies] == [require_read]
    assert [d.call for d in readiness_route.dependant.dependencies] == [require_read]


def test_model_registry_publishes_derived_state_never_asserted_values(client):
    res = client.get("/api/model-serving/model-registry", headers=TOKEN)
    assert res.status_code == 200, res.text
    body = res.json()
    models = {row["modelId"]: row for row in body["models"]}
    assert set(models) == {"aivo-tutor", "aivo-reasoner", "aivo-video"}
    video = models["aivo-video"]
    assert video["recordIssues"] == []
    assert video["modalities"] == ["video"]
    assert "pool" not in video
    assert video["readinessStatus"] == "metadata_unverified"
    assert video["serving"]["activeTrafficBinding"] is None
    for model_id in ("aivo-tutor", "aivo-reasoner"):
        row = models[model_id]
        assert row["recordIssues"] == [], model_id
        # readiness comes from the acquisition registry + signed ladder, never
        # from the record: both pool bases completed the four-rung ladder
        # (approved_for_adaptation, 2026-09-14) — approved for ADAPTATION, no
        # deployment environment or traffic binding is asserted
        assert row["readinessStatus"] == "approved"
        assert row["approvedDeploymentEnvironments"] == []
        # health is the LIVE serving state, never the file's value
        assert row["healthStatus"] == row["serving"]["state"] == "unavailable"
        assert row["serving"]["activeTrafficBinding"] is None
        # No database configured for this test → the ledger reason; a suite
        # that cached an engine earlier answers the no-binding reason instead.
        # Either way the state is derived and honestly unavailable.
        assert row["serving"]["reasonCodes"], model_id
        assert row["serving"]["reasonCodes"][0] in {
            "registry-not-configured",
            "no-active-traffic-deployment",
        } or row["serving"]["reasonCodes"][0].startswith("scorecard-ledger-unavailable"), model_id
        for variant in row["variants"]:
            assert len(variant["revision"]) == 40
            # serving variants are approved; the bf16 tutor parity reference
            # stops at legal review and the reasoner's fp8 parity reference was
            # never acquired and stays at the base state
            assert variant["readinessStatus"] in {
                "approved",
                "license_reviewed",
                "metadata_unverified",
            }
    assert models["aivo-tutor"]["pool"] == "default-tutoring"
    assert models["aivo-reasoner"]["pool"] == "advanced-reasoning"
    assert models["aivo-tutor"]["servingProfile"]["colocateWithOtherPool"] is False


def test_model_registry_fails_closed_when_the_registry_dir_is_missing(client, monkeypatch):
    monkeypatch.setenv("AIVO_MODEL_REGISTRY_DIR", "/nonexistent/model-registry")
    res = client.get("/api/model-serving/model-registry", headers=TOKEN)
    assert res.status_code == 503
    assert res.json()["detail"]["code"] == "model-registry-unavailable"
    assert "registry-dir-missing" in res.json()["detail"]["reason"]


# ── GET /metrics ─────────────────────────────────────────────────────────


def test_metrics_exposition_carries_only_closed_labels(client):
    observability.record_admission("aivo-tutor", "admitted")
    observability.record_admission("aivo-tutor", "shed", "queue-full:depth=64")
    observability.record_queue_wait("aivo-tutor", 0.25)
    metrics.record_serving_state("aivo-reasoner", "unavailable")
    res = client.get("/metrics")
    assert res.status_code == 200
    assert res.headers["content-type"].startswith("text/plain")
    text = res.text
    assert 'aivo_model_requests_total{model_id="aivo-tutor",outcome="admitted"} 1.0' in text
    assert (
        'aivo_model_admission_shed_total{model_id="aivo-tutor",outcome="shed",shed_reason="queue-full"} 1.0'
        in text
    )
    assert 'aivo_model_queue_time_ms_sum{model_id="aivo-tutor"} 250.0' in text
    assert (
        'aivo_model_registry_readiness{model_id="aivo-tutor",pool="default-tutoring",readiness_status="approved"} 1.0'
        in text
    )
    assert 'aivo_model_serving_state{model_id="aivo-reasoner",outcome="unavailable"} 1.0' in text
    assert 'aivo_model_serving_state{model_id="aivo-reasoner",outcome="live"} 0.0' in text
    assert 'aivo_model_kill_switch_engaged{model_id="aivo-reasoner"} 0.0' in text
    # the detail after ':' in a shed reason never becomes a label
    assert "depth=64" not in text
    # every label key is in the closed vocabulary
    import re

    for key in set(re.findall(r'(\w+)="', text)):
        assert key in observability.ALLOWED_METRIC_LABELS, key


def test_serving_state_gauge_refuses_an_identifier_or_an_unknown_state():
    with pytest.raises(observability.UnsafeLabelError):
        metrics.record_serving_state("aivo-tutor", "healthy")
    with pytest.raises(observability.UnsafeLabelError):
        metrics.record_serving_state("learner-123e4567-e89b-12d3-a456-426614174000", "live")


def test_metric_contract_publishes_the_new_families_and_labels():
    contract = observability.metric_contract()
    for family in (
        "aivo_model_registry_readiness",
        "aivo_model_serving_state",
        "aivo_model_kill_switch_engaged",
    ):
        assert family in contract["metricFamilies"]
    for label in ("pool", "thinking_mode", "readiness_status"):
        assert label in contract["allowedLabels"]
