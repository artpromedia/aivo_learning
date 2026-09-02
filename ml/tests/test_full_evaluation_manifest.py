"""CC-34 — the run manifest binds everything and refuses an unreceipted candidate."""

from __future__ import annotations

import sys
from dataclasses import replace
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent / "fixtures" / "full_evaluation"))

from fe_testkit import (
    D2,
    KEYRING,
    OTHER_KEYRING,
    D,
    candidate_binding,
    make_manifest,
    signed_adapter_receipt,
    toy_receipt,
    verification,
)

from aivo_ml.evals.qualification.manifest import (
    PACK_ASSET_PROVENANCES,
    PRODUCTION_MIN_SAMPLE_COUNT,
    TOY_HARNESS_THRESHOLDS,
    CandidateBinding,
    RunManifest,
    RunRefused,
    ThresholdProfile,
    manifest_issues,
    require_startable,
    runtime_start_blockers,
    start_blockers,
    verify_candidate_receipt,
)
from aivo_ml.evals.suite import EDU_EVAL_SUITE_V1

# ── receipts ─────────────────────────────────────────────────────────────


def test_the_toy_artifacts_signed_receipt_is_blocked_real_env_without_the_key():
    rv = verify_candidate_receipt(toy_receipt(), "training-receipt", None)
    assert rv.status == "BLOCKED_REAL_ENV"
    assert rv.issues == ("verification-key-unavailable",)
    assert rv.artifact_digest == toy_receipt()["artifactDigest"]
    assert rv.receipt_digest is not None and rv.receipt_digest.startswith("sha256:")
    # a key we hold that is NOT the signer's → the signature does not verify → FAIL
    wrong = verify_candidate_receipt(toy_receipt(), "training-receipt", KEYRING)
    assert wrong.status == "FAIL" and "signature-mismatch" in wrong.issues


def test_an_unsigned_or_tampered_training_receipt_is_fail_in_every_mode():
    unsigned = dict(toy_receipt())
    unsigned["signature"] = None
    rv = verify_candidate_receipt(unsigned, "training-receipt", None)
    assert rv.status == "FAIL" and "missing:signature" in rv.issues
    tampered = dict(toy_receipt())
    tampered["artifactDigest"] = D
    rv = verify_candidate_receipt(tampered, "training-receipt", None)
    assert rv.status == "FAIL" and "payload-digest-mismatch" in rv.issues
    assert verify_candidate_receipt(None, "training-receipt", None).status == "FAIL"
    assert verify_candidate_receipt({"garbage": 1}, "training-receipt", None).status == "FAIL"
    assert verify_candidate_receipt(toy_receipt(), "no-such-kind", None).status == "FAIL"


def test_adapter_run_receipts_verify_with_the_key_and_fail_when_tampered():
    receipt = signed_adapter_receipt()
    ok = verify_candidate_receipt(receipt, "adapter-run-receipt", KEYRING)
    assert ok.status == "PASS" and ok.issues == () and ok.artifact_digest == D
    assert (
        verify_candidate_receipt(receipt, "adapter-run-receipt", None).status == "BLOCKED_REAL_ENV"
    )
    assert verify_candidate_receipt(receipt, "adapter-run-receipt", OTHER_KEYRING).status == "FAIL"
    tampered = dict(receipt)
    tampered["adapterArtifact"] = {"file": "adapter_model.safetensors", "sha256": D2}
    bad = verify_candidate_receipt(tampered, "adapter-run-receipt", KEYRING)
    assert bad.status == "FAIL" and "payload-digest-mismatch" in bad.issues
    incomplete = signed_adapter_receipt(status="cancelled")
    assert (
        "run-not-completed:cancelled"
        in verify_candidate_receipt(incomplete, "adapter-run-receipt", KEYRING).issues
    )
    unsigned = {k: v for k, v in receipt.items() if k != "signature"}
    assert verify_candidate_receipt(unsigned, "adapter-run-receipt", KEYRING).status == "FAIL"


