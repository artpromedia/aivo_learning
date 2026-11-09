"""Contract enforcement at registration (mirrors the Zod refinements)."""
from model_serving_svc.contracts import validate_binding, validate_stock_acquisition

GOOD_STOCK_ACQUISITION = {
    "upstreamModelRef": "meta-llama/Llama-3-8B-Instruct",
    "upstreamRevision": "abc123def",
    "upstreamArtifactDigest": "sha256:" + "e" * 64,
    "licenseIdentifier": "llama-3-community",
    "modelCardRef": "https://huggingface.co/meta-llama/Llama-3-8B-Instruct",
    "useRestrictions": ["no-eligibility-decisions", "no-iep-authoring"],
    "candidateCapturedAt": "2026-08-01T00:00:00Z",
    "metadataCapturedAt": "2026-08-01T01:00:00Z",
    "termsReview": {
        "reviewedBy": "legal-1",
        "reviewedAt": "2026-08-02T00:00:00Z",
        "decision": "approved",
    },
    "securityReview": {
        "reviewedBy": "sec-1",
        "reviewedAt": "2026-08-03T00:00:00Z",
        "decision": "approved",
    },
    "acquiredAt": "2026-08-04T00:00:00Z",
    "compatibilityVerifiedAt": "2026-08-05T00:00:00Z",
    "evaluationPassedAt": "2026-08-06T00:00:00Z",
}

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


# ── F02: the repo's HOLD markers can never register ───────────────────


def test_placeholder_artifact_digest_rejected():
    bad = dict(GOOD)
    bad["artifactDigest"] = "sha256:" + "0" * 64  # valid hex, but the HOLD pin
    issues = validate_binding(bad)
    assert "artifact-digest-placeholder" in issues
    assert "artifact-digest-format" not in issues  # a distinct, honest code


def test_placeholder_deployment_id_rejected_case_insensitively():
    for planted in ("dep-aivo-kt-PLACEHOLDER-shadow", "dep-aivo-kt-placeholder-1"):
        bad = dict(GOOD)
        bad["deploymentId"] = planted
        assert "deployment-id-placeholder" in validate_binding(bad), planted


def test_real_shaped_pins_do_not_trip_the_placeholder_rules():
    assert validate_binding(dict(GOOD)) == []


# ── Workstream 12A: approved-stock identity kind ──────────────────────


def test_identity_kind_defaults_to_aivo_derivative_and_is_backward_compatible():
    # No identityKind at all — the exact fixture every pre-existing test
    # uses — validates identically to before this workstream landed.
    assert "identityKind" not in GOOD
    assert validate_binding(dict(GOOD)) == []


def test_unknown_identity_kind_rejected():
    bad = dict(GOOD)
    bad["identityKind"] = "vendor-hosted"
    assert "unknown-identity-kind:vendor-hosted" in validate_binding(bad)


def test_approved_stock_requires_certified_task_classes_and_acquisition_record():
    bad = dict(GOOD)
    bad["identityKind"] = "approved_stock"
    issues = validate_binding(bad)
    assert "missing:certifiedTaskClasses" in issues
    assert "missing:stockAcquisition" in issues


def test_approved_stock_with_complete_evidence_passes():
    good_stock = dict(GOOD)
    good_stock["identityKind"] = "approved_stock"
    good_stock["certifiedTaskClasses"] = ["math"]
    good_stock["stockAcquisition"] = dict(GOOD_STOCK_ACQUISITION)
    assert validate_binding(good_stock) == []


def test_unknown_task_class_rejected_for_either_identity_kind():
    derivative = dict(GOOD)
    derivative["certifiedTaskClasses"] = ["french-horn"]
    assert "unknown-task-class:french-horn" in validate_binding(derivative)

    stock = dict(GOOD)
    stock["identityKind"] = "approved_stock"
    stock["certifiedTaskClasses"] = ["french-horn"]
    stock["stockAcquisition"] = dict(GOOD_STOCK_ACQUISITION)
    assert "unknown-task-class:french-horn" in validate_binding(stock)


def test_derivative_certified_task_classes_are_optional_but_validated_when_present():
    ok = dict(GOOD)
    ok["certifiedTaskClasses"] = ["math", "code"]
    assert validate_binding(ok) == []

    bad = dict(GOOD)
    bad["certifiedTaskClasses"] = []
    assert "certifiedTaskClasses-invalid-format" in validate_binding(bad)


