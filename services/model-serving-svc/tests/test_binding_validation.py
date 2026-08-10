"""Contract enforcement at registration (mirrors the Zod refinements)."""
from model_serving_svc.contracts import validate_binding

GOOD = {
    "deploymentId": "dep_kt_prod_1",
    "modelId": "aivo-kt",
    "modelVersion": "bkt-1.2.0",
    "artifactDigest": "sha256:" + "a" * 64,
    "stage": "production",
    "gatewayRoute": "model-serving-svc:/v1/aivo-kt/invoke",
    "activatedAt": "2026-08-01T00:00:00Z",
    "rollbackDeploymentId": "dep_kt_prod_0",
    "scorecard": {
        "scorecardId": "sc_1",
        "modelId": "aivo-kt",
        "modelVersion": "bkt-1.2.0",
        "evaluatedAt": "2026-07-01T00:00:00Z",
        "dataOrigin": "real",
        "datasetManifestIds": ["dsm_1"],
    },
}


def test_valid_production_binding_passes():
    assert validate_binding(dict(GOOD)) == []


def test_synthetic_scorecard_cannot_justify_traffic():
    bad = dict(GOOD)
    bad["scorecard"] = {**GOOD["scorecard"], "dataOrigin": "synthetic"}
    assert "traffic-stage-requires-real-scorecard" in validate_binding(bad)


def test_synthetic_scorecard_is_fine_for_shadow():
    ok = dict(GOOD)
    ok["stage"] = "shadow"
    ok["scorecard"] = {**GOOD["scorecard"], "dataOrigin": "synthetic"}
    ok.pop("rollbackDeploymentId")
    assert validate_binding(ok) == []


def test_traffic_requires_rollback_target():
    bad = dict(GOOD)
    bad.pop("rollbackDeploymentId")
    assert "traffic-stage-requires-rollback-target" in validate_binding(bad)


def test_digest_format_enforced():
    bad = dict(GOOD)
    bad["artifactDigest"] = "sha256:short"
    assert "artifact-digest-format" in validate_binding(bad)


def test_scorecard_must_describe_the_bound_model():
    bad = dict(GOOD)
    bad["scorecard"] = {**GOOD["scorecard"], "modelId": "aivo-tts"}
    issues = validate_binding(bad)
    assert "scorecard-model-mismatch" in issues


def test_unknown_model_and_stage_rejected():
    bad = dict(GOOD)
    bad["modelId"] = "gpt-9"
    bad["stage"] = "yolo"
    issues = validate_binding(bad)
    assert "unknown-model:gpt-9" in issues
    assert "unknown-stage:yolo" in issues


def test_every_violation_reported_at_once():
    issues = validate_binding({})
    assert len(issues) >= 6, issues