def test_hosted_and_deterministic_arms_carry_no_training_receipt():
    assert verify_candidate_receipt(None, "hosted-provider-pin", None).status == "NOT_APPLICABLE"
    assert verify_candidate_receipt(None, "deterministic-code", None).status == "NOT_APPLICABLE"


# ── bindings ─────────────────────────────────────────────────────────────


def test_bindings_refuse_inexact_hosted_pins_and_unbound_candidates():
    assert candidate_binding().issues() == []
    hosted = CandidateBinding(
        "hosted",
        "hosted-route",
        "hosted-provider-pin",
        provider="p",
        provider_model_version="latest",
    )
    assert "provider-model-version-not-exact:latest" in hosted.issues()
    assert (
        "missing:provider"
        in CandidateBinding(
            "h2", "hosted-route", "hosted-provider-pin", provider_model_version="v1"
        ).issues()
    )
    exact = CandidateBinding(
        "h3",
        "hosted-route",
        "hosted-provider-pin",
        provider="p",
        provider_model_version="model-2026-05-01",
    )
    assert exact.issues() == []
    det = CandidateBinding("det", "deterministic-baseline", "deterministic-code")
    assert "missing:codeDigest" in det.issues()
    assert (
        CandidateBinding(
            "det2", "deterministic-baseline", "deterministic-code", code_digest=D
        ).issues()
        == []
    )
    unreceipted = candidate_binding(receipt_kind="hosted-provider-pin")
    assert any(i.startswith("receipted-kind-without-receipt") for i in unreceipted.issues())
    assert "missing:artifactDigest" in candidate_binding(artifact_digest=None).issues()
    assert "missing:dataManifestDigests" in candidate_binding(data_manifest_digests=()).issues()
    assert "invalid:kind:x" in candidate_binding(kind="x").issues()


# ── manifest ─────────────────────────────────────────────────────────────


def test_manifest_round_trips_binds_the_suite_and_flags_drift():
    manifest = make_manifest()
    assert manifest_issues(manifest, EDU_EVAL_SUITE_V1) == []
    restored = RunManifest.from_dict(manifest.to_dict())
    assert restored == manifest and restored.digest() == manifest.digest()
    doc = manifest.to_dict()
    for key in (
        "candidate",
        "receiptVerification",
        "suiteVersion",
        "suiteDigest",
        "itemSetDigest",
        "rubricDigest",
        "packVersions",
        "packDigests",
        "promptVersions",
        "promptDigests",
        "codeFileDigests",
        "evaluatorDigest",
        "codeSha",
        "runtimeDescriptor",
        "runtimeImageDigest",
        "thresholds",
        "thresholdsDigest",
        "educatorRubricVersions",
        "educatorRubricDigests",
        "declaredSlices",
        "declaredSlicesVersion",
        "declaredSlicesDigest",
        "comparisonArms",
        "regressionExplanations",
        "waivers",
        "packAssetProvenance",
    ):
        assert key in doc
    assert doc["declaredSlicesVersion"] == "test/1.0.0"
    assert "missing:declaredSlicesVersion" in manifest_issues(
        replace(manifest, declared_slices_version="")
    )
    assert "declared-slices-digest-mismatch" in manifest_issues(
        replace(manifest, declared_slices={"grade_band": ("K-2",)})
    )
    assert [a.kind for a in manifest.comparison_arms] == [
        "approved-base",
        "hosted-route",
        "deterministic-baseline",
    ]
    assert doc["suiteDigest"] == EDU_EVAL_SUITE_V1.digest()
    assert doc["itemSetDigest"] == EDU_EVAL_SUITE_V1.item_set_digest()
    drifted = replace(manifest, suite_digest=D)
    assert "suite-digest-mismatch" in manifest_issues(drifted, EDU_EVAL_SUITE_V1)
    assert "suite-version-mismatch:edu-eval/9.9.9!=edu-eval/1.0.0" in manifest_issues(
        replace(manifest, suite_version="edu-eval/9.9.9"), EDU_EVAL_SUITE_V1
    )
    assert "missing:packVersions" in manifest_issues(
        replace(manifest, pack_versions={}, pack_digests={})
    )
    assert "pack-versions-and-digests-disagree" in manifest_issues(
        replace(manifest, pack_digests={})
    )
    assert "invalid:codeSha" in manifest_issues(replace(manifest, code_sha="nope"))
    assert "missing:declaredSlices" in manifest_issues(replace(manifest, declared_slices={}))
    assert "unknown-declared-slice-dimension:colour" in manifest_issues(
        replace(manifest, declared_slices={"colour": ("red",)})
    )
    assert "invalid:packAssetProvenance:kt_calibration:guess" in manifest_issues(
        replace(manifest, pack_asset_provenance={"kt_calibration": "guess"})
    )
    assert set(PACK_ASSET_PROVENANCES) == {"bound-artifact", "fixture"}
    # the artifact the receipt names must be the artifact bound
    assert "artifact-digest-not-the-receipts" in manifest_issues(
        replace(manifest, candidate=candidate_binding(artifact_digest=D2))
    )
    # a hosted arm with an inexact pin poisons the manifest
    arm = CandidateBinding(
        "hosted",
        "hosted-route",
        "hosted-provider-pin",
        provider="p",
        provider_model_version="latest",
    )
    assert any(
        i.startswith("arm:hosted:")
        for i in manifest_issues(replace(manifest, comparison_arms=(arm,)))
    )
    # a candidate must be a receipted kind
    det = replace(
        manifest,
        candidate=CandidateBinding(
            "d", "deterministic-baseline", "deterministic-code", code_digest=D
        ),
        receipt_verification=replace(
            manifest.receipt_verification,
            receipt_kind="deterministic-code",
            status="NOT_APPLICABLE",
            receipt_digest=None,
            artifact_digest=None,
        ),
    )
    assert "candidate-kind-not-evaluable:deterministic-baseline" in manifest_issues(det)