def test_stock_acquisition_reports_every_missing_field_at_once():
    issues = validate_stock_acquisition({})
    assert "missing:upstreamModelRef" in issues
    assert "missing:upstreamRevision" in issues
    assert "missing-or-invalid:upstreamArtifactDigest" in issues
    assert "missing:licenseIdentifier" in issues
    assert "missing:modelCardRef" in issues
    assert "missing:useRestrictions" in issues
    assert "missing:termsReview" in issues
    assert "missing:securityReview" in issues
    assert "missing-or-invalid-timestamp:candidateCapturedAt" in issues
    assert "missing-or-invalid-timestamp:acquiredAt" in issues
    assert "missing-or-invalid-timestamp:compatibilityVerifiedAt" in issues
    assert "missing-or-invalid-timestamp:evaluationPassedAt" in issues
    assert len(issues) >= 12


def test_stock_acquisition_valid_record_passes():
    assert validate_stock_acquisition(dict(GOOD_STOCK_ACQUISITION)) == []


def test_stock_acquisition_pending_terms_review_blocks():
    record = dict(GOOD_STOCK_ACQUISITION)
    record["termsReview"] = {
        "reviewedBy": "legal-1",
        "reviewedAt": "2026-08-02T00:00:00Z",
        "decision": "pending",
    }
    issues = validate_stock_acquisition(record)
    assert "termsReview-not-approved:pending" in issues


def test_stock_acquisition_rejected_security_review_blocks():
    record = dict(GOOD_STOCK_ACQUISITION)
    record["securityReview"] = {
        "reviewedBy": "sec-1",
        "reviewedAt": "2026-08-03T00:00:00Z",
        "decision": "rejected",
    }
    issues = validate_stock_acquisition(record)
    assert "securityReview-not-approved:rejected" in issues


def test_stock_acquisition_out_of_order_lifecycle_blocks():
    record = dict(GOOD_STOCK_ACQUISITION)
    # Security review claims to have happened BEFORE the candidate was
    # even captured — an impossible, dishonest history.
    record["securityReview"] = {
        "reviewedBy": "sec-1",
        "reviewedAt": "2025-01-01T00:00:00Z",
        "decision": "approved",
    }
    issues = validate_stock_acquisition(record)
    assert any(i.startswith("lifecycle-out-of-order:") for i in issues)


def test_stock_acquisition_quarantine_first_lifecycle_passes():
    # The AIVO acquisition program: bytes frozen into quarantine FIRST,
    # both reviews bind to the frozen artifacts after — and the reviews
    # are independent rungs (security may precede terms).
    record = dict(GOOD_STOCK_ACQUISITION)
    record["candidateCapturedAt"] = "2026-08-01T00:00:00Z"
    record["metadataCapturedAt"] = "2026-08-01T00:00:00Z"
    record["acquiredAt"] = "2026-08-01T00:00:00Z"
    record["securityReview"] = {
        "reviewedBy": "sec-1",
        "reviewedAt": "2026-08-05T00:00:00Z",
        "decision": "approved",
    }
    record["termsReview"] = {
        "reviewedBy": "legal-1",
        "reviewedAt": "2026-08-05T01:00:00Z",
        "decision": "approved",
    }
    record["compatibilityVerifiedAt"] = "2026-08-06T00:00:00Z"
    record["evaluationPassedAt"] = "2026-08-07T00:00:00Z"
    assert validate_stock_acquisition(record) == []


def test_stock_acquisition_cannot_run_bytes_it_never_had():
    # Compatibility/evaluation before acquisition is impossible in BOTH
    # recognized lifecycles.
    record = dict(GOOD_STOCK_ACQUISITION)
    record["compatibilityVerifiedAt"] = "2026-08-03T12:00:00Z"  # < acquiredAt 08-04
    issues = validate_stock_acquisition(record)
    assert (
        "lifecycle-out-of-order:compatibilityVerifiedAt-before-acquiredAt" in issues
    )


def test_stock_acquisition_invalid_upstream_digest_format_rejected():
    record = dict(GOOD_STOCK_ACQUISITION)
    record["upstreamArtifactDigest"] = "sha256:short"
    assert "missing-or-invalid:upstreamArtifactDigest" in validate_stock_acquisition(record)
