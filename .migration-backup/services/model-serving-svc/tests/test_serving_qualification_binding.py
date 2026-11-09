"""C11 — a serving-qualification document binds THIS gateway's guardrail
policy, coverage matrix, tool schema and the signed ceilings in force; the
ceilings themselves are never changed by anything in this slice."""

from __future__ import annotations

from dataclasses import asdict

from model_serving_svc import guardrail_hook as hook, serving_ceiling
from model_serving_svc.guardrails import evidence, tools
from model_serving_svc.guardrails.policy import (
    DEFAULT_COVERAGE_MATRIX_PATH,
    GuardrailPolicy,
    canonical_digest,
    load_coverage_matrix,
)

ARTIFACT = "sha256:" + "a" * 64


def _document(**overrides):
    matrix = load_coverage_matrix(DEFAULT_COVERAGE_MATRIX_PATH)
    document = {
        "kind": "aivo.serving-qualification/1",
        "modelId": "aivo-tutor",
        "dataOrigin": "synthetic",
        "bindings": {
            "guardrailPolicyDigest": GuardrailPolicy().digest(),
            "coverageMatrixDigest": matrix.digest,
            "toolSchemaDigest": tools.TOOL_SCHEMA_DIGEST,
            "signedCeilingsDigest": hook.signed_ceilings_digest(),
            "runtimeIdentity": {"artifactDigest": ARTIFACT, "identityVerified": True},
        },
    }
    document["bindings"].update(overrides.pop("bindings", {}))
    document.update(overrides)
    return document


def _issues(document):
    matrix = load_coverage_matrix(DEFAULT_COVERAGE_MATRIX_PATH)
    return evidence.qualification_binding_issues(
        document,
        policy_digest=GuardrailPolicy().digest(),
        matrix_digest=matrix.digest,
        tool_schema_digest=tools.TOOL_SCHEMA_DIGEST,
        ceiling_digest=hook.signed_ceilings_digest(),
    )


def test_a_bound_document_has_no_binding_issues():
    assert _issues(_document()) == []


def test_every_binding_drift_is_named():
    assert _issues(
        _document(bindings={"guardrailPolicyDigest": GuardrailPolicy(mode="report").digest()})
    ) == ["binding-mismatch:guardrailPolicyDigest"]
    assert _issues(_document(bindings={"coverageMatrixDigest": "sha256:" + "0" * 64})) == [
        "binding-mismatch:coverageMatrixDigest"
    ]
    assert _issues(_document(bindings={"toolSchemaDigest": ""})) == [
        "binding-missing:toolSchemaDigest"
    ]
    assert _issues(_document(bindings={"signedCeilingsDigest": "sha256:" + "1" * 64})) == [
        "binding-mismatch:signedCeilingsDigest"
    ]
    assert _issues(_document(bindings={"runtimeIdentity": {"artifactDigest": ARTIFACT}})) == [
        "binding-unverified:runtimeIdentity"
    ]
    assert _issues({"kind": "x"}) == ["bindings-missing"]


def test_real_learner_data_origin_is_refused_as_evidence():
    assert _issues(_document(dataOrigin="real_learner")) == ["data-origin-refused:'real_learner'"]
    assert _issues(_document(dataOrigin="real")) == ["data-origin-refused:'real'"]
    for origin in ("synthetic", "public", "licensed"):
        assert _issues(_document(dataOrigin=origin)) == []


def test_signed_ceilings_are_unchanged_by_this_slice():
    """The guardrail layer binds the ceilings; it never edits them. Both
    ADR 0024 pools stay capped exactly as the 2026-09-19/20 and 2026-09-14
    verdicts recorded them, and the digest the hook binds is the digest of
    the module's own SIGNED_CEILINGS."""
    by_model = {c.model_id: c for c in serving_ceiling.SIGNED_CEILINGS}
    assert by_model["aivo-tutor"].name == "internal_eval"
    assert by_model["aivo-tutor"].max_stage == "shadow"
    assert by_model["aivo-tutor"].allowed_data_classes == ("synthetic",)
    assert by_model["aivo-reasoner"].name == "adaptation_only"
    assert by_model["aivo-reasoner"].max_stage == "shadow"
    assert by_model["aivo-reasoner"].allowed_data_classes == ("synthetic",)
    expected = canonical_digest([asdict(c) for c in serving_ceiling.SIGNED_CEILINGS])
    assert hook.signed_ceilings_digest() == expected
    # The invocation rule stands: real / mirrored learner traffic is refused
    # for both pools whatever the guardrail layer answers.
    for model in ("aivo-tutor", "aivo-reasoner"):
        assert serving_ceiling.invocation_issues(model, {"trafficDataClass": "real_learner"})
        assert serving_ceiling.invocation_issues(model, {"trafficDataClass": "mirrored_learner"})
        assert serving_ceiling.invocation_issues(model, {}) != []
        assert serving_ceiling.stage_issues(model, "staging") != []


def test_the_guardrail_package_imports_serving_ceiling_read_only():
    import inspect

    source = inspect.getsource(hook)
    assert "serving_ceiling.SIGNED_CEILINGS" in source
    assert "SIGNED_CEILINGS =" not in source and "SIGNED_CEILINGS=" not in source