def test_the_receipt_rule_refuses_to_start_fail_closed():
    verified = make_manifest(verification_status="PASS")
    assert start_blockers(verified) == []
    assert require_startable(verified, EDU_EVAL_SUITE_V1) is verified
    blocked_q = make_manifest(mode="qualification", verification_status="BLOCKED_REAL_ENV")
    assert start_blockers(blocked_q) == ["receipt:verification-key-unavailable"]
    with pytest.raises(RunRefused) as exc:
        require_startable(blocked_q, EDU_EVAL_SUITE_V1)
    assert exc.value.reasons == ["receipt:verification-key-unavailable"]
    # toy-harness-proof may proceed on a signed-but-unverifiable receipt …
    blocked_toy = make_manifest(mode="toy-harness-proof", verification_status="BLOCKED_REAL_ENV")
    assert start_blockers(blocked_toy) == []
    # … but never on an unsigned / tampered one
    failed_toy = replace(
        blocked_toy, receipt_verification=verification("FAIL", ("missing:signature",))
    )
    assert start_blockers(failed_toy) == ["receipt:missing:signature"]
    with pytest.raises(RunRefused):
        require_startable(failed_toy, EDU_EVAL_SUITE_V1)
    unverified = replace(blocked_toy, receipt_verification=verification("FAIL"))
    assert start_blockers(unverified) == ["receipt:unverified"]
    # qualification mode refuses FIXTURE pack assets and a below-floor profile; toy mode records them
    fixtures = {"kt_calibration": "fixture", "retrieval_quality": "fixture"}
    fixture_q = make_manifest(mode="qualification", pack_asset_provenance=fixtures)
    assert start_blockers(fixture_q) == [
        "pack-assets-fixture:kt_calibration",
        "pack-assets-fixture:retrieval_quality",
    ]
    with pytest.raises(RunRefused, match="pack-assets-fixture"):
        require_startable(fixture_q, EDU_EVAL_SUITE_V1)
    bound_q = make_manifest(
        mode="qualification", pack_asset_provenance=dict.fromkeys(fixtures, "bound-artifact")
    )
    assert start_blockers(bound_q) == []
    fixture_toy = make_manifest(mode="toy-harness-proof", pack_asset_provenance=fixtures)
    assert start_blockers(fixture_toy) == []
    toy_thresholds_q = make_manifest(mode="qualification", thresholds=TOY_HARNESS_THRESHOLDS)
    assert "thresholds-profile-not-production:toy-harness-proof" in start_blockers(toy_thresholds_q)
    # EVERY reason is listed together — never the receipt alone
    everything = make_manifest(
        mode="qualification",
        verification_status="BLOCKED_REAL_ENV",
        pack_asset_provenance=fixtures,
        thresholds=TOY_HARNESS_THRESHOLDS,
        runtime_kind="local-process",
        runtime_extra={"cudaAvailable": False},
    )
    reasons = start_blockers(everything)
    assert reasons[0] == "receipt:verification-key-unavailable"
    assert {
        "pack-assets-fixture:kt_calibration",
        "pack-assets-fixture:retrieval_quality",
        "thresholds-profile-not-production:toy-harness-proof",
        "runtime:not-container-image:local-process",
        "runtime:no-cuda-device",
    } <= set(reasons)
    with pytest.raises(RunRefused) as refused:
        require_startable(everything, EDU_EVAL_SUITE_V1)
    assert refused.value.reasons == reasons


def test_runtime_start_rules_never_trust_an_assertion():
    corroborated = make_manifest(mode="qualification", runtime_extra={"cudaAvailable": True})
    assert runtime_start_blockers(corroborated) == [] and start_blockers(corroborated) == []
    asserted = make_manifest(mode="qualification", runtime_kind="oci-image-asserted")
    assert runtime_start_blockers(asserted) == ["runtime:image-digest-uncorroborated"]
    mismatch = make_manifest(mode="qualification", runtime_kind="oci-image-mismatch")
    assert runtime_start_blockers(mismatch) == ["runtime:image-digest-mismatch"]
    bare = make_manifest(mode="qualification", runtime_kind="local-process")
    assert runtime_start_blockers(bare) == ["runtime:not-container-image:local-process"]
    cpu_image = make_manifest(mode="qualification", runtime_extra={"cudaAvailable": False})
    assert runtime_start_blockers(cpu_image) == ["runtime:no-cuda-device"]
    # the runtime rule is a qualification-mode rule; the toy proof records, never refuses
    toy = make_manifest(mode="toy-harness-proof", runtime_kind="local-process")
    assert start_blockers(toy) == []


def test_the_binding_digest_ignores_only_the_run_identity():
    base = make_manifest()
    rerun = make_manifest(run_id="run-other", created_at="2026-09-03T12:00:00Z")
    assert base.digest() != rerun.digest()
    assert base.binding_digest() == rerun.binding_digest()
    for changed in (
        make_manifest(thresholds=ThresholdProfile(min_sample_count=31)),
        make_manifest(runtime_kind="local-process"),
        make_manifest(declared={"grade_band": ("K-2",)}),
        make_manifest(pack_asset_provenance={"kt_calibration": "fixture"}),
        make_manifest(arms=()),
        replace(base, evaluator_digest=D),
        replace(base, code_sha="d" * 40),
    ):
        assert changed.binding_digest() != base.binding_digest()
    assert base.binding_digest().startswith("sha256:") and base.binding_digest() != base.digest()


def test_threshold_profiles_pin_the_production_floors():
    assert (
        ThresholdProfile().issues() == [] and ThresholdProfile().production_floor_blockers() == []
    )
    toy = TOY_HARNESS_THRESHOLDS
    assert toy.issues() == []
    blockers = toy.production_floor_blockers()
    assert "thresholds-profile-not-production:toy-harness-proof" in blockers
    assert f"slice-min-sample-below-production-floor:1<{PRODUCTION_MIN_SAMPLE_COUNT}" in blockers
    assert "invalid:thresholds.ciLevel" in ThresholdProfile(ci_level=0.3).issues()
    assert "invalid:thresholds.minSampleCount" in ThresholdProfile(min_sample_count=0).issues()
    assert ThresholdProfile.from_dict(toy.to_dict()) == toy
    assert toy.digest() != ThresholdProfile().digest()
    assert toy.slice_pass_rate_floor == ThresholdProfile().slice_pass_rate_floor == 0.9
